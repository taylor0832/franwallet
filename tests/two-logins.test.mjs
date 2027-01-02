// Two people, one after the other, in the same browser tab. Nothing the first one read may reach the second:
// not on screen, not in the page behind it, not in the page's memory, and not in what the tab stores.
// Made-up people and stores: every server call is answered here. Without a browser these tests say they were skipped.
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

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
/** cash marks one person's figures, so a number can be traced to whose it is. */
function person(id, names, cash, limited = false) {
  const fx = buildFixture(Date.now(), 'operating'), stores = Object.entries(names).map(([i, name]) => ({ ...fx.wallet, id: i, name, member_id: id }));
  fx.member = { ...fx.member, id, email: id.slice(0, 4) + '@example.test', name: limited ? null : fx.member.name };fx.MEMBER = id;
  const team = limited ? stores.map((w) => ({ id: w.id, name: w.name, brand: w.brand, state: w.state, wallet_type: 'location', access_role: 'operations' })) : [];fx.wallets = limited ? [] : stores;
  const exp = Math.floor(Date.now() / 1000) + 86400, token = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: id, role: 'authenticated', aud: 'authenticated', exp }) + '.test';
  const user = { id, aud: 'authenticated', role: 'authenticated', email: fx.member.email, app_metadata: {}, user_metadata: {}, created_at: fx.member.created_at };
  return { id, fx, team, names, cash, limited, token, user, session: { access_token: token, refresh_token: 't', token_type: 'bearer', expires_in: 86400, expires_at: exp, user } };
}
const first = () => person('aaaaaaaa-0000-4000-8000-000000000001', { s1: 'Lakeview', s2: 'Northside', s3: 'Eastgate', s4: 'Harbor' }, 7654321);
const NEXT = { 'another owner': () => person('cccccccc-0000-4000-8000-000000000003', { c1: 'Otterpark', c2: 'Pinewood' }, 1212), 'a limited login': () => person('bbbbbbbb-0000-4000-8000-000000000002', { s1: 'Lakeview', s2: 'Northside' }, 0, true) };

