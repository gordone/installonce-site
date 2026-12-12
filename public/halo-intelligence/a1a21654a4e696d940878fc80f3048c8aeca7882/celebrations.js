// Acknowledgements of saved self-reports only. No writes, scores, analytics or dates.
export function qualifyingReport(record) {
  return !!record && record.choose_now === "clear" && record.act_now === "plan_action"
    && record.stop_negotiating === "no" && ["no_slip","same_day","next_day"].includes(record.learn_return);
}
export function currentReports(plan, records, owner) {
  const cycle=plan?.cycle_execution;
  if(!owner || plan?.owner_id!==owner || !cycle || !Array.isArray(cycle.daily_logs) || !Array.isArray(records))return [];
  const latest=new Map(cycle.daily_logs.filter(Boolean).map(log=>[log.day_offset,log.id]));
  return records.filter(record=>record && record.cycle_id===cycle.cycle_id && latest.get(record.day_offset)===record.log_id);
}
export function celebrationForSave(before, after, day, days) {
  const validDays=[...new Set(days.map(item=>item.day_offset))];
  if(!validDays.includes(day))return null;
  const map=records=>new Map(records.map(record=>[record.day_offset,record]));
  const old=map(before),saved=map(after);
  const week=records=>validDays.length===7 && validDays.every(d=>qualifyingReport(records.get(d)));
  if(week(saved) && !week(old))return "week";
  return qualifyingReport(saved.get(day)) && !qualifyingReport(old.get(day)) ? "day" : null;
}
export function showCelebration(document, level) {
  document.getElementById("halo-celebration")?.remove();
  const el=document.createElement("aside");el.id="halo-celebration";el.className="halo-celebration";el.dataset.level=level;
  el.setAttribute("aria-label","Practice acknowledgement");
  const ring=document.createElement("span");ring.className="celebration-ring";ring.setAttribute("aria-hidden","true");ring.textContent="✓";
  const message=document.createElement("div");message.setAttribute("role","status");message.setAttribute("aria-live","polite");
  const title=document.createElement("strong");title.textContent=level==="week" ? "Seven days in practice" : "Four Rules in practice";
  const text=document.createElement("p");text.textContent=level==="week"
    ? "Seven saved reports reflect your Four Rules practice. Take a moment to notice what helped."
    : "Your saved report reflects your Four Rules practice. Keep going, one small action at a time.";
  const note=document.createElement("small");note.textContent="Your report—not a verified result. No actions were marked complete.";
  message.append(title,text,note);
  const close=document.createElement("button");close.type="button";close.textContent="Dismiss";
  const cleanup=()=>{clearTimeout(timeout);el.remove();};close.addEventListener("click",cleanup);
  el.append(ring,message,close);document.body.append(el);
  const timeout=setTimeout(cleanup,8000);
  return cleanup;
}
