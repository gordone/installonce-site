// Never send an invitation bearer in a URL query, analytics or third-party request.
const key = 'halo:pending-invitation:v1';
const token = new URLSearchParams(location.hash.slice(1)).get('invite');
if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
  let retained = false;
  for (const name of ['sessionStorage', 'localStorage']) {
    try {
      window[name].setItem(key, JSON.stringify({secret: token, at: Date.now()}));
      retained = true;
    } catch { /* Manual code entry remains available. */ }
  }
  history.replaceState({}, '', location.pathname);
  if (!retained) document.getElementById('invitation-status').textContent = 'Your browser cannot retain this link. After signing in, reopen the invitation or enter the invitation code in My HALO → 1·60·7 Invitations.';
} else if (location.hash) {
  history.replaceState({}, '', location.pathname);
  document.getElementById('invitation-status').textContent = 'This invitation link is incomplete. Ask for a new link or use the invitation code in My HALO.';
}
