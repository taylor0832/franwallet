// Bank room: one list of what a lender asks for, honest states, and a package ready to check before anyone sees it.
// Invented names and amounts only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const context = vm.createContext({ URL, Intl, Date, Map, Set, JSON, console });
for (const f of ['fran-core.js', 'fran-wallet-model.js', 'fran-readiness-core.js', 'fran-room-presentation.js', 'fran-room-builder.js', 'fran-bank-room-core.js']) vm.runInContext(read(f), context);
const { FranBankRoom: Bank, FranRoomPresentation: Presentation } = context;
const today = '2027-01-01', plain = (x) => JSON.parse(JSON.stringify(x));

let n = 0;
const doc = (name, document_type, extra = {}) => ({ id: 'd' + ++n, kind: 'document', updated_at: '2026-12-01T00:00:00Z', data: { name, document_type, ...extra } });
const statement = (statement_period, account_mask = '4821') => doc(`Statement checking ${account_mask} ${statement_period}.pdf`, 'bank_statement', { statement_period, account_mask, source: 'plaid_statements' });
const debt = (lender, balance, extra = {}) => ({ id: 'l' + ++n, kind: 'debt', data: { lender, balance, payment: 100, maturity: '2030-01-01', as_of: '2026-12-15', ...extra } });
const store = (records = [], extra = {}) => ({ wallet: { id: 'w', name: 'Sample Store' }, records, banks: [], books: [], ...extra });
const item = (id, location, life = { records: [] }, options = {}) => plain(Bank.checklist(location, life, { today, ...options })).items.find((i) => i.id === id);
const confirmed = (id, files, extra = {}) => ({ records: [{ kind: 'readiness_evidence', record_key: id, data: { status: 'attached', document_ids: files.map((f) => f.id), next_review: '2027-06-01', ...extra } }] });
const six = ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'];

