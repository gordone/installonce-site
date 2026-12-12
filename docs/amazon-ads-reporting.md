# Amazon Ads launch reporting

Staff URL: `/admin/launch/#amazon-ads`.

The existing `halo_launch_staff` assignment protects all data. No new staff assignment is made. Apply `supabase/migrations/20261212130000_halo_amazon_ads_reporting.sql` before using the UI. No API-service or ad-account changes are required. The interface appears only after staff verification and a successful guarded snapshot; missing schema shows an unavailable message.

## Import workflow

Export daily Sponsored Products author reports from each marketplace (US/USD, UK/GBP, CA/CAD, AU/AUD). Use Campaign reports for headline totals and Advertised product reports for format-level royalty estimates. Reports must use 14-day attribution. XLSX exports must be saved as comma-separated CSV first. Search-term and targeting reports are not supported in this initial release.

Required headings: `Date,Campaign ID,Campaign Name,Impressions,Clicks,Spend,14 Day Total Orders,14 Day Total Units,14 Day Total Sales`. Modern `Purchases`, `Units sold` and `Sales` headings are also accepted. Advertised product reports additionally need `Ad Group ID` (or `Ad Group Name`) and `Advertised ASIN`. When both ID and name exist, use stable IDs. Do not combine multiple ad products or placements into these files. No customer or recipient data belongs in uploads.

Select the exact complete exported date window, not merely dates with sales. Check report previews normalized totals without saving. Confirm import explicitly replaces that market/report-type/date range in one transaction. Omitted rows in a correction are removed. Other markets and report types remain unchanged. Duplicate grains and malformed fields are rejected. For a zero-activity window, include a zero-valued daily row for a real campaign; header-only files are rejected to prevent accidental clearing. Refresh the recent 30 days to capture delayed attributed orders. Max 5 MB / 5,000 rows.

Only projected aggregate fields are persisted; raw CSV files are neither uploaded nor retained. Import metadata records the filename, period, timestamp, row count and aggregate totals. Avoid personal details in filenames and campaign names. Sources and supplied rates remain staff-only. Browser state clears on authentication changes; reports are not written to localStorage. CSV exports escape spreadsheet formulas. No Amazon credentials, contact data, paid AI calls or ad changes are involved.

## Metrics and limitations

Campaign totals and product totals are never added together. Ratios use sums, not averages of row ratios. Missing report coverage is labelled; a missing report is not a zero. Combined monetary figures require supplied daily USD-per-local-unit rates for every non-US row. Rate provenance is recorded; range-wide rates are operator assumptions, not live exchange feeds. Country rows retain native currency. Counts can be compared without exchange rates.

Net-per-copy royalty estimates use each known HALO ASIN's format and the latest effective marketplace/format rate. Unknown ASINs with units or missing rates suppress estimates. Estimated ad contribution is estimated net royalties less the product-report ad spend; it excludes other costs and is not proof of incremental profit. This initial model assumes a format's per-copy net royalty applies to all that report row's attributed units; verify against KDP before relying on it. Recent 14 days are labelled provisional. KDP reporting dates and Australian paperback marketplace attribution differ from Ads.

No automatic imports, historical exchange-rate service, search-term analysis, KDP royalty feed or spend alerts are included. Initial state is empty until operator report imports. Reports are limited to 367 selected days and 50,000 facts per snapshot. Import history retains metadata, not superseded row-level snapshots.

## Database/API

Four RLS-protected tables: `halo_amazon_ads_imports`, `halo_amazon_ads_facts`, `halo_amazon_ads_fx`, `halo_amazon_ads_royalties`. Existing authenticated launch staff can read; direct writes are revoked. Three SECURITY DEFINER PostgREST RPCs validate `auth.uid()` against staff on every call, use an empty search path and have PUBLIC/anon execution revoked:

- `halo_amazon_ads_snapshot(p_start,p_end)`
- `halo_amazon_ads_import(p_market,p_kind,p_start,p_end,p_source,p_rows)`
- `halo_amazon_ads_rates(p_kind,p_market,p_start,p_end,p_value,p_source,p_format)`

Imports serialize per market/report kind with transaction advisory locks. Invalid rows roll back the complete replacement. No new feature flag, subscription, private member-table access, or email workflow is introduced.

Validation: `npm run test:amazon-ads`; `npm run test:native-halo`; `npm run build`. Browser QA must use synthetic aggregates and verify mobile first, staff gating, import confirmation, failed imports, exports, and authentication switching. Production migration and deployment must be verified separately; passing local tests does not establish live availability.
