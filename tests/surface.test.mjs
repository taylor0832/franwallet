// The shared look of the signed-in wallet: one sheet, loaded last, quiet by rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = read('fran-surface.css').replace(/\/\*[\s\S]*?\*\//g, ''), page = read('wallet.html'), window = {};
vm.runInContext(read('fran-menu.js'), vm.createContext({ window }));
const { GROUPS, groupOf, split, DAILY, ABOUT } = window.FranMenu;

test('the shared sheet loads after every other wallet sheet', () => {
  const sheets = [...page.matchAll(/<link rel="stylesheet" href="(fran-[\w-]+\.css)/g)].map((m) => m[1]);
  assert.equal(sheets.at(-1), 'fran-surface.css');
});
test('it adds no gradients, glows or animation', () => {
  assert.doesNotMatch(css, /gradient\(|@keyframes|animation:|text-shadow|filter:(?!none)/);
  for (const [, v] of css.matchAll(/box-shadow:([^;}]+)/g)) assert.match(v, /^(none|0 0 0 |inset )/, v);
});
test('the dashboard sheets no longer draw card stripes or a gradient panel', () => {
  for (const f of ['fran-wallet-experience.css', 'fran-portfolio.css']) {
    const s = read(f);
    assert.doesNotMatch(s, /\.(sx|pfx|ag)-card::before/, f);
    for (const [rule] of s.matchAll(/(^|\})[^{}]*\.(sx|pfx)-hero\s*\{[^}]*\}/g)) assert.doesNotMatch(rule, /gradient\(/, f);
  }
});
test('Finance keeps its second cash panel hidden where the page already leads with cash', () => {
  assert.match(css, /\.sx-hero:not\(\.sx-cash-hero\),\.pfx-hero\{display:block\}/);
});
test('a wide store table can still be scrolled sideways', () => {
  assert.match(css, /\.portfolio-table:is\(\.pf-num-table,\.pf-labor-table\)\{overflow:auto hidden/);
});
test('every menu page has a group, and grouping loses none', () => {
  const keys = [...new Set([...DAILY, ...Object.keys(ABOUT)])];
  assert.ok(keys.length > 8);
  for (const k of [...keys, 'a-page-added-later']) assert.ok(groupOf(k) >= 0 && groupOf(k) < GROUPS.length, k);
  const s = split(keys.map((key) => ({ key }))); assert.equal(s.keep.length + s.more.length, keys.length);
});
test('totals too long for a phone column are marked so they can take two rows', () => {
  assert.match(read('fran-portfolio.js'), /M\(m\.total\)\.length>8\)\?' long':''/);
  assert.match(css, /\.pfx-cols\.long/);
});
test('an empty wallet keeps its setup button as the one main action', () => {
  assert.match(css, /body:not\(\.fran-empty-wallet\) &:has\(#page-dashboard\.active \.sx-hero-next\) \.fj-btn\.primary/);
});