test('an empty store says everything is missing and gives one next item', () => {
  const list = plain(Bank.checklist(store(), { records: [] }, { today }));
  assert.equal(list.ready, 0); assert.equal(list.total, list.items.length); assert.ok(list.items.every((i) => i.state === 'missing'));
  assert.equal(list.next.id, 'bank_statements'); assert.ok(list.next.action.label);
});
test('six months of statements are ready, and last month is not expected on the first of the month', () => {
  assert.equal(item('bank_statements', store(six.map((m) => statement(m)))).state, 'ready');
  assert.equal(item('bank_statements', store(six.map((m) => statement(m))), undefined, { today: '2027-01-20' }).state, 'old');
});
test('a missing statement month is named', () => {
  const i = item('bank_statements', store(six.filter((m) => m !== '2026-11').map((m) => statement(m))));
  assert.equal(i.state, 'old'); assert.match(i.detail, /Nov 2026/);
});
test('a connected account with no statements is named, so a credit line is not forgotten', () => {
  const banks = [{ institution: 'Bank', accounts: [{ mask: '4821', type: 'depository', subtype: 'checking' }, { mask: '9900', type: 'credit', subtype: 'line of credit' }, { mask: '7730', type: 'depository', subtype: 'savings' }] }];
  const i = item('bank_statements', store(six.map((m) => statement(m)), { banks }));
  assert.equal(i.state, 'old'); assert.match(i.detail, /9900/); assert.doesNotMatch(i.detail, /7730/);
});
test('the loan total adds every loan and says the lender has not confirmed it', () => {
  const i = item('debt', store([debt('A', 286400), debt('B', 21850)]));
  assert.equal(i.state, 'ready'); assert.match(i.detail, /2 loans/); assert.match(i.detail, /\$308,250/); assert.match(i.detail, /not confirmed/i);
});
test('loans with an old date or no end date are not called ready', () => {
  assert.equal(item('debt', store([debt('A', 10, { as_of: '2026-09-01' })])).state, 'old');
  assert.equal(item('debt', store([debt('A', 10, { maturity: null })])).state, 'check');
  assert.equal(item('debt', store([debt('A', null)])).state, 'check');
});
test('a saved no-debt note counts', () => {
  assert.equal(item('debt', store([{ id: 'x', kind: 'debt_status', data: { no_debt: true, as_of: '2026-12-20' } }])).state, 'ready');
});
test('company papers need both the formation paper and the ownership agreement', () => {
  const articles = doc('Articles of Organization.pdf', 'articles_of_organization'), rules = doc('Operating Agreement.pdf', 'operating_agreement'), bylaws = doc('Bylaws signed.pdf', 'entity_document');
  const half = item('entity', store([articles])); assert.equal(half.state, 'missing'); assert.match(half.detail, /operating agreement or bylaws/i);
  assert.equal(item('entity', store([articles, rules]), confirmed('entity', [articles, rules])).state, 'ready'); assert.equal(item('entity', store([articles, bylaws]), confirmed('entity', [articles, bylaws])).state, 'ready');
});
test('tax returns go by the year a lender can expect by now', () => {
  const y = (tax_year) => store([doc('Return.pdf', 'tax_return', { tax_year })]);
  assert.equal(item('business_returns', y(2025)).state, 'ready'); assert.equal(item('business_returns', y(2023)).state, 'old');
  assert.equal(item('business_returns', store([doc('Return.pdf', 'tax_return')])).state, 'check');
});
test('insurance that ended is old, and a policy with no dates needs a look', () => {
  const p = (effective, expiration) => store([doc('GL.pdf', 'insurance_policy', { effective, expiration })]), now = p('2026-06-01', '2027-06-01');
  assert.equal(item('insurance', now, confirmed('insurance', now.records)).state, 'ready'); assert.equal(item('insurance', p('2025-06-01', '2026-06-01')).state, 'old'); assert.equal(item('insurance', p(null, null)).state, 'check');
});
test('an item the owner said does not apply leaves the count, and a file the owner confirmed counts', () => {
  const evidence = (id, data) => ({ records: [{ kind: 'readiness_evidence', record_key: id, data }] });
  const skip = plain(Bank.checklist(store(), evidence('lease', { status: 'exception', note: 'Owned building' }), { today }));
  assert.equal(skip.items.find((i) => i.id === 'lease').state, 'skip'); assert.equal(skip.total, skip.items.length - 1);
  const d = doc('Scan 12.pdf', 'other');
  assert.equal(item('lease', store([d]), evidence('lease', { status: 'attached', document_ids: [d.id], next_review: '2027-06-01' })).state, 'ready');
  assert.equal(item('lease', store([d]), evidence('lease', { status: 'attached', document_ids: ['gone'], next_review: '2027-06-01' })).state, 'missing');
});
test('confirming one file never hides a missing month or an old record', () => {
  const d = statement('2026-10'), life = (id) => ({ records: [{ kind: 'readiness_evidence', record_key: id, data: { status: 'attached', document_ids: [d.id], next_review: '2027-06-01' } }] });
  assert.equal(item('bank_statements', store([d]), life('bank_statements')).state, 'old');
  const old = doc('Return.pdf', 'tax_return', { tax_year: 2022 });d.id = old.id;
  assert.equal(item('business_returns', store([old]), life('business_returns')).state, 'old');
});
test('a record that is only partly here is called incomplete, not missing or out of date', () => {
  assert.equal(item('bank_statements', store([statement('2026-10')])).label, 'Incomplete');
  assert.equal(item('entity', store([doc('Articles of Organization.pdf', 'articles_of_organization')])).label, 'Incomplete');
  assert.equal(item('entity', store()).label, 'Missing');
});
test('the package starts with the files a lender asks for already picked', () => {
  const keep = [statement('2026-10'), doc('Lease.pdf', 'lease'), doc('Articles of Organization.pdf', 'articles_of_organization')];
  const drop = [doc('Payroll journal.csv', 'payroll_journal'), doc('Personal guaranty lease.pdf', 'loan_document'), doc('Sample 1.pdf', 'entity_document')];
  const sure = { records: [...confirmed('lease', [keep[1]]).records, ...confirmed('entity', [keep[2]]).records] };
  const p = plain(Bank.packageFor(store([...keep, ...drop, debt('A', 5)]), sure, 'lender', { today }));
  assert.deepEqual(p.files.map((f) => f.id).sort(), keep.map((d) => d.id).sort());
  assert.equal(p.flags.include_debt, false, 'loans stay out until the owner ticks them'); assert.equal(p.flags.include_balances, false); assert.equal(p.flags.include_value, false);
  assert.ok(p.gaps.some((g) => g.id === 'business_returns'));
});
test('a buyer is not offered bank statements or the loan request', () => {
  const loc = store([statement('2026-10'), doc('Lease.pdf', 'lease')]), p = plain(Bank.packageFor(loc, { records: [{ kind: 'financing', data: { amount: 5, purpose: 'x' } }, ...confirmed('lease', [loc.records[1]]).records] }, 'buyer', { today }));
  assert.deepEqual(p.files.map((f) => f.name), ['Lease.pdf']); assert.equal(p.flags.include_request, false);
  assert.ok(!Bank.checklist(loc, { records: [] }, { today, audience: 'buyer' }).items.some((i) => ['bank_statements', 'funding_plan'].includes(i.id)));
});
test('the same count is used wherever readiness is shown', () => {
  const loc = store([doc('Lease.pdf', 'lease')]), list = Bank.checklist(loc, { records: [] }, { today }), r = Bank.readiness(loc, { records: [] }, { today });
  assert.equal(r.current, list.ready); assert.equal(r.total, list.total); assert.equal(r.score, Math.round(list.ready / list.total * 100));
  for (const f of ['fran-wallet-experience.js', 'fran-room-presentation.js']) assert.doesNotMatch(read(f).replace(/FranBankRoom\?\.readiness\([^)]*\)\|\|(M|root\.FranWalletModel\?)\.readiness/g, ''), /(M|FranWalletModel\??)\.readiness\(/, f);
});
test('the overview adds every loan instead of showing only the first', () => {
  const html = Presentation.render({ name: 'S', debts: [{ lender: 'A', balance: 286400, maturity: '2033-06-01' }, { lender: 'B', balance: 21850, maturity: '2029-03-01' }] }, {});
  assert.match(html, /\$308,250/); assert.doesNotMatch(html, /Recorded loan balance/);
});
test('nothing in the room a lender opens is folded away', () => {
  const p = { name: 'S', points: [], documents: [doc('GL.pdf', 'insurance_policy')].map((d) => ({ id: d.id, ...d.data, section: 'insurance' })), payroll: { year: '2026', cost: 1, months: [] } };
  for (const section of ['overview', 'financials', 'payroll', 'insurance', 'debt']) assert.doesNotMatch(Presentation.render(p, { section, owner: false }), /<details/, section);
});
test('the wallet loads the bank room after the screens it replaces', () => {
  const page = read('wallet.html');
  assert.ok(page.indexOf('fran-bank-room-core.js') > page.indexOf('fran-room-builder.js')); assert.ok(page.indexOf('fran-bank-room.js') > page.indexOf('fran-navigation.js'));
});

