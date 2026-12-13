// Read only bounded error categories. Never display/log provider descriptions or tokens.
export function signInLinkFailure(hash) {
  const values = new URLSearchParams((hash || '').replace(/^#/, ''));
  if (values.get('error_code') !== 'otp_expired' && values.get('error') !== 'access_denied') return null;
  const ticket = values.get('acceptance');
  return Object.freeze({ invitationTicket: /^[A-Za-z0-9_-]{43}$/.test(ticket || '') ? ticket : null });
}
export function removeSignInError(url) {
  const clean = new URL(url);
  const hash = new URLSearchParams(clean.hash.slice(1));
  for (const key of ['error','error_code','error_description']) {
    hash.delete(key); clean.searchParams.delete(key);
  }
  clean.hash = hash.toString();
  return clean.pathname + clean.search + clean.hash;
}
