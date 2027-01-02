// What the first days of a week say about the rest of it. Made-up stores; no network.
import test from 'node:test';import assert from 'node:assert/strict';
import {browser, text, tick, WEEK} from './planner-browser.mjs';import {sundayReview} from '../scripts/sunday-review-fixture.mjs';
const C = browser().box.FranSundayReviewCore, sum = l => l.reduce((a, b) => a + b, 0);
/** The made-up week with each store's first days sold at a share of its plan. */
const week = (share, days = 1, change = () => {}) => {const r = sundayReview({action: 'sunday_review', week_start: WEEK});for (const s of r.stores) if (s.this_week.sales) s.this_week.sales_so_far = s.this_week.sales.by_day.map((v, i) => (i < days ? v * share : null));change(r);return r;};
test('nothing is said before a day is finished, for a handful of stores, or once the week is nearly over', () => {
  assert.equal(C.midweek(week(.8, 0).stores), null);assert.equal(C.midweek(week(.8).stores.slice(0, 4)), null);assert.equal(C.midweek(week(.8, 5).stores), null);
  assert.equal(C.midweek(sundayReview({action: 'sunday_review', week_start: WEEK}).stores), null, 'a server that does not send the days yet');
});
test('the rest of the week follows the pace of all stores, and finished days stay as they were', () => {
  const r = week(.8), m = C.midweek(r.stores);assert.equal(m.days, 'Monday');assert.equal(m.from, 'Wednesday');assert.equal(m.stores, 8);assert.ok(Math.abs(m.pace - .8) < 1e-9);assert.ok(m.off);assert.deepEqual([...m.left_out], ['Aspen Grove, UT']);
  for (const x of m.rows) assert.ok(Math.abs(x.sales - sum(x.s.this_week.sales.by_day) * .8) < .01, x.s.name);
});
test('one store on its own does not move the others much, and a missing day is never read as zero', () => {
  const r = week(1, 1, v => {v.stores[0].this_week.sales_so_far[0] = null;}), m = C.midweek(r.stores);assert.equal(m.stores, 7);assert.ok(m.left_out.includes('Maple Street, UT'));assert.ok(!m.off);
});
test('a cut never takes the remaining days under minimum crew, and small changes are left alone', () => {
  for (const share of [.3, .6, .8, 1.3]) for (const x of C.midweek(week(share).stores).rows) {
    assert.ok(x.move === 0 || Math.abs(x.move) >= 4, x.s.name);const w = x.s.this_week, d = C.draftOf({...x.s, status: 'draft'}, {}), rest = sum(d.days.slice(2)), open = w.days.filter(v => v.open).length;
    if (x.move < 0) assert.ok(rest + x.move >= w.minimum_hours / open * w.days.slice(2).filter(v => v.open).length - .51, x.s.name + ' at ' + share);
  }
});
test('the page shows it as a suggestion and saves nothing', async () => {
  const approved = v => v.stores.forEach(s => {if (s.status === 'missing') return;const d = C.draftOf({...s, status: 'draft'}, {});Object.assign(s, {status: 'approved', approved: {hours: d.hours, sales: d.sales.used, days: d.days}});}), open = async (share, change) => {const b = browser(a => a === 'sunday_review' ? week(share, 1, change) : undefined);await b.box.FranSundayReview.open(WEEK, 'plan');return b;};
  const b = await open(.7, approved), page = text(b.html());
  assert.match(page, /Suggestion, nothing has changed Monday ran 30% under the plan/);assert.match(page, /fewer hours from Wednesday/);assert.ok(b.calls.every(c => !['draft', 'confirm', 'sunday_answer'].includes(c)), b.calls.join());
  b.click({srStore: 'cedar'});await tick();assert.match(text(b.html()), /this store sells about \$[\d,]+\. That means about \d+ fewer hours/);
  assert.doesNotMatch(text((await open(.95, approved)).html()), /nothing has changed/);assert.doesNotMatch(text((await open(.7)).html()), /nothing has changed/, 'a week still being planned asks its own questions first');
});
