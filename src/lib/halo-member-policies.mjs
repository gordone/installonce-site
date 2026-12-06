export const MEMBER_POLICIES = Object.freeze({
  terms: '2026-12-03.1',
  privacy: '2026-12-03.1',
});

export function memberPolicyEffectiveDate(values) {
  if (values.PUBLIC_HALO_MEMBER_POLICIES_ENABLED !== '1') return null;
  const date = values.PUBLIC_HALO_MEMBER_POLICIES_EFFECTIVE_DATE;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
    throw new Error('Published HALO policies require an approved PUBLIC_HALO_MEMBER_POLICIES_EFFECTIVE_DATE (YYYY-MM-DD)');
  }
  const parsed = new Date(date + 'T00:00:00Z');
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new Error('HALO policy effective date is not a valid calendar date');
  }
  return date;
}

export function memberOtpOptions(agreement) {
  if (!agreement) return {};
  if (!agreement.checked) return { shouldCreateUser: false };
  return {
    shouldCreateUser: true,
    data: { halo_member_agreement: { accepted: true, ...MEMBER_POLICIES } },
  };
}
