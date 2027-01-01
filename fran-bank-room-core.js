/* What a lender or buyer asks for, and what this store has. Reads saved records only: it never shares, changes or certifies anything.
   Every screen that shows a readiness count uses this one list. */
(function (root) {
'use strict';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const money = (v) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v);
const month = (key) => MONTHS[Number(key.slice(5, 7)) - 1] + ' ' + key.slice(0, 4);
const monthName = (k) => MONTHS[Number(k.slice(5, 7)) - 1] + ' ' + k.slice(0, 4);
const day = (d) => MONTHS[Number(d.slice(5, 7)) - 1] + ' ' + Number(d.slice(8, 10)) + ', ' + d.slice(0, 4);
const isDay = (d) => /^\d{4}-\d{2}-\d{2}/.test(d || '');
const daysSince = (d, today) => (isDay(d) ? Math.floor((Date.parse(today) - Date.parse(d.slice(0, 10))) / 864e5) : Infinity);
const back = (today, count) => { const d = new Date(today.slice(0, 7) + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - count); return d.toISOString().slice(0, 7); };
const listed = (words) => (words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words.at(-1));
const several = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);

// Order is the order a lender reads them in. `first` is the order to fix them in.
const ASKS = [
  { id: 'funding_plan', title: 'What you are asking for', only: 'lender', first: 10, why: 'The amount, what it is for and when you need it.', action: { label: 'Write the request', route: 'debt' } },
  { id: 'current_financials', title: 'Profit and loss, and balance sheet', first: 2, why: 'Shows what the store earns, owns and owes.', upload: 'Financial statements', action: { label: 'Add the balance sheet', upload: true } },
  { id: 'business_returns', title: 'Business tax returns', first: 4, why: 'Lenders compare the filed return with the books.', upload: 'Financial statements', action: { label: 'Add a tax return', upload: true } },
  { id: 'bank_statements', title: 'Bank statements, last 6 months', only: 'lender', first: 1, why: 'Shows the cash moving through the store. A connected balance does not replace a statement.', upload: 'Financial statements', action: { label: 'Add a statement', upload: true } },
  { id: 'debt', title: 'Loans', first: 3, why: 'Every loan, what is left on it, the payment and the end date.', action: { label: 'Update the loans', route: 'debt' } },
  { id: 'labor', title: 'Payroll totals', first: 9, why: 'What it costs to staff the store. Names and pay stay out.', action: { label: 'Open payroll', route: 'payroll' } },
  { id: 'entity', title: 'Company papers', first: 5, why: 'Shows who owns the company and who can sign.', upload: 'Legal & insurance', action: { label: 'Add a company paper', upload: true } },
  { id: 'franchise', title: 'Franchise agreement', first: 6, why: 'Shows your right to run the brand, and for how long.', upload: 'Franchise agreement', action: { label: 'Add the agreement', upload: true } },
  { id: 'lease', title: 'Lease', first: 7, why: 'Shows how long the store can stay where it is.', upload: 'Lease', action: { label: 'Add the lease', upload: true } },
  { id: 'insurance', title: 'Insurance', first: 8, why: 'Shows the store is covered today.', upload: 'Legal & insurance', action: { label: 'Open insurance', route: 'insurance' } },
];
const STATES = { ready: 'Ready', old: 'Out of date', check: 'Needs a look', missing: 'Missing', skip: 'Does not apply' };

