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
