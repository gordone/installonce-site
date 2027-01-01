// Keep Astro, the existing account app, invitations and all operations routes intact.
// Only the configured HALO deployment or an explicit local integration build gets
// the independently built reader distribution. No private source checkout on Render.
import { readFileSync, writeFileSync, readdirSync, cpSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const env=process.env;
const origin="https://thehalomethod.co";
const project="https://qahwqosklocjwbwstxsr.supabase.co";
const active=env.PUBLIC_SUPABASE_URL?.replace(/\/$/,"")===project || env.HALO_READER_TEST==="1";
if (!active || env.HALO_READER_DISABLED==="1") {
  console.log("Retaining original site routes.");
  process.exit(0);
}
const read=path=>readFileSync(path,"utf8");
const release="reader-release";
const manifest=JSON.parse(read("reader-release.json"));
const paths=Object.keys(manifest.files).sort();
const files=readdirSync(release,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>relative(release,join(f.parentPath,f.name)).replaceAll("\\","/")).sort();
assert.deepEqual(paths,files,"The reader release is incomplete or contains unexpected files.");
for (const path of paths) {
  assert.match(path,/^(?:(?:[.\w-]+\/)*index\.html|assets\/(?:[\w-]+\.(?:js|css|woff2)|pdf\.worker\.min-[\w-]+\.js)|licenses\/[\w-]+\.txt|dawn\.png|halo-cover\.jpg|halo-tutorial\.(?:mp4|jpg)|mark\.svg|reader-entry\.js)$/);
  const body=readFileSync(join(release,path));
  assert.equal(createHash("sha256").update(body).digest("hex"),manifest.files[path],path);
  if(/\.(html|js|css)$/.test(path)){
    assert.doesNotMatch(body.toString(),/sb_secret_[a-zA-Z0-9_-]+|GOCSPX-[a-zA-Z0-9_-]+|unit-test\.supabase\.co|\.chatgpt\.site|sourceMappingURL=/);
  }
}
const entry=paths.find(x=>/^assets\/index-.*\.js$/.test(x));
const script=read(join(release,entry));
assert.ok(script.includes(project)&&script.includes(origin)&&script.includes("sb_publishable_"));
const legacyPath="dist/my-halo/index.html";
const legacy=read(legacyPath);
assert.ok(legacy.includes("halo-signin-dialog") && legacy.includes('id="halo-signin-member-agreement"'),"Existing account and policy setup required");
assert.ok(!read("dist/terms/index.html").includes("Review draft. Not in effect."));
const csp="default-src 'none'; base-uri 'none'; form-action 'self'; connect-src 'self' "+project+"; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; media-src 'self'; object-src 'none'; frame-src 'none'; upgrade-insecure-requests";
const marketingCsp=csp.replace("script-src 'self'","script-src 'self' https://www.googletagmanager.com https://connect.facebook.net https://www.clarity.ms https://scripts.clarity.ms https://snap.licdn.com https://bzrcdn.openai.com")
.replace("connect-src 'self'", "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://bzrcdn.openai.com https://www.googletagmanager.com https://*.clarity.ms https://www.facebook.com https://www.google.com https://www.googleadservices.com https://*.doubleclick.net https://px.ads.linkedin.com https://px4.ads.linkedin.com https://www.linkedin.com https://bzr.openai.com")
.replace("img-src 'self'", "img-src 'self' https://*.google-analytics.com https://www.googletagmanager.com https://*.clarity.ms https://c.bing.com https://www.facebook.com https://www.google.com https://www.googleadservices.com https://*.doubleclick.net https://px.ads.linkedin.com https://px4.ads.linkedin.com https://www.linkedin.com https://bzr.openai.com");
const policy='<meta http-equiv="Content-Security-Policy" content="'+csp+'"/>';
for(const path of paths){
  const dest=join("dist",path);
  if(existsSync(dest) && !path.endsWith(".html"))assert.ok(readFileSync(dest).equals(readFileSync(join(release,path))),"Asset name collision: "+path);
  cpSync(join(release,path),dest);
  if(path.endsWith(".html")){
    const page=read(dest);
    assert.ok(page.includes('<meta name="referrer" content="no-referrer"')&&page.includes('rel="canonical"'));
    writeFileSync(dest,page.replace("<head>","<head>"+(["index.html","book/index.html","start/index.html"].includes(path)?policy.replace(csp,marketingCsp):policy)));
  }
}
// Process a pending reader OAuth code before the original deferred scripts.
writeFileSync(legacyPath,legacy.includes("/reader-entry.js") ? legacy : legacy.replace("<head>",'<head><script src="/reader-entry.js"></script>'));
assert.ok(read(legacyPath).includes('/reader-entry.js'));
writeFileSync("dist/method/index.html",'<!doctype html><html lang="en"><head>'+policy+'<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=/blueprints/"><title>HALO Blueprints</title></head><body><a href="/blueprints/">Open Blueprints</a></body></html>');
const discoverable=["/","/book/","/share/","/terms/","/privacy/",...paths.filter(x=>x.startsWith("start/")&&x.endsWith("index.html")).map(x=>"/"+x.slice(0,-10))];
writeFileSync("dist/sitemap.xml",'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+discoverable.map(p=>'<url><loc>'+origin+p+'</loc></url>').join("")+'</urlset>');
console.log("Published reader build "+manifest.commit+" alongside existing HALO routes.");
