// Sunday review page logic on made-up stores. No network.
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import '../fran-sunday-hours.js';import '../fran-sunday-review-core.js';
import {sundayReview} from '../scripts/sunday-review-fixture.mjs';
const C = globalThis.FranSundayReviewCore, D = globalThis.FranSundayHours, DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], FRI = '2027-03-12';
const store = (name, hours = [15, 15, 15, 15, 15, 25], x = {}, w = {}, l = {}) => ({wallet_id: 'w-' + name, name, manager: null, status: 'draft', missing: [], goal_percent: 25, cost: {rate: 20, fixed: 0, salaried_hours: 0, other_percent: 0}, choice: {sales: null, pace: {}}, approved: null, run: null, ...x,
  last_week: {start: '2027-03-01', end: '2027-03-06', variance: 0, closed_dates: [], unapproved_entries: 0, ...l}, this_week: {start: '2027-03-08', end: '2027-03-13', closed_dates: [], published_hours: hours.reduce((a, b) => a + b, 0), unfilled_hours: 0, minimum_hours: 60, maximum_hours: null, normal_day_hours: 18, sales: {by_day: [1000, 1000, 1000, 1000, 1000, 3000, 0], estimates: [[1000, 1000, 1000, 1000, 1000, 3000, 0]], no_compare: []},
    days: DAYS.map((day, i) => ({date: '2027-03-' + String(8 + i).padStart(2, '0'), day, open: i < 6, usually_open: i < 6, confirmed_open: true, hours: hours[i] ?? 0, unfilled: 0})), ...w}});
const NO_FRI = [15, 15, 15, 15, 0, 20], done = (s, days, hours = days.reduce((a, b) => a + b, 0)) => ({...s, status: 'approved', approved: {hours, sales: 8000, days}}), draft = (s, c) => D.draftWeek(s, c);