test('six statements in a row count, even when the newest month is already here', () => {
  const late = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
  assert.equal(item('bank_statements', store(late.map((m) => statement(m)))).state, 'ready');
  assert.equal(item('bank_statements', store(late.filter((m) => m !== '2026-09').map((m) => statement(m)))).detail, 'Still needed: Sep 2026.');
  assert.match(item('bank_statements', store(['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'].map((m) => statement(m)))).detail, /Oct 2026 and Nov 2026/, 'old statements do not move the months back');
  assert.equal(item('bank_statements', store([...six.map((m) => statement(m)), statement('2099-01')])).state, 'ready', 'a date typed wrong does not move the months');
});
test('likely files come first when picking one, and it says when there are none', () => {
  const tax = doc('2025 Form 1120-S.pdf', 'tax_return', { tax_year: 2025 }), s = statement('2026-10');
  assert.deepEqual(plain(Bank.likely(store([s, tax]), { records: [] }, 'business_returns')), [tax.id]);
  assert.deepEqual(plain(Bank.likely(store([s]), { records: [] }, 'business_returns')), []);
});
test('the shared view uses plain words and says loans were held back', () => {
  const p = { name: 'S', points: [{ key: '2026-11', label: 'Nov 2026', income: 10, gross: 5, operating: 2 }], debts: [], documents: [], banks: [] };
  const all = ['overview', 'financials', 'debt', 'banking'].map((section) => Presentation.render(p, { section, owner: false })).join('');
  assert.doesNotMatch(all, /NOI|connected snapshot|supporting evidence|EBITDA|supporting records/i);
  assert.match(all, /Loans were not shared/); assert.doesNotMatch(all, /<span>0<\/span>/);
});

test('a shared view leaves out pages with nothing in them', () => {
  const html = Presentation.render({ name: 'S', points: [{ key: '2026-11', label: 'Nov 2026', income: 10, gross: 5, operating: 2 }], documents: [{ id: 'a', name: 'Policy.pdf', section: 'insurance', document_type: 'insurance_policy' }] }, { owner: false });
  const nav = html.match(/<nav[\s\S]*?<\/nav>/)[0];
  for (const id of ['overview', 'financials', 'insurance', 'all']) assert.match(nav, new RegExp('data-rp-section="' + id + '"'));
  for (const id of ['debt', 'payroll', 'banking', 'franchise', 'entity']) assert.doesNotMatch(nav, new RegExp('data-rp-section="' + id + '"'));
});

