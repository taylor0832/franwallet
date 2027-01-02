// The Plan page: one question at a time, a commitment, the year month by month, and a picture to share. Made-up stores; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), src = read('fran-year-plan.js'), kitSrc = read('fran-plan-kit.js'), window = {};
const box = { window, document: { querySelector: () => null, getElementById: () => null, fonts: { load: async () => {} } }, location: { search: '' }, navigator: {}, URLSearchParams, setTimeout, crypto, FormData: class { [Symbol.iterator]() { return Object.entries(box.__form).filter(([, v]) => !Array.isArray(v))[Symbol.iterator](); } getAll(k) { return [].concat(box.__form[k] ?? []); } } };
const ctx = vm.createContext(box);vm.runInContext(kitSrc, ctx);vm.runInContext(src, ctx);
const { mount, demo, core } = window.FranYearPlan, kit = window.FranPlanKit, { store, total, typed, typedShare, months, questions, applied, tally } = core, plain = (v) => JSON.parse(JSON.stringify(v));
const g = (x) => ({ wallet_id: 'a', name: 'A', included: true, goal_cents: 100000, last_cents: 100000, moving: 0.6, fixed_cents: 30000, loans_cents: 5000, ...x });
const open = async ({ today = '2027-01-04', stage = '', change = {}, wallet = 'all' } = {}) => { let n = 0;const calls = [], base = demo(today, stage), api = { ...base, save: async (k, a) => { calls.push([k, plain(a)]);return base.save(k, a); }, ...change }, host = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] }, v = mount(host, { api, today: () => today, uuid: () => 'id' + ++n, demo: true });await v.open(wallet);
  const settle = async () => { for (let i = 0;i < 40;i++) await new Promise((r) => setTimeout(r, 0)); };await settle();
  return { host, v, calls, settle, press: async (c, data = {}) => { await host.onclick({ target: { closest: () => ({ dataset: { c, ...data }, closest: () => null }) } });await settle(); }, send: async (f, form = {}) => { box.__form = form;await host.onsubmit({ preventDefault() {}, target: { dataset: { f } } });await settle(); } }; };
const h1 = (host) => (host.innerHTML.match(/<h1[^>]*>([^<]*)</) || [])[1], goes = (host) => (host.innerHTML.match(/class="fyp-go"/g) || []).length;

test('a store’s need and what is left, to the cent', () => { const s = store(g());assert.equal(s.need, 87500);assert.equal(s.left, 5000);assert.equal(s.before, 10000);assert.equal(store(g({ goal_cents: 50000 })).left, -15000); });
test('a figure nobody gave is unknown, never zero, and no total hides it', () => {
  for (const k of ['moving', 'fixed_cents', 'goal_cents']) assert.equal(store(g({ [k]: null })).left, null, k);assert.equal(store(g({ loans_cents: null })).left, null);assert.equal(store(g({ loans_cents: null })).before, 10000);
  const t = total([g(), g({ name: 'B', fixed_cents: null })], []);assert.equal(t.left, null);assert.equal(t.goal, 200000);assert.equal(total([g()], [{ name: 'x', amount_cents: null }]).left, null);
});
test('typed figures are read exactly or refused', () => { assert.equal(typed('$1,200,000'), 120000000);assert.equal(typed(''), null);assert.equal(typedShare('62.5%'), 0.625);for (const v of ['abc', '-5', '1e3']) assert.throws(() => typed(v)); });
test('a year’s goal splits across the months and always adds back to the goal', () => {
  const even = months(g({ goal_cents: 100001, last_months: null }), 2027);assert.equal(even.list.length, 12);assert.equal(even.list.reduce((a, b) => a + b, 0), 100001);assert.equal(even.even, true);
  const shaped = months(g({ goal_cents: 240000, last_months: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 13] }), 2027);assert.equal(shaped.list.reduce((a, b) => a + b, 0), 240000);assert.ok(shaped.list[11] > shaped.list[0] * 5);assert.equal(shaped.even, false);
});
test('a sales goal picked in the conversation moves every store’s goal, and never invents one', () => {
  const two = [g({ wallet_id: 'a', goal_cents: 60000, last_cents: 50000 }), g({ wallet_id: 'b', goal_cents: 40000, last_cents: 50000 })];assert.deepEqual(plain(applied(two, 'last')).map((x) => x.goal_cents), [50000, 50000]);
  assert.deepEqual(plain(applied(two, { to: 200000 })).map((x) => x.goal_cents), [120000, 80000]);assert.equal(applied([g({ last_cents: null })], 'last'), null);
});
test('a day with no sales figure is left out of both sides, and a store with no figure is named', () => {
  const goals = [g({ wallet_id: 'a', name: 'A', goal_cents: 1200000, last_months: null }), g({ wallet_id: 'b', name: 'B', goal_cents: 1200000, last_months: null })];
  const t = tally(goals, { end: '2027-01-31', whole: true, stores: { A: { cents: 90000, missing: 3, days: 28 } } }, 0, 2027);assert.equal(t.sold, 90000);assert.deepEqual(plain(t.without), ['B']);assert.equal(t.missing, 3);assert.ok(t.against < 100000 && t.against > 85000);
  assert.equal(tally(goals, null, 0, 2027).sold, null);
});
test('prepared questions are asked as written; without them the plan’s own figures make the questions', () => {
  const plan = { goals: [g({ goal_cents: 50000 })], shared: [], decisions: [], prep: { questions: [{ id: 'own', title: 'Ours?', options: [] }] } };assert.deepEqual(plain(questions(plan, 2027, '2027-01-04')).map((q) => q.id), ['own']);
  const made = questions({ ...plan, prep: {} }, 2027, '2027-01-04').map((q) => q.id);assert.equal(made[0], 'sales');assert.ok(made.includes('store:a'));assert.ok(made.includes('gap'));assert.ok(made.includes('rhythm'));
});

