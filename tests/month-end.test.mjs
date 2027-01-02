// Month end: what the newest finished month still needs, the answer already found, and one message. Made-up stores only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const load = (f) => { const module = { exports: {} };vm.runInNewContext(read(f), { module, Intl, Date, Math, Number, String, Map, Set, console });return module.exports; };
const M = load('fran-wallet-model.js'), C = load('fran-month-end.js'), today = '2027-01-01', plain = (v) => JSON.parse(JSON.stringify(v));
const months = ['Jan 2026', 'Feb 2026', 'Mar 2026', 'Apr 2026', 'May 2026', 'Jun 2026', 'Jul 2026', 'Aug 2026', 'Sep 2026', 'Oct 2026', 'Nov 2026', 'Dec 2026', 'Jan 1, 2027'];
const S = (name, depth = 0) => ({ kind: 'section', name, depth, values: [] }), A = (name, values, depth = 1) => ({ kind: 'account', name, depth, values }), flat = (v, x = {}) => months.map((_, i) => (i in x ? x[i] : i > 11 ? null : v));
const store = (rows, x = {}) => ({ wallet: { id: 'w1', name: 'Sample — Lakeview, UT' }, books: [{ snapshot: { monthly: { months, income: flat(40000, { 11: 150, 12: 0 }), cogs: [], expenses: [], net_income: flat(1000, { 11: -9000, 12: 0 }) }, pl_detail: { months, rows: [S('Income'), A('4040 Kiosk Revenue', flat(40000, { 11: null })), ...rows] }, book_close_date: '', monthly_synced_at: '2027-01-01T11:00:00Z', ...x } }] });
const kinds = (s) => plain(s.questions.map((q) => q.kind)), check = (rows, x) => C.check(store(rows, x), M, today);