test('dates in the shared view read like dates', () => {
  const p = { name: 'S', company: { name: 'S LLC', effective_date: '2023-04-12' }, debts: [{ lender: 'A', balance: 1, maturity: '2033-06-01', as_of: '2026-12-20' }], documents: [{ id: 'a', name: 'x', section: 'banking', statement_period: '2026-07' }, { id: 'b', name: 'Policy', section: 'insurance', document_type: 'insurance_policy', effective: '2026-01-01', expiration: '2027-01-01' }], payroll: { year: '2026', cost: 1, months: [{ start: '2026-01-01', end: '2026-01-31', cost: 1, income: 2, ratio: 50 }] }, banks: [{ institution: 'B', last_synced: '2026-12-31T00:00:00Z', accounts: [] }] };
  for (const section of ['overview', 'entity', 'debt', 'banking', 'insurance', 'payroll']) { const html = Presentation.render(p, { section, owner: false }); assert.doesNotMatch(html.replace(/<svg[\s\S]*?<\/svg>/g, ''), /\b20\d{2}-\d{2}/, section); }
  assert.match(Presentation.render(p, { section: 'debt', owner: false }), /Jun 1, 2033/);
});

const W = (id, name, state, extra = {}) => ({ id, name, state, wallet_type: 'location', ...extra });
const five = [W('a', 'Ann Arbor', 'MI'), W('b', 'Bloomfield', 'MI'), W('c', 'Chula Vista', 'CA'), W('d', 'Del Mar', 'CA'), W('e', 'Erie', 'PA')];
test('a group offers only your own open stores, never a closed one, a parent or a store you were lent', () => {
  const all = [...five, W('x', 'Closed', 'CA'), W('y', 'Holdings', 'MI', { wallet_type: 'holding' }), W('z', 'Lent', 'MI', { access_role: 'payroll' }), W('t', 'Team', 'MI', { team_role: 'admin' })];
  assert.deepEqual(plain(Bank.openStores(all, { x: 'closed' })).map((s) => s.id), ['a', 'b', 'c', 'd', 'e']);
});
test('markets come from the stores, and a market of one is not offered', () => {
  assert.deepEqual(plain(Bank.markets(five)), [{ id: 'all', label: 'All 5 stores', ids: ['a', 'b', 'c', 'd', 'e'] }, { id: 'CA', label: 'California, 2 stores', ids: ['c', 'd'] }, { id: 'MI', label: 'Michigan, 2 stores', ids: ['a', 'b'] }]);
  assert.equal(Bank.markets(five.slice(0, 2)).length, 1, 'one market that is every store is just every store');
});
test('each store in a group gets its own link, and one failure never hides or repeats the others', async () => {
  const made = [], stores = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }]; let broken = true;
  const publish = async (s) => { if (s.id === 'b' && broken) throw Error('Busy.'); made.push(s.id); return { url: 'https://example.test/' + s.id, room_id: 'r' + s.id }; };
  await Bank.publishAll(stores, publish); assert.deepEqual(made, ['a', 'c']); assert.equal(stores[1].error, 'Busy.'); assert.equal(stores[1].url, undefined);
  broken = false; await Bank.publishAll(stores, publish); assert.deepEqual(made, ['a', 'c', 'b'], 'stores that already have a link are not shared twice'); assert.equal(stores[1].error, '');
});
test('the message for the lender names every store, its link and how to sign in, and leaves out any that failed', () => {
  const text = Bank.groupMessage([{ name: 'A', url: 'https://example.test/a' }, { name: 'B', error: 'Busy.' }, { name: 'C', url: 'https://example.test/c' }], { emails: ['lender@example.com'], until: 'Jan 8, 2027' });
  assert.match(text, /A\nhttps:\/\/example\.test\/a/); assert.match(text, /C\nhttps:\/\/example\.test\/c/); assert.doesNotMatch(text, /\bB\b|Busy/); assert.match(text, /2 stores/); assert.match(text, /lender@example\.com/); assert.match(text, /Jan 8, 2027/);
});
test('a group can not be shared until every store in it was checked', () => {
  assert.equal(Bank.groupReady([{ ok: true }, { ok: false }]), false); assert.equal(Bank.groupReady([{ ok: true }, { ok: true }]), true); assert.equal(Bank.groupReady([]), false);
});
const month = (key, income, operating, partial = false) => ({ key, label: key, income, operating, partial });
const gs = (id, points, debts = []) => ({ id, name: id, points, debts });
test('a group total uses one month every counted store finished, and names the stores left out', () => {
  const t = plain(Bank.groupTotals([gs('A', [month('2026-10', 5, 1), month('2026-11', 100, 10)]), gs('B', [month('2026-11', 50, -5), month('2026-12', 9, 9, true)]), gs('C', [month('2026-10', 70, 7)]), gs('D', [])]));
  assert.equal(t.month, '2026-11'); assert.deepEqual([t.income, t.operating], [150, 5]); assert.deepEqual(t.rows.map((r) => r.name), ['A', 'B']);
  assert.deepEqual(t.out.map((r) => r.name), ['C', 'D']); assert.match(t.out[0].why, /Nov 2026/); assert.match(t.out[1].why, /QuickBooks/);
});
test('a store with no profit figure is left out of the total, never counted as zero', () => {
  const t = plain(Bank.groupTotals([gs('A', [month('2026-11', 100, 10)]), gs('B', [month('2026-11', 50, null)])]));
  assert.equal(t.income, 100); assert.deepEqual(t.out.map((r) => r.name), ['B']);
});
test('a loan saved at two stores counts once, and no loans ticked means no loan total', () => {
  const same = { lender: 'Example Bank', reference: '77', balance: 900 };
  const t = plain(Bank.groupTotals([gs('A', [], [same, { lender: 'Other', balance: 50 }]), gs('B', [], [{ ...same }])])); assert.equal(t.loans, 950); assert.equal(t.shared_loans, 1);
  assert.equal(Bank.groupTotals([gs('A', [], [{ lender: 'X', balance: null }])]).loans, null, 'an unknown balance makes the total unknown');
  assert.equal(Bank.groupTotals([gs('A', [])]).loans, null);
});
test('the shared overview opens on what was shared, without an empty results card', () => {
  const html = Presentation.render({ name: 'S', points: [], documents: [], debts: [{ lender: 'A', balance: 1 }], banks: [] }, { owner: false }); assert.doesNotMatch(html, /How the business is performing|Not available/);
});
test('loans open with the loans, and unconfirmed ownership says what to ask for', () => {
  const p = { name: 'S', points: [month('2026-11', 1, 1)], documents: [], banks: [], company: { name: 'S LLC' }, debts: [{ lender: 'A', balance: 1 }], book_debt: { status: 'unavailable', note: 'The QuickBooks balance sheet was not included.', accounts: [] } };
  assert.doesNotMatch(Presentation.render(p, { section: 'debt', owner: false }), /balance sheet/i); assert.match(Presentation.render(p, { section: 'financials', owner: false }), /balance sheet was not included/);
  assert.match(Presentation.render(p, { section: 'entity', owner: false }), /Ask for the operating agreement/);
});
test('what every store is missing is said once, and each store lists only what differs', () => {
  const g = plain(Bank.groupGaps([{ id: 'a', gaps: ['lease', 'insurance', 'payroll'] }, { id: 'b', gaps: ['insurance', 'payroll'] }, { id: 'c', gaps: ['payroll', 'insurance', 'loan list'] }]));
  assert.deepEqual(g.shared, ['insurance', 'payroll']); assert.deepEqual(g.own, { a: ['lease'], b: [], c: ['loan list'] });
});
test('one store alone keeps its full list', () => {
  const g = plain(Bank.groupGaps([{ id: 'a', gaps: ['lease'] }]));
  assert.deepEqual(g.shared, []); assert.deepEqual(g.own, { a: ['lease'] });
});

