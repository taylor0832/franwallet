// Pages never say all is well before they have read what that depends on, and never show an engineer's words. Made-up stores only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const load = (f) => { const module = { exports: {} };vm.runInNewContext(read(f), { module, Intl, Date, Math, Number, String, Map, Set, console });return module.exports; };
const M = load('fran-wallet-model.js'), { bankingCard, cardHtml } = load('fran-store-first.js'), today = '2027-01-01';
const store = () => ({ wallet: { id: 'w', name: 'Lakeview' }, books: [], banks: [{ institution: 'Sample Bank', last_synced: '2027-01-01', accounts: [{ id: 'a', name: 'Checking', mask: '1111', type: 'checking', available: 2100 }] }], records: [] });

test('Finance says it is still checking until payroll and this month’s payments are in', () => {
  for (const o of [{ pay: 'wait', ledger: 'ok' }, { pay: 'ok', ledger: 'wait' }, { pay: 'wait', ledger: 'wait' }]) {
    const c = bankingCard(store(), M, today, o);
    assert.equal(c.calm, undefined);assert.match(c.wait, /^Still checking this balance against /);assert.equal(c.figure, '$2,100');
    assert.match(cardHtml(c), /class="fsf-calm fsf-wait" role="status"/);assert.doesNotMatch(cardHtml(c), /Nothing here needs you/);
  }
  assert.match(bankingCard(store(), M, today, { pay: 'wait', ledger: 'ok' }).wait, /this week’s payroll\.$/);
  assert.match(bankingCard(store(), M, today, { pay: 'ok', ledger: 'wait' }).wait, /this month’s payments\.$/);
});
test('a check that could not be read is said, never passed off as all clear', () => {
  const c = bankingCard(store(), M, today, { pay: 'failed', ledger: 'ok' });
  assert.equal(c.calm, undefined);assert.match(c.wait, /hasn’t been checked against this week’s payroll, because payroll couldn’t be read/);
  assert.match(bankingCard(store(), M, today, { pay: 'ok', ledger: 'failed' }).wait, /this month’s payments, because the payments couldn’t be read/);
});
test('all clear is said only once both are in, and a shortfall or unreviewed payments still win', () => {
  assert.equal(bankingCard(store(), M, today, { pay: 'ok', ledger: 'ok' }).calm, 'Nothing here needs you right now.');
  const short = { say: 'There was $2,100 in the bank. A week of payroll here is about $3,900. More.', act: 'See what’s needed', route: 'capital' };
  assert.match(bankingCard(store(), M, today, { short, pay: 'ok', ledger: 'wait' }).need, /A week of payroll here is about \$3,900\. The bank has less than that\./);
  assert.match(bankingCard(store(), M, today, { review: 2, pay: 'wait', ledger: 'ok' }).need, /2 payments haven’t/);
});
test('this month’s activity reports a miss and offers another try, so it never sits on Loading', () => {
  const ledger = read('fran-spend-ledger.js'), page = read('fran-wallet-experience.js');
  assert.match(ledger, /setTimeout\(\(\)=>no\(Error\('This month’s activity took too long to load\.'\)\),20000\)/);
  assert.match(ledger, /new CustomEvent\('fran:ledger',\{detail:\{wallet,data:null,error:e\.message\}\}\)/);
  assert.match(page, /ledFailed\?'This month’s activity couldn’t be read just now\.'/);assert.match(page, /button\('Try again','data-fin-ledger-retry'\)/);
  assert.match(page, /if\('finLedgerRetry' in a\)\{ledgerPeek=null;finance\(\);window\.dispatchEvent\(new CustomEvent\('fran:transactions-refresh'\)\);return;\}/);
});
test('a deadline is named for what renews, never a file name or an internal tag', () => {
  const page = read('fran-wallet-experience.js'), docTitle = vm.runInNewContext(page.slice(page.indexOf('const docTitle='), page.indexOf('function renewals(){')) + ';docTitle');
  assert.equal(docTitle('Business license', 'Lakeview Business License 2025.pdf'), 'Business license renewal');
  assert.equal(docTitle('Other renewal', 'Health_permit 2026.PDF'), 'Health permit 2026');
  assert.doesNotMatch(page, /suggested, confirm/);assert.match(page, /r\.kind===kind&&r\.attrs\.startsWith\('data-wallet-task'\)&&r\.date>=String\(when\)\.slice\(0,10\)/);
  const life = { records: [{ id: 't', kind: 'compliance', data: { title: 'File the annual report (rule-based, confirm)', due: '2027-01-10', status: 'open' } }] };
  const p = M.priorities({ wallet: { id: 'w' }, records: [], books: [], banks: [] }, life, today).find((x) => x.id === 'deadline-t');
  assert.equal(p.title, 'File the annual report');assert.match(p.finding, /The date is a suggestion/);
});
test('Settings says a sales day as that day in any time zone, in plain words', () => {
  const src = read('fran-health.js'), pick = (name) => src.slice(src.indexOf('const PLAIN='), src.indexOf('const tag=s=>')) + ';' + name;
  const was = process.env.TZ;process.env.TZ = 'America/Denver';
  try {
    const dayWords = vm.runInNewContext(pick('dayWords'), { Date, String }), isDayOnly = vm.runInNewContext(pick('isDayOnly'), { Date, String }), plain = vm.runInNewContext(pick('plain'), { Date, String });
    assert.equal(dayWords('2026-12-31T00:00:00.000Z'), 'Dec 31');assert.equal(dayWords('2026-12-31'), 'Dec 31');assert.equal(isDayOnly('2027-01-01T21:09:03.667Z'), false);
    assert.doesNotMatch(plain('Checked existing provider inventory. New statement extraction is separate; complete month coverage is not verified.'), /inventory|extraction/);
    assert.equal(plain('Something new from the server.'), 'Something new from the server.');
  } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
  assert.match(src, /isDayOnly\(s\.last_success_at\)\?'Through ':'Updated '/);assert.doesNotMatch(src, /extraction states|Files & extraction|Text indexed/);
});
test('all stores: closed is said of the books, and the radar leads with what is close', () => {
  const src = read('fran-portfolio.js');
  assert.doesNotMatch(src, /stores closed'/);assert.match(src, /'books closed at '\+cm\.closed\.length\+' of '\+cm\.total\+' stores'/);
  assert.match(src, /first\.length>=5\?first\.slice\(0,5\)/);assert.match(src, /' more '\+\(rest===1\?'renewal':'renewals'\)\+' in the next six months/);
  assert.match(src, /E\(loading\|\|!cache\?'Checking each store…':empty\)/);
});
test('opening the wallet sends the four store-list reads together, not one after another', () => {
  const page = read('wallet.html'), body = page.slice(page.indexOf('async function loadWallets(){'), page.indexOf('const openable ='));
  assert.match(body, /await Promise\.all\(\[sb\.from\('wallets'\)[^\]]+, grants, window\.FranCoAdmins\.mine\(\), window\.FranStoreTeam\.mine\(\)\]\)/);
  assert.equal(body.split('await ').length - 1, 4, 'one wait for the list, three inside the grants read');
  assert.match(body, /catch\(_\)\{ return \[\];/);
});
