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
  return { ask: [...first.values()].filter((l) => !answered.has(l.bill_key)), saved: saved.filter((b) => b.status !== 'stopped').map((b) => ({ ...b, next: first.get(b.bill_key) || null })), stopped: saved.filter((b) => b.status === 'stopped') };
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
const title = (b) => E(b.item.replace(/^Utility: (.)/, (_, c) => c.toUpperCase())) + (b.payee || b.vendor ? ' <span>' + E(b.payee || b.vendor) + '</span>' : '');
const amount = (b) => b.amount_basis === 'fixed' ? usd(b.amount) : (b.next || b).last_amount ? usd((b.next || b).last_amount) + ' <small>last paid</small>' : '<small>Amount not known</small>';
function form(b) {
  const pick = (name, list, value, blank) => '<select name="' + name + '">' + (blank ? '<option value="">' + blank + '</option>' : '') + Object.entries(list).map(([k, v]) => '<option value="' + k + '"' + (k === value ? ' selected' : '') + '>' + v + '</option>').join('') + '</select>';
  const auto = b.autopay === true ? 'yes' : b.autopay === false ? 'no' : '';
  return '<form class="fbl-form"><label>Company<input name="vendor" maxlength="80" value="' + E(b.vendor || b.payee || '') + '"></label><label>How often' + pick('repeats', REPEATS, b.repeats, 'Choose') + '</label><label>Next due date<input type="date" name="next_due" required value="' + E(b.next_due || b.due_date || b.date || '') + '"></label>'
    + '<label>Amount, if it is always the same<input name="amount" inputmode="decimal" placeholder="Leave blank to use the last payment" value="' + (b.amount_basis === 'fixed' ? E(b.amount) : '') + '"></label><label>Paid from' + pick('paid_by', PAID, b.paid_by || (b.cash_out === false ? 'card' : 'bank')) + '</label><label>Autopay' + pick('autopay', { yes: 'Yes', no: 'No' }, auto, 'Not sure') + '</label>'
    + '<p class="fbl-problem" role="alert"></p><div class="fbl-acts"><button type="submit" class="fbl-btn fbl-main">Save</button><button type="button" class="fbl-btn" data-act="cancel">Cancel</button></div></form>';
}
const item = (b, note, acts) => '<li data-bill="' + E(b.bill_key) + '"><div class="fbl-row"><div class="fbl-what"><b>' + title(b) + '</b><p>' + note + '</p></div><div class="fbl-amt">' + amount(b) + '</div><div class="fbl-acts">' + acts + '</div></div></li>';
const btn = (act, label, main) => '<button type="button" class="fbl-btn' + (main ? ' fbl-main' : '') + '" data-act="' + act + '">' + label + '</button>';
function html(s) {
  const ask = s.ask.map((b) => item(b, b.date ? 'Next due ' + E(day(b.due_date || b.date)) + (b.repeats ? ' · ' + REPEATS[b.repeats].toLowerCase() : '') + '<br><small>' + E(b.source) + '</small>' : 'No date yet. ' + E(b.reason || ''), (b.date && b.repeats ? btn('confirm', 'Looks right', true) : '') + btn('edit', b.date ? 'Correct it' : 'Add the date') + btn('stop', 'Not a bill')));
  const saved = s.saved.map((b) => item(b, (b.next?.date ? 'Next due ' + E(day(b.next.due_date || b.next.date)) : 'Nothing due soon') + ' · ' + REPEATS[b.repeats].toLowerCase() + (b.autopay ? ' · autopay' : ''), btn('edit', 'Edit') + btn('stop', 'Stop')));
  const stopped = s.stopped.map((b) => '<li data-bill="' + E(b.bill_key) + '"><div class="fbl-row"><div class="fbl-what"><b>' + title(b) + '</b></div><div class="fbl-acts">' + btn('edit', 'Put it back') + '</div></div></li>');
  const box = (h, sub, list) => list.length ? '<section><h3>' + h + ' <i>' + list.length + '</i></h3><p class="fbl-sub">' + sub + '</p><ul>' + list.join('') + '</ul></section>' : '';
  return '<header><h2>Bills</h2><p class="fbl-sub">Your answers replace the estimates on this store’s calendar. Payroll and the BILL card are read from your records, so they are not listed here.</p></header>'
    + (ask.length ? '' : s.saved.length ? '<p class="fbl-done">Every bill we found has your answer.</p>' : '<p class="fbl-done">No bills found yet. They appear once this store’s bank account has a few months of payments.</p>')
    + box('Check these', 'Worked out from your lease, bank and books.', ask) + box('Confirmed', 'Used for your calendar and cash check.', saved) + (stopped.length ? '<details><summary>Stopped (' + stopped.length + ')</summary><ul>' + stopped.join('') + '</ul></details>' : '');
}

