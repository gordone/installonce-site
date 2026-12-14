# Invitation to signed-in: release acceptance

## Desired journey

Open invitation -> understand 1-60-7 -> Join once -> enter email and required signup assent -> verify email -> automatically finish membership -> editable private card. Returning members skip signup assent. Joining never turns on grid sharing or summary emails. No second Join, tutorial, book interruption, group name or questionnaire is required.

## Two independent gates

1. Automated transport gate: `npm run test:native-halo`; build the configured native site with Invitations v2.2, policy pages and synthetic Supabase/API settings; `python scripts/check-invitation-preauth.py --output outputs/preauth`. This exercises the real compiled pages and Supabase SDK with intercepted network responses, not real email. The machine-readable report labels delivery and physical-device checks unverified. Existing source `tests/test_invitation_v22_browser.py` covers successful signed-in membership, new-user card entry, legacy links, and a fresh browser returning from a WhatsApp-like context. Re-run it against this website build.
2. Real delivery/device gate: one operator-owned QA account and one operator-authorized invitation; no member contact lists. A mocked test never satisfies this gate. Keep this gate open until the following matrix is observed.

## Physical-device and inbox matrix

- iPhone: WhatsApp invitation -> iOS Mail/Gmail -> Safari, including opening email in another browser.
- Android: WhatsApp invitation -> Gmail -> Chrome.
- Desktop: an inbox link -> browser; include Outlook/Microsoft 365 when an operator-owned inbox is available to exercise link scanning.
- For each supported environment, verify both a new account and returning account. Explicitly record unavailable environments instead of claiming coverage from a user-agent string.
- Repeat with interrupted sign-in, a fresh resend, using the older email after a resend, and a genuinely expired email. Original invitation expiry is tested separately from sign-in email expiry.

## Record timings, not credentials

For each authorized run, record only a random run label, device/browser category and timestamps: invitation opened; Join tapped; email submitted; provider accepted; provider delivered/deferred/bounced if available; email visible in inbox or Spam; link opened; session established; editable card visible. Distinguish provider handoff, receiving-server delivery, inbox placement and user-open time. Never retain email addresses, member IDs, magic links, invitation secrets, access/refresh tokens, private cards, evidence or message bodies in QA reports/screenshots.

Initial quality target: median request-to-inbox under 30 seconds and all observed deliveries under 60 seconds, measured across at least five controlled runs per available inbox/device combination. These are proposed acceptance targets, not measured HALO performance. Any user-visible expired link immediately after delivery is a failure. Never extend production token lifetime or disable email verification just to make the test pass.

## Failure recovery requirements

- A sent email enables an explicit resend after a 60-second cooldown; server limits still apply. No automatic resend loop.
- Use the most recent email. Cancel/sign-out invalidates client timers.
- Expired/used sign-in links get a plain-language explanation and a new-link action. Keep the separate invitation acceptance ticket through retry; revalidate membership on the server.
- A send failure preserves the entered address and invitation. Raw provider errors are not shown or logged.
- Expired/revoked/full invitation links do not start authentication or create membership.

## Operational diagnosis and possible next change

Verify actual Supabase SMTP provider, configured OTP lifetime, mail-template links and Resend click tracking, using read-only configuration and scoped events for the authorized test only. Confirm API acceptance and receiving-server events before attributing delay to the UI. Email scanners can consume single-use links; do not assume this caused a particular report without evidence.

If link reliability remains poor, stage a six-digit email-code route in a beta flag. Keeping the code-entry screen in the original browser avoids the email-to-browser link handoff and link scanning. It still depends on email delivery and must be tested with the same inbox gate. It requires a reviewed Supabase email-template change and is not activated by the recovery UI PR.

## Current boundary

No production signup, real invitation, email delivery, template change or auth expiry adjustment is performed by the automated run. The pending new QA account needs the operator's action-time agreement confirmation before its creation. A provider configuration change must be separately reviewed; no credentials should be pasted into chat.
