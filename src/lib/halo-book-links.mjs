export const bookStores = Object.freeze([
  {id:'com', code:'us', label:'United States', short:'US'},
  {id:'co.uk', code:'uk', label:'United Kingdom', short:'UK'},
  {id:'ca', code:'ca', label:'Canada', short:'Canada'},
  {id:'com.au', code:'au', label:'Australia', short:'Australia'},
  {id:'de', code:'de', label:'Germany', short:'Germany'},
  {id:'fr', code:'fr', label:'France', short:'France'},
  {id:'it', code:'it', label:'Italy', short:'Italy'},
  {id:'es', code:'es', label:'Spain', short:'Spain'},
]);
export const bookFormats = Object.freeze([
  {label:'Hardcover', asin:'B0HTTPFK1N'},
  {label:'Paperback', asin:'B0HTR3CBK4'},
  {label:'Kindle', asin:'B0HTM3F25K'},
]);
export function bookStore(value) { return bookStores.find(store => store.id === value) || bookStores[0]; }
export function bookLinks(value) {
  const store = bookStore(value);
  return bookFormats.map(format => ({...format, href:`https://www.amazon.${store.id}/dp/${format.asin}`}));
}
export function shareMessage(value) {
  const store = bookStore(value);
  return `What would you change in seven days?\n\nChoose something important to you. Write it on your card. Start with one small action, then practice and learn for seven days.\n\nStart here: https://thehalomethod.co/\n\nThe book — ${store.label}:\n${bookLinks(store.id).map(link => `${link.label}: ${link.href}`).join('\n')}\n\nOther countries and formats: https://thehalomethod.co/book/`;
}
