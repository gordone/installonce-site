begin;

create table public.halo_amazon_ads_imports (
 id uuid primary key default gen_random_uuid(), market text not null check(market in ('US','UK','CA','AU')),
 kind text not null check(kind in ('campaign','product')), starts_on date not null, ends_on date not null,
 source_name text not null check(length(source_name) between 1 and 180), imported_at timestamptz not null default now(),
 imported_by uuid not null, row_count integer not null check(row_count between 1 and 5000), totals jsonb not null,
 check(ends_on>=starts_on and ends_on-starts_on<=366)
);
create table public.halo_amazon_ads_facts (
 market text not null check(market in ('US','UK','CA','AU')), kind text not null check(kind in ('campaign','product')), day date not null,
 campaign_id text not null check(length(campaign_id) between 1 and 200), campaign text not null check(length(campaign) between 1 and 200),
 ad_group text not null default '' check(length(ad_group)<=200), asin text not null default '',
 impressions bigint not null check(impressions between 0 and 1000000000000), clicks bigint not null check(clicks between 0 and 1000000000000),
 spend numeric(20,6) not null check(spend between 0 and 1000000000000), orders bigint not null check(orders between 0 and 1000000000000),
 units bigint not null check(units between 0 and 1000000000000), sales numeric(20,6) not null check(sales between 0 and 1000000000000),
 import_id uuid not null references public.halo_amazon_ads_imports,
 primary key(market,kind,day,campaign_id,ad_group,asin),
 check((kind='campaign' and ad_group='' and asin='') or (kind='product' and ad_group<>'' and asin ~ '^B[A-Z0-9]{9}$'))
);
create index halo_amazon_ads_day on public.halo_amazon_ads_facts(day);
create table public.halo_amazon_ads_fx (
 market text not null check(market in ('UK','CA','AU')), day date not null,
 usd_per_unit numeric(18,8) not null check(usd_per_unit>0 and usd_per_unit<=1000),
 source text not null check(length(btrim(source)) between 1 and 300), updated_at timestamptz not null default now(), updated_by uuid not null,
 primary key(market,day)
);
create table public.halo_amazon_ads_royalties (
 market text not null check(market in ('US','UK','CA','AU')), format text not null check(format in ('kindle','paperback','hardcover')), day date not null,
 amount numeric(14,6) not null check(amount between 0 and 100000), source text not null check(length(btrim(source)) between 1 and 300),
 updated_at timestamptz not null default now(), updated_by uuid not null, primary key(market,format,day)
);

do $policies$ declare t text; begin
 foreach t in array array['halo_amazon_ads_imports','halo_amazon_ads_facts','halo_amazon_ads_fx','halo_amazon_ads_royalties'] loop
  execute format('alter table public.%I enable row level security',t);
  execute format('alter table public.%I force row level security',t);
  execute format('revoke all on public.%I from public, anon, authenticated',t);
  execute format('grant select on public.%I to authenticated',t);
  execute format('create policy amazon_ads_staff_read on public.%I for select to authenticated using (exists(select 1 from public.halo_launch_staff where user_id=(select auth.uid())))',t);
 end loop;
end $policies$;

create function public.halo_amazon_ads_import(p_market text,p_kind text,p_start date,p_end date,p_source text,p_rows jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); batch uuid; n integer; totals jsonb;
begin
 if actor is null or not exists(select 1 from public.halo_launch_staff where user_id=actor) then raise exception 'Launch staff access required' using errcode='42501'; end if;
 if p_market is null or p_market not in ('US','UK','CA','AU') or p_kind is null or p_kind not in ('campaign','product') or p_start is null or p_end is null or p_end<p_start or p_end-p_start>366
 or p_source is null or length(p_source) not between 1 and 180 or p_rows is null or jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows) not between 1 and 5000 or octet_length(p_rows::text)>5242880 then
  raise exception 'Invalid report input' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtext('halo-amazon-ads:'||p_market||':'||p_kind));
 if exists(select 1 from jsonb_array_elements(p_rows) j where jsonb_typeof(j)<>'object' or (select count(*) from jsonb_object_keys(j))<>11
 or not(j ?& array['day','campaign_id','campaign','ad_group','asin','impressions','clicks','spend','orders','units','sales'])) then raise exception 'Unexpected report fields' using errcode='22023'; end if;
 if exists(select 1 from jsonb_array_elements(p_rows) j cross join unnest(array['impressions','clicks','orders','units']) k
 where jsonb_typeof(j->k)<>'number' or (j->>k)!~'^[0-9]+$') then raise exception 'Counts must be whole numbers' using errcode='22023'; end if;
 if exists(select 1 from jsonb_array_elements(p_rows) j cross join unnest(array['spend','sales']) k
 where jsonb_typeof(j->k)<>'number') then raise exception 'Money must be numeric' using errcode='22023'; end if;
 if exists(select 1 from jsonb_to_recordset(p_rows) as r(day date) where day is null or day<p_start or day>p_end) then raise exception 'Rows outside report period' using errcode='22023'; end if;
 select jsonb_build_object('spend',sum(r.spend),'sales',sum(r.sales),'orders',sum(r.orders),'units',sum(r.units),'impressions',sum(r.impressions),'clicks',sum(r.clicks)) into totals
 from jsonb_to_recordset(p_rows) as r(spend numeric,sales numeric,orders bigint,units bigint,impressions bigint,clicks bigint);
 insert into public.halo_amazon_ads_imports(market,kind,starts_on,ends_on,source_name,imported_by,row_count,totals)
 values(p_market,p_kind,p_start,p_end,p_source,actor,jsonb_array_length(p_rows),totals) returning id into batch;
 -- Replace only this complete marketplace/report-period snapshot. Other types and markets are untouched.
 delete from public.halo_amazon_ads_facts where market=p_market and kind=p_kind and day between p_start and p_end;
 insert into public.halo_amazon_ads_facts(market,kind,day,campaign_id,campaign,ad_group,asin,impressions,clicks,spend,orders,units,sales,import_id)
 select p_market,p_kind,r.day,r.campaign_id,r.campaign,r.ad_group,r.asin,r.impressions,r.clicks,r.spend,r.orders,r.units,r.sales,batch
 from jsonb_to_recordset(p_rows) as r(day date,campaign_id text,campaign text,ad_group text,asin text,impressions bigint,clicks bigint,spend numeric,orders bigint,units bigint,sales numeric);
 get diagnostics n=row_count;
 return jsonb_build_object('id',batch,'rows',n,'totals',totals);
