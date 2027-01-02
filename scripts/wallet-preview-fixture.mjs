// Invented sample data for the signed-in wallet preview (scripts/wallet-preview.mjs).
// Nothing here comes from a real store, owner, bank or lender. Keep it that way: this repository is public.
import { sundayReview } from './sunday-review-fixture.mjs';
const MEMBER = '00000000-0000-4000-8000-000000000001';
const WALLET = '00000000-0000-4000-8000-0000000000a1';
const iso = (d) => new Date(d).toISOString();
const day = (offset, now) => new Date(now - offset * 864e5).toISOString().slice(0, 10);

// Deterministic pseudo-random so screenshots are stable run to run.
function rng(seed) { let s = seed; return () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296; }

export function buildFixture(now = Date.now(), variant = 'operating') {
  const empty = variant === 'empty';
  const rand = rng(7);
  const member = { id: MEMBER, email: 'owner@example.com', name: variant === 'noname' ? null : 'Sam Rivera', brand: 'Sample Cookie Co.', founding: false,
    checklist: { card: true, books: true, entity: true, banking: true, payments: true, onboarding_call: true }, notes: null,
    created_at: iso(now - 200 * 864e5), updated_at: iso(now - 864e5), ref_code: 'sample01', referred_by: null, referral_count: 0, wallet_name: null };
  const wallet = { id: WALLET, member_id: MEMBER, name: 'Maple Street', state: 'UT', brand: 'Sample Cookie Co.', created_at: iso(now - 200 * 864e5), wallet_type: 'location', parent_wallet_id: null };

  const bankRows = empty ? [] : [{ item_id: 'item-sample-1', wallet_id: WALLET, institution: 'First Example Bank', last_synced: iso(now - 3 * 3600e3), balances: null,
    accounts: [
      { id: 'acct-checking', name: 'Business Checking', mask: '4821', type: 'depository', subtype: 'checking', available: 48210.55, current: 49102.1 },
      { id: 'acct-savings', name: 'Tax Reserve Savings', mask: '7730', type: 'depository', subtype: 'savings', available: 12500, current: 12500 },
    ] }];

  // 120 days of card spend so week, month and quarter views all have something to draw.
  const billDays = [];
  for (let i = 119; i >= 0; i--) {
    const date = day(i, now), dow = new Date(date + 'T12:00:00Z').getUTCDay();
    const count = dow === 0 ? Math.floor(rand() * 2) : 1 + Math.floor(rand() * 5);
    const amount = Math.round(count * (60 + rand() * 240) * 100) / 100;
    if (count) billDays.push({ date, amount, count });
  }
  const bill = empty ? null : { connected: true, synced: iso(now - 20 * 60e3), incomplete: false, days: billDays };

  const months = [], income = [], cogs = [], expenses = [], net = [], noi = [], gross = [];
  const base = new Date(now); base.setUTCDate(15);
  for (let i = 11; i >= 0; i--) {
    const d = new Date(base); d.setUTCMonth(d.getUTCMonth() - i);
    months.push(d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }));
    const inc = Math.round(88000 + rand() * 26000), cg = Math.round(inc * (0.52 + rand() * 0.05)), ex = Math.round(inc * (0.3 + rand() * 0.04));
    income.push(inc); cogs.push(cg); expenses.push(ex); gross.push(inc - cg); noi.push(inc - cg - ex); net.push(inc - cg - ex - 900);
  }
  const books = empty ? [] : [{ wallet_id: WALLET, realm_id: 'sample-realm', company_name: 'Maple Street Cookies LLC', updated_at: iso(now - 6 * 3600e3),
    snapshot: { company_name: 'Maple Street Cookies LLC', fetched_at: iso(now - 6 * 3600e3), book_close_date: day(45, now),
      monthly: { months, income, cogs, expenses, net_income: net, net_operating_income: noi, gross_profit: gross },
      // Labor accounts as the books carry them, so booked labor and the payroll tie-out have something to compare.
      pl_detail: { months, rows: [{ kind: 'section', name: '5300 Cost of Labor', depth: 1, values: [] },
        { kind: 'account', name: '5310 Crew wages', depth: 2, values: income.map((v) => Math.round(v * 0.185)) }, { kind: 'account', name: '5320 Manager wages', depth: 2, values: income.map(() => 4300) },
        { kind: 'account', name: '5330 Payroll taxes', depth: 2, values: income.map((v) => Math.round(v * 0.021)) }, { kind: 'account', name: '5340 Delivery fulfillment', depth: 2, values: income.map(() => 640) },
        { kind: 'summary', name: 'Total 5300 Cost of Labor', depth: 1, values: income.map((v) => Math.round(v * 0.185) + 4300 + Math.round(v * 0.021) + 640) }] } } }];

  const record = (kind, key, data, ageDays = 30) => ({ id: 'rec-' + kind + '-' + key, member_id: MEMBER, wallet_id: WALLET, kind, record_key: key, data,
    created_at: iso(now - ageDays * 864e5), updated_at: iso(now - ageDays * 864e5), updated_by: MEMBER });
  const statements = empty ? [] : [0, 1, 2, 3, 4, 5].map((i) => {
    const d = new Date(base); d.setUTCMonth(d.getUTCMonth() - 1 - i); const period = d.toISOString().slice(0, 7);
    return record('document', 'stmt-' + period, { name: 'First Example Bank statement checking ••4821 ' + period + '.pdf', document_type: 'bank_statement', source: 'plaid_statements',
      statement_period: period, account_mask: '4821', category: 'Banking', size: 184000, imported_at: iso(now - (20 + 30 * i) * 864e5) }, 20 + 30 * i);
  });
  const debts = empty ? [] : [
    record('debt', 'sba', { lender: 'Example Community Bank', reference: 'SBA 7(a) ••2291', balance: 286400, payment: 4180, apr: 10.25, as_of: day(12, now), maturity: '2033-06-01', original_amount: 350000, source: 'Loan statement' }),
    record('debt', 'equip', { lender: 'Sample Equipment Finance', reference: 'Oven lease ••0417', balance: 21850, payment: 742, apr: 8.9, as_of: day(12, now), maturity: '2029-03-01', original_amount: 38000, source: 'Lease agreement' }),
  ];
  // Three invented policies: one mid-term, one renewing soon, one with its term still to confirm.
  const policies = empty || variant === 'nopolicy' ? [] : [
    ['gl', 'General liability', 'Example Mutual Insurance', 'GL-000-4821', 3840, day(200, now), day(-165, now), { general_liability_each_occurrence: 1000000, general_liability_aggregate: 2000000 }],
    ['property', 'Business property', 'Example Mutual Insurance', 'BP-000-7730', 2260, day(320, now), day(-45, now), { business_personal_property: 250000, tenant_betterments_improvements: 150000, property_deductible: 2500 }],
    ['wc', 'Workers compensation', 'Sample Casualty Co.', 'WC-000-9012', 5120, null, null, { employers_liability_each_accident: 1000000 }],
  ].map(([key, coverage_type, carrier, policy_number, annual_premium, effective, expiration, limits]) => record('document', 'policy-' + key, { name: coverage_type + ' policy.pdf', document_type: 'insurance_policy', coverage_type, carrier, policy_number, annual_premium, effective, expiration, agency: 'Sample Agency', ...limits }));
  // Payroll: one invented monthly report per month of this year (the current month partial), weekly sales and
  // worked hours for the last eight weeks, one schedule export and a labor goal.
  // Early in a month its first pay run has not happened yet, so the newest payroll month is the one before, and it is complete.
  const early = new Date(now).getUTCDate() < 15, paidAt = early ? Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), 0) : now, yr = new Date(paidAt).getUTCFullYear(), thisMonth = new Date(paidAt).getUTCMonth();
  const crew = [['Avery Stone', 'Store manager', 4300, 168], ['Jordan Lee', 'Shift lead', 3100, 152], ['Riley Chen', 'Baker', 2650, 146], ['Casey Morgan', 'Baker', 2480, 138], ['Quinn Patel', 'Crew', 1990, 118], ['Devon Brooks', 'Crew', 1720, 104], ['Harper Diaz', 'Crew', 1480, 92], ['Rowan Ellis', 'Crew', 1260, 80]];
  const payroll = empty || variant === 'nopayroll' ? [] : Array.from({ length: thisMonth + 1 }, (_, m) => {
    const last = !early && m === thisMonth, share = last ? 0.55 : 1, sales = income[income.length - 1 - (thisMonth - m)] || 100000, swing = 0.92 + rand() * 0.2;
    const gross = Math.round(sales * 0.235 * swing * share), taxes = Math.round(gross * 0.092), benefits = Math.round(620 * share), hours = Math.round(gross / 17.4), overtime = Math.round(hours * 0.03), tips = Math.round(gross * 0.06);
    const start = yr + '-' + String(m + 1).padStart(2, '0') + '-01', end = last ? day(9, now) : new Date(Date.UTC(yr, m + 1, 0)).toISOString().slice(0, 10);
    return record('payroll', 'gusto-' + start.slice(0, 7), { date: start, period_start: start, period_end: end, provider: 'Gusto', gross, taxes, benefits, employer_cost: gross + taxes + benefits, hours: hours - overtime, overtime, total_paid_hours: hours, tips, partial: last,
      runs: last ? 1 : 2, imported_at: iso(now - (last ? 2 : 6 + (thisMonth - m) * 30) * 864e5), name: 'Gusto payroll journal ' + start.slice(0, 7) + '.csv',
      employees: crew.map(([name, role, pay, hrs], i) => ({ id: 'emp-' + i, name, role, gross: Math.round(pay * swing * share), net: Math.round(pay * swing * share * 0.81), hours: Math.round(hrs * swing * share), overtime: i < 3 ? Math.round(4 * share) : 0, hire_date: (yr - 1 - (i % 3)) + '-0' + (1 + i) + '-15' })) }, last ? 2 : 6 + (thisMonth - m) * 30);
  });
  const monday = (() => { const d = new Date(now); d.setUTCHours(12, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.getTime(); })();
  const weekStart = (back) => new Date(monday - back * 7 * 864e5).toISOString().slice(0, 10);
  const weeks = empty || variant === 'nopayroll' ? [] : [8, 7, 6, 5, 4, 3, 2, 1].flatMap((back) => {
    const start = weekStart(back), sales = Math.round(21500 + rand() * 5200), hours = Math.round((285 + rand() * 46) * 10) / 10;
    return [record('sales_week', start, { start, end: day(-5, Date.parse(start + 'T12:00:00Z')), net_sales: sales, complete: true, provider: 'Point of sale' }, back * 7),
      record('labor_week_results', start, { week_start: start, week_end: day(-6, Date.parse(start + 'T12:00:00Z')), hours: { amount: hours, final: true } }, back * 7)];
  });
  const scheduleDays = []; for (let i = 62; i >= -13; i--) { const date = day(i, now), dow = new Date(date + 'T12:00:00Z').getUTCDay(), h = dow === 0 ? 0 : Math.round((44 + rand() * 9) * 10) / 10;
    scheduleDays.push({ date, hours: h, shifts: dow === 0 ? 0 : 7 + Math.floor(rand() * 3), published_hours: i > -7 ? h : null }); }
  const schedule = empty || variant === 'nopayroll' ? [] : [record('document', 'schedule-export', { name: 'When I Work schedule export.csv', document_type: 'schedule_export', category: 'Payroll', provider: 'When I Work', imported_at: iso(now - 864e5), size: 42000,
    schedule_summary: { months: [...scheduleDays.reduce((m, d) => m.set(d.date.slice(0, 7), Math.round(((m.get(d.date.slice(0, 7)) || 0) + d.hours) * 10) / 10), new Map())].map(([key, hours]) => ({ key, hours })), start: scheduleDays[0].date, end: scheduleDays.at(-1).date, hours: Math.round(scheduleDays.reduce((n, d) => n + d.hours, 0)), shifts: scheduleDays.reduce((n, d) => n + d.shifts, 0), cost: null, days: scheduleDays,
      roles: [['Crew', 910], ['Baker', 640], ['Store manager', 340], ['Shift lead', 330]] } }, 1)];
  // Daily sales as the daily loader stores them: date, net, complete and provider only. Invented amounts.
  const dailySales = empty || variant === 'nopayroll' ? [] : Array.from({ length: 96 }, (_, i) => { const date = day(96 - i, now), dow = new Date(date + 'T12:00:00Z').getUTCDay();
    return record('sales', 'pos-day:' + date, { date, net: Math.round(([3100, 2450, 2600, 2900, 3300, 4700, 4300][dow] * (0.9 + rand() * 0.22) * (1 + i / 900)) * 100) / 100, complete: true, provider: 'Point of sale daily report' }, 96 - i); });
  // The Payroll page's current figures, in the shape the labor-agent function returns. Invented amounts.
  const storeLabor = (() => {
    const add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10), monday0 = weekStart(0), today = iso(now).slice(0, 10), cents = (v) => Math.round(v * 100) / 100, part = (v, s) => ({ cost: cents(v), percent: Math.round(v / s * 1000) / 10 });
    const none = empty || variant === 'nopayroll', list = none ? [] : [8, 7, 6, 5, 4, 3, 2, 1].map((back) => { const start = weekStart(back), sales = 19800 + back * 310, hours = 212 + back * 3, cost = hours * 17.5 + 620 + sales * 0.06;
      return { start, end: add(start, 5), sales, missing_sales: [], closed_dates: [], worked_hours: hours, scheduled_hours: hours - 6, labor_percent: Math.round(cost / sales * 1000) / 10, labor_cost: cents(cost), labor_parts: { crew: part(hours * 17.5, sales), salary: part(620, sales), other: part(sales * 0.06, sales) }, labor_basis: 'payroll', labor_pay_dates: null, unapproved_entries: back === 1 ? 4 : 0, problem_entries: 0 }; });
    const ahead = none ? [] : [0, 7].map((n) => ({ start: add(monday0, n), end: add(monday0, n + 5), closed_dates: [], expected_sales: 20400, low: 19900, high: 20900, published_hours: n ? 0 : 224, guide_hours: 206, labor_percent: n ? 9 : 28.3, missing: [] }));
    const months = payroll.slice(-3).map((r) => ({ period_start: r.data.period_start, period_end: r.data.partial ? add(today, -4) : r.data.period_end, partial: r.data.partial, runs: 2, gross: r.data.gross, tips: r.data.tips, taxes: r.data.taxes, employer_cost: r.data.employer_cost, hours: r.data.hours, overtime: r.data.overtime, synced_at: iso(now - 36e5) }));
    return { wallet_id: WALLET, today, closed: null, goal_percent: 27, weeks: list, ahead, payroll_months: months, people_paid: { [yr]: 11 }, crew_rate: { rate: 17.5, basis: 'payroll', start: null, end: null },
      sources: { sales_from: weekStart(16), sales_days_missing: [], sales_through: none ? null : add(today, -1), hours_through: none ? null : add(today, -1), schedule_through: none ? null : add(monday0, 5), schedule_read_at: iso(now - 72e5), payroll_through: null, payroll_read_at: months.at(-1)?.synced_at || null } };
  })();
  const records = [...statements, ...debts, ...policies, ...payroll, ...weeks, ...schedule, ...dailySales];

  const location = { wallet: { id: WALLET, name: wallet.name, brand: wallet.brand, state: 'UT', member_id: MEMBER, wallet_type: 'location' }, records,
    banks: bankRows.map(({ item_id, institution, last_synced, accounts }) => ({ item_id, institution, last_synced, accounts })), books, rooms: [], reviews: [], payroll_access: [], team: [], goals: empty || variant === 'nopayroll' ? [] : [{ metric: 'labor_percent', target: 27 }, { metric: 'booked_labor_percent', target: 27 }] };

  const summary = { latest: null, financial: [], booksDate: null, bill, cash: empty ? null : 60710.55, duplicateAccounts: false,
    pay: { cost: null, hours: null, gross: null, taxes: null, overtime: null, months: [], coverage: { continuous: false, start: null, end: null } },
    accounts: [], company: { name: 'Maple Street Cookies LLC', owners: [{ name: 'Sam Rivera', percentage: 100 }], physical_address: '100 Maple Street, Springfield, UT 84000' },
    insurance: [], documents: { total: statements.length, categories: [] }, scheduling: null,
    readiness: { score: 62, current: 5, total: 8, signals: [], next: [], label: 'In progress', note: 'Evidence preparation score, not creditworthiness or lender approval.' },
    entityName: 'Maple Street Cookies LLC', bankDate: null, bankStatus: empty ? 'Connect bank' : 'Current', bankAction: empty, attention: false };

  const lifecycle = { records: [
    record('setup', 'setup', { last: 'payroll', order: ['entity', 'banking', 'lease', 'insurance', 'accounting', 'payroll'], parts: empty ? {} : { entity: 'done', banking: 'done', lease: 'done', insurance: 'done', accounting: 'done', payroll: 'done' }, stage: 'operating', formed: 'yes', people: '', finished: !empty }),
    record('readiness_profile', 'profile', { goal: 'maintain', stage: 'operating', purpose: 'working_capital', premises: 'leased' }),
    record('entity', 'entity', { dba: 'Sample Cookie Co. Maple Street', ein: '00-0000000', name: 'Maple Street Cookies LLC', brand: 'Sample Cookie Co.', stage: 'operating', owners: [{ name: 'Sam Rivera', percentage: 100 }], consent: false,
      provider: 'owner_reported', entity_type: 'LLC', confirmed_at: iso(now - 90 * 864e5), jurisdiction: 'UT', effective_date: '2023-04-12', mailing_address: '100 Maple Street, Springfield, UT 84000', onboarding_draft: false,
      operating_status: 'operating', ownership_status: 'owner_confirmed', physical_address: '100 Maple Street, Springfield, UT 84000', entity_docs_status: 'ready', registration_reference: '00000000-0160', registered_agent: 'Sample Registered Agents LLC', registered_agent_source: 'the company information sheet', parent_company: 'Sample Cookie Holdings Inc.', formation_address: '100 Maple Street, Springfield, UT 84000' }),
  ], northwest: { connected: false, company_bound: false, formation_submission: false, reason: 'preview' }, drive: {}, lender_network_connected: false };

  const billing = { founding: false, pro: true, pilot_access: false, billing_product: 'franwallet_location_pro', ai_active: true, status: 'active', period_end: iso(now + 20 * 864e5), cancel_at_period_end: false, credit_active: false,
    eligible_services: [], statement_descriptor: 'FRANWALLET', monthly_amount: 49, ai_monthly_amount: 9, can_manage: true, checkout_ready: true, launch_pilot: false, can_subscribe_ai: false, can_subscribe: false };

  // The shared transaction feed (Finance > Transactions and Accounting > Spend & ledger).
  const merchants = [['Sample Flour Supply', 'Food & supplies', 412.6], ['City Power & Light', 'Utilities', 688.14], ['Example Packaging Co.', 'Food & supplies', 233.9], ['Corner Hardware', 'Repairs & maintenance', 58.21],
    ['Sample Dairy Farms', 'Food & supplies', 367.45], ['Metro Waste Services', 'Utilities', 142], ['Example Software', 'Software', 79], ['Springfield Property Group', 'Rent', 6200], ['Sample Payroll Service', 'Payroll', 9840.33], ['Card processor deposit', 'Sales deposit', -3120.75]];
  const transactions = empty ? [] : Array.from({ length: 28 }, (_, i) => {
    const [merchant, category, amount] = merchants[i % merchants.length], card = i % 3 !== 0 && amount > 0 && amount < 1000;
    return { id: 'tx-' + String(i).padStart(3, '0'), account_id: card ? 'bill-card' : 'acct-checking', item_id: card ? 'bill-sample' : 'item-sample-1', date: day(Math.floor(i * 0.9), now), amount: Math.round(amount * (0.8 + rand() * 0.4) * 100) / 100,
      pending: i === 0, merchant, name: merchant.toUpperCase() + ' #' + (1000 + i), category, provider: card ? 'bill' : 'plaid', cardholder: card ? 'Sam Rivera' : null, card_last_four: card ? '9012' : null,
      receipt_status: card ? (i % 4 ? 'ATTACHED' : 'NOT_ATTACHED') : null, receipt_required: card && amount > 75, reviewed: i > 20, accounting_synced: false, review: i > 20 ? { data: { account: category, type: amount < 0 ? 'income' : 'expense', review_status: 'reviewed' } } : null, source_updated_at: iso(now - i * 864e5) };
  });
  const ledger = { transactions, truncated: false,
    accounts: empty ? [] : [{ id: 'acct-checking', item_id: 'item-sample-1', source_id: 'src-checking', institution: 'First Example Bank', name: 'Business Checking', mask: '4821', type: 'depository', provider: 'plaid', last_synced: iso(now - 3 * 3600e3) },
      { id: 'bill-card', item_id: 'bill-sample', source_id: 'src-bill', institution: 'BILL', name: 'Spend & Expense card', mask: '9012', type: 'credit card', provider: 'bill', last_synced: iso(now - 20 * 60e3) }],
    mappings: [], ledger_accounts: ['Food & supplies', 'Utilities', 'Repairs & maintenance', 'Software', 'Rent', 'Payroll'].map((label, i) => ({ label, type: 'Expense', number: String(6100 + i * 10) })),
    bill_connections: empty ? [] : [{ company: 'Maple Street Cookies LLC', history_start: day(120, now), last_synced: iso(now - 20 * 60e3), backfilling: false, last_error: null }] };
  ledger.ledger_names = ledger.ledger_accounts.map((a) => a.label); ledger.chart_synced_at = iso(now - 6 * 3600e3); ledger.debts = [];

  // "parent" variant: the signed-in wallet is a holding company with two stores; the loans are saved on the stores.
  const wallets = [wallet]; const childLocations = {};
  if (variant === 'parent') {
    wallet.name = 'Maple Holdings Inc.'; wallet.wallet_type = 'holding'; location.wallet.name = wallet.name; location.wallet.wallet_type = 'holding';
    location.records = location.records.filter((r) => r.kind !== 'debt');
    const kids = [['00000000-0000-4000-8000-0000000000c1', 'Maple Street', [debts[0]]], ['00000000-0000-4000-8000-0000000000c2', 'Oak Avenue', [debts[1]]]];
    for (const [id, name, rows] of kids) {
      wallets.push({ ...wallet, id, name, wallet_type: 'location', parent_wallet_id: WALLET });
      childLocations[id] = { wallet: { id, name, brand: wallet.brand, state: 'UT', member_id: MEMBER, wallet_type: 'location' }, records: rows.map((r) => ({ ...r, wallet_id: id })) };
    }
  }
  // "portfolio" variant: one owner, five stores and a parent company, opened on the all-stores view. Every figure is invented.
  let summaries = null, debtSchedule = null, laborMeta = null, planGoals = [], ACTIVE = WALLET;
  if (variant === 'portfolio' || variant === 'portfolio-gaps') {
    const gaps = variant === 'portfolio-gaps', D = (n) => day(n, now), mKey = (o) => { const d = new Date(now); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + o, 1, 12)).toISOString().slice(0, 7); };
    const mEnd = (k) => new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0, 12)).toISOString().slice(0, 10), today = D(0);
    const names = ['Maple Street', 'Oak Avenue', 'Cedar Crossing', 'Birch Plaza', 'Willow Creek'], parent = '00000000-0000-4000-8000-0000000000p1';
    const ids = names.map((_, i) => '00000000-0000-4000-8000-0000000000d' + (i + 1));
    wallets.length = 0; summaries = {};
    names.forEach((name, i) => wallets.push({ ...wallet, id: ids[i], name: 'Sample Cookie Co. — ' + name + ', UT', wallet_type: 'location', parent_wallet_id: parent }));
    wallets.push({ ...wallet, id: parent, name: 'Maple Holdings Inc.', wallet_type: 'holding', parent_wallet_id: null });
    names.forEach((name, i) => {
      const base = 236000 + i * 34500, noBank = gaps && i === 4;
      const financial = [-7, -6, -5, -4, -3, -2, -1].map((o) => { const key = mKey(o), income = Math.round(base * (1 + o * 0.012) + i * 900), open = o === -1 && i > 1;
        return { key, label: key, start: key + '-01', end: mEnd(key), income, gross: Math.round(income * 0.71), cogs: Math.round(income * 0.29), operating: Math.round(income * (0.11 + i * 0.012)) - (i === 3 ? 21000 : 0), labor: Math.round(income * (0.255 + i * 0.011)), partial: open, source_incomplete: false }; });
      const months = [-6, -5, -4, -3, -2, -1].map((o) => { const key = mKey(o); return { start: key + '-01', end: mEnd(key), cost: Math.round(base * 0.262 + o * 180), hours: 1480 + i * 120 + o * 6, overtime: 12 + i }; });
      if (today.slice(8) > '07') months.push({ start: today.slice(0, 8) + '01', end: D(3) < today.slice(0, 8) + '01' ? today.slice(0, 8) + '01' : D(3), cost: Math.round(base * 0.262 * (Number(today.slice(8)) - 3) / 30), hours: Math.round((1480 + i * 120) * (Number(today.slice(8)) - 3) / 30), overtime: 2 });
      const days = Array.from({ length: 75 }, (_, k) => ({ date: D(66 - k), hours: 46 + i * 4 + (k % 7 > 4 ? 9 : 0), shifts: 9 + (k % 7 > 4 ? 2 : 0) }));
      summaries[ids[i]] = { ...summary, latest: { key: mKey(i > 1 ? -2 : -1) }, financial, booksDate: iso(now - 5 * 3600e3),
        bill: { connected: true, incomplete: false, synced: iso(now - 1800e3), start: D(120), days: Array.from({ length: 121 }, (_, k) => ({ date: D(120 - k), amount: 310 + ((k * 37 + i * 91) % 420) })) },
        cash: noBank ? null : 41872.18 + i * 56120.4, pay: { ...summary.pay, months },
        accounts: noBank ? [] : [{ institution: 'First Example Bank', mask: '48' + i + '1', name: 'Business Checking', type: 'depository', available: 30210.18 + i * 50000, current: 31000 + i * 50000, synced: iso(now - 3 * 3600e3) },
          { institution: 'First Example Bank', mask: '77' + i + '0', name: 'Business Savings', type: 'depository', available: 11662 + i * 6120.4, current: 11662 + i * 6120.4, synced: iso(now - 3 * 3600e3) },
          ...(i === 1 ? [{ institution: 'First Example Bank', mask: '9004', name: 'Business Card', type: 'credit', available: 8200, current: 6815.4, synced: iso(now - 3 * 3600e3) }] : [])],
        company: { name: name + ' Cookies LLC', owners: [{ name: 'Sam Rivera', percentage: 100 }] },
        insurance: [{ coverage_type: 'General liability', expiration: D(-(40 + i * 31)) }], documents: { total: 14 + i, categories: ['Lease', 'Insurance'] },
        scheduling: { start: days[0].date, end: days.at(-1).date, days }, entityName: name + ' Cookies LLC',
        bankDate: noBank ? null : iso(now - 3 * 3600e3), bankStatus: noBank ? 'Connect bank' : 'Current', bankAction: noBank, attention: noBank };
    });
    summaries[parent] = { ...summary, cash: 18230.77, accounts: [{ institution: 'First Example Bank', mask: '1200', name: 'Holding Checking', type: 'depository', available: 18230.77, current: 18230.77, synced: iso(now - 3 * 3600e3) }], bankDate: iso(now - 3 * 3600e3), bankStatus: 'Current', bankAction: false, company: { name: 'Maple Holdings Inc.', owners: [] } };
    const ref = (i) => ({ wallet_id: ids[i], name: wallets[i].name }), asOf = D(32);
    const loans = gaps ? [] : [
      { lender: 'Example Community Bank', reference: 'Loan 1001', balance: 1204500.25, payment: 14210, apr: 7.25, maturity: D(-2900), as_of: asOf, older_than_31_days: true, counted_under: { wallet_id: parent, name: 'Maple Holdings Inc.' }, saved_on: ref(0), borrowers: [ref(0), ref(1)] },
      { lender: 'Sample Equipment Finance', reference: 'Note 22', balance: 318400, payment: 6120.5, apr: 9.1, maturity: D(-1400), as_of: asOf, older_than_31_days: true, counted_under: ref(2), saved_on: ref(2), borrowers: [ref(2)] },
      { lender: 'Example Community Bank', reference: 'Loan 1044', balance: 742980.6, payment: 9875, apr: 6.9, maturity: D(-2500), as_of: asOf, older_than_31_days: true, counted_under: ref(3), saved_on: ref(3), borrowers: [ref(3)] }];
    debtSchedule = { source: 'Loan records saved in the Wallet', read_only: true, total_recorded: { balance: loans.length ? loans.reduce((n, l) => n + l.balance, 0) : null, loans: loans.length, oldest_as_of: loans.length ? asOf : null, partial: false, left_out: [] },
      loans, none_recorded: gaps ? wallets.map((w) => w.name) : [wallets[1].name, wallets[4].name], papers_mention_a_loan: [], closed_stores: [], no_debt_verified: false };
    // With gaps: one store has its own saved goal, the rest take the goal from their Sunday plan, and one store has no QuickBooks.
    laborMeta = { goals: ids.filter((_, i) => !gaps || i === 0).map((wallet_id) => ({ wallet_id, metric: 'booked_labor_percent', target: 27 })), references: [] };
    planGoals = gaps ? ids.map((id) => ({ wallet: { id }, config: { target_labor_percent: 26 } })) : [];
    if (gaps) summaries[ids[3]] = { ...summaries[ids[3]], latest: null, booksDate: null, financial: [] };
    ACTIVE = 'all';
  }
  return { MEMBER, WALLET, ACTIVE, member, wallet, wallets, childLocations, bankRows, location, summary, summaries, debtSchedule, laborMeta, planGoals, lifecycle, billing, ledger, storeLabor };
}

