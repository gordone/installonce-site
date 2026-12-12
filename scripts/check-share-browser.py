"""Public share-kit browser QA. Run against a local build; never sends messages."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--base-url', default='http://127.0.0.1:4326')
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    out = Path(args.output)
    out.mkdir(parents=True, exist_ok=True)
    stores = [('com','us'),('co.uk','uk'),('ca','ca'),('com.au','au'),('de','de'),('fr','fr'),('it','it'),('es','es')]
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for width in (320,390,1440):
            context = browser.new_context(viewport={'width':width,'height':900}, accept_downloads=True)
            page = context.new_page()
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.goto(args.base_url+'/share/')
            expect(page.get_by_role('heading',name='Share HALO.',exact=True)).to_be_visible()
            expect(page.locator('#share-status')).to_contain_text('Amazon.com')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            for domain, code in stores:
                page.locator('#share-store').select_option(domain)
                expect(page.locator('#share-status')).to_contain_text('Amazon.'+domain)
                assert page.locator('[data-share-format]').first.get_attribute('href') == f'https://www.amazon.{domain}/dp/B0HTTPFK1N'
                assert f'https://www.amazon.{domain}/dp/B0HTR3CBK4' in page.locator('#share-message').input_value()
                assert page.locator('[data-share-preview="image"]').get_attribute('src').endswith(f'image-{code}.png')
                for variant in ('image','simple'):
                    link = page.locator(f'[data-share-pdf="{variant}"]')
                    assert link.get_attribute('href').endswith(f'{variant}-{code}.pdf')
                    if width == 320:
                        with page.expect_download() as download:
                            link.click()
                        assert download.value.suggested_filename == f'halo-card-{variant}-{code}.pdf'
                email = page.locator('#email-share-message').get_attribute('href')
                assert email.startswith('mailto:?subject=') and 'thehalomethod.co' in email
            page.locator('#share-store').select_option('co.uk')
            page.screenshot(path=str(out/f'share-{width}.png'),full_page=True)
            page.goto(args.base_url+'/book/?store=co.uk')
            expect(page.locator('#amazon-store')).to_have_value('co.uk')
            assert page.locator('[data-book-asin]').first.get_attribute('href') == 'https://www.amazon.co.uk/dp/B0HTTPFK1N'
            assert not errors, errors
            context.close()
        # Native-share behavior uses a test double; no OS sheet or external send.
        for file_support in (True,False):
            context = browser.new_context()
            context.add_init_script('''Object.defineProperty(navigator,'share',{value:async data=>{window.testShared={text:data.text,url:data.url,files:data.files?.map(x=>({name:x.name,type:x.type,size:x.size}))};}});
Object.defineProperty(navigator,'canShare',{value:()=>'''+str(file_support).lower()+'''});
Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.testCopied=text;}}});''')
            page=context.new_page()
            page.goto(args.base_url+'/share/?store=co.uk')
            expect(page.locator('#share-status')).to_contain_text('Amazon.co.uk')
            page.locator('[data-share-card="simple"]').click()
            expect(page.locator('#share-status')).to_contain_text('Share sheet opened')
            shared=page.evaluate('window.testShared')
            assert 'amazon.co.uk' in shared['text']
            if file_support: assert shared['files'][0]['type']=='image/png' and shared['files'][0]['size']>1000
            else: assert shared['url']=='https://thehalomethod.co/share/'
            page.locator('#copy-share-message').click()
            expect(page.locator('#share-status')).to_contain_text('Message copied')
            assert page.evaluate('window.testCopied')==page.locator('#share-message').input_value()
            context.close()
        context=browser.new_context()
        context.add_init_script("Object.defineProperty(navigator,'clipboard',{value:{writeText:async()=>{throw Error('denied')}}});")
        page=context.new_page()
        page.goto(args.base_url+'/share/')
        page.locator('#copy-share-message').click()
        expect(page.locator('#share-status')).to_contain_text('Select and copy')
        context.close()
        browser.close()
    print('PASS: 320/390/1440 layouts, eight countries, 16 PDF downloads, UK book continuation, copy/fallback and native-share test doubles. No messages sent.')


if __name__=='__main__':
    main()
