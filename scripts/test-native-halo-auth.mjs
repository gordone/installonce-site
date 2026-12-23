import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNativeHaloAuth } from '../src/scripts/halo-native-auth.mjs';

class Element extends EventTarget {
  open = false; value = ''; disabled = false; textContent = ''; valid = true;
  reportValidity() { return this.valid; }
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatchEvent(new Event('close')); }
  focus() {}
}
function setup({ signedIn = false, missing = false, challenge = null, memberPolicies = false, explicitMode = false, oauthAgreements = false, pendingGoogle = false, backupCodes = false } = {}) {
  const dialog = new Element(), form = new Element(), email = new Element();
  const send = new Element(), cancel = new Element(), status = new Element(), google = new Element();
  const title = new Element(), explanation = new Element();
  const accountMode=explicitMode?new Element():null, code=backupCodes?new Element():null, codeSection=backupCodes?new Element():null, verifyCode=backupCodes?new Element():null;
  const agreement = memberPolicies ? Object.assign(new Element(),{checked:true}) : null;
  let session = signedIn || pendingGoogle ? { access_token: 'synthetic-access', user:{app_metadata:{halo_terms_pending:pendingGoogle}} } : null;
  let sessionError = null, sendError = null, signOutError = null, callback;
  const scheduled = [], requests = [], oauth = [], resends = [];
  let unsubscribed = false;
  const rpcCalls=[], verificationCalls=[];
  const client = { async rpc(name,input){rpcCalls.push({name,input});return {data:true};},auth: {
    async refreshSession(){session={...session,user:{app_metadata:{halo_terms_pending:false}}};return {data:{session}};},
    async verifyOtp(input){verificationCalls.push(input);return {error:sendError};},
    async getSession() { return { data: { session }, error: sessionError }; },
    async signInWithOtp(input) { requests.push(input); return { error: sendError }; },
    async signInWithOAuth(input) { oauth.push(input); return { error: sendError }; },
    async signOut() { return { error: signOutError }; },
    onAuthStateChange(fn) { callback = fn; return { data: { subscription: {
      unsubscribe() { unsubscribed = true; },
    } } }; },
  } };
  const auth = createNativeHaloAuth({ client: missing ? null : client, dialog, form, email,
    send, cancel, status, google, title, explanation, redirectTo: 'https://thehalomethod.co/my-halo/', challenge, agreement, accountMode, code, codeSection, verifyCode, oauthAgreements,
    schedule: (fn) => scheduled.push(fn),
    scheduleResend: (fn) => { resends.push(fn); return fn; },
    cancelResend: (fn) => { const i = resends.indexOf(fn); if (i >= 0) resends.splice(i, 1); } });
  return { auth, client, dialog, form, email, send, cancel, status, google, requests, oauth, agreement, title, explanation, resends, accountMode, code, codeSection, verifyCode, rpcCalls, verificationCalls,
    async tick() { await Promise.resolve(); await Promise.resolve(); },
    event(event, nextSession) { session = nextSession; callback(event, session); },
    flush() { while (scheduled.length) scheduled.shift()(); },
    failSession() { sessionError = new Error('PRIVATE-session'); },
    failSend() { sendError = new Error('PRIVATE-send'); },
    failSignOut() { signOutError = new Error('PRIVATE-signout'); },
    get unsubscribed() { return unsubscribed; },
  };
}

test('returning sign-in does not submit assent or create an account', async () => {
  const s = setup({ memberPolicies: true });
  const pending = s.auth.signIn();
  await s.tick();
  assert.equal(s.agreement.checked, false);
  s.email.value = 'returning@example.test';
  s.form.dispatchEvent(new Event('submit'));
  await s.tick();
  assert.deepEqual(s.requests[0].options, {
    emailRedirectTo: 'https://thehalomethod.co/my-halo/', shouldCreateUser: false,
  });
  s.auth.dispose();
  await assert.rejects(pending);
});

