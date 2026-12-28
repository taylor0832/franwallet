// A closed store stays viewable in the labor planner but is left out of every total. Made-up stores only; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const box = {};box.globalThis = box;vm.runInNewContext(fs.readFileSync(new URL('../fran-labor-agent-core.js', import.meta.url), 'utf8'), box);
const Core = box.FranLaborAgentCore, plain = (x) => JSON.parse(JSON.stringify(x));
const day = (i) => ({index: i, day: 'D' + i, open: i < 6, hours: i < 6 ? 15 : 0});
const row = (name, closed = null) => ({closed, wallet: {id: name, name}, run: null, config: {blended_hourly_cost: 20, weekly_salaried_cost: 500, economic_inputs_confirmed: true},
  preview: {envelope: [0, 1, 2, 3, 4, 5, 6].map(day), decision: {hours: 90}, forecast: {sales: 9000}, schedule: {scheduled_hours: 88}, financials: {estimated_labor_cost: 2300}}});
const rows = [row('Maple'), row('Birch'), row('Elm', 'Owner confirmed closed')];

test('open and closed stores are split, and nothing is dropped', () => {
  const s = plain(Core.splitClosed(rows));assert.deepEqual([s.open.map((r) => r.wallet.name), s.closed.map((r) => r.wallet.name)], [['Maple', 'Birch'], ['Elm']]);
  assert.equal(s.closed[0].config.weekly_salaried_cost, 500);
});
test('the weekly summary leaves the closed store out of labor, hours, sales and the store count', () => {
  const s = Core.portfolioSummary(rows);assert.deepEqual([s.stores, s.labor.total, s.hours.total, s.sales.total, s.scheduled.total], [2, 4600, 180, 18000, 176]);
});
test('the month leaves the closed store out of its totals and lists it apart with its own figures', () => {
  const weeks = Core.calendarWeeks('2027-03'), of = (list) => plain(Core.monthSummary('2027-03', plain(weeks).map((week_start) => ({week_start, locations: list})))), m = of(rows), open = of(rows.slice(0, 2));
  assert.deepEqual([m.total_stores, m.hours, m.known_cost, m.known_cost_stores, m.sales], [2, open.hours, open.known_cost, 2, open.sales]);assert.deepEqual(m.stores, open.stores);
  assert.deepEqual(m.closed_stores.map((s) => [s.wallet.name, s.closed]), [['Elm', 'Owner confirmed closed']]);assert.ok(m.closed_stores[0].hours > 0);
});
test('a server that does not mark closed stores yet changes nothing', () => {
  const old = rows.map(({closed, ...r}) => r);assert.equal(Core.portfolioSummary(old).stores, 3);assert.equal(Core.splitClosed(old).open.length, 3);
});
