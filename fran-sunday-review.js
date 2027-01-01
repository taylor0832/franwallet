/* The labor plan: one set of screens for every planning button in the wallet. The plan for the week (every store, or the one it was opened from), the month, and the review in four steps:
   last week, sales, hours day by day, and the messages for area managers. Copy only: nothing here sends anything. The server says who may see it. Every choice is a visible button. No dropdowns or folded sections. */
(() => {
  "use strict";
  const E = escapeHtml, C = window.FranSundayReviewCore, D = window.FranSundayHours, H = C.hours, money = C.money, page = document.createElement("section");
  page.id = "page-sunday-review"; page.className = "page";
  document.querySelector("#view-wallet .main").append(page);
  // choice: what this person set for each store. closed and opened hold their open and closed answers, which the server also keeps with the week.
  // whole is every store the server sent; data is the same for the store on screen (only), or whole when that is empty. later is the week after a finished one, which holds what happened.
  let whole = null, only = "", later = null, month = null, goals = {}, week = "", data = null, busy = "", failure = "", scope = null, ticket = 0, status = "", saving = Promise.resolve(), unsaved = false, tab = "1";
  const choice = {}, closed = {}, opened = {}, typed = {}, editing = {}, scopes = {}, errors = {}, asking = {}, edits = {}, timers = {};
  const known = (v, f) => (v === null || v === undefined ? '<span class="sr-unknown">Not known yet</span>' : E(f(v))), big = (v) => Number(H(v)).toLocaleString("en-US");
  // Asked once per signed-in person. Only a clear yes opens the plan. A check that fails is tried once more by itself. If that fails too it is not an answer, so the next one asks again.
  let asked = null, askedFor = null, held = null;
  const person = () => agent().scope().split(":")[0];
  function access() {
    const who = person(); if (!who) return Promise.resolve("no");
    if (askedFor !== who) { askedFor = who; const ask = () => agent().api("sunday_access"); asked = ask().catch(() => new Promise((go) => setTimeout(go, 800)).then(ask)).then((r) => (r?.on === true ? "yes" : "no"), () => { if (askedFor === who) askedFor = null; return "failed"; }); }
    return asked;
  }
  const shift = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  // The operator's own calendar day: Sunday evening in the US is already Monday in UTC.
  const today = () => { const n = new Date(); return [n.getFullYear(), String(n.getMonth() + 1).padStart(2, "0"), String(n.getDate()).padStart(2, "0")].join("-"); };
  const nextMonday = () => shift(today(), (8 - new Date().getDay()) % 7 || 7), isOver = (start) => shift(start, 5) < today();
  const agent = () => window.FranLaborAgent, find = (id) => whole.stores.find((s) => s.wallet_id === id), plural = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s"), of = (id) => (choice[id] ??= { sales: null, pace: {} });
  const when = (v) => (v ? new Date(v).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "not read yet"), signed = (v) => (Math.abs(v) < 0.05 ? "same" : (v > 0 ? "+" : "−") + H(Math.abs(v))), off = () => (busy ? " disabled" : "");
  const draft = (s) => C.draftOf(s, of(s.wallet_id)), problem = (key) => (errors[key] ? '<p class="sr-error" role="alert">' + E(plainly(errors[key])) + "</p>" : ""), sum = (a) => a.reduce((x, y) => x + y, 0);

  // A manager's message waits for all their stores, so it is built from every store even when one is on screen.
  const notes = () => { const m = C.messages(whole.stores, whole.viewer); if (!only) return m; const name = data.stores[0].name, has = (x) => x.stores.includes(name); return { ready: m.ready.filter(has), held: m.held.filter(has), own: m.own.filter((n) => n === name) }; };
  const show = (id) => { only = id; data = C.scopeTo(whole, only); };

  // next is [tab, label, done]: the one way on. It stands out only once this step needs nothing more.
  const step = (n, title, lead, body, next) => '<section class="sr-step" id="sr-step-' + n + '" tabindex="-1" aria-labelledby="sr-h-' + n + '"><header><h2 id="sr-h-' + n + '">' + E(title) + "</h2>" + (lead ? "<p>" + E(lead) + "</p>" : "") + "</header>" + body + (next ? '<div class="sr-next"><button type="button" class="btn ' + (next[2] ? "btn-primary" : "btn-ghost") + '" data-sr-goto="' + next[0] + '">' + next[1] + " →</button></div>" : "") + "</section>";

  // Step 1
  function lastWeek() {
    const l = data.summary.last_week, stores = data.stores, start = stores[0].last_week.start, end = stores.map((s) => s.last_week.end).sort().at(-1), late = stores.filter((s) => s.last_week.unapproved_entries), parts = l.labor_parts;
    const out = (what, names) => (names.length ? what + " leave" + (what === "Labor" ? "s" : "") + " out " + C.list(names) + "." : ""), PARTS = [["crew", "Crew pay"], ["salary", "Manager salary"], ["other", "Payroll tax and delivery"]];
    const gap = l.variance === null ? "" : Math.abs(l.variance) < 0.05 ? "on schedule" : H(Math.abs(l.variance)) + (l.variance > 0 ? " over" : " under") + " the " + big(l.scheduled_hours) + " scheduled";
    const figure = (label, value, note) => "<div><dt>" + label + "</dt><dd>" + value + "</dd><p>" + E(note) + "</p></div>", short = C.shortWeek(stores);
    const notes = [...stores.filter((s) => s.last_week.missing_sales.length).map((s) => s.name + " has no saved sales for " + C.days(s.last_week.missing_sales) + "."), out("Sales", l.sales_left_out.filter((n) => !stores.find((s) => s.name === n).last_week.missing_sales.length)), out("Labor", l.labor_left_out)];
    const wrong = sum(stores.map((s) => s.last_week.problem_entries)), unread = sum(stores.map((s) => s.last_week.breaks_not_read));
    if (wrong) notes.push(plural(wrong, "timesheet entry", "timesheet entries") + " left out, such as a missed clock-out."); if (unread) notes.push("Breaks were not read for " + plural(unread, "entry", "entries") + ", so hours may be slightly high.");
    const row = (s) => { const w = s.last_week, v = w.variance; return '<tr><th scope="row">' + E(s.name) + '</th>' + cell("Sales", w.sales, money) + cell("Worked", w.worked_hours, H) + cell("Scheduled", w.scheduled_hours, H) + '<td data-label="Difference" class="' + (v > D.LIMITS.over ? "sr-over" : "") + '">' + known(v, signed) + "</td>" + cell("Labor", w.labor_percent, pct) + cell("Timesheets to approve", w.unapproved_entries, (n) => n || "None") + "</tr>"; };
    return step(1, "Last week, " + C.span(start, end), "", (short ? '<p class="sr-callout">' + E(short) + "</p>" : "") + '<dl class="sr-figures">' + figure("Sales", known(l.sales, money), "") + figure("Hours worked", known(l.worked_hours, big), gap) + figure("Labor", known(l.labor_percent, (x) => x + "%"), l.goal_percent === null ? "" : "goal " + H(l.goal_percent) + "%" + (l.labor_estimated ? ", estimate" : "")) + "</dl>" +
      (parts ? '<div class="sr-split"><div class="sr-bar" aria-hidden="true">' + PARTS.map(([k]) => '<i class="' + k + '" style="flex-grow:' + parts[k].percent + '"></i>').join("") + "</div><ul>" + PARTS.map(([k, name]) => '<li><i class="' + k + '" aria-hidden="true"></i><span>' + name + "</span> <b>" + parts[k].percent + "%</b> <small>" + E(money(parts[k].cost)) + "</small></li>").join("") + "</ul></div>" : "") +
      (stores.length === 1 ? "" : table(["Store", "Sales", "Worked", "Scheduled", "Difference", "Labor", "Timesheets to approve"], C.byOverrun(stores).map(row).join(""))) +
      (late.length ? '<p class="sr-note"><b>' + plural(l.unapproved_entries, "timesheet entry is", "timesheet entries are") + " not approved</b> at " + E(C.list(late.map((s) => s.name + " (" + s.last_week.unapproved_entries + ")"))) + ". Hours can still change. Each manager's message asks for theirs.</p>" : "") + (notes.filter(Boolean).length ? '<p class="sr-note">' + E(notes.filter(Boolean).join(" ")) + "</p>" : ""), ["2", "Next: sales", true]);
  }

  // One question for every store that left the same day empty. A store can still be answered on its own. An approved week keeps its answer until it is reopened.
  const changeable = (q) => [...q.closed, ...q.open].filter((s) => find(s.wallet_id).status !== "approved");
  function dayQuestions() {
    return (data.shared_closed || []).map((q) => {
      const names = (l) => E(C.list(l.map((s) => s.name))), day = E(C.dayOf(q.date)), said = [q.open.length ? "<b>Open " + day + ":</b> " + names(q.open) + "." : "", q.closed.length ? "<b>Closed " + day + ":</b> " + names(q.closed) + "." : ""].filter(Boolean).join(" ");
      const answered = said ? '<p class="sr-answered">' + said + (changeable(q).length ? ' <button type="button" class="sr-link" data-sr-reask="' + q.date + '"' + off() + ">Change</button>" : "") + "</p>" : "";
      if (!q.stores.length) return answered;
      const all = [...q.stores, ...changeable(q)].sort((x, y) => x.name.localeCompare(y.name)), many = all.length > 1, said1 = (id) => (q.open.some((x) => x.wallet_id === id) ? "open" : q.closed.some((x) => x.wallet_id === id) ? "closed" : "");
      const pick = (id, value, label) => '<button type="button" class="sr-pick" id="day-' + value + "-" + q.date + "-" + E(id) + '" aria-pressed="' + (said1(id) === value) + '" data-sr-day="' + q.date + '" data-pick="' + value + '" data-store="' + E(id) + '"' + off() + ">" + label + "</button>";
      return '<div class="sr-ask"><h3>' + E(q.question) + "</h3><p>They have no published shifts that day. Sales and hours both depend on the answer.</p>" + '<div class="sr-actions"><button type="button" class="btn btn-primary" data-sr-day="' + q.date + '" data-pick="open"' + off() + ">" + (many ? "All open" : "Open") + '</button><button type="button" class="btn btn-ghost" data-sr-day="' + q.date + '" data-pick="closed"' + off() + ">" + (many ? "All closed" : "Closed") + "</button></div>" +
        (many ? '<p class="sr-or">Or answer for one store:</p><div class="sr-rows">' + all.map((x) => '<div class="sr-row"><span>' + E(x.name) + '</span><span class="sr-picks" role="group" aria-label="' + E(x.name) + '">' + pick(x.wallet_id, "open", "Open") + pick(x.wallet_id, "closed", "Closed") + "</span></div>").join("") + "</div>" : "") + "</div>";
    }).join("");
  }

  // Step 2
  function paceQuestions() {
    return C.noCompare(data.stores).map((g) => {
      const now = (s) => of(s.wallet_id).pace[g.date] ?? 1, all = new Set(g.stores.map(now)), one = all.size === 1 ? [...all][0] : null, set = g.stores.some((s) => g.date in of(s.wallet_id).pace), n = g.stores.length;
      const why = g.holiday ? (n === data.stores.length && n > 1 ? "Every store" : n > 3 ? n + " stores" : C.list(g.stores.map((s) => s.name))) + (n > 1 && !(n === data.stores.length) ? " were" : " was") + " closed or took almost nothing on this date last year." : "The matching " + C.days([g.date]) + " last year was " + C.dayOf(g.last_date).split(", ")[1] + ", when " + (n > 3 ? n + " stores" : C.list(g.stores.map((s) => s.name))) + " took almost nothing.";
      const chosen = g.stores.some((s) => s.wallet_id === scopes[g.date]) ? scopes[g.date] : "", at = chosen ? now(find(chosen)) : set ? one : null, label = (v) => (C.PACE.find((x) => x[0] === v) || [0, Math.round(v * 100) + "%"])[1];
      const chip = (id, name, value) => '<button type="button" class="sr-chip" id="scope-' + g.date + "-" + E(id) + '" aria-pressed="' + (chosen === id) + '" data-sr-scope="' + g.date + '" data-store="' + E(id) + '">' + E(name) + (value ? " <small>" + E(value) + "</small>" : "") + "</button>";
      return '<div class="sr-ask"><h3>How busy will ' + E(C.dayOf(g.date)) + " be?</h3><p>" + E(why) + " So there is nothing to compare it with.</p>" +
        (n > 1 ? '<div class="sr-chips" role="group" aria-label="Which stores">' + chip("", "All " + n + " stores", "") + g.stores.map((s) => chip(s.wallet_id, s.name, now(s) === 1 ? "" : label(now(s)))).join("") + "</div>" : "") +
        '<div class="sr-actions" role="group" aria-label="How busy ' + E(C.dayOf(g.date)) + ' will be">' + C.PACE.map(([v, text]) => '<button type="button" class="sr-pick" id="pace-' + g.date + "-" + v * 100 + '" aria-pressed="' + (at === v) + '" data-sr-pace="' + v + '" data-date="' + g.date + '"' + (chosen ? ' data-store="' + E(chosen) + '"' : "") + off() + ">" + text + "</button>").join("") + "</div></div>";
    }).join("");
  }
  function sales() {
    const all = data.stores.filter((s) => s.this_week.sales || s.approved?.sales).map((s) => ({ s, d: draft(s) })), left = data.stores.filter((s) => !all.some((x) => x.s === s));
    const row = ({ s, d }) => {
      const id = s.wallet_id, mine = of(id).sales !== null, done = d.group === "approved", bad = errors["sales" + id], f = C.figures(s, d, of(id));
      if (!d.sales) return "";
      return '<tr><th scope="row"><label for="sales-' + E(id) + '">' + E(s.name) + "</label></th><td>" + (done ? E(money(d.sales.used)) : '<span class="sr-money">$<input id="sales-' + E(id) + '" data-sr-sales="' + E(id) + '" inputmode="numeric" autocomplete="off" value="' + E(typed[id] ?? Math.round(d.sales.used).toLocaleString("en-US")) + '"' + (bad ? ' aria-invalid="true"' : "") + "></span>" + (mine ? '<button type="button" class="sr-link" data-sr-reset="' + E(id) + '">Back to ' + E(money(d.sales.start)) + "</button>" : "") + problem("sales" + id)) +
        '</td><td class="sr-wide">' + (done ? "Approved" : Math.round(d.sales.high - d.sales.low) < 50 ? "One estimate" : E(money(d.sales.low) + " and " + money(d.sales.high))) + "</td><td>" + known(d.guide?.hours, H) + "</td><td>" + known(f.hours, H) + "</td><td>" + known(f.percent, (x) => x + "%") + "</td></tr>";
    };
    const priced = all.filter((x) => x.d.sales), t = C.weekRows(priced.map((x) => x.s), choice).total;
    const total = '<tr class="sr-total"><th scope="row">All ' + priced.length + "</th><td>" + E(money(t.sales)) + '</td><td class="sr-wide"></td><td>' + E(big(t.guide)) + "</td><td>" + known(t.hours, big) + "</td><td>" + known(t.percent, (x) => x + "%") + "</td></tr>";
    return step(2, "Sales you expect, " + C.span(data.stores[0].this_week.start, data.stores.map((s) => s.this_week.end).sort().at(-1)), "These are starting numbers. About half the time, one store’s ordinary week lands 15% or more away from its number, so change any you know better. The hours follow.", dayQuestions() + paceQuestions() +
      (priced.length ? '<table class="sr-table"><thead><tr><th scope="col">Store</th><th scope="col">Expected sales</th><th scope="col" class="sr-wide">Its two estimates</th><th scope="col">Goal hours</th><th scope="col">Recommended</th><th scope="col">Labor</th></tr></thead><tbody>' + priced.map(row).join("") + (priced.length > 1 ? total : "") + "</tbody></table>" : "") +
      (left.length ? '<p class="sr-note">No starting number for ' + E(C.list(left.map((s) => s.name))) + ". The plan says what is missing.</p>" : "") + (unsaved ? '<p class="sr-note">These answers last only while this page is open.</p>' : ""), ["3", "Next: hours", !(data.shared_closed || []).some((q) => q.stores.length)]);
  }

  // Step 3
  const TEXT = {
    judgment: ["Needs your judgment", "Each of these is your call. Pick what fits, then approve that store.", ""], trim: ["Add the day, trim the longest days", "Covering the day takes the week over what its sales pay for, so the difference comes off the longest days, half an hour at a time.", "Approve these"],
    add: ["Just add the day", "The rest of the week stands as published.", "Approve these"], fresh: ["Drafted from the usual week", "Nothing is published yet, so these start from what each store usually runs.", "Approve these"], ready: ["Right as published", "Every open day is covered and the week is near what its sales pay for.", "Approve these"],
    waiting: ["Waiting on your answer", "Say whether the day is open, and these are drafted to match."], missing: ["Not planned yet", "Something these stores need is not saved."], approved: ["Approved", ""] };
  function strip(s, d, still = false) {
    const id = s.wallet_id, edit = editing[id], w = s.this_week, marked = w.closed_dates;
    return '<ol class="sr-days">' + w.days.map((day, i) => {
      if (!day.usually_open && !day.hours && !d.days[i]) return "";
      const was = day.hours ?? 0, gap = w.published_hours !== 0 && d.uncovered.includes(i), name = '<span class="sr-day">' + day.day.slice(0, 3) + "</span>";
      if (!day.open) return '<li class="closed">' + name + "<b>Closed</b>" + (marked.includes(day.date) && d.group !== "approved" && !still ? '<button type="button" class="sr-link" data-sr-openday="' + E(id) + '" data-date="' + day.date + '"' + off() + ">Undo</button>" : "<small>&nbsp;</small>") + "</li>";
      return '<li class="' + (gap ? "gap" : "") + '">' + name + (edit ? '<input id="day-' + E(id) + "-" + i + '" data-sr-dayhours="' + E(id) + '" data-i="' + i + '" inputmode="decimal" autocomplete="off" aria-label="' + day.day + ' hours" value="' + E(edit[i]) + '">' : "<b>" + E(H(d.days[i])) + "</b>") + "<small>" + (!w.published_hours ? "" : gap && !was ? "was empty" : gap ? "was " + H(was) : signed(d.days[i] - was)) + "</small></li>";
    }).join("") + "</ol>";
  }
  const extra = (s, d, o) => { const n = C.optionNote(s, d, o); return n ? ", " + n : ""; };
  function card({ s, d }) {
    const id = E(s.wallet_id), ask = asking[s.wallet_id], done = d.group === "approved", w = s.this_week, change = !w.published_hours || d.hours === null ? null : Math.round((d.hours - w.published_hours) * 10) / 10;
    const head = '<header><h4 id="srh-' + id + '">' + E(s.name) + "</h4>" + (d.hours === null || d.hours === undefined ? "" : "<p><b>" + E(H(d.hours)) + " hours</b>" + (w.published_hours === 0 && d.group !== "approved" ? " <span>nothing published yet</span>" : change === null ? "" : " <span>" + (Math.abs(change) < 0.05 ? "as published" : signed(change) + " from published") + "</span>") + (d.percent === null ? "" : " <span>labor near " + d.percent + "%</span>") + "</p>") + "</header>", open = '<section class="sr-store" id="sr-' + id + '" tabindex="-1" aria-labelledby="srh-' + id + '">';
    if (d.group === "missing") return open + head + "<p>" + E(C.explain(d.reasons)) + "</p></section>";
    if (d.group === "waiting") return open + head + problem(s.wallet_id) + "</section>";
    const compared = d.options.some((o) => o.key === "recent");
    const options = d.options.length && !done ? '<fieldset class="sr-options"><legend class="sr-hide">Choose for ' + E(s.name) + "</legend>" + d.options.map((o, i) => '<label class="' + (d.picked?.key === o.key ? "on" : "") + '"><input type="radio" id="opt-' + id + "-" + o.key + '" name="opt-' + id + '" data-sr-option="' + id + '" value="' + o.key + '"' + (d.picked?.key === o.key ? " checked" : "") + off() + "><span><b>" + E(o.label) + "</b>" + (i === 0 && !compared ? " <em>Suggested</em>" : "") + "<small>" + E(H(o.hours)) + " hours" + (o.percent === null ? "" : ", labor near " + o.percent + "%") + E(extra(s, d, o)) + "</small></span></label>").join("") + "</fieldset>" : "";
    const notes = done ? [] : [C.workNote(d), C.unreachable(s, d), d.budget > d.hours + 0.5 ? "This is " + H(d.budget - d.hours) + " under the store's minimum crew of " + H(d.budget) + ". The manager is told there is room for more." : "", d.guide.rule === "maximum" ? "The plan stops at this store's saved maximum of " + H(d.guide.hours) + " hours." : ""].filter(Boolean);
    const touched = d.edited || editing[s.wallet_id] || d.picked, ready = d.group === "judgment" && (d.picked || d.edited) ? '<button class="btn btn-primary" data-sr-approve="' + id + '"' + off() + ">Approve " + E(H(d.hours)) + " hours</button>" : "", actions = done ? '<button class="btn btn-ghost" data-sr-change="' + id + '"' + off() + ">Change</button>" : ask ? "" : ready + (editing[s.wallet_id] ? '<button class="btn btn-ghost" data-sr-done="' + id + '">Done editing</button>' : '<button class="btn btn-ghost" data-sr-edit="' + id + '"' + off() + ">Edit days</button>") + (touched ? '<button class="btn btn-ghost" data-sr-undo="' + id + '"' + off() + ">Undo</button>" : "");
    const why = ask ? '<form class="sr-why" data-sr-reason="' + id + '"><label for="why-' + id + '"><b>' + E(H(d.hours)) + " hours puts labor near " + d.percent + "%, above the " + E(H(s.goal_percent)) + '% goal. Why is it right this week?</b></label><input id="why-' + id + '" name="reason" maxlength="300" required value="' + E(ask.reason || "") + '" placeholder="For example, training two new bakers"><div class="sr-actions"><button class="btn btn-primary"' + off() + ">Approve " + E(H(d.hours)) + ' hours</button><button type="button" class="btn btn-ghost" data-sr-cancel="' + id + '">Cancel</button></div></form>' : "";
    return open + head + (d.reasons.length ? '<p class="sr-reason">' + E(d.reasons.join(" ")) + "</p>" : "") + options + (d.days ? strip(s, d) : "") + notes.map((n) => '<p class="sr-note">' + E(n) + "</p>").join("") + (actions ? '<div class="sr-actions">' + actions + "</div>" : "") + why + problem(s.wallet_id) + "</section>";
  }
  function hoursStep(groups) {
    const total = data.stores.length, done = groups.find((g) => g.key === "approved")?.stores.length || 0, lead = groups.find((g) => TEXT[g.key][2] || g.key === "waiting")?.key, look = (g) => '<button class="btn ' + (g.key === lead ? "btn-primary" : "btn-ghost") + '"';
    return step(3, "Hours, day by day", done === total ? "Every store is approved." : done ? done + " of " + total + " stores approved. The change from the published schedule is under each day." : "The change from the published schedule is under each day.", groups.map((g) => {
      const [title, lead, verb] = TEXT[g.key], n = g.stores.length, unpicked = g.key === "judgment" ? g.stores.filter((x) => !x.d.picked && !x.d.edited).length : 0;
      return '<div class="sr-group ' + g.key + '"><div class="sr-ghead"><div><h3>' + title + " <span>" + n + "</span></h3>" + (lead ? "<p>" + lead + "</p>" : "") + (unpicked ? "<p>" + plural(unpicked, "store still needs", "stores still need") + " a pick." + "</p>" : "") + "</div>" + (verb ? look(g) + ' data-sr-group="' + g.key + '"' + off() + ">" + (n === 1 ? "Approve this store" : verb + " " + n) + "</button>" : g.key === "waiting" ? look(g) + ' data-sr-goto="2">Answer now</button>' : "") + "</div>" + g.stores.map(card).join("") + "</div>";
    }).join("") + '<p class="sr-note">Shifts and names are set in When I Work. <a class="sr-link" href="https://app.wheniwork.com/" target="_blank" rel="noopener noreferrer">Open When I Work</a></p>', ["4", "Next: messages", groups.every((g) => ["approved", "missing"].includes(g.key))]);
  }

  // Step 4
  function messages() {
    const m = notes(), box = (x) => { const e = edits[x.key], text = e && e.base === x.text ? e.text : x.text; return '<div class="sr-message"><label for="msg-' + E(x.key) + '"><b>' + E(x.to || x.stores[0]) + "</b> <span>" + E(x.to ? C.list(x.stores) : "to the manager") + '</span></label><textarea id="msg-' + E(x.key) + '" data-sr-message="' + E(x.key) + '" rows="' + (text.split("\n").length + 3) + '">' + E(text) + '</textarea><button class="btn btn-ghost" data-sr-copy="' + E(x.key) + '">Copy message</button></div>'; };
    const waiting = m.held.map((x) => "<li><b>" + E(x.to || x.stores[0]) + "</b> " + E(x.to ? "waits for " + C.list(x.left) : "waits for your approval") + "</li>").join("");
    return step(4, "Messages for your area managers", "Edit anything, then copy it into a text or email. FranWallet does not send these.", m.ready.map(box).join("") + (waiting ? '<ul class="sr-held">' + waiting + "</ul>" : "") + (m.own.length ? '<p class="sr-note"><b>Your own stores:</b> ' + E(C.list(m.own)) + ". No message needed.</p>" : "") + (owned().length ? '<p class="sr-note"><button type="button" class="sr-link" data-sr-goto="setup">Change who each message is for</button></p>' : ""), m.held.length && !m.ready.length ? ["3", "Approve hours first", true] : null);
  }
  const owned = () => data.stores.filter((s) => (data.owner_of || []).includes(s.wallet_id));
  function settings() {
    return step("setup", "Set up", "The area manager's name goes on the message, and stores with the same name share one. A normal day's crew fills an open day that has under " + D.LIMITS.thin + " hours.", '<div class="sr-settings">' + owned().map((s) => { const id = E(s.wallet_id); return '<form class="sr-row" data-sr-store="' + id + '"><span>' + E(s.name) + '</span><label>Area manager <input id="mgr-' + id + '" name="manager_name" maxlength="120" autocomplete="off" value="' + E(typed["mgr" + s.wallet_id] ?? s.manager ?? "") + '"></label><label>Normal day <input id="norm-' + id + '" name="normal_day_hours" inputmode="decimal" autocomplete="off" value="' + E(typed["norm" + s.wallet_id] ?? H(s.this_week.normal_day_hours)) + '"> hours</label><button class="btn btn-ghost"' + off() + ">Save</button>" + problem("store" + s.wallet_id) + "</form>"; }).join("") + "</div>" + (only ? goalForm() : ""));
  }
  // What the old planner let an owner change for one store. Each figure is saved as typed; anything not listed here stays as it was.
  const GOALS = [["target_labor_percent", "Labor goal", "% of sales, with wages, manager salary, payroll tax and delivery", 1, 100], ["minimum_hours", "Minimum crew", "hours a week, the fewest the plan will ever use", 0, 1000], ["weekly_salaried_cost", "Manager salary", "dollars a week charged to this store", 0, 20000], ["weekly_shared_leadership_cost", "Shared leadership", "dollars a week, blank if none", 0, 20000], ["salaried_schedule_hours", "Salaried hours", "hours a week the manager is on the schedule", 0, 200]];
  function goalForm() {
    const c = goals[only], key = "goals" + only; if (!c) return problem(key) || '<p class="sr-note" role="status">Reading the labor goal…</p>';
    return '<form class="sr-goals" data-sr-goals="' + E(only) + '"><h3>Labor goal and costs</h3>' + GOALS.map(([k, label, note]) => '<label for="goal-' + k + '"><span><b>' + label + "</b><small>" + note + '</small></span><input id="goal-' + k + '" name="' + k + '" inputmode="decimal" autocomplete="off" value="' + E(typed[k + only] ?? c[k] ?? "") + '"></label>').join("") + '<div class="sr-actions"><button class="btn btn-primary"' + off() + ">Save goal and costs</button></div>" + problem(key) + '<p class="sr-note">Crew pay per hour comes from Gusto pay runs. Weeks already approved keep their figures.</p></form>';
  }
  async function readGoals() {
    if (!only || goals[only] || !owned().length) return; const id = only, from = scope;
    try { const row = (await agent().api("portfolio", { week_start: week })).locations.find((x) => x.wallet.id === id); if (from !== scope) return; if (!row) throw Error("This store's labor goal could not be read. Choose Refresh to try again."); goals[id] = row.config; } catch (error) { if (from !== scope) return; errors["goals" + id] = error.message; }
    if (tab === "setup") render();
  }
  function sources() {
    const s = data.sources, b = data.stores.map((x) => x.this_week.basis).filter(Boolean), saved = data.stores.filter((x) => x.last_week.labor_basis === "estimate"), dated = saved.map((x) => x.last_week.labor_basis_as_of).filter(Boolean).sort()[0], paid = data.stores.map((x) => x.last_week.labor_pay_dates).filter(Boolean);
    return step("about", "About these numbers", "", '<ul class="sr-sources">' + [
      "Sales: net sales from the Crumbl dashboard, saved daily. Last saved " + when(s.sales_read_at) + ".", "Hours and shifts: When I Work, with unpaid breaks taken out of both. Schedule last read " + when(s.schedule_read_at) + ", timesheets " + when(s.hours_read_at) + ".",
      "Expected sales: the last four weeks, with the newest counting most" + (b.some((x) => x.last_year_week) ? ", averaged with the same week last year adjusted for this year's trend. Last year can move the figure only so far from recent weeks" : "; last year's matching week is not saved well enough to use") + ". In a week with a closed day, only the open days are measured. Real weeks often land outside both estimates, so treat this as a starting point and look again once Monday's sales are in.",
      "Goal hours: what expected sales pay for at the store's labor goal, never below its minimum crew or above its saved maximum.",
      ...(paid.length ? ["Labor: crew pay per hour from Gusto pay dates " + C.span(paid.map((d) => d.start).sort()[0], paid.map((d) => d.end).sort().at(-1)) + ", without tips, employer taxes or salaried people. Shifts worked by a salaried manager count as hours but add no crew pay. The store's saved manager salary and its saved percent of sales for payroll tax and delivery are added, so it compares with the full labor goal."] : []),
      ...(saved.length ? ["Labor marked estimate uses the store's saved hourly cost" + (dated ? ", some of it from " + C.span(dated, dated).split("–")[0] : "") + ", because no recent payroll is saved."] : []),
      "A week with nothing published starts from the store's usual week: the middle of its last three schedules that covered every open day.", "Recent hours: timesheets from the last three weeks worked on every open day, so holiday weeks and weeks with a missed clock-out are skipped. A draft more than " + D.LIMITS.light + "% under them is always your choice.", "An open day with under " + D.LIMITS.thin + " hours counts as uncovered. A week more than " + D.LIMITS.over + " hours over what its sales pay for is trimmed or needs your judgment.",
      ...(data.closed_stores.length ? ["Left out: " + data.closed_stores.map((x) => x.name + " (" + x.reason + ")").join(", ") + "."] : []), ...(data.not_set_up.length ? ["No labor settings yet: " + data.not_set_up.join(", ") + "."] : [])].map((x) => "<li>" + E(x) + "</li>").join("") + "</ul>");
  }
  /** The plan: every store, or one, for a week or a month. Read only, with one way on. */
  const turn = (attr, n, label, arrow) => '<button type="button" class="btn btn-ghost" ' + attr + '="' + n + '" aria-label="' + label + '"' + off() + ">" + arrow + "</button>";
  const cell = (label, v, f, why) => '<td data-label="' + label + '">' + (v === null || v === undefined ? '<span class="sr-unknown">' + (why || "Not known yet") + "</span>" : E(f(v))) + "</td>", shifts = (v) => (v ? H(v) : "None yet"), pct = (v) => v + "%";
  function head(title, line, move, next) {
    const way = (key, label) => '<button type="button" class="sr-pick" data-sr-goto="' + key + '" aria-pressed="' + (tab === key) + '"' + off() + ">" + label + "</button>";
    return '<div class="sr-head sr-plan"><div><h1 id="sr-h-plan">' + E(title) + "</h1><p>" + E(line) + '</p></div><div class="sr-actions">' + '<span class="sr-picks" role="group" aria-label="Show">' + way("plan", "Week") + way("month", "Month") + "</span>" + move + "</div></div>" + (next ? '<div class="sr-next">' + next + (owned().length ? '<button type="button" class="sr-link" data-sr-goto="setup">Set up</button>' : "") + "</div>" : "");
  }
  const go = (key, label) => '<button type="button" class="btn btn-primary" data-sr-goto="' + key + '">' + label + " →</button>", coming = '<button type="button" class="btn btn-primary" data-sr-coming>Plan the coming week →</button>', table = (cols, rows) => '<table class="sr-table sr-cards"><thead><tr>' + cols.map((c) => '<th scope="col">' + c + "</th>").join("") + "</tr></thead><tbody>" + rows + "</tbody></table>";
  const wrap = (body) => '<section class="sr-step" id="sr-step-' + tab + '" tabindex="-1" aria-labelledby="sr-h-plan">' + body + "</section>", storeLink = (s) => '<th scope="row"><button type="button" class="sr-link" data-sr-store="' + E(s.wallet_id) + '">' + E(s.name) + "</button></th>";
  const five = (list) => '<dl class="sr-figures sr-five">' + list.map(([label, value, note]) => "<div><dt>" + label + "</dt><dd>" + value + "</dd><p>" + E(note || "") + "</p></div>").join("") + "</dl>";
  // Server words a person cannot act on are said plainly, once for every store they stopped.
  const plainly = (m) => (/Location Pro/i.test(m) ? "Location Pro has ended there, so approvals cannot be saved. Your choices stay on this page. The owner can turn it back on under Plan & billing, then approve again." : m);
  function stopped() {
    const by = new Map(); for (const s of data.stores) if (errors[s.wallet_id]) { const m = plainly(errors[s.wallet_id]); by.set(m, [...(by.get(m) || []), s.name]); }
    return [...by].map(([m, names]) => '<p class="sr-error" role="alert">' + (data.stores.length > 1 ? "Not approved: " + E(C.list(names)) + ". " : "") + E(m) + "</p>").join("");
  }
  /** The one thing to do now, with its reason and its buttons: answer, choose, approve, then the messages. Each press brings up the next. */
  function first(groups) {
    const box = (k, h, why, buttons, link) => '<section class="sr-first" aria-labelledby="sr-first"><p class="sr-kicker">' + E(k) + '</p><h2 id="sr-first" tabindex="-1">' + E(h) + "</h2>" + (why ? "<p>" + E(why) + "</p>" : "") + stopped() + '<div class="sr-actions">' + buttons + (link ? '<button type="button" class="sr-link" data-sr-goto="' + link[0] + '">' + link[1] + "</button>" : "") + "</div></section>";
    const q = (data.shared_closed || []).find((v) => v.stores.length), calls = C.choices(groups), ready = C.clear(groups), done = groups.find((g) => g.key === "approved")?.stores || [], many = data.stores.length > 1;
    if (q) { const all = q.stores.length > 1, say = (pick, label, kind) => '<button type="button" class="btn ' + kind + '" data-sr-day="' + q.date + '" data-pick="' + pick + '"' + off() + ">" + (all ? "All " + label : "It is " + label) + "</button>"; return box("Start here", q.question, (all ? C.list(q.stores.map((s) => s.name)) + " have" : "It has") + " no shifts published that day. Sales and hours depend on the answer.", say("open", "open", "btn-primary") + say("closed", "closed", "btn-ghost"), all ? ["2", "Answer store by store"] : null); }
    if (calls.length) {
      const { s, d } = calls[0], id = E(s.wallet_id), set = d.edited, plainFirst = !d.options.some((o) => o.key === "recent");
      const pick = (o, i) => '<button type="button" class="sr-choice' + (i === 0 && plainFirst ? " on" : "") + '" data-sr-choose="' + id + '" data-key="' + o.key + '"' + off() + "><b>" + E(o.label) + "</b><span>" + (o.closed ? "Marks the day closed, " : "Approves ") + E(H(o.hours)) + " hours" + (o.percent === null ? "" : ", labor near " + o.percent + "%") + E(extra(s, d, o)) + "</span></button>";
      return box(calls.length > 1 ? calls.length + " stores need your choice" : "Your choice", s.name, set ? "You set " + H(d.hours) + " hours." : [...d.reasons, C.advice(s, d)].filter(Boolean).join(" "), set ? '<button type="button" class="btn btn-primary" data-sr-approve="' + id + '"' + off() + ">Approve " + E(H(d.hours)) + " hours</button>" : '<div class="sr-choices">' + d.options.map(pick).join("") + "</div>", ["3", "Set the days myself"]);
    }
    if (ready.length) { const t = C.weekRows(ready.map((x) => x.s), choice).total, one = ready.length === 1; return box(done.length ? "Almost done" : "Ready for you", one ? (many ? ready[0].s.name + " is" : "This week is") + " ready to approve" : ready.length + " stores are ready to approve", one ? C.storeLine(ready[0].s, ready[0].d) : "Every open day has a crew. " + big(t.hours) + " hours in all" + (t.percent === null ? "." : ", labor near " + t.percent + "%.") + " Each store’s hours and reason are below.", '<button type="button" class="btn btn-primary" data-sr-group="all"' + off() + ">" + (one ? "Approve " + E(H(ready[0].d.hours)) + " hours" : "Approve all " + ready.length) + "</button>", ["3", "Change a day"]); }
    if (!done.length) return box("Not ready yet", "There is nothing to plan yet", many ? "Each store below says what it is waiting for." : "", '<button type="button" class="btn btn-primary" data-sr-refresh' + off() + ">Check again</button>", null);
    const left = data.stores.filter((s) => s.status === "missing").map((s) => s.name), n = notes();
    return box("Done", left.length ? "Every store that can be planned is approved" : many ? "Every store is approved" : "This week is approved", (left.length ? C.list(left) + " cannot be planned yet. " : "") + (n.ready.length ? "The messages for your managers are written." : n.held.length ? "The manager’s message waits for their other stores." : ""), go("4", many ? "Get the messages" : "Get the message"), null);
  }
  /** After the first days of a week: how they compare with the plan, and the hours that would follow. It only suggests; each store is changed by hand. */
  function pace() {
    const m = C.midweek(whole.stores, choice); if (!m || !m.off) return "";
    const mine = m.rows.filter((r) => r.move && (!only || r.s.wallet_id === only)), much = Math.round(Math.abs(m.pace - 1) * 100) + "%", under = m.pace < 1, say = (r) => (r.move < 0 ? "about " + H(-r.move) + " fewer hours from " + m.from : "room for about " + H(r.move) + " more hours from " + m.from);
    const title = m.days + " ran " + much + (under ? " under" : " over") + " the plan", how = m.stores + " stores took " + money(m.took) + " against " + money(m.expected) + " expected. If the rest of the week runs the same way, ";
    const text = only ? (mine.length ? how + "this store sells about " + money(mine[0].sales) + ". That means " + say(mine[0]) + "." : "") : how + (mine.length ? (mine.length === 1 ? "one store’s hours no longer fit." : mine.length + " stores’ hours no longer fit.") : "every store’s hours still fit.");
    if (!text) return "";
    const act = only ? '<button type="button" class="btn btn-primary" data-sr-goto="3">Change the hours</button>' : mine.sort((a, b) => a.move - b.move).map((r) => '<button type="button" class="sr-choice" data-sr-store="' + E(r.s.wallet_id) + '"><b>' + E(r.s.name) + "</b><span>" + E(say(r).replace(/^./, (c) => c.toUpperCase())) + "</span></button>").join("");
    return '<section class="sr-first" aria-labelledby="sr-pace"><p class="sr-kicker">Suggestion, nothing has changed</p><h2 id="sr-pace">' + E(title) + "</h2><p>" + E(text) + "</p>" + (act ? '<div class="sr-actions">' + (only ? act : '<div class="sr-choices">' + act + "</div>") + "</div>" : "") + "</section>";
  }
  function plan() {
    const move = turn("data-sr-week", -7, "Previous week", "←") + turn("data-sr-week", 7, "Next week", "→"), dates = C.span(data.stores[0].this_week.start, data.stores.map((s) => s.this_week.end).sort().at(-1)), name = only ? data.stores[0].name + ", " + dates : "Labor plan, " + dates;
    if (later) {
      const { rows, total: t } = C.finished(C.scopeTo(later, only)), x = rows[0];
      if (only) return wrap(head(name, "This week is finished. Here is how it went.", move, coming) + (x ? five([["Sales", known(x.sales, money)], ["Hours worked", known(x.hours, H)], ["Scheduled hours", known(x.published, H)], ["Labor cost", known(x.cost, money)], ["Labor", known(x.percent, pct), x.s.goal_percent === null ? "" : "goal " + H(x.s.goal_percent) + "%"]]) : '<p class="sr-note">This store has no records for that week.</p>'));
      const cells = (r) => cell("Sales", r.sales, money) + cell("Hours worked", r.hours, big) + cell("Scheduled", r.published, big) + cell("Labor cost", r.cost, money) + cell("Labor", r.percent, pct);
      return wrap(head(name, "This week is finished. Here is how it went.", move, coming) + table(["Store", "Sales", "Hours worked", "Scheduled", "Labor cost", "Labor"], rows.map((r) => "<tr>" + storeLink(r.s) + cells(r) + "</tr>").join("") + (rows.length > 1 ? '<tr class="sr-total"><th scope="row">All ' + rows.length + "</th>" + cells(t) + "</tr>" : "")));
    }
    // The plan is finished first. The pace of the week speaks up once nothing else here waits for a person.
    const lead = () => (data.stores.every((s) => s.status === "approved" || s.status === "missing") && pace()) || first(C.grouped(data.stores, choice));
    const { rows, total: t } = C.weekRows(data.stores, choice), done = rows.filter((x) => x.d.group === "approved").length, all = done === rows.length, asks = rows.some((x) => x.d.group === "waiting"), settle = '<button type="button" class="sr-link" data-sr-goto="1">Review last week</button>';
    if (only) {
      const x = rows[0], s = x.s, d = x.d, change = x.published && x.hours !== null && d.group !== "missing" ? Math.round((x.hours - x.published) * 10) / 10 : null;
      return wrap(head(name, C.storeLine(s, d), move, settle) + lead() + five([["Expected sales", known(x.sales, money), d.sales && Math.round(d.sales.high - d.sales.low) >= 50 ? "its two estimates: " + money(d.sales.low) + " and " + money(d.sales.high) : ""], ["Recommended hours", known(x.hours, H), change === null ? "" : Math.abs(change) < 0.05 ? "as published" : signed(change) + " from published"],
        ["Published hours", x.published === null ? '<span class="sr-unknown">Not read yet</span>' : E(shifts(x.published)), "in When I Work"], ["Labor cost", known(x.cost, money), ""], ["Labor", known(x.percent, pct), s.goal_percent === null ? "" : "goal " + H(s.goal_percent) + "%"]]) + (x.draft.days ? strip(s, x.draft, true) : ""));
    }
    const cells = (r) => cell("Expected sales", r.sales, money) + cell("Recommended", r.hours, big) + cell("Published", r.published, (v) => (v ? big(v) : "None yet"), "Not read yet") + cell("Labor cost", r.cost, money) + cell("Labor", r.percent, pct);
    return wrap(head(name, all ? "Every store is approved." : done + " of " + rows.length + " stores approved." + (asks ? " Figures assume stores with an unanswered day are open." : ""), move, settle) + lead() +
      table(["Store", "Expected sales", "Recommended", "Published", "Labor cost", "Labor", "Status"], C.byNeed(rows).map((x) => "<tr>" + storeLink(x.s) + cells(x) + '<td class="sr-status"><b>' + E(x.d.group === "missing" ? "Not planned yet" : x.status) + "</b> " + E(x.d.group === "approved" ? "" : x.d.group === "waiting" ? C.blank(x.s) : C.storeLine(x.s, x.d).replace("This one needs your choice. ", "")) + "</td></tr>").join("") + (t.stores > 1 ? '<tr class="sr-total"><th scope="row">All ' + t.stores + "</th>" + cells(t) + "<td></td></tr>" : "")));
  }
  function monthPlan() {
    const m = month.key, title = (only ? data.stores[0].name + ", " : "Labor plan, ") + new Date(m + "-01T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" }), move = turn("data-sr-month", -1, "Previous month", "←") + turn("data-sr-month", 1, "Next month", "→");
    if (!month.weeks) return wrap(head(title, month.failure || "Reading each week…", move, month.failure ? '<button type="button" class="btn btn-primary" data-sr-goto="month">Try again</button>' : ""));
    const rows = month.weeks.map(({ start, over, review }) => {
      const r = C.scopeTo(review, only); if (!r.stores.length) return { start, end: shift(start, 5), status: "No records for this week." };
      if (over) { const { total } = C.finished(r); return { start, end: r.stores.map((s) => s.last_week.end).sort().at(-1), ...total, status: "Finished" }; }
      const { rows: list, total } = C.weekRows(r.stores, start === week ? choice : Object.fromEntries(r.stores.map((s) => [s.wallet_id, s.choice || {}]))), n = list.filter((x) => x.d.group === "approved").length, unread = list.every((x) => x.published === null);
      return { start, end: r.stores.map((s) => s.this_week.end).sort().at(-1), ...total, sales: total.stores ? total.sales : null, status: only ? list[0].status : unread ? "Published shifts are not in yet" : n + " of " + list.length + " approved" };
    });
    const have = rows.filter((x) => x.sales && x.cost !== null && x.cost !== undefined), sum4 = (k) => sum(have.map((x) => x[k])), t = have.length ? { sales: sum4("sales"), hours: sum4("hours"), cost: sum4("cost"), percent: Math.round((sum4("cost") / sum4("sales")) * 1000) / 10 } : {};
    const cells = (x) => cell("Sales", x.sales, money) + cell("Hours", x.hours, big) + cell("Labor cost", x.cost, money) + cell("Labor", x.percent, pct);
    return wrap(head(title, "Finished weeks show what happened. Coming weeks show the plan.", move, "") + table(["Week", "Sales", "Hours", "Labor cost", "Labor", "Status"], rows.map((x) => '<tr><th scope="row"><button type="button" class="sr-link" data-sr-weekof="' + x.start + '">' + E(C.span(x.start, x.end)) + "</button></th>" + cells(x) + '<td class="sr-status">' + E(x.status) + "</td></tr>").join("") + '<tr class="sr-total"><th scope="row">' + (have.length === rows.length ? "Whole month" : have.length + " of " + rows.length + " weeks") + "</th>" + cells(t) + "<td></td></tr>"));
  }
  /** Reads the weeks of a month. A finished week is read from the review of the week after it. */
  async function readMonth(key) {
    const mine = (month = { key, weeks: null }), from = scope, starts = C.monthWeeks(key).map((start) => ({ start, over: isOver(start) })); render();
    try { const need = [...new Set(starts.map((w) => (w.over ? shift(w.start, 7) : w.start)))], got = Object.fromEntries(await Promise.all(need.map(async (w) => [w, await agent().api("sunday_review", { week_start: w })]))); mine.weeks = starts.map((w) => ({ ...w, review: got[w.over ? shift(w.start, 7) : w.start] })); } catch (error) { mine.failure = error.message; }
    if (from === scope && month === mine && tab === "month") render();
  }
  const monthOf = (key, n) => { const d = new Date(key + "-15T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
  function progress(groups) {
    const asks = (data.shared_closed || []).some((q) => q.stores.length), done = groups.find((g) => g.key === "approved")?.stores.length || 0, m = notes();
    const on = (key) => (tab === key ? ' aria-current="step"' : ""), side = (key, label) => '<button type="button" class="sr-link" data-sr-goto="' + key + '"' + on(key) + ">" + label + "</button>";
    return '<nav class="sr-nav" aria-label="Steps"><ol>' + [["Last week", "ready to read"], ["Sales", asks ? "one answer needed" : "starting numbers set"], ["Hours", done + " of " + data.stores.length + " approved"], ["Messages", m.ready.length + " of " + (m.ready.length + m.held.length) + " ready"]].map(([a, b], i) => '<li><button type="button" data-sr-goto="' + (i + 1) + '"' + on(String(i + 1)) + "><b>" + (i + 1) + ". " + a + "</b><span>" + b + "</span></button></li>").join("") + '</ol><div class="sr-side">' + (owned().length ? side("setup", "Set up") : "") + side("about", "About these numbers") + "</div></nav>";
  }
  function render() {
    const active = document.activeElement, id = page.contains(active) ? active.id : "", caret = id && active.type !== "radio" && "selectionStart" in active ? active.selectionStart : null;
    const wide = tab === "plan" || tab === "month", up = wide ? (only && whole?.stores.length > 1 ? ["data-sr-store", "", "← All stores"] : ["data-sr-goto", "payroll", "← Payroll & scheduling"]) : ["data-sr-goto", "plan", "← Weekly plan"], tail = (failure ? '<p class="sr-error" role="alert">' + E(failure) + "</p>" : "") + '<p class="sr-live" role="status">' + E(busy || status) + "</p>";
    const top = '<header class="sr-top"><button type="button" class="sr-back" ' + up[0] + '="' + up[1] + '">' + up[2] + '</button><button type="button" class="btn btn-ghost" data-sr-refresh' + off() + ">Refresh</button></header>", empty = (h, p, b = "") => '<div class="sr-empty"><h1>' + E(h) + "</h1><p>" + E(p) + "</p>" + b + "</div>";
    if (!data) page.innerHTML = top + (failure ? '<div class="sr-empty"><h1>The labor plan could not load.</h1><p role="alert">' + E(failure) + "</p></div>" : '<div class="sr-empty"><p role="status">Reading last week and drafting this one…</p></div>');
    else if (!whole.stores.length) page.innerHTML = top + empty("No store has a labor goal yet.", "Once a store has a labor goal and minimum hours, its week is drafted here. Franwallet support can add them for you.");
    else if (!data.stores.length) { const w = wallet(only), name = shortName(w), all = '<button type="button" class="btn btn-primary" data-sr-store="">See all stores</button>'; page.innerHTML = top + (data.closed_stores.some((c) => c.name === name) ? empty(name + " is closed, so there is no week to plan.", "Its past weeks stay on the Payroll page.", all) : empty(name + " has no labor goal saved yet.", "Franwallet support can add its goal and minimum hours, and then its week is drafted here.", all)); }
    else if (tab === "plan") page.innerHTML = top + plan() + tail;
    else if (tab === "month") page.innerHTML = top + monthPlan() + tail;
    else {
      const groups = C.grouped(data.stores, choice);
      page.innerHTML = top + '<div class="sr-head"><h1>' + E(data.headline) + (only ? "" : ".") + "</h1><p>Nothing goes to a manager until you approve it and copy their message.</p></div>" + (tab === "1" ? first(groups) : "") + progress(groups) + ({ 1: lastWeek, 2: sales, 3: () => hoursStep(groups), 4: messages, setup: settings, about: sources })[tab]() + tail;
    }
    if (id) { const el = document.getElementById(id); el?.focus({ preventScroll: true }); if (caret !== null && el?.setSelectionRange) el.setSelectionRange(caret, caret); }
  }

  const wallet = (id) => (typeof WALLETS !== "undefined" ? WALLETS : []).find((w) => w.id === id), shortName = (w) => String(w?.name || "This store").replace(/^Crumbl\s*[—-]\s*/, "");

  const answerOf = (id) => { const w = find(id).this_week; return { closed_dates: closed[id] || w.closed_dates, open_dates: opened[id] || w.days.filter((d) => d.confirmed_open).map((d) => d.date), pace: of(id).pace, sales: of(id).sales }; };
  // Answers are saved one after another, so the last thing a person set is what stays.
  function keep(id) {
    if (!data.saves_answers) { unsaved = true; return Promise.resolve(); }
    const from = scope, body = { wallet_id: id, week_start: week, answer: answerOf(id) };
    saving = saving.catch(() => {}).then(() => (from === scope ? agent().api("sunday_answer", body) : null)); return saving;
  }
  // Typing recalculates at once and saves shortly after the last key.
  function keepSoon(id) { clearTimeout(timers[id]); const from = scope; timers[id] = setTimeout(() => { delete timers[id]; if (from !== scope || !data) return; keep(id).catch((error) => { if (from !== scope) return; errors["sales" + id] = "Not saved: " + error.message; render(); }); }, 700); }
  const flush = () => { for (const id of Object.keys(timers)) { clearTimeout(timers[id]); delete timers[id]; keep(id).catch(() => {}); } return saving.catch(() => {}); };
  async function load() {
    const mine = ++ticket, body = { week_start: week };
    if (unsaved) { body.closed_dates = closed; body.open_dates = opened; }
    const [next, after] = await Promise.all([agent().api("sunday_review", body), isOver(week) ? agent().api("sunday_review", { week_start: shift(week, 7) }) : null]);
    if (mine !== ticket) return;
    whole = next; later = after; failure = "";
    // Opened from something that is not a store, such as the company above it: show its list.
    if (only && !next.stores.some((s) => s.wallet_id === only) && wallet(only)?.wallet_type !== "location") only = "";
    show(only);
    // What was saved is the starting point. When nothing can be saved, what this page holds stays.
    if (!unsaved) for (const s of whole.stores) { const c = of(s.wallet_id); c.sales = s.choice.sales; c.pace = { ...s.choice.pace }; }
  }
  // One change at a time, and the page always ends on what the server says was saved.
  async function run(label, id, fn) {
    if (busy) return;
    const from = scope, at = page.contains(document.activeElement) ? document.activeElement : null, held = at?.closest?.(".sr-first") ? "sr-first" : at?.id || "";
    busy = label; status = ""; if (id) delete errors[id]; render();
    try { await flush(); if (from === scope) await fn(); } catch (error) { if (from === scope) { if (id) errors[id] = error.message; else failure = error.message; } }
    const kept = failure;
    try { if (from === scope) await load(); } catch (error) { if (from === scope) failure = error.message; }
    if (from !== scope) return;
    failure ||= kept; busy = ""; render(); (document.getElementById(id && held !== "sr-first" ? "sr-" + id : held) || document.getElementById("sr-step-" + tab))?.focus({ preventScroll: true });
  }
  /** picks: open, closed or null (ask again) for one date, by store. A new answer drops that store's edits, because its days are drafted again. */
  function answer(date, picks) {
    return run("Drafting the hours…", "", async () => {
      for (const [id, pick] of Object.entries(picks)) {
        const now = answerOf(id), without = (l) => l.filter((d) => d !== date); closed[id] = [...without(now.closed_dates), ...(pick === "closed" ? [date] : [])]; opened[id] = [...without(now.open_dates), ...(pick === "open" ? [date] : [])];
        clear(id); await keep(id);
      }
    }).then(() => { if (!unsaved) for (const id of Object.keys(picks)) { delete closed[id]; delete opened[id]; } });
  }
  const clear = (id) => { delete of(id).days; delete of(id).option; delete editing[id]; delete asking[id]; };
  async function save(s, d, reason) {
    const why = C.reasonFor(s, d), saved = await agent().api("draft", C.draftBody(s, d));
    await agent().api("confirm", { wallet_id: s.wallet_id, run_id: saved.run.id, revision: saved.run.revision, confirm: true, acknowledge_forecast: true, exception_reason: reason || why.automatic, note: "Approved in the Sunday review." }).catch((error) => {
      // Approving also checks the store's own saved cost. If that needs a reason, ask for one instead of failing.
      if (!/^Record why/.test(error.message)) throw error;
      asking[s.wallet_id] = {}; throw Error("The planner's saved labor cost also puts this over the goal. Say why it is right and approve again.");
    });
    clear(s.wallet_id); delete errors[s.wallet_id];
  }
  // key is a group, or one store in it when a person chose its hours.
  function approve(key, only = null) {
    const groups = C.grouped(data.stores, choice), group = (key === "all" ? C.clear(groups) : groups.find((g) => g.key === key)?.stores || []).filter((x) => (only ? x.s.wallet_id === only : key !== "judgment")), stuck = group.filter((x) => x.s.wallet_id in editing && editing[x.s.wallet_id].some((t) => C.dayHours(t) === null)), ask = group.filter((x) => { const why = C.reasonFor(x.s, x.d); return why.needed && !why.automatic; });
    if (!group.length) return;
    if (stuck.length) { for (const x of stuck) errors[x.s.wallet_id] = "Enter hours for each day."; tab = "3"; return render(); }
    if (ask.length) tab = "3";
    for (const x of ask) asking[x.s.wallet_id] ??= {};
    const go = group.filter((x) => !ask.includes(x)); if (!go.length) { render(); return document.getElementById("why-" + ask[0].s.wallet_id)?.focus(); }
    return run("Approving…", "", async () => {
      const from = scope; let ok = 0; for (const { s, d } of go) { if (from !== scope) return; try { await save(s, d); ok++; } catch (error) { errors[s.wallet_id] = error.message; } }
      status = plural(ok, "store") + " approved." + (ask.length ? " " + C.list(ask.map((x) => x.s.name)) + " needs a reason first." : "") + (ok < go.length ? " " + (go.length - ok) + " not approved, with the reason above." : "");
    });
  }
  /** One of a store's options. One that closes a day is saved as that answer and the week is drafted again, so it is not approved yet. */
  function pickOption(id, key) {
    const o = draft(find(id)).options.find((v) => v.key === key); if (!o) return false;
    if (!o.closed) { clear(id); of(id).option = o.key; return true; }
    run("Drafting the hours…", id, async () => { const now = answerOf(id); closed[id] = [...now.closed_dates, ...o.closed]; opened[id] = now.open_dates.filter((d) => !o.closed.includes(d)); clear(id); await keep(id); if (!unsaved) { delete closed[id]; delete opened[id]; } });
    return false;
  }
  page.addEventListener("click", (event) => {
    const el = event.target.closest("button"); if (!el) return; const x = el.dataset, has = (name) => name in x;
    if (has("srRefresh")) { goals = {}; if (tab === "month") return readMonth(month.key); return run("Refreshing…", "", async () => {}).then(() => { if (tab === "setup") return readGoals(); }); }
    if (has("srWeek")) return flush().then(() => open(shift(week, Number(x.srWeek)), "plan", only));
    if (has("srWeekof")) return flush().then(() => open(x.srWeekof, "plan", only));
    if (has("srComing")) return open(null, "plan", only);
    if (has("srMonth")) return readMonth(monthOf(month.key, Number(x.srMonth)));
    if ("srStore" in x) { show(x.srStore); status = ""; render(); page.scrollIntoView({ block: "start" }); return document.getElementById("sr-step-" + tab)?.focus({ preventScroll: true }); }
    if (has("srRetry")) return held && open(...held.args);
    if (has("srLeave")) return held?.leave();
    if (x.srGoto === "payroll") return flush().then(() => switchTab("payroll"));
    if (has("srChoose")) return pickOption(x.srChoose, x.key) ? approve("judgment", x.srChoose) : null;
    if (has("srApprove")) return approve("judgment", x.srApprove);
    if (has("srGoto")) { tab = x.srGoto; status = ""; if (tab === "month") readMonth(month?.key || week.slice(0, 7)); if (tab === "setup") { delete errors["goals" + only]; readGoals(); } render(); (page.querySelector(".sr-nav") || page).scrollIntoView({ block: "start" }); return document.getElementById("sr-step-" + tab).focus({ preventScroll: true }); }
    if (has("srScope")) { scopes[x.srScope] = x.store; return render(); }
    if (has("srGroup")) return approve(x.srGroup);
    if (has("srDay")) { const q = data.shared_closed.find((v) => v.date === x.srDay); return answer(q.date, x.store ? { [x.store]: x.pick } : Object.fromEntries([...q.stores, ...changeable(q)].map((s) => [s.wallet_id, x.pick]))); }
    if (has("srReask")) { const q = data.shared_closed.find((v) => v.date === x.srReask); return answer(q.date, Object.fromEntries(changeable(q).map((s) => [s.wallet_id, null]))); }
    if (has("srOpenday")) return answer(x.date, { [x.srOpenday]: null });
    if (has("srPace")) { const ids = x.store ? [x.store] : C.noCompare(data.stores).find((g) => g.date === x.date).stores.map((s) => s.wallet_id); return run("Saving…", "", async () => { for (const id of ids) { of(id).pace = { ...of(id).pace, [x.date]: Number(x.srPace) }; await keep(id); } }); }
    if (has("srReset")) { const id = x.srReset; of(id).sales = null; delete typed[id]; delete errors["sales" + id]; keepSoon(id); render(); return document.getElementById("sales-" + id)?.focus(); }
    if (has("srEdit")) { const id = x.srEdit; editing[id] = draft(find(id)).days.map(H); render(); return page.querySelector('[data-sr-dayhours="' + CSS.escape(id) + '"]')?.focus(); }
    if (has("srDone")) { const id = x.srDone; if (editing[id].some((t) => C.dayHours(t) === null)) errors[id] = "Enter hours for each day."; else { delete editing[id]; delete errors[id]; } render(); return document.getElementById("sr-" + id)?.focus({ preventScroll: true }); }
    if (has("srUndo")) { clear(x.srUndo); delete errors[x.srUndo]; render(); return document.getElementById("sr-" + x.srUndo)?.focus({ preventScroll: true }); }
    if (has("srCancel")) { delete asking[x.srCancel]; return render(); }
    if (has("srChange")) { const s = find(x.srChange); return run("Reopening " + s.name + "…", s.wallet_id, async () => { const back = s.approved; await agent().api("reopen", { wallet_id: s.wallet_id, run_id: s.run.id, revision: s.run.revision }); if (back.days) of(s.wallet_id).days = back.days; }); }
    if (has("srCopy")) { const text = document.getElementById("msg-" + x.srCopy).value; navigator.clipboard.writeText(text).then(() => { el.textContent = "Copied"; }, () => { el.textContent = "Select the text and copy it"; }); }
  });
  page.addEventListener("submit", (event) => {
    event.preventDefault(); const form = event.target, x = form.dataset;
    if (x.srReason) { const s = find(x.srReason), d = draft(s), reason = form.elements.reason.value.trim(); if (!reason) return; asking[s.wallet_id].reason = reason; return run("Approving " + s.name + "…", s.wallet_id, async () => { await save(s, d, reason); status = s.name + " approved at " + H(d.hours) + " hours."; }); }
    if (x.srGoals) {
      const id = x.srGoals, key = "goals" + id, config = { ...goals[id] }, name = find(id).name; delete errors[key];
      for (const [k, label, , low, high] of GOALS) { const text = String(form.elements[k].value).replace(/[$,%\s]/g, ""), v = text === "" ? null : Number(text); typed[k + id] = form.elements[k].value; if (v === null ? ["target_labor_percent", "minimum_hours"].includes(k) : !(v >= low && v <= high)) { errors[key] = label + " needs a number from " + low + " to " + high.toLocaleString("en-US") + "."; return render(); } config[k] = v; }
      return run("Saving…", "", async () => { try { goals[id] = (await agent().api("save_config", { wallet_id: id, revision: goals[id].revision, config })).config; for (const [k] of GOALS) delete typed[k + id]; status = "Saved for " + name + "."; } catch (error) { errors[key] = error.message; } });
    }
    if (x.srStore) {
      const id = x.srStore, s = find(id), normal = Number(form.elements.normal_day_hours.value), body = { wallet_id: id, manager_name: form.elements.manager_name.value.trim() }; delete errors["store" + id];
      if (!(normal >= 4 && normal <= 200)) { errors["store" + id] = "Enter between 4 and 200 hours for a normal day."; return render(); }
      if (normal !== s.this_week.normal_day_hours) body.normal_day_hours = normal;
      return run("Saving…", "", async () => { try { await agent().api("sunday_store", body); delete typed["mgr" + id]; delete typed["norm" + id]; status = "Saved for " + s.name + "."; } catch (error) { errors["store" + id] = error.message; } });
    }
  });
  page.addEventListener("input", (event) => {
    const t = event.target, x = t.dataset;
    if (x.srSales) { const id = x.srSales, v = C.amount(t.value); typed[id] = t.value; if (v === null) { errors["sales" + id] = "Enter a dollar amount."; } else { delete errors["sales" + id]; of(id).sales = v; keepSoon(id); } return render(); }
    if (x.srDayhours) { const id = x.srDayhours; editing[id][Number(x.i)] = t.value; const v = editing[id].map(C.dayHours); if (!v.includes(null)) { of(id).days = v; delete errors[id]; } return render(); }
    if (x.srOption) { pickOption(x.srOption, t.value); return render(); }
    if (t.form?.dataset.srGoals) { typed[t.name + t.form.dataset.srGoals] = t.value; return; }
    if (t.name === "reason") asking[t.form.dataset.srReason].reason = t.value; if (t.name === "manager_name") typed["mgr" + t.form.dataset.srStore] = t.value; if (t.name === "normal_day_hours") typed["norm" + t.form.dataset.srStore] = t.value;
    if (x.srMessage) { const m = notes().ready.find((v) => v.key === x.srMessage); edits[m.key] = { base: m.text, text: t.value }; }
  });
  // Leaving a sales box puts the number back in its usual form.
  page.addEventListener("focusout", (event) => { const id = event.target.dataset?.srSales; if (id && typed[id] !== undefined && !errors["sales" + id]) { delete typed[id]; event.target.value = Math.round(draft(find(id)).sales.used).toLocaleString("en-US"); } });
  function reset() { ticket++; whole = data = later = month = null; only = ""; goals = {}; failure = status = busy = ""; unsaved = false; tab = "1"; for (const id of Object.keys(timers)) clearTimeout(timers[id]); for (const o of [choice, closed, opened, typed, editing, scopes, errors, asking, edits, timers]) for (const k of Object.keys(o)) delete o[k]; page.innerHTML = ""; }
  /**
   * The one way in. where: a step of the review, "plan" for the week or "month". store: one store's id, or empty for the list. leave: signs out and keeps the link, for the email.
   * It holds this page from the start, so nobody is left on another page, or an older one, without a reason.
   */
  async function open(start, where = "1", store = "", leave = null) {
    reset(); scope = null; const mine = (held = { who: person(), args: [start, where, store, leave], leave }); switchTab("sunday-review");
    const say = (h, p, b) => { page.innerHTML = '<div class="sr-empty">' + (h ? "<h1>" + h + "</h1>" : "") + "<p " + (b ? "" : 'role="status"') + ">" + p + "</p>" + (b ? '<div class="sr-actions">' + b + "</div>" : "") + "</div>"; };
    say("", "Opening the labor plan…");
    const answer = await access(); if (held !== mine) return;
    const email = typeof ME !== "undefined" && ME?.email;
    if (answer === "no") return say("Labor planning isn’t turned on for this login yet.", (email ? "You’re signed in as " + E(email) + ". " : "") + "Ask the person who runs Franwallet for your stores to turn it on.", '<button type="button" class="btn btn-primary" data-sr-goto="payroll">Back to Payroll</button>' + (leave ? '<button type="button" class="btn btn-ghost" data-sr-leave>Use another login</button>' : ""));
    if (answer === "failed") return say("The labor plan could not be opened.", "Franwallet could not check your access. Check your connection and try again.", '<button type="button" class="btn btn-primary" data-sr-retry>Try again</button>');
    held = null; scope = agent().scope(); week = start || nextMonday(); only = store; tab = where; render();
    const from = scope, turnOf = ticket;
    try { await load(); } catch (error) { if (from === scope && turnOf + 1 === ticket) failure = error.message; }
    if (from !== scope) return; if (tab === "month" && data) return readMonth(week.slice(0, 7)); render();
  }
  // The email link opens the first step of the review.
  const openLink = (start, leave) => open(start, "1", "", leave);
  // Another person or store group signed in: nothing from the last one may stay on the page.
  window.addEventListener("fran:location", () => { if (held && held.who !== person()) { held = null; reset(); } });
  window.addEventListener("fran:location", () => { if (scope !== null && scope !== agent().scope()) { scope = null; reset(); } });
  window.FranSundayReview = { open, openLink };
})();