test('affirmative signup sends the policy versions and no optional consent', async () => {
  const s = setup({ memberPolicies: true });
  const pending = s.auth.signIn();
  await s.tick();
  s.email.value = 'new@example.test';
  s.agreement.checked = true;
  s.form.dispatchEvent(new Event('submit'));
  await s.tick();
  assert.deepEqual(s.requests[0].options, {
    emailRedirectTo: 'https://thehalomethod.co/my-halo/', shouldCreateUser: true,
    data: { halo_member_agreement: { accepted: true, terms: '2026-12-03.1', privacy: '2026-12-03.1' } },
  });
  s.auth.dispose();
  assert.equal(s.agreement.checked, false);
  await assert.rejects(pending);
});

test('existing session connects without dialog or OTP', async () => {
  const s = setup({ signedIn: true }); await s.auth.signIn();
  assert.equal(s.dialog.open, false); assert.equal(s.requests.length, 0);
  assert.equal(await s.auth.getAccessToken(), 'synthetic-access'); s.auth.dispose();
});

test('explicit invitation acceptance survives OTP callback without a second Join', async () => {
  const s = setup();
  const ticket = 'A'.repeat(43);
  const pending = s.auth.signIn({forPlan:true, invitationTicket:ticket});
  await s.tick();
  assert.match(s.explanation.textContent, /finish joining/);
  s.email.value = 'synthetic@example.test';
  s.form.dispatchEvent(new Event('submit'));
  await s.tick();
  assert.equal(s.requests[0].options.emailRedirectTo, 'https://thehalomethod.co/join/continue/' + ticket);
  assert.match(s.status.textContent, /no second Join/);
  assert.equal(s.requests[0].options.data?.email_summaries, undefined);
  s.event('SIGNED_IN', {access_token:'verified-access'});s.flush();
  await pending;s.auth.dispose();
});

