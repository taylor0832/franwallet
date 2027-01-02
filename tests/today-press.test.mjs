// Presses every kind of job on Today, signed in, in a real browser, and checks which page and which item opens.
// Made-up stores only: every server call is answered here, and nothing leaves this computer except the public sign-in library.
// Needs Playwright (set PWP to its folder if it isn't installed here). Without a browser these tests say they were skipped.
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

/** A signed-in owner with four made-up stores. The to-do list answers from the same example the demo page uses, and keeps what was sent. */
async function signedIn(query = 'view=today', late = null, view = null, office = null, limited = false, shut = [], start = 'all') {
  const fx = buildFixture(Date.now(), 'operating'), sent = [], day = new Date().toISOString().slice(0, 10), b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const names = { s1: 'Lakeview', s2: 'Northside', s3: 'Eastgate', s4: 'Harbor' };fx.wallets = Object.entries(names).map(([id, name]) => ({ ...fx.wallet, id, name }));
  const team = fx.wallets.map((w) => ({ id: w.id, name: w.name, brand: w.brand, state: w.state, wallet_type: 'location', access_role: 'operations' }));if (limited) { fx.wallets = [];fx.member = { ...fx.member, name: null }; }
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await context.newPage();
  // The example's own answers, from the page's real code, in a second window that is never signed in.
  const maker = await context.newPage();await maker.route('**/*', (r) => r.request().url().startsWith(origin) ? r.continue() : r.abort());await maker.goto(origin + '/404.html');
  for (const f of ['fran-wallet-model.js', 'fran-portfolio-model.js', 'fran-home.js', 'fran-desk.js']) await maker.addScriptTag({ url: '/' + f }).catch(() => {});
  await maker.evaluate(() => { window.answers = window.FranDesk.demo(); });const rows = await maker.evaluate((d) => window.FranHome.demo(d), day);
  const token = b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: fx.MEMBER, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400 }) + '.test';
  const user = { id: fx.MEMBER, aud: 'authenticated', role: 'authenticated', email: fx.member.email, app_metadata: {}, user_metadata: {}, created_at: fx.member.created_at };
  await page.addInitScript(([key, value, id, start]) => { if (localStorage.getItem(key)) return;localStorage.setItem(key, value);localStorage.setItem('fran_tour_done:' + id, '1');localStorage.setItem('fran_name_prompted:' + id, '1');localStorage.setItem('fran_wallet_active_' + id, start); }, ['sb-' + BACKEND.split('.')[0] + '-auth-token', JSON.stringify({ access_token: token, refresh_token: 't', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user }), fx.MEMBER, start]);
  await page.route('**/*', async (route) => {
    const q = route.request(), u = new URL(q.url());if (u.origin === origin) { if (late && u.pathname.endsWith(late)) await new Promise((r) => setTimeout(r, 1500));return route.continue(); }if (/(^|\.)jsdelivr\.net$/.test(u.hostname)) { const local = process.env.SUPABASE_JS;return local && /supabase-js/.test(u.pathname) ? route.fulfill({ contentType: 'text/javascript', body: await readFile(local) }) : route.continue(); }if (u.hostname !== BACKEND) return route.abort();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    let body = null;try { body = JSON.parse(q.postData() || 'null'); } catch { /* not JSON */ }
    const id = body?.wallet_id, fn = u.pathname.split('/').pop();let answer;
    if (limited && fn === 'store-team') return route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(body.action === 'mine' ? { wallets: team } : { stores: [] }) });if (limited && fn === 'labor-agent') { sent.push(body);return route.fulfill({ status: body.action === 'team_week' ? 200 : 404, contentType: 'application/json', headers, body: JSON.stringify(body.action === 'team_week' ? teamWeek(team) : { error: 'Store not found.' }) }); }if (fn === 'my-desk' && /^office/.test(body.action)) { sent.push(body);const a = office?.(body) || { error: 'UNKNOWN_ACTION' };return route.fulfill({ status: a.error ? 400 : 200, contentType: 'application/json', headers, body: JSON.stringify(a) }); }if (fn === 'my-desk') { sent.push(body);answer = (body.action === 'view' && view?.()) || await maker.evaluate((b) => window.answers(b), body); } else if (body?.action === 'portfolio_summary') answer = { summary: rows.find((r) => r.wallet.id === id)?.summary };else if (body?.action === 'store_status') answer = { stores: shut.map((wallet_id) => ({ wallet_id, operating_status: 'closed' })) };else if (fn === 'location' && body?.action === 'load') answer = { ...fx.location, wallet: { ...fx.location.wallet, id, name: names[id] } };else answer = respond(fx, { method: q.method(), path: u.pathname, query: u.searchParams, body });
    return route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify(answer ?? {}) });
  });
  await page.goto(`${origin}/wallet.html?${query}`, { waitUntil: late ? 'commit' : 'load' });
  const on = () => page.evaluate(() => ({ page: document.querySelector('.page.active')?.id, wallet: WALLET_ID, text: document.querySelector('.page.active')?.innerText || '' }));
  return { page, sent, on, close: async () => { await context.setOffline(true);for (const p of [page, maker]) await p.unrouteAll({ behavior: 'ignoreErrors' });await context.close(); }, today: async () => { await page.waitForFunction(() => window.FranDesk && document.getElementById('page-today') && !document.getElementById('view-wallet').classList.contains('hidden'));await page.evaluate(() => window.switchTab('today'));await page.waitForSelector('#page-today.active [data-job]', { timeout: 15000 }); } };
}
const reach = (page, id) => page.waitForSelector(`#${id}.active`, { timeout: 8000 }).catch(async () => assert.fail(`${id} didn’t open: ${await page.evaluate(() => [...document.querySelectorAll('.page.active')].map((p) => p.id + ': ' + p.innerText.slice(0, 200)).join(' | '))}`));

