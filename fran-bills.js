/* FranWallet Bills: the calendar suggests each store's bills, and the owner confirms, corrects or stops them.
   Reads the calendar (`wallet-finance`, get_coming_up). Writes only the owner's answer, to wallet_bills, under the owner, by the owner or a co-admin.
   Demo: wallet.html?bills=demo shows made-up bills and never calls the network.
   API: FranBills.mount(container, walletId, {demo}) */
(() => {
'use strict';
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const REPEATS = { weekly: 'Every week', every_2_weeks: 'Every 2 weeks', monthly: 'Every month', every_2_months: 'Every 2 months', quarterly: 'Every 3 months', yearly: 'Every year', once: 'One time' };
const PAID = { bank: 'Bank account', card: 'Card', wire: 'Wire', check: 'Check', unknown: 'Not sure' };
const day = (d, o = { month: 'short', day: 'numeric' }) => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...o }) : '';
const usd = (n) => Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
const NUMBER = /\d([ -]?\d){6}/;

// ---------- what to show, what to save ----------
function sort(answer) {
  const first = new Map();for (const l of answer.lines || []) if (l.bill_key && !first.has(l.bill_key)) first.set(l.bill_key, l);
  const saved = answer.saved_bills || [], answered = new Set(saved.map((b) => b.bill_key));
  // Two payments on different schedules can share one name (a weekly and a monthly royalty). One answer would overwrite the other, so neither is asked about.
  const mixed = new Set((answer.lines || []).filter((l) => l.bill_key && !answered.has(l.bill_key) && first.get(l.bill_key).repeats !== l.repeats).map((l) => l.bill_key));
  // A company wallet lists several stores. An answer belongs to one store, so nothing is asked or changed there.
  const several = new Set((answer.lines || []).map((l) => l.store).filter(Boolean)).size > 1;if (several) return { several, mixed: new Set(), ask: [], saved: [], stopped: [] };
  return { mixed, ask: [...first.values()].filter((l) => !answered.has(l.bill_key) && !mixed.has(l.bill_key)), saved: saved.filter((b) => b.status !== 'stopped').map((b) => ({ ...b, next: first.get(b.bill_key) || null })), stopped: saved.filter((b) => b.status === 'stopped') };
}
// The next 14 days as three separate lists. Firm: the owner fixed the amount, or the forecast read both amount and date from a record (status confirmed). Guess: anything worked out from past payments.
// Unknown: no date or no amount. The firm total and the guess are never added together.
function soon(answer, today) {
  const end = new Date(Date.parse(today + 'T00:00:00Z') + 13 * 864e5).toISOString().slice(0, 10), fixed = (answer.saved_bills || []).filter((b) => b.status !== 'stopped' && b.amount_basis === 'fixed' && b.amount > 0);
  const firm = [], guess = [], varies = [], unknown = [];
  // A bill paid by card leaves the bank with the card payment, so only bank payments count here.
  for (const l of answer.lines || []) {
    if (!l.cash_out || (l.date && l.date > end)) continue;
    const own = l.label === 'Confirmed' && l.bill_key && fixed.find((b) => b.bill_key === l.bill_key && (!b.store || !l.store || b.store === l.store)), soFar = l.amount_status === 'so far' ? l.amount : null;
    if (!l.date) unknown.push(l);
    else if (own) firm.push({ ...l, payee: own.vendor || l.payee, value: Number(own.amount) });
    else if (l.status === 'confirmed' && Number(l.low ?? l.amount) > 0 && Number(l.low ?? l.amount) === Number(l.high ?? l.amount)) firm.push({ ...l, value: Number(l.low ?? l.amount), why: l.reason || l.source });
    else { const ranged = l.status === 'expected' && l.low != null && l.high != null, value = Math.max(Number(l.last_amount) || 0, Number(l.status === 'expected' ? l.amount : soFar) || 0);if (value) (l.varies && !ranged ? varies : guess).push({ ...l, value, low: l.low ?? soFar ?? null, high: l.high ?? null });else unknown.push({ ...l, reason: l.reason || 'No amount on record' }); }
  }
  const pack = (list) => ({ lines: list.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0), total: Math.round(list.reduce((n, l) => n + l.value * 100, 0)) / 100 });
  return { end, firm: pack(firm), guess: pack(guess), varies: pack(varies), unknown };
}
function row(wallet_id, bill, status, form) {
  const base = { wallet_id, bill_key: bill.bill_key, item: bill.item, vendor: null, status, repeats: null, next_due: null, amount: null, amount_basis: 'last_paid', paid_by: bill.paid_by || (bill.cash_out === false ? 'card' : 'bank'), autopay: bill.autopay ?? null, source: String(bill.source || '').slice(0, 200) || null };
  const name = bill.payee || bill.vendor || null;base.vendor = name && !NUMBER.test(name) ? name.slice(0, 80) : null;
  if (base.source && NUMBER.test(base.source)) base.source = null;
  if (status === 'stopped') return base;
  if (!form) return { ...base, repeats: bill.repeats, next_due: bill.due_date || bill.date };
  const vendor = String(form.vendor || '').trim(), typed = String(form.amount || '').replace(/[$,\s]/g, '');
  if (NUMBER.test(vendor)) throw Error('That looks like an account number. Enter the company name only.');
  if (!REPEATS[form.repeats]) throw Error('Choose how often this bill comes.');
  if (!/^\d{4}-\d\d-\d\d$/.test(form.next_due || '')) throw Error('Enter the next due date.');
  if (typed && !(/^\d+(\.\d{1,2})?$/.test(typed) && Number(typed) > 0)) throw Error('Enter the amount as a number, like 1200.50.');
  return { ...base, vendor: vendor.slice(0, 80) || null, repeats: form.repeats, next_due: form.next_due, amount: typed ? Number(typed) : null, amount_basis: typed ? 'fixed' : 'last_paid', paid_by: PAID[form.paid_by] ? form.paid_by : 'unknown', autopay: form.autopay === 'yes' ? true : form.autopay === 'no' ? false : null };
}