end $fn$;

create function public.halo_amazon_ads_rates(p_kind text,p_market text,p_start date,p_end date,p_value numeric,p_source text,p_format text default null)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); n integer;
begin
 if actor is null or not exists(select 1 from public.halo_launch_staff where user_id=actor) then raise exception 'Launch staff access required' using errcode='42501'; end if;
 if p_kind is null or p_kind not in ('fx','royalty') or p_market is null or p_market not in ('US','UK','CA','AU') or p_start is null or p_end is null or p_end<p_start or p_end-p_start>366 or p_value is null or p_source is null or length(btrim(p_source)) not between 1 and 300 then raise exception 'Invalid rate input' using errcode='22023'; end if;
 if p_kind='fx' then
  if p_market='US' or not(p_value>0 and p_value<=1000) then raise exception 'Invalid FX rate' using errcode='22023'; end if;
  insert into public.halo_amazon_ads_fx(market,day,usd_per_unit,source,updated_by)
  select p_market,d::date,p_value,btrim(p_source),actor from generate_series(p_start::timestamp,p_end::timestamp,interval '1 day') d
  on conflict(market,day) do update set usd_per_unit=excluded.usd_per_unit,source=excluded.source,updated_at=now(),updated_by=actor;
 else
  if p_format is null or p_format not in ('kindle','paperback','hardcover') or not(p_value>=0 and p_value<=100000) or p_start<>p_end then raise exception 'Invalid royalty rate' using errcode='22023'; end if;
  insert into public.halo_amazon_ads_royalties(market,format,day,amount,source,updated_by) values(p_market,p_format,p_start,p_value,btrim(p_source),actor)
  on conflict(market,format,day) do update set amount=excluded.amount,source=excluded.source,updated_at=now(),updated_by=actor;
 end if;
 get diagnostics n=row_count;return jsonb_build_object('rows',n);
end $fn$;

create function public.halo_amazon_ads_snapshot(p_start date,p_end date)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare actor uuid:=auth.uid(); result jsonb;
begin
 if actor is null or not exists(select 1 from public.halo_launch_staff where user_id=actor) then raise exception 'Launch staff access required' using errcode='42501'; end if;
 if p_start is null or p_end is null or p_end<p_start or p_end-p_start>366 then raise exception 'Invalid report period' using errcode='22023'; end if;
 if (select count(*) from public.halo_amazon_ads_facts where day between p_start and p_end)>50000 then raise exception 'Choose a shorter report period' using errcode='54000'; end if;
 select jsonb_build_object(
  'facts',coalesce((select jsonb_agg(to_jsonb(f)-'import_id' order by day,market,campaign_id) from public.halo_amazon_ads_facts f where day between p_start and p_end),'[]'::jsonb),
  'imports',coalesce((select jsonb_agg(to_jsonb(i)-'imported_by' order by imported_at desc) from public.halo_amazon_ads_imports i),'[]'::jsonb),
  'fx',coalesce((select jsonb_agg(to_jsonb(x)-'updated_by') from public.halo_amazon_ads_fx x where day between p_start and p_end),'[]'::jsonb),
  'royalties',coalesce((select jsonb_agg(to_jsonb(r)-'updated_by') from public.halo_amazon_ads_royalties r where day<=p_end),'[]'::jsonb)
 ) into result;
 return result;
end $fn$;

revoke all on function public.halo_amazon_ads_import(text,text,date,date,text,jsonb) from public,anon,authenticated;
revoke all on function public.halo_amazon_ads_rates(text,text,date,date,numeric,text,text) from public,anon,authenticated;
revoke all on function public.halo_amazon_ads_snapshot(date,date) from public,anon,authenticated;
grant execute on function public.halo_amazon_ads_import(text,text,date,date,text,jsonb) to authenticated;
grant execute on function public.halo_amazon_ads_rates(text,text,date,date,numeric,text,text) to authenticated;
grant execute on function public.halo_amazon_ads_snapshot(date,date) to authenticated;

commit;