const JOBS = {
  bank: { kind: 'a bank reconnect', title: /Reconnect the bank at Northside/, page: 'page-banking', wallet: 's2' },
  'mail-m1': { kind: 'an email', title: /Tell the plumber which day works/, page: 'page-email', wallet: 'all', shows: /Pat Lee/ },
  insurance: { kind: 'an insurance policy', title: /Check the insurance at Eastgate/, page: 'page-insurance', wallet: 's3' },
  schedule: { kind: 'a schedule', title: /Post next week’s schedule/, page: 'page-sunday-review', wallet: null },
};
test('signed in, the late bill on Today opens that bill', { skip }, async () => {
  const s = await signedIn();try { await s.today();await s.page.locator('#page-today .fdk-lead', { hasText: 'Pipe Co' }).locator('[data-act="top"]').click();await reach(s.page, 'page-invoices');await s.page.waitForSelector('#page-invoices h1');const at = await s.on();assert.match(at.text, /1,234\.50/);assert.match(at.text, /A-77/, 'this bill, not the list');assert.doesNotMatch(at.text, /Add a bill/); } finally { await s.close(); }
});
for (const [id, job] of Object.entries(JOBS)) test(`signed in, ${job.kind} on Today opens its own job, then the right page and store`, { skip }, async () => {
  const s = await signedIn();try {
    await s.today();await s.page.click(`#page-today [data-job="${id}"] button`);await reach(s.page, 'page-home');assert.match(await s.page.textContent('#page-home h1'), job.title);
    await s.page.click('#page-home [data-h="go"]');await reach(s.page, job.page);await s.page.waitForTimeout(800);const at = await s.on();
    assert.equal(at.page, job.page, 'still there once the store has loaded');if (job.wallet) assert.equal(at.wallet, job.wallet);if (job.shows) assert.match(at.text, job.shows);
  } finally { await s.close(); }
});
test('signed in, a person’s own task works on the first press, also right after the page reads its list again', { skip }, async () => {
  const s = await signedIn();try {
    await s.today();const reads = () => s.sent.filter((b) => b?.action === 'view').length, was = reads();
    await s.page.evaluate(() => window.switchTab('home'));await s.page.evaluate(() => window.switchTab('today'));for (let i = 0; i < 50 && reads() === was; i++) await s.page.waitForTimeout(50);assert.ok(reads() > was, 'the list was read again');
    await s.page.waitForTimeout(300);const title = 'Send Dana the December sales report', has = () => s.page.evaluate((t) => document.querySelector('#page-today').innerText.includes(t), title);assert.ok(await has());
    const before = s.sent.length;await s.page.locator('#page-today button', { hasText: /^Done$/ }).first().click();await s.page.waitForTimeout(500);
    const wrote = s.sent.slice(before).filter((b) => b.action !== 'view');assert.equal(wrote.length, 1, 'one press, one save');assert.ok(Object.values(wrote[0]).includes('1'), 'the task that was pressed');
  } finally { await s.close(); }
});
test('Today and Home give the same count, and the first press still lands after every list has been read again', { skip }, async () => {
  const s = await signedIn();try {
    await s.today();const label = await s.page.textContent('#page-today [data-act="jobs_all"]'), n = Number(label.match(/\d+/)[0]);assert.equal(n, await s.page.evaluate(() => window.FranHome.list().length));
    await s.page.evaluate(() => { for (const e of ['fran:portfolio', 'fran:home']) window.dispatchEvent(new Event(e)); });await s.page.waitForTimeout(150);
    await s.page.locator('#page-today .fdk-lead', { hasText: 'Pipe Co' }).locator('[data-act="top"]').click();await reach(s.page, 'page-invoices');
  } finally { await s.close(); }
});
test('a link straight to Today lists every store’s jobs, and keeps them when the wallet reads its stores again', { skip }, async () => {
  const s = await signedIn('today=1');try { await s.page.waitForSelector('#page-today.active [data-job="bank"]', { timeout: 15000 });assert.match(await s.page.textContent('#page-today .fdk-lead'), /1,234\.50/);assert.equal((await s.on()).page, 'page-today');assert.doesNotMatch(await s.page.textContent('#page-today'), /Your list is clear|Nothing is waiting on you/, 'never all clear under a job to do first');
    await s.page.evaluate(() => window.refreshLocation(true));await s.page.waitForTimeout(1200);assert.equal(await s.page.locator('#page-today [data-job="bank"]').count(), 1, 'still listed'); } finally { await s.close(); }
});
// The Sunday email's own link. It must still show the plan after the wallet has opened and every page has settled.
for (const [what, link, late] of [['the Sunday email’s link', 'view=payroll&labor=1&review=1&week=2027-03-08', null], ['the Sunday email’s link on a slow connection', 'view=payroll&labor=1&review=1&week=2027-03-08', 'fran-home.js'], ['a link to plan labor', 'view=payroll&labor=1', null]]) test(`${what} opens the plan and stays there`, { skip }, async () => {
  const s = await signedIn(link, late);try { await s.page.waitForSelector('#page-sunday-review.active h1', { timeout: 15000 }).catch(() => {});await s.page.waitForTimeout(2000);const at = await s.on();assert.equal(at.page, 'page-sunday-review');assert.match(at.text, /published|plan/i); } finally { await s.close(); }
});
test('signing in lands on Home and stays there, however slowly the wallet opens', { skip }, async () => {
  const s = await signedIn('');try { await s.page.waitForSelector('#page-home.active h1', { timeout: 15000 });await s.page.waitForTimeout(1200);assert.equal((await s.on()).page, 'page-home'); } finally { await s.close(); }
});
for (const late of ['fran-desk.js', 'fran-home.js']) test(`a slow connection still gets Home first and every page in the menu (${late} arrives last)`, { skip }, async () => {
  const s = await signedIn('', late);try {
    await s.page.waitForSelector('#page-home.active h1', { timeout: 15000 });
    await s.page.waitForFunction(() => ['home', 'today', 'invoices'].every((r) => document.querySelector(`#release-nav [data-page="${r}"]`)), null, { timeout: 10000 });
    await s.page.waitForTimeout(800);assert.equal((await s.on()).page, 'page-home');
  } finally { await s.close(); }
});
test('someone already signed in waits on "Opening your wallet", not the sign-up form', { skip }, async () => {
  const s = await signedIn('', 'fran-desk.js');try {
    await s.page.waitForSelector('#view-opening', { state: 'visible', timeout: 5000 });assert.equal(await s.page.isVisible('#view-signin'), false);
    await s.page.waitForSelector('#page-home.active h1', { timeout: 15000 });assert.equal(await s.page.isVisible('#view-opening'), false);
  } finally { await s.close(); }
});
test('Today says so when its answer is empty, and Try again brings it back', { skip }, async () => {
  let broken = true;
  const s = await signedIn('', null, () => broken ? { team: true } : null);try {
    const { page } = s;await page.waitForSelector('#release-nav [data-page=today]', { state: 'attached', timeout: 15000 });await page.evaluate(() => window.switchTab('today'));
    await page.locator('#page-today [role=alert]', { hasText: 'Today didn’t load. Try again.' }).waitFor({ timeout: 5000 });broken = false;
    await page.locator('#page-today button', { hasText: 'Try again' }).click();await page.waitForFunction(() => !document.querySelector('#page-today [role=alert]') && document.querySelector('#page-today form.fdk-add'), null, { timeout: 5000 });
  } finally { await s.close(); }
});
test('Bills has its own tab in Finance, and only shows there', { skip }, async () => {
  const s = await signedIn('bills=demo');try {
    const { page } = s;await page.waitForSelector('#page-home.active h1', { timeout: 15000 });
    await page.evaluate(() => { setActiveWallet('s1');window.refreshLocation(true); });await page.waitForTimeout(800);await page.evaluate(() => window.switchTab('banking'));
    const tab = (n) => page.locator('#wallet-finance-intro .sx-tabs button', { hasText: new RegExp('^' + n + '$') }), bills = page.locator('#fw-bills');
    await tab('Bills').waitFor({ timeout: 8000 });assert.equal(await bills.isVisible(), false);
    await tab('Bills').click();await bills.getByRole('heading', { name: 'Confirmed', exact: true }).waitFor({ timeout: 5000 });
    await bills.getByText('Is Sales tax a bill for this store?').waitFor({ timeout: 5000 });assert.equal(await bills.locator('.fbl-ask').count(), 1);
    await bills.getByRole('button', { name: 'Yes, add the date' }).click();await bills.locator('.fbl-ask form [name=next_due]').fill('2027-02-01');await bills.locator('.fbl-ask form label', { hasText: 'Every 3 months' }).click();await bills.getByRole('button', { name: 'Save' }).click();
    await bills.locator('.fbl-ask').waitFor({ state: 'detached', timeout: 5000 });await bills.getByRole('button', { name: 'Change Rent' }).click();assert.equal(await bills.locator('form').count(), 1);await bills.getByRole('button', { name: 'Cancel' }).click();
    await tab('Home').click();await page.waitForTimeout(200);assert.equal(await bills.isVisible(), false);
  } finally { await s.close(); }
});
test('a half-typed task stays, with its date and cursor, while Today redraws around it', { skip }, async () => {
  const s = await signedIn('');try {
    await s.today();const { page } = s, box = page.locator('#page-today form.fdk-add'), title = box.locator('input[name=title]');
    const redraw = () => page.evaluate(() => { for (const e of ['fran:home', 'fran:readiness']) window.dispatchEvent(new CustomEvent(e)); }).then(() => page.waitForTimeout(400));
    await title.click();await redraw();await page.keyboard.type('Call the');await box.locator('button', { hasText: 'Tomorrow' }).click();await title.focus();
    await redraw();await page.keyboard.type(' plumber');
    assert.equal(await title.inputValue(), 'Call the plumber');assert.match(await box.locator('[aria-pressed=true]').innerText(), /Tomorrow/);
    await box.locator('button', { hasText: /^Add$/ }).click();await page.locator('#page-today').getByText('Added.').waitFor();assert.equal(await title.inputValue(), '');assert.ok(s.sent.find((x) => x.action === 'add_task').due_on);
  } finally { await s.close(); }
});
test('the two-minute check: open the first job, add your own task, press Done, then undo it', { skip }, async () => {
  const s = await signedIn('');try {
    const { page } = s, today = page.locator('#page-today'), button = (name, in_ = today) => in_.locator('button:visible', { hasText: new RegExp('^' + name + '$') });
    await page.locator('#page-home button:visible', { hasText: /^Open the bill$/ }).first().click();await page.waitForSelector('#page-invoices.active');await page.locator('#page-invoices').getByText('Pay the plumber for the new sink').first().waitFor();
    await s.today();await page.fill('#page-today form.fdk-add input[name=title]', 'Release check');await button('Add').click();await today.getByText('Added.').waitFor();
    const mine = page.locator('#page-today [data-task]', { hasText: 'Release check' });await button('Done', mine).click();await today.getByText('Done. You can undo it under Wrap up.').waitFor();assert.equal(await mine.count(), 0);
    await button('Wrap up').click();await button('Undo', mine).click();await today.getByText('Back on your list.').waitFor();
    await button('My day').click();assert.equal(await button('Done', mine).count(), 1);
    assert.deepEqual(s.sent.filter((x) => /task/.test(x.action)).map((x) => [x.action, x.status || '']), [['add_task', ''], ['update_task', 'done'], ['update_task', 'open']]);
  } finally { await s.close(); }
});
test('the made-up Today opens the same bill and the same job', { skip }, async () => {
  const s = await signedIn('today=demo');try {
    await s.page.waitForSelector('#page-today.active [data-job="insurance"]');await s.page.locator('#page-today .fdk-lead', { hasText: 'Pipe Co' }).locator('[data-act="top"]').click();await reach(s.page, 'page-invoices');assert.match((await s.on()).text, /A-77/);
    await s.page.evaluate(() => window.switchTab('today'));await s.page.click('#page-today [data-job="insurance"] button');await s.page.waitForURL(/home=demo&job=insurance/);await s.page.waitForSelector('#page-home.active [name=letter]');assert.match(await s.page.textContent('#page-home h1'), /Check the insurance at Eastgate/);
  } finally { await s.close(); }
});

