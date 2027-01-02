// From Payroll to the Gusto page and back, in a real browser, signed in as an owner of twelve stores, one of them closed.
// Made-up stores: every server call is answered here. Without a browser these tests say they were skipped.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { buildFixture, respond } from '../scripts/wallet-preview-fixture.mjs';

const root = new URL('../', import.meta.url), BACKEND = 'nlshvthmcnwuygaeague.supabase.co', need = createRequire(import.meta.url);
let chromium = null;try { ({ chromium } = need(process.env.PWP || 'playwright')); } catch { /* skipped below */ }
const skip = chromium ? false : 'no browser here';
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png' };
let server, browser, origin;
before(async () => {
  if (skip) return;
  server = http.createServer(async (q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1) || 'index.html';if (!/\.\w+$/.test(p)) p += '.html';try { const d = await readFile(new URL(p, root));r.writeHead(200, { 'content-type': TYPES[p.split('.').pop()] || 'application/octet-stream' }).end(d); } catch { r.writeHead(404).end(); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));origin = 'http://127.0.0.1:' + server.address().port;browser = await chromium.launch();
});
after(async () => { await browser?.close();server?.close(); });


const ID = 'aaaaaaaa-0000-4000-8000-000000000001', NAMES = ['Brentwood', 'Cedar Park', 'Elm Grove', 'Fairview', 'Goodyear', 'Harbor Point', 'Lakeview', 'Maple Street', 'Northside', 'Riverside', 'Southgate', 'Shutdown Lane'], id = (i) => 'bbbbbbbb-0000-4000-8000-0000000000' + String(i + 10), SHUT = 11;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), ago = (h) => new Date(Date.now() - h * 36e5).toISOString();
/** kind: ok, lost, or none (no Gusto at all, and payroll imported from someone else). saved: the store this browser last had open. */
async function tab({ kind = 'ok', saved = 'all', width = 1280 } = {}) {
  const fx = buildFixture(Date.now(), 'operating'), stores = NAMES.map((name, i) => ({ ...fx.wallet, id: id(i), name, member_id: ID }));fx.member = { ...fx.member, id: ID, email: 'owner@example.test' };fx.MEMBER = ID;fx.wallets = stores;
  const exp = Math.floor(Date.now() / 1000) + 86400, token = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: ID, role: 'authenticated', aud: 'authenticated', exp }) + '.test', user = { id: ID, aud: 'authenticated', role: 'authenticated', email: 'owner@example.test', app_metadata: {}, user_metadata: {}, created_at: fx.member.created_at };
  const on = kind !== 'none', gusto = { status: kind === 'ok' ? 'active' : on ? 'reauthorization_required' : 'not_connected', sign_in_again: kind === 'lost', wallets: stores.map((w, i) => ({ id: w.id, name: w.name, wallet_type: 'location', closed: i === SHUT })), companies: [], stores: on ? stores.map((w, i) => ({ wallet_id: w.id, company_uuid: 'c' + i, enabled_at: ago(200), last_success_at: ago(20), last_error: null, connected: kind === 'ok', closed: i === SHUT, newest_payday: '2027-01-08' })) : [], shared: [], next_refresh: ago(-60) };
  const context = await browser.newContext({ viewport: { width, height: 900 } }), page = await context.newPage(), errors = [];page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(([key, value, me, was]) => { if (sessionStorage.getItem('seeded')) return;sessionStorage.setItem('seeded', '1');sessionStorage.setItem('fran_session_landed:' + me, '1');localStorage.setItem('fran_tour_done:' + me, '1');localStorage.setItem('fran_name_prompted:' + me, '1');localStorage.setItem('fran_wallet_active_' + me, was);localStorage.setItem(key, value); }, ['sb-' + BACKEND.split('.')[0] + '-auth-token', JSON.stringify({ access_token: token, refresh_token: 't', token_type: 'bearer', expires_in: 86400, expires_at: exp, user }), ID, saved]);
  await page.route('**/*', async (route) => {
    const q = route.request(), u = new URL(q.url());if (u.origin === origin) return route.continue();
    if (/supabase-js/.test(u.pathname)) { const local = process.env.SUPABASE_JS;return local ? route.fulfill({ contentType: 'text/javascript', body: await readFile(local) }) : route.continue(); }if (u.hostname !== BACKEND) return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    let body = null;try { body = JSON.parse(q.postData() || 'null'); } catch { /* not JSON */ }
    const fn = u.pathname.split('/').pop(), w = stores.find((s) => s.id === body?.wallet_id), say = (answer) => route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(answer ?? {}) }).catch(() => {});
    if (u.pathname.startsWith('/auth/v1/user')) return say(user);if (u.pathname.startsWith('/auth/v1/')) return say({});
    if (fn === 'gusto-mcp-sync') return say(gusto);if (fn === 'store-team') return say({ wallets: [], stores: [] });
    if (body?.action === 'store_status') return say({ stores: stores.map((s, i) => ({ wallet_id: s.id, operating_status: i === SHUT ? 'closed' : 'operating' })) });if (body?.action === 'get_debt_schedule') return say({ loans: [], none: [] });
    if (fn === 'location' && body?.action === 'load') return say({ ...fx.location, records: fx.location.records.map((r) => r.kind === 'payroll' ? { ...r, data: { ...r.data, provider: kind === 'none' ? 'ADP' : 'Gusto' } } : r), wallet: { ...fx.location.wallet, id: w.id, name: w.name } });
    return say(respond(fx, { method: q.method(), path: u.pathname, query: u.searchParams, body }));
  });
  /** The page someone is really looking at, and for which stores. */
  const seen = () => page.evaluate(() => ({ on: document.querySelector('.page.active')?.id || null, all: WALLET_ID === 'all', store: WALLET_ID, lines: [...document.querySelectorAll('#fran-gusto-line')].filter((n) => n.offsetParent).map((n) => n.querySelector('p').textContent), wide: document.documentElement.scrollWidth - innerWidth }));
  const open = (path) => page.goto(origin + path, { waitUntil: 'load' }), settle = async () => { await page.waitForFunction(() => typeof ME !== 'undefined' && ME?.id && window.FranGusto && !document.getElementById('view-wallet').classList.contains('hidden'), null, { timeout: 15000 });await page.waitForTimeout(1500); };
  return { page, errors, seen, open, settle, close: async () => { await context.setOffline(true);await page.unrouteAll({ behavior: 'ignoreErrors' });await context.close(); } };
}
const line = '#fran-gusto-line button';

