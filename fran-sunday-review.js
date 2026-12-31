/* Sunday review in four steps, one on screen at a time: last week, sales, hours day by day, and the messages for area managers. Copy only: nothing here sends anything.
   It is a preview: the server says who may see it, and for them it also stands in for the weekly planner (tab "plan"), from the same drafts.
   Every choice is a visible button. No dropdowns or folded sections. */
(() => {
  "use strict";
  const E = escapeHtml, C = window.FranSundayReviewCore, D = window.FranSundayHours, H = C.hours, money = C.money, page = document.createElement("section");
  page.id = "page-sunday-review"; page.className = "page";
  document.querySelector("#view-wallet .main").append(page);
  // choice: what this person set for each store. closed and opened hold their open and closed answers, which the server also keeps with the week.
  let week = "", data = null, busy = "", failure = "", scope = null, ticket = 0, status = "", saving = Promise.resolve(), unsaved = false, tab = "1";
  const choice = {}, closed = {}, opened = {}, typed = {}, editing = {}, scopes = {}, errors = {}, asking = {}, edits = {}, timers = {};
  const known = (v, f) => (v === null || v === undefined ? '<span class="sr-unknown">Not known yet</span>' : E(f(v))), big = (v) => Number(H(v)).toLocaleString("en-US");
  // Asked once per signed-in person. Only a clear yes opens the review. A check that fails is not an answer, so the next one asks again.
  let asked = null, askedFor = null, held = null;
  const person = () => agent().scope().split(":")[0];
  function access() {
    const who = person(); if (!who) return Promise.resolve("no");
    if (askedFor !== who) { askedFor = who; asked = agent().api("sunday_access").then((r) => (r?.on === true ? "yes" : "no"), () => { if (askedFor === who) askedFor = null; return "failed"; }); }
    return asked;
  }
  const allowed = () => access().then((a) => a === "yes");
  const shift = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  // The operator's own calendar day: Sunday evening in the US is already Monday in UTC.
  const nextMonday = () => { const n = new Date(), day = [n.getFullYear(), String(n.getMonth() + 1).padStart(2, "0"), String(n.getDate()).padStart(2, "0")].join("-"); return shift(day, (8 - n.getDay()) % 7 || 7); };
  const agent = () => window.FranLaborAgent, find = (id) => data.stores.find((s) => s.wallet_id === id), plural = (n, one, many) => n + " " + (n === 1 ? one : many || one + "s"), of = (id) => (choice[id] ??= { sales: null, pace: {} });
  const when = (v) => (v ? new Date(v).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "not read yet"), signed = (v) => (Math.abs(v) < 0.05 ? "same" : (v > 0 ? "+" : "−") + H(Math.abs(v))), off = () => (busy ? " disabled" : "");
  const draft = (s) => D.draftWeek(s, of(s.wallet_id)), problem = (key) => (errors[key] ? '<p class="sr-error" role="alert">' + E(errors[key]) + "</p>" : ""), sum = (a) => a.reduce((x, y) => x + y, 0);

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
    const row = (s) => { const w = s.last_week, v = w.variance; return '<tr><th scope="row">' + E(s.name) + '</th><td class="sr-wide">' + known(w.sales, money) + "</td><td>" + known(w.worked_hours, H) + "</td><td>" + known(w.scheduled_hours, H) + '</td><td class="' + (v > D.LIMITS.over ? "sr-over" : "") + '">' + known(v, signed) + "</td><td>" + known(w.labor_percent, (x) => x + "%") + '</td><td class="sr-wide">' + (w.unapproved_entries || "None") + "</td></tr>"; };
    return step(1, "Last week, " + C.span(start, end), "", (short ? '<p class="sr-callout">' + E(short) + "</p>" : "") + '<dl class="sr-figures">' + figure("Sales", known(l.sales, money), "") + figure("Hours worked", known(l.worked_hours, big), gap) + figure("Labor", known(l.labor_percent, (x) => x + "%"), l.goal_percent === null ? "" : "goal " + H(l.goal_percent) + "%" + (l.labor_estimated ? ", estimate" : "")) + "</dl>" +
      (parts ? '<div class="sr-split"><div class="sr-bar" aria-hidden="true">' + PARTS.map(([k]) => '<i class="' + k + '" style="flex-grow:' + parts[k].percent + '"></i>').join("") + "</div><ul>" + PARTS.map(([k, name]) => '<li><i class="' + k + '" aria-hidden="true"></i><span>' + name + "</span> <b>" + parts[k].percent + "%</b> <small>" + E(money(parts[k].cost)) + "</small></li>").join("") + "</ul></div>" : "") +
      '<table class="sr-table"><thead><tr><th scope="col">Store</th><th scope="col" class="sr-wide">Sales</th><th scope="col">Worked</th><th scope="col">Scheduled</th><th scope="col">Difference</th><th scope="col">Labor</th><th scope="col" class="sr-wide">Timesheets to approve</th></tr></thead><tbody>' + C.byOverrun(stores).map(row).join("") + "</tbody></table>" +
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
      const id = s.wallet_id, mine = of(id).sales !== null, done = d.group === "approved", bad = errors["sales" + id];
      if (!d.sales) return "";
      return '<tr><th scope="row"><label for="sales-' + E(id) + '">' + E(s.name) + "</label></th><td>" + (done ? E(money(d.sales.used)) : '<span class="sr-money">$<input id="sales-' + E(id) + '" data-sr-sales="' + E(id) + '" inputmode="numeric" autocomplete="off" value="' + E(typed[id] ?? Math.round(d.sales.used).toLocaleString("en-US")) + '"' + (bad ? ' aria-invalid="true"' : "") + "></span>" + (mine ? '<button type="button" class="sr-link" data-sr-reset="' + E(id) + '">Back to ' + E(money(d.sales.start)) + "</button>" : "") + problem("sales" + id)) +
        '</td><td class="sr-wide">' + (done ? "Approved" : Math.round(d.sales.high - d.sales.low) < 50 ? "One estimate" : E(money(d.sales.low) + " to " + money(d.sales.high))) + "</td><td>" + known(d.guide?.hours, H) + "</td><td>" + known(d.hours, H) + "</td><td>" + known(d.percent, (x) => x + "%") + "</td></tr>";
    };
    const priced = all.filter((x) => x.d.sales), t = C.weekRows(data.stores, choice).total;
    const total = '<tr class="sr-total"><th scope="row">All ' + priced.length + "</th><td>" + E(money(t.sales)) + '</td><td class="sr-wide"></td><td>' + E(big(t.guide)) + "</td><td>" + known(t.hours, big) + "</td><td>" + known(t.percent, (x) => x + "%") + "</td></tr>";
    return step(2, "Sales you expect, " + C.span(data.stores[0].this_week.start, data.stores.map((s) => s.this_week.end).sort().at(-1)), "These are starting numbers. Change any of them and the hours follow.", dayQuestions() + paceQuestions() +
      (priced.length ? '<table class="sr-table"><thead><tr><th scope="col">Store</th><th scope="col">Expected sales</th><th scope="col" class="sr-wide">Range</th><th scope="col">Guide hours</th><th scope="col">Drafted hours</th><th scope="col">Labor</th></tr></thead><tbody>' + priced.map(row).join("") + (priced.length > 1 ? total : "") + "</tbody></table>" : "") +
      (left.length ? '<p class="sr-note">No starting number for ' + E(C.list(left.map((s) => s.name))) + ". Hours says what is missing.</p>" : "") + (unsaved ? '<p class="sr-note">These answers last only while this page is open.</p>' : ""), ["3", "Next: hours", !(data.shared_closed || []).some((q) => q.stores.length)]);
  }

  // Step 3
  const TEXT = {
    judgment: ["Needs your judgment", "Each of these is your call. Pick what fits, then approve that store.", ""], trim: ["Add the day, trim the longest days", "Covering the day takes the week over its guide, so the difference comes off the longest days, half an hour at a time.", "Approve these"],
    add: ["Just add the day", "The rest of the week stands as published.", "Approve these"], fresh: ["Drafted from the usual week", "Nothing is published yet, so these start from what each store usually runs.", "Approve these"], ready: ["Right as published", "Every open day is covered and the week is near its guide.", "Approve these"],
    waiting: ["Waiting on your answer", "Say whether the day is open, and these are drafted to match."], missing: ["Not planned yet", "Something these stores need is not saved."], approved: ["Approved", ""] };
  function strip(s, d) {
    const id = s.wallet_id, edit = editing[id], w = s.this_week, marked = w.closed_dates;
    return '<ol class="sr-days">' + w.days.map((day, i) => {
      if (!day.usually_open && !day.hours && !d.days[i]) return "";
      const was = day.hours ?? 0, gap = w.published_hours !== 0 && d.uncovered.includes(i), name = '<span class="sr-day">' + day.day.slice(0, 3) + "</span>";
      if (!day.open) return '<li class="closed">' + name + "<b>Closed</b>" + (marked.includes(day.date) && d.group !== "approved" ? '<button type="button" class="sr-link" data-sr-openday="' + E(id) + '" data-date="' + day.date + '"' + off() + ">Undo</button>" : "<small>&nbsp;</small>") + "</li>";
      return '<li class="' + (gap ? "gap" : "") + '">' + name + (edit ? '<input id="day-' + E(id) + "-" + i + '" data-sr-dayhours="' + E(id) + '" data-i="' + i + '" inputmode="decimal" autocomplete="off" aria-label="' + day.day + ' hours" value="' + E(edit[i]) + '">' : "<b>" + E(H(d.days[i])) + "</b>") + "<small>" + (!w.published_hours ? "" : gap && !was ? "was empty" : gap ? "was " + H(was) : signed(d.days[i] - was)) + "</small></li>";
    }).join("") + "</ol>";
  }
  function card({ s, d }) {
    const id = E(s.wallet_id), ask = asking[s.wallet_id], done = d.group === "approved", w = s.this_week, change = !w.published_hours || d.hours === null ? null : Math.round((d.hours - w.published_hours) * 10) / 10;
    const head = '<header><h4 id="srh-' + id + '">' + E(s.name) + "</h4>" + (d.hours === null || d.hours === undefined ? "" : "<p><b>" + E(H(d.hours)) + " hours</b>" + (w.published_hours === 0 && d.group !== "approved" ? " <span>nothing published yet</span>" : change === null ? "" : " <span>" + (Math.abs(change) < 0.05 ? "as published" : signed(change) + " from published") + "</span>") + (d.percent === null ? "" : " <span>labor near " + d.percent + "%</span>") + "</p>") + "</header>", open = '<section class="sr-store" id="sr-' + id + '" tabindex="-1" aria-labelledby="srh-' + id + '">';
    if (d.group === "missing") return open + head + "<p>" + E(d.reasons.join(" ")) + "</p></section>";
    if (d.group === "waiting") return open + head + problem(s.wallet_id) + "</section>";
    const compared = d.options.some((o) => o.key === "recent");
    const options = d.options.length && !done ? '<fieldset class="sr-options"><legend class="sr-hide">Choose for ' + E(s.name) + "</legend>" + d.options.map((o, i) => '<label class="' + (d.picked?.key === o.key ? "on" : "") + '"><input type="radio" id="opt-' + id + "-" + o.key + '" name="opt-' + id + '" data-sr-option="' + id + '" value="' + o.key + '"' + (d.picked?.key === o.key ? " checked" : "") + off() + "><span><b>" + E(o.label) + "</b>" + (i === 0 && !compared ? " <em>Suggested</em>" : "") + "<small>" + E(H(o.hours)) + " hours" + (o.percent === null ? "" : ", labor near " + o.percent + "%") + "</small></span></label>").join("") + "</fieldset>" : "";
    const notes = done ? [] : [C.workNote(d), C.unreachable(s, d), d.budget > d.hours + 0.5 ? "This is " + H(d.budget - d.hours) + " under the store's minimum crew of " + H(d.budget) + ". The manager is told there is room for more." : "", d.guide.rule === "maximum" ? "The guide stops at this store's saved maximum of " + H(d.guide.hours) + " hours." : ""].filter(Boolean);
    const touched = d.edited || editing[s.wallet_id] || d.picked, ready = d.group === "judgment" && (d.picked || d.edited) ? '<button class="btn btn-primary" data-sr-approve="' + id + '"' + off() + ">Approve " + E(H(d.hours)) + " hours</button>" : "", actions = done ? '<button class="btn btn-ghost" data-sr-change="' + id + '"' + off() + ">Change</button>" : ask ? "" : ready + (editing[s.wallet_id] ? '<button class="btn btn-ghost" data-sr-done="' + id + '">Done editing</button>' : '<button class="btn btn-ghost" data-sr-edit="' + id + '"' + off() + ">Edit days</button>") + (touched ? '<button class="btn btn-ghost" data-sr-undo="' + id + '"' + off() + ">Undo</button>" : "");
    const why = ask ? '<form class="sr-why" data-sr-reason="' + id + '"><label for="why-' + id + '"><b>' + E(H(d.hours)) + " hours puts labor near " + d.percent + "%, above the " + E(H(s.goal_percent)) + '% goal. Why is it right this week?</b></label><input id="why-' + id + '" name="reason" maxlength="300" required value="' + E(ask.reason || "") + '" placeholder="For example, training two new bakers"><div class="sr-actions"><button class="btn btn-primary"' + off() + ">Approve " + E(H(d.hours)) + ' hours</button><button type="button" class="btn btn-ghost" data-sr-cancel="' + id + '">Cancel</button></div></form>' : "";
    return open + head + (d.reasons.length ? '<p class="sr-reason">' + E(d.reasons.join(" ")) + "</p>" : "") + options + (d.days ? strip(s, d) : "") + notes.map((n) => '<p class="sr-note">' + E(n) + "</p>").join("") + (actions ? '<div class="sr-actions">' + actions + "</div>" : "") + why + problem(s.wallet_id) + "</section>";
  }
  function hoursStep(groups) {
    const total = data.stores.length, done = groups.find((g) => g.key === "approved")?.stores.length || 0;
    return step(3, "Hours, day by day", done === total ? "Every store is approved." : done ? done + " of " + total + " stores approved. The change from the published schedule is under each day." : "The change from the published schedule is under each day.", groups.map((g) => {
      const [title, lead, verb] = TEXT[g.key], n = g.stores.length, unpicked = g.key === "judgment" ? g.stores.filter((x) => !x.d.picked && !x.d.edited).length : 0;
      return '<div class="sr-group ' + g.key + '"><div class="sr-ghead"><div><h3>' + title + " <span>" + n + "</span></h3>" + (lead ? "<p>" + lead + "</p>" : "") + (unpicked ? "<p>" + plural(unpicked, "store still needs", "stores still need") + " a pick." + "</p>" : "") + "</div>" + (verb ? '<button class="btn btn-primary" data-sr-group="' + g.key + '"' + off() + ">" + (n === 1 ? "Approve this store" : verb + " " + n) + "</button>" : g.key === "waiting" ? '<button class="btn btn-primary" data-sr-goto="2">Answer now</button>' : "") + "</div>" + g.stores.map(card).join("") + "</div>";
    }).join(""), ["4", "Next: messages", groups.every((g) => ["approved", "missing"].includes(g.key))]);
  }

  // Step 4
  function messages() {
    const m = C.messages(data.stores, data.viewer), box = (x) => { const e = edits[x.key], text = e && e.base === x.text ? e.text : x.text; return '<div class="sr-message"><label for="msg-' + E(x.key) + '"><b>' + E(x.to || x.stores[0]) + "</b> <span>" + E(x.to ? C.list(x.stores) : "to the manager") + '</span></label><textarea id="msg-' + E(x.key) + '" data-sr-message="' + E(x.key) + '" rows="' + (text.split("\n").length + 3) + '">' + E(text) + '</textarea><button class="btn btn-ghost" data-sr-copy="' + E(x.key) + '">Copy message</button></div>'; };
    const waiting = m.held.map((x) => "<li><b>" + E(x.to || x.stores[0]) + "</b> " + E(x.to ? "waits for " + C.list(x.left) : "waits for your approval") + "</li>").join("");
    return step(4, "Messages for your area managers", "Edit anything, then copy it into a text or email. FranWallet does not send these.", m.ready.map(box).join("") + (waiting ? '<ul class="sr-held">' + waiting + "</ul>" : "") + (m.own.length ? '<p class="sr-note"><b>Your own stores:</b> ' + E(C.list(m.own)) + ". No message needed.</p>" : "") + (owned().length ? '<p class="sr-note"><button type="button" class="sr-link" data-sr-goto="setup">Change who each message is for</button></p>' : ""));
  }
  const owned = () => data.stores.filter((s) => (data.owner_of || []).includes(s.wallet_id));
  function settings() {
    return step("setup", "Set up", "The area manager's name goes on the message, and stores with the same name share one. A normal day's crew fills an open day that has under " + D.LIMITS.thin + " hours.", '<div class="sr-settings">' + owned().map((s) => { const id = E(s.wallet_id); return '<form class="sr-row" data-sr-store="' + id + '"><span>' + E(s.name) + '</span><label>Area manager <input id="mgr-' + id + '" name="manager_name" maxlength="120" autocomplete="off" value="' + E(typed["mgr" + s.wallet_id] ?? s.manager ?? "") + '"></label><label>Normal day <input id="norm-' + id + '" name="normal_day_hours" inputmode="decimal" autocomplete="off" value="' + E(typed["norm" + s.wallet_id] ?? H(s.this_week.normal_day_hours)) + '"> hours</label><button class="btn btn-ghost"' + off() + ">Save</button>" + problem("store" + s.wallet_id) + "</form>"; }).join("") + "</div>");
  }
  function sources() {
    const s = data.sources, b = data.stores.map((x) => x.this_week.basis).filter(Boolean), saved = data.stores.filter((x) => x.last_week.labor_basis === "estimate"), dated = saved.map((x) => x.last_week.labor_basis_as_of).filter(Boolean).sort()[0], paid = data.stores.map((x) => x.last_week.labor_pay_dates).filter(Boolean);
    return step("about", "About these numbers", "", '<ul class="sr-sources">' + [
      "Sales: net sales from the Crumbl dashboard, saved daily. Last saved " + when(s.sales_read_at) + ".", "Hours and shifts: When I Work, with unpaid breaks taken out of both. Schedule last read " + when(s.schedule_read_at) + ", timesheets " + when(s.hours_read_at) + ".",
      "Expected sales: the last three full weeks" + (b.some((x) => x.last_year_week) ? ", averaged with the same week last year adjusted for this year's trend. A day that was closed or near zero last year is left out and takes the change the other days show" : "; last year's matching week is not saved well enough to use") + ". Recent weeks shortened by a closed day are skipped.",
      "Guide hours: what expected sales pay for at the store's labor goal, never below its minimum crew or above its saved maximum.",
      ...(paid.length ? ["Labor: crew pay per hour from Gusto pay dates " + C.span(paid.map((d) => d.start).sort()[0], paid.map((d) => d.end).sort().at(-1)) + ", without tips, employer taxes or salaried people. Shifts worked by a salaried manager count as hours but add no crew pay. The store's saved manager salary and its saved percent of sales for payroll tax and delivery are added, so it compares with the full labor goal."] : []),
      ...(saved.length ? ["Labor marked estimate uses the store's saved hourly cost" + (dated ? ", some of it from " + C.span(dated, dated).split("–")[0] : "") + ", because no recent payroll is saved."] : []),
      "A week with nothing published starts from the store's usual week: the middle of its last three schedules that covered every open day.", "Recent hours: timesheets from the last three weeks worked on every open day, so holiday weeks and weeks with a missed clock-out are skipped. A draft more than " + D.LIMITS.light + "% under them is always your choice.", "An open day with under " + D.LIMITS.thin + " hours counts as uncovered. A week more than " + D.LIMITS.over + " hours over its guide is trimmed or needs your judgment.",
      ...(data.closed_stores.length ? ["Left out: " + data.closed_stores.map((x) => x.name + " (" + x.reason + ")").join(", ") + "."] : []), ...(data.not_set_up.length ? ["No labor settings yet: " + data.not_set_up.join(", ") + "."] : [])].map((x) => "<li>" + E(x) + "</li>").join("") + "</ul>");
  }
  /** The weekly plan for people on the preview list: the review's own rows, read only, with one way on. */
  function plan() {
    const { rows, total: t } = C.weekRows(data.stores, choice), first = data.stores[0].this_week.start, done = rows.filter((x) => x.d.group === "approved").length, turn = (n, label, arrow) => '<button type="button" class="btn btn-ghost" data-sr-week="' + n + '" aria-label="' + label + '"' + off() + ">" + arrow + "</button>";
    const row = (x) => '<tr><th scope="row">' + E(x.s.name) + "</th><td>" + known(x.sales, money) + "</td><td>" + known(x.hours, H) + "</td><td>" + known(x.percent, (v) => v + "%") + '</td><td class="sr-status">' + E(x.status) + "</td></tr>";
    return '<section class="sr-step" id="sr-step-plan" tabindex="-1" aria-labelledby="sr-h-plan"><div class="sr-head sr-plan"><div><h1 id="sr-h-plan">Labor plan, ' + E(C.span(first, data.stores.map((s) => s.this_week.end).sort().at(-1))) + "</h1><p>" + (done === rows.length ? "Every store is approved." : done + " of " + rows.length + " stores approved.") + '</p></div><div class="sr-actions">' + turn(-7, "Previous week", "←") + turn(7, "Next week", "→") + '</div></div><div class="sr-next"><button type="button" class="btn btn-primary" data-sr-goto="' + (done === rows.length ? "4" : "1") + '">' + (done === rows.length ? "Get the messages" : "Open the Sunday review") + " →</button></div>" +
      '<table class="sr-table"><thead><tr><th scope="col">Store</th><th scope="col">Expected sales</th><th scope="col">Hours</th><th scope="col">Labor</th><th scope="col">Status</th></tr></thead><tbody>' + rows.map(row).join("") + (t.stores > 1 ? '<tr class="sr-total"><th scope="row">All ' + t.stores + "</th><td>" + E(money(t.sales)) + "</td><td>" + known(t.hours, big) + "</td><td>" + known(t.percent, (v) => v + "%") + "</td><td></td></tr>" : "") + "</tbody></table></section>";
  }
  function progress(groups) {
    const asks = (data.shared_closed || []).some((q) => q.stores.length), done = groups.find((g) => g.key === "approved")?.stores.length || 0, m = C.messages(data.stores, data.viewer);
    const on = (key) => (tab === key ? ' aria-current="step"' : ""), side = (key, label) => '<button type="button" class="sr-link" data-sr-goto="' + key + '"' + on(key) + ">" + label + "</button>";
    return '<nav class="sr-nav" aria-label="Sunday review"><ol>' + [["Last week", "ready to read"], ["Sales", asks ? "one answer needed" : "starting numbers set"], ["Hours", done + " of " + data.stores.length + " approved"], ["Messages", m.ready.length + " of " + (m.ready.length + m.held.length) + " ready"]].map(([a, b], i) => '<li><button type="button" data-sr-goto="' + (i + 1) + '"' + on(String(i + 1)) + "><b>" + (i + 1) + ". " + a + "</b><span>" + b + "</span></button></li>").join("") + '</ol><div class="sr-side">' + (owned().length ? side("setup", "Set up") : "") + side("about", "About these numbers") + "</div></nav>";
  }
  function render() {
    const active = document.activeElement, id = page.contains(active) ? active.id : "", caret = id && active.type !== "radio" && "selectionStart" in active ? active.selectionStart : null;
    const top = '<header class="sr-top"><button class="la-back" data-sr-goto="' + (tab === "plan" ? "payroll" : "plan") + '">' + (tab === "plan" ? "← Payroll & scheduling" : "← Weekly plan") + '</button><button class="btn btn-ghost" data-sr-refresh' + off() + ">Refresh</button></header>";
    if (!data) page.innerHTML = top + (failure ? '<div class="sr-empty"><h1>The Sunday review could not load.</h1><p role="alert">' + E(failure) + "</p></div>" : '<div class="sr-empty"><p role="status">Reading last week and drafting this one…</p></div>');
    else if (!data.stores.length) page.innerHTML = top + '<div class="sr-empty"><h1>No store has labor settings yet.</h1><p>Once a store has a labor goal and minimum hours, the next review is drafted for you.</p></div>';
    else if (tab === "plan") page.innerHTML = top + plan() + (failure ? '<p class="sr-error" role="alert">' + E(failure) + "</p>" : "") + '<p class="sr-live" role="status">' + E(busy || status) + "</p>";
    else {
      const groups = C.grouped(data.stores, choice);
      page.innerHTML = top + '<div class="sr-head"><h1>' + E(data.headline) + ".</h1><p>Nothing goes to a manager until you approve it and copy their message.</p></div>" + progress(groups) + (failure ? '<p class="sr-error" role="alert">' + E(failure) + "</p>" : "") + ({ 1: lastWeek, 2: sales, 3: () => hoursStep(groups), 4: messages, setup: settings, about: sources })[tab]() + '<p class="sr-live" role="status">' + E(busy || status) + "</p>";
    }
    if (id) { const el = document.getElementById(id); el?.focus({ preventScroll: true }); if (caret !== null && el?.setSelectionRange) el.setSelectionRange(caret, caret); }
  }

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
    const next = await agent().api("sunday_review", body);
    if (mine !== ticket) return;
    data = next; failure = "";
    // What was saved is the starting point. When nothing can be saved, what this page holds stays.
    if (!unsaved) for (const s of data.stores) { const c = of(s.wallet_id); c.sales = s.choice.sales; c.pace = { ...s.choice.pace }; }
  }
  // One change at a time, and the page always ends on what the server says was saved.
  async function run(label, id, fn) {
    if (busy) return;
    const from = scope, held = page.contains(document.activeElement) ? document.activeElement.id : "";
    busy = label; status = ""; if (id) delete errors[id]; render();
    try { await flush(); if (from === scope) await fn(); } catch (error) { if (from === scope) { if (id) errors[id] = error.message; else failure = error.message; } }
    const kept = failure;
    try { if (from === scope) await load(); } catch (error) { if (from === scope) failure = error.message; }
    if (from !== scope) return;
    failure ||= kept; busy = ""; render(); (document.getElementById(id ? "sr-" + id : held) || document.getElementById("sr-step-" + tab))?.focus({ preventScroll: true });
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
    const group = (C.grouped(data.stores, choice).find((g) => g.key === key)?.stores || []).filter((x) => (only ? x.s.wallet_id === only : key !== "judgment")), stuck = group.filter((x) => x.s.wallet_id in editing && editing[x.s.wallet_id].some((t) => C.dayHours(t) === null)), ask = group.filter((x) => { const why = C.reasonFor(x.s, x.d); return why.needed && !why.automatic; });
    if (!group.length) return;
    if (stuck.length) { for (const x of stuck) errors[x.s.wallet_id] = "Enter hours for each day."; return render(); }
    for (const x of ask) asking[x.s.wallet_id] ??= {};
    const go = group.filter((x) => !ask.includes(x)); if (!go.length) { render(); return document.getElementById("why-" + ask[0].s.wallet_id)?.focus(); }
    return run("Approving…", "", async () => {
      const from = scope; let ok = 0; for (const { s, d } of go) { if (from !== scope) return; try { await save(s, d); ok++; } catch (error) { errors[s.wallet_id] = error.message; } }
      status = plural(ok, "store") + " approved." + (ask.length ? " " + C.list(ask.map((x) => x.s.name)) + " needs a reason first." : "") + (ok < go.length ? " The others say why above." : "");
    });
  }
  page.addEventListener("click", (event) => {
    const el = event.target.closest("button"); if (!el) return; const x = el.dataset, has = (name) => name in x;
    if (has("srRefresh")) return run("Refreshing…", "", async () => {});
    if (has("srWeek")) return flush().then(() => open(shift(week, Number(x.srWeek)), "plan"));
    if (has("srRetry")) return held && openLink(held.start, held.leave);
    if (has("srLeave")) return held?.leave();
    if (x.srGoto === "payroll") return flush().then(() => switchTab("payroll"));
    if (has("srApprove")) return approve("judgment", x.srApprove);
    if (has("srGoto")) { tab = x.srGoto; status = ""; render(); (page.querySelector(".sr-nav") || page).scrollIntoView({ block: "start" }); return document.getElementById("sr-step-" + tab).focus({ preventScroll: true }); }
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
    if (x.srOption) { const id = x.srOption, o = draft(find(id)).options.find((v) => v.key === t.value); if (o.closed) { const picks = o.closed; return run("Drafting the hours…", id, async () => { const now = answerOf(id); closed[id] = [...now.closed_dates, ...picks]; opened[id] = now.open_dates.filter((d) => !picks.includes(d)); clear(id); await keep(id); if (!unsaved) { delete closed[id]; delete opened[id]; } }); } clear(id); of(id).option = o.key; return render(); }
    if (t.name === "reason") asking[t.form.dataset.srReason].reason = t.value; if (t.name === "manager_name") typed["mgr" + t.form.dataset.srStore] = t.value; if (t.name === "normal_day_hours") typed["norm" + t.form.dataset.srStore] = t.value;
    if (x.srMessage) { const m = C.messages(data.stores, data.viewer).ready.find((v) => v.key === x.srMessage); edits[m.key] = { base: m.text, text: t.value }; }
  });
  // Leaving a sales box puts the number back in its usual form.
  page.addEventListener("focusout", (event) => { const id = event.target.dataset?.srSales; if (id && typed[id] !== undefined && !errors["sales" + id]) { delete typed[id]; event.target.value = Math.round(draft(find(id)).sales.used).toLocaleString("en-US"); } });
  function reset() { ticket++; data = null; failure = status = busy = ""; unsaved = false; tab = "1"; for (const id of Object.keys(timers)) clearTimeout(timers[id]); for (const o of [choice, closed, opened, typed, editing, scopes, errors, asking, edits, timers]) for (const k of Object.keys(o)) delete o[k]; page.innerHTML = ""; }
  /** where: a step of the review, or "plan" for the weekly table. */
  async function open(start, where = "1") {
    if (!(await allowed())) return;
    reset(); scope = agent().scope(); week = start || nextMonday(); tab = where; switchTab("sunday-review"); render();
    const from = scope, mine = ticket;
    try { await load(); } catch (error) { if (from === scope && mine <= ticket) failure = error.message; }
    if (from === scope) render();
  }
  // Another person or store group signed in: nothing from the last one may stay on the page.
  // The email link. It holds this page from the start, so nobody is left on another page without a reason.
  async function openLink(start, leave) {
    reset(); scope = null; held = { who: person(), start, leave }; switchTab("sunday-review");
    const mine = held, show = (h, p, b) => { page.innerHTML = '<div class="sr-empty">' + (h ? "<h1>" + h + "</h1>" : "") + "<p " + (b ? "" : 'role="status"') + ">" + p + "</p>" + (b || "") + "</div>"; };
    show("", "Opening the Sunday review…");
    const answer = await access(); if (held !== mine) return;
    if (answer === "yes") { held = null; return open(start); }
    const email = typeof ME !== "undefined" && ME?.email;
    if (answer === "no") show("This review is only open to one login for now.", email ? "You’re signed in as " + E(email) + "." : "You’re signed in with a different login.", '<button type="button" class="btn btn-primary" data-sr-leave>Sign out</button>');
    else show("The Sunday review could not be opened.", "Franwallet could not check your access. Check your connection and try again.", '<button type="button" class="btn btn-primary" data-sr-retry>Try again</button>');
  }
  window.addEventListener("fran:location", () => { if (held && held.who !== person()) { held = null; reset(); } });
  window.addEventListener("fran:location", () => { if (scope !== null && scope !== agent().scope()) { scope = null; reset(); } });
  document.addEventListener("click", (event) => { if (event.target.closest("[data-sr-open]")) open(); });
  // The Payroll button exists only for people on the list. The shell redraws that header, so it is put back when it goes.
  function entry() {
    const heading = document.querySelector("#page-payroll .main-hdr"); if (!heading || !agent()) return;
    allowed().then((ok) => {
      const had = heading.querySelector("[data-sr-open]"); if (!ok) return had?.remove(); if (had) return;
      const b = document.createElement("button"); b.className = "btn btn-ghost"; b.dataset.srOpen = ""; b.textContent = "Sunday review"; heading.append(b);
    });
  }
  window.addEventListener("fran:location", entry);
  const payroll = document.querySelector("#page-payroll"); if (payroll && typeof MutationObserver !== "undefined") new MutationObserver(entry).observe(payroll, { childList: true, subtree: true });
  window.FranSundayReview = { open, openLink, allowed };
})();
