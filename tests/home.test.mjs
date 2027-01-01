// Home: what it suggests, what it says about the numbers, and that it stays free of AI calls. Made-up stores; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), src = read('fran-home.js');
const window = {}, realm = vm.createContext({ window, document: { querySelector: () => null, getElementById: () => null }, location: { search: '' }, URLSearchParams, Date, Math, Intl });
vm.runInContext(read('fran-portfolio-model.js'), realm);vm.runInContext(src, realm);const P = vm.runInContext('FranPortfolioModel', realm);
const { demo, core: { starts, storeStarts, deskStarts, insights, runInsights, scheduleGaps, weekStart, about, pageHtml, claudeLink } } = window.FranHome, today = '2026-12-29', ui = (x) => ({ q: '', off: {}, ...x }), x = (o) => ({ today, P, rows: demo(today), ...o });

test('each kind of problem is one line, however many stores have it, most urgent first', () => {
  const s = starts(x());assert.equal(s[0].id, 'bank');assert.equal(s[0].title, 'Reconnect the bank at Northside');assert.equal(s[0].list[0].name, 'Northside');
  assert.ok(s.some((i) => i.id === 'close' && i.title === 'Finish the November books at Harbor'));assert.match(s.find((i) => i.id === 'insurance').why, /Ends Jan 10/);
  const all = demo(today);for (const r of all) r.summary.bankAction = true;const b = storeStarts(all, today).find((i) => i.id === 'bank');assert.equal(b.title, 'Reconnect the bank at all 4 stores');assert.equal(b.list.length, 4);
});
test('last month’s books are not chased before the 15th', () => { assert.ok(!storeStarts(demo('2026-12-10'), '2026-12-10').some((i) => i.id === 'close')); });
test('a parent company and a store that failed to load are never counted', () => {
  const rows = demo(today);rows[0].wallet.wallet_type = 'holding';rows[1] = { wallet: rows[1].wallet, error: true };const [cash] = insights(x({ rows }));assert.equal(cash[1], '$35,350');assert.match(cash[2], /all 2 stores/);
});
test('sales are compared only across stores that finished both months, and coverage is said', () => {
  const s = insights(x()).find((i) => /sales$|sales,/.test(i[2]) && i[0] === 'books');assert.match(s[2], /November sales, 3 of 4 stores/);assert.equal(s[1], '$214,800');assert.match(s[3], /Up 1\.3% from October/);assert.match(s[3], /Leaves out Harbor: November books aren’t finished\./);
});
test('a loss is named with its store; missing figures give no line instead of a zero', () => {
  const rows = demo(today);rows[2].summary.financial.at(-1).operating = -2100;const l = insights(x({ rows })).find((i) => /lost money/.test(i[2]));assert.equal(l[1], '1 of 3');assert.match(l[3], /Eastgate.*-\$2,100/);
  for (const r of rows) { r.summary.cash = null;r.summary.financial = []; }assert.equal(insights(x({ rows })).length, 0);
});
test('private email and email someone already has stay off Home', () => {
  const t = (o) => ({ id: 'a', title: 'Reply', from: 'Dana', subject: 'Hi', due_on: null, ...o }), d = deskStarts({ open: [t({ held: 'legal' }), t({ id: 'b', given_to: 'n1' }), t({ id: 'c', due_on: today })] }, null, today);
  assert.equal(d.out.length, 1);assert.equal(d.out[0].mail, 'c');assert.ok(d.out[0].late);
});
test('typed text and record text are escaped, and a question opens in the person’s own Claude', () => {
  const bad = '<img src=x onerror=alert(1)>', rows = demo(today);rows[1].wallet.name = bad;rows[1].summary.bankStatus = bad;const kept = starts(x({ rows }))[0];
  for (const h of [pageHtml(x({ rows }), ui()), pageHtml(x({ rows }), ui({ at: 'bank', kept })), pageHtml(x(), ui({ asked: true, q: bad }))]) assert.ok(!h.includes('<img'));
  assert.match(claudeLink('a & b'), /^claude:\/\/claude\.ai\/new\?q=a%20%26%20b$/);assert.match(pageHtml(x(), ui({ asked: true, q: 'How is cash?' })), /href="claude:\/\/claude\.ai\/new\?q=Use%20my%20FranWallet/);
});
test('a question about cash offers Finance, whether or not Claude is used', () => { assert.equal(about('Do we have the cash for payroll?', {}).map((a) => a[0]).join(), 'banking,payroll');assert.equal(about('Any new email?', {}).length, 0); });
test('no dropdowns or folds, no AI call, and nothing sends', () => {
  assert.ok(!/<(details|summary|select|datalist)\b|createElement\(['"](details|select)/.test(src));assert.ok(!/fetch\(|inbox_send|send_message|write_message|inbox_draft/.test(src));
});
test('Home opens first; the dashboard keeps its own place in the menu', () => {
  assert.match(read('wallet.html'), /switchTab\(window\.FranHome\?'home':'dashboard'\)/);assert.match(src, /'Dashboard' : 'Home'/);assert.ok(read('wallet.html').indexOf('fran-home.js') > read('wallet.html').indexOf('fran-desk.js'));
});

test('a bank connected twice is said plainly, never as "nothing connected"', () => {
  vm.runInContext(read('fran-wallet-model.js'), realm);const M = realm.FranWalletModel || window.FranWalletModel || vm.runInContext('FranWalletModel', realm), one = (item_id) => ({ item_id, institution: 'Sample Bank', last_synced: today, accounts: [{ type: 'checking', name: 'Main', mask: '0001', available: 100 }] });
  const twice = window.FranHome.core.oneInsights(M, { wallet: { id: 'a' }, records: [], books: [], banks: [one('x'), one('y')] }, today), once = window.FranHome.core.oneInsights(M, { wallet: { id: 'a' }, records: [], books: [], banks: [one('x')] }, today);
  assert.equal(twice[0][1], '2 accounts');assert.match(twice[0][3], /connected twice/);assert.equal(once[0][1], '$100');
});

// ---------- the opening screen of someone who runs stores ----------
const runs = (o) => x({ today: '2026-12-30', rows: demo('2026-12-30'), runs: true, ...o });
test('someone who runs stores opens to their own work, hours, labor and sales; never cash, loans, profit or bank chores', () => {
  const v = runs({ desk: deskStarts({ lead: false, open: [{ id: 'a', title: 'Order boxes', kind: 'todo', given_to: 'n1', due_on: '2026-12-30' }] }, null, '2026-12-30').out }), html = pageHtml(v, ui());
  assert.equal(starts(v).map((s) => s.id).join(), 'mail-a,schedule');assert.match(html, /hours scheduled this week/);assert.match(html, /of November sales went to labor/);assert.match(html, /November sales/);
  assert.ok(!/In the bank|operating|lost money|Reconnect|Connect |policy|insurance|Owed|bank|BILL|payroll up to date/i.test(html), html);
});
test('missing bank, book and policy answers are left out, not shown as zero or as something to connect', () => {
  const rows = demo('2026-12-30').map((r) => ({ wallet: r.wallet, summary: { scheduling: r.summary.scheduling, pay: r.summary.pay, financial: r.summary.financial.map(({ operating, ...f }) => f) } })), v = runs({ rows });
  assert.equal(starts(v).map((s) => s.id).join(), 'schedule');assert.ok(!pageHtml(v, ui()).includes('$0'));assert.equal(insights(runs({ rows: rows.map((r) => ({ wallet: r.wallet, summary: {} })) })).length, 0);
});
test('next week’s schedule: from Wednesday, only stores that are running, and unposted hours are counted', () => {
  assert.equal(weekStart('2026-12-30'), '2026-12-28');assert.equal(weekStart('2027-01-03'), '2026-12-28');assert.equal(weekStart('2027-01-04'), '2027-01-04');assert.equal(scheduleGaps(demo('2027-01-01'), '2027-01-01').start, '2027-01-04', 'the same Monday Payroll names');
  const g = (d) => scheduleGaps(demo(d), d).list.map((l) => l.name + ': ' + l.note);assert.equal(g('2026-12-29').length, 0);assert.equal(g('2026-12-30').join('; '), 'Eastgate: No shifts yet; Harbor: 77 of 217 hours not posted');
  const closed = demo('2026-12-30');closed[2].summary.scheduling.days = [];assert.ok(!scheduleGaps(closed, '2026-12-30').list.some((l) => l.name === 'Eastgate'));
});
test('a lead’s Home still hides work someone already has; Re: and Fwd: are taken off an email title', () => {
  const open = [{ id: 'a', title: 'Re: Fwd: Sink', from: 'Pat' }, { id: 'b', title: 'Boxes', given_to: 'n1' }];assert.equal(deskStarts({ lead: true, open }, null, today).out.map((o) => o.title).join(), 'Sink');assert.equal(deskStarts({ lead: false, open }, null, today).out.length, 2);
});
test('a question asked inside one wallet names it; across all stores it does not', () => {
  const sent = (here) => decodeURIComponent(pageHtml(x({ here }), ui({ asked: true, q: 'How much cash do we have?' })).match(/new\?q=([^"]*)"/)[1]);
  assert.equal(sent(), 'Use my FranWallet connection. How much cash do we have?');
  assert.equal(sent({ name: 'Lakeview' }), 'Use my FranWallet connection. This is about Lakeview. Answer for it unless I name another one. How much cash do we have?');
  assert.match(sent({ name: 'A & B Management', parent: true }), /This is about A & B Management, which is a company, not a store\./);
  assert.match(pageHtml(x({ here: { name: 'Lakeview' } }), ui()), /placeholder="Ask about Lakeview, or say what you want done"/);
});

test('the first thing is open on Home, with the button that does it; the rest follow', () => {
  const html = pageHtml(x(), ui()), first = html.slice(html.indexOf('fhm-first'), html.indexOf('fhm-then'));
  assert.match(html, /Start here/);assert.match(first, /data-h="go"[^>]*>Reconnect: Northside</);assert.equal(html.split('Reconnect the bank at Northside').length, 2, 'said once');assert.equal((html.match(/fhm-go/g) || []).length, 1, 'one main button');
});
test('old payroll imports never say payroll is missing, and only the newest payroll from every source can', () => {
  const rows = demo(today), s = rows[2].summary, job = () => storeStarts(rows, today).find((i) => i.id === 'payroll');
  for (const r of rows) r.summary.pay = { months: [{ start: '2026-10-01', end: '2026-10-07', cost: 9000 }] };assert.equal(job(), undefined, 'an October import is not the newest payroll');
  s.pay.through = today;assert.equal(job(), undefined);s.pay.through = '2026-10-07';assert.match(job().list[0].note, /On file through Oct 7/);assert.equal(job().list.length, 1);
});
test('a store with less than a week of payroll in the bank is offered with the work, and never guessed', () => {
  const rows = demo(today), s = rows[2].summary;s.cash = 480;s.pay = { months: [{ start: '2026-12-01', end: '2026-12-22', cost: 13500 }] };const low = () => storeStarts(rows, today).find((i) => i.id === 'short');
  assert.equal(low().title, 'Eastgate has less than a week of payroll in the bank');assert.equal(low().route, 'capital');assert.match(low().list[0].note, /\$480 in the bank\. A week of payroll is about \$4,295/);
  s.cash = null;assert.equal(low(), undefined);s.cash = 480;s.bankDate = '2026-12-10';assert.equal(low(), undefined, 'an old balance says nothing about today');s.bankDate = today;s.pay = { months: [] };assert.equal(low(), undefined);
  s.pay = { months: [{ start: '2026-12-01', end: '2026-12-22', cost: 13500 }] };assert.ok(!/payroll in the bank/.test(pageHtml(x({ rows, runs: true }), ui())), 'not for someone who only runs stores');
});
test('with nothing to do, Home says what was checked', () => { const html = pageHtml({ today, one: { name: 'Lakeview', list: [], insights: [], sources: ['bank accounts', 'QuickBooks'] } }, ui());assert.match(html, /Nothing needs you right now\. Fran checked your bank accounts and QuickBooks\./); });

test('work that needs someone else comes with the message written from the records, and nothing sends it', () => {
  const all = storeStarts(demo('2026-12-31'), '2026-12-31'), by = (id) => all.find((i) => i.id === id);
  assert.match(by('schedule').draft.text, /Eastgate: No shifts yet/);assert.match(by('insurance').draft.text, /General liability, Sample Mutual/);assert.equal(by('close').draft.to, 'your bookkeeper');
  const html = pageHtml(x({ today: '2026-12-31' }), ui({ at: 'schedule', kept: by('schedule') }));assert.match(html, /<textarea name="letter"/);assert.match(html, /Nothing is sent from here/);
});
test('handing work over shows the one line the other person will see, with its stores and date, before it is saved', () => {
  const s = storeStarts(demo('2026-12-31'), '2026-12-31').find((i) => i.id === 'schedule'), html = pageHtml(x({ today: '2026-12-31', people: [{ id: 'n1', name: 'Ben Ortiz' }] }), ui({ at: s.id, kept: s, to: { id: 'n1', name: 'Ben Ortiz' }, due: '2027-01-01' }));
  assert.match(html, /What Ben Ortiz will see/);assert.match(html, /Post next week’s schedule at 2 stores: Eastgate, Harbor<\/b><small data-due>Due Jan 1/);assert.match(html, /gives no new access/);
});

test('late store work, which opens with its step written, comes before a late email', () => {
  const box = { lead: true, open: [{ id: 'm', title: 'Re: sink', subject: 'sink', from: 'A', due_on: '2026-12-20' }] }, late = deskStarts(box, null, today).out[0];
  const s = starts(x({ desk: [late] }));assert.ok(late.late);assert.equal(s[0].id, 'bank');assert.ok(s.findIndex((i) => i.id === late.id) > 0);
});
const core = window.FranHome.core;
test('Home and Today share one first job, and putting it off moves both on', () => {
  const rows = window.FranHome.demo('2027-01-01'), x = { rows, today: '2027-01-01', desk: [] }, first = core.firstJob(x);assert.equal(first.id, core.starts(x)[0].id);
  assert.equal(core.firstJob(x, { [first.id]: { until: '2027-01-02' } }).id, core.starts(x)[1].id);assert.equal(core.firstJob({ rows: [], today: '2027-01-01' }), null);
});
test('a month of sales says which stores it covers, and never counts an unfinished month', () => {
  const rows = window.FranHome.demo('2027-01-01'), s = core.monthSales(rows, '2027-01-01', 'December');
  assert.equal(s.label, 'December 2026');assert.equal(s.stores, 3);assert.equal(s.of, 4);assert.equal([...s.out].join(), 'Harbor');assert.equal(s.amount, '$214,800');
  assert.equal(core.monthSales(rows, '2027-01-01', 'December', ['Harbor']), null);assert.equal(core.monthSales(rows, '2027-01-01', 'March'), null);
  rows[0].summary.financial.at(-1).partial = true;assert.equal(core.monthSales(rows, '2027-01-01', 'December').stores, 2);
  rows[3].summary.company = { operating_status: 'closed' };assert.ok(!core.monthSales(rows, '2027-01-01', 'December').out.includes('Harbor'), 'a closed store isn’t missing');
});

// ---------- one store gets the same checks as all stores, and agrees with its own pages ----------
vm.runInContext(read('fran-wallet-model.js'), realm);const M1 = realm.FranWalletModel || window.FranWalletModel || vm.runInContext('FranWalletModel', realm), day1 = '2027-01-01';
const shift = (from, n, hours) => Array.from({ length: n }, (_, i) => ({ date: new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10), hours, published_hours: hours, shifts: 4 }));
const store1 = (days, labor, laborStatus = 'ready') => ({ wallet: { id: 'a', name: 'Lakeview', wallet_type: 'store' }, banks: [], books: [], laborStatus, labor, records: days ? [{ id: 'd', kind: 'document', updated_at: day1, data: { schedule_summary: { start: days[0].date, end: days.at(-1).date, days, hours: 1, shifts: 1 } } }] : [] });
const week = (start, published_hours, closed = false) => ({ start, published_hours, closed }), ran = [{ start: '2026-12-21', worked_hours: 215, sales: 20110, labor_percent: 27.8 }], more = (s, o) => core.oneMore(M1, s, day1, o);
test('one store is told when next week has no posted shifts, for the same Monday Payroll names', () => {
  const s = more(store1(shift('2026-12-14', 21, 30), { weeks: ran, ahead: [week('2026-12-28', 224), week('2027-01-04', 0)] }))[0];
  assert.equal(s.id, 'schedule');assert.match(s.why, /The week starts Jan 4/);assert.equal(s.act, 'Plan next week');assert.match(s.draft.text, /Lakeview/);
  assert.equal(more(store1(null, { weeks: ran, ahead: [week('2026-12-28', 224), week('2027-01-04', 0)] })).length, 1, 'no saved export, but Payroll knows the week is empty');
  assert.equal(more(store1(shift('2026-12-14', 21, 30), { weeks: ran, ahead: [week('2026-12-28', 224), week('2027-01-04', 210)] })).length, 0, 'Payroll has the shifts');
  assert.equal(more(store1(shift('2026-12-14', 21, 30), null, 'loading')).length, 0, 'not said while it is still being read');
  assert.equal(more(store1(shift('2026-12-14', 21, 30), { weeks: ran, ahead: [week('2026-12-28', 0), week('2027-01-04', 0, true)] })).length, 0, 'the store is closed that week');
  assert.equal(more(store1(null, { weeks: [], ahead: [week('2026-12-28', 0), week('2027-01-04', 0)] })).length, 0, 'a store that isn’t running');
});
test('one store lists renewals within 60 days once, and the payments Finance counts', () => {
  const r = (date, title, kind = 'Insurance') => ({ date, title, kind, source: 'From a policy' }), renewals = [r('2027-02-15', 'Business property renewal'), r('2026-12-20', 'City license', 'Business license'), r('2027-04-01', 'Too far off')];
  const s = more(store1(null, null, 'none'), { renewals, review: 20 });assert.equal(s.map((i) => i.title).join('; '), 'Start on this: Business property renewal; Check on this: City license; Review 20 payments');
  assert.match(s[0].why, /Due Feb 15, in 45 days/);assert.ok(s[1].late);assert.match(s[0].draft.text, /business property policy for Lakeview ends Feb 15, 2027/);
  assert.equal(more(store1(null, null, 'none'), { renewals, list: [{ title: 'Business property renewal', period: '2027-02-15' }] }).length, 1, 'already on the list as a deadline');
  assert.equal(more(store1(null, null, 'none'), { renewals, review: 20, shut: true }).length, 0, 'a closed store');
  assert.equal(M1.toReview({ transactions: [{ pending: true }, { reviewed: true }, { accounting_synced: true }, {}] }), 1);assert.equal(M1.toReview(null), 0);
});
test('an overdue bill leads, and one that someone else has or that waits on an answer does not show', () => {
  const bill = (id, o) => ({ id, kind: 'bill', status: 'open', title: 'Pay ' + id, vendor: 'Pipe Co', amount_cents: 123450, amount_state: 'agreed', owner_id: null, due_on: '2026-12-30', ...o });
  const out = deskStarts(null, null, day1, { me: 'me', items: [bill('a'), bill('b', { owner_id: 'ben' }), bill('c', { status: 'waiting' }), bill('d', { due_on: '2027-01-09' })] }).out;
  assert.equal(out.map((s) => s.id).join(), 'bill-a');assert.match(out[0].why, /2 days late, \$1,234\.50/);assert.equal(starts(x({ today: day1, desk: out }))[0].id, 'bill-a');
});
test('with one store the bank card speaks about one store, and Today gets the same button words', () => {
  const s = storeStarts(demo(today), today)[0];assert.ok(!/these stores|Open one/.test(s.say), s.say);assert.equal(core.goLabel(s), 'Reconnect: Northside');
});
test('a labor figure says where it comes from', () => { assert.match(insights(x()).find((i) => /labor/.test(i[2]))[3], /From QuickBooks\. Payroll uses Gusto/); });
test('a closed store keeps its filings, loans and policies, and is never asked for payroll money', () => {
  const p = (id, action) => ({ id, action, rank: 90, title: id, finding: '', source: '', uncertainty: '' }), x = { today: day1, one: core.afterClosing({ name: 'Oak', list: [p('file', 'task'), p('loss', 'finance'), p('loan', 'debt'), p('pay', 'payroll'), p('policy', 'insurance')], short: [{ id: 'short', rank: 99 }], more: [{ id: 'schedule', rank: 78 }], insights: [], sources: [] }) };
  assert.deepEqual([...core.starts(x)].map((s) => s.id).sort(), ['file', 'loan', 'policy']);assert.match(core.pageHtml(x, { at: 'home', off: {}, q: '' }), /Oak has closed,/);
});
test('which stores have closed is asked once for a store’s own page, and again only after a failure', async () => {
  const s = read('fran-portfolio.js'), part = s.slice(s.indexOf('let statusAsked'), s.indexOf('async function load(')), make = new Function('requestStatus', 'sb', 'ME', `let marks={};const isShut=(id)=>marks[id]==='closed';${part};return closedFor;`), sb = { auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } };
  let n = 0;const ask = make(async () => { n++;if (n === 1) throw Error('down');return { oak: 'closed', elm: 'operating' }; }, sb, { id: 'a' });
  assert.equal(await ask('oak'), null);assert.deepEqual(await Promise.all([ask('oak'), ask('elm')]), [true, false]);assert.equal(await ask('oak'), true);assert.equal(n, 2);
  const me = { id: 'a' }, late = make(async () => { me.id = 'b';return { oak: 'closed' }; }, sb, me);assert.equal(await late('oak'), null, 'an answer that lands after someone else signed in is dropped');
});
test('someone who only runs stores gets one button for a job that covers several, and it opens all of them', () => {
  const rows = demo('2026-12-30'), v = runs({ rows }), job = starts(v).find((s) => s.list?.length > 1), one = (html) => html.match(/<div class="fhm-first">[\s\S]*?<\/div><\/div>/)[0];
  assert.ok(job, 'the made-up stores have a job for more than one store');
  const off = Object.fromEntries(starts(v).filter((s) => s.id !== job.id).map((s) => [s.id, {}])), home = one(pageHtml(v, ui({ off })));
  assert.match(home, new RegExp(`data-h="start"[^>]*>See all ${job.list.length} stores<`));assert.equal(home.match(/<button/g).length, 1);
  const page = pageHtml(v, ui({ at: job.id, kept: job }));for (const l of job.list) assert.ok(page.includes(l.name), l.name);assert.equal(page.match(/<em>Open store<\/em>/g).length, job.list.length);
  assert.doesNotMatch(pageHtml(x(), ui()), /Open store/, 'an owner’s page is as before');
});
