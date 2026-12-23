import { auth, apiOrigin } from "./auth-adapter.js";
import { cardIdentityChanged, mountPractice1607 } from "./practice1607.js";
import { currentReports, celebrationForSave, showCelebration } from "./celebrations.js";

const $ = (id) => document.getElementById(id);
const DAY = 86400000;
// The first-party host enables the reviewed interface; query flags also support local previews.
const hostedStreamlined = auth.experience === "streamlined";
const streamlined = hostedStreamlined || new URLSearchParams(location.search).get("streamlined") === "1";
const menu1607 = streamlined && new URLSearchParams(location.search).get("menu") !== "overview";
let practiceModule = null, disposePractice = () => {};
let planNavigation = 0;
let overviewExamples = null;
let backgroundBuild = null;
let trackingStartAttempt = null, trackingPlanning = null, planningFreshness = null;
let fourRulesState = {key:null,records:[],loading:false,error:false,request:0,drafts:{}};
let celebrationCleanup=()=>{};
const celebratedReports=new Set();
function clearFourRules() { fourRulesState={key:null,records:[],loading:false,error:false,request:fourRulesState.request+1,drafts:{}}; }
let practiceStage = "week", libraryQuery = "";
const guestCardKey = "halo:guest-card:v1";
function readGuestCard() {
  if (!hostedStreamlined) return null;
  try {
    const draft = JSON.parse(sessionStorage.getItem(guestCardKey) || "null");
    if (!draft || !Number.isSafeInteger(draft.savedAt) || draft.savedAt > Date.now() ||
        Date.now() - draft.savedAt >= DAY || typeof draft.statement !== "string" ||
        !draft.statement.trim() || draft.statement.length > 4000 ||
        typeof draft.proof !== "string" || draft.proof.length > 4000 ||
        !Number.isInteger(draft.duration) || draft.duration < 1 || draft.duration > 3650) {
      sessionStorage.removeItem(guestCardKey);
      return null;
    }
    return draft;
  } catch { return null; }
}
function clearGuestCard() {
  if (!hostedStreamlined) return;
  try { sessionStorage.removeItem(guestCardKey); } catch { /* Storage may be disabled. */ }
}
const nativePaths = {today:hostedStreamlined ? "/" : "/my-halo/overview/",halos:"/my-halo/dashboard/",plus:"/my-halo/plus/"};
const nativeHost = location.pathname.startsWith("/my-halo/") || (hostedStreamlined && location.pathname === "/");
const routeView = () => Object.keys(nativePaths).find((key) => nativePaths[key] === location.pathname) || "today";
const requestedPlan = () => {
  const entryPath = location.pathname === nativePaths.today || (hostedStreamlined && ["/my-halo/", "/my-halo/overview/"].includes(location.pathname));
  const value = entryPath ? new URLSearchParams(location.search).get("halo") : null;
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value) ? value : null;
};
function requestedBlueprint() {
  if (!nativeHost || !menu1607 || routeView() !== "today" || requestedPlan()) return null;
  const value = new URLSearchParams(location.search).get("blueprint");
  return value && /^[a-z0-9-]{1,64}$/.test(value) ? value : null;
}
const state = { owner: null, token: null, epoch: 0, busy: false, connecting: false, locked: false,
  view: nativeHost && routeView() !== "today" ? routeView() : "create", policy: null, plan: null, initiative: null, history: [], sample: false,
  haloHistory: [], haloHistoryCursor:null, haloHistoryFilter:"all", haloHistoryComplete:false, collectionFilter:"all",
  items: [], cursor: null, active: [], entry: "", horizon: "7", attempt: null, receipt: null,
  editor: null, identityDraft: null, interpretationAttempt: null, interpretationProposal: null, outputLanguage: "", repeat: null, localSignedOut: false };
const requests = new Set();
if (menu1607 && (!nativeHost || routeView() === "today")) state.view = "practice";
let retry = null;
let calendarKey = "";
let timer = { plan: null, remaining: 60, deadline: null, interval: null };
let bookLibrary = { items: null, pending: false, failed: false };
let personalBlueprints = {}, communityBlueprints = {};
let metricView = "";
if (streamlined) {
  document.body.classList.add("streamlined");
  const nav = document.querySelector('nav[aria-label="Main navigation"]');
  nav.replaceChildren();
  for (const [view, label] of [["today", "1·60·7"], ["home", "My HALO"], ["library", "Blueprints"], ["community", "Community"]]) {
    const control = node("button", label); control.type = "button";
    if (view === "home") control.id = "identity-home"; else control.dataset.view = view;
    nav.append(control);
  }
  const account = node("button", "Account"); account.type = "button"; account.dataset.view = "account";
  const top = document.querySelector(".topbar > .row");
  const help=node("a","How it works","top-help");help.href="/how-it-works/";top.prepend(help,account);
  const friends=node("details",null,"top-friends");friends.id="top-friends";friends.hidden=true;
  friends.append(node("summary","Friends"),node("div",null,"top-friends-actions"));top.prepend(friends);
}
for (const brand of document.querySelectorAll(".sidebar .brand, .native-halo-mobile")) {
  if (!brand.querySelector(".brand-beta")) {
    const beta = node("span", "Beta", "brand-beta");
    (brand.querySelector(".native-halo-wordmark") || brand.firstChild)?.after(beta);
  }
}
function metric(event, details = {}) {
  if (!state.owner || state.locked || state.sample) return;
  // Host may capture only after analytics consent. No plan/account IDs or text.
  window.dispatchEvent(new CustomEvent("halo:preview-metric", { detail: {
    event, tier: state.policy?.entitlement === "plus_preview" ? "plus_preview" : "free", ...details
  } }));
}

function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text !== undefined && text !== null) el.textContent = String(text);
  if (cls) el.className = cls;
  return el;
}
function button(text, fn, { primary = false, disabled = false, cls = "" } = {}) {
  const el = node("button", text, [primary ? "primary" : "", cls].filter(Boolean).join(" "));
  const tips={"My Plan":"View your Blueprint, Timeline and Milestones. Your card is where you change your plan.","My Progress":"Review your saved check-ins. Dates and the timer do not count as evidence.","Invite friends":"Recommend HALO without connecting accounts.","Practice together":"Choose a private one-friend or named-group connection. Grid sharing starts off.","Save my card":"Save your exact words and go to your daily Four Rules check-in.","60 second timer":"Take one small action. The timer does not record completion.","Turn card over":"Edit the small action on the back of your card."};
  if(tips[text])el.title=tips[text];
  el.type = "button"; el.dataset.baseDisabled = String(disabled);
  el.disabled = disabled || state.busy; el.addEventListener("click", fn); return el;
}
function panel(title, ...children) { const el = node("section", null, "card"); if (title) el.append(node("h2", title)); el.append(...children); return el; }
function row(...children) { const el = node("div", null, "row"); el.append(...children); return el; }
function badge(text) { return node("span", text, "badge"); }
function actions(...children) { const el = row(...children); el.className = "actions"; return el; }
function stack(...children) { const el = node("div", null, "stack"); el.append(...children); return el; }
// One presentation component for All Plans and every streamlined Timeline card.
function HALOListCard({title, subtitle, badgeText, progress, metadata = [], actions: controls = [], expandableContent = null}) {
  const card = panel(null); card.classList.add("my-halo-list-card", "halo-list-card");
  const header = row(node("h3", title), badge(badgeText)); header.classList.add("halo-list-card-header");
  card.append(header);
  if (subtitle) card.append(node("p", subtitle, "secondary"));
  for (const text of metadata) card.append(node("p", text, "meta"));
  const {completed, total, label, fallback} = progress || {};
  if (Number.isInteger(completed) && Number.isInteger(total) && total > 0 && completed >= 0 && completed <= total) {
    const bar = node("progress"); bar.max = total; bar.value = completed;
    bar.setAttribute("aria-label", label || "Actions reported complete for " + title);
    card.append(bar, node("p", `${completed} of ${total} actions reported complete`, "meta halo-progress-caption"));
  } else card.append(node("p", fallback || "Open this HALO to view recorded progress.", "meta halo-progress-caption"));
  const buttons = row(...controls); buttons.classList.add("halo-list-card-actions"); card.append(buttons);
  if (expandableContent) card.append(expandableContent);
  return card;
}
function actionReportedComplete(action, plan) {
  // The server validates status/confirmation; correction records invalidate old observations.
  return action.status === "completed" && action.completion_confirmation?.actor_id === plan.owner_id &&
    action.evidence_ids.some(id => { const e = plan.evidence.find(entry => entry.id === id);
      return e && e.kind !== "practice_timer" && e.confirmation?.actor_id === plan.owner_id; });
}
function timelineActionCard(action, plan, {preview = false} = {}) {
  const detail = node("div", null, "halo-list-card-details"); detail.hidden = true;
  detail.id = "timeline-action-" + action.id; detail.tabIndex = -1;
  const disclosure = node("details", null, "halo-action-disclosure");
  disclosure.append(node("summary", "Action details"), detail); detail.hidden = false;
  if (preview) detail.append(node("p", "Definition of done: " + action.done_criterion, "secondary"));
  else {
    detail.append(taskCard(action,{showHeading:false,showEvidence:false,expandedDefinition:true}));
    const linked = node("section"); linked.append(node("h4", "Linked Milestones"));
    for (const id of action.condition_ids) {
      const c = plan.wembt.conditions.find(item => item.id === id); if (!c) continue;
      linked.append(node("p", c.title, "preserve"), node("p", c.acceptance_criterion, "meta"),
        button("Edit Milestone", () => editMilestone(c), {disabled:!editable(),cls:"subtle"}));
    }
    detail.append(linked, row(
      button("Edit schedule", () => editFields("Edit action schedule", "/schedule", [
        {name:"day",label:"Plan day",type:"number",min:1,max:plan.horizon_days,value:action.day_offset,required:true},
      ], v => ({moves:{[action.id]:Number(v.day)}})), {disabled:!editable() || action.status !== "planned",cls:"subtle"}),
      button("Review plan", () => { state.view = "review"; render(); }, {cls:"subtle"})));
  }
  const card = HALOListCard({title:action.description, subtitle:"Done when: " + action.done_criterion,
    badgeText:"Day " + action.day_offset,
    metadata:[`${action.duration_minutes} min estimate · ${action.status === "completed" ? "Completed · your confirmed report" : action.status === "retired" ? "Retired · history kept" : "Proposed"}`],
    progress:{completed:preview ? 0 : Number(actionReportedComplete(action, plan)),total:action.status === "retired" ? 0 : 1,fallback:"Retired action · reports remain in history."},
    actions:[button("Record Evidence", () => recordEvidence(action), {disabled:preview || !editable() || action.status !== "planned"})], expandableContent:disclosure});
  card.dataset.actionId = action.id; card.dataset.status = action.status; return card;
}
function timelineList(plan, {preview = false} = {}) {
  const list = node("ol", null, "timeline timeline-collection");
  for (const day of scheduledDays(plan)) {
    const dayActions = day.action_ids.map(id => plan.blueprint.actions.find(a => a.id === id)).filter(Boolean);
    const active = dayActions.filter(a => a.status !== "retired");
    const group = node("li", null, "timeline-day"); group.dataset.day = String(day.day_offset);
    group.append(node("h3", "Day " + day.day_offset), node("p", `${active.length} ${active.length === 1 ? "action" : "actions"}${dayActions.length !== active.length ? " · " + (dayActions.length-active.length) + " retired" : ""}`, "meta timeline-day-count"));
    for (const action of dayActions) group.append(timelineActionCard(action,plan,{preview}));
    if (!dayActions.length) group.append(node("p", "No action scheduled. This is not a completion report.", "meta"));
    list.append(group);
  }
  return list;
}
function previewUrl(path) { return path + (streamlined && !hostedStreamlined ? (path.includes("?") ? "&" : "?") + "streamlined=1" + (menu1607 ? "&menu=1607" : "") : ""); }
let noticeTimer;
function notice(text, readRetry = null) {
  clearTimeout(noticeTimer);
  const wrap=$("notice-wrap");
  const actionable=!!readRetry || /could not|unavailable|failed|invalid|cannot|can't|not allowed|limit|try again|retry/i.test(text || "");
  wrap.dataset.presentation=actionable ? "inline" : "toast";
  wrap.querySelector(".toast-dismiss")?.remove();
  if(actionable){const dismiss=button("Dismiss notification",()=>notice(""),{cls:"toast-dismiss"});dismiss.setAttribute("aria-label","Dismiss notification");dismiss.textContent="×";wrap.append(dismiss);}
  else if(text)noticeTimer=setTimeout(()=>notice(""),9000);
  wrap.hidden = !text; $("notice").textContent = text || "";
  retry = readRetry; $("retry").hidden = !readRetry;
}