// ---------- data ----------
const demoAnswer = () => {
  const ahead = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), l = (x) => ({ payee: null, cash_out: true, label: 'Estimate', repeats: 'monthly', source: 'Bank payments through yesterday', ...x });
  return { lines: [l({ item: 'Rent', bill_key: 'rent', date: ahead(7), last_amount: 5200, source: 'Lease, section 3.1' }), l({ item: 'Utility: electric', payee: 'Sample Power Co', bill_key: 'utility: electric|sample power co', date: ahead(4), last_amount: 1180.42 }), l({ item: 'Utility: internet', payee: 'Sample Fiber', bill_key: 'utility: internet', date: ahead(12), last_amount: 189.99, cash_out: false, source: 'QuickBooks through last week' }),
    l({ item: 'Sales tax', bill_key: 'sales tax', date: null, repeats: null, last_amount: null, reason: 'No payment was recognized in the last 6 months. Confirm whether one is due' }), l({ item: 'Insurance', bill_key: 'insurance', date: ahead(9), last_amount: 640, label: 'Confirmed' })],
    saved_bills: [{ bill_key: 'insurance', item: 'Insurance', vendor: 'Sample Mutual', status: 'confirmed', repeats: 'monthly', next_due: ahead(9), amount: null, amount_basis: 'last_paid', paid_by: 'bank', autopay: true }] };
};
const demoWanted = () => new URLSearchParams(location.search).get('bills') === 'demo';
async function load(wallet) {
  const { data: { session } } = await sb.auth.getSession();if (!session) throw Error('Sign in again to see this store’s bills.');
  const r = await fetch(SUPABASE_URL + '/functions/v1/wallet-finance', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ action: 'get_coming_up', wallet_id: wallet, days: 62 }) });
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
  const demo = !!opts.demo || demoWanted(), view = {};let answer = null, ticket = 0;
  const show = () => { host.innerHTML = '<div class="fbl">' + html(sort(answer)) + '</div>'; };
  const fail = (message) => { host.innerHTML = '<div class="fbl"><p class="fbl-problem" role="alert">' + E(message) + '</p><button type="button" class="fbl-btn" data-act="retry">Try again</button></div>'; };
  view.refresh = async () => {
    const mine = ++ticket;if (!demo && !wallet) { host.innerHTML = '<div class="fbl"><h2>Bills</h2><p class="fbl-sub">Choose one store to check its bills.</p></div>';return; }
    if (!answer) host.innerHTML = '<div class="fbl"><p class="fbl-sub" role="status">Loading bills…</p></div>';
    try { const next = demo ? answer || demoAnswer() : await load(wallet);if (mine !== ticket) return;answer = next;show(); } catch (e) { if (mine === ticket) fail(e.message); }
  };
  const decide = async (b, status, values) => {
    const r = row(wallet || 'demo', b, status, values);
    if (demo) { answer.saved_bills = [...answer.saved_bills.filter((x) => x.bill_key !== r.bill_key), r];answer.lines = answer.lines.map((l) => l.bill_key === r.bill_key ? { ...l, date: r.next_due || l.date, due_date: undefined } : l);return show(); }
    await save(r);await view.refresh();
  };
  const find = (key) => { const s = sort(answer), b = [...s.saved, ...s.stopped, ...s.ask].find((x) => x.bill_key === key);return b?.next ? { ...b, cash_out: b.next.cash_out, payee: b.vendor || b.next.payee } : b; };
  host.onclick = async (e) => {
    const b = e.target.closest('[data-act]');if (!b) return;const act = b.dataset.act, li = b.closest('[data-bill]');
    if (act === 'retry') { answer = null;return view.refresh(); }
    if (act === 'cancel') return show();
    const bill = find(li.dataset.bill);
    if (act === 'edit') { show();const open = [...host.querySelectorAll('[data-bill]')].find((x) => x.dataset.bill === bill.bill_key);open.closest('details')?.setAttribute('open', '');open.insertAdjacentHTML('beforeend', form(bill));open.querySelector('[name=vendor]').focus();return; }
    b.disabled = true;
    try { await decide(bill, act === 'stop' ? 'stopped' : 'confirmed'); } catch (err) { b.disabled = false;let p = li.querySelector('.fbl-problem');if (!p) { p = document.createElement('p');p.className = 'fbl-problem';p.setAttribute('role', 'alert');li.append(p); }p.textContent = err.message; }
  };
  host.onsubmit = async (e) => {
    e.preventDefault();const f = e.target, go = f.querySelector('[type=submit]');go.disabled = true;
    try { await decide(find(f.closest('[data-bill]').dataset.bill), 'corrected', Object.fromEntries(new FormData(f))); } catch (err) { go.disabled = false;f.querySelector('.fbl-problem').textContent = err.message; }
  };
  view.refresh();return view;
}

// ---------- wallet.html: a section at the end of Finance ----------
const activeKey = () => { try { return typeof WALLET_ID !== 'undefined' && WALLET_ID !== 'all' ? WALLET_ID : null; } catch { return null; } };
function autoMount() {
  const page = document.getElementById('page-banking');if (!page) return;
  let host = document.getElementById('fw-bills');if (!host) { host = document.createElement('div');host.id = 'fw-bills';page.append(host); }
  mount(host, activeKey());
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-page="banking"],[data-goto="banking"],[data-route="banking"]')) autoMount(); });
window.addEventListener('fran:location', () => { if (document.getElementById('page-banking')?.classList.contains('active')) autoMount(); });
window.FranBills = { mount, core: { sort, row, html } };
})();
