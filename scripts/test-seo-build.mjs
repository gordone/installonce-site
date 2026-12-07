import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const sitemap = readFileSync('dist/sitemap.xml', 'utf8');
const paths = [...sitemap.matchAll(/<loc>https:\/\/thehalomethod.co([^<]*)<\/loc>/g)].map(match => match[1]);
assert.equal(new Set(paths).size, paths.length);
assert.equal(paths.filter(path => path.startsWith('/blueprints/')).length, 17);
for (const path of paths) {
  assert.doesNotMatch(path, /my-halo|admin|settings|community|api/);
  const file = `dist${path}index.html`;
  assert.ok(existsSync(file), `Sitemap target missing: ${path}`);
  const html = readFileSync(file, 'utf8');
  assert.ok(html.includes(`rel="canonical" href="https://thehalomethod.co${path}"`));
  assert.match(html, /property="og:title"/);
  assert.match(html, /name="twitter:card" content="summary_large_image"/);
  assert.doesNotMatch(html, /name="robots" content="noindex/);
}
assert.match(readFileSync('dist/robots.txt','utf8'), /Sitemap: https:\/\/thehalomethod.co\/sitemap.xml/);
assert.match(readFileSync('dist/my-halo/index.html','utf8'), /name="robots" content="noindex,nofollow"/);
console.log(`SEO verified: ${paths.length} canonical public URLs; private app routes excluded`);
