#!/usr/bin/env node
// Signed-in wallet preview on invented sample data, for before/after screenshots of page changes.
// It serves this folder locally, answers every backend call from scripts/wallet-preview-fixture.mjs,
// and never contacts the real backend, so no real store's numbers can end up in a screenshot.
//
//   node scripts/wallet-preview.mjs --out /tmp/shots --views banking,plan,debt [--variant empty] [--width 1280] [--full] [--click '<selector>'] [--slow routines=6000]
//   sunday-review opens the Sunday labor review.
//   A view may carry a step after a colon: banking:accounts clicks the Finance "accounts" tab.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildFixture, respond } from './wallet-preview-fixture.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i < 0 ? fallback : process.argv[i + 1] ?? true; };
const out = path.resolve(String(arg('out', path.join(root, '.preview-shots'))));
const views = String(arg('views', 'dashboard,banking')).split(',').filter(Boolean);
const width = Number(arg('width', 1280)), height = Number(arg('height', 900));
const variant = String(arg('variant', 'operating')), full = process.argv.includes('--full'), tag = String(arg('tag', '')), click = arg('click', '');
// --slow routines=6000 holds one backend function's answers back, to look at loading states.
const [slowFn, slowMs] = String(arg('slow', '')).split('=');
const BACKEND = 'nlshvthmcnwuygaeague.supabase.co';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.inc': 'text/html' };

const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  if (!path.extname(p)) p += '.html';
  const file = path.join(root, p);
  if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
  try { const data = await readFile(file); res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(data); }
  catch { res.writeHead(404).end('not found'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = 'http://127.0.0.1:' + server.address().port;

const { chromium } = await import('playwright');
// Uses Playwright's own browser when it is installed, otherwise a headless copy of installed Chrome with a throwaway profile.
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Number(arg('scale', 2)) });
const fx = buildFixture(Date.now(), variant);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: fx.MEMBER, email: fx.member.email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400 }) + '.preview';
const session = { access_token: token, refresh_token: 'preview', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400,
  user: { id: fx.MEMBER, aud: 'authenticated', role: 'authenticated', email: fx.member.email, app_metadata: {}, user_metadata: {}, created_at: fx.member.created_at } };
await context.addInitScript(([key, value, memberId, walletId]) => {
  localStorage.setItem(key, value);
  localStorage.setItem('fran_tour_done:' + memberId, '1'); localStorage.setItem('fran_name_prompted:' + memberId, '1');
  localStorage.setItem('fran_wallet_active_' + memberId, walletId);
}, ['sb-' + BACKEND.split('.')[0] + '-auth-token', JSON.stringify(session), fx.MEMBER, fx.ACTIVE || fx.WALLET]);

const unknown = new Set();
await context.route('**/*', async (route) => {
  const req = route.request(), url = new URL(req.url());
  if (url.origin === origin) return route.continue();
  if (url.hostname === BACKEND) {
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    let body = null; try { body = JSON.parse(req.postData() || 'null'); } catch { /* not JSON */ }
    const answer = respond(fx, { method: req.method(), path: url.pathname, query: url.searchParams, body });
    if (answer && typeof answer === 'object' && !Array.isArray(answer) && !Object.keys(answer).length) unknown.add(req.method() + ' ' + url.pathname + (body?.action ? ' ' + body.action : ''));
    if (slowFn && url.pathname.endsWith('/' + slowFn)) await new Promise((r) => setTimeout(r, slowMs));
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(answer) });
  }
  // Where the CDN is blocked, SUPABASE_JS points at a local copy of the client, as in the tests.
  if (process.env.SUPABASE_JS && /supabase-js/.test(url.pathname)) return route.fulfill({ contentType: 'text/javascript', body: await readFile(process.env.SUPABASE_JS) });
  // The supabase client and fonts load from their CDNs; analytics and everything else stay off.
  if (/(^|\.)jsdelivr\.net$|(^|\.)googleapis\.com$|(^|\.)gstatic\.com$/.test(url.hostname)) return route.continue();
  return route.abort();
});

