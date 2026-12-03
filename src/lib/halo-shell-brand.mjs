export function brandHaloShell(html) {
  const wordmark = '<i class="native-halo-wordmark" aria-hidden="true"></i>';
  const mobileBrand = `<b class="native-halo-mobile" role="img" aria-label="HALO">${wordmark}</b>`;
  const search = '<a class="native-halo-search" href="/search/" target="_blank" rel="noopener noreferrer" title="Search HALO (opens in a new tab)" aria-label="Search HALO (opens in a new tab)"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg><span>Search</span></a>';
  return html
    .replace('<div class="row"><span id="connection">', `<div class="row">${search}<span id="connection">`)
    .replace('<div class="account"><span id="account-status">', `<div class="account">${search}<span id="account-status">`)
    .replace('>HALO<span>A little, every day.</span></button>',
      `>${wordmark}<span>1 identity &middot; 60 seconds &middot; 7 days</span></button>`)
    .replace('class="wordmark">MY HALO ',
      `class="wordmark">${mobileBrand}<b class="native-halo-product">MY HALO</b> `)
    .replace('<span class="halo-mark" aria-hidden="true"></span> HALO',
      '<i class="native-halo-wordmark" role="img" aria-label="HALO"></i>');
}
