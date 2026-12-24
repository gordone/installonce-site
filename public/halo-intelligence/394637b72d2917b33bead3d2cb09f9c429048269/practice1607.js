// The public HALO 1607 card/proof/week interaction, adapted for the MVP's explicit saves.
// No network, storage, evidence or completion writes originate in this component.
const newIdentityQuestion = "What is one small action I can take for this identity?";
export const cardIdentityChanged = model => Boolean(model?.hasIdentitySource &&
  !model.editingWording && model.statement.trim() !== model.sourceStatement?.trim());
export function mountPractice1607(model, actions) {
  const root = document.createElement("section"); root.className = "practice-module";
  root.classList.toggle("practice-simple",!!actions.simpleCard);
  root.dataset.building = String(!!model.building);
  root.innerHTML = `<div class="practice-period">
    <div class="practice-duration" role="group" aria-label="New HALO duration"></div>
    <p class="practice-duration-message" role="status"></p></div>
    <div class="halo-test"><div class="test-brand"><div class="practice-brand-lockup"><img class="practice-wordmark" alt="HALO" width="112" height="30"><span class="brand-beta">Beta</span></div><span>1 · 60 · 7</span></div>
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
  const settings = $(".practice-settings"), review = $(".practice-review");
  const testPanel = $(".test-panel"), identityNext = $(".practice-identity-next");
  settings.open = !!model.settingsOpen;
  review.open = !!model.reviewOpen;
  settings.addEventListener("toggle", () => { model.settingsOpen = settings.open; });
  review.addEventListener("toggle", () => { model.reviewOpen = review.open; });
  const original = actions.original?.trim() || "";
  let haloWording = null, wordingSave = null, wordingOffer = null;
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
        const explanation = document.createElement("p");
        explanation.textContent = "HALO suggested observable conduct for your entry. Keep your own wording, edit it, or use the suggestion. Neither choice verifies an outcome or completes work.";
        const choices = document.createElement("div"); choices.className = "practice-wording-choices";
        const choose = value => { model.editingWording = true; input.value = haloWording.value = value; changeStatement(value); actions.keepWording(value); };
        choices.append(button("Keep my wording", () => choose(original)), button("Use HALO suggestion", () => choose(model.sourceStatement)));
        wordingSave = button("Update identity and plan", () => actions.saveWording(haloWording.value));
        if (actions.offerWording) {
          wordingOffer = document.createElement("section"); wordingOffer.className = "card practice-wording-offer";
          const title = document.createElement("h2"); title.textContent = "Optional HALO wording";
          const yours = document.createElement("p"); yours.textContent = "Your wording: " + original;
          const proposed = document.createElement("p"); proposed.textContent = "Suggested conduct: " + model.sourceStatement;
          wordingOffer.append(title,yours,proposed,explanation,choices);
          $(".card-stage").before(wordingOffer);
        }
        settings.append(button("Save my wording", () => actions.keepWording(haloWording.value)), wordingSave);
      }
    }
  }
  customInput.addEventListener("input", () => {
    if (customInput.validity.valid && customInput.value) model.duration = Number(customInput.value);
    update();
  });
  const flip = button("Turn card over", () => { model.side = model.side === "front" ? "back" : "front"; update(); });
  flip.className = "card-flip-icon";flip.setAttribute("aria-label","Turn card over");flip.title="Turn card over";flip.textContent="↻";
  $(".card-stage").append(flip);
  const save = actions.save || (actions.simpleCard && actions.firstDay) ? button(actions.simpleCard ? "Save my card" : "Save card changes", saveIdentity) : null;
  if(actions.simpleCard){
    const hint=document.createElement("p");hint.className="card-edit-hint";hint.id="card-edit-hint";
    hint.textContent=model.readOnly ? "This saved card is read-only." : "Tap either side of your card to edit. Save my card takes you to your daily check-in.";
    $(".card-stage").before(hint);input.setAttribute("aria-describedby",hint.id);proof.setAttribute("aria-describedby",hint.id);
    const timer=button("60 second timer",openTimer,!!model.readOnly);$(".practice-card-actions").prepend(timer);
  }
  if (save) $(".practice-card-actions").append(save);
  function validDuration() {
    if (model.custom && model.canCustom && (!customInput.value || !customInput.validity.valid)) {
      customInput.reportValidity(); return false;
    }
    return true;
  }
  function saveIdentity() { if (validDuration()) (actions.save || actions.firstDay)(model.statement, model.duration); }
  const build = () => {
    if (!validDuration()) return;
    if (cardIdentityChanged(model) && actions.save) actions.save(model.statement, model.duration);
    else actions.build(model.statement, model.duration);
  };
  const planActions = $(".practice-details");
  const rebuild = actions.build ? button("Rebuild my plan", build) : null;
  const viewButtons = [["blueprint","View Blueprint"],["timeline","View Timeline"],["milestones","View Milestones"]].filter(([key]) => !actions.detailKeys || actions.detailKeys.includes(key)).map(([key,label]) => {
    const view = button(label, () => actions.detail(key));
    view.className = "practice-ready"; return view;
  });
  let overlay=null, overlayInterval=null;
  function openTimer(){
    if(overlay)return;
    const opener=document.activeElement;
    overlay=document.createElement("dialog");overlay.className="practice-timer-overlay";
    overlay.setAttribute("aria-labelledby","practice-timer-title");
    const title=document.createElement("h2");title.id="practice-timer-title";title.textContent="One small action";
    const help=document.createElement("p");help.textContent=model.proof.trim() || "Choose one small action for your card, then start when ready.";
    const clock=document.createElement("p");clock.className="practice-clock";clock.setAttribute("role","timer");clock.setAttribute("aria-label","Seconds remaining");
    const status=document.createElement("p");status.setAttribute("role","status");
    let remaining=60,deadline=null;
    const paint=()=>{if(deadline)remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));clock.textContent=String(remaining).padStart(2,"0");
      if(remaining===0){deadline=null;clearInterval(overlayInterval);overlayInterval=null;control.disabled=true;status.textContent="60 seconds finished. Record what happened in your daily check-in.";}
    };
    const control=button("Start timer",()=>{if(deadline){paint();deadline=null;clearInterval(overlayInterval);overlayInterval=null;control.textContent="Resume timer";}
      else{deadline=Date.now()+remaining*1000;overlayInterval=setInterval(paint,250);control.textContent="Pause timer";}paint();});
    const reset=button("Reset timer",()=>{clearInterval(overlayInterval);overlayInterval=null;remaining=60;deadline=null;control.disabled=false;control.textContent="Start timer";status.textContent="";paint();});
    const close=button("Close timer",()=>overlay.close());
    overlay.addEventListener("close",()=>{clearInterval(overlayInterval);overlayInterval=null;overlay.remove();overlay=null;if(opener?.isConnected)opener.focus();},{once:true});
    overlay.append(title,help,clock,control,reset,close,status);root.append(overlay);paint();overlay.showModal();
  }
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
    const planVisible = !timing && model.hasDetails && !model.building && !dirty;
    flip.hidden = actions.simpleCard ? false : timing;
    if(actions.simpleCard){$(".test-brand").hidden=true;testPanel.hidden=!timing;identityNext.hidden=true;}
    const savingBeforeStart = !writing && !timing && actions.activate && newIdentity && save && !model.building;
    if (save) save.hidden = timing || !hasIdentity || !dirty || model.editingWording || model.readOnly || !!savingBeforeStart || model.building;
    if(actions.simpleCard && save){save.hidden=false;save.disabled=!hasIdentity || model.readOnly || model.building;save.dataset.baseDisabled=String(save.disabled);}
    review.hidden = !planVisible;
    if (planVisible && !planActions.childElementCount) planActions.append(...viewButtons, ...(rebuild ? [rebuild] : []));
    if (!planVisible && planActions.childElementCount) planActions.replaceChildren();
    settings.hidden = timing || model.building || !haloWording || (dirty && !model.editingWording);
    if (wordingSave) wordingSave.hidden = !dirty || !hasIdentity;
    if (wordingOffer) wordingOffer.hidden = timing || model.building || dirty;
    if (rebuild) rebuild.hidden = !model.hasPlan || model.sample || model.readOnly || !hasIdentity;
    $(".panel-label").textContent = writing ? "1 — Identity" : timing ? "60 — One small action" : "7 — Daily practice";
    $(".practice-heading").textContent = writing ? "Write your identity." : timing ? "Do one small action." :
      newIdentity ? "Save your new identity." : actions.record ? "Today’s practice" : model.building ? "Preparing your plan" :
      savingBeforeStart ? "Save your card before starting." : actions.activate ? "Your plan is ready." :
      model.hasPlan && !model.sample ? "Your saved practice" : "Prepare for your seven days.";
    $(".practice-description").textContent = writing ? "Describe something you can actually do." : timing ?
      (model.proof.trim() || "Write one action you can take now.") :
      newIdentity ? "" : actions.record ? "Record what happened today, even if you didn’t practice." :
      actions.activate ? "Your seven days begin only when you choose to start." :
      model.hasPlan && !model.sample ? "" : model.building ? "" : actions.build ?
      "Build a plan before starting your seven days." : "This preview does not save a plan.";
    $(".practice-clock").hidden = !timing || (!model.timerStarted && !model.building);
    proof.readOnly = timing && model.timerStarted;
    const dailyPractice = model.step === "week" && actions.record && !dirty && !model.building;
    testPanel.hidden = writing || dailyPractice;
    if (model.step === "week" && testPanel.nextElementSibling !== $(".card-stage")) {
      $(".card-stage").before(testPanel);
    } else if (model.step !== "week" && testPanel.previousElementSibling !== $(".practice-card-actions")) {
      $(".practice-card-actions").after(testPanel);
    }
    const controls = $(".panel-actions");
    controls.replaceChildren(); identityNext.replaceChildren();
    $(".practice-daily-actions")?.remove();
    if (dailyPractice && !model.readOnly) {
      const daily = document.createElement("div"); daily.className = "practice-daily-actions";
      daily.append(button("Do a 60-second practice", enterProof)); $(".practice-card-actions").append(daily);
    }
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
    if (writing && model.statement.trim() && !model.readOnly && !model.building) {
      if (actions.firstDay) primary("Save card and start Day 1", () => { if (validDuration()) actions.firstDay(model.statement, model.duration); });
      else primary("Continue", enterProof);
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
      if (actions.build && !model.hasDetails && !model.readOnly && !model.building
        && !model.buildError && model.statement.trim() && model.proof.trim()) {
        secondary("Build my plan", build);
      }
    }
    if (model.buildError && !model.building && !model.readOnly && actions.retryBuild) {
      secondary("Retry my plan", actions.retryBuild);
    }
    if (model.step === "week" && !model.building) {
      if (savingBeforeStart) {
        if (hasIdentity) primary("Save card changes", saveIdentity);
      }
      else if (actions.activate && !dirty) primary("Start my 7 days", actions.activate);
      else if (actions.build && (!model.buildError || !actions.retryBuild) && (!model.hasPlan || model.sample) && model.statement.trim()) {
        primary("Build my plan", build);
      }
      if (model.hasDetails && !model.readOnly && !dailyPractice) secondary("Do a 60-second practice", enterProof);
    }
    $(".practice-build-status").textContent = model.building ? "Building your plan in the background…" : model.buildError || "";

    if(actions.simpleCard)testPanel.hidden=true;
    tickDisplay(); stop(); if (model.deadline) interval = setInterval(tick,250);
    if (moveFocus) {
      $(".practice-heading").tabIndex = -1;
      (controls.querySelector(".practice-primary") || $(".practice-heading")).focus();
    }
  }
  function tickDisplay() { $(".practice-clock").textContent = String(model.deadline ? Math.max(0,Math.ceil((model.deadline-Date.now())/1000)) : model.remaining).padStart(2,"0"); }
  update(); return {element:root,dispose:()=>{stop();clearInterval(overlayInterval);if(overlay){overlay.remove();overlay=null;}}};
}
