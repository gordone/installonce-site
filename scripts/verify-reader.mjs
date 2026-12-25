import assert from 'node:assert/strict';
import {readFileSync, existsSync} from "node:fs";
const get=p=>readFileSync("dist"+p+"index.html","utf8");
const release=JSON.parse(readFileSync("reader-release.json","utf8"));
const pages=Object.keys(release.files).filter(p=>p.endsWith("index.html")).map(p=>"/"+p.slice(0,-10));
assert.equal(pages.length,33);
assert.equal(pages.filter(x=>x.startsWith("/blueprints/")).length,18);
assert.equal(pages.filter(x=>x.startsWith("/start/")).length,7);
for(const path of pages){
 const page=get(path);
 assert.ok(page.includes("Content-Security-Policy") && page.includes("script-src 'self'") && page.includes("no-referrer"),path);
 assert.doesNotMatch(page,/unsafe-eval|unsafe-inline|<script[^>]*>[^<]|Continue as guest|What already happened\?|One identity|I finished the first chapter/i);
 for(const match of page.matchAll(/(?:href|src)="(\/[^"?#]*)/g)) assert.ok(existsSync("dist"+match[1]),match[1]);
}
assert.match(get("/"),/Sign up free/);
assert.match(get("/"),/Previous plans and invitations/);
assert.match(get("/my-halo/"),/reader-entry\.js/);
assert.match(get("/my-halo/"),/halo-signin-dialog/);
assert.match(get("/share/"),/Know someone/);
assert.match(get("/share/"),/href="\/share\/book\/"/);
assert.match(get("/share/book/"),/id="share-store"/);
assert.match(get("/method/"),/url=\/blueprints\//);
assert.match(get("/terms/"),/Version 2026-12-03.1/);
assert.match(get("/privacy/"),/Version 2026-12-03.1/);
for(const route of ["/join/","/admin/launch/","/share/","/app/","/community/","/my-halo/dashboard/","/settings/"])assert.ok(get(route).length>500,route);
const map=readFileSync("dist/sitemap.xml","utf8");
assert.doesNotMatch(map,/journal|callback|my-halo|blueprints|admin/);
assert.equal([...map.matchAll(/<loc>/g)].length,12);
console.log("Verified all 33 reader routes, protected page metadata, links, original plans, legal pages and sitemap.");
