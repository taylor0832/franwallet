// Choices are buttons and sections stay open: the rules that decide how each list of choices is shown.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const window = {}, body = { nodeType: 1, matches: () => false, querySelectorAll: () => [] };
vm.runInContext(read('fran-open.js'), vm.createContext({ window, document: { body, addEventListener() {} }, MutationObserver: class { observe() {} } }));
const { kind, newestFirst } = window.FranOpen, list = (...names) => names.map((n, i) => ({ value: String(-i), textContent: n }));

test('a few choices are buttons, months are stepped through, a long list can be searched', () => {
  assert.equal(kind(list('Open', 'Closed', 'Waiting')), 'chips');
  assert.equal(kind(list('Dec 2026', 'Nov 2026', 'Oct 2026', 'Sep 2026', 'Aug 2026')), 'steps');
  assert.equal(kind(list(...Array.from({ length: 50 }, (_, i) => 'State ' + i))), 'find');
});
test('"earlier" always goes back in time, whichever way the list runs', () => {
  assert.equal(newestFirst(list('December 2026', 'November 2026')), true);assert.equal(newestFirst(list('Jan 2026', 'Feb 2026')), false);
  assert.equal(newestFirst(list('Q4 2026', 'Q3 2026')), true);assert.equal(newestFirst(list('Q1 2026', 'Q2 2026')), false);
});
test('the wallet loads it last, and the menu and store picker have no folds or menus of their own', () => {
  const page = read('wallet.html');assert.ok(page.lastIndexOf('fran-open.js') > page.lastIndexOf('fran-desk.js'));
  assert.ok(!/createElement\('details'\);explore/.test(read('fran-service-commerce.js')));assert.ok(!read('fran-portfolio.js').includes('Open a store or parent'));
});
test('the wallet box at the top of the menu says that it switches wallets', () => {
  assert.match(read('wallet.html'), /id="sb-ws"[\s\S]{0,400}<span class="sb-caret" aria-hidden="true">Switch<\/span>/);
  assert.ok(!/\.sb-ws \.sb-caret\{[^}]*display:none/.test(read('fran-open.css')));
});
