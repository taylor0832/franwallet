/* Sunday review: what each question offers, when a reason is needed, and the manager messages. No page, network or stored data. */
(() => {
  "use strict";
  const round = (v, p = 1) => Math.round((v + Number.EPSILON) * 10 ** p) / 10 ** p, hours = (v) => String(round(v)), OVER = 4;
  const at = (d, o) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { ...o, timeZone: "UTC" }), short = (d) => at(d, { month: "short", day: "numeric" }), weekday = (d) => at(d, { weekday: "long" });
  const span = (a, b) => short(a) + "–" + (a.slice(0, 7) === b.slice(0, 7) ? at(b, { day: "numeric" }) : short(b));
  const list = (n) => (n.length < 2 ? n.join("") : n.slice(0, -1).join(", ") + " and " + n.at(-1)), days = (dates) => list(dates.map(weekday));
  const RANK = { decide: 0, missing: 1, waiting: 2, ready: 3, approved: 4 };
  const order = (stores) => [...stores].sort((a, b) => RANK[a.status] - RANK[b.status] || a.name.localeCompare(b.name));

  /** The recommended action first, then its alternative. closed marks days closed and redrafts; hours approves the store. */
  function choices(s) {
    const d = s.decision, w = s.this_week;
    if (!d) return s.status === "ready" ? [{ label: "Approve " + hours(s.approve_hours) + " hours", hours: s.approve_hours }] : [];
    const go = d.recommended_hours;
    if (d.kind === "over_guide") return [{ label: "Trim to " + hours(go), hours: go }, { label: "Keep " + hours(d.keep_hours), hours: round(d.keep_hours) }];
    if (d.confirmed_open) return [{ label: "Approve " + hours(go) + " hours", hours: go }];
    if (d.kind === "empty_day") return [{ label: "Closed " + days(d.dates), closed: d.dates }, { label: "Open " + days(d.dates) + ", approve " + hours(go), hours: go }];
    return [{ label: "Approve " + hours(go) + " hours", hours: go }, ...(go > w.minimum_hours ? [{ label: "Minimum crew, " + hours(w.minimum_hours), hours: w.minimum_hours }] : [])];
  }
  // The same arithmetic the server uses for the draft. other_percent is payroll tax and delivery, when the crew cost leaves them out.
  const costAt = (s, h) => Math.max(0, h - s.cost.salaried_hours) * s.cost.rate + s.cost.fixed + (s.this_week.expected_sales * (s.cost.other_percent || 0)) / 100;
  const percentAt = (s, h) => (s.cost && s.this_week.expected_sales > 0 ? round((costAt(s, h) / s.this_week.expected_sales) * 100) : null);
  /** The planner records a reason for any budget above the labor goal. automatic is null when only a person can give it. */
  function reasonFor(s, h) {
    const w = s.this_week;
    if (!s.cost || costAt(s, h) <= (w.expected_sales * s.goal_percent) / 100 + 0.01) return { needed: false, automatic: null };
    if (h <= w.minimum_hours) return { needed: true, automatic: "Minimum crew. Sales are too low for the " + hours(s.goal_percent) + "% labor goal." };
    return { needed: true, automatic: h <= w.guide_hours + OVER ? "Published schedule is within " + OVER + " hours of the " + hours(w.guide_hours) + "-hour guide." : null };
  }
  /** A person's answer to a question asked once for many stores. picks: closed, open or null (ask again) by store; week: each store's closed days now. */
  function answer(now, question, picks, week) {
    const next = { closed: { ...now.closed }, open: { ...now.open } }, without = (list) => (list || []).filter((d) => d !== question.date);
    for (const [id, pick] of Object.entries(picks)) {
      next.closed[id] = [...without(now.closed[id] || week[id]), ...(pick === "closed" ? [question.date] : [])];
      if (pick === "open" || now.open[id] || pick === null) next.open[id] = [...without(now.open[id]), ...(pick === "open" ? [question.date] : [])];
    }
    return next;
  }
  function checkHours(s, value) {
    const h = String(value).trim() === "" ? NaN : Number(value);
    if (!Number.isFinite(h) || h <= 0 || h > 1000) throw Error("Enter the hours for " + s.name + ".");
    if (h < s.this_week.minimum_hours) throw Error(s.name + "'s minimum crew is " + hours(s.this_week.minimum_hours) + " hours. Enter that or more.");
    return round(h);
  }
  const draftBody = (s, h) => ({ wallet_id: s.wallet_id, week_start: s.this_week.start, projected_sales: s.this_week.expected_sales, projection_source: "Sunday draft from saved daily sales", sales_metric: "net_sales",
    confirmed_hours: h, closed_dates: s.this_week.closed_dates, revision: s.run?.revision, assignments: s.run?.assignments || [], note: "Set in the Sunday review." });

  const unlocked = (stores) => stores.some((s) => s.status === "approved") && stores.every((s) => s.status === "approved" || s.status === "missing");
  function line(s) {
    const w = s.this_week, have = w.published_hours, go = s.approved_hours, empty = w.days.filter((d) => d.open && d.hours === 0).map((d) => d.date);
    const say = have === null ? "the week is approved at " + hours(go) + " hours." : have === 0 ? "no shifts are published yet. Please publish up to " + hours(go) + " hours today."
      : empty.length ? days(empty) + (empty.length > 1 ? " have" : " has") + " no shifts yet. Please add them and keep the week to " + hours(go) + " hours."
      : have > go + 0.05 ? "please trim the schedule from " + hours(have) + " to " + hours(go) + " hours." : go > have + 0.05 ? "your schedule is approved at " + hours(have) + " hours, with room for up to " + hours(go) + "."
      : "your schedule is approved as published, " + hours(go) + " hours.";
    return s.name + ": " + say + (w.closed_dates.length ? " Closed " + days(w.closed_dates) + "." : "");
  }
  /** One message per saved manager. A store with no manager saved gets its own message, because guessing would send it to the wrong person. */
  function messages(stores) {
    const groups = new Map();
    for (const s of stores.filter((x) => x.status === "approved")) { const key = s.manager ? "m:" + s.manager : "s:" + s.wallet_id; groups.set(key, [...(groups.get(key) || []), s]); }
    return [...groups].map(([key, own]) => ({ key, to: own[0].manager || null, stores: own.map((s) => s.name),
      text: "Hi" + (own[0].manager ? " " + own[0].manager : "") + ", here is the plan for " + span(own[0].this_week.start, own.map((s) => s.this_week.end).sort().at(-1)) + ".\n\n" + own.map(line).join("\n") + "\n\nIf something doesn't work for your team, reply here before changing the schedule." }));
  }
  globalThis.FranSundayReviewCore = { order, choices, answer, percentAt, reasonFor, checkHours, draftBody, unlocked, messages, span, days, hours };
})();
