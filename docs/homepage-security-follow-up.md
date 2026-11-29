# HALO Homepage Security Follow-Up

## Dependency review

Review dependency PRs weekly and triage security alerts as they arrive. Confirm that Dependabot alerts and security updates are enabled in GitHub. Require the native HALO checks to pass before merging, inspect release notes for authentication and build changes, and verify sign-in after deploying. Do not enable blanket auto-merge.

## Cloudflare Turnstile

Start with the HALO Supabase magic-link forms. Inventory every entry point that requests an OTP, including staff sign-in and legacy forms, before enabling enforcement. Create a staging Turnstile widget and restrict production widget hostnames to the approved HALO domains.

Wire the public site key into the frontend, generate a fresh challenge token for each sign-in request, and pass it to Supabase. Keep the Turnstile secret in Supabase settings only. Verify success, expired or rejected tokens, no-token requests, and existing magic-link redirects on staging before enabling production enforcement. Scope the change to HALO; do not change ZenBid.

[Supabase CAPTCHA configuration](https://supabase.com/docs/guides/auth/auth-captcha)
