// What the planner says before anything is approved: reasons, phone cards and refusals. Made-up stores; no network.
import test from 'node:test';import assert from 'node:assert/strict';
import {browser, text, tick, WEEK} from './planner-browser.mjs';import {sundayReview} from '../scripts/sunday-review-fixture.mjs';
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
/** The made-up stores that ask for a choice, with the plan core that drafts them. */
const asking = () => {const b = browser(), C = b.box.FranSundayReviewCore, r = sundayReview({action: 'sunday_review', week_start: WEEK});return {C, of: name => r.stores.find(s => s.name.startsWith(name))};};
test('every choice has its own key, and picking one plans exactly the hours on its button', () => {
  const {C, of} = asking();
  for (const name of ['Maple', 'Cedar', 'Birch', 'Elm', 'Hazel']) {
    const s = of(name), d = C.draftOf(s, {});assert.equal(new Set(d.options.map(o => o.key)).size, d.options.length, name);
    for (const o of d.options) {const p = C.draftOf(s, {option: o.key});assert.equal(p.hours, o.hours, name + ': ' + o.label);assert.equal(p.percent, o.closed ? p.percent : o.percent);assert.equal(String(p.days), String(o.days));assert.equal(p.picked.label, o.label);assert.equal(p.budget, Math.max(s.this_week.minimum_hours, o.hours));}
  }
});
test('the first panel says which choice reaches the goal, or that none does and why', () => {
  const {C, of} = asking(), birch = of('Birch'), elm = of('Elm');
  assert.equal(C.advice(birch, C.draftOf(birch, {})), 'No choice reaches the 25% goal, because minimum crew costs more than these sales pay for.');
  assert.equal(C.advice(elm, C.draftOf(elm, {})), 'Moving hours comes first because it keeps the total already published. Reaching the 25% goal takes 18 more hours off the schedule.');
  const notes = s => {const d = C.draftOf(s, {});return d.options.map(o => C.optionNote(s, d, o));};
  assert.deepEqual([...notes(elm)], ['', 'meets the 25% goal', '']);assert.deepEqual([...notes(birch)], ['Saturday gets 15', '', 'Saturday gets 11']);
});

test('the hours step has one main button for its groups, and messages lead back to the hours until one is ready', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan');
  b.click({srGoto: '3'});await settle();
  assert.equal((b.html().match(/class="btn btn-primary" data-sr-(group|goto="2")/g) || []).length, 1);
  b.click({srGoto: '4'});await settle();assert.doesNotMatch(b.html(), /data-sr-copy/);assert.match(text(b.html()), /Approve hours first/);
});
