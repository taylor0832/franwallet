// Opens the data rooms the way an owner does: signed in, in a real browser, from the menu. Made-up stores only.
// Every server call is answered here. Needs Playwright (set PWP) and, offline, a local copy of the sign-in library (set SUPABASE_JS).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { buildFixture, respond } from '../scripts/wallet-preview-fixture.mjs';
import { demoStores, DAY } from '../scripts/data-room-demo.mjs';

const root = new URL('../', import.meta.url), need = createRequire(import.meta.url), BACKEND = 'nlshvthmcnwuygaeague.supabase.co', NOW = Date.parse(DAY + 'T17:00:00Z');
let chromium = null;try { ({ chromium } = need(process.env.PWP || 'playwright')); } catch { /* skipped below */ }
const skip = chromium ? false : 'no browser here', TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png' };
let server, browser, origin;
before(async () => {
  if (skip) return;
  server = http.createServer(async (q, r) => { const p = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1);try { const d = await readFile(new URL(p, root));r.writeHead(200, { 'content-type': TYPES[p.split('.').pop()] || 'application/octet-stream' });r.end(d); } catch { r.writeHead(404);r.end(); } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));origin = 'http://127.0.0.1:' + server.address().port;browser = await chromium.launch();
});
after(async () => { await browser?.close();server?.close(); });

async function signedIn(width) {
  const fx = buildFixture(NOW, 'operating'), stores = demoStores(), by = new Map(stores.map((s) => [s.wallet.id, s])), sent = [], errors = [];
  fx.wallets = stores.map((s) => ({ ...fx.wallet, ...s.wallet }));
  const context = await browser.newContext({ viewport: { width, height: 900 } }), page = await context.newPage();page.on('pageerror', (e) => errors.push(e.stack || e.message));
  await page.clock.setFixedTime(NOW);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url'), exp = Math.floor(NOW / 1000) + 86400, token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: fx.MEMBER, role: 'authenticated', aud: 'authenticated', exp })}.test`;
  const user = { id: fx.MEMBER, aud: 'authenticated', role: 'authenticated', email: fx.member.email, app_metadata: {}, user_metadata: {}, created_at: fx.member.created_at };
  await page.addInitScript(([key, value, id]) => { if (localStorage.getItem(key)) return;localStorage.setItem(key, value);localStorage.setItem('fran_tour_done:' + id, '1');localStorage.setItem('fran_name_prompted:' + id, '1');localStorage.setItem('fran_wallet_active_' + id, 'all'); }, ['sb-' + BACKEND.split('.')[0] + '-auth-token', JSON.stringify({ access_token: token, refresh_token: 'test', token_type: 'bearer', expires_in: 86400, expires_at: exp, user }), fx.MEMBER]);
  await page.route('**/*', async (route) => {
    const q = route.request(), u = new URL(q.url());if (u.origin === origin) return route.continue();
    if (/(^|\.)jsdelivr\.net$/.test(u.hostname)) { const local = process.env.SUPABASE_JS;return local && /supabase-js/.test(u.pathname) ? route.fulfill({ contentType: 'text/javascript', body: await readFile(local, 'utf8') }) : route.continue(); }
    if (u.hostname !== BACKEND) return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    let body = null;try { body = JSON.parse(q.postData() || 'null'); } catch { /* not JSON */ }
    const fn = u.pathname.split('/').pop(), s = by.get(body?.wallet_id);sent.push([fn, body?.action]);let answer;
    if (fn === 'wallet-finance' && body?.action === 'store_status') answer = { stores: [] };
    else if (s && fn === 'location' && body.action === 'load') { const base = await respond(fx, { method: 'POST', path: u.pathname, query: u.searchParams, body });answer = { ...(base || {}), ...s.location, wallet: { ...fx.wallet, ...s.wallet } }; }
    else if (s && fn === 'location' && body.action === 'portfolio_summary') { const base = await respond(fx, { method: 'POST', path: u.pathname, query: u.searchParams, body }) || {};answer = { ...base, summary: { ...(base.summary || {}), pay: { ...(base.summary?.pay || {}), through: '2027-01-01' } } }; } // the live shape: pay sits inside summary
    else if (s && fn === 'lifecycle' && body.action === 'load') answer = { ...(await respond(fx, { method: 'POST', path: u.pathname, query: u.searchParams, body }) || {}), ...s.life };
    else if (s && fn === 'lifecycle' && body.action === 'readiness_profile') { s.life.records.push({ id: s.wallet.id + 'g', kind: 'readiness_profile', data: body.data });answer = {}; }
    else if (s && fn === 'lifecycle' && body.action === 'readiness_evidence') { // the live rule: no answer is kept for a store with no goal on file
      if (!s.life.records.some((r) => r.kind === 'readiness_profile')) return route.fulfill({ status: 400, contentType: 'application/json', headers, body: JSON.stringify({ error: 'Choose your readiness goal first.' }) });
      s.life.records = s.life.records.filter((r) => r.kind !== 'readiness_evidence' || r.record_key !== body.requirement).concat({ id: 'v' + body.requirement, kind: 'readiness_evidence', record_key: body.requirement, data: { ...body.data, next_review: '2027-12-01' } });answer = {};
    }
    else answer = await respond(fx, { method: q.method(), path: u.pathname, query: u.searchParams, body });
    return route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(answer ?? {}) });
  });
  await page.goto(origin + '/wallet.html', { waitUntil: 'load' });
  return { page, sent, errors, close: async () => { await context.setOffline(true);await page.unrouteAll({ behavior: 'ignoreErrors' });await context.close(); } };
}

