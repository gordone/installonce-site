# Dark card and navigation feedback

- Keep the app dark regardless of device color preference; preserve the paper Identity Card.
- Show a labelled flip icon on the card; keep timer and save below it.
- Use distinct selected Four Rules controls. Background planning must not freeze a disabled check-in form.
- In tracking-first mode, changed saved identity text offers Replace and archive or Cancel. Replacement uses the existing atomic switch API and starts Day 1; Cancel restores saved wording. Unchanged identity saves retain the cycle. Preview drafts retain their existing separate draft workflow.
- Move How it works to the top header and invitation actions into its Friends menu.
- Preserve invitation intent through stale HALO URLs and failed account refresh; never fall back to Account for pending invitations.

Validation: 12 delayed/failed planning/card browser cases, 7 navigation/theme/card regressions, 23 compiled mobile/desktop auth/invitation cases, 4 stale-link/account-refresh recovery cases, 18 compiled pre-auth cases, 74 website checks, 47-page build. All executed locally with synthetic Auth/API traffic. No email sent or production data changed. Full CI remains separate.

No migration or new feature flag in this change. Google activation is still blocked on the existing consent migration, actual provider setup and website flags from the previous release. Production-console access was rejected by automatic approval review. Never expose a nonworking Google button or bypass the agreement gate.