// Answers one request to the backend. Returns a JSON-serialisable body; unknown calls get an empty, harmless answer.
export function respond(fx, { method, path, query, body }) {
  if (path.startsWith('/auth/v1/user')) return { id: fx.MEMBER, email: fx.member.email, aud: 'authenticated', role: 'authenticated' };
  if (path.startsWith('/auth/v1/')) return {};
  if (path.startsWith('/rest/v1/')) {
    const table = path.slice('/rest/v1/'.length);
    if (method !== 'GET') return [];
    if (table === 'members') return [fx.member];
    if (table === 'wallets') return fx.wallets;
    if (table === 'bank_connections') return fx.bankRows;
    return [];
  }
  if (path.startsWith('/storage/v1/')) return [];
  if (path.startsWith('/functions/v1/')) {
    const fn = path.slice('/functions/v1/'.length), action = body?.action;
    if (fn === 'wallet-admins') return action === 'mine' ? { wallets: [] } : { wallets: fx.wallets.map((w) => ({ id: w.id, name: w.name })), co_admins: [{ wallet_id: fx.WALLET, email: 'sam@example.test' }] };
    if (fn === 'location') {
      if (action === 'list_locations') return { locations: [] };
      if (action === 'load') return fx.childLocations[body?.wallet_id] || fx.location;
      if (action === 'portfolio_summary') return { summary: fx.summaries?.[body?.wallet_id] || fx.summary };
      if (action === 'plan_load') return { versions: [] };
      if (action === 'support_inbox') return { requests: [] };
      if (action === 'ingestion_status') return { banks: [], sources: [] };
      if (action === 'wallet_health') { const none = !fx.ledger.accounts.length, at = (h) => new Date(Date.now() - h * 3600e3).toISOString();
        return { checked_at: new Date().toISOString(), ai: { configured: true }, intake: [], tickets: [],
          delivery: { slack_pending: 0, slack_failed: 0, email_failed: 0, ingress_failed: 0, failed_requests: [] },
          counts: none ? { originals: 0, indexed: 0, queued: 0, failed: 0 } : { originals: 9, indexed: 8, queued: 1, failed: 0 },
          banks: none ? [] : [{ name: 'First Example Bank', accounts: 2, state: 'saved', updated_at: at(3), note: 'Balances are a saved snapshot.' }],
          bill: none ? [] : [{ name: 'Maple Street Cookies LLC', state: 'recent', updated_at: at(0.4), note: 'Card spend, last 120 days.' }],
          books: none ? [] : [{ name: 'Maple Street Cookies LLC', freshness: 'recent', report_updated_at: at(6), latest_period: 'Nov 2026', note: 'Books not closed yet.' }],
          payroll: none ? { entries: 0, state: 'not_connected', latest_period_end: null, current_year_entries: 0, reported_year: new Date().getFullYear(), unbounded_entries: 0 }
            : { entries: 24, state: 'ok', latest_period_end: at(24 * 9), current_year_entries: 24, reported_year: new Date().getFullYear(), unbounded_entries: 0 },
          files: none ? [] : [['Lease - Maple Street.pdf', 'Lease', 'current', 14, 14], ['General liability policy.pdf', 'Insurance', 'current', 22, 22], ['2025 tax return.pdf', 'Tax', 'incomplete', 41, 33], ['Franchise agreement.pdf', 'Franchise', 'queued', 0, 0]]
            .map(([name, category, state, pages, readable_pages], i) => ({ id: 'file-' + i, name, category, state, pages, readable_pages, retryable: false })),
          missing: none ? [{ label: 'Lease' }, { label: 'Insurance policy' }, { label: 'Franchise agreement' }] : [{ label: 'Workers compensation policy' }] }; }
      return {};
    }
    if (fn === 'wallet-finance' && action === 'get_debt_schedule' && fx.debtSchedule) return fx.debtSchedule;
    if (fn === 'wallet-finance' && action === 'store_status') return { stores: [] };
    if (fn === 'labor-performance' && fx.laborMeta) return fx.laborMeta;
    if (fn === 'labor-agent' && action === 'portfolio') return { locations: fx.planGoals };
    if (fn === 'labor-agent') return action === 'store_labor' ? fx.storeLabor : sundayReview(body);
    if (fn === 'lifecycle') return action === 'load' ? fx.lifecycle : {};
    if (fn === 'billing') return fx.billing;
    if (fn === 'service-commerce') return { offers: [], engagements: [], enrollments: [], can_purchase: true, staff: false };
    if (fn === 'spend-ledger') return action === 'load' ? fx.ledger : { ok: true };
    if (fn === 'ramp') return { summary: null, businesses: [] };
    if (fn === 'plaid') return { ok: true, synced: 'preview' };
    if (fn === 'gusto-mcp-sync') return gustoStatus(fx, process.env.GUSTO_PREVIEW);
    if (fn === 'gusto' || fn === 'qbo') return { production: true, can_connect: true };
    if (fn === 'routines') return { scope: { kind: 'store', wallet_id: fx.WALLET, name: fx.wallet.name, role: 'owner', stores: 1 }, stores: [{ id: fx.WALLET, name: fx.wallet.name }], now: new Date().toISOString(), timezone: 'America/Denver', routines: [], bundles: [], team: [], channels: { email: 'ready', slack: 'not_configured', sms: 'not_configured', reminders: 'enabled' }, automations: { items: [] } };
    return {};
  }
  return {};
}