mkdirSync(out, { recursive: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200) + (process.env.PREVIEW_DEBUG ? '\n' + String(e.stack).slice(0, 900) : '')));
for (const spec of views) {
  const [view, step] = spec.split(':');
  await page.goto(origin + '/wallet.html?view=' + (view === 'sunday-review' ? 'payroll&labor=1&review=1&week=2027-03-08' : view), { waitUntil: 'load' });
  await page.waitForSelector('#view-wallet:not(.hidden)', { timeout: 15000 }).catch(() => errors.push(view + ': wallet never appeared'));
  await page.waitForTimeout(2500);
  // The all-stores wallet opens on Home whatever the address says, so go to the page asked for.
  if (fx.ACTIVE === 'all' && !['home', 'today'].includes(view)) { await page.evaluate((v) => window.switchTab?.(v), view); await page.waitForTimeout(1500); }
  // Ask your Wallet opens through its own launcher, not from the address.
  if (view === 'ask') { await page.evaluate(() => window.openFranAskWorkspace?.()); await page.waitForTimeout(1500); }
  if (step) { const sel = '[data-pf-sub="' + step + '"], [data-fin-view="' + step + '"], [data-workspace="' + step + '"], [data-company-view="' + step + '"]';
    const hit = await page.evaluate((q) => { const el = [...document.querySelectorAll(q)].find((n) => n.offsetParent !== null); if (el) el.click(); return !!el; }, sel);
    if (!hit) errors.push(spec + ': step not found'); await page.waitForTimeout(1200); }
  if (click) { await page.locator(click).first().click({ timeout: 4000 }).catch(() => errors.push(spec + ': nothing to click for ' + click)); await page.waitForTimeout(1500); }
  if (process.argv.includes('--audit')) {
    // Lists what an owner should never see: browser-default buttons, raw field names, raw dates and withheld or blank values.
    const found = await page.evaluate(() => {
      const root = document.querySelector('#view-wallet') || document.body, out = [], vis = (n) => n.offsetParent !== null && n.getClientRects().length;
      for (const b of root.querySelectorAll('button, input[type=button], input[type=submit], select')) { if (!vis(b)) continue; const c = getComputedStyle(b);
        if (b.tagName !== 'SELECT' && (c.borderTopStyle === 'outset' || (c.backgroundColor === 'rgb(239, 239, 239)' && c.borderTopWidth === '2px') || c.fontFamily.split(',')[0].trim().replace(/"/g, '') !== getComputedStyle(document.body).fontFamily.split(',')[0].trim().replace(/"/g, ''))) out.push('plain button: "' + (b.textContent || b.value || '').trim().slice(0, 50) + '" .' + b.className);
        if (b.tagName === 'SELECT') out.push('dropdown: ' + (b.getAttribute('aria-label') || b.name || b.id || '').slice(0, 40) + ' [' + [...b.options].slice(0, 3).map((o) => o.textContent.trim()).join('|').slice(0, 50) + ']'); }
      for (const d of root.querySelectorAll('details')) if (vis(d)) out.push('folded section: ' + (d.querySelector('summary')?.textContent || '').trim().slice(0, 60));
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
      while ((n = w.nextNode())) { const p = n.parentElement; if (!p || !vis(p) || p.closest('script,style,code,textarea,option')) continue; const t = n.textContent.trim(); if (!t) continue;
        if (/\b[a-z]+_[a-z_]+\b/.test(t)) out.push('field name: ' + t.slice(0, 90));
        if (/\b\d{4}-\d{2}-\d{2}\b/.test(t)) out.push('raw date: ' + t.slice(0, 90));
        if (/withheld|unverified|unconfirmed|source check|snapshot|stored reference|not a validated|observation|evidence|inferred/i.test(t)) out.push('internal wording: ' + t.slice(0, 110));
        if (/^(—|–|-|N\/A|null|undefined|NaN)$/.test(t)) out.push('blank value near: ' + (p.closest('article,section,div[class],li,tr')?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80)); }
      return [...new Set(out)];
    });
    console.log('AUDIT ' + spec + (tag ? ' [' + tag + ']' : '') + ': ' + found.length + '\n' + found.map((f) => '   ' + f).join('\n'));
  }
  const file = path.join(out, (tag ? tag + '-' : '') + spec.replace(':', '-') + '.png');
  await page.screenshot({ path: file, fullPage: full });
  console.log('saved', file);
}
if (unknown.size) console.log('unanswered backend calls (empty answer returned):\n  ' + [...unknown].join('\n  '));
if (errors.length) console.log('page errors:\n  ' + [...new Set(errors)].join('\n  '));
await browser.close(); server.close();
