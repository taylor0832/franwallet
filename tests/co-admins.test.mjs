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