/* A saved file is not proof it is the right one: a store once held another store's franchise agreement, and the checklist called it ready. */
test('a saved file nobody has opened needs a look, and says what to check', () => {
  const cases = { franchise: [doc('Franchise Agreement.pdf', 'franchise_agreement')], lease: [doc('Lease.pdf', 'lease')], insurance: [doc('GL.pdf', 'insurance_policy', { effective: '2026-06-01', expiration: '2027-06-01' })], entity: [doc('Articles.pdf', 'articles_of_organization'), doc('Operating Agreement.pdf', 'operating_agreement')] };
  for (const [id, files] of Object.entries(cases)) {
    const i = item(id, store(files));
    assert.equal(i.state, 'check', id); assert.equal(i.confirm, true, id); assert.match(i.detail, /company/, id); assert.match(i.detail, /not checked/i, id);
    const ok = item(id, store(files), confirmed(id, files));
    assert.equal(ok.state, 'ready', id); assert.equal(ok.confirm, false, id);
  }
});
test('a check runs out, and does not cover a policy or company paper added later', () => {
  const a = doc('GL.pdf', 'insurance_policy', { expiration: '2027-06-01' }), b = doc('WC.pdf', 'insurance_policy', { expiration: '2027-06-01' });
  assert.equal(item('insurance', store([a, b]), confirmed('insurance', [a])).state, 'check');
  assert.equal(item('insurance', store([a]), confirmed('insurance', [a], { next_review: '2026-12-31' })).state, 'check');
});
test('picking the right one of two agreements leaves the wrong one behind', () => {
  const wrong = doc('Franchise Agreement.pdf', 'franchise_agreement'), right = doc('Franchise Agreement signed.pdf', 'franchise_agreement');
  const i = item('franchise', store([wrong, right]), confirmed('franchise', [right]));
  assert.equal(i.state, 'ready'); assert.deepEqual(i.files.map((f) => f.id), [right.id]);
});
test('checking a file never hides that it ended or that a paper is missing', () => {
  const old = doc('GL.pdf', 'insurance_policy', { expiration: '2026-06-01' });
  assert.equal(item('insurance', store([old]), confirmed('insurance', [old])).state, 'old');
});
test('a file nobody has checked waits out of the package', () => {
  const lease = doc('Lease.pdf', 'lease'), loc = store([statement('2026-10'), lease]);
  const before = plain(Bank.packageFor(loc, { records: [] }, 'lender', { today })); assert.ok(!before.files.some((f) => f.id === lease.id)); assert.ok(before.gaps.some((g) => g.id === 'lease'));
  assert.ok(plain(Bank.packageFor(loc, confirmed('lease', [lease]), 'lender', { today })).files.some((f) => f.id === lease.id));
});

