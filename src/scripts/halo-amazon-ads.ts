// @ts-nocheck
import {supabase} from './halo-account';
import {markets,formats,parseReport,summarize,covered,converted,royaltyEstimate,csvExport} from '../lib/halo-amazon-ads.mjs';

const root=document.querySelector('#amazon-ads');
if(root){
 const $=s=>root.querySelector(s), board=$('[data-board]'),status=$('[data-status]'),filters=$('[data-filters]'),form=$('[data-import]');
 let epoch=0,request=0,identity=null,snapshot=null,pending=null;
 const today=()=>new Date().toISOString().slice(0,10), ago=n=>new Date(Date.now()-n*86400000).toISOString().slice(0,10);
 filters.elements.start.value=ago(29);filters.elements.end.value=today();
 const val=(f,k)=>f.elements.namedItem(k).value;
 const message=s=>status.textContent=s;
 const money=(n,c)=>n===null?'Unavailable':new Intl.NumberFormat('en-US',{style:'currency',currency:c}).format(n);
 const pct=n=>n===null?'—':`${(n*100).toFixed(2)}%`;
 const num=n=>n===null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
 function clearPreview(){pending=null;$('[data-preview]').hidden=true;$('[data-confirm]').checked=false;form.reset();}
 function clear(){epoch++;request++;identity=null;snapshot=null;clearPreview();board.hidden=true;for(const s of ['summary','countries','details','history','rate-list'])$(`[data-${s}]`).replaceChildren();$('[data-coverage]').textContent='';}
 function row(target,cells){const tr=document.createElement('tr');for(const text of cells){const td=document.createElement('td');td.textContent=String(text);tr.append(td);}target.append(tr);}
 function render(){
  if(!snapshot)return;const market=val(filters,'market'),{start,end}=snapshot.period;
  const selected=snapshot.facts.filter(r=>market==='all'||r.market===market),campaign=selected.filter(r=>r.kind==='campaign');
  const totals=summarize(campaign),base=market==='all'?converted(campaign,snapshot.fx):totals,currency=market==='all'?'USD':markets[market].currency;
  const present=snapshot.imports.some(i=>i.kind==='campaign'&&(market==='all'||i.market===market)&&i.starts_on<=end&&i.ends_on>=start);
  const full=Object.keys(markets).filter(m=>market==='all'||m===market).every(m=>covered(snapshot.imports,m,'campaign',start,end));
  $('[data-coverage]').textContent=`${full?'Complete imported campaign coverage.':'Partial or missing campaign coverage; totals include imported figures only.'} ${end>=ago(13)?'Includes provisional attribution (most recent 14 days).':'Outside the 14-day attribution window; subsequent corrections remain possible.'} ${market==='all'?'Monetary comparison uses supplied daily USD rates.':''}`;
  const summary=$('[data-summary]');summary.replaceChildren();
  const display=(value)=>present?value:'Awaiting reports';
  for(const [title,value] of [['Ad spend',display(money(base?.spend??null,currency))],['Attributed retail sales',display(money(base?.sales??null,currency))],['Orders / units',display(`${num(totals.orders)} / ${num(totals.units)}`)],['ACOS / ROAS',display(base?`${pct(base.sales>0?base.spend/base.sales:null)} / ${base.spend>0?num(base.sales/base.spend)+'×':'—'}`:'Awaiting exchange rates')]]){const card=document.createElement('article'),label=document.createElement('span'),strong=document.createElement('strong');label.textContent=title;strong.textContent=value;card.append(label,strong);summary.append(card);}
  const countries=$('[data-countries]');countries.replaceChildren();
  for(const m of Object.keys(markets).filter(m=>market==='all'||m===market)){
   const rows=campaign.filter(r=>r.market===m),t=summarize(rows),has=snapshot.imports.some(i=>i.market===m&&i.kind==='campaign'&&i.starts_on<=end&&i.ends_on>=start),c=markets[m].currency;
   row(countries,[markets[m].label,has?money(t.spend,c):'Awaiting report',has?money(t.sales,c):'Unavailable',has?`${t.orders} / ${t.units}`:'—',has?`${pct(t.acos)} / ${num(t.roas)}×`:'—',has?`${pct(t.ctr)} / ${money(t.cpc,c)} / ${pct(t.cvr)}`:'—',covered(snapshot.imports,m,'campaign',start,end)?'Complete':'Partial / missing']);
  }
  const detail=$('[data-details]');detail.replaceChildren();const groups=new Map();
  for(const r of selected){const key=JSON.stringify([r.market,r.kind,r.campaign_id,r.asin]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r);}
  for(const rows of groups.values()){const r=rows[0],t=summarize(rows),c=markets[r.market].currency,estimate=r.kind==='product'?royaltyEstimate(rows,snapshot.royalties):null;
   row(detail,[`${r.market} / ${r.kind}`,`${r.campaign}${r.asin?' · '+(formats[r.asin]||'Unknown format')+' · '+r.asin:''}`,money(t.spend,c),money(t.sales,c),t.units,r.kind==='product'?money(estimate?.royalties??null,c):'Use product report',r.kind==='product'?money(estimate?.contribution??null,c):'Use product report']);
  }
  for(const [selector,items,describe] of [
   ['history',snapshot.imports,i=>`${i.imported_at} · ${i.market} ${i.kind} · ${i.starts_on}–${i.ends_on} · ${i.row_count} rows · ${i.source_name}`],
   ['rate-list',[...snapshot.fx,...snapshot.royalties],i=>`${i.market} ${i.format||'USD per local unit'} · ${i.day} · ${i.amount??i.usd_per_unit} · ${i.source}`]
  ]){const list=$(`[data-${selector}]`);list.replaceChildren();for(const i of items.slice(0,100)){const li=document.createElement('li');li.textContent=describe(i);list.append(li);}if(items.length>100){const li=document.createElement('li');li.textContent=`Showing the latest 100 of ${items.length} records.`;list.append(li);}}
 }
 async function load(token=epoch){
  const serial=++request,start=val(filters,'start'),end=val(filters,'end');message('Loading Amazon Ads reports…');
  const {data,error}=await supabase.rpc('halo_amazon_ads_snapshot',{p_start:start,p_end:end});
  if(token!==epoch||serial!==request)return;
  if(error){snapshot=null;board.hidden=true;message('Amazon Ads reporting is unavailable. Staff access and the reporting migration must be enabled.');return;}
  snapshot={...data,period:{start,end}};board.hidden=false;render();message(`Reports loaded for ${start}–${end}. ${data.imports.length} import records. No automatic Amazon synchronization.`);
 }
 async function authenticate(session){clear();message('Sign in with a launch staff account to view reports.');if(!session||!supabase)return;identity=session.user.id;const token=epoch;
  const {data,error}=await supabase.from('halo_launch_staff').select('user_id').maybeSingle();if(token!==epoch)return;
  if(error||!data){message('Launch staff access required.');return;}await load(token);
 }
 if(supabase){let authEvent=0;supabase.auth.onAuthStateChange((_event,session)=>{const current=++authEvent;clear();window.setTimeout(()=>{if(current===authEvent)authenticate(session);},0);});const initial=authEvent;supabase.auth.getSession().then(({data})=>{if(initial===authEvent)authenticate(data.session);});}
 filters.addEventListener('submit',e=>{e.preventDefault();if(identity)load();});filters.elements.market.addEventListener('change',render);
 for(const button of root.querySelectorAll('[data-days]'))button.addEventListener('click',()=>{filters.elements.start.value=ago(Number(button.dataset.days)-1);filters.elements.end.value=today();if(identity)load();});
 form.addEventListener('input',()=>{pending=null;$('[data-preview]').hidden=true;});
 form.addEventListener('submit',async e=>{e.preventDefault();const token=epoch;pending=null;$('[data-preview]').hidden=true;
  try{const file=form.elements.file.files[0];if(!file||file.size>5242880)throw Error('Choose a CSV file of at most 5 MB.');const options=Object.fromEntries(new FormData(form));const text=await file.text();if(token!==epoch)return;const rows=parseReport(text,options);pending={options,rows,source:file.name.slice(0,180)};const t=summarize(rows);$('[data-preview-text]').textContent=`${rows.length} daily ${options.kind} rows · ${options.market} · ${options.start}–${options.end} · spend ${money(t.spend,markets[options.market].currency)} · sales ${money(t.sales,markets[options.market].currency)}. No data saved yet.`;$('[data-confirm]').checked=false;$('[data-preview]').hidden=false;message('Report validated. Confirm replacement to save.');}
  catch(error){message(error.message);}
 });
 $('[data-cancel]').addEventListener('click',()=>{clearPreview();message('Import cancelled. Saved reports unchanged.');});
 $('[data-save]').addEventListener('click',async()=>{
  if(!pending||!$('[data-confirm]').checked){message('Confirm that this is the complete report for the selected dates.');return;}
  const token=epoch,{rows,source,options}=pending,button=$('[data-save]');button.disabled=true;
  try{const {error}=await supabase.rpc('halo_amazon_ads_import',{p_market:options.market,p_kind:options.kind,p_start:options.start,p_end:options.end,p_source:source,p_rows:rows});if(token!==epoch)return;if(error)throw Error('Import failed. Saved report rows were not replaced. Check access and report values.');clearPreview();await load(token);}
  catch(error){if(token===epoch)message(error.message);}finally{button.disabled=false;}
 });
 $('[data-rates]').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget,token=epoch,kind=val(f,'kind'),start=val(f,'start'),button=f.querySelector('button');button.disabled=true;
  try{const {error}=await supabase.rpc('halo_amazon_ads_rates',{p_kind:kind,p_market:val(f,'market'),p_start:start,p_end:kind==='royalty'?start:val(f,'end'),p_value:Number(val(f,'value')),p_source:val(f,'source'),p_format:kind==='royalty'?val(f,'format'):null});if(token!==epoch)return;if(error)throw Error('Rate could not be saved. Check dates, market, value and source.');await load(token);}catch(error){if(token===epoch)message(error.message);}finally{button.disabled=false;}
 });
 $('[data-export]').addEventListener('click',()=>{if(!snapshot)return;const market=val(filters,'market'),blob=new Blob([csvExport(snapshot.facts.filter(r=>market==='all'||r.market===market))],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`halo-amazon-ads-${val(filters,'start')}-${val(filters,'end')}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),0);});
}
