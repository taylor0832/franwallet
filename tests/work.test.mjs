// The new Today and Work (preview only): one list, five steps, nothing sent, nothing called finished without proof. Made-up stores only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), src = read('fran-work.js'), window = {};
globalThis.document = { querySelector: () => null, getElementById: () => null, body: null };globalThis.location = { search: '' };
new Function('window', read('fran-home.js'))(window);new Function('window', src)(window);
const { build, followUp, nudge } = window.FranWork.core, day = '2027-01-01';
const letter = { to: 'your insurance broker', subject: 'Policy renewal', text: 'Hi,\n\nPlease send the renewal.\n\nThanks' };
const job = (id, x = {}) => ({ id, title: 'Check the insurance at Eastgate', why: 'Ended Dec 20', say: 'Ask the broker.', read: 'Checked 4 stores', list: [{ name: 'Eastgate', note: 'Ended Dec 20' }], draft: letter, ...x }), x = (o) => ({ today: day, ...o });
const asked = (id, follow = '2027-01-05') => ({ [id]: { title: 'Check the insurance at Eastgate', kind: 'Records', to: 'your insurance broker', at: '2026-12-30', follow, draft: letter } });

test('a sent message waits, then comes back with a follow-up if the records still show the problem', () => {
  const wait = build(x(), [job('insurance')], asked('insurance'));assert.equal(wait.need.length, 0);assert.equal(wait.hand[0].step, 2);
  const back = build(x(), [job('insurance')], asked('insurance', day));assert.equal(back.need.length, 1);assert.match(back.need[0].title, /^Follow up with your insurance broker/);assert.match(back.need[0].draft.subject, /^Following up: /);
  assert.equal(nudge(nudge(letter)).subject, 'Following up: Policy renewal');
});
test('a job is checked only when the records prove it', () => {
  assert.equal(build(x(), [], asked('insurance')).done[0].step, 4);
  const unsure = build(x(), [], asked('deadline-7'));assert.equal(unsure.done.length, 0);assert.equal(unsure.need[0].confirm, true);
  for (const o of [{ loading: true }, { failed: 1 }]) { const l = build(x(o), [], asked('insurance'));assert.equal(l.done.length + l.need.length, 0, 'a store that didn’t load proves nothing');assert.equal(l.hand.length, 1); }
});
test('a bill marked paid is never called checked, and private email never shows', () => {
  const l = build(x({ team: { me: 'me', people: [], items: [], ended: [{ id: '1', kind: 'bill', title: 'Sink', status: 'done', paid_on: day, amount_cents: 100 }] }, box: { me: 'me', names: [], people: [], open: [{ id: 'm1', kind: 'email', title: 'Private', from: 'A', held: 'legal' }], waiting: [], done: [{ id: 'm2', title: 'Private too', held: 'legal' }] } }), []);
  assert.equal(l.done.length, 1);assert.equal(l.done[0].step, 3);assert.match(l.done[0].short, /Not matched to the bank/);assert.doesNotMatch(JSON.stringify(l), /Private/);
});
test('follow-ups skip the weekend', () => { assert.equal(followUp('2027-01-01'), '2027-01-05');assert.equal(followUp('2027-01-04'), '2027-01-06'); });
test('no dropdowns or folded parts, nothing sends, and it stays off unless the address asks', () => {
  assert.doesNotMatch(src, /<(details|summary|select)\b/);assert.doesNotMatch(src, /send_message|inbox_send|inbox_prepare|prepare_message/);assert.match(src, /if \(!\['1', 'demo'\]\.includes\(mode\)/);assert.ok(read('wallet.html').indexOf('fran-work.js') > read('wallet.html').indexOf('fran-home.js'));
});

// ---------- supplies, landlord reports and local businesses (fran-jobs.js) ----------
new Function('window', read('fran-jobs.js'))(window);const J = window.FranJobs;
test('a supply budget is a share of projected sales, and a store with no projection is named, not guessed', () => {
  const b = J.budgets({ stores: [{ name: 'A', projected: 10000, paid: 2000, sales: 10000 }, { name: 'B', projected: null, paid: 1000, sales: 10000 }] });
  assert.equal(b.total, 1600);assert.deepEqual(b.missing, ['B']);assert.equal(b.spent, 15);assert.equal(b.over, 1);
  assert.equal(J.budgets({ stores: [{ name: 'A', projected: 1, paid: 1, sales: 1 }, { name: 'B', projected: 1 }] }).spent, null, 'one store without spending leaves the total unknown');
  const [s] = J.make({ supply: { week: '2027-01-04', stores: [{ name: 'A', projected: 10000 }, { name: 'B', projected: null }] } }, day);assert.match(s.say, /No projection yet for B/);assert.doesNotMatch(s.draft.text, /B:/);
  assert.equal(J.make({ supply: { week: '2027-01-04', stores: [{ name: 'B', projected: null }] } }, day).length, 0);
  assert.deepEqual(['2027-01-01', '2027-01-03', '2027-01-04', '2027-01-06', '2027-01-07'].map(J.orderWeek), ['2027-01-04', '2027-01-04', '2027-01-04', '2027-01-04', '2027-01-11']);
});
test('an order adds back what is used before the delivery, rounds up, and is never made from an empty box', () => {
  assert.equal(J.orderLine({ have: '3.5', use: '1', need: '6' }), 4);assert.equal(J.orderLine({ have: '9', use: '1', need: '6' }), 0);assert.equal(J.orderLine({ have: '0.3', use: '0.1', need: '0.2' }), 0);
  assert.equal(J.orderLine({ have: '3', need: '6' }), null);assert.equal(J.orderLine({ have: 'a few', use: '0', need: '6' }), null);
  const o = J.order([{ name: 'Flour', have: '1', use: '0', need: '2' }, { name: 'Eggs', have: '1' }]);assert.equal(o.ready, false);assert.match(J.orderText('A', o), /Flour: 1 case\b/);assert.match(J.orderText('A', o), /Not worked out yet: Eggs/);
});
test('a landlord report waits for the real gross figure and never fills in net sales', () => {
  const data = J.demo(day), r = J.make({ reports: data.reports }, day)[0];assert.match(r.draft.text, /\[gross sales\]/);assert.doesNotMatch(r.draft.text, /31,200/);
  assert.equal(r.fill.check('').ok, false);assert.equal(r.fill.check('lots').ok, false);assert.equal(r.fill.check('$32,300.10').value, 32300.1);assert.equal(r.fill.check('32,300.10').odd, false);assert.equal(r.fill.check('52,300').odd, true);
  const a = { [r.id]: { title: r.title, kind: 'Records', to: 'x', at: day, done: true, said: 'You sent it.' } }, l = build(x(), [r], a);assert.equal(l.done[0].step, 3, 'said, not proven');assert.equal(l.need.length, 0);
});
test('outreach goes out a couple a day, comes back for a follow-up, and ends when they answer', () => {
  const grow = ['a', 'b', 'c'].map((id) => ({ id, store: 'S', title: 'Write to ' + id, to: id, say: '', text: 'Hi,\n\nHello' })), at = (d, asked) => build({ today: d }, J.make({ grow }, d, asked), asked);
  const one = at(day, {});assert.deepEqual([one.need.length, one.hand.length], [2, 1]);assert.match(one.hand[0].short, /Monday, Jan 4/);
  const wrote = { 'grow-a': { title: 'Write to a', kind: 'Growth', to: 'a', at: day, follow: '2027-01-07', draft: letter } };assert.equal(at(day, wrote).need.length, 2, 'the next one moves up');
  assert.match(at('2027-01-07', wrote).need[0].title, /^Follow up with a/);
});
test('the jobs file holds no address, name or figure from a real store', () => { const s = read('fran-jobs.js');assert.deepEqual([...new Set(s.match(/[\w.]+@[\w.]+/g))], ['sales@landlord.example', 'office@school.example']);assert.doesNotMatch(s, /fetch\(|localStorage|XMLHttp/); });
test('a monthly report compares with what was sent before, names missing sales days, and covers a quarter', () => {
  const J = window.FranJobs, one = (o) => J.make({ reports: [{ id: 'q', store: 'Harbor', month: '2026-12', due: '2027-01-20', to: 'Sample Property Group', email: 'sales@landlord.example', net: 1000, past: [{ gross: 1100, net: 1000 }, { gross: 1050, net: 1000 }], ...o }] }, '2027-01-25')[0];
  const a = one({ last: { month: '2026-11', at: '2026-12-07' } });assert.equal(a.read, 'November’s was marked sent Dec 7.');assert.equal(a.late, true);assert.match(a.fill.hint, /\$1,050 to \$1,100/);
  const b = one({ firm: false, net: null, missing: 2 });assert.equal(b.late, false);assert.match(b.say, /usually goes out around Jan 20\. .*2 days of sales haven’t loaded yet/);assert.equal(b.fill.hint, '');
  const c = one({ months: 3, attach: true });assert.match(c.title, /October to December sales/);assert.match(c.draft.subject, /October to December 2026/);
});
test('what waits on someone comes back by itself with a follow-up, a few a day, and never for a private email or one with no date', () => {
  const today = '2027-01-06', mail = (id, o) => ({ id, kind: 'email', title: 'Get the install date', subject: 'Re: Install date', from: 'Bright Signs', email: 'signs@example.com', status: 'waiting', owner_id: 'me', version: 1, asks: 1, asked_at: '2026-12-31T18:00:00Z', ...o }), box = (...waiting) => ({ me: 'me', names: [], people: [], open: [], waiting, done: [] }), at = (b, o) => build({ today, box: b, ...o }, []);
  const l = at(box(mail('a'), mail('b', { asked_at: '2027-01-05T18:00:00Z' }), mail('c', { asked_at: null }), mail('d', { held: 'legal' })));
  assert.deepEqual(l.need.map((j) => j.id), ['mail-a']);assert.deepEqual(l.hand.map((j) => j.id).sort(), ['mail-b', 'mail-c']);assert.match(l.need[0].why, /^You last wrote on Dec 31, and no answer has come in\.$/);assert.match(l.need[0].draft.text, /“Install date”/);
  assert.match(l.hand.find((j) => j.id === 'mail-b').next, /a follow-up comes to Today on Thursday/);
  const again = at(box(mail('a', { asks: 2, asked_at: '2026-12-30T18:00:00Z' }))).need[0];assert.match(again.why, /a call may work better/);assert.match(again.draft.text, /I still need an answer/);
  const many = at(box(...Array.from({ length: 8 }, (_, i) => mail('m' + i, { asked_at: `2026-12-2${i}T18:00:00Z` }))));assert.deepEqual(many.need.map((j) => j.id), ['mail-m0', 'mail-m1', 'mail-m2', 'mail-m3', 'mail-m4'], 'longest wait first');assert.equal(many.hand.length, 3);
  const off = at(box(mail('a')), { off: { 'mail-a': { until: '2027-01-07' } } });assert.equal(off.need.length, 0);assert.equal(off.hand[0].later, true);
  const item = (o) => ({ id: 'i', kind: 'todo', title: 'Landlord to approve the sign', status: 'waiting', owner_id: 'me', version: 1, wrote: { by: 'Ana', to: 'Lake Center', at: '2026-12-30T18:00:00Z' }, ...o }), team = (i) => at(null, { team: { me: 'me', people: [{ id: 'ben', name: 'Ben' }], items: [i], ended: [] } });
  assert.match(team(item()).need[0].title, /^Follow up with Lake Center: /);assert.equal(team(item({ owner_id: 'ben' })).need.length, 0, 'someone else’s');assert.equal(team(item({ status: 'open' })).need.length, 0);
  const { askAgain } = window.FranWork.core;assert.equal(askAgain('2027-01-04', 1, '2027-01-05'), '2027-01-05', 'due sooner');assert.equal(askAgain('2027-01-04', 2, ''), '2027-01-07');
});
