// Isolated first-party landing. No analytics, personal data or third-party scripts.
const pendingKey = 'halo:pending-invitation:v1';
const acceptanceKey = 'halo:invitation-acceptance:v2';
const status = document.getElementById('invitation-status');
const join = document.getElementById('join-invitation');
const api = document.querySelector('main').dataset.invitationApi;
const fragment = new URLSearchParams(location.hash.slice(1));
const short = /^\/j\/([A-Za-z0-9_-]{22})\/?$/.exec(location.pathname)?.[1];
let secret = short || fragment.get('invite');
if (!secret && location.pathname === '/join/' && !location.hash) {
  for (const name of ['sessionStorage', 'localStorage']) try {
    const pending = JSON.parse(window[name].getItem(pendingKey) || 'null');
    if (pending && /^(?:[A-Za-z0-9_-]{22}|[A-Za-z0-9_-]{43})$/.test(pending.secret)
      && Number.isFinite(pending.at) && pending.at <= Date.now() && Date.now() - pending.at < 3600000) {
      secret = pending.secret; break;
    }
  } catch { /* Expired/disabled storage never manufactures an invitation. */ }
}
const returnedTicket = /^\/join\/continue\/([A-Za-z0-9_-]{43})\/?$/.exec(location.pathname)?.[1] || fragment.get('acceptance');
// Supabase may supply an implicit fragment or a PKCE code. Retain both only for
// the first-party callback; never put acceptance in the query or send it externally.
const authFragment = location.hash;
const authCode = new URLSearchParams(location.search).get('code');
let ticket = null;
function retain(key, value) {
  let saved = false;
  for (const name of ['sessionStorage', 'localStorage']) try {
    window[name].setItem(key, JSON.stringify(value)); saved = true;
  } catch { /* The fragment handoff also works if storage is disabled. */ }
  return saved;
}
// Remove bearer material before any network request. Preview metadata stays generic.
history.replaceState({}, '', '/join/');
if (returnedTicket && /^[A-Za-z0-9_-]{43}$/.test(returnedTicket)) {
  retain(acceptanceKey, {ticket: returnedTicket, at: Date.now()});
  const continuation = new URLSearchParams(authFragment.slice(1));
  continuation.set('acceptance', returnedTicket);
  const target = new URL('/', location.origin);
  if (authCode) target.searchParams.set('code', authCode);
  target.hash = continuation.toString();
  location.replace(target.href);
} else if (secret && /^(?:[A-Za-z0-9_-]{22}|[A-Za-z0-9_-]{43})$/.test(secret) && api) {
  retain(pendingKey, {secret, at: Date.now()});
  // Show the kind of connection before accepting it. Opening never joins.
  let previewReady = false;
  async function checkPreview() {
    join.disabled = true;
    try {
      const response = await fetch(api + '/invitations/preview', {method:'POST', credentials:'omit', referrerPolicy:'no-referrer', headers:{'Content-Type':'application/json'}, body:JSON.stringify({secret})});
      if (!response.ok) throw Error();
      const result = await response.json();
      if (result.state !== 'available') { unavailable(result.state); return; }
      const context = document.getElementById('invitation-context');
      if (result.kind === 'pair') {
        context.textContent = 'A private connection with one friend. Your grids stay private unless you choose to share.';
        join.textContent = 'Connect and begin';
      } else if (result.kind === 'group') {
        context.textContent = 'Join “' + String(result.label || '').slice(0,40) + '”. Your HALO stays private. Share your grid only if you choose.';
        join.textContent = 'Join group';
      } else join.textContent = 'Join 1·60·7';
      previewReady = true; join.disabled = false; status.textContent = '';
    } catch { join.disabled=false;join.textContent='Retry invitation';status.textContent='We could not check this invitation. Retry before continuing.'; }
  }
  void checkPreview();
  join.addEventListener('click', async () => {
    if (!previewReady) { await checkPreview(); return; }
    join.disabled = true; status.textContent = 'Opening your invitation…';
    try {
      const response = await fetch(api + '/invitations/acceptance', {method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: {'Content-Type': 'application/json', 'X-HALO-Invitation': 'accept'}, body: JSON.stringify({secret})});
      if (!response.ok) throw Error();
      const result = await response.json();
      if (result.state !== 'available') { unavailable(result.state); return; }
      if (!/^[A-Za-z0-9_-]{43}$/.test(result.ticket)) throw Error();
      ticket = result.ticket;
      retain(acceptanceKey, {ticket, at: Date.now()});
      location.assign('/#acceptance=' + ticket);
    } catch { join.disabled = false; status.textContent = 'Could not continue. Tap Join to try again.'; }
  });
} else unavailable('invalid');
function unavailable(state) {
  join.disabled = true;
  status.textContent = ({expired:'This invitation has expired.',revoked:'This invitation was revoked.',full:'This invitation is full.',invalid:'This invitation link is incomplete or invalid.'})[state] || 'This invitation is unavailable.';
}
