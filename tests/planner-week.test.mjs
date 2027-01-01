// One whole week, planned only from the first panel. Its own file, because the made-up stores remember what was approved. No network.
import test from 'node:test';import assert from 'node:assert/strict';
import {browser, text, tick, WEEK} from './planner-browser.mjs';
const settle = async () => {for (let i = 0; i < 6; i++) await tick();};
/** Presses whatever the first panel offers first, like a person in a hurry, and counts the presses. */
const panel = b => /<section class="sr-first"[\s\S]*?<\/section>/.exec(b.html())?.[0] || '';
const firstButton = b => {const tag = /<button[^>]*>/.exec(panel(b).split('sr-actions')[1])?.[0], data = {};for (const [, k, v] of tag.matchAll(/data-([a-z-]+)(?:="([^"]*)")?/g)) data[k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = v ?? '';return data;};
test('the first thing on the plan and on last week is one question with its buttons', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan');
  for (const tab of ['plan', '1']) {b.click({srGoto: tab});const at = b.html().indexOf('class="sr-first"');assert.ok(at > 0 && at < b.html().indexOf('<table'), tab);assert.match(text(panel(b)), /Start here .*closed Friday, Mar 12\? .*All open All closed Answer store by store/);}
});
test('a whole week is planned from the first panel in a handful of presses, and nothing is sent', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan');let presses = 0;
  while (!/Get the messages/.test(panel(b)) && presses < 20) {const d = firstButton(b);assert.ok(Object.keys(d).length, text(panel(b)));b.click(d);await settle();await settle();presses++;}
  assert.match(text(panel(b)), /Done/);assert.ok(presses <= 6, presses + ' presses');
  const approved = new Set(b.sent.filter(x => x.action === 'confirm').map(x => x.wallet_id ?? x.id));assert.equal(approved.size, 8);
  assert.deepEqual([...new Set(b.calls)].filter(x => /send|mail|notify/.test(x)), []);
});
