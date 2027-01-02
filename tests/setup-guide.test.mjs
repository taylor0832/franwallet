// The setup guide: the order of the steps, what each one tells a new owner, and the whole path in a real browser.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, start, visitor, signIn, audit } from './new-owner-browser.mjs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), src = read('fran-guide.js'), window = {};
new Function('window', 'document', src)(window, undefined);
const { plan, next, STEPS, PRE, OPEN, homeHtml, stepHtml } = window.FranGuide.core;
const at = (parts = {}) => (slot) => parts[slot] || 'empty', NEW = { pre: true, status: at(), ein: false, f: null, began: 0, now: 0 }, none = { menus: 0, folds: 0, wide: false };

test('a new owner starts with the company, and nothing that needs it comes first', () => {
  assert.equal(next(plan(NEW)).id, 'company');assert.equal(next(plan({ ...NEW, status: at({ entity: 'later' }) })).id, 'company', '"Later" at signup does not skip the company');
  assert.equal(next(plan({ ...NEW, status: at({ entity: 'saved' }) })).id, 'ein');assert.equal(next(plan({ ...NEW, ein: true, status: at({ entity: 'saved' }) })).id, 'bank');
});
test('while the state or an attorney has the company, the next step is one the owner can do now', () => {
  const filing = plan({ ...NEW, status: at({ entity: 'saved' }), f: { withTeam: true, title: 'Rivera LLC is with Northwest', sub: 'We’ll email you.', action: 'See my next step' } });
  assert.equal(next(filing).id, 'lease');assert.equal(filing.find((s) => s.id === 'bank').state, 'wait');assert.equal(filing[0].state, 'filing');assert.match(homeHtml({ name: 'x', pre: true, steps: filing }), /Rivera LLC is with Northwest/);
  assert.equal(next(plan({ ...NEW, status: at({ entity: 'invited' }) })).id, 'lease');
});
test('an open store starts with what it is missing, and setup ends when every step is in', () => {
  const open = { ...NEW, pre: false }, all = at({ entity: 'saved', banking: 'saved', lease: 'saved', insurance: 'saved', accounting: 'saved', payroll: 'saved' });
  assert.equal(next(plan({ ...open, status: at({ entity: 'saved' }) })).id, 'books');assert.equal(next(plan({ ...open, status: all })).id, 'ein');assert.equal(next(plan({ ...open, status: all, ein: true })), null);
});
test('every step says what to have ready, how to do it, how long, what it costs and when it is done', () => {
  for (const pre of [true, false]) for (const on of [true, false]) for (const id of pre ? PRE : OPEN) { const s = STEPS[id]({ pre, qbo: on, payroll: on, drive: on, legal: '' });for (const k of ['name', 'title', 'why', 'time', 'cost', 'done']) assert.ok(s[k], `${id} ${k}`);assert.ok(s.have.length && s.how.length && (s.main || s.ein), id); }
});
test('every button leads somewhere, and the SSN is only ever for irs.gov', () => {
  const does = src.slice(src.indexOf('const DO = {'), src.indexOf('const paint ='));for (const pre of [true, false]) for (const on of [true, false]) for (const id of PRE) { const s = STEPS[id]({ pre, qbo: on, payroll: on, drive: on });for (const [, a] of [s.main, ...s.more].filter(Boolean)) assert.ok(does.includes(`${/-/.test(a) ? `'${a}'` : a}:`), a); }
  const ein = JSON.stringify(STEPS.ein({ pre: true }));assert.match(ein, /only on irs\.gov, never here/);assert.match(ein, /https:\/\/www\.irs\.gov\//);assert.ok(!/<(details|summary|select)\b/.test(src + read('fran-hub.js')));
});
test('an owner whose company exists is asked for its EIN, not sent to apply for a second one', () => {
  const s = plan({ ...NEW, formed: true, status: at({ entity: 'saved' }) })[1];assert.equal(s.title, 'Add your EIN');assert.ok(!s.link);assert.ok(s.more.some(([, a]) => a === 'ein-new'));
});
test('only the steps an owner controls get a date', () => {
  const s = plan(NEW);assert.deepEqual(s.filter((x) => x.by).map((x) => x.id), ['company', 'ein', 'bank']);assert.deepEqual(s.filter((x) => x.when).map((x) => x.id), ['lease', 'books', 'insurance', 'payroll']);assert.ok(plan({ ...NEW, pre: false }).every((x) => !x.by && !x.when));
});
test('the note for a partner says what is done and what is left', () => {
  const note = window.FranGuide.core.shareText('Nair Snacks', plan({ ...NEW, formed: true, ein: true, status: at({ entity: 'saved' }) }));assert.match(note, /Done so far: set up your company, add your EIN\./);assert.match(note, /Still to do: open a business bank account/);assert.ok(!/\$297|filed with the state/.test(note));
});
test('no step promises a reminder or an email that is not sent', () => { assert.ok(!/remind/i.test(src));assert.deepEqual([...new Set(src.match(/[Ww]e(?:’ll)? email you[^.']*/g))].sort(), ['We email you when it’s placed and again when it’s complete', 'We’ll email you when it comes']); });
test('names are escaped', () => { const bad = '<img src=x>';for (const h of [homeHtml({ name: bad, pre: true, steps: plan(NEW) }), stepHtml(plan({ ...NEW, legal: bad })[1], plan(NEW))]) assert.ok(!h.includes('<img')); });

// ---------- in a real browser ----------
const skip = chromium ? false : 'no browser here';let S;before(async () => { if (!skip) S = await start(); });after(async () => { await S?.close(); });
const turn = (page, text) => page.locator('[data-fj-turn] button', { hasText: text }).first(), heading = (page, text) => page.waitForFunction((t) => document.querySelector('#page-home.active h1')?.innerText.includes(t), text);

for (const width of [390, 1280]) test(`a brand-new owner gets from the email to the first step, with no dead end (${width} wide)`, { skip }, async () => {
  const v = await visitor(S, { width }), { page } = v;await signIn(S, page, '?intent=new');
  await turn(page, 'Not decided yet').click();await page.fill('#fj-in', 'Jordan Rivera');await turn(page, 'Continue').click();await page.waitForFunction(() => /call your wallet/.test([...document.querySelectorAll('.fj-log .fran')].pop()?.innerText));await page.fill('#fj-in', 'Rivera Ventures');await turn(page, 'Continue').click();
  await turn(page, 'Not decided yet').click();await page.waitForFunction(() => /Which state/.test([...document.querySelectorAll('.fj-log .fran')].pop()?.innerText));await page.fill('#fj-in', 'Uta');await turn(page, 'Utah').click();await turn(page, 'Create my wallet').click();
  await turn(page, 'Start incorporating').waitFor();assert.deepEqual(await audit(page), none);await turn(page, 'Later').click();await turn(page, 'Open my setup guide').click();
  await heading(page, 'set up your company');assert.deepEqual(await audit(page), none);
  assert.deepEqual((await page.$$eval('#view-wallet .sidebar .nav-item', (b) => b.filter((x) => x.checkVisibility() || innerWidth < 800 && !x.hidden && !x.classList.contains('fm-away') && x.parentElement.id === 'release-nav').map((x) => x.textContent.trim()))).filter((n) => /Capital|Payroll|Finance|Today/.test(n)), [], 'no empty pages in the menu');
  await page.click('.fg [data-g=open][data-id=company]');await heading(page, 'Set up your company');await page.click('.fg-go [data-g=do]');await page.waitForFunction(() => /Name and structure/.test(document.querySelector('#page-entity.active')?.innerText));await page.goBack();await heading(page, 'setting up your company');await page.goBack();await page.waitForSelector('.fg-lead');await page.click('.fg-steps [data-g=open][data-id=company]');await page.click('.fg-go [data-g=do]');await page.waitForFunction(() => /Name and structure/.test(document.querySelector('#page-entity.active')?.innerText));
  await page.click('.fhm-trail [data-back]');await heading(page, 'your company');assert.deepEqual(v.errors, []);await v.done();
});
test('the EIN is checked, saved on the company record without losing the rest, and the next step follows', { skip }, async () => {
  const v = await visitor(S, { seed: { stage: 'preopening', entity: { name: 'Rivera Cookies LLC', stage: 'existing', jurisdiction: 'Utah', owners: [{ name: 'Jordan Rivera', percentage: 100 }] } } }), { page } = v;await signIn(S, page);
  await heading(page, 'add your EIN');await page.click('.fg-lead [data-g=open]');await page.click('[data-do=ein-new]');await heading(page, 'Get your EIN from the IRS');assert.match(await page.innerText('.fg-page'), /Rivera Cookies LLC/);assert.equal(await page.getAttribute('.fg-how a', 'target'), '_blank');
  await page.fill('#fg-ein', '123');await page.click('.fg-ein button');await page.waitForSelector('#fg-problem');assert.equal(await page.inputValue('#fg-ein'), '123', 'what was typed stays');
  await page.fill('#fg-ein', '123456789');await page.click('.fg-ein button');await page.waitForSelector('.fg-done');assert.match(await page.innerText('.fg-done'), /ending in 6789/);
  const e = v.db.life[v.W].find((r) => r.kind === 'entity').data;assert.equal(e.ein, '12-3456789');assert.equal(e.owners.length, 1);assert.equal(e.name, 'Rivera Cookies LLC');
  await page.click('.fg-page .fhm-go');await heading(page, 'Open a business bank account');assert.deepEqual(v.errors, []);await v.done();
});
test('an open store adds its lease from the step, and comes back to find it done', { skip }, async () => {
  const v = await visitor(S, { width: 1280, seed: { stage: 'operating', entity: { name: 'Rivera Cookies LLC', stage: 'existing' } } }), { page } = v;await signIn(S, page);
  await heading(page, 'connect your books');await page.click('.fg-steps [data-id=lease]');await page.click('.fg-go [data-g=do]');await page.locator('dialog.fj [data-fj-turn]', { hasText: 'Signed lease' }).waitFor();
  await page.setInputFiles('dialog.fj input[type=file]', { name: 'signed-lease.txt', mimeType: 'text/plain', buffer: Buffer.from('LEASE AGREEMENT for a sample store.') });await page.locator('dialog.fj', { hasText: 'Signed lease' }).getByText('Signed lease', { exact: true }).click();await turn(page, 'Upload').click();assert.match(await page.innerText('dialog.fj .fj-err'), /Tick the box/, 'says what is missing');await page.check('.fj-consent input');await turn(page, 'Upload').click();
  for (let i = 0; i < 3; i++) { const b = page.locator('[data-fj-turn] button', { hasText: /Back to my setup guide|Skip|Not now|Continue/ }).first();await b.waitFor();const last = /Back to/.test(await b.innerText());await b.click();if (last) break; }
  await page.waitForSelector('.fg-done');assert.ok(v.calls.some((c) => c.action === 'finish_upload' && c.category === 'Lease'));
  await page.evaluate(() => window.switchTab('dashboard'));await page.click('[data-fj-guide]');assert.deepEqual(v.errors, []);await v.done();
});
test('a step set aside stops coming up first, and can be put back', { skip }, async () => {
  const v = await visitor(S, { seed: { stage: 'operating', entity: { name: 'Rivera Cookies LLC', stage: 'existing' } } }), { page } = v;await signIn(S, page);await heading(page, 'connect your books');
  await page.click('.fg-steps [data-id=books]');await page.click('[data-g=later]');await heading(page, 'connect your bank');await page.click('.fg-steps [data-id=books]');await page.click('[data-g=again]');await page.click('[data-g=home]');await heading(page, 'connect your books');await v.done();
});
test('a partner is added from the step, the page says so, and Back leaves Fran’s window without leaving the wallet', { skip }, async () => {
  const v = await visitor(S, { width: 1280, seed: { stage: 'preopening', entity: { name: 'Rivera Cookies LLC', stage: 'existing' } } }), { page } = v;await signIn(S, page);await heading(page, 'add your EIN');
  await page.click('[data-do=partner]');await page.click('[data-do=team]');await page.waitForSelector('dialog.fj[open] #fj-in');await page.goBack();await page.waitForFunction(() => !document.querySelector('dialog.fj[open]'));assert.match(page.url(), /\/wallet/);
  await page.evaluate(() => window.FranGuide.open('partner'));await page.click('[data-do=team]');await page.fill('dialog.fj #fj-in', 'dev@example.test');await turn(page, 'Add partner').click();await turn(page, 'Email the invitation').click();await turn(page, 'Back to my setup guide').click();
  await page.locator('.fg-done', { hasText: 'Partner added' }).waitFor();assert.ok(v.calls.some((c) => c.action === 'send_team_invite'));assert.deepEqual(v.errors, []);await v.done();
});
const PREOPEN = { stage: 'preopening', entity: { name: 'Rivera Cookies LLC', stage: 'existing', ein: '12-3456789' } }, parts = (v) => v.db.life[v.W].find((r) => r.kind === 'setup').data.parts;
test('opening a help window or a connection and closing it changes nothing; a sent request does', { skip }, async () => {
  const v = await visitor(S, { seed: PREOPEN }), { page } = v;await signIn(S, page);await heading(page, 'open a business bank account');
  for (const [id, ...acts] of [['bank', 'bank-help', 'bank-connect'], ['insurance', 'insurance-help'], ['books', 'books-help'], ['payroll', 'payroll-help']]) for (const a of acts) {
    await page.evaluate((id) => window.FranGuide.open(id), id);if (!await page.locator(`[data-do=${a}]`).count()) continue;await page.click(`[data-do=${a}]`);await page.waitForTimeout(350);await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close());window.FranGuide.reset();window.switchTab('home'); });
    const row = page.locator(`.fg-steps li:has([data-id=${id}])`);await row.waitFor();assert.ok(!/Started|asked for help/.test(await row.innerText()), `${a}: ${await row.innerText()}`);
  }
  await page.waitForTimeout(1500);assert.deepEqual(parts(v), {});
  (v.db.loc[v.W] ??= []).push({ id: 'r1', kind: 'service', record_key: 'r1', wallet_id: v.W, data: { service: 'insurance', consent: true, note: 'Quotes, please' }, created_at: new Date().toISOString() });await page.evaluate(() => window.refreshLocation(true));
  await page.locator('.fg-steps li:has([data-id=insurance])', { hasText: 'You asked for help' }).waitFor();await v.done();
});
test('filing it yourself drops the $297, shows the state fee and asks for the approval papers', { skip }, async () => {
  const v = await visitor(S, { seed: { stage: 'preopening' } }), { page } = v;await signIn(S, page);await heading(page, 'Start here: set up your company');await page.click('.fg-lead [data-g=open]');await page.click('[data-do=company-diy]');await heading(page, 'File your company yourself');
  await page.waitForFunction(() => /Utah’s filing fee, about \$59/.test(document.querySelector('.fg-facts')?.innerText));assert.match(await page.innerText('.fg-go'), /Add the papers/);assert.match(await page.getAttribute('.fg-how a', 'href'), /^https:\/\/www\.sba\.gov\//);
  await page.click('[data-g=home]');await heading(page, 'file your company yourself');assert.ok(!/297/.test(await page.innerText('.fg-lead')));await page.waitForTimeout(1500);assert.equal(parts(v).entity, 'diy');assert.deepEqual(v.errors, []);await v.done();
});
test('a state without paid filing never offers it, and a state with it says the price', () => {
  const closed = plan({ ...NEW, state: 'Idaho', closed: true })[0];assert.ok(!/297/.test(JSON.stringify(closed)));assert.match(closed.how[0], /isn’t open in Idaho/);assert.equal(closed.main[1], 'company-diy');assert.match(plan({ ...NEW, state: 'Utah', fee: '$59' })[0].cost, /\$297/);
  assert.ok(!/297/.test(JSON.stringify(plan({ ...NEW, state: 'Idaho', closed: true, status: at({ entity: 'diy' }) })[0])));
});
test('no leased space: the step reads Not needed, has no date, counts as settled, and setup can finish', { skip }, async () => {
  const rest = { entity: 'saved', banking: 'saved', insurance: 'saved', accounting: 'saved', payroll: 'saved' }, s = plan({ ...NEW, ein: true, status: at({ ...rest, lease: 'none' }) }), html = homeHtml({ name: 'x', pre: true, steps: s });
  assert.equal(next(s), null);assert.match(html, /7 of 7 done/);assert.match(html, /Your setup is done/);assert.match(html, /Not needed/);assert.ok(plan({ ...NEW, status: at({ lease: 'later', entity: 'later' }) }).filter((x) => x.state === 'later').every((x) => !x.by));
  const v = await visitor(S, { seed: PREOPEN }), { page } = v;await signIn(S, page);await page.click('.fg-steps [data-id=lease]');await page.click('[data-do=no-lease]');const row = page.locator('.fg-steps li:has([data-id=lease])', { hasText: 'Not needed' });await row.waitFor();assert.ok(!/By |Start now|Set aside/.test(await row.innerText()));assert.match(await page.innerText('#fg-steps'), /3 of 7 done/);
  await page.click('.fg-steps [data-id=lease]');await page.click('[data-g=again]');await page.click('[data-g=home]');await page.locator('.fg-steps li:has([data-id=lease])', { hasText: 'Start now' }).waitFor();await v.done();
});
test('payroll goes in through the same window: one row per person adds up, total rows are left out, and names stay on the device', { skip }, async () => {
  const v = await visitor(S, { seed: { stage: 'operating', entity: { name: 'Rivera Cookies LLC', stage: 'existing' } } }), { page } = v;await signIn(S, page);await page.click('.fg-steps [data-id=payroll]');await page.click('[data-do=payroll-file]');await page.waitForSelector('dialog.fj input[type=file]', { state: 'attached' });
  await page.setInputFiles('dialog.fj input[type=file]', { name: 'adp.csv', mimeType: 'text/csv', buffer: Buffer.from('Employee,Pay date,Gross wages,Employer taxes\nAvery Sample,12/24/2026,"1,200.50",90\nRiley Sample,12/24/2026,800,60.25\nTotal,12/24/2026,2000.50,150.25\n') });await page.check('.fj-consent input');await turn(page, 'Read the totals').click();
  await page.waitForSelector('.fj-pay');assert.equal(await page.inputValue('.fj-pay [name=gross]'), '2000.5');assert.equal(await page.inputValue('.fj-pay [name=date]'), '2026-12-24');assert.equal(await page.inputValue('.fj-pay [name=provider]'), 'ADP', 'the file’s name says who it came from');await page.fill('.fj-pay [name=provider]', '');await turn(page, 'Save this pay run').click();await page.locator('.fj-err', { hasText: 'payroll service' }).waitFor();await page.fill('.fj-pay [name=provider]', 'ADP');assert.deepEqual(await audit(page), none);await turn(page, 'Save this pay run').click();
  await turn(page, 'Back to my setup guide').click();await page.waitForSelector('.fg-done');const c = v.calls.find((x) => x.action === 'import');assert.deepEqual(c.rows, [{ provider: 'ADP', date: '2026-12-24', gross: 2000.5, taxes: 150.25, benefits: 0, reference: 'ADP 2026-12-24' }]);assert.ok(!/Avery/.test(JSON.stringify(v.calls)));await page.click('[data-do=see]');await page.locator('#page-payroll .fsf-card', { hasText: '$2,151' }).waitFor();
  assert.equal(await page.evaluate(async () => { const p = document.querySelector('#page-payroll');await new Promise((r) => setTimeout(r, 600));let n = 0;const o = new MutationObserver(() => n++);o.observe(p, { childList: true, subtree: true });await new Promise((r) => setTimeout(r, 300));o.disconnect();return n; }), 0, 'the page settles instead of redrawing for ever');assert.ok(await page.locator('#page-payroll [data-la-open]').count(), 'the weekly plan is still one press away');assert.deepEqual(v.errors, []);await v.done();
});
test('the opening plan starts with a few numbers, and says in plain words what they add up to', { skip }, async () => {
  const v = await visitor(S, { seed: PREOPEN }), { page } = v;await signIn(S, page);await page.click('[data-do=plan]');await page.waitForSelector('#page-bizplan .bp-quick');assert.deepEqual(await audit(page), none);const f = (n, x) => page.fill(`.bp-quick [name=${n}]`, x);
  await f('start_month', '2027-06');await f('cost', '400000');await page.evaluate(() => window.refreshLocation(true));assert.equal(await page.inputValue('.bp-quick [name=cost]'), '400000', 'a refresh keeps what was typed');await f('equity', '100000');await f('loan', '300000');await f('revenue_start', '70000');await page.click('.bp-quick [type=submit]');
  await page.locator('#page-bizplan h1', { hasText: 'Your first plan is saved' }).waitFor();assert.ok(!/DSCR|EBITDA/.test(await page.innerText('#page-bizplan')));await page.click('#page-bizplan [data-done]');await page.waitForSelector('#page-home.active .fg-lead');assert.deepEqual(v.errors, []);await v.done();
});
test('the papers are read right: two owners on one line, a landlord whose name ends in "a", and "expires January 31"', async () => {
  await import('../fran-extract.js');const X = (globalThis.window || globalThis).FranExtract || globalThis.FranExtract, head = 'OPERATING AGREEMENT of Nair Cookies LLC, a Utah limited liability company\n', who = (t) => X.read(head + t + '\n', 'agreement.txt', 'entity').fields.owners.map((o) => [o.name, o.percentage]), two = [['Priya Nair', 60], ['Dev Shah', 40]];
  assert.deepEqual(who('Members: Priya Nair, 60%; Dev Shah, 40%'), two);assert.deepEqual(who('Members: Priya Nair (60%) and Dev Shah (40%)'), two);assert.deepEqual(who('MEMBERS\nPriya Nair, 60%\nDev Shah, 40%'), two);
  const l = X.read('LEASE AGREEMENT between Buckeye Plaza LLC (Landlord) and Lee Cookies LLC (Tenant). The term begins February 1, 2024 and expires January 31, 2029. Base rent is $5,000 per month.', 'lease.txt', 'lease').fields;assert.equal(l.landlord.value, 'Buckeye Plaza LLC');assert.equal(l.expiration_date.value, '2029-01-31');
});
const RUN = () => ({ id: 'pay1', kind: 'payroll', record_key: 'pay1', data: { provider: 'ADP', reference: 'ADP 1', date: '2026-12-24', gross: 14250, taxes: 1160, benefits: 0 }, created_at: new Date().toISOString() });
test('past the guide, a step still opens from the everyday Home, and a step set aside stays at the end of the list', { skip }, async () => {
  const v = await visitor(S, { seed: { stage: 'operating', entity: { name: 'Rivera Cookies LLC', stage: 'existing', jurisdiction: 'UT', entity_type: 'LLC', owners: [{ name: 'Jordan Rivera', percentage: 60 }, { name: 'Sam Lee', percentage: 40 }] } } }), { page } = v;await signIn(S, page);await heading(page, 'connect your books');
  await page.evaluate(() => { const J = window.FRAN_JOURNEY;J.choose('lease', 'none');J.choose('accounting', 'later');sessionStorage.setItem('fran_connector_receipt:payroll:connected:' + J.info().wallet.id, '1'); });
  (v.db.loc[v.W] ??= []).push(RUN());v.db.life[v.W].push({ id: 'pol', kind: 'lease', record_key: 'lease', data: { landlord: 'Buckeye Plaza LLC', expiration_date: '2029-01-31' }, created_at: new Date().toISOString() });
  await page.evaluate(() => { const s = window.FRAN_JOURNEY.info;window.FRAN_JOURNEY.info = () => { const i = s();return i && { ...i, status: (k) => k === 'insurance' ? 'saved' : i.status(k) }; };return window.refreshLocation(true); });await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close());window.switchTab('home'); });
  const ein = page.locator('#page-home [data-h=start]', { hasText: 'Add your EIN' });await ein.waitFor();assert.match(await page.innerText('#page-home'), /Set aside\. Pick it up any time/);await ein.click();await page.locator('#page-home [data-h=go]', { hasText: 'Show me how' }).click();await page.waitForSelector('#fg-ein');
  // the company card opens its details, filled in, and the owner confirms the owners without writing to anyone
  await page.evaluate(() => window.switchTab('company'));const card = (t) => page.locator('#page-company .ag-open', { hasText: t }).first();await card('Rivera Cookies LLC').click();await page.locator('#ag-sheet button', { hasText: 'Edit details' }).click();assert.equal(await page.inputValue('#fd-name'), 'Rivera Cookies LLC');assert.equal(await page.locator('.fd-owner').count(), 2);await page.click('#fd-dialog .fd-close');
  await card('2 direct owners').click();await page.locator('#ag-sheet button', { hasText: 'Check and confirm the owners' }).click();await page.click('#fd-dialog .fd-save');await page.waitForFunction(() => /Confirmed by you/.test(document.querySelector('#page-company').innerText));
  await card('2 direct owners').click();await page.locator('#ag-sheet button', { hasText: 'Invite owners' }).click();assert.deepEqual(await page.$$eval('.fd-invite-name strong', (n) => n.map((x) => x.textContent)), ['Sam Lee'], 'never invites the person signed in');
  assert.ok(!v.calls.some((c) => /message|request/.test(c.action || '')));assert.deepEqual(v.errors, []);await v.done();
});
test('"I’m still opening it" keeps the step and its date, and the next one comes up', { skip }, async () => {
  const v = await visitor(S, { seed: { stage: 'preopening', entity: { name: 'Rivera Cookies LLC', stage: 'existing', jurisdiction: 'Utah', ein: '12-3456789' } } }), { page } = v;await signIn(S, page);
  await heading(page, 'open a business bank account');await page.click('.fg-steps [data-id=bank]');await page.click('[data-g=later]');await heading(page, 'find and sign your location');const row = await page.innerText('.fg-steps li:has([data-id=bank])');assert.match(row, /You’re working on it/);assert.match(row, /By /);await v.done();
});
test('an EIN letter with the name in capitals keeps the saved name, owners and state', { skip }, async () => {
  const v = await visitor(S, { seed: { stage: 'operating', entity: { name: 'Rivera Cookies LLC', stage: 'existing', jurisdiction: 'UT', entity_type: 'LLC', owners: [{ name: 'Jordan Rivera', percentage: 100 }] } } }), { page } = v;await signIn(S, page);await page.waitForSelector('.fg');
  const shown = await page.evaluate(() => { const h = document.createElement('div');document.body.append(h);window.FranDetails.review(h, 'entity', { name: { value: 'RIVERA COOKIES LLC', evidence: 'x' }, ein: { value: '12-3456789', evidence: 'x' } });return { name: h.querySelector('#fd-name').value, owner: h.querySelector('[data-o=name]').value, state: h.querySelector('[data-k=jurisdiction]').value }; });
  assert.deepEqual(shown, { name: 'Rivera Cookies LLC', owner: 'Jordan Rivera', state: 'UT' });await v.done();
});
test('the Pricing link on the homepage shows Pricing, and Back never leaves a blank page', { skip }, async () => {
  const v = await visitor(S), { page } = v;await page.goto(S.origin + '/');await page.evaluate(() => { location.hash = 'land-pricing'; });await page.waitForTimeout(300);assert.ok(await page.evaluate(() => document.getElementById('land-pricing').checkVisibility() && document.querySelectorAll('.screen.active').length === 1));await page.goBack();await page.waitForTimeout(300);assert.ok(await page.evaluate(() => document.getElementById('s-landing').checkVisibility()));await v.done();
});
test('a bank that was just connected shows as connected everywhere, with no reload', { skip }, async () => {
  const v = await visitor(S, { seed: PREOPEN }), { page } = v;await signIn(S, page);await heading(page, 'open a business bank account');await page.evaluate(() => { window.Plaid = { create: (o) => ({ open: () => o.onSuccess('made-up', { accounts: [{ id: 'a1' }], institution: { name: 'First Bank' } }) }) }; });
  await page.evaluate(() => window.FranGuide.open('bank'));await page.click('[data-do=bank-connect]');await page.waitForFunction(() => window.FranGuide.count()?.done === 2);await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close());window.switchTab('banking'); });
  await page.waitForFunction(() => /\$18,250/.test(document.querySelector('#page-banking').innerText));assert.ok(!/Cash in bank\s+Not connected/.test(await page.innerText('#page-banking')));await v.done();
});
test('a scanned policy is never a dead end: its few details are typed, the step is done and the date shows', { skip }, async () => {
  const v = await visitor(S, { width: 1280, seed: { stage: 'operating', entity: { name: 'Rivera Cookies LLC', stage: 'existing' } } }), { page } = v;await signIn(S, page);await heading(page, 'connect your books');await page.click('.fg-steps [data-id=insurance]');await page.click('[data-do=insurance-type]');await page.waitForSelector('.fj-pay [name=insurer]');assert.deepEqual(await audit(page), none);
  await page.fill('.fj-pay [name=insurer]', 'Sample Mutual');await page.fill('.fj-pay [name=covers]', 'General liability');await page.fill('.fj-pay [name=ends]', '2020-01-01');await turn(page, 'Save this policy').click();await page.locator('.fj-err', { hasText: 'already ended' }).waitFor();await page.fill('.fj-pay [name=ends]', '2099-08-01');await turn(page, 'Save this policy').click();
  await turn(page, 'That’s all of them').click();await turn(page, 'Back to my setup guide').click();await page.waitForSelector('.fg-done');const c = v.calls.find((x) => x.kind === 'compliance');assert.equal(c.data.title, 'Renew insurance: General liability with Sample Mutual');assert.equal(c.data.due, '2099-08-01');
  await page.click('[data-do=see]');await page.locator('#page-insurance .fsf-card', { hasText: 'Aug 1, 2099' }).waitFor();assert.deepEqual(v.errors, []);await v.done();
});
test('the menu stays the same from the first step to the last', { skip }, async () => {
  const v = await visitor(S, { seed: { stage: 'operating', entity: { name: 'Rivera Cookies LLC', stage: 'existing' } } }), { page } = v;await signIn(S, page);await page.waitForSelector('.fg');const menu = () => page.evaluate(() => window.FranGuide.menu()), was = await menu();assert.ok(was.includes('company') && was.includes('documents'));
  (v.db.loc[v.W] ??= []).push(RUN());await page.evaluate(() => window.refreshLocation(true));await page.waitForFunction(() => window.FranGuide.count().done === 2);assert.deepEqual(await menu(), was);await v.done();
});
test('what is under way is never called nothing to do, and a brand comes before a location', () => {
  const s = plan({ ...NEW, ein: true, status: at({ entity: 'saved', banking: 'exploring', lease: 'exploring', accounting: 'later', insurance: 'later', payroll: 'later' }) }), h = homeHtml({ name: 'x', pre: true, steps: s });assert.match(h, /Under way: open a business bank account/);assert.ok(!/Nothing needs you/.test(h));assert.match(h, /Before your first sale/, 'a step set aside keeps its time');
  const l = plan({ ...NEW, brand: false }).find((x) => x.id === 'lease');assert.equal(l.when, 'After you choose a brand');assert.match(stepHtml(l, plan(NEW)), /Choose your brand first/);
});
test('asking for help says who answers and where, and promises no time; the homepage speaks to open stores too', () => {
  assert.match(read('fran-ecosystem.js'), /answers under Support, in All pages\. We don’t promise a reply time/);const home = read('index.html');assert.match(home, /Opening a store\?/);assert.match(home, /Already open\?/);
});
test('a scan is sorted by its file name, because it has no text to read', async () => {
  await import('../fran-extract.js');const X = (globalThis.window || globalThis).FranExtract || globalThis.FranExtract, t = (n) => X.classify('', n).type;assert.equal(t('policy.pdf'), 'insurance');assert.equal(t('articles.pdf'), 'entity');assert.equal(t('scan-0012.pdf'), 'other');
});
test('"Add everything at once" opens the folder drop, sorts what it gets, and comes back to the guide', { skip }, async () => {
  const v = await visitor(S, { seed: { stage: 'operating', entity: { name: 'Rivera Cookies LLC', stage: 'existing' } } }), { page } = v;await signIn(S, page);await heading(page, 'connect your books');await page.click('#page-home [data-do=fran]');await turn(page, 'Add a batch of files').click();await page.waitForSelector('dialog.fj input[type=file][multiple]', { state: 'attached' });
  await page.setInputFiles('dialog.fj input[type=file]', { name: 'policy.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 a made-up scan') });await page.check('.fj-consent input');await page.click('dialog.fj .fj-go');await page.waitForSelector('.fj-pay [name=insurer]', { timeout: 20000 });
  await page.fill('.fj-pay [name=insurer]', 'Sample Mutual');await page.fill('.fj-pay [name=covers]', 'Workers compensation');await page.fill('.fj-pay [name=ends]', '2099-08-01');await turn(page, 'Save this policy').click();await turn(page, 'That’s all of them').click();await turn(page, 'Back to my setup guide').click();
  await page.waitForFunction(() => window.FranGuide.count().done === 2 && !document.querySelector('dialog[open]'));assert.deepEqual(v.errors, []);await v.done();
});
test('the bank step names a bank for an owner without one, by whether the store takes cash', () => {
  const steps = plan({ ...NEW, ein: true, status: at({ entity: 'saved' }) }), bank = steps.find((s) => s.id === 'bank'), ask = stepHtml(bank, steps), cash = stepHtml(bank, steps, { cash: 'yes' }), card = stepHtml(bank, steps, { cash: 'no' });
  assert.match(ask, /Will the store take cash\?/);assert.doesNotMatch(ask, /A good fit/);assert.match(cash, /A good fit: Chase Business Complete Checking/);assert.match(card, /A good fit: Relay business checking/);assert.match(card, /not a bank\. Its banking is through Thread Bank, Member FDIC/);
  for (const h of [cash, card]) { assert.match(h, /Fees read on \S+ on January 1, 2027/);assert.match(h, /nobody pays us/);assert.match(h, /For a card: Chase Ink Business Unlimited/);assert.match(h, /Nobody pays us for this either/);assert.equal((h.match(/fhm-go/g) || []).length, 1, 'one main button'); }
  const open = plan({ ...NEW, pre: false }), live = open.find((s) => s.id === 'bank');assert.doesNotMatch(stepHtml(live, open), /Will the store take cash/, 'an open store already has a bank');
});
test('picking cash or cards on the bank step shows the named bank and saves nothing', { skip }, async () => {
  const v = await visitor(S, { seed: PREOPEN }), { page } = v;await signIn(S, page);await heading(page, 'open a business bank account');await page.click('.fg-lead [data-g=open]');
  await page.click('[data-g=cash][data-v=yes]');await page.locator('.fg-picked', { hasText: 'Chase Business Complete Checking' }).waitFor();await page.click('[data-g=cash][data-v=no]');await page.locator('.fg-picked', { hasText: 'Relay business checking' }).waitFor();
  assert.equal(await page.locator('[data-g=cash][aria-pressed=true]').count(), 1);assert.deepEqual(parts(v), {});assert.deepEqual(v.errors, []);await v.done();
});