// ---------- page ----------
// Banks write payees in capitals. A name that has any small letter was typed by a person and is left alone.
const calm = (n) => /[a-z]/.test(n) ? n : n.replace(/[^\s]+/g, (w) => /[&\d]/.test(w) || /^(LLC|INC|LP|LLP|USA|US|ACH|DTE|APS|CDE|AT|TN|CA|AZ|MI)$/.test(w) || (w.length < 5 && !/[AEIOUY]/.test(w)) ? w : w.charAt(0) + w.slice(1).toLowerCase());
const PLAIN = /^(weekly|monthly|quarterly|yearly|recurring|regular|every .+) (payment|bill)$/i;
const label = (b) => { const who = b.payee || b.vendor || '', item = b.item === 'Payroll debit' ? 'Payroll' : b.item.replace(/^Utility: (.)/, (_, c) => c.toUpperCase());return who && PLAIN.test(item) ? [calm(who), ''] : [item, calm(who)]; };
const title = (b, store) => { const [name, who] = label(b);return E(name) + (who ? ' <span>' + E(who) + '</span>' : '') + (store && b.store ? ' <span>' + E(b.store) + '</span>' : ''); };
const amount = (b) => b.amount_basis === 'fixed' ? usd(b.amount) : (b.next || b).last_amount ? usd((b.next || b).last_amount) + ' <small>last paid</small>' : '<small>Amount not known</small>';
function form(b) {
  const pick = (name, label, list, value) => '<fieldset><legend>' + label + '</legend><div class="fbl-picks">' + Object.entries(list).map(([k, v]) => '<label><input type="radio" name="' + name + '" value="' + k + '"' + (k === value ? ' checked' : '') + '><span>' + v + '</span></label>').join('') + '</div></fieldset>';
  const auto = b.autopay === true ? 'yes' : b.autopay === false ? 'no' : '';
  return '<form class="fbl-form"><label>Company<input name="vendor" maxlength="80" value="' + E(b.vendor || b.payee || '') + '"></label><label>Next due date<input type="date" name="next_due" required value="' + E(b.next_due || b.due_date || b.date || '') + '"></label>'
    + '<label>Amount, if it is always the same<input name="amount" inputmode="decimal" placeholder="Leave blank to use the last payment" value="' + (b.amount_basis === 'fixed' ? E(b.amount) : '') + '"></label>' + pick('repeats', 'How often', REPEATS, b.repeats) + pick('paid_by', 'Paid from', PAID, b.paid_by || (b.cash_out === false ? 'card' : 'bank')) + pick('autopay', 'Autopay', { yes: 'Yes', no: 'No', '': 'Not sure' }, auto)
    + '<p class="fbl-problem" role="alert"></p><div class="fbl-acts"><button type="submit" class="fbl-btn fbl-main">Save</button><button type="button" class="fbl-btn" data-act="cancel">Cancel</button><button type="button" class="fbl-btn" data-act="stop">Not a bill</button></div></form>';
}
const btn = (act, label, main) => '<button type="button" class="fbl-btn' + (main ? ' fbl-main' : '') + '" data-act="' + act + '">' + label + '</button>';
const whole = (n) => Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const li = (key, name, note, right, below) => '<li' + (key ? ' data-bill="' + E(key) + '"' : '') + '><div class="fbl-row"><div class="fbl-what"><b>' + name + '</b><p>' + note + '</p></div><div class="fbl-amt">' + right + '</div></div>' + (below || '') + '</li>';
const due = (b) => E(day(b.due_date || b.date));
function html(s, next, ui = {}) {
  const byDate = (a, b) => (a.date || '9') < (b.date || '9') ? -1 : (a.date || '9') > (b.date || '9') ? 1 : 0;
  const ask = [...s.ask].sort(byDate), asks = new Map(ask.map((b) => [b.bill_key, b])), answers = new Map(s.saved.map((b) => [b.bill_key, b])), placed = new Set();
  // Only a bill Franwallet can't put a date on is worth a question, the biggest first and one at a time. A co-admin is asked nothing.
  const unsure = ui.helper ? null : ask.filter((b) => !(b.date && b.repeats) && !ui.skipped?.has(b.bill_key)).sort((a, b) => (Number(b.last_amount) || 0) - (Number(a.last_amount) || 0))[0];
  const name = (b) => label(b)[0];
  const under = (key) => {
    if (!key || placed.has(key)) return '';placed.add(key);const b = asks.get(key) || answers.get(key);
    if (!b) return s.mixed?.has(key) ? '<p class="fbl-note">Two payments share this name, so they can’t be changed here yet.</p>' : '';
    return (answers.has(key) && b.amount_basis !== 'fixed' ? '<p class="fbl-note">You checked this. The amount can change, so it stays an estimate.</p>' : '') + '<button type="button" class="fbl-change" data-act="edit" aria-label="Change ' + E(name(b)) + '">Change</button>';
  };
  const often = (l) => REPEATS[l.repeats] ? ' · ' + REPEATS[l.repeats].toLowerCase() : '';
  const when = (l) => (l.late ? 'Was due ' : '') + due(l) + (!l.late && l.due_date && l.due_date !== l.date ? ', pay by ' + E(day(l.date)) : '') + often(l) + (l.late ? ', not seen in the bank yet' : '');
  const key = (l) => l.bill_key && !placed.has(l.bill_key) && (asks.has(l.bill_key) || answers.has(l.bill_key)) ? l.bill_key : '';
  const line = (l, right, note) => li(key(l), title(l, s.several), note, right, under(l.bill_key));
  const range = (l) => l.low != null && l.high != null ? whole(l.low) + ' to ' + whole(l.high) : 'About ' + whole(l.value) + '<small>' + (l.low != null ? whole(l.low) + ' charged so far' : 'paid last time') + '</small>';
  const part = (cls, h, total, sub, list) => '<section class="' + cls + '"><h3>' + h + '</h3>' + (total ? '<p class="fbl-total">' + total + '</p>' : '') + '<p class="fbl-sub">' + sub + '</p>' + (list.length ? '<ul>' + list.join('') + '</ul>' : '') + '</section>';
  const known = next?.firm.lines.some((l) => l.status === 'confirmed'), ranged = next?.guess.lines.filter((l) => l.low != null && l.high != null) || [], bare = (next?.guess.lines.length || 0) - ranged.length, add = (k) => ranged.reduce((n, l) => n + Number(l[k]), 0);
  let top = '';
  if (next && (next.firm.lines.length || next.guess.lines.length || next.varies.lines.length || next.unknown.length)) top = '<section><h3 class="fbl-span">From the bank, through ' + E(day(next.end)) + '</h3><div class="fbl-two">'
    + part('fbl-firm', known ? 'Confirmed' : 'Amounts you confirmed', next.firm.lines.length ? usd(next.firm.total) : '', known ? 'Each amount and date comes from a record or from you. Nothing estimated is in this total.' : next.firm.lines.length ? 'You set these amounts. Nothing estimated is in this total.' : 'No amounts confirmed yet.', next.firm.lines.map((l) => line(l, usd(l.value), when(l) + (l.why ? '<br><small>' + E(l.why) + '</small>' : ''))))
    + (next.guess.lines.length ? part('fbl-guess', 'Estimates', ranged.length ? whole(add('low')) + ' to ' + whole(add('high')) + (bare ? ', plus ' + bare + (bare === 1 ? ' bill' : ' bills') + ' with no range' : '') : 'About ' + whole(next.guess.total), 'Worked out from past payments. The real amounts can be higher or lower. This is not added to your confirmed total.', next.guess.lines.map((l) => line(l, range(l), when(l) + (key(l) && l.source ? '<br><small>' + E(l.source) + '</small>' : '')))) : '') + '</div>'
    + (next.varies.lines.length ? part('fbl-unknown', 'Amounts that vary a lot', '', 'Last payments add up to ' + whole(next.varies.total) + '. This is not in either total above.', next.varies.lines.map((l) => line(l, whole(l.value) + '<small>paid last time</small>', when(l) + '<br>This one varies a lot. Check the invoice.'))) : '')
    + (next.unknown.length ? part('fbl-unknown', 'Not in either total', '', 'We have no date or no amount for these yet.', next.unknown.map((l) => line(l, l.last_amount ? whole(l.last_amount) + '<small>paid last time</small>' : '', (l.date ? when(l) + '. ' : '') + E(l.reason || 'No date on record')))) : '') + '</section>';
  const rest = [...ask, ...s.saved].filter((b) => !placed.has(b.bill_key)).map((b) => { const l = b.next || b, card = l.cash_out === false || b.paid_by === 'card';return li(b.bill_key, title(b), (l.date ? due(l) : asks.has(b.bill_key) ? 'No date yet. ' + E(b.reason || '') : 'Nothing due soon') + often(b) + (card ? ' · paid by card' : ''), amount(b), under(b.bill_key)); });
  const gone = s.stopped.map((b) => li(b.bill_key, title(b), '', '', '<div class="fbl-acts">' + btn('edit', 'Put it back') + '</div>'));
  const question = unsure ? '<div class="fbl-ask" role="group" aria-label="One question" data-bill="' + E(unsure.bill_key) + '"><p>Is ' + E(name(unsure)) + (unsure.last_amount ? ' still' : '') + ' a bill for this store?</p><p class="fbl-note">' + (unsure.last_amount ? 'Last paid ' + usd(unsure.last_amount) + (unsure.last_date ? ' on ' + E(day(unsure.last_date)) : '') + '. We can’t tell when the next one is due.' : 'We found no regular payment for it.') + '</p><div class="fbl-acts">' + btn('edit', 'Yes, add the date', true) + btn('stop', 'No') + btn('later', 'Ask me later') + '</div></div>' : '';
  return '<header><h2>Bills</h2><p class="fbl-sub">' + (s.several ? 'What these stores have coming up in the next two weeks. Open one store to see its later bills or change one.' : 'What this store has coming up. If one looks wrong, press Change.') + '</p></header>'
    + question + (ask.length || s.saved.length || s.mixed?.size || s.several ? '' : '<p class="fbl-done" role="status">No bills found yet. They appear once this store’s bank account has a few months of payments.</p>')
    + top + (rest.length ? part('fbl-rest', 'Paid by card or due later', '', 'Not in the totals above. Card bills leave the bank with the card payment.', rest) : '') + (gone.length ? part('fbl-gone', 'Stopped', '', 'Left off your calendar.', gone) : '');
}

