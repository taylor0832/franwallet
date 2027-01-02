/* Finance, Budget, Debt, Company and its deadlines, and Payroll each open on one figure, what needs attention and one button.
   Set up, help and message buttons sit at the foot of the page. Reads what the page already loaded; saves nothing. */
(() => {
'use strict';
const DAY = 864e5, num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => (n < 0 ? '−' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const nice = (d) => new Date(String(d).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const isDay = (d) => /^\d{4}-\d{2}-\d{2}/.test(String(d || '')), gap = (a, b) => Math.round((Date.parse(String(b).slice(0, 10)) - Date.parse(String(a).slice(0, 10))) / DAY);
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;

/** Each page gives: label, figure, note, need (what needs attention), calm (nothing does), act and where the button goes. */
/** pay and ledger say whether the payroll check and this month's payments have been read: 'wait' while loading, 'failed' after a miss. All clear is only said once both are in. */
function bankingCard(state, M, today, { short, review, pay, ledger } = {}) {
  const accounts = M.accounts(state).filter((a) => ['depository', 'checking', 'savings', 'cash management', 'money market'].includes(a.type)), cash = M.cash(state), dates = accounts.map((a) => a.synced).filter(isDay).sort(), at = dates[0];
  if (!accounts.length) return { label: 'Cash in bank', figure: 'Not connected', words: true, need: 'Connect this store’s bank to see its balance. Fran can’t move money or see the login.', act: 'Connect the bank', go: { attr: 'data-wallet-connect-bank' } };
  if (M.bankReview(state).length) return { label: 'Cash in bank', figure: 'Being held back', words: true, need: 'The same account looks connected twice, so a total would count it twice.', act: 'See both connections', go: { attr: 'data-fin-view="accounts"' } };
  const base = { label: 'Cash in bank', figure: cash === null ? 'Balance missing' : money(cash), words: cash === null, note: `${many(accounts.length, 'account')}${at ? `, as of ${nice(at)}` : ', date not given'}` };
  if (cash === null) return { ...base, need: 'At least one account has no available balance, so the total would be wrong.', act: 'See the accounts', go: { attr: 'data-fin-view="accounts"' } };
  if (at && gap(at, today) > 3) return { ...base, need: `The bank last sent a balance ${many(gap(at, today), 'day')} ago. Don’t pay bills from this figure.`, act: 'Check the connection', go: { attr: 'data-fin-view="accounts"' } };
  if (short) return { ...base, need: short.say.split('. ').slice(1, 2).join('') + '. The bank has less than that.', act: short.act, go: { tab: short.route } };
  if (review > 0) return { ...base, need: `${many(review, 'payment')} ${review === 1 ? 'hasn’t' : 'haven’t'} been reviewed yet this month.`, act: 'Review payments', go: { attr: 'data-fin-view="transactions"' } };
  const see = { act: 'See balances by account', go: { attr: 'data-wallet-cash' } }, both = pay === ledger, what = both ? 'payroll and this month’s payments' : pay === 'wait' || pay === 'failed' ? 'this week’s payroll' : 'this month’s payments';
  if (pay === 'wait' || ledger === 'wait') return { ...base, wait: `Still checking this balance against ${pay === 'wait' && ledger === 'wait' ? 'payroll and this month’s payments' : pay === 'wait' ? 'this week’s payroll' : 'this month’s payments'}.`, ...see };
  if (pay === 'failed' || ledger === 'failed') return { ...base, wait: `This balance hasn’t been checked against ${what}, because ${both ? 'they' : pay === 'failed' ? 'payroll' : 'the payments'} couldn’t be read just now.`, ...see };
  return { ...base, calm: 'Nothing here needs you right now.', ...see };
}
function debtCard(state, today) {
  const loans = (state.records || []).filter((r) => r.kind === 'debt');
  if (!loans.length) return { label: 'Owed on loans', figure: 'No loans on file', words: true, need: 'If this store has a loan, add it. If it has none, tick the box below so lenders can see that.', act: 'Add a loan', go: { attr: 'data-fin-add-loan' } };
  const blank = loans.filter((r) => num(r.data.balance) === null), pay = loans.map((r) => num(r.data.payment)), name = (r) => r.data.lender || 'A loan';
  const old = loans.filter((r) => !isDay(r.data.as_of) || gap(r.data.as_of, today) > 45).sort((a, b) => String(a.data.as_of || '').localeCompare(String(b.data.as_of || '')));
  const noPay = loans.filter((r) => num(r.data.payment) === null), total = loans.reduce((n, r) => n + (num(r.data.balance) || 0), 0), paid = pay.reduce((n, v) => n + (v || 0), 0);
  const base = { label: `Owed on ${many(loans.length, 'loan')}`, figure: money(total), note: noPay.length === loans.length ? 'No payments on file' : `${money(paid)} a month in payments${noPay.length ? `, with ${noPay.length} missing` : ''}` };
  const edit = (r) => ({ click: `[data-edit-debt="${r.id}"]` });
  if (blank.length) return { ...base, note: `Leaves out ${many(blank.length, 'loan')} with no balance`, need: `${name(blank[0])} has no balance on file, so this total is too low.`, act: 'Add the balance', go: edit(blank[0]) };
  const ended = loans.find((r) => isDay(r.data.maturity) && gap(today, r.data.maturity) <= 180);
  if (ended) return { ...base, need: `${name(ended)} ${ended.data.maturity < today ? 'was due to be paid off' : 'is due to be paid off'} ${nice(ended.data.maturity)}, with ${money(num(ended.data.balance))} still showing.`, act: 'Check this loan', go: edit(ended) };
  if (old.length) return { ...base, need: `${old.length === loans.length && loans.length > 1 ? 'Every balance is' : many(old.length, 'balance is', 'balances are')} more than 45 days old. Start with ${name(old[0])}${isDay(old[0].data.as_of) ? `, from ${nice(old[0].data.as_of)}` : ', which has no date'}.`, act: 'Update this balance', go: edit(old[0]) };
  if (noPay.length) return { ...base, need: `${name(noPay[0])} has no monthly payment on file.`, act: 'Add the payment', go: edit(noPay[0]) };
  return { ...base, calm: 'Every balance is from the last 45 days.', act: 'Match last month’s payments', go: { scroll: '#fw-reconcile-form' } };
}
function companyCard(state, rows, hasEntity) {
  if (!hasEntity) return { label: 'Legal company', figure: 'Not on file', words: true, need: 'Add the company’s formation papers so leases, loans and filings have a name to sit under.', act: 'Add company records', go: { attr: 'data-wallet-setup="entity"' } };
  const late = rows.filter((r) => r.days < 0), next = rows.find((r) => r.days >= 0);
  const open = (r) => ({ attr: r.attrs }), named = (r) => `${r.title}, ${r.days < 0 ? 'due' : 'on'} ${nice(r.date)}`;
  if (late.length) return { label: late.length === 1 ? 'Date that has passed' : 'Dates that have passed', figure: String(late.length), note: next ? `Next one ahead: ${nice(next.date)}` : '', need: `${named(late[0])}. ${late[0].suggested ? 'This date is suggested, so check it first.' : 'It may already be done. If so, mark it complete.'}`, act: 'Open the oldest one', go: open(late[0]) };
  if (!next) return { label: 'Next date to meet', figure: 'None on file', words: true, need: 'No dates on file doesn’t mean nothing is due. Annual reports, licenses, permits and insurance all renew.', act: 'Add the dates', go: { attr: 'data-wallet-service="entity" data-note="Please add renewal dates for this location: annual state report, business licenses, DBA, sales tax permit and insurance."' } };
  // A lease years away says nothing about this year's filings, so it never makes the card calm by itself.
  if (next.days > 60 && rows.every((r) => r.kind === 'Lease')) return { label: 'Next date to meet', figure: nice(next.date), words: true, need: `${next.title}. It’s the only date on file. Annual reports, licenses, permits and insurance renew too.`, act: 'Add the dates', go: { attr: 'data-wallet-service="entity" data-note="Please add renewal dates for this location: annual state report, business licenses, DBA, sales tax permit and insurance."' } };
  return { label: 'Until the next date', figure: next.days === 0 ? 'Today' : many(next.days, 'day'), note: named(next), ...(next.days <= 60 ? { need: next.suggested ? 'This date is suggested. Check it against the state’s notice.' : 'It’s close enough to start on now.' } : { calm: 'Nothing is due in the next 60 days.' }), act: 'Open this date', go: open(next) };
}
function planCard(now) {
  const d = now.data, b = d.budget, costs = b.labor + b.food + b.occupancy + b.other, result = b.revenue - costs, low = now.rows.find((w) => w.below), month = new Date(d.month + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  if (!b.revenue && !costs) return { label: 'Budget', figure: 'Not started', words: true, need: 'There’s no finished month in the books to start from. Connect QuickBooks and this fills itself in.', act: 'Connect QuickBooks', go: { tab: 'books' } };
  const lines = [['Sales', b.revenue], ['Labor', b.labor], ['Food and supplies', b.food], ['Rent', b.occupancy], ['Everything else', b.other]].map(([k, v], i) => [k, !v && now.hint?.unknown?.includes(['revenue', 'labor', 'food', 'occupancy'][i]) ? 'Not split out in your books' : v]).filter(([k, v]) => v || k === 'Sales');
  const base = { label: result < 0 ? `Planned loss for ${month}` : `Planned profit for ${month}`, figure: money(Math.abs(result)), lines, note: now.hint ? `From your ${now.hint.from} books${now.hint.edited ? ', with your changes' : ''}` : d.confirmed ? 'Saved and reviewed' : 'Saved as a draft' };
  const cash = low ? `At this pace, cash drops below a ${money(d.reserve)} reserve in week ${low.week} of 13.` : '';
  if (now.hint) return { ...base, tag: 'Suggestion, not saved', [low ? 'need' : 'calm']: cash || 'Cash stays above the reserve for all 13 weeks.', act: 'Check it and save', go: { scroll: '#plan-form' } };
  return { ...base, ...(low ? { need: cash } : d.confirmed ? { calm: 'Cash stays above your reserve for all 13 weeks.' } : { need: 'Nobody has marked the assumptions reviewed yet.' }), act: low ? 'See the weeks' : d.confirmed ? 'Update the budget' : 'Review it', go: { scroll: low ? '#plan-outlook' : '#plan-form' } };
}
/** now is what the Payroll page worked out for the newest finished week. It uses the Sunday plan's own figures. */
function payrollCard(now, run = null) {
  const plan = { act: 'Plan next week', go: { attr: 'data-la-open' } }, one = (v) => String(Math.round(v * 10) / 10);
  if (now.connect) return { label: 'Labor and payroll', figure: 'Not connected', words: true, need: 'Connect payroll to see each week’s labor next to its sales. Fran reads payroll. It never runs or changes it.', act: 'Connect payroll', go: { attr: 'data-payroll-connect' } };
  if (now.loading) return { label: 'Labor last week', figure: 'Reading it now', words: true, calm: 'Sales, hours and payroll are loading.', ...plan };
  const label = now.why || now.older ? 'Labor, newest complete week' : 'Labor last week', late = now.late ? `${many(now.late, 'timesheet entry isn’t', 'timesheet entries aren’t')} approved yet, so hours can still change.` : '', open = now.unpublished ? 'Next week has no published shifts yet.' : '';
  // No sales to compare with yet, but a report is on file: show what that pay run cost.
  if (now.percent === null && run) return { label: `Labor cost, pay run of ${nice(run.date)}`, figure: money(run.cost), note: 'Wages, employer taxes and benefits, from the report you added.', calm: 'It shows as a share of sales once your sales are in too.', act: 'See my pay runs', go: { click: '#payroll-tabs [data-workspace="runs"]' } };
  if (now.percent === null) return { label, figure: 'Not ready yet', words: true, need: now.why || 'This week is waiting for its sales and hours.', ...plan };
  const note = `${now.period}: ${money(now.sales)} in sales, ${Math.round(now.hours).toLocaleString('en-US')} hours worked`, over = now.goal === null ? 0 : now.percent - now.goal, hours = over > 0.05 && now.rate > 0 ? Math.round((over / 100) * now.sales / now.rate) : 0;
  const at = now.goal !== null && Math.abs(over) <= 0.05 ? 'right at' : 'within', goal = now.goal === null ? 'This store has no labor goal yet, so there is nothing to compare it with.' : over > 0.05 ? `That’s ${one(over)} points over the ${one(now.goal)}% goal${hours ? `, or about ${many(hours, 'crew hour')}` : ''}.` : '', more = now.why || open || late;
  return { label, figure: one(now.percent) + '%', note, ...(goal || more ? { need: [goal || `That’s ${at} the ${one(now.goal)}% goal.`, more].filter(Boolean).join(' ') } : { calm: `That’s ${at} the ${one(now.goal)}% goal.` }), ...plan };
}
/** Insurance opens on the next policy to end. A policy that has ended counts only when nothing newer of the same kind is on file. */
function insuranceCard(state, today, typed = []) {
  const all = [...(state.records || []).filter((r) => r.kind === 'document' && r.data.document_type === 'insurance_policy').map((r) => r.data), ...typed], ask = (act, note) => ({ act, go: { attr: `data-wallet-service="insurance" data-note="${E(note)}"` } });
  if (!all.length) return { label: 'Policies', figure: 'None on file', words: true, need: state.wallet?.access_role ? 'Send the policies this store has. Their limits and end dates show here once they are saved.' : 'Upload the policies this store has, or type their end dates. They show here once they are saved.', ...(!state.wallet?.access_role && typeof window !== 'undefined' && window.FRAN_JOURNEY ? { act: 'Add a policy', go: { attr: 'data-guide-do="insurance-file"' } } : ask('Send my policies', 'I would like to add my current insurance policies to my Wallet. Please tell me the best way to send them.')) };
  const name = (p) => p.coverage_type || 'Policy', end = (p) => String(p.expiration).slice(0, 10), has = all.filter((p) => isDay(p.expiration)).sort((a, b) => end(a).localeCompare(end(b))), live = has.filter((p) => end(p) >= today), over = has.filter((p) => end(p) < today && !live.some((q) => name(q) === name(p))), undated = all.length - has.length;
  const p = over.at(-1) || live[0], lines = [...live, ...over].map((q) => [name(q), `${end(q) < today ? 'Ended' : 'Ends'} ${nice(q.expiration)}`]), from = (q) => [name(q), q.carrier].filter(Boolean).join(', ');
  if (!p) return { label: 'Next renewal', figure: 'No dates on file', words: true, note: `${many(all.length, 'policy', 'policies')} on file`, need: 'None of the saved policies has an end date, so nothing can warn you before one runs out.', ...ask('Ask for the dates', 'Please send me the start and end dates for each policy this store has.') };
  if (over.length) return { label: over.length === 1 ? 'Policy past its end date' : `${over.length} policies past their end date`, figure: nice(p.expiration), words: true, note: from(p), lines, need: 'If it was renewed, save the new policy and this clears. If it wasn’t, call the broker today.', ...ask('Ask about this policy', `Our ${name(p)} policy shows an end date of ${nice(p.expiration)}. Was it renewed? If so, please send the new policy. If not, please tell me today what we need to do.`) };
  const n = gap(today, p.expiration), rest = undated ? ` ${many(undated, 'other policy has', 'other policies have')} no end date on file.` : '';
  return { label: 'Next renewal', figure: nice(p.expiration), words: true, note: `${from(p)}, ${n === 0 ? 'today' : `in ${many(n, 'day')}`}`, lines, ...(n <= 60 ? { need: 'It’s close enough to ask for the renewal now.' + rest, ...ask('Ask for the renewal', `Please start the renewal for our ${name(p)} policy. It ends ${nice(p.expiration)}. What do you need from us, and when will the terms be ready?`) } : { calm: 'Nothing renews in the next 60 days.' + rest, ...ask('Request a certificate', 'I need a certificate of insurance. Please help me confirm the holder, address and requirements.') }) };
}
function cardHtml(c) {
  const g = c.go;
  return `<p class="fsf-label">${E(c.label)}${c.tag ? ` <span>${E(c.tag)}</span>` : ''}</p><p class="fsf-figure${c.words ? ' words' : ''}">${E(c.figure)}</p>${c.note ? `<p class="fsf-note">${E(c.note)}</p>` : ''}<p class="${c.need ? 'fsf-need' : c.wait ? 'fsf-calm fsf-wait' : 'fsf-calm'}"${c.wait ? ' role="status"' : ''}>${E(c.need || c.wait || c.calm)}</p><button type="button" class="fsf-go" ${g.attr || `data-fsf-${g.tab ? 'tab' : g.click ? 'click' : 'scroll'}="${E(g.tab || g.click || g.scroll)}"`}>${E(c.act)}</button>${c.lines ? `<dl>${c.lines.map(([k, v]) => `<div><dt>${E(k)}</dt><dd>${typeof v === 'string' ? E(v) : money(v)}</dd></div>`).join('')}</dl>` : ''}`;
}
if (typeof module !== 'undefined') module.exports = { bankingCard, debtCard, companyCard, planCard, payrollCard, insuranceCard, cardHtml };
if (typeof document === 'undefined') return;

const $ = (id) => document.getElementById(id), PAGES = ['banking', 'plan', 'debt', 'company', 'entity', 'payroll', 'insurance'];
let state = null, life = null, waiting = false, ledger = null;
const today = () => new Date().toLocaleDateString('en-CA');
/** The card goes right under the tabs. Returns the element it follows, or nothing when this view isn't the page's first one. */
const SPOT = {
  insurance: () => document.querySelector('#wallet-insurance>.wallet-heading'),
  banking: () => ($('page-banking')?.dataset.finView === 'home' ? document.querySelector('#wallet-finance-intro>.sx-tabs') : null),
  plan: () => ($('plan-form') ? document.querySelector('#page-plan>.sx-fin-frame>.sx-tabs') : null),
  debt: () => document.querySelector('#page-debt>.sx-fin-frame>.sx-tabs'),
  company: () => (document.querySelector('#page-company>.sx-company') ? document.querySelector('#page-company>.sx-tabs') : null),
  payroll: () => (document.querySelector('#wallet-payroll[data-view=week],#page-payroll .payroll-connect-preview') ? document.querySelector('#payroll-tabs') : null),
  entity: () => { const on = document.querySelector('#fw-entity>[data-workspace-panel=overview]');return on && !on.hidden && !$('page-entity').classList.contains('finc-focus') ? document.querySelector('#compliance-tabs') : null; },
};
/** Policies the owner typed in during setup. Each is kept as its renewal deadline. */
const typed = () => (life?.records || []).filter((r) => r.kind === 'compliance' && r.data?.status !== 'completed').map((r) => [/^Renew insurance: (.+) with (.+)$/.exec(r.data.title || ''), r.data.due]).filter(([m]) => m).map(([m, due]) => ({ coverage_type: m[1], carrier: m[2], expiration: due }));
/** The newest pay run added by hand or from a report. Nothing once live labor weeks are in. */
const lastRun = () => { const r = state.laborStatus === 'ready' ? null : (state.records || []).filter((q) => q.kind === 'payroll' && isDay(q.data?.date) && Number(q.data.gross) > 0).map((q) => q.data).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];return r ? { date: r.date, cost: Number(r.gross) + Number(r.taxes || 0) + Number(r.benefits || 0) } : null; };
function cardFor(route) {
  const M = window.FranWalletModel, day = today();if (!M) return null;
  if (route === 'banking') {
    let short = null;try { short = window.FranHome?.core.oneShort(M, state, day)[0]; } catch { /* no payroll on file */ }
    // Payroll arrives after the store opens, and this month's payments after that. Until each is in, the card says it is still checking.
    const mine = ledger?.wallet === state.wallet.id ? ledger : null, asked = document.querySelector('#wallet-finance-intro [aria-label="Recent transactions"] .sx-panel-empty')?.textContent.startsWith('Loading');
    const pay = state.laborStatus === 'loading' ? 'wait' : state.laborStatus === 'failed' ? 'failed' : 'ok', led = mine?.data ? 'ok' : mine ? 'failed' : asked ? 'wait' : 'ok';
    return bankingCard(state, M, day, { short, pay, ledger: led, review: mine?.data ? M.toReview(mine.data) : parseInt(document.querySelector('#wallet-finance-intro .sx-count.warn')?.textContent, 10) || 0 });
  }
  if (route === 'debt') return debtCard(state, day);
  if (route === 'insurance') return insuranceCard(state, day, typed());
  if (route === 'company' || route === 'entity') return life && window.FranRenewals ? companyCard(state, window.FranRenewals(), (life.records || []).some((r) => r.kind === 'entity')) : null;
  if (route === 'payroll' && document.querySelector('#page-payroll .payroll-connect-preview')) return payrollCard({ connect: true });
  if (route === 'payroll') { const labor = window.FranLaborNow;return labor && labor.wallet === state.wallet.id ? payrollCard(labor, lastRun()) : null; }
  const now = window.FranPlanNow;return now && now.wallet === state.wallet.id ? planCard(now) : null;
}
function foot(route) {
  const page = $('page-' + route), bits = [...page.querySelectorAll('.main-hdr>.eco-support,.main-hdr>.hub-setup-chip,.main-hdr>.fran-page-guide,.main-hdr>.setup-entry')];
  if (route === 'company') bits.unshift(...page.querySelectorAll('.main-hdr>.wallet-button:not(.setup-entry)'));
  if (route === 'entity') bits.unshift(...page.querySelectorAll('#wallet-compliance>.wallet-heading>.wallet-button,#wallet-compliance>.wallet-fran-context,.main-hdr>.context-ai'));
  if (route === 'insurance') bits.unshift(...page.querySelectorAll('#wallet-insurance>.wallet-heading>:is(button,.fran-page-guide),#wallet-insurance>.wallet-fran-context,#wallet-insurance .hub-setup-chip,#wallet-insurance .eco-support,.main-hdr>.context-ai'));
  // Payroll's other ways on, and where its numbers come from, sit at the foot too. The card holds its one button.
  if (route === 'payroll') {
    const plan = page.querySelector('.main-hdr>[data-la-open]');
    if (page.querySelector('.payroll-connect-preview')) { if (plan) bits.push(plan); } else if (page.querySelector('.fsf-card [data-la-open]')) plan?.remove();
    // fran-labor-agent.js puts the button back unless the card or the foot holds it, so a card without it sends it to the foot.
    else if (plan && page.querySelector('.fsf-card')) bits.push(plan);
    bits.push(...page.querySelectorAll('.main-hdr>button:not([data-la-open]):not(.eco-support):not(.hub-setup-chip):not(.setup-entry),#wallet-payroll>.wallet-heading>:is(button,.fran-page-guide)'));
  }
  let f = page.querySelector(':scope>.fsf-foot');
  if (!f && !bits.length) return;
  if (!f) { f = document.createElement('section');f.className = 'fsf-foot';f.setAttribute('aria-label', 'Help and setup');f.innerHTML = '<h2>Help and setup</h2><div></div>'; }
  const from = route === 'payroll' && page.querySelector('#wallet-payroll .wallet-sources');if (from) { f.querySelector('.wallet-sources')?.remove();f.append(from); }
  // These pages redraw their own buttons, so a new one replaces the copy already at the foot.
  for (const b of bits) for (const o of f.children[1].children) if (o.textContent === b.textContent) { o.remove();break; }
  f.children[1].append(...bits);if (page.lastElementChild !== f) page.append(f);
}
function paint() {
  waiting = false;
  for (const route of PAGES) {
    const page = $('page-' + route);if (!page) continue;
    const mine = state?.wallet && !state.wallet.access_role && !['management', 'holding'].includes(state.wallet.wallet_type), after = mine && SPOT[route](), c = after && cardFor(route), had = page.querySelector('.fsf-card');
    page.classList.toggle('fsf-on', !!c);
    if (!c) { had?.remove(); } else {
      const html = cardHtml(c);let box = had;
      if (!box) { box = document.createElement('section');box.className = 'fsf-card';box.setAttribute('aria-label', c.label); }
      if (box.dataset.html !== html) { box.dataset.html = html;box.innerHTML = html;box.setAttribute('aria-label', c.label); }
      if (after.nextElementSibling !== box) after.after(box);
    }
    if (mine) foot(route);
  }
}
const queue = () => { if (!waiting) { waiting = true;queueMicrotask(paint); } };
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.fsf-go');if (!b) return;const d = b.dataset;
  if (d.fsfTab) return window.switchTab(d.fsfTab);
  if (d.fsfClick) return document.querySelector(d.fsfClick)?.click();
  const to = d.fsfScroll && document.querySelector(d.fsfScroll);if (!to) return;
  to.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });to.tabIndex = -1;to.focus({ preventScroll: true });
});
for (const route of PAGES) { const page = $('page-' + route);if (page) new MutationObserver(queue).observe(page, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-fin-view'] }); }
window.addEventListener('fran:location', (e) => { if (state?.wallet?.id !== e.detail?.wallet?.id) life = null;state = e.detail;queue(); });
window.addEventListener('fran:readiness', (e) => { if (e.detail.location?.wallet?.id === state?.wallet?.id) { life = e.detail.life;queue(); } });
window.addEventListener('fran:plan-now', queue);
window.addEventListener('fran:labor-now', queue);
window.addEventListener('fran:store-labor', queue);
window.addEventListener('fran:ledger', (e) => { ledger = e.detail;queue(); });
})();
