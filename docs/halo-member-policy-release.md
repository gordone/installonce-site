# HALO member policy release

## Review before publication

- **Confirmed:** Install Once LLC is the contracting entity and privacy controller. Mailing address: 530 Wainscott NW Rd, #373, Wainscott, NY 11975, United States.
- **Mailbox verified 2026-12-06:** `hello@thehalomethod.co` receives email in Zoho and replies reach the operator's Gmail with SPF, DKIM and DMARC passing. Gmail placed the first test reply in Spam; the operator marked it not spam. Monitor inbox placement. Confirm launch markets, accessibility of support, and the process for verified privacy requests.
- Validate the actual processor list, AI provider settings, data residency, subprocessors, international transfers and retention/backup rules. Add any regional disclosures required for the launch audience, including purposes and legal bases, retention periods or criteria, and rights and complaint contacts. Check community copying and account-erasure behavior against the final wording.
- Approve both policies and archive the exact released text under its version before changing any policy copy. The version identifiers are not effective dates. Set `PUBLIC_HALO_MEMBER_POLICIES_EFFECTIVE_DATE` to the approved date (YYYY-MM-DD) when publishing; the build requires it and both policy pages display it.
- Review mobile app disclosures separately before its app-store release. This work applies to the web membership flows only.

## Staged release

1. Confirm the exact HALO Supabase project and review existing Auth triggers. In a staging project first, apply only `20261203130000_halo_member_agreements.sql`. It installs a private policy release row and receipts, with enforcement initially **off**. Do not apply unrelated SQL.
2. Build a staging site with `PUBLIC_HALO_MEMBER_POLICIES_ENABLED=1` and a synthetic effective date. Test both My HALO and community/legacy account signup on desktop and mobile. Leave the checkbox unchecked to confirm returning sign-in still works and no account can be created via those forms without agreement. Verify the checkbox starts unchecked, links open both documents without losing the form, and reminders and analytics remain separate. Google sign-in is intentionally not shown in this release because it does not capture a versioned agreement for first-time users.
3. In staging, verify a synthetic signup produces one receipt with the account ID, the two displayed versions, and database time. A returning account should create no new receipt. Editing Auth user metadata must not edit the recorded receipt. No IP address, email address, or user agent is stored in the receipt.
4. After policy approval and successful staging, release the migration and flagged build in production. Do not announce enrollment until the policy links work, the versions match the release row, and a controlled signup records the receipt. Have the operator complete email verification on a fresh test account, then use its Auth user ID in the SQL Editor to check the receipt. The query returns only booleans; use the UUID from the controlled test, not another member's ID:

   ```sql
   SELECT
     EXISTS (
       SELECT 1 FROM auth.users
       WHERE id = '00000000-0000-0000-0000-000000000000'::uuid
         AND email_confirmed_at IS NOT NULL
     ) AS email_verified,
     EXISTS (
       SELECT 1 FROM halo_member_legal.signup_receipts AS receipt
       JOIN halo_member_legal.policy_release AS release ON release.singleton
       WHERE receipt.owner_id = '00000000-0000-0000-0000-000000000000'::uuid
         AND receipt.terms_version = release.terms_version
         AND receipt.privacy_version = release.privacy_version
     ) AS current_agreement_recorded;
   ```

   Only after both values are true, enable database enforcement:

   ```sql
   UPDATE halo_member_legal.policy_release
   SET enforce_new_accounts = true
   WHERE singleton
     AND terms_version = '2026-12-03.1'
     AND privacy_version = '2026-12-03.1'
   RETURNING enforce_new_accounts;
   ```

5. Verify an agreed signup works and a non-UI signup missing the current agreement fails. The database gate affects all new Auth user inserts, including invites and provisioning, so test every enabled provider and operator onboarding route first. It does not rewrite or prompt existing accounts.

To recover from a signup regression, pause new account creation in Supabase and keep existing member sign-in available while diagnosing the issue. Do not discard receipts or roll back consent records. Do not enable any optional email or analytics setting through the member agreement.
