// When stores could not be read, the all-stores pages must say so. They must never read as "nothing due" or
// "not connected", which are claims about stores that were in fact never read. Sample data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const code = readFileSync(new URL('../fran-portfolio.js', import.meta.url), 'utf8');
const cut = (from, to) => { const i = code.indexOf(from), j = code.indexOf(to, i); assert.ok(i >= 0 && j > i, 'found ' + from); return code.slice(i, j); };
const lostSrc = code.match(/\blost=rows=>[^,\n]+/)?.[0];
assert.ok(lostSrc, 'found the count of unread stores');
// The two real functions, run with small stand-ins for the helpers around them.
const build = new Function('view', `
  const loading=false,cache=[];const E=s=>String(s??''),live=rows=>rows.filter(r=>!r.error&&r.summary),${lostSrc};
  const plural=(n,w)=>n+' '+w+(n===1?'':'s'),today=()=>'2030-01-15',day=s=>String(s).slice(0,10),isDay=s=>/^\\d{4}-\\d{2}-\\d{2}/.test(String(s||''));
  const stamp=()=>'Jan 14',bankName=()=>'Sample Bank',mEnd=k=>k+'-28',short=w=>w.name,arrow='',P={format:d=>d},issue=()=>null;
  ${cut('function pills(', 'function tabs(')}
  ${cut('function radar(', 'const controls=')}
  return {pills,radar};`);
const W = (n) => ({ id: 'w' + n, name: 'Sample Store ' + n });
const ok = (n, summary = {}) => ({ wallet: W(n), summary });
const failed = (n) => ({ wallet: W(n), error: true });
const loading = (n) => ({ wallet: W(n), error: true, pending: true });
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const KINDS = ['bank', 'books', 'payroll', 'sched', 'bill'];

test('no store could be read: the radar says so and never says nothing is due', () => {
  const out = text(build('dashboard').radar([failed(1), failed(2), failed(3)]));
  assert.match(out, /We couldn’t read your stores just now, so nothing here has been checked\. Use Refresh to try again\./);
  assert.ok(!/Nothing due|are current/.test(out), out);
});
test('no store could be read: every source says it couldn’t be read, none says not connected', () => {
  const html = build('dashboard').pills([failed(1), failed(2)], KINDS), out = text(html);
  assert.equal((out.match(/couldn’t be read just now/g) || []).length, KINDS.length);
  assert.ok(!/not connected/.test(out), out);
  assert.ok(!html.includes('pfx-pill off'), 'not drawn as an unconnected source');
});
test('some stores could not be read: the radar covers only the ones read, and says how many were missed', () => {
  const out = text(build('dashboard').radar([ok(1), ok(2), failed(3)]));
  assert.match(out, /Nothing due\./);
  assert.match(out, /1 store couldn’t be read just now, so this only covers the 2 stores we could read\./);
});
test('some stores could not be read: a source missing at the stores read says which stores that covers', () => {
  const out = text(build('dashboard').pills([ok(1), ok(2), failed(3)], ['bill']));
  assert.match(out, /BILL card spend not connected at the 2 stores we could read · 1 couldn’t be read/);
});
test('some stores could not be read: a connected source still shows its count, with the unread ones named', () => {
  const out = text(build('dashboard').pills([ok(1, { bankDate: '2030-01-14' }), failed(2)], ['bank']));
  assert.match(out, /1 of 2 stores · synced Jan 14 · 1 couldn’t be read/);
});
test('a renewal found at a store that was read still shows, with a note that the list may be short', () => {
  const out = text(build('dashboard').radar([ok(1, { insurance: [{ expiration: '2030-02-01', coverage_type: 'Sample policy' }] }), failed(2)]));
  assert.match(out, /Renews · Sample policy/);
  assert.match(out, /1 store couldn’t be read just now, so this list may be missing something\./);
});
test('every store read: the wording is unchanged', () => {
  const b = build('dashboard'), rows = [ok(1), ok(2)];
  assert.match(text(b.radar(rows)), /^On your radar Nothing due\. Bank feeds, books and payroll are current, and no policy renews in the next six months\.$/);
  assert.match(text(b.pills(rows, ['bill'])), /^\+ BILL card spend not connected$/);
});
test('stores still loading are not reported as unreadable', () => {
  const b = build('dashboard'), rows = [loading(1), loading(2)];
  assert.ok(!/couldn’t/.test(text(b.radar(rows)) + text(b.pills(rows, KINDS))));
});
test('the cash figure on the dashboard and on Finance says the stores couldn’t be read, with a way to try again', () => {
  assert.match(code, /n&&lost\(rows\)===n\?'Your stores couldn’t be read just now\. Use Refresh to try again\.':'Connect a bank account/);
  assert.match(code, /n&&lost\(rows\)===n\?\{figure:'Couldn’t be read',[^}]*button:'Try again',attr:'data-portfolio-refresh'\}/);
});
