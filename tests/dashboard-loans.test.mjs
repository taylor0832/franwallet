import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const code = readFileSync(new URL('../fran-portfolio.js', import.meta.url), 'utf8');
test('the all-stores view never says there are no loans when it only checked connected lenders', () => {
  assert.ok(!code.includes('No loan or credit accounts connected'));
  assert.ok(!code.includes("'None connected'"), 'a missing connected lender is not "no loans"');
});
test('saved loans come from one read for every store and carry their date and source', () => {
  assert.match(code, /action:'get_debt_schedule'/);
  assert.match(code, /separate_clients\?\(j\.clients\|\|\[\]\)\.map\(c=>c\.answer/, 'two owners stay apart');
  assert.match(code, /mine\.has\(l\.saved_on\?\.wallet_id\)/, 'only this sign-in’s current stores');
  assert.match(code, /not lender statements/);
  assert.match(code, /That is not proof there is none/);
});
test('a failed or unfinished loan read says so instead of showing nothing owed', () => {
  assert.match(code, /Reading your saved loans…/);
  assert.match(code, /Saved loans could not be read/);
});
