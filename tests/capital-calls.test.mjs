// Capital calls: what a store needs and when, each owner's part to the cent, and what is still owed. Made-up companies; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), src = read('fran-capital.js'), window = {};
vm.runInContext(src, vm.createContext({ window, document: { querySelector: () => null, getElementById: () => null }, location: { search: '' }, URLSearchParams, Date, Math, Intl, FormData: class { [Symbol.iterator]() { return Object.entries(globalThis.__form)[Symbol.iterator](); } }, setTimeout }));
const { mount, demo, core: { bankDay, split, need, heavier, byDay, sendBy, plan, coming, message, typed, whole, callDays, ownerDays, leftDays } } = window.FranCapital, plain = (v) => JSON.parse(JSON.stringify(v)), today = '2026-12-30';
const step = (date, left, items = []) => ({ date, left_cautious: left, items }), check = (steps, x) => ({ balance: 2000, as_of: today, not_from_today: false, steps, not_counted: [], ...x });
const three = [{ name: 'A', percent: 32.5 }, { name: 'B', percent: 35 }, { name: 'C', percent: 32.5 }];

test('the parts always add up to the total, to the cent', () => {
  assert.deepEqual(plain(split(10001, three)).map((s) => s.amount_cents), [3250, 3501, 3250]);
  assert.deepEqual(plain(split(100, [33.34, 33.33, 33.33].map((percent, i) => ({ name: 'n' + i, percent })))).map((s) => s.amount_cents), [34, 33, 33]);
  for (let n = 1; n < 30000; n += 7) assert.equal(split(n, three).reduce((a, s) => a + s.amount_cents, 0), n);
  assert.ok(whole([{ percent: 33.34 }, { percent: 33.33 }, { percent: 33.33 }]));assert.ok(!whole([{ percent: 60 }, { percent: 39.99 }]));assert.ok(!whole([]));
});
test('the need is measured from the floor, by the first day each part is short', () => {
  const n = plain(need({ check: check([step('2026-12-30', 1600), step('2026-12-31', -3349.08, [{ item: 'Rent', amount: 5832.38 }]), step('2027-01-05', -2000), step('2027-01-06', -3964.83, [{ item: 'Payroll debit', amount: 1846.1 }])]), floor: 100000, until: '2027-01-13' }));
  assert.deepEqual([n.short, n.by, n.low], [496500, [{ date: '2026-12-31', cents: 435000 }, { date: '2027-01-06', cents: 61500 }], { date: '2027-01-06', left: -396483 }]);assert.deepEqual(n.items.map((i) => i.name), ['Rent', 'Payroll']);
  assert.equal(need({ check: check([step('2026-12-30', 1600)]), floor: 100000, until: '2027-01-13' }).short, 0);
  assert.equal(need({ check: check([step('2026-12-30', 1600), step('2027-01-10', -500)]), floor: 0, until: '2027-01-06' }).short, 0, 'days past the window are left out');
});
test('a store that could not be read is unknown, never zero', () => {
  for (const c of [null, check([]), check([step('2026-12-30', null)]), check([step('2026-12-30', 5)], { balance: null })]) assert.deepEqual(plain(need({ check: c, floor: 0, until: '2027-01-13' })), { unknown: true });
});
test('only agreed invoices with an amount and a day count, late ones count today, the rest are named apart', () => {
  const bill = (x) => ({ item_id: 'x', title: 'Oven', amount_state: 'agreed', amount_cents: 50000, due_on: '2027-01-02', call_id: null, ...x }), c = check([step('2026-12-30', 100), step('2027-01-04', 100)]), go = (bills) => plain(need({ check: c, floor: 0, bills, until: '2027-01-13' }));
  const n = go([bill()]);assert.deepEqual([n.short, n.by[0].date, n.bills], [40000, '2027-01-02', ['x']]);assert.equal(go([bill({ due_on: '2026-12-01' })]).by[0].date, '2026-12-30');
  const apart = go([bill({ amount_state: 'unchecked' }), bill({ item_id: 'y', amount_state: 'disputed' }), bill({ item_id: 'z', amount_cents: null }), bill({ item_id: 'w', due_on: null })]);assert.equal(apart.short, 0);assert.deepEqual(apart.apart, ['Oven (not checked)', 'Oven (disputed)', 'Oven (amount not known)', 'Oven (no due date)']);
  const taken = go([bill({ call_id: 'k' })]);assert.equal(taken.short, 40000, 'an unpaid invoice still uses the cash');assert.deepEqual(taken.bills, [], 'but it is not put on a second call');
});
test('money still coming from an open call is taken off, and a receipt counts as banked only on a later day', () => {
  const call = { status: 'open', total_cents: 10000, stores: [{ id: 's', amount_cents: 6000 }], shares: [{ amount_cents: 5000, receipts: [{ amount_cents: 5000, received_on: '2026-12-29' }] }, { amount_cents: 5000, receipts: [{ amount_cents: 5000, received_on: today }] }] };
  assert.equal(coming([call], 's', today), 3000);assert.equal(coming([call], 's', '2026-12-31'), 0);assert.equal(coming([{ ...call, status: 'done' }], 's', today), 3000, 'a call finished today is not raised again');assert.equal(coming([{ ...call, status: 'cancelled' }], 's', today), 0);assert.equal(coming([call], 'other', today), 0);
  assert.equal(need({ check: check([step(today, -100)]), floor: 0, until: '2027-01-13', onTheWay: 6000 }).short, 4000);
});
test('the days follow a changed amount and still add up', () => {
  const n = { by: [{ date: '2026-12-31', cents: 400 }, { date: '2027-01-06', cents: 100 }] };
  assert.deepEqual(plain(byDay([{ cents: 450, need: n }], '2027-01-13')), [{ date: '2026-12-31', cents: 400 }, { date: '2027-01-06', cents: 50 }]);assert.deepEqual(plain(byDay([{ cents: 700, need: n }, { cents: 50, need: { unknown: true } }], '2027-01-13')), [{ date: '2026-12-31', cents: 400 }, { date: '2027-01-06', cents: 300 }, { date: '2027-01-13', cents: 50 }]);
});
test('typed amounts are read exactly or refused', () => { assert.equal(typed('$1,200.50'), 120050);assert.equal(typed(''), null);assert.equal(typed('0'), 0);for (const v of ['abc', '-5', '1.234', '1e3']) assert.throws(() => typed(v)); });

