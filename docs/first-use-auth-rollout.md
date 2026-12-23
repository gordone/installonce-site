# First-use and sign-in polish

## Changes
Motion headline (would/could/should; static with reduced motion), notifications outside layout flow, Four Rules first, contextual help, system light/dark themes, explicit new/existing account mode, email and age/agreement validation, verification-code fallback, consent-safe Google continuation, invitation return preservation, and optional names in outgoing invitation text.

## Production order
1. Deploy the paired API update first: it rejects Auth users whose authoritative app_metadata.halo_terms_pending is true. This cannot be cleared through editable user metadata.
2. Apply `supabase/migrations/20261223140000_halo_google_agreements.sql` in HALO-prod. It marks only new Google identities pending and provides an authenticated, version-checked receipt RPC. Existing email enforcement remains intact. No prior account is marked pending. Do not enable Google before the API guard is live.
3. Configure the Supabase Google provider with the project's real Google OAuth client. Register the Supabase callback with Google and HALO's existing `/my-halo/` and `/join/continue/*` redirects with Supabase. Do not replace redirect allowlists with unrestricted wildcards. Confirm the Google consent screen uses HALO branding. Provider-console navigation was unreliable during implementation; real Google configuration and consent-screen branding remain unverified.
4. Set `PUBLIC_HALO_GOOGLE_SIGN_IN=true` and `PUBLIC_HALO_GOOGLE_AGREEMENTS_ENABLED=1`, then build/deploy the website. Without both, Google remains hidden while policies are active.
5. Install BOTH HTML templates in `supabase/templates/` (Confirm signup and Magic Link). Subject: `Confirm your email address · HALO` / `Your HALO sign-in`. SMTP From name: `HALO`; From address: the already verified transactional address. Do not set one inviter's personal name as the global Auth sender. Template link and code must use Supabase's supplied variables, never fabricated tokens or expiry claims.
6. Verify real Google and email journeys on mobile, including an invitation, before broader rollout. The local synthetic suite does not prove provider credentials, email inbox placement, or OAuth consent branding.

## Sender names
Optional inviter/invitee names are text in the message the sender chooses to share. They are not public link metadata or SMTP identities. Verification emails identify HALO. Dynamic “Gordon via HALO” SMTP senders would require a reviewed Auth email hook with trusted invitation attribution; this release does not pretend the global SMTP sender is per-invitation.

## Email authentication observations, 23 Dec 2026
Public DNS: root SPF authorizes Zoho; `_dmarc` is `p=quarantine` with relaxed alignment; `resend._domainkey` exists. `send.thehalomethod.co` currently aliases `send.forge.rmta.net`. These observations alone do not establish that the real Auth email passes aligned SPF/DKIM. Verify Resend's current domain status and inspect authentication results from an operator's test email before changing DNS. Preserve existing Zoho/forwarding records; do not add a second SPF record.

## Warm-up and monitoring
Use only requested authentication emails and explicitly opted-in summaries. Begin with a small cohort of willing testers, send consistently, expand only when deliveries and genuine first check-ins are healthy. Do not send artificial warm-up traffic, repeated sign-in emails, unsolicited campaigns, or automatically opt anyone into summaries. Monitor delivery delays, bounces, complaints and actual confirmation latency by mailbox provider; aggregate only. Pause expansion when delays/complaints rise. Ask willing testers to mark a requested email as not spam if it was misplaced. Warm-up is ongoing reputation building, not an instant configuration switch; inbox placement is not guaranteed.

Sources: https://supabase.com/docs/guides/auth/social-sign-in/auth-google ; https://supabase.com/docs/guides/auth/auth-email-templates ; https://resend.com/guides/email/new-domain-emails-going-to-spam