/** The Gusto connection as the real function answers it. GUSTO_PREVIEW: none (the default), ok, lost, failed, late, setup, co or co-lost. */
export function gustoStatus(fx, kind = 'none') {
  const ago = (h) => new Date(Date.now() - h * 3600e3).toISOString(), pay = ago(-144).slice(0, 10), stores = fx.wallets.filter((w) => !w.wallet_type || w.wallet_type === 'location');
  const row = (w, i) => ({ wallet_id: w.id, company_uuid: 'company-' + i, enabled_at: ago(120), last_success_at: ago(40 - i / 6), last_error: null, connected: true, newest_payday: pay, ...(i ? {} : { lost: { connected: false, last_error: 'GUSTO_SIGN_IN_REQUIRED' }, 'co-lost': { connected: false }, failed: { last_error: 'GUSTO_HTTP_502' }, late: { last_success_at: ago(200) } }[kind]) });
  const day = new Date();do day.setUTCDate(day.getUTCDate() + 1);while (![2, 4].includes(day.getUTCDay()));day.setUTCHours(13, 0, 0, 0);
  const base = { status: 'active', sign_in_again: kind === 'lost', wallets: stores.map(({ id, name }) => ({ id, name, wallet_type: 'location' })), companies: stores.map((w, i) => ({ company_uuid: 'company-' + i, name: w.name + ' LLC', suggested_wallet_id: w.id })), stores: stores.map(row), shared: [], next_refresh: day.toISOString() };
  if (kind === 'none') return { ...base, status: 'not_connected', companies: [], stores: [] };
  if (kind === 'setup') return { ...base, stores: [] };
  if (!kind.startsWith('co')) return base;
  return { ...base, status: 'not_connected', wallets: [], companies: [], stores: [], shared: [{ managed_by: 'pa•••@example.test', status: 'active', stores: base.stores.map(({ company_uuid, ...s }, i) => ({ ...s, name: stores[i].name })) }] };
}
