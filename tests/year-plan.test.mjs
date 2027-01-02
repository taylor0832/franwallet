// The Plan page: goals by store, decisions with an owner and a date, saved versions, older plan files. Made-up stores; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), src = read('fran-year-plan.js'), window = {}, box = { window, document: { querySelector: () => null, getElementById: () => null }, location: { search: '' }, URLSearchParams, setTimeout, crypto, FormData: class { [Symbol.iterator]() { return Object.entries(box.__form)[Symbol.iterator](); } } };
vm.runInContext(src, vm.createContext(box));
const { mount, demo, core: { store, total, toDecide, typed, typedShare, lastYear } } = window.FranYearPlan, plain = (v) => JSON.parse(JSON.stringify(v)), today = '2027-01-04';
const g = (x) => ({ wallet_id: 'a', name: 'A', included: true, goal_cents: 100000, last_cents: 100000, moving: 0.6, fixed_cents: 30000, loans_cents: 5000, ...x });
const open = async (change = {}, wallet = 'all') => { let n = 0;const calls = [], base = demo(today), api = { ...base, save: async (k, a) => { calls.push([k, plain(a)]);return base.save(k, a); }, ...change }, host = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] }, v = mount(host, { api, today: () => today, uuid: () => 'id' + ++n });await v.open(wallet);
  return { host, v, calls, press: (c, data = {}) => host.onclick({ target: { closest: () => ({ dataset: { c, ...data }, closest: () => null }) } }), type: (id, value) => host.oninput({ target: { dataset: { goal: id }, value, setAttribute() {}, removeAttribute() {} } }) }; };

