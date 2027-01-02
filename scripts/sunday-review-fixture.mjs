// Answers for the Sunday review in the local preview. Every store, manager and figure is invented.
// It copies the shape the labor-agent function returns and keeps answers and approvals in memory, so the page can be clicked through.
import '../fran-sunday-hours.js';
const { draftWeek, costAt, percentAt } = globalThis.FranSundayHours;
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], SHARE = [.13, .13, .14, .15, .18, .27, 0];
const add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), r1 = (v) => Math.round(v * 10) / 10, sum = (a) => a.reduce((x, y) => x + y, 0);
const STORES = [
  { id: '00000000-0000-4000-8000-0000000000a1', name: 'Maple Street, UT', manager: 'Sam', sales: 9700, last: 5910, worked: 86.5, over: 3.5, late: 6, hours: [15, 14, 16, 17, 0, 24] },
  { id: 'cedar', name: 'Cedar Ridge, UT', manager: 'Sam', sales: 10200, last: 6455, worked: 98, over: 14, late: 0, hours: [20, 19, 21, 22, 0, 28] },
  { id: 'willow', name: 'Willow Creek, UT', manager: 'Lee', sales: 9100, last: 5890, worked: 91, over: -2.5, late: 11, hours: [18, 17, 19, 20, 3, 27] },
  { id: 'birch', name: 'Birch Hollow, UT', manager: null, sales: 5200, last: 3015, worked: 72, over: 4, late: 0, min: 90, hours: [16, 0, 16, 15, 0, 19], loose: [0, 0, 0, 0, 0, 8] },
  { id: 'elm', name: 'Elm Park, UT', manager: 'Lee', sales: 9300, last: 6100, worked: 104, over: 9, late: 3, hours: [24, 23, 24, 25, 0, 32] },
  { id: 'oak', name: 'Oak Avenue, UT', manager: 'Robin', sales: 9800, last: 6620, worked: 93, over: 0, late: 0, hours: [16, 16, 18, 19, 18, 21] },
  { id: 'fern', name: 'Fern Hill, UT', manager: 'Robin', sales: 9600, last: 6200, worked: 88, over: 1, late: 0, hours: [0, 0, 0, 0, 0, 0], usual: [17, 16.5, 17, 17.5, 18, 24, 0] },
  { id: 'hazel', name: 'Hazel Court, UT', manager: 'Robin', sales: 9800, last: 6650, worked: 92, over: 1, late: 0, real: [22, 21, 23, 24, 26, 30, 0], hours: [16, 16, 18, 19, 18, 21] },
  { id: 'aspen', name: 'Aspen Grove, UT', manager: null, sales: null, last: null, worked: 78.5, over: 1, late: 0, hours: [15, 15, 15, 16, 17, 22] }];
const goals = {}, runs = {}, answers = {}, normal = {}, RATE = 16, FIXED = 60, OTHER = 6, PAID = { start: '2027-01-01', end: '2027-02-20' };
// Hours each store really works by day; a store with no published week here has none saved, which the page says.
const real = (s) => s.real || [0, 1, 2, 3, 4, 5, 6].map((d) => (d < 6 ? Math.round((s.worked / 6) * 2) / 2 : 0));
// PREVIEW_MIDWEEK=0.8 shows the week after Monday's sales came in at 80% of the plan.
// Whether the preview's signed-in person is on the review's list. PREVIEW_REVIEW=off shows what everyone else sees.
const listed = () => globalThis.process?.env?.PREVIEW_REVIEW !== 'off';

