/* Sunday review: how stores are grouped, when a reason is needed, what is saved, and the manager messages. No page, network or stored data. */
(() => {
  "use strict";
  const D = globalThis.FranSundayHours, hours = D.hoursText, list = D.andList;
  const at = (d, o) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { ...o, timeZone: "UTC" }), short = (d) => at(d, { month: "short", day: "numeric" }), weekday = (d) => at(d, { weekday: "long" });
  const span = (a, b) => short(a) + "–" + (a.slice(0, 7) === b.slice(0, 7) ? at(b, { day: "numeric" }) : short(b)), days = (dates) => list(dates.map(weekday)), dayOf = (d) => weekday(d) + ", " + short(d);
  const money = (v) => "$" + Math.round(v).toLocaleString("en-US");
  const GROUPS = ["judgment", "trim", "add", "fresh", "ready", "waiting", "missing", "approved"], NEED = ["waiting", ...GROUPS.filter((g) => g !== "waiting")];

  /** Stores with their drafts, in the order a person should work: judgment first, approved last. choices: what this person set, by store. */
  const grouped = (stores, choices = {}) => {
    const all = stores.map((s) => ({ s, d: draftOf(s, choices[s.wallet_id] || {}) })).sort((a, b) => a.s.name.localeCompare(b.s.name));
    return GROUPS.map((key) => ({ key, stores: all.filter((x) => x.d.group === key) })).filter((g) => g.stores.length);
  };
  /** A store's week as five figures. A store with sales and costs but no schedule read yet is still priced, at the hours its sales pay for. null is not known. */
  function figures(s, d, choice = {}) {
    const w = s.this_week, published = w.published_hours ?? null;
    // Until someone says whether an empty day is open, the figures assume it is.
    if (d.group === "waiting") d = draftOf({ ...s, status: "draft" }, choice);
    if (d.group !== "missing") return { draft: d, sales: d.sales?.used ?? null, hours: d.hours ?? null, published, cost: s.cost && d.sales && d.hours !== null && d.hours !== undefined ? D.costAt(s.cost, d.hours, d.sales.used) : null, percent: d.percent ?? null };
    const sales = w.sales ? D.salesAt(w, choice).used : null, can = sales !== null && s.cost && s.goal_percent !== null, h = can ? D.guideAt({ cost: s.cost, goal: s.goal_percent, minimum: w.minimum_hours, maximum: w.maximum_hours }, sales).hours : null;
    return { draft: d, sales, hours: h, published, cost: can ? D.costAt(s.cost, h, sales) : null, percent: can ? D.percentAt(s.cost, h, sales) : null };
  }
  /** One line per store and a total, for every table that shows the coming week. The plan and every step of the review read this, so they cannot show different hours. */
  function weekRows(stores, choices = {}) {
    const rows = grouped(stores, choices).flatMap((g) => g.stores).sort((a, b) => a.s.name.localeCompare(b.s.name)).map(({ s, d }) => ({ s, d, ...figures(s, d, choices[s.wallet_id]), status: statusOf(d) }));
    const priced = rows.filter((x) => x.sales !== null), planned = priced.filter((x) => x.hours !== null && x.cost !== null), full = priced.length > 0 && planned.length === priced.length, add = (list, f) => list.reduce((t, x) => t + f(x), 0), used = add(planned, (x) => x.sales), cost = full ? add(planned, (x) => x.cost) : null;
    return { rows, total: { stores: priced.length, sales: add(priced, (x) => x.sales), guide: add(priced, (x) => x.d.guide?.hours || 0), hours: full ? add(planned, (x) => x.hours) : null, published: priced.length && priced.every((x) => x.published !== null) ? add(priced, (x) => x.published) : null, cost, percent: full && used ? Math.round((cost / used) * 1000) / 10 : null } };
  }
  /** Why a store has no plan yet, and what to do, for each reason the server gives. */
  const WHY = [[/three full weeks of saved sales/, "Franwallet needs three full weeks of saved sales to plan this store. Sales load every morning, so check back tomorrow."], [/labor cost or labor goal/, "This store has no labor goal or labor cost saved. An owner can add them under Set up."],
    [/schedule for this week has not been read/, "Published shifts are not in yet. The When I Work schedule is read about four weeks ahead, so they fill in by themselves."], [/schedule was last read/, "The When I Work schedule has not been read lately, so shifts may have changed. Choose Refresh to check again."], [/marked closed/, "Every day of this week is marked closed, so there is nothing to plan."]];
  /** The drafting rules measure a week against a limit: what its sales pay for, minimum crew or the saved maximum. Screens name that limit. */
  const named = (d) => { const limit = { minimum: "minimum crew", maximum: "this store’s maximum" }[d.guide?.rule] || "what its sales pay for", say = (t) => t.replace(/the guide\b/g, limit), seen = {};
    // The rules can offer two choices under one key. Each gets its own here, so a press always means the button that was pressed.
    return { ...d, reasons: (d.reasons || []).map(say), ...(d.options ? { options: d.options.map((o) => { const n = (seen[o.key] = (seen[o.key] || 0) + 1); return { ...o, key: n > 1 ? o.key + "_" + n : o.key, label: say(o.label) }; }) } : {}) }; };
  const draftOf = (s, choice) => {
    const d = named(D.draftWeek(s, choice)), o = d.options?.find((x) => x.key === choice?.option); if (!o) return d;
    if (choice.days || d.group !== "judgment" || (d.picked && String(d.picked.days) === String(o.days))) return { ...d, picked: d.picked && o };
    return { ...d, picked: o, edited: false, days: o.days, hours: o.hours, percent: o.percent, budget: Math.max(s.this_week.minimum_hours, Math.round(o.hours * 10) / 10), light: d.recent !== null && o.hours < d.recent * (1 - D.LIMITS.light / 100) - 1e-9 };
  };
  const meets = (s, o) => o.percent !== null && o.percent <= s.goal_percent + 0.05;
  /** How a store's choices sit against its labor goal, when the buttons alone do not say it. */
  function advice(s, d) {
    const all = d.options.filter((o) => o.percent !== null), goal = hours(s.goal_percent) + "% goal", top = d.options[0], hit = all.find((o) => meets(s, o)); if (!all.length) return "";
    if (!hit) return "No choice reaches the " + goal + (d.guide.rule === "minimum" ? ", because minimum crew costs more than these sales pay for." : ".");
    return top.key === "move" && !meets(s, top) && hit.hours < top.hours ? "Moving hours comes first because it keeps the total already published. Reaching the " + goal + " takes " + hours(top.hours - hit.hours) + " more hours off the schedule." : "";
  }
  /** What sets one choice apart: it meets the goal when others do not, or the day that differs most from a choice with the same hours. */
  function optionNote(s, d, o) {
    const all = d.options.filter((x) => x.percent !== null), twin = d.options.find((x) => x !== o && !x.closed && !o.closed && Math.abs(x.hours - o.hours) < 0.05);
    if (twin) { const gap = o.days.map((h, i) => Math.abs(h - twin.days[i])), i = gap.indexOf(Math.max(...gap)); return s.this_week.days[i].day + " gets " + hours(o.days[i]); }
    return meets(s, o) && all.some((x) => !meets(s, x)) ? "meets the " + hours(s.goal_percent) + "% goal" : "";
  }
  /** Fewest stores whose first days say something about the rest of everyone's week, and how far off those days must be. */
  const PACE_CHECK = { stores: 5, off: 0.1 };
  /**
   * Once the first days of a week are in, what they say about the rest of it. Stores tend to run over or under together, so the pace is read across all of them.
   * sales_so_far is each finished day's net sales, null until it is saved. Returns null when there is too little to go on. Changes nothing by itself.
   */
  function midweek(stores, choices = {}) {
    const open = (w, i) => w.days[i].open, all = stores.filter((s) => s.this_week.sales && s.cost && s.goal_percent !== null).map((s) => ({ s, w: s.this_week, d: draftOf(s.status === "waiting" ? { ...s, status: "draft" } : s, choices[s.wallet_id] || {}) })).filter((x) => x.d.sales && x.d.days);
    const has = (x, i) => !open(x.w, i) || (x.w.sales_so_far?.[i] ?? null) !== null;
    let done = 0; while (done < 6 && all.filter((x) => open(x.w, done) && has(x, done)).length >= PACE_CHECK.stores) done++;
    const read = all.filter((x) => x.w.days.slice(0, done).every((_, i) => has(x, i))); if (!done || done > 4 || read.length < PACE_CHECK.stores) return null;
    const sum = (l) => l.reduce((a, b) => a + b, 0), rows = read.map((x) => { const by = x.w.sales.by_day, k = x.d.sales.used / sum(by); return { ...x, plan: by.map((v) => v * k), took: sum(x.w.days.slice(0, done).map((_, i) => (open(x.w, i) ? x.w.sales_so_far[i] : 0))) }; });
    const expected = sum(rows.map((r) => sum(r.plan.slice(0, done)))), took = sum(rows.map((r) => r.took)), pace = expected > 0 ? took / expected : 1, next = done + 1;
    const out = rows.map(({ s, w, d, plan, took: mine }) => {
      const sales = mine + sum(plan.slice(done)) * pace, goal = D.guideAt({ cost: s.cost, goal: s.goal_percent, minimum: w.minimum_hours, maximum: w.maximum_hours }, sales).hours, left = sum(d.days.slice(next)), n = w.days.filter((x) => x.open).length, crew = (w.minimum_hours / (n || 1)) * w.days.slice(next).filter((x) => x.open).length;
      const gap = goal - sum(d.days), move = gap < 0 ? -Math.min(-gap, Math.max(0, left - crew)) : gap;
      return { s, sales, goal, hours: sum(d.days), move: Math.abs(move) > D.LIMITS.over ? Math.round(move) : 0 };
    });
    return { days: days(rows[0].w.days.slice(0, done).map((x) => x.date)), from: rows[0].w.days[next].day, took, expected, pace, off: Math.abs(pace - 1) >= PACE_CHECK.off, stores: rows.length, left_out: stores.filter((s) => !read.some((x) => x.s === s)).map((s) => s.name), rows: out };
  }
  const explain = (reasons) => WHY[0][0].test(reasons.join(" ")) && WHY[2][0].test(reasons.join(" ")) ? "This week is too far ahead to plan. It fills in by itself about three weeks before it starts." : reasons.map((r) => (WHY.find(([re]) => re.test(r)) || [0, r])[1]).join(" ");
  const statusOf = (d) => d.group === "approved" ? "Approved" : d.group === "missing" ? explain(d.reasons) : d.group === "waiting" ? "Waiting on your answer" : d.group === "judgment" && !d.picked && !d.edited ? "Your choice: " + [...new Set(d.options.map((o) => hours(o.hours)))].join(" or ") : "Ready to approve";
  /** One sentence on where a store's week stands. */
  function storeLine(s, d) {
    if (d.group === "approved") return "Approved" + (d.hours === null ? "." : " at " + hours(d.hours) + " hours.");
    if (d.group === "missing") return explain(d.reasons);
    if (d.group === "waiting") { const open = days(s.this_week.days.filter((x) => x.open && !x.hours && !x.confirmed_open).map((x) => x.date)); return "No shifts are published " + open + ". These figures assume the store is open " + open + "."; }
    if (d.group === "judgment" && !d.picked && !d.edited) return "This one needs your choice. " + d.reasons.join(" ");
    return because(s, d);
  }
  /** Why these hours: what changes from the published schedule, and how the week sits against what its sales pay for. */
  function because(s, d) {
    const w = s.this_week, was = w.days.map((x) => x.hours ?? 0), move = d.days.map((h, i) => Math.round((h - was[i]) * 10) / 10), up = move.flatMap((v, i) => (v > 0 ? [i] : [])), down = move.flatMap((v, i) => (v < 0 ? [i] : [])), total = (l) => hours(Math.abs(l.reduce((t, i) => t + move[i], 0))), on = (l) => (l.length > 3 ? l.length + " days" : list(l.map((i) => w.days[i].day)));
    const change = !w.published_hours ? "Nothing is published yet, so this starts from the store's usual week." : !up.length && !down.length ? "Keep the published schedule. Every open day has a crew."
      : [up.length ? "Adds " + total(up) + " hours " + (up.length > 1 ? "across " : "on ") + on(up) + (up.length === 1 ? (was[up[0]] ? ", which had " + hours(was[up[0]]) : ", which had none") : "") : "", down.length ? "takes " + total(down) + " off " + on(down) : ""].filter(Boolean).join(up.length === 1 && down.length ? ", and " : " and ").replace(/^t/, "T") + ".";
    const over = Math.round((d.hours - d.guide.hours) * 10) / 10, pays = hours(d.guide.hours) + " hours its sales pay for.";
    return change + " " + (d.guide.rule === "minimum" && over <= D.LIMITS.over ? "Sales are too low for the goal, so minimum crew sets the week." : Math.abs(over) <= D.LIMITS.over ? "That is near the " + pays : "That is " + hours(Math.abs(over)) + (over > 0 ? " over" : " under") + " the " + pays);
  }
  /** The open days with no shifts, short enough for a list. */
  const blank = (s) => { const l = s.this_week.days.filter((x) => x.open && !x.hours && !x.confirmed_open); return s.this_week.published_hours ? "No shifts " + days(l.map((x) => x.date)) + " yet." : "Nothing is published yet."; };
  /** Stores in the order a person should look at them: a choice first, approved last. */
  const byNeed = (rows) => [...rows].sort((a, b) => NEED.indexOf(a.d.group) - NEED.indexOf(b.d.group) || a.s.name.localeCompare(b.s.name));
  /** Stores that wait for a choice, the one furthest over its labor goal first. */
  const choices = (groups) => [...(groups.find((g) => g.key === "judgment")?.stores || [])].sort((a, b) => (b.d.percent ?? 0) - b.s.goal_percent - ((a.d.percent ?? 0) - a.s.goal_percent) || a.s.name.localeCompare(b.s.name));
  /** The stores one press can approve: every open day covered and nothing left to choose. */
  const clear = (groups) => groups.filter((g) => ["trim", "add", "fresh", "ready"].includes(g.key)).flatMap((g) => g.stores);
  /** The same review for one store only. id is empty for every store. */
  function scopeTo(all, id) {
    if (!id) return all;
    const s = all.stores.find((x) => x.wallet_id === id); if (!s) return { ...all, stores: [] };
    const l = s.last_week, mine = (list) => list.filter((x) => x.wallet_id === id), none = (v) => (v === null || v === undefined ? [s.name] : []);
    const shared = (all.shared_closed || []).map((q) => ({ ...q, stores: mine(q.stores), closed: mine(q.closed), open: mine(q.open) })).filter((q) => q.stores.length + q.closed.length + q.open.length).map((q) => ({ ...q, question: "Is " + s.name + " closed " + dayOf(q.date) + "?" }));
    return { ...all, stores: [s], shared_closed: shared, headline: s.name + ", " + span(s.this_week.start, s.this_week.end), summary: { ...all.summary, last_week: { sales: l.sales, worked_hours: l.worked_hours, scheduled_hours: l.scheduled_hours, variance: l.variance, labor_percent: l.labor_percent, labor_parts: l.labor_parts, goal_percent: s.goal_percent, labor_estimated: l.labor_basis === "estimate", unapproved_entries: l.unapproved_entries, sales_left_out: none(l.sales), labor_left_out: none(l.labor_percent) } } };
  }
  /** What happened in a finished week. next is the review of the week after it, which reads the finished one. */
  function finished(next) {
    const rows = [...next.stores].sort((a, b) => a.name.localeCompare(b.name)).map((s) => ({ s, sales: s.last_week.sales, hours: s.last_week.worked_hours, published: s.last_week.scheduled_hours, cost: s.last_week.labor_cost, percent: s.last_week.labor_percent }));
    const add = (k) => (rows.length && rows.every((r) => r[k] !== null && r[k] !== undefined) ? rows.reduce((t, r) => t + r[k], 0) : null), sales = add("sales"), cost = add("cost");
    return { rows, total: { stores: rows.length, sales, hours: add("hours"), published: add("published"), cost, percent: sales && cost !== null ? Math.round((cost / sales) * 1000) / 10 : null } };
  }
  /** Mondays of the weeks that start in a month, "2027-03". */
  function monthWeeks(month) {
    const out = []; for (let d = new Date(month + "-01T12:00:00Z"); d.toISOString().startsWith(month); d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() === 1) out.push(d.toISOString().slice(0, 10));
    return out;
  }
  /** What to say on a store's card about the hours it really works. */
  function workNote(d) {
    if (d.group === "approved" || d.hours === null || d.hours === undefined) return "";
    if (d.recent === null) return "There are not three full weeks of timesheets to compare with, so these hours are not checked against what the store really works.";
    return d.light && d.edited ? "Your " + hours(d.hours) + " hours are " + Math.round((1 - d.hours / d.recent) * 100) + "% less than the " + hours(d.recent) + " a week the store has been working." : "";
  }
  /** Last week's stores by how far they ran over their schedule, the furthest first. Unknown goes last. */
  const byOverrun = (stores) => [...stores].sort((a, b) => (b.last_week.variance ?? -Infinity) - (a.last_week.variance ?? -Infinity) || a.name.localeCompare(b.name));
  /** Days last week that stores were closed, with how many, so a short week is not read as a bad one. */
  function shortWeek(stores) {
    const by = new Map();for (const s of stores) for (const d of s.last_week.closed_dates) by.set(d, [...(by.get(d) || []), s.name]);
    if (!by.size) return "";
    const say = (n) => (n.length === stores.length ? (n.length === 1 ? "It was" : n.length === 2 ? "Both stores were" : "All " + n.length + " stores were") : n.length > 3 ? n.length + " of " + stores.length + " stores were" : list(n) + (n.length > 1 ? " were" : " was"));
    const same = new Map();for (const [d, n] of [...by].sort()) same.set(n.join("|"), [...(same.get(n.join("|")) || []), d]);
    return [...same].map(([k, dates]) => say(k.split("|")) + " closed " + list(dates.map(dayOf)) + ".").join(" ") + " Sales were lower than a full week, and salaries did not shrink with them, so labor reads higher.";
  }
  // Whether a store is open is asked before how busy it will be.
  const settled = (s, date) => { const d = s.this_week.days.find((x) => x.date === date); return !!d?.open && !(s.status === "waiting" && !d.hours && !d.confirmed_open); };
  /** Days with nothing to compare them with last year, each with the stores it affects. */
  function noCompare(stores) {
    const by = new Map();
    for (const s of stores) if (s.status !== "approved") for (const g of s.this_week.sales?.no_compare || []) if (settled(s, g.date)) by.set(g.date, { date: g.date, last_date: g.last_date, holiday: g.holiday, stores: [...(by.get(g.date)?.stores || []), s] });
    return [...by.values()].sort((a, b) => b.holiday - a.holiday || a.date.localeCompare(b.date));
  }
  const PACE = [[1, "Normal"], [0.75, "A quarter slower"], [0.5, "Half"]];
  /** Dollars as a person types them. null is not a number the plan can use. */
  function amount(text) {
    const t = String(text).replace(/[$,\s]/g, ""), v = t === "" ? NaN : Number(t);
    return Number.isFinite(v) && v > 0 && v <= 1e6 ? v : null;
  }
  function dayHours(text) { const t = String(text).trim(), v = t === "" ? 0 : Number(t); return Number.isFinite(v) && v >= 0 && v <= 300 ? Math.round(v * 10) / 10 : null; }

  /** The planner records a reason for any plan above the labor goal. automatic is null when only a person can give it. */
  function reasonFor(s, d) {
    if (!s.cost || !d.sales || D.costAt(s.cost, d.budget, d.sales.used) <= (d.sales.used * s.goal_percent) / 100 + 0.01) return { needed: false, automatic: null };
    if (d.budget <= s.this_week.minimum_hours) return { needed: true, automatic: "Minimum crew. Sales are too low for the " + hours(s.goal_percent) + "% labor goal." };
    if (d.budget <= d.guide.hours + D.LIMITS.over) return { needed: true, automatic: "Within " + D.LIMITS.over + " hours of the " + hours(d.guide.hours) + " hours its sales pay for." };
    return { needed: true, automatic: d.picked && !d.edited ? "Chosen in the Sunday review: " + d.picked.label + ", " + hours(d.hours) + " hours." : null };
  }
  const draftBody = (s, d) => ({ wallet_id: s.wallet_id, week_start: s.this_week.start, projected_sales: Math.round(d.sales.used * 100) / 100, projection_source: "Sunday review", sales_metric: "net_sales",
    confirmed_hours: d.budget, day_hours: d.days, closed_dates: s.this_week.closed_dates, revision: s.run?.revision, assignments: s.run?.assignments || [], note: "Set in the Sunday review." });
  /** Said only when the goal cannot be met with minimum crew at the sales in use. */
  function unreachable(s, d) {
    if (!d.needed || d.needed <= d.sales.used) return "";
    return hours(s.goal_percent) + "% is not reachable this week. Minimum crew is " + hours(d.guide.hours) + " hours, which puts labor near " + D.percentAt(s.cost, d.guide.hours, d.sales.used) + "%. It would take about " + money(d.needed) + " in sales, " + money(d.needed - d.sales.used) + " more than expected.";
  }

  function lines(s) {
    const w = s.this_week, go = s.approved, plan = go.days, was = w.published_hours === null ? null : w.days.map((d) => d.hours ?? 0), out = [];
    if (!plan) return [s.name + ": the week is approved at " + hours(go.hours) + " hours."];
    const total = plan.reduce((a, b) => a + b, 0), change = (i) => (was === null ? 0 : Math.round((plan[i] - was[i]) * 10) / 10), gaps = was === null ? [] : w.days.flatMap((d, i) => (d.open && was[i] < D.LIMITS.thin && plan[i] > was[i] ? [i] : []));
    const blank = gaps.length && was.every((h) => !h);
    if (blank) out.push("No shifts are published yet. Please publish these today.");
    else for (const i of gaps) out.push(w.days[i].day + (was[i] ? " has only " + hours(was[i]) + " hours" : " has no published shifts") + ". Please " + (was[i] ? "bring it to " : "add ") + hours(plan[i]) + " hours" + (i === gaps[0] ? " first" : "") + ".");
    out.push(w.days.flatMap((d, i) => (d.open || plan[i] ? [d.day.slice(0, 3) + " " + hours(plan[i]) + (!blank && change(i) && !gaps.includes(i) ? " (was " + hours(was[i]) + ")" : "")] : [])).join(", ") + ". " + hours(total) + " hours in all.");
    if (was && !gaps.length && w.days.every((_, i) => !change(i))) out.push("That is your schedule as published.");
    if (go.hours > total + 0.5) out.push("You have room for up to " + hours(go.hours) + " hours if you need them.");
    if (w.unfilled_hours) out.push(hours(w.unfilled_hours) + " published hours have no one on them. Please fill or remove those shifts so each day matches.");
    if (w.closed_dates.length) out.push("Closed " + days(w.closed_dates) + ".");
    if (s.last_week.unapproved_entries) out.push("Please also approve last week's " + (s.last_week.unapproved_entries === 1 ? "open timesheet entry" : s.last_week.unapproved_entries + " open timesheet entries") + ".");
    return [s.name, ...out];
  }
  const same = (a, b) => { const n = (v) => String(v || "").trim().toLowerCase(), x = n(a), y = n(b); return !!x && !!y && (x === y || (!x.includes(" ") && y.split(/\s+/)[0] === x)); };
  /**
   * One message per area manager, ready once every store of theirs is approved. A store with no saved name gets its own, because guessing would send it to the wrong person.
   * viewer is the name of the person reading: stores they run themselves are listed as own, without a message.
   */
  function messages(stores, viewer = null) {
    const groups = new Map(), own = [];
    for (const s of [...stores].sort((a, b) => a.name.localeCompare(b.name))) {
      if (s.status === "missing") continue;
      if (same(s.manager, viewer)) { own.push(s.name); continue; }
      const key = s.manager ? "m:" + s.manager : "s:" + s.wallet_id; groups.set(key, [...(groups.get(key) || []), s]);
    }
    const ready = [], held = [];
    for (const [key, mine] of groups) {
      const to = mine[0].manager || null, names = mine.map((s) => s.name), left = mine.filter((s) => s.status !== "approved").map((s) => s.name);
      if (left.length) { held.push({ key, to, stores: names, left }); continue; }
      ready.push({ key, to, stores: names, text: "Hi" + (to ? " " + to : "") + ", here is the plan for " + span(mine[0].this_week.start, mine.map((s) => s.this_week.end).sort().at(-1)) + ".\n\n" + mine.map((s) => lines(s).join("\n")).join("\n\n") + "\n\nIf something doesn't work for your team, reply here before you change the schedule." });
    }
    return { ready, held, own };
  }
  /** The sign-in link comes back to the plain wallet address. This is the review a person was opening before it, or null. */
  function afterSignIn(saved, { search, hash, now }) {
    let was = null; try { was = JSON.parse(saved); } catch { /* not ours */ }
    if (!was || search || /error_code=/.test(hash) || !/^\d{4}-\d{2}-\d{2}$/.test(was.week || "") || !(now - was.at >= 0 && now - was.at <= 36e5)) return null;
    return "?view=payroll&labor=1&week=" + was.week + "&review=1";
  }
  globalThis.FranSundayReviewCore = { draftOf, midweek, advice, optionNote, afterSignIn, grouped, figures, weekRows, explain, storeLine, blank, byNeed, choices, clear, scopeTo, finished, monthWeeks, workNote, byOverrun, shortWeek, noCompare, PACE, amount, dayHours, reasonFor, draftBody, unreachable, messages, span, days, dayOf, hours, list, money };
})();