const checks = {
  funding_plan(c) {
    const d = (c.life.records || []).filter((r) => r.kind === 'financing').sort((a, b) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')))[0]?.data;
    return num(d?.amount) > 0 && d.purpose ? { state: 'ready', detail: money(d.amount) + ' for ' + d.purpose + '.' } : { state: 'missing', detail: 'No amount or reason saved yet.' };
  },
  current_financials(c) {
    const sheets = c.find((d, name) => /balance.?sheet/i.test(name)), points = c.points, last = points.at(-1);
    const files = sheets.concat(c.find((d, name) => /profit|p&l|income.statement/i.test(name)));
    if (!last && !files.length) return { state: 'missing', detail: 'QuickBooks is not connected and no statements are saved.' };
    if (last && last.key < back(c.today, 2)) return { state: 'old', detail: 'Profit and loss stops at ' + month(last.key) + '.', files };
    const first = last ? 'Profit and loss is here through ' + month(last.key) + '.' : 'A saved file is here. Check the months it covers.';
    if (!sheets.length) return { state: 'missing', label: 'Incomplete', detail: first + ' The balance sheet is not here yet.', files };
    return { state: last ? 'ready' : 'check', detail: first + ' A balance sheet is saved.', files };
  },
  business_returns(c) {
    const files = c.find((d, name) => d.document_type === 'tax_return' || /tax.?return|\b(1120-?s?|1065)\b/i.test(name));
    if (!files.length) return { state: 'missing', detail: 'No business tax return is saved.' };
    const years = files.map((r) => num(r.data.tax_year) || num((r.data.name || '').match(/\b20\d{2}\b/)?.[0])).filter(Boolean), newest = Math.max(...years);
    if (!years.length) return { state: 'check', detail: 'A return is saved, but its year is not recorded.', files };
    const due = Number(c.today.slice(0, 4)) - (Number(c.today.slice(5, 7)) > 10 ? 1 : 2);
    return newest >= due ? { state: 'ready', detail: 'The ' + newest + ' return is saved.', files } : { state: 'old', detail: 'The newest return is ' + newest + '. Lenders will ask for ' + due + '.', files };
  },
  bank_statements(c) {
    const files = c.room.filter((r) => r.section === 'banking').map((r) => c.docs.find((d) => d.id === r.id)).filter(Boolean);
    const period = (r) => r.data.statement_period?.slice(0, 7) || (r.data.name || '').match(/20\d{2}-(?:0[1-9]|1[0-2])/)?.[0];
    const have = new Set(files.map(period).filter((m) => m && m <= c.today.slice(0, 7))), newest = [...have].sort().at(-1);
    // The months end with the newest statement saved, and never earlier than the last one the bank should have posted by now.
    let start = Number(c.today.slice(8, 10)) < 10 ? 2 : 1;while (start && newest >= back(c.today, start - 1)) start -= 1;
    const want = [5, 4, 3, 2, 1, 0].map((i) => back(c.today, start + i));
    const dated = files.filter((r) => period(r) >= want[0]), gaps = want.filter((m) => !have.has(m));
    if (!files.length) return { state: 'missing', detail: 'No bank statements are saved.' };
    const masks = new Set(files.map((r) => r.data.account_mask).filter(Boolean));
    const silent = masks.size ? (c.location.banks || []).flatMap((b) => b.accounts || []).filter((a) => a.mask && (a.subtype === 'checking' || a.type === 'credit' || a.type === 'loan' || /line of credit/i.test(a.subtype || '')) && !masks.has(a.mask)).map((a) => a.mask) : [];
    if (!gaps.length && !silent.length) return { state: 'ready', detail: month(want[0]) + ' to ' + month(want.at(-1)) + ' are all here.', files: dated };
    const say = [gaps.length && 'Still needed: ' + listed(gaps.map(month)) + '.', silent.length && 'No statements for the account ending ' + listed([...new Set(silent)]) + '.'].filter(Boolean).join(' ');
    return { state: 'old', label: 'Incomplete', detail: say, files: dated };
  },
  debt(c) {
    const loans = c.rows.filter((r) => r.kind === 'debt').map((r) => r.data), none = c.rows.find((r) => r.kind === 'debt_status' && r.data.no_debt);
    if (!loans.length) return none ? { state: 'ready', detail: 'You confirmed this store has no loans.' } : { state: 'missing', detail: 'No loans are saved, and nobody has confirmed there are none.' };
    const unknown = loans.filter((d) => num(d.balance) === null || !(d.maturity || d.maturity_date));
    if (unknown.length) return { state: 'check', detail: several(unknown.length, 'loan') + ' ' + (unknown.length === 1 ? 'has' : 'have') + ' no balance or end date.' };
    const total = several(loans.length, 'loan') + ', ' + money(loans.reduce((n, d) => n + Number(d.balance), 0)) + ' left.', oldest = loans.map((d) => d.as_of || '').sort()[0];
    if (daysSince(oldest, c.today) > 60) return { state: 'old', detail: total + ' The oldest balance is from ' + (isDay(oldest) ? day(oldest) : 'an unknown date') + '.' };
    return { state: 'ready', detail: total + ' Balances are your own records, not confirmed by the lender.' };
  },
  labor(c) {
    const ends = c.rows.filter((r) => r.kind === 'payroll').map((r) => String(r.data.period_end || r.data.date || '').slice(0, 10)).filter(isDay).sort(), last = ends.at(-1);
    if (!last) return { state: 'missing', detail: 'No payroll totals are saved.' };
    return daysSince(last, c.today) <= 45 ? { state: 'ready', detail: 'Totals are here through ' + day(last) + '.' } : { state: 'old', detail: 'Totals stop at ' + day(last) + '.' };
  },
  entity(c) {
    const papers = c.room.filter((r) => r.section === 'entity').map((r) => c.docs.find((d) => d.id === r.id)).filter(Boolean), is = (type, name) => papers.filter((r) => r.data.document_type === type || name.test(r.data.name || ''));
    const formed = is('articles_of_organization', /articles|certificate of (formation|organization|incorporation)|incorporation/i), rules = is('operating_agreement', /operating.?agreement|bylaws/i), files = [...new Set([...formed, ...rules, ...papers])];
    const gone = [!formed.length && 'formation paper', !rules.length && 'operating agreement or bylaws'].filter(Boolean);
    return gone.length ? { state: 'missing', label: gone.length === 1 ? 'Incomplete' : undefined, detail: 'Not here yet: ' + listed(gone) + '.', files } : { state: 'ready', detail: 'The formation paper and the ownership agreement are saved.', files };
  },
  franchise(c) {
    const files = c.find((d, name) => d.document_type === 'franchise_agreement' || /franchise.?agreement/i.test(name));
    return files.length ? { state: 'ready', detail: 'The franchise agreement is saved.', files } : { state: 'missing', detail: 'No franchise agreement is saved.' };
  },
  lease(c) {
    const files = c.find((d, name) => ['lease', 'lease_document'].includes(d.document_type) || (!d.document_type && /\blease\b/i.test(name))), main = files.find((r) => r.data.document_type === 'lease') || files[0];
    if (!files.length) return { state: 'missing', detail: 'No lease is saved.' };
    if (files.some((r) => r.data.current_tenancy_status === 'awaiting_assignment_review')) return { state: 'check', detail: 'The lease names an earlier tenant. Confirm it was moved to your company.', files };
    if (isDay(main.data.expiration_date) && main.data.expiration_date < c.today) return { state: 'old', detail: 'The saved lease ended ' + day(main.data.expiration_date) + '.', files };
    return { state: 'ready', detail: isDay(main.data.expiration_date) ? 'The lease is saved. It runs to ' + day(main.data.expiration_date) + '.' : 'The lease is saved.', files };
  },
  insurance(c) {
    const policies = c.docs.filter((r) => r.data.document_type === 'insurance_policy' && r.data.record_status !== 'historical');
    if (!policies.length) return { state: 'missing', detail: 'No current policy is saved.' };
    const on = policies.filter((r) => isDay(r.data.expiration) && r.data.expiration > c.today && !(r.data.effective > c.today)), undated = policies.filter((r) => !isDay(r.data.expiration));
    if (undated.length) return { state: 'check', detail: several(undated.length, 'policy', 'policies') + ' ' + (undated.length === 1 ? 'has' : 'have') + ' no end date saved.', files: policies };
    if (!on.length) return { state: 'old', detail: 'Every saved policy has ended.', files: policies };
    return { state: 'ready', detail: several(on.length, 'policy', 'policies') + ' in force. The first ends ' + day(on.map((r) => r.data.expiration).sort()[0]) + '.', files: on };
  },
};

function context(location, life, today) {
  const rows = location?.records || [], docs = rows.filter((r) => r.kind === 'document' && r.data), room = root.FranRoomIndex.build(location || {}, life || {}).rows.filter((r) => r.kind === 'document');
  const unsure = new Set(room.filter((r) => r.needs_review).map((r) => r.id));
  return { location: location || {}, life: life || {}, rows, docs, room, today, find: (test) => docs.filter((r) => !unsure.has(r.id) && test(r.data, r.data.name || '')), points: (root.FranWalletModel?.finances(location, today) || []).filter((p) => !p.partial && p.income !== null) };
}
/** Papers that are easy to save under the wrong store. They count once the owner has opened them: 'one' right file is enough, or 'all' of them. */
const CHECKED = { franchise: 'one', lease: 'one', insurance: 'all', entity: 'all' };
/** Everything a lender (or buyer) asks for, with one honest state each. */
function checklist(location, life, { audience = 'lender', today = new Date().toISOString().slice(0, 10) } = {}) {
  const c = context(location, life, today), evidence = new Map((c.life.records || []).filter((r) => r.kind === 'readiness_evidence').map((r) => [r.record_key, r.data]));
  const items = ASKS.filter((a) => !a.only || a.only === audience).map((a) => {
    const e = evidence.get(a.id), ids = e?.document_ids || [], chosen = c.docs.filter((d) => ids.includes(d.id));
    let found = checks[a.id](c);
    if (e?.status === 'exception') found = { state: 'skip', detail: e.note || 'You said this does not apply.' };
    else if (['missing', 'check'].includes(found.state) && a.id !== 'bank_statements' && ids.length && chosen.length === ids.length && e.next_review >= today) found = { state: 'ready', detail: 'You confirmed ' + several(chosen.length, 'file') + ' for this.', files: chosen };
    else if (CHECKED[a.id] && found.state === 'ready') {
      const sure = e?.status === 'attached' && ids.length && chosen.length === ids.length && e.next_review >= today, mine = found.files.filter((f) => ids.includes(f.id));
      if (sure && mine.length === found.files.length) found = { ...found, files: mine };
      else if (sure && mine.length && CHECKED[a.id] === 'one') found = { state: 'ready', detail: 'You checked ' + several(chosen.length, 'file') + ' for this.', files: chosen };
      else found = { ...found, state: 'check', confirm: true, detail: 'Saved, but not checked yet. Open ' + (found.files.length === 1 ? 'it' : 'each one') + ' and make sure it names your company' + (a.id === 'entity' ? '.' : ' and this store’s address.') };
    }
    return { id: a.id, title: a.title, why: a.why, upload: a.upload || null, action: a.action, first: a.first, state: found.state, label: found.label || STATES[found.state], detail: found.detail, confirm: !!found.confirm, files: (found.files || []).map((r) => ({ id: r.id, name: r.data.name || 'Saved file' })) };
  });
  const counted = items.filter((i) => i.state !== 'skip'), ready = counted.filter((i) => i.state === 'ready').length;
  return { audience, items, ready, total: counted.length, next: counted.filter((i) => i.state !== 'ready').sort((a, b) => a.first - b.first)[0] || null };
}
/** The package as it starts: picked for you, nothing shared. Files wait out if they are personal, payroll or unclear. */
function packageFor(location, life, audience = 'lender', options = {}) {
  const list = checklist(location, life, { ...options, audience }), model = root.FranRoomIndex.build(location || {}, life || {});
  const allowed = new Set(root.FranRoomIndex.draftFiles(model, audience === 'lender' ? 'lender' : 'buyer').filter((r) => !r.needs_review).map((r) => r.id)), seen = new Set(), files = [];
  for (const i of list.items) if (i.state !== 'skip' && !i.confirm) for (const f of i.files) if (allowed.has(f.id) && !seen.has(f.id)) { seen.add(f.id); files.push({ ...f, why: i.title }); }
  const rows = location?.records || [], has = (kind) => rows.some((r) => r.kind === kind), life_ = life?.records || [];
  const flags = { include_company: life_.some((r) => r.kind === 'entity'), include_financials: (location?.books || []).length === 1, include_debt: false, include_payroll: has('payroll'),
    include_request: audience === 'lender' && list.items.some((i) => i.id === 'funding_plan' && i.state === 'ready'), include_balances: false, include_value: false };
  return { audience, files, flags, gaps: list.items.filter((i) => !['ready', 'skip'].includes(i.state)), ready: list.ready, total: list.total };
}
/** The same count in the shape the older screens read. Parent companies keep their own view. */
function readiness(location, life, options) {
  if (!location?.wallet || (location.wallet.wallet_type && location.wallet.wallet_type !== 'location')) return null;
  const list = checklist(location, life, options), route = { funding_plan: 'debt', current_financials: 'books', business_returns: 'documents', bank_statements: 'banking', debt: 'debt', labor: 'payroll', entity: 'entity', franchise: 'documents', lease: 'documents', insurance: 'insurance' };
  const signals = list.items.filter((i) => i.state !== 'skip').map((i) => ({ id: i.id, title: i.title, detail: i.detail, route: route[i.id], status: i.state === 'ready' ? 'current' : i.state === 'missing' ? 'missing' : 'review' }));
  const score = list.total ? Math.round(list.ready / list.total * 100) : 0, next = list.items.filter((i) => !['ready', 'skip'].includes(i.state)).sort((a, b) => a.first - b.first).slice(0, 3).map((i) => signals.find((s) => s.id === i.id));
  return { score, current: list.ready, total: list.total, signals, next, label: !list.next ? 'Ready to share' : score >= 60 ? 'Nearly there' : 'Getting started', note: 'Counts the records a lender usually asks for. It is not a credit decision.' };
}
const HINTS = { funding_plan: /loan|request|use.of.funds/i, current_financials: /profit|loss|p&l|income.statement|balance.?sheet|financial/i, business_returns: /tax|return|1120|1065/i, debt: /loan|note|debt|lender/i, labor: /payroll/i, entity: /article|operating|bylaw|formation|organi[sz]ation|incorporation|\bein\b/i, franchise: /franchise/i, lease: /lease|premises|landlord/i, insurance: /insur|policy|certificate|acord/i };
/** Saved files that could answer an item, best guesses only. */
function likely(location, life, id) {
  const docs = (location?.records || []).filter((r) => r.kind === 'document' && r.data), found = checklist(location, life).items.find((i) => i.id === id)?.files.map((f) => f.id) || [];
  return [...new Set([...found, ...docs.filter((r) => HINTS[id]?.test((r.data.name || '') + ' ' + String(r.data.document_type || '').replace(/_/g, ' '))).map((r) => r.id)])];
}
/* ---- Several stores at once. Each store keeps its own package and its own link, so one store's records never sit behind another's. ---- */
const PLACES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming' };
/** Your own open stores. Left out: closed or sold stores, parent companies, and stores someone else gave you access to. */
const openStores = (wallets, status = {}) => (wallets || []).filter((w) => !w.access_role && !w.team_role && (!w.wallet_type || w.wallet_type === 'location') && !['closed', 'sold'].includes(status[w.id])).sort((a, b) => a.name.localeCompare(b.name));
function markets(stores) {
  const by = new Map();for (const s of stores) if (s.state) by.set(s.state, [...(by.get(s.state) || []), s.id]);
  const some = [...by].filter(([, ids]) => ids.length > 1 && ids.length < stores.length).map(([id, ids]) => ({ id, label: `${PLACES[id] || id}, ${ids.length} stores`, ids })).sort((a, b) => a.label.localeCompare(b.label));
  return [{ id: 'all', label: `All ${stores.length} stores`, ids: stores.map((s) => s.id) }, ...some];
}
const groupReady = (stores) => stores.length > 0 && stores.every((s) => s.ok);
/** One store at a time. A store that already has its link is never shared twice, and one failure does not stop the rest. */
async function publishAll(stores, publish) {
  for (const s of stores) { if (s.url) continue;try { const r = await publish(s);s.url = r.url;s.error = ''; } catch (e) { s.error = e.message || 'The link was not made.'; } }
  return stores;
}
function groupMessage(stores, { emails = [], until = '' } = {}) {
  const made = stores.filter((s) => s.url);
  return `Here are the records for ${several(made.length, 'store')}. Each store has its own link. Sign in with ${emails.join(' or ')}.${until ? ` The links work until ${until}.` : ''}\n\n${made.map((s) => `${s.name}\n${s.url}`).join('\n\n')}`;
}
/** One finished month across the group: the one most stores have, newest if tied. A store without it is named, never counted as zero. */
// Said once for every store, so five stores don't read as five identical lists.
function groupGaps(stores) {
  const shared = stores.length > 1 ? stores[0].gaps.filter((g) => stores.every((s) => s.gaps.includes(g))) : [];
  return { shared, own: Object.fromEntries(stores.map((s) => [s.id, s.gaps.filter((g) => !shared.includes(g))])) };
}
function groupTotals(stores) {
  const good = (s) => (s.points || []).filter((p) => !p.partial && Number.isFinite(p.income) && Number.isFinite(p.operating)), count = new Map();
  for (const s of stores) for (const p of good(s)) count.set(p.key, (count.get(p.key) || 0) + 1);
  const month = [...count].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] || null, rows = [], out = [];
  for (const s of stores) { const p = good(s).find((x) => x.key === month);if (p) rows.push({ id: s.id, name: s.name, income: p.income, operating: p.operating });else out.push({ id: s.id, name: s.name, why: good(s).length ? `${monthName(month)} isn’t finished in QuickBooks.` : 'No finished month from QuickBooks.' }); }
  const seen = new Set();let loans = null, shared_loans = 0, unknown = false;
  for (const s of stores) for (const d of s.debts || []) { const key = d.reference ? `${String(d.lender).toLowerCase()}|${d.reference}` : null;if (key && seen.has(key)) { shared_loans += 1;continue; }if (key) seen.add(key);if (typeof d.balance !== 'number' || !Number.isFinite(d.balance)) unknown = true;else loans = (loans || 0) + d.balance; }
  const add = (k) => rows.length ? Math.round(rows.reduce((n, r) => n + r[k], 0) * 100) / 100 : null;
  return { month, label: month ? monthName(month) : null, rows, out, income: add('income'), operating: add('operating'), loans: unknown ? null : loans, shared_loans };
}
root.FranBankRoom = { checklist, packageFor, readiness, likely, groupGaps, groupTotals, openStores, markets, groupReady, publishAll, groupMessage, STATES };
if (typeof module !== 'undefined') module.exports = root.FranBankRoom;
})(globalThis);
