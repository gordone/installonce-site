import {bookStore, bookLinks, shareMessage} from '../lib/halo-book-links.mjs';
const store = document.querySelector('#share-store');
const message = document.querySelector('#share-message');
const status = document.querySelector('#share-status');
function update() {
  const current = bookStore(store.value);
  for (const link of bookLinks(current.id)) document.querySelector(`[data-share-format="${link.asin}"]`).href = link.href;
  document.querySelectorAll('[data-share-pdf]').forEach(link => { link.href = `/share/halo-card-${link.dataset.sharePdf}-${current.code}.pdf`; });
  document.querySelectorAll('[data-share-image]').forEach(link => { link.href = `/share/halo-card-${link.dataset.shareImage}-${current.code}.png`; });
  document.querySelectorAll('[data-share-preview]').forEach(image => { image.src = `/share/halo-card-${image.dataset.sharePreview}-${current.code}.png`; });
  message.value = shareMessage(current.id);
  document.querySelector('#email-share-message').href = `mailto:?subject=${encodeURIComponent('What would you change in seven days?')}&body=${encodeURIComponent(message.value)}`;
  document.querySelector('#download-share-message').href = `/share/halo-message-${current.code}.txt`;
  status.textContent = `Links and PDFs use Amazon.${current.id}.`;
}
const params = new URLSearchParams(location.search);
store.value = bookStore(params.get('store')).id;
store.addEventListener('change', update);
update();
const copy = document.querySelector('#copy-share-message');
copy.hidden = false;
copy.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(message.value); status.textContent = 'Message copied. Paste it into your text or email.'; }
  catch { message.focus(); message.select(); status.textContent = 'Select and copy the message above.'; }
});
document.querySelectorAll('[data-share-card]').forEach(button => {
  button.hidden = !navigator.share;
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const current = bookStore(store.value);
      const response = await fetch(`/share/halo-card-${button.dataset.shareCard}-${current.code}.png`);
      if (!response.ok) throw Error('Download unavailable');
      const file = new File([await response.blob()], `halo-card-${button.dataset.shareCard}.png`, {type:'image/png'});
      const content = {title:'The HALO Method', text:message.value};
      if (navigator.canShare?.({files:[file]})) await navigator.share({...content, files:[file]});
      else await navigator.share({...content, url:'https://thehalomethod.co/share/'});
      status.textContent = 'Share sheet opened. Your messaging app controls what is included.';
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = 'Use Download image and Copy message to share this card.';
    } finally { button.disabled = false; }
  });
});
