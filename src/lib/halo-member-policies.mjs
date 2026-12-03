export const MEMBER_POLICIES = Object.freeze({
  terms: '2026-12-03.1',
  privacy: '2026-12-03.1',
});

export function memberOtpOptions(agreement) {
  if (!agreement) return {};
  if (!agreement.checked) return { shouldCreateUser: false };
  return {
    shouldCreateUser: true,
    data: { halo_member_agreement: { accepted: true, ...MEMBER_POLICIES } },
  };
}