test('the page and the email share one set of hour rules', () => {
  const block = readFileSync(new URL('../fran-sunday-hours.js', import.meta.url), 'utf8').split('// <shared>\n')[1].split('// </shared>')[0];
  assert.equal(createHash('sha256').update(block).digest('hex').slice(0, 16), 'd447460799249ef6', 'copy the block from the server file sunday-hours.mjs and update both tests');
});
test('stores are grouped by what they need, judgment first and approved last', () => {
  const g = C.grouped([store('Ready'), store('Add', NO_FRI), store('Trim', [15, 15, 15, 15, 0, 30]), store('Judge', [20, 20, 20, 20, 0, 35]), done(store('Done'), [15, 15, 15, 15, 15, 25, 0]), store('Gone', [], {status: 'missing'}), store('Wait', NO_FRI, {status: 'waiting'})]);
  assert.deepEqual(g.map(x => [x.key, x.stores.map(y => y.s.name)]), [['judgment', ['Judge']], ['trim', ['Trim']], ['add', ['Add']], ['ready', ['Ready']], ['waiting', ['Wait']], ['missing', ['Gone']], ['approved', ['Done']]]);
});
test('a person\'s sales number moves a store to another group', () => {
  assert.equal(C.grouped([store('A')], {'w-A': {sales: 6000}})[0].key, 'judgment');
});
test('last week is sorted by overrun, unknown last', () => {
  assert.deepEqual(C.byOverrun([store('A', [], {}, {}, {variance: 1}), store('B', [], {}, {}, {variance: null}), store('C', [], {}, {}, {variance: 9})]).map(s => s.name), ['C', 'A', 'B']);
});
test('a week shortened by closures says which days, and nothing when no store closed', () => {
  const shut = n => store(n, [], {}, {}, {closed_dates: ['2027-03-05']});assert.match(C.shortWeek([shut('A'), shut('B'), shut('C')]), /^All 3 stores were closed Friday, Mar 5\. Sales were lower/);assert.match(C.shortWeek([shut('A'), store('B')]), /^A was closed Friday, Mar 5\./);assert.equal(C.shortWeek([store('A')]), '');
});
test('a day with no comparison is asked about once, after the open question, and not for approved or closed stores', () => {
  const gap = {no_compare: [{date: FRI, last_date: '2026-03-12', last_sales: 3, holiday: true}], by_day: [], estimates: []}, s = (n, x = {}) => store(n, NO_FRI, x, {sales: gap}), shut = s('Shut'), waiting = s('Wait', {status: 'waiting'});shut.this_week.days[4].open = false;waiting.this_week.days[4].confirmed_open = false;
  assert.deepEqual(C.noCompare([s('A'), s('B'), shut, waiting, done(s('Done'), NO_FRI)]).map(g => [g.date, g.stores.map(x => x.name)]), [[FRI, ['A', 'B']]]);
});
test('typed dollars and hours are read as people write them, and nonsense is refused', () => {
  assert.deepEqual(['$8,250', '8250.5', ' 9 000 '].map(C.amount), [8250, 8250.5, 9000]);assert.deepEqual(['', 'abc', '-4', '0', '9999999'].map(C.amount), [null, null, null, null, null]);assert.deepEqual(['15.5', '', '0', '-1', 'x', '301'].map(C.dayHours), [15.5, 0, 0, null, null, null]);
});
test('going over the labor goal needs a reason, filled in only when the rules or a picked option explain it', () => {
  const s = store('A'), over = store('B', [20, 20, 20, 20, 0, 35]);
  assert.equal(C.reasonFor(s, draft(s)).needed, false);assert.match(C.reasonFor(store('C', [15, 15, 15, 15, 15, 28]), draft(store('C', [15, 15, 15, 15, 15, 28]))).automatic, /Within 4 hours of the 100 hours its sales pay for/);
  assert.match(C.reasonFor(over, draft(over, {option: 'move'})).automatic, /Move hours to Friday, 115 hours/);assert.deepEqual(C.reasonFor(s, draft(s, {days: [30, 30, 30, 30, 30, 30, 0]})), {needed: true, automatic: null});
  const low = store('D', [18, 18, 18, 18, 18, 20], {}, {minimum_hours: 110});assert.match(C.reasonFor(low, draft(low)).automatic, /^Minimum crew/);
});
test('what is saved carries the days, the sales in use, the closed days and the revision', () => {
  const s = store('A', NO_FRI, {run: {id: 'r', revision: 4, assignments: [{day: 0}]}}, {closed_dates: ['2027-03-09']}), b = C.draftBody(s, draft(s, {sales: 7900.123}));
  assert.deepEqual([b.wallet_id, b.projected_sales, b.confirmed_hours, b.day_hours, b.closed_dates, b.revision, b.assignments], ['w-A', 7900.12, 98, [15, 15, 15, 15, 18, 20, 0], ['2027-03-09'], 4, [{day: 0}]]);
});
test('it says when the goal cannot be reached at minimum crew and what sales would take', () => {
  const s = store('A', [18, 18, 18, 18, 18, 30], {}, {minimum_hours: 120});assert.equal(C.unreachable(s, draft(s)), '25% is not reachable this week. Minimum crew is 120 hours, which puts labor near 30%. It would take about $9,600 in sales, $1,600 more than expected.');assert.equal(C.unreachable(store('B'), draft(store('B'))), '');
});
test('one message per area manager, uncovered day first, then every day, then timesheets', () => {
  const a = done(store('Maple', [15, 15, 15, 15, 0, 30], {manager: 'Sam'}, {}, {unapproved_entries: 6}), [15, 15, 15, 15, 18, 22, 0]), b = done(store('Cedar', undefined, {manager: 'Sam'}), [15, 15, 15, 15, 15, 25, 0]), m = C.messages([a, b]);
  assert.equal(m.ready.length, 1);assert.equal(m.ready[0].text, "Hi Sam, here is the plan for Mar 8–13.\n\nCedar\nMon 15, Tue 15, Wed 15, Thu 15, Fri 15, Sat 25. 100 hours in all.\nThat is your schedule as published.\n\nMaple\nFriday has no published shifts. Please add 18 hours first.\nMon 15, Tue 15, Wed 15, Thu 15, Fri 18, Sat 22 (was 30). 100 hours in all.\nPlease also approve last week's 6 open timesheet entries.\n\nIf something doesn't work for your team, reply here before you change the schedule.");
});
test('a manager waits until all their stores are approved, and unnamed stores are kept apart', () => {
  const full = [15, 15, 15, 15, 15, 25, 0], m = C.messages([done(store('A', undefined, {manager: 'Sam'}), full), store('B', undefined, {manager: 'Sam'}), done(store('C'), full), done(store('D'), full), store('E', [], {status: 'missing'})]);
  assert.deepEqual(m.held.map(x => [x.to, x.left]), [['Sam', ['B']]]);assert.deepEqual(m.ready.map(x => [x.to, x.stores]), [[null, ['C']], [null, ['D']]]);assert.match(m.ready[0].text, /^Hi, here is the plan/);
});
test('the reader\'s own stores are listed without a message', () => {
  const m = C.messages([store('A', undefined, {manager: 'Robin'}), store('B', undefined, {manager: 'robin vale'}), store('C', undefined, {manager: 'Robin Hart'}), store('D')], 'Robin Vale');assert.deepEqual(m.own, ['A', 'B']);assert.deepEqual(m.held.map(x => x.to), ['Robin Hart', null]);assert.deepEqual(C.messages([store('A')], null).own, []);
});
test('messages say what else a manager needs: room, open shifts, closed days, a thin day, nothing published', () => {
  const say = s => C.messages([s]).ready[0].text, days = [15, 15, 15, 15, 18, 20, 0];
  assert.match(say(done(store('A', NO_FRI, {}, {unfilled_hours: 8}), days, 110)), /room for up to 110 hours[^]*8 published hours have no one on them/);assert.match(say(done(store('A', [15, 15, 15, 15, 3, 20]), days)), /Friday has only 3 hours\. Please bring it to 18 hours first\./);
  assert.match(say(done(store('A', []), days)), /No shifts are published yet\. Please publish these today\./);const shut = store('A', NO_FRI, {}, {closed_dates: [FRI]});shut.this_week.days[4].open = false;assert.match(say(done(shut, [15, 15, 15, 15, 0, 20, 0])), /Closed Friday\./);
  assert.match(say(done(store('A'), null, 90)), /approved at 90 hours/);
});
test('the preview data covers every group', () => {
  const week = {action: 'sunday_review', week_start: '2027-03-08'}, first = sundayReview(week);assert.ok(first.shared_closed[0].stores.length > 1);
  for (const x of first.stores) sundayReview({action: 'sunday_answer', wallet_id: x.wallet_id, answer: {closed_dates: [], open_dates: [FRI], pace: {}, sales: null}});
  assert.deepEqual(C.grouped(sundayReview(week).stores).map(g => g.key), ['judgment', 'trim', 'add', 'fresh', 'ready', 'missing']);
});
test('the review has no dropdowns or folded sections, and says shifts are unpublished rather than no one is working', () => {
  const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  for (const f of ['fran-sunday-review.js', 'fran-sunday-review.css']) assert.doesNotMatch(read(f), /<details|<summary|<select|[ ,(](summary|details|select)[ {,:)]|show more/i, f);
  for (const f of ['fran-sunday-review.js', 'fran-sunday-review-core.js', 'fran-sunday-hours.js']) assert.doesNotMatch(read(f), /no one scheduled/, f);
});
test('someone signed out who opened the emailed link still lands on the review after the sign-in link, once and within the hour', () => {
  const now = 1e12, saved = JSON.stringify({week: '2027-03-08', at: now - 6e4}), to = (s, x = {}) => C.afterSignIn(s, {search: '', hash: '', now, ...x});
  assert.equal(to(saved), '?view=payroll&labor=1&week=2027-03-08&review=1');assert.equal(to(saved, {hash: '#access_token=abc'}), '?view=payroll&labor=1&week=2027-03-08&review=1');
  for (const [s, x] of [[null], ['not json'], ['null'], [JSON.stringify({week: '2027-03-08', at: now - 36e5 - 1})], [JSON.stringify({week: '2027-03-08', at: now + 9e5})], [JSON.stringify({week: '"><b>', at: now})], [saved, {search: '?view=banking'}], [saved, {search: '?qbo=connected'}], [saved, {hash: '#error_code=otp_expired'}]]) assert.equal(to(s, x), null, s + JSON.stringify(x));
});
