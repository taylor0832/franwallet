// The weekly plan and the Sunday review are drawn from the same drafts, and only people the server lists ever see either. The real page code on made-up stores, with a stand-in for the browser; no network.
import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';
import {browser, read, text, tick, WEEK} from './planner-browser.mjs';
const UNKNOWN = /^(Not known yet)$/, same = v => UNKNOWN.test(v) ? null : v;
/** Store name to hours, sales and labor as printed in the table on screen. */
const table = (html, cols) => Object.fromEntries([...html.matchAll(/<tr[^>]*><th scope="row">(.*?)<\/th>(.*?)<\/tr>/g)].map(([, name, rest]) => {const td = [...rest.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(x => /value="([^"]+)"/.exec(x[1])?.[1].replace(/^/, '$') ?? text(x[1]));return [text(name), cols.map(i => td[i])];}));
const cards = html => Object.fromEntries([...html.matchAll(/<h4 id="[^"]+">(.*?)<\/h4>(?:<p><b>(.*?) hours<\/b>)?/g)].map(([, name, h]) => [text(name), h ?? null]));

test('the weekly plan and every step of the review print the same hours, sales and labor for every store', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan');
  const compare = () => {
    b.click({srGoto: 'plan'});const plan = table(b.html(), [0, 1, 4]);b.click({srGoto: '2'});const sales = table(b.html(), [0, 3, 4]);b.click({srGoto: '3'});const hours = cards(b.html());
    assert.equal(Object.keys(plan).length, 10);
    for (const [name, [money, h, percent]] of Object.entries(plan)) {if (name.startsWith('All ')) {assert.deepEqual(sales[name].map(same), [money, h, percent].map(same));continue;}if (hours[name] !== null) assert.equal(hours[name], h, name);if (sales[name]) assert.deepEqual(sales[name].map(same), [money, h, percent].map(same), name);else assert.equal(money, 'Not known yet');}
    return plan;
  };
  const before = compare();
  // Answering the shared question, picking an option and typing sales move both.
  b.click({srDay: '2027-03-12', pick: 'open'});await tick();await tick();const after = compare();assert.deepEqual(after['Maple Street, UT'], before['Maple Street, UT']);assert.ok(Object.values(after).filter(v => UNKNOWN.test(v[1])).length <= 1);
  b.box.FranSundayReview.open(WEEK, '3');await tick();const again = compare();assert.deepEqual(again, after);
});
test('a store drafted well under the hours it works is never in a group approval, and says both choices with their labor percent', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, '3');const html = b.html(), judge = html.split('sr-group judgment')[1].split('sr-group ')[0];
  assert.match(text(judge), /Hazel Court, UT/);assert.match(text(judge), /less than the store has been working: \d+, \d+ and \d+ hours in its last three full weeks\./);
  assert.match(text(judge), /Go to the goal 116 hours, labor near [\d.]+%, meets the 25% goal Keep recent hours 146 hours, labor near [\d.]+% Keep it as published 108 hours/);assert.doesNotMatch(judge, /data-sr-group|data-sr-approve="hazel"|Hazel[^]*Suggested/);
  const saves = () => b.calls.filter(c => c === 'draft').length;b.click({srGroup: 'judgment'});await tick();assert.equal(saves(), 0);
});
test('a review link holds its own page while the check is slow, then opens the review for a listed login', async () => {
  let yes;const b = browser(a => a === 'sunday_access' ? undefined : undefined), api = b.box.FranLaborAgent.api;
  b.box.FranLaborAgent.api = (a, x) => a === 'sunday_access' ? new Promise(r => {yes = () => r({on: true});}) : api(a, x);
  const opening = b.box.FranSundayReview.openLink(WEEK, () => {});await tick();assert.deepEqual(b.shown, ['sunday-review']);assert.match(text(b.html()), /Opening the labor plan/);
  yes();await opening;assert.ok(b.shown.every(t => t === 'sunday-review'));assert.match(b.html(), /sr-step-1/);
});
test('the email link always goes to the review page, and the section around it never takes over', () => {
  assert.match(read('fran-labor-agent.js'), /params\.get\("review"\) === "1"\) await review\(\)\.openLink\(week, leave\)/);
  const line = read('fran-design.js').match(/const linked=([^;]+);/)[1], linked = (search, active) => !!vm.runInNewContext(line, {url: new URL('https://x.test/wallet?' + search), document: {querySelector: q => q.split(',').some(x => x.trim() === active) ? {} : null}});
  assert.deepEqual([linked('view=payroll&labor=1&review=1', null), linked('view=payroll&labor=1', '#page-sunday-review.active'), linked('view=payroll&labor=1', null), linked('view=payroll', '#page-sunday-review.active')], [true, true, false, false]);
});