test('the page opens on one sentence and one button, with no dropdowns or folds', async () => { const { host } = await open();assert.match(h1(host), /Let’s plan 2027/);assert.equal(goes(host), 1);assert.doesNotMatch(host.innerHTML, /<select|<details|<table/); });
test('one question at a time, and each answer is saved as it is given', async () => {
  const { host, press, send, calls } = await open();await press('begin');assert.match(h1(host), /What sales are we planning on/);assert.equal(goes(host), 1);assert.match(host.innerHTML, /Question 1 of/);
  await send('answer', { pick: ['1'], who: 'Sam', due: '2027-01-31' });const names = calls.map((c) => c[0]);assert.deepEqual(names.slice(-2), ['year_plan_save_goals', 'year_plan_save_decision']);
  const d = calls.at(-1)[1];assert.equal(d.p_topic, 'sales');assert.equal(d.p_choice, 'last');assert.equal(d.p_who, 'Sam');assert.deepEqual(calls.at(-2)[1].p_goals.map((x) => x.goal_cents), [94000000, 86000000, 72000000, 79000000]);
  assert.match(calls.at(-2)[1].p_goals[0].source, /Chosen in planning on Jan 4, 2027/);assert.match(h1(host), /Eastgate/);assert.match(host.innerHTML, /Question 2 of/);
});
test('an answer needs a pick or words, and a typed amount must be a number', async () => {
  const { host, press, send, calls } = await open();await press('begin');const n = calls.length;await send('answer', {});assert.match(host.innerHTML, /Pick an answer, or write your own/);await send('answer', { amount: 'lots' });assert.equal(calls.length, n);assert.match(host.innerHTML, /role="alert"/);
});
test('holding a store to a number saves the number, and closing cancels nothing', async () => {
  const { host, press, send, calls } = await open();await press('begin');await press('skip');assert.match(h1(host), /keep Eastgate open, hold it to a number, or close it/);assert.match(host.innerHTML, /Answering here cancels nothing/);
  await send('answer', { pick: ['1'] });const d = calls.at(-1)[1];assert.equal(d.p_choice, 'hold');assert.equal(d.p_wallet, 's3');assert.ok(d.p_amount > 0);assert.equal(calls.filter((c) => c[0] !== 'year_plan_save_decision' && c[0] !== 'year_plan_save_goals').length, 0);
});
test('committing keeps who was there and the promise, then offers the picture', async () => {
  const { host, press, send, calls } = await open();await press('begin');for (let i = 0;i < 6 && !/Here’s your 2027/.test(h1(host));i++) await press('skip');assert.match(h1(host), /Here’s your 2027/);assert.match(host.innerHTML, /Not answered yet/);assert.equal(goes(host), 1);
  await send('commit', { present: Array.from({ length: 13 }, (_, i) => 'P' + i).join(','), promise: '' });assert.ok(!calls.some((c) => c[0] === 'year_plan_save_version'));assert.match(host.innerHTML, /role="alert"/);
  await send('commit', { present: 'Ana, Ben', promise: 'Look at every store.' });const v = calls.at(-1);assert.equal(v[0], 'year_plan_save_version');assert.deepEqual(v[1].p_present, ['Ana', 'Ben']);assert.equal(v[1].p_promise, 'Look at every store.');
  assert.match(h1(host), /You planned 2027/);assert.match(host.innerHTML, /<canvas/);assert.match(host.innerHTML, /Nothing is posted until you post it/);
});
test('what is shared never holds a store name, a sales figure or a keep-or-close call', () => {
  const drawn = [], c = { width: 0, height: 0, getContext: () => new Proxy({}, { get: (_, k) => k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'measureText' ? (t) => ({ width: t.length * 10 }) : k === 'fillText' ? (t) => drawn.push(t) : () => {}, set: () => true, has: () => false }) };
  kit.draw(c, { year: 2027, done: 5, n: 5, promise: 'Every month.', stores: 4 });const posts = kit.drafts({ year: 2027, done: 5, n: 5, owned: true, promise: 'Every month.', stores: 4 });assert.equal(posts.length, 3);
  for (const t of [...drawn, ...posts]) { assert.doesNotMatch(t, /\$|Eastgate|Northside|Lakeview|Harbor|close|hold/i, t); }for (const p of posts) assert.ok(p.trim().endsWith('https://franwallet.com/plan'), p);assert.ok(drawn.some((t) => /planned/.test(t)));
  assert.match(kit.drafts({ year: 2027, done: 5, n: 5, owned: false, stores: 0 })[0], /my stores/);
});
test('once committed, the page shows the month against its goal and asks the keep-or-close question', async () => {
  const { host, press, send, calls } = await open({ today: '2027-04-12', stage: 'april' });assert.match(h1(host), /March closed 4% under its sales goal/);assert.equal(goes(host), 1);assert.match(host.innerHTML, /Decide on Eastgate/);assert.match(host.innerHTML, /Under its line of \$66,000/);
  assert.match(host.innerHTML, /Profit before loans/);assert.match(host.innerHTML, /Not known yet: Eastgate and Harbor/);assert.match(host.innerHTML, /Net operating income from QuickBooks/);
  await press('month', { id: '3' });assert.match(h1(host), /April is running/);assert.match(host.innerHTML, /1 store day has no figure and is left out of both sides/);
  await press('check', { id: '2' });assert.match(h1(host), /Eastgate sold under its line in March/);await send('answer', { pick: ['0'], who: 'Ana' });const d = calls.at(-1)[1];assert.equal(d.p_topic, 'month:2027-03');assert.equal(d.p_choice, 'watch');assert.doesNotMatch(host.innerHTML, /Decide on Eastgate/);
});
test('sales that can’t be read are said to be unknown, never shown as zero', async () => {
  const { host } = await open({ today: '2027-04-12', stage: 'april', change: { sales: async () => { throw Error('READ'); } } });assert.match(h1(host), /sales didn’t load/);assert.match(host.innerHTML, /Nothing is wrong with your plan/);assert.doesNotMatch(host.innerHTML, /\$0 sold/);
});
test('who can open the plan is a visible list: add by sign-in email, remove with one press', async () => {
  const { host, press, send, calls } = await open({ today: '2027-04-12', stage: 'april' });await press('tab', { id: 'saved' });assert.match(host.innerHTML, /Who can open this plan/);assert.match(host.innerHTML, /Nobody gets an email/);
  await send('person', { email: 'nope' });assert.ok(!calls.some((c) => c[0] === 'year_plan_add_person'));await send('person', { email: 'ana@other.test' });assert.match(host.innerHTML, /role="alert"/);
  await send('person', { email: 'Ana@example.com' });assert.match(host.innerHTML, /ana@example\.com/);assert.match(host.innerHTML, /no email was sent/);await press('drop-person', { id: 'ana@example.com' });assert.equal(calls.at(-1)[0], 'year_plan_remove_person');
});
test('the numbers say a shared source once, name the exception, and never say a loan-free store is short after loans', async () => {
  const { host, press } = await open();await press('tab', { id: 'numbers' });const html = host.innerHTML;assert.equal((html.match(/Assumes the fall trend holds\./g) || []).length, 4);assert.match(html, /Lakeview, Eastgate and Harbor rest on something else/);
  assert.match(html, /No loan payment is counted here/);assert.match(html, /Northside, Lakeview and Eastgate/);assert.match(html, /If sales drop 12%/);assert.doesNotMatch(html, /<select|<details/);
});
test('when someone else saved first, nothing is lost and it says so', async () => {
  const { host, press, send } = await open({ change: { save: async () => { throw Error('CHANGED'); } } });await press('begin');await send('answer', { pick: ['1'], who: 'Sam' });assert.match(host.innerHTML, /role="alert"/);assert.match(host.innerHTML, /Sam/);assert.match(h1(host), /What sales/);
});
test('signing out clears the page', async () => { const { host, v } = await open();v.forget();assert.equal(host.innerHTML, ''); });
test('the free page asks for no figures, keeps answers in the browser, and is listed', () => {
  const free = read('fran-plan-free.js'), page = read('plan.html');assert.doesNotMatch(free, /fetch\(|supabase|sb\./);assert.match(free, /localStorage/);assert.doesNotMatch(page + free, /<select|<details/);assert.match(page, /rel="canonical" href="https:\/\/franwallet\.com\/plan"/);assert.match(read('sitemap.xml'), /franwallet\.com\/plan</);
});
test('the public files hold no real store, person or figure', () => {
  for (const f of ['fran-year-plan.js', 'fran-plan-kit.js', 'fran-plan-free.js', 'plan.html', 'fran-year-plan.css', 'tests/year-plan.test.mjs']) assert.doesNotMatch(read(f), new RegExp(['Smy' + 'rna', 'East' + 'lake', 'Terra ' + 'Nova', 'Flag' + 'staff', 'Bloom' + 'field', 'Apple ' + 'Valley', 'Hesp' + 'eria', 'Clarks' + 'ville', 'Water' + 'ford', 'Shid' + 'eler', 'Gal' + 'leta'].join('|'), 'i'), f);
});
test('the menu and the wallet load the page and its kit, kit first', () => { const w = read('wallet.html');assert.ok(w.indexOf('fran-plan-kit.js') > 0 && w.indexOf('fran-plan-kit.js') < w.indexOf('fran-year-plan.js'));assert.match(read('fran-menu.js'), /yearplan/); });
test('meeting notes only suggest: using one saves it as an answer, setting one aside changes nothing', async () => {
  const { host, press, calls } = await open();await press('begin');for (let i = 0;i < 6 && !/Here’s your 2027/.test(h1(host));i++) await press('skip');assert.match(host.innerHTML, /Check my meeting notes for answers/);const n = calls.length;
  await press('read-notes');assert.equal(calls.length, n);assert.match(host.innerHTML, /2 suggestions from your meeting notes/);assert.match(host.innerHTML, /Nothing changes until you press Use this/);assert.match(host.innerHTML, /From Monday planning, Jan 4, 2027/);
  await press('use-note', { id: 'n1' });assert.deepEqual(calls.slice(n).map((c) => c[0]), ['year_plan_save_decision', 'year_plan_settle_note']);const d = calls[n][1];assert.equal(d.p_topic, 'rhythm');assert.equal(d.p_answer, 'First Monday of each month, 30 minutes');assert.equal(d.p_who, 'Ana');
  await press('drop-note', { id: 'n2' });assert.deepEqual(calls.at(-1), ['year_plan_settle_note', { p_id: 'n2', p_used: false }]);assert.equal(calls.filter((c) => c[0] === 'year_plan_save_decision').length, 1);assert.doesNotMatch(host.innerHTML, /suggestions? from your meeting notes/);
  await press('read-notes');assert.match(host.innerHTML, /Nothing new for this plan/);
});
test('when the notes can’t be read the page says so and the plan is untouched', async () => {
  const { host, press, calls } = await open({ today: '2027-04-12', stage: 'april', change: { notes: async () => { throw Error('NOTHING_CONNECTED'); } } });const n = calls.length;await press('read-notes');assert.match(host.innerHTML, /Granola isn’t connected yet/);assert.equal(calls.length, n);
});
test('the share picture and the free page are made in the browser from counts and typed words, and ask no server for anything', () => {
  const k = read('fran-plan-kit.js'), free = read('fran-plan-free.js');for (const f of [k, free]) assert.doesNotMatch(f, /fetch\(|XMLHttpRequest|supabase|\.rpc\(|sendBeacon|WebSocket/);assert.doesNotMatch(read('plan.html'), /fran-year-plan\.js|supabase/);
  assert.match(src, /get\('plannotes'\) !== '1'\) delete live\.notes/);
});
test('after signing out and back in, the drafted post is still there to share', async () => {
  const { host, v, press, send } = await open();v.forget();await v.open('all');await new Promise((r) => setTimeout(r, 20));await press('begin');for (let i = 0;i < 7 && !/Here’s your 2027/.test(h1(host));i++) await press('skip');await send('commit', { present: '', promise: 'Every month.' });
  const post = (host.innerHTML.match(/<textarea name="post"[^>]*>([\s\S]*?)<\/textarea>/) || [])[1] || '';assert.match(post, /I just finished planning 2027/);assert.match(post, /franwallet\.com\/plan/);
  await press('back');await press('reshare');assert.match(host.innerHTML, /<textarea name="post"[^>]*>I just/);
});
test('a monthly decision changes the store’s call: closing shows as closing, and a new line is a number', async () => {
  let x = await open({ today: '2027-04-12', stage: 'april' });await x.press('check', { id: '2' });await x.send('answer', { pick: ['1'] });assert.deepEqual(x.calls.slice(-2).map((c) => [c[1].p_topic, c[1].p_choice]), [['store:s3', 'close'], ['month:2027-03', 'close']]);
  assert.doesNotMatch(x.host.innerHTML, /Hold it to \$66,000/);assert.doesNotMatch(x.host.innerHTML, /Under its line/);assert.match(x.host.innerHTML, /Start closing it, decided after March/);
  await x.press('tab', { id: 'numbers' });assert.match(x.host.innerHTML, /Eastgate is set to close, and is still counted for all twelve months/);
  x = await open({ today: '2027-04-12', stage: 'april' });await x.press('check', { id: '2' });await x.send('answer', { amount: 'lower' });assert.match(x.host.innerHTML, /role="alert"/);
  await x.send('answer', { amount: '50,000' });const c = x.calls.at(-2)[1];assert.equal(c.p_choice, 'hold');assert.equal(c.p_amount, 5000000);assert.match(x.host.innerHTML, /Hold it to \$50,000 a month, set after March/);assert.doesNotMatch(x.host.innerHTML, /Under its line|Decide on Eastgate/);
});
test('the number of questions stays the same whatever sales goal is picked, and a hold keeps its number', async () => {
  for (const pick of ['0', '1', '2']) { const { host, press, send } = await open();await press('begin');const n = host.innerHTML.match(/Question 1 of (\d+)/)[1];await send('answer', { pick: [pick] });assert.match(host.innerHTML, new RegExp('Question 2 of ' + n + '<'), pick); }
  const { host, press, send, calls } = await open();await press('begin');await press('skip');await send('answer', { pick: ['1'] });assert.match(calls.at(-1)[1].p_answer, /^Hold it to a number: \$[\d,]+ a month$/);
});
test('when an earlier answer moved a store’s goal, the sales question names the plan as it stands, once', () => {
  const plan = { goals: [g({ goal_cents: 6000000, last_cents: 5000000 })], shared: [], decisions: [], prep: { questions: [{ id: 'sales-goal', measure: 'sales', title: 'Sales?', options: [{ label: '$50,000: hold', means: 'old', sets: 'keep' }, { label: '$70,000: more', means: 'm', sets: { to: 7000000 } }] }] } };
  let n = 0;const host = { innerHTML: '', querySelector: () => null, querySelectorAll: () => [] }, v = mount(host, { api: { view: async () => ({ me: 'x', closed_to_you: [], stores: [{ id: 'a', name: 'A', owner: 'o' }], plans: [{ id: 'p', owner: 'o', year: 2027, version: 1, saved_at: '2027-01-04T00:00:00Z', mine: true, people: [], notes: [], versions: [], files: [], ...plan }] }), sales: async () => ({}), summary: async () => ({}) }, today: () => '2027-01-04', uuid: () => 'u' + ++n });
  return v.open('all').then(() => { const o = v.asked()[0].options;assert.match(o[0].label, /^\$60,000: the plan as it stands now$/);assert.match(o[0].means, /no longer \$50,000/);assert.equal(o[1].label, '$70,000: more'); });
});
test('no screen prints two periods in a row', async () => {
  for (const stage of ['', 'april']) { const { host, press } = await open({ today: stage ? '2027-04-12' : '2027-01-04', stage });const seen = [host.innerHTML];for (const [c, d] of [['begin'], ['skip'], ['skip'], ['tab', { id: 'numbers' }], ['tab', { id: 'saved' }]]) { await press(c, d);seen.push(host.innerHTML); }for (const h of seen) assert.doesNotMatch(h.replace(/<svg[\s\S]*?<\/svg>/g, ''), /[a-z]\.\.(?!\.)/); }
});
test('every question the page makes itself has a real date, today or later', () => {
  const plan = { goals: [g({ goal_cents: 50000 }), g({ wallet_id: 'b', name: 'B', goal_cents: 200000, last_cents: 200000 })], shared: [], decisions: [], prep: {} };
  for (const day of ['2027-01-04', '2027-06-30', '2027-12-20']) for (const q of questions(plan, 2027, day)) for (const d of [q.log?.due, ...q.options.map((o) => o.due)].filter((x) => x !== undefined && x !== null)) { assert.match(String(d), /^\d{4}-\d{2}-\d{2}$/, q.id);assert.ok(String(d) >= day, `${q.id} ${d} ${day}`); }
  assert.ok(questions(plan, 2027, '2027-01-04').some((q) => q.log?.due));
});
test('the fee note under profit ends in one period', async () => {
  const base = demo('2027-04-12', 'april'), { host } = await open({ today: '2027-04-12', stage: 'april', change: { view: async () => { const v = await base.view();v.plans[0].prep = { below_line_note: 'The fee is added back.' };return v; } } });assert.match(host.innerHTML, /QuickBooks\. The fee is added back\.</);
});
test('an empty read of the notes says which kind of empty it was, and the plan says it covers every store', async () => {
  for (const [r, say] of [[{ added: 0, meetings: 0, known: 2, other: 1 }, /Nothing new in your meeting notes since the last read/], [{ added: 0, meetings: 0, known: 0, other: 3 }, /none are clearly about these stores/], [{ added: 0, meetings: 0, known: 0, other: 0 }, /No meeting notes from the last 30 days/]]) {
    const { host, press } = await open({ change: { notes: async () => r } });assert.match(host.innerHTML, /This plan covers all 4 stores together/);await press('begin');for (let i = 0;i < 6 && !/Here’s your 2027/.test(h1(host));i++) await press('skip');await press('read-notes');assert.match(host.innerHTML, say);
  }
});
test('a meeting that may be about the stores is offered one at a time, read only on Yes, and not offered again', async () => {
  const sent = [], ask = [{ id: 'm1', title: 'Monday planning', on: '2027-01-04' }, { id: 'm2', title: 'Lender call', on: null }], answers = [{ added: 0, meetings: 1, ask }, { added: 0, meetings: 1, ask: [ask[0]] }, { added: 0, meetings: 0, known: 1, ask }];
  const { host, press, calls } = await open({ change: { notes: async (x) => { sent.push(x);return answers[sent.length - 1]; } } });await press('begin');for (let i = 0;i < 6 && !/Here’s your 2027/.test(h1(host));i++) await press('skip');const n = calls.length;
  await press('read-notes');assert.match(host.innerHTML, /Was this about your stores\? <b>Monday planning<\/b>, Jan 4, 2027/);assert.doesNotMatch(host.innerHTML, /Lender call/);assert.equal(sent[0].sure, undefined);
  await press('note-yes', { id: 'm1' });assert.equal(JSON.stringify(sent[1].sure), '["m1"]');assert.equal(sent[1].plan, sent[0].plan);assert.match(host.innerHTML, /Read that meeting\. Nothing in it for this plan/);assert.doesNotMatch(host.innerHTML, /Monday planning<\/b>/);assert.match(host.innerHTML, /Was this about your stores\? <b>Lender call<\/b><\/span>/);
  await press('note-no', { id: 'm2' });assert.doesNotMatch(host.innerHTML, /Was this about your stores/);assert.equal(sent.length, 2);
  await press('read-notes');assert.doesNotMatch(host.innerHTML, /Was this about your stores/);assert.equal(calls.length, n);assert.equal(goes(host), 1);
});
test('after committing, a goal is agreed and never late; a store call that is past its date still is', async () => {
  const { host } = await open({ today: '2027-12-20', stage: 'april' }), open1 = host.innerHTML.split('<h2>Still open</h2>')[1] || '';
  assert.doesNotMatch(open1.split('</section>')[0], /What sales are we planning on/);assert.match(host.innerHTML, /agreed or done\. The whole commitment is under Saved/);
  const rows = [...open1.split('</section>')[0].matchAll(/<small>([^<]*)<\/small><b>/g)].map((m) => m[1]);assert.ok(rows.length >= 1);assert.ok(rows.every((x) => /^Do we keep /.test(x)), rows.join(' | '));assert.match(open1.split('</section>')[0], /Late, was due Jun 30, 2027/);
});