test('untrusted invitation return values cannot change the callback destination', async () => {
  const s = setup();
  const pending = s.auth.signIn({invitationTicket:'https://evil.test/'});
  await s.tick();s.email.value='synthetic@example.test';s.form.dispatchEvent(new Event('submit'));await s.tick();
  assert.equal(s.requests[0].options.emailRedirectTo,'https://thehalomethod.co/my-halo/');
  s.auth.dispose();await assert.rejects(pending);
});
test('account email is read only for the token verified by My HALO', async () => {
  const s = setup();
  s.event('SIGNED_IN', { access_token: 'new-token', user: { email: 'member@example.test' } });
  assert.equal(await s.auth.getAccountEmail('previous-token'), null);
  assert.equal(await s.auth.getAccountEmail('new-token'), 'member@example.test');
  s.auth.dispose();
});
test('a stale sign-out event cannot override a newer valid session', () => {
  const s = setup({ signedIn:true });
  const events = [];
  s.auth.subscribe((value) => events.push(value));
  s.event('SIGNED_OUT', null);
  s.event('TOKEN_REFRESHED', { access_token:'fresh-token' });
  s.flush();
  assert.deepEqual(events, [true]);
  s.auth.dispose();
});
test('plan registration explains verification and waits for sign-in before resolving', async () => {
  const s = setup(); let resolved = false;
  const pending = s.auth.signIn({ forPlan:true }).then(() => { resolved = true; });
  await s.tick();
  assert.equal(s.title.textContent, 'Create your account or sign in');
  assert.match(s.explanation.textContent, /Once verified/);
  s.email.value = 'synthetic@example.test';
  s.form.dispatchEvent(new Event('submit'));
  await s.tick();
  assert.equal(s.requests.length, 1);
  assert.match(s.status.textContent, /write your card and start Day 1/);
  assert.match(s.status.textContent, /Spam or Junk/);
  assert.equal(resolved, false);
  s.event('SIGNED_IN', { access_token:'verified-access' }); s.flush();
  await pending;
  assert.equal(resolved, true);
  s.auth.dispose();
});
test('Google cannot bypass the member agreement flow', async () => {
  const s = setup({ memberPolicies:true }); const promise = s.auth.signIn(); await s.tick();
  s.google.dispatchEvent(new Event('click')); await s.tick();
  assert.equal(s.oauth.length, 0);
  assert.equal(s.send.disabled, false);
  s.auth.dispose(); await assert.rejects(promise);
});
test('Google uses the same fixed return URL and leaves email available after a provider error', async () => {
  const s = setup(); const promise = s.auth.signIn(); await s.tick();
  s.failSend();
  s.google.dispatchEvent(new Event('click'));
  s.google.dispatchEvent(new Event('click'));
  await s.tick();
  assert.deepEqual(s.oauth, [{ provider:'google', options:{ redirectTo:'https://thehalomethod.co/my-halo/' } }]);
  assert.equal(s.requests.length, 0);
  assert.match(s.status.textContent, /use your email/);
  assert.equal(s.google.disabled, false);
  assert.equal(s.send.disabled, false);
  s.auth.dispose(); await assert.rejects(promise);
});
test('explicit submission sends one link to the fixed return URL and clears on sign-in', async () => {
  const s = setup(); const promise = s.auth.signIn(); await s.tick();
  assert.equal(s.dialog.open, true); assert.equal(s.requests.length, 0);
  s.email.value = 'synthetic@example.test'; s.form.dispatchEvent(new Event('submit'));
  await s.tick(); s.form.dispatchEvent(new Event('submit')); await s.tick();
  assert.deepEqual(s.requests, [{ email: 'synthetic@example.test', options: {
    emailRedirectTo: 'https://thehalomethod.co/my-halo/' } }]);
  s.event('SIGNED_IN', { access_token: 'new-synthetic-access' });
  assert.equal(s.dialog.open, true); s.flush(); await promise;
  assert.equal(s.dialog.open, false); assert.equal(s.email.value, ''); s.auth.dispose();
});
test('cancel preserves no entered account data and rejects with AbortError', async () => {
  const s = setup(); const promise = s.auth.signIn(); await s.tick();
  s.email.value = 'synthetic@example.test'; s.cancel.dispatchEvent(new Event('click'));
  await assert.rejects(promise, { name: 'AbortError' });
  assert.equal(s.email.value, ''); assert.equal(s.requests.length, 0); s.auth.dispose();
});
test('Escape and closed dialog cancel pending sign-in', async () => {
  for (const event of ['cancel','close']) {
    const s = setup(); const promise = s.auth.signIn(); await s.tick();
    if (event === 'close') s.dialog.open = false;
    s.dialog.dispatchEvent(new Event(event, { cancelable: true }));
    await assert.rejects(promise, { name: 'AbortError' }); s.auth.dispose();
  }
});
test('invalid form does not call OTP', async () => {
  const s = setup(); const promise = s.auth.signIn(); await s.tick(); s.form.valid = false;
  s.email.value = 'bad'; s.form.dispatchEvent(new Event('submit')); await s.tick();
  assert.equal(s.requests.length, 0); s.auth.dispose(); await assert.rejects(promise);
});
test('Turnstile blocks OTP without a token and hands Supabase the one-time token', async () => {
  let token;
  let mounts = 0, removals = 0;
  const s = setup({ challenge: {
    mount() { mounts++; },
    takeToken() { const value = token; token = undefined; return value; },
    remove() { removals++; },
  } });
  const promise = s.auth.signIn(); await s.tick();
  s.email.value = 'synthetic@example.test'; s.form.dispatchEvent(new Event('submit'));
  await s.tick();
  assert.equal(mounts, 2);
  assert.equal(s.requests.length, 0);
  token = 'synthetic-single-use-token';
  s.form.dispatchEvent(new Event('submit')); await s.tick();
  assert.equal(s.requests[0].options.captchaToken, 'synthetic-single-use-token');
  assert.equal(removals, 1);
  s.auth.dispose(); await assert.rejects(promise);
});
test('upstream failures have fixed UI messages and allow retry', async () => {
  const s = setup(); const promise = s.auth.signIn(); await s.tick();
  s.email.value = 'synthetic@example.test'; s.failSend(); s.form.dispatchEvent(new Event('submit'));
  await s.tick(); assert.match(s.status.textContent, /could not send/);
  assert.ok(!s.status.textContent.includes('PRIVATE')); assert.equal(s.send.disabled, false);
  s.auth.dispose(); await assert.rejects(promise);
});
test('session and signout errors never expose upstream contents', async () => {
  const s = setup(); s.failSession(); await assert.rejects(s.auth.signIn(), /session unavailable/);
  await assert.rejects(s.auth.getAccessToken(), /session unavailable/);
  s.failSignOut(); await assert.rejects(s.auth.signOut(), /sign-out unavailable/); s.auth.dispose();
});
test('events are scheduled outside Auth callback and initial session is ignored', async () => {
  const s = setup(); const events = []; const remove = s.auth.subscribe((value) => events.push(value));
  s.event('INITIAL_SESSION', null); s.flush(); assert.deepEqual(events, []);
  s.event('TOKEN_REFRESHED', { access_token: 'refreshed' }); assert.deepEqual(events, []);
  s.flush(); s.event('SIGNED_OUT', null); s.flush(); assert.deepEqual(events, [true,false]);
  remove(); s.event('SIGNED_IN', { access_token: 'later' }); s.flush();
  assert.deepEqual(events, [true,false]); s.auth.dispose(); assert.equal(s.unsubscribed,true);
});
test('unconfigured host is example-only and no provider is touched', async () => {
  const s = setup({ missing:true }); assert.equal(s.auth.available,false);
  assert.equal(await s.auth.getAccessToken(),null); await assert.rejects(s.auth.signIn());
  await s.auth.signOut(); s.auth.dispose();
});
test('late scheduled events do nothing after disposal', () => {
  const s=setup(); const events=[]; s.auth.subscribe((value)=>events.push(value));
  s.event('SIGNED_IN',{access_token:'later'}); s.auth.dispose(); s.flush();
  assert.deepEqual(events,[]);
});

