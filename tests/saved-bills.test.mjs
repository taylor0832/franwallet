// Bills screen: what is suggested, and what a tap saves. Made-up store and amounts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const window = {}, context = vm.createContext({ window, document: { addEventListener() {}, getElementById: () => null }, location: { search: '' }, URLSearchParams, Intl, Date });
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
test('a bill with no date can be corrected but not confirmed, and text from records is escaped', () => {
  const out = html(sort({ lines: [line({ item: 'Sales tax', bill_key: 'sales tax', date: null, repeats: null }), line({ payee: '<img src=x>' })], saved_bills: [] }));
  assert.equal((out.match(/data-act="confirm"/g) || []).length, 1);assert.equal((out.match(/data-act="edit"/g) || []).length, 2);assert.ok(!out.includes('<img'));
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
  assert.match(out, /\$5,200\.00/);assert.match(out, /About \$2,900/);assert.ok(!out.includes('8,100'));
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
