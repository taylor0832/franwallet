// The pages that read the bills answer, run on one made-up answer in the exact shape the server sends.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), plain = (v) => JSON.parse(JSON.stringify(v));
const answer = JSON.parse(read('tests/fixtures/coming-up-answer.json')), window = { addEventListener() {} };
const context = vm.createContext({ window, document: { addEventListener() {}, querySelector: () => null, getElementById: () => null }, location: { search: '' }, URLSearchParams, Date, Math, Intl, setTimeout });
for (const f of ['fran-bills.js', 'fran-capital.js']) vm.runInContext(read(f), context);
const { sort, soon, html } = window.FranBills.core, { need } = window.FranCapital.core, draw = (a, ui) => html(sort(a), soon(a, answer.today), ui);
const count = (s, re) => (s.match(re) || []).length;

test('Capital calls: the parts add up to the lowest point, late rent included', () => {
  const n = plain(need({ check: answer.cash_check[0], lines: answer.lines, floor: 1000000, until: '2027-01-15' }));
  assert.deepEqual([n.short, n.by, n.low, n.adds], [124000, [{ date: '2027-01-02', cents: 124000 }], { date: '2027-01-02', left: 876000 }, true]);
  assert.deepEqual(n.detail.map((d) => [d.name, d.cents, d.status]), [['Payroll', 244000, 'expected'], ['Rent', 515000, 'expected'], ['Rent', 515000, 'expected']]);
});
test('Bills: only the payroll Gusto has run is confirmed, and rent is an estimate', () => {
  const s = plain(soon(answer, answer.today)), out = draw(answer);
  assert.deepEqual([s.firm.total, s.firm.lines.map((l) => l.item)], [218.4, ['Payroll debit']]);assert.equal(s.guess.lines.filter((l) => l.item === 'Rent').length, 2);
  assert.match(out, /Gusto ran a payroll correction for the Sep 25 payday\. \$218\.40 leaves the bank Jan 5/);assert.doesNotMatch(out, /NaN|undefined|\bnull\b/);
});
test('Bills: one question at a time, each bill once, then none', () => {
  const skipped = new Set(), asked = [];
  for (let i = 0; i < 10; i++) { const out = draw(answer, { skipped }), key = out.match(/fbl-ask"[^>]*data-bill="([^"]+)"/)?.[1];assert.equal(count(out, /class="fbl-ask"/g), key ? 1 : 0);if (!key) break;asked.push(key);skipped.add(key); }
  assert.deepEqual(asked.sort(), ['insurance', 'royalties', 'sales tax']);assert.equal(count(draw(answer, { helper: true }), /fbl-ask/g), 0);
});
test('Bills: a wallet that holds several stores shows their bills but asks nothing and changes nothing, since an answer belongs to one store', () => {
  const two = { ...answer, lines: [...answer.lines, ...answer.lines.map((l) => ({ ...l, store: 'Crumbl — Sample Hills, AZ' }))], saved_bills: [{ store: 'Crumbl — Sample Hills, AZ', bill_key: 'old', item: 'Old lease', status: 'stopped' }] }, out = draw(two);
  assert.equal(count(out, /fbl-ask|data-act=/g), 0);assert.match(out, /Open one store to see its later bills or change one\./);assert.match(out, /Sample Falls/);assert.match(out, /Sample Hills/);
  assert.match(draw(answer), /If one looks wrong, press Change\./);assert.doesNotMatch(draw(answer), /Sample Falls/);
});
test('Bills: an amount one store fixed is never used for another store', () => {
  const rent = (store, last_amount) => ({ store, item: 'Rent', bill_key: 'rent', repeats: 'monthly', label: 'Confirmed', date: '2027-01-05', cash_out: true, last_amount }), a = { lines: [rent('A', 5000), rent('B', 7000)], saved_bills: [{ store: 'A', bill_key: 'rent', item: 'Rent', status: 'corrected', amount: 5200, amount_basis: 'fixed' }] };
  const s = plain(soon(a, answer.today));assert.deepEqual([s.firm.total, s.firm.lines.map((l) => l.store), s.guess.lines.map((l) => [l.store, l.value])], [5200, ['A'], [['B', 7000]]]);
});
test('Bills: names read like a person wrote them, and a late rent says when it was due', () => {
  const out = draw(answer);assert.doesNotMatch(out, /Payroll debit|Monthly payment|SAMPLE LINEN|pay by Dec/);
  assert.match(out, /<b>Payroll<\/b>/);assert.match(out, /<b>Sample Linen Service<\/b>/);assert.match(out, /Was due Jan 1 · every month, not seen in the bank yet/);
  const one = (l) => draw({ ...answer, lines: [{ ...answer.lines[7], ...l }] });
  assert.match(one({ payee: null }), /<b>Monthly payment<\/b>/, 'no payee keeps the plain name');assert.match(one({ payee: 'SDG&E METER 1', item: 'Utility: electric' }), /<b>Electric <span>SDG&amp;E Meter 1<\/span>/);
  assert.match(one({ payee: 'McDonald Plumbing LLC' }), /<b>McDonald Plumbing LLC<\/b>/, 'a name already in normal case is left alone');
  const rent = { ...answer.lines[2], late: undefined, date: '2027-01-08', due_date: '2027-01-10' };assert.match(draw({ ...answer, lines: [rent] }), /Jan 10, pay by Jan 8/);
});
