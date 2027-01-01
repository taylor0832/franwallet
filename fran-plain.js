/* Plain words on every signed-in screen.
   A date written for a computer (2026-12-22) is shown the way a person writes it (Dec 22, 2026),
   a record's field name (employer_cost) is shown as words (employer cost),
   and words from our own checks (unverified, unconfirmed, a total that is "withheld") are said plainly.
   Only what is displayed changes. Boxes you type in, saved values and file names are left alone.
   A button that no screen has styled still has the browser's grey box around it. Those get the Franwallet
   button look, and every button a screen did style is left exactly as it was. */
(() => {
'use strict';
const scope = '#view-wallet, dialog, [role=dialog]', skip = 'script,style,textarea,input,select,option,code,pre,[contenteditable],[data-raw],a[download]';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = /(?<![\w./-])(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?:T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?(?![\w/-]|\.\w)/g;
const MONTH = /(?<![\w./-])(20\d{2})-(0[1-9]|1[0-2])(?![\w/-]|\.\w)/g;
const FIELD = /(?<![\w@./:-])[a-z]{2,}(?:_[a-z]{2,})+(?![\w@/:-]|\.\w)/g;
/** The same text in plain words, or the text itself when nothing needs changing. */
function plain(text) {
  if (!/\d{4}-\d{2}|[a-z]_[a-z]|withheld|unverified|unconfirmed/i.test(text)) return text;
  return text
    .replace(/^(\s*)withheld(\s*)$/i, '$1Not available yet$2')
    .replace(/\b(is|are|total|preview|percentages?|ratios?|margins?) withheld\b/gi, '$1 not shown')
    .replace(/\bsource finalization (is )?unverified\b/gi, 'the source has not marked it final')
    .replace(DAY, (_, y, m, d) => MONTHS[m - 1] + ' ' + Number(d) + ', ' + y)
    .replace(MONTH, (_, y, m) => MONTHS[m - 1] + ' ' + y)
    .replace(FIELD, (w) => w.replace(/_/g, ' '))
    .replace(/\b(U|u)n(verified|confirmed)\b/g, (_, u, w) => (u === 'U' ? 'Not ' : 'not ') + w);
}
function fix(node) {
  const p = node.parentElement;if (!p || !p.closest(scope) || p.closest(skip)) return;
  const now = node.nodeValue, next = plain(now);if (next !== now) node.nodeValue = next;
}
function sweep(root) {
  if (root.nodeType === 3) return fix(root);if (root.nodeType !== 1) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);for (let n = walk.nextNode(); n; n = walk.nextNode()) fix(n);
}
/** True for a button still drawn the browser's own way. */
const bare = (b) => { const c = getComputedStyle(b);return c.borderTopStyle === 'outset' || c.appearance === 'auto' && c.borderTopStyle !== 'none' && /^(rgb\(239, 239, 239\)|rgb\(240, 240, 240\)|buttonface)$/i.test(c.backgroundColor); };
let waiting = new Set(), queued = false;
function dress() {
  queued = false;const list = [...waiting];waiting = new Set();
  for (const b of list) if (b.isConnected && !b.classList.contains('fp-btn') && b.closest(scope) && bare(b)) b.classList.add('fp-btn');
}
function buttons(root) {
  if (root.nodeType !== 1) return;
  if (root.matches('button')) waiting.add(root);for (const b of root.querySelectorAll('button')) waiting.add(b);
  if (waiting.size && !queued) { queued = true;requestAnimationFrame(dress); }
}
if (typeof document !== 'undefined') {
  new MutationObserver((all) => { for (const m of all) if (m.type === 'characterData') fix(m.target);else m.addedNodes.forEach((n) => { sweep(n);buttons(n); }); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  sweep(document.body);buttons(document.body);
}
(typeof window !== 'undefined' ? window : globalThis).FranPlain = { plain };
})();
