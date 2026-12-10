"""Exercise the built book purchase page at mobile and desktop widths."""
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
            page = browser.new_page(viewport={'width': width, 'height': 900})
            page.goto(f'http://127.0.0.1:{server.server_port}/book/')
            expect(page.get_by_role('heading', name='Get the book')).to_be_visible()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            for store in ('co.uk', 'ca', 'com.au', 'de', 'fr', 'it', 'es', 'com'):
                page.get_by_label('Your Amazon store').select_option(store)
                for label, asin in [('Hardcover', 'B0HTTPFK1N'), ('Paperback', 'B0HTR3CBK4'), ('Kindle', 'B0HTM3F25K')]:
                    link = page.get_by_role('link', name=f'{label} View on Amazon.{store}')
                    expect(link).to_have_attribute('href', f'https://www.amazon.{store}/dp/{asin}')
            page.get_by_label('Your Amazon store').select_option('co.uk')
            page.reload()
            expect(page.get_by_label('Your Amazon store')).to_have_value('co.uk')
            expect(page.get_by_role('heading', name='By chapter')).to_be_visible()
            page.screenshot(path=str(root / f'book-preview-{width}.png'), full_page=True)
            page.close()
        browser.close()
        print('Book page passed at 320, 390 and 1440px; all stores, formats, persistence and reader library checked.')
finally:
    server.shutdown()
    server.server_close()
