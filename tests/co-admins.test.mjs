// Co-admins on the page: whose records are read, what counts in totals, and what the owner sees before confirming. Made-up data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), window = {}, context = vm.createContext({ window, document: { addEventListener() {}, getElementById: () => null }, location: { search: '' }, URLSearchParams, Intl, Date });
window.addEventListener = () => {};
vm.runInContext(read('fran-co-admins.js'), context);
const F = window.FranCoAdmins, plain = (v) => JSON.parse(JSON.stringify(v));
const own = { id: 'a', name: 'Alpha', member_id: 'me' }, asTeam = { id: 'b', name: 'Beta', team_role: 'team_member', member_id: 'boss' }, shared = { id: 'c', name: 'Gamma', team_role: 'team_member', member_id: 'other' };

test('a co-admin wallet joins the totals; a team member wallet does not', () => {
  const list = plain(F.merge([own, asTeam, shared], [{ id: 'b', name: 'Beta', member_id: 'boss' }, { id: 'd', name: 'Delta', member_id: 'boss' }]));
  assert.deepEqual(list.filter((w) => !w.access_role && !w.team_role).map((w) => [w.id, !!w.co_admin]), [['a', false], ['b', true], ['d', true]]);
  assert.deepEqual(plain(F.merge([own, shared], [])), [own, shared]);
});
test('records are read by the id of the wallet’s owner', () => {
  const list = F.merge([own, asTeam, shared], [{ id: 'b', member_id: 'boss' }]), by = (id) => plain(F.owners(list, list.find((w) => w.id === id) || null, 'me'));
  assert.deepEqual([by('a'), by('b'), by('c'), by('all')], [['me'], ['boss'], ['other'], ['me', 'boss']]);
});
test('the owner sees every wallet by name, and that no email is sent, before anything changes', () => {
  const wallets = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: '<b>Beta' }], view = { wallets, co_admins: [{ wallet_id: 'a', email: 'x@example.test' }, { wallet_id: 'b', email: 'x@example.test' }, { wallet_id: 'gone', email: 'y@example.test' }] };
  assert.deepEqual(plain(F.core.people(view)).map((p) => [p.email, p.wallets.length]), [['x@example.test', 2]]);
  const ask = F.core.confirmHtml({ on: true, email: 'x@example.test', wallets });
  assert.match(ask, /Alpha/); assert.match(ask, /&lt;b&gt;Beta/); assert.match(ask, /No email is sent/); assert.match(ask, /Add to 2 wallets/);
  assert.match(F.core.confirmHtml({ on: false, email: 'x@example.test', wallets: wallets.slice(0, 1) }), /Remove from 1 wallet</);
  assert.doesNotMatch(F.core.listHtml(view), /<b>Beta/);
});
test('the page loads the co-admin script first, hides owner-only buttons, and saves a bill under the owner', async () => {
  const page = read('wallet.html');
  assert.ok(page.indexOf('src="fran-co-admins.js') < page.indexOf('const walletDataOwners'));
  assert.match(page, /access_role && !activeWallet\(\)\?\.co_admin\)\n\s+html \+= `<button type="button" class="ws-item" data-loc="__rename"/);
  const save = read('fran-bills.js').match(/async function save\(r\) \{[\s\S]*?\n\s+const \{ error \}[^\n]*\n/)[0], sent = [];
  const box = vm.createContext({ sent, WALLETS: [own, { ...asTeam, co_admin: true }], sb: { from: () => ({ upsert: async (r) => { sent.push(r); return {}; } }) } });
  await vm.runInContext(save + ';(async()=>{await save({wallet_id:"a"});await save({wallet_id:"b"});})()', box);
  assert.deepEqual(plain(sent), [{ wallet_id: 'a' }, { wallet_id: 'b', member_id: 'boss' }]);
});
test('two owners’ stores are never in the same list or total: one client at a time, chosen from a visible list', () => {
  const mine = [{ id: 'd', name: 'Delta', member_id: 'boss', wallet_type: 'location' }, { id: 'e', name: 'Delta Group', member_id: 'boss', wallet_type: 'holding' }, { id: 'f', name: 'Foxtrot', member_id: 'rival', wallet_type: 'location' }, { id: 'g', name: 'Golf', member_id: 'rival', wallet_type: 'location' }];
  const every = F.merge([own, shared], mine), ids = (open) => plain(F.only(every, 'me', open)).map((w) => w.id), all = () => plain(F.owners(every, null, 'me'));
  assert.deepEqual(ids('a'), ['a', 'c']); assert.deepEqual(all(), ['me']);
  assert.deepEqual(ids('d'), ['c', 'd', 'e']); assert.deepEqual(all(), ['boss']);
  assert.deepEqual(ids('all'), ['c', 'f', 'g']); assert.deepEqual(all(), ['rival']); // nothing chosen yet: the client with the most stores
  assert.deepEqual(plain(F.choices()), [{ id: 'me', name: 'Your own wallets', stores: 1, on: false }, { id: 'boss', name: 'Delta Group', stores: 1, on: false }, { id: 'rival', name: 'Foxtrot', stores: 2, on: true }]);
});
test('with one owner nothing changes', () => {
  const every = F.merge([shared], [{ id: 'd', member_id: 'boss' }, { id: 'e', member_id: 'boss' }]);
  assert.deepEqual(plain(F.only(every, 'me', 'all')), plain(every)); assert.deepEqual(plain(F.choices()), []); assert.deepEqual(plain(F.owners(every, null, 'me')), ['me', 'boss']);
});
test('each co-admin shows whether they see the office lists, with a button to change it and a plain question first', () => {
  const wallets = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }], row = (wallet_id, email, sees_office) => ({ wallet_id, email, sees_office });
  const view = { lists: true, wallets, co_admins: [row('a', 'all@x.test', true), row('a', 'none@x.test', false), row('b', 'none@x.test', false), row('a', 'some@x.test', true), row('b', 'some@x.test', false)] }, html = F.core.listHtml(view);
  const of = (email) => html.split('<section').find((s) => s.includes(email + '</strong>')), acts = (email) => [...of(email).matchAll(/data-fca="(\w+)"/g)].map((m) => m[1]);
  assert.match(of('all@x.test'), /Sees your office lists: landlord reports/);assert.deepEqual(acts('all@x.test'), ['hide', 'remove']);
  assert.match(of('none@x.test'), /Doesn’t see your office lists/);assert.deepEqual(acts('none@x.test'), ['show', 'remove']);
  assert.match(of('some@x.test'), /on Alpha only/);assert.deepEqual(acts('some@x.test'), ['show', 'hide', 'remove']);
  assert.match(html, /name="lists">/, 'adding someone starts with the lists off');
  const hide = F.core.confirmHtml({ office: true, lists: false, email: 'all@x.test', wallets: wallets.slice(0, 1) });assert.match(hide, /will stop seeing/);assert.match(hide, /Alpha/);assert.match(hide, /stay a co-admin/);
  assert.match(F.core.confirmHtml({ on: true, lists: false, email: 'n@x.test', wallets }), /won’t see your office lists/);
  assert.doesNotMatch(html, /<details|<select/);
});
test('until the server has the switch, the screen says nothing about it', () => {
  const html = F.core.listHtml({ lists: false, wallets: [{ id: 'a', name: 'Alpha' }], co_admins: [{ wallet_id: 'a', email: 'x@x.test' }] });assert.doesNotMatch(html, /office lists/);assert.doesNotMatch(html, /name="lists"/);
  assert.doesNotMatch(F.core.confirmHtml({ on: true, email: 'x@x.test', wallets: [{ id: 'a', name: 'Alpha' }] }), /office lists/);
});