/* ---- The papers, the board and the shelves ---- */
const Demo = await import('../scripts/data-room-demo.mjs');
vm.runInContext('globalThis.window=globalThis;globalThis.escapeHtml=(v)=>String(v??"").replace(/[&<>"\']/g,(c)=>({"&":"&amp;","<":"&lt;",">":"&gt;",\'"\':"&quot;","\'":"&#39;"})[c]);', context);
vm.runInContext(read('fran-room-views.js'), context);
const Views = context.FranRoomViews, demo = () => Demo.demoStores().map((s) => ({ id: s.wallet.id, name: Bank.callIt(s.wallet), state: s.location, life: s.life })), at = { today: Demo.DAY };

test('a published month-end packet counts as profit and loss with a balance sheet, until it is too old', () => {
  const books = Demo.demoStores()[0].location.books, packet = (m) => store([doc(`CoverPanda published ${m} financial packet — Cookies — Sample.pdf`, 'financial_report')], { books });
  assert.equal(item('current_financials', packet('September 2026')).state, 'ready');
  assert.equal(item('current_financials', packet('June 2026')).state, 'old');
});
test('an insurance certificate counts like a policy, and one with no end date needs a look', () => {
  const cert = (extra) => [doc('Workers comp certificate.pdf', 'insurance_certificate', extra), doc('General liability certificate.pdf', 'insurance_certificate', extra)];
  const good = cert({ expiration: '2027-08-01' }), none = cert({});
  const ready = item('insurance', store(good), confirmed('insurance', good, { next_review: '2027-12-01' }));
  assert.equal(ready.state, 'ready'); assert.equal(ready.until, '2027-08-01');
  assert.notEqual(item('insurance', store(none)).state, 'ready');
});
test('the board counts exactly what each store counts', () => {
  const stores = demo(), b = plain(Bank.board(stores, at));
  for (const r of b.rows) { const s = stores.find((x) => x.id === r.id), l = Bank.checklist(s.state, s.life, at); assert.equal(r.ready, l.ready); assert.equal(r.total, l.total); }
  assert.equal(b.ready, b.rows.reduce((n, r) => n + r.ready, 0)); assert.equal(b.full, 1);
});
test('the job that helps the most stores is first, and what you are asking for is last', () => {
  const b = plain(Bank.board(demo(), at));
  assert.equal(b.jobs[0].id, 'bank_statements'); assert.equal(b.jobs[0].stores.length, 5); assert.equal(b.jobs.at(-1).id, 'funding_plan');
  assert.ok(b.soon.every((s) => s.date >= at.today && s.date <= '2027-04-01')); assert.deepEqual(b.soon.map((s) => s.date), b.soon.map((s) => s.date).sort());
});
test('a store that did not open is named, never counted', () => {
  const [a, ...rest] = demo(), b = plain(Bank.board([{ id: a.id, name: a.name, state: null, error: 'No answer' }, ...rest], at));
  assert.equal(b.rows.length, 5); assert.deepEqual(b.failed.map((f) => f.name), ['Lakeview']); assert.match(Views.board({ b }), /Not counted:<\/b> Lakeview/);
});
test('the plain copy for an assistant holds names and states, never amounts, file names or account numbers', () => {
  const text = JSON.stringify(Bank.brief(Bank.board(demo(), at), { harbor: { franchise: { at: '2026-12-30', follow: '2027-01-05' } } }));
  assert.match(text, /"asked":"2026-12-30"/); assert.doesNotMatch(text, /\$|\.pdf|@|ending|Sample Bank/i);
  for (const s of demo()) for (const a of s.state.banks[0].accounts) assert.ok(!text.includes(a.mask));
});
test('a file saved under the wrong store is found by name, and only when it names this store alone', () => {
  const stores = demo(), harbor = stores.find((s) => s.id === 'harbor');
  assert.deepEqual(plain(Bank.elsewhere('franchise', harbor, stores)).map((f) => f.store), ['Mill Creek']);
  assert.equal(Bank.elsewhere('franchise', stores.find((s) => s.id === 'summit'), stores).length, 0);
});
test('one message covers every store that needs the paper, and nobody is asked for what you write yourself', () => {
  const j = Bank.board(demo(), at).jobs.find((x) => x.id === 'business_returns'), r = Bank.request(j.id, j.stores);
  assert.match(r.subject, /4 stores/); for (const s of j.stores) assert.ok(r.text.includes(s.name));
  assert.equal(Bank.request('bank_statements', j.stores), null); assert.equal(Bank.request('funding_plan', j.stores), null);
});
test('every file sits on one shelf, and a missing statement month shows even at the end', () => {
  const s = demo().find((x) => x.id === 'harbor'), shelves = plain(Bank.shelves(s.state, s.life, at)), ids = shelves.flatMap((x) => x.files.map((f) => f.id));
  assert.equal(ids.length, new Set(ids).size); assert.equal(ids.length, s.state.records.filter((r) => r.kind === 'document').length);
  const bank = shelves.find((x) => x.id === 'bank_statements'), g = plain(Bank.accountGrid(bank.files, bank.through));
  assert.equal(g.months[0], '2026-11'); assert.equal(g.rows[0].cells[0], null); assert.ok(g.rows[0].cells[1]);
});
test('no screen folds anything away or uses a dropdown', () => {
  const stores = demo(), b = plain(Bank.board(stores, at)), h = stores.find((s) => s.id === 'harbor'), l = plain(Bank.checklist(h.state, h.life, at)), shelves = plain(Bank.shelves(h.state, h.life, at));
  const html = [Views.board({ b, markets: Bank.markets(Demo.demoStores().map((s) => s.wallet)) }), Views.room({ name: h.name, list: l, asked: {}, group: true }), ...l.items.map((i) => Views.item({ i, store: h.name, here: [], away: [], ask: null })), ...b.jobs.map((j) => Views.job({ j, list: j.stores, ask: Bank.request(j.id, j.stores) })), ...shelves.map((s) => Views.files({ shelves, at: s.id }))].join('');
  assert.equal(html.match(/.{0,80}(<select|<details|<summary|show more|undefined|\[object|\bnull\b|\bNaN\b).{0,40}/i)?.[0] ?? '', '');
  assert.equal((html.match(/rmv-board/g) || []).length > 0, true);
});
test('store and file names cannot put markup on the page', () => {
  const [s] = demo(), bad = '<img src=x onerror=1>';s.name = bad;s.state.records[0].data.name = bad;
  const b = Bank.board([s], at), html = Views.board({ b }) + Views.files({ shelves: Bank.shelves(s.state, s.life, at), at: 'bank_statements' });
  assert.doesNotMatch(html, /<img/);
});
test('the wallet loads the list, then the drawings, then the screens', () => {
  const page = read('wallet.html'), at = ['fran-bank-room-core.js', 'fran-room-views.js', 'fran-bank-room.js'].map((f) => page.indexOf(`src="${f}`));
  assert.ok(at.every((n) => n > 0)); assert.deepEqual(at, [...at].sort((a, b) => a - b));
});
test('stores are called by their place, and the state comes back only when two share it', () => {
  const a = { id: 'a', name: 'Sweet — Harbor, OH' }, b = { id: 'b', name: 'Sweet — Harbor, MI' };
  assert.equal(Bank.callIt(a, [a]), 'Harbor'); assert.equal(Bank.callIt(a, [a, b]), 'Harbor, OH'); assert.equal(Bank.callIt({ id: 'c', name: 'Sample Store' }), 'Sample Store');
});
test('a misplaced file is found by the full wallet name too, the way the live wallets are named', () => {
  const stores = Demo.demoStores().map((s) => ({ id: s.wallet.id, name: s.wallet.name, state: s.location, life: s.life }));
  assert.equal(Bank.elsewhere('franchise', stores.find((s) => s.id === 'harbor'), stores).length, 1);
});
test('a lease that ends soon is on the dates list even before anyone has checked it', () => {
  const lease = doc('Store lease.pdf', 'lease', { current_tenancy_status: 'awaiting_assignment_review' }), moved = doc('Lease assignment.pdf', 'lease_document', { expiration: '2027-01-31', needs_review: true, record_status: 'awaiting_review' });
  const open = item('lease', store([lease, moved]));
  assert.equal(open.state, 'check'); assert.equal(open.ends, '2027-01-31'); assert.match(open.detail, /The term ends Jan 31, 2027\./);
  const plainLease = doc('Store lease.pdf', 'lease', { expiration_date: '2029-05-31' }), later = store([plainLease]);
  assert.equal(item('lease', later).ends, '2029-05-31'); assert.equal(item('lease', later, confirmed('lease', later.records)).until, '2027-06-01');
  assert.equal(item('lease', store([doc('Store lease.pdf', 'lease', { expiration_date: '2026-11-30' })])).state, 'old');
  const b = plain(Bank.board([{ id: 'a', name: 'Sweet — Lakeview, OH', state: store([lease, moved]), life: { records: [] } }], { today }));
  assert.deepEqual(b.soon.filter((s) => s.id === 'lease').map((s) => s.date), ['2027-01-31']);
});
test('payroll counts the newest pay date from the payroll connection', () => {
  const old = { id: 'p1', kind: 'payroll', data: { period_end: '2026-10-07' } };
  assert.equal(item('labor', store([old])).state, 'old');
  const live = item('labor', store([old], { pay: { through: '2026-12-31' } }));
  assert.equal(live.state, 'ready'); assert.match(live.detail, /through Dec 31, 2026/);
  assert.equal(item('labor', store([], { pay: { through: null } })).state, 'missing');
});
test('a disclosure document is not the franchise agreement until the owner says the agreement is inside', () => {
  const fdd = doc('Franchise Agreement.pdf', 'franchise_disclosure_document'), s = store([fdd]), open = item('franchise', s);
  assert.equal(open.state, 'check'); assert.equal(open.confirm, true); assert.match(open.detail, /disclosure document/); assert.equal(open.files.length, 1);
  assert.equal(item('franchise', s, confirmed('franchise', [fdd])).state, 'ready');
  const both = item('franchise', store([fdd, doc('Signed FA.pdf', 'franchise_agreement')]));
  assert.deepEqual(both.files.map((f) => f.name), ['Signed FA.pdf']);
});
test('a saved lease assignment turns the earlier tenant job into opening it', () => {
  const lease = doc('Store lease.pdf', 'lease', { current_tenancy_status: 'awaiting_assignment_review' }), moved = doc('Lease assignment.pdf', 'lease_document', { expiration: '2030-01-31' });
  const none = item('lease', store([lease])), some = item('lease', store([lease, moved]));
  assert.equal(none.needs, 'assignment'); assert.equal(some.state, 'check'); assert.equal(some.needs, undefined);
  assert.match(some.detail, /an assignment is saved/); assert.equal(some.files[0].name, 'Lease assignment.pdf');
  assert.equal(item('lease', store([lease, moved]), confirmed('lease', [moved])).state, 'ready');
});
