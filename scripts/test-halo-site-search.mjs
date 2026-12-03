import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { searchSite } from '../src/lib/halo-site-search.mjs';
import { brandHaloShell } from '../src/lib/halo-shell-brand.mjs';

const entries = [
  { title: 'My HALO', keywords: 'sign in account practice emails', description: 'Open saved Identity Cards.' },
  { title: 'The HALO Method book', keywords: 'reader writing resources', description: 'Read about HALO.' },
  { title: 'Debt-Free', keywords: 'money repayments credit', description: 'Handle debt deliberately.' },
  { title: 'Rested', keywords: 'sleep bedtime', description: 'I am someone who protects my sleep.' },
];
const titles = (query) => searchSite(entries, query).map(({title}) => title);

test('matches exact titles, aliases, partial words and unordered terms', () => {
  assert.deepEqual(titles('Debt-Free'), ['Debt-Free']);
  assert.deepEqual(titles('  slEE '), ['Rested']);
  assert.deepEqual(titles('account sign in'), ['My HALO']);
  assert.deepEqual(titles('BOOK'), ['The HALO Method book']);
  assert.equal(titles('My Halo')[0], 'My HALO');
});

test('combines all words, ignores punctuation and does not guess at unmatched queries', () => {
  assert.deepEqual(titles('cRéDiT!!!'), ['Debt-Free']);
  for (const value of ['', '!!!', 'sleep account', 'service_role']) {
    assert.deepEqual(titles(value), []);
  }
});

test('both native headers provide a search link without leaving the current workspace', async () => {
  for (const name of ['halo-intelligence-body.html', 'halo-intelligence-free-body.html']) {
    const body = await readFile(new URL(`../src/generated/${name}`, import.meta.url), 'utf8');
    assert.match(brandHaloShell(body), /<header class="topbar">[^\n]*href="\/search\/" target="_blank"/);
  }
});