function draft(s, start) {
  const run = runs[s.id], done = run?.status === 'confirmed', a = answers[s.id], closed = (done ? run.closed : a?.closed_dates) ?? [], open = DAYS.map((_, i) => i < 6 && !closed.includes(add(start, i))), n = open.filter(Boolean).length, last = add(start, -7), fri = add(start, 4);
  const recent = s.sales && SHARE.map((v, i) => (open[i] ? s.sales * v : 0)), grown = recent && recent.map((v, i) => v * (i === 3 ? 1.12 : 1.06)), hours = s.hours.concat(0), sales = recent && { by_day: recent.map((v, i) => (v + grown[i]) / 2), estimates: [recent, grown], no_compare: open[4] ? [{ date: fri, last_date: add(fri, -365), last_sales: 14, holiday: true }] : [] };
  const cost = { rate: RATE, fixed: FIXED, salaried_hours: 0, other_percent: OTHER }, part = (v) => ({ cost: v, percent: r1(v / s.last * 100) }), parts = s.last && { crew: part(s.worked * RATE), salary: part(FIXED), other: part(s.last * OTHER / 100) };
  return { wallet_id: s.id, name: s.name, manager: s.manager, status: done ? 'approved' : sales ? 'draft' : 'missing', missing: sales ? [] : ['There are not yet three full weeks of saved sales in the last eight.'], goal_percent: 25, cost, choice: { sales: a?.sales ?? null, pace: a?.pace || {} },
    approved: done ? { hours: run.hours, sales: run.sales, days: run.days } : null, run: run ? { id: s.id, revision: run.revision, status: run.status, assignments: [] } : null,
    last_week: { start: last, end: add(last, 5), sales: s.last, missing_sales: s.last ? [] : [add(last, 2), add(last, 3)], closed_dates: [add(last, 4)], worked_hours: s.worked, scheduled_hours: s.worked - s.over, variance: s.over, labor_cost: s.last && costAt(cost, s.worked, s.last), labor_percent: s.last && percentAt(cost, s.worked, s.last), labor_parts: parts, labor_basis: s.last ? 'payroll' : null, labor_basis_as_of: s.last ? PAID.end : null, labor_pay_dates: s.last ? PAID : null, labor_other_percent: s.last ? OTHER : null, problem_entries: s.id === 'cedar' ? 1 : 0, unapproved_entries: s.late, breaks_not_read: 0 },
    this_week: { start, end: add(start, 5), closed_dates: closed, expected_sales: sales && sum(sales.by_day), sales, basis: sales ? { last_year_week: add(start, -364) } : null, minimum_hours: Math.ceil((s.min || 80) * n / 6), maximum_hours: null, normal_day_hours: normal[s.id] ?? 18, usual_days: s.usual ?? null, recent: s.usual ? null : { by_day: real(s), weeks: [6, 0, -6].map((v, i) => ({ start: add(start, -7 * (i + 1)), hours: sum(real(s)) + v })) }, ...(globalThis.process?.env?.PREVIEW_MIDWEEK && sales ? { sales_so_far: sales.by_day.map((v, i) => (i < 1 ? Math.round(v * Number(process.env.PREVIEW_MIDWEEK)) : null)) } : {}), published_hours: sum(hours), unfilled_hours: sum(s.loose || []),
      days: DAYS.map((day, i) => ({ date: add(start, i), day, open: open[i], usually_open: i < 6, confirmed_open: open[i] && !!a?.open_dates.includes(add(start, i)), hours: hours[i], unfilled: s.loose?.[i] || 0 })) } };
}
export function sundayReview(body) {
  const s = STORES.find((x) => x.id === body?.wallet_id), run = s && runs[s.id];
  if (body?.action === 'draft') { runs[s.id] = { status: 'draft', revision: (run?.revision || 0) + 1, hours: body.confirmed_hours, days: body.day_hours, sales: body.projected_sales, closed: body.closed_dates }; return { run: { id: s.id, ...runs[s.id] } }; }
  if (body?.action === 'confirm') { Object.assign(run, { status: 'confirmed', revision: run.revision + 1 }); return { run: { id: s.id, ...run } }; }
  if (body?.action === 'reopen') { Object.assign(run, { status: 'draft', revision: run.revision + 1 }); return { run: { id: s.id, ...run } }; }
  if (body?.action === 'sunday_answer') { answers[s.id] = body.answer; return { saved: true }; }
  if (body?.action === 'sunday_store') { if ('manager_name' in body) s.manager = body.manager_name || null; if ('normal_day_hours' in body) normal[s.id] = body.normal_day_hours; return { saved: true }; }
  // The figures an owner may change. The rest is kept as saved.
  if (body?.action === 'portfolio') return { locations: STORES.map((x) => ({ wallet: { id: x.id, name: x.name }, access: 'owner', config: goals[x.id] || { revision: 3, target_labor_percent: 25, minimum_hours: x.min || 80, weekly_salaried_cost: FIXED, weekly_shared_leadership_cost: null, salaried_schedule_hours: 0, blended_hourly_cost: RATE, baseline_sales: 10000, baseline_hours: 110 } })) };
  if (body?.action === 'save_config') { goals[s.id] = { ...body.config, revision: body.revision + 1 }; return { config: goals[s.id] }; }
  if (body?.action === 'sunday_access') return { on: listed() };
  if (body?.action !== 'sunday_review') return {};
  const stores = STORES.map((x) => draft(x, body.week_start)), date = add(body.week_start, 4), friday = (x) => x.this_week.days[4], group = (list) => list.map((x) => ({ wallet_id: x.wallet_id, name: x.name }));
  // Friday is empty at most stores, so it is asked once.
  const blank = stores.filter((x) => x.status === 'draft' && friday(x).open && !friday(x).hours && !friday(x).confirmed_open), closed = stores.filter((x) => !friday(x).open), open = stores.filter((x) => friday(x).confirmed_open), day = 'Friday, ' + new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  for (const x of blank) x.status = 'waiting';
  const empty = stores.filter((x) => x.status !== 'approved' && x.status !== 'missing' && friday(x).open && !friday(x).hours), known = stores.filter((x) => x.last_week.sales !== null), sales = sum(known.map((x) => x.last_week.sales)), all = stores.map((x) => x.last_week), part = (k) => { const cost = sum(known.map((x) => x.last_week.labor_parts[k].cost)); return { cost, percent: r1(cost / sales * 100) }; };
  return { week_start: body.week_start, stores, viewer: 'Robin Vale', owner_of: STORES.map((x) => x.id), saves_answers: true, headline: empty.length ? `${empty.length} ${empty.length === 1 ? 'store has' : 'stores have'} no published shifts ${day}` : 'Every open day is covered at ' + stores.filter((x) => draftWeek(x, x.choice).group !== 'missing').length + ' stores',
    shared_closed: [{ date, question: blank.length ? `${blank.length === 1 ? 'Is ' + blank[0].name : 'Are these ' + blank.length + ' stores'} closed ${day}?` : null, stores: group(blank), closed: group(closed), open: group(open) }], closed_stores: [{ name: 'Pine Corner, UT', reason: 'Owner confirmed closed' }], not_set_up: [], sources: { sales_read_at: '2027-03-07T13:15:00Z', schedule_read_at: '2027-03-07T14:02:00Z', hours_read_at: '2027-03-07T14:02:00Z', over_hours: 4 },
    summary: { last_week: { sales, sales_left_out: ['Aspen Grove, UT'], worked_hours: sum(all.map((w) => w.worked_hours)), scheduled_hours: sum(all.map((w) => w.scheduled_hours)), variance: sum(all.map((w) => w.variance)), labor_percent: r1(sum(known.map((x) => x.last_week.labor_cost)) / sales * 100), labor_parts: { crew: part('crew'), salary: part('salary'), other: part('other') }, goal_percent: 25, labor_estimated: false, labor_left_out: ['Aspen Grove, UT'], unapproved_entries: sum(all.map((w) => w.unapproved_entries)) } } };
}
