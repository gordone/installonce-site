# HALO Security Operations

## Dependency and merge routine

- Review Dependabot's npm and GitHub Actions PRs every Monday; triage critical/high alerts the same day and moderate alerts within the week.
- Enable Dependabot alerts and security updates, dependency graph, secret scanning and push protection in GitHub settings. Make the **dependency-security** and **native-halo** checks required on main, and keep human review for authentication, workflow, and major updates. Do not use admin bypass for routine updates.
- Before merging a patch, check the advisory and release notes, confirm only intended packages and lockfile metadata changed, and wait for both checks. Release the tested commit through Render, verify critical flows, and keep the prior live commit available for rollback. The CI audit also runs daily on the lockfile, without installing project dependencies.
- Review the API repository separately. The website npm audit does not cover Python libraries, database access policies, or the container image.

## Turnstile rollout

1. Create a Managed widget in Cloudflare for the actual HALO sign-in hosts, normally `thehalomethod.co` and `www.thehalomethod.co` if it serves sign-in. Use a separate test widget/project for previews; do not broaden the production host list.
2. Set the **public site key** as `PUBLIC_HALO_TURNSTILE_SITE_KEY` on the Render static site. Rebuild. The widget only loads when a user opens sign-in or focuses the email form; existing sessions do not load it.
3. Check My HALO email links, admin/community email-code and link flows, return URL allowlisting, and mobile desktop behavior. Inventory all clients of HALO-prod Auth before enabling its project-wide CAPTCHA setting.
4. Put the **secret key** only in **HALO-prod Supabase Auth CAPTCHA settings**, choose Turnstile, and enable protection. Supabase must reject OTP requests with missing or invalid CAPTCHA tokens. A visible widget is not proof of enforcement. Smoke-test valid sign-in and rejected missing/expired tokens with a controlled test account. Never commit, log, or place the secret in a public build variable.
5. If legitimate sign-in is blocked, coordinate an immediate rollback of the Supabase CAPTCHA setting with the website rollout. Removing the site key first while enforcement remains enabled breaks new sign-ins.

## Member sign-in rollout

- Set up the Google web OAuth client using the exact HALO-prod Supabase Auth callback,
  then enable Google in Supabase with the client secret stored there only. Allow the
  fixed site return URL `https://thehalomethod.co/my-halo/`. Only after the provider
  works in a test account, set `PUBLIC_HALO_GOOGLE_SIGN_IN=true` in Render and rebuild.
  Do not enable Google in the production Auth project until Google sign-ups can
  record the approved member agreement. The button is hidden while the current
  email-only member agreement flow is enabled.
- Keep Supabase email confirmations enabled. Verify a fresh email receives the
  passwordless link, lands in the right account, and can resume the card in the
  original browser tab. Test an expired link and a rejected Turnstile attempt.
- Guest card text is kept in session storage for up to a day in the same tab,
  not attached to the OAuth URL or analytics. Plan completion is announced on
  the site after the existing save succeeds. Closing the tab is not a
  guaranteed background job or an email notification.

## Render response headers

The production static service is `installonce`. Confirm whether it consumes `render.yaml` as a Blueprint; otherwise apply the corresponding rules in Render's **Headers** settings. Preserve the existing private/no-store and anti-framing rules for My HALO. Verify headers on the public root, My HALO, and `/admin/launch/` over HTTPS; do not enable subdomain HSTS or preload without auditing all affected hosts. HTTP headers complement, and never replace, Supabase staff authorization and row-level security.
