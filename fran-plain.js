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
/** Our own screens' wording for records and dates. Whole phrases only, so a person's file names and words keep theirs. */
const SAY = [
  [/\b(your|this) financial snapshot\b/gi, '$1 numbers'], [/\bcombined snapshots\b/gi, 'Latest figures'], [/\b(saved|balance|bank) snapshot\b/gi, (w) => /^[A-Z]/.test(w) ? 'Saved balance' : 'saved balance'],
  [/\bconnected bank snapshots\b/gi, 'Connected bank balances'], [/\blatest bank snapshots\b/gi, 'latest bank balances'], [/\b(oldest linked-bank) snapshot\b/gi, '$1 balance'], [/\bsnapshot balances are\b/gi, 'These balances are'], [/\bpoint-in-time snapshots\b/gi, 'from the last update'], [/\bCash balances are snapshots, not a forecast\b/g, 'Cash balances are from the last update, not a forecast'],
  [/\bImports are snapshots, not automatic connections\b/g, 'Imports don’t update by themselves'], [/\b(s|S)hared snapshot(s?)\b/g, (_, c, n) => `${c}hared cop${n ? 'ies' : 'y'}`], [/\bdated snapshots\b/gi, 'dated copies'], [/\bwhat your snapshot covers\b/gi, 'what these numbers cover'], [/\bmake this snapshot useful\b/gi, 'make this page useful'], [/\bOpen a snapshot and its original\b/g, 'Open a record and its original'],
  [/\b(?:core |business )?evidence (?:areas|items)( are)? current\b/gi, (_, are) => `records${are || ''} up to date`], [/\bevidence preparation, not approval\b/gi, 'Which records are ready, not an approval'], [/\bevidence preparation score\b/gi, 'records score'], [/\bevidence preparation\b/gi, 'Records ready'], [/\bevidence readiness\b/gi, 'Records ready'],
  [/\b(review|inspect) evidence\b/gi, 'See the records'], [/\bcurrent business evidence\b/gi, 'Current business records'], [/\bevidence behind your wallet\b/gi, 'Records behind your wallet'], [/\bevidence is missing\b/gi, 'records are missing'], [/\bnext evidence priorities\b/gi, 'next records to add'], [/\bNext evidence to resolve\b/g, 'Next records to sort out'],
  [/\b(cash|insurance|document|saved|supporting|selected|new) evidence\b/gi, '$1 records'], [/\bfor its period and evidence\b/gi, 'for its dates and records'], [/\bReview the evidence before acting\b/g, 'Check the records before acting'], [/\blocation’s evidence\b/gi, 'location’s records'], [/\bevidence coverage\b/gi, 'which records are in']];
const words = (text) => /snapshot|evidence/i.test(text) ? SAY.reduce((t, [find, put]) => t.replace(find, put), text).replace(/^(\s*)records/, (w, gap) => /^\s*[A-Z]/.test(text) ? gap + 'Records' : w) : text;
// Email, to-dos and saved files show other people's words, which stay as written.
const THEIRS = '.fdk,#page-email,[data-file],.sx-doc-group';
function fix(node) {
  const p = node.parentElement;if (!p || !p.closest(scope) || p.closest(skip)) return;
  const now = node.nodeValue, next = plain(p.closest(THEIRS) ? now : words(now));if (next !== now) node.nodeValue = next;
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
(typeof window !== 'undefined' ? window : globalThis).FranPlain = { plain, words };
})();
