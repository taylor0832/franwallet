// Sunday review page logic on made-up stores. No network.
import test from 'node:test';import assert from 'node:assert/strict';
import '../fran-sunday-review-core.js';
const C = globalThis.FranSundayReviewCore;
const days = (hours, closed = []) => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((day, i) => ({date: '2027-03-' + String(8 + i).padStart(2, '0'), day, usually_open: i < 6, open: i < 6 && !closed.includes(i), hours: hours[i] ?? 0}));
const store = (x = {}, week = {}) => ({wallet_id: 'w-' + (x.name || 'Maple'), name: 'Maple', manager: null, status: 'ready', missing: [], goal_percent: 25, cost: {rate: 20, fixed: 0, salaried_hours: 0}, approve_hours: 100, approved_hours: null, decision: null, run: null,
  last_week: {start: '2027-03-01', end: '2027-03-06'}, this_week: {start: '2027-03-08', end: '2027-03-13', expected_sales: 8000, guide_hours: 100, minimum_hours: 60, published_hours: 100, closed_dates: [], days: days([15, 15, 15, 15, 15, 25]), ...week}, ...x});
const over = store({name: 'Cedar', status: 'decide', approve_hours: null, decision: {kind: 'over_guide', recommended_hours: 100, keep_hours: 108, dates: []}}, {published_hours: 108});
const empty = store({name: 'Willow', status: 'decide', approve_hours: null, decision: {kind: 'empty_day', recommended_hours: 100, keep_hours: null, dates: ['2027-03-12']}}, {published_hours: 85, days: days([15, 15, 15, 15, 0, 25])});
const none = store({name: 'Birch', status: 'decide', approve_hours: null, decision: {kind: 'nothing_published', recommended_hours: 100, keep_hours: null, dates: []}}, {published_hours: 0, days: days([])});
const approved = (s, hours, x = {}) => ({...s, ...x, status: 'approved', decision: null, approved_hours: hours});

