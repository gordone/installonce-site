import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { MEMBER_POLICIES, memberOtpOptions, memberPolicyEffectiveDate } from '../src/lib/halo-member-policies.mjs';

test('draft policies need no date and publication needs a valid effective date', () => {
  const enabled = { PUBLIC_HALO_MEMBER_POLICIES_ENABLED: '1' };
  assert.equal(memberPolicyEffectiveDate({}), null);
  assert.throws(() => memberPolicyEffectiveDate(enabled), /require an approved/);
  for (const date of ['2026-2-03', '2026-02-30', '2026-13-01', '2026-12-06T08:00:00Z']) {
    assert.throws(() => memberPolicyEffectiveDate({
      ...enabled, PUBLIC_HALO_MEMBER_POLICIES_EFFECTIVE_DATE: date,
    }), /effective date|EFFECTIVE_DATE/);
  }
  assert.equal(memberPolicyEffectiveDate({
    ...enabled, PUBLIC_HALO_MEMBER_POLICIES_EFFECTIVE_DATE: '2026-12-06',
  }), '2026-12-06');
});

test('signup gate is staged and records current assent independently of editable metadata', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE supabase_auth_admin;
      CREATE SCHEMA auth; CREATE TABLE auth.users (id uuid PRIMARY KEY, raw_user_meta_data jsonb);
      GRANT USAGE ON SCHEMA auth TO supabase_auth_admin, authenticated;
      GRANT INSERT ON auth.users TO supabase_auth_admin;
      GRANT SELECT, UPDATE ON auth.users TO authenticated;
    `);
    const id = (n) => `00000000-0000-0000-0000-00000000000${n}`;
    const url = new URL('../supabase/migrations/20261203130000_halo_member_agreements.sql', import.meta.url);
    await db.exec(await readFile(url, 'utf8'));
    const insert = (n, data) => db.query('INSERT INTO auth.users VALUES ($1, $2)', [id(n), data]);
    const receipts = () => db.query('SELECT * FROM halo_member_legal.signup_receipts ORDER BY owner_id');
    const data = memberOtpOptions({checked: true}).data;
    await db.exec('SET ROLE supabase_auth_admin');
    await insert(1, {});
    await insert(2, data);
    await db.exec('RESET ROLE; UPDATE halo_member_legal.policy_release SET enforce_new_accounts = true; SET ROLE supabase_auth_admin;');
    await assert.rejects(insert(3, {}), /acceptance is required/);
    for (const stale of [{terms: 'old'}, {accepted: 'true'}, {privacy: 'old'}]) {
      await assert.rejects(insert(3, {halo_member_agreement: {...data.halo_member_agreement, ...stale}}), /acceptance is required/);
    }
    await insert(3, data);
    await db.exec('RESET ROLE; SET ROLE authenticated;');
    await db.query('UPDATE auth.users SET raw_user_meta_data = $1 WHERE id = $2', [{}, id(3)]);
    await assert.rejects(receipts(), /permission denied/);
    await db.exec('RESET ROLE');
    const {rows} = await receipts();
    assert.deepEqual(rows.map((r) => r.owner_id), [id(2), id(3)]);
    for (const row of rows) {
      assert.equal(row.terms_version, MEMBER_POLICIES.terms);
      assert.equal(row.privacy_version, MEMBER_POLICIES.privacy);
      assert.ok(row.accepted_at instanceof Date);
    }
    await db.query('DELETE FROM auth.users WHERE id = $1', [id(3)]);
    assert.deepEqual((await receipts()).rows.map((r) => r.owner_id), [id(2)]);
  } finally {
    await db.close();
  }
});
