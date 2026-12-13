from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright, expect

root = str(Path(__file__).resolve().parents[1] / 'dist')
server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=root))
Thread(target=server.serve_forever, daemon=True).start()
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for width in (320, 390, 1440):
            page = browser.new_page(viewport={'width': width, 'height': 900})
            page.route('https://api.halo.test/**', lambda route: route.fulfill(status=200, json={}))
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            hero = page.get_by_role('region', name='Try HALO')
            expect(hero).to_be_visible()
            expect(page.get_by_role('heading', name='What would you change in seven days?', exact=True)).to_have_count(0)
            image = hero.locator('img')
            expect(image).to_have_attribute('src', '/halo-seven-days.jpg')
            assert image.evaluate('(el) => el.complete && el.naturalWidth === 1280')
            expect(page.locator('meta[property="og:image"]')).to_have_attribute('content', 'https://thehalomethod.co/halo-seven-days.jpg')
            page.screenshot(path=f'outputs/seven-days-landing-{width}.png', full_page=True)
            section = page.get_by_role('region', name='Get The HALO Method')
            expect(section).to_be_visible()
            example = page.get_by_role('heading', name='Example identity card')
            expect(example).to_be_visible()
            assert page.get_by_role('region', name='Example identity card').bounding_box()['y'] + page.get_by_role('region', name='Example identity card').bounding_box()['height'] <= section.bounding_box()['y']
            assert page.evaluate("!!(document.querySelector('[aria-labelledby=sample-card-heading]').compareDocumentPosition(document.querySelector('.halo-landing-book')) & Node.DOCUMENT_POSITION_FOLLOWING)")
            for name, asin in [('Hardcover','B0HTTPFK1N'),('Paperback','B0HTR3CBK4'),('Kindle','B0HTM3F25K')]:
                expect(section.get_by_role('link',name=name,exact=True)).to_have_attribute('href',f'https://www.amazon.com/dp/{asin}')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            section.get_by_role('link',name='Choose Amazon.co.uk or another store').click()
            expect(page).to_have_url(f'http://127.0.0.1:{server.server_port}/book/')
            expect(page.get_by_label('Your Amazon store')).to_be_visible()
            page.close()
        browser.close()
        print('PASS: guest book links below example card, three formats, regional store page, no overflow at 320/390/1440px')
finally:
    server.shutdown()