test('signed in, new email is filed to its store, becomes a store to-do, and both can be undone', { skip }, async () => {
  const s = await signedIn();try {
    await s.today();await s.page.evaluate(() => window.switchTab('email'));const box = s.page.locator('#page-email'), press = (text) => box.locator('button', { hasText: text }).first().click(), sent = (action) => s.sent.filter((b) => b.action === action);
    await box.locator('.fdk-new h2', { hasText: 'sent a certificate of insurance' }).waitFor();await box.locator('[name=ends]').waitFor();
    await press('Save to Northside');await box.locator('.fdk-undo', { hasText: 'Saved to Northside' }).waitFor();assert.deepEqual([sent('inbox_file').length, sent('inbox_file')[0].store, sent('inbox_file')[0].kind], [1, 'Northside', 'insurance_certificate']);
    await box.locator('.fdk-new h2', { hasText: 'says a payment is missing' }).waitFor();await press('Ana');await press('Add to Lakeview');await box.locator('.fdk-undo', { hasText: 'Ana has it' }).waitFor();
    const todo = sent('inbox_update').at(-1);assert.equal(todo.store, 'Lakeview');assert.equal(todo.placed, true);assert.ok(todo.given_to);
    // The next email starts from its own words, never the last one's.
    assert.doesNotMatch(await box.locator('.fdk-new').first().innerText(), /Lakeview Center says/);assert.doesNotMatch(await box.locator('.fdk-new [name=title]').inputValue().catch(() => ''), /Lakeview Center/);
    await box.locator('.fdk-undo button').click();await box.locator('.fdk-tabs', { hasText: 'New 3' }).waitFor();assert.equal(sent('inbox_update').at(-1).placed, false);
    await s.page.evaluate(() => window.FranDesk.openEmail('Brand — Northside, CA', 'insurance'));await box.locator('h1', { hasText: 'Northside' }).waitFor();assert.match(await box.innerText(), /Papers saved from email[\s\S]*Certificate of insurance/);
    assert.equal(s.sent.filter((b) => /send/.test(b.action)).length, 0, 'nothing is sent');
  } finally { await s.close(); }
});
test('signed in, an email from before there were suggestions is filled in the first time it opens', { skip }, async () => {
  const s = await signedIn();try {
    await s.today();const maker = s.page.context().pages().find((p) => p !== s.page);
    // As the live mailbox was on release day: no email has a suggestion until it is opened.
    await maker.evaluate(() => { const real = window.answers, kept = {};window.answers = async (b) => { const r = await real(b);if (b.action === 'inbox') for (const t of r.open) if (t.hint && !kept[t.id]) { kept[t.id] = t.hint;delete t.hint; }if (b.action === 'inbox_open' && kept[b.thread_id]) { const v = await real({ action: 'inbox' }), t = v.open.find((x) => x.id === b.thread_id);r.card = { ...t, hint: kept[b.thread_id] }; }return r; }; });
    await s.page.evaluate(() => window.switchTab('email'));const box = s.page.locator('#page-email');
    await box.locator('.fdk-new h2', { hasText: 'sent a certificate of insurance' }).waitFor();await box.locator('button', { hasText: 'Save to Northside' }).waitFor();
    assert.doesNotMatch(await box.locator('.fdk-new').innerText(), /Which store is this for/);assert.match(await box.locator('.fdk-main-col header').innerText(), /Check for new email/);
  } finally { await s.close(); }
});
test('the new Today is off without its address, and with it works from the signed-in owner’s own records without sending', { skip }, async () => {
  const plain = await signedIn();try { await plain.today();assert.equal(await plain.page.locator('.nav-item[data-page=now]').count(), 0);assert.equal(await plain.page.locator('#ux-jump option[value=now]').count(), 0);assert.equal((await plain.on()).page, 'page-today'); } finally { await plain.close(); }
  const s = await signedIn('new=1');try {
    await s.page.waitForSelector('#fran-work:not([hidden]) .fwk-card .fwk-go', { timeout: 15000 });
    await s.page.waitForFunction(() => /things need you/.test(document.querySelector('#fran-work h1')?.textContent));
    await s.page.waitForFunction(() => /Pay the plumber/.test(document.querySelector('.fwk-card h2')?.textContent));
    const before = s.sent.length;await s.page.click('.fwk-card [data-fwk="paid"]');await s.page.waitForSelector('.fwk-note');assert.match(await s.page.textContent('.fwk-note'), /didn’t move any money/);
    await s.page.click('[data-fwk="undo"]');await s.page.waitForFunction(() => /Pay the plumber/.test(document.querySelector('.fwk-card h2')?.textContent));
    assert.deepEqual(s.sent.slice(before).filter((b) => b.action === 'save_item').map((b) => b.status), ['done', 'open']);
    await s.page.click('.fwk-peek >> text=Reconnect the bank');await s.page.click('.fwk-card [data-fwk="begin"]');await reach(s.page, 'page-banking');assert.equal(await s.page.isVisible('#fran-work'), false);
    await s.page.click('.fwk-return');await s.page.click('#fran-work nav [data-fwk="work"]');assert.match(await s.page.textContent('#fran-work h1'), /jobs? needs? you\./);
    // Work opens on what needs you. The rest is one press away, and the press keeps the keyboard where it was.
    const shown = () => s.page.evaluate(() => ({ rows: document.querySelectorAll('#fran-work .fwk-row').length, on: document.querySelector('#fran-work .fwk-pills [aria-pressed=true]')?.dataset.show, count: +document.querySelector('#fran-work .fwk-pills [aria-pressed=true] small')?.textContent, focus: document.activeElement?.dataset?.show || '' }));
    const needs = await shown();assert.equal(needs.on, 'need');assert.equal(needs.rows, needs.count);assert.ok(needs.rows > 0);
    await s.page.click('#fran-work .fwk-pills [data-show="list"]');const rest = await shown();assert.equal(rest.on, 'list');assert.equal(rest.rows, rest.count);assert.equal(rest.focus, 'list');
    assert.equal(await s.page.locator('#fran-work details, #fran-work select').count(), 0, 'no folds and no dropdowns');
    assert.ok(!s.sent.some((b) => /send|prepare/.test(b?.action)), 'nothing was sent');
  } finally { await s.close(); }
});