for (const width of [390, 1280]) test(`signed in at ${width} wide, the menu opens every store, a square opens that paper, and the way back works`, { skip }, async () => {
  const { page, sent, errors, close } = await signedIn(width), seen = {};
  try {
    await page.waitForFunction(() => window.FranHome && document.querySelector('.page.active') && !document.getElementById('view-wallet').classList.contains('hidden'), null, { timeout: 15000 });
    await page.evaluate(() => [...document.querySelectorAll('.sidebar [data-page="documents"]')].find((b) => /data room/i.test(b.textContent)).click());
    await page.waitForSelector('.page.active .rmv-board', { timeout: 15000 });
    assert.match(await page.locator('#bank-room h1').innerText(), /1 of 6 stores are ready for a lender/);
    assert.equal(await page.locator('.rmv-board td button').count(), 60);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'the page scrolls sideways');
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/real-board-${width}.png`, fullPage: true });
    await page.waitForFunction(() => { const c = [...document.querySelectorAll('.rmv-cell[data-a$=":labor"]')];return c.length === 6 && c.every((b) => /through Jan 1, 2027/.test(b.getAttribute('aria-label'))); }, null, { timeout: 15000 });
    await page.click('[data-a="harbor:franchise"]');await page.waitForSelector('.page.active [data-k="bring"]', { timeout: 15000 });
    assert.match(await page.locator('#bank-room h1').innerText(), /Franchise agreement/);
    // The email page may or may not be open to this sign-in. Either way the button must do something a person can see.
    if (await page.locator('#bank-room [data-k="email"]').count()) { await page.click('#bank-room [data-k="email"]');await page.waitForFunction(() => document.querySelector('.page.active')?.id !== 'page-documents' || /mailbox/.test(document.querySelector('#bank-room .bkr-note')?.textContent || ''), null, { timeout: 8000 });seen.email = await page.evaluate(() => document.querySelector('.page.active').id);if (seen.email !== 'page-documents') { await page.evaluate(() => window.switchTab('documents'));await page.waitForSelector('#bank-room h1'); } }
    await page.click('#bank-room [data-k="tab"][data-a="home"]');assert.match(await page.locator('#bank-room h1').innerText(), /Harbor has 5 of 10 papers ready/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, 'the room scrolls sideways');
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/real-room-${width}.png`, fullPage: true });
    await page.click('#bank-room [data-k="everystore"]');await page.waitForSelector('.page.active .rmv-board');
    if (process.env.SHOTS) console.log('email button led to', seen.email || 'no button');
    assert.deepEqual(errors, []);
    assert.ok(!sent.some(([, a]) => ['publish', 'readiness_evidence', 'finish_upload', 'revoke'].includes(a)), 'looking around saved or shared something');
  } finally { await close(); }
});

test('a store that never chose a goal can still confirm a saved paper', { skip }, async () => {
  const { page, sent, errors, close } = await signedIn(1280);
  try {
    await page.waitForFunction(() => window.FranHome && document.querySelector('.page.active') && !document.getElementById('view-wallet').classList.contains('hidden'), null, { timeout: 15000 });
    await page.evaluate(() => [...document.querySelectorAll('.sidebar [data-page="documents"]')].find((b) => /data room/i.test(b.textContent)).click());
    await page.waitForSelector('.page.active .rmv-board', { timeout: 15000 });
    await page.click('[data-a="mill-creek:insurance"]');await page.waitForSelector('.page.active #bank-room [data-k="right"]', { timeout: 15000 });
    await page.click('#bank-room [data-k="right"]');
    await page.waitForFunction(() => !document.querySelector('#bank-room [data-k="right"]') || document.querySelector('#bank-room .bkr-note')?.textContent, null, { timeout: 15000 });
    assert.doesNotMatch(await page.locator('#bank-room').innerText(), /readiness goal/i);
    const order = sent.filter(([f, a]) => f === 'lifecycle' && /^readiness_(profile|evidence)$/.test(a)).map(([, a]) => a);
    assert.deepEqual(order, ['readiness_profile', 'readiness_evidence']);
    assert.deepEqual(errors, []);
  } finally { await close(); }
});
