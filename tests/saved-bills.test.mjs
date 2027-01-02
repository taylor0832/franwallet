// Bills screen: what is suggested, and what a tap saves. Made-up store and amounts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const window = {}, context = vm.createContext({ window, document: { addEventListener() {}, getElementById: () => null }, location: { search: '' }, URLSearchParams, Intl, Date, AbortSignal });
window.addEventListener = () => {};
vm.runInContext(readFileSync(new URL('../fran-bills.js', import.meta.url), 'utf8'), context);
const { sort, row, html } = window.FranBills.core, plain = v => JSON.parse(JSON.stringify(v));
const line = x => ({ store: 'Sample', date: '2027-01-04', item: 'Insurance', payee: null, last_amount: 851.08, last_date: '2026-12-04', cash_out: true, label: 'Estimate', source: 'Bank payments through Dec 24', pattern: 'Paid around the 4th of each month', bill_key: 'insurance', repeats: 'monthly', ...x });
const answer = { lines: [line(), line({ date: '2027-02-04' }), line({ item: 'Payroll debit', bill_key: undefined }), line({ item: 'Rent', bill_key: 'rent', label: 'Confirmed', date: '2026-12-31', due_date: '2027-01-01' }), line({ item: 'Sales tax', bill_key: 'sales tax', label: 'Unknown', date: null, repeats: null, reason: 'No payment was recognized' })],
  saved_bills: [{ store: 'Sample', bill_key: 'rent', item: 'Rent', status: 'confirmed', repeats: 'monthly', next_due: '2027-01-01' }, { store: 'Sample', bill_key: 'old', item: 'Old lease', status: 'stopped' }] };

test('each bill shows once; answered and stopped bills are kept apart; payroll is not a bill to confirm', () => {
  const s = plain(sort(answer));
  assert.deepEqual([s.ask.map(b => b.bill_key), s.saved.map(b => [b.bill_key, b.next.due_date]), s.stopped.map(b => b.bill_key)], [['insurance', 'sales tax'], [['rent', '2027-01-01']], ['old']]);
});
test('Looks right saves the suggestion as it stands, with the due date rather than the pay-by date', () => {
  assert.deepEqual(plain(row('w1', line({ date: '2026-12-31', due_date: '2027-01-01' }), 'confirmed')), { wallet_id: 'w1', bill_key: 'insurance', item: 'Insurance', vendor: null, status: 'confirmed', repeats: 'monthly', next_due: '2027-01-01', amount: null, amount_basis: 'last_paid', paid_by: 'bank', autopay: null, source: 'Bank payments through Dec 24' });
});
test('a correction saves what was typed; an empty amount means use the last payment', () => {
  const form = { vendor: ' Acme ', repeats: 'quarterly', next_due: '2027-01-15', amount: '1,200.50', paid_by: 'card', autopay: 'yes' };
  const r = plain(row('w1', line(), 'corrected', form));assert.deepEqual([r.vendor, r.repeats, r.next_due, r.amount, r.amount_basis, r.paid_by, r.autopay], ['Acme', 'quarterly', '2027-01-15', 1200.5, 'fixed', 'card', true]);
  assert.deepEqual([row('w1', line(), 'corrected', { ...form, amount: '' }).amount_basis, row('w1', line(), 'corrected', { ...form, autopay: '' }).autopay], ['last_paid', null]);
});
test('a stopped bill saves no schedule', () => { const r = row('w1', line(), 'stopped');assert.deepEqual([r.status, r.repeats, r.next_due], ['stopped', null, null]); });
test('an account number is never saved', () => {
  assert.equal(row('w1', line({ payee: 'Acct 1234 5678' }), 'confirmed').vendor, null);
  assert.throws(() => row('w1', line(), 'corrected', { vendor: '123-456-789', repeats: 'monthly', next_due: '2027-01-15', amount: '' }), /account number/);
  assert.throws(() => row('w1', line(), 'corrected', { vendor: '', repeats: '', next_due: '2027-01-15', amount: '' }), /how often/i);
  assert.throws(() => row('w1', line(), 'corrected', { vendor: '', repeats: 'monthly', next_due: '2027-01-15', amount: 'abc' }), /amount/i);
});
test('a bill with no date can be corrected, nothing asks for a confirmation, and text from records is escaped', () => {
  const out = html(sort({ lines: [line({ item: 'Sales tax', bill_key: 'sales tax', date: null, repeats: null }), line({ payee: '<img src=x>' })], saved_bills: [] }));
  assert.equal((out.match(/data-act="confirm"/g) || []).length, 0);assert.equal((out.match(/data-act="edit"/g) || []).length, 3);assert.ok(!out.includes('<img'));
});

