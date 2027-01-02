// A brand-new owner in a real browser, with a made-up backend that remembers what was saved. Nothing leaves this computer
// except the public sign-in library; set SUPABASE_JS to a local copy of it when the network doesn't allow that.
import http from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { buildFixture, respond } from '../scripts/wallet-preview-fixture.mjs';
const root = new URL('../', import.meta.url), BACKEND = 'nlshvthmcnwuygaeague.supabase.co', ID = '00000000-0000-4000-8000-0000000000e1', EMAIL = 'jordan@example.test';
const TYPES = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', json: 'application/json', png: 'image/png' };
export let chromium = null;try { ({ chromium } = createRequire(import.meta.url)(process.env.PWP || 'playwright')); } catch { /* the tests say they were skipped */ }

export async function start() {
  const server = http.createServer(async (q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1);for (const t of !p || p.endsWith('/') ? [p + 'index.html'] : /\.\w+$/.test(p) ? [p] : [p + '.html', p + '/index.html']) try { const d = await readFile(new URL(t, root));return r.writeHead(200, { 'content-type': TYPES[t.split('.').pop()] || 'application/octet-stream' }).end(d); } catch { /* try the next name */ }r.writeHead(404).end(); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));const browser = await chromium.launch();
  return { browser, origin: 'http://127.0.0.1:' + server.address().port, close: async () => { await browser.close();server.close(); } };
}

