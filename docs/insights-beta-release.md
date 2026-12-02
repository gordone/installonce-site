# Insights Beta production release

Approved in chat 2026-12-02. Pins source 60f2fe83bb1b6ccfc1253f110740b1a491561f16, including merged Insights PR80/81 and report-save fix PR82. Migration ledger checked through009; reviewed011 (off-by-default preferences dependency),012 and013 applied transactionally with checksum validation. No sender, billing, public aggregates or circles are activated.

API flags: HALO_INSIGHTS_BETA_NAV=1, HALO_INSIGHTS_PERSONAL_BETA=1, HALO_INSIGHTS_EXECUTION_BETA=1, HALO_INSIGHTS_COMMUNITY_BETA=0. Existing effective Free/Plus Preview entitlements remain authoritative. Community activation was withheld by automatic review to preserve the earlier disabled-Community instruction.

The host analytics allowlist accepts only category and enumerated feedback, under existing opt-in, DNT/GPC and pseudonymous visitor rules. It drops member text, plan/account/insight IDs and all unknown values. No new automatic opt-in is created.

Verify API readiness, exact Render commits, authenticated Insights navigation and Personal/Execution category states after deployment. Do not invent metrics if evidence is insufficient. For rollback disable the three enabled flags and restore the previous pinned website release; retain schema/history records and entitlements.
