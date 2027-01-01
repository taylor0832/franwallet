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
