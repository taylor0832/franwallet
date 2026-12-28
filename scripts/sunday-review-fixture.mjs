// Answers for the Sunday review in the local preview. Every store, manager and figure is invented.
// It copies the shape the labor-agent function returns and keeps approvals in memory, so the page can be clicked through.
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), r1 = (v) => Math.round(v * 10) / 10, sum = (a) => a.reduce((x, y) => x + y, 0);
const STORES = [
  { id: 'maple', name: 'Maple Street, UT', manager: 'Sam', sales: 8240, last: 7910, worked: 106.5, over: 3.5, hours: [15, 14, 16, 17, 0, 24] },
  { id: 'cedar', name: 'Cedar Ridge, UT', manager: 'Sam', sales: 8600, last: 8455, worked: 118, over: 9, hours: [18, 17, 19, 20, 22, 32] },
  { id: 'willow', name: 'Willow Creek, UT', manager: 'Lee', sales: 9100, last: 8890, worked: 111, over: -2.5, hours: [17, 16, 18, 19, 0, 27] },
  { id: 'birch', name: 'Birch Hollow, UT', manager: null, sales: 5200, last: 5015, worked: 92, over: 4, min: 90, hours: [0, 0, 0, 0, 0, 0] },
  { id: 'oak', name: 'Oak Avenue, UT', manager: null, sales: 9800, last: 9620, worked: 113, over: 0, hours: [16, 16, 18, 19, 0, 27] },
  { id: 'aspen', name: 'Aspen Grove, UT', manager: null, sales: null, last: null, worked: 98.5, over: 1, hours: [15, 15, 15, 16, 17, 22] }];
const runs = {}, RATE = 16, FIXED = 60, OTHER = 6, PAID = { start: '2027-01-01', end: '2027-02-20' };
const people = [{ email: 'leader@example.test', on: false, stores: ['Maple Street, UT', 'Willow Creek, UT'] }, { email: 'area@example.test', on: false, stores: ['Oak Avenue, UT'] }];

