// Every way into labor planning opens one set of screens, filled in, for the store it was opened from. The real page code on made-up stores; no network.
import test from 'node:test';import assert from 'node:assert/strict';import {existsSync, readdirSync} from 'node:fs';
import {browser, read, text, tick, WEEK} from './planner-browser.mjs';
import {sundayReview} from '../scripts/sunday-review-fixture.mjs';
const MAPLE = '00000000-0000-4000-8000-0000000000a1', wallets = [{id: MAPLE, name: 'Maple Street, UT', wallet_type: 'location'}, {id: 'oak', name: 'Oak Avenue, UT', wallet_type: 'location'}, {id: 'pine', name: 'Pine Corner, UT', wallet_type: 'location'}, {id: 'new', name: 'New Store, UT', wallet_type: 'location'}, {id: 'llc', name: 'Sample LLC', wallet_type: 'holding'}];
const settle = async () => {for (let i = 0; i < 6; i++) await tick();}, h1 = b => text(/<h1[^>]*>(.*?)<\/h1>/.exec(b.html())?.[1] || '');
/** Figure name to value on one store's plan. */
const figures = html => Object.fromEntries([...html.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map(([, k, v]) => [text(k), text(v)]));
const RAW = /Withheld|—|\d{4}-\d\d-\d\d|undefined|null|NaN|_[a-z]+\b(?=[^"<]*<)/, seen = html => html.replace(/<[^>]+>/g, ' ');

test('a planning button on one store’s page opens that store, and on the all-stores view opens the list', async () => {
  const one = browser(undefined, {agent: true, wallets, wallet: MAPLE});one.press('data-la-open');await settle();
  assert.equal(one.shown.at(-1), 'sunday-review');assert.match(h1(one), /^Maple Street, UT/);assert.doesNotMatch(text(one.html()), /Oak Avenue/);
  const all = browser(undefined, {agent: true, wallets});all.press('data-la-open');await settle();
  assert.match(h1(all), /^Labor plan/);assert.match(text(all.html()), /Maple Street, UT.*Oak Avenue, UT/);
  const group = browser(undefined, {agent: true, wallets, wallet: 'llc'});group.press('data-la-open');await settle();assert.match(h1(group), /^Labor plan/);
});
test('a link that names a store and a week opens both', async () => {
  const b = browser(undefined, {agent: true, wallets, search: '?labor=1&wallet=oak&week=' + WEEK});await settle();await settle();
  assert.equal(h1(b), 'Oak Avenue, UT, Mar 8–13');
});
test('one store opens as finished work: five figures, seven days, and one next step', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan', 'oak');const f = figures(b.html());
  assert.deepEqual(Object.keys(f), ['Expected sales', 'Recommended hours', 'Published hours', 'Labor cost', 'Labor']);
  for (const [k, v] of Object.entries(f)) assert.match(v, /\d/, k);assert.match(f['Labor cost'], /^\$/);assert.match(f.Labor, /%$/);
  assert.equal(b.html().match(/btn-primary/g).length, 1);assert.match(b.html(), /class="sr-days"/);
});
test('the list shows sales, recommended and published hours, labor cost and labor percent for every store', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan');
  assert.deepEqual([...b.html().matchAll(/<th scope="col">(.*?)<\/th>/g)].map(x => x[1]), ['Store', 'Expected sales', 'Recommended', 'Published', 'Labor cost', 'Labor', 'Status']);
  assert.equal(b.html().match(/btn-primary/g).length, 1);b.click({srStore: 'oak'});assert.match(h1(b), /^Oak Avenue/);b.click({srStore: ''});assert.match(h1(b), /^Labor plan/);
});
test('the review opened from one store covers only that store', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan', MAPLE);
  for (const tab of ['1', '2', '3', '4']) {b.click({srGoto: tab});assert.match(text(b.html()), /Maple Street|Sam/, tab);assert.doesNotMatch(text(b.html()), /Oak Avenue|Fern Hill|Birch Hollow/, tab);}
  b.click({srGoto: '2'});assert.match(text(b.html()), /Is Maple Street, UT closed Friday, Mar 12\?/);
  // Its manager also runs another store, so the message waits for that one too.
  b.click({srDay: '2027-03-12', pick: 'open'});await settle();b.click({srGoto: '3'});b.click({srGroup: 'trim'});b.click({srGroup: 'add'});await settle();
  assert.deepEqual([...new Set(b.sent.filter(x => ['sunday_answer', 'draft', 'confirm'].includes(x.action)).map(x => x.wallet_id))], [MAPLE]);
});
test('no screen shows a bare dash, a raw date, a field name or internal wording', async () => {
  for (const store of ['', MAPLE, 'aspen', 'fern', 'birch']) for (const week of [WEEK, '2027-04-05', '2026-12-14']) {const b = browser();await b.box.FranSundayReview.open(week, 'plan', store);
    for (const tab of ['plan', 'month', '1', '2', '3', '4', 'setup', 'about']) {b.click({srGoto: tab});await settle();assert.doesNotMatch(seen(b.html()), RAW, [store, week, tab].join(' '));}}
});
test('a store waiting on an open-or-closed answer is still filled in, and says what the figures assume', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan', 'cedar');const f = figures(b.html());for (const [k, v] of Object.entries(f)) assert.match(v, /\d/, k);assert.match(b.html(), /class="sr-days"/);
  assert.match(text(b.html()), /These figures assume the store is open Friday\./);assert.match(b.html(), /class="sr-first"/);assert.match(text(b.html()), /closed Friday/);
  b.click({srStore: ''});assert.doesNotMatch(text(b.html().split('sr-total')[1]), /Not known|answer/);assert.match(text(b.html()), /Figures assume stores with an unanswered day are open\./);
  // Answering "open" keeps the figures that were shown.
  b.click({srStore: 'cedar'});b.click({srDay: '2027-03-12', pick: 'open'});await settle();b.click({srGoto: 'plan'});assert.deepEqual(figures(b.html()), f);
});
test('a figure that cannot be worked out says why in plain words, with something to do', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan', 'aspen');
  assert.match(text(b.html()), /Franwallet needs three full weeks of saved sales to plan this store\. Sales load every morning, so check back tomorrow\./);
  const far = browser((a, x) => {if (a !== 'sunday_review') return;const r = sundayReview({action: a, ...x});for (const s of r.stores) if (s.wallet_id === 'oak') Object.assign(s, {status: 'missing', missing: ['The When I Work schedule for this week has not been read.']}).this_week.published_hours = null;return r;});
  await far.box.FranSundayReview.open(WEEK, 'plan', 'oak');const f = figures(far.html());
  assert.match(f['Expected sales'], /^\$/);assert.match(f['Recommended hours'], /^\d/);assert.match(f['Labor cost'], /^\$/);assert.equal(f['Published hours'], 'Not read yet');assert.match(text(far.html()), /schedule is read about four weeks ahead/);
});
test('a week too far ahead says when it fills in, not to come back tomorrow', async () => {
  const far = browser((a, x) => {if (a !== 'sunday_review') return;const r = sundayReview({action: a, ...x});for (const s of r.stores) Object.assign(s, {status: 'missing', missing: ['There are not yet three full weeks of saved sales in the last eight.', 'The When I Work schedule for this week has not been read.']});return r;});
  await far.box.FranSundayReview.open(WEEK, 'plan', 'oak');assert.match(text(far.html()), /This week is too far ahead to plan\. It fills in by itself about three weeks before it starts\./);assert.doesNotMatch(text(far.html()), /tomorrow/);
});
test('a closed store, and one with no labor settings, say so instead of opening someone else’s plan', async () => {
  const shut = browser(undefined, {wallets});await shut.box.FranSundayReview.open(WEEK, 'plan', 'pine');assert.match(text(shut.html()), /Pine Corner, UT is closed, so there is no week to plan\..*See all stores/);
  const fresh = browser(undefined, {wallets});await fresh.box.FranSundayReview.open(WEEK, 'plan', 'new');assert.match(text(fresh.html()), /New Store, UT has no labor goal saved yet\./);
});
test('a login the server does not list gets a plain page, never the old planner', async () => {
  for (const no of [{on: false}, {}, {on: 'true'}]) {
    const b = browser(a => a === 'sunday_access' ? no : undefined, {agent: true, wallets});b.press('data-la-open');await settle();b.press('data-la-open');await settle();
    assert.deepEqual([...new Set(b.calls)], ['sunday_access']);assert.deepEqual([...new Set(b.shown)], ['sunday-review']);
    assert.match(text(b.html()), /^Labor planning isn’t turned on for this login yet\. You’re signed in as ada@example\.test\..* Back to Payroll$/);
  }
});
test('the email link offers another login when this one is not listed', async () => {
  const b = browser(a => a === 'sunday_access' ? {on: false} : undefined);let left = 0;await b.box.FranSundayReview.openLink(WEEK, () => {left++;});
  assert.match(text(b.html()), /Use another login$/);b.moved();assert.match(b.html(), /turned on/);b.click({srLeave: ''});assert.equal(left, 1);b.be(':all');b.moved();assert.equal(b.html(), '');
});
test('a failed check is tried again by itself, then offers Try again, and never counts as a no', async () => {
  let down = 1;const b = browser(a => {if (a === 'sunday_access' && down-- > 0) return Error('Failed to fetch');}, {agent: true, wallets, wallet: 'oak'});
  b.press('data-la-open');await tick(1100);await settle();assert.match(h1(b), /^Oak Avenue/);
  const dead = browser(a => a === 'sunday_access' && down !== 'up' ? Error('Failed to fetch') : undefined, {agent: true, wallets, wallet: 'oak'});
  dead.press('data-la-open');await tick(1100);await settle();assert.match(text(dead.html()), /^The labor plan could not be opened\. .* Try again$/);assert.doesNotMatch(dead.html(), /turned on/);
  down = 'up';dead.click({srRetry: ''});await settle();assert.match(h1(dead), /^Oak Avenue/);
});
test('a month adds up its weeks, with what happened in the finished ones', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan');b.click({srGoto: 'month'});await settle();
  assert.equal(h1(b), 'Labor plan, March 2027');assert.deepEqual([...b.html().matchAll(/data-sr-weekof="([^"]+)"/g)].map(x => x[1]), ['2027-03-01', '2027-03-08', '2027-03-15', '2027-03-22', '2027-03-29']);
  b.click({srWeekof: '2027-03-15'});await settle();assert.match(h1(b), /^Labor plan, Mar 15–20/);
  const old = browser();await old.box.FranSundayReview.open('2026-12-14', 'month');await settle();assert.match(text(old.html()), /Dec 7–12 .*Finished/);
});
test('a finished week shows what happened, not a plan', async () => {
  const b = browser();await b.box.FranSundayReview.open('2026-12-14', 'plan', 'oak');assert.deepEqual(Object.keys(figures(b.html())), ['Sales', 'Hours worked', 'Scheduled hours', 'Labor cost', 'Labor']);assert.match(text(b.html()), /Plan the coming week/);
});
test('an owner can change a store’s goal and costs, and only the changed figures move', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan', 'oak');b.click({srGoto: 'setup'});await settle();assert.match(b.html(), /name="target_labor_percent"[^>]*value="25"/);
  const el = {};for (const [k, v] of Object.entries({target_labor_percent: '24', minimum_hours: '85', weekly_salaried_cost: '60', weekly_shared_leadership_cost: '', salaried_schedule_hours: '0'})) el[k] = {value: v};
  b.submit({srGoals: 'oak'}, el);await settle();const {config, revision} = b.sent.find(x => x.action === 'save_config');
  assert.equal(revision, 3);assert.deepEqual([config.target_labor_percent, config.minimum_hours, config.weekly_shared_leadership_cost, config.baseline_sales, config.blended_hourly_cost], [24, 85, null, 10000, 16]);
  const team = browser((a, x) => a === 'sunday_review' ? {...sundayReview({action: a, ...x}), owner_of: []} : undefined);await team.box.FranSundayReview.open(WEEK, 'plan', 'oak');assert.doesNotMatch(team.html(), /srGoto="setup"|data-sr-goto="setup"/);
});
test('the old planner is gone, with no folded section, dropdown, account name or demo left behind', () => {
  for (const f of ['fran-labor-agent-core.js', 'fran-labor-agent.css', 'fran-labor-guide.js', 'fran-labor-guide.css']) assert.equal(existsSync(new URL('../' + f, import.meta.url)), false, f);
  const files = readdirSync(new URL('..', import.meta.url)).filter(f => /\.(js|html|css)$/.test(f));
  for (const f of files) assert.doesNotMatch(read(f), /page-labor-agent|Existing labor inputs|Open existing planner|Existing saved plans|fran-labor-agent-(core|demo)|fran-labor-guide|FRAN_LABOR_DEMO|Open Labor Agent|data-la-readiness/, f);
  for (const f of ['fran-labor-agent.js', 'fran-sunday-review.js', 'fran-sunday-review-core.js', 'fran-sunday-review.css']) assert.doesNotMatch(read(f), /<details|<summary|<select|@coverpanda|@bbfranchise/, f);
});
