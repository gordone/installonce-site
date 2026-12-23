import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { MEMBER_POLICIES, memberPolicyEffectiveDate } from '../src/lib/halo-member-policies.mjs';
for(const path of ['index','method/index','app/index','my-halo/index','my-halo/dashboard/index','my-halo/overview/index','my-halo/plus/index','community/index','settings/index','business-dashboard/index','1607/index']) {
  assert.ok(existsSync('dist/'+path+'.html'),'Missing route '+path);
}
const body=readFileSync('dist/my-halo/index.html','utf8');
assert.ok(body.includes('halo-signin-dialog')&&body.includes('Content-Security-Policy'));
assert.ok(body.includes('https://thehalomethod.co/'));
assert.ok(readFileSync('dist/index.html','utf8').includes('halo-signin-dialog'));
assert.ok(readFileSync('dist/method/index.html','utf8').includes('Better decisions.'));
assert.ok(!body.includes('fonts.googleapis.com'));
console.log('Native My HALO and existing production routes verified');

const home=readFileSync('dist/method/index.html','utf8');
const enabled=process.env.PUBLIC_HALO_INTELLIGENCE_ENABLED==='1';
assert.ok(home.includes('href="'+(enabled?(process.env.PUBLIC_HALO_TIERS_ENABLED==='1'?'/':'/my-halo/dashboard/'):'/app/')+'"'),'Rollout navigation mismatch');
assert.equal(body.includes('Account connection is being configured'),!enabled,'Configured native page mismatch');
const turnstile = enabled && Boolean(process.env.PUBLIC_HALO_TURNSTILE_SITE_KEY);
assert.equal(body.includes('id="halo-signin-turnstile"'),turnstile);
assert.equal(body.includes("script-src 'self' https://challenges.cloudflare.com"),turnstile);
assert.equal(body.includes("frame-src https://challenges.cloudflare.com"),turnstile);
if (turnstile) {
  const launch=readFileSync('dist/admin/launch/index.html','utf8');
  assert.ok(launch.includes('data-account-turnstile'));
}

if(process.env.PUBLIC_HALO_TIERS_ENABLED==='1') { assert.ok(body.includes('id="tier-label"')); assert.ok(!body.includes('id="dashboard-screen"')); }

const effectiveDate = memberPolicyEffectiveDate(process.env);
const root = readFileSync('dist/index.html', 'utf8');
const agreement = /<input[^>]+id="halo-signin-member-agreement"[^>]*>/;
for (const page of [root, body]) {
  const field = page.match(agreement)?.[0];
  assert.equal(Boolean(field), Boolean(effectiveDate), 'Signup agreement rollout mismatch');
  if (effectiveDate) {
    assert.match(field, /type="checkbox"/);
    assert.doesNotMatch(field, /\schecked(?:=|\s|>)/);
    const googleReady=enabled && process.env.PUBLIC_HALO_GOOGLE_SIGN_IN==='true' && process.env.PUBLIC_HALO_GOOGLE_AGREEMENTS_ENABLED==='1';
    assert.equal(page.includes('id="halo-signin-google"'),googleReady,'OAuth must use the consent-gated rollout');
    for (const [policy, version] of Object.entries(MEMBER_POLICIES)) {
      assert.ok(page.includes(`href="/${policy}/?v=${version}"`));
    }
  }
}
for (const [policy, version] of Object.entries(MEMBER_POLICIES)) {
  const page = readFileSync(`dist/${policy}/index.html`, 'utf8');
  assert.ok(page.includes(`Version ${version}`));
  assert.equal(page.includes('Review draft. Not in effect.'), !effectiveDate);
  if (effectiveDate) assert.ok(page.includes(`datetime="${effectiveDate}"`));
}
