// The public HALO 1607 card/proof/week interaction, adapted for the MVP's explicit saves.
// No network, storage, evidence or completion writes originate in this component.
const newIdentityQuestion = "What is one small action I can take for this identity?";
export const cardIdentityChanged = model => Boolean(model?.hasIdentitySource &&
  !model.editingWording && model.statement.trim() !== model.sourceStatement?.trim());
export function mountPractice1607(model, actions) {
  const root = document.createElement("section"); root.className = "practice-module";
  root.dataset.building = String(!!model.building);
  root.innerHTML = `<div class="practice-period">
    <div class="practice-duration" role="group" aria-label="New HALO duration"></div>
    <p class="practice-duration-message" role="status"></p></div>
    <div class="halo-test"><div class="test-brand"><img class="practice-wordmark" alt="HALO" width="112" height="30"><span>1 · 60 · 7</span></div>
    <div class="card-stage"><div class="index-card">
      <section class="card-face card-front"><span class="card-label">The Card — Side One</span>
      <label class="card-prompt" for="practice-identity">What Already Happened?</label>
      <textarea id="practice-identity" class="card-input" rows="3" placeholder="a person who keeps promises"></textarea>
      <div class="card-footer"><span>Present tense</span><span>Decide it</span></div></section>
      <section class="card-face card-back"><span class="card-label">The Card — Side Two</span>
      <label class="card-question" for="practice-proof">What would the person I’ve decided to be do right now?</label>
      <textarea id="practice-proof" class="card-input" rows="3" placeholder="One tiny action I can do now"></textarea>
      <div class="card-footer"><span>One small action</span><span>Do it now</span></div></section>
    </div></div><div class="practice-card-actions"><div class="practice-identity-next"></div></div>
    <div class="test-panel"><p class="panel-label"></p><h2 class="practice-heading"></h2><p class="practice-description"></p>
      <p class="practice-clock" role="timer" aria-label="Seconds remaining"></p><div class="panel-actions"></div>
      <p class="practice-message" role="status" aria-live="polite"></p></div>
    <p class="practice-build-status" role="status" aria-live="polite"></p>
    <details class="practice-review"><summary>Review my plan</summary><div class="practice-details" aria-label="HALO details"></div></details>
    <details class="practice-history" hidden><summary>Practice history</summary></details>
    <details class="practice-settings"><summary>Plan settings</summary></details></div>`;
  const $ = selector => root.querySelector(selector);
  const button = (text, fn, disabled = false) => { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.disabled = disabled; b.dataset.baseDisabled = String(disabled); b.addEventListener("click", fn); return b; };
  const input = $("#practice-identity"), proof = $("#practice-proof"), card = $(".index-card");
  const moduleURL = new URL(import.meta.url);
  $(".practice-wordmark").src = new URL(moduleURL.pathname === "/ui/practice1607.js" ?
    "./halo-wordmark.png" : "/halo-wordmark.png", moduleURL).href;
  input.value = model.statement; proof.value = model.proof;
  const cardQuestion = $(".card-question"), defaultQuestion = cardQuestion.textContent;
  input.maxLength = 4000; proof.maxLength = 4000;
  input.disabled = model.readOnly || model.building; proof.disabled = model.readOnly;
  input.dataset.baseDisabled = String(!!(model.readOnly || model.building)); proof.dataset.baseDisabled = String(!!model.readOnly);
  function changeStatement(value) {
    model.statement = value;
    const different = cardIdentityChanged(model);
    if (different && model.previousProof === undefined) {
      model.previousProof = model.proof;
      model.proof = proof.value = "";
    } else if (!different && model.previousProof !== undefined) {
      model.proof = proof.value = model.previousProof;
      model.previousProof = undefined;
    }
    actions.statement(value, different);
    update();
  }
  input.addEventListener("input", () => {
    model.editingWording = false;
    if (haloWording) haloWording.value = input.value;
    changeStatement(input.value);
  });
  proof.addEventListener("input", () => { model.proof = proof.value; update(); });
  const periodMessage = $(".practice-duration-message");
  const useDefault = button("7 days", () => {
    model.custom = false; model.duration = 7; periodMessage.textContent = ""; update();
  });
  const useCustom = button("Custom", () => {
    if (!model.canCustom) {
      periodMessage.textContent = "Custom duration is available with Plus Preview. Your 7-day setting is unchanged.";
      return;
    }
    model.custom = true; customInput.value = String(model.duration);
    periodMessage.textContent = ""; update(); customInput.focus();
  });
  $(".practice-duration").append(useDefault, useCustom);
  const custom = document.createElement("label"); custom.className = "practice-custom"; custom.textContent = "Number of days";
  const customInput = document.createElement("input"); customInput.type = "number"; customInput.min = "1"; customInput.max = "3650"; customInput.required = true; customInput.value = String(model.duration); customInput.step = "1";
  custom.append(customInput); periodMessage.before(custom);
  customInput.disabled = !!model.building; customInput.dataset.baseDisabled = String(!!model.building);
  const settings = $(".practice-settings"), review = $(".practice-review"), history = $(".practice-history");
  const testPanel = $(".test-panel"), identityNext = $(".practice-identity-next");
  settings.open = !!model.settingsOpen;
  review.open = !!model.reviewOpen;
  settings.addEventListener("toggle", () => { model.settingsOpen = settings.open; });
  review.addEventListener("toggle", () => { model.reviewOpen = review.open; });
  const original = actions.original?.trim() || "";
  let haloWording = null, wordingSave = null;
  if (original) {
    const label = document.createElement("h3"); label.textContent = "Original wording";
    const text = document.createElement("p"); text.className = "original-words"; text.textContent = actions.original;
    settings.append(label, text);
    if (model.sourceStatement?.trim() !== original) {
      const field = document.createElement("label"); field.textContent = "HALO wording";
      haloWording = document.createElement("textarea"); haloWording.rows = 3; haloWording.maxLength = 4000;
      haloWording.value = model.statement; haloWording.readOnly = model.readOnly || !actions.saveWording;
      haloWording.addEventListener("input", () => {
        model.editingWording = true;
        input.value = haloWording.value;
        changeStatement(haloWording.value);
      });
      field.append(haloWording); settings.append(field);
      if (actions.saveWording && !model.readOnly) {
        wordingSave = button("Save HALO wording", () => actions.saveWording(haloWording.value));
        settings.append(wordingSave);
      }
    }
  }
  if (actions.tracker) history.append(actions.tracker());
  customInput.addEventListener("input", () => {
    if (customInput.validity.valid && customInput.value) model.duration = Number(customInput.value);
    update();
  });
  const flip = button("Turn card over", () => { model.side = model.side === "front" ? "back" : "front"; update(); });
  flip.className = "subtle";
  identityNext.before(flip);
  const save = actions.save ? button("Save card changes", saveIdentity) : null;
  if (save) $(".practice-card-actions").append(save);
  function validDuration() {
    if (model.custom && model.canCustom && (!customInput.value || !customInput.validity.valid)) {
      customInput.reportValidity(); return false;
    }
    return true;
  }
  function saveIdentity() { if (validDuration()) actions.save(model.statement, model.duration); }
  const build = () => {
    if (!validDuration()) return;
    if (cardIdentityChanged(model) && actions.save) actions.save(model.statement, model.duration);
    else actions.build(model.statement, model.duration);
  };
  const registration = actions.registerForPlan ? document.createElement("div") : null;
  if (registration) {
    registration.className = "practice-registration";
    const note = document.createElement("p");
    note.id = "practice-registration-note";
    note.setAttribute("aria-live", "polite");
    note.textContent = "Create a free account or sign in to build and view your plan.";
    const create = button("Create my 1\u00b760\u00b77", () => {
      if (!model.statement.trim()) {
        model.side = "front"; update(); input.focus();
        note.textContent = "Write your identity first. Then sign in to build and view your plan.";
        return;
      }
      if (validDuration()) actions.registerForPlan(model.statement, model.duration);
    });
    create.className = "primary practice-registration-button";
    create.setAttribute("aria-describedby", "practice-registration-note");
    registration.append(create, note);
    flip.after(registration);
  }
  const planActions = $(".practice-details");
  const rebuild = actions.build ? button("Rebuild my plan", build) : null;
  const viewButtons = [["blueprint","View Blueprint"],["timeline","View Timeline"],["milestones","View Milestones"]].map(([key,label]) => {
    const view = button(label, () => actions.detail(key));
    view.className = "practice-ready"; return view;
  });
  let interval = null;
  const message = text => { $(".practice-message").textContent = text; };
  function stop() { if (interval !== null) clearInterval(interval); interval = null; }
  function tick() { model.remaining = model.deadline ? Math.max(0, Math.ceil((model.deadline - Date.now()) / 1000)) : model.remaining;
    $(".practice-clock").textContent = String(model.remaining).padStart(2,"0");
    if (model.deadline && model.remaining === 0) {
      model.deadline = null; stop();
      message("60 seconds finished. Nothing has been marked complete.");
      update(true);
    }
  }
  function enterProof() {
    Object.assign(model,{step:"proof",side:"back",remaining:60,deadline:null,timerStarted:false});
    message(""); update(); proof.focus();
  }
  function start() {
    model.timerStarted = true;
    model.deadline = Date.now() + model.remaining * 1000;
    message(""); update(true);
  }
  function update(moveFocus = false) {
    actions.draftChanged?.();
    card.classList.toggle("flipped", model.side === "back");
    $(".card-front").inert = model.side === "back"; $(".card-back").inert = model.side !== "back";
    $(".card-front").setAttribute("aria-hidden", String(model.side === "back")); $(".card-back").setAttribute("aria-hidden", String(model.side !== "back"));
    custom.hidden = !model.custom || !model.canCustom;
    const writing = model.step === "card", timing = model.step === "proof";
    useDefault.setAttribute("aria-pressed", String(!model.custom));
    useCustom.setAttribute("aria-pressed", String(!!model.custom));
    $(".practice-period").hidden = timing || model.building || model.readOnly;
    const hasIdentity = !!model.statement.trim();
    const dirty = model.statement.trim() !== model.sourceStatement?.trim();
    const newIdentity = cardIdentityChanged(model);
    cardQuestion.textContent = newIdentity ? newIdentityQuestion : model.question || defaultQuestion;
    const planVisible = !timing && model.hasDetails && !model.building && !newIdentity;
    flip.hidden = timing;
    if (registration) registration.hidden = timing || model.building;
    const savingBeforeStart = !writing && !timing && actions.activate && newIdentity && save && !model.building;
    if (save) save.hidden = timing || !hasIdentity || !dirty || model.editingWording || model.readOnly || !!savingBeforeStart || model.building;
    review.hidden = !planVisible;
    history.hidden = timing || !actions.tracker || model.building || newIdentity;
    if (planVisible && !planActions.childElementCount) planActions.append(...viewButtons, ...(rebuild ? [rebuild] : []));
    if (!planVisible && planActions.childElementCount) planActions.replaceChildren();
    settings.hidden = timing || model.building || !haloWording || (dirty && !model.editingWording);
    if (wordingSave) wordingSave.hidden = !dirty || !hasIdentity;
    if (rebuild) rebuild.hidden = !model.hasPlan || model.sample || model.readOnly || !hasIdentity;
    $(".panel-label").textContent = writing ? "1 — Identity" : timing ? "60 — One small action" : "7 — Daily practice";
    $(".practice-heading").textContent = writing ? "Write your identity." : timing ? "Do one small action." :
      newIdentity ? "Save your new identity." : actions.record ? "Today’s practice" : model.building ? "Preparing your plan" :
      savingBeforeStart ? "Save your card before starting." : actions.activate ? "Your plan is ready." :
      model.hasPlan && !model.sample ? "Your saved practice" : "Prepare for your seven days.";
    $(".practice-description").textContent = writing ? "Describe something you can actually do." : timing ?
      (model.timerStarted ? "Report only what you actually did." : "Write one action you can take now.") :
      newIdentity ? "" : actions.record ? "Record what happened today, even if you didn’t practice." :
      actions.activate ? "Your seven days begin only when you choose to start." :
      model.hasPlan && !model.sample ? "" : model.building ? "" : actions.build ?
      "Build a plan before starting your seven days." : "This preview does not save a plan.";
    $(".practice-clock").hidden = !timing || (!model.timerStarted && !model.building);
    proof.readOnly = timing && model.timerStarted;
    testPanel.hidden = writing;
    if (model.step === "week" && testPanel.nextElementSibling !== $(".card-stage")) {
      $(".card-stage").before(testPanel);
    } else if (model.step !== "week" && testPanel.previousElementSibling !== $(".practice-card-actions")) {
      $(".practice-card-actions").after(testPanel);
    }
    const controls = $(".panel-actions");
    controls.replaceChildren(); identityNext.replaceChildren();
    function primary(label, action) {
      const next = button(label, action);
      next.className = "primary practice-primary";
      (writing ? identityNext : controls).append(next);
    }
    function secondary(label, action) {
      const next = button(label, action);
      next.className = "subtle";
      controls.append(next);
    }
    if (writing && model.statement.trim() && !model.readOnly) {
      if (registration) {
        const timer = button("Try the 60-second practice", enterProof);
        timer.className = "subtle";
        identityNext.append(timer);
      } else primary("Continue", enterProof);
    }
    if (timing) {
      if (!model.timerStarted) {
        if (model.proof.trim() && !model.readOnly) primary("Start 60-second timer", start);
        secondary("Back to identity", () => { model.step = "card"; model.side = "front"; update(); input.focus(); });
      } else {
        primary("I did it", () => {
          model.deadline = null; stop(); model.step = "week"; model.side = "front";
          message("No report has been saved."); update(true);
        });
        if (model.deadline) secondary("Pause timer", () => { tick(); model.deadline = null; stop(); update(true); });
        else if (model.remaining > 0) secondary("Resume timer", start);
        secondary("Back to identity", () => {
          model.deadline = null; model.timerStarted = false; stop(); message("");
          model.step = "card"; model.side = "front"; update(); input.focus();
        });
      }
    }
    if (model.step === "week" && !model.building) {
      if (actions.record && !dirty) primary("Record today’s practice", actions.record);
      else if (savingBeforeStart) {
        if (hasIdentity) primary("Save card changes", saveIdentity);
      }
      else if (actions.activate && !dirty) primary("Start my 7 days", actions.activate);
      else if (!registration && actions.build && (!model.hasPlan || model.sample) && model.statement.trim()) {
        primary(model.buildError ? "Retry building my plan" : "Build my plan", build);
      }
      if (model.hasDetails && !model.readOnly) secondary("Do a 60-second practice", enterProof);
    }
    $(".practice-build-status").textContent = model.building ? "Building your plan in the background…" : model.buildError || "";

    tickDisplay(); stop(); if (model.deadline) interval = setInterval(tick,250);
    if (moveFocus) {
      $(".practice-heading").tabIndex = -1;
      (controls.querySelector(".practice-primary") || $(".practice-heading")).focus();
    }
  }
  function tickDisplay() { $(".practice-clock").textContent = String(model.deadline ? Math.max(0,Math.ceil((model.deadline-Date.now())/1000)) : model.remaining).padStart(2,"0"); }
  update(); return {element:root,dispose:stop};
}
