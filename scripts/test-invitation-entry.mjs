import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync('src/scripts/invitation-entry.js','utf8');
function entry(hash,blocked=false){
 const saved=new Map(),status={textContent:''},history=[];
 const storage={setItem(k,v){if(blocked)throw Error('blocked');saved.set(k,JSON.parse(v));}};
 vm.runInNewContext(code,{URLSearchParams,Date,location:{hash,pathname:'/join/'},window:{sessionStorage:storage,localStorage:storage},history:{replaceState(...args){history.push(args);}},document:{getElementById(){return status;}}});
 return {saved,status,history};
}
test('valid bearer is retained in the exact bounded auth-handoff format and removed from URL',()=>{
 const r=entry('#invite='+'A'.repeat(43)),v=r.saved.get('halo:pending-invitation:v1');
 assert.equal(v.secret,'A'.repeat(43));assert.ok(Math.abs(Date.now()-v.at)<1000);
 assert.deepEqual(Object.keys(v).sort(),['at','secret']);assert.equal(r.history[0][2],'/join/');
});
test('invalid bearer is not stored; disabled storage provides manual-code recovery',()=>{
 assert.equal(entry('#invite=invalid').saved.size,0);
 const r=entry('#invite='+'A'.repeat(43),true);
 assert.equal(r.saved.size,0);assert.match(r.status.textContent,/invitation code/);assert.equal(r.history[0][2],'/join/');
});
test('landing metadata and content contain only generic invitation information',()=>{
 const html=readFileSync('src/components/InvitationLandingLegacy.astro','utf8');
 assert.match(html,/noindex,nofollow/);assert.match(html,/no-referrer/);
 assert.match(html,/https:\/\/thehalomethod.co\/invitation-preview.png/);
 assert.doesNotMatch(html,/posthog|supabase|googletag|PRIVATE OBSERVATION/);
});
