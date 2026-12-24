# HALO reader rollout

The static host builds the existing app and then runs scripts/release-reader.mjs. It activates for the HALO production Supabase URL. The public reader-release folder is a compiled static distribution. It contains only public configuration. Its source commit and asset digests are in reader-release.json. Keep environment files, source maps and service keys out of the distribution.

The previous app and its invitations remain at /my-halo/. Reader sign-in returns through that same path with a PKCE code and a fresh reader intent. Other callbacks stay with the original app. Reader journal data is separate and requires authenticated server authorization. There is no automatic transfer of original plans. Reader pages enforce the signup flow in the client. Static editorial assets are public. Both apps have independent sessions.

Before release, run the native checks and the invitation tests on the configured synthetic build. Then run the release script with HALO_READER_TEST=1, followed by node scripts/verify-reader.mjs and the invitation tests again. Run reader browser tests against the assembled dist with mocked providers. Check the actual homepage bundle, protected routes, auth return, previous plans, legal pages and API readiness separately after deployment.

To roll back the website, redeploy the preceding successful static deploy or rebuild with HALO_READER_DISABLED=1. Preserve the account and journal tables. Do not restore an old database snapshot for a frontend rollback. A rollback does not remove the new journal data.