test('once opened, the new Today is the wallet’s Today: in the menu, the first page, and still there after a reload', { skip }, async () => {
  const s = await signedIn('new=1');try {
    await s.page.setViewportSize({ width: 1280, height: 900 });const menu = (r) => s.page.click(`.sidebar .nav-item[data-page="${r}"]`), card = () => s.page.waitForSelector('#page-now.active #fran-work:not([hidden]) .fwk-card .fwk-go', { timeout: 15000 });
    await card();assert.ok(await s.page.isVisible('.sidebar .nav-item[data-page="now"].active'), 'the menu stays on the screen');
    /* The older page gives up the name a moment after this one appears. */await s.page.waitForFunction(() => [...document.querySelectorAll('.sidebar .nav-item')].filter((n) => n.offsetParent && /^Today$/.test(n.textContent.trim())).map((n) => n.dataset.page).join() === 'now', null, { timeout: 5000 }).catch(() => assert.fail('one Today'));
    await menu('home');await reach(s.page, 'page-home');await menu('now');await card();await menu('today');await reach(s.page, 'page-today');assert.equal(await s.page.isVisible('.fwk-return'), false);
    if (process.env.SHOTS) { await menu('now');await card();await s.page.waitForTimeout(500);await s.page.screenshot({ path: process.env.SHOTS + '/wide.png', fullPage: true });await s.page.click('#fran-work nav [data-fwk="work"]');await s.page.waitForTimeout(300);await s.page.screenshot({ path: process.env.SHOTS + '/work.png' });await s.page.click('#fran-work nav [data-fwk="today"]');await menu('today'); }
    await s.page.goto(origin + '/wallet.html');await card();
    await menu('home');await reach(s.page, 'page-home');await menu('now');await card();await s.page.reload();await card();
    await s.page.evaluate(() => setActiveWallet('s2'));await card();await s.page.waitForSelector('#fran-work .fwk-check', { timeout: 8000 }).catch(() => assert.fail('one store’s Today has no checked list'));assert.match(await s.page.textContent('#fran-work .fwk-checks'), /Bank balances[\s\S]*Payroll[\s\S]*QuickBooks/);assert.doesNotMatch(await s.page.textContent('#fran-work .fwk-checks'), /all \d+ stores|of \d+ stores/, 'one store is never counted as several');await s.page.waitForTimeout(1500);await menu('banking');await s.page.waitForURL(/view=banking/);await s.page.reload();await reach(s.page, 'page-banking');await menu('now');await card();assert.match(s.page.url(), /view=now/, 'one store’s Today has an address');
    await s.page.goBack();await reach(s.page, 'page-banking');
    if (process.env.SHOTS) { await s.page.setViewportSize({ width: 390, height: 844 });await s.page.goto(origin + '/wallet.html');await card();await s.page.waitForTimeout(500);await s.page.screenshot({ path: process.env.SHOTS + '/phone.png', fullPage: true }); }
  } finally { await s.close(); }
});
test('landing straight on Today’s own address reads the stores, on a first visit and on a return', { skip }, async () => {
  const s = await signedIn('view=now&new=1');try {
    const stores = async (why) => { await s.page.waitForFunction(() => { const w = document.querySelector('#fran-work'), x = window.FranHome?.known?.();return w && !w.hidden && !/Reading your stores/.test(w.querySelector('h1')?.textContent || '') && (x?.rows || []).filter((r) => r.summary).length === 4 && /Reconnect the bank at Northside/.test(w.textContent); }, null, { timeout: 15000 }).catch(async () => assert.fail(`${why}: ${await s.page.evaluate(() => document.querySelector('#fran-work h1')?.textContent + ' | rows ' + (window.FranHome?.known?.()?.rows || []).length)}`));assert.equal((await s.on()).page, 'page-now'); };
    await stores('first visit');await s.page.goto(origin + '/wallet.html?view=now');await stores('a return to the address');await s.page.reload();await stores('a reload');
    // Signing in can start the wallet a second time, and that start goes to Dashboard. Until the person presses something, Today comes back by itself.
    await s.page.evaluate(() => { window.switchTab('dashboard');window.dispatchEvent(new Event('fran:home')); });await stores('after a late start sent it to Dashboard');
    // A change of store or owner is announced to every page. On Today that once emptied the list and never filled it again.
    await s.page.evaluate(() => window.dispatchEvent(new Event('fran:location')));await s.page.waitForTimeout(1500);await stores('after the wallet announces its place again');
    await s.page.evaluate(() => { window.switchTab('dashboard');window.dispatchEvent(new Event('fran:location'));window.switchTab('now'); });await stores('back from another page');
  } finally { await s.close(); }
});
test('landlord reports and outreach saved for the owner show on the new Today, and a mark is kept in FranWallet, not the browser', { skip }, async () => {
  const day = new Date().toISOString().slice(0, 10), month = new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 7), base = { store: 'Lakeview', to: 'Sample Landlord', email: 'sales@landlord.example', version: 1, mark: null };
  const work = [{ ...base, id: 'r1', wallet_id: 's1', kind: 'report', month, due: day, attach: true }, { ...base, id: 'g1', wallet_id: 's1', kind: 'grow', title: 'Write to Sample School', subject: 'Cookies', text: 'Hi,\n\nHello.', why: 'Nearby', say: 'Nearby.' }, { ...base, id: 'r2', wallet_id: 's2', store: 'Northside', kind: 'report', month, due: day, net: 1000, past: [] }, { ...base, id: 'r9', wallet_id: 'not-on-this-screen', store: 'Elsewhere', kind: 'report', month, due: day, attach: true }];
  let mode = 'ok';const office = (b) => { if (mode === 'changed' && b.action === 'office_mark') return { error: 'WORK_CHANGED' };if (mode === 'down') return { error: 'STORAGE_UNAVAILABLE' };if (b.action === 'office_mark') { const w = work.find((o) => o.id === b.work_id);if (w.version !== b.version) return { error: 'WORK_CHANGED' };w.mark = b.mark;w.version++;return { version: w.version }; }return { work }; };
  const s = await signedIn('new=1', null, null, office), marks = () => s.sent.filter((b) => b.action === 'office_mark'), title = async (t) => { await s.page.click('#fran-work nav [data-fwk="work"]');await s.page.waitForFunction((w) => { const has = () => [...document.querySelectorAll('#fran-work h2, #fran-work .fwk-peek, #fran-work .fwk-row')].some((n) => n.textContent.includes(w));if (!has()) document.querySelector('#fran-work .fwk-pills [data-show="list"][aria-pressed=false]')?.click();return has(); }, t, { timeout: 15000 }); };
  try {
    await title('sales to the landlord');assert.doesNotMatch(await s.page.textContent('#fran-work'), /Elsewhere/, 'a store that isn’t on the screen');
    const pick = async () => { await s.page.click('#fran-work nav [data-fwk="work"]');await s.page.click('.fwk-row:has-text("Send Lakeview")'); }, sent = async () => { await pick();await s.page.click('#fran-work [data-fwk="copy"]');await s.page.click('#fran-work [data-fwk="sent"]');await s.page.waitForSelector('.fwk-note'); };
    await sent();await s.page.click('[data-fwk="undo"]');await s.page.waitForTimeout(300);
    assert.deepEqual(marks().map((b) => [b.version, b.mark?.done ?? null]), [[1, true], [2, null]], 'a quick undo builds on the save before it');assert.equal(work[0].mark, null);
    mode = 'changed';await sent();await s.page.waitForFunction(() => /Someone else just changed/.test(document.querySelector('.fwk-note')?.textContent));mode = 'ok';await pick();await s.page.waitForSelector('#fran-work [data-fwk="copy"]');
    await s.page.click('#fran-work [data-fwk="copy"]');await s.page.click('#fran-work [data-fwk="sent"]');await s.page.waitForTimeout(300);assert.equal(work[0].mark.done, true);
    assert.doesNotMatch(await s.page.evaluate(() => JSON.stringify(localStorage)), /sales to the landlord/, 'nothing about it stays in the browser');
    await s.page.click('#fran-work nav [data-fwk="work"]');await s.page.click('.fwk-row:has-text("Send Northside")');await s.page.fill('#fwk-fill', '$1,050.25');await s.page.click('#fran-work [data-fwk="copy"]');await s.page.click('#fran-work [data-fwk="sent"]');await s.page.waitForTimeout(300);assert.equal(work[2].mark.gross, 1050.25, 'kept to compare next month with');
    work[0].mark = { ...work[0].mark, by: 'Ben' };await s.page.reload();await s.page.waitForSelector('#fran-work:not([hidden]) h1');await title('sales to the landlord').catch(() => {});await s.page.click('#fran-work nav [data-fwk="work"]');await s.page.click('#fran-work .fwk-pills [data-show="done"]');await s.page.waitForFunction(() => /Ben sent it to Sample Landlord/.test(document.querySelector('#fran-work')?.textContent));
    mode = 'down';await s.page.reload();await s.page.waitForFunction(() => /landlord and outreach lists didn’t load/.test(document.querySelector('#fran-work')?.textContent), null, { timeout: 15000 });mode = 'ok';await s.page.click('.fwk-warn [data-fwk="again"]');await title('Write to Sample School');
    assert.ok(!s.sent.some((b) => /send|prepare/.test(b?.action)), 'nothing was sent');
    // With Gmail connected, one address and nothing to attach, the press sends it. On a weekend the outreach waits for Monday, so there is no button to press.
    await s.page.click('.fwk-row:has-text("Write to Sample School")');
    if (await s.page.locator('#fran-work [data-fwk="send"]').count()) {
      assert.match(await s.page.textContent('.fwk-then'), /it goes to sales@landlord\.example from you@example\.com/);
      await s.page.click('#fran-work [data-fwk="send"]');await s.page.waitForFunction(() => /Sent to Sample Landlord/.test(document.querySelector('.fwk-note')?.textContent));
      const out = s.sent.filter((q) => /^(prepare|send)_message$/.test(q.action));assert.deepEqual(out.map((q) => q.action), ['prepare_message', 'send_message']);assert.equal(out[0].to, 'sales@landlord.example');assert.equal(out[0].provider, 'google');assert.match(out[0].body, /Hello/);
      for (let i = 0; i < 40 && !work[1].mark; i++) await s.page.waitForTimeout(100);assert.ok(work[1].mark?.follow && !work[1].mark.done, 'it waits for an answer');assert.equal(await s.page.locator('.fwk-note [data-fwk="undo"]').count(), 0, 'a sent message can’t be taken back');
    }
  } finally { await s.close(); }
});
for (const [name, query, keeps] of [['the plain address, with Today kept on this browser', '', true], ['?view=now', 'view=now'], ['?new=1', 'new=1']]) test(`a limited login opens on Home from ${name}, and stays there`, { skip }, async () => {
  const s = await signedIn(query, null, null, null, true);try {
    if (keeps) { await s.page.waitForFunction(() => typeof ME !== 'undefined' && ME?.id);await s.page.evaluate(() => localStorage.setItem('fran-new-today:' + ME.id, '1'));await s.page.reload(); }
    await s.page.waitForFunction(() => typeof WALLETS !== 'undefined' && window.FranStoreTeam?.only(WALLETS), null, { timeout: 15000 });await s.page.waitForTimeout(2000);
    assert.equal((await s.on()).page, 'page-home');assert.ok(await s.page.evaluate(() => !document.documentElement.classList.contains('fwk-open') && !document.getElementById('fran-work')?.offsetParent), 'the owner’s Today is not on screen');
    assert.equal(await s.page.locator('dialog[open]').count(), 0, 'nothing is asked of someone who was added to the stores');
  } finally { await s.close(); }
});
// What labor-agent answers for a limited login: their own stores, to read only. Invented figures.
const teamWeek = (team) => ({ week_start: '2027-01-04', stores: team.map((w, i) => { const pub = [[18, 18, 18, 18, 20, 24], [0, 0, 0, 0, 0, 0], [22, 20, 22, 22, 24, 28], [17, 17, 17, 18, 19, 22]][i], plan = [17, 17, 18, 18, 18, 22], sum = (a) => a.reduce((x, y) => x + y, 0);
  return { wallet_id: w.id, name: w.name, status: 'draft', missing: [], goal_percent: 25, labor_shown: i < 2, last_week: { start: '2026-12-28', end: '2027-01-02', sales: 8100 + i * 350, worked_hours: 92 + i, scheduled_hours: 95, labor_percent: i < 2 ? 29 : null, closed_dates: ['2027-01-01'], unapproved_entries: i },
    next_week: { start: '2027-01-04', end: '2027-01-09', expected_sales: 9200 + i * 410, goal_hours: 110, planned_hours: sum(plan), published_hours: sum(pub), labor_percent: i < 2 ? 27 : null, days: plan.map((h, d) => ({ date: '2027-01-0' + (4 + d), open: true, published_hours: pub[d], planned_hours: h })) } }; }), read_at: { sales: null, schedule: null, hours: null } });
