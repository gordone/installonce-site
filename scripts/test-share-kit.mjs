import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {bookStores,bookLinks,bookStore,shareMessage} from '../src/lib/halo-book-links.mjs';

test('all eight stores keep the correct format ASINs on allowlisted Amazon hosts',()=>{
  for (const store of bookStores) {
    const links=bookLinks(store.id);
    assert.deepEqual(links.map(x=>x.asin),['B0HTTPFK1N','B0HTR3CBK4','B0HTM3F25K']);
    for (const link of links) {
      const url=new URL(link.href);
      assert.equal(url.origin,`https://www.amazon.${store.id}`);
      assert.equal(url.pathname,`/dp/${link.asin}`);
    }
  }
  for (const bad of [null,'evil.com','com/../../','co.uk?x=1','COM','']) assert.equal(bookStore(bad).id,'com');
});
test('country messages include the website, three matching formats and international hub',async()=>{
  for (const store of bookStores) {
    const message=shareMessage(store.id);
    assert.ok(message.startsWith('What would you change in seven days?'));
    assert.ok(message.includes('Write it on your card.'));
    assert.match(message,/https:\/\/thehalomethod.co\//);
    for(const link of bookLinks(store.id)) assert.ok(message.includes(link.href));
    assert.equal((await readFile(new URL(`../public/share/halo-message-${store.code}.txt`,import.meta.url),'utf8')).replaceAll('\r\n','\n'),message+'\n');
    assert.doesNotMatch(message,/#invite=|acceptance=|user_id|evidence|mailto:/);
  }
});
test('both public card variants and every country PDF are present and valid file types',async()=>{
  for(const variant of ['image','simple']) {
    const png=await readFile(new URL(`../public/share/halo-card-${variant}.png`,import.meta.url));
    assert.equal(png.subarray(1,4).toString(),'PNG');
    assert.equal(png.readUInt32BE(16),1080);
    assert.equal(png.readUInt32BE(20),1500);
    for(const store of bookStores) {
      const localizedPng=await readFile(new URL(`../public/share/halo-card-${variant}-${store.code}.png`,import.meta.url));
      assert.equal(localizedPng.subarray(1,4).toString(),'PNG');
      const path=new URL(`../public/share/halo-card-${variant}-${store.code}.pdf`,import.meta.url);
      assert.ok((await stat(path)).size>1000);
      assert.equal((await readFile(path)).subarray(0,5).toString(),'%PDF-');
    }
  }
});
