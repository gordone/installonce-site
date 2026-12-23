"""Compiled-page pre-auth QA. All Auth/API traffic is synthetic; never sends email."""
import argparse
import json
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--dist', default='dist')
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    out = Path(args.output)
    out.mkdir(parents=True, exist_ok=True)

    class Handler(SimpleHTTPRequestHandler):
        def do_GET(self):
            if self.path.startswith(('/j/', '/join/continue/')):
                self.path = '/join/'
            super().do_GET()
        def log_message(self, *args):
            pass

    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(Path(args.dist).resolve())))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    results = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            for width in (320, 390, 1440):
                for case in ('resend', 'expired-email', 'send-failure', 'expired', 'revoked', 'full'):
                    context = browser.new_context(viewport={'width':width,'height':700})
                    page = context.new_page()
                    page.clock.install()
                    signals = {'otp':[], 'joins':0}
                    def route(r):
                        url = urlsplit(r.request.url)
                        if r.request.url.startswith(base + '/'):
                            r.continue_(); return
                        headers = {'Access-Control-Allow-Origin':base,'Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}
                        if r.request.method == 'OPTIONS':
                            r.fulfill(status=204,headers=headers); return
                        data = {}
                        status = 200
                        if url.hostname == 'synthetic.supabase.co' and url.path.endswith('/otp'):
                            signals['otp'].append(r.request.url)
                            if case == 'send-failure' and len(signals['otp']) == 1:
                                status = 503
                                data = {'msg':'Synthetic unavailable'}
                        elif url.hostname == 'api.halo.test':
                            if url.path == '/invitations/preview':
                                data = {'state':case if case in ('expired','revoked','full') else 'available'}
                            elif url.path == '/invitations/entry-status': data = {'simple':True}
                            elif url.path == '/invitations/status': data = {'enabled':True,'simple':True}
                            elif url.path == '/invitations/acceptance': data = {'state':'available','ticket':'T'*43}
                            elif url.path == '/invitations/acceptance/join': signals['joins'] += 1
                        else:
                            r.abort(); return
                        r.fulfill(status=status,headers=headers,content_type='application/json',body=json.dumps(data))
                    page.route('**/*', route)
                    if case == 'expired-email':
                        page.goto(base+'/join/continue/'+'T'*43+'#error=access_denied&error_code=otp_expired&error_description=PRIVATE_PROVIDER_TEXT')
                        recovery = page.get_by_role('complementary',name='Sign-in link help')
                        expect(recovery).to_be_visible()
                        assert 'PRIVATE_PROVIDER_TEXT' not in page.locator('body').inner_text()
                        dialog = page.locator('#halo-signin-dialog')
                        expect(dialog).to_be_visible()
                        page.get_by_role('button',name='Back to HALO',exact=True).click()
                        expect(dialog).not_to_be_visible()
                        page.get_by_role('button',name='Get a new sign-in link',exact=True).click()
                    else:
                        page.goto(base+'/j/'+'A'*22)
                        join = page.get_by_role('button',name='Join 1·60·7',exact=True)
                        if case in ('expired','revoked','full'):
                            expect(join).to_be_disabled()
                            expect(page.locator('#invitation-status')).to_contain_text(case)
                            assert not signals['otp'] and signals['joins'] == 0
                            results.append({'scenario':case,'width':width,'status':'pass'})
                            context.close(); continue
                        expect(join).to_be_visible()
                        bounds = join.bounding_box()
                        assert bounds['y']+bounds['height'] <= 700
                        join.click()
                    expect(page.locator('#halo-signin-dialog')).to_be_visible()
                    page.get_by_label('Email address',exact=True).fill('synthetic@example.test')
                    agreement=page.get_by_role('checkbox')
                    if agreement.count(): agreement.check()
                    page.get_by_role('button',name='Email me a sign-in link',exact=True).click()
                    if case == 'send-failure':
                        expect(page.locator('#halo-signin-status')).to_contain_text('could not send')
                        page.get_by_role('button',name='Email me a sign-in link',exact=True).click()
                    expect(page.locator('#halo-signin-status')).to_contain_text('no second Join')
                    assert parse_qs(urlsplit(signals['otp'][-1]).query)['redirect_to'][0] == base+'/join/continue/'+'T'*43
                    assert signals['joins'] == 0
                    if case == 'resend':
                        expect(page.locator('#halo-signin-send')).to_be_disabled()
                        assert len(signals['otp']) == 1
                        page.clock.fast_forward(60001)
                        retry = page.get_by_role('button',name='Send a new sign-in link',exact=True)
                        expect(retry).to_be_enabled(); retry.click()
                        expect(page.locator('#halo-signin-status')).to_contain_text('no second Join')
                        assert len(signals['otp']) == 2
                    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                    page.screenshot(path=str(out/f'{case}-{width}.png'),full_page=True)
                    results.append({'scenario':case,'width':width,'status':'pass'})
                    context.close()
            browser.close()
    finally:
        server.shutdown(); server.server_close()
    report={'transport':'synthetic','scenarios':results,'real_email_delivery':'unverified','real_ios_whatsapp':'unverified','real_android_whatsapp':'unverified'}
    (out/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    print(f'PASS: {len(results)} compiled-page pre-auth cases. Real inbox delivery and physical-device handoff remain UNVERIFIED. No emails sent.')

if __name__ == '__main__': main()