test('a limited login reads next week’s plan for its own stores, and planning links lead there too', { skip }, async () => {
  const s = await signedIn('', null, null, null, true);try {
    await s.page.waitForFunction(() => typeof WALLETS !== 'undefined' && window.FranStoreTeam?.only(WALLETS), null, { timeout: 15000 });await s.page.waitForTimeout(1500);
    const shot = async (name) => process.env.SHOTS && s.page.screenshot({ path: process.env.SHOTS + '/' + name + '.png', fullPage: true });
    for (const route of ['week', 'sunday-review']) { await s.page.evaluate((r) => window.switchTab(r), route);await reach(s.page, 'page-week'); }
    await s.page.waitForSelector('#page-week .fst-next');const list = (await s.on()).text;assert.match(list, /Start with Northside/);await shot('week-phone');
    await s.page.click('#page-week .fst-next button');await s.page.waitForSelector('#page-week table');assert.match((await s.on()).text, /No shifts published/);await shot('week-store-phone');
    await s.page.setViewportSize({ width: 1280, height: 900 });assert.ok(await s.page.isVisible('.sidebar .nav-item[data-page="week"]'), 'it is in the menu');await s.page.click('.sidebar .nav-item[data-page="week"]');await s.page.waitForSelector('#page-week .fst-next');await shot('week-wide');
    assert.ok(await s.page.evaluate(() => document.querySelector('.main').scrollWidth <= document.querySelector('.main').clientWidth + 1), 'nothing runs off the side');
    assert.deepEqual([...new Set(s.sent.filter((b) => /week|draft|confirm|sunday|config|reopen/.test(b?.action)).map((b) => b.action))], ['team_week'], 'the owner’s review is never asked for');
  } finally { await s.close(); }
});
test('the sign-in page for someone who was added talks about their stores, not about starting a company', { skip }, async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await context.newPage(), local = process.env.SUPABASE_JS;
  await page.route('**/*', async (r) => { const u = new URL(r.request().url());if (u.origin === origin) return r.continue();if (/supabase-js/.test(u.pathname)) return local ? r.fulfill({ contentType: 'text/javascript', body: await readFile(local) }) : r.continue();return r.abort(); });
  const text = () => page.evaluate(() => document.getElementById('view-signin').innerText);
  try {
    await page.goto(origin + '/wallet.html?team=1');await page.waitForSelector('#signin-email');await page.waitForTimeout(800);
    assert.match(await text(), /Sign in to see your stores/);assert.doesNotMatch(await text(), /company|30 days|Free account|assessment/i);
    const colors = await page.evaluate(() => { document.getElementById('signin-ok').classList.add('show');return [...document.querySelectorAll('#signin-ok p, #signin-ok .wl-confirm')].map((e) => getComputedStyle(e).color); });
    assert.ok(colors.length >= 3 && colors.every((c) => c === 'rgb(23, 59, 50)'), 'the “Check your email” step is dark text on a light card: ' + colors);
    await page.goto(origin + '/wallet.html');await page.waitForSelector('#signin-email');await page.waitForTimeout(800);assert.match(await text(), /Start your company/, 'a new owner still gets the usual page');
  } finally { await context.setOffline(true);await page.unrouteAll({ behavior: 'ignoreErrors' });await context.close(); }
});
test('while the wallet opens, one store is never taken for all stores, so a refresh keeps its page', { skip }, async () => {
  const s = await signedIn('view=home');try {
    await s.page.waitForFunction(() => typeof WALLETS !== 'undefined' && WALLETS.length === 4 && document.querySelector('#page-home.active, #page-now.active'), null, { timeout: 15000 });
    const seen = await s.page.evaluate(async () => {
      localStorage.setItem(walletKey(), 's2');const mine = window.FranStoreTeam.mine, out = [];window.FranStoreTeam.mine = async () => { await new Promise((r) => setTimeout(r, 200));return mine(); };
      WALLETS = [];WALLET_ID = 'all';const look = setInterval(() => out.push(WALLETS.length + ' ' + WALLET_ID), 10);await loadWallets();clearInterval(look);window.FranStoreTeam.mine = mine;return { during: [...new Set(out)], after: WALLETS.length + ' ' + WALLET_ID };
    });
    assert.deepEqual(seen, { during: ['0 all'], after: '4 s2' });
  } finally { await s.close(); }
});
test('a store’s page named in the address stays open when the wallet opens before that store is read', { skip }, async () => {
  const s = await signedIn('view=home');try {
    await s.page.setViewportSize({ width: 1280, height: 900 });await s.page.waitForFunction(() => typeof ME !== 'undefined' && ME?.id && WALLETS.length === 4, null, { timeout: 15000 });
    await s.page.evaluate(() => { localStorage.setItem('fran-new-today:' + ME.id, '1');localStorage.setItem(walletKey(), 's2'); });
    await s.page.addInitScript(() => addEventListener('DOMContentLoaded', () => { const w = document.getElementById('view-wallet');new MutationObserver((_, o) => { if (w.classList.contains('hidden')) return;o.disconnect();dispatchEvent(new CustomEvent('fran:location', { detail: null })); }).observe(w, { attributes: true, attributeFilter: ['class'] }); }));
    await s.page.goto(origin + '/wallet.html?view=banking&wallet=s2');await reach(s.page, 'page-banking');await s.page.waitForTimeout(1500);
    const now = await s.on();assert.equal(now.page, 'page-banking');assert.match(s.page.url(), /view=banking/);
  } finally { await s.close(); }
});
test('opened on one store, the Portfolio switch never counts a closed store', { skip }, async () => {
  const s = await signedIn('view=home', null, null, null, false, ['s4'], 's1');try {
    await s.page.waitForFunction(() => !document.getElementById('view-wallet').classList.contains('hidden') && !!document.querySelector('[data-context=portfolio]'));assert.equal((await s.on()).wallet, 's1');assert.doesNotMatch(await s.page.textContent('[data-context=portfolio]'), /4 stores/, 'no count is shown before the closed stores are known');
    await s.page.waitForFunction(() => /\d stores?/.test(document.querySelector('[data-context=portfolio]')?.textContent || ''), null, { timeout: 15000 });
    assert.match(await s.page.textContent('[data-context=portfolio]'), /Portfolio\s*3 stores/, 'three open stores; the closed one is left out, the same as on All stores');
  } finally { await s.close(); }
});
