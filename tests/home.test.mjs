// Home: what it suggests, what it says about the numbers, and that it stays free of AI calls. Made-up stores; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), src = read('fran-home.js');
const window = {}, realm = vm.createContext({ window, document: { querySelector: () => null, getElementById: () => null }, location: { search: '' }, URLSearchParams, Date, Math, Intl });
vm.runInContext(read('fran-portfolio-model.js'), realm);vm.runInContext(src, realm);const P = vm.runInContext('FranPortfolioModel', realm);
const { demo, core: { starts, storeStarts, deskStarts, insights, about, pageHtml, claudeLink } } = window.FranHome, today = '2026-12-29', ui = (x) => ({ q: '', off: {}, ...x }), x = (o) => ({ today, P, rows: demo(today), ...o });

test('each kind of problem is one line, however many stores have it, most urgent first', () => {
  const s = starts(x());assert.equal(s[0].id, 'bank');assert.equal(s[0].title, 'Reconnect the bank at one store');assert.equal(s[0].list[0].name, 'Northside');
  assert.ok(s.some((i) => i.id === 'close' && i.title === 'Finish the November books at one store'));assert.match(s.find((i) => i.id === 'insurance').why, /Ends Jan 10/);
  const all = demo(today);for (const r of all) r.summary.bankAction = true;const b = storeStarts(all, today).find((i) => i.id === 'bank');assert.equal(b.title, 'Reconnect the bank at all 4 stores');assert.equal(b.list.length, 4);
});
test('last month’s books are not chased before the 15th', () => { assert.ok(!storeStarts(demo('2026-12-10'), '2026-12-10').some((i) => i.id === 'close')); });
test('a parent company and a store that failed to load are never counted', () => {
  const rows = demo(today);rows[0].wallet.wallet_type = 'holding';rows[1] = { wallet: rows[1].wallet, error: true };const [cash] = insights(x({ rows }));assert.equal(cash[1], '$35,350');assert.match(cash[2], /all 2 stores/);
});
test('sales are compared only across stores that finished both months, and coverage is said', () => {
  const s = insights(x()).find((i) => /sales$|sales,/.test(i[2]) && i[0] === 'books');assert.match(s[2], /November sales, 3 of 4 stores/);assert.equal(s[1], '$214,800');assert.match(s[3], /Up 1\.3% from October/);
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

test('a question asked inside one wallet names it; across all stores it does not', () => {
  const sent = (here) => decodeURIComponent(pageHtml(x({ here }), ui({ asked: true, q: 'How much cash do we have?' })).match(/new\?q=([^"]*)"/)[1]);
  assert.equal(sent(), 'Use my FranWallet connection. How much cash do we have?');
  assert.equal(sent({ name: 'Lakeview' }), 'Use my FranWallet connection. This is about Lakeview. Answer for it unless I name another one. How much cash do we have?');
  assert.match(sent({ name: 'A & B Management', parent: true }), /This is about A & B Management, which is a company, not a store\./);
  assert.match(pageHtml(x({ here: { name: 'Lakeview' } }), ui()), /placeholder="Ask about Lakeview, or say what you want done"/);
});