test('the month checked is the newest one with its sales in, and it is only called closed when QuickBooks says so', () => {
  const s = check([]);assert.equal(s.month, '2026-11');assert.equal(s.state, 'open');assert.equal(s.name, 'Lakeview');assert.deepEqual(plain(s.late), [{ key: '2026-12', missing: ['Kiosk Revenue'] }]);
  assert.match(C.standing(s, today).text, /^No closing date yet\. December is still missing kiosk sales\./);
  const shut = check([], { book_close_date: '2026-11-30' });assert.equal(shut.state, 'closed');assert.match(C.standing(shut, today).text, /^Closed through Nov 30, 2026/);
  assert.equal(check([], { book_close_date: '2026-10-31' }).state, 'open');assert.match(C.standing(s, '2027-01-20').text, /last read Jan 1, 2027/);
});
test('a store with no books, two companies or no finished month is never called fine', () => {
  const s = store([]);assert.equal(C.check({ ...s, books: [] }, M, today).state, 'none');assert.equal(C.check({ ...s, books: [s.books[0], s.books[0]] }, M, today).state, 'two');
  const early = C.check({ ...s, books: [{ snapshot: { monthly: { months: ['Dec 2026'], income: [5] }, month_status: { '2026-12': 'open' } } }] }, M, today);assert.equal(early.state, 'early');assert.match(C.standing(early, today).text, /No finished month/);
});
test('it asks about a cost far above its usual, a first-time cost, a missing one and money nobody sorted', () => {
  const s = check([S('Expenses'), A('6760 Repairs & Maintenance', flat(60, { 10: 3910 }), 2), A('6055 Taxes', flat(null, { 10: 1480 })), A('6710 Rent & Lease', flat(4800, { 10: null }), 2), A('Uncategorized Expense', flat(null, { 10: 240 })), A('6010 Insurance', flat(540, { 10: 640 })), A('6630 Supplies', flat(200, { 10: 500 }))]);
  assert.deepEqual(kinds(s), ['high', 'new', 'loose', 'gone']);assert.match(s.questions[0].title, /extra \$3,850 in Repairs & Maintenance/);assert.match(s.questions[3].why, /profit looks better than it was/);
});
test('a credit, a small change and a young account raise nothing', () => {
  assert.deepEqual(kinds(check([S('Expenses'), A('6080 Bank Fees', flat(null, { 10: -260 })), A('6021 Accounting', months.map((_, i) => (i === 9 || i === 10 ? 667 : null)))])), []);
});
test('an account called only Other says which part of the books it is in', () => {
  const s = check([S('Cost of Goods Sold'), S('5100 Food Goods', 1), A('5130 Other', flat(900, { 10: 2900 }), 2)]);assert.equal(s.questions[0].account, 'Other (food goods)');
});
test('royalties are judged on three months against the store’s own rate, never on one', () => {
  const r = (x) => check([S('Expenses'), A('7210 Royalty Fee', flat(3200, x))]);assert.deepEqual(kinds(r({ 10: 2100 })), []);assert.equal(r({}).royalty.monthRate, .08);
  const high = r({ 8: 4400, 9: 4400, 10: 4400 });assert.deepEqual(kinds(high), ['royalty']);assert.match(high.questions[0].title, /too high/);assert.match(high.questions[0].why, /11\.0% of sales over the last 3 months, and 8\.0%/);
  const gap = r({ 7: null });assert.deepEqual(kinds(gap), []);assert.equal(gap.royalty.off, undefined);
});
test('an overpaid card becomes a question for the accountant, a card with a balance does not', () => {
  const s = check([], { balance_sheet: { liability_accounts: [{ name: '2130 Store card', group: 'CreditCards', balance: -2260.4 }, { name: '2110 Other card', group: 'CreditCards', balance: 900 }, { name: '2111 Small', group: 'CreditCards', balance: -70 }] }, balance_sheet_date: '2026-12-31' });
  assert.deepEqual(kinds(s), ['card']);assert.match(s.questions[0].why, /on Dec 31, 2026\. That can mean/);assert.match(C.draft(s.questions[0], null), /\$2,260\.40 overpaid/);
});
const q = { kind: 'high', store: 'Lakeview', month: '2026-11', account: 'Repairs & Maintenance', amount: 3910, extra: 3850 }, pay = (x) => ({ id: 'a', date: '2026-11-14', amount: 3850, merchant: 'Canyon Plumbing', account_id: 'c', ...x }), find = (t, desk) => C.found(q, { accounts: [{ id: 'c', institution: 'Sample Bank', name: 'Checking', mask: '1111' }], transactions: t }, desk);
test('the answer comes from a payment that fits, with its source', () => {
  const f = find([pay(), pay({ id: 'b', merchant: 'Lakeview Plaza', amount: 5200 })], { bills: [{ store: 'Lakeview, UT', vendor: 'Canyon Plumbing', title: 'Burst pipe', invoice_no: '2207', amount_cents: 385000 }] });
  assert.equal(f.who, 'Canyon Plumbing');assert.equal(f.from, 'Sample Bank Checking ending 1111');assert.equal(f.sure, false);assert.equal(C.draft(q, f), 'This looks like Canyon Plumbing, paid Nov 14 for $3,850.00 (Burst pipe, invoice 2207).');
  assert.equal(find([pay({ amount: 3910 })]).sure, true);assert.equal(find([pay({ amount: 3910 }), pay({ id: 'b', merchant: 'Somebody Else', amount: 3910 })]).sure, false);
});
test('a poor fit is not offered, and the owner gets a question instead of a made-up answer', () => {
  for (const t of [[], [pay({ amount: 400 })], [pay({ pending: true })], [pay({ date: '2026-10-14' })], [pay({ amount: 9000 })], [pay({ possible_duplicate: true })], [pay({ amount: -3850 })], [pay({ review: { data: { type: 'transfer' } } })], [pay({ merchant: 'Sample Foods', amount: 3000 })]]) assert.equal(find(t), null);
  assert.match(C.draft(q, null), /^Can you tell me what makes up the \$3,910/);
});
test('with no payment, an unpaid bill for the same store can explain it, and another store’s can’t', () => {
  const bill = { store: 'Lakeview', vendor: 'Canyon Plumbing', title: 'Burst pipe', amount_cents: 349000, status: 'open' }, f = find([], { bills: [bill] });
  assert.equal(f.owed, true);assert.equal(f.sure, false);assert.match(C.draft(q, f), /looks like the bill from Canyon Plumbing for \$3,490\.00 \(Burst pipe\), which hasn’t been paid yet\. That leaves about \$360/);assert.equal(find([], { bills: [{ ...bill, store: 'Eastgate' }] }), null);
});
test('a steady cost that nearly disappears, or has been missing for months, is asked about', () => {
  const low = check([S('Expenses'), A('7010 Interest Expense', flat(1500, { 10: .31 }))]);assert.deepEqual(kinds(low), ['low']);assert.match(low.questions[0].why, /only \$0\.31\. It’s usually about \$1,500 a month/);assert.match(C.draft(low.questions[0], null), /Is the rest missing/);
  assert.deepEqual(kinds(check([S('Expenses'), A('7010 Interest Expense', flat(1500, { 10: 120 }))])), ['low']);
  const two = check([S('Cost of Goods Sold'), A('5310 Managers', flat(1900, { 9: null, 10: null }))]);assert.deepEqual(kinds(two), ['gone']);assert.match(two.questions[0].why, /nothing is recorded for October and November/);assert.match(C.draft(two.questions[0], null), /in October and November/);
  for (const x of [{ 10: 900 }, { 6: null, 7: null, 8: null, 9: null, 10: null }, { 3: null, 5: 20, 7: null, 10: null }]) assert.deepEqual(kinds(check([S('Expenses'), A('6630 Supplies', flat(1500, x))])), []);
  assert.deepEqual(kinds(check([S('Expenses'), A('6630 Supplies', flat(250, { 10: null }))])), []);
});
test('when only the amount is close it stays a question, and a payment or bill whose name fits wins', () => {
  const ranch = pay({ merchant: 'Sample Ranch', amount: 3855 }), f = find([ranch]);assert.equal(f.weak, true);assert.equal(f.sure, false);assert.match(C.draft(q, f), /^Can you tell me what makes up the extra \$3,850.*Sample Ranch.*nothing else ties it/);
  assert.equal(find([ranch, pay({ id: 'b', amount: 3000 })]).who, 'Canyon Plumbing');assert.equal(find([ranch], { bills: [{ store: 'Lakeview', vendor: 'Canyon Plumbing', amount_cents: 349000, status: 'open' }] }).owed, true);
  assert.equal(find([], { bills: [{ store: 'Lakeview', vendor: 'Sample Ranch', amount_cents: 385000, status: 'open' }] }).weak, true);assert.equal(C.found({ ...q, amount: 500, extra: 500, kind: 'new' }, { transactions: [pay({ merchant: 'Sample Ranch', amount: 500 })] }).weak, true);
});
test('an answer that covers only part says how much is left', () => {
  assert.match(C.draft(q, find([pay({ amount: 3400 })])), /for \$3,400\.00\. That leaves about \$450 I can’t explain\./);assert.doesNotMatch(C.draft(q, find([pay()])), /leaves/);
});
test('one message covers every store, with exact amounts and only what was approved', () => {
  const one = C.message([{ q, text: 'It was a pipe.' }]);assert.equal(one.subject, 'Lakeview: November 2026 books');assert.match(one.body, /- Repairs & Maintenance, \$3,910\.00: It was a pipe\./);
  const two = C.message([{ q, text: 'A' }, { q: { ...q, store: 'Eastgate' }, text: 'B' }]);assert.equal(two.subject, 'November 2026 books, 2 stores');assert.match(two.body, /Lakeview\n- .*A\n\nEastgate\n- .*B/);assert.match(C.mailto(two), /^mailto:\?subject=November%202026/);
});
test('with nothing to ask, the note asks for the closing date instead', () => {
  const m = C.closing([{ name: 'Lakeview', month: '2026-11' }]);assert.equal(m.subject, 'Lakeview: close November 2026');assert.match(m.body, /nothing to add.*set the closing date/s);assert.match(C.closing([{ name: 'A', month: '2026-11' }, { name: 'B', month: '2026-10' }]).body, /- A, November 2026\n- B, October 2026/);
});
test('the page saves nothing to a server, uses no dropdown or fold, and loads before the menu', () => {
  const src = read('fran-month-end.js'), page = read('wallet.html');assert.ok(!/<(details|summary|select)\b/.test(src));
  assert.deepEqual([...src.matchAll(/action: '(\w+)'/g)].map((m) => m[1]), ['load', 'load']);assert.ok(!/known\?\.\(\).*mine|k\?\.mine/.test(src));assert.ok(page.indexOf('fran-month-end.js') > page.indexOf('fran-work.css') && page.indexOf('fran-month-end.js') < page.indexOf('fran-menu.js'));
});
