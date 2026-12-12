import {bookStores, bookLinks, shareMessage} from '../src/lib/halo-book-links.mjs';
console.log(JSON.stringify(bookStores.map(store => ({...store, links:bookLinks(store.id), message:shareMessage(store.id)}))));