for (const width of [390, 1280]) test(`all stores at ${width}: Payroll has one Gusto line, its button opens the page, and Back returns to all-stores Payroll`, { skip }, async () => {
  for (const kind of ['ok', 'lost']) {
    const t = await tab({ kind, width, saved: id(2) });
    try {
      await t.open('/wallet.html?view=payroll&store=all');await t.settle();let s = await t.seen();
      assert.deepEqual([s.on, s.all], ['page-payroll', true]);assert.equal(s.lines.length, 1);assert.match(s.lines[0], kind === 'ok' ? /^Gusto refreshed .* at 11 stores\./ : /sign in again\. New payroll has stopped at 11 stores/);assert.ok(s.wide <= 0, 'nothing runs off the side');
      await t.page.click(line);await t.page.waitForFunction(() => document.getElementById('now') && !document.getElementById('now').hidden);assert.match(await t.page.textContent('#now-title'), kind === 'ok' ? /^All 11 stores are up to date$/ : /sign in again/);
      await t.page.click('#home');await t.settle();s = await t.seen();assert.deepEqual([s.on, s.all, s.lines.length], ['page-payroll', true, 1], 'back where they were');
      await t.page.evaluate(() => window.switchTab('home'));await t.page.waitForTimeout(300);assert.equal((await t.seen()).on, 'page-home', 'the menu still works afterwards');assert.deepEqual(t.errors, []);
    } finally { await t.close(); }
  }
});
test('one store: Back returns to that store’s Payroll, even when this browser last had another one open', { skip }, async () => {
  const t = await tab({ saved: 'all' });
  try {
    await t.open('/gusto-connect.html?store=' + id(3));await t.page.waitForFunction(() => !document.getElementById('now').hidden);await t.page.click('#home');await t.settle();
    const s = await t.seen();assert.deepEqual([s.on, s.store, s.lines.length], ['page-payroll', id(3), 1]);assert.doesNotMatch(t.page.url(), /store=/, 'a later reload does not switch stores');assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
});
test('a store paid through someone else is not told to connect Gusto, and an unknown store in the address is ignored', { skip }, async () => {
  const t = await tab({ kind: 'none', saved: id(1) });
  try {
    await t.open('/wallet.html?view=payroll');await t.settle();let s = await t.seen();assert.deepEqual([s.on, s.store, s.lines], ['page-payroll', id(1), []]);
    await t.open('/wallet.html?view=payroll&store=' + id(77));await t.settle();s = await t.seen();assert.equal(s.store, id(1));
  } finally { await t.close(); }
});
test('signing in without asking for a page still opens Home', { skip }, async () => {
  const t = await tab({});try { await t.open('/wallet.html');await t.settle();assert.equal((await t.seen()).on, 'page-home'); } finally { await t.close(); }
});
