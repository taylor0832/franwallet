import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const code = read('fran-portfolio.js'), css = read('fran-portfolio.css'), page = read('wallet.html');
const finance = code.slice(code.indexOf('function finance('), code.indexOf('function accounting('));

test('all-stores Finance only offers to connect a bank when a store has none', () => {
  assert.match(finance, /has no bank connected, so its cash is not in this total/);
  assert.match(finance, /button:need\?need\[1\]:cash\.count\?'See every account':'Connect an account'/);
  assert.ok(!finance.includes('pfx-primary" data-portfolio-connect'), 'no standing Connect an account button');
  assert.match(code, /live\(rows\)\.some\(x=>!\(x\.summary\.accounts\|\|\[\]\)\.some\(isDeposit\)\)\?\[\['plus','Connect an account'/, 'quick action only when a bank is missing');
});
test('all-stores Finance and Payroll open on one figure, what needs attention and one button', () => {
  assert.match(finance, /return first\(\{label:'Cash in bank/);
  assert.match(code, /if\(view==='payroll'\)return payrollFirst\(rows\)\+head\('Payroll by period'/);
  assert.ok(!code.includes('payrollCards'), 'the period cards are the only totals under the first card');
  assert.ok(!code.includes('Books open'), 'Payroll never headlines "Books open"');
  assert.ok(!code.includes('How labor is tracking'));
  // A store's own pages clear .fsf-card when the wallet is not one store, so this card keeps its own class.
  assert.ok(!/class="fsf-card/.test(code));
});
test('Payroll shows labor % when most stores have closed books, and says which are left out', () => {
  assert.match(code, /x\.v\.count\*2>=eligible/);
  assert.match(code, /Not counted yet, because/);
});
test('large figures stay on one line', () => {
  assert.match(css, /#portfolio-home \.pfx-hero-num,#portfolio-home \.pfx-strip dd,#portfolio-home \.pfx-card>strong\{white-space:nowrap/);
  assert.match(css, /#portfolio-home \.pfx-strip dd\{font-size:clamp\(/);
});
test('nothing is folded and no client is named in the all-stores view', () => {
  assert.ok(!/<details class="(pfx-how|pf-more|portfolio-parent"|portfolio-labor-crew-strip)/.test(code));
  assert.ok(!code.includes('B&B is separate') && !code.includes('B&B and parent'));
});
test('the page loads the new all-stores script and styles', () => {
  const v = (f) => page.match(new RegExp(f.replace('.', '\\.') + '\\?v=([\\w-]+)'))?.[1];
  assert.equal(v('fran-portfolio.js'), '20270105-polish-1');
  assert.equal(v('fran-portfolio.css'), '20270105-polish-1');
});
test('the parent companies table fits its column, and Payroll store cards stay short on a phone', () => {
  assert.match(css, /#portfolio-home section\.portfolio-parent \.portfolio-table table\{min-width:0\}/);
  assert.match(css, /#portfolio-home \.pfx-tight \.portfolio-table tbody tr\{display:grid/);
  assert.match(code, /<div class="pfx-tight pfx-tight4">'\+\(\['day','week'\]\.includes\(current\(\)\.mode\)\?payrollTable\(rows\):payrollStores\(rows\)\)/);
});
test('a goal saved at one store is never applied to the rest', () => {
  assert.match(code, /stores\.every\(w=>gs\.some\(g=>g\.wallet_id===w\.id\)\)/);
  assert.match(code, /stores '\+\(withGoal===1\?'has':'have'\)\+' a labor goal saved\./);
});
test('paid hours are not compared with scheduled hours as if they covered the same days', () => {
  assert.ok(!code.includes("'% vs '+N(Math.round(sched))"));
  assert.match(code, /salaried staff and paid time off included/);
  assert.match(code, /Gusto regular, overtime and paid time off hours/);
});
test('loans saved on a parent company or a closed store are accounted for under the store table', () => {
  assert.match(code, /is saved on a parent company or a closed store, so it is not in a row above/);
  assert.ok(!code.includes("plural(parents.length,'company')"), 'no "companys"');
});
test('a store with no saved goal takes its goal from the Sunday plan, and says so', () => {
  assert.match(code, /action:'portfolio',week_start:/);
  assert.match(code, /\(planGoals\|\|\[\]\)\.filter\(g=>!have\.has\(g\.wallet_id\)\)/, 'a saved goal wins over the plan goal');
  assert.match(code, /g\.plan\?'Sunday plan':'Owner-entered'/);
  assert.ok(!code.includes("goals=laborMeta?.goals||[]"), 'every goal read goes through goalList');
});
test('a store with no QuickBooks says so, never a dash or a zero', () => {
  assert.match(code, /td\('Not connected','QuickBooks is not connected'\)/);
  assert.match(code, /Not counted, because QuickBooks is not connected: /);
  assert.match(code, /nb\?'QuickBooks is not connected':'No closed month with labor'/);
});
test('card spend says it is BILL only, and a closed store reads Closed in Settings', () => {
  assert.match(code, /BILL cards only: purchases minus refunds\. Cards you used before BILL are not in these figures\./);
  assert.match(code, /'Card spend · BILL only','BILL feed'/);
  const health = read('fran-health.js');
  assert.match(health, /s\.source==='spend'\|\|s\.closed\?s\.summary:/);
  assert.match(health, /s\.closed\?'<span class="fh-health-tag">Closed<\/span>':tag\(s\.status\)/);
});
test('on a phone a tag stays inside its quarter-width cell', () => {
  assert.match(css, /#portfolio-home \.pfx-tight4 \.portfolio-table tbody td\[data-label\] \.pf-chip\{display:inline-block;max-width:100%/);
});
