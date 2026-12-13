import { memberOtpOptions } from '../lib/halo-member-policies.mjs';

/** Supabase session bridge. UI methods never assert an owner or log account data. */
export function createNativeHaloAuth({ client, dialog, form, email, send, cancel, status, redirectTo, challenge = null, agreement = null, google = null, title = null, explanation = null,
  schedule = (callback) => setTimeout(callback, 0),
  scheduleResend = (callback) => { const timer = setTimeout(callback, 60000); timer.unref?.(); return timer; },
  cancelResend = (timer) => clearTimeout(timer) }) {
  const listeners = new Set();
  let pending = null;
  let disposed = false;
  let resendTimer = null;
  const sendLabel = send.textContent;
  function clearResend() { if (resendTimer !== null) cancelResend(resendTimer); resendTimer = null; }
  function resetAgreement() {
    if (agreement) { agreement.checked = false; agreement.disabled = false; }
  }
  function finish(accepted) {
    const current = pending;
    if (!current) return;
    pending = null;
    clearResend(); send.textContent = sendLabel;
    challenge?.remove();
    resetAgreement();
    email.value = ''; email.disabled = false; send.disabled = false; status.textContent = '';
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
    if (agreement || !current || current.sending) return;
    current.sending = true;
    google.disabled = true; send.disabled = true; email.disabled = true;
    status.textContent = 'Opening Google sign-in…';
    try {
      const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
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
    if (!current || current.sending || current.sent || !form.reportValidity()) return;
    const address = email.value.trim();
    if (!address || address.length > 254) return;
    const captchaToken = challenge?.takeToken();
    if (challenge && !captchaToken) {
      status.textContent = 'Complete verification, then try again.';
      void challenge.mount();
      return;
    }
    current.sending = true; send.disabled = true; email.disabled = true;
    if (agreement) agreement.disabled = true;
    status.textContent = 'Sending your sign-in link…';
    try {
      const { error } = await client.auth.signInWithOtp({ email: address,
        options: { emailRedirectTo: current.invitationTicket
          ? new URL('/join/continue/' + current.invitationTicket, redirectTo).href : redirectTo,
          ...memberOtpOptions(agreement), ...(captchaToken ? { captchaToken } : {}) } });
      if (pending !== current) return;
      if (error) throw new Error();
      challenge?.remove();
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
        send.textContent = 'Send a new sign-in link';
        send.disabled = false;
        void challenge?.mount();
      });
    } catch {
      if (pending !== current) return;
      current.sending = false; send.disabled = false; email.disabled = false;
      if (agreement) agreement.disabled = false;
      challenge?.remove();
      void challenge?.mount();
      status.textContent = 'We could not send the sign-in link. Please try again.';
    }
  }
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
      const signedIn = !!session?.access_token;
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
      if (data.session?.access_token) return;
      if (pending) return pending.promise;
      let resolve, reject;
      const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
      pending = { promise, resolve, reject, sending: false, sent: false, forPlan,
        invitationTicket: typeof invitationTicket === 'string' && /^[A-Za-z0-9_-]{43}$/.test(invitationTicket) ? invitationTicket : null };
      email.value = ''; email.disabled = false; send.disabled = false;
      resetAgreement();
      if (title) title.textContent = forPlan ? 'Create your account or sign in' : 'Sign in to HALO';
      if (explanation) explanation.textContent = pending.invitationTicket
        ? 'Enter your email to finish joining your friend. Your identity stays private.'
        : forPlan
        ? 'Enter your email to get a secure sign-in link. Once verified, you can write your own card and build a plan.'
        : 'We’ll email you a secure link that verifies your address and signs you in.';
      status.textContent = '';
      dialog.showModal(); email.focus();
      void challenge?.mount();
      return promise;
    },
    async getAccessToken() {
      if (!client || disposed) return null;
      const { data, error } = await client.auth.getSession();
      if (error) throw new Error('Account session unavailable');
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
      google?.removeEventListener('click', onGoogle);
    },
  });
}
