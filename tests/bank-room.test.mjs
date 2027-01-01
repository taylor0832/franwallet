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
  assert.equal(item('entity', store([articles, rules])).state, 'ready'); assert.equal(item('entity', store([articles, bylaws])).state, 'ready');
});
test('tax returns go by the year a lender can expect by now', () => {
  const y = (tax_year) => store([doc('Return.pdf', 'tax_return', { tax_year })]);
  assert.equal(item('business_returns', y(2025)).state, 'ready'); assert.equal(item('business_returns', y(2023)).state, 'old');
  assert.equal(item('business_returns', store([doc('Return.pdf', 'tax_return')])).state, 'check');
});
test('insurance that ended is old, and a policy with no dates needs a look', () => {
  const p = (effective, expiration) => store([doc('GL.pdf', 'insurance_policy', { effective, expiration })]);
  assert.equal(item('insurance', p('2026-06-01', '2027-06-01')).state, 'ready'); assert.equal(item('insurance', p('2025-06-01', '2026-06-01')).state, 'old'); assert.equal(item('insurance', p(null, null)).state, 'check');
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
  const p = plain(Bank.packageFor(store([...keep, ...drop, debt('A', 5)]), { records: [] }, 'lender', { today }));
  assert.deepEqual(p.files.map((f) => f.id).sort(), keep.map((d) => d.id).sort());
  assert.equal(p.flags.include_debt, false, 'loans stay out until the owner ticks them'); assert.equal(p.flags.include_balances, false); assert.equal(p.flags.include_value, false);
  assert.ok(p.gaps.some((g) => g.id === 'business_returns'));
});
test('a buyer is not offered bank statements or the loan request', () => {
  const loc = store([statement('2026-10'), doc('Lease.pdf', 'lease')]), p = plain(Bank.packageFor(loc, { records: [{ kind: 'financing', data: { amount: 5, purpose: 'x' } }] }, 'buyer', { today }));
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