test('a store’s need and what is left, to the cent', () => {
  assert.deepEqual(plain(store(g())), { need: 87500, left: 5000, before: 10000 });assert.equal(store(g({ goal_cents: 87500 })).left, 0);assert.equal(store(g({ goal_cents: 50000 })).left, -15000);
});
test('a figure nobody gave is unknown, never zero, and no total hides it', () => {
  for (const k of ['moving', 'fixed_cents', 'loans_cents', 'goal_cents']) assert.equal(store(g({ [k]: null })).left, null, k);
  const t = total([g(), g({ name: 'B', fixed_cents: null })], []);assert.equal(t.left, null);assert.equal(t.fixed, null);assert.equal(t.goal, 200000);assert.deepEqual(plain(t.missing), ['B']);assert.equal(total([g()], [{ name: 'x', amount_cents: null }]).left, null);assert.equal(total([], []).goal, null);
});
test('the total is the stores less what they share, and a store left out doesn’t count', () => { const t = total([g(), g({ included: false, goal_cents: 9 })], [{ name: 'x', amount_cents: 7000 }]);assert.equal(t.left, -2000);assert.equal(t.goal, 100000); });
test('the largest gap is decided first, and a store with a decision is not asked about again', () => {
  const l = [g({ wallet_id: 'a', goal_cents: 80000 }), g({ wallet_id: 'b', goal_cents: 50000 }), g({ wallet_id: 'c' })];assert.deepEqual(plain(toDecide(l, [])).map((x) => x.wallet_id), ['b', 'a']);assert.deepEqual(plain(toDecide(l, [{ wallet_id: 'b' }])).map((x) => x.wallet_id), ['a']);
});
test('typed figures are read exactly or refused', () => { assert.equal(typed('$1,200,000'), 120000000);assert.equal(typed(''), null);assert.equal(typed('0'), 0);assert.equal(typedShare('62.5%'), 0.625);for (const v of ['abc', '-5', '1e3']) assert.throws(() => typed(v));assert.throws(() => typedShare('120')); });
test('last year’s sales fill in only when all twelve months are closed', () => {
  const m = (n, x = {}) => Array.from({ length: n }, (_, i) => ({ key: `2026-${String(i + 1).padStart(2, '0')}`, income: 100, ...x }));assert.equal(lastYear({ financial: m(12) }, 2026), 120000);assert.equal(lastYear({ financial: m(11) }, 2026), null);assert.equal(lastYear({ financial: [...m(11), { key: '2026-12', income: 5, partial: true }] }, 2026), null);assert.equal(lastYear(null, 2026), null);
});
test('the page opens filled in, says where it stands, and has one next step', async () => { const { host } = await open();assert.match(host.innerHTML, /At these goals, 2027 covers every cost with/);assert.match(host.innerHTML, /Next: make the decisions/);assert.equal(host.innerHTML.match(/class="fyp-go"/g).length, 1); });
test('typing a goal saves the whole plan once, against the version on the screen', async () => {
  const { host, calls, type, press } = await open();type('s1', '900,000');await press('save-goals');assert.equal(calls.length, 1);const [k, a] = calls[0];assert.equal(k, 'year_plan_save_goals');assert.equal(a.p_version, 1);assert.equal(a.p_goals.length, 4);assert.equal(a.p_goals.find((x) => x.wallet_id === 's1').goal_cents, 90000000);assert.match(host.innerHTML, /role="status">Saved\./);
});
test('when someone else saved first, nothing is lost and it says so', async () => {
  const base = demo(today);let once = true;const { host, v, type, press } = await open({ ...base, save: async (k, a) => { if (once) { once = false;throw { message: 'CHANGED' }; }return base.save(k, a); } });type('s1', '900,000');await press('save-goals');assert.match(host.innerHTML, /Someone else saved a change first/);assert.equal(v.ui.edits.s1.goal_cents, 90000000);await press('save-goals');assert.match(host.innerHTML, /Saved\./);
});
test('from a shortfall to a decision, done, and a saved version that keeps the goal of that day', async () => {
  const { host, v, press, type } = await open();type('s3', '500,000');await press('save-goals');press('tab', { id: 'meeting' });assert.match(host.innerHTML, /Eastgate is \$120,000 short/);press('decide', { id: 's3' });assert.match(host.innerHTML, /value="s3" checked/);
  box.__form = { title: 'Eastgate?', answer: 'Catering', store: 's3', who: 'Ana', due: '2027-01-29' };await submit(host, 'decision');assert.match(host.innerHTML, /Ana · By Jan 29, 2027/);assert.ok(!/Ready to decide/.test(host.innerHTML));
  box.__form = { name: 'Agreed' };await submit(host, 'version');press('tab', { id: 'year' });type('s3', '700,000');await press('save-goals');const p = v.S.view.plans[0];assert.equal(p.versions[0].body.goals.find((x) => x.wallet_id === 's3').goal_cents, 50000000);assert.equal(p.goals.find((x) => x.wallet_id === 's3').goal_cents, 70000000);
});
const submit = (host, f) => host.onsubmit({ preventDefault() {}, target: { dataset: { f } } });
test('a late decision, or one without an owner, is marked', async () => { const base = demo(today), { host, press } = await open({ view: async () => { const v = await base.view();v.plans[0].decisions = [{ id: 'x', version: 1, title: 'Old', answer: '', who: '', due_on: '2027-01-01', status: 'open' }];return v; } });press('tab', { id: 'meeting' });assert.match(host.innerHTML, /Late, was due Jan 1, 2027/);assert.match(host.innerHTML, /No owner yet/);assert.match(host.innerHTML, /1 decision still needs an owner or a date/); });
test('a first plan starts from last year’s sales and leaves the costs unknown', async () => {
  const fin = Array.from({ length: 12 }, (_, i) => ({ key: `2026-${String(i + 1).padStart(2, '0')}`, income: 1000 })), base = demo(today), calls = [], { host, press } = await open({ view: async () => ({ ...(await base.view()), plans: [] }), summary: async (id) => { if (id === 's2') throw Error('x');return { financial: fin }; }, save: async (k, a) => { calls.push(plain(a));return base.view(); } });
  assert.match(host.innerHTML, /Costs not known yet/);assert.match(host.innerHTML, /2026 sales not known/);await press('save-goals');assert.equal(calls[0].p_version, 0);assert.equal(calls[0].p_goals.find((x) => x.wallet_id === 's1').goal_cents, 1200000);assert.equal(calls[0].p_goals.find((x) => x.wallet_id === 's2').goal_cents, null);
});
test('someone who manages only some of the stores is told so and never starts a second plan', async () => { const { host } = await open({ view: async () => ({ stores: [{ id: 's1', name: 'A', owner: 'o' }], plans: [], closed_to_you: [{ owner: 'o', year: 2027 }] }), summary: () => assert.fail('must not read') });assert.match(host.innerHTML, /This plan is open to the owner/);assert.ok(!/<input/.test(host.innerHTML)); });
test('a wrong kind of file never leaves the browser; a good one goes to this plan’s own folder', async () => {
  const sent = [], { host, calls, press } = await open({ upload: async (p) => sent.push(p) });press('tab', { id: 'saved' });box.__form = { file: { name: 'x.html', size: 5 }, made: '', store: '' };await submit(host, 'file');assert.match(host.innerHTML, /kind of file can’t be added/);assert.equal(sent.length, 0);
  box.__form = { file: { name: 'Plan 2025.PDF', size: 5 }, made: '2025', store: 's1' };await submit(host, 'file');assert.match(sent[0], /^p\/id\d+\.pdf$/);assert.equal(calls.at(-1)[1].p_path, sent[0]);assert.match(host.innerHTML, /Plan 2025\.PDF/);
});
test('signing out clears the plan, and an answer that arrives late is dropped', async () => { let give;const { host, v, type, press } = await open({ save: () => new Promise((r) => { give = r; }) });type('s1', '1');const p = press('save-goals');v.forget();give(await demo(today).view());await p;assert.equal(host.innerHTML, '');assert.equal(v.S.view, null); });
test('no dropdowns or folds, names are escaped, limited logins are kept out, and nothing sends', async () => {
  assert.ok(!/<(details|summary|select|datalist)\b/.test(src));assert.ok(!/mailto:|sms:|send_message|functions\/v1\/(?!location)/.test(src));assert.match(src, /!w\.access_role && !w\.team_role/);const base = demo(today), { host } = await open({ view: async () => { const v = await base.view();v.plans[0].goals[0].name = '<img src=x>';return v; } });assert.ok(!host.innerHTML.includes('<img'));
  const page = read('wallet.html');assert.ok(page.indexOf('fran-year-plan.js') > page.indexOf('fran-work.js') && page.indexOf('fran-year-plan.js') < page.indexOf('fran-menu.js'));
});
test('every goal and the year say what they rest on, and a changed goal stops claiming the old reason', async () => {
  const { host, v, calls, type, press } = await open(), rests = window.FranYearPlan.core.rests;const shown = () => v.ui.edits.s1 && host.innerHTML;
  assert.match(host.innerHTML, /Estimate, not a result\./);assert.match(host.innerHTML, /Made up: 2026 sales plus 3%\. Assumes the fall trend holds\./);assert.match(host.innerHTML, /Made-up loan list/);
  type('s1', '900,000');await press('save-goals');const sent = calls.at(-1)[1].p_goals, a = sent.find((x) => x.wallet_id === 's1').source.split('\n'), b = sent.find((x) => x.wallet_id === 's2').source;
  assert.match(a[0], /^Typed in Jan 4, 2027, was \$968,200\. Assumes sales reach it\.$/);assert.equal(a[1], 'Costs: a typical month, times twelve.');assert.match(b, /^Made up/);assert.ok(shown() === undefined);assert.match(host.innerHTML, /Typed in Jan 4, 2027/);
  const same = 'Holds fall sales.\nCosts: the books.';assert.equal(rests([g({ source: same }), g({ source: same })]), 'Estimate, not a result. Holds fall sales. Costs: the books.');assert.match(rests([g({ source: same }), g()]), /1 goal has no source yet/);assert.equal(rests([g({ goal_cents: null })]), '');
});
test('a shared cost somebody changed stops claiming the old source', async () => {
  const { v, calls, press, host } = await open();press('shared');assert.match(host.innerHTML, /Where it came from/);
  const n = v.ui.form[0], send = (d) => { box.FormData = class { [Symbol.iterator]() { return Object.entries(d)[Symbol.iterator](); } };return host.onsubmit({ preventDefault() {}, target: { dataset: { f: 'shared' } } }); };
  await send({ name0: n.name, amount0: '30,000', from0: n.source });assert.equal(calls.at(-1)[1].p_shared[0].source, 'Typed in Jan 4, 2027, was $24,000.');
  press('shared');await send({ name0: n.name, amount0: '31,000', from0: 'Bank letter' });assert.equal(calls.at(-1)[1].p_shared[0].source, 'Bank letter');
});
test('the year is a range, each store is shown before and after its loans, and money in raises the total', async () => {
  const { range, typedEither, caution } = window.FranYearPlan.core, a = g({ last_cents: 120000, low_cents: 80000 });
  assert.deepEqual(plain(range([a], [])), { same: 13000, low: -3000 });assert.equal(range([a, g({ low_cents: null })], []).low, null);assert.equal(total([a], [{ name: 'Fees back', amount_cents: -2000 }]).left, 7000);
  assert.equal(typedEither('-1,500', 'x'), -150000);assert.equal(typedEither('−1,500', 'x'), -150000);assert.equal(typedEither('1,500', 'x'), 150000);assert.equal(typedEither('', 'x'), null);assert.throws(() => typedEither('--5', 'x'));
  assert.equal(caution(g({ source: 'Goal.\nCosts.\nCheck: No books.' })), 'No books.');
  const { host, v, calls, press, type } = await open();assert.match(host.innerHTML, /If sales match 2026<\/span> <b>about \$/);assert.match(host.innerHTML, /If sales drop 12%<\/span> <b>about \$[\d,]+ short/);
  assert.match(host.innerHTML, /Before loans: \$52,016 left\. After loans: <strong class="fyp-bad">\$19,984 short/);assert.match(host.innerHTML, /1 store is short after loan payments, none before\./);assert.match(host.innerHTML, /fyp-watch">Its lease ends in October\./);
  type('s1', '960,000');await press('save-goals');assert.equal(calls.at(-1)[1].p_goals.find((x) => x.wallet_id === 's1').low_cents, 82720000);assert.ok(v);
});
test('a store with no loan payment is not said to have no loan', async () => { const base = await demo(today).view(), { host } = await open({ view: async () => { const v = plain(base);v.plans[0].goals[0].loans_cents = 0;return v; } });assert.match(host.innerHTML, /left\. No loan payment is counted here\./);assert.doesNotMatch(host.innerHTML, /no loan of its own/i); });