async function tab(people) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } }), page = await context.newPage(), late = { ms: 0 };let now = people[0];
  await page.addInitScript(([key, value, ids]) => { for (const id of ids) { localStorage.setItem('fran_tour_done:' + id, '1');localStorage.setItem('fran_name_prompted:' + id, '1');localStorage.setItem('fran_wallet_active_' + id, 'all'); }if (sessionStorage.getItem('seeded')) return;sessionStorage.setItem('seeded', '1');localStorage.setItem(key, value); }, ['sb-' + BACKEND.split('.')[0] + '-auth-token', JSON.stringify(people[0].session), people.map((p) => p.id)]);
  await page.route('**/*', async (route) => {
    const q = route.request(), u = new URL(q.url());if (u.origin === origin) return route.continue();
    if (/supabase-js/.test(u.pathname)) { const local = process.env.SUPABASE_JS;return local ? route.fulfill({ contentType: 'text/javascript', body: await readFile(local) }) : route.continue(); }if (u.hostname !== BACKEND) return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    let body = null;try { body = JSON.parse(q.postData() || 'null'); } catch { /* not JSON */ }
    const auth = q.headers().authorization, me = people.find((p) => auth?.includes(p.token)) || now, fn = u.pathname.split('/').pop(), id = body?.wallet_id, name = me.names[id], say = (answer, status = 200) => route.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(answer ?? {}) }).catch(() => {});
    if (u.pathname.startsWith('/auth/v1/user')) return say(me.user);if (u.pathname.startsWith('/auth/v1/')) return say({});
    if (fn === 'store-team') return say(body.action === 'mine' ? { wallets: me.team } : { stores: [] });
    if (body?.action === 'portfolio_summary') { if (late.ms) await new Promise((r) => setTimeout(r, late.ms));if (!name || me.limited) return say({ error: 'Store not found.' }, 403);const s = structuredClone(respond(me.fx, { method: 'POST', path: u.pathname, query: u.searchParams, body }).summary);s.cash = me.cash;for (const a of s.accounts || []) a.available = a.current = me.cash;return say({ summary: s }); }
    if (body?.action === 'get_debt_schedule') return say({ loans: [], none: [] });if (body?.action === 'store_status') return say({ stores: [] });
    if (fn === 'location' && body?.action === 'load') return say({ ...me.fx.location, wallet: { ...me.fx.location.wallet, id, name } });
    return say(respond(me.fx, { method: q.method(), path: u.pathname, query: u.searchParams, body }));
  });
  const ready = async (p) => { await page.waitForFunction((id) => typeof ME !== 'undefined' && ME?.id === id && window.FranPortfolio, p.id, { timeout: 15000 });await page.waitForLoadState('load'); };
  /** Everything the tab holds: the whole page, hidden parts too, the store answers in memory, and its storage. */
  const holds = () => page.evaluate(() => ({ memory: window.FranPortfolio.peek().rows.map((r) => [r.wallet.name, JSON.stringify(r.summary || null)]), page: [...document.body.querySelectorAll('*')].filter((e) => !['SCRIPT', 'STYLE'].includes(e.tagName)).flatMap((e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim())).filter(Boolean).join(' | '), stored: [...Object.entries({ ...sessionStorage }), ...Object.entries({ ...localStorage })].map(([k, v]) => k + '=' + v) }));
  /** Signed out, and the page has started over (the mark set before is gone). */
  const signedOut = async () => { await page.waitForFunction(() => !window.beforeSignOut && typeof ME !== 'undefined' && !ME && window.FranPortfolio, null, { timeout: 15000 });await page.waitForLoadState('load');await page.waitForTimeout(300); };
  return { page, late, ready, holds, signedOut, as: (p) => { now = p; }, close: async () => { await context.setOffline(true);await page.unrouteAll({ behavior: 'ignoreErrors' });await context.close(); } };
}
const TRACES = (next) => [/7,?654,?321/, /30,?617,?284/, /30\.6M/, ...['Lakeview', 'Northside', 'Eastgate', 'Harbor'].filter((n) => !Object.values(next.names).includes(n)).map((n) => new RegExp(n))];
function clean(held, next, when) {
  const trace = TRACES(next), found = (text) => trace.filter((r) => r.test(text)).map((r) => { const m = r.exec(text);return text.slice(Math.max(0, m.index - 60), m.index + 40); });
  assert.deepEqual(found(JSON.stringify(held.memory)), [], when + ': the page’s memory');assert.deepEqual(held.stored.filter((v) => found(v).length || v.startsWith('fran_pf_keep_aaaaaaaa')), [], when + ': what the tab stores');assert.deepEqual(found(held.page), [], when + ': the page');
}
for (const [who, make] of Object.entries(NEXT)) for (const [how, route] of [['after signing out on Home', 'home'], ['after signing out on the dashboard', 'dashboard'], ['with no sign-out between, on Home', 'home']]) test(`an owner, then ${who}, ${how}: nothing of the first owner’s is left in the tab`, { skip }, async () => {
  const a = first(), b = make(), s = await tab([a, b]);try {
    await s.page.goto(origin + '/wallet.html');await s.ready(a);await s.page.evaluate((r) => window.switchTab(r), route);
    await s.page.waitForFunction(() => !window.FranPortfolio.peek().loading && window.FranPortfolio.peek().rows.length === 4, null, { timeout: 15000 });await s.page.waitForFunction(() => Object.keys(sessionStorage).some((k) => k.startsWith('fran_pf_keep_aaaaaaaa')), null, { timeout: 8000 });
    assert.match(JSON.stringify((await s.holds()).memory), /7654321/, 'the first owner’s figures were there to begin with');
    if (/^after/.test(how)) { await s.page.evaluate(() => { window.beforeSignOut = true;document.getElementById('signout').click(); });await s.signedOut();const out = await s.holds();assert.deepEqual(out.memory, [], 'signed out: memory');clean(out, b, 'signed out, before anyone else signs in');assert.ok(await s.page.isVisible('#signin-form'), 'the sign-in screen shows'); }
    s.as(b);s.late.ms = 1500;await s.page.evaluate((x) => { sb.auth.setSession({ access_token: x.access_token, refresh_token: 't' }); }, b.session);await s.ready(b);await s.page.waitForTimeout(600);
    clean(await s.holds(), b, 'while the next person’s stores are still being read');
    await s.page.evaluate((r) => window.switchTab(r), route);s.late.ms = 0;
    if (!b.limited) { await s.page.waitForFunction(() => !window.FranPortfolio.peek().loading && window.FranPortfolio.peek().rows.length === 2, null, { timeout: 15000 });await s.page.waitForTimeout(3000); } else await s.page.waitForTimeout(2500);
    const held = await s.holds();clean(held, b, 'once they are read');if (!b.limited) assert.deepEqual(held.memory.map(([n]) => n), ['Otterpark', 'Pinewood']);
  } finally { await s.close(); }
});
test('a store answer still on its way when the owner signs out is dropped, not given to the next person', { skip }, async () => {
  const a = first(), b = NEXT['another owner'](), s = await tab([a, b]);try {
    s.late.ms = 1500;await s.page.goto(origin + '/wallet.html');await s.ready(a);await s.page.evaluate(() => window.switchTab('home'));await s.page.waitForTimeout(300);
    await s.page.evaluate(() => { window.beforeSignOut = true;document.getElementById('signout').click(); });await s.signedOut();s.as(b);await s.page.evaluate((x) => { sb.auth.setSession({ access_token: x.access_token, refresh_token: 't' }); }, b.session);await s.ready(b);
    await s.page.waitForFunction(() => !window.FranPortfolio.peek().loading && window.FranPortfolio.peek().rows.length === 2, null, { timeout: 15000 });await s.page.waitForTimeout(3000);clean(await s.holds(), b, 'after the late answers');
  } finally { await s.close(); }
});
