// Invented sample data for the signed-in wallet preview (scripts/wallet-preview.mjs).
// Nothing here comes from a real store, owner, bank or lender. Keep it that way: this repository is public.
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
      monthly: { months, income, cogs, expenses, net_income: net, net_operating_income: noi, gross_profit: gross } } }];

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
  const records = [...statements, ...debts, ...policies];

  const location = { wallet: { id: WALLET, name: wallet.name, brand: wallet.brand, state: 'UT', member_id: MEMBER, wallet_type: 'location' }, records,
    banks: bankRows.map(({ item_id, institution, last_synced, accounts }) => ({ item_id, institution, last_synced, accounts })), books, rooms: [], reviews: [], payroll_access: [], team: [], goals: [] };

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
      operating_status: 'operating', ownership_status: 'owner_confirmed', physical_address: '100 Maple Street, Springfield, UT 84000', entity_docs_status: 'ready', registration_reference: '00000000-0160' }),
  ], northwest: { connected: false, company_bound: false, formation_submission: false, reason: 'preview' }, drive: null, lender_network_connected: false };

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

  return { MEMBER, WALLET, member, wallet, bankRows, location, summary, lifecycle, billing, ledger };
}

// Answers one request to the backend. Returns a JSON-serialisable body; unknown calls get an empty, harmless answer.
export function respond(fx, { method, path, query, body }) {
  if (path.startsWith('/auth/v1/user')) return { id: fx.MEMBER, email: fx.member.email, aud: 'authenticated', role: 'authenticated' };
  if (path.startsWith('/auth/v1/')) return {};
  if (path.startsWith('/rest/v1/')) {
    const table = path.slice('/rest/v1/'.length);
    if (method !== 'GET') return [];
    if (table === 'members') return [fx.member];
    if (table === 'wallets') return [fx.wallet];
    if (table === 'bank_connections') return fx.bankRows;
    return [];
  }
  if (path.startsWith('/storage/v1/')) return [];
  if (path.startsWith('/functions/v1/')) {
    const fn = path.slice('/functions/v1/'.length), action = body?.action;
    if (fn === 'location') {
      if (action === 'list_locations') return { locations: [] };
      if (action === 'load') return fx.location;
      if (action === 'portfolio_summary') return { summary: fx.summary };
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
    if (fn === 'lifecycle') return action === 'load' ? fx.lifecycle : {};
    if (fn === 'billing') return fx.billing;
    if (fn === 'service-commerce') return { offers: [], engagements: [], enrollments: [], can_purchase: true, staff: false };
    if (fn === 'spend-ledger') return action === 'load' ? fx.ledger : { ok: true };
    if (fn === 'ramp') return { summary: null, businesses: [] };
    if (fn === 'plaid') return { ok: true, synced: 'preview' };
    if (fn === 'gusto' || fn === 'qbo') return { production: true, can_connect: true };
    if (fn === 'routines') return { scope: { kind: 'store', wallet_id: fx.WALLET, name: fx.wallet.name, role: 'owner', stores: 1 }, stores: [{ id: fx.WALLET, name: fx.wallet.name }], now: new Date().toISOString(), timezone: 'America/Denver', routines: [], bundles: [], team: [], channels: { email: 'ready', slack: 'not_configured', sms: 'not_configured', reminders: 'enabled' }, automations: { items: [] } };
    return {};
  }
  return {};
}
