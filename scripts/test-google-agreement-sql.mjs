import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
test('Google identities require versioned explicit assent; email gate and receipt privacy remain enforced',async()=>{
 const db=new PGlite();try{
 await db.exec(`CREATE ROLE anon;CREATE ROLE authenticated;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid primary key,raw_user_meta_data jsonb,raw_app_meta_data jsonb);CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
 for(const name of ['20261203130000_halo_member_agreements.sql','20261223140000_halo_google_agreements.sql'])await db.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
 await db.exec('UPDATE halo_member_legal.policy_release SET enforce_new_accounts=true');
 const id='00000000-0000-0000-0000-000000000001';
 await assert.rejects(db.query('INSERT INTO auth.users VALUES($1,$2,$3)',[id,{}, {provider:'email'}]),/acceptance is required/);
 await db.query('INSERT INTO auth.users VALUES($1,$2,$3)',[id,{}, {provider:'google'}]);
 assert.equal((await db.query('SELECT raw_app_meta_data FROM auth.users')).rows[0].raw_app_meta_data.halo_terms_pending,true);
 await db.exec('SET ROLE anon');await assert.rejects(db.query("SELECT public.halo_accept_member_agreement('2026-12-03.1','2026-12-03.1',true)"),/permission denied/);await db.exec('RESET ROLE;SET ROLE authenticated');
 await assert.rejects(db.query("SELECT public.halo_accept_member_agreement('2026-12-03.1','2026-12-03.1',true)"),/Sign in required/);
 await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[id]);
 for(const args of [['old','2026-12-03.1',true],['2026-12-03.1','2026-12-03.1',false]])await assert.rejects(db.query('SELECT public.halo_accept_member_agreement($1,$2,$3)',args),/agreement required/);
 await db.query("SELECT public.halo_accept_member_agreement('2026-12-03.1','2026-12-03.1',true)");await db.query("SELECT public.halo_accept_member_agreement('2026-12-03.1','2026-12-03.1',true)");
 await assert.rejects(db.query('SELECT * FROM halo_member_legal.signup_receipts'),/permission denied/);await db.exec('RESET ROLE');
 assert.equal((await db.query('SELECT count(*)::int AS total FROM halo_member_legal.signup_receipts')).rows[0].total,1);assert.equal((await db.query('SELECT raw_app_meta_data FROM auth.users')).rows[0].raw_app_meta_data.halo_terms_pending,false);
 }finally{await db.close();}
});