// ---------- data ----------
const demoAnswer = () => {
  const ahead = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), l = (x) => ({ payee: null, cash_out: true, label: 'Estimate', repeats: 'monthly', source: 'Bank payments through yesterday', ...x });
  return { lines: [l({ item: 'Rent', bill_key: 'rent', date: ahead(7), last_amount: 5200, source: 'Lease, section 3.1' }), l({ item: 'Utility: electric', payee: 'Sample Power Co', bill_key: 'utility: electric|sample power co', date: ahead(4), last_amount: 1180.42 }), l({ item: 'Utility: internet', payee: 'Sample Fiber', bill_key: 'utility: internet', date: ahead(12), last_amount: 189.99, cash_out: false, source: 'QuickBooks through last week' }),
    l({ item: 'Sales tax', bill_key: 'sales tax', date: null, repeats: null, last_amount: null, reason: 'No payment was recognized in the last 6 months. Confirm whether one is due' }), l({ item: 'Insurance', bill_key: 'insurance', date: ahead(9), last_amount: 640, label: 'Confirmed' }),
    l({ item: 'Payroll debit', date: ahead(5), last_amount: 2960, amount: 3010.25, status: 'confirmed', reason: 'Gusto has run this payroll', repeats: undefined }), l({ item: 'Food supplies', payee: 'Sample Foods', bill_key: 'food|sample foods', date: ahead(6), last_amount: 1500, repeats: 'weekly', status: 'expected', low: 900, high: 2100 }), l({ item: 'BILL card autopay', date: ahead(3), last_amount: 540, amount: 212, amount_status: 'so far', repeats: undefined }), l({ item: 'Lender payment', payee: 'Sample Equipment', bill_key: 'lender|sample equipment', date: ahead(8), last_amount: 1410, label: 'Confirmed' })],
    saved_bills: [{ bill_key: 'insurance', item: 'Insurance', vendor: 'Sample Mutual', status: 'confirmed', repeats: 'monthly', next_due: ahead(9), amount: null, amount_basis: 'last_paid', paid_by: 'bank', autopay: true }, { bill_key: 'lender|sample equipment', item: 'Lender payment', vendor: 'Sample Equipment', status: 'corrected', repeats: 'monthly', next_due: ahead(8), amount: 1410, amount_basis: 'fixed', paid_by: 'bank', autopay: true }] };
};
const demoWanted = () => new URLSearchParams(location.search).get('bills') === 'demo';
async function load(wallet) {
  const { data: { session } } = await sb.auth.getSession();if (!session) throw Error('Sign in again to see this store’s bills.');
  const r = await fetch(SUPABASE_URL + '/functions/v1/wallet-finance', { method: 'POST', signal: AbortSignal.timeout(6e4), headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ action: 'get_coming_up', wallet_id: wallet, days: 62 }) }).catch((e) => { throw Error(e?.name === 'TimeoutError' ? 'The bills took too long to load. Try again.' : 'The bills could not be loaded. Try again.'); });
  const answer = await r.json().catch(() => null);
  if (r.status === 403) throw Error('Only the store owner or a co-admin can see bills.');
  if (!r.ok || !answer?.lines) throw Error('The bills could not be loaded. Try again.');
  // Without the saved answers, a tap could overwrite one the owner already gave.
  if (answer.unavailable?.some((u) => /saved bills|Everything/.test(u.part))) throw Error('Your saved answers could not be loaded. Try again.');
  return answer;
}
async function save(r) {
  // A co-admin's answer is saved under the wallet's owner; the database checks that they may.
  const w = WALLETS.find((x) => x.id === r.wallet_id);if (w?.co_admin) r = { ...r, member_id: w.member_id };
  const { error } = await sb.from('wallet_bills').upsert(r, { onConflict: 'wallet_id,bill_key' });if (error) throw Error('That did not save. Try again.'); }

