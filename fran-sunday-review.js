/* Sunday review: last week read back, this week drafted, one decision per store, then the messages for managers. Copy only: nothing here sends anything. */
(() => {
  "use strict";
  const E = escapeHtml, C = window.FranSundayReviewCore, H = C.hours, page = document.createElement("section");
  page.id = "page-sunday-review"; page.className = "page";
  document.querySelector("#view-wallet .main").append(page);
  let week = "", data = null, busy = "", failure = "", scope = null, ticket = 0, status = "", people = null;
  const closed = {}, opened = {}, split = {}, errors = {}, asking = {}, typed = {}, edits = {};
  const money = (v) => "$" + Math.round(v).toLocaleString("en-US"), known = (v, f) => (v === null || v === undefined ? '<span class="sr-unknown">Not known yet</span>' : E(f(v)));
  const agent = () => window.FranLaborAgent, find = (id) => data.stores.find((s) => s.wallet_id === id), plural = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s");
  const variance = (v) => (Math.abs(v) < 0.05 ? "On schedule" : H(Math.abs(v)) + (v > 0 ? " over schedule" : " under schedule"));
  const when = (v) => (v ? new Date(v).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "not read yet");
  const LABEL = { decide: "Needs your call", ready: "Ready to approve", missing: "Not drafted yet", waiting: "Waiting on the closed-day answer" };

  const fact = (label, value) => "<div><dt>" + E(label) + "</dt><dd>" + value + "</dd></div>";
  function lastWeek(s) {
    const w = s.last_week, notes = [
      w.missing_sales.length ? "No saved sales for " + C.days(w.missing_sales) + "." : "", w.closed_dates.length ? "Closed " + C.days(w.closed_dates) + "." : "",
      w.problem_entries ? plural(w.problem_entries, "timesheet entry", "timesheet entries") + " left out, such as a missed clock-out." : "", w.breaks_not_read ? "Breaks were not read for " + plural(w.breaks_not_read, "entry", "entries") + ", so hours may be slightly high." : ""].filter(Boolean);
    return '<div class="sr-week"><h3>Last week <span>' + E(C.span(w.start, w.end)) + "</span></h3><dl>" + fact("Sales", known(w.sales, money)) + fact("Hours worked", known(w.worked_hours, H)) +
      fact("Labor", w.labor_percent === null ? known(null) : E(w.labor_percent + "%") + "<small>" + (w.labor_pay_dates ? "crew pay " + E(C.span(w.labor_pay_dates.start, w.labor_pay_dates.end)) : "estimate") + ", goal " + E(H(s.goal_percent)) + "%</small>") + fact("Against schedule", known(w.variance, variance)) + "</dl>" +
      (notes.length ? '<p class="sr-note">' + E(notes.join(" ")) + "</p>" : "") + "</div>";
  }
  function bars(s) {
    const shown = s.this_week.days.filter((d) => d.usually_open || d.hours > 0), top = Math.max(1, ...shown.map((d) => d.hours || 0));
    return '<ol class="sr-bars" aria-label="Published hours by day">' + shown.map((d) => { const none = d.open && d.hours === 0, text = !d.open && !d.hours ? "Closed" : d.hours === null ? "?" : H(d.hours);
      return "<li" + (none ? ' class="none"' : "") + '><b>' + text + '</b><i style="--h:' + Math.round(((d.hours || 0) / top) * 100) + '%"></i><span>' + d.day.slice(0, 3) + "</span></li>"; }).join("") + "</ol>";
  }
  function thisWeek(s) {
    const w = s.this_week;
    return '<div class="sr-week"><h3>This week <span>' + E(C.span(w.start, w.end)) + "</span></h3><dl>" + fact("Expected sales", known(w.expected_sales, money)) + fact("Guide hours", known(w.guide_hours, H)) +
      fact("Published hours", known(w.published_hours, H) + (w.unfilled_hours ? "<small>" + E(H(w.unfilled_hours)) + " still unfilled</small>" : "")) + "</dl>" + (w.published_hours === null ? "" : bars(s)) + "</div>";
  }
  const button = (s, c, first) => '<button class="btn ' + (first ? "btn-primary" : "btn-ghost") + '" data-sr-choice="' + E(s.wallet_id) + '" ' + (c.closed ? 'data-closed="' + E(c.closed.join(",")) + '"' : 'data-hours="' + c.hours + '"') + (busy ? " disabled" : "") + ">" + E(c.label) + "</button>";
  function decision(s) {
    const id = E(s.wallet_id), error = errors[s.wallet_id] ? '<p class="sr-error" role="alert">' + E(errors[s.wallet_id]) + "</p>" : "";
    if (s.status === "approved") return '<div class="sr-call done"><p>Approved at <b>' + E(H(s.approved_hours)) + " hours</b>" + (C.percentAt(s, s.approved_hours) === null ? "" : ", labor near " + C.percentAt(s, s.approved_hours) + "%") + '.</p><button class="btn btn-ghost" data-sr-change="' + id + '"' + (busy ? " disabled" : "") + ">Change</button>" + error + "</div>";
    if (s.status === "missing") return '<div class="sr-call"><p>' + E(s.missing.join(" ")) + '</p><button class="btn btn-ghost" data-sr-planner="' + id + '">Plan it by hand</button></div>';
    if (s.status === "waiting") return '<div class="sr-call"><p>Answer the closed-day question at the top, and this store is drafted to match.</p>' + error + "</div>";
    const ask = asking[s.wallet_id];
    if (ask) return '<form class="sr-call" data-sr-reason="' + id + '"><label for="why-' + id + '"><b>' + E(H(ask.hours)) + " hours puts labor near " + C.percentAt(s, ask.hours) + "%, above the " + E(H(s.goal_percent)) + '% goal. Why is it right this week?</b></label><input id="why-' + id + '" name="reason" maxlength="300" required value="' + E(ask.reason || "") + '" placeholder="For example, training two new bakers">' +
      '<div class="sr-actions"><button class="btn btn-primary"' + (busy ? " disabled" : "") + ">Approve " + E(H(ask.hours)) + ' hours</button><button type="button" class="btn btn-ghost" data-sr-cancel="' + id + '">Cancel</button></div>' + error + "</form>";
    const d = s.decision, marked = s.this_week.closed_dates;
    return '<form class="sr-call" data-sr-set="' + id + '">' + (d ? "<p><b>" + E(d.question) + "</b></p><p>" + E(d.reason) + "</p>" : "<p>At " + E(H(s.approve_hours)) + " hours, labor lands near " + C.percentAt(s, s.approve_hours) + "%.</p>") +
      (marked.length ? '<p class="sr-note">' + E(C.days(marked)) + (marked.length > 1 ? ' are' : ' is') + ' marked closed. <button type="button" class="sr-link" data-sr-unclose="' + id + '">Undo</button></p>' : "") +
      '<div class="sr-actions">' + C.choices(s).map((c, i) => button(s, c, i === 0 && !!d)).join("") + '<span class="sr-set"><label for="set-' + id + '">or set</label><input id="set-' + id + '" name="hours" inputmode="decimal" autocomplete="off" value="' + E(typed[s.wallet_id] || "") + '"><span>hours</span><button class="btn btn-ghost"' + (busy ? " disabled" : "") + ">Set</button></span></div>" + error + "</form>";
  }
  const store = (s) => '<section class="sr-store" id="sr-' + E(s.wallet_id) + '" tabindex="-1" aria-labelledby="srh-' + E(s.wallet_id) + '"><header><h2 id="srh-' + E(s.wallet_id) + '">' + E(s.name) + '</h2><span class="sr-status ' + s.status + '">' + (s.status === "approved" ? "Approved at " + E(H(s.approved_hours)) + " hours" : LABEL[s.status]) + "</span></header>" +
    '<div class="sr-weeks">' + lastWeek(s) + thisWeek(s) + "</div>" + decision(s) + "</section>";

  function figures() {
    const t = data.summary, l = t.last_week, out = (names) => (names.length ? "leaves out " + names.join(", ") : "");
    const card = (label, value, note) => "<div><dt>" + label + "</dt><dd>" + value + "</dd><p>" + E(note) + "</p></div>";
    return '<dl class="sr-figures">' + card("Stores approved", t.approved + " of " + t.total, t.missing ? plural(t.missing, "store") + " missing data" : "") + card("Last week's sales", known(l.sales, money), out(l.sales_left_out)) +
      card("Last week's labor", l.labor_percent === null ? known(null) : l.labor_percent + "%", l.labor_percent === null ? "" : "goal " + l.goal_percent + "%" + (l.labor_estimated ? ", estimate" : "") + (l.labor_left_out.length ? ", " + out(l.labor_left_out) : "")) +
      card("Hours planned", H(data.stores.reduce((n, s) => n + (s.approved_hours ?? s.this_week.published_hours ?? 0), 0)), "approved, or published until you decide") + "</dl>";
  }
  function messages() {
    if (!C.unlocked(data.stores)) return '<section class="sr-messages locked"><h2>Messages for managers</h2><p>Ready once every store above is decided.</p></section>';
    const all = C.messages(data.stores), left = data.stores.filter((s) => s.status === "missing").map((s) => s.name);
    return '<section class="sr-messages"><h2>Check what each manager will read.</h2><p>Edit anything, then copy it into a text or email. FranWallet does not send these.' + (all.some((m) => !m.to) ? " Stores without a saved manager name each get their own message." : "") + (left.length ? " No message for " + E(left.join(", ")) + ", which " + (left.length > 1 ? "are" : "is") + " not planned yet." : "") + "</p>" +
      all.map((m) => { const e = edits[m.key], text = e && e.base === m.text ? e.text : m.text; return '<div class="sr-message"><label for="msg-' + E(m.key) + '"><b>' + E(m.to || m.stores[0]) + "</b>" + (m.to ? " <span>" + E(m.stores.join(", ")) + "</span>" : "") + '</label><textarea id="msg-' + E(m.key) + '" data-sr-message="' + E(m.key) + '" rows="' + (text.split("\n").length + 2) + '">' + E(text) + '</textarea><button class="btn btn-ghost" data-sr-copy="' + E(m.key) + '">Copy message</button></div>'; }).join("") + "</section>";
  }
  // An approved week keeps its answer until it is reopened.
  const changeable = (q) => [...q.closed, ...q.open].filter((s) => find(s.wallet_id).status !== "approved");
  // One question for every store that left the same day empty. A store can still be answered on its own.
  function sharedQuestions() {
    const off = busy ? " disabled" : "";
    return (data.shared_closed || []).map((q) => {
      const names = (list) => E(list.map((s) => s.name).join(", ")), day = E(C.days([q.date]) + ", " + C.span(q.date, q.date).split("–")[0]);
      const said = (q.closed.length ? "<p><b>Closed " + day + ":</b> " + names(q.closed) + "</p>" : "") + (q.open.length ? "<p><b>Open " + day + ":</b> " + names(q.open) + "</p>" : "");
      const answered = said ? '<div class="sr-call sr-answered"><div>' + said + "</div>" + (changeable(q).length ? '<button class="btn btn-ghost" data-sr-reask="' + q.date + '"' + off + ">Change</button>" : "") + "</div>" : "";
      if (!q.stores.length) return answered;
      const row = (s) => { const pick = split[q.date]?.[s.wallet_id], radio = (value, label) => '<label><input type="radio" name="' + E(s.wallet_id) + '" value="' + value + '"' + (pick === value ? " checked" : "") + "> " + label + "</label>"; return "<fieldset><legend>" + E(s.name) + "</legend>" + radio("closed", "Closed") + radio("open", "Open") + "</fieldset>"; };
      return '<form class="sr-call sr-shared" data-sr-shared="' + q.date + '"><h2>' + E(q.question) + "</h2><p>No shifts are published that day. Closed days come out of expected sales and hours.</p><p>" + names(q.stores) + '</p><div class="sr-actions"><button type="button" class="btn btn-primary" data-sr-day="' + q.date + '" data-pick="closed"' + off + ">Yes, closed</button>" +
        '<button type="button" class="btn btn-ghost" data-sr-day="' + q.date + '" data-pick="open"' + off + ">No, open</button></div>" + (q.stores.length > 1 ? "<details" + (split[q.date] ? " open" : "") + "><summary>Answer store by store</summary>" + q.stores.map(row).join("") + '<button class="btn btn-ghost"' + off + ">Save these answers</button></details>" : "") + "</form>" + answered;
    }).join("");
  }
  function recipients() {
    if (!people?.available || !people.people.length) return "";
    const person = (p) => '<div class="sr-person"><div><b>' + E(p.email) + "</b><span>" + E(p.stores.join(", ")) + '</span></div><button class="btn btn-ghost" role="switch" aria-checked="' + p.on + '" aria-label="Sunday email for ' + E(p.email) + '" data-sr-person="' + E(p.email) + '"' + (busy ? " disabled" : "") + ">" + (p.on ? "On" : "Off") + "</button></div>";
    return '<section class="sr-people"><h2>Who gets the Sunday email</h2><p>You always get it. Turn it on for anyone who already has access to your stores. They see only the stores you shared with them.</p>' + people.people.map(person).join("") + (errors.people ? '<p class="sr-error" role="alert">' + E(errors.people) + "</p>" : "") + "</section>";
  }
  function sources() {
    const s = data.sources, b = data.stores.map((x) => x.this_week.basis).filter(Boolean), saved = data.stores.filter((x) => x.last_week.labor_basis === "estimate"), dated = saved.map((x) => x.last_week.labor_basis_as_of).filter(Boolean).sort()[0], paid = data.stores.map((x) => x.last_week.labor_pay_dates).filter(Boolean);
    return '<details class="sr-sources"><summary>Where these numbers come from</summary><ul>' + [
      "Sales: net sales from the Crumbl dashboard, saved daily. Last saved " + when(s.sales_read_at) + ".", "Hours and shifts: When I Work, with unpaid breaks taken out of both. Schedule last read " + when(s.schedule_read_at) + ", timesheets " + when(s.hours_read_at) + ".",
      "Expected sales: the last three full weeks" + (b.some((x) => x.last_year_week) ? ", averaged with the same week last year adjusted for this year's trend where that week is saved in full" : "; last year's matching week is not saved in full, so it is not used") + ". Weeks shortened by a closed day are skipped.",
      "Guide hours: what expected sales pay for at the store's labor goal, never below its minimum crew or above its saved maximum.",
      ...(paid.length ? ["Labor: crew pay per hour from Gusto pay dates " + C.span(paid.map((d) => d.start).sort()[0], paid.map((d) => d.end).sort().at(-1)) + ", without tips, employer taxes or salaried people. The store's saved manager salary and its saved percent of sales for payroll tax and delivery are added, so it compares with the full labor goal."] : []),
      ...(saved.length ? ["Labor marked estimate uses the store's saved hourly cost" + (dated ? ", some of it from " + C.span(dated, dated).split("–")[0] : "") + ", because no recent payroll is saved."] : []),
      "A store needs your call when nothing is published, an open day has no shifts, or published hours are more than " + s.over_hours + " over the guide.",
      ...(data.closed_stores.length ? ["Left out: " + data.closed_stores.map((x) => x.name + " (" + x.reason + ")").join(", ") + "."] : []), ...(data.not_set_up.length ? ["No labor settings yet: " + data.not_set_up.join(", ") + "."] : [])].map((x) => "<li>" + E(x) + "</li>").join("") + "</ul></details>";
  }
  function heading() {
    const t = data.summary, q = (data.shared_closed || []).filter((x) => x.stores.length).length;
    if (q) return (q === 1 ? "Start with one question" : "Start with " + q + " questions") + (t.decide ? ", then the " + t.decide + (t.decide === 1 ? " store that needs you." : " stores that need you.") : ".");
    return t.decide ? "Start with the " + t.decide + (t.decide === 1 ? " that needs you." : " that need you.") : t.ready ? (t.ready === 1 ? "One store left, and it looks right." : t.ready + " stores left, and they look right.") : t.approved ? "Every store that could be drafted is approved." : "There is not enough saved data to draft this week.";
  }
  function render() {
    const active = document.activeElement, id = page.contains(active) ? active.id : "", caret = id && "selectionStart" in active ? active.selectionStart : null;
    const top = '<header class="sr-top"><button class="la-back" data-sr-planner="">← Full planner</button><button class="btn btn-ghost" data-sr-refresh' + (busy ? " disabled" : "") + ">Refresh</button></header>";
    if (!data) page.innerHTML = top + (failure ? '<div class="sr-empty"><h1>The Sunday review could not load.</h1><p role="alert">' + E(failure) + "</p></div>" : '<div class="sr-empty"><p role="status">Reading last week and drafting this one…</p></div>');
    else if (!data.stores.length) page.innerHTML = top + '<div class="sr-empty"><h1>No store has labor settings yet.</h1><p>Set a labor goal and minimum hours in the full planner, and the next review will be drafted for you.</p></div>';
    else {
      const all = C.order(data.stores), first = all.filter((s) => s.status === "decide" || s.status === "missing" || s.status === "waiting"), ready = all.filter((s) => s.status === "ready"), done = all.filter((s) => s.status === "approved");
      page.innerHTML = top + '<div class="sr-head"><h1>' + E(heading()) + "</h1><p>Last week is reviewed and " + E(C.span(data.stores[0].this_week.start, data.stores.map((s) => s.this_week.end).sort().at(-1))) + ' is drafted. You make the final call on hours.</p></div><p class="sr-live" role="status">' + E(busy || status) + "</p>" + (failure ? '<p class="sr-error" role="alert">' + E(failure) + "</p>" : "") + sharedQuestions() + figures() + first.map(store).join("") +
        (ready.length ? '<div class="sr-rest"><div><h2>' + (first.length ? "The rest look right as published." : "These look right as published.") + "</h2><p>" + E(ready.map((s) => s.name).join(", ")) + '</p></div><button class="btn btn-primary" data-sr-all' + (busy ? " disabled" : "") + ">Approve " + (ready.length === 1 ? "this store" : "these " + ready.length) + "</button></div>" + ready.map(store).join("") : "") + done.map(store).join("") + messages() + recipients() + sources();
    }
    if (id) { const el = document.getElementById(id); el?.focus({ preventScroll: true }); if (caret !== null && el?.setSelectionRange) el.setSelectionRange(caret, caret); }
  }
  async function load() {
    const mine = ++ticket, body = { week_start: week };
    if (Object.keys(closed).length) body.closed_dates = closed;
    if (Object.keys(opened).length) body.open_dates = opened;
    const next = await agent().api("sunday_review", body);
    if (mine === ticket) { data = next; failure = ""; }
  }
  // One change at a time, and the page always ends on what the server says was saved.
  async function run(label, id, fn) {
    if (busy) return;
    busy = label; status = ""; if (id) delete errors[id]; render();
    const from = scope;
    try { await fn(); } catch (error) { if (id) errors[id] = error.message; else failure = error.message; }
    try { if (from === scope) await load(); } catch (error) { failure = error.message; }
    busy = ""; if (from !== scope) return;
    render(); if (id) document.getElementById("sr-" + id)?.focus({ preventScroll: true });
  }
  function answer(date, picks) {
    const q = data.shared_closed.find((x) => x.date === date), week = Object.fromEntries(data.stores.map((s) => [s.wallet_id, s.this_week.closed_dates])), next = C.answer({ closed, open: opened }, q, picks, week);
    return run("Redrafting…", "", async () => { Object.assign(closed, next.closed); Object.assign(opened, next.open); delete split[date]; });
  }
  async function save(s, hours, reason) {
    const why = C.reasonFor(s, hours), saved = await agent().api("draft", C.draftBody(s, hours));
    await agent().api("confirm", { wallet_id: s.wallet_id, run_id: saved.run.id, revision: saved.run.revision, confirm: true, acknowledge_forecast: true, exception_reason: reason || why.automatic, note: "Approved in the Sunday review." }).catch((error) => {
      // Approving also checks the store's own saved cost. If that needs a reason, ask for one instead of failing.
      if (!/^Record why/.test(error.message)) throw error;
      asking[s.wallet_id] = { hours }; throw Error("The planner's saved labor cost also puts this over the goal. Say why it is right and approve again.");
    });
    delete asking[s.wallet_id]; delete errors[s.wallet_id]; delete typed[s.wallet_id]; delete closed[s.wallet_id]; delete opened[s.wallet_id];
  }
  function approve(s, hours, reason) {
    const why = C.reasonFor(s, hours);
    if (why.needed && !why.automatic && !reason) { asking[s.wallet_id] = { hours }; delete errors[s.wallet_id]; render(); document.getElementById("why-" + s.wallet_id)?.focus(); return; }
    return run("Approving " + s.name + "…", s.wallet_id, async () => { await save(s, hours, reason); status = s.name + " approved at " + H(hours) + " hours."; });
  }
  page.addEventListener("click", (event) => {
    const hit = (name) => event.target.closest("[data-sr-" + name + "]"), el = event.target.closest("button"); if (!el) return;
    if (hit("refresh")) return run("Refreshing…", "", async () => {});
    if (hit("planner")) return agent().open(week, el.dataset.srPlanner);
    if (hit("all")) return run("Approving…", "", async () => {
      let ok = 0; const ready = data.stores.filter((s) => s.status === "ready");
      for (const s of ready) try { await save(s, s.approve_hours); ok++; } catch (error) { errors[s.wallet_id] = error.message; }
      status = ok === ready.length ? plural(ok, "store") + " approved." : ok + " of " + ready.length + " approved. The others say why below.";
    });
    if (hit("choice")) { const s = find(el.dataset.srChoice); if (!el.dataset.closed) return approve(s, Number(el.dataset.hours)); return run("Redrafting " + s.name + "…", s.wallet_id, async () => { closed[s.wallet_id] = [...new Set([...s.this_week.closed_dates, ...el.dataset.closed.split(",")])]; }); }
    if (hit("unclose")) { const id = el.dataset.srUnclose; return run("Redrafting…", id, async () => { closed[id] = []; }); }
    if (hit("day")) { const q = data.shared_closed.find((x) => x.date === el.dataset.srDay); return answer(q.date, Object.fromEntries(q.stores.map((s) => [s.wallet_id, el.dataset.pick]))); }
    if (hit("reask")) { const q = data.shared_closed.find((x) => x.date === el.dataset.srReask); return answer(q.date, Object.fromEntries(changeable(q).map((s) => [s.wallet_id, null]))); }
    if (hit("person")) {
      const email = el.dataset.srPerson, on = el.getAttribute("aria-checked") !== "true"; delete errors.people;
      return run("Saving…", "", async () => { try { people = await agent().api("sunday_recipients", { email, on }); status = email + (on ? " will get the Sunday email." : " will not get the Sunday email."); } catch (error) { errors.people = error.message; } });
    }
    if (hit("cancel")) { delete asking[el.dataset.srCancel]; return render(); }
    if (hit("change")) { const s = find(el.dataset.srChange); return run("Reopening " + s.name + "…", s.wallet_id, () => agent().api("reopen", { wallet_id: s.wallet_id, run_id: s.run.id, revision: s.run.revision })); }
    if (hit("copy")) { const text = document.getElementById("msg-" + el.dataset.srCopy).value; navigator.clipboard.writeText(text).then(() => { el.textContent = "Copied"; }, () => { el.textContent = "Select the text and copy it"; }); }
  });
  page.addEventListener("submit", (event) => {
    event.preventDefault(); const form = event.target;
    if (form.dataset.srShared) { const picks = split[form.dataset.srShared]; return picks && answer(form.dataset.srShared, picks); }
    if (form.dataset.srReason) { const id = form.dataset.srReason, reason = form.elements.reason.value.trim(); if (!reason) return; asking[id].reason = reason; return approve(find(id), asking[id].hours, reason); }
    const s = find(form.dataset.srSet); try { return approve(s, C.checkHours(s, form.elements.hours.value)); } catch (error) { errors[s.wallet_id] = error.message; render(); }
  });
  page.addEventListener("input", (event) => {
    const t = event.target;
    if (t.name === "hours") typed[t.form.dataset.srSet] = t.value; if (t.name === "reason") asking[t.form.dataset.srReason].reason = t.value;
    if (t.type === "radio") (split[t.form.dataset.srShared] ??= {})[t.name] = t.value;
    if (t.dataset.srMessage) { const m = C.messages(data.stores).find((x) => x.key === t.dataset.srMessage); edits[m.key] = { base: m.text, text: t.value }; }
  });
  function reset() { ticket++; data = null; failure = status = busy = ""; people = null; for (const o of [closed, opened, split, errors, asking, typed, edits]) for (const k of Object.keys(o)) delete o[k]; page.innerHTML = ""; }
  async function open(start) {
    reset(); scope = agent().scope(); week = start; switchTab("sunday-review"); render();
    const from = scope;
    try { await load(); } catch (error) { failure = error.message; }
    render();
    // Owners also choose who else gets the email, from the people they gave access. If that cannot be read, the review works without it.
    const setting = await agent().api("sunday_recipients", {}).catch(() => null);
    if (from === scope && data && setting) { people = setting; render(); }
  }
  // Another person or store group signed in: nothing from the last one may stay on the page.
  window.addEventListener("fran:location", () => { if (scope !== null && scope !== agent().scope()) { scope = null; reset(); } });
  document.addEventListener("click", (event) => { if (event.target.closest("[data-sr-open]")) open(agent().week()); });
  window.FranSundayReview = { open };
})();
