import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const code = readFileSync(new URL('../fran-portfolio.js', import.meta.url), 'utf8');
test('the portfolio never says there are no loans when it only checked connected lenders', () => {
  assert.ok(!code.includes('No loan or credit accounts connected'));
  assert.match(code, /Saved loans aren’t in this total\. They’re on each store’s Debt tab/);
});
