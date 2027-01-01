// What the planner says before anything is approved: reasons, phone cards and refusals. Made-up stores; no network.
import test from 'node:test';import assert from 'node:assert/strict';
import {browser, text, tick, WEEK} from './planner-browser.mjs';
const settle = async () => {for (let i = 0; i < 6; i++) await tick();};
/** Presses whatever the first panel offers first, like a person in a hurry, and counts the presses. */
const panel = b => /<section class="sr-first"[\s\S]*?<\/section>/.exec(b.html())?.[0] || '';
const firstButton = b => {const tag = /<button[^>]*>/.exec(panel(b).split('sr-actions')[1])?.[0], data = {};for (const [, k, v] of tag.matchAll(/data-([a-z-]+)(?:="([^"]*)")?/g)) data[k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v ?? '';return data;};
test('when approvals are refused the page says why in plain words and keeps the choices', async () => {
  const b = browser(a => a === 'draft' ? new Error('Location Pro is required.') : undefined);await b.box.FranSundayReview.open(WEEK, 'plan');b.click({srDay: '2027-03-12', pick: 'open'});await settle();
  b.click({srStore: 'oak'});b.click(firstButton(b));await settle();
  assert.match(text(b.html()), /Location Pro has ended there, so approvals cannot be saved\. Your choices stay on this page\./);assert.doesNotMatch(b.html(), /Location Pro is required/);assert.ok(panel(b).includes('sr-actions'));
});
test('every store in the list gives its own reason, in a sentence', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan');b.click({srDay: '2027-03-12', pick: 'open'});await settle();b.click({srGoto: 'plan'});
  const why = [...b.html().matchAll(/<td class="sr-status"><b>(.*?)<\/b>(.*?)<\/td>/g)].map(x => text(x[1] + ' ' + x[2]));assert.equal(why.length, 9);
  for (const w of why) assert.match(w, /\.$/, w);assert.ok(why.filter(w => /\d/.test(w)).length >= 7, why.join('\n'));
});
test('phone cards name every figure, including sales and timesheets', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, '1');const row = /<tr><th scope="row">[\s\S]*?<\/tr>/.exec(b.html())[0];
  for (const label of ['Sales', 'Worked', 'Scheduled', 'Difference', 'Labor', 'Timesheets to approve']) assert.ok(row.includes('data-label="' + label + '"'), label);
});
test('no screen leaves “the guide” unexplained: it names what the hours are measured against', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan');
  for (const tab of ['plan', '1', '2', '3', '4', 'about']) {b.click({srGoto: tab});await settle();assert.doesNotMatch(text(b.html()), /\bguide\b/i, tab);}
});
