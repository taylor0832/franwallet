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
