// Keep existing invitation, account recovery and plan links working on the new homepage.
// No remote destination or private query value is ever accepted as a redirect target.
(() => {
  const params = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.slice(1));
  const origin = location.origin;
  const fromRoot = location.pathname === "/";
  const fromPractice = /^\/my-halo\/?$/.test(location.pathname);
  const legacy =
    [
      "invite",
      "acceptance",
      "access_token",
      "refresh_token",
      "error",
      "error_code",
      "type",
    ].some((key) => hash.has(key)) ||
    ["friend", "halo", "blueprint", "menu", "streamlined"].some((key) =>
      params.has(key),
    );
  const code = params.get("code");
  if (fromRoot && (legacy || code)) {
    location.replace(origin + "/my-halo/" + location.search + location.hash);
    return;
  }
  if (!fromPractice || legacy || location.hash || !code || code.length > 1024)
    return;
  try {
    const pending = JSON.parse(
      localStorage.getItem("halo.reader.auth.v1.intent") || "null",
    );
    if (
      !pending ||
      !Number.isSafeInteger(pending.at) ||
      Date.now() - pending.at > 3600000 ||
      pending.at > Date.now() + 60000
    )
      return;
    const next = new URL("/auth/callback/", origin);
    next.searchParams.set("code", code);
    location.replace(next.href);
  } catch {
    /* Let the original application handle its own sign-in links. */
  }
})();