test('late OTP response after cancellation cannot reopen or rewrite a new dialog', async()=>{
  const s=setup(); let resolve;
  s.client.auth.signInWithOtp=()=>new Promise((yes)=>{resolve=yes;});
  const first=s.auth.signIn(); await s.tick(); s.email.value='synthetic@example.test';
  s.form.dispatchEvent(new Event('submit')); s.cancel.dispatchEvent(new Event('click'));
  await assert.rejects(first,{name:'AbortError'});
  const second=s.auth.signIn(); await s.tick(); const text=s.status.textContent;
  resolve({error:null}); await s.tick();
  assert.equal(s.status.textContent,text); assert.equal(s.email.disabled,false);
  s.auth.dispose(); await assert.rejects(second,{name:'AbortError'});
});


test('resend waits for cooldown and preserves invitation consent and return ticket', async () => {
  const s = setup({memberPolicies:true});
  const ticket='R'.repeat(43);
  const pending=s.auth.signIn({forPlan:true,invitationTicket:ticket});
  await s.tick();s.email.value='synthetic@example.test';s.agreement.checked=true;
  s.form.dispatchEvent(new Event('submit'));await s.tick();
  assert.equal(s.requests.length,1);assert.equal(s.send.disabled,true);
  s.form.dispatchEvent(new Event('submit'));await s.tick();assert.equal(s.requests.length,1);
  s.resends.shift()();assert.equal(s.send.disabled,false);
  assert.equal(s.send.textContent,'Send a new sign-in link');
  s.form.dispatchEvent(new Event('submit'));await s.tick();
  assert.equal(s.requests.length,2);assert.deepEqual(s.requests[1],s.requests[0]);
  assert.equal(s.send.disabled,true);assert.match(s.status.textContent,/most recent email/);
  s.auth.dispose();assert.equal(s.resends.length,0);await assert.rejects(pending);
});

