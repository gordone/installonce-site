import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const code=readFileSync('src/scripts/invitation-entry-v22.js','utf8');
async function run({path='/j/'+'A'.repeat(22),hash='',search='',blocked=false,state='available'}={}) {
  const saved=new Map(),requests=[],destinations=[],history=[];
  const status={textContent:''},join={disabled:false,addEventListener(_,fn){this.click=fn;}};
  const storage={setItem(k,v){if(blocked)throw Error();saved.set(k,JSON.parse(v));}};
  vm.runInNewContext(code,{URL,URLSearchParams,Date,
    window:{sessionStorage:storage,localStorage:storage},
    location:{pathname:path,hash,search,origin:'https://thehalomethod.co',replace(v){destinations.push(v);},assign(v){destinations.push(v);}},
    history:{replaceState(...args){history.push(args);}},
    document:{getElementById(id){return id==='join-invitation'?join:status;},querySelector(){return {dataset:{invitationApi:'https://api.halo.test'}};}},
    async fetch(url,options){requests.push({url,...options});return {ok:true,async json(){return url.endsWith('/acceptance')?{state,ticket:'T'.repeat(43)}:{state};}};},
  });
  await new Promise(resolve=>setImmediate(resolve));
  return {saved,requests,destinations,history,status,join};
}
test('short links preview without joining; one explicit Join issues acceptance',async()=>{
  const r=await run();assert.equal(r.requests.length,1);assert.match(r.requests[0].url,/preview$/);
  assert.equal(r.destinations.length,0);assert.equal(r.history[0][2],'/join/');
  assert.equal(r.saved.has('halo:invitation-acceptance:v2'),false);
  await r.join.click();assert.equal(r.requests.length,2);
  assert.equal(r.requests[1].headers['X-HALO-Invitation'],'accept');
  assert.equal(r.saved.get('halo:invitation-acceptance:v2').ticket,'T'.repeat(43));
  assert.equal(r.destinations[0],'/#acceptance='+'T'.repeat(43));
});
test('legacy links and blocked storage retain a fragment handoff',async()=>{
  const r=await run({path:'/join/',hash:'#invite='+'A'.repeat(43),blocked:true});
  await r.join.click();assert.equal(r.saved.size,0);assert.match(r.destinations[0],/^\/#acceptance=/);
});
test('callback restores explicit intent in a fresh browser, without another Join',async()=>{
  const r=await run({path:'/join/continue/'+'T'.repeat(43),hash:'#access_token=synthetic&token_type=bearer'});
  assert.equal(r.requests.length,0);assert.equal(r.destinations.length,1);
  const target=new URL(r.destinations[0]);assert.equal(target.origin,'https://thehalomethod.co');
  assert.match(target.hash,/acceptance=/);assert.match(target.hash,/access_token=synthetic/);
});
test('expired and revoked links cannot proceed',async()=>{
  for(const state of ['expired','revoked','full','invalid']){
    const r=await run({state});assert.equal(r.join.disabled,true);assert.equal(r.destinations.length,0);
    assert.equal(r.saved.has('halo:invitation-acceptance:v2'),false);
  }
});
test('malformed links do not issue requests or carry attacker redirects',async()=>{
  const r=await run({path:'/j/https://evil.test',hash:'#invite=bad'});
  assert.equal(r.requests.length,0);assert.equal(r.join.disabled,true);assert.equal(r.destinations.length,0);
});
