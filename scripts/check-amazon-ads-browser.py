"""Local-only browser checks using synthetic staff/report fixtures; no external accounts."""
import json,time,threading,http.server,functools,argparse
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--output',required=True);args=parser.parse_args()
    out=Path(args.output);out.mkdir(parents=True,exist_ok=True)
    server=http.server.ThreadingHTTPServer(('127.0.0.1',4332),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(Path(__file__).resolve().parent.parent/'dist')))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    uid='11111111-1111-4111-8111-111111111111'
    session={'access_token':'synthetic-test-token','refresh_token':'test-refresh','token_type':'bearer','expires_at':int(time.time())+3600,'expires_in':3600,'user':{'id':uid,'email':'staff@example.test','aud':'authenticated','app_metadata':{},'user_metadata':{}}}
    csv='Date,Campaign ID,Campaign Name,Impressions,Clicks,Spend,14 Day Total Orders,14 Day Total Units,14 Day Total Sales\n2026-12-01,c1,US Launch,1000,20,10,2,3,50'
    try:
      with sync_playwright() as p:
        browser=p.chromium.launch()
        for width in (320,390,1440):
          context=browser.new_context(viewport={'width':width,'height':900},accept_downloads=True)
          context.add_init_script("if(!sessionStorage.getItem('test-seeded')){localStorage.setItem('sb-synthetic-auth-token',"+json.dumps(json.dumps(session))+");sessionStorage.setItem('test-seeded','1');}")
          state={'imports':[],'facts':[],'calls':0,'staff':True}
          def handler(route):
            url=route.request.url
            if '/rest/v1/halo_launch_staff' in url:
              body={'user_id':uid} if state['staff'] else None
            elif '/rpc/halo_amazon_ads_snapshot' in url:body={'imports':state['imports'],'facts':state['facts'],'fx':[],'royalties':[]}
            elif '/rpc/halo_amazon_ads_import' in url:
              data=route.request.post_data_json;state['calls']+=1;state['facts']=[dict(r,market=data['p_market'],kind=data['p_kind']) for r in data['p_rows']]
              state['imports']=[{'market':data['p_market'],'kind':data['p_kind'],'starts_on':data['p_start'],'ends_on':data['p_end'],'row_count':len(data['p_rows']),'source_name':data['p_source'],'imported_at':'2026-12-12T00:00:00Z'}];body={'rows':len(data['p_rows'])}
            elif '/auth/v1/logout' in url:body={}
            elif '/auth/v1/user' in url:body=session['user']
            else:body=[]
            route.fulfill(status=200,content_type='application/json',body=json.dumps(body),headers={'Access-Control-Allow-Origin':'*'})
          context.route('https://synthetic.supabase.co/**',handler)
          page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
          page.goto('http://127.0.0.1:4332/admin/launch/')
          ads=page.locator('#amazon-ads');expect(ads.locator('[data-board]')).to_be_visible();expect(ads.locator('[data-summary]')).to_contain_text('Awaiting reports')
          ads.locator('summary').filter(has_text='Import a daily report').click()
          form=ads.locator('[data-import]');form.locator('[name=start]').fill('2026-12-01');form.locator('[name=end]').fill('2026-12-02')
          form.locator('[name=file]').set_input_files({'name':'aggregate.csv','mimeType':'text/csv','buffer':csv.encode()});form.get_by_role('button',name='Check report').click()
          expect(ads.locator('[data-preview]')).to_be_visible();assert state['calls']==0
          ads.locator('[data-save]').click();assert state['calls']==0
          ads.locator('[data-confirm]').check();ads.locator('[data-save]').click()
          expect(ads.locator('[data-status]')).to_contain_text('1 import records')
          filters=ads.locator('[data-filters]');filters.locator('[name=start]').fill('2026-12-01');filters.locator('[name=end]').fill('2026-12-02');filters.get_by_role('button',name='Refresh period').click()
          expect(ads.locator('[data-countries]')).to_contain_text('$10.00');expect(ads.locator('[data-coverage]')).to_contain_text('Partial or missing')
          filters.locator('[name=market]').select_option('US');expect(ads.locator('[data-coverage]')).to_contain_text('Complete imported')
          ads.locator('summary').filter(has_text='Campaign and product detail').click()
          with page.expect_download() as download:ads.locator('[data-export]').click()
          assert download.value.suggested_filename.endswith('.csv')
          assert ads.evaluate('(el)=>el.scrollWidth<=el.clientWidth+1'), 'Ads container overflow'
          page.screenshot(path=str(out/f'amazon-ads-{width}.png'),full_page=True)
          page.locator('[data-sign-out]').click();expect(ads.locator('[data-board]')).to_be_hidden();assert 'US Launch' not in ads.text_content()
          assert not errors,errors
          context.close()
        context=browser.new_context();page=context.new_page();page.goto('http://127.0.0.1:4332/admin/launch/')
        expect(page.locator('#amazon-ads [data-board]')).to_be_hidden();assert 'US Launch' not in page.locator('#amazon-ads').text_content()
        context.close();browser.close()
      print('Amazon Ads browser checks passed: 320/390/1440, staff gating, empty state, import consent, country metrics, export and sign-out clearing.')
    finally:server.shutdown();server.server_close()

if __name__=='__main__':main()