test('a cancelled sign-in cannot be revived by its resend timer', async () => {
  const s=setup();const pending=s.auth.signIn();await s.tick();
  s.email.value='synthetic@example.test';s.form.dispatchEvent(new Event('submit'));await s.tick();
  const stale=s.resends[0];s.cancel.dispatchEvent(new Event('click'));await assert.rejects(pending);
  assert.equal(s.resends.length,0);stale();assert.equal(s.dialog.open,false);assert.equal(s.requests.length,1);
  s.auth.dispose();
});

test('new account explicitly validates age agreement before contacting Auth',async()=>{
 const s=setup({memberPolicies:true,explicitMode:true});const p=s.auth.signIn();await s.tick();s.email.value='new@example.test';
 s.form.dispatchEvent(new Event('submit'));await s.tick();assert.equal(s.requests.length,0);assert.match(s.status.textContent,/18 or older/);
 s.agreement.checked=true;s.email.value='bad@';s.form.dispatchEvent(new Event('submit'));await s.tick();assert.equal(s.requests.length,0);assert.match(s.status.textContent,/valid email/);
 s.email.value=' new@example.test ';s.form.dispatchEvent(new Event('submit'));await s.tick();assert.equal(s.requests[0].email,'new@example.test');s.auth.dispose();await assert.rejects(p);
});
test('explicit existing-account mode allows sign in without new signup assent',async()=>{
 const s=setup({memberPolicies:true,explicitMode:true});const p=s.auth.signIn();await s.tick();s.accountMode.value='signin';s.email.value='old@example.test';s.form.dispatchEvent(new Event('submit'));await s.tick();assert.equal(s.requests[0].options.shouldCreateUser,false);s.auth.dispose();await assert.rejects(p);
});
test('Google requires consent and preserves the explicit invitation return',async()=>{
 const s=setup({memberPolicies:true,explicitMode:true,oauthAgreements:true});const p=s.auth.signIn({invitationTicket:'G'.repeat(43)});await s.tick();s.google.dispatchEvent(new Event('click'));await s.tick();assert.equal(s.oauth.length,0);assert.match(s.status.textContent,/18 or older/);
 s.agreement.checked=true;s.google.dispatchEvent(new Event('click'));await s.tick();assert.equal(s.oauth[0].options.redirectTo,'https://thehalomethod.co/join/continue/'+'G'.repeat(43));s.auth.dispose();await assert.rejects(p);
});
test('Google identity stays blocked until versioned receipt succeeds and session refreshes',async()=>{
 const s=setup({memberPolicies:true,explicitMode:true,oauthAgreements:true,pendingGoogle:true});const p=s.auth.getAccessToken();await s.tick();assert.equal(s.dialog.open,true);assert.equal(s.title.textContent,'One last step');assert.equal(s.rpcCalls.length,0);
 s.agreement.checked=true;s.google.dispatchEvent(new Event('click'));await s.tick();assert.equal(await p,'synthetic-access');assert.deepEqual(s.rpcCalls,[{name:'halo_accept_member_agreement',input:{terms:'2026-12-03.1',privacy:'2026-12-03.1',accepted:true}}]);s.auth.dispose();
});
test('email backup code validates format and reports invalid or expired codes safely',async()=>{
 const s=setup({backupCodes:true});const p=s.auth.signIn({invitationTicket:'C'.repeat(43)});await s.tick();s.email.value='person@example.test';s.form.dispatchEvent(new Event('submit'));await s.tick();assert.equal(s.codeSection.hidden,false);
 s.code.value='abc';s.verifyCode.dispatchEvent(new Event('click'));await s.tick();assert.equal(s.verificationCalls.length,0);assert.match(s.status.textContent,/6–10 digit/);
 s.failSend();s.code.value='123456';s.verifyCode.dispatchEvent(new Event('click'));await s.tick();assert.deepEqual(s.verificationCalls,[{email:'person@example.test',token:'123456',type:'email'}]);assert.match(s.status.textContent,/invalid or expired/);assert.doesNotMatch(s.status.textContent,/PRIVATE/);s.auth.dispose();await assert.rejects(p);
});
