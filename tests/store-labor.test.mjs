// The Payroll page's current weeks and payroll months, on a made-up store. No network.
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), plain = x => JSON.parse(JSON.stringify(x));
const box = {console, setTimeout, clearTimeout};box.window = box;box.globalThis = box;box.addEventListener = () => {};box.dispatchEvent = () => {};
vm.createContext(box);for (const f of ['fran-wallet-model.js', 'fran-store-labor.js']) vm.runInContext(read(f), box);
const S = box.FranStoreLabor, M = box.FranWalletModel;
const month = (m, x = {}) => ({period_start: `2027-${m}-01`, period_end: `2027-${m}-28`, partial: false, runs: 2, gross: 11000, tips: 1000, taxes: 900, employer_cost: 12100, hours: 500, overtime: 10, synced_at: '2027-04-02T15:00:00Z', ...x});
const old = (m, end, x = {}) => ({id: 'old-' + m, kind: 'payroll', data: {date: `2027-${m}-01`, period_start: `2027-${m}-01`, period_end: `2027-${m}-${end}`, provider: 'Gusto', gross: 5000, taxes: 400, benefits: 0, employer_cost: 5400, hours: 200, overtime: 0, tips: 0, partial: false, employees: [{id: 'a', name: 'Pat Example', gross: 5000, hours: 200}], source_document_ids: ['doc-' + m], ...x}});
const week = (start, x = {}) => ({start, end: '2027-03-06', sales: 9000, missing_sales: [], closed_dates: [], worked_hours: 90, scheduled_hours: 95, labor_percent: 30.4, labor_cost: 2740, labor_parts: {crew: {cost: 1800, percent: 20}, salary: {cost: 400, percent: 4.4}, other: {cost: 540, percent: 6}}, labor_basis: 'payroll', unapproved_entries: 0, ...x});

test('payroll read straight from Gusto replaces the older import for the same month, and no month is counted twice', () => {
  const state = {records: [old('01', '31'), old('02', '28'), old('03', '07', {partial: true}), {id: 's', kind: 'sales_week', data: {}}]};
  S.apply(state, {payroll_months: [month('02'), month('03', {period_end: '2027-03-19', partial: true})]});
  const rows = state.records.filter(r => r.kind === 'payroll');assert.deepEqual(plain(rows.map(r => [r.data.period_start, r.data.period_end, r.data.employer_cost])), [['2027-01-01', '2027-01-31', 5400], ['2027-02-01', '2027-02-28', 12100], ['2027-03-01', '2027-03-19', 12100]]);
  assert.equal(state.records.length, 4);const pay = M.payroll(state, 2027);assert.equal(pay.months.length, 3);assert.equal(pay.hours, 200 + 510 + 510);
  // Tips come out in proportion, as on every payroll figure of this page.
  assert.equal(Math.round(pay.months[1].cost), 11000);
  // The names and originals of the older report stay with the month.
  assert.deepEqual(plain(rows[1].data.source_document_ids), ['doc-02']);assert.equal(pay.people.length, 1);
  S.apply(state, {payroll_months: [month('02'), month('03', {period_end: '2027-03-19', partial: true})]});assert.equal(state.records.length, 4);assert.deepEqual(plain(state.records.find(r => r.data.period_start === '2027-02-01').data.source_document_ids), ['doc-02']);
});
test('an older report that covers more than the synced months is kept whole, and the overlapping months are not added', () => {
  const quarter = old('01', '31', {period_end: '2027-03-31'}), state = {records: [quarter]};S.apply(state, {payroll_months: [month('03'), month('04')]});
  assert.deepEqual(plain(state.records.map(r => r.data.period_start)), ['2027-01-01', '2027-04-01']);
});
test('Ask Fran gets one full payroll row per month: the parts add up to the employer cost, and the dates covered are stated', () => {
  const state = {records: []};S.apply(state, {payroll_months: [month('02', {employer_cost: 12100, gross: 11000, taxes: 900}), month('03')]});const d = state.records[0].data;
  assert.equal(d.gross + d.taxes + d.benefits, 12100);assert.deepEqual([d.report_start, d.report_end], ['2027-02-01', '2027-03-28']);
});
test('weeks come from daily records; an older weekly report fills only a week that has no daily sales at all', () => {
  const saved = [{start: '2027-02-22', sales: 1, salesSource: 'old'}, {start: '2027-03-01', sales: 8000, salesSource: 'old'}, {start: '2027-03-08', sales: 2, salesSource: 'old'}];
  const weeks = S.weeks({weeks: [week('2027-02-22'), week('2027-03-01', {sales: null, labor_percent: null, missing_sales: ['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04', '2027-03-05', '2027-03-06']}), week('2027-03-08', {sales: null, labor_percent: null, missing_sales: ['2027-03-10']}), week('2027-03-15', {unapproved_entries: 3})]}, saved);
  assert.deepEqual(plain(weeks.map(w => [w.start, w.sales, w.percent])), [['2027-02-22', 9000, 30.4], ['2027-03-01', 8000, null], ['2027-03-08', null, null], ['2027-03-15', 9000, 30.4]]);
  assert.equal(weeks[1].salesSource, 'old');assert.deepEqual(plain(weeks[2].missing), ['2027-03-10']);assert.deepEqual([weeks[0].hoursFinal, weeks[3].hoursFinal], [true, false]);
});
test('a week with sales but no hours worked shows no labor percent', () => {
  assert.equal(S.weeks({weeks: [week('2027-03-01', {worked_hours: 0, labor_percent: 512})]}, [])[0].percent, null);
});
test('the headline is the newest finished week with both figures, and says why a newer one is not', () => {
  const w = S.weeks({weeks: [week('2027-02-22'), week('2027-03-01')]}, []);assert.deepEqual(plain(S.headline(w)), {start: '2027-03-01', why: ''});
  const gone = S.weeks({weeks: [week('2027-02-22'), week('2027-03-01', {sales: null, labor_percent: null, missing_sales: ['2027-03-03']})]}, []);assert.deepEqual(plain(S.headline(gone)), {start: '2027-02-22', why: 'sales'});
  const hours = S.weeks({weeks: [week('2027-02-22'), week('2027-03-01', {worked_hours: null, labor_percent: null})]}, []);assert.deepEqual(plain(S.headline(hours)), {start: '2027-02-22', why: 'hours'});
  const cost = S.weeks({weeks: [week('2027-03-01', {labor_percent: null})]}, []);assert.deepEqual(plain(S.headline(cost)), {start: null, why: 'cost'});
});
test('nothing saved for a store means the page keeps what it had', () => {
  assert.equal(S.useful({weeks: [week('2027-03-01', {sales: null, worked_hours: null})], payroll_months: []}), false);assert.equal(S.useful({weeks: [week('2027-03-01')], payroll_months: []}), true);
});
test('the Payroll page reads the current weeks, waits only for sales that are really missing, and adds no dropdown or fold', () => {
  const s = read('fran-wallet-experience.js'), part = s.slice(s.indexOf('function storeLaborProgress'), s.indexOf('function bookedGoal'));
  assert.doesNotMatch(part, /<details|<select/);const pay = s.slice(s.indexOf('\nfunction payroll()'), s.indexOf('function payMonth'));assert.doesNotMatch(pay, /<details|<select/);
  assert.match(s, /if\(observed&&!current\(\)\)/, 'the Dashboard week uses current sales over an older observed week');
  assert.match(s, /document\.createElement\(list\?'div':'details'\)/);
  assert.match(read('wallet.html'), /fran-store-labor\.js\?v=/);
});