function draft(s, start, closedDates, openDates = []) {
  const run = runs[s.id], closed = closedDates ?? run?.closed ?? [], open = DAYS.map((_, i) => i < 6 && !closed.includes(add(start, i))), share = sum([0, 1, 2, 3, 4, 5].filter((i) => open[i]).map((i) => [.13, .13, .14, .15, .18, .27][i]));
  const expected = s.sales === null ? null : Math.round(s.sales * share), minimum = Math.ceil((s.min || 80) * open.filter(Boolean).length / 6), target = expected === null ? null : r1((expected * (25 - OTHER) / 100 - FIXED) / RATE), guide = target === null ? null : Math.max(minimum, Math.floor(target));
  const days = DAYS.map((day, i) => ({ date: add(start, i), day, open: open[i], usually_open: i < 6, confirmed_open: open[i] && openDates.includes(add(start, i)), hours: s.hours[i] ?? 0 })), published = sum(s.hours), empty = days.filter((d) => d.open && !d.hours), at = (h) => r1((h * RATE + FIXED) / expected * 100 + OTHER);
  const why = `Expected sales of $${(expected || 0).toLocaleString('en-US')} support about ${target < minimum ? Math.floor(target) + ' hours; minimum crew is ' + minimum : guide + ' hours'}. At ${guide} hours, labor lands near ${at(guide)}%.` + (target < minimum ? ' Sales are too low for 25% with minimum crew.' : ''), base = { recommended_hours: guide, keep_hours: null, dates: [] };
  const decision = expected === null ? null : !published ? { ...base, kind: 'nothing_published', question: `No shifts are published for this week. Ask ${s.manager || 'the manager'} to publish ${guide} hours today?`, reason: why }
    : empty.length ? { ...base, kind: 'empty_day', dates: empty.map((d) => d.date), confirmed_open: empty[0].confirmed_open, question: empty[0].confirmed_open ? `${empty[0].day} is open but has no shifts. Ask ${s.manager || 'the manager'} to add them?` : `No shifts are published for ${empty[0].day}. Is the store closed that day?`, reason: `${published} hours are published on the other days. ` + why.split('. At')[0] + '.' }
    : published - guide > 4 ? { ...base, kind: 'over_guide', keep_hours: published, question: `Trim ${published - guide} hours before the week starts?`, reason: `${published} hours are published. ` + why } : null;
  const last = add(start, -7), confirmed = run?.status === 'confirmed';
  return { wallet_id: s.id, name: s.name, manager: s.manager, approve_hours: decision || expected === null ? null : Math.max(minimum, published), status: confirmed ? 'approved' : expected === null ? 'missing' : decision ? 'decide' : 'ready',
    missing: expected === null ? ['There are not yet three full weeks of saved sales in the last eight.'] : [], goal_percent: 25, cost: { rate: RATE, fixed: FIXED, salaried_hours: 0, other_percent: OTHER }, decision, approved_hours: confirmed ? run.hours : null, run: run ? { id: s.id, revision: run.revision, status: run.status, assignments: [] } : null,
    last_week: { start: last, end: add(last, 5), sales: s.last, missing_sales: s.last === null ? [add(last, 2), add(last, 3)] : [], closed_dates: [], worked_hours: s.worked, scheduled_hours: s.worked - s.over, variance: s.over, labor_cost: s.last === null ? null : s.worked * RATE + FIXED + s.last * OTHER / 100, labor_percent: s.last === null ? null : r1((s.worked * RATE + FIXED) / s.last * 100 + OTHER), labor_basis: s.last === null ? null : 'payroll', labor_basis_as_of: s.last === null ? null : PAID.end, labor_pay_dates: s.last === null ? null : PAID, labor_other_percent: s.last === null ? null : OTHER, problem_entries: s.id === 'cedar' ? 1 : 0, unapproved_entries: 0, breaks_not_read: 0 },
    this_week: { start, end: add(start, 5), closed_dates: closed, expected_sales: expected, basis: expected === null ? null : { last_year_week: add(start, -364) }, target_hours: target, minimum_hours: minimum, maximum_hours: null, minimum_crew_only: target !== null && target < minimum, maximum_capped: false, guide_hours: guide, published_hours: published, unfilled_hours: s.id === 'oak' ? 6 : 0, days } };
}
export function sundayReview(body) {
  const s = STORES.find((x) => x.id === body?.wallet_id), run = s && runs[s.id];
  if (body?.action === 'draft') { runs[s.id] = { status: 'draft', revision: (run?.revision || 0) + 1, hours: body.confirmed_hours, closed: body.closed_dates }; return { run: { id: s.id, ...runs[s.id] } }; }
  if (body?.action === 'confirm') { Object.assign(run, { status: 'confirmed', revision: run.revision + 1 }); return { run: { id: s.id, ...run } }; }
  if (body?.action === 'reopen') { Object.assign(run, { status: 'draft', revision: run.revision + 1 }); return { run: { id: s.id, ...run } }; }
  if (body?.action === 'sunday_recipients') { const p = people.find((x) => x.email === body.email); if (p) p.on = body.on; return { available: true, people }; }
  if (body?.action !== 'sunday_review') return {};
  const stores = STORES.map((x) => draft(x, body.week_start, body.closed_dates?.[x.id], body.open_dates?.[x.id])), shared = [];
  // Friday is empty at most stores, so it is asked once.
  const date = add(body.week_start, 4), friday = (x) => x.this_week.days[4], group = (list) => list.map((x) => ({ wallet_id: x.wallet_id, name: x.name })), asked = stores.filter((x) => x.status !== 'missing' && x.status !== 'approved' && friday(x).open && !friday(x).hours && !friday(x).confirmed_open);
  shared.push({ date, question: asked.length ? `${asked.length === 1 ? 'Is ' + asked[0].name : 'Are these ' + asked.length + ' stores'} closed Friday, Mar ${Number(date.slice(8))}?` : null, stores: group(asked), closed: group(stores.filter((x) => !friday(x).open)), open: group(stores.filter((x) => friday(x).confirmed_open)) });
  for (const x of asked) if (x.this_week.published_hours) Object.assign(x, { status: 'waiting', decision: null, approve_hours: null });
  const known = stores.filter((x) => x.last_week.sales !== null), count = (k) => stores.filter((x) => x.status === k).length, sales = sum(known.map((x) => x.last_week.sales));
  return { week_start: body.week_start, stores, shared_closed: shared, closed_stores: [{ name: 'Elm Corner, UT', reason: 'Owner confirmed closed' }], not_set_up: [], sources: { sales_read_at: '2027-03-07T13:15:00Z', schedule_read_at: '2027-03-07T14:02:00Z', hours_read_at: '2027-03-07T14:02:00Z', over_hours: 4 },
    summary: { total: stores.length, ready: count('ready'), decide: count('decide'), waiting: count('waiting'), missing: count('missing'), approved: count('approved'), last_week: { sales, sales_left_out: ['Aspen Grove, UT'], labor_percent: r1(sum(known.map((x) => x.last_week.labor_cost)) / sales * 100), goal_percent: 25, labor_estimated: false, labor_left_out: ['Aspen Grove, UT'] } } };
}
