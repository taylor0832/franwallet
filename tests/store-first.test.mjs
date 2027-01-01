// Finance, Budget, Debt and Company: one figure, what needs attention, one button. Made-up stores only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const load = (f) => { const module = { exports: {} };vm.runInNewContext(read(f), { module, Intl, Date, Math, Number, String, Map, Set, console });return module.exports; };
const M = load('fran-wallet-model.js'), P = load('fran-plan-core.js'), { bankingCard, debtCard, companyCard, planCard, payrollCard, insuranceCard, cardHtml } = load('fran-store-first.js'), today = '2027-01-01';
const months = ['Oct 2026', 'Nov 2026', 'Dec 2026'], acct = (name, v) => ({ kind: 'account', name, depth: 2, values: v }), total = (name, v) => ({ kind: 'summary', name, depth: 1, values: v });
const books = (o = {}) => [{ snapshot: { month_status: { '2026-12': 'open' }, monthly: { months, income: [90000, 100000, 40000], cogs: [0, 0, 0], expenses: [85000, 92000, 50000], net_operating_income: [5000, 8000, -10000], ...o }, pl_detail: { months, rows: [total('Total 5100 Food Goods', [27000, 30000, 1]), total('Total 5300 Cost of Labor', [25000, 28000, 1]), acct('6100 Rent', [7000, 7000, 7000]), acct('6150 Equipment rent', [300, 300, 300])] } } }];
const bank = (x = {}) => [{ institution: 'Sample Bank', last_synced: '2027-01-01', accounts: [{ id: 'a', name: 'Checking', mask: '1111', type: 'checking', available: 42000, ...x }] }];
const loan = (id, d) => ({ id, kind: 'debt', data: { lender: 'Sample Lender', balance: 100000, payment: 1500, as_of: '2026-12-20', maturity: '2033-01-01', ...d } });
const store = (x = {}) => ({ wallet: { id: 'w', name: 'Lakeview' }, books: books(), banks: bank(), records: [loan('l1')], ...x });

