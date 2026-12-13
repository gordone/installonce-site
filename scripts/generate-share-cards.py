"""Regenerate committed public cards with Python Playwright/Chromium; no member data."""
import base64
import html
import json
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public' / 'share'
STORES = json.loads(subprocess.check_output(['node', str(ROOT / 'scripts/share-card-data.mjs')], encoding='utf-8'))
IMAGE = 'data:image/jpeg;base64,' + base64.b64encode((ROOT / 'public/halo-seven-days.jpg').read_bytes()).decode()


def card(variant, store):
    visual = (f'<img class="hero" src="{IMAGE}" alt="HALO. I am someone who finishes what I start. What would you change in seven days?">' if variant == 'image' else
        '<div class="identity"><small>THE CARD · AN EXAMPLE</small><p>It already happened.</p><em>I read one page before bed.</em><span>What would someone who reads do right now?</span></div>')
    heading = '<h1>What would you change<br>in seven days?</h1>' if variant == 'simple' else ''
    formats = ''.join(f'<a href="{link["href"]}">{link["label"]} ↗</a>' for link in store['links'])
    countries = ''.join(f'<a href="https://thehalomethod.co/book/?store={s["id"]}">{s["short"]}</a>' for s in STORES)
    return f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Share The HALO Method</title>
<style>
@page{{size:1080px 1500px;margin:0}}*{{box-sizing:border-box}}body{{margin:0;width:1080px;height:1500px;background:#0c1020;color:#f5f6ff;font:32px/1.4 Arial,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
.card{{height:1500px;padding:48px 60px;background:radial-gradient(ellipse at 100% 0,#243560 0,transparent 60%),#0c1020;border:3px solid #8192e8;border-radius:30px;overflow:hidden}}
header{{display:flex;justify-content:space-between;align-items:center;margin-bottom:30px}}.logo{{font-size:52px;letter-spacing:.15em;font-weight:400}}header span{{color:#b8c5ff;font-size:30px;letter-spacing:.1em}}
.hero,.identity{{width:960px;height:350px;border-radius:18px;display:block}}.hero{{object-fit:contain;background:#fff;height:501px;margin-bottom:30px}}.identity{{background:repeating-linear-gradient(#f6f7ff 0,#f6f7ff 66px,#cbd3e9 66px,#cbd3e9 68px);color:#192d50;border:3px solid #8192e8;padding:28px 38px}}small{{font:17px Arial;letter-spacing:.13em}}.identity p{{font:36px Georgia;margin:22px 0 32px}}.identity em{{font:italic 48px Georgia;display:block;margin-bottom:30px}}.identity span{{font:23px Georgia}}
h1{{font-size:70px;line-height:1.08;letter-spacing:-2px;margin:30px 0 16px}}.intro{{font-size:32px;color:#c0c9df;margin:0 0 24px}}.steps{{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;border-top:1px solid #6172a5;border-bottom:1px solid #6172a5;padding:20px 0;margin:22px 0}}.steps b{{font-size:45px;color:#b8c5ff;display:block}}.steps span{{font-size:25px}}a{{color:inherit;text-decoration:none}}.website{{display:block;font-size:46px;font-weight:bold;margin:20px 0 2px}}.book{{font-size:28px;color:#b8c5ff;display:block;margin-bottom:16px}}.store{{font-size:21px;margin:0 0 10px;color:#c0c9df}}.formats{{display:flex;gap:14px}}.formats a{{flex:1;border:1px solid #8192e8;background:#1b2642;border-radius:10px;padding:13px 5px;text-align:center;font-size:25px}}.countries{{display:flex;flex-wrap:wrap;gap:8px 24px;margin-top:14px}}.countries a{{font-size:22px;color:#c0c9df;text-decoration:underline}}footer{{font-size:20px;color:#aab6d0;margin-top:18px}}.availability{{font-size:18px;color:#aab6d0;margin:12px 0 0}}
</style></head><body><main class="card"><header><a class="logo" href="https://thehalomethod.co/">HALO</a><span>1 · 60 · 7</span></header>{visual}
{heading}<p class="intro">Choose something important. Write it on your card.<br>Start small. Practice and learn for seven days.</p>
<div class="steps"><div><b>1</b><span>One identity</span></div><div><b>60</b><span>Sixty seconds</span></div><div><b>7</b><span>Seven days</span></div></div>
<a class="website" href="https://thehalomethod.co/">thehalomethod.co ↗</a><a class="book" href="https://thehalomethod.co/book/">Book &amp; all countries: thehalomethod.co/book</a>
<p class="store">THE BOOK · {html.escape(store['label'])} · Amazon.{store['id']}</p><div class="formats">{formats}</div><div class="countries">{countries}</div><p class="availability">Formats and availability vary by Amazon store.</p><footer>Your identity stays private. Start your own 1·60·7.</footer></main></body></html>'''


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width':1080, 'height':1500}, device_scale_factor=1)
        for variant in ('image', 'simple'):
            for store in STORES:
                page.set_content(card(variant, store), wait_until='load')
                page.screenshot(path=str(OUT / f'halo-card-{variant}-{store["code"]}.png'))
                if store['code'] == 'us':
                    page.screenshot(path=str(OUT / f'halo-card-{variant}.png'))
                page.pdf(path=str(OUT / f'halo-card-{variant}-{store["code"]}.pdf'), width='1080px', height='1500px', print_background=True, prefer_css_page_size=True)
        browser.close()
    for store in STORES:
        (OUT / f'halo-message-{store["code"]}.txt').write_text(store['message']+'\n', encoding='utf-8', newline='\n')
    print(f'Created 16 localized PNG cards, 2 default PNGs, 16 linked PDFs and 8 messages in {OUT}')


if __name__ == '__main__':
    main()