function mount(host, wallet, opts = {}) {
  if (!host) return null;
  const demo = !!opts.demo || demoWanted(), view = {};// A co-admin is never given checking to do; the owner is.
  const helper = () => !demo && typeof WALLETS !== 'undefined' && !!WALLETS.find((w) => w.id === wallet)?.co_admin;let answer = null, ticket = 0, reading = 0;const skipped = new Set();
  // Only the store now open may draw here; a slow answer for the one just left is dropped.
  host.fblView = view;const open = () => host.fblView === view;
  const show = () => { if (open()) host.innerHTML = '<div class="fbl">' + html(sort(answer), soon(answer, new Date().toLocaleDateString('en-CA')), { skipped, helper: helper() }) + '</div>'; };
  const fail = (message) => { if (open()) host.innerHTML = '<div class="fbl"><p class="fbl-problem" role="alert">' + E(message) + '</p><button type="button" class="fbl-btn" data-act="retry">Try again</button></div>'; };
  view.refresh = async (quiet) => {
    // Already reading this store: that answer is on its way, so a second read would only make the person wait longer.
    if (!open() || (quiet && reading)) return;
    const mine = ++ticket;if (!demo && !wallet) { host.innerHTML = '<div class="fbl"><h2>Bills</h2><p class="fbl-sub">Choose one store to check its bills.</p></div>';return; }
    if (!answer) host.innerHTML = '<div class="fbl"><p class="fbl-sub" role="status">Loading bills…</p></div>';
    reading++;
    try { const next = demo ? answer || demoAnswer() : await load(wallet);if (mine !== ticket || (quiet && host.querySelector('form'))) return;answer = next;show(); } catch (e) { if (mine === ticket && !(quiet && answer)) fail(e.message); } finally { reading--; }
  };
  const decide = async (b, status, values) => {
    const r = row(wallet || 'demo', b, status, values);
    if (demo) { answer.saved_bills = [...answer.saved_bills.filter((x) => x.bill_key !== r.bill_key), r];answer.lines = answer.lines.map((l) => l.bill_key === r.bill_key ? { ...l, date: r.next_due || l.date, due_date: undefined, label: r.status === 'stopped' ? l.label : 'Confirmed' } : l);return show(); }
    await save(r);await view.refresh();
  };
  const find = (key) => { const s = sort(answer), b = [...s.saved, ...s.stopped, ...s.ask].find((x) => x.bill_key === key);return b?.next ? { ...b, cash_out: b.next.cash_out, payee: b.vendor || b.next.payee } : b; };
  host.onclick = async (e) => {
    const b = e.target.closest('[data-act]');if (!b) return;const act = b.dataset.act, li = b.closest('[data-bill]');
    if (act === 'retry') { answer = null;return view.refresh(); }
    if (act === 'cancel') return show();
    const bill = find(li.dataset.bill);
    if (act === 'later') { skipped.add(bill.bill_key);return show(); }
    if (act === 'edit') { const asked = li.classList.contains('fbl-ask');show();const open = [...host.querySelectorAll('[data-bill]')].find((x) => x.dataset.bill === bill.bill_key && x.classList.contains('fbl-ask') === asked);open.querySelector('.fbl-acts')?.remove();open.insertAdjacentHTML('beforeend', form(bill));open.querySelector('[name=vendor]').focus();return; }
    b.disabled = true;
    try { await decide(bill, 'stopped'); } catch (err) { b.disabled = false;let p = li.querySelector('.fbl-problem');if (!p) { p = document.createElement('p');p.className = 'fbl-problem';p.setAttribute('role', 'alert');li.append(p); }p.textContent = err.message; }
  };
  host.onsubmit = async (e) => {
    e.preventDefault();const f = e.target, go = f.querySelector('[type=submit]');go.disabled = true;
    try { await decide(find(f.closest('[data-bill]').dataset.bill), 'corrected', Object.fromEntries(new FormData(f))); } catch (err) { go.disabled = false;f.querySelector('.fbl-problem').textContent = err.message; }
  };
  view.refresh();return view;
}

// ---------- wallet.html: the Bills tab in Finance ----------
const activeKey = () => { try { return typeof WALLET_ID !== 'undefined' && WALLET_ID !== 'all' ? WALLET_ID : null; } catch { return null; } };
let shown = null;
function autoMount() {
  const page = document.getElementById('page-banking');if (!page) return;
  let host = document.getElementById('fw-bills');if (!host) { host = document.createElement('div');host.id = 'fw-bills';page.append(host); }
  // The same store again: never wipe a form someone is filling in.
  const key = activeKey();if (shown && shown.host === host && shown.key === key) { if (!host.querySelector('form')) shown.view.refresh(true);return; }
  shown = { host, key, view: mount(host, key) };
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-page="banking"],[data-goto="banking"],[data-route="banking"],[data-fin-view="bills"]')) setTimeout(autoMount); });
window.addEventListener('fran:location', () => { if (document.getElementById('page-banking')?.classList.contains('active')) autoMount(); });
window.FranBills = { mount, open: autoMount, core: { sort, soon, row, html } };
})();