test('stores needing a call come first, then missing data, ready and approved', () => {
  assert.deepEqual(C.order([store(), approved(store({name: 'Ash'}), 90), {...store({name: 'Oak'}), status: 'missing'}, over]).map(s => s.name), ['Cedar', 'Oak', 'Maple', 'Ash']);
});
test('each question offers the recommended action first and its alternative', () => {
  assert.deepEqual(C.choices(over), [{label: 'Trim to 100', hours: 100}, {label: 'Keep 108', hours: 108}]);
  assert.deepEqual(C.choices(empty), [{label: 'Closed Friday', closed: ['2027-03-12']}, {label: 'Open Friday, approve 100', hours: 100}]);
  assert.deepEqual(C.choices(none), [{label: 'Approve 100 hours', hours: 100}, {label: 'Minimum crew, 60', hours: 60}]);
  assert.deepEqual(C.choices(store()), [{label: 'Approve 100 hours', hours: 100}]);
});
test('labor percent at any hours follows the store cost, and is unknown without sales', () => {
  assert.equal(C.percentAt(store(), 108), 27);assert.equal(C.percentAt(store({cost: {rate: 20, fixed: 500, salaried_hours: 40}}), 100), 21.3);
  assert.equal(C.percentAt(store({}, {expected_sales: null}), 100), null);
});
test('going over the labor goal needs a reason, filled in only when the rules already explain it', () => {
  assert.equal(C.reasonFor(store(), 100).needed, false);
  assert.deepEqual(C.reasonFor(store(), 103), {needed: true, automatic: 'Published schedule is within 4 hours of the 100-hour guide.'});
  assert.deepEqual(C.reasonFor(store(), 110), {needed: true, automatic: null});
  assert.deepEqual(C.reasonFor(store({}, {minimum_hours: 110, guide_hours: 110}), 110), {needed: true, automatic: 'Minimum crew. Sales are too low for the 25% labor goal.'});
});
test('typed hours below minimum crew, blank or not a number are refused with a clear reason', () => {
  assert.equal(C.checkHours(store(), '95.5'), 95.5);
  for (const bad of ['', 'abc', '-4']) assert.throws(() => C.checkHours(store(), bad), /Enter the hours/);
  assert.throws(() => C.checkHours(store(), '50'), /minimum crew is 60 hours/);
});
test('the saved draft keeps shifts already assigned, the closed days and the revision', () => {
  const s = store({run: {id: 'r', revision: 4, status: 'draft', assignments: [{day: 0}]}}, {closed_dates: ['2027-03-12']}), body = C.draftBody(s, 90);
  assert.deepEqual([body.wallet_id, body.week_start, body.projected_sales, body.confirmed_hours, body.revision, body.closed_dates, body.assignments], ['w-Maple', '2027-03-08', 8000, 90, 4, ['2027-03-12'], [{day: 0}]]);
  assert.equal(body.last_week_sales, undefined);assert.equal(C.draftBody(store(), 90).revision, undefined);
});
test('messages unlock once every store that could be drafted is decided', () => {
  assert.equal(C.unlocked([approved(store(), 100), over]), false);assert.equal(C.unlocked([approved(store(), 100), {...over, status: 'missing'}]), true);
  assert.equal(C.unlocked([{...over, status: 'missing'}]), false);assert.equal(C.unlocked([]), false);
});
test('one message per manager, each line taken from the decision', () => {
  const m = C.messages([approved(store({manager: 'Sam'}), 100), approved(over, 100, {manager: 'Sam'}), approved(none, 100, {manager: 'Lee'}), {...store({name: 'Oak', manager: 'Lee'}), status: 'missing'}]);
  assert.deepEqual(m.map(x => [x.to, x.stores]), [['Sam', ['Maple', 'Cedar']], ['Lee', ['Birch']]]);
  assert.equal(m[0].text, "Hi Sam, here is the plan for Mar 8–13.\n\nMaple: your schedule is approved as published, 100 hours.\nCedar: please trim the schedule from 108 to 100 hours.\n\nIf something doesn't work for your team, reply here before changing the schedule.");
  assert.match(m[1].text, /Birch: no shifts are published yet\. Please publish up to 100 hours today\./);
});
test('with no manager saved, stores are kept apart instead of guessing who runs them', () => {
  const m = C.messages([approved(store(), 100), approved(over, 108)]);
  assert.deepEqual(m.map(x => [x.to, x.stores]), [[null, ['Maple']], [null, ['Cedar']]]);assert.match(m[0].text, /^Hi, here is the plan/);
});
test('closed and still-empty days are said in the message', () => {
  assert.match(C.messages([approved(store({}, {closed_dates: ['2027-03-12'], days: days([15, 15, 15, 15, 0, 25], [4]), published_hours: 85}), 85)])[0].text, /85 hours\. Closed Friday\./);
  assert.match(C.messages([approved(empty, 100)])[0].text, /Friday has no shifts yet\. Please add them and keep the week to 100 hours\./);
  assert.match(C.messages([approved(store({}, {published_hours: 55}), 60)])[0].text, /approved at 55 hours, with room for up to 60\./);
});
test('stores waiting on the shared question sit after the ones needing a call, offer nothing yet, and hold back the messages', () => {
  const waiting = {...empty, name: 'Fir', status: 'waiting', decision: null};
  assert.deepEqual(C.order([store(), waiting, over]).map(s => s.name), ['Cedar', 'Fir', 'Maple']);assert.deepEqual(C.choices(waiting), []);assert.equal(C.unlocked([approved(store(), 100), waiting]), false);
});
test('a day already answered as open asks only for the hours', () => {
  assert.deepEqual(C.choices({...empty, decision: {...empty.decision, confirmed_open: true}}), [{label: 'Approve 100 hours', hours: 100}]);
});
test('the saved percent for payroll tax and delivery counts toward the goal', () => {
  const s = store({cost: {rate: 16, fixed: 0, salaried_hours: 0, other_percent: 6}});assert.equal(C.percentAt(s, 95), 25);assert.equal(C.reasonFor(s, 95).needed, false);assert.equal(C.reasonFor(s, 96).needed, true);
});
test('one answer covers every store asked, one store can differ, and changing it asks again', () => {
  const q = {date: '2027-03-12', stores: [{wallet_id: 'a'}, {wallet_id: 'b'}], closed: [], open: []}, week = {a: ['2027-03-09'], b: []};
  const all = C.answer({closed: {}, open: {}}, q, {a: 'closed', b: 'closed'}, week);assert.deepEqual(all, {closed: {a: ['2027-03-09', '2027-03-12'], b: ['2027-03-12']}, open: {}});
  const split = C.answer({closed: {}, open: {}}, q, {a: 'closed', b: 'open'}, week);assert.deepEqual(split.open, {b: ['2027-03-12']});assert.deepEqual(split.closed.b, []);
  assert.deepEqual(C.answer(all, q, {a: null, b: null}, {a: ['2027-03-09', '2027-03-12'], b: ['2027-03-12']}), {closed: {a: ['2027-03-09'], b: []}, open: {a: [], b: []}});
  assert.deepEqual(C.answer({closed: {}, open: {}}, q, {a: 'closed'}, week).closed, {a: ['2027-03-09', '2027-03-12']}, 'a store left blank is not answered for');
});