/* The total on top: amounts the owner fixed are firm; everything else is an estimate and never mixed in. */
const { soon } = window.FranBills.core;
const coming = { lines: [
  line({ item: 'Rent', bill_key: 'rent', label: 'Confirmed', date: '2027-01-01', last_amount: 5000 }),
  line({ item: 'Payday', bill_key: undefined, cash_out: false, last_amount: 2000 }),
  line({ item: 'Payroll debit', bill_key: undefined, last_amount: 2000, date: '2027-01-06', low: 1800, high: 2300 }),
  line({ item: 'BILL card autopay', bill_key: undefined, date: '2027-01-04', last_amount: 400, amount: 150, amount_status: 'so far' }),
  line({ item: 'Royalties', bill_key: 'royalties', date: '2027-01-13', last_amount: 500 }),
  line({ item: 'Royalties', bill_key: 'royalties', date: '2027-02-10', last_amount: 500 }),
  line({ item: 'Loan', bill_key: 'loan', date: null, last_amount: 900, reason: 'None since October' }),
], saved_bills: [{ bill_key: 'rent', item: 'Rent', status: 'corrected', repeats: 'monthly', amount: 5200, amount_basis: 'fixed' }, { bill_key: 'royalties', item: 'Royalties', status: 'confirmed', repeats: 'weekly', amount: null, amount_basis: 'last_paid' }] };
test('only an amount the owner fixed is firm; a confirmed date with last time’s amount is still an estimate', () => {
  const s = plain(soon(coming, '2027-01-01'));
  assert.deepEqual([s.firm.total, s.firm.lines.map(l => l.item)], [5200, ['Rent']]);
  assert.deepEqual(s.guess.lines.map(l => l.item), ['BILL card autopay', 'Payroll debit', 'Royalties']);
  assert.equal(s.guess.total, 2900);assert.deepEqual(s.unknown.map(l => l.item), ['Loan']);
});
test('a range shows only where the records give one, and the two totals are never added together', () => {
  const s = plain(soon(coming, '2027-01-01'));
  assert.deepEqual(s.guess.lines.map(l => [l.low, l.high]), [[150, null], [1800, 2300], [null, null]]);
  const out = html(sort(coming), soon(coming, '2027-01-01'));
  assert.match(out, /\$5,200\.00/);assert.match(out, /\$1,800 to \$2,300, plus 2 bills with no range/);assert.ok(!out.includes('8,100'));
  assert.match(out, /\$1,800 to \$2,300/);assert.match(out, /\$150 charged so far/);assert.match(out, /None since October/);
  assert.ok(out.indexOf('Amounts you confirmed') < out.indexOf('Estimates'));
});
test('with nothing confirmed it says so instead of showing a zero as the total', () => {
  const out = html(sort({ lines: coming.lines, saved_bills: [] }), soon({ lines: coming.lines, saved_bills: [] }, '2027-01-01'));
  assert.match(out, /No amounts confirmed yet/);assert.ok(!out.includes('$0.00'));
});
test('the bills page has no dropdowns and nothing folded away', () => {
  const src = readFileSync(new URL('../fran-bills.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /<select|<details/);
});

/* One row per bill, one clear next step, and a plain question about the amount. */
const count = (s, re) => (s.match(re) || []).length, keys = (s) => [...s.matchAll(/<li data-bill="([^"]+)"/g)].map(m => m[1]);
const page = { lines: [
  line({ item: 'Rent', bill_key: 'rent', date: '2027-01-08', last_amount: 5200 }),
  line({ item: 'Electric', bill_key: 'electric', date: '2027-01-05', last_amount: 180 }),
  line({ item: 'Electric', bill_key: 'electric', date: '2027-01-12', last_amount: 180 }),
  line({ item: 'Internet', bill_key: 'internet', date: '2027-01-06', last_amount: 90, cash_out: false }),
  line({ item: 'Water', bill_key: 'water', date: '2027-02-20', last_amount: 60 }),
  line({ item: 'Sales tax', bill_key: 'sales tax', date: null, repeats: null, last_amount: null }),
], saved_bills: [] }, draw = (a, ui) => html(sort(a), soon(a, '2027-01-01'), ui);
test('each bill can be changed in one place only, and later or card bills get their own list', () => {
  const out = draw(page), later = out.indexOf('Paid by card or due later');
  assert.deepEqual(keys(out).sort(), ['electric', 'internet', 'rent', 'sales tax', 'water']);
  assert.ok(later > 0);assert.deepEqual(keys(out.slice(later)).sort(), ['internet', 'water']);
});
test('the owner gets one question, about a bill Franwallet can’t date, and nothing else asks for an answer', () => {
  const more = { ...page, lines: [...page.lines, line({ item: 'Crumbl supplies', bill_key: 'supplies', date: null, repeats: null, last_amount: 519.61, last_date: '2026-12-17' })] }, out = draw(more);
  assert.equal(count(out, /fbl-ask/g), 1);assert.match(out, /Is Crumbl supplies still a bill for this store\?/);assert.match(out, /Last paid \$519\.61 on Dec 17\./);
  assert.equal(count(out, /fbl-main/g), 1);assert.doesNotMatch(out, /Looks right|Not a bill|bills to check|check them yourself/);
  const next = draw(more, { skipped: new Set(['supplies']) });assert.equal(count(next, /fbl-ask/g), 1);assert.match(next, /Is Sales tax a bill for this store\?/);
  const none = draw(more, { skipped: new Set(['supplies', 'sales tax']) });assert.equal(count(none, /fbl-ask|fbl-main/g), 0);
});
test('a bill with a date and a schedule is never asked about, but can be changed', () => {
  const sure = { lines: page.lines.filter((l) => l.date), saved_bills: [] }, out = draw(sure);
  assert.equal(count(out, /fbl-ask|fbl-main/g), 0);assert.equal(count(out, /data-act="edit"/g), 4);assert.match(out, /aria-label="Change Rent"/);
});
test('two different payments under one name are shown but cannot be answered as one bill', () => {
  const two = { lines: [line({ item: 'Royalties', bill_key: 'royalties', date: '2027-01-04', last_amount: 700 }), line({ item: 'Royalties', bill_key: 'royalties', date: '2027-01-06', last_amount: 500, repeats: 'weekly' })], saved_bills: [] };
  const out = draw(two);assert.equal(plain(soon(two, '2027-01-01')).guess.total, 1200);assert.equal(count(out, /data-act="confirm"/g), 0);assert.match(out, /Two payments share this name/);
});
test('a bill that varies a lot keeps its last payment in view but sits in its own subtotal, outside the estimate', () => {
  const a = { lines: [line({ item: 'Insurance', bill_key: 'insurance', last_amount: 800 }), line({ item: 'Food supplies', bill_key: 'food', last_amount: 1500, varies: true })], saved_bills: [] }, s = plain(soon(a, '2027-01-01')), out = draw(a);
  assert.deepEqual([s.guess.total, s.varies.total, s.varies.lines.map(l => l.item)], [800, 1500, ['Food supplies']]);
  assert.match(out, /This one varies a lot\. Check the invoice\./);assert.match(out, /Last payments add up to \$1,500/);assert.ok(!out.includes('2,300'));
  assert.deepEqual(keys(out).sort(), ['food', 'insurance']);
});

/* The forecast says which bills are known and which are worked out. Known ones carry a reason; the rest carry a low and a high. */
const two_kinds = { lines: [
  line({ item: 'Payroll debit', bill_key: undefined, last_amount: 2900, amount: 3010.25, status: 'confirmed', reason: 'Gusto has run this payroll', low: 3010.25, high: 3010.25 }),
  line({ item: 'Food supplies', bill_key: 'food', last_amount: 1500, status: 'expected', low: 900, high: 2100, varies: true, reason: 'Last ten payments' }),
  line({ item: 'Royalties', bill_key: 'royalties', last_amount: 600, status: 'expected', low: 510, high: 690 })], saved_bills: [] };
test('a bill the forecast confirmed is in the confirmed total with its reason; an expected one never is', () => {
  const s = plain(soon(two_kinds, '2027-01-01')), out = draw(two_kinds);
  assert.deepEqual([s.firm.total, s.firm.lines.map(l => l.item), s.guess.lines.map(l => l.item), s.varies.lines.length], [3010.25, ['Payroll debit'], ['Food supplies', 'Royalties'], 0]);
  assert.match(out, /<h3>Confirmed<\/h3>/);assert.match(out, /\$3,010\.25/);assert.match(out, /Gusto has run this payroll/);assert.doesNotMatch(out, /You set these amounts/);
});
test('when every estimate has a range, the estimates total is a range too', () => {
  const out = draw(two_kinds);assert.match(out, /Estimates<\/h3><p class="fbl-total">\$1,410 to \$2,790/);assert.match(out, /\$900 to \$2,100/);
  const some = { ...two_kinds, lines: [...two_kinds.lines, line({ last_amount: 100 })] };assert.match(draw(some), /Estimates<\/h3><p class="fbl-total">\$1,410 to \$2,790, plus 1 bill with no range/);
  const none = { lines: [line({ last_amount: 100 })], saved_bills: [] };assert.match(draw(none), /Estimates<\/h3><p class="fbl-total">About \$100</);
});
test('a co-admin is asked nothing and can still change a bill', () => {
  const out = draw(page, { helper: true });
  assert.doesNotMatch(out, /fbl-ask|fbl-main|a bill for this store/);assert.deepEqual(keys(out).sort(), ['electric', 'internet', 'rent', 'sales tax', 'water']);assert.equal(count(out, /data-act="edit"/g), 5);
  assert.match(draw(page), /Is Sales tax a bill for this store\?/, 'the owner still gets the question');
});
test('the page knows a co-admin from the owner by the store it opens', async () => {
  const a = { lines: [line({ date: null, repeats: null })], saved_bills: [] };
  const open = async (w) => { Object.assign(context, { WALLETS: [w], SUPABASE_URL: '', SUPABASE_ANON_KEY: '', sb: { auth: { getSession: async () => ({ data: { session: { access_token: 'x' } } }) } }, fetch: async () => ({ ok: true, status: 200, json: async () => a }) });const host = {};window.FranBills.mount(host, 'w1');await new Promise((r) => setTimeout(r, 20));return host.innerHTML; };
  assert.match(await open({ id: 'w1' }), /Is Insurance still a bill for this store/);assert.doesNotMatch(await open({ id: 'w1', co_admin: true }), /a bill for this store|fbl-main/);
});
/* Opening Finance, then Bills, asks twice. The first answer must still be the one shown, and a store left behind never draws over the next. */
const waiting = () => {
  const asked = [];
  Object.assign(context, { WALLETS: [{ id: 'w1' }, { id: 'w2' }], SUPABASE_URL: '', SUPABASE_ANON_KEY: '', sb: { auth: { getSession: async () => ({ data: { session: { access_token: 'x' } } }) }, from: () => ({ upsert: async () => ({}) }) },
    fetch: (_, o) => new Promise((done) => asked.push({ wallet: JSON.parse(o.body).wallet_id, answer: (item) => done({ ok: true, status: 200, json: async () => ({ lines: [line({ item, bill_key: item.toLowerCase(), date: '2027-01-08' })], saved_bills: [] }) }) })) });
  return asked;
};
const tick = () => new Promise((r) => setTimeout(r, 10));
const box = () => ({ innerHTML: '', querySelector: () => null });
test('asking again while the bills are still loading makes one read, and its answer is shown', async () => {
  const asked = waiting(), host = box(), view = window.FranBills.mount(host, 'w1');await tick();
  view.refresh(true);view.refresh(true);await tick();assert.equal(asked.length, 1);
  asked[0].answer('Insurance');await tick();assert.match(host.innerHTML, /Insurance/);
  view.refresh(true);await tick();assert.equal(asked.length, 2, 'once shown, it can be checked again');
  view.refresh();await tick();assert.equal(asked.length, 3, 'after a save it always reads again');
});
test('a slow answer for the store just left never draws over the store now open', async () => {
  const asked = waiting(), host = box();window.FranBills.mount(host, 'w1');await tick();window.FranBills.mount(host, 'w2');await tick();
  asked.find((x) => x.wallet === 'w2').answer('Rent');await tick();asked.find((x) => x.wallet === 'w1').answer('Insurance');await tick();
  assert.match(host.innerHTML, /Rent/);assert.doesNotMatch(host.innerHTML, /Insurance/);
});
test('a read that hangs is stopped after a minute and offers Try again', async () => {
  waiting();let limit = 0, signal = null;context.AbortSignal = { timeout: (ms) => { limit = ms;return 'limit'; } };
  context.fetch = async (_, o) => { signal = o.signal;throw Object.assign(Error('The operation timed out.'), { name: 'TimeoutError' }); };
  const host = box();window.FranBills.mount(host, 'w1');await tick();
  assert.deepEqual([limit, signal], [6e4, 'limit']);assert.match(host.innerHTML, /took too long/);assert.match(host.innerHTML, /data-act="retry"/);
});