test('budget starts from the newest finished month, and its result equals the books', () => {
  const s = P.suggest(store(), M, today), b = s.data.budget;
  assert.equal(s.from, 'November 2026');assert.deepEqual({ ...b }, { revenue: 100000, labor: 28000, food: 30000, occupancy: 7000, other: 27000 });
  assert.equal(b.revenue - b.labor - b.food - b.occupancy - b.other, 8000);assert.equal(s.data.opening, 42000);assert.equal(s.data.month, '2027-01');assert.equal(s.data.confirmed, false);
  assert.equal(s.data.weeks[0].other, Math.round((30000 + 7000 + 27000 + 1500) * 7 / 30 * 100) / 100);P.validate(s.data);
  assert.match(s.data.notes, /Loan payments of \$1,500 a month/);assert.match(s.data.notes, /not marked closed/);
});
test('budget names what it doesn’t know, and doesn’t guess without a finished month', () => {
  const bare = store({ banks: [], records: [loan('l1', { payment: null })] });bare.books[0].snapshot.pl_detail.rows = bare.books[0].snapshot.pl_detail.rows.slice(1);const s = P.suggest(bare, M, today);
  assert.equal(s.data.budget.food, 0);assert.equal(s.data.budget.other, 57000);assert.match(s.gaps.join(' '), /Food and supplies isn’t split out/);assert.match(s.gaps.join(' '), /opens at \$0/);assert.match(s.gaps.join(' '), /1 loan has no payment/);
  assert.equal(P.suggest(store({ books: [] }), M, today), null);assert.equal(P.suggest(store({ books: books({ net_operating_income: [null, null, null] }) }), M, today), null);
});
test('the budget card says it is a suggestion until someone saves it', () => {
  const s = P.suggest(store(), M, today), now = (x) => ({ data: s.data, rows: P.forecast(s.data), hint: s, ...x }), c = planCard(now());
  assert.equal(c.tag, 'Suggestion, not saved');assert.equal(c.figure, '$8,000');assert.match(c.note, /November 2026/);assert.equal(c.act, 'Check it and save');
  assert.equal(planCard(now({ hint: null })).tag, undefined);assert.match(planCard(now({ hint: null })).need, /reviewed/);
  const thin = { ...s.data, opening: 0 };assert.match(planCard({ data: thin, rows: P.forecast(thin), hint: s }).need, /below a \$6,533 reserve in week 1 of 13/);
});
test('finance never shows a total it can’t stand behind', () => {
  assert.equal(bankingCard(store(), M, today).figure, '$42,000');assert.match(bankingCard(store({ banks: [] }), M, today).act, /Connect/);
  assert.match(bankingCard(store({ banks: bank({ available: null }) }), M, today).figure, /missing/);assert.match(bankingCard(store({ banks: [...bank(), ...bank()].map((b, i) => ({ ...b, item_id: 'i' + i })) }), M, today).need, /twice/);
  const old = bank();old[0].last_synced = '2026-12-20';assert.match(bankingCard(store({ banks: old }), M, today).need, /12 days ago/);
  assert.match(bankingCard(store(), M, today, { review: 3 }).need, /3 payments haven’t/);
});
test('debt leads with the loan that needs something', () => {
  assert.match(debtCard(store(), today).calm, /last 45 days/);
  const c = debtCard(store({ records: [loan('l1'), loan('l2', { lender: 'Old Bank', as_of: '2026-08-01' })] }), today);assert.equal(c.figure, '$200,000');assert.match(c.need, /1 balance is more than 45 days old\. Start with Old Bank, from Aug 1, 2026/);assert.equal(c.go.click, '[data-edit-debt="l2"]');
  assert.match(debtCard(store({ records: [loan('l1', { balance: null })] }), today).need, /too low/);assert.match(debtCard(store({ records: [] }), today).figure, /No loans on file/);
});
test('company points at the next date, and never calls an empty list all clear', () => {
  const row = (days, x) => ({ days, date: days < 0 ? '2026-12-01' : '2027-02-15', title: 'Annual report', attrs: 'data-wallet-task="t1"', ...x });
  assert.equal(companyCard(store(), [row(45)], true).figure, '45 days');assert.match(companyCard(store(), [row(-31), row(45)], true).need, /may already be done/);
  assert.match(companyCard(store(), [], true).need, /doesn’t mean nothing is due/);assert.match(companyCard(store(), [], false).figure, /Not on file/);
});
test('each card has one button, escapes names and folds nothing', () => {
  const html = cardHtml(debtCard(store({ records: [loan('l1', { lender: '<b>x</b>', as_of: '2026-01-01' })] }), today));
  assert.equal(html.match(/<button/g).length, 1);assert.ok(!html.includes('<b>x'));assert.ok(!/<(details|select|summary)/.test(read('fran-store-first.js')));
});
test('every page reads the next date from one list, so they can’t disagree', () => {
  const x = readFileSync(new URL('../fran-wallet-experience.js', import.meta.url), 'utf8'), card = readFileSync(new URL('../fran-store-first.js', import.meta.url), 'utf8');
  for (const at of ['function operatingPulse(){', 'function compliance(){']) { const body = x.slice(x.indexOf(at), x.indexOf(at) + 1200);assert.match(body, /due=renewals\(\)/, at);assert.ok(!/due=tasks\(\)/.test(body), at); }
  assert.match(x, /policies=docs\(\)[^;]*;/);assert.match(card, /route === 'entity'\) return life && window\.FranRenewals/);
});
test('payroll leads with last week’s labor against its goal, and always offers the plan', () => {
  const week = { wallet: 'w', goal: 27, percent: 27.84, period: 'Dec 21–27', sales: 20110, hours: 215, late: 0, rate: 18, why: '', unpublished: false }, c = payrollCard(week);
  assert.equal(c.figure, '27.8%');assert.match(c.note, /Dec 21–27: \$20,110 in sales, 215 hours/);assert.match(c.need, /0\.8 points over the 27% goal, or about 9 crew hours\./);assert.equal(c.act, 'Plan next week');assert.equal(c.go.attr, 'data-la-open');
  assert.match(payrollCard({ ...week, percent: 25 }).calm, /within the 27% goal/);
  const two = payrollCard({ ...week, percent: 25, late: 1, unpublished: true }).need;assert.match(two, /within the 27% goal\. Next week has no published shifts yet\.$/);
  assert.match(payrollCard({ ...week, percent: 25, late: 1 }).need, /1 timesheet entry isn’t approved yet/);assert.match(payrollCard({ ...week, goal: null }).need, /no labor goal yet/);
  assert.doesNotMatch(payrollCard({ ...week, rate: 0 }).need, /crew hour/);
});
test('payroll says what is missing in a sentence, never as a figure', () => {
  const c = payrollCard({ wallet: 'w', goal: 27, percent: null, why: 'Dec 21–27 isn’t ready. Sales are missing for Dec 24.' });
  assert.equal(c.words, true);assert.match(c.need, /Sales are missing for Dec 24/);assert.equal(c.act, 'Plan next week');
  assert.match(payrollCard({ loading: true }).calm, /loading/);assert.match(payrollCard({ percent: null, goal: null }).need, /waiting for its sales and hours/);
  const page = read('fran-wallet-experience.js');for (const old of ['Hours needed', 'Roster needed', 'Sales needed', "const missing='Not in yet'", 'payroll-more']) assert.ok(!page.includes(old), old);
  assert.doesNotMatch(read('fran-partners.js'), /createElement\('details'\)/);
});
test('payroll opens on the week, and the months and the books each have a page with a way back', () => {
  const page = read('fran-wallet-experience.js'), css = read('fran-wallet-experience.css');
  for (const v of ['week', 'months', 'books']) {assert.match(page, new RegExp('data-pay-view=.{0,2}' + v), v);assert.ok(css.includes('#wallet-payroll[data-view=' + v + ']'), v);}
  for (const old of ['Tie-out', 'Ties out', 'prorated', '>Provisional<', 'accruals', 'hours guide', 'Hours guide']) assert.ok(!page.includes(old), old);
  assert.match(payrollCard({ wallet: 'w', goal: 27, percent: 27.04, period: 'Dec 21–27', sales: 20110, hours: 215, rate: 18 }).calm, /right at the 27% goal/);
});
test('a store with no payroll opens on one plain card, never on a made-up dashboard', () => {
  const html = cardHtml(payrollCard({connect: true}));
  assert.match(html, /Not connected/);assert.match(html, /data-payroll-connect/);assert.equal((html.match(/<button/g) || []).length, 1);assert.doesNotMatch(html, /\$|%/);
  const code = readFileSync(new URL('../fran-wallet-experience.js', import.meta.url), 'utf8');assert.doesNotMatch(code, /sample data|Sample pay period|24,860/);
});

