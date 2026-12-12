# Public HALO share kit

`/share/` is public and contains no account, membership or personal plan data. It is linked from the signed-out book section, About HALO footer, book page, search and sitemap. It does not create an Invitations membership or send mail.

Two designs use the existing navy/indigo style: the public landing-page image and an illustrative Identity Card. Each has eight country-specific PNG/PDF variants and matching text. PDFs link to the website, three book formats in the chosen store, and all eight country book pages. PNGs are images; send the copied message alongside them. Store availability is decided by Amazon; the site does not promise every format is in stock.

The country setting is allowlisted and local to this page. No geolocation, contacts, tracking or storage is needed. `/book/?store=co.uk` selects the UK store, taking precedence over the existing remembered book-store setting. Invalid values fall back to the US.

Native Share uses an image file when supported, otherwise a public link and message. User cancellation is silent. Unsupported or failed sharing retains download/copy options. Email opens a local mail draft with no recipient. The user sends it themselves; Resend is not used.

## Regeneration

Use a Python environment with Playwright and installed Chromium, and Node on PATH:

```
python scripts/generate-share-cards.py
npm run test:share-kit
npm run build
python -m http.server 4326 --bind 127.0.0.1 --directory dist
python scripts/check-share-browser.py --output /path/to/qa-output
```

Generated files in `public/share/` are committed. Production builds need no Python, PDF service, extra feature flag or migration. Browser QA stubs the native share sheet and clipboard; it does not send messages. Actual iOS/Android sharing varies by client and remains a device check.