const page = async (api = demo(today)) => { let n = 0;const host = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] }, calls = [], v = mount(host, { api: { ...api, save: (a, b) => { calls.push([a, plain(b)]);return api.save(a, b); } }, today: () => today, uuid: () => 'id' + ++n });await v.open(null);const press = (c, data = {}) => host.onclick({ target: { closest: () => ({ dataset: { c, ...data } }) } });return { host, v, calls, press }; };
test('the first screen leads with who needs money and where setup is missing', async () => {
  const { host } = await page();assert.match(host.innerHTML, /Sample Holdings/);assert.match(host.innerHTML, /3 stores below the cash floor/);assert.match(host.innerHTML, /Harbor Street LLC<.b><small class="">Add the cash floor and the owners/);
});
test('a store that fails to answer is named, and the total does not pretend to include it', async () => {
  const api = demo(today), { host } = await page({ ...api, check: async (s) => { if (s === 's2') throw Error('x');return api.check(s); } });assert.match(host.innerHTML, /No answer for Northside, so it is not in these totals/);assert.match(host.innerHTML, /2 stores below/);
});
test('from shortfall to paid: the draft shows the split, the call tracks what is owed', async () => {
  const { host, v, press } = await page();press('draft', { id: 'c1' });assert.match(host.innerHTML, /Each owner’s part/);assert.match(host.innerHTML, /Oven repair/);assert.match(host.innerHTML, /Sign repair \(not checked\)/);
  const p = plan(v.x.companies[0], v.x);assert.equal(p.shares.reduce((a, s) => a + s.amount_cents, 0), p.total);assert.equal(p.days.reduce((a, d) => a + d.cents, 0), p.total);
});
test('the message gives one owner their own part only', () => {
  const co = { name: 'Sample' }, call = { total_cents: 10000, needed_by: '2027-01-04', stores: [{ name: 'Lakeview', amount_cents: 10000 }] }, m = message(co, call, { name: 'Avery', percent: 40, amount_cents: 4000, receipts: [{ amount_cents: 1000 }] });assert.match(m, /^Hi Avery,\n\nSample has \$10 from you and still needs \$30 from you/);assert.match(m, /Your part is 40%, or \$40/);assert.ok(!/Jordan/.test(m));
});
test('no dropdowns or folds, names from records are escaped, and nothing sends', async () => {
  assert.ok(!/<(details|summary|select|datalist)\b/.test(src));const api = demo(today), { host } = await page({ ...api, view: async () => { const v = await api.view();v.companies[0].name = '<img src=x>';return v; } });assert.ok(!host.innerHTML.includes('<img'));assert.ok(!/mailto:|sms:|send_message|functions\/v1\/(?!wallet-finance)/.test(src));
});
test('the balance is shown as the bank gave it, with later money named apart', async () => {
  const api = demo(today), { host, press } = await page({ ...api, check: async (s) => { const a = await api.check(s);return s === 's1' ? { ...a, check: { ...a.check, saved_balance: 5600, since_balance: { deposits: 600, payments: 0 } } } : s === 's2' ? { ...a, check: { ...a.check, not_from_today: true } } : a; } });
  press('draft', { id: 'c1' });assert.match(host.innerHTML, /Bank balance \$5,600, read today\. Since then the bank shows \$600 in\./);assert.match(host.innerHTML, /from Dec 30, not today/);
});
test('a store closed for good is not asked for a cash floor', async () => {
  const api = demo(today), { host, press } = await page({ ...api, check: async (s) => s === 's2' ? { closed: true } : api.check(s) });press('setup', { id: 'c1' });assert.match(host.innerHTML, /name="floor-s1"/);assert.ok(!/Northside/.test(host.innerHTML));
});
test('a month-end insurance payment carried on as weekly is left out and named, a weekly one is not', () => {
  const c = check([step('2026-12-30', 1000), step('2027-01-06', 400, [{ item: 'Insurance', amount: 600 }]), step('2027-01-13', -200, [{ item: 'Insurance', amount: 600 }])]), go = (last_date) => plain(need({ check: c, lines: [{ item: 'Insurance', date: '2027-01-06', repeats: 'weekly', label: 'Estimate', last_amount: 600, last_date, cash_out: true }], floor: 100000, until: '2027-01-13' }));
  const out = go('2026-12-30');assert.equal(out.short, 0);assert.match(out.notes[0], /\$600 on Dec 30, looks like the month-end one/);const kept = go('2026-12-23');assert.equal(kept.short, 120000);assert.deepEqual(kept.notes, []);
});
test('a payroll with no steady day shows both amounts, asks for the larger, and one press switches', async () => {
  const pay = { item: 'Payroll debit', amount: 1500 }, c = check([step('2027-01-04', -3000), step('2027-01-05', -2500), step('2027-01-07', -3200, [pay]), step('2027-01-08', -2400)]), lines = [{ item: 'Payroll debit', label: 'Unknown', date: null, needed_by: ['2027-01-07'] }];
  const api = demo(today), { host, v, press } = await page({ ...api, view: async () => { const a = await api.view();for (const s of a.companies[0].stores) s.floor_cents = 200000;return a; }, check: async (s) => s === 's1' ? { check: c, lines } : api.check(s) }), mine = () => plan(v.x.companies[0], v.x, v.ui.amounts).rows[0];
  v.x.bills = [];assert.equal(mine().need.short, 650000);press('draft', { id: 'c1' });assert.match(host.innerHTML, /needs \$5,200, or \$6,500 if payroll leaves Jan 4/);
  press('payday', { id: 's1', late: '1' });assert.equal(mine().cents, 520000);press('payday', { id: 's1', late: '0' });assert.equal(mine().cents, 650000);
});
test('money is asked for on one or two dates, with the stores named, and still adds up', () => {
  const r = (name, by) => ({ name, cents: by.reduce((a, b) => a + b[1], 0), need: { by: by.map(([date, cents]) => ({ date, cents })) } }), g = plain(sendBy([r('A', [['2027-01-02', 330000], ['2027-01-07', 84100]]), r('B', [['2027-01-03', 4000], ['2027-01-06', 130000], ['2027-01-10', 250000]])], '2027-01-13'));
  assert.deepEqual(g, [{ date: '2026-12-31', cents: 334000, stores: [{ name: 'A', cents: 330000 }, { name: 'B', cents: 4000 }] }, { date: '2027-01-06', cents: 464100, stores: [{ name: 'A', cents: 84100 }, { name: 'B', cents: 380000 }] }]);
});
test('every screen with an amount, and the message, says these are estimates to check', async () => {
  const says = /estimates, still being checked against the bank/, { host, press } = await page();assert.ok(host.innerHTML.search(says) < host.innerHTML.search(/\$\d/));
  press('draft', { id: 'c1' });assert.ok(host.innerHTML.search(says) < host.innerHTML.search(/\$\d/));press('store', { id: 's1' });assert.match(host.innerHTML, says);assert.match(host.innerHTML, /Expected sales deposits/);assert.match(host.innerHTML, /Confirmed\. Lease, page 2/);
  assert.match(message({ name: 'S' }, { total_cents: 100, needed_by: today, stores: [] }, { name: 'A', percent: 100, amount_cents: 100, receipts: [] }), says);
});
test('a wallet with no setup and no cash check is listed apart, not as a missing answer', async () => {
  const api = demo(today), { host } = await page({ ...api, check: async (s) => s === 's4' ? { error: true } : api.check(s) });assert.match(host.innerHTML, /Not set up yet<.h2>[^]*Harbor Street LLC/);assert.ok(!/No answer for/.test(host.innerHTML));
});
test('every message and the saved call ask for the same amounts on the same dates as the amounts screen', async () => {
  const { host, v, calls, press } = await page(), c = () => v.x.companies[0];press('draft', { id: 'c1' });const p = plain(plan(c(), v.x));assert.equal(p.days.length, 2);
  const f = { dataset: { cForm: 'start' } };globalThis.__form = Object.fromEntries(p.rows.map((r) => [r.id, r.cents ? String(r.cents / 100) : '']));await host.onsubmit({ preventDefault() {}, target: f });await new Promise((r) => setTimeout(r));
  const k = c().calls[0], days = plain(callDays(k)), dollars = (n) => '$' + (n / 100).toLocaleString('en-US', { minimumFractionDigits: n % 100 ? 2 : 0 });assert.deepEqual(days, p.days.map(({ date, cents }) => ({ date, cents })));
  for (const s of calls.at(-1)[1].p_stores) { assert.equal(s.basis.send.reduce((a, d) => a + d.cents, 0), s.amount_cents);assert.ok(days.some((d) => d.date === s.needed_by)); }
  k.shares.forEach((s, i) => { const own = plain(ownerDays(days, k.shares, i)), m = message(c(), k, s);assert.equal(own.reduce((a, d) => a + d.cents, 0), s.amount_cents);assert.match(m, /^Hi \w+,\n\nSample Holdings needs \$[\d,.]+ from you: /);for (const d of [...days, ...own]) assert.ok(m.includes(`${dollars(d.cents)} by `), m); });
  days.forEach((d, n) => assert.equal(k.shares.reduce((a, _, i) => a + ownerDays(days, k.shares, i)[n].cents, 0), d.cents));
  k.shares[0].receipts = [{ id: 'r', amount_cents: ownerDays(days, k.shares, 0)[0].cents, received_on: today }];assert.deepEqual(plain(leftDays(days, k.shares, 0)).map((d) => d.date), [days[1].date], 'money in counts for the first date first');
});
test('owner parts add up by date and in total for any split', () => {
  for (const total of [10001, 798101, 4574600]) for (const a of [3, 25001, 100000]) { if (a >= total) continue;const days = [{ date: '2027-01-02', cents: a }, { date: '2027-01-06', cents: total - a }], sh = split(total, three).map((s) => ({ ...s, receipts: [] }));const all = sh.map((_, i) => plain(ownerDays(days, sh, i)));
    for (const d of days) assert.equal(all.flat().filter((q) => q.date === d.date).reduce((s, q) => s + q.cents, 0), d.cents);all.forEach((l, i) => assert.equal(l.reduce((s, q) => s + q.cents, 0), sh[i].amount_cents)); }
});
test('an owner’s page shows their part and why, only that company, and no way to pay, send or link', async () => {
  const { host, v, calls, press } = await page(), c = () => v.x.companies[0];press('draft', { id: 'c1' });const p = plan(c(), v.x);globalThis.__form = Object.fromEntries(p.rows.map((r) => [r.id, r.cents ? String(r.cents / 100) : '']));await host.onsubmit({ preventDefault() {}, target: { dataset: { cForm: 'start' } } });await new Promise((r) => setTimeout(r));
  const k = c().calls[0], saves = calls.length;press('owner-page', { id: k.shares[0].id });const out = host.innerHTML, inside = out.slice(out.indexOf('<article'));assert.match(out, /preview of Avery Stone’s page/);assert.match(inside, /Sample Holdings needs \$2,496 from you by Dec 31/);
  assert.ok(!/Jordan Lee|Riley Chen|Harbor|Lowest point|In the bank|\$6,200/.test(inside), 'no balances and no other owners');assert.match(inside, /Rent<small>Dec 31/);assert.ok(!/<(a|button|input|form)\b/.test(inside));assert.equal(calls.length, saves, 'looking saves nothing');
});
test('a bill left out for having no date still shows what the bank last paid', async () => { const { host, press } = await page();press('draft', { id: 'c1' });assert.match(host.innerHTML, /Sales tax \(last paid \$412\.60 on Dec 10\)/); });
test('card charges still adding up say so, and a store with no rent listed is told to check', () => {
  const go = (lines) => plain(need({ check: check([step('2027-01-04', -100, [{ item: 'BILL card autopay', amount: 300 }])]), floor: 0, lines, until: '2027-01-13' })), bill = { item: 'BILL card autopay', date: '2027-01-04', label: 'Estimate', amount: 300, last_amount: 20, last_date: '2026-12-28', amount_status: 'so far', charges_from: '2026-12-28', charges_to: '2027-01-03', cash_out: true };
  const n = go([bill]);assert.equal(n.detail[0].from, 'Card charges so far, Dec 28 to Jan 3. More can be added');assert.equal(go([{ ...bill, amount_status: 'week not started' }]).detail[0].from, 'That week hasn’t started. Repeats the last payment, Dec 28');assert.ok(n.noRent);assert.ok(!go([bill, { item: 'Rent', date: '2027-01-31' }]).noRent);assert.ok(!go([]).noRent);
});
test('a heavy week of food and other spending is shown as extra, never added to the ask', () => {
  const s = (date, left, other) => ({ ...step(date, left), other_spending_estimate: other }), co = { id: 'c', name: 'C', owners: [{ name: 'A', percent: 100 }], calls: [], stores: [{ id: 's', name: 'S', floor_cents: 0 }] };
  const x = { today: '2027-01-01', days: 14, bills: [], late: {}, companies: [co], checks: { s: { check: check([s('2027-01-04', -100, 200), s('2027-01-05', -400, 300), s('2027-01-13', -500, 100)]), lines: [] } } };
  assert.equal(heavier([co], x), 25000, 'the first week only');assert.equal(plan(co, x).total, 50000);
});
test('while stores are still being checked the page says how many are done', () => {
  const store = (id) => ({ id, name: id, floor_cents: 0 }), x = { today: '2027-01-01', days: 14, bills: [], late: {}, companies: [{ id: 'c', name: 'C', owners: [{ name: 'A', percent: 100 }], calls: [], stores: ['a', 'b', 'd'].map(store) }], checks: { a: { check: check([step('2027-01-04', 100)]), lines: [] }, d: { closed: true } } };
  assert.match(window.FranCapital.core.listHtml(x, {}), /Adding up what’s needed\. 1 of 2 stores checked/);
});
test('money is never asked for on a day banks are closed', () => {
  for (const d of ['2027-01-01', '2027-01-02', '2027-01-18', '2027-02-15', '2027-05-31', '2027-07-05', '2027-09-06', '2027-10-11', '2027-11-11', '2027-11-25']) assert.ok(!bankDay(d), d);
  for (const d of ['2027-01-04', '2027-06-18', '2027-11-26', '2027-12-24', '2027-05-24', '2027-01-11']) assert.ok(bankDay(d), d);
  const ask = (date, from) => plain(byDay([{ cents: 100, need: { by: [{ date, cents: 100 }] } }], date, from))[0].date;
  assert.equal(ask('2027-01-03', '2026-12-30'), '2026-12-31', 'the last bank day before it is needed');assert.equal(ask('2027-01-01', '2027-01-01'), '2027-01-04', 'or the next one when that has passed');assert.equal(ask('2027-01-06', '2027-01-01'), '2027-01-06');
  const store = { id: 's', name: 'S', floor_cents: 0 }, x = (today) => ({ today, days: 14, bills: [], late: {}, companies: [{ id: 'c', name: 'C', owners: [{ name: 'A', percent: 100 }], calls: [], stores: [store] }], checks: { s: { check: check([step(today, -400)]), lines: [] } } });
  assert.match(window.FranCapital.core.listHtml(x('2027-01-01'), {}), /needed by Jan 4[^]*Banks are closed today\. Jan 4 is the first day money can arrive/);assert.ok(!/Banks are closed/.test(window.FranCapital.core.listHtml(x('2027-01-04'), {})));
});
/** The real page over a made-up backend with eight stores. Each store answers only when told to. */
function stores8() {
  const asked = [], waiting = [], host = { innerHTML: '', addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] }, stores = Array.from({ length: 8 }, (_, i) => ({ id: 's' + i, name: 'Store ' + i, floor_cents: 0 }));
  const api = { view: async () => ({ companies: [{ id: 'c', name: 'Sample', owners: [], stores, calls: [] }], bills: [] }), check: (s) => { asked.push(s);return new Promise((r) => waiting.push(r)); } };
  const tick = () => new Promise((r) => setTimeout(r, 5)), answer = async (n = waiting.length) => { for (const r of waiting.splice(0, n)) r({ check: check([step(today, 5000)]), lines: [] });await tick(); };
  return { view: mount(host, { api, today: () => today }), asked, waiting, answer, tick };
}
test('leaving the page stops new store checks, and coming back picks up where it stopped', async () => {
  const p = stores8();p.view.open(null);await p.tick();assert.equal(p.asked.length, 3);
  p.view.leave();await p.answer();assert.equal(p.asked.length, 3, 'nothing new starts on another page');assert.equal(Object.keys(p.view.x.checks).length, 3, 'answers already on their way are kept');
  p.view.open(null);await p.tick();assert.equal(p.asked.length, 6);for (let i = 0; i < 3; i++) await p.answer();
  assert.deepEqual([...p.asked].sort(), ['s0', 's1', 's2', 's3', 's4', 's5', 's6', 's7'], 'each store is checked once');
  p.view.leave();p.view.open(null);await p.tick();assert.equal(p.asked.length, 8, 'opening it again within five minutes reuses the answers');
});
test('a refresh in the middle never has more than three stores waiting', async () => {
  const p = stores8();p.view.open(null);await p.tick();p.view.refresh();await p.tick();assert.equal(p.waiting.length, 3);
  for (let i = 0; i < 6; i++) { await p.answer(1);assert.ok(p.waiting.length <= 3); }while (p.waiting.length) await p.answer();
  assert.equal(Object.keys(p.view.x.checks).length, 8);assert.equal(p.asked.length, 11, 'the three first answers belong to the older look and are read again');
});
test('coming back to an open company after a long break still finishes the stores that were waiting', async () => {
  const p = stores8(), real = Date.now;p.view.open(null);await p.tick();p.view.leave();await p.answer();p.view.ui.at = 'call';
  const later = real() + 6e5;Date.now = () => later;try { p.view.open(null);await p.tick(); } finally { Date.now = real; }
  assert.equal(p.asked.length, 6);
});
/** The same page when the server answers for every store at once. */
function together(answer) {
  const p = { one: [], all: 0, host: { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] } }, stores = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: 'Store ' + id, floor_cents: 0 }));
  p.view = mount(p.host, { today: () => today, api: { view: async () => ({ companies: [{ id: 'co', name: 'Sample', owners: [], stores, calls: [] }], bills: [] }), check: async (s) => { p.one.push(s);return { error: true }; }, checkAll: () => { p.all++;return answer(p.all); } } });
  return p;
}
const full = { answer_version: 2, cash_check: ['a', 'b', 'd'].map((id) => ({ wallet_id: id, ...check(id === 'd' ? [] : [step(today, 5000)]) })), lines: [{ wallet_id: 'a', item: 'Rent' }, { wallet_id: 'b', item: 'Power' }], closed_stores: [{ wallet_id: 'd' }], unavailable: [{ wallet_id: 'b', part: 'bills' }] }, { eachStore } = window.FranCapital.core;
test('one answer for every store gives each store only its own part, and an unread store no estimate', async () => {
  const p = together(async () => eachStore(full));await p.view.refresh();assert.deepEqual([p.all, p.one.length], [1, 0]);
  const c = plain(p.view.x.checks);assert.deepEqual(c.a.lines.map((l) => l.item), ['Rent']);assert.equal(c.a.check.balance, 2000);assert.deepEqual([c.b, c.c, c.d], [{ error: true }, { error: true }, { closed: true }]);
});
test('an older server is read store by store; a failed read is not', async () => {
  const old = together(async () => null);await old.view.refresh();assert.equal(old.one.length, 4);
  const bad = together(async () => { throw Error('CHECK'); });await bad.view.refresh();assert.equal(bad.one.length, 0);assert.match(bad.host.innerHTML, /Try again/);
  const open = together(async () => { open.view.ui.at = 'call';throw Error('CHECK'); });await open.view.refresh();assert.doesNotMatch(open.host.innerHTML, /Try again/, 'an open company is not wiped');assert.deepEqual(plain(open.view.x.checks.a), { error: true });
});
test('a refresh during the read shares it, and another person never gets it', async () => {
  const go = [], p = together(() => new Promise((r) => go.push(r))), tick = () => new Promise((r) => setTimeout(r, 5));
  p.view.refresh();await tick();p.view.refresh();await tick();assert.equal(p.all, 1);
  p.view.forget();p.view.refresh();await tick();assert.equal(p.all, 2);go[0](eachStore(full));await tick();assert.deepEqual(plain(p.view.x.checks), {});go[1](eachStore(full));await tick();assert.equal(Object.keys(p.view.x.checks).length, 4);
});
test('with two owners, each store finds its own answer and a failed owner takes only its own stores down', () => {
  const part = (id, x) => ({ cash_check: [{ wallet_id: id, ...check([step(today, 5000)]) }], lines: [{ wallet_id: id, item: 'Rent ' + id }], ...x }), of = eachStore({ answer_version: 2, separate_clients: true, clients: [{ client: 'One', answer: part('a') }, { client: 'Two', answer: part('b') }, { client: 'Three', answer: { unavailable: [{ wallet_id: 'c', part: 'all' }] } }, { client: 'Four', answer: null }] });
  assert.deepEqual(plain(of('a').lines), [{ wallet_id: 'a', item: 'Rent a' }]);assert.deepEqual(plain(of('b').lines), [{ wallet_id: 'b', item: 'Rent b' }]);
  assert.deepEqual(plain([of('c'), of('d')]), [{ error: true }, { error: true }]);
});
test('two owners on one login are never added together, and an owner with nothing set up does not split the page', () => {
  const { listHtml } = window.FranCapital.core, co = (id, client, name, floor = 200000) => ({ id, name: id, client_id: client, client_name: name, calls: [], owners: floor == null ? [] : [{ name: 'Pat', percent: 100 }], owners_source: 'Sample', stores: [{ id: 's-' + id, name: 'Store ' + id, floor_cents: floor }] });
  const view = (companies) => listHtml({ today, days: 14, companies, bills: [], checks: Object.fromEntries(companies.map((c, i) => ['s-' + c.id, { check: check([step(today, 1000 - i * 300)]), lines: [] }])) }, {});
  const money = (h) => [...h.matchAll(/fcc-big">(\$[\d,]+) needed/g)].map((m) => m[1]);
  const two = view([co('Alpha', 'u1', 'Your own stores'), co('Canyon', 'u2', 'Second <Owner>')]);
  assert.deepEqual(money(two), ['$1,000', '$1,300']);assert.match(two, /<h2>Your own stores<\/h2>[^]*<h2>Second &lt;Owner&gt;<\/h2>/);assert.equal(two.match(/fcc-check"/g).length, 1);
  assert.deepEqual(money(view([co('Alpha', 'u1', 'Your own stores'), co('Canyon', 'u1', 'Your own stores')])), ['$2,300'], 'one owner keeps one total');
  assert.deepEqual(money(view([co('Alpha'), co('Canyon')])), ['$2,300'], 'an older server says no owner');
  const old = view([co('Alpha', 'u1', 'Second Owner'), co('Canyon', 'u2', 'Your own stores', null)]);assert.deepEqual(money(old), ['$1,000']);assert.doesNotMatch(old, /<h2>Your own stores/);assert.match(old, /Not set up yet/);
});
test('the page with the server’s two-owner answers: both fine, then one failed', async () => {
  const part = (...ids) => ({ answer_version: 2, cash_check: ids.map((id) => ({ wallet_id: id, ...check([step(today, 500)]) })), lines: ids.map((id) => ({ wallet_id: id, item: 'Rent' })), closed_stores: [], unavailable: [] });
  const fine = { answer_version: 2, read_only: true, separate_clients: true, clients: [{ client: 'Owner X', stores: ['X One'], answer: part('x1') }, { client: 'Owner Y', stores: ['Y One', 'Y Two'], answer: part('y1', 'y2') }], note: '' };
  const failed = { ...fine, incomplete: true, clients: [{ client: 'Owner X', stores: ['X One'], answer: null, unavailable: [{ wallet_id: 'x1', store: 'X One', part: 'Everything' }] }, fine.clients[1]] };
  const co = (id, client_id, ...s) => ({ id, name: id, client_id, client_name: 'Owner ' + client_id, calls: [], owners: [{ name: 'Pat', percent: 100 }], owners_source: 'Sample', stores: s.map(([id, name]) => ({ id, name, floor_cents: 200000 })) });
  const shown = async (a) => { const host = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] }, v = mount(host, { today: () => today, api: { view: async () => ({ companies: [co('Xco', 'X', ['x1', 'X One']), co('Yco', 'Y', ['y1', 'Y One'], ['y2', 'Y Two'])], bills: [] }), check: () => assert.fail('no store-by-store reads'), checkAll: async () => eachStore(a) } });await v.refresh();return host.innerHTML; };
  const money = (h) => [...h.matchAll(/fcc-big">(\$[\d,]+) needed/g)].map((m) => m[1]);
  const both = await shown(fine);assert.deepEqual(money(both), ['$1,500', '$3,000']);assert.doesNotMatch(both, /No answer for/);
  const one = await shown(failed);assert.deepEqual(money(one), ['$3,000']);assert.match(one, /Owner X[^]*No answer for X One, so it is not in these totals[^]*Owner Y/);
  assert.deepEqual(plain(eachStore(failed)('x1')), { error: true });assert.equal(eachStore(failed)('y2').check.balance, 2000);
});
/* Which bills are known and which are estimates. */
const mixed = () => ({ c: check([step('2026-12-31', -100, [{ item: 'Payroll debit', amount: 1000 }]), step('2027-01-02', -900, [{ item: 'Food supplies', amount: 800 }])]), lines: [
  { item: 'Payroll debit', date: '2026-12-31', amount: 1000, last_amount: 950, cash_out: true, status: 'confirmed', reason: 'Gusto has run this payroll', low: 1000, high: 1000 }, { item: 'Food supplies', date: '2027-01-02', last_amount: 800, cash_out: true, label: 'Estimate', status: 'expected', low: 500, high: 1150 }] });
test('a store’s bills are split into confirmed and estimated, with what it would take if the estimates ran high', () => {
  const m = mixed(), n = plain(need({ check: m.c, lines: m.lines, floor: 0, until: '2027-01-13' }));
  assert.deepEqual(n.kinds, { confirmed: 100000, expected: 80000, low: 50000, high: 115000, unranged: 0 });assert.equal(n.short, 90000, 'the ask itself does not change');
  assert.deepEqual(n.detail.map((d) => d.status), ['confirmed', 'expected']);assert.match(n.detail[0].from, /^Confirmed\. Gusto has run this payroll/);assert.match(n.detail[1].from, /^Estimate, \$500 to \$1,150/);
});
test('a high estimate after the lowest day still counts toward what more the store would need', () => {
  const c = { balance: 2000, as_of: '2027-01-01', not_from_today: false, since_balance: { deposits: 0, payments: 0 }, steps: [
    { date: '2027-01-02', deposits_estimate: 0, other_spending_estimate: 0, items: [{ item: 'Rent', amount: 2100 }], left_cautious: -100 },
    { date: '2027-01-05', deposits_estimate: 1000, other_spending_estimate: 0, items: [], left_cautious: 900 },
    { date: '2027-01-08', deposits_estimate: 0, other_spending_estimate: 0, items: [{ item: 'Food supplies', amount: 900 }], left_cautious: 0 }], not_counted: [] };
  const lines = [{ item: 'Rent', date: '2027-01-02', amount: 2100, cash_out: true, status: 'confirmed', low: 2100, high: 2100 }, { item: 'Food supplies', date: '2027-01-08', amount: 900, cash_out: true, status: 'expected', low: 500, high: 1500 }];
  const n = plain(need({ check: c, lines, floor: 0, until: '2027-01-13' }));
  assert.equal(n.short, 10000);assert.equal(n.more, 50000, 'January 8 ends at −$600, so $600 in all');
  assert.equal(plain(need({ check: c, lines, floor: 0, until: '2027-01-13', onTheWay: 20000 })).more, 40000, 'money on the way is taken off once');
  assert.equal(plain(need({ check: c, lines, floor: 0, until: '2027-01-06' })).more, 0, 'a bill past the window is left out');
});
test('an older answer with no status makes no claim that a bill is confirmed', () => {
  const m = mixed(), n = plain(need({ check: m.c, lines: m.lines.map(({ status, low, high, reason, ...l }) => l), floor: 0, until: '2027-01-13' }));assert.equal(n.kinds, null);assert.ok(n.detail.every((d) => !/^Confirmed/.test(d.from)));
});
test('the amounts screen and the store screen both say which bills are estimates', async () => {
  const api = demo(today), base = mixed(), { host, press } = await page({ ...api, check: async (s) => s === 's1' ? { check: base.c, lines: base.lines, closed: false } : api.check(s) });press('draft', { id: 'c1' });
  assert.match(host.innerHTML, /Through [A-Z][a-z]+ \d+: confirmed bills \$1,840\.50, estimated bills about \$800 \(\$500 to \$1,150\)\./);assert.match(host.innerHTML, /comes in at its highest, the store would need \$350 more/);
  press('store', { id: 's1' });assert.match(host.innerHTML, /Food supplies, estimate/);assert.match(host.innerHTML, /about −\$800/);assert.doesNotMatch(host.innerHTML, /Payroll, estimate/);
});
test('the status on the day’s own bill wins over a line that only shares its name and date', () => {
  const m = mixed(), c = { ...m.c, steps: m.c.steps.map((s) => ({ ...s, items: s.items.map((i) => ({ ...i, status: 'expected' })) })) }, n = plain(need({ check: c, lines: m.lines, floor: 0, until: '2027-01-13' }));
  assert.equal(n.kinds.confirmed, 0);assert.equal(n.kinds.expected, 180000);
});
/* The cash check counts a late bill today, while its line keeps the day it was expected. */
const overdue = (x = {}) => check([step('2027-01-01', -400, [{ item: 'Rent', amount: 2400, status: 'expected', late: true, expected_date: '2026-12-31', ...x }]), step('2027-01-04', 100)], { as_of: '2027-01-01' });
test('a late estimated bill with no line of its own still counts, and the page still draws', () => {
  for (const lines of [[], [{ item: 'Food supplies', date: '2027-01-04', amount: 50, cash_out: true, status: 'expected', low: 40, high: 60 }]]) {
    const n = plain(need({ check: overdue({ expected_date: undefined }), lines, floor: 100000, until: '2027-01-14' }));
    assert.equal(n.short, 140000);assert.deepEqual(n.detail, [{ name: 'Rent', cents: 240000, date: '2027-01-01', status: 'expected', low: null, high: null, from: 'Estimate' }]);assert.ok(n.adds);
  }
  const x = { today: '2027-01-01', days: 14, bills: [], late: {}, companies: [{ id: 'c', name: 'C', owners: [{ name: 'A', percent: 100 }], calls: [], stores: [{ id: 's', name: 'S', floor_cents: 100000 }] }], checks: { s: { check: overdue({ expected_date: undefined }), lines: [] } } };
  assert.match(window.FranCapital.core.listHtml(x, {}), /\$1,400 needed/);
});
test('a late bill keeps the range and reason from the day it was expected', () => {
  const lines = [{ item: 'Rent', date: '2026-12-31', late: true, last_amount: 2400, cash_out: true, status: 'expected', low: 2300, high: 2600, reason: 'Due under the lease' }], n = plain(need({ check: overdue(), lines, floor: 100000, until: '2027-01-14' }));
  assert.equal(n.short, 140000, 'the ask does not change');assert.equal(n.more, 20000);assert.match(n.detail[0].from, /^Estimate, \$2,300 to \$2,600\. Due under the lease$/);assert.equal(n.kinds.unranged, 0);
});
