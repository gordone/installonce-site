export const markets = Object.freeze({US:{label:'United States',currency:'USD'},UK:{label:'United Kingdom',currency:'GBP'},CA:{label:'Canada',currency:'CAD'},AU:{label:'Australia',currency:'AUD'}});
export const formats = Object.freeze({B0HTTPFK1N:'hardcover',B0HTR3CBK4:'paperback',B0HTM3F25K:'kindle'});
const normalize = value => value.toLowerCase().replace(/\(formerly.*$/,'').replace(/[^a-z0-9]/g,'');
const aliases = {
  day:['date','day'],campaign_id:['campaignid'],campaign:['campaignname','campaign'],ad_group:['adgroupid','adgroupname','adgroup'],asin:['advertisedasin','asin'],
  impressions:['impressions'],clicks:['clicks'],spend:['spend','cost'],orders:['purchases','orders','14daytotalorders','14dayorders'],units:['unitssold','units','14daytotalunits','14daytotalunitssold'],sales:['sales','14daytotalsales','14daysales'],currency:['currency','currencycode'],
};
export function csvRows(text) {
  if(typeof text!=='string'||text.length>5*1024*1024) throw Error('Use a CSV file smaller than 5 MB.');
  const rows=[];let row=[],field='',quoted=false,closed=false;
  text=text.replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++) {
    const c=text[i];
    if(quoted) {if(c==='"'&&text[i+1]==='"'){field+='"';i++;}else if(c==='"'){quoted=false;closed=true;}else field+=c;}
    else if(c==='"'&&!field&&!closed) quoted=true;
    else if(c===','||c==='\n'||c==='\r') {
      row.push(field);field='';closed=false;
      if(c!==','){if(c==='\r'&&text[i+1]==='\n')i++;if(row.some(x=>x.trim()))rows.push(row);row=[];}
    } else {if(closed&&!/\s/.test(c))throw Error('Invalid CSV quoting.');if(!closed)field+=c;}
    if(rows.length>5001||field.length>10000)throw Error('Report exceeds 5,000 rows or contains an oversized field.');
  }
  if(quoted)throw Error('Unclosed quote in CSV.');
  row.push(field);if(row.some(x=>x.trim()))rows.push(row);
  if(rows.length<2||rows.length>5001)throw Error('Provide a header and 1–5,000 daily report rows.');
  if(rows.some(r=>r.length!==rows[0].length))throw Error('CSV rows have different column counts. Save the report as comma-separated CSV.');
  return rows;
}
export function reportDate(value, order='iso') {
  let match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value).trim()), y,m,d;
  if(match)[,y,m,d]=match;
  else if((match=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(value).trim()))&&['mdy','dmy'].includes(order)) {
    y=match[3];m=match[order==='mdy'?1:2];d=match[order==='mdy'?2:1];
  } else if((match=/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/.exec(String(value).trim()))) {
    y=match[3];m=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(match[1].slice(0,3).toLowerCase())+1;d=match[2];
  } else throw Error('Use daily dates in YYYY-MM-DD, English named-month form, or select the matching slash-date format.');
  const date=`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  if(!m||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('Invalid report date.');
  return date;
}
export function reportNumber(value,{integer=false,decimal='dot',currency='USD'}={}) {
  let raw=String(value).trim();
  const prefix={USD:/^(?:USD|US\$|\$)\s*/,GBP:/^(?:GBP|£)\s*/,CAD:/^(?:CAD|CA\$|C\$|\$)\s*/,AUD:/^(?:AUD|AU\$|A\$|\$)\s*/}[currency];
  raw=raw.replace(prefix,'');
  const pattern=decimal==='comma'?/^(?:\d+|\d{1,3}(?:[. ]\d{3})+)(?:,\d+)?$/:/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/;
  if(!pattern.test(raw))throw Error('Invalid or missing numeric value. Check decimal format and currency.');
  raw=decimal==='comma'?raw.replace(/[. ]/g,'').replace(',','.'):raw.replaceAll(',','');
  const number=Number(raw);
  if(!Number.isFinite(number)||number<0||number>1e12||(integer&&!Number.isSafeInteger(number)))throw Error('Metrics must be bounded, non-negative numbers; counts must be whole numbers.');
  return number;
}
export function parseReport(text,{market,kind,dateOrder='iso',decimal='dot',start,end}) {
  if(!markets[market]||!['campaign','product'].includes(kind))throw Error('Choose a supported marketplace and report type.');
  start=reportDate(start);end=reportDate(end);
  if(start>end||Date.parse(end)-Date.parse(start)>366*86400000)throw Error('Choose a complete report period of at most 367 days.');
  const [header,...lines]=csvRows(text), keys=header.map(normalize), index={};
  if(new Set(keys).size!==keys.length)throw Error('Duplicate CSV column headings.');
  for(const [key,names] of Object.entries(aliases))index[key]=keys.findIndex(name=>names.includes(name));
  if(keys.includes('adgroupid'))index.ad_group=keys.indexOf('adgroupid');
  const required=['day','campaign_id','campaign','impressions','clicks','spend','orders','units','sales',...(kind==='product'?['asin','ad_group']:[])];
  for(const key of required)if(index[key]<0)throw Error(`Missing ${key} column. Use the daily Sponsored Products report or the supplied CSV template.`);
  if(keys.some(k=>/^(7day|30day)/.test(k)&&/(sales|orders|units)/.test(k)))throw Error('Use the author report with a 14-day attribution window.');
  const seen=new Set();
  return lines.map((line,i)=>{
    try {
      const get=key=>index[key]<0?'':line[index[key]].trim();
      const day=reportDate(get('day'),dateOrder);
      if(day<start||day>end)throw Error('A row falls outside the selected complete report period.');
      if(get('currency')&&get('currency')!==markets[market].currency)throw Error('CSV currency does not match the selected marketplace.');
      const row={day,campaign_id:get('campaign_id'),campaign:get('campaign'),ad_group:kind==='product'?get('ad_group'):'',asin:kind==='product'?get('asin').toUpperCase():''};
      for(const key of ['campaign_id','campaign','ad_group'])if(row[key].length>200||/[\u0000-\u001f]/.test(row[key]))throw Error('Invalid campaign or ad group field.');
      if(!row.campaign_id||!row.campaign||kind==='product'&&(!row.ad_group||!/^B[A-Z0-9]{9}$/.test(row.asin)))throw Error('Campaign identifiers, names and product dimensions are required.');
      for(const key of ['impressions','clicks','spend','orders','units','sales'])row[key]=reportNumber(get(key),{integer:!['spend','sales'].includes(key),decimal,currency:markets[market].currency});
      const id=JSON.stringify([day,row.campaign_id,row.ad_group,row.asin]);
      if(seen.has(id))throw Error('Duplicate daily grain. Export an unsegmented daily report; do not mix placements or targeting rows.');
      seen.add(id);return row;
    }catch(error){throw Error(`Row ${i+2}: ${error.message}`);}
  });
}
export function summarize(rows) {
  const totals={impressions:0,clicks:0,spend:0,orders:0,units:0,sales:0};
  for(const row of rows)for(const key of Object.keys(totals))totals[key]+=Number(row[key]);
  const ratio=(a,b)=>b>0?a/b:null;
  return {...totals,ctr:ratio(totals.clicks,totals.impressions),cpc:ratio(totals.spend,totals.clicks),cvr:ratio(totals.orders,totals.clicks),cpo:ratio(totals.spend,totals.orders),acos:ratio(totals.spend,totals.sales),roas:ratio(totals.sales,totals.spend)};
}
export function covered(imports,market,kind,start,end) {
  const ranges=imports.filter(x=>x.market===market&&x.kind===kind&&x.ends_on>=start&&x.starts_on<=end).sort((a,b)=>a.starts_on.localeCompare(b.starts_on));
  let next=start;
  for(const range of ranges){if(range.starts_on>next)return false;if(range.ends_on>=next)next=new Date(Date.parse(range.ends_on)+86400000).toISOString().slice(0,10);if(next>end)return true;}
  return false;
}
export function converted(rows,rates) {
  let spend=0,sales=0;
  for(const row of rows){const rate=row.market==='US'?1:rates.find(r=>r.market===row.market&&r.day===row.day)?.usd_per_unit;if(!(Number(rate)>0))return null;spend+=Number(row.spend)*Number(rate);sales+=Number(row.sales)*Number(rate);}
  return {spend,sales};
}
export function royaltyEstimate(rows,rates) {
  let royalties=0;
  for(const row of rows){if(!Number(row.units))continue;const format=formats[row.asin];if(!format)return null;
    const rate=rates.filter(r=>r.market===row.market&&r.format===format&&r.day<=row.day).sort((a,b)=>b.day.localeCompare(a.day))[0];
    if(!rate)return null;royalties+=Number(row.units)*Number(rate.amount);
  }
  return {royalties,contribution:royalties-summarize(rows).spend};
}
export function csvExport(rows) {
  const escape=value=>'"'+String(value??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';
  const keys=['market','kind','day','campaign_id','campaign','ad_group','asin','impressions','clicks','spend','orders','units','sales'];
  return [keys.join(','),...rows.map(row=>keys.map(key=>escape(row[key])).join(','))].join('\r\n');
}
