// The short menu: what stays, what moves to "All pages", and that nothing is lost.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), window = {};
vm.runInContext(read('fran-menu.js'), vm.createContext({ window }));
const { split, DAILY, ABOUT } = window.FranMenu, page = read('wallet.html'), list = (...k) => k.map((key) => ({ key }));

test('a long menu keeps the everyday pages and moves the rest, losing none', () => {
  const all = list('home', 'email', 'invoices', 'ask', 'dashboard', 'banking', 'capital', 'books', 'payroll', 'insurance', 'company', 'documents', 'settings', 'somethingnew'), s = split(all);
  assert.ok(s.keep.length <= 9);assert.equal(s.keep.length + s.more.length, all.length);assert.ok(s.keep.some((i) => i.key === 'home') && s.keep.some((i) => i.key === 'settings'));
  assert.ok(s.more.some((i) => i.key === 'somethingnew'), 'a page nobody listed is still reachable');
});
test('a short menu, such as a limited login’s, is left as it is', () => { const s = split(list('home', 'ask', 'payroll'));assert.equal(s.keep.length, 3);assert.equal(s.more.length, 0); });
test('every page in the menu is either an everyday page or has a line saying what it is for', () => {
  const nav = page.slice(page.indexOf('id="release-nav"'));for (const [, k] of nav.slice(0, nav.indexOf('</nav>')).matchAll(/data-page="([\w-]+)"/g)) assert.ok(DAILY.includes(k) || ABOUT[k], k);
});
test('it loads last, and uses no dropdowns or folds', () => {
  const src = read('fran-menu.js');assert.ok(!/<(details|summary|select)\b/.test(src));assert.ok(page.indexOf('fran-menu.js') > page.indexOf('fran-home.js') && page.indexOf('fran-menu.js') > page.indexOf('fran-capital.js'));
});
test('the store count is worked out again once the closed marks arrive', () => {
  const p = read('fran-portfolio.js');assert.match(p, /marks=x;window\.renderStoreCount\?\.\(\)/);assert.match(p, /isShut=id=>id in marks/);assert.match(page, /window\.renderStoreCount = renderStoreCount/);
});
