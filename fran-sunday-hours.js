/* Hours for the coming week, day by day. No page, network or stored data.
   The server drafts the Sunday email from the same block, in sunday-hours.mjs. A test in each repository checks the fingerprint of the block: change both copies together. */
(() => {
"use strict";
// <shared>
/** over: hours above the guide that need trimming. thin: an open day under this many hours has no real crew. day: a normal day's crew when a store has not set its own. light: a draft more than this percent under the hours a store really works is a person's choice. */
const LIMITS = {over: 4, thin: 4, day: 18, light: 15};
const plus = (list) => list.reduce((a, b) => a + b, 0), tenth = (v) => Math.round((v + Number.EPSILON) * 10) / 10, hoursText = (h) => String(tenth(h));
const andList = (n) => (n.length < 2 ? n.join('') : n.slice(0, -1).join(n.some((x) => x.includes(',')) ? '; ' : ', ') + ' and ' + n.at(-1));

const costAt = (cost, hours, sales) => Math.max(0, hours - cost.salaried_hours) * cost.rate + cost.fixed + (sales * (cost.other_percent || 0)) / 100;
const percentAt = (cost, hours, sales) => (cost && hours !== null && sales > 0 ? tenth((costAt(cost, hours, sales) / sales) * 100) : null);
/** Hours the sales pay for at the labor goal, never below minimum crew or above the store's saved maximum. */
function guideAt({cost, goal, minimum, maximum}, sales) {
  const target = Math.max(0, ((sales * (goal - (cost.other_percent || 0))) / 100 - cost.fixed) / cost.rate) + cost.salaried_hours, hours = Math.max(minimum, Math.min(maximum ?? Infinity, Math.floor(target + 1e-6)));
  return {target, hours, rule: target < minimum ? 'minimum' : maximum !== null && hours === maximum && target >= maximum + 1 ? 'maximum' : 'sales'};
}
/** What a store would have to sell for these hours to meet its labor goal. */
const salesNeeded = ({cost, goal}, hours) => (goal > (cost.other_percent || 0) ? ((Math.max(0, hours - cost.salaried_hours) * cost.rate + cost.fixed) / (goal - (cost.other_percent || 0))) * 100 : null);
/** The starting number and its range after a person says a day will be slower, and the number in use: theirs if they typed one. */
function salesAt(week, choice = {}) {
  const pace = week.days.map((d) => choice.pace?.[d.date] ?? 1), total = (list) => plus(list.map((v, i) => v * pace[i])), ends = week.sales.estimates.map(total), start = total(week.sales.by_day);
  return {start, low: Math.min(...ends), high: Math.max(...ends), used: choice.sales ?? start};
}
/** Takes half hours off whichever day is longest until the week is down to the total. */
function trimTo(days, total) {
  const out = [...days];
  while (plus(out) - total >= 0.5 - 1e-9) {const i = out.indexOf(Math.max(...out));if (out[i] < 0.5) break;out[i] -= 0.5;}
  return out;
}
/** A week in half hours, as even as the total allows. */
function spread(open, total) {const n = open.filter(Boolean).length, halves = Math.round(total * 2);let extra = n ? halves % n : 0;return open.map((o) => (o ? (Math.floor(halves / n) + (extra-- > 0 ? 1 : 0)) / 2 : 0));}

/**
 * One store's week. s is a store from the review; choice is what a person has set: {sales, pace: {date: share}, option, days}.
 * budget is what gets approved: the hours, or minimum crew when the schedule is lighter, because the planner never saves less.
 * w.recent is what the store really worked in its last three full weeks, or null when that is not known. light says the hours are well under it.
 * group: judgment (a person must pick), trim (add the uncovered day and shorten the longest), add (add the day), fresh (nothing published, drafted from the store's usual week), ready (right as published), or waiting, missing, approved.
 */
function draftWeek(s, choice = {}) {
  const w = s.this_week;
  if (s.status === 'missing') return {group: 'missing', reasons: s.missing};
  // An approved week stays readable even when the figures behind it are no longer complete.
  if (s.approved && !(s.approved.sales && s.cost && s.goal_percent !== null)) return {group: 'approved', days: s.approved.days, hours: s.approved.days ? plus(s.approved.days) : s.approved.hours, budget: s.approved.hours, percent: null, sales: null, guide: null, recent: null, light: false, reasons: [], options: [], uncovered: []};
  const at = {cost: s.cost, goal: s.goal_percent, minimum: w.minimum_hours, maximum: w.maximum_hours}, sales = s.approved?.sales ? {start: s.approved.sales, low: s.approved.sales, high: s.approved.sales, used: s.approved.sales} : salesAt(w, choice), guide = guideAt(at, sales.used);
  const published = w.days.map((d) => (d.open ? d.hours ?? 0 : 0)), have = plus(published), day = w.normal_day_hours ?? LIMITS.day, name = (list) => andList(list.map((i) => w.days[i].day));
  const real = w.recent ? w.days.map((d, i) => (d.open ? w.recent.by_day[i] : 0)) : null, recent = real && plus(real), isLight = (hours) => recent !== null && hours !== null && hours < recent * (1 - LIMITS.light / 100) - 1e-9;
  const finish = (group, days, x = {}) => {const hours = days ? plus(days) : null;return {group, sales, guide, published: have, days, hours, budget: s.approved?.hours ?? (hours === null ? null : Math.max(w.minimum_hours, tenth(hours))), percent: percentAt(s.cost, hours, sales.used), needed: guide.rule === 'minimum' ? salesNeeded(at, guide.hours) : null, recent, light: isLight(hours), reasons: [], options: [], uncovered, picked: null, edited: false, ...x};};
  const uncovered = w.days.flatMap((d, i) => (d.open && (d.hours ?? 0) < LIMITS.thin ? [i] : [])), blank = uncovered.filter((i) => !w.days[i].hours && !w.days[i].confirmed_open);
  if (s.status === 'approved') return finish('approved', s.approved.days);
  if (s.status === 'waiting') return finish('waiting', null);
  const filled = published.map((h, i) => (uncovered.includes(i) ? day : h)), fit = (days) => (plus(days) > guide.hours + LIMITS.over ? trimTo(days, guide.hours) : days);
  const above = have > guide.hours + LIMITS.over, open = w.days.map((d) => (d.open ? d.unfilled || 0 : 0)), loose = plus(open);
  // Nothing published yet: start from what the store usually runs, so nobody plans from a blank week.
  const usual = !have && w.usual_days ? w.days.map((d, i) => (!d.open ? 0 : w.usual_days[i] >= LIMITS.thin ? w.usual_days[i] : day)) : null, heavy = !!usual && plus(usual) > guide.hours + LIMITS.over;
  const option = (key, label, days, x = {}) => {const lost = x.closed ? plus(w.sales.by_day.map((v, i) => (x.closed.includes(w.days[i].date) ? v * (choice.pace?.[w.days[i].date] ?? 1) : 0))) : 0, hours = plus(days);return {key, label, days, hours, percent: percentAt(s.cost, hours, sales.used * (1 - (sales.start > 0 ? lost / sales.start : 0))), ...x};};
  const ask = (reasons, options) => {const picked = options.find((o) => o.key === choice.option) || (options.length === 1 ? options[0] : null);return finish('judgment', choice.days || (picked || options[0]).days, {reasons, options, picked, edited: !!choice.days});};
  // Well under what the store really works: the goal and the recent hours stand side by side and a person picks.
  const settle = (reasons, options) => {
    const first = options[0];if (!isLight(first.hours)) return null;
    const same = have && String(first.days) === String(published), near = Math.abs(first.hours - guide.hours) <= LIMITS.over, goal = guide.rule === 'minimum' ? 'Go to minimum crew, the closest to the goal' : 'Go to the goal', shut = w.days.some((d) => d.usually_open && !d.open);
    const list = [...(near ? [{...first, label: goal + (same ? ', as published' : '')}] : guide.hours < recent ? [option('goal', goal, trimTo(real, guide.hours))] : []), option('recent', 'Keep recent hours', real), ...(near ? [] : [first.key === 'goal' ? {...first, key: 'drafted'} : first]), ...options.slice(1).filter((o) => o.key !== 'usual')];
    const less = Math.round((1 - first.hours / recent) * 100) + '% less than ', weeks = [...w.recent.weeks].reverse().map((x) => hoursText(x.hours));
    return ask([...reasons, (same ? 'The ' + hoursText(first.hours) + ' published hours are ' : near ? 'At ' + hoursText(first.hours) + ' hours this is ' : 'The ' + hoursText(first.hours) + ' hours drafted are ') + less + (shut ? 'the ' + hoursText(recent) + ' the store has been working on these days.' : 'the store has been working: ' + andList(weeks) + ' hours in its last three full weeks.')], list.filter((o, i) => list.findIndex((x) => !!x.closed === !!o.closed && String(x.days) === String(o.days)) === i).slice(0, 3));
  };
  if (usual && !heavy) return settle([], [option('goal', 'Run the usual week', usual)]) || (choice.days ? finish('fresh', choice.days, {edited: true}) : finish('fresh', usual));
  const reasons = heavy ? ['No shifts are published yet. Its usual week is ' + hoursText(plus(usual)) + ' hours, ' + hoursText(plus(usual) - guide.hours) + ' over the guide.'] : !have ? ['No shifts are published for this week.'] : [
    ...(uncovered.length > 1 ? [name(uncovered) + ' are not covered.'] : []), ...(blank.length ? [name(blank) + (blank.length > 1 ? ' have' : ' has') + ' no published shifts, and no one has said whether the store is open.'] : []),
    ...(loose ? [hoursText(loose) + ' published hours are open shifts with no one on them.'] : []), ...(above ? ['It is already at ' + hoursText(have) + ' hours, ' + hoursText(have - guide.hours) + ' over the guide' + (uncovered.length ? ', before ' + name(uncovered) + (uncovered.length > 1 ? ' are' : ' is') + ' covered.' : '.')] : [])];
  if (!reasons.length) {
    const draft = uncovered.length ? fit(filled) : published, group = !uncovered.length ? 'ready' : draft === filled ? 'add' : 'trim';
    return settle([], [option('goal', group === 'ready' ? 'Keep it as published' : 'Cover ' + name(uncovered), draft)]) || (choice.days ? finish(group, choice.days, {edited: true}) : finish(group, draft));
  }
  const closed = blank.length && have ? [option('closed', 'Closed ' + name(blank), filled.map((h, i) => (blank.includes(i) ? 0 : h)), {closed: blank.map((i) => w.days[i].date)})] : [];
  const bare = filled.map((h, i) => (uncovered.includes(i) ? h : h - open[i])), without = loose ? [option('without_open', (uncovered.length ? 'Cover ' + name(uncovered) + ', drop' : 'Drop') + ' the open shifts', (plus(filled) > guide.hours + LIMITS.over ? trimTo(bare, guide.hours) : bare))] : [];
  const all = heavy ? [option('usual_guide', 'Usual week, trimmed to the guide', trimTo(usual, guide.hours)), option('usual', 'Usual week as it is', usual)]
    : !have ? [option('publish', 'Publish a normal crew every day', fit(filled)), ...(guide.hours > w.minimum_hours ? [option('minimum', 'Publish minimum crew', spread(w.days.map((d) => d.open), w.minimum_hours))] : [])]
    : above && uncovered.length ? [option('move', 'Move hours to ' + name(uncovered), trimTo(filled, have)), option('guide', 'Cover ' + name(uncovered) + ' and cut to the guide', trimTo(filled, guide.hours)), ...(closed.length ? closed : [option('add', 'Add ' + name(uncovered) + ' on top', filled)])]
    : above ? [option('guide', 'Trim to the guide', trimTo(published, guide.hours)), option('keep', 'Keep it as published', published), ...without]
    : uncovered.length ? [option('cover', 'Cover ' + name(uncovered), fit(filled)), ...closed, ...without, ...(!closed.length && !without.length ? [option('less', 'Cover with a half crew', published.map((h, i) => (uncovered.includes(i) ? Math.max(h, Math.round(day) / 2) : h)))] : [])]
    : [option('keep', 'Keep the open shifts', published), ...without];
  const options = all.filter((o, i) => all.findIndex((x) => !!x.closed === !!o.closed && String(x.days) === String(o.days)) === i).slice(0, 3);
  return settle(reasons, options) || ask(reasons, options);
}
// </shared>
globalThis.FranSundayHours = {LIMITS, andList, costAt, draftWeek, guideAt, hoursText, percentAt, salesAt, salesNeeded, spread, trimTo};
})();
