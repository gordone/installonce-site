import { memberOtpOptions } from '../lib/halo-member-policies.mjs';

/** Supabase session bridge. UI methods never assert an owner or log account data. */
export function createNativeHaloAuth({ client, dialog, form, email, send, cancel, status, redirectTo, challenge = null, agreement = null, google = null, title = null, explanation = null, entry = null, accountMode = null, code = null, codeSection = null, verifyCode = null, oauthAgreements = false,
  schedule = (callback) => setTimeout(callback, 0),
  scheduleResend = (callback) => { const timer = setTimeout(callback, 60000); timer.unref?.(); return timer; },
  cancelResend = (timer) => clearTimeout(timer) }) {
  const listeners = new Set();
  let pending = null;
  let disposed = false;
  let resendTimer = null;
  const sendLabel = send.textContent;
  function feedback(text, error = false, field = null) {
    status.textContent = text; if(status.dataset)status.dataset.error=String(error);
    email.removeAttribute?.('aria-invalid'); agreement?.removeAttribute?.('aria-invalid'); code?.removeAttribute?.('aria-invalid');
    if(error && field){field.setAttribute?.('aria-invalid','true');field.focus();}
  }
  function validAgreement(){
    if(agreement && accountMode?.value==='create' && !agreement.checked){feedback('To create an account, confirm that you are 18 or older and agree to the Terms of Service and acknowledge the Privacy Notice.',true,agreement);return false;}
    return true;
  }
  const needsAgreement = session => session?.user?.app_metadata?.halo_terms_pending === true;
  function returnUrl(current){return current.invitationTicket ? new URL('/join/continue/'+current.invitationTicket,redirectTo).href : redirectTo;}
  async function confirmCode(){
    const current=pending;if(!current || current.verifying || !current.address)return;
    const token=code?.value.trim();if(!/^[0-9]{6,10}$/.test(token || '')){feedback('Enter the 6–10 digit code from your newest HALO email.',true,code);return;}
    current.verifying=true;verifyCode.disabled=true;feedback('Confirming your email…');
    try{const {error}=await client.auth.verifyOtp({email:current.address,token,type:'email'});if(error)throw Error();}
    catch{if(pending===current)feedback('That code is invalid or expired. Check the newest email or request a new one.',true,code);}
    finally{if(pending===current){current.verifying=false;verifyCode.disabled=false;}}
  }
  function clearResend() { if (resendTimer !== null) cancelResend(resendTimer); resendTimer = null; }
  function resetAgreement() {
    if (agreement) { agreement.checked = false; agreement.disabled = false; }
  }
  function finish(accepted) {
    const current = pending;
    if (!current) return;
    pending = null;
    clearResend(); send.textContent = sendLabel;send.hidden=false;if(entry)entry.hidden=false;
    challenge?.remove();
    resetAgreement();
    email.value = ''; email.disabled = false; send.disabled = false; status.textContent = '';
    if(code){code.value='';code.disabled=false;}if(codeSection)codeSection.hidden=true;if(verifyCode)verifyCode.disabled=false;
    if (google) google.disabled = false;
    if (dialog.open) dialog.close();
    if (accepted) current.resolve();
    else current.reject(new DOMException('Sign-in cancelled', 'AbortError'));
  }
  function onClose() { if (!dialog.open) finish(false); }
  function onCancel(event) { event.preventDefault(); finish(false); }
  function onCancelButton() { finish(false); }
  async function onGoogle() {
    const current = pending;
    if (!current || current.sending || (agreement && !oauthAgreements)) return;
    if(agreement && !agreement.checked){feedback('Confirm that you are 18 or older and agree to the Terms of Service and acknowledge the Privacy Notice before continuing with Google.',true,agreement);return;}
    if(current.consentOnly){
      current.sending=true;google.disabled=true;feedback('Saving your agreement…');
      try{const {error}=await client.rpc('halo_accept_member_agreement',{terms:'2026-12-03.1',privacy:'2026-12-03.1',accepted:true});if(error)throw Error();const refreshed=await client.auth.refreshSession();if(refreshed.error || needsAgreement(refreshed.data.session))throw Error();finish(true);for(const listener of listeners)listener(true);}
      catch{if(pending===current){current.sending=false;google.disabled=false;feedback('Your agreement could not be saved. Please try again.',true);}}return;
    }
    current.sending = true;
    google.disabled = true; send.disabled = true; email.disabled = true;
    feedback('Opening Google sign-in…');
    try {
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: returnUrl(current) } });
      if (error) throw new Error();
    } catch {
      if (pending !== current) return;
      current.sending = false;
      google.disabled = false; send.disabled = current.sent; email.disabled = current.sent;
      status.textContent = 'Google sign-in could not start. Try again or use your email.';
    }
  }
  async function onSubmit(event) {
    event.preventDefault();
    const current = pending;
    if (!current || current.sending || current.sent) return;
    if(current.consentOnly){await onGoogle();return;}
    if(!validAgreement())return;
    email.value=email.value.trim();
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value) || email.value.length>254){feedback('Enter a valid email address, such as name@example.com.',true,email);return;}
    if(!form.reportValidity()){feedback('Check the highlighted fields and try again.',true);return;}
    const address = email.value.trim();
    if (!address || address.length > 254) return;
    const captchaToken = challenge?.takeToken();
    if (challenge && !captchaToken) {
      status.textContent = 'Complete verification, then try again.';
      void challenge.mount();
      return;
    }
    current.address=address;current.sending = true; send.disabled = true; email.disabled = true;
    if (agreement) agreement.disabled = true;
    feedback('Sending your sign-in link…');
    try {
      const { error } = await client.auth.signInWithOtp({ email: address,
        options: { emailRedirectTo: current.invitationTicket
          ? new URL('/join/continue/' + current.invitationTicket, redirectTo).href : redirectTo,
          ...(accountMode?.value==='signin' ? {shouldCreateUser:false} : memberOtpOptions(agreement)), ...(captchaToken ? { captchaToken } : {}) } });
      if (pending !== current) return;
      if (error) throw new Error();
      challenge?.remove();
      if(codeSection){codeSection.hidden=false;if(entry)entry.hidden=true;if(google)google.hidden=true;send.hidden=true;if(title)title.textContent="Check your email";if(explanation)explanation.textContent="Confirm your email to continue. Use the button in your HALO email or enter its backup code below.";}
      current.sent = true;
      current.sending = false;
      status.textContent = current.invitationTicket
        ? 'Check your inbox, Spam or Junk folder for your sign-in email. Open your secure link to finish joining—no second Join needed.'
        : current.forPlan
        ? 'Check your inbox, Spam or Junk folder for your sign-in email. Open the link to sign in, write your card and start Day 1.'
        : 'Check your inbox, Spam or Junk folder for your sign-in email. Open the link in this browser to verify your email, then return to this tab to pick up your card.';
      status.textContent += ' Use the most recent email. If it does not arrive, you can request a new link after one minute.';
      clearResend();
      resendTimer = scheduleResend(() => {
        resendTimer = null;
        if (disposed || pending !== current || !current.sent) return;
        current.sent = false;
        send.textContent = 'Send a new sign-in link';send.hidden=false;
        send.disabled = false;
        void challenge?.mount();
      });
    } catch {
      if (pending !== current) return;
      current.sending = false; send.disabled = false; email.disabled = false;
      if (agreement) agreement.disabled = false;
      challenge?.remove();
      void challenge?.mount();
      feedback('We could not send your email. New here? Choose “I’m new to HALO” and confirm the age and agreement box. Otherwise, try again shortly.',true);
    }
  }
  verifyCode?.addEventListener('click',confirmCode);
  form.addEventListener('submit', onSubmit);
  dialog.addEventListener('cancel', onCancel);
  dialog.addEventListener('close', onClose);
  cancel.addEventListener('click', onCancelButton);
  google?.addEventListener('click', onGoogle);
  let eventRevision = 0;
  const subscription = client?.auth.onAuthStateChange((event, session) => {
    if (event === 'INITIAL_SESSION') return;
    if (!['SIGNED_IN', 'SIGNED_OUT', 'TOKEN_REFRESHED', 'USER_UPDATED'].includes(event)) return;
    // Supabase's callback stays synchronous; session reads happen after its lock releases.
    const revision = ++eventRevision;
    schedule(() => {
      if (disposed || revision !== eventRevision) return;
      const signedIn = !!session?.access_token && !needsAgreement(session);
      if (signedIn) finish(true);
      if (signedIn || event === 'SIGNED_OUT') for (const listener of listeners) listener(signedIn);
    });
  })?.data?.subscription;
  return Object.freeze({
    available: !!client,
    autoConnect: true,
    async signIn({ forPlan = false, invitationTicket = null } = {}) {
      if (!client || disposed) throw new Error('Account sign-in unavailable');
      const { data, error } = await client.auth.getSession();
      if (error) throw new Error('Account session unavailable');
      if (data.session?.access_token && !needsAgreement(data.session)) return;
      if (pending) return pending.promise;
      let resolve, reject;
      const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
      pending = { promise, resolve, reject, sending: false, sent: false, forPlan,
        invitationTicket: typeof invitationTicket === 'string' && /^[A-Za-z0-9_-]{43}$/.test(invitationTicket) ? invitationTicket : null };
      if(entry)entry.hidden=false;if(google)google.hidden=false;
      if(accountMode)accountMode.value='create';
      if(codeSection)codeSection.hidden=true;
      email.value = ''; email.disabled = false; send.disabled = false;
      resetAgreement();
      if (title) title.textContent = forPlan ? 'Create your account or sign in' : 'Sign in to HALO';
      if (explanation) explanation.textContent = pending.invitationTicket
        ? 'Enter your email to finish joining your friend. Your identity stays private.'
        : forPlan
        ? 'Enter your email to get a secure sign-in link. Once verified, you can write your own card and build a plan.'
        : 'We’ll email you a secure link that verifies your address and signs you in.';
      if(needsAgreement(data.session)){
        pending.consentOnly=true;email.disabled=true;send.hidden=true;
        if(title)title.textContent='One last step';if(explanation)explanation.textContent='Confirm your age and agreement to start your private HALO. No practice data is available until you finish.';
        if(google){google.hidden=false;google.disabled=false;google.textContent='Agree and continue';}
      }else{send.hidden=false;if(google)google.textContent='Continue with Google';}
      status.textContent = '';
      dialog.showModal(); (pending.consentOnly ? agreement : email)?.focus();
      void challenge?.mount();
      return promise;
    },
    async getAccessToken() {
      if (!client || disposed) return null;
      const { data, error } = await client.auth.getSession();
      if (error) throw new Error('Account session unavailable');
      if(needsAgreement(data.session)){await this.signIn({forPlan:true});return this.getAccessToken();}
      return data.session?.access_token || null;
    },
    async getAccountEmail(verifiedToken) {
      if (!client || disposed || !verifiedToken) return null;
      const { data, error } = await client.auth.getSession();
      return !error && data.session?.access_token === verifiedToken ? data.session.user?.email || null : null;
    },
    async signOut() {
      if (!client || disposed) return;
      const { error } = await client.auth.signOut();
      if (error) throw new Error('Account sign-out unavailable');
    },
    subscribe(callback) { listeners.add(callback); return () => listeners.delete(callback); },
    dispose() {
      if (disposed) return;
      disposed = true; finish(false); listeners.clear(); subscription?.unsubscribe();
      form.removeEventListener('submit', onSubmit); dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('close', onClose); cancel.removeEventListener('click', onCancelButton);
      google?.removeEventListener('click', onGoogle);verifyCode?.removeEventListener('click',confirmCode);
    },
  });
}
