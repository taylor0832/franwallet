// The store team on the page: which wallets are theirs, what an unread figure looks like, and what an owner sees first. Made-up data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), window = {}, calls = [];
const context = vm.createContext({ window, Intl, Date, setTimeout, SUPABASE_URL: 'https://x.test', SUPABASE_ANON_KEY: 'k', sb: { auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } }, fetch: async (url, o) => { calls.push([url, JSON.parse(o.body)]);return { ok: true, json: async () => ({ summary: {} }) }; } });
vm.runInContext(read('fran-store-team.js'), context);
const F = window.FranStoreTeam, plain = (v) => JSON.parse(JSON.stringify(v));
const own = { id: 'a', name: 'Alpha' }, limited = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Crumbl — Beta' }];
const sold = (n) => ({ net_sales: n, missing: [] }), today = '2026-12-30'; // a Wednesday; the work week began Saturday Dec 26

test('a store someone was named on never widens or replaces access they already have', () => {
  const list = plain(F.merge([own], limited));
  assert.deepEqual(list, [own, { id: 'b', name: 'Crumbl — Beta', access_role: 'operations' }]);
  assert.equal(F.only(list), false);assert.equal(F.only(F.merge([], limited)), true);assert.equal(F.only([]), false);
  assert.equal(F.isStore(list, 'a'), false);assert.equal(F.isStore(list, 'b'), true);
});
test('a store is read through the limited service, never the full wallet', async () => {
  const code = read('fran-portfolio.js').match(/async function request\(id,token\)[^\n]*/)[0];context.WALLETS = F.merge([own], limited);calls.length = 0;
  await vm.runInContext(code + ';(async()=>{await request("a","t");await request("b","t");})()', context);
  assert.deepEqual(calls.map(([u, b]) => [u.split('/').pop(), b.action, b.wallet_id]), [['location', 'portfolio_summary', 'a'], ['store-team', 'portfolio_summary', 'b']]);
});
test('a figure that was not read says so, and is never shown as zero', () => {
  const day = (date, worked, scheduled) => ({ date, worked_hours: worked, scheduled_hours: scheduled });
  const x = { sales: { periods: { yesterday: { end: '2026-12-29' }, week_to_date: { start: '2026-12-27' }, month_to_date: { start: '2026-12-01' } }, total: { yesterday: { net_sales: null, partial: true }, week_to_date: { net_sales: 10, partial: false }, month_to_date: { net_sales: 10, partial: false } }, stores: [{ wallet_id: 'b', store: 'Crumbl — Beta', yesterday: sold(null), week_to_date: sold(10), month_to_date: sold(10), days: [] }] }, labor: { stores: [{ wallet_id: 'b', store: 'Crumbl — Beta', days: [day('2026-12-25', 99, 99), day('2026-12-26', 5, 6), day('2026-12-31', null, 7)] }] }, issues: null };
  const [row] = plain(F.core.table(x, today));
  assert.deepEqual([row.hours.worked, row.hours.scheduled, row.issues], [5, 13, null]);
  const html = F.core.storesHtml(x, today);
  assert.match(html, /Not saved/);assert.match(html, /Not checked/);assert.match(html, /Store issues couldn’t be read just now/);assert.doesNotMatch(html, /\$0|Nothing to sort out/);
  assert.match(F.core.storesHtml({ ...x, labor: null }, today), /Hours this week<\/small>Not read</);
});
test('the store with the most to sort out comes first, and names are escaped', () => {
  const issues = { stores: [{ wallet_id: 'a', store: 'Alpha', issues: [] }, { wallet_id: 'b', store: '<b>Beta', issues: [{ kind: 'missed_clock_out', what: '1 missed clock-out', next_step: 'Fix it.', people: [{ name: '<i>Kim', date: '2026-12-29' }] }] }] };
  assert.deepEqual(plain(F.core.table({ issues }, today)).map((r) => r.id), ['b', 'a']);
  const html = F.core.storesHtml({ issues, at: 'b' }, today);assert.match(html, /&lt;i&gt;Kim, Dec 29/);assert.doesNotMatch(html, /<b>Beta|<i>Kim/);
});
test('an owner sees what the person will and won’t see, and that no email is sent, before giving access', () => {
  const stores = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }], view = { stores, people: [{ wallet_id: 'a', email: 'x@example.test' }, { wallet_id: 'gone', email: 'y@example.test' }] };
  assert.deepEqual(plain(F.core.people(view)), [{ email: 'x@example.test', stores: [{ ...stores[0], pay: false }], pay: [] }]);
  const add = F.core.peopleHtml(view, { step: 'check', change: { on: true, email: 'x@example.test', stores } }), remove = F.core.peopleHtml(view, { step: 'check', change: { on: false, email: 'x@example.test', stores: [stores[0]] } });
  for (const t of ['All 2 stores', 'Loans and bills', 'What anyone is paid', 'No email is sent']) assert.ok(add.includes(t), t);
  assert.match(remove, /Remove x@example\.test\?/);assert.match(remove, /They lose access right away/);
  assert.doesNotMatch(add, /each person is paid/);
  const paid = F.core.peopleHtml(view, { step: 'check', change: { on: true, pay: true, email: 'x@example.test', stores } });assert.match(paid, /What each person is paid/);assert.match(paid, /Taxes, deductions and take-home pay/);assert.doesNotMatch(paid, /What anyone is paid/);
  assert.match(F.core.peopleHtml(view, {}), /Doesn’t see pay/);assert.match(F.core.peopleHtml({ stores, people: [{ wallet_id: 'a', email: 'x@example.test', sees_pay: true }, { wallet_id: 'b', email: 'x@example.test', sees_pay: false }] }, {}), /Sees what each person is paid at Alpha</);
  for (const html of [add, remove, F.core.peopleHtml(view, {}), F.core.peopleHtml(view, { step: 'add' })]) assert.doesNotMatch(html, /<select|<details|<summary/);
});
test('pay shows only when it is part of the login, one payday at a time, and a missing figure is not zero', () => {
  const issues = { stores: [{ wallet_id: 'b', store: 'Beta', issues: [] }] }, person = { name: '<i>Kim', regular_hours: 30, overtime_hours: null, gross_pay: 612.5, tips: null }, pay = { payrolls: [{ payday: '2026-12-24', period_start: '2026-12-12', period_end: '2026-12-18', people: [person] }, { payday: '2026-12-18', period_start: '2026-12-05', period_end: '2026-12-11', people: [{ ...person, gross_pay: 99 }] }] };
  assert.doesNotMatch(F.core.storesHtml({ issues, at: 'b', pay }, today), /Pay by person|612/);
  const html = F.core.storesHtml({ issues, at: 'b', pays: true, pay }, today);assert.match(html, /\$612\.50/);assert.match(html, /Not listed/);assert.match(html, /&lt;i&gt;Kim/);assert.doesNotMatch(html, /\$99|\$0/);
  assert.match(F.core.storesHtml({ issues, at: 'b', pays: true, pay, payday: '2026-12-182026-12-05' }, today), /\$99\.00/);assert.match(F.core.storesHtml({ issues, at: 'b', pays: true, pay: null }, today), /couldn’t be read/);
});
test('the button on a limited Home names their stores, not the dashboard they don’t have', () => {
  const src = readFileSync(new URL('../fran-home.js', import.meta.url), 'utf8');
  assert.match(src, /x\.runs && !x\.preview \? B\('board', 'Open your stores', 'plain', 'data-route="stores"'\)/);
});
test('the new Today is not for a limited login: a saved page or ?view=now opens Home instead', () => {
  const src = readFileSync(new URL('../fran-work.js', import.meta.url), 'utf8');
  assert.match(src, /FranStoreTeam\?\.only\(WALLETS\)/);assert.match(src, /if \(!id \|\| team\(\)\) return false;/);
  const html = readFileSync(new URL('../wallet.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('fran-store-team.js') < html.indexOf('fran-work.js'));assert.ok(html.indexOf('FranStoreTeam.attach()') > html.indexOf('src="fran-home.js'));
});
