// Plain words and styled buttons on every signed-in screen (fran-plain.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../fran-plain.js', import.meta.url), 'utf8');
const box = {};
new Function('window', 'document', 'globalThis', source)(box, undefined, box);
const plain = box.FranPlain.plain;

test('computer dates are shown the way a person writes them', () => {
  assert.equal(plain('Payroll: present · through 2026-10-07'), 'Payroll: present · through Oct 7, 2026');
  assert.equal(plain('2027-01-04–2027-01-10'), 'Jan 4, 2027–Jan 10, 2027');
  assert.equal(plain('Statements 6 saved · 2026-06–2026-11'), 'Statements 6 saved · Jun 2026–Nov 2026');
  assert.equal(plain('synced 2026-12-31T13:53:00Z'), 'synced Dec 31, 2026');
});

test('field names are shown as words', () => {
  assert.equal(plain('25% · employer_cost'), '25% · employer cost');
  assert.equal(plain('draft · unconfirmed_workbook_sales'), 'draft · not confirmed workbook sales');
});

test('words from our own checks are said plainly', () => {
  assert.equal(plain('Withheld'), 'Not available yet');
  assert.equal(plain('Possible duplicate account · total withheld'), 'Possible duplicate account · total not shown');
  assert.equal(plain('Approvals unverified'), 'Approvals not verified');
});

test('file names, emails, links, reference numbers and payroll tax wording are left alone', () => {
  for (const same of ['debt_schedule.csv', 'jane_doe@example.com', 'https://example.com/a_b/2026-12-01', 'Loan 2026-10-1234', 'WC-000-9012', 'statement 2026-12-01.pdf', 'Federal income tax withheld', 'Sales up 4% on the week']) assert.equal(plain(same), same);
});

test('the wallet loads the pass after the page scripts it tidies up', () => {
  const page = readFileSync(new URL('../wallet.html', import.meta.url), 'utf8');
  assert.match(page, /fran-plain\.css\?v=[\w-]+"><script src="fran-plain\.js\?v=[\w-]+"/);
  assert.ok(page.indexOf('fran-plain.js') > page.indexOf('fran-open.js'));
});

test('our own “snapshot” and “evidence” wording is said plainly; other uses are left alone', () => {
  const w = box.FranPlain.words;
  assert.equal(w('3 of 8 evidence areas current'), '3 of 8 records up to date');assert.equal(w('Evidence readiness'), 'Records ready');
  assert.equal(w('3 deposit accounts · saved snapshot'), '3 deposit accounts · saved balance');assert.equal(w('What evidence is missing for a lender?'), 'What records are missing for a lender?');
  for (const t of ['Evidence of insurance.pdf', 'Snapshot of the patio', 'records from Monday']) assert.equal(w(t), t);
});