/** One visitor. `db` is everything the backend has kept; `seed` starts them with a wallet that is already made. */
export async function visitor(S, { width = 390, seed = null } = {}) {
  const fx = buildFixture(Date.now(), 'empty'), db = { member: null, wallets: [], life: {}, loc: {} }, calls = [], errors = [], now = () => new Date().toISOString(), b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 86400, user = { id: ID, aud: 'authenticated', role: 'authenticated', email: EMAIL, app_metadata: {}, user_metadata: {}, created_at: now() };
  const session = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: ID, role: 'authenticated', aud: 'authenticated', exp })}.test`, refresh_token: 't', token_type: 'bearer', expires_in: 86400, expires_at: exp, user };
  const rec = (w, kind, key, data) => ({ id: `${kind}-${key}`, member_id: ID, wallet_id: w, kind, record_key: key, data, created_at: now(), updated_at: now() }), W = '00000000-0000-4000-8000-0000000000a1';
  if (seed) {
    db.member = { id: ID, email: EMAIL, name: 'Jordan Rivera', checklist: {}, created_at: now() };db.wallets.push({ id: W, member_id: ID, name: 'Rivera Ventures', state: 'UT', brand: 'Crumbl', created_at: now(), wallet_type: 'location', parent_wallet_id: null });
    db.life[W] = [rec(W, 'entity', 'entity', { name: '', onboarding_draft: true, stage: 'planning', operating_status: seed.stage, owners: [], ...seed.entity }), rec(W, 'readiness_profile', 'readiness_profile', { goal: 'maintain', stage: seed.stage }), rec(W, 'setup', 'setup', { parts: {}, order: [], stage: seed.stage, formed: seed.entity?.name ? 'yes' : 'no', finished: true, ...seed.setup })];
  }
  const context = await S.browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce' }), page = await context.newPage();page.setDefaultTimeout(8000);page.on('pageerror', (e) => errors.push(e.message));
  await context.route('**/*', async (r) => {
    const q = r.request(), u = new URL(q.url());if (u.origin === S.origin) return r.continue();
    if (/supabase-js/.test(u.pathname)) return process.env.SUPABASE_JS ? r.fulfill({ contentType: 'text/javascript', body: await readFile(process.env.SUPABASE_JS) }) : r.continue();
    if (u.hostname !== BACKEND) return r.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }, m = q.method(), p = u.pathname, fn = p.split('/').pop(), one = /object/.test(q.headers().accept || '');if (m === 'OPTIONS') return r.fulfill({ status: 204, headers });
    let body = null, a, status = 200;try { body = JSON.parse(q.postData() || 'null'); } catch { /* a file */ }
    const none = () => { status = 406;return { code: 'PGRST116', details: '0 rows', message: 'none' }; }, L = body?.wallet_id ? db.life[body.wallet_id] ??= [] : [];
    if (p === '/auth/v1/verify') a = session;
    else if (p === '/auth/v1/user') { if (m === 'PUT') Object.assign(user.user_metadata, body.data || {});a = user; }
    else if (p.startsWith('/auth/')) a = p.includes('token') ? session : {};
    else if (p === '/rest/v1/members') { if (m === 'POST') db.member = { checklist: {}, name: null, brand: null, founding: false, created_at: now(), wallet_name: null, ...body };if (m === 'PATCH') Object.assign(db.member || {}, body);a = one ? db.member || none() : db.member ? [db.member] : []; }
    else if (p === '/rest/v1/wallets') { if (m === 'POST') { const n = { wallet_type: 'location', parent_wallet_id: null, created_at: now(), ...body };db.wallets.push(n);a = one ? n : [n]; } else { const id = (u.searchParams.get('id') || '').replace('eq.', ''), l = db.wallets.filter((x) => !id || x.id === id);if (m === 'PATCH') l.forEach((x) => Object.assign(x, body));a = one ? l[0] || none() : l; } }
    else if (p.startsWith('/rest/')) a = one ? null : [];
    else if (fn === 'lifecycle' && body.action === 'load') a = { records: L, northwest: fx.lifecycle.northwest, drive: {}, lender_network_connected: false };
    else if (fn === 'lifecycle' && ['save', 'readiness_profile'].includes(body.action)) { const k = body.kind || 'readiness_profile', i = L.findIndex((x) => x.kind === k), n = rec(body.wallet_id, k, k, body.data);if (i < 0) L.push(n);else L[i] = n;a = { record: n, ok: true }; }
    else if (fn === 'lifecycle') a = {};
    else if (fn === 'location' && body?.action === 'load') a = { ...fx.location, wallet: { ...db.wallets.find((x) => x.id === body.wallet_id), member_id: ID }, records: db.loc[body.wallet_id] || [], banks: db.bank || [], books: [] };
    else if (fn === 'plaid' && body?.action === 'exchange') { db.bank = [{ item_id: 'i1', wallet_id: body.wallet_id, member_id: ID, institution: 'First Bank', accounts: [{ id: 'a1', name: 'Business Checking', mask: '1234', type: 'depository', available: 18250, current: 18250 }], hidden_accounts: [], last_synced: new Date().toISOString() }];a = { accounts: 1 }; }
    else if (fn === 'plaid' && body?.action === 'create_link_token') a = { link_token: 'made-up' };
    else if (fn === 'location' && body?.action === 'upload_url') a = { path: 'x/' + body.name, token: 't' };
    else if (fn === 'location' && body?.action === 'finish_upload') { (db.loc[body.wallet_id] ??= []).push(rec(body.wallet_id, 'document', body.name, { name: body.name, category: body.category, ingestion: { status: 'ready', readable_units: 1, total_units: 1 } }));a = { ok: true }; }
    else if (fn === 'location' && body?.action === 'import') { const l = db.loc[body.wallet_id] ??= [], fresh = body.rows.filter((x) => !l.some((y) => y.kind === body.kind && y.data.reference === x.reference));l.push(...fresh.map((x) => rec(body.wallet_id, body.kind, x.reference, x)));a = { saved: fresh.length, skipped: body.rows.length - fresh.length }; }
    else if (fn === 'contributors') a = { grant: { id: 'g1' }, url: 'https://franwallet.com/r?x=1' };
    else if (fn === 'store-team' || fn === 'wallet-admins') a = { stores: [], wallets: [], co_admins: [] };
    else a = respond(fx, { method: m, path: p, query: u.searchParams, body });
    if (body?.action && body.action !== 'load') calls.push({ fn, ...body });
    return r.fulfill({ status, headers, contentType: 'application/json', body: JSON.stringify(a ?? (one ? null : {})) });
  });
  return { context, page, db, calls, errors, W, done: async () => { await context.unrouteAll({ behavior: 'ignoreErrors' });await context.close(); } };
}
export async function signIn(S, page, query = '') {
  await page.goto(S.origin + '/wallet' + query);await page.fill('#signin-email', EMAIL);await page.click('#signin-btn');await page.fill('#signin-code', '12345678');await page.click('#signin-code-form button');
}
/** What no screen in setup may have: a dropdown, a fold, or anything wider than the window. */
export const audit = (page) => page.evaluate(() => { const top = document.querySelector('dialog[open]'), seen = (s) => [...document.querySelectorAll(s)].filter((e) => (!top || top.contains(e)) && e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 1).length;return { menus: seen('select'), folds: seen('details,summary'), wide: document.documentElement.scrollWidth > innerWidth + 1 }; });
