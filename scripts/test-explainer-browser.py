"""Public visual explanation, no account, email, provider or database access."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(root / 'dist')))
Thread(target=server.serve_forever, daemon=True).start()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for width in (320, 390, 1440):
            page = browser.new_page(viewport={'width': width, 'height': 800}, reduced_motion='reduce')
            errors=[]
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(f'http://127.0.0.1:{server.server_port}/how-it-works/')
            expect(page.get_by_role('heading', name='One identity', exact=True)).to_be_visible()
            expect(page.get_by_role('heading', name='Sixty seconds', exact=True)).to_be_visible()
            expect(page.get_by_role('heading', name='Seven days', exact=True)).to_be_visible()
            assert page.get_by_role('button', name='Sign in').count() == 0
            assert page.locator('script').count() == 0
            assert page.get_by_role('list', name='Illustrative seven-day practice, no progress recorded').locator('li').count() == 7
            expect(page.get_by_role('link', name='Try 1·60·7', exact=True)).to_have_attribute('href', '/')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert page.locator('meta[name=robots]').get_attribute('content') == 'index,follow'
            assert not errors
            page.screenshot(path=str(root / f'explainer-preview-{width}.png'), full_page=True)
            page.close()
        browser.close()
        print('PASS: static public explainer, three steps, seven-day illustration, mobile/desktop layout and no account gate.')
finally:
    server.shutdown()
    server.server_close()