test('a cost the books don’t split out is never shown as $0', () => {
  const bare = store();bare.books[0].snapshot.pl_detail.rows = bare.books[0].snapshot.pl_detail.rows.slice(1);const s = P.suggest(bare, M, today);
  assert.ok(s.unknown.includes('food'));const c = planCard({ data: s.data, rows: P.forecast(s.data), hint: s }), food = c.lines.find(([k]) => /food/i.test(k));
  assert.equal(food[1], 'Not split out in your books');assert.match(cardHtml(c), /<dd>Not split out in your books<\/dd>/);
  const own = P.suggest(store(), M, today);assert.ok(!planCard({ data: own.data, rows: P.forecast(own.data), hint: own }).lines.some(([, v]) => typeof v === 'string'));
  assert.match(read('fran-plan.js'), /'Not split out in your books':'None entered'/);
});
test('insurance opens on the next renewal, with one button', () => {
  const pol = (coverage_type, expiration, x = {}) => ({ kind: 'document', data: { document_type: 'insurance_policy', coverage_type, carrier: 'Sample Mutual', expiration, ...x } }), on = (...records) => insuranceCard({ records }, today);
  const soon = on(pol('General liability', '2027-06-15'), pol('Property', '2027-02-15'), pol('Workers comp', null));
  assert.equal(soon.label, 'Next renewal');assert.match(soon.figure, /Feb 15/);assert.match(soon.note, /in 45 days/);assert.equal(soon.act, 'Ask for the renewal');assert.match(soon.need, /1 other policy has no end date/);
  const far = on(pol('General liability', '2027-06-15'));assert.equal(far.need, undefined);assert.match(far.calm, /Nothing renews in the next 60 days/);
  const late = on(pol('Property', '2026-12-01'), pol('General liability', '2027-06-15'));assert.match(late.label, /past its end date/);assert.match(late.figure, /Dec 1/);
  assert.equal(on(pol('Property', '2026-02-15'), pol('Property', '2027-02-15')).label, 'Next renewal', 'a renewed policy is not overdue');
  assert.equal(on().figure, 'None on file');assert.equal(on(pol('Property', null)).figure, 'No dates on file');
  const html = cardHtml(on(pol('<img src=x>"', '2027-02-15')));assert.ok(!html.includes('<img'));assert.equal(html.match(/<button/g).length, 1);assert.doesNotMatch(read('fran-wallet-experience.js'), /Your coverage, clearly/);
});
test('debt and financing have nothing folded, no menus and no plain file button', () => {
  const w = read('fran-workspace.js'), debt = w.slice(w.indexOf('function debts'), w.indexOf('\nfunction', w.indexOf('function debts') + 5)), imp = w.slice(w.indexOf('function importUI'), w.indexOf('\n', w.indexOf('function importUI')));
  const l = read('fran-lifecycle.js'), at = l.indexOf('id="life-finance"'), fin = l.slice(at, l.indexOf('life-funding-status"', at));assert.ok(at > 0 && fin.length > 500);
  for (const part of [debt, imp, fin]) assert.doesNotMatch(part, /<details|<summary|<select|\$\{select\(/);
  assert.match(imp, /class="fw-file"/);assert.match(l, /type="radio"/);assert.match(fin, /documents\.length\?'':'disabled'/);
});

test('insurance policies and the budget have nothing folded and no menus', () => {
  const x = read('fran-wallet-experience.js'), ins = x.slice(x.indexOf('function insurance('), x.indexOf('\nfunction', x.indexOf('function insurance(') + 9));assert.match(ins, /<article class="wallet-policy">/);
  for (const part of [ins, read('fran-plan.js')]) assert.doesNotMatch(part, /<details|<summary|<select/);
});

test('an older week is never called last week', () => {
  const week = { wallet: 'w', goal: 27, percent: 25, period: 'Dec 21–27', sales: 20110, hours: 215, late: 0, rate: 18, why: '', unpublished: false };
  assert.equal(payrollCard(week).label, 'Labor last week');assert.equal(payrollCard({ ...week, older: true }).label, 'Labor, newest complete week');
});
test('a loan the parent company pays stays on the loan list and out of the store’s cash plan', () => {
  const s = P.suggest(store({ records: [loan('l1'), loan('l2', { payment: 19000, paid_by: 'parent' })] }), M, today);
  assert.match(s.data.notes, /Loan payments of \$1,500 a month/);
  const only = P.suggest(store({ records: [loan('l2', { payment: 19000, paid_by: 'parent' })] }), M, today);
  assert.doesNotMatch(only.data.notes, /19,000/);
});