function busy(value, building = false) {
  state.busy = value; $("building").hidden = !(value && building);
  $("main").setAttribute("aria-busy", String(value));
  for (const el of document.querySelectorAll("button, input, select, textarea")) {
    // The trusted host owns its sign-in dialog's loading/cancel state.
    if (el.dataset.allowBusy === "true" || el.closest("#halo-signin-dialog")) continue;
    el.disabled = value || el.dataset.baseDisabled === "true";
  }
}
function abort() {
  state.epoch++; for (const c of requests) c.abort(); requests.clear();
  if (backgroundBuild?.status === "building") {
    backgroundBuild.status = "interrupted"; backgroundBuild.model.building = false;
    backgroundBuild.model.buildError = "Build interrupted. Reconnect and use the same entry to recover it.";
  }
}
function stopTimer() { if (timer.interval) clearInterval(timer.interval); timer = { plan: null, remaining: 60, deadline: null, interval: null }; }
function closeEditor(clear = true) {
  if ($("editor").open) $("editor").close(); $("edit-fields").replaceChildren();
  $("edit-error").textContent = ""; if (clear) state.editor = null;
}
function cancelEditor() {
  const cancel = state.editor?.cancel; closeEditor(); cancel?.();
}
function clearPrivate() {
  celebrationCleanup();celebratedReports.clear();
  clearGuestCard(); clearInvitations(); invitationPending(true); acceptancePending(true); state.scorecardDay=null; state.scorecardTab="today"; state.scorecardTimerOpen=false;
  abort(); stopTimer(); closeEditor(); clearInsights(); clearCommunity(); clearTeams(); clearFourRules();
  disposePractice(); practiceModule = null; backgroundBuild = null;
  trackingStartAttempt = null; trackingPlanning = null; planningFreshness = null;
  state.seedBlueprint = null; state.previewBlueprint = null; state.blueprintReturn = null; state.retainedDraft = null;
  personalBlueprints = {}; communityBlueprints = {};
  state.accountEmail = null; state.haloHistory = []; state.haloHistoryCursor = null; state.haloHistoryComplete = false; state.haloHistoryFilter = "all"; state.collectionFilter = "all";
  Object.assign(state, { owner: null, token: null, locked: false, busy: false, policy: null,
    connecting: false, plan: null, initiative: null, history: [], sample: false, items: [], active: [], cursor: null,
    entry: "", horizon: "7", attempt: null, receipt: null, identityDraft: null, interpretationAttempt: null, interpretationProposal: null, outputLanguage: "", repeat: null, view: menu1607 ? "practice" : "create" });
}
function lock({silent = false} = {}) {
  celebrationCleanup();
  clearFourRules(); clearInvitations();
  clearInsights(); clearCommunity(); clearTeams();
  if (state.view === "teams") closeEditor();
  personalBlueprints = {}; communityBlueprints = {};
  if (state.editor && $("editor").open) state.editor.values = formValues();
  abort(); stopTimer(); closeEditor(false);
  state.token = null; state.locked = true; state.connecting = false; busy(false); render();
  notice(silent ? "" : "Reconnect with the same account to pick up your unsaved changes.");
}
function failure(error) {
  const messages = {
    invitations_unavailable:"Invitations are unavailable in this beta right now.",
    invalid_invitation_request:"Check the invitation code or nickname and try again.",
    invitation_unavailable:"This invitation is no longer available.",
    invitation_not_permitted:"You do not have permission for this invitation action.",
    invitation_limit_reached:"This invitation is full or a temporary limit was reached. Try again later.",
    invitation_rate_limited:"Please wait a minute before trying this invitation again.",
    four_rules_unavailable: "Four Rules is unavailable right now. Your saved work is unchanged.",
    invalid_four_rules_checkin: "Check all four choices and choose an available day, then try again.",
    teams_unavailable: "Teams is unavailable right now.",
    team_item_unavailable: "This Team, invite, or HALO is no longer available to you.",
    team_action_unavailable: "You don't have permission for this Team action.",
    team_limit_reached: "You've reached the limit for this Team action. Free can own one active Team.",
    invalid_team_action: "Check the Team details and any required confirmations.",
    UPGRADE_REQUIRED: "Free supports one active seven-day HALO. Keep this draft; archive another active HALO or choose an eligible weekly HALO.",
    READ_ONLY: "This HALO is read-only. Open the current week or choose an eligible weekly HALO.",
    QUOTA_EXCEEDED: "Your account reached its AI request limit. Check Account for measured usage and the reset time. Saved work is unchanged.",
    language_unavailable: "This generation engine cannot produce that language. Your original words are unchanged.",
    generation_invalid_draft: "HALO couldn’t build a complete draft. Try again. Your card and any previous plan are unchanged.",
    invalid_request: "We couldn’t save those changes. Your text is still here. Check the form and try again.",
    FEATURE_UNAVAILABLE: "This feature is not available in this preview. Saved work is unchanged.",
    revision_conflict: "This HALO changed elsewhere. Your entries are still here. Discard this form and reload before editing the saved version.",
    generation_pending: "This request is still being prepared. Try again with the same entry to recover it without a second request.",
    generation_recovery_required: "We could not confirm the result. Try the same entry again to recover the original request.",
    draft_receipt_not_found: "The unsaved preview expired. Your intention is still here; a new generation uses a new AI request.",
  };
  return messages[error.code] || (error.status === 422
    ? "We couldn’t save those changes. Your text is still here. Check the form and try again."
    : error.status === 404 ? "This HALO or page is no longer available for this account. Reload My HALO."
      : "We could not finish that request. Your entries are still here. Reload saved data before trying again.");
}
async function api(path, method = "GET", body = undefined, extra = {}, token = state.token, epoch = state.epoch, lockOnUnauthorized = true) {
  const controller = new AbortController(); requests.add(controller);
  const timeout = setTimeout(() => controller.abort(), 65000);
  try {
    const response = await fetch((apiOrigin || "") + path, { method, signal: controller.signal,
      headers: { ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...extra },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    if (epoch !== state.epoch) throw new DOMException("Account changed", "AbortError");
    let result = null;
    if (response.status !== 204) { try { result = await response.json(); } catch { throw { status: 503, code: "invalid_response" }; } }
    if (epoch !== state.epoch) throw new DOMException("Account changed", "AbortError");
    if (!response.ok) {
      if (response.status === 401 && !state.connecting && lockOnUnauthorized) {
        const owner = state.owner;
        const replayable = method === "GET" || (method === "POST" && (path === "/halos" || !!extra["Idempotency-Key"]));
        let verified = null;
        if (owner && replayable) {
          try {
            const fresh = await auth.getAccessToken();
            if (fresh && fresh !== token && epoch === state.epoch) {
              const session = await api("/session", "GET", undefined, {}, fresh, epoch, false);
              if (epoch === state.epoch && session?.owner_id === owner && state.owner === owner) {
                verified = fresh;
              }
            }
          } catch { /* An unverified session cannot access private work. */ }
        }
        if (verified && epoch === state.epoch) {
          state.token = verified;
          try { return await api(path, method, body, extra, verified, epoch, false); }
          catch (error) { if (error.status !== 401) throw error; }
        }
        if (epoch === state.epoch) lock();
      }
      throw { status: response.status, code: result?.error || "request_failed" };
    }
    if (method !== "GET") {
      const feature = path === "/halos/generate" ? "initial_generation" : path.endsWith("/activate") ? "activation" : path.endsWith("/checkins") ? "day_report" : path.endsWith("/observations") ? "evidence" : path.endsWith("/checks") ? "milestone_check" : path.includes("/repeat") ? "weekly_repeat" : path.endsWith("/identity") ? "identity_edit" : "saved_change";
      metric("halo_preview_feature_used", {feature});
      if (feature === "evidence" && invitationState.referredPlan === state.plan?.id && !invitationState.firstAction) { invitationState.firstAction=true; metric("referred_first_action"); }
    }
    return result;
  } catch (error) {
    if (epoch !== state.epoch) throw new DOMException("Account changed", "AbortError");
    if (error.status) throw error;
    throw { status: 0, code: "network_uncertain" };
  } finally { clearTimeout(timeout); requests.delete(controller); }
}
async function run(operation, { building = false, readRetry = null } = {}) {
  if (state.busy) return;
  const epoch = state.epoch; busy(true, building); notice("");
  try { await operation(); }
  catch (error) {
    if (epoch !== state.epoch || error.name === "AbortError") return;
    if (state.editor && $("editor").open) {
      $("edit-error").textContent = failure(error);
      $("edit-reload").hidden = !state.plan;
    } else { if (state.view === "create") render(); notice(failure(error), readRetry); }
  } finally { if (epoch === state.epoch) busy(false); }
}
function owned(plan, id) {
  if (!plan || plan.owner_id !== state.owner || (id && plan.id !== id)) throw { status: 503, code: "invalid_response" };
  return plan;
}
async function lists() {
  const epoch = state.epoch;
  const [policy, all, active] = await Promise.all([api("/me/entitlements"), api("/my-halos"), api("/my-halos?active_only=true")]);
  if (epoch !== state.epoch) throw new DOMException("Account changed", "AbortError");
  if (policy.enforcement_ready !== true || !policy.limits || !policy.capabilities || !Array.isArray(all.halos) || !Array.isArray(active.halos)
      || [...all.halos, ...active.halos].some((h) => h.owner_id !== state.owner)) throw { status: 503, code: "FEATURE_UNAVAILABLE" };
  Object.assign(state, { policy, items: all.halos, cursor: all.next_cursor, active: active.halos });
}
async function openPlan(id, initiativeId = null, preferredView = null) {
  const epoch = state.epoch, navigation = ++planNavigation;
  const [plan, history, initiative] = await Promise.all([api("/halos/" + id), api("/halos/" + id + "/history"),
    initiativeId ? api("/initiatives/" + initiativeId) : Promise.resolve(null)]);
  if (epoch !== state.epoch || navigation !== planNavigation) throw new DOMException("HALO context changed", "AbortError");
  owned(plan, id);
  if (!Array.isArray(history.revisions) || !history.revisions.length
      || history.revisions.some((p) => p.owner_id !== state.owner || p.id !== id)
      || (initiative && initiative.owner_id !== state.owner)) throw { status: 503, code: "invalid_response" };
  if (state.seedBlueprint) state.entry = "";
  if (state.plan?.id !== id || state.seedBlueprint) { stopTimer(); clearFourRules(); state.scorecardDay=null; state.scorecardTab="today"; state.scorecardTimerOpen=false; state.moduleDetail = null; }
  Object.assign(state, { plan, history: history.revisions, initiative, sample: false, repeat: null,
    seedBlueprint:null, blueprintReturn:null,
    view: preferredView || (plan.cycle_execution ? "today" : "review") });
  if (nativeHost) historyUrl(plan.id);
  render();
}
function historyUrl(id) { history.replaceState({}, "", previewUrl(nativePaths.today + "?halo=" + encodeURIComponent(id))); }
async function refreshAfterSave(plan, initiativeId = state.initiative?.id, view = state.view) {
  const epoch = state.epoch;
  owned(plan); state.plan = plan; closeEditor(); render();
  try { await lists(); await openPlan(plan.id, initiativeId, view); return epoch === state.epoch; }
  catch {
    if (epoch !== state.epoch) return false;
    state.policy = null; render(); notice("Saved. Account information could not refresh. Reload saved data before continuing.", reloadCurrent); return false;
  }
}
async function reloadCurrent() {
  await lists();
  if (state.plan && !state.sample) {
    try { await openPlan(state.plan.id, state.initiative?.id, state.view); }
    catch (error) {
      if (error.status !== 404) throw error;
      Object.assign(state, { plan: null, initiative: null, history: [], repeat: null, view: "halos" }); render();
    }
  }
  else render();
}
async function connect(interactive = true, forPlan = false) {
  if (!auth.available || state.connecting) return;
  const oldOwner = state.owner, oldPlan = state.plan?.id, oldInit = state.initiative?.id, oldView = state.view, oldRepeat = state.repeat;
  if (state.editor && $("editor").open) state.editor.values = formValues();
  abort(); closeEditor(false); state.connecting = true; state.locked = true; state.localSignedOut = false;
  const epoch = state.epoch; busy(true); render(); notice("");
  try {
    if (interactive) await auth.signIn({ forPlan, invitationTicket: acceptancePending()?.ticket });
    const token = await auth.getAccessToken();
    if (epoch !== state.epoch) return;
    if (!token && !interactive && !oldOwner) {
      state.locked = false; state.token = null; render(); notice(""); return;
    }
    if (!token) throw { status: 401, code: "not_signed_in" };
    const session = await api("/session", "GET", undefined, {}, token, epoch);
    if (!session || typeof session.owner_id !== "string") throw { status: 503, code: "invalid_response" };
    if (oldOwner && oldOwner !== session.owner_id) {
      celebrationCleanup();celebratedReports.clear();
      clearInsights(); clearCommunity(); clearTeams(); clearFourRules(); clearInvitations(); backgroundBuild = null; disposePractice(); practiceModule = null;
      state.seedBlueprint = null; state.previewBlueprint = null; state.blueprintReturn = null; state.retainedDraft = null;
      personalBlueprints = {}; communityBlueprints = {};
      stopTimer(); Object.assign(state, { plan: null, initiative: null, history: [], editor: null,
        haloHistory:[],haloHistoryCursor:null,haloHistoryComplete:false,haloHistoryFilter:"all",collectionFilter:"all",items: [], active: [], entry: "", horizon: "7", attempt: null, receipt: null, repeat: null, identityDraft: null, interpretationAttempt: null, interpretationProposal: null, outputLanguage: "", sample: false });
    }
    const email = await auth.getAccountEmail?.(token).catch(() => null);
    if (epoch !== state.epoch) return;
    state.owner = session.owner_id; state.token = token; state.accountEmail = email || null; state.locked = false;
    await lists();
    if(acceptancePending() || invitationPending() || oldView==="invitations")state.view="invitations";
    else if (state.seedBlueprint) state.view = oldView === "today" ? "practice" : oldView;
    else if (oldOwner === state.owner && oldPlan && !state.sample) await openPlan(oldPlan, oldInit, oldView);
    else if (requestedPlan()) {
      const id = requestedPlan(), item = [...state.items,...state.active].find((h) => h.id === id);
      await openPlan(id, item?.initiative_id, "home");
    }
    else if (nativeHost && ["halos","plus"].includes(oldView)) state.view = oldView;
    else if (state.entry.trim() || (hostedStreamlined && menu1607 && forPlan)) state.view = hostedStreamlined && menu1607 ? "practice" : "create";
    else if (state.active.length === 1 && (state.active[0].horizon_days === 7 || state.policy?.capabilities.custom_horizon)) {
      const item = state.active[0]; await openPlan(item.id, item.initiative_id, "home");
    } else if (state.items.length) {
      const item = state.active[0] || state.items[0]; await openPlan(item.id, item.initiative_id, "home");
    } else state.view = hostedStreamlined && menu1607 ? "practice" : "create";
    if (menu1607 && oldView === "practice" && !state.entry.trim()) state.view = "practice";
    render(); notice("");
    if (oldOwner === state.owner && oldView === "repeat" && oldRepeat) { state.repeat = oldRepeat; state.view = "repeat"; render(); }
    if (state.editor && oldOwner === state.owner) displayEditor();
    if(acceptancePending())await completeInvitationAcceptance();
    else if(invitationPending() || oldView==="invitations")await openInvitations();
  } catch (error) {
    if (epoch !== state.epoch) return;
    if (!oldOwner && !state.owner) state.locked = false;
    if (error.name === "AbortError") { render(); notice(""); return; }
    if (state.owner && !state.locked && acceptancePending()) { state.view="invitations";render();notice("You are signed in. We could not finish joining yet. Your invitation is kept; try again.",()=>run(completeInvitationAcceptance)); }
    else if (state.owner && !state.locked && (invitationPending() || oldView==="invitations")) { state.view="invitations";render();notice("Your invitation is kept. We could not finish opening it. Try again.",()=>connect(false)); }
    else if (state.owner && !state.locked) { state.policy = null; state.view = "account"; render(); notice(failure(error), reloadCurrent); }
    else { render(); notice("We could not connect. Try connecting your account again."); }
  } finally {
    if (epoch === state.epoch) {
      state.connecting = false;
      if (state.locked) render();
      busy(false); renderHeader();
    }
  }
}
async function sessionChanged() {
  if (state.localSignedOut || state.connecting) return;
  if (!state.owner || state.locked) { await connect(false); return; }
  const epoch = state.epoch;
  const previous = state.token;
  try {
    const token = await auth.getAccessToken();
    if (epoch !== state.epoch || state.connecting || !token || token === state.token) return;
    const session = await api("/session", "GET", undefined, {}, token, epoch, false);
    if (epoch !== state.epoch || state.connecting || state.token !== previous) return;
    if (session?.owner_id === state.owner) state.token = token;
    else await connect(false);
  } catch {
    // Keep the current token until the API actually requires reconnection.
  }
}
function editable() {
  return !!(state.owner && state.token && state.policy && !state.locked && state.plan && !state.sample
    && (!state.plan.cycle_execution || state.initiative)
    && (state.plan.horizon_days === 7 || state.policy.capabilities.custom_horizon) && (!state.initiative || (state.initiative.status === "active"
      && state.initiative.current_plan_id === state.plan.id))
    && !(state.policy?.requires_initiative_selection && state.initiative));
}
function epochContext() { return { id: state.plan.id, revision: state.plan.revision, owner: state.owner }; }
function formValues() {
  const values = {};
  for (const input of $("edit-fields").querySelectorAll("[name]")) values[input.name] = input.type === "checkbox" ? input.checked : input.value;
  return values;
}
function showEditor(spec) { state.editor = spec; displayEditor(); }
function displayEditor() {
  const spec = state.editor; if (!spec || state.locked) return;
  $("editor-description").classList.toggle("summary-email-preview",!!spec.summaryPreview);
  $("editor-title").textContent = spec.title; $("editor-description").textContent = spec.description || "";
  if (spec.description) $("editor").setAttribute("aria-describedby", "editor-description");
  else $("editor").removeAttribute("aria-describedby");
  $("edit-error").textContent = ""; $("edit-reload").hidden = true; $("edit-save").textContent = spec.save || "Save";
  $("edit-fields").replaceChildren();
  $("edit-save").hidden = !!spec.choices;
  if (spec.choices) {
    $("edit-fields").append(row(...spec.choices.map(({label, action}) => button(label, action))));
  }
  for (const field of spec.fields) {
    const value = spec.values?.[field.name] ?? field.value ?? "";
    const wrap = node("div", null, "field"), label = node("label", field.label);
    const input = node(field.type === "select" ? "select" : field.type === "textarea" ? "textarea" : "input");
    input.id = "field-" + field.name; input.name = field.name; label.htmlFor = input.id;
    input.dataset.baseDisabled = "false";
    if (field.type === "select") for (const [key, text] of field.options) { const option = node("option", text); option.value = key; input.append(option); }
    else if (input.tagName === "INPUT") input.type = field.type || "text";
    input.required = field.required === true;
    if (field.type === "checkbox") { input.checked = value === true; label.className = "choice"; label.prepend(input); wrap.append(label); }
    else if (field.type === "hidden") { input.value = String(value); $("edit-fields").append(input); continue; }
    else {
      input.value = String(value); if (field.min !== undefined) input.min = field.min;
      if (field.max !== undefined) input.max = field.max;
      if (["text", "textarea", undefined].includes(field.type)) input.maxLength = 4000;
      wrap.append(label, input);
    }
    $("edit-fields").append(wrap);
  }
  if (!$("editor").open) $("editor").showModal();
}
function editFields(title, path, fields, build, save = "Save changes", description = "") {
  const context = epochContext();
  showEditor({ title, fields, save, description, async submit(values) {
    if (context.owner !== state.owner) return;
    const epoch = state.epoch;
    const result = await api("/halos/" + context.id + path, path.startsWith("/identity") || path === "/intention" || path === "/blueprint-story" || path === "/schedule" || /^\/actions\/[^/]+$/.test(path) || /^\/conditions\/[^/]+$/.test(path) ? "PATCH" : "POST",
      { expected_revision: context.revision, ...build(values) });
    if (epoch !== state.epoch) return;
    if (await refreshAfterSave(result) && state.policy) notice("Your report or changes are saved.");
  } });
}
function editIdentity() {
  const card = state.plan.identity_card;
  editFields("Edit Identity Card", "/identity", [
    { name: "statement", label: "The conduct you choose", type: "textarea", value: card.statement, required: true },
    { name: "question", label: "Your daily question", type: "textarea", value: card.question, required: true },
    { name: "conduct_criterion", label: "What would demonstrate that conduct?", type: "textarea", value: card.conduct_criterion, required: true },
  ], (v) => ({ changes: v }));
}
const storyLabels = { domain: "The change you are practicing", why_hard: "Why it can be hard", if_true: "What would need to be true?",
  ordinary_day: "An ordinary day", comes_with: "What comes with this practice", when_you_slip: "When you slip", signs_working: "Signs to look for",
  example: "An example", assistant_prompt: "A prompt for reflection" };
function editBlueprint() {
  const story = state.plan.blueprint.story || {};
  editFields("Edit Blueprint", "/blueprint-story", Object.entries(storyLabels).map(([key, label]) => ({ name: key, label, type: "textarea", value: story[key] || "", required: !!story[key] })),
    (v) => ({ changes: Object.fromEntries(Object.entries(v).filter(([key, value]) => value.trim() && value !== story[key])) }));
}
function editMilestone(condition) {
  editFields("Edit Milestone", "/conditions/" + condition.id, [
    { name: "title", label: "Milestone", type: "textarea", value: condition.title, required: true },
    { name: "acceptance_criterion", label: "What observation could test it?", type: "textarea", value: condition.acceptance_criterion, required: true },
  ], (v) => ({ changes: v }));
}
function editAction(action) {
  editFields("Edit action", "/actions/" + action.id, [
    { name: "description", label: "Proposed action", type: "textarea", value: action.description, required: true },
    { name: "done_criterion", label: "What would count as done?", type: "textarea", value: action.done_criterion, required: true },
    { name: "duration_minutes", label: "Estimated minutes", type: "number", min: 1, max: 1440, value: action.duration_minutes, required: true },
  ], (v) => ({ changes: { ...v, duration_minutes: Number(v.duration_minutes) } }));
}
function recordEvidence(action) {
  editFields("Record action evidence", "/actions/" + action.id + "/observations", [
    { name: "description", label: "What did you actually do or observe?", type: "textarea", required: true },
    { name: "confirm_completion", label: "Also mark this action complete based on this observation.", type: "checkbox", value: false },
  ], (v) => ({ description: v.description, confirm_completion: v.confirm_completion === true }), "Save evidence");
}
function checkMilestone(condition, assessment = "unknown") {
  editFields("Check Milestone", "/conditions/" + condition.id + "/checks", [
    { name: "description", label: "What did you actually observe?", type: "textarea", required: true },
    { name: "assessment", label: "Your assessment", type: "select", value: assessment, options: [["unknown", "Still uncertain"], ["unsatisfied", "Not met"], ["satisfied", "Met · my report"]] },
    { name: "confirm_report", label: "I confirm this is my own observation, not generated verification.", type: "checkbox", required: true },
  ], (v) => ({ description: v.description, assessment: v.assessment }), "Save assessment");
}
function practiceDay() {
  if (state.sample) return 1;
  const execution = state.plan?.cycle_execution;
  if (!execution) return 1;
  const base = Math.max(Date.parse(state.plan.start_date + "T00:00:00Z"), Date.parse(execution.started_at));
  return Math.max(1, Math.min(7, Math.floor((Date.now() - base) / DAY) + 1));
}
function recordDay(day = practiceDay()) {
  editFields("Record your day", "/cycle/checkins", [
    { name: "day", label: "Practice day", type: "select", value: String(day), options: Array.from({ length: practiceDay() }, (_, i) => [String(i + 1), "Day " + (i + 1)]) },
    { name: "practice", label: "Did you practice the first small step?", type: "select", value: "", required: true,
      options: [["", "Choose your report"], ["yes", "I practiced"], ["no", "I did not practice"]] },
    { name: "reflection", label: "What did you notice? Include no practice or no evidence when that is what happened.", type: "textarea", required: true },
    { name: "obstacle", label: "What got in the way? (optional)", type: "textarea" },
  ], (v) => ({ day_offset: Number(v.day), practice_done: v.practice === "yes", reflection: v.reflection,
    obstacle: v.obstacle.trim() || null, confirm_checkin: true }), "Save day report");
}
function reviewWeek(decision = "keep") {
  editFields("Review your week", "/cycle/review", [
    { name: "decision", label: "Your decision", type: "select", value: decision, options: [["keep", "Keep practicing"], ["refine", "Refine before another week"], ["retire", "Retire and archive this HALO"]] },
    { name: "reflection", label: "What did your actual evidence tell you? Why this decision?", type: "textarea", required: true },
    { name: "confirm_review", label: "I confirm this review. Retire archives the HALO and preserves its history.", type: "checkbox", required: true },
  ], (v) => ({ decision: v.decision, reflection: v.reflection, selected_action_ids: [], first_60_seconds: null, confirm_review: true }), "Confirm weekly review",
  "Keep or Refine needs a report for each of the seven days, including missed days. No action is completed by reviewing.");
}

function identityCard() {
  const card = state.plan.identity_card, el = panel(null);
  el.classList.add("identity");
  el.append(row(node("p", "Identity Card", "eyebrow"), badge(state.sample ? "Example" : "Chosen conduct")),
    node("h2", card.heading), editable() ? identityWriting(card) : node("p", card.statement, "identity-statement"),
    node("p", card.question, "identity-question"),
    node("p", card.conduct_criterion, "meta"),
    button("Edit Identity Card", editIdentity, { disabled: !editable(), cls: "subtle" }));
  const record = state.plan.intention_record;
  const original = panel(null); original.classList.add("original-intention");
  original.append(node("h3", "Your original intention"), node("p", record?.original_intention ?? state.plan.intention, "original-words"),
    node("p", record?.original_capture === "verbatim" ? "Preserved exactly as entered." : "Saved original. Exact historical input and language may be unavailable.", "meta"));
  if (record && record.current_intention !== record.original_intention) original.append(node("h3", "Your current intention"), node("p", record.current_intention, "original-words"));
  if (record) original.append(node("p", record.input_language === "und" ? "Original language not detected." : "Original language: " + record.input_language + " · AI inference", "meta"));
  if (!state.sample) original.append(row(button("Clarify my intention", editIntention, {disabled:!editable() || !state.policy?.capabilities.intention_translation,cls:"subtle"}),
    button("Regenerate interpretation", proposeInterpretation, {disabled:!editable() || !state.policy?.capabilities.intention_translation,cls:"subtle"})));
  if (streamlined) { const details = node("details", null, "identity-history"); details.append(node("summary", "Intention and history"), original); el.append(details); }
  else el.append(original);
  return el;
}
function editIntention() {
  editFields("Clarify your intention", "/intention", [
    {name:"current_intention", label:"Your current intention", type:"textarea", value:state.plan.intention_record?.current_intention ?? state.plan.intention, required:true}
  ], (values) => ({changes:values}), "Save clarification", "Your original words stay intact. This creates a new version; no plan is rebuilt automatically.");
}
function identityWriting(card) {
  const form = node("form", null, "identity-writing-form");
  const context = epochContext();
  const draft = state.identityDraft?.owner === context.owner && state.identityDraft?.id === context.id ? state.identityDraft : null;
  const label = node("label", "Write your identity", "identity-writing-label"); label.htmlFor = "identity-writing";
  const input = node("textarea", null, "identity-statement identity-writing"); input.id = "identity-writing";
  input.required = true; input.rows = 4; input.value = draft?.statement ?? card.statement;
  input.setAttribute("aria-describedby", "identity-writing-help");
  const help = node("p", menu1607 ? "When you change the identity, choose whether to add or replace it before saving."
    : "Save wording only, or translate this entry into a new Identity Card, Blueprint, Milestones and Timeline.", "identity-writing-help"); help.id = "identity-writing-help";
  const save = node("button", "Save Identity Card"); save.type = "submit";
  const cancel = button("Cancel card edit", () => { state.identityDraft = null; render(); });
  const build = button("Translate and build plan", () => {
    if (menu1607 && input.value.trim() !== card.statement.trim()) chooseCardIdentity(input.value, state.plan.horizon_days);
    else if (streamlined) void buildWhilePracticing(input.value, state.plan.horizon_days);
    else void proposeInterpretation({entry:input.value});
  }, {primary:true,disabled:!state.policy?.capabilities.intention_translation});
  const update = () => {
    const changed = input.value !== card.statement;
    save.disabled = !changed || !input.value.trim(); save.dataset.baseDisabled = String(save.disabled);
    cancel.disabled = !changed; cancel.dataset.baseDisabled = String(cancel.disabled);
    build.disabled = !input.value.trim() || !state.policy?.capabilities.intention_translation; build.dataset.baseDisabled = String(build.disabled);
  };
  input.addEventListener("input", () => {
    state.identityDraft = input.value === card.statement ? null : { ...(draft || context), statement: input.value }; update();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const change = state.identityDraft;
    if (!editable() || !change || change.owner !== state.owner || change.id !== state.plan.id || !input.value.trim()) return;
    if (menu1607 && change.statement.trim() !== card.statement.trim()) {
      chooseCardIdentity(change.statement, state.plan.horizon_days);
      return;
    }
    run(async () => {
      const epoch = state.epoch;
      const result = await api("/halos/" + change.id + "/identity", "PATCH", {
        expected_revision: change.revision, changes: {statement: change.statement.trim()}
      });
      if (epoch !== state.epoch) return;
      owned(result, change.id); state.identityDraft = null;
      if (await refreshAfterSave(result)) notice("Your Identity Card is saved.");
    });
  });
  update(); form.append(label, input, help, row(build, save, cancel));
  if (!state.policy?.capabilities.intention_translation) form.append(node("p", menu1607
    ? "Plan translation is temporarily unavailable. Your saved identity is unchanged."
    : "Plan translation is temporarily unavailable. You can still save your wording.", "identity-writing-help"));
  return form;
}
function taskCard(action, {showHeading = true, showEvidence = true, expandedDefinition = false} = {}) {
  const el = node("div", null, "task");
  if (showHeading) el.append(node("h3", action.description), node("p", `${action.duration_minutes} min estimate · ${action.status === "completed" ? "Completed · your confirmed report" : "Proposed"}`, "meta"));
  const milestoneNames = action.condition_ids.map((id) => state.plan.wembt.conditions.find((c) => c.id === id)?.title).filter(Boolean);
  el.append(node("p", "Supports: " + milestoneNames.join(" · "), "meta"));
  const why = node("details"), summary = node("summary", "What would count as done?"); why.append(summary, node("p", action.done_criterion, "secondary")); why.open = expandedDefinition; el.append(why);
  el.append(actions(
    button("Edit action", () => editAction(action), { disabled: !editable() || action.status !== "planned", cls: "subtle" }),
    ...(showEvidence ? [button("Record evidence", () => recordEvidence(action), { disabled: !editable() || action.status !== "planned", cls: "subtle" })] : []),
  ));
  if (action.status === "completed") el.append(button("Reopen action", () => editFields("Reopen action", "/actions/" + action.id + "/reopen", [
    { name: "reason", label: "Why does this action need more work?", type: "textarea", required: true },
    { name: "confirm_reopen", label: "I confirm reopening. Prior evidence remains in history.", type: "checkbox", required: true },
  ], (v) => ({ reason: v.reason, confirm_reopen: true }), "Reopen action"), { disabled: !editable(), cls: "subtle" }));
  return el;
}
function milestoneChecklist(conditions = state.plan.wembt.conditions, showHelp = true) {
  const el = panel("Milestones", node("p", `${conditions.filter(c => c.status === "satisfied").length} of ${conditions.length} reported met`, "meta"));
  if (showHelp) el.append(node("p", "Check a box to report that a condition is met. This does not complete an action.", "secondary"));
  el.classList.add("my-halo-milestones");
  if(!conditions.length)el.append(node("p","No Milestones have been saved for this card yet. Save your original card to build its matching plan.","secondary"));
  for (const condition of conditions) {
    const item = row(); item.classList.add("my-halo-milestone");
    const label = node("label", null, "milestone-check-label"), check = node("input"); check.type = "checkbox";
    check.setAttribute("aria-label",condition.title);
    check.checked = condition.status === "satisfied"; check.disabled = !editable(); check.dataset.baseDisabled = String(!editable());
    check.addEventListener("change", () => {
      const checked = check.checked, context = epochContext();
      check.disabled = true;
      run(async () => {
        const result = await api("/halos/" + context.id + "/conditions/" + condition.id + "/checks", "POST", {
          expected_revision:context.revision, assessment:checked ? "satisfied" : "unsatisfied",
          description:checked ? "I marked this Milestone as met." : "I marked this Milestone as not met.",
        });
        if (context.owner === state.owner && context.id === state.plan?.id) await refreshAfterSave(result);
      }).finally(() => { if (check.isConnected) { check.checked = condition.status === "satisfied"; check.disabled = !editable(); } });
    });
    const content=stack(node("strong",condition.title),node("p",condition.acceptance_criterion,"secondary"),node("span",condition.status==="satisfied" ? "Reported met" : condition.status==="unsatisfied" ? "Reported not met" : "Not yet checked","meta"));
    label.append(check, content); item.append(label);
    if (editable()) { const edit = button("Edit", () => editMilestone(condition), {cls:"subtle"}); edit.setAttribute("aria-label", "Edit " + condition.title); item.append(edit); }
    el.append(item);
  }
  return el;
}
function milestonesCard() {
  if (menu1607) return milestoneChecklist();
  const conditions = state.plan.wembt.conditions;
  const el = panel("Milestones", node("p", `${conditions.filter((c) => c.status === "satisfied").length} of ${conditions.length} reported met. Conditions are separate from completed actions.`, "secondary"));
  for (const c of conditions) {
    const item = node("article", null, streamlined ? "milestone my-halo-list-card" : "milestone");
    const label = c.status === "unknown" ? "Not checked" : c.status === "satisfied" ? "Met" : "Not met";
    item.append(node("h3", c.title), badge(label + (c.status === "unknown" ? "" : c.verification_state === "verified" ? " · observation recorded" : " · user reported")),
      node("p", c.acceptance_criterion, "secondary"));
    if (c.gap) item.append(node("p", "Open question: " + c.gap.description, "meta"));
    if (c.evidence_ids.some((id) => carriedEvidenceIds().has(id))) item.append(node("p", "Includes evidence from an earlier week. Check its dates; it is not new verification.", "meta"));
    const sources = node("details"); sources.append(node("summary", "Basis to review"));
    for (const id of c.source_refs) {
      const source = state.plan.sources.find((s) => s.id === id);
      if (source) sources.append(node("p", `${source.title} · ${source.kind === "ai_inferred" ? "AI inference; needs review" : source.kind === "user_confirmed" ? "User report; not independent verification" : source.kind.replaceAll("_", " ")}`, "meta"));
    }
    item.append(sources, actions(button("Edit Milestone", () => editMilestone(c), { disabled: !editable(), cls: "subtle" }),
      button("Check Milestone", () => checkMilestone(c), { disabled: !editable(), cls: "subtle" })));
    el.append(item);
  }
  if (streamlined) el.classList.add("streamlined-details", "milestone-collection");
  return el;
}
function blueprintCard() {
  const el = panel("Blueprint", node("p", "Your written guide to the conduct and conditions you are practicing.", "secondary"),
    button("Edit Blueprint", editBlueprint, { disabled: !editable(), cls: "subtle" }));
  const story = state.plan.blueprint.story;
  if (!story) el.append(node("p", "No written Blueprint has been saved. You can write your version in the editor.", "secondary"));
  else {
    if (state.view === "practice" && state.owner && !state.sample && !state.locked) {
      el.append(button("Save Blueprint to Library", saveLibraryBlueprint, {cls:"subtle"}));
      if (state.policy?.community_blueprints) el.append(button("Share to Community", reviewBlueprintShare, {cls:"subtle"}));
    }
    el.append(bookBlueprint(state.plan));
  }
  return el;
}
function bookBlueprint(plan) {
  const story = plan.blueprint.story || {}, page = node("article", null, "book-blueprint");
  page.setAttribute("aria-label", "Book-format Blueprint");
  const header = node("header", null, "book-blueprint-header");
  header.append(node("p", "BLUEPRINT · YOUR PRACTICE", "book-kicker"), node("h3", story.domain || "Your Blueprint", "book-title"));
  const sides = node("div", null, "book-sides"), one = node("section", null, "book-side-one"), two = node("section", null, "book-side-two");
  one.append(node("h4", "Side one"), node("p", "It already happened.", "book-prompt"), node("p", plan.identity_card.statement, "preserve"));
  two.append(node("h4", "Side two"), node("p", "Ask, in the moment:", "book-prompt"), node("p", plan.identity_card.question, "preserve"));
  sides.append(one, two);
  const labels = { why_hard: "Why it’s hard", if_true: "If this is true", ordinary_day: "An ordinary day", comes_with: "What comes with it", when_you_slip: "When you slip", signs_working: "Signs it’s working", example: "Example", assistant_prompt: "Try it with an assistant" };
  const body = node("div", null, "book-blueprint-body");
  for (const keys of [["why_hard", "if_true", "ordinary_day"], ["comes_with", "when_you_slip", "signs_working"]]) {
    const column = node("div", null, "book-column");
    for (const key of keys) if (story[key]) { const section = node("section"); section.append(node("h4", labels[key]), node("p", story[key], "preserve")); column.append(section); }
    body.append(column);
  }
  page.append(header, sides, body);
  const examples = node("div", null, "book-examples");
  for (const key of ["example", "assistant_prompt"]) if (story[key]) { const section = node("section"); section.append(node("h4", labels[key]), node("p", story[key], "preserve")); examples.append(section); }
  page.append(examples);
  return page;
}
function scheduledDays(plan) {
  const days = new Map(plan.blueprint.first_cycle.days.map(day => [day.day_offset, {day_offset:day.day_offset, action_ids:[...day.action_ids]}]));
  for (const action of plan.blueprint.actions) {
    if (!days.has(action.day_offset)) days.set(action.day_offset, {day_offset:action.day_offset,action_ids:[]});
    const day = days.get(action.day_offset);
    if (!day.action_ids.includes(action.id)) day.action_ids.push(action.id);
  }
  return [...days.values()].sort((a,b) => a.day_offset - b.day_offset);
}
function timelineCard() {
  let list;
  if (streamlined) list = timelineList(state.plan);
  else {
    list = node("ol", null, "timeline");
    for (const day of scheduledDays(state.plan)) {
      const item = node("li"); item.append(node("h3", "Day " + day.day_offset));
      for (const id of day.action_ids) { const action = state.plan.blueprint.actions.find(a => a.id === id); if (action) item.append(taskCard(action)); }
      list.append(item);
    }
  }
  const el = panel("Timeline", node("p", "Your first seven-day cycle and later scheduled steps across a " + state.plan.horizon_days + "-day horizon. Scheduled days do not prove completion.", "secondary"), list);
  if (streamlined) el.classList.add("streamlined-details", "timeline-details");
  return el;
}

function carriedEvidenceIds() {
  const run = state.initiative?.runs?.find((r) => r.plan_id === state.plan.id);
  return new Set(run?.sequence > 1 ? (state.history[0]?.evidence || []).map((e) => e.id) : []);
}
function evidenceCard() {
  const el = panel("Evidence", node("p", "Your actual reports, with their saved timestamps. Practice and elapsed time do not complete actions.", "secondary"));
  const carried = carriedEvidenceIds();
  if (!state.plan.evidence.length) el.append(node("p", "No action or Milestone evidence has been recorded yet.", "secondary"));
  const corrected = new Set(state.plan.sources.filter(source=>source.locator?.startsWith("halo-evidence-correction:")).map(source=>source.locator.slice("halo-evidence-correction:".length)));
  const seenMilestones = new Set(), earlier = node("details", null, "earlier-evidence");
  earlier.append(node("summary", "Earlier evidence records"));
  for (const report of [...state.plan.evidence].reverse()) {
    const milestones = state.plan.wembt.conditions.filter(condition=>condition.evidence_ids.includes(report.id));
    const milestoneKey = milestones.length ? JSON.stringify([milestones.map(condition=>condition.id).sort(),report.kind,report.description]) : null;
    const previous = corrected.has(report.id) || (milestoneKey && seenMilestones.has(milestoneKey)) || (milestones.length && (milestones.some(condition=>condition.status!=="satisfied") || report.description === "I marked this Milestone as not met."));
    if (milestoneKey && !corrected.has(report.id)) seenMilestones.add(milestoneKey);
    const item = node("article", null, "report");
    if (milestones.length) item.append(node("h3", "Milestone: " + milestones.map(condition=>condition.title).join(" · ")));
    if (!milestones.length || !["I marked this Milestone as met.","I marked this Milestone as not met."].includes(report.description)) item.append(node("p", report.description, "preserve"));
    item.append(node("p", `${report.kind.replaceAll("_", " ")} · ${new Date(report.recorded_at).toLocaleString()}${carried.has(report.id) ? " · Carried from an earlier week; not rechecked" : ""}`, "meta"));
    item.append(button("Correct evidence", () => editFields("Correct evidence", "/evidence/" + report.id + "/correct", [
      { name: "description", label: "Your correction (the original record stays in history)", type: "textarea", required: true },
      { name: "confirm_correction", label: "I confirm this correction.", type: "checkbox", required: true },
    ], (v) => ({ description: v.description, confirm_correction: true }), "Save correction"), { disabled: !editable(), cls: "subtle" }));
    (previous ? earlier : el).append(item);
  }
  if (earlier.children.length > 1) el.append(earlier);
  const logs = state.plan.cycle_execution?.daily_logs || [];
  if (logs.length) {
    el.append(node("h3", "Practice reports (not action evidence)", "daily-checkins-heading"));
    const latest = new Map(logs.map(log=>[log.day_offset,log.id])), versions=node("details",null,"earlier-checkins");
    versions.append(node("summary","Earlier check-in versions"));
    for (const log of [...logs].reverse()) {
      const current=latest.get(log.day_offset)===log.id;
      const item=node("p", `Day ${log.day_offset}: ${log.practice_done ? "Practiced" : "Did not practice"} · ${log.reflection}${log.obstacle ? " · Obstacle: " + log.obstacle : ""}`, "secondary preserve");
      item.classList.add(current ? "current-checkin" : "earlier-checkin");
      (current ? el : versions).append(item);
    }
    if(versions.children.length>1)el.append(versions);
  }
  return el;
}
function renderTimer() {
  const el = panel("Your first 60 seconds", node("p", state.plan.blueprint.first_cycle.first_60_seconds));
  const clock = node("p", timer.plan === state.plan.id ? String(timer.remaining).padStart(2, "0") : "60", "timer-number");
  clock.id = "timer-number"; clock.setAttribute("role", "timer"); clock.setAttribute("aria-label", "Seconds remaining");
  const control = button(timer.deadline ? "Pause timer" : timer.remaining < 60 && timer.remaining > 0 ? "Resume timer" : "Start 60-second timer", toggleTimer,
    { disabled: !editable() || !state.plan.cycle_execution || !!state.plan.cycle_execution.closure }); control.id = "timer-control";
  el.append(clock, node("p", "An optional start. Finishing this timer never records practice or evidence.", "meta"), control);
  return el;
}
function tickTimer() {
  if (!timer.deadline) return;
  timer.remaining = Math.max(0, Math.ceil((timer.deadline - Date.now()) / 1000));
  if ($("timer-number") && timer.plan === state.plan?.id) $("timer-number").textContent = String(timer.remaining).padStart(2, "0");
  if (!timer.remaining) {
    clearInterval(timer.interval); timer.interval = null; timer.deadline = null;
    if ($("timer-control")) $("timer-control").textContent = "Start 60-second timer";
    notice("The timer finished. Nothing was marked complete. Record only what you actually did.");
  }
}
function toggleTimer() {
  if (!editable()) return;
  if (timer.plan !== state.plan.id) { stopTimer(); timer.plan = state.plan.id; }
  if (timer.deadline) { tickTimer(); clearInterval(timer.interval); timer.interval = null; timer.deadline = null; }
  else { if (!timer.remaining) timer.remaining = 60; timer.deadline = Date.now() + timer.remaining * 1000; timer.interval = setInterval(tickTimer, 250); }
  render();
}
function cycleContext() {
  const execution = state.plan?.cycle_execution;
  if (!execution) return node("p", "Not started. Your seven-day tracker begins on Day 1 only when you choose Start my HALO.", "cycle-context meta");
  const started = new Date(execution.started_at).toLocaleDateString(undefined, {year:"numeric",month:"short",day:"numeric"});
  return node("p", "This cycle started " + started + ". Day " + practiceDay() + " of 7 reflects elapsed time; opening the card or running the timer does not start or advance it. Missing days can still be reported.", "cycle-context meta");
}
function dayStrip() {
  const strip = node("div", null, "seven-days"), execution = state.plan.cycle_execution;
  for (let day = 1; day <= 7; day++) {
    const ids = state.plan.blueprint.first_cycle.days.find((d) => d.day_offset === day)?.action_ids || [];
    const evidence = state.plan.blueprint.actions.some((a) => ids.includes(a.id) && a.evidence_ids.length);
    const log = execution?.daily_logs.filter((r) => r.day_offset === day).at(-1);
    const label = evidence ? "Recorded" : day > practiceDay() && !log ? "Future" : log && !log.practice_done ? "No practice" : "No evidence";
    const control = button("", () => recordDay(day), { disabled: !editable() || !execution || !!execution.closure });
    control.append(node("strong", "Day " + day), node("span", label)); control.setAttribute("aria-label", `Day ${day} · ${label}`);
    control.dataset.today = String(day === practiceDay()); strip.append(control);
  }
  return strip;
}
function startPlan() {
  const plan = state.plan;
  const epoch = state.epoch;
  const start = (previous = null) => run(async () => {
    if (epoch !== state.epoch || state.plan?.id !== plan.id || state.plan.revision !== plan.revision || currentCardChanged()) return;
    const result = await api("/initiatives", "POST", { plan_id: plan.id, expected_revision: plan.revision, confirm_start: true,
      ...(previous ? {switch_from:{initiative_id:previous.initiative_id,expected_revision:previous.initiative_revision}} : {}) });
    if (epoch !== state.epoch || state.plan?.id !== plan.id) return;
    state.initiative = result;
    if (invitationState.referral && !invitationState.referredPlan) { invitationState.referredPlan=plan.id; metric("referred_halo_started"); }
    if (await refreshAfterSave(owned(result.current_plan, plan.id), result.id, menu1607 ? "home" : "today") && state.policy) {
      notice(previous ? "Your new HALO has started. Your previous practice is kept in history."
        : "Your HALO has started. No action or Milestone is marked complete.");
    }
  });
  const previous = state.active.length === 1 && state.active[0].id !== plan.id ? state.active[0] : null;
  if (!menu1607 || state.policy?.tier !== "free" || !previous?.initiative_id || !Number.isInteger(previous.initiative_revision)) return start();
  const label = previous.identity_statement || previous.intention || "your current HALO";
  showEditor({title:"Switch your active HALO?",
    description:`Free keeps one active HALO. Start this practice and keep “${label}” in your history, or continue your current practice.`,
    fields:[],choices:[
      {label:"Switch and start my 7 days",action:()=>{closeEditor(); return start(previous);}},
      {label:"Keep my current HALO",action:()=>{closeEditor(); return run(()=>openPlan(previous.id,previous.initiative_id,"practice"));}},
    ]});
}
function canStart() {
  return state.owner && state.policy && !state.locked && !state.sample && (state.plan.horizon_days === 7 || state.policy.capabilities.custom_horizon) && (!state.initiative || state.initiative.status === "active")
    && (!state.initiative || Date.now() >= Date.parse(state.plan.start_date + "T00:00:00Z"));
}
function renderPlan() {
  const plan = state.plan, execution = plan.cycle_execution, closure = execution?.closure;
  if (menu1607 && state.view === "home") return myHaloOverview();
  const title = state.view === "home" ? "My HALO" : state.view === "review" ? "Review your HALO" : state.initiative?.status === "archived" ? "Your saved HALO" : streamlined ? "1·60·7" : "Today";
  const el = stack(node("p", state.sample ? "READ-ONLY EXAMPLE · 1 · 60 · 7" : "ONE IDENTITY · A SMALL START · SEVEN DAYS", "eyebrow"), node("h1", title));
  if (streamlined && state.view === "today") {
    const stages = row(); stages.classList.add("practice-stages"); stages.setAttribute("aria-label", "1·60·7 steps");
    for (const [key, label] of [["card", "1 Card"], ["proof", "60 Seconds"], ["week", "7 Days"]]) {
      const control = button(label, () => { practiceStage = key; render(); }); control.setAttribute("aria-pressed", String(practiceStage === key)); stages.append(control);
    }
    el.append(stages);
    if (practiceStage === "card") { el.append(identityCard(), button("Continue to 60 seconds", () => { practiceStage = "proof"; render(); }, {primary:true})); return el; }
    if (practiceStage === "proof") {
      el.append(renderTimer());
      if (!execution && !state.sample) el.append(node("p", "Review and start this HALO before using the timer. Starting does not mark any work complete.", "secondary"), button("Review and start this HALO", () => { state.view = "review"; render(); }));
      el.append(button("View seven days", () => { practiceStage = "week"; render(); })); return el;
    }
  }
  el.append(node("p", "My 1·60·7 Overview", "secondary"), identityCard());
  if (streamlined && state.view === "home") {
    el.classList.add("streamlined-overview");
    el.append(row(button("All HALOs", () => { state.view = "halos"; render(); }), button("Start today’s 60 seconds", () => { practiceStage = "proof"; state.view = "today"; render(); }, {primary:true})), dayStrip());
    const milestones = panel("Milestones");
    for (const condition of plan.wembt.conditions) milestones.append(node("p", `${condition.status === "satisfied" ? "Reported met" : condition.status === "unsatisfied" ? "Reported not met" : "Not yet checked"} · ${condition.title}`));
    const openDetails = (tab) => { state.tab = tab; practiceStage = "week"; state.view = "today"; render(); };
    milestones.append(button("View Milestones", () => openDetails("milestones"))); el.append(milestones);
    el.append(row(button("My Blueprint", () => openDetails("blueprint")), button("Timeline", () => openDetails("timeline")), button("Evidence", () => openDetails("evidence")), button("17 Blueprints", () => {state.view = "library"; render();})));
    if (execution && !closure) el.append(button("Record your day", () => recordDay(), {disabled:!editable()}));
    el.append(button("Review plan and history", () => { state.view = "review"; render(); }));
    return el;
  }
  if (state.sample) el.append(panel(null, node("p", "This is a synthetic example, not your saved work or an official book Blueprint."), button("Create my own HALO", showCreate, { primary: true })));
  else if (!editable()) el.append(panel(null, node("p", "This view is read-only. Your original reports and history remain available.", "secondary")));
  if (!state.sample && (!execution || (!state.initiative && !closure && (plan.horizon_days === 7 || state.policy?.capabilities.custom_horizon)))) {
    const next = !!state.initiative;
    const caption = !state.initiative && execution ? "Choose this weekly HALO" : next ? "Start this week" : "Start my HALO";
    el.append(panel(null, node("p", next ? "Review these proposed steps before starting the next week. Earlier evidence is historical, not new progress." : "Review your three editable objects. Starting does not claim that work has been done.", "secondary"),
      button(caption, startPlan, { primary: true, disabled: !canStart() }),
      ...(next && !canStart() ? [node("p", "This practice window starts " + plan.start_date + ".", "meta")] : [])));
  }
  if (["review", "home"].includes(state.view) && !(streamlined && state.view === "home")) {
    const shortcuts = row(); shortcuts.classList.add("identity-links");
    for (const [label, id] of [["Blueprint", "home-blueprint"], ["Milestones", "home-milestones"], ["Timeline", "home-timeline"]]) {
      shortcuts.append(button("View " + label, () => { const target = document.getElementById(id); target?.scrollIntoView({block:"start"}); target?.focus({preventScroll:true}); }));
    }
    shortcuts.append(button("My 1·60·7 Overview", () => { state.view = "today"; render(); }));
    el.append(shortcuts);
    const first = plan.blueprint.actions.find((a) => a.id === plan.blueprint.first_cycle.days[0]?.action_ids[0]);
    if (first) el.append(panel("Your first small action", taskCard(first)));
    for (const [id, card] of [["home-blueprint", blueprintCard()], ["home-milestones", milestonesCard()], ["home-timeline", timelineCard()]]) { card.id = id; card.tabIndex = -1; el.append(card); }
  } else {
    el.append(dayStrip());
    const selected = plan.blueprint.first_cycle.days.find((d) => d.day_offset === practiceDay())?.action_ids || [];
    const nextActions = plan.blueprint.actions.filter((a) => selected.includes(a.id)).slice(0, 3);
    const nextCard = panel("Your next meaningful action");
    for (const action of nextActions) nextCard.append(taskCard(action));
    if (execution && !closure) nextCard.append(button("Record your day", () => recordDay(), { primary: true, disabled: !editable() }));
    const columns = node("div", null, "columns"); columns.append(nextCard, renderTimer()); el.append(columns);
    if (closure) el.append(panel("Week reviewed · " + closure.decision,
      node("p", closure.reflection, "preserve"),
      ...(closure.decision === "retire" ? [node("p", "This HALO is archived. Its evidence remains available."), button("Start another HALO", showCreate)]
        : [node("p", "Another week creates new proposed steps, with no new AI request or copied completion."), button("Plan another week", prepareRepeat, { primary: true, disabled: !editable() })])));
    else if (execution) {
      const reported = new Set(execution.daily_logs.map((r) => r.day_offset));
      el.append(panel("Your weekly review", node("p", `${reported.size} of 7 day reports saved. Missing days can be recorded honestly as no practice or no evidence.`, "secondary"),
        button("Review this week", () => reviewWeek(), { disabled: !editable() || practiceDay() < 7 }),
        node("p", practiceDay() < 7 ? "Weekly review opens on Day 7. You can archive a HALO whenever you choose." : "Review the evidence you actually recorded, not just time elapsed.", "meta")));
    }
    const views = row(); views.setAttribute("role", "group"); views.setAttribute("aria-label", "HALO details");
    for (const [key, label] of [["milestones", "Milestones"], ["blueprint", "Blueprint"], ["timeline", "Timeline"], ["evidence", "Evidence"]]) {
      const choice = button(label, () => { state.tab = key; render(); }); choice.setAttribute("aria-pressed", String((state.tab || "milestones") === key)); views.append(choice);
    }
    el.append(views, ({ milestones: milestonesCard, blueprint: blueprintCard, timeline: timelineCard, evidence: evidenceCard }[state.tab || "milestones"])());
  }
  if (state.plan.alignment_review?.status === "review_suggested") {
    const assessment = state.plan.alignment_review;
    const impact = panel("Does the plan still fit?", node("p", "Your wording changed. Meaning has not been confirmed; these Milestones and unfinished actions may need review. Nothing has been regenerated."));
    const details = node("details"); details.append(node("summary", "Review potentially affected items"));
    for (const condition of plan.wembt.conditions.filter((c) => assessment.condition_ids.includes(c.id))) details.append(node("p", "Milestone: " + condition.title));
    for (const action of plan.blueprint.actions.filter((a) => assessment.action_ids.includes(a.id) && a.status === "planned")) details.append(node("p", "Action: " + action.description));
    impact.append(details, button(streamlined ? "Build a matching plan" : "Review a new proposal", proposeInterpretation, {disabled:!editable() || !state.policy?.capabilities.intention_translation}), node("p", streamlined ? "Uses one AI request and saves a separate matching draft in the background while you practice. This HALO and its history remain intact." : "Uses one initial AI request. A proposal is saved as a separate draft only after you choose it; this HALO and its history remain intact.", "meta"));
    el.append(impact);
  }
  if (state.history.length) {
    const versions = node("details"); versions.append(node("summary", "Identity and intention history"));
    for (const version of state.history) versions.append(panel("Revision " + version.revision,
      node("p", version.identity_card.statement, "preserve"), node("p", version.identity_card.question, "preserve"),
      node("p", "Current intention: " + (version.intention_record?.current_intention ?? version.intention), "preserve"),
      node("p", version.identity_card.user_edited_fields.length ? "User-edited identity" : version.generation.mode === "llm" ? "AI-proposed identity" : "Unreviewed template suggestion", "meta")));
    el.append(versions);
  }
  if (plan.intention_record?.source_plan_id) el.append(button("Open previous HALO and history", () => run(() => {
    const previous = state.items.find((item) => item.id === plan.intention_record.source_plan_id);
    return openPlan(plan.intention_record.source_plan_id, previous?.initiative_id, "home");
  })));
  if (state.initiative?.runs?.length > 1) {
    const history = panel("Your weeks");
    if (plan.id !== state.initiative.current_plan_id) history.append(node("p", "You are viewing an earlier week. Its saved history is read-only.", "secondary"));
    for (const week of state.initiative.runs) history.append(button(`Open week ${week.sequence}${week.plan_id === state.initiative.current_plan_id ? " · current" : ""}`, () => run(() => openPlan(week.plan_id, state.initiative.id))));
    el.append(history);
  }
  if (!state.sample) el.append(actions(button("Reload saved HALO", () => run(reloadCurrent, { readRetry: reloadCurrent })), button("Export this HALO and history", exportHalo),
    ...(currentHaloSummary() && canArchiveHalo(currentHaloSummary()) ? [button("Archive HALO", () => archiveHalo())] : []),
    button(state.initiative ? "Delete entire HALO" : "Delete saved draft", deleteHalo, { cls: "danger" })));
  return el;
}

function proposeInterpretation(options = {}) {
  if (!editable() || state.busy || !state.policy?.capabilities.intention_translation) return;
  const entry = typeof options.entry === "string" ? options.entry : null;
  if (entry !== null && !entry.trim()) return;
  const intention = entry ?? state.plan.intention_record?.current_intention ?? state.plan.intention;
  const horizon = typeof options.horizon === "number" ? options.horizon : state.plan.horizon_days;
  if (streamlined) return buildWhilePracticing(intention, horizon);
  if (state.interpretationProposal) {
    const attempt = state.interpretationAttempt?.body;
    if (attempt?.intention === intention && attempt.horizon_days === horizon && attempt.based_on_plan_id === state.plan.id && attempt.expected_revision === state.plan.revision) { state.view = "interpretation"; render(); return; }
    state.interpretationProposal = null; state.interpretationAttempt = null;
  }
  if (state.identityDraft && entry === null) { notice("Save or cancel your card edit before requesting an interpretation, or use Translate and build plan for this entry."); return; }
  run(async () => {
    const epoch = state.epoch;
    const body = {intention,
      horizon_days:horizon, based_on_plan_id:state.plan.id, expected_revision:state.plan.revision};
    if (!state.interpretationAttempt || JSON.stringify(state.interpretationAttempt.body) !== JSON.stringify(body)) state.interpretationAttempt = {body,key:crypto.randomUUID()};
    let result;
    try {
      result = await api("/halos/generate", "POST", body, {"Idempotency-Key":state.interpretationAttempt.key});
    } catch (error) {
      if (epoch !== state.epoch) return;
      if (error.status && !["generation_pending", "generation_recovery_required"].includes(error.code)) state.interpretationAttempt = null;
      throw error;
    }
    if (epoch !== state.epoch) return;
    owned(result.plan);
    if (result.plan.intention_record?.source_plan_id !== state.plan.id) throw {status:503,code:"invalid_response"};
    state.interpretationProposal = result; state.view = "interpretation"; render();
  }, {building:true});
}
function interpretationScreen() {
  const proposal = state.interpretationProposal, plan = proposal.plan;
  const el = stack(node("h1", "Review a proposed interpretation"),
    node("p", "This proposal has not replaced your saved HALO. Your previous wording, completed work and evidence stay in its history.", "secondary"),
    panel("Your original intention", node("p", plan.intention_record.original_intention, "original-words"), node("p", "Current intention: " + plan.intention_record.current_intention, "original-words")),
    panel("Proposed Identity Card", node("h2", plan.identity_card.heading), node("p", plan.identity_card.statement, "identity-statement"), node("p", plan.identity_card.question)));
  const conditions = panel("Proposed Milestones");
  if (streamlined) conditions.classList.add("streamlined-details", "milestone-collection");
  for (const c of plan.wembt.conditions) {
    const item = node("article", null, streamlined ? "milestone my-halo-list-card" : "milestone");
    item.append(node("h3", c.title), badge("Proposed · not checked"), node("p", c.acceptance_criterion,"secondary")); conditions.append(item);
  }
  el.append(conditions);
  const blueprint = panel("Proposed Blueprint", bookBlueprint(plan)); el.append(blueprint);
  const timeline = panel("Proposed Timeline"), proposedDays = streamlined ? timelineList(plan,{preview:true}) : node("ol", null, "timeline");
  if (streamlined) timeline.classList.add("streamlined-details", "timeline-details");
  else for (const day of scheduledDays(plan)) {
    const item = node("li"); item.append(node("h3", "Day " + day.day_offset));
    for (const id of day.action_ids) { const action = plan.blueprint.actions.find(a => a.id === id); if (action) item.append(node("h3", action.description), node("p", action.duration_minutes + " min estimate · Proposed", "meta")); }
    proposedDays.append(item);
  }
  timeline.append(proposedDays); el.append(timeline);
  el.append(row(button("Save proposed HALO", () => run(async () => {
    const epoch = state.epoch;
    const saved = await api("/halos", "POST", {draft_receipt:proposal.draft_receipt});
    if (epoch !== state.epoch) return;
    owned(saved, plan.id); state.interpretationProposal = null; state.interpretationAttempt = null;
    if (state.identityDraft?.owner === state.owner && state.identityDraft?.id === plan.intention_record.source_plan_id) state.identityDraft = null;
    if (await refreshAfterSave(saved, null, "home")) notice("Your proposed HALO is saved separately. Your previous HALO and its evidence remain available. Review or edit, then choose when to start.");
  }), {primary:true}), button("Keep current HALO", () => { state.interpretationProposal = null; state.interpretationAttempt = null; state.view = "home"; render(); })));
  return el;
}
function showCreate() {
  if (hostedStreamlined && !state.owner) { void connect(true, true); return; }
  if (menu1607) {
    if (backgroundBuild?.status === "building") { notice("Your plan is building. You can keep practicing or browse Blueprints while it finishes."); return; }
    if (hostedStreamlined && !state.owner && !state.plan && !state.seedBlueprint && state.entry.trim()) {
      state.view = "practice"; render(); $("practice-identity")?.focus(); return;
    }
    stopTimer(); disposePractice(); practiceModule = null; backgroundBuild = null;
    planNavigation++;
    Object.assign(state,{view:"practice",plan:null,initiative:null,history:[],sample:false,entry:"",seedBlueprint:null,blueprintReturn:null,moduleDetail:null,identityDraft:null});
    if (nativeHost) history.pushState({},"",previewUrl(nativePaths.today));
    notice(""); render(); $("practice-identity")?.focus(); return;
  }
  state.view = "create"; if (nativeHost) history.pushState({}, "", previewUrl(nativePaths.today)); notice(""); render(); $("intention")?.focus();
}
function upgradePreview() {
  showEditor({ title: "A longer horizon · Plus preview", description: "Longer horizons need a manually granted Plus Preview invitation. Paid checkout is off. Your intention stays here; you can continue with a seven-day practice.",
    fields: [], save: "Keep 7 days", async submit() { state.horizon = "7"; closeEditor(); render(); } });
}
function createScreen() {
  const intro = node("div", null, "intro"); intro.append(node("p", "ONE IDENTITY. A SMALL START. SEVEN DAYS.", "eyebrow"),
    node("h1", "What do you want to start?"), node("p", "Choose something you want to practice. We’ll propose a starting point you can make your own.", "secondary"));
  const form = node("form", null, "create-form"); form.id = "create-form";
  const intentionLabel = node("label", "Your intention"); intentionLabel.htmlFor = "intention";
  const input = node("textarea"); input.id = "intention"; input.name = "intention"; input.maxLength = 4000; input.required = true;
  input.value = state.entry; input.placeholder = "e.g. Make time to write";
  input.addEventListener("input", () => { state.entry = input.value; });
  const durationLabel = node("label", "For how long?"); durationLabel.htmlFor = "horizon";
  const duration = node("select"); duration.id = "horizon"; duration.name = "horizon";
  for (const [value, label] of [["7", "7 days"], ["90", "90 days · Plus preview"], ["365", "1 year · Plus preview"]]) {
    const option = node("option", label); option.value = value; duration.append(option);
  }
  if (state.customDuration || !["7","90","365"].includes(state.horizon)) { const option = node("option", "Custom · " + state.horizon + " days"); option.value = state.horizon; duration.append(option); }
  const customOption = node("option", "Custom time period · Plus preview"); customOption.value = "custom"; duration.append(customOption);
  duration.value = state.horizon;
  const customLabel = node("label", "Custom time period (days)"); customLabel.htmlFor = "custom-horizon";
  const customInput = node("input"); customInput.id = "custom-horizon"; customInput.type = "number"; customInput.min = "1"; customInput.max = "3650"; customInput.step = "1"; customInput.required = true; customInput.value = state.horizon;
  const customFields = stack(customLabel, customInput); customFields.hidden = !state.customDuration && ["7","90","365"].includes(state.horizon);
  customInput.disabled = customFields.hidden; customInput.dataset.baseDisabled = String(customFields.hidden);
  customInput.addEventListener("input", () => { state.horizon = customInput.value; });
  duration.addEventListener("change", () => { state.customDuration = duration.value === "custom"; state.horizon = state.customDuration ? "30" : duration.value; render(); if (state.horizon !== "7" && !state.policy?.capabilities.custom_horizon) upgradePreview(); });
  const language = node("details"); language.append(node("summary", "Language preference · optional"));
  const languageLabel = node("label", "Output language code"); languageLabel.htmlFor = "output-language";
  const languageInput = node("input"); languageInput.id = "output-language"; languageInput.value = state.outputLanguage;
  languageInput.placeholder = "Leave blank to use the language of your words"; languageInput.maxLength = 35;
  languageInput.disabled = !state.policy?.capabilities.intention_translation;
  languageInput.dataset.baseDisabled = String(languageInput.disabled);
  languageInput.pattern = "[a-z]{2,3}(-[A-Za-z0-9]{2,8})*";
  languageInput.addEventListener("input", () => { state.outputLanguage = languageInput.value; });
  language.append(languageLabel, languageInput, node("p", "Examples: en, es, fr, pt-BR. Your original text stays in its original language.", "meta"));
  const submit = node("button", state.receipt ? "Recover saved preview" : "Create my HALO", "primary"); submit.type = "submit";
  submit.dataset.baseDisabled = String((state.horizon !== "7" && !state.policy?.capabilities.custom_horizon) || (!!state.owner && !state.policy) || (!state.owner && !auth.available));
  const quota = state.policy ? `${state.policy.usage.initial_requests_today} of ${state.policy.limits.initial_generation_requests_per_day} AI requests used today. Failed attempts may count.`
    : "Connect an account to create and save your private HALO.";
  form.append(stack(intentionLabel, input), stack(durationLabel, duration), customFields, language, submit, node("p", quota, "meta"));
  if (!auth.available) form.append(node("p", "Account connection is not available here. You can explore the read-only example.", "secondary"));
  form.addEventListener("submit", async (event) => {
    event.preventDefault(); state.entry = input.value;
    if (!state.entry.trim() || (state.horizon !== "7" && !state.policy?.capabilities.custom_horizon)) return;
    if (!state.owner || state.locked) await connect();
    if (!state.owner || !state.token || !state.policy || !state.entry.trim()) return;
    if (state.receipt && state.attempt?.body.intention !== state.entry) {
      render(); notice("Recover the previous preview or discard it explicitly before generating a different intention."); return;
    }
    run(async () => {
      const epoch = state.epoch;
      const body = { intention: state.entry, horizon_days: Number(state.horizon), ...(state.outputLanguage && state.policy?.capabilities.intention_translation ? {output_language:state.outputLanguage} : {}) };
      if (!state.receipt) {
        if (!state.attempt || JSON.stringify(state.attempt.body) !== JSON.stringify(body)) state.attempt = { body, key: crypto.randomUUID() };
        try {
          const result = await api("/halos/generate", "POST", body, { "Idempotency-Key": state.attempt.key });
          if (epoch !== state.epoch) return;
          owned(result.plan); state.receipt = result.draft_receipt;
        } catch (error) {
          if (epoch !== state.epoch) return;
          if (error.status && !["generation_pending", "generation_recovery_required"].includes(error.code)) state.attempt = null;
          throw error;
        }
      }
      try {
        const plan = owned(await api("/halos", "POST", { draft_receipt: state.receipt }));
        if (epoch !== state.epoch) return;
        Object.assign(state, { receipt: null, attempt: null, entry: "", sample: false, initiative: null, history: [], plan, view: "review" });
        render(); if (await refreshAfterSave(plan, null, "review") && state.policy) notice("Your draft is saved. Review your Identity Card, Milestones and Blueprint, then choose Start my HALO.");
      } catch (error) {
        if (error.code === "draft_receipt_not_found") { state.receipt = null; state.attempt = null; }
        throw error;
      }
    }, { building: true });
  });
  const content = stack(intro, form);
  if (state.receipt) content.append(panel("A previous preview is ready to save", node("p", "Recover it without another generation request, or explicitly discard it before changing the intention.", "secondary"),
    button("Recover original preview", () => { state.entry = state.attempt.body.intention; render(); }),
    button("Discard pending preview", () => { state.receipt = null; state.attempt = null; render(); })));
  if (!hostedStreamlined) content.append(button("Explore an example", loadExample, { cls: "subtle" }));
  return content;
}
async function loadExample(preferredView = null) {
  run(async () => {
    const epoch = state.epoch, navigation = ++planNavigation;
    const example = await api("/ui/free-example.json", "GET", undefined, {}, null);
    if (epoch !== state.epoch || navigation !== planNavigation) return;
    if (!example || example.horizon_days !== 7 || example.evidence.length || example.blueprint.actions.some((a) => a.status !== "planned")) throw { status: 503, code: "invalid_response" };
    stopTimer(); closeEditor(); Object.assign(state, { sample: true, plan: example, initiative: null, history: [], repeat: null,
      seedBlueprint:null,blueprintReturn:null,entry:"",view: preferredView === "home" ? "home" : "today", tab: "milestones" });
    render(); notice(preferredView === "home" ? "" : "Read-only example. No personal work or evidence is saved from this example.");
  });
}
function openMyHaloDetail(key) {
  state.myHaloDetail = key; state.myHaloDetailsOpen = true; render();
  requestAnimationFrame(() => { const detail = document.getElementById("my-halo-detail"); detail?.scrollIntoView({block:"start"}); detail?.focus({preventScroll:true}); });
}
const ruleOptions = {
  choose_now:[["clear","Clear"],["partly","Partly"],["not_yet","Not yet"]],
  act_now:[["plan_action","Acted on my plan"],["something_else","Did something else"],["not_yet","Not yet"]],
  stop_negotiating:[["no","No"],["briefly","Briefly"],["yes","Yes"]],
  learn_return:[["no_slip","No slip"],["same_day","Same day"],["next_day","Next day"],["still_returning","Still returning"]],
};
const ruleLabels = {choose_now:"Choose Now",act_now:"Act Now",stop_negotiating:"Stop Negotiating",learn_return:"Learn and Return"};
// Link credentials are resolved only in JSON bodies; never include them in analytics.
const acceptanceKey="halo:invitation-acceptance:v2";
let invitationSimple=false, invitationModes=false, invitationContext=null, acceptanceMemory=null;
const pendingInvitationKey="halo:pending-invitation:v1", invitationAlphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
let invitationState={enabled:null,checking:false,items:[],detail:null,candidate:null,secrets:null,creating:null,polling:false,error:"",referral:false,referredPlan:null,firstAction:false};
let invitationPoll=null;
function clearInvitations() {
  if(invitationPoll)clearTimeout(invitationPoll);invitationPoll=null;
  invitationModes=false;invitationContext=null;
  invitationDraftNames={group:"",inviter:"",invitee:""};
  invitationState={enabled:null,checking:false,items:[],detail:null,candidate:null,secrets:null,creating:null,polling:false,error:"",referral:false,referredPlan:null,firstAction:false};
}
function invitationPending(clear=false) {
  for(const name of ["sessionStorage","localStorage"])try {
    const storage=window[name];
    const raw=storage.getItem(pendingInvitationKey);if(clear){storage.removeItem(pendingInvitationKey);continue;}
    const value=JSON.parse(raw || "null");
    if(value && typeof value.secret==="string" && /^(?:[A-Za-z0-9_-]{22}|[A-Za-z0-9_-]{43})$/.test(value.secret) && Number.isFinite(value.at) && value.at<=Date.now() && Date.now()-value.at<3600000)return value.secret;
    if(raw)storage.removeItem(pendingInvitationKey);
  }catch{/* Disabled storage has a manual-code fallback. */}
  return null;
}
function captureInvitation() {
  const fragment=new URLSearchParams(location.hash.slice(1));
  const ticket=fragment.get("acceptance");
  if(ticket && /^[A-Za-z0-9_-]{43}$/.test(ticket)){
    saveAcceptance(ticket);history.replaceState({},"",location.pathname+location.search);return;
  }
  const secret=fragment.get("invite");
  if(!secret || !/^(?:[A-Za-z0-9_-]{22}|[A-Za-z0-9_-]{43})$/.test(secret))return;
  for(const name of ["sessionStorage","localStorage"])try{window[name].setItem(pendingInvitationKey,JSON.stringify({secret,at:Date.now()}));}catch{}
  history.replaceState({},"",location.pathname+location.search);
}
function acceptancePending(clear=false) {
  if(clear){acceptanceMemory=null;for(const name of ["sessionStorage","localStorage"])try{window[name].removeItem(acceptanceKey);}catch{}return null;}
  let result=acceptanceMemory;
  for(const name of ["sessionStorage","localStorage"])try{
    const value=JSON.parse(window[name].getItem(acceptanceKey)||"null");
    if(!result && value)result=value;
  }catch{}
  if(result && /^[A-Za-z0-9_-]{43}$/.test(result.ticket) && Number.isFinite(result.at) && result.at<=Date.now() && Date.now()-result.at<3600000)return result;
  if(result)acceptancePending(true);return null;
}
function saveAcceptance(ticket) {
  acceptanceMemory={ticket,at:Date.now()};
  for(const name of ["sessionStorage","localStorage"])try{window[name].setItem(acceptanceKey,JSON.stringify(acceptanceMemory));}catch{}
}
async function completeInvitationAcceptance() {
  const pending=acceptancePending();if(!pending || !state.owner || state.locked)return;
  const epoch=state.epoch;
  const result=await api("/invitations/acceptance/join","POST",{secret:pending.ticket});
  if(epoch!==state.epoch)return;
  acceptancePending(true);invitationPending(true);
  if(result.state!=="joined"){
    invitationState.candidate={state:result.state};state.view="invitations";
    invitationState.enabled=true;render();return;
  }
  metric("invitation_joined");invitationState.referral=true;
  state.view=state.plan ? "home" : menu1607 ? "practice" : "create";
  render();notice("You've joined. Your identity stays private; grid sharing is off unless you choose it.");
}
async function acceptInvitationEntry() {
  return run(async()=>{
    if(!acceptancePending()){
      const secret=invitationPending();if(!secret)return;
      const result=await api("/invitations/acceptance","POST",{secret},{"X-HALO-Invitation":"accept"},null);
      if(result.state!=="available"){invitationState.candidate={state:result.state};render();return;}
      saveAcceptance(result.ticket);
    }
    if(state.owner && !state.locked)await completeInvitationAcceptance();
    else await connect(true,true);
  });
}
function invitationWelcome() {
  const secret=invitationPending();
  if(secret && invitationContext?.secret!==secret){
    const context={secret};invitationContext=context;
    void api("/invitations/preview","POST",{secret},{},null).then(result=>{if(invitationContext!==context)return;context.result=result;if(state.view==="invitations")render();}).catch(()=>{if(invitationContext===context){context.error=true;if(state.view==="invitations")render();}});
  }
  const preview=invitationContext?.result;
  const text=preview?.kind==="pair"?"Accepting connects you with one friend. Both grids stay private unless each person chooses to share.":preview?.kind==="group"?"Join “"+preview.label+"”. Everyone keeps their own private HALO. Grid sharing starts off.":"Do your own seven days alongside a friend.";
  const el=stack(node("p","HALO · 1·60·7","eyebrow"),node("h1","You're invited."),node("p",text));
  el.classList.add("invitation-welcome");
  const image=node("img",null,"invitation-welcome-image");image.src="/halo-seven-days-black.jpg";image.alt="What would you change in seven days?";image.width=1280;image.height=668;
  el.querySelector("h1").before(image);
  const explanation=row();explanation.classList.add("invitation-explanation");
  for(const [number,title,text] of [["1","One identity","Choose who you want to be."],["60","Sixty seconds","Start with one small action."],["7","Seven days","Practice and learn."]]){
    explanation.append(stack(node("strong",number),node("b",title),node("p",text)));
  }
  el.append(explanation,node("p","🔒 Your identity stays private."),
    button("Join 1·60·7",acceptInvitationEntry,{primary:true}),
    node("p","Free. Share your seven-day grid only if you choose.","meta"));
  if(secret && !preview){const join=el.querySelector("button");join.disabled=true;el.append(node("p",invitationContext?.error?"Could not check this invitation. Reopen the link to try again.":"Checking your invitation…","meta"));}
  return el;
}
async function checkInvitations() {
  if(!state.owner || state.locked || invitationState.enabled!==null || invitationState.checking)return;
  const epoch=state.epoch;invitationState.checking=true;
  try{const result=await api("/invitations/status");if(epoch!==state.epoch)return;invitationState.enabled=result.enabled===true;invitationSimple=result.simple===true;invitationModes=result.modes===true;if(invitationState.enabled){const list=await api("/invitations");if(epoch!==state.epoch)return;invitationState.items=list.invitations;}}
  catch{if(epoch===state.epoch)invitationState.enabled=false;}
  finally{if(epoch===state.epoch){invitationState.checking=false;render();}}
}
async function openInvitations() {
  if(!state.owner || state.locked){state.view="invitations";render();return;}
  const epoch=state.epoch;
  const status=await api("/invitations/status");if(epoch!==state.epoch)return;
  invitationState.enabled=status.enabled===true;invitationSimple=status.simple===true;invitationModes=status.modes===true;state.view="invitations";
  if(!invitationState.enabled){render();return;}
  const pending=invitationPending();
  if(pending && invitationSimple && !acceptancePending()){render();return;}
  if(pending){const candidate=await api("/invitations/resolve","POST",{secret:pending});if(epoch!==state.epoch)return;invitationPending(true);invitationState.candidate=candidate;metric("invitation_opened");if(candidate.state==="expired")metric("invitation_expired");}
  const result=await api("/invitations");if(epoch!==state.epoch)return;invitationState.items=result.invitations;
  if(invitationState.candidate?.state==="joined"){const id=invitationState.candidate.id;invitationState.candidate=null;await invitationDetail(id);return;}
  render();
}
async function invitationDetail(id,quiet=false) {
  const epoch=state.epoch;
  try{const detail=await api("/invitations/"+id);if(epoch!==state.epoch || (quiet && (state.view!=="invitations" || invitationState.detail?.id!==id)))return;
    invitationState.detail=detail;invitationState.items=invitationState.items.filter(item=>item.id!==detail.id).concat([{id:detail.id,label:detail.label,kind:detail.kind,state:"joined",people:detail.people.length}]);invitationState.candidate=null;invitationState.error="";state.view="invitations";render();
  }catch(error){if(epoch!==state.epoch)return;invitationState.detail=null;invitationState.error="This invitation is unavailable. Your private HALO is unchanged.";render();if(!quiet)throw error;}
}
function inviteCredentials() {
  const bytes=crypto.getRandomValues(new Uint8Array(invitationSimple ? 16 : 32));
  const token=btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  const code=Array.from(crypto.getRandomValues(new Uint8Array(8)),value=>invitationAlphabet[value%32]).join("");
  return {token,code};
}
let invitationDraftNames={group:"",inviter:"",invitee:""};
function optionalInvitationNames(values,kind=null){
  const details=node("details",null,"invitation-names");details.append(node("summary","Add names (optional)"));
  for(const [key,label] of [["group","Invitation group"],["inviter","Your name"],["invitee","Invitee's name"]]){
    if(key==="group" && kind && kind!=="legacy")continue;
    const field=node("label",label+" (optional)"),input=node("input");input.type="text";input.maxLength=40;input.value=values[key] || "";
    input.addEventListener("input",()=>{values[key]=input.value.trim();});field.append(input);details.append(field);
  }
  details.append(node("p","Names are optional. Group names may be visible to people opening the invitation. Personal names are included only in the message you choose to share, never in the public link preview.","meta"));
  return details;
}
async function createInvitation(kind=null) {
  if(kind==="group" && !invitationDraftNames.group.trim()){notice("Give your group a name.");return;}
  invitationState.creating ||= {...inviteCredentials(),request_key:crypto.randomUUID(),label:kind==="pair"?"Friend":invitationDraftNames.group,...(kind?{kind}:{})};
  const epoch=state.epoch,secret=invitationState.creating;
  const result=await api("/invitations","POST",secret);if(epoch!==state.epoch)return;
  invitationState.secrets={id:result.id,...secret,names:{...invitationDraftNames}};invitationState.creating=null;invitationDraftNames={group:"",inviter:"",invitee:""};
  metric("invitation_created");await invitationDetail(result.id);
}
const independentInviteText="What could you change in seven days?\n\nChoose something important, write it on your card, and check in for about 10 seconds a day. After seven days, learn what works and continue if you wish.";
function personalizedInviteText(){const who=invitationDraftNames;return (who.invitee?"Hi "+who.invitee+",\n\n":"")+(who.inviter?who.inviter+" invited you to HALO.\n\n":"")+independentInviteText;}
async function shareIndependentInvitation(){
  const url=new URL("/?friend=1",location.origin).href;
  try{
    if(typeof navigator.share==="function")await navigator.share({title:"HALO · 1·60·7",text:personalizedInviteText(),url});
    else{await navigator.clipboard.writeText(personalizedInviteText()+"\n\n"+url);notice("Invitation copied. Paste it into WhatsApp, a text or email. Your accounts will stay separate.");}
  }catch(error){if(error.name!=="AbortError"){
    try{await navigator.clipboard.writeText(personalizedInviteText()+"\n\n"+url);notice("Invitation copied. Paste it into WhatsApp, text or email.");}
    catch{notice("Sharing is unavailable here.");state.view="invitations";render();}
  }}
}
function connectedInvitationForm(kind){
  showEditor({title:kind==="pair"?"Practice with a friend":"Create a group",
    description:kind==="pair"?"A private connection for you and one friend. They choose whether to accept. Both grids start private.":"Give your group a name, visible to anyone opening its link. Everyone keeps their own private HALO; each person chooses whether to share their grid.",
    fields:[...(kind==="group"?[{name:"name",label:"Group name",required:true,value:""}]:[]),{name:"inviter",label:"Your name (optional, shown in your message)",value:""},{name:"invitee",label:"Friend’s name (optional, shown in your message)",value:""}],save:kind==="pair"?"Create friend invitation":"Create group invitation",
    async submit(values){const name=(values.name || "").trim();if(kind==="group" && (!name || name.length>40)){notice("Use a group name of 1–40 characters.");return;}
      if([values.inviter,values.invitee].some(value=>(value || "").trim().length>40)){notice("Use names of 40 characters or fewer.");return;}
      invitationDraftNames={group:name,inviter:(values.inviter || "").trim(),invitee:(values.invitee || "").trim()};closeEditor();await createInvitation(kind);}});
}
function invitationModeHome(){
  const el=stack(row(node("h1","Invite friends"),button("Back to My HALO",showHome)));
  const independent=panel("Invite a friend",node("p","Help a friend start something important. Your accounts stay separate; neither person sees the other's activity."),button("Invite friends",shareIndependentInvitation,{primary:true}));
  independent.append(optionalInvitationNames(invitationDraftNames,"pair"));
  const copy=button("Copy invitation",async()=>{try{await navigator.clipboard.writeText(personalizedInviteText()+"\n\n"+new URL("/?friend=1",location.origin));notice("Invitation copied.");}catch{notice("Use your browser's share option.");}});independent.append(copy);el.append(independent);
  const together=panel("Practice together",node("p","Connect privately, then optionally encourage each other with shared seven-day marks. Cards and notes always stay private.","secondary"),row(button("With one friend",()=>connectedInvitationForm("pair")),button("Create a group",()=>connectedInvitationForm("group"))));el.append(together);
  for(const [kind,title] of [["pair","Friends"],["group","Groups"],["legacy","Earlier invitations"]]){
    const items=invitationState.items.filter(item=>(item.kind || "legacy")===kind);if(!items.length)continue;
    const section=panel(title);for(const item of items){
      const line=node("article",null,"invitation-list-item");line.append(node("strong",kind==="pair"?(item.friend_nickname || "Friend connection"):item.label),node("p",item.state==="joined"?(item.people<2?"Waiting for a friend to accept":"Connected · grid sharing is optional"):"Invitation "+item.state,"meta"),button("Open",()=>run(async()=>{if(item.state==="joined")await invitationDetail(item.id);else{invitationState.candidate={id:item.id,label:item.label,state:item.state==="pending"?"available":item.state};render();}})));section.append(line);
    }el.append(section);
  }
  el.append(button("Enter an invitation code",invitationJoinByCode,{cls:"subtle"}));return el;
}
function invitationLinkCard(detail) {
  const secret=invitationState.secrets;if(!secret || secret.id!==detail.id)return null;
  const url=new URL(invitationSimple ? "/j/"+secret.token : "/join/",location.origin);if(!invitationSimple)url.hash="invite="+secret.token;
  const modern=invitationModes && detail.kind!=="legacy";
  const el=panel(modern ? "Invite friends" : "Share invitation",node("p",modern ? "Send this invitation through WhatsApp, text or email. Everyone keeps their own private HALO." : "Your identity stays private. Share your grid only if you choose.","secondary"),
    node("p",modern ? "Remind friends to check Spam or Junk for their sign-in email." : "Let your friend know: their sign-in email may go to Spam or Junk. Ask them to check there if it is not in their inbox.","invitation-email-note meta"));
  const link=node("input");link.value=url.href;link.readOnly=true;link.setAttribute("aria-label","Invitation link");
  const code=node("p",secret.code.slice(0,4)+"-"+secret.code.slice(4),"invitation-code");
  const names=secret.names ||= {group:detail.kind==="pair" || detail.label.startsWith("Invitation ")?"":detail.label,inviter:"",invitee:""};
  const message=()=>[detail.kind==="pair"?"Practice alongside me for seven days. Accepting connects just the two of us. Our grids stay private unless we choose to share.":detail.kind==="group"?"Join “"+detail.label+"” for seven days. Everyone keeps their own private HALO. Grid sharing is optional and starts off.":"",names.invitee ? "Hi "+names.invitee+"," : "",names.inviter ? names.inviter+" invites you"+(names.group ? " to "+names.group : " to 1·60·7")+"." : "", "What could you change in seven days?", "When you sign in, check Spam or Junk if your email link is not in your inbox."].filter(Boolean).join("\n\n");
  const nameOptions=optionalInvitationNames(names,detail.kind);
  const controls=row();
  if(typeof navigator.share==="function")controls.append(button(modern?"Invite friends":"Share invitation",async()=>{
    try{metric("invitation_share_initiated");await navigator.share({title:"1·60·7",text:message(),url:url.href});}
    catch(error){if(error.name!=="AbortError")notice("Sharing is unavailable here. Copy the link instead.");}
  }));
  controls.append(button("Copy invitation",async()=>{try{await navigator.clipboard.writeText(message()+"\n\n"+url.href);notice("Invitation copied. Paste it into your message.");}catch{notice("Use Share invitation or copy the link below.");}}));
  controls.append(button("Copy link",async()=>{try{await navigator.clipboard.writeText(url.href);metric("invitation_link_copied");notice("Invitation link copied. Remind your friend to check Spam or Junk for their sign-in email.");}catch{const details=link.closest("details");if(details)details.open=true;link.focus();link.select();notice("Select and copy this invitation link. Remind your friend to check Spam or Junk for their sign-in email.");}}));
  if(modern){const linkDetails=node("details");linkDetails.append(node("summary","Invitation link and code"),link,node("p","Invitation code","meta"),code);
    for(const control of [...controls.children])if(control.textContent==="Copy link" || (typeof navigator.share==="function" && control.textContent==="Copy invitation"))linkDetails.append(control);
    controls.firstElementChild?.classList.add("primary");el.append(controls,nameOptions,linkDetails);}
  else el.append(nameOptions,link,node("p","Invitation code","meta"),code,controls);return el;
}
function joinInvitation(candidate) {
  return run(async()=>{await api("/invitations/"+candidate.id+"/join","POST",{});metric("invitation_joined");invitationState.referral=true;if(invitationSimple){state.view=state.plan?"home":menu1607?"practice":"create";render();}else await invitationDetail(candidate.id);});
}
function invitationJoinByCode() {
  showEditor({title:"Join 1·60·7",description:"Your identity stays private. Share your grid only if you choose.",
    fields:[{name:"code",label:"Invitation code",required:true}],save:"Join 1·60·7",async submit(values){
      if(invitationSimple){
        const result=await api("/invitations/acceptance","POST",{secret:values.code.trim()},{"X-HALO-Invitation":"accept"},null);
        closeEditor();if(result.state==="available"){saveAcceptance(result.ticket);await completeInvitationAcceptance();}
        else{invitationState.candidate={state:result.state};state.view="invitations";render();}return;
      }
      const epoch=state.epoch,result=await api("/invitations/resolve","POST",{secret:values.code.trim()});if(epoch!==state.epoch)return;
      closeEditor();invitationState.candidate=result;invitationState.detail=null;state.view="invitations";render();
    }});
}
async function invitationShareChoice(detail) {
  if(detail.sharing){await api("/invitations/"+detail.id+"/grid-sharing","PUT",{enabled:false});metric("grid_sharing_disabled");await invitationDetail(detail.id);return;}
  // Source names are visible only to their owner in this private selection form.
  const result=await api("/my-halos?active_only=true");
  const available=(result.halos || []).filter(item=>item.started || item.initiative_id);
  if(!available.length){notice("Start your own 1·60·7 before sharing a grid. Joining did not create a HALO.");return;}
  showEditor({title:"Share my seven-day grid",description:"Only the selected current week's Four Rules marks and your invitation label are shared. Your identity, Blueprint, Milestones, actions and evidence stay private. Sharing does not carry into another invitation or another week. Downloaded screenshots cannot be recalled.",
    fields:[{name:"plan",label:"Your private source HALO",type:"select",options:available.map(item=>[item.id,item.identity_statement || item.intention || "My HALO"]),value:state.plan?.id || available[0].id},
      {name:"confirm",label:"Share this selected week's grid with these participants.",type:"checkbox",required:true}],save:"Share my seven-day grid",async submit(values){
      const source=owned(await api("/halos/"+values.plan));if(!source.cycle_execution)throw {status:422,code:"invalid_invitation_request"};
      await api("/invitations/"+detail.id+"/grid-sharing","PUT",{enabled:true,plan_id:source.id,cycle_id:source.cycle_execution.cycle_id});closeEditor();metric("grid_sharing_enabled");await invitationDetail(detail.id);
    }});
}
function invitationCard(person,detail) {
  const card=panel(person.label);card.classList.add("invitation-person");card.dataset.member=person.member_id;
  if(!person.grid){card.append(node("p","Grid private","secondary"));return card;}
  card.append(fourRulesTable(person.grid.days.map(day=>({day_offset:day.day})),day=>person.grid.days.find(item=>item.day===day)?.marks));
  card.append(node("p","Marks are each person's own reports, not scores or verified results.","meta"));
  if(!person.mine){const reactions=row();reactions.classList.add("invitation-reactions");
    for(const [kind,label,icon] of [["heart","Heart","♡"],["thumbs_up","Thumbs up","♧"]]){
      const selected=person.grid.my_reactions.includes(kind);
      const react=button(icon,()=>run(async()=>{await api("/invitations/"+detail.id+"/grids/"+person.grid.share_id+"/reactions/"+kind,selected?"DELETE":"PUT");metric("reaction_"+(kind==="heart"?"heart":"thumb")+(selected?"_removed":"_added"));await invitationDetail(detail.id);}));
      if(kind==="thumbs_up")react.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M7 10H3v11h4V10Zm0 0 5-8c2 0 3 2 2 5l-1 3h6c2 0 2 2 2 3l-2 6c0 1-1 2-3 2H7"/></svg>';
      react.setAttribute("aria-label",label+" for "+person.label);react.setAttribute("aria-pressed",String(selected));reactions.append(react);
    }card.append(reactions);
  }else if(person.grid.received_reactions){card.append(node("p",person.grid.received_reactions.heart+" hearts · "+person.grid.received_reactions.thumbs_up+" thumbs up","meta"));}
  return card;
}
function invitationsScreen() {
  if(invitationSimple && (invitationPending() || acceptancePending()) && !invitationState.candidate)return invitationWelcome();
  const el=stack(row(node("h1",invitationModes?"Practice together":"1·60·7 Invitations"),button("Back to My HALO",showHome)),node("p","Your identity stays private. Share your grid only if you choose.","secondary"));
  el.classList.add("invitations-screen");
  if(!state.owner || state.locked){el.append(panel("You're invited.",node("p","Do your seven days together."),button("Join 1·60·7",()=>connect(true),{primary:true})));return el;}
  if(invitationState.enabled!==true){el.append(node("p","Invitations are not enabled in this beta yet."));return el;}
  if(invitationModes && !invitationState.detail && !invitationState.candidate)return invitationModeHome();
  if(invitationState.error)el.append(node("p",invitationState.error,"notice"));
  const detail=invitationState.detail,candidate=invitationState.candidate;
  if(candidate){
    const card=panel(candidate.label || "Invitation",node("p",{available:"You're invited.",joined:"You have joined.",invalid:"This invitation is invalid.",expired:"This invitation has expired.",revoked:"This invitation link was revoked.",full:"This invitation is full."}[candidate.state] || "This invitation is unavailable."));
    const actions=row();actions.classList.add("invitation-actions");
    if(candidate.state==="available")actions.append(button("Join 1·60·7",()=>joinInvitation(candidate),{primary:true}));
    if(candidate.id && candidate.state!=="joined")actions.append(button("Dismiss invitation",()=>run(async()=>{await api("/invitations/"+candidate.id+"/decline","POST",{});metric("invitation_declined");invitationState.candidate=null;await openInvitations();})));
    actions.append(button("Use another invitation code",()=>{invitationState.candidate=null;render();invitationJoinByCode();}));card.append(actions);
    el.append(card);
  }
  if(detail){
    el.append(row(node("h2",detail.kind==="pair"?"Friend connection":detail.label),node("p",detail.people.length+(detail.people.length===1?" person":" people"),"meta")));
    if(invitationModes)el.append(button("Friends and groups",()=>run(async()=>{invitationState.detail=null;await openInvitations();}),{cls:"subtle"}));
    const link=invitationLinkCard(detail);if(link)el.append(link);
    if(invitationModes && detail.people.length===1)el.append(node("p","Waiting for a friend to accept. Your grid is private.","meta"));
    for(const person of detail.people){
      if(invitationModes && person.mine && !person.grid)continue;
      const display=invitationModes?{...person,label:person.nickname || (person.mine?"You":detail.kind==="pair"?"Your friend":"Participant "+(detail.people.indexOf(person)+1))}:person;
      el.append(invitationCard(display,detail));
    }
    const sharing=node("label",null,"choice"),toggle=node("input");toggle.type="checkbox";toggle.checked=detail.sharing;toggle.setAttribute("role","switch");
    toggle.addEventListener("change",()=>{toggle.checked=detail.sharing;run(()=>invitationShareChoice(detail));});sharing.append(toggle,node("span","Share my seven-day grid"));
    const canOfferSharing=!invitationModes || detail.sharing || state.plan?.cycle_execution?.daily_logs?.length>0;
    if(canOfferSharing)el.append(sharing);else el.append(node("p","After your first check-in, you can choose whether to share your seven-day grid here.","meta"));
    if(detail.sharing)el.append(button("Stop sharing",()=>run(()=>invitationShareChoice(detail))));
    el.append(button("First name or nickname (optional)",()=>showEditor({title:"First name or nickname (optional)",description:"This label is used only in this invitation. Leave it blank for a Guest label.",fields:[{name:"label",label:"First name or nickname (optional)",value:invitationModes ? detail.people.find(person=>person.mine)?.nickname || "" : detail.people.find(person=>person.mine)?.label || ""}],save:"Save nickname",async submit(values){await api("/invitations/"+detail.id+"/membership","PATCH",{label:values.label.trim()});closeEditor();await invitationDetail(detail.id);}})));
    const management=node("details",null,"invitation-management");management.append(node("summary","Manage invitation"));
    if(detail.creator)management.append(button("Invite someone",()=>showEditor({title:"Create a fresh invitation link?",description:"The previous link and code will stop accepting new joins. Existing participants stay joined and their sharing choices do not change.",fields:[],choices:[{label:"Create fresh link",action:()=>run(async()=>{closeEditor();const secret=inviteCredentials();await api("/invitations/"+detail.id+"/link","POST",secret);invitationState.secrets={id:detail.id,...secret};await invitationDetail(detail.id);})}]})),button("Revoke invitation link",()=>run(async()=>{await api("/invitations/"+detail.id+"/revoke","POST",{});invitationState.secrets=null;metric("invitation_revoked");await invitationDetail(detail.id);})))
    management.append(button("Leave",()=>showEditor({title:"Leave this invitation?",description:"Your shared grid will stop being available here. Your private HALO and evidence stay unchanged.",fields:[],choices:[{label:"Leave invitation",action:()=>run(async()=>{closeEditor();await api("/invitations/"+detail.id+"/leave","POST",{});metric("invitation_member_left");invitationState.detail=null;invitationState.secrets=null;await openInvitations();})}]})),button("All invitations",()=>run(async()=>{invitationState.detail=null;await openInvitations();})));
    el.append(management);
  }else if(!candidate){
    el.append(optionalInvitationNames(invitationDraftNames),row(button("Invite someone",()=>run(createInvitation),{primary:true}),button("Join 1·60·7",invitationJoinByCode)));
    for(const [status,title] of [["pending","Pending invitations"],["joined","Joined"],["expired","Expired"],["revoked","Revoked"],["full","Full"]]){
      const items=invitationState.items.filter(item=>item.state===status);if(!items.length)continue;
      const group=panel(title);for(const item of items)group.append(row(node("p",item.label),button(status==="joined"?"Open "+item.label:"Join "+item.label,()=>run(async()=>{
        if(status==="joined")await invitationDetail(item.id);else{invitationState.candidate={id:item.id,label:item.label,state:status==="pending"?"available":status};render();}
      })),node("span",status==="joined"?item.people+" people":"","meta")));el.append(group);
    }
  }
  if(!state.active.length)el.append(button("Begin my own 1·60·7",showCreate));
  return el;
}
function pollInvitation() {
  if(invitationPoll)clearTimeout(invitationPoll);invitationPoll=null;
  if(state.view!=="invitations" || !state.owner || state.locked || !invitationState.detail || invitationState.polling)return;
  invitationPoll=setTimeout(async()=>{
    if(state.busy || state.editor || document.hidden){pollInvitation();return;}
    invitationState.polling=true;
    try{await invitationDetail(invitationState.detail.id,true);}finally{invitationState.polling=false;pollInvitation();}
  },2000);
}
function fourRulesPresentation() {
  return menu1607 && (state.policy?.four_rules_enabled === true || (state.sample && !nativeHost && new URLSearchParams(location.search).get("four_rules_preview") === "1"));
}
function fourRulesKey() { return [state.owner,state.plan?.id,state.plan?.revision].join(":"); }
function loadFourRules(force = false) {
  if (state.sample || !state.owner || state.locked || state.policy?.four_rules_enabled !== true) return;
  const key=fourRulesKey(); if (!force && fourRulesState.key===key) return;
  const epoch=state.epoch,owner=state.owner,id=state.plan.id,ticket=++fourRulesState.request;
  Object.assign(fourRulesState,{key,records:[],loading:true,error:false});
  api("/halos/"+id+"/four-rules").then(result=>{
    if(epoch!==state.epoch || owner!==state.owner || id!==state.plan?.id || ticket!==fourRulesState.request)return;
    if(result.plan_id!==id || !Array.isArray(result.records) || result.revision!==state.plan.revision)throw {status:503,code:"invalid_response"};
    fourRulesState.records=result.records;
  }).catch(()=>{if(ticket===fourRulesState.request)fourRulesState.error=true;}).finally(()=>{
    if(epoch===state.epoch && owner===state.owner && id===state.plan?.id && ticket===fourRulesState.request){fourRulesState.loading=false;if(state.view==="home")render();}
  });
}
function scorecardDays() { return state.plan.cycle_execution?.days || state.plan.blueprint.first_cycle.days; }
function scorecardToday() { const days=scorecardDays();return days[Math.min(days.length-1,practiceDay()-1)].day_offset; }
function currentRule(day) { return fourRulesState.records.find(record=>record.day_offset===day); }
function currentDailyLog(day) { return state.plan.cycle_execution?.daily_logs.filter(log=>log.day_offset===day).at(-1); }
function reportStrip() {
  const strip=node("div",null,"seven-days scorecard-days"); strip.setAttribute("aria-label","Daily check-ins");
  for(const selectedDay of scorecardDays()) { const day=selectedDay.day_offset;
    const reported=!!currentDailyLog(day), selected=(state.scorecardDay || scorecardToday())===day;
    const control=button("",()=>{state.scorecardDay=day;state.scorecardTab="today";render();});
    control.append(node("strong",(reported ? "✓ " : "")+"Day "+day),node("span",reported ? "Check-in saved" : day===scorecardToday() ? "Today" : ""));
    control.dataset.today=String(selected);control.setAttribute("aria-pressed",String(selected));strip.append(control);
  } return strip;
}
function activeActionEvidence(actionIds) {
  const corrected=new Set(state.plan.sources.filter(source=>source.locator?.startsWith("halo-evidence-correction:")).map(source=>source.locator.slice("halo-evidence-correction:".length)));
  const linked=new Set(state.plan.blueprint.actions.filter(action=>actionIds.includes(action.id)).flatMap(action=>action.evidence_ids));
  return state.plan.evidence.filter(report=>linked.has(report.id) && !corrected.has(report.id) && report.kind!=="practice_timer" && report.confirmation?.actor_id===state.plan.owner_id);
}
function scorecardForm(day) {
  const saved=currentRule(day), log=currentDailyLog(day), draftKey=[state.owner,state.plan.id,state.plan.cycle_execution?.cycle_id,day].join(":");
  const draft=fourRulesState.drafts[draftKey] || {...(saved || {}),note:log?.reflection==="Four Rules check-in." ? "" : log?.reflection || "",obstacle:log?.obstacle || ""};
  const form=node("form",null,"card four-rules-checkin"), title=row(node("h2","Four Rules check-in"),node("span","","rule-answer-count"));form.append(title,node("p","Four quick choices. Aim for 10 seconds; take the time you need.","secondary"));
  const readOnly=!editable() || !state.plan.cycle_execution || !!state.plan.cycle_execution.closure || fourRulesState.loading || fourRulesState.error;
  const save=button(day===scorecardToday() ? "Save today's check-in" : "Save Day "+day+" check-in",()=>{}, {primary:true,disabled:readOnly});save.type="submit";
  function updateCount(){const count=Object.keys(ruleOptions).filter(key=>draft[key]).length;title.lastElementChild.textContent=count+" of 4";save.disabled=readOnly || count!==4;save.dataset.baseDisabled=String(save.disabled);}
  const prompts={choose_now:"Is my identity and next decision clear?",act_now:"What did I actually do?",stop_negotiating:"Did I hesitate or reopen the decision?",learn_return:"Did I slip, and how quickly did I return?"};
  for(const [key,choices] of Object.entries(ruleOptions)) {
    const field=node("fieldset"), legend=node("legend",String(Object.keys(ruleLabels).indexOf(key)+1)+". "+ruleLabels[key]);field.append(legend,node("p",prompts[key],"secondary"));field.setAttribute("aria-label",ruleLabels[key]);field.disabled=readOnly;
    const controls=row();controls.classList.add("rule-choices");
    for(const [value,label] of choices) {
      const choice=button(label,()=>{draft[key]=value;fourRulesState.drafts[draftKey]=draft;for(const option of controls.children)option.setAttribute("aria-pressed",String(option===choice));updateCount();},{disabled:readOnly});choice.setAttribute("aria-pressed",String(draft[key]===value));controls.append(choice);
    }field.append(controls);
    if(key==="act_now") {
      const ids=scorecardDays().find(item=>item.day_offset===day)?.action_ids || [];
      for(const report of activeActionEvidence(ids))field.append(node("p",report.description,"linked-observation"));
    }
    if(key==="stop_negotiating") {
      const optional=node("details");optional.append(node("summary","What helped? Optional"));const options=row();
      for(const [value,label] of [["asked_question","Asked my question"],["sixty_seconds","Started with 60 seconds"],["set_time","Set a time"],["other","Other"]]) {
        const choice=button(label,()=>{draft.helped=draft.helped===value ? null : value;fourRulesState.drafts[draftKey]=draft;for(const option of options.children)option.setAttribute("aria-pressed",String(option===choice && draft.helped===value));},{disabled:readOnly});choice.setAttribute("aria-pressed",String(draft.helped===value));options.append(choice);
      }optional.append(options);field.append(optional);
    } form.append(field);
  }
  const notes=node("details");notes.append(node("summary","Add a note or obstacle · optional"));
  for(const [key,label] of [["note","What did I learn?"],["obstacle","What got in the way?"]]) {
    const field=node("label",label),input=node("textarea");input.rows=2;input.maxLength=4000;input.value=draft[key];input.disabled=readOnly;input.dataset.baseDisabled=String(readOnly);input.addEventListener("input",()=>{draft[key]=input.value;fourRulesState.drafts[draftKey]=draft;});field.append(input);notes.append(field);
  }form.append(notes,save);
  if(!state.plan.cycle_execution)form.append(node("p","Start your HALO to save today's check-in.","secondary"));
  if(state.plan.cycle_execution?.closure)form.append(node("p","This cycle is retained as read-only history.","secondary"));
  if(fourRulesState.loading)form.append(node("p","Loading your saved check-in…","meta"));
  if(fourRulesState.error)form.append(node("p","Your check-in could not load. Saved work is unchanged.","notice"),button("Retry check-in",()=>loadFourRules(true)));
  form.addEventListener("submit",event=>{event.preventDefault();if(save.disabled)return;const context=epochContext(),rules=Object.fromEntries(Object.keys(ruleOptions).map(key=>[key,draft[key]]));rules.helped=draft.helped || null;
    const before=currentReports(state.plan,fourRulesState.records,state.owner);
    run(async()=>{const result=await api("/halos/"+context.id+"/four-rules","POST",{expected_revision:context.revision,day_offset:day,rules,note:draft.note,obstacle:draft.obstacle});
      if(context.owner!==state.owner || context.id!==state.plan?.id)return;delete fourRulesState.drafts[draftKey];
      await refreshAfterSave(result,context.initiativeId,"home");loadFourRules(true);notice("Your Four Rules check-in is saved.");
      if(auth.celebrationsEnabled===true)await celebrateSavedRules(context,day,before);});
  });updateCount();return form;
}
async function celebrateSavedRules(context,day,before) {
  if(state.sample || context.owner!==state.owner || context.id!==state.plan?.id || state.locked)return;
  const plan=state.plan;
  try{
    const result=await api("/halos/"+plan.id+"/four-rules");
    if(state.locked || context.owner!==state.owner || state.plan!==plan || result.plan_id!==plan.id || result.revision!==plan.revision)return;
    const after=currentReports(plan,result.records,state.owner),level=celebrationForSave(before,after,day,scorecardDays());
    const key=[context.owner,plan.id,plan.cycle_execution?.cycle_id,level,level==="week"?"week":day].join(":");
    if(!level || celebratedReports.has(key))return;
    celebratedReports.add(key);celebrationCleanup();celebrationCleanup=showCelebration(document,level);
  }catch{/* A read/animation failure never changes the successfully saved check-in. */}
}
function fourRulesToday() {
  return stack(scorecardForm(state.scorecardDay || scorecardToday()));
}
function fourRulesPlan() {
  if(state.plan.planning?.status==="pending")return trackingPlanPanel();
  if(state.plan.planning){const links=row();for(const [kind,label] of [["blueprint","View Blueprint"],["timeline","View Timeline"],["milestones","View Milestones"]])links.append(button(label,()=>openMyHaloDetail(kind)));return stack(links,milestoneChecklist(state.plan.wembt.conditions.filter(c=>c.review_state!=="retired")),legacyPlanDetails());}
  const el=stack(milestoneChecklist(state.plan.wembt.conditions.filter(condition=>condition.review_state!=="retired"),false));
  const reference=node("details",null,"card blueprint-reference");reference.append(node("summary","Blueprint · open your written guide"),blueprintCard());el.append(reference);
  return el;
}
function compactMyHaloIdentity() {
  const plan=state.plan, card=panel(null);card.classList.add("my-halo-identity","compact-identity");
  card.append(node("p","MY IDENTITY CARD","eyebrow"),node("p",plan.identity_card.heading,"my-halo-card-heading"),node("h2",plan.identity_card.statement),node("p",plan.identity_card.question,"secondary"));
  return card;
}

function fourRulesTable(days, recordForDay) {
  const table=node("table",null,"rule-trends"), header=node("tr");header.append(node("th","Rule"));
  for(const day of days)header.append(node("th",String(day.day_offset)));const head=node("thead");head.append(header);table.append(head);
  const body=node("tbody");for(const key of Object.keys(ruleOptions)) {
    const line=node("tr");line.append(node("th",ruleLabels[key]));
    for(const selectedDay of days){const day=selectedDay.day_offset,record=recordForDay(day),value=record?.[key],label=ruleOptions[key].find(item=>item[0]===value)?.[1] || "No four-rule report";
      const mark=key==="choose_now" && value==="partly" ? "◐" : key==="choose_now" && value==="not_yet" ? "○" : value ? "●" : "·";
      const cell=node("td",mark);cell.dataset.answer=value || "empty";cell.title="Day "+day+": "+label;cell.setAttribute("aria-label",cell.title);line.append(cell);
    }body.append(line);
  }table.append(body);return table;
}
function ruleTrends() {
  return panel("Four Rules this week",fourRulesTable(scorecardDays(),currentRule),node("p","Each mark shows your saved choice. These are conduct reports, not a grade or completion score.","meta"));
}

function fourRulesProgress(review = false) {
  const plan=state.plan, logs=new Map((plan.cycle_execution?.daily_logs || []).map(log=>[log.day_offset,log]));
  const observed=activeActionEvidence(plan.blueprint.actions.map(action=>action.id)), conditions=plan.wembt.conditions.filter(condition=>condition.review_state!=="retired"), met=conditions.filter(condition=>condition.status==="satisfied").length;
  const el=stack();if(review)el.append(node("h2","Your seven days"));
  const metrics=node("div",null,"scorecard-metrics");for(const [value,label] of [[logs.size,"days reported"],[observed.length,"action observations"],[met+"/"+conditions.length,"Milestones reported met"]])metrics.append(panel(null,node("strong",String(value)),node("p",label,"meta")));el.append(metrics,ruleTrends());
  const records=state.sample ? [] : fourRulesState.records, hesitations=records.filter(record=>record.stop_negotiating!=="no").length, returns=records.filter(record=>["same_day","next_day"].includes(record.learn_return)).length;
  el.append(panel("What we're noticing",node("p",records.length ? "You reported hesitation on "+hesitations+" of "+records.length+" check-ins, and a return after a slip on "+returns+" check-ins." : "Your patterns will appear here as you check in."),button("Return to today's check-in",()=>{state.scorecardDay=scorecardToday();state.scorecardTab="today";render();})));
  if(review) {
    const obstacles=[...logs.values()].filter(log=>log.obstacle).map(log=>log.obstacle);
    const helped=records.filter(record=>record.helped).map(record=>({asked_question:"Asked my question",sixty_seconds:"Started with 60 seconds",set_time:"Set a time",other:"Another approach"}[record.helped]));
    el.append(panel("What got in the way",node("p",obstacles.length ? [...new Set(obstacles)].join(" · ") : "No obstacles were reported.")),panel("What helped",node("p",helped.length ? [...new Set(helped)].join(" · ") : "No helping conditions were reported yet.")));
    const next=panel("What happens next?");for(const [key,label] of [["keep","Keep · run another seven days"],["refine","Refine · keep the identity and adjust the plan"],["retire","Retire · archive and keep the history"]])next.append(button(label,()=>reviewWeek(key),{disabled:!editable() || !plan.cycle_execution || !!plan.cycle_execution.closure || (key!=="retire" && (scorecardToday()<scorecardDays().at(-1).day_offset || logs.size<scorecardDays().length))}));
    next.append(node("p","Keep and Refine become available after seven daily reports. You can include missed days.","meta"));el.append(next);
  } else {
    const history=evidenceCard();history.querySelector("h2").textContent="Evidence history";
    history.querySelector(".secondary")?.remove();
    const reportsHeading=history.querySelector(".daily-checkins-heading");if(reportsHeading)reportsHeading.textContent="Daily check-ins";
    if(!observed.length && !logs.size)history.append(button("Make your first check-in",()=>{state.scorecardTab="today";render();}));
    el.append(history,myHaloInsightCard(),button("Seven-Day Review",()=>{state.scorecardTab="review";render();}));
    if(state.policy?.email_summaries_enabled)el.append(button("Email summary preferences",editEmailSummaries));
  }return el;
}
function fourRulesHome() {
  if(state.sample && fourRulesState.key)clearFourRules();loadFourRules();const plan=state.plan, el=stack(row(node("h1","My 1·60·7"),button("View all",()=>run(async()=>{state.view="halos";if(state.owner && !state.sample)await lists();else if(!overviewExamples){const result=await api("/ui/my-halo-examples.json","GET",undefined,{},null);if(!Array.isArray(result.plans) || result.plans.some(plan=>plan.owner_id!=="00000000-0000-4000-8000-000000000099"))throw {status:503,code:"invalid_response"};overviewExamples=result.plans;}render();}))));
  el.classList.add("four-rules-shell");el.firstElementChild.classList.add("my-halo-heading");
  el.append(node("p",state.sample ? "SYNTHETIC EXAMPLE · No personal data or saved progress" : viewingHaloStatus(),"eyebrow"));
  el.append(compactMyHaloIdentity());
  // Plan preparation never takes space above the daily check-in. Details stay in My Plan.
  el.append(node("p", "Take 10 seconds to check in each day. After seven days, learn from what happened, refine your approach and continue if you wish.", "daily-practice-guide secondary"));
  if(!plan.cycle_execution && canStart())el.append(button("Start my 7 days",startPlan,{primary:true}));
  el.append(reportStrip());const tabs=row();tabs.classList.add("scorecard-navigation");tabs.setAttribute("aria-label","My HALO views");
  const current=state.scorecardTab || "today";for(const [key,label] of [["today","My 1·60·7 Today"],["progress","My Progress"],["plan","My Plan"]]){const control=button(label,()=>{state.scorecardTab=key;render();});control.setAttribute("aria-pressed",String(current===key));tabs.append(control);}el.append(tabs);
  const content=current==="plan" ? fourRulesPlan() : current==="progress" ? fourRulesProgress() : current==="review" ? fourRulesProgress(true) : fourRulesToday();el.append(content);
  el.append(quickStartHelp(),cycleContext());return el;
}
function legacyPlanDetails() {
  if(state.plan?.planning?.status==="pending")return trackingPlanPanel();
  const details = node("details", null, "my-halo-plan-details");
  details.open = !!state.myHaloDetailsOpen;
  details.classList.toggle("timeline-view", state.myHaloDetail === "timeline");
  details.append(node("summary", "Plan details"), row(
    button("Timeline", () => openMyHaloDetail("timeline")),
    button("Evidence", () => openMyHaloDetail("evidence")),
    button("Milestones", () => openMyHaloDetail("milestones")),
    button("Insight", () => openMyHaloDetail("insight")),
    button("Blueprint", () => openMyHaloDetail("blueprint"))));
  details.addEventListener("toggle", () => { if (details.isConnected) state.myHaloDetailsOpen = details.open; });
  if (state.myHaloDetail) {
    const detail = ({timeline:timelineCard,milestones:milestonesCard,evidence:evidenceCard,insight:myHaloInsightCard,blueprint:blueprintCard}[state.myHaloDetail])();
    detail.id = "my-halo-detail"; detail.tabIndex = -1; details.append(detail);
  }
  return details;
}
function myHaloOverview() {
  if (fourRulesPresentation()) return fourRulesHome();
  const plan = state.plan, execution = plan.cycle_execution;
  const header = row(node("h1", "My HALO"), button("View all", () => run(async () => {
    state.view = "halos"; if (state.owner && !state.sample) await lists();
    else if (!overviewExamples) { const result = await api("/ui/my-halo-examples.json", "GET", undefined, {}, null); if (!Array.isArray(result.plans) || result.plans.some(p => p.owner_id !== "00000000-0000-4000-8000-000000000099")) throw {status:503,code:"invalid_response"}; overviewExamples = result.plans; }
    render();
  })));
  header.classList.add("my-halo-heading");
  const el = stack(header); el.classList.add("my-halo-overview");
  el.append(node("p", state.sample ? "SYNTHETIC EXAMPLE · No personal data or saved progress" : execution ? "Day " + practiceDay() + " of 7" : "Not started · review before beginning", "eyebrow"));
  if (!state.sample) el.append(node("p",viewingHaloStatus(),"halo-selection-status"));
  const card = panel(null); card.classList.add("my-halo-identity");
  card.append(node("p", "MY IDENTITY CARD", "eyebrow"), node("p", "It already happened.", "my-halo-card-heading"), node("h2", plan.identity_card.statement), node("p", plan.identity_card.question, "secondary"));
  el.append(card);
  if (!execution && canStart()) el.append(button("Start my 7 days", startPlan));
  el.append(cycleContext(), dayStrip());
  el.append(legacyPlanDetails());
  return el;
}
function viewingHaloStatus() {
  if (state.initiative?.current_plan_id && state.initiative.current_plan_id !== state.plan?.id) return "Viewing an earlier cycle · Read-only";
  if (state.initiative?.status === "archived") return "Viewing an archived HALO · Read-only";
  if (state.initiative?.status === "active") return "Current HALO · Active";
  return state.plan?.cycle_execution ? "Viewing a saved HALO · Open Account History to check its status" : "Viewing a saved draft · Not started";
}
function haloStatus(item) {
  if (item.is_current_run === false) return "Earlier cycle";
  if (item.initiative_status === "archived") return "Archived";
  if (item.initiative_status === "active") return "Current";
  return "Saved draft";
}
function savedDate(value) {
  const date = value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date.toLocaleString(undefined,{year:"numeric",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}) : "Unavailable for this record";
}
async function loadHaloHistory(older = false) {
  const epoch = state.epoch, owner = state.owner;
  const result = await api("/my-halos?include_history=true" + (older && state.haloHistoryCursor ? "&before=" + encodeURIComponent(state.haloHistoryCursor) : ""));
  if (epoch !== state.epoch || owner !== state.owner) return;
  if (!Array.isArray(result.halos) || result.halos.some(item=>item.owner_id!==owner)) throw {status:503,code:"invalid_response"};
  state.haloHistory = older ? [...new Map([...state.haloHistory,...result.halos].map(item=>[item.id,item])).values()] : result.halos;
  state.haloHistoryCursor = result.next_cursor; state.haloHistoryComplete = result.includes_history === true;
  state.view = "halo-history"; render();
}
function haloHistoryScreen() {
  const el = stack(row(node("h1","History"),button("Back to Account",()=>{state.view="account";render();})),
    node("p","Your saved identities, newest first. Viewing a HALO does not start, replace or archive it.","secondary"));
  if (!state.owner || state.locked) { el.append(node("p","Sign in to see your private history.")); return el; }
  const filters = row(); filters.setAttribute("aria-label","History filters");
  for (const [key,label] of [["all","All history"],["current","Current HALOs"],["draft","Saved drafts"],["archived","Archived HALOs"],["earlier","Earlier cycles"]]) {
    const control = button(label,()=>{state.haloHistoryFilter=key;render();}); control.setAttribute("aria-pressed",String(state.haloHistoryFilter===key)); filters.append(control);
  }
  el.append(filters);
  if (!state.haloHistoryComplete) el.append(node("p","This API release lists saved HALOs only. Earlier-cycle history is not available yet.","notice"));
  const filter = state.haloHistoryFilter;
  const items = state.haloHistory.filter(item=>filter==="all" || haloStatus(item)===({current:"Current",draft:"Saved draft",archived:"Archived",earlier:"Earlier cycle"}[filter]));
  if (!items.length) el.append(panel("No HALOs in this view",node("p","Choose another history filter or start a new HALO."),button("New HALO",showCreate)));
  for (const item of items) {
    const metadata = ["Created: " + savedDate(item.created_at),"Last saved: " + savedDate(item.updated_at),
      "Original entry: " + (item.original_intention || item.intention),"Saved identity: " + (item.identity_statement || item.intention)];
    if (item.started_at) metadata.push("Started: " + savedDate(item.started_at));
    if (item.run_sequence) metadata.push("Cycle " + item.run_sequence);
    if (item.source_plan_id) metadata.push("Built from an earlier saved HALO; original history retained.");
    const card = HALOListCard({title:item.intention,subtitle:haloStatus(item)+(item.id===state.plan?.id ? " · Currently viewing" : ""),badgeText:haloStatus(item),metadata,
      progress:{completed:item.completed_actions,total:item.total_actions},actions:[
        button("Open HALO",()=>run(()=>openPlan(item.id,item.initiative_id,"home"))),
        button("Identity revisions",()=>run(()=>openPlan(item.id,item.initiative_id,"identity-history"))),
      ]}); card.dataset.haloId=item.id; el.append(card);
  }
  if (state.haloHistoryCursor) el.append(button("Load earlier history",()=>run(()=>loadHaloHistory(true))));
  return el;
}
function identityHistoryScreen() {
  const el = stack(node("h1","Identity revisions"),button("Back to History",()=>{state.view="halo-history";render();}),
    node("p","Saved revisions, newest first. These are retained records, not new actions or evidence.","secondary"));
  let last = null;
  for (const version of [...state.history].sort((a,b)=>b.revision-a.revision)) {
    const identity = version.identity_card, entry = version.intention_record?.current_intention || version.intention;
    const key = JSON.stringify([identity.statement,identity.question,entry]); if(key===last) continue; last=key;
    el.append(panel("Revision "+version.revision,node("p",identity.statement,"preserve"),node("p",identity.question,"secondary preserve"),node("p","Entry: "+entry,"preserve")));
  }
  return el;
}
function allHalosScreen() {
  const el = stack(row(node("h1", "My HALO"), button("New HALO", showCreate, {primary:true})), node("p", "ALL HALOS", "eyebrow"), button("Back to My HALO", showHome)); el.classList.add("my-halo-collection");
  el.firstElementChild.classList.add("my-halo-heading");
  const examples = state.sample || !state.owner;
  if (examples) el.append(node("p", "Synthetic examples · no personal data or saved progress", "notice"));
  const items = examples ? (overviewExamples || []).map(plan => ({id:plan.id,intention:plan.intention,identity_statement:plan.identity_card.statement,horizon_days:plan.horizon_days,completed_actions:0,total_actions:plan.blueprint.actions.length,example:plan})) : state.items;
  if (!items.length) el.append(panel("No HALOs here yet", node("p", examples ? "Open My 1·60·7 and choose View all to load the example collection." : "Create a HALO to start your first week.")));
  for (const [label,filter] of [["This week",h=>h.horizon_days<=7],["This quarter",h=>h.horizon_days>7&&h.horizon_days<=90],["This year",h=>h.horizon_days>90]]) {
    const group = items.filter(filter); if (!group.length) continue;
    const section = node("section", null, "my-halo-group"); section.append(node("h2",label));
    for (const item of group) {
      const open = button("Open HALO", () => {
        state.myHaloDetail = null; state.myHaloDetailsOpen = false;
        if (item.example) { stopTimer(); Object.assign(state,{plan:item.example,sample:true,initiative:null,history:[],view:"home"}); render(); }
        else run(() => openPlan(item.id,item.initiative_id,"home"));
      });
      const tile = HALOListCard({title:item.intention,subtitle:item.identity_statement || item.intention,
        badgeText:item.horizon_days === 365 ? "1 year" : item.horizon_days + " days",
        progress:{completed:item.completed_actions,total:item.total_actions},
        actions:[open,...(!examples && canArchiveHalo(item) ? [button("Archive HALO", () => archiveHalo(item))] : [])]});
      if (!examples) tile.append(node("p",haloStatus(item)+(item.id===state.plan?.id ? " · Currently viewing" : ""),"meta"),node("p","Created: "+savedDate(item.created_at),"meta"));
      if (item.initiative_status === "archived") tile.append(badge("Archived · read-only"));
      section.append(tile);
    } el.append(section);
  }
  if (!examples && state.cursor) el.append(button("Load older HALOs", () => run(async () => { const result = await api("/my-halos?before=" + encodeURIComponent(state.cursor)); if (!Array.isArray(result.halos) || result.halos.some(h=>h.owner_id!==state.owner)) throw {status:503,code:"invalid_response"}; state.items=[...new Map([...state.items,...result.halos].map(h=>[h.id,h])).values()]; state.cursor=result.next_cursor; render(); })));
  return el;
}
function halosScreen() {
  if (menu1607) return allHalosScreen();
  const el = stack(node("h1", state.policy?.tier === "plus" ? "My HALOs" : "My HALO"),
    node("p", "SAVED HALOS", "eyebrow"),
    node("p", "Your saved drafts and active or archived HALOs. Earlier weeks remain inside each HALO’s history.", "secondary"),
    row(button("New HALO", showCreate, { primary: true }), button("My HALO Plus overview", () => { state.view = "plus"; render(); })));
  if (!state.owner || state.locked) { el.append(node("p", "Connect an account to see your private HALOs.")); return el; }
  if (state.policy?.requires_initiative_selection) el.append(panel(null,
    node("p", "Choose a saved weekly HALO to continue. If several HALOs are active after a plan change, you can explicitly archive others; all history stays available.")));
  if (!state.items.length) el.append(panel("A place for your next small start", node("p", "No saved HALOs yet. Create one with your intention and seven-day horizon.")));
  for (const [group, items] of [["This week", state.items.filter((h) => h.horizon_days <= 7)], ["This quarter", state.items.filter((h) => h.horizon_days > 7 && h.horizon_days <= 90)], ["This year and beyond", state.items.filter((h) => h.horizon_days > 90)]]) {
    if (!items.length) continue;
    el.append(node("h2", group));
    for (const item of items) {
    const label = item.initiative_status === "archived" ? "Archived · read-only" : item.initiative_status === "active" ? "Active" : item.started ? "Choose to continue" : "Saved draft";
    el.append(panel(null, node("h2", item.intention), row(badge(label), node("p", `${item.horizon_days}-day horizon`, "meta")),
      row(button("Open HALO", () => run(() => openPlan(item.id, item.initiative_id))),
        ...(canArchiveHalo(item) ? [button("Archive HALO", () => archiveHalo(item))] : []))));
    }
  }
  if (state.cursor) el.append(button("Load older HALOs", () => run(async () => {
    const result = await api("/my-halos?before=" + encodeURIComponent(state.cursor));
    if (!Array.isArray(result.halos) || result.halos.some((h) => h.owner_id !== state.owner)) throw { status: 503, code: "invalid_response" };
    state.items = [...new Map([...state.items, ...result.halos].map((h) => [h.id, h])).values()]; state.cursor = result.next_cursor; render();
  })));
  return el;
}
function clearInsights() { state.insightsData=null; state.insightsError=""; state.insightsLoading=false; state.insightChange=null; state.insightsHalo=null; state.insightsCategory="execution"; state.insightContext=null; state.insightContextKey=null; state.insightContextPending=null; state.insightRequest=null; }
async function openInsights(category=state.insightsCategory || "execution", selectedHalo) {
  if (!state.owner || state.locked || !state.policy?.insights?.navigation) return;
  const currentPlan = !state.sample && state.plan?.owner_id === state.owner ? state.plan : null;
  const fromDraft = state.seedBlueprint || currentCardChanged();
  const halo = selectedHalo !== undefined ? selectedHalo : state.view === "insights" ? state.insightsHalo
    : fromDraft ? null : currentPlan?.id || state.active[0]?.id || state.items[0]?.id || null;
  const ticket=crypto.randomUUID();state.insightRequest=ticket;
  state.insightsCategory=category; state.view="insights"; state.insightsData=null; state.insightsError=""; state.insightChange=null;
  const epoch=state.epoch, owner=state.owner;
  state.insightsHalo=halo;
  if (!state.policy.insights[category === "execution" ? "execution_basic" : category]) { state.insightsLoading=false; render(); return; }
  state.insightsLoading=true; render();
  try {
    const data=await api("/insights?category="+category+(category !== "community" && halo ? "&halo_id="+encodeURIComponent(halo) : ""));
    if (ticket!==state.insightRequest || epoch!==state.epoch || owner!==state.owner || state.view!=="insights" || category!==state.insightsCategory || halo!==state.insightsHalo) return;
    if (!Array.isArray(data.items) || data.items.some(i=>i.owner_user_id!==owner || i.is_demo!==false || (category!=="community" && i.halo_id!==halo))) throw {code:"invalid_response"};
    state.insightsData=data; metric("halo_insights_opened",{category});
  } catch(error) { if(ticket===state.insightRequest && epoch===state.epoch && category===state.insightsCategory) state.insightsError=failure(error); }
  finally { if(ticket===state.insightRequest && epoch===state.epoch && category===state.insightsCategory) { state.insightsLoading=false; if(state.view==="insights") render(); } }
}
function insightFeedback(item,kind) {
  return run(async()=>{const epoch=state.epoch; await api("/insights/"+item.insight_id+"/feedback","POST",{event_id:crypto.randomUUID(),feedback_type:kind}); if(epoch===state.epoch) {metric("halo_insight_feedback",{category:item.category,feedback:kind});notice("Feedback saved. No action or milestone was completed.");}});
}
function proposeInsightChange(item,kind) {
  const r=item.recommendation;
  if(!r) return;
  const fields=kind==="reschedule" ? [{name:"day_offset",label:"Proposed day",type:"number",value:r.day_offset,required:true}] : [
    {name:"description",label:"Smaller action",type:"textarea",value:item.observation,required:true},
    {name:"done_criterion",label:"What would count as done?",type:"textarea",value:r.definition_of_done,required:true},
    {name:"duration_minutes",label:"Estimated minutes",type:"number",value:Math.max(1,Math.floor(r.duration_minutes/2)),required:true}];
  showEditor({title:kind==="reschedule" ? "Propose a different day" : "Propose a smaller action",description:"Nothing changes until you inspect and confirm the preview.",fields,
    async submit(values) {
      const epoch=state.epoch, payload={expected_revision:item.source_revision,kind,...values};
      for(const key of ["duration_minutes","day_offset"]) if(key in payload) payload[key]=Number(payload[key]);
      const preview=await api("/recommendations/"+item.insight_id+"/preview-apply","POST",payload);
      if(epoch!==state.epoch) return;
      closeEditor(); state.insightChange={item,preview}; render();
    }});
}
async function exportInsights() {
  return run(async()=>{
    const epoch=state.epoch, pages=[]; let cursor=null;
    do {
      const page=await api("/insights/export"+(cursor?"?before="+encodeURIComponent(cursor):""));
      if(epoch!==state.epoch) return;
      if(!Array.isArray(page.items) || page.items.some(i=>i.owner_user_id!==state.owner)) throw {code:"invalid_response"};
      pages.push(page); cursor=page.next_cursor;
      if(pages.length>=100 && cursor) throw {code:"invalid_response"};
    } while(cursor);
    const url=URL.createObjectURL(new Blob([JSON.stringify({contract_version:"insights-beta-v1",pages},null,2)],{type:"application/json"}));
    const link=node("a","Download Insights history");link.href=url;link.download="halo-insights-history.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
}
function insightCard(item) {
  const hypothesis = item.quality_level === "hypothesis";
  const card = panel(item.category === "execution" && item.recommendation ? "Suggestion" : item.title);
  if (!hypothesis) card.append(node("p", item.quality_level.replaceAll("_", " "), "eyebrow"));
  card.append(node("h3", "What we noticed"), node("p", item.observation));
  if(!hypothesis && item.interpretation) card.append(node("h3","What it might mean"),node("p",item.interpretation));
  if(item.numerator!==null && item.numerator!==undefined) card.append(node("p",`${item.numerator} of ${item.denominator} · ${item.observation_start} to ${item.observation_end}`,"meta"));
  if(item.category==="community") card.append(button("Explore this Blueprint",()=>{libraryQuery=item.title;state.view="library";render();}));
  if(item.recommendation) {
    const r=item.recommendation;
    card.append(node("h3","What to try today"),node("p",r.definition_of_done),node("p",`Linked to your milestone · ${r.duration_minutes} min estimate`,"meta"));
    const actions = node("div", null, "insight-actions");
    actions.append(row(button("Start this action",()=>run(async()=>{const epoch=state.epoch;const ownerItem=state.items.find(h=>h.id===item.halo_id);await openPlan(item.halo_id,ownerItem?.initiative_id,"practice");if(epoch!==state.epoch)return;const model=currentPracticeModule();model.step="proof";model.side="back";model.proof="Take one small starting step toward: "+item.observation;render();document.querySelector(".practice-clock")?.scrollIntoView({block:"center"});} ),{primary:true})));
    const adjustments = row();
    if(state.policy?.insights?.execution_adaptive) adjustments.append(button("Make smaller",()=>proposeInsightChange(item,"make_smaller")),button("Reschedule",()=>proposeInsightChange(item,"reschedule")));
    adjustments.append(button("Not relevant",()=>insightFeedback(item,"dismissed")));
    actions.append(adjustments);card.append(actions);
  }
  const feedback = node("div", null, "insight-feedback");
  feedback.append(node("h3","Did it help?"),row(...[["helped","Helped"],["not_helped","Didn't help"],["not_tried","Not tried"],["attempted","I tried it"]].map(([kind,label])=>button(label,()=>insightFeedback(item,kind)))));
  card.append(feedback);
  return card;
}
function insightsScreen() {
  const el=stack(node("p","INSIGHTS · BETA","eyebrow"),node("h1","Know what works for you."),node("p",state.policy?.tier==="plus" ? "Plus Preview · No charge during beta" : "Free · useful guidance, with Plus insights available in preview","secondary"));
  if(!state.owner || !state.policy?.insights?.navigation) {el.append(node("p","Insights Beta is not enabled for this session."));return el;}
  const category=state.insightsCategory || "execution", segments=node("nav");segments.setAttribute("aria-label","Insights categories");segments.className="insights-segments";
  for(const name of ["personal","community","execution"]) {const b=button(name[0].toUpperCase()+name.slice(1),()=>openInsights(name));b.setAttribute("aria-pressed",String(name===category));segments.append(b);}
  el.append(segments);
  if(category!=="community") {
    const label=node("label","HALO for Insights"),select=node("select"); select.id="insights-halo";label.htmlFor=select.id;
    const items = new Map([...state.active, ...state.items].map(h => [h.id, h]));
    if (!state.sample && state.plan?.owner_id === state.owner) items.set(state.plan.id, {
      id: state.plan.id, intention: state.plan.intention, identity_statement: state.plan.identity_card.statement,
    });
    if (!state.insightsHalo) {
      const placeholder = node("option", "Choose a saved HALO");
      placeholder.value = ""; placeholder.selected = true; placeholder.disabled = true; select.append(placeholder);
    }
    for(const h of items.values()) {const option=node("option",h.identity_statement || h.intention);option.value=h.id;option.selected=h.id===state.insightsHalo;select.append(option);}
    select.addEventListener("change",()=>openInsights(category, select.value));el.append(label,select);
  }
  const enabled=state.policy.insights[category==="execution" ? "execution_basic" : category];
  if(!enabled) el.append(panel(category==="personal" && state.policy.tier==="free" ? "Personal Insights · Plus Preview" : "This beta section is not enabled yet",node("p","Personal explains recorded evidence. Community offers labelled Blueprint guidance. Execution links a saved action to its milestone. We don't show invented measurements.")));
  else if(state.insightsLoading) {const status=node("p","Loading your recorded evidence…","secondary");status.setAttribute("role","status");el.append(status);}
  else if(state.insightsError) el.append(panel("Insights are temporarily unavailable",node("p",state.insightsError),button("Retry Insights",()=>openInsights(category))));
  else if(!state.insightsData?.items?.length) el.append(node("p",state.insightsData?.reason==="HISTORY_READ_ONLY" ? "This HALO is retained history. Choose a current HALO for next-action suggestions." : state.insightsData?.reason==="SOURCE_REVIEW_REQUIRED" ? "Your wording changed. Review the saved plan or build a matching plan before using its suggestions." : state.insightsData?.reason==="SELECT_HALO" ? "Choose a saved HALO to see its next eligible action." : "We haven't collected enough evidence to see your patterns yet. Begin one action to start building your evidence.","secondary"));
  else for(const item of state.insightsData.items) el.append(insightCard(item));
  if(category==="community") { el.append(node("p","Community comparisons aren't available yet. No private evidence is shared by viewing these Blueprints.","secondary")); if(communityAccess?.enabled) el.append(button("Explore Community Beta experiences",()=>loadCommunity("browse"))); }
  if(state.insightChange) {
    const {item,preview}=state.insightChange;
    const proposal=panel("Review this action change",node("p","Before: "+preview.before.description+" · day "+preview.before.day_offset+" · "+preview.before.duration_minutes+" minutes"),node("p","After: "+preview.after.description+" · day "+preview.after.day_offset+" · "+preview.after.duration_minutes+" minutes"),node("p","Done means: "+preview.after.done_criterion),node("p",preview.limitations,"meta"));
    for(const affected of preview.affected_actions || []) if(affected.before.id!==preview.before.id) proposal.append(node("h3","Also affected"),node("p",affected.before.description+" · day "+affected.before.day_offset+" → day "+affected.after.day_offset));
    proposal.append(row(button("Confirm this change",()=>run(async()=>{const epoch=state.epoch;const result=owned(await api("/recommendations/"+item.insight_id+"/apply","POST",{preview_id:preview.preview_id,confirm_apply:true}));if(epoch!==state.epoch)return;if(state.plan?.id===result.id)state.plan=result;state.insightChange=null;await openInsights("execution");notice("Your confirmed edit is saved in plan history. No action or milestone was completed.");}),{primary:true}),button("Cancel proposal",()=>{state.insightChange=null;render();})));el.append(proposal);
  }
  if(state.policy.tier==="free") el.append(button("Explore HALO Plus",()=>{state.view="plus";render();}));
  el.append(row(button("Refresh Insights",()=>openInsights(category)),button("Export Insights history",exportInsights),button("Back to 1·60·7",()=>{state.view="practice";render();})));
  return el;
}
function myHaloInsightCard() {
  if (!state.owner || state.sample) return panel("Insight", node("p", "Insights use your own saved practice. Connect your account to see available guidance."));
  if (!state.policy?.insights?.execution_basic) return panel("Insight", node("p", "Insights are not available for this account yet. Your plan and practice remain available."));
  return panel("Insight", insightContext());
}
function insightContext() {
  const slot=node("section");slot.id="insight-context";slot.className="insight-context";
  if(backgroundBuild?.status==="building" || currentCardChanged() || !state.owner || state.sample || !state.plan || !state.policy?.insights?.execution_basic) return slot;
  if (menu1607) slot.append(node("p", "Loading guidance from your saved practice…", "meta"));
  const epoch=state.epoch,owner=state.owner,halo=state.plan.id,key=owner+":"+halo+":"+state.plan.revision;
  const fill=(data,target=slot)=>{target.replaceChildren();const item=data.items?.find(i=>i.recommendation);if(item)target.append(node("p","NEXT-ACTION GUIDANCE · INSIGHTS BETA","eyebrow"),node("p",item.observation),button("Why this action?",()=>openInsights("execution", halo)));else if(menu1607)target.append(node("p","No guidance is available from your saved practice yet. Keep recording what you notice."));};
  if(state.insightContextKey===key && state.insightContext) fill(state.insightContext);
  else if(state.insightContextPending!==key) {
    state.insightContextPending=key;
    api("/insights?category=execution&halo_id="+encodeURIComponent(halo)).then(data=>{
      if(epoch!==state.epoch || owner!==state.owner || !state.plan || key!==owner+":"+state.plan.id+":"+state.plan.revision) return;
      if(!Array.isArray(data.items) || data.items.some(i=>i.owner_user_id!==owner || i.halo_id!==halo || i.is_demo!==false)) return;
      state.insightContextKey=key;state.insightContext=data;const target=document.getElementById("insight-context");if(target && !state.locked && !currentCardChanged() && state.policy?.insights?.execution_basic)fill(data,target);
    }).catch(()=>{if(menu1607 && epoch===state.epoch && slot.isConnected) slot.replaceChildren(node("p","Guidance could not load. Close and reopen Insight to try again."));}).finally(()=>{if(state.insightContextPending===key)state.insightContextPending=null;});
  }
  return slot;
}
function plusScreen() {
  const el = stack(node("p", "DESIGN PREVIEW · NO UPGRADE OR PAYMENT", "eyebrow"), node("h1", "My HALO Plus Overview"),
    node("p", state.policy?.entitlement === "plus_preview" ? "Your manually granted Plus Preview supports multiple active HALOs and quarterly or annual intentions. No payment or subscription is activated." : "Plus Preview is available by manual invitation to selected testers. No payment or subscription is activated.", "secondary"));
  for (const [title, min, max] of [["This week", 0, 7], ["This quarter", 7, 90], ["This year and beyond", 90, Infinity]]) {
    const group = panel(title);
    const items = state.items.filter((h) => h.horizon_days > min && h.horizon_days <= max);
    if (!items.length) group.append(node("p", "No saved HALOs in this group. No example progress is presented as your work.", "secondary"));
    for (const item of items) group.append(stack(node("h3", item.intention), node("p", `${item.horizon_days}-day horizon · ${item.initiative_status || "saved draft"}`, "meta"), button("Open HALO", () => run(() => openPlan(item.id, item.initiative_id)))));
    el.append(group);
  }
  el.append(panel("HALO AI", node("p", "Cross-HALO suggestions require released capabilities, explicit context consent and verified signals. No suggestion has been generated here.", "secondary")),
    button("Back to My HALO", () => { state.view = "halos"; render(); }));
  return el;
}
function editPracticeEmail() {
  return run(async () => {
    const path = "/me/practice-email";
    const preference = await api(path);
    const minute = preference.reminder_minute ?? 9 * 60;
    const time = [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2, "0")).join(":");
    showEditor({title:"Practice email preferences",
      description:"Choose if and when HALO may send practice emails. Automatic delivery is limited to selected pilot accounts; Preview never sends.",
      fields:[
        {name:"cadence",label:"Email frequency",type:"select",value:preference.cadence,
          options:[["off","Off"],["key_moments","Key moments"],["daily","Daily"]]},
        {name:"time_zone",label:"Time zone (e.g. America/New_York)",
          value:preference.time_zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC"},
        {name:"time",label:"Local reminder time",type:"time",value:time},
      ], save:"Save preferences", async submit(values) {
        const [hour, minute] = values.time.split(":").map(Number);
        const reminder = values.time ? hour * 60 + minute : null;
        if (values.cadence !== "off" && (!values.time_zone.trim() || reminder === null)) {
          $("edit-error").textContent = "Choose a time zone and reminder time, or select Off.";
          return;
        }
        try {
          await api(path,"PATCH",values.cadence === "off" ? {cadence:"off"}
            : {cadence:values.cadence,time_zone:values.time_zone.trim(),reminder_minute:reminder});
        } catch (error) {
          if (error.status !== 422) throw error;
          $("edit-error").textContent = "Use a time zone such as America/New_York or UTC.";
          return;
        }
        closeEditor(); notice("Practice email preferences saved. No email was sent.");
      },
    });
  });
}
const practiceEmailSubjects = {
  welcome:"Your small start is enough", return_welcome:"Welcome back to your practice",
  practice:"A little practice, when you are ready", reset:"You can begin again",
  day_seven:"Time to reflect on your seven days", week_reviewed:"Your reflection is saved",
};
function previewPracticeEmail() {
  return run(async () => {
    const {message} = await api("/me/practice-email/preview");
    notice(message && practiceEmailSubjects[message]
      ? "Dry run: " + practiceEmailSubjects[message] + ". No email was sent."
      : "Dry run: no practice email is due right now.");
  });
}
const deliveryLabels = {
  accepted:"Resend accepted the email. Delivery is not yet confirmed.",
  delivered:"The recipient mail server accepted delivery. Inbox placement is not guaranteed.",
  failed:"The request failed. No automatic retry will occur.",
  uncertain:"The result is uncertain. HALO will not retry automatically or claim delivery.",
  suppressed:"Practice emails are stopped for this account.",
  complained:"Practice emails stopped after a complaint.", bounced:"Practice emails stopped after a bounce.",
  recipient_unavailable:"A matching verified email address is required.",
  not_consented:"Choose an email frequency and time before scheduled reminders can run.",
  cancelled:"The email was cancelled.", pending:"The request is pending.", sending:"A send was claimed; delivery is not yet confirmed.",
};
function checkEmailDelivery() {
  return run(async()=>{
    const epoch=state.epoch, status=await api("/me/practice-email/delivery");
    if(epoch!==state.epoch)return;
    const description=status.suppressed ? deliveryLabels.suppressed
      : !status.enabled && !status.reminders_enabled ? "Automatic delivery is not enabled for this account. Preview sends nothing."
      : !status.verified_recipient ? deliveryLabels.recipient_unavailable
      : status.last_message ? (deliveryLabels[status.last_message.status] || "Delivery status unavailable.")
      : status.enabled ? "This account is in the delivery pilot. A test goes only to its verified address and does not change reminder preferences."
      : "Practice reminders go only to your verified address when you opt in and a reminder is due.";
    showEditor({title:"Practice email delivery",description:description+(status.enabled && !status.automated ? " Automatic reminders are paused; this control only requests a test." : ""),fields:[],choices:
      status.enabled && status.verified_recipient && !status.suppressed ? [{label:"Send my test email",action:()=>run(async()=>{
        const result=await api("/me/practice-email/test","POST",{confirm_test:true});
        if(epoch!==state.epoch)return;
        closeEditor();notice((deliveryLabels[result.status] || "Delivery status unavailable.")+" At most one email per day; repeated requests do not send another.");
      })}] : []});
  });
}
function editEmailSummaries() {
  return run(async()=>{
    const result=await api("/me/email-summaries"), p=result.preference;
    const minute=p.reminder_minute ?? 9*60;
    showEditor({title:"Daily and weekly email summaries",description:
      "Both summaries are off until you choose them. They cover the previous complete day or seven complete days, plus current progress. They include saved Four Rules answers, evidence counts and current progress, sent through Resend to your verified account email. Identity Card wording is optional. Summaries replace generic practice reminders while enabled; the weekly summary replaces the daily one on your chosen day. At most one practice or summary email per 24 hours. Sign-in emails are unaffected. Preview never sends."
      + (result.delivery_available ? "" : " Automatic summary delivery is currently paused."),
      fields:[
        {name:"daily",label:"Email me a daily summary",type:"checkbox",value:p.daily},
        {name:"weekly",label:"Email me a weekly summary",type:"checkbox",value:p.weekly},
        {name:"time_zone",label:"Time zone (e.g. America/New_York)",value:p.time_zone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"},
        {name:"time",label:"Local delivery time",type:"time",value:[Math.floor(minute/60),minute%60].map(n=>String(n).padStart(2,"0")).join(":")},
        {name:"weekly_day",label:"Weekly summary day",type:"select",value:String(p.weekly_day),options:["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"].map((label,i)=>[String(i),label])},
        {name:"include_identity",label:"Include my Identity Card wording in these emails",type:"checkbox",value:p.include_identity},
      ],save:"Save summary preferences",async submit(v){
        const [h,m]=v.time.split(":").map(Number), minute=v.time ? h*60+m : null;
        if((v.daily || v.weekly) && !result.delivery_available){$("edit-error").textContent="Automatic summary delivery is paused. You can still preview summaries or turn them off.";return;}
        await api("/me/email-summaries","PATCH",{daily:v.daily,weekly:v.weekly,time_zone:v.time_zone.trim() || null,reminder_minute:minute,weekly_day:Number(v.weekly_day),include_identity:v.include_identity});
        closeEditor();notice(v.daily || v.weekly ? "Your summary choices are saved. Only the summaries you selected will be emailed." : "Daily and weekly summaries are off.");
      }});
  });
}
function previewEmailSummary(kind) {
  return run(async()=>{
    const result=await api("/me/email-summaries/preview?kind="+kind);
    const epoch=state.epoch, owner=state.owner;
    showEditor({title:result.subject+" · preview",description:result.text,summaryPreview:true,fields:[],choices:result.test_available ? [{label:"Email this preview to my account",action:()=>{
      showEditor({title:"Send one summary test",description:"This sends the preview you just reviewed to your verified account email through Resend. It does not turn on scheduled summaries. At most one practice or summary email per 24 hours. Sign-in emails are unaffected.",fields:[{name:"confirm_test",label:"Email this summary preview to my verified account",type:"checkbox",required:true}],save:"Send my summary test",async submit(){
        if(epoch!==state.epoch || owner!==state.owner)return;
        const response=await api("/me/email-summaries/test","POST",{kind,fingerprint:result.fingerprint,confirm_test:true});
        closeEditor();notice(response.status==="already_sent" ? "A practice or summary email was already sent or attempted in the past 24 hours. No additional test was sent." : (deliveryLabels[response.status] || "Delivery status unavailable."));
      }});
    }}] : []});
  });
}

function accountScreen() {
  const el = stack(node("h1", "Account"));
  const privacy=node("a","Privacy settings");privacy.href="/settings/";el.append(privacy,quickStartHelp());
  if (!state.owner || state.locked) { el.append(panel("Your private practice", node("p", "Connect an account to save and continue your HALO."))); return el; }
  el.append(panel("Signed in", node("p", state.accountEmail || "Email address unavailable.", "account-email")),panel("History",node("p","Find current, saved and archived identities in chronological order."),button("History",()=>run(()=>loadHaloHistory()))));
  if (!state.policy) { el.append(panel("Account information unavailable", node("p", "Your saved work remains available. Refresh before creating or changing a HALO."), button("Refresh account information", () => run(reloadCurrent, { readRetry: reloadCurrent })))); return el; }
  const p = state.policy;
  if(p.email_summaries_enabled === true)el.append(panel("Daily and weekly summaries",
    node("p","Choose your summaries and local delivery time. Both are off by default. Preview before opting in; turn them off here or use the unsubscribe link in any HALO email.","secondary"),
    row(button("Summary preferences",editEmailSummaries),button("Preview daily summary",()=>previewEmailSummary("daily_summary")),button("Preview weekly summary",()=>previewEmailSummary("weekly_summary")))));
  if (p.practice_email_preview === true) el.append(panel("Practice emails",
    node("p", "Reminders are off unless you opt in. Delivery is limited to pilot accounts. Preview never sends email.", "secondary"),
    row(button("Edit preferences", editPracticeEmail), button("Preview next email", previewPracticeEmail), button("Check delivery status", checkEmailDelivery))));
  if (p.entitlement === "plus_preview" && p.effective_until) el.append(panel("Your Plus Preview",
    node("p", "Preview access ends " + new Date(p.effective_until).toLocaleString() + ". No subscription or payment was created. Saved work remains readable after expiry.", "secondary")));
  el.append(panel(p.tier === "free" ? "HALO Free" : "HALO Plus Preview",
    node("p", `${p.limits.active_initiatives} active HALO${p.limits.active_initiatives === 1 ? "" : "s"} allowed · Seven-day practice within your chosen horizon.`, "secondary"),
    node("p", `${p.usage.initial_requests_today} of ${p.limits.initial_generation_requests_per_day} initial AI requests used today.`),
    node("p", "Daily requests reset " + new Date(p.usage.resets_at).toLocaleString(undefined, { timeZone: "UTC" }) + " UTC.", "meta"),
    node("p", "Weekly repeats and manual edits do not use a new AI request. Retained evidence, export and delete do not require an upgrade.", "secondary"),
    button("Refresh usage", () => run(reloadCurrent, { readRetry: reloadCurrent }))));
  el.append(panel("Your data and your choice", node("p", "Private work stays with your account. Export or delete a HALO from its detail view. Deletion does not reset the daily AI budget.", "secondary"),
    node("p", "Personal AI context, community, marketplace and live checkout are not released in this preview.", "meta")));
  const feedback = panel("Help shape Plus", node("p", "Which option would interest you as we develop Plus? No subscriptions or payments are active.", "secondary"));
  const feedbackActions=row();
  for (const [value, label] of [["monthly", "Monthly access"], ["annual", "Annual access"], ["prefer_free", "Prefer Free"], ["not_yet", "Need more value first"]]) feedbackActions.append(button(label, () => {
    metric("halo_preview_price_feedback", {choice:value});
    notice("Thanks. With analytics consent enabled, this selection is counted anonymously. No subscription or payment was created.");
  }));
  feedback.append(feedbackActions,node("p", "Optional research. Responses are sent only when you have enabled usage analytics in Settings.", "meta")); el.append(feedback);
  return el;
}
function libraryKey() { return "halo.saved-blueprint-links.v1." + state.owner; }
function savedBlueprintLinks() {
  if (!state.owner || state.locked) return [];
  try {
    const entries = JSON.parse(localStorage.getItem(libraryKey()) || "[]");
    return Array.isArray(entries) ? entries.filter(item => item && isPlanId(item.id) &&
      (!item.initiativeId || isPlanId(item.initiativeId))) : [];
  } catch { return []; }
}
function isPlanId(value) {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}
function saveLibraryBlueprint() {
  if (!state.owner || state.locked || state.sample || !state.plan?.blueprint.story) return;
  const id = state.plan.id, initiativeId = state.initiative?.id || null;
  const entries = savedBlueprintLinks().filter(item => item.id !== id);
  if (state.policy?.blueprint_library) {
    return run(async () => {
      await api("/blueprint-library/plans/" + id, "PUT");
      try { localStorage.setItem(libraryKey(), JSON.stringify(entries)); } catch { /* Old shortcuts are optional. */ }
      personalBlueprints = {};
      notice("Saved privately to My saved Blueprints.");
    });
  }
  try {
    localStorage.setItem(libraryKey(), JSON.stringify([{id, initiativeId}, ...entries]));
    notice("Blueprint saved to your Library on this browser.");
  } catch { notice("This browser could not save the Library shortcut. Your Blueprint edits are still saved in My HALO."); }
}
function loadBlueprintEntries(cache, path, view, section) {
  if (cache.items) return cache.items;
  const status = node("p", cache.failed ? "Could not load Blueprints." : "Loading Blueprints…", "secondary");
  status.setAttribute("role", "status");
  section.append(status);
  if (cache.failed) section.append(button("Retry", () => { cache.failed = false; render(); }));
  else if (!cache.pending) {
    cache.pending = true;
    api(path).then((result) => {
      if (!Array.isArray(result.items)) throw new Error();
      cache.items = result.items;
    }).catch(() => { cache.failed = true; }).finally(() => {
      cache.pending = false;
      if (!state.locked && state.view === view && (cache === personalBlueprints || cache === communityBlueprints)) render();
    });
  }
  return [];
}
function blueprintCopyEditor(template, {title, description, save, path, method, message, after}) {
  const fields = [
    {name:"title", label:"Blueprint title", value:template.title, required:true},
    {name:"identity", label:"Side one · Identity", type:"textarea", value:template.identity, required:true},
    {name:"question", label:"Side two · Daily question", type:"textarea", value:template.question, required:true},
    ...Object.entries(storyLabels).filter(([key]) => !["domain", "assistant_prompt"].includes(key))
      .map(([name,label]) => ({name,label,type:"textarea",value:template.story[name] || ""})),
  ];
  showEditor({title,description,fields,save,async submit(values) {
    const {title,identity,question,...text} = values;
    const story = Object.fromEntries(Object.entries(text).filter(([,value]) => value.trim()));
    await api(path,method,{title,identity,question,story});
    closeEditor(); after(); render(); notice(message);
  }});
}
function createPersonalBlueprint() {
  if (!state.owner) { void connect(); return; }
  if (!state.policy?.blueprint_library) { notice("Your Blueprint library is unavailable. Reconnect your account and try again."); return; }
  blueprintCopyEditor({title:"",identity:"",question:"",story:{}}, {
    title:"Build my own Blueprint", description:"Write your own book-format Blueprint. It stays private in your library, where you can preview, edit and use it for 1·60·7.",
    save:"Save my Blueprint", path:"/blueprint-library/personal/" + crypto.randomUUID(), method:"PUT",
    message:"Your Blueprint is saved.", after:() => { personalBlueprints = {}; state.view = "library"; },
  });
}
function reviewBlueprintShare() {
  const path = "/community-blueprints/plans/" + state.plan.id;
  return run(async () => {
    const template = await api(path);
    blueprintCopyEditor(template, {
      title:"Review what you share", save:"Share Blueprint",
      description:"Signed-in members can read this text and keep their own editable copies, even after you unshare it. Remove any private details before sharing. Your plan, timeline, milestones and evidence stay private.",
      path, method:"PUT", message:"Blueprint shared with Community.", after:() => { communityBlueprints = {}; },
    });
  });
}
function removeLibraryEntry(entry, shared) {
  const title = shared ? "Unshare Blueprint?" : "Remove from your library?";
  showEditor({title, fields:[], description:shared
    ? "Members will no longer see this Blueprint in Community. Copies already saved by members will stay in their libraries."
    : "This removes the library entry, not your original HALO.",
    save:shared ? "Unshare Blueprint" : "Remove Blueprint", async submit() {
      await api((shared ? "/community-blueprints/" : "/blueprint-library/") + entry.id, "DELETE");
      if (shared) communityBlueprints = {}; else personalBlueprints = {};
      closeEditor(); render(); notice(shared ? "Blueprint unshared." : "Blueprint removed from your library.");
    },
  });
}
function templateCard(entry, shared) {
  const b = entry.template;
  const preview = node("details");
  preview.append(node("summary", b.title), bookBlueprint({
    identity_card:{statement:b.identity,question:b.question},
    blueprint:{story:{...b.story,domain:b.title}},
  }));
  preview.append(row(button(shared ? "Edit and save a copy" : "Edit my copy", () => blueprintCopyEditor(b, {
    title:shared ? "Make this Blueprint your own" : "Edit my Blueprint",
    description:shared ? "Your edits are saved privately. The shared Blueprint will not change." : "",
    save:shared ? "Save private copy" : "Save changes",
    path:shared ? "/community-blueprints/" + entry.id + "/copy" : "/blueprint-library/copies/" + entry.id,
    method:shared ? "POST" : "PUT", message:shared ? "Copy saved to My saved Blueprints." : "Your Blueprint was updated.",
    after:() => { personalBlueprints = {}; state.view = "library"; },
  }), {primary:true}),
  ...(!shared ? [button("Use in 1·60·7", () => selectBookBlueprint({
    id:entry.id,title:b.title,identity:b.identity,question:b.question,preview_story:{...b.story,domain:b.title},
  }), {disabled:backgroundBuild?.status === "building"})] : []),
  ...(!shared || entry.mine ? [button(shared ? "Unshare" : "Remove", () => removeLibraryEntry(entry, shared), {cls:"subtle"})] : [])));
  return preview;
}
function sharedBlueprintsSection() {
  const section = panel("Community Blueprints");
  const entries = loadBlueprintEntries(communityBlueprints, "/community-blueprints", "community", section);
  if (communityBlueprints.items && !entries.length) section.append(node("p", "No Blueprints have been shared yet.", "secondary"));
  for (const entry of entries) section.append(templateCard(entry, true));
  return section;
}
function libraryScreen() {
  if (state.previewBlueprint) {
    const b = state.previewBlueprint;
    const preview = stack(button("Back to Blueprints", () => {
      state.previewBlueprint = null;
      render();
      document.getElementById("library-blueprint-" + b.id)?.focus();
    }), node("h1", b.title + " · Blueprint preview"),
      button("Select this Blueprint", () => selectBookBlueprint(b), {primary:true,disabled:backgroundBuild?.status === "building"}));
    if (b.preview_story) {
      const book = bookBlueprint({identity_card:{statement:b.identity,question:b.question},blueprint:{story:{...b.preview_story,domain:b.title}}});
      const kicker = book.querySelector(".book-kicker"); if (kicker) kicker.textContent = "BLUEPRINT · " + b.preview_story.domain;
      preview.append(book);
    }
    else preview.append(panel("Side one",node("p",b.identity)),panel("Side two",node("p",b.question)));
    if(communityAccess?.enabled && communityAccess.contextual) preview.append(button("A tip for this official Blueprint",()=>officialCommunityTip(b)));
    return preview;
  }
  const content = stack(node("h1", "Blueprints"), node("p", "17 official book Blueprints · included with Free", "secondary"));
  content.append(button("Build my own Blueprint", createPersonalBlueprint, {primary:true}));
  const legacy = savedBlueprintLinks();
  const accountLibrary = state.policy?.blueprint_library;
  if (legacy.length || accountLibrary) {
    const personal = panel("My saved Blueprints");
    const entries = accountLibrary ? loadBlueprintEntries(personalBlueprints, "/blueprint-library", "library", personal) : [];
    const links = [...entries.filter(item => item.plan_id), ...legacy
      .filter(item => !entries.some(entry => entry.plan_id === item.id))
      .map(item => ({plan_id:item.id,initiative_id:item.initiativeId}))];
    if (personalBlueprints.items && !entries.length && !legacy.length) personal.append(node("p", "No Blueprints saved yet.", "secondary"));
    links.forEach(({plan_id:id,initiative_id:initiativeId,title,id:entryId}, index) => {
      const label = title || state.items.find(item => item.id === id)?.intention || "Saved Blueprint " + (index + 1);
      personal.append(row(button(label, () => run(async () => {
        await openPlan(id, initiativeId, "practice");
        state.moduleDetail = "blueprint";
        render();
        requestAnimationFrame(() => $("practice-detail")?.scrollIntoView({block:"start"}));
      })), ...(entryId ? [button("Remove", () => removeLibraryEntry({id:entryId}, false), {cls:"subtle"})] : [])));
    });
    for (const entry of entries.filter(item => item.template)) personal.append(templateCard(entry, false));
    content.append(personal);
  }
  if (streamlined) {
    const label = node("label", "Find a place to start"); label.htmlFor = "blueprint-search";
    const search = node("input"); search.id = "blueprint-search"; search.type = "search"; search.placeholder = "Search Blueprints"; search.value = libraryQuery;
    search.addEventListener("input", () => {
      libraryQuery = search.value;
      for (const item of content.querySelectorAll("[data-blueprint-search]")) item.hidden = !item.dataset.blueprintSearch.includes(libraryQuery.trim().toLocaleLowerCase());
      const empty = content.querySelector(".library-empty"); if (empty) empty.hidden = [...content.querySelectorAll("[data-blueprint-search]")].some(item => !item.hidden);
    });
    content.append(label, search);
  }
  content.append(node("p", "Identity Cards and questions checked against the supplied HALO Interior v32. Linked website prose includes editorial adaptations. Choose a starting point; adopting a practice does not establish progress.", "meta"));
  if (!bookLibrary.items) {
    content.append(node("p", bookLibrary.failed ? "Book library unavailable. Your saved HALOs are unchanged." : "Loading book Blueprints…"));
    if (bookLibrary.failed) content.append(button("Retry book library", () => { bookLibrary.failed = false; render(); }));
    if (!bookLibrary.pending && !bookLibrary.failed) {
      bookLibrary.pending = true;
      api("/ui/official-blueprints.json", "GET", undefined, {}, null).then((result) => {
        if (!Array.isArray(result.blueprints) || result.blueprints.length !== 17 || result.blueprints.some((b) => !/^[a-z0-9-]+$/.test(b.id) || typeof b.identity !== "string" || typeof b.question !== "string")) throw new Error();
        bookLibrary.items = result.blueprints;
      }).catch(() => { bookLibrary.failed = true; }).finally(() => { bookLibrary.pending = false; if (state.view === "library") render(); });
    }
  } else for (const b of bookLibrary.items) {
    const open = button(b.title, () => {
      state.previewBlueprint = b;
      render();
      $("main").focus();
    }, {cls:"subtle"});
    open.id = "library-blueprint-" + b.id;
    const heading = node("h2"); heading.append(open);
    const item = panel(null, heading, node("p", b.identity), node("p", b.question, "secondary"));
    item.dataset.blueprintSearch = [b.title,b.identity,b.question].join(" ").toLocaleLowerCase();
    item.hidden = streamlined && !item.dataset.blueprintSearch.includes(libraryQuery.trim().toLocaleLowerCase()); content.append(item);
  }
  if (streamlined && bookLibrary.items) { const empty = node("p", "No Blueprints match. Try another word.", "library-empty secondary"); empty.setAttribute("role", "status"); empty.hidden = [...content.querySelectorAll("[data-blueprint-search]")].some(item => !item.hidden); content.append(empty); }
  content.append(panel("Extended Blueprints · Plus Preview", node("p", "Additional reviewed Blueprints will appear when released. No unreviewed examples are presented as official book content.", "secondary")));
  return content;
}
function selectBookBlueprint(b, { updateUrl = true, resume = null } = {}) {
  if (hostedStreamlined && !state.owner) {
    if (updateUrl) void connect(true, true).then(() => {
      if (state.owner && !state.locked) selectBookBlueprint(b, {updateUrl, resume});
    });
    return;
  }
  if (backgroundBuild?.status === "building") return;
  stopTimer(); disposePractice(); practiceModule = null; backgroundBuild = null;
  planNavigation++;
  const previous = state.plan && !state.sample ? {id:state.plan.id, initiative_id:state.initiative?.id,
    identity_statement:state.plan.identity_card.statement} : state.blueprintReturn;
  Object.assign(state,{seedBlueprint:b,blueprintReturn:previous,previewBlueprint:null,entry:b.identity,horizon:"7",plan:null,initiative:null,
    history:[],sample:false,moduleDetail:null,myHaloDetail:null,view:"practice",identityDraft:null});
  if (resume) Object.assign(currentPracticeModule(), {
    proof:resume.proof, duration:resume.duration, custom:resume.custom,
  });
  if (nativeHost && updateUrl) history.pushState({},"",practiceUrl());
  render(); $("practice-identity")?.focus();
}
function practiceUrl() {
  const query = state.seedBlueprint ? "?blueprint=" + encodeURIComponent(state.seedBlueprint.id)
    : state.plan && state.owner && !state.locked && !state.sample ? "?halo=" + encodeURIComponent(state.plan.id) : "";
  return previewUrl(nativePaths.today + query);
}
async function restoreBlueprintDraft(id) {
  if (state.seedBlueprint?.id === id) { state.view = "practice"; render(); return; }
  const navigation = ++planNavigation;
  const library = bookLibrary.items ?? (await api("/ui/official-blueprints.json", "GET", undefined, {}, null)).blueprints;
  if (navigation !== planNavigation || requestedBlueprint() !== id) return;
  const blueprint = Array.isArray(library) && library.find(b => b.id === id && b.preview_story);
  if (blueprint) selectBookBlueprint(blueprint, {updateUrl:false});
}
const blueprintFirstActions = {
  "debt-free": "Write down one balance I want to review.",
  "financial-organization": "Put one bill or document where I can find it.",
  "wealth-building": "Write down one spending decision I want to make deliberately.",
  "fitness": "Write down one small way to care for my body today.",
  "rested": "Choose a time to put my screen away tonight.",
  "the-body-i-have-today": "Write down one way to support my body as it is today.",
  "parenting": "Put my phone away before my next conversation with my child.",
  "partnership": "Ask my partner one question and listen to the answer.",
  "calm": "Take one slow breath before answering the next interruption.",
  "confidence": "Write down one thing I can say clearly in my next conversation.",
  "leadership": "Name one decision I can clarify for my team.",
  "build-without-permission": "Write the first rough line of something I can make today.",
  "creation": "Open the draft and add one rough line.",
  "the-third-act": "Write down one activity I want more room for.",
  "the-side-build": "Schedule one short block for my side project.",
  "operator-to-owner": "Write down one recurring task I could document.",
  "business-owner": "Write down one customer problem I can clarify today.",
};
function bookPracticeDetail(key, b, model) {
  const source = node("p", b.title + " · Review draft", "meta");
  if (key === "blueprint") {
    return panel("Blueprint", source, bookBlueprint({
      identity_card:{statement:model.statement,question:model.question},
      blueprint:{story:b.preview_story},
    }));
  }
  if (key === "timeline") {
    const list = node("ol", null, "timeline timeline-collection");
    const steps = [
      model.proof || "Choose one small action that answers the question on Side Two.",
      "Choose a recurring moment to ask the question on Side Two.",
      "Try one action in that moment and note what happened.",
      "Make the action easier to repeat in an ordinary day.",
      "Ask the Side Two question when the old pattern shows up.",
      "Review what helped. Choose a smaller step where you got stuck.",
      "Review your notes and decide what to carry into the next week.",
    ];
    for (const [index, step] of steps.entries()) {
      const day = node("li", null, "timeline-day");
      day.append(node("h3", "Day " + (index + 1)), node("p", "1 proposed action · not saved", "meta timeline-day-count"));
      const detail = node("div", null, "halo-list-card-details"); detail.hidden = false; detail.id = "blueprint-draft-action-" + index;
      detail.append(node("p", "This is a starting suggestion. Build and save your plan to edit actions or record evidence."));
      day.append(HALOListCard({title:step,subtitle:b.question,badgeText:"Day " + (index + 1),
        progress:{completed:0,total:1},actions:[button("Record Evidence",()=>{}, {disabled:true})],expandableContent:detail}));
      list.append(day);
    }
    return panel("Timeline", source, list);
  }
  return panel("Milestones", source,
    panel("First action", node("p", "Take one small action that answers the Side Two question and record what happened.")),
    panel("Ordinary-day practice", node("p", b.preview_story?.ordinary_day || "Name a recurring situation where you can practice this identity.")),
    panel("Signs it’s working", node("p", b.preview_story?.signs_working || "Review your notes for one concrete change by Day 7.")));
}
function repeatDate() {
  const plan = state.plan;
  const earliest = Math.max(Date.parse(plan.start_date + "T00:00:00Z") + 7 * DAY,
    Date.parse(plan.cycle_execution.started_at.slice(0, 10) + "T00:00:00Z") + 7 * DAY,
    Date.parse(plan.cycle_execution.closure.closed_at.slice(0, 10) + "T00:00:00Z"), Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00Z"));
  return new Date(earliest).toISOString().slice(0, 10);
}
function prepareRepeat() {
  run(async () => {
    const epoch = state.epoch;
    const plan = state.plan;
    const selected = plan.blueprint.actions.filter((a) => a.status !== "retired").map((a) => a.id);
    const result = await api("/halos/" + plan.id + "/cycle/continuation-proposal", "POST", {
      expected_revision: plan.revision, selected_action_ids: selected, practice_start: repeatDate(), confirm_proposal: true });
    if (epoch !== state.epoch) return;
    state.repeat = { proposal: result.proposal, revision: state.initiative.revision,
      initiativeId: state.initiative.id, planRevision: plan.revision }; state.view = "repeat"; render();
  });
}
function repeatScreen() {
  const context = state.repeat, proposal = context.proposal;
  const form = node("form", null, "stack");
  const dateLabel = node("label", "Next practice window starts"); dateLabel.htmlFor = "repeat-date";
  const input = node("input"); input.id = "repeat-date"; input.type = "date"; input.required = true;
  input.min = proposal.practice_window.start_date; input.value = context.date || input.min;
  input.addEventListener("input", () => { context.date = input.value; });
  form.append(node("p", "YOUR NEXT SEVEN DAYS", "eyebrow"), node("h1", "Another week, chosen by you"),
    node("p", "Review these proposed repeats. Previous completion stays in its original week. You can refine the new saved steps before starting.", "secondary"), dateLabel, input);
  for (let day = 1; day <= 7; day++) {
    const section = panel("Day " + day);
    for (const entry of proposal.actions.filter((e) => e.action.day_offset === day)) {
      const label = node("label", entry.action.description, "choice"), checkbox = node("input");
      checkbox.type = "checkbox"; checkbox.checked = context.selected ? context.selected.includes(entry.based_on_action_id) : true; checkbox.name = "repeat-action"; checkbox.value = entry.based_on_action_id;
      checkbox.addEventListener("change", () => { context.selected = [...form.querySelectorAll('[name="repeat-action"]:checked')].map((el) => el.value); });
      label.prepend(checkbox); section.append(label);
    }
    form.append(section);
  }
  const confirmation = node("label", "Save these as proposed steps. I will choose when to start, and earlier evidence is not new progress.", "choice");
  const confirm = node("input"); confirm.type = "checkbox"; confirm.required = true; confirmation.prepend(confirm); form.append(confirmation);
  const submit = node("button", "Save next week", "primary"); submit.type = "submit";
  form.append(row(submit, button("Back to this week", () => { state.view = "today"; render(); })));
  form.addEventListener("submit", (event) => {
    event.preventDefault(); const selection = [...form.querySelectorAll('[name="repeat-action"]:checked')].map((el) => el.value);
    run(async () => {
      const epoch = state.epoch;
      const result = await api("/initiatives/" + context.initiativeId + "/repeat", "POST", {
        expected_revision: context.revision, expected_plan_revision: context.planRevision,
        basis_sha256: proposal.basis.sha256, selected_action_ids: selection, practice_start: input.value, confirm_repeat: true });
      if (epoch !== state.epoch) return;
      state.initiative = result; state.repeat = null;
      if (await refreshAfterSave(owned(result.current_plan), context.initiativeId, "review") && state.policy) notice("The next week is saved as proposed work. Review and edit it, then choose when to start.");
    });
  });
  return form;
}
function currentHaloSummary() {
  if (state.sample || !state.plan || state.plan.owner_id !== state.owner) return null;
  const initiative = state.initiative;
  if (initiative && initiative.current_plan_id !== state.plan.id) return null;
  return {id:state.plan.id, revision:state.plan.revision, initiative_id:initiative?.id,
    initiative_revision:initiative?.revision, initiative_status:initiative?.status};
}
function canArchiveHalo(item) {
  return !!item && (item.initiative_status === "active" ||
    (!item.initiative_id && state.policy?.archive_saved_halo_available));
}
function archiveHalo(item = currentHaloSummary()) {
  if (!canArchiveHalo(item)) return;
  const {id, revision, initiative_id: initiativeId, initiative_revision: initiativeRevision} = item;
  showEditor({ title: "Archive this HALO?", description: initiativeId
    ? "This frees your active slot. Your plan, evidence, and past weeks will stay in My HALO."
    : "Your saved plan will stay in My HALO as read-only. Archiving won't start a week.",
    fields: [{ name: "confirm", label: "I choose to archive this HALO.", type: "checkbox", required: true }], save: "Archive HALO",
    async submit() { const epoch = state.epoch;
      const archived = await api(initiativeId ? "/initiatives/" + initiativeId + "/archive" : "/halos/" + id + "/archive",
        "POST", {expected_revision:initiativeId ? initiativeRevision : revision, confirm_archive:true});
      if (epoch !== state.epoch) return;
      closeEditor();
      if (state.plan?.id === id && !state.sample) {
        state.initiative = archived;
        state.view = "halos";
      }
      state.active = state.active.filter(h => h.id !== id);
      state.items = state.items.map(h => h.id !== id ? h : {...h, initiative_id:archived.id,
        initiative_revision:archived.revision, initiative_status:"archived"});
      render(); await lists();
      if (epoch === state.epoch) { render(); notice("HALO archived. Your plan and history are still in My HALO."); }
    } });
}
function deleteHalo() {
  const plan = state.plan, initiative = state.initiative;
  showEditor({ title: initiative ? "Delete the entire HALO?" : "Delete this saved draft?",
    description: initiative ? `All ${initiative.runs?.length || 1} weeks, revisions and evidence in this HALO will be erased. Export first if you want a copy.` : "This saved draft and all its revisions will be erased. Export first if you want a copy.",
    fields: [{ name: "text", label: "Type DELETE", required: true }, { name: "confirm", label: "I confirm permanent deletion of this HALO and its records.", type: "checkbox", required: true }], save: "Permanently delete",
    async submit(values) {
      const epoch = state.epoch;
      if (values.text !== "DELETE") throw { status: 422, code: "invalid_request" };
      await api(initiative ? "/initiatives/" + initiative.id : "/halos/" + plan.id, "DELETE", {
        expected_revision: initiative ? initiative.revision : plan.revision,
        ...(initiative ? { expected_plan_revision: initiative.current_plan.revision } : {}), confirm_delete: true, confirmation_text: "DELETE" });
      if (epoch !== state.epoch) return;
      closeEditor(); stopTimer(); Object.assign(state, { plan: null, initiative: null, history: [], repeat: null, items: [], active: [], cursor: null, view: "halos" }); render();
      try { await lists(); render(); notice("HALO deleted. Its saved records and generation replays are no longer available."); }
      catch { if (epoch === state.epoch) { state.policy = null; render(); notice("HALO deleted. Account information could not refresh.", reloadCurrent); } }
    } });
}
function exportHalo() {
  run(async () => {
    const epoch = state.epoch;
    const initiative = state.initiative;
    const data = await api(initiative ? "/initiatives/" + initiative.id + "/export" : "/halos/" + state.plan.id + "/export");
    if (epoch !== state.epoch) return;
    const snapshots = initiative ? data.runs?.flatMap((r) => r.revisions) : data.revisions;
    if (!Array.isArray(snapshots) || !snapshots.length || snapshots.some((p) => p.owner_id !== state.owner)
      || (initiative && data.initiative?.owner_id !== state.owner)) throw { status: 503, code: "invalid_response" };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const link = node("a"); link.href = url; link.download = "my-halo-history.json"; link.click(); setTimeout(() => URL.revokeObjectURL(url), 0);
    notice("Your HALO history was exported.");
  });
}
function renderHeader() {
  const nav = document.querySelector('nav[aria-label="Main navigation"]');
  let insightsNav = nav.querySelector('[data-view="insights"]');
  if (!menu1607 && state.owner && !state.locked && state.policy?.insights?.navigation) {
    if (!insightsNav) { insightsNav = button("Insights · Beta", () => {void openInsights();}); insightsNav.dataset.view="insights"; nav.append(insightsNav); }
  } else insightsNav?.remove();
  nav.classList.toggle("with-insights",!!(!menu1607 && state.owner && !state.locked && state.policy?.insights?.navigation));
  let teamsNav = nav.querySelector('[data-view="teams"]');
  const showTeams = !!(!menu1607 && state.owner && !state.locked && state.policy?.teams_enabled);
  if (showTeams && !teamsNav) {
    teamsNav = button("Teams", () => { void openTeams(); }); teamsNav.dataset.view = "teams"; nav.append(teamsNav);
  } else if (!showTeams) teamsNav?.remove();
  nav.classList.toggle("with-teams", showTeams);
  const connected = !!(state.owner && !state.locked);
  const practice = state.view === "practice" || (menu1607 && state.view === "today");
  $("connection").textContent = connected ? "Account connected" : state.locked ? "Reconnect account" : "Not connected";
  $("connection").hidden = streamlined && (practice || state.locked);
  $("tier-label").textContent = state.policy ? (state.policy.tier === "free" ? "Free · 1 · 60 · 7" : "Plus Preview · no subscription") : "1 · 60 · 7";
  $("tier-label").hidden = streamlined && practice;
  $("connect").hidden = connected; $("connect").dataset.baseDisabled = String(!auth.available);
  $("connect").textContent = state.owner && state.locked ? "Reconnect account" : "Connect account";
  $("connect").disabled = !auth.available || state.busy;
  $("sign-out").hidden = !state.owner;
  if (state.view === "home" || (menu1607 && state.view === "halos")) $("identity-home").setAttribute("aria-current", "page"); else $("identity-home").removeAttribute("aria-current");
  for (const control of document.querySelectorAll("[data-view]")) {
    const active = control.dataset.view === state.view || (menu1607 && control.dataset.view === "community" && ["insights","teams"].includes(state.view)) || (control.dataset.view === "today" && ["review", "repeat", "practice"].includes(state.view));
    if (active) control.setAttribute("aria-current", "page"); else control.removeAttribute("aria-current");
    if (control.dataset.view === "halos") control.textContent = state.policy?.tier === "plus" ? "My HALOs" : "My HALO";
  }
}
function practiceContextKey() {
  return state.seedBlueprint ? "blueprint:" + state.seedBlueprint.id
    : (state.owner || "local") + ":" + (state.plan?.id || "new");
}
function currentCardChanged() {
  return practiceModule?.key === practiceContextKey() && cardIdentityChanged(practiceModule);
}
function currentPracticeModule() {
  const key = practiceContextKey();
  if (practiceModule?.key !== key) {
    state.moduleDetail = null;
    practiceModule = {key, statement:state.plan?.identity_card.statement || state.entry,
      sourceRevision:state.plan?.revision,sourceStatement:state.plan?.identity_card.statement || state.entry,
      proof:state.plan?.planning?.status==="pending" ? "Choose one small action for your current card." : state.seedBlueprint ? (blueprintFirstActions[state.seedBlueprint.id] || "Write down one action I can take today that fits this identity.") : (state.plan?.blueprint.first_cycle.first_60_seconds || ""), question:state.seedBlueprint?.question,
      duration:state.plan?.horizon_days || 7, custom:!!state.plan && state.plan.horizon_days !== 7, side:"front",
      step:state.plan && !state.sample ? "week" : "card", remaining:60, deadline:null,timerStarted:false};
    if (!state.plan && !state.seedBlueprint && !state.sample) {
      const draft = readGuestCard();
      if (draft && draft.statement === state.entry) {
        Object.assign(practiceModule, { proof:draft.proof, duration:draft.duration, custom:draft.custom === true,
          side:draft.side === "back" ? "back" : "front",
          step:["proof","week"].includes(draft.step) ? draft.step : "card" });
      }
    }
  }
  return practiceModule;
}
function beginNewTracking(statement,duration,previous=null){
  const active=previous || (state.policy?.tier==="free" ? state.active[0] : null);
  if(!active)return startTrackingNow(statement,duration);
  showEditor({title:"Start a new Day 1?",description:"Your current HALO and its check-ins will stay in history. This card starts a separate cycle today.",fields:[],choices:[
    {label:"Start new Day 1",action:()=>{closeEditor();void startTrackingNow(statement,duration,active);}}
  ]});
}
async function startTrackingNow(statement, duration, previous=null) {
  if (state.busy || !statement.trim() || !state.policy?.tracking_first_enabled) return;
  const owner = state.owner, epoch = state.epoch;
  const body = {intention:statement,horizon_days:duration,confirm_start:true,
    ...(previous ? {switch_from:{initiative_id:previous.initiative_id || previous.id,expected_revision:previous.initiative_revision || previous.revision}} : {})};
  if (!trackingStartAttempt || trackingStartAttempt.owner!==owner || trackingStartAttempt.body!==JSON.stringify(body))
    trackingStartAttempt={owner,body:JSON.stringify(body),key:crypto.randomUUID()};
  busy(true);notice("Saving your card and starting Day 1…");
  try {
    const initiative=await api("/practices/start","POST",{...body,key:trackingStartAttempt.key});
    const plan=owned(initiative.current_plan);
    if (epoch!==state.epoch || owner!==state.owner) return;
    Object.assign(state,{plan,initiative,history:[plan],sample:false,entry:"",view:"home",scorecardDay:1,scorecardTab:"today"});
    practiceModule=null;clearFourRules();clearGuestCard();trackingStartAttempt=null;state.focusSavedCheckin=plan.id;
    if(nativeHost)historyUrl(plan.id);
    busy(false);render();notice("Day 1 is ready. Your plan is building in the background.");
    void resumeTrackingPlanning();
  } catch(error) {
    if(epoch!==state.epoch || owner!==state.owner)return;
    busy(false);render();notice(failure(error));
  }
}
function planningContextMatches(job) {
  return trackingPlanning===job && job.owner===state.owner && job.epoch===state.epoch && !state.locked && state.plan?.id===job.id && state.plan?.planning?.generation_key===job.key;
}
async function resumeTrackingPlanning() {
  const plan=state.plan;
  if(!state.policy?.tracking_first_enabled || state.busy || state.locked || !plan?.planning || plan.planning.status!=="pending")return;
  if(trackingPlanning?.owner===state.owner && trackingPlanning.id===plan.id && trackingPlanning.key===plan.planning.generation_key && trackingPlanning.status!=="detached")return;
  const job={owner:state.owner,epoch:state.epoch,id:plan.id,key:plan.planning.generation_key,basis:plan.planning.basis_sha256,status:"building"};trackingPlanning=job;
  const body={intention:plan.intention_record?.current_intention || plan.intention,horizon_days:plan.horizon_days,based_on_plan_id:plan.id,expected_revision:1};
  const language=plan.intention_record?.output_language;if(language && language!=="und")body.output_language=language;
  try {
    const result=await api("/halos/generate","POST",body,{"Idempotency-Key":job.key});
    if(!planningContextMatches(job)){job.status="detached";return;}
    job.receipt=result.draft_receipt;
    for(let attempt=0;attempt<3;attempt++) {
      const latest=owned(await api("/halos/"+job.id),job.id);
      if(!planningContextMatches(job)){job.status="detached";return;}
      if(latest.planning?.status==="ready"){state.plan=latest;break;}
      try {
        const attached=owned(await api("/halos/"+job.id+"/planning","POST",{draft_receipt:job.receipt,expected_revision:latest.revision,basis_sha256:job.basis}),job.id);
        if(!planningContextMatches(job)){job.status="detached";return;}
        state.plan=attached;break;
      } catch(error) {if(error.code!=="revision_conflict" || attempt===2)throw error;}
    }
    job.status="ready";planningFreshness=null;notice("Your plan is ready. Open My Plan to view your Blueprint, Timeline and Milestones.");
    // Do not replace a check-in form while the user is entering their answers.
    if(!document.activeElement?.closest(".four-rules-checkin") || document.querySelector(".four-rules-checkin fieldset:disabled"))render();
    else {const message=document.querySelector(".tracking-planning-message");if(message)message.textContent="Your plan is ready. Open My Plan when you choose.";}
  } catch(error) {
    if(!planningContextMatches(job)){job.status="detached";return;}
    job.status="error";job.uncertain=["generation_pending","generation_recovery_required"].includes(error.code);
    job.error=job.uncertain ? "Your plan request is still pending. Tracking is ready; check the same request again." : "Your card and tracking are saved. The AI plan could not finish; you can try again.";
    if(!document.activeElement?.closest(".four-rules-checkin") || document.querySelector(".four-rules-checkin fieldset:disabled"))render();
    else {const message=document.querySelector(".tracking-planning-message");if(message)message.textContent="Your tracking is ready. Return to your card to save any changes.";}
  }
}
async function reviewTrackingWording(choice, statement = null) {
  const context=epochContext();
  const plan=owned(await api("/halos/"+context.id+"/planning/wording","POST",{expected_revision:context.revision,choice,...(statement===null?{}:{statement})}),context.id);
  if(context.owner!==state.owner || context.id!==state.plan?.id)return;
  state.plan=plan;practiceModule=null;trackingPlanning=null;planningFreshness=null;render();
}
async function saveCardToTracking(statement) {
  if(!statement.trim() || !editable())return;
  await reviewTrackingWording("edit",statement);
  const context=epochContext();
  if(!state.plan.cycle_execution) {
    const initiative=await api("/initiatives","POST",{plan_id:context.id,expected_revision:context.revision,confirm_start:true});
    if(context.owner!==state.owner || context.id!==state.plan?.id)return;
    state.plan=owned(initiative.current_plan,context.id);state.initiative=initiative;
  }
  state.view="home";state.scorecardTab="today";state.scorecardDay=practiceDay();
  practiceModule=null;state.focusSavedCheckin=state.plan.id;render();notice("Your card is saved. Check in now while your plan builds.");
  setTimeout(()=>{void resumeTrackingPlanning();},0);
}
function trackingPlanPanel() {
  const plan=state.plan, planning=plan?.planning;if(!planning)return null;
  const job=trackingPlanning?.id===plan.id && trackingPlanning.owner===state.owner ? trackingPlanning : null;
  const fresh=planningFreshness?.id===plan.id && planningFreshness.owner===state.owner ? planningFreshness : null;
  const pending=planning.status!=="ready", stale=fresh && (fresh.matches_card===false || fresh.update_available===true);
  const el=panel(pending ? "Your tracking is ready" : stale ? "Your plan has an update to review" : "Your plan is ready");el.classList.add("tracking-planning");
  el.append(node("p",pending ? (job?.status==="error" ? "Your check-ins are saved. Return to your original card and save it to retry the plan." : "Your Blueprint, Timeline and Milestones are being prepared. You can check in now.") : stale ? "Your card or HALO planning guidance changed. Your existing work and evidence are preserved." : "Open your Blueprint, Timeline or Milestones whenever you choose.","tracking-planning-message secondary"));
  const controls=row();
  if(!pending)for(const [kind,label] of [["blueprint","View Blueprint"],["timeline","View Timeline"],["milestones","View Milestones"]])controls.append(button(label,()=>{state.scorecardTab="plan";openMyHaloDetail(kind);},{primary:true}));
  el.append(controls);return el;
}
async function refreshPlanningFreshness() {
  const plan=state.plan;if(!plan?.planning || !state.policy?.tracking_first_enabled || state.locked)return;
  const key=state.owner+":"+plan.id+":"+plan.revision;
  if(planningFreshness?.key===key)return;
  const status={owner:state.owner,id:plan.id,key};planningFreshness=status;
  try{const result=await api("/halos/"+plan.id+"/planning");if(planningFreshness===status && state.plan?.id===plan.id){Object.assign(status,result);if(!document.activeElement?.closest(".four-rules-checkin") || document.querySelector(".four-rules-checkin fieldset:disabled"))render();}}catch{/* No freshness claim is made if the status request fails. */}
}

async function buildWhilePracticing(statement, duration, { newIdentity = false, replace = null, retainedPreview = null, refreshProof = false, beginAfterSave = false } = {}) {
  if (state.busy || backgroundBuild?.status === "building" || !statement.trim()) return;
  if (hostedStreamlined && !state.owner) { void connect(true, true); return; }
  const originalOwner = state.owner;
  const model = currentPracticeModule();
  if (!newIdentity && !replace && currentCardChanged()) {
    (state.seedBlueprint || state.sample ? choosePreviewIdentity : chooseCardIdentity)(model.statement, model.duration);
    return;
  }
  const source = !newIdentity && state.plan && !state.sample ? state.plan : null;
  const wording = source?.intention_record;
  const intention = wording?.conduct_reframed === true && statement.trim() === source.identity_card.statement.trim()
    ? wording.current_intention : statement;
  let originId = state.plan?.id;
  if (!state.owner || state.locked) {
    if (!auth.available) { notice("Connect an account to build and save your plan. You can use the card and timer now."); return; }
    state.entry = statement; await connect();
    if (!state.owner || state.locked || !state.token || (originalOwner && originalOwner !== state.owner)) return;
    if (!source) { Object.assign(state,{plan:null,initiative:null,history:[],sample:false}); originId = undefined; }
    practiceModule = model; model.key = practiceContextKey(); state.view = "practice";
  }
  if (!state.policy || (source && !editable())) { notice("Refresh your account or open an editable HALO before building."); return; }
  if (duration !== 7 && !state.policy.capabilities.custom_horizon) { notice(failure({code:"UPGRADE_REQUIRED"})); return; }
  if (source && !state.policy.capabilities.intention_translation) { notice(failure({code:"FEATURE_UNAVAILABLE"})); return; }
  if (!source && !newIdentity && !state.seedBlueprint && !model.buildError) {
    const normalize = (value) => (value || "").trim().replace(/\s+/g, " ").toLowerCase();
    const duplicate = state.items.find((item) => !item.initiative_id && !item.started
      && item.horizon_days === duration && normalize(item.intention) === normalize(intention));
    if (duplicate) {
      showEditor({title:"You already have a draft for this identity", fields:[],
        description:"Open the saved draft, or create another only if you mean to keep both.",
        choices:[
          {label:"Open saved draft", action:() => { closeEditor(); void run(() => openPlan(duplicate.id, null, "practice")); }},
          {label:"Create a separate draft", action:() => { closeEditor(); void buildWhilePracticing(statement, duration, {newIdentity:true}); }},
        ]});
      return;
    }
  }
  const body = {intention,horizon_days:duration,output_language:"en",
    ...(source ? {based_on_plan_id:source.id,expected_revision:source.revision} : {})};
  const prior = backgroundBuild;
  const job = prior?.owner === state.owner && prior.status !== "ready" && JSON.stringify(prior.body) === JSON.stringify(body)
    ? prior : {owner:state.owner,body,key:crypto.randomUUID(),receipt:null,result:null};
  Object.assign(job,{model,epoch:state.epoch,status:"building",statement,duration,originId,
    options:{newIdentity,replace,retainedPreview,refreshProof,beginAfterSave}}); job.key ||= crypto.randomUUID(); backgroundBuild = job;
  model.statement = statement; model.building = true; model.buildError = "";
  const navigation = planNavigation;
  if (state.view !== "practice" && state.view !== "today") {
    const choosingIdentity = !!replace || newIdentity;
    Object.assign(model,{step:choosingIdentity ? "week" : "proof",side:choosingIdentity ? "front" : "back",
      remaining:60,deadline:null,timerStarted:false});
  }
  state.moduleDetail = null; state.view = "practice"; render(); notice("");
  const clock = document.querySelector(".practice-clock");
  const focus = clock && !clock.hidden ? clock : document.querySelector(".practice-heading");
  if (focus) { focus.tabIndex = -1; focus.focus({preventScroll:true}); }
  try {
    if (!job.receipt) {
      const generated = await api("/halos/generate","POST",body,{"Idempotency-Key":job.key});
      if (job.epoch !== state.epoch || job !== backgroundBuild) return;
      owned(generated.plan);
      if (source && generated.plan.intention_record?.source_plan_id !== source.id) throw {status:503,code:"invalid_response"};
      job.planId = generated.plan.id;
      job.receipt = generated.draft_receipt;
    }
    const saved = await api("/halos","POST",{draft_receipt:job.receipt}).then((result) => owned(result, job.planId), async (error) => {
      if (error.code !== "draft_receipt_not_found" || !job.planId) throw error;
      return owned(await api("/halos/" + job.planId), job.planId);
    });
    if (job.epoch !== state.epoch || job !== backgroundBuild) return;
    let replacementNotice = "";
    if (replace) {
      replacementNotice = "Replacement draft saved. The previous HALO is still in your history.";
      if (replace.status === "active") {
        // Preserve the live practice until the replacement is durably saved.
        try {
          await api("/initiatives/" + replace.id + "/archive", "POST", {
            expected_revision:replace.revision, confirm_archive:true
          });
          replacementNotice = "Replacement draft saved. The previous HALO was archived with its history intact.";
        } catch {
          replacementNotice = "Replacement draft saved, but we couldn’t confirm the previous HALO was archived. Check My HALO before starting the replacement.";
        }
        if (job.epoch !== state.epoch || job !== backgroundBuild) return;
      }
    }
    Object.assign(job,{status:"ready",result:saved});
    Object.assign(model,{building:beginAfterSave,buildError:"",key:state.owner + ":" + saved.id,
      statement:saved.identity_card.statement,question:saved.identity_card.question,
      sourceRevision:saved.revision,sourceStatement:saved.identity_card.statement,previousProof:undefined,editingWording:false});
    if (refreshProof && !model.deadline) model.proof = saved.blueprint.first_cycle.first_60_seconds;
    // Keep a running timer and the user's Side Two action intact. Never switch an unrelated plan.
    if (state.plan?.id === originId && planNavigation === navigation) {
      Object.assign(state,{plan:saved,initiative:null,history:[saved],sample:false,entry:"",seedBlueprint:null,
        blueprintReturn:null,retainedDraft:retainedPreview ? {planId:saved.id, ...retainedPreview} : null});
      if (state.identityDraft?.id === originId) state.identityDraft = null;
      practiceModule = model; if (nativeHost) historyUrl(saved.id);
      model.reviewOpen = !!source || newIdentity;
    }
    if (model.step === "card") model.step = "week";
    if (!source && readGuestCard()?.statement === statement) clearGuestCard();
    render(); notice(replacementNotice || (newIdentity ? "New HALO draft saved separately. Your previous HALO is unchanged." :
      source ? "New draft ready: Blueprint, Timeline and Milestones. Your previous plan and history are unchanged." :
        "Your plan is ready and saved in My HALO."));
    try { await lists(); } catch { if (job.epoch === state.epoch) notice("Your plan is saved and ready. Account usage could not refresh; refresh Account before starting a cycle."); }
    if (beginAfterSave && job.epoch === state.epoch && job === backgroundBuild && state.plan?.id === saved.id && planNavigation === navigation) {
      state.scorecardDay = 1; state.scorecardTab = "today";
      if (canStart()) await startPlan();
      else { state.view = "home"; render(); notice("Your card is saved. Start your HALO here when account information is available."); }
      model.building = false;
      if (job.epoch === state.epoch && job === backgroundBuild) render();
      return;
    }
    if (job.epoch === state.epoch && job === backgroundBuild) renderHeader();
  } catch (error) {
    if (job.epoch !== state.epoch || job !== backgroundBuild) return;
    job.status = "error"; model.building = false;
    model.buildError = !job.receipt && error.status === 422 && error.code === "invalid_request"
      ? failure({code:"generation_invalid_draft"})
      : job.receipt && (!error.status || error.status >= 500)
        ? "The draft was built, but we couldn’t confirm it was saved. Try again to save the same draft."
        : job.receipt && error.status === 422
          ? "We couldn’t save the new draft. Your previous plan is unchanged. Rebuild to try again."
        : failure(error);
    if (job.receipt && (error.status === 422 || error.status === 404)) { job.receipt = null; job.key = null; job.planId = null; }
    if (!job.receipt && (error.code === "generation_unavailable" || (error.status >= 400 && error.status < 500
      && !["generation_pending","generation_recovery_required"].includes(error.code)))) job.key = null;
    render();
  }
}
function retryPracticeBuild() {
  const job = backgroundBuild;
  if (!job || job.owner !== state.owner || state.locked || job.originId !== state.plan?.id
    || job.model !== practiceModule) return;
  if (job.statement !== job.model.statement || job.duration !== job.model.duration) {
    job.model.buildError = ""; render();
    notice("Your card changed. Review it and build from the updated wording when ready.");
    return;
  }
  void buildWhilePracticing(job.statement, job.duration, job.options);
}
function restorePracticeWording(model, statement) {
  if (practiceModule !== model) return;
  Object.assign(model,{statement,editingWording:false,side:"front"});
  if (model.previousProof !== undefined) model.proof = model.previousProof;
  model.previousProof = undefined;
  render();
}
function chooseCardIdentity(statement, duration, {refreshProof = false} = {}) {
  if(state.policy?.tracking_first_enabled){
    const context=epochContext(),previous=state.initiative;
    const current=()=>context.owner===state.owner && context.id===state.plan?.id && context.revision===state.plan?.revision;
    if(statement.trim()!==state.plan.identity_card.statement.trim()){
      const model=currentPracticeModule();
      showEditor({title:"Replace and archive this HALO?",description:"You changed your saved identity. Replace starts the new card at Day 1 and archives the previous HALO with its check-ins and history. Cancel keeps your saved card.",fields:[],
        cancel:()=>{if(current())restorePracticeWording(model,state.plan.identity_card.statement);},choices:[
        {label:"Replace and archive",action:()=>{closeEditor();if(current())void startTrackingNow(statement,duration,previous);}}
      ]});
    }else void run(()=>saveCardToTracking(statement));return;
  }
  if (!statement.trim() || !editable()) return;
  const context = epochContext(), previous = state.initiative, model = currentPracticeModule();
  const choose = (replace) => {
    closeEditor();
    if (!editable() || state.owner !== context.owner || state.plan.id !== context.id || state.plan.revision !== context.revision) {
      notice("This HALO changed. Reload the saved card before continuing.", reloadCurrent);
      return;
    }
    void buildWhilePracticing(statement, duration, {newIdentity:!replace, replace:replace ? previous || {} : null, refreshProof});
  };
  const freeLimit = previous?.status === "active" && state.policy.tier === "free"
    ? " Free allows one active HALO at a time." : "";
  showEditor({
    title:"Replace this identity or add a new one?",
    cancel:() => { if (context.owner === state.owner && context.id === state.plan?.id) restorePracticeWording(model,state.plan.identity_card.statement); },
    description:"Current identity: " + state.plan.identity_card.statement + ". Both choices build a matching card and plan. " +
      (previous?.status === "active" ? "Replace archives this HALO after the new draft is saved. Add keeps it active." :
        "Replace links the new draft to this HALO. Add keeps them separate.") + " Your previous work is kept." + freeLimit,
    fields:[],
    choices:[{label:"Replace current identity", action:() => choose(true)}, {label:"Add a new identity", action:() => choose(false)}],
  });
}
function choosePreviewIdentity(statement, duration) {
  const blueprint = state.seedBlueprint, model = currentPracticeModule();
  if (!statement.trim() || !cardIdentityChanged(model)) return;
  const navigation = planNavigation;
  const choose = (add) => {
    closeEditor();
    if (planNavigation !== navigation || practiceModule !== model) return;
    const retainedPreview = add && blueprint ? {
      blueprint, proof:model.previousProof ?? "", duration:model.duration, custom:model.custom,
    } : null;
    void buildWhilePracticing(statement, duration, {newIdentity:true, retainedPreview});
  };
  showEditor({
    title:"Replace this identity or add a new one?",
    cancel:() => { if (planNavigation === navigation) restorePracticeWording(model,model.sourceStatement); },
    description:blueprint
      ? "Replace this Blueprint draft, or keep it and build a separate HALO. Neither choice changes your active HALO."
      : "You are editing an example. Neither choice changes any saved HALO.",
    fields:[],
    choices:[{label:"Replace draft identity",action:()=>choose(false)}, {label:"Add a new identity",action:()=>choose(true)}],
  });
}

function practiceModuleScreen() {
  currentPracticeModule();
  if (state.plan && !practiceModule.building && practiceModule.sourceRevision !== state.plan.revision) {
    const saved = state.plan.identity_card.statement;
    if (practiceModule.statement === practiceModule.sourceStatement || practiceModule.statement === saved) practiceModule.statement = saved;
    practiceModule.sourceRevision = state.plan.revision; practiceModule.sourceStatement = saved;
  }
  practiceModule.hasPlan = !!state.plan;
  practiceModule.hasDetails = state.plan?.planning?.status!=="pending" && !!(state.plan || state.seedBlueprint);
  // The saved card exists even while its background plan details are pending.
  practiceModule.hasIdentitySource = !!(state.plan || state.seedBlueprint);
  practiceModule.sample = state.sample;
  practiceModule.canCustom = state.policy?.capabilities.custom_horizon !== false;
  if (!practiceModule.building) practiceModule.question = state.plan?.identity_card.question || state.seedBlueprint?.question || practiceModule.question;
  practiceModule.readOnly = !!state.plan && !state.sample && !editable();
  const panel = stack(node("h1", "1·60·7 Practice", "practice-page-heading"));
  // The editable card and its short hint lead; optional help explains the full cycle.
  const wording = state.plan?.intention_record;
  const original = wording?.conduct_reframed === true && wording.current_intention === state.plan.intention
    ? wording.current_intention : null;
  const execution = state.plan?.cycle_execution;
  const module = mountPractice1607(practiceModule, {
    ...(!state.plan && !state.sample && state.owner && state.policy?.four_rules_enabled === true && (state.policy?.tracking_first_enabled || (!state.active.length && !state.items.some(item=>item.started || item.initiative_id))) ? {firstDay(statement, duration) {
        return state.policy.tracking_first_enabled ? beginNewTracking(statement,duration) : buildWhilePracticing(statement, duration, {beginAfterSave:true, newIdentity:!!state.seedBlueprint});
      }} : {}),
    statement(value, newIdentity) {
      if (!state.plan) state.entry = value;
      const label = document.querySelector(".practice-context-label");
      if (label && state.plan) label.textContent = newIdentity ? "Editing identity · Not saved"
        : viewingHaloStatus();
      const context = document.querySelector(".cycle-context");
      if (context) context.hidden = newIdentity;
      if (value.trim() !== practiceModule.sourceStatement?.trim()) {
        state.moduleDetail = null;
        document.getElementById("practice-detail")?.remove();
        $("insight-context")?.replaceChildren();
        $("community-plan-tools")?.remove();
      }
    },
    original:state.policy?.tracking_first_enabled ? null : original,
    offerWording:!state.policy?.tracking_first_enabled && wording?.conduct_reframed === true,
    simpleCard:menu1607 && state.policy?.tracking_first_enabled===true,
    detailKeys:["blueprint"],
    ...(state.plan && !state.sample ? {save:chooseCardIdentity, saveWording(value) {
      if (!value.trim()) { notice("Write your identity before saving."); return; }
      chooseCardIdentity(value.trim(), state.plan.horizon_days, {refreshProof:true});
    }, keepWording(value) {
      if (!value.trim()) { notice("Write your identity before saving."); return; }
      const context = epochContext();
      run(async () => {
        const result = await api("/halos/" + context.id + "/identity", "PATCH", {
          expected_revision:context.revision, changes:{statement:value},
        });
        if (context.owner !== state.owner || context.id !== state.plan?.id) return;
        await refreshAfterSave(result);
        notice("Your chosen wording is saved. Your plan and evidence remain in place; review the plan if its meaning changed.");
      });
    }} : state.seedBlueprint || state.sample ? {save:choosePreviewIdentity} : {}),
    ...(execution && !execution.closure && editable() ? {record:() => recordDay()} : {}),
    ...(state.plan && !execution && !practiceModule.building && canStart() ? {activate:startPlan} : {}),
    detail(key) { state.moduleDetail = key; render(); requestAnimationFrame(() => document.getElementById("practice-detail")?.scrollIntoView({block:"start"})); },
    ...((state.owner || auth.available) &&
      (!state.plan || state.sample || state.policy?.capabilities.intention_translation) ? {build:buildWhilePracticing} : {}),
    retryBuild:retryPracticeBuild
  });
  disposePractice = module.dispose; panel.append(module.element);
  if (!state.plan && !state.seedBlueprint && !hostedStreamlined) panel.append(button("Explore an example", loadExample, {cls:"subtle"}));
  if (execution && !state.sample && !practiceModule.building) {
    const context = cycleContext();
    context.hidden = currentCardChanged();
    panel.append(context);
  }
  if (state.seedBlueprint) {
    const previous = state.blueprintReturn || state.active[0];
    const draft = row(node("p", state.seedBlueprint.title + " · Review draft", "meta"));
    draft.classList.add("selected-blueprint");
    if (state.owner && previous) draft.append(button("Back to " + (previous.identity_statement || previous.intention || "current HALO"),
      () => run(() => openPlan(previous.id, previous.initiative_id, "practice")), {cls:"subtle"}));
    panel.prepend(draft);
  }
  else if (state.plan && !state.sample) {
    const caption = currentCardChanged() ? "Editing identity · Not saved" : viewingHaloStatus();
    panel.prepend(node("p", caption, "practice-context-label meta"));
  }
  const retained = state.retainedDraft;
  if (retained && retained.planId === state.plan?.id) {
    panel.append(button("Back to " + retained.blueprint.title + " draft",
      () => selectBookBlueprint(retained.blueprint, {resume:retained}), {cls:"subtle"}));
  }
  if (practiceModule.hasDetails && state.moduleDetail && !currentCardChanged()) {
    const details = state.plan
      ? ({blueprint:blueprintCard,timeline:timelineCard,milestones:milestonesCard}[state.moduleDetail])()
      : bookPracticeDetail(state.moduleDetail, state.seedBlueprint, practiceModule);
    details.id = "practice-detail";
    panel.append(details);
  }
  return panel;
}
// Community Beta never blocks generation, the timer, or core plan saves.
let communityAccess = null, communityChecking = false, communityItems = [], communityMode = "browse";
let communityLoading = false, communityError = false, communityRequest = 0, communityCursor = null;
let communityMatch = null, communityMatchTicket = 0, communityLoaded = false, communityBlueprint = "";
function clearCommunity() {
  communityRequest++; communityMatchTicket++;
  communityAccess=null; communityChecking=false; communityItems=[]; communityMatch=null;
  communityLoading=false; communityError=false; communityCursor=null; communityLoaded=false; communityBlueprint="";
}
async function checkCommunity() {
  const epoch=state.epoch; communityChecking=true;
  try { const result=await api("/community/access"); if(epoch===state.epoch) communityAccess=result; }
  catch { if(epoch===state.epoch) communityAccess={enabled:false,contextual:false,moderator:false}; }
  finally { if(epoch===state.epoch) {
    communityChecking=false;
    if(state.view==="community")render();
    else if(communityAccess?.enabled && state.plan && !state.sample && !state.locked && !currentCardChanged() && ["practice","today","home"].includes(state.view) && !$("community-plan-tools")) $("main").append(communityPlanTools());
  } }
}
async function loadCommunity(mode="browse", append=false) {
  const epoch=state.epoch, ticket=++communityRequest;
  state.view="community"; communityLoaded=true; communityMode=mode;communityLoading=true;communityError=false;
  // Never retain source quotes while requesting a new authoritative projection.
  if(!append) communityItems=[];
  render();
  try {
    const path=mode==="mine"?"/me/community/contributions":mode==="moderation"?"/moderation/community/tips":"/community/tips";
    const query=new URLSearchParams();if(communityBlueprint&&["browse","saved"].includes(mode))query.set("blueprint_id",communityBlueprint);if(mode==="saved")query.set("saved","true");if(append&&communityCursor)query.set("before",communityCursor);
    const result=await api(path+(query.size?"?"+query:""));
    if(epoch!==state.epoch||ticket!==communityRequest)return;
    communityItems=append?[...communityItems,...result.items]:result.items;communityCursor=result.next_cursor;
  } catch {if(epoch===state.epoch&&ticket===communityRequest){communityItems=[];communityError=true;}}
  finally {if(epoch===state.epoch&&ticket===communityRequest){communityLoading=false;render();}}
}
function communityTipCard(tip, mine=false) {
  const card=panel(null);card.classList.add("community-tip");
  card.append(node("p",tip.provenance||"One member’s experience","eyebrow"),node("blockquote",tip.text,"preserve"),node("p","Shared as “"+tip.alias+"”","meta"));
  if(mine) {
    if(tip.moderation_reason)card.append(node("p","Moderator: "+tip.moderation_reason,"meta"));
    card.append(badge(tip.status.replaceAll("_"," ")),row(button("Edit contribution",()=>editCommunityTip(tip)),button("Withdraw contribution",()=>withdrawCommunityTip(tip))));
  } else if(communityMode==="moderation") {
    card.append(badge(tip.status),node("p",tip.reported?"Reported: review for privacy, harassment, promotion or unsafe directives.":"Review submitted words and attribution. Private reviews are not included."));
    for(const [decision,label] of [["approve","Approve revision"],["request_changes","Request author changes"],["reject","Reject revision"],["hide","Hide revision"]])card.append(button(label,()=>moderateCommunityTip(tip,decision,label)));
  } else {
    card.append(row(button("Open source",()=>run(async()=>{const epoch=state.epoch;const latest=await api("/community/tips/"+tip.id);if(epoch!==state.epoch)return;showEditor({title:"One member’s experience",description:latest.text+" — "+latest.alias,fields:[],choices:[{label:"Close source",action:()=>closeEditor()}]});})),
      button(communityMode==="saved"?"Remove saved tip":"Save privately",()=>run(async()=>{await api("/community/tips/"+tip.id+"/save",communityMode==="saved"?"DELETE":"POST");notice("Your private saved list was updated.");await loadCommunity(communityMode);})),
      button("Try this",()=>adoptCommunityTip(tip),{disabled:!editable()}),
      button("Doesn’t fit",()=>run(async()=>{await api("/community/tips/"+tip.id+"/dismiss","POST");await loadCommunity(communityMode);notice("Dismissed. This tip will not be suggested to you.");})),button("Report tip",()=>reportCommunityTip(tip))));
    if(!editable()) card.append(node("p","Open your own editable HALO to adapt this into a plan action.","meta"));
  }
  return card;
}
function communityScreen() {
  const el=stack(node("p","COMMUNITY · BETA","eyebrow"),node("h1","Community"),panel("A closed, moderated member collection",node("p","Tips are individual experiences, not verified results.","secondary")));
  if(!state.owner) {el.append(node("p","Community is not enabled in this preview. Connect your account to check closed beta access."),button("Connect to Community",()=>connect(),{primary:true}));return el;}
  const tools = row();
  if (state.policy?.insights?.navigation) tools.append(button("Insights · Beta", () => { void openInsights(); }));
  if (state.policy?.teams_enabled) tools.append(button("Teams", () => { void openTeams(); }));
  if (tools.childElementCount) el.append(tools);
  if (state.policy?.community_blueprints) el.append(sharedBlueprintsSection());
  if(communityChecking||communityAccess===null) {el.append(node("p","Checking pilot access…", "meta"));return el;}
  if(communityAccess.enabled && !communityLoaded && !communityLoading) queueMicrotask(()=>loadCommunity());
  const controls=row(button("My contributions",()=>loadCommunity("mine")),button("Export my Community data",()=>run(async()=>{const epoch=state.epoch;const data=await api("/me/community/export");if(epoch!==state.epoch)return;const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const a=node("a");a.href=url;a.download="halo-community-export.json";a.click();URL.revokeObjectURL(url);})),button("Withdraw learning consent",()=>run(async()=>{await api("/me/community-learning-consent","DELETE");notice("Community learning consent withdrawn. Your private outcomes and actions remain yours.");})));
  if(communityAccess.enabled) controls.prepend(button("Browse approved tips",()=>loadCommunity("browse")),button("Saved tips",()=>loadCommunity("saved")),button("Filter by Blueprint",filterCommunityBlueprint));
  if(communityAccess.moderator) controls.append(button("Moderation queue",()=>loadCommunity("moderation")));
  el.append(controls);
  if(!communityAccess.enabled && !["mine","moderation"].includes(communityMode))el.append(node("p","Community is not enabled for this account. Your HALOs and evidence stay private."));
  else if(communityLoading)el.append(node("p","Loading current tips…","meta"));
  else if(communityError)el.append(node("p","Community could not load. Your plan is available as usual."),button("Retry Community",()=>loadCommunity(communityMode)));
  else if(!communityItems.length)el.append(node("p",communityMode==="mine"?"You have not authored a contribution. Sharing after a seven-day review is optional.":"No approved tips to show yet."),button("Explore official Blueprint guidance",()=>{state.view="library";render();}));
  else for(const item of communityItems)el.append(communityTipCard(item,communityMode==="mine"));
  if(communityCursor&&!communityLoading)el.append(button("More contributions",()=>loadCommunity(communityMode,true)));
  if(state.plan&&!state.sample&&communityAccess.enabled)el.append(communityPlanTools());
  el.append(button("Back to My HALO",showHome));return el;
}
function filterCommunityBlueprint() {run(async()=>{
  const result=await api("/ui/official-blueprints.json","GET",undefined,{},null);
  showEditor({title:"Filter Community by Blueprint",description:"Only approved tips directly aligned with the Blueprint practice appear. No result is a normal outcome.",fields:[{name:"blueprint",label:"Blueprint",type:"select",value:communityBlueprint,options:[["","All approved tips"],...result.blueprints.map(b=>[b.id,b.title])]}],save:"Apply filter",async submit(v){communityBlueprint=v.blueprint;closeEditor();await loadCommunity("browse");}});
});}
function completedCommunityCycle() {
  const cycles=[...(state.plan?.cycle_history||[]),...(state.plan?.cycle_execution?[state.plan.cycle_execution]:[])];
  return [...cycles].reverse().find(c=>c.closure && new Set(c.daily_logs.map(d=>d.day_offset)).size===7);
}
function communityPlanTools() {
  const el=panel("Community · optional"); el.id="community-plan-tools";
  const cycle=completedCommunityCycle();
  if(cycle)el.append(button("Share what helped",()=>shareCommunityTip(cycle)),button("Review an idea I tried",reviewCommunityAdoptions));
  if(communityAccess.contextual)el.append(button("Find a tip for this plan",()=>requestCommunityMatch("cycle")),button("A tip for this Blueprint",()=>requestCommunityMatch("blueprint")));
  if(communityMatch && communityMatch.plan===state.plan?.id && communityMatch.revision===state.plan?.revision) {
    const result=communityMatch.result;
    if(result.state==="matched") {const details=node("details");details.addEventListener("toggle",()=>{if(details.open&&!details.dataset.shown){details.dataset.shown="1";void api("/community/matches/"+result.match_id+"/feedback","POST",{event:"shown"}).catch(()=>{});}});details.append(node("summary","A tip for this practice — one member’s experience"),node("p",result.tip.text,"preserve"),node("p","Shared as “"+result.tip.alias+"”"),node("p","Why this fits: "+result.reason),row(button("This fits",()=>run(async()=>{await api("/community/matches/"+result.match_id+"/feedback","POST",{event:"fits"});notice("Your private fit feedback is saved.");})),button("Try this idea",()=>adoptCommunityTip(result.tip,result.match_id)),button("Save this idea",()=>run(async()=>{await api("/community/tips/"+result.tip.id+"/save","POST");notice("Tip saved privately.");})),button("Doesn’t fit this plan",()=>run(async()=>{await api("/community/matches/"+result.match_id+"/feedback","POST",{event:"doesnt_fit"});await api("/community/tips/"+result.tip.id+"/dismiss","POST");communityMatch=null;render();}))));el.append(details);}
    else el.append(node("p",result.state==="clarify"?"A clearer intended action would help us match a tip. You can continue without a suggestion.":"No strong match right now. Continue with your own plan."));
  }
  el.append(node("p","Sharing, trying an idea and allowing shared learning are separate choices.","meta"));return el;
}
function shareCommunityTip(cycle) {
  const plan=state.plan, key=crypto.randomUUID(),epoch=state.epoch;
  showEditor({title:"Share what helped",description:"Write only what you choose to share with signed-in Community Beta members and use for tip matching. A human reviews it first. Your private review is not copied. Avoid identifying other people.",save:"Submit for human review",fields:[
    {name:"text",label:"What did you try, when did you try it, and what happened?",type:"textarea",required:true},
    {name:"alias",label:"Display attribution",value:"A HALO member",required:true},
    {name:"consent",label:"I approve these exact words and attribution for member display and tip matching.",type:"checkbox",required:true}],async submit(v){
    await api("/community/tips","POST",{plan_id:plan.id,cycle_id:cycle.cycle_id,text:v.text,alias:v.alias,language:"en",consent_version:"community-display-matching-v1",confirm_share:v.consent,idempotency_key:key});
    if(epoch!==state.epoch)return;closeEditor();state.view="community";await loadCommunity("mine");notice("Contribution pending human review. Your private review remains private.");}});
}
function editCommunityTip(tip) {
  const epoch=state.epoch;
  showEditor({title:"Edit your contribution",description:"Saving removes the published revision immediately. Your edited text waits for a new human review.",fields:[{name:"text",label:"Shared text",type:"textarea",value:tip.text,required:true},{name:"alias",label:"Display attribution",value:tip.alias,required:true},{name:"consent",label:"I approve this revision for member display and matching.",type:"checkbox",required:true}],async submit(v){await api("/community/tips/"+tip.id,"PATCH",{expected_revision:tip.revision,text:v.text,alias:v.alias,confirm_share:v.consent});if(epoch!==state.epoch)return;closeEditor();await loadCommunity("mine");notice("Edited contribution awaits review.");}});
}
function withdrawCommunityTip(tip) {
  showEditor({title:"Withdraw your contribution?",description:"The tip stops being served. Others keep actions they already confirmed in their own plans.",fields:[{name:"confirm",label:"Withdraw this contribution",type:"checkbox",required:true}],save:"Withdraw",async submit(){await api("/community/tips/"+tip.id,"DELETE");closeEditor();await loadCommunity("mine");notice("Contribution withdrawn.");}});
}
function moderateCommunityTip(tip,decision,label) {
  showEditor({title:label,description:"Review this exact revision and attribution. Request author changes rather than silently redacting their words.",fields:[{name:"reason",label:"Moderation reason (visible to the author)",type:"textarea",required:true}],save:label,async submit(v){await api("/moderation/community/tips/"+tip.id+"/decision","POST",{expected_revision:tip.revision,decision,reason:v.reason});closeEditor();await loadCommunity("moderation");notice("Moderation decision recorded.");}});
}
function reportCommunityTip(tip) {
  showEditor({title:"Report tip",description:"Privacy, harassment and unsafe-content reports hide the tip pending human review.",fields:[{name:"category",label:"Reason",type:"select",options:[["privacy","Privacy"],["unsafe","Unsafe directive"],["harassment","Harassment"],["promotion","Promotion"],["other","Other"]]}],save:"Send report",async submit(v){await api("/community/tips/"+tip.id+"/report","POST",{category:v.category});closeEditor();await loadCommunity(communityMode);notice("Report saved for moderation.");}});
}
function officialCommunityTip(blueprint) {run(async()=>{
  const epoch=state.epoch; const result=await api("/community/matches","POST",{surface:"blueprint",blueprint_id:blueprint.id});
  if(epoch!==state.epoch||state.previewBlueprint?.id!==blueprint.id)return;
  if(result.state!=="matched"){notice("No strong tip match for this Blueprint yet. You can still choose this Blueprint.");return;}
  showEditor({title:"A tip for this Blueprint",description:"One member’s experience — "+result.tip.alias+". “"+result.tip.text+"” Why this fits: "+result.reason,fields:[],choices:[{label:"Save this tip privately",action:()=>run(async()=>{await api("/community/tips/"+result.tip.id+"/save","POST");closeEditor();notice("Saved privately. Select the Blueprint to create your own HALO.");})},{label:"Close tip",action:()=>closeEditor()}]});
});}
function requestCommunityMatch(surface) {
  const plan=state.plan,epoch=state.epoch,ticket=++communityMatchTicket;
  showEditor({title:"A tip for your practice",description:"Optional. Use only a cue, obstacle or constraint you want considered for this HALO. You can cancel and continue without a tip.",fields:[{name:"context",label:"When is this hardest for you?",type:"text"}],save:"Find a relevant tip",async submit(v){
    const result=await api("/community/matches","POST",{surface,plan_id:plan.id,expected_revision:plan.revision,context:v.context});
    if(epoch!==state.epoch||ticket!==communityMatchTicket||state.plan?.id!==plan.id||state.plan.revision!==plan.revision)return;
    communityMatch={plan:plan.id,revision:plan.revision,result};closeEditor();render();notice(result.state==="matched"?"A source tip is ready to explore. Your plan has not changed.":"Continue with your plan; no strong suggestion is required.");}});
}
function adoptCommunityTip(tip,matchId=null) {
  if(!editable())return;
  const plan=state.plan,epoch=state.epoch,key=crypto.randomUUID();
  const conditions=plan.wembt.conditions.filter(c=>c.review_state!=="retired");
  showEditor({title:"Try this in your HALO",description:"Plan: "+plan.identity_card.statement+". Edit the action for your situation, then confirm. Your Identity Card, Milestones and existing actions stay yours.",save:"Confirm and add action",fields:[
    {name:"description",label:"Your adapted action",type:"textarea",value:tip.text,required:true},
    {name:"done_criterion",label:"What would count as done?",type:"textarea",required:true},
    {name:"condition",label:"Supporting Milestone",type:"select",value:conditions[0]?.id||"",options:conditions.map(c=>[c.id,c.title]),required:true},
    {name:"day",label:"Plan day",type:"number",value:1,min:1,max:plan.horizon_days,required:true},
    {name:"minutes",label:"Estimated minutes",type:"number",value:5,min:1,max:1440,required:true},
    {name:"confirm",label:"Add this edited action to this HALO. This does not mark it complete.",type:"checkbox",required:true}],async submit(v){
    const result=await api("/community/tips/"+tip.id+"/adopt","POST",{tip_revision:tip.revision,plan_id:plan.id,expected_revision:plan.revision,description:v.description,done_criterion:v.done_criterion,condition_ids:[v.condition],day_offset:Number(v.day),duration_minutes:Number(v.minutes),confirm_adoption:v.confirm,idempotency_key:key,match_id:matchId});
    if(epoch!==state.epoch)return;communityMatch=null;closeEditor();owned(result.plan,plan.id);await refreshAfterSave(result.plan,state.initiative?.id,"practice");notice("Your adapted action was added with source provenance. No work was marked complete.");}});
}
function reviewCommunityAdoptions() {run(async()=>{
  const plan=state.plan,cycle=completedCommunityCycle(),epoch=state.epoch;if(!cycle)return;
  const result=await api("/community/adoptions?plan_id="+encodeURIComponent(plan.id));if(epoch!==state.epoch||state.plan?.id!==plan.id)return;
  showEditor({title:"Ideas you chose to try",description:"Outcomes stay private unless you separately opt into shared learning. Skipping records no answer.",fields:[],choices:result.items.length?result.items.map(a=>({label:"Review: "+(plan.blueprint.actions.find(x=>x.id===a.action_id)?.description||"Adopted action"),action:()=>reviewCommunityOutcome(a,cycle)})):[{label:"No adopted tips — close",action:()=>closeEditor()}]});
});}
function reviewCommunityOutcome(adoption,cycle) {
  showEditor({title:"Did you try this idea?",description:"Your answer is private. Trying an idea does not complete a Milestone, and adapting it never publishes your adaptation.",fields:[
    {name:"attempted",label:"Did you try it?",type:"select",required:true,options:[["","Choose or cancel to skip"],["as_written","As written"],["adapted","Adapted it"],["not_tried","Didn't try"]]},
    {name:"helpfulness",label:"If tried, did it help you act on your Identity Card?",type:"select",options:[["","No answer"],["yes","Yes"],["partly","Partly"],["no","No"]]},
    {name:"learning",label:"Separately, allow this response to help improve future Community recommendations (community-learning-v1).",type:"checkbox"}],save:"Save private response",async submit(v){
    if(v.attempted==="not_tried"&&v.helpfulness)throw {status:422,code:"invalid_community_request"};
    await api("/community/adoptions/"+adoption.id+"/outcome","POST",{cycle_id:cycle.cycle_id,attempted:v.attempted,helpfulness:v.helpfulness||null,learning_consent:v.learning,learning_version:v.learning?"community-learning-v1":null});closeEditor();notice("Your private response is saved. No new contribution was published.");}});
}

function clearTeams() { state.teamData = null; state.teamList = null; }
async function loadTeams(id = null) {
  const result = await api(id ? "/teams/" + id : "/teams");
  if (state.view !== "teams") return;
  state.teamData = id ? result : null;
  if (!id) state.teamList = result.teams;
  render();
}
async function openTeams(id = null) {
  if (!state.policy?.teams_enabled || !state.owner || state.locked || state.busy) return;
  state.view = "teams";
  clearTeams(); render();
  await run(() => loadTeams(id), {readRetry: () => loadTeams(id)});
}
function teamForm(title, path, fields, save, description = "") {
  showEditor({title, fields, save, description, async submit(values) {
    const result = await api(path, "POST", values);
    closeEditor(); await loadTeams(result.team_id);
  }});
}
function teamDetailsForm(team = null) {
  teamForm(team ? "Edit Team" : "Create a Team", team ? "/teams/" + team.team_id + "/actions/edit" : "/teams", [
    {name:"shared_goal", label:"Shared goal", required:true, value:team?.shared_goal},
    {name:"description", label:"Description", type:"textarea", value:team?.description},
    {name:"participation_rules", label:"Participation rules", type:"textarea", value:team?.participation_rules},
    ...(!team ? [{name:"alias", label:"Your display name in this Team", required:true}] : [])
  ], team ? "Save changes" : "Create Team");
}
function teamChange(label, action, payload, description = "") {
  const id = state.teamData.team.team_id;
  return button(label, () => {
    const submit = async () => {
      await api("/teams/" + id + "/actions/" + action, "POST", payload);
      closeEditor(); await loadTeams(["leave","archive"].includes(action) ? null : id);
    };
    if (!description) return run(submit);
    showEditor({title:label + "?", description, save:label,
      fields:[{name:"confirm", type:"checkbox", label:"I confirm.", required:true}], submit});
  });
}
function teamsScreen() {
  const el = stack(node("h1", "Teams"));
  if (!state.owner || !state.policy?.teams_enabled) {
    el.append(node("p", "Teams is unavailable.")); return el;
  }
  const detail = state.teamData;
  if (!detail) {
    el.append(row(button("Create Team", () => teamDetailsForm(), {primary:true}),
      button("Join with a code", () => teamForm("Join a Team", "/teams/join", [
        {name:"code", label:"Invite code", required:true},
        {name:"alias", label:"Your display name in this Team", required:true}
      ], "Join Team", "Paste the one-time code from a Team organizer and choose the name teammates will see. Your plan and evidence stay private."))));
    if (!state.teamList) el.append(button("Load Teams", () => { void openTeams(); }));
    else if (!state.teamList.length) el.append(node("p", "You haven't joined a Team yet.", "secondary"));
    else for (const listed of state.teamList) el.append(panel(listed.shared_goal,
      button("Open Team", () => { void openTeams(listed.team_id); })));
    return el;
  }
  const {team,membership,contributions,insight,members,reports,blocked} = detail;
  const action = "/teams/" + team.team_id + "/actions/";
  const moderator = membership.role === "owner" || membership.role === "moderator";
  el.prepend(button("All Teams", () => { void openTeams(); }));
  el.querySelector("h1").textContent = team.shared_goal;
  el.append(badge("Invite only"));
  if (team.description) el.append(node("p", team.description));
  if (team.participation_rules) el.append(panel("Participation rules", node("p", team.participation_rules)));
  const linked = state.active.find(h => h.initiative_id === membership.linked_halo_id);
  const personal = panel("Your private HALO", node("p", linked ? linked.identity_statement || linked.intention
    : "Link an active HALO or create your own. Your plan, schedule, and evidence are only visible to you.", "secondary"));
  if (linked && membership.linked_plan_id) personal.append(row(
    button("Open my HALO", () => run(() => openPlan(membership.linked_plan_id, linked.initiative_id, "home")), {primary:true}),
    teamChange("Unlink", "link", {halo_id:null})));
  if (state.active.length && (!linked || state.active.length > 1)) personal.append(
    button(linked ? "Change linked HALO" : "Link active HALO", () => teamForm("Link your private HALO", action+"link", [
      {name:"halo_id", label:"Active HALO", type:"select", required:true, value:linked?.initiative_id || state.active[0].initiative_id,
        options:state.active.map(h => [h.initiative_id,h.identity_statement || h.intention])}
    ], "Link HALO", "Only you can see which HALO is linked.")));
  if (!linked) personal.append(button("Create a personal HALO", showCreate));
  el.append(personal);
  const feed = panel("Team posts", button("Share a post", () => teamForm("Share with this Team", action+"post", [
    {name:"contribution_type", label:"Post type", type:"select", value:"question", options:[
      ["question","Question"],["reflection","Reflection"],...(moderator ? [["prompt","Team prompt"]] : [])]},
    {name:"content", label:"Your post", type:"textarea", required:true},
    {name:"confirm_share", label:"I choose to share this text with Team members.", type:"checkbox", required:true}
  ], "Share post", "Share only what you want other members to read. Avoid personal financial details or private evidence."), {primary:true}));
  if (!contributions.length) feed.append(node("p", "No posts yet.", "secondary"));
  for (const post of contributions) {
    const target = {contribution_id:post.id};
    feed.append(stack(node("h3", post.alias + " · " + post.contribution_type), node("p",post.content),
      post.mine ? teamChange("Withdraw my post","withdraw",target,"This removes your text from the Team.")
      : row(button("Report post", () => teamForm("Report for moderator review", action+"report", [
          {name:"reason",label:"Reason",type:"select",value:"privacy",options:[["privacy","Privacy"],["abuse","Abuse"],["spam","Spam"],["other","Other"]]},
          {name:"contribution_id",label:"",type:"hidden",value:post.id}
        ], "Report post")),
        teamChange("Hide posts from " + post.alias,"block",{member_id:post.member_id}),
        ...(moderator ? [teamChange("Hide for everyone","hide",target,"Team members will no longer see this post.")] : []))));
  }
  if (blocked.length) {
    const hidden = node("details"); hidden.append(node("summary","Hidden members"));
    for (const person of blocked) hidden.append(teamChange("Show posts from " + person.alias,"unblock",{member_id:person.member_id}));
    feed.append(hidden);
  }
  el.append(feed);
  const guidance = panel("Team insights");
  if (insight) guidance.append(node("p",insight.recommendation),node("p",
    insight.eligible_sample_size + " opted-in members · Descriptive only","meta"),node("p",insight.methodology),node("p",insight.limitations,"secondary"));
  else guidance.append(node("p","No approved insights are available.","secondary"));
  const optedIn = membership.sharing_preferences.insight_poll;
  const pollDetails = "Only your yes or no answer is used. No private plans, posts or evidence are included. Results need at least 10 opted-in members and moderator approval.";
  const poll = node("details"); poll.append(node("summary", optedIn ? "Manage my poll participation" : "Optional Team poll"),
    node("p", "Did a teammate's post help you choose an action?"), node("p",pollDetails,"secondary"),
    row(teamChange("Share yes","signal",{helpful:true,confirm_aggregate:true}),
        teamChange("Share no","signal",{helpful:false,confirm_aggregate:true}),
        ...(optedIn ? [teamChange("Withdraw answer","signal",{helpful:null})] : [])));
  guidance.append(poll); el.append(guidance);
  if (moderator) {
    const settings = node("details"); settings.append(node("summary","Manage Team"),
      row(button("Edit goal and rules", () => teamDetailsForm(team)), button("Generate invite", () => run(async () => {
        const result = await api(action+"invite","POST",{});
        showEditor({title:"Invite one person", description:"Send this code privately to one person. After signing in, they open Teams, choose Join with a code, and paste it. It expires after seven days or one use.",
          fields:[{name:"invite",label:"Invite code",value:result.code}],choices:[{label:"Done",action:() => closeEditor()}]});
      })), ...(!detail.insight_reviewed ? [teamChange("Approve poll insight","approve_insight",{confirm:true},
        "A descriptive recommendation is published only after at least 10 members opt in. No individual answers are shown.")] : [])));
    for (const report of reports) {
      const target = {contribution_id:report.contribution_id};
      settings.append(stack(node("p",report.alias + " · " + report.reason),node("p",report.content),
        row(teamChange("Hide reported post","hide",target),teamChange("Resolve report","resolve",target))));
    }
    for (const person of members) {
      if (person.role === "owner" || (membership.role !== "owner" && person.role !== "member")) continue;
      const target = {member_id:person.member_id};
      settings.append(stack(node("p",person.alias + " · " + (person.status === "banned" ? "banned" : person.role)),
        person.status === "banned" ? teamChange("Lift ban","unban",target,"They will need a new invite to rejoin.") :
          row(teamChange("Remove member","remove",target,"Their personal HALO will not change."),
            teamChange("Ban member","ban",target,"They won't be able to rejoin while banned."),
            ...(membership.role === "owner" ? [person.role === "member"
              ? teamChange("Make moderator","promote",target,"They will be able to review Team posts and reports.")
              : teamChange("Remove moderator role","demote",target,"They will remain a Team member.")] : []))));
    }
    el.append(settings);
  }
  const exit = node("details"); exit.append(node("summary", "Membership options"), membership.role === "owner"
    ? teamChange("Archive Team","archive",{confirm:true},"This closes the Team to everyone. Members keep their own HALOs.")
    : teamChange("Leave Team","leave",{confirm:true},"Your posts and poll answer will be withdrawn. Your personal HALO stays yours."));
  el.append(exit);
  return el;
}
function quickStartHelp(){
  const help=node("details",null,"quick-start-help");help.append(node("summary","ⓘ How to use HALO"));
  for(const [title,copy] of [["1 · Write your card","Choose something important. Tap either side to edit; Save my card keeps your exact words."],["2 · Take one small action","Use the optional 60-second timer to begin. Your plan builds in the background."],["3 · Check in each day","Open My HALO and answer the Four Rules. Report what happened, including when you did not practice."],["4 · Learn after seven days","Review My Progress, refine your card, and continue if you wish. Your Blueprint, Timeline and Milestones are in My Plan."]])help.append(node("strong",title),node("p",copy,"secondary"));
  return help;
}
function guestPracticeScreen() {
  const section=stack();section.classList.add("halo-guest-entry");
  const preview=$("halo-public-preview");
  if(preview)section.append(preview.content.cloneNode(true));
  section.append(button("Continue",()=>connect(true,true),{primary:true,disabled:!auth.available,cls:"practice-registration-button"}));
  return section;
}

function render() {
  disposePractice(); disposePractice = () => {};
  const showingPractice = state.view === "practice" || (menu1607 && state.view === "today");
  if (!showingPractice || state.locked) state.moduleDetail = null;
  renderHeader(); const main = $("main"); main.replaceChildren();
  if (state.locked && state.connecting) {const loading=stack(node("span","◌","loading-orbit"),node("h1","Opening your HALO"),node("p",acceptancePending()?"Finishing your invitation. Your card stays private.":"Restoring your saved card and daily check-in.","secondary"));loading.classList.add("halo-loading");loading.setAttribute("role","status");main.append(loading);}
  else if (state.locked) main.append(stack(node("h1", "Reconnect to continue"), node("p", "Your saved work is safe. Reconnect to see it.", "secondary")));
  else if (hostedStreamlined && !state.owner && (showingPractice || ["create","home"].includes(state.view))) main.append(guestPracticeScreen());
  else if (state.view === "invitations") main.append(invitationsScreen());
  else if (state.view === "interpretation" && state.interpretationProposal) main.append(interpretationScreen());
  else if (state.view === "create") main.append(createScreen());
  else if (showingPractice) main.append(practiceModuleScreen());
  else if (state.view === "halos") main.append(halosScreen());
  else if (state.view === "plus") main.append(plusScreen());
  else if (state.view === "account") main.append(accountScreen());
  else if (state.view === "halo-history") main.append(haloHistoryScreen());
  else if (state.view === "identity-history" && state.plan) main.append(identityHistoryScreen());
  else if (state.view === "insights") main.append(insightsScreen());
  else if (state.view === "library") main.append(libraryScreen());
  else if (state.view === "community") main.append(communityScreen());
  else if (state.view === "teams") main.append(teamsScreen());
  else if (state.view === "repeat" && state.repeat) main.append(repeatScreen());
  else if (menu1607 && state.view === "home" && !state.plan) main.append(stack(row(node("h1", "My HALO"), button("View all", () => {state.view="halos";render();})), panel("Your Identity Card", node("p","No HALO has been created yet. Your card and seven-day practice will appear here."), button("Create your first HALO",showCreate,{primary:true}))));
  else if (state.plan) main.append(renderPlan());
  else main.append(stack(node("h1", "A small start is enough"), node("p", "Create a weekly HALO or open one from My HALO.", "secondary"), button("Create my HALO", showCreate, { primary: true })));
  if (!state.locked && backgroundBuild?.status === "ready" && backgroundBuild.owner === state.owner && state.plan?.id !== backgroundBuild.result.id)
    main.prepend(panel("Your new HALO is ready",button("Open built HALO",()=>run(()=>openPlan(backgroundBuild.result.id,null,"practice")),{primary:true})));
  if (!state.locked && !showingPractice && backgroundBuild?.status === "building" && backgroundBuild.owner === state.owner) {
    const progress = node("p", "Your plan is building. You can keep exploring HALO in this tab.", "notice");
    progress.setAttribute("role", "status"); main.prepend(progress);
  }
  if(!menu1607 && state.plan && !state.locked && ["practice","today","home"].includes(state.view)) main.append(insightContext());
  if (communityAccess?.enabled && state.plan && !state.sample && !state.locked && !currentCardChanged() && ["practice","today","home"].includes(state.view)) main.append(communityPlanTools());
  if (state.owner && !state.locked && state.policy && communityAccess === null && !communityChecking) void checkCommunity();
  if(state.owner && !state.locked && invitationState.enabled===null && !invitationState.checking)void checkInvitations();
  const friends=document.getElementById("top-friends");
   if(friends){friends.hidden=!(state.owner && !state.locked && invitationState.enabled===true);friends.lastElementChild.replaceChildren();}
   if(friends && !friends.hidden) {
    const count=invitationState.items.filter(item=>item.state==="pending").length;
    if(invitationModes)friends.lastElementChild.append(button("Invite friends",shareIndependentInvitation,{primary:true}),button("Practice together"+(count?" · "+count+" pending":""),()=>run(openInvitations)));
    else friends.lastElementChild.append(button("1·60·7 Invitations"+(count?" · "+count+" pending":""),()=>run(openInvitations),{cls:"invitation-entry"}));
  }
  pollInvitation();
  busy(state.busy, !$("building").hidden);
  const nextMetricView = `${state.owner && !state.locked && !state.sample ? state.policy?.entitlement || "free" : "public"}:${state.view}`;
  if (metricView !== nextMetricView) { metricView = nextMetricView; metric("halo_preview_active", {feature:state.view}); }
  if(state.focusSavedCheckin===state.plan?.id && state.view==="home" && !state.locked && !fourRulesState.loading)requestAnimationFrame(()=>{
    if(state.focusSavedCheckin!==state.plan?.id || state.view!=="home" || state.locked)return;
    const form=document.querySelector(".four-rules-checkin");
    if(form){state.focusSavedCheckin=null;form.tabIndex=-1;form.focus({preventScroll:true});form.scrollIntoView({block:"start"});}
  });
  calendarKey = state.plan ? `${practiceDay()}:${!!canStart()}` : "";
  if(state.plan?.planning && state.policy?.tracking_first_enabled && !state.locked)setTimeout(()=>{void resumeTrackingPlanning();void refreshPlanningFreshness();},0);
}

function showHome() {
  if (menu1607) state.myHaloDetail = null;
  if (nativeHost) history.pushState({}, "", previewUrl(nativePaths.today + (state.plan && state.owner && !state.locked && !state.sample ? "?halo=" + encodeURIComponent(state.plan.id) : "")));
  if (state.plan && !state.locked) { state.view = "home"; notice(""); render(); $("main").focus(); }
  else if (state.owner && !state.locked && state.items.length) run(async () => {
    const item = state.active[0] || state.items[0]; await openPlan(item.id, item.initiative_id, "home"); render();
  });
  else if (menu1607 && !state.owner && hostedStreamlined) { state.view = "practice"; render(); }
  else if (menu1607 && !state.owner) loadExample("home");
  else if (menu1607) {state.view="home";render();}
  else showCreate();
}
$("home").addEventListener("click", showHome);
$("identity-home").addEventListener("click", showHome);
$("connect").addEventListener("click", () => connect());
$("retry").addEventListener("click", () => retry && run(retry, { readRetry: retry }));
$("sign-out").addEventListener("click", async () => {
  clearPrivate(); state.localSignedOut = true; render(); notice("Signed out. Private content was cleared from this screen.");
  try { await auth.signOut(); } catch { notice("Private content was cleared here. Account sign-out could not be confirmed; close this tab or reconnect to try again."); }
});
$("cancel-building").addEventListener("click", () => { abort(); busy(false); render(); notice("Stopped waiting. The original request may still finish. Submit the same entry to recover it without a second generation request."); });
for (const control of document.querySelectorAll("[data-view]")) control.addEventListener("click", () => {
  if (streamlined && control.dataset.view === "today") practiceStage = "week";
  if (control.dataset.view === "community") communityBlueprints = {};
  state.view = control.dataset.view; notice(""); render(); $("main").focus();
  if (nativeHost && nativePaths[state.view]) history.pushState({}, "", state.view === "today" ? practiceUrl() : previewUrl(nativePaths[state.view]));
  if (["halos", "account"].includes(state.view) && state.owner && !state.locked) run(async () => { await lists(); render(); }, { readRetry: reloadCurrent });
});
window.addEventListener("popstate", () => {
  if (!nativeHost) return;
  const blueprint = requestedBlueprint();
  if (blueprint) { run(() => restoreBlueprintDraft(blueprint)); return; }
  const id = requestedPlan();
  if (id && state.owner && !state.locked && !state.busy && state.plan?.id !== id) {
    const item = [...state.items,...state.active].find((h) => h.id === id);
    run(() => openPlan(id, item?.initiative_id));
  } else { state.view = routeView(); render(); }
});
$("edit-cancel").addEventListener("click", cancelEditor);
$("editor").addEventListener("cancel", (event) => { if (state.busy) event.preventDefault(); else cancelEditor(); });
$("edit-reload").addEventListener("click", () => { closeEditor(); run(reloadCurrent, { readRetry: reloadCurrent }); });
$("edit-form").noValidate = true;
$("edit-form").addEventListener("submit", (event) => {
  event.preventDefault(); if (!state.editor) return;
  if (state.editor.choices) return;
  const values = formValues();
  for (const field of state.editor.fields) {
    const input = $("field-" + field.name);
    input.removeAttribute("aria-invalid");
    input.removeAttribute("aria-describedby");
  }
  const invalid = state.editor.fields.find((field) => {
    const input = $("field-" + field.name);
    return !input.validity.valid || (field.required && field.type !== "checkbox" && !String(values[field.name]).trim());
  });
  if (invalid) {
    const input = $("field-" + invalid.name);
    $("edit-error").textContent = invalid.name === "practice"
      ? "Choose whether you practiced: I practiced or I did not practice. Your written report is still here."
      : input.validity.rangeOverflow || input.validity.rangeUnderflow || input.validity.badInput
        ? `${invalid.label}: ${input.validationMessage}`
        : `Please ${invalid.type === "checkbox" ? "confirm" : "complete"}: ${invalid.label}`;
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", "edit-error");
    input.focus();
    input.scrollIntoView({block:"nearest"});
    return;
  }
  $("edit-error").textContent = "";
  const spec = state.editor; spec.values = values; run(() => spec.submit(values));
});
window.addEventListener("beforeunload", (event) => {
  const guestSaved = !state.owner && readGuestCard()?.statement === state.entry;
  if (((state.entry.trim() && !guestSaved) || state.receipt || state.editor || state.identityDraft || state.interpretationProposal || backgroundBuild?.status === "building") && !state.localSignedOut) { event.preventDefault(); event.returnValue = ""; }
});
if (auth.available && auth.subscribe) auth.subscribe((signedIn) => {
  if (signedIn === false && state.owner && !state.localSignedOut) lock();
  else if (signedIn === true) void sessionChanged();
});
window.addEventListener("pagehide", () => { if (state.owner) lock({silent:true}); });
window.addEventListener("pageshow", (event) => { if (event.persisted && state.owner && !state.localSignedOut) connect(false); });
captureInvitation();
if(invitationPending() || acceptancePending())state.view="invitations";
const initialBlueprint = requestedBlueprint();
if (!initialBlueprint && !requestedPlan() && menu1607 && routeView() === "today") state.entry = readGuestCard()?.statement || "";
render();
if (initialBlueprint && hostedStreamlined && auth.available && auth.autoConnect) {
  void connect(false).then(() => {
    if (state.owner && !state.locked) return run(() => restoreBlueprintDraft(initialBlueprint));
  });
} else if (initialBlueprint) void run(() => restoreBlueprintDraft(initialBlueprint)).then(() => {
  if (auth.available && auth.autoConnect) return connect(false);
});
else if (auth.available && auth.autoConnect) {
  void connect(false).then(()=>{if(acceptancePending() && !state.owner && !state.connecting)return connect(true,true);});
}
if(invitationPending() || acceptancePending())void api("/invitations/entry-status","GET",undefined,{},null).then(result=>{invitationSimple=result.simple===true;render();}).catch(()=>{});
setInterval(() => {
  if (!state.plan || state.locked || state.busy || state.editor || !["today", "review", "home"].includes(state.view)) return;
  if (`${practiceDay()}:${!!canStart()}` !== calendarKey) render();
}, 30000);

document.addEventListener("invalid",event=>{
 const input=event.target;if(!input.closest("form") || input.closest("#halo-signin-dialog"))return;
 input.setAttribute("aria-invalid","true");
 const label=input.labels?.[0]?.textContent?.trim() || input.getAttribute("aria-label") || "This field";
 const text=input.validity.valueMissing ? label+" is required." : input.validity.typeMismatch ? "Enter a valid "+(input.type==="email"?"email address":label)+"." : input.validationMessage;
 const form=input.closest("form");let message=form.querySelector(".form-validation-message");
 if(!message){message=node("p",null,"form-validation-message");message.setAttribute("role","alert");form.prepend(message);}message.textContent=text;
},true);
document.addEventListener("input",event=>{const input=event.target;if(input.validity?.valid)input.removeAttribute("aria-invalid");});
