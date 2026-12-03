# HALO member policy release

## Review before publication

- **Confirmed:** Install Once LLC is the contracting entity and privacy controller. Mailing address: 530 Wainscott NW Rd, #373, Wainscott, NY 11975, United States.
- **Open:** Provision `hello@thehalomethod.co` and test receiving and replying to a privacy request. Confirm the proposed adult-only signup rule, launch markets, accessibility of support, and the process for verified privacy requests.
- Validate the actual processor list, AI provider settings, data residency, subprocessors, international transfers and retention/backup rules. Add any regional disclosures required for the launch audience, including purposes and legal bases, retention periods or criteria, and rights and complaint contacts. Check community copying and account-erasure behavior against the final wording.
- Approve both policies and archive the exact released text under its version before changing any policy copy. The date-like string is a version identifier, not an asserted effective date. Add the confirmed effective date to the approved text before publishing.
- Review mobile app disclosures separately before its app-store release. This work applies to the web membership flows only.

## Staged release

1. Confirm the exact HALO Supabase project and review existing Auth triggers. In a staging project first, apply only `20261203130000_halo_member_agreements.sql`. It installs a private policy release row and receipts, with enforcement initially **off**. Do not apply unrelated SQL.
2. Build a staging site with `PUBLIC_HALO_MEMBER_POLICIES_ENABLED=1`. Test both My HALO and community/legacy account signup on desktop and mobile. Leave the checkbox unchecked to confirm returning sign-in still works and no account can be created via those forms without agreement. Verify the checkbox starts unchecked, links open both documents without losing the form, and reminders and analytics remain separate.
3. In staging, verify a synthetic signup produces one receipt with the account ID, the two displayed versions, and database time. A returning account should create no new receipt. Editing Auth user metadata must not edit the recorded receipt. No IP address, email address, or user agent is stored in the receipt.
4. After policy approval and successful staging, release the migration and flagged build in production. Do not announce enrollment until the policy links work, the versions match the release row, and a controlled signup records the receipt. Then enable database enforcement:

   ```sql
   UPDATE halo_member_legal.policy_release
   SET enforce_new_accounts = true
   WHERE singleton
     AND terms_version = '2026-12-03.1'
     AND privacy_version = '2026-12-03.1';
   ```

5. Verify an agreed signup works and a non-UI signup missing the current agreement fails. The database gate affects all new Auth user inserts, including invites and provisioning, so test every enabled provider and operator onboarding route first. It does not rewrite or prompt existing accounts.

To recover from a signup regression, pause new account creation in Supabase and keep existing member sign-in available while diagnosing the issue. Do not discard receipts or roll back consent records. Do not enable any optional email or analytics setting through the member agreement.
