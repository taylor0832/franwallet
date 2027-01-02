/* Month end: for each store, whether the newest month in QuickBooks is finished, what in it needs an answer, and the
   answer Fran already found in the bank, card, bill and shared email records. The owner approves or corrects each one,
   then sends them to the accountant in one message. Reads only. Nothing here posts to QuickBooks or moves money. */
(() => {
'use strict';
const DAY = 864e5, E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const money = (n) => (n < 0 ? '−' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const exact = (n) => '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const small = (n) => (Math.abs(n) < 10 ? exact(n) : money(n));
const at = (d, o) => new Date(String(d).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...o });
const day = (d) => at(d, { month: 'short', day: 'numeric' }), fullDay = (d) => at(d, { month: 'short', day: 'numeric', year: 'numeric' }), monthName = (k) => at(k + '-15', { month: 'long', year: 'numeric' }), justMonth = (k) => at(k + '-15', { month: 'long' });
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`, and = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1));
const plain = (name) => String(name || '').replace(/^\d{3,6}\s+/, '').trim(), short = (w) => String(w?.name || 'Store').split(/\s+[—–-]\s+/).at(-1).replace(/,\s*[A-Z]{2}$/, '');
const flat = (s) => String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const median = (l) => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1;return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const total = (l) => l.reduce((n, v) => n + v, 0), pct = (v) => (v * 100).toFixed(1) + '%';

// ---------- what the books say ----------
const COSTS = ['Cost of Goods Sold', 'Expenses', 'Other Expenses'], LOOSE = /uncategori[sz]ed|ask my accountant|ask your accountant|suspense|unapplied/i, ROYALTY = /\broyalt/i;
/** Every cost account with its month-by-month values, in the order QuickBooks lists them. */
function costLines(detail) {
  let group = '';const out = [], over = [];
  for (const r of detail?.rows || []) { if (r.kind === 'section') { over.length = r.depth;over[r.depth] = r.name;if (!r.depth) group = r.name; }if (r.kind === 'account' && (COSTS.includes(group) || LOOSE.test(r.name))) out.push({ name: /^(\d+\s+)?other$/i.test(r.name) && r.depth > 1 && over[r.depth - 1] ? `${r.name} (${plain(over[r.depth - 1]).toLowerCase()})` : r.name, group, values: r.values || [] }); }
  return out;
}
/** What the owner can answer comes first, then what only the accountant can look up. The largest amount leads each. */
/** A cost that was steady and then stopped or nearly stopped. Counts back over up to three short months, so one that has been missing since last month is still asked about. */
function dropped(values, ix) {
  for (let run = 1; run <= 3; run++) {
    const before = values.slice(Math.max(0, ix - run - 5), ix - run + 1).map(num), had = before.filter((n) => n > 0), usual = had.length ? median(had) : 0, short = values.slice(ix - run + 1, ix + 1).map((v) => num(v) || 0);
    if (before.length < 5 || usual < 300 || before.filter((n) => n >= Math.max(300, usual * .5)).length < before.length - 1 || !(before.at(-1) >= usual * .5)) continue;
    if (short.every((n) => n >= 0 && n <= usual * .4 && usual - n >= (short.at(-1) ? 500 : 300))) return { run, usual, short };
  }
  return null;
}
const OWNER = ['high', 'new', 'loose'], bigger = (a, b) => OWNER.includes(b.kind) - OWNER.includes(a.kind) || b.extra - a.extra;
/** One store's newest finished month, and the questions in it. Nothing is called closed unless QuickBooks has a closing date that covers it. */
function check(location, M, today) {
  const wallet = location?.wallet || {}, base = { id: wallet.id, name: short(wallet), questions: [] }, books = location?.books || [];
  if (!books.length) return { ...base, state: 'none' };if (books.length > 1) return { ...base, state: 'two' };
  const snap = books[0].snapshot || {}, points = M.finances(location, today), month = points.filter((p) => !p.partial && p.income !== null).at(-1), synced = String(snap.monthly_synced_at || books[0].last_synced || '').slice(0, 10) || null;
  const late = points.filter((p) => p.partial && p.key < today.slice(0, 7) && (!month || p.key > month.key)).map((p) => ({ key: p.key, missing: (p.missing_sales_accounts || []).map(plain) }));
  if (!month) return { ...base, state: 'early', late, synced };
  const closing = snap.book_close_date || null, detail = snap.pl_detail || {}, labels = (detail.months || []).map(M.monthKey), ix = labels.indexOf(month.key), q = [];
  const ask = (kind, account, amount, x) => q.push({ id: [wallet.id, month.key, kind, flat(account), Math.round(amount)].join('|'), wallet: wallet.id, store: base.name, month: month.key, kind, account: plain(account), amount, ...x });
  if (ix >= 0) for (const l of costLines(detail)) {
    const v = num(l.values[ix]), past = l.values.slice(Math.max(0, ix - 6), ix).map(num), had = past.filter((n) => n !== null && n !== 0), name = plain(l.name);
    if (LOOSE.test(l.name)) { if (v !== null && Math.abs(v) >= 1) ask('loose', l.name, v, { extra: Math.abs(v), title: `What was the ${money(Math.abs(v))} nobody has sorted yet?`, why: `It’s sitting in “${name}” for ${justMonth(month.key)}.` });continue; }
    if (ROYALTY.test(l.name)) continue;
    const usual = had.length ? median(had) : 0, more = (v || 0) - usual;
    if (v > 0 && had.length >= 3 && usual > 0 && ((v >= usual * 2 && more >= 500) || (v >= usual * 1.5 && more >= 1500))) ask('high', l.name, v, { extra: more, usual, title: `What was the extra ${money(more)} in ${name}?`, why: `${justMonth(month.key)} shows ${money(v)}. It’s usually about ${money(usual)}.` });
    else if (v >= 500 && past.length >= 3 && !had.length) ask('new', l.name, v, { extra: v, title: `What was the ${money(v)} in ${name}?`, why: `There was nothing there in the ${past.length} months before.` });
    else { const d = v === null || v >= 0 ? dropped(l.values, ix) : null;if (!d) continue;
      const names = labels.slice(ix - d.run + 1, ix + 1).map(justMonth), since = d.run > 1 ? { since: and(names) } : {}, none = d.short.every((n) => !n), often = `It’s usually about ${money(d.usual)} a month`;
      if (!v) ask('gone', l.name, d.usual, { extra: d.usual, usual: d.usual, ...(none ? since : {}), title: `Is ${name} missing from ${justMonth(month.key)}?`, why: `${often}, and ${none ? `nothing is recorded${d.run > 1 ? ` for ${and(names)}` : ''}` : `almost nothing is recorded for ${and(names)}`}. If it’s missing, profit looks better than it was.` });
      else ask('low', l.name, v, { extra: d.usual - v, usual: d.usual, ...since, title: `Is most of ${name} missing from ${justMonth(month.key)}?`, why: `${justMonth(month.key)} shows only ${small(v)}. ${often}${d.run > 1 ? `, and it’s been low since ${names[0]}` : ''}. If some is missing, profit looks better than it was.` }); }
  }
  const royalty = royalties(detail, points, month.key, M);
  if (royalty?.off) ask('royalty', royalty.name, royalty.recent, { extra: Math.abs(royalty.gap), title: royalty.gap > 0 ? 'Are your royalties too high?' : 'Are some royalties missing?', why: `They were ${pct(royalty.rate)} of sales over the last 3 months, and ${pct(royalty.before)} over the 6 before. That’s a ${money(Math.abs(royalty.gap))} difference.` });
  /* A card or sales tax balance below zero is the accountant's to look into, so it is prepared as a question for them. */
  const sheet = snap.balance_sheet || {}, asOf = String(snap.balance_sheet_date || '').slice(0, 10) || null;
  for (const a of sheet.liability_accounts || []) { const v = num(a.balance), card = a.group === 'CreditCards';if (v === null || v > -500 || !(card || /sales tax/i.test(a.name))) continue;
    ask(card ? 'card' : 'tax', a.name, v, { extra: -v, asOf, title: card ? `Are ${money(-v)} of charges missing on the ${plain(a.name)}?` : `Is ${money(-v)} of sales tax missing from the books?`, why: card ? `QuickBooks shows the card overpaid by ${money(-v)}${asOf ? ` on ${fullDay(asOf)}` : ''}. That can mean charges were never entered, which would make profit look better than it was.` : `QuickBooks shows more sales tax paid than collected${asOf ? `, as of ${fullDay(asOf)}` : ''}.` }); }
  q.sort(bigger);
  return { ...base, state: month.close_status === 'closed' ? 'closed' : 'open', closing, month: month.key, sales: month.income, net: month.net, late, synced, royalty, questions: q };
}
/** Royalties over the last three finished months against the store's own rate over the six before. One month alone swings with the day the charge lands, so it is never judged. */
function royalties(detail, points, key, M) {
  const row = costLines(detail).find((l) => ROYALTY.test(l.name));if (!row) return null;
  const labels = (detail.months || []).map(M.monthKey), done = points.filter((p) => !p.partial && p.key <= key).map((p) => ({ key: p.key, sales: p.income, paid: num(row.values[labels.indexOf(p.key)]) }));
  const now = done.at(-1), base = { name: row.name, month: now?.paid ?? null, monthRate: now?.paid > 0 && now.sales > 0 ? now.paid / now.sales : null }, last = done.slice(-3), prior = done.slice(-9, -3);
  if (last.length < 3 || prior.length < 3 || [...last, ...prior].some((p) => p.paid === null || !(p.sales > 0))) return base;
  const recent = total(last.map((p) => p.paid)), sales = total(last.map((p) => p.sales)), rate = recent / sales, before = total(prior.map((p) => p.paid)) / total(prior.map((p) => p.sales)), gap = recent - before * sales;
  return { ...base, recent, rate, before, gap, off: before > 0 && Math.abs(rate / before - 1) > .2 && Math.abs(gap) >= 300 };
}

// ---------- finding the answer before asking ----------
const WORDS = [[/repair|maint/i, /plumb|repair|hvac|electric|handy|refriger|mechanic|appliance|roof|glass|locksmith|maint|service/i], [/rent|lease|cam\b/i, /\brent\b|realty|propert|landlord|leas|plaza|center|management/i], [/insur/i, /insur|mutual|assurance|underwrit|casualty/i], [/tax/i, /\btax|treasury|revenue|\birs\b|franchise tax/i], [/legal|profession|account/i, /\blaw\b|legal|attorney|cpa|account|consult/i], [/electric|gas|utilit|water/i, /energy|electric|power|gas|water|utilit|edison/i], [/advert|market/i, /advert|market|print|sign|media|meta|google/i], [/software|technolog/i, /software|\.com|app|tech|cloud/i], [/mileage|travel|auto|vehicle|fuel/i, /mileage|fuel|shell|chevron|exxon|auto|uber|lyft|airline|hotel/i], [/licen|permit|fee/i, /licen|permit|county|city of|state of/i]];
const whoOf = (t) => { const raw = t.merchant || t.name || 'A payment', ach = /ORIG CO NAME:(.*?)\s+ORIG ID:/i.exec(raw);return (ach ? ach[1] : raw).trim(); };
const firm = (s) => flat(s).split(' ').filter((w) => w.length > 2 && !['the', 'inc', 'llc', 'and', 'com', 'payment', 'ach', 'corp', 'company'].includes(w));
const sameFirm = (a, b) => { const x = firm(a), y = firm(b);return x.length > 0 && y.length > 0 && x[0] === y[0] && (x.length === 1 || y.length === 1 || x[1] === y[1]); };
const close = (a, b) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * .01);
/** The payment that most likely explains a question. `sure` only when the money matches to the cent or someone filed it there; a name that merely fits is offered as a maybe. When only the amount is near, it is `weak`: a clue for the accountant, never the answer. */
function found(q, ledger, desk = {}) {
  if (!OWNER.includes(q.kind)) return null;
  const words = WORDS.find(([a]) => a.test(q.account))?.[1], size = Math.abs(q.amount), pays = (ledger?.transactions || []).filter((t) => !t.pending && !t.possible_duplicate && !(ledger.accounts || []).some((a) => a.id === t.account_id && a.possible_duplicate) && String(t.date).startsWith(q.month) && (q.amount < 0 ? t.amount < 0 : t.amount > 0) && !['transfer', 'card_payment', 'debt_payment', 'owner_activity'].includes(t.review?.data?.type));
  const score = (t) => { const a = Math.abs(t.amount), filed = [t.review?.data?.account, t.category].some((c) => c && flat(plain(c)) === flat(q.account));
    if (a > size * 1.01 + 1) return null;const fits = !!words?.test(whoOf(t));if (Math.abs(a - size) < .006 && (fits || filed || size % 50)) return { rank: 4, why: 'the amount matches to the cent' };if (filed && a >= q.extra * .3) return { rank: 3, why: `it’s already filed under ${q.account}` };
    if (fits && a >= q.extra * .5) return { rank: close(a, q.extra) ? 2 : 1, why: close(a, q.extra) ? 'the name and amount fit' : 'the name fits' };return close(a, q.extra) || close(a, size) ? { rank: 0 } : null; };
  const hits = pays.map((t) => ({ t, s: score(t) })).filter((h) => h.s).sort((a, b) => b.s.rank - a.s.rank || Math.abs(b.t.amount) - Math.abs(a.t.amount)), best = hits[0];
  const place = flat(q.store), here = (s) => !!s && flat(short({ name: s })) === place;if (!best?.s.rank) { const bill = owed(q, words, (desk.bills || []).filter((b) => here(b.store)));if (!best || (bill && !bill.weak)) return bill; }
  const tie = hits.filter((h) => h.s.rank === best.s.rank && !sameFirm(whoOf(h.t), whoOf(best.t))).length > 0, t = best.t, acct = (ledger.accounts || []).find((a) => a.id === t.account_id && (!t.item_id || a.item_id === t.item_id)), who = whoOf(t), paid = Math.abs(t.amount);
  const bill = (desk.bills || []).find((b) => here(b.store) && num(b.amount_cents) && close(b.amount_cents / 100, paid) && (!b.vendor || sameFirm(b.vendor, who))) || null;
  const mail = (desk.mails || []).find((m) => here(m.store || m.hint?.store) && sameFirm(m.from, who) && Math.abs(Date.parse(m.at) - Date.parse(t.date)) <= 45 * DAY) || null;
  const from = acct ? [acct.institution, acct.name].filter(Boolean).join(' ') + (acct.mask ? ` ending ${acct.mask}` : '') : '';
  return { who, paid, date: t.date, from, why: best.s.why, weak: !best.s.rank, rest: rest(q, paid), sure: best.s.rank >= 3 && !tie, others: tie, memo: t.review?.data?.memo || '', bill: bill && { title: bill.title, no: bill.invoice_no || '' }, mail: mail && { from: mail.from, subject: mail.subject, at: mail.at } };
}
/** What the payment or bill doesn't cover. Small change isn't worth a sentence. */
const rest = (q, paid) => { const gap = (q.kind === 'high' ? q.extra : Math.abs(q.amount)) - paid;return gap >= 25 && gap > q.extra * .02 ? gap : 0; };
/** No payment fits, but a bill on the store's own list may. It was never matched to a payment, so it is always a maybe. */
function owed(q, words, bills) {
  const size = Math.abs(q.amount), fits = bills.map((b) => ({ b, a: (num(b.amount_cents) || 0) / 100, named: !!words?.test([b.vendor, b.title].join(' ')) })).filter(({ a, named }) => a > 0 && a <= size * 1.01 + 1 && (close(a, size) || (q.kind !== 'loose' && close(a, q.extra)) || (named && a >= q.extra * .5))).sort((x, y) => y.named - x.named || y.a - x.a), hit = fits[0];if (!hit) return null;
  return { owed: true, weak: !hit.named, rest: rest(q, hit.a), who: hit.b.vendor || hit.b.title, paid: hit.a, due: hit.b.due_on || null, done: hit.b.status === 'done', title: hit.b.title, sure: false, others: fits.filter((f) => f.named === hit.named).length > 1, memo: '', bill: null, mail: null };
}
/** The sentence the owner approves or corrects. With nothing found it is a question for the accountant, never a made-up answer. */
function draft(q, f) {
  const m = justMonth(q.month), more = f?.rest ? ` That leaves about ${money(f.rest)} I can’t explain. Can you tell me what it is?` : '';
  if (f?.weak) return `Can you tell me what makes up the ${q.kind === 'high' ? 'extra ' + money(q.extra) : money(Math.abs(q.amount))} in ${q.account} for ${m}? ${f.owed ? `A bill from ${f.who}` : `A payment to ${f.who} on ${day(f.date)}`} for ${exact(f.paid)} is close in amount, but nothing else ties it to this account.`;
  if (f?.owed) return `This looks like the bill from ${f.who} for ${exact(f.paid)}${f.title && f.title !== f.who ? ` (${f.title})` : ''}${f.done ? '' : ', which hasn’t been paid yet'}.${more}`;
  if (f) return `${f.sure ? 'This is' : 'This looks like'} ${f.who}, paid ${day(f.date)} for ${exact(f.paid)}${f.bill ? ` (${f.bill.title}${f.bill.no ? ', invoice ' + f.bill.no : ''})` : f.memo ? ` (${f.memo})` : ''}.${more}`;
  return { low: `${q.account} shows only ${small(q.amount)} in ${m}, and it’s usually about ${money(q.usual || 0)}. Is the rest missing, or was it put somewhere else?${q.since ? ` It looks low for ${q.since}.` : ''}`, gone: `I don’t see ${q.account} in ${q.since || m}. Was it paid or billed, and can you add it?`, royalty: 'Can you check the last 3 months of royalty charges against our sales and tell me what changed?', card: `Can you check whether charges are missing on ${q.account}? It shows ${exact(q.amount)} overpaid.`, tax: `Can you check ${q.account}? It shows ${exact(q.amount)} more paid than collected.` }[q.kind] || `Can you tell me what makes up the ${money(Math.abs(q.amount))} in ${q.account} for ${m}?`;
}
/** One message for the accountant, by store. Only what the owner approved goes in. */
function message(rows) {
  const stores = [...new Set(rows.map((r) => r.q.store))], months = [...new Set(rows.map((r) => r.q.month))].sort(), when = and(months.map(monthName)), one = stores.length === 1;
  const line = ({ q, text }) => `- ${q.account}, ${['card', 'tax'].includes(q.kind) ? `balance${q.asOf ? ' on ' + fullDay(q.asOf) : ''}` : (months.length > 1 ? justMonth(q.month) + ' ' : '') + (q.kind === 'gone' ? 'nothing recorded' : q.kind === 'royalty' ? 'last 3 months' : exact(q.amount))}: ${text}`;
  return { subject: one ? `${stores[0]}: ${when} books` : `${when} books, ${stores.length} stores`, body: `Hi,\n\nHere ${rows.length === 1 ? 'is a note' : 'are my notes'} on the ${when} books.\n\n${stores.map((s) => (one ? '' : s + '\n') + rows.filter((r) => r.q.store === s).map(line).join('\n')).join('\n\n')}\n\nOnce these are settled, please set the closing date in QuickBooks so I know the month is final.\n\nThanks` };
}
/** Nothing to ask, but nobody has called the month final either: the note that gets it closed. */
function closing(stores) {
  const months = [...new Set(stores.map((s) => s.month))].sort(), when = and(months.map(monthName)), one = stores.length === 1;
  return { subject: one ? `${stores[0].name}: close ${when}` : `Close ${when}, ${stores.length} stores`, body: `Hi,\n\nI’ve looked over the ${when} books${one ? ` for ${stores[0].name}` : ''} and have nothing to add. Is anything still open on your side? If not, please set the closing date in QuickBooks so I know the month is final.${one ? '' : '\n\n' + stores.map((s) => `- ${s.name}, ${monthName(s.month)}`).join('\n')}\n\nThanks` };
}
const mailto = (m) => `mailto:?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body.replace(/\n/g, '\r\n'))}`;

// ---------- the page ----------
const standing = (s, today) => {
  if (s.error) return { tone: 'bad', text: 'Couldn’t be read just now' };
  if (s.state === 'none') return { tone: 'bad', text: 'QuickBooks isn’t connected' };if (s.state === 'two') return { tone: 'bad', text: 'Two QuickBooks companies are connected, so neither is used' };
  const waits = s.late?.length ? ` ${and(s.late.map((l) => justMonth(l.key)))} ${s.late.length === 1 && s.late[0].missing.length ? `is still missing ${and(s.late[0].missing.map((n) => n.replace(/ revenue$/i, '').toLowerCase()))} sales` : `${s.late.length === 1 ? 'isn’t' : 'aren’t'} finished yet`}.` : '';
  if (s.state === 'early') return { tone: 'wait', text: ('No finished month yet.' + waits).trim() };
  const old = s.synced && Date.parse(today) - Date.parse(s.synced) > 7 * DAY ? ` QuickBooks was last read ${fullDay(s.synced)}.` : '';
  return s.state === 'closed' ? { tone: 'ok', text: `Closed through ${fullDay(s.closing)}.${waits}${old}` } : { tone: 'wait', text: `No closing date yet.${waits}${old}` };
};
function mount(host, { api, today, store, go, reply, demo: isDemo }) {
  const ui = { at: 'list', text: {}, note: '', pressed: false }, x = { stores: [], total: 0, loading: false, failed: '' }, ledgers = {};let who = null, scope, turn = 0;
  const key = () => 'fran-month-end:' + who, read = () => { try { return JSON.parse(store.getItem(key()) || '{}') || {}; } catch { return {}; } };let marks = {};
  const keep = () => { try { store.setItem(key(), JSON.stringify(marks)); } catch { ui.note = 'This browser isn’t saving your answers, so finish before you close the page.'; } };
  const all = () => x.stores.flatMap((s) => s.questions || []), left = () => all().filter((q) => !marks[q.id]).sort(bigger), ready = () => all().filter((q) => marks[q.id]?.text && !marks[q.id].sent).map((q) => ({ q, text: marks[q.id].text }));
  const book = (q) => ledgers[q.wallet + q.month], fetchBook = (q) => { if (!q || book(q) || !OWNER.includes(q.kind)) return;const k = q.wallet + q.month, mine = turn;ledgers[k] = { wait: true };api.ledger(q.wallet, q.month).then((d) => ({ d }), () => ({ error: true })).then((r) => { if (mine !== turn) return;ledgers[k] = r;paint(); }); };
  const answer = (q) => { const b = book(q);return b?.d ? found(q, b.d, api.desk()) : null; }, textOf = (q) => ui.text[q.id] ?? draft(q, answer(q));
  const btn = (act, label, cls, id) => `<button type="button" class="${cls}" data-fme="${act}"${id ? ` data-id="${E(id)}"` : ''}>${label}</button>`;
  const proof = (q) => { const b = OWNER.includes(q.kind) ? book(q) : null, f = b && answer(q);if (b?.wait) return `<p class="fme-found" role="status">Looking through ${justMonth(q.month)}’s payments…</p>`;
    if (b?.error) return '<p class="fme-found">The bank and card payments couldn’t be read just now, so this is written as a question for your accountant.</p>';
    if (!f) return `<p class="fme-found">${b ? `No payment in ${justMonth(q.month)}’s connected bank and card records clearly fits. A card that isn’t connected wouldn’t show, so this is written as a question for your accountant.` : 'This one is for your accountant, so the question is written for you.'}</p>`;
    if (f.weak) return `<p class="fme-found"><b>Only the amount is close:</b> ${f.owed ? 'a bill from ' : ''}${E(f.who)}, ${exact(f.paid)}${f.owed ? '' : ` on ${day(f.date)}${f.from ? ' from ' + E(f.from) : ''}`}. Nothing else ties it to ${E(q.account)}, so this is written as a question for your accountant.</p>`;
    if (f.owed) return `<p class="fme-found"><b>Found:</b> a bill from ${E(f.who)} for ${exact(f.paid)} on this store’s Invoices list${f.done ? ', marked paid' : ', not marked paid'}. No payment in ${justMonth(q.month)} fits${f.others ? ', and another bill fits too' : ''}.</p>`;
    return `<p class="fme-found"><b>Found:</b> ${E(f.who)}, ${exact(f.paid)} on ${day(f.date)}${f.from ? ' from ' + E(f.from) : ''}. Picked because ${E(f.why)}${f.others ? ', though another payment fits too' : ''}.${f.bill || f.mail ? ` ${f.bill ? 'A bill on your Invoices list' : ''}${f.bill && f.mail ? ' and a' : f.mail ? 'A' : ''}${f.mail ? ` shared email, “${E(f.mail.subject)}”,` : ''} ${f.bill && f.mail ? 'match' : 'matches'} it.` : ''}</p>`; };
  const cardHtml = (q, n) => { const found = answer(q), f = found?.weak ? null : found, wait = book(q)?.wait, s = x.stores.find((o) => o.id === q.wallet), without = ['high', 'new'].includes(q.kind) && s?.net !== null && s?.net !== undefined ? s.net + q.extra : null;
    return `<article class="fwk-card fwk-money fme-card"><div class="fwk-top"><span>${E(q.store)}</span><span>${monthName(q.month)}${n > 1 ? `, 1 of ${n}` : ''}</span></div><h2 tabindex="-1">${E(q.title)}</h2><p class="fwk-why">${E(q.why)}${without === null ? '' : ` Without it, the month would show a ${without < 0 ? 'loss' : 'profit'} of about ${money(Math.abs(without))}.`}</p>${proof(q)}${wait ? '' : `<div class="fwk-paper"><label for="fme-text">${f ? 'Your answer, ready to approve' : 'Your question, ready to approve'}</label><textarea id="fme-text" name="text" rows="2" maxlength="400" data-id="${E(q.id)}">${E(textOf(q))}</textarea></div><div class="fwk-acts">${btn('yes', f ? f.sure ? 'That’s right' : 'Yes, that’s it' : 'Ask my accountant', 'fwk-go', q.id)}${f ? btn('ask', 'Ask my accountant', 'fwk-alt', q.id) : ''}${btn('skip', 'Leave it out', 'fwk-alt', q.id)}</div>`}</article><div class="fwk-pocket"><span>Nothing is sent until you’ve read the whole message.</span></div>`; };
  const sendHtml = (rows) => { const m = message(rows), chat = reply?.(m.body), n = x.stores.filter((s) => rows.some((r) => r.q.wallet === s.id)).length;
    return `<article class="fwk-card fwk-records fme-card"><div class="fwk-top"><span>${n === 1 ? E(rows[0].q.store) : n + ' stores'}</span><span>${many(rows.length, 'answer')}</span></div><h2 tabindex="-1">Your message to the accountant is ready.</h2><p class="fwk-why">Read it, then send it. They make the changes in QuickBooks.</p><pre class="fme-letter">${E(m.body)}</pre><div class="fwk-acts">${chat ? btn('chat', 'Send it to the accounting team', 'fwk-go') : ''}<a class="${chat ? 'fwk-alt' : 'fwk-go'}" data-fme="mail" href="${E(mailto(m))}">Open it in my email</a>${btn('copy', 'Copy it', 'fwk-alt')}</div>${ui.pressed ? `<div class="fme-sent"><span>Did it go out?</span>${btn('sent', 'Yes, it’s sent', 'fwk-link')}</div>` : ''}</article><div class="fwk-pocket"><span>You choose who it goes to.</span>${btn('redo', 'Change an answer', 'fwk-pock')}</div>`; };
  const unclosed = () => x.stores.filter((s) => s.month && s.state === 'open' && !marks[`close|${s.id}|${s.month}`] && !s.questions.some((q) => marks[q.id]?.sent));
  const closeHtml = (stores) => { const m = closing(stores);return `<article class="fwk-card fwk-records fme-card"><div class="fwk-top"><span>${stores.length === 1 ? E(stores[0].name) : stores.length + ' stores'}</span><span>No closing date</span></div><h2 tabindex="-1">Ask your accountant to close ${stores.length === 1 || new Set(stores.map((s) => s.month)).size === 1 ? justMonth(stores[0].month) : 'these months'}.</h2><p class="fwk-why">Until there’s a closing date, the numbers can still change.</p><pre class="fme-letter">${E(m.body)}</pre><div class="fwk-acts"><a class="fwk-go" data-fme="mail" href="${E(mailto(m))}">Open it in my email</a>${btn('copy', 'Copy it', 'fwk-alt')}</div>${ui.pressed ? `<div class="fme-sent"><span>Did it go out?</span>${btn('sent', 'Yes, it’s sent', 'fwk-link')}</div>` : ''}</article><div class="fwk-pocket"><span>You choose who it goes to.</span></div>`; };
  const letter = () => (ready().length ? message(ready()) : closing(unclosed()));
  const head = (open, rows) => { const s = x.stores.length === 1 ? x.stores[0] : null, read = x.stores.filter((o) => o.month), months = [...new Set(read.map((o) => o.month))], m = months.length === 1 ? justMonth(months[0]) + '’s' : 'Your';
    if (s && !s.month) return s.state === 'none' ? 'Connect QuickBooks to check your month end.' : s.state === 'early' ? 'No month is finished yet.' : 'These books can’t be checked yet.';
    if (!read.length) return 'None of your books can be checked yet.';
    return open.length ? `${m} books have ${many(open.length, 'thing')} to settle.` : rows.length ? `${m} answers are ready to send.` : all().some((q) => marks[q.id]?.sent) || x.stores.some((s) => marks[`close|${s.id}|${s.month}`]) ? `${m} books are with your accountant.` : `Nothing in ${m === 'Your' ? 'your' : m} books looks out of place.`; };
  const lede = () => { const read = x.stores.filter((o) => o.month), months = [...new Set(read.map((o) => o.month))];if (!read.length) return '';
    const known = read.filter((o) => o.net !== null), net = total(known.map((o) => o.net)), sales = total(read.map((o) => o.sales)), closed = read.filter((o) => o.state === 'closed').length;
    const sum = months.length === 1 && known.length === read.length ? `${money(sales)} in sales and a ${money(Math.abs(net))} ${net < 0 ? 'loss' : 'profit'}${x.stores.length > 1 ? ` across ${read.length === x.stores.length ? `all ${read.length} stores` : `${read.length} of ${x.stores.length} stores`}` : ''}, as QuickBooks has it now. ` : '';
    return sum + (closed === read.length ? (x.stores.length > 1 ? 'Every one is closed.' : 'The month is closed.') : x.stores.length > 1 ? `${closed ? `Only ${many(closed, 'store')} ${closed === 1 ? 'has' : 'have'} a closing date, so the rest can still change.` : 'None has a closing date, so these can still change.'}` : 'It has no closing date, so it can still change.'); };
  const rowHtml = (s) => { const st = standing(s, today()), n = (s.questions || []).filter((q) => !marks[q.id]).length, sent = (s.questions || []).filter((q) => marks[q.id]?.sent).length, r = s.royalty;
    return `<li class="fwk-row fme-row"><span><b>${E(s.name)}</b>${s.month ? `<small>${monthName(s.month)}: ${money(s.sales)} in sales${s.net === null ? '' : `, ${money(Math.abs(s.net))} ${s.net < 0 ? 'loss' : 'profit'}`}${r?.month ? `, ${money(r.month)} in royalties${r.monthRate === null ? '' : ` (${pct(r.monthRate)} of sales)`}` : ''}.</small>` : ''}<small>${E(st.text)}</small></span><span class="fme-state ${n ? 'need' : st.tone}">${s.error ? btn('again', 'Try again', 'fwk-link') : s.state === 'none' && !isDemo ? btn('connect', 'Connect QuickBooks', 'fwk-link', s.id) : n ? x.stores.length > 1 ? btn('store', many(n, 'question'), 'fwk-link', s.id) : many(n, 'question') : sent || marks[`close|${s.id}|${s.month}`] ? 'Sent to your accountant' : (s.questions || []).some((q) => marks[q.id]?.text) ? 'Answered' : s.month ? s.state === 'closed' ? 'Closed' : 'No questions' : ''}</span></li>`; };
  function html() {
    if (x.loading && x.stores.length < x.total) return `<div class="fwk-main"><h1 tabindex="-1">Checking your books…</h1><p class="fwk-lede" role="status">${x.total > 1 ? `${x.stores.length} of ${x.total} stores read.` : 'Reading the newest month from QuickBooks.'}</p></div>`;
    if (x.failed || !x.stores.length) return `<div class="fwk-main"><h1 tabindex="-1">${x.failed ? 'Your books didn’t load.' : 'No stores to check yet.'}</h1><p class="fwk-lede">${x.failed ? 'Nothing has changed. Try again in a minute.' : 'Month end checks each store’s QuickBooks.'}</p>${x.failed ? btn('again', 'Try again', 'fwk-go') : ''}</div>`;
    const open = left().sort((a, b) => (b.wallet === ui.store) - (a.wallet === ui.store)), rows = ready(), q = open[0];fetchBook(q);if (q && !book(q)?.wait) fetchBook(open[1]);
    const bills = (api.desk().bills || []).filter((b) => b.status !== 'done' && b.amount_state === 'unchecked' && (x.stores.length > 1 || (b.store && flat(b.store).includes(flat(x.stores[0].name).split(' ')[0])))).length;
    const bare = x.stores.some((s) => s.month) ? null : x.stores.find((s) => s.state === 'none');
    const order = [...x.stores].sort((a, b) => (b.questions || []).filter((o) => !marks[o.id]).length - (a.questions || []).filter((o) => !marks[o.id]).length || a.name.localeCompare(b.name));
    return `<div class="fwk-main">${ui.note ? `<div class="fwk-note" role="status"><span>${E(ui.note)}</span>${ui.undo ? btn('undo', 'Undo', 'fwk-link') : ''}</div>` : ''}<h1 tabindex="-1">${head(open, rows)}</h1><p class="fwk-lede">${lede()}</p><div class="fwk-two"><section aria-label="What to do next">${q ? cardHtml(q, open.length) : rows.length ? sendHtml(rows) : unclosed().length ? closeHtml(unclosed()) : bare && !isDemo ? btn('connect', `Connect QuickBooks${x.stores.length > 1 ? ' for ' + E(bare.name) : ''}`, 'fwk-go', bare.id) : ''}${q && rows.length ? `<p class="fwk-then">${many(rows.length, 'answer')} ready to go to your accountant. ${btn('early', 'Send now', 'fwk-link')}</p>` : ''}</section><section aria-label="Where each store stands"><h2>${x.stores.length > 1 ? 'Where each store stands' : 'Where the books stand'}</h2><ul>${order.map(rowHtml).join('')}</ul>${bills ? `<p class="fme-foot">${many(bills, 'bill')} still ${bills === 1 ? 'needs' : 'need'} your yes. ${btn('bills', 'Open invoices', 'fwk-link')}</p>` : ''}<p class="fme-foot fwk-soft">${x.stores.some((s) => s.royalty?.rate) ? 'Royalties are compared with each store’s own past rate, not your franchise agreement. ' : ''}Answers are kept in this browser until you send them.</p></section></div></div>`;
  }
  const fit = () => { const t = host.querySelector('#fme-text');if (t) { t.style.height = 'auto';t.style.height = t.scrollHeight + 2 + 'px'; } };
  function paint(move) { if (host.hidden) return;const typing = document.activeElement?.id === 'fme-text' && host.contains(document.activeElement) ? [document.activeElement.dataset.id, document.activeElement.selectionStart] : null;
    if (ui.at === 'send') { const rows = ready();if (!rows.length) ui.at = 'list'; }
    host.innerHTML = ui.at === 'send' ? `<div class="fwk-main">${btn('back', '‹ Back to the questions', 'fwk-link')}<section class="fme-only">${sendHtml(ready())}</section></div>` : html();fit();
    const t = host.querySelector('#fme-text');if (typing && t?.dataset.id === typing[0]) { t.focus();t.setSelectionRange(typing[1], typing[1]); }if (move) host.querySelector(move === 'page' ? 'h1, h2' : '.fme-card h2, h1')?.focus({ preventScroll: move !== 'page' }); }
  const find = (id) => all().find((q) => q.id === id), settle = (q, v, say) => { marks[q.id] = v;keep();ui.undo = () => { delete marks[q.id];keep(); };ui.note = say;paint('card'); };
  const acts = {
    yes: (b) => { const q = find(b.dataset.id), t = textOf(q).trim();if (!t) { ui.note = 'Write a few words first, or leave it out.';ui.undo = null;return paint(); }settle(q, { text: t, on: today() }, 'Added to your message.'); },
    ask: (b) => { const q = find(b.dataset.id);settle(q, { text: draft(q, null), on: today() }, 'Added as a question for your accountant.'); }, skip: (b) => settle(find(b.dataset.id), { skip: true, on: today() }, 'Left out. It won’t come up again unless the amount changes.'),
    undo: () => { ui.undo?.();ui.undo = null;ui.note = '';paint('card'); }, early: () => { ui.at = 'send';ui.note = '';paint('page'); }, back: () => { ui.at = 'list';paint('page'); }, redo: () => { for (const { q } of ready()) delete marks[q.id];keep();ui.at = 'list';ui.note = '';paint('card'); },
    mail: () => { setTimeout(() => { ui.pressed = true;paint(); }, 300); }, chat: () => { if (isDemo) { ui.note = 'In your own wallet, this opens your conversation with the accounting team.'; } else reply(message(ready()).body)?.();ui.pressed = true;paint(); },
    copy: async (b) => { try { await navigator.clipboard.writeText(letter().body);b.textContent = 'Copied'; } catch { b.textContent = 'Select the text to copy it'; }setTimeout(() => { ui.pressed = true;paint(); }, 900); },
    sent: () => { if (!ready().length) for (const s of unclosed()) marks[`close|${s.id}|${s.month}`] = { sent: today() };for (const { q } of ready()) marks[q.id] = { ...marks[q.id], sent: today() };keep();Object.assign(ui, { at: 'list', pressed: false, undo: null, note: 'Marked as sent. This page shows when QuickBooks gets a closing date.' });paint('page'); },
    store: (b) => { ui.store = b.dataset.id;ui.note = '';paint('card');host.querySelector('.fme-card')?.scrollIntoView({ block: 'start' }); }, again: () => open(scope, who, true), bills: () => go('invoices'), connect: (b) => go('books', b.dataset.id),
  };
  host.onclick = (e) => { const b = e.target.closest('[data-fme]');if (b) acts[b.dataset.fme]?.(b); };
  host.oninput = (e) => { if (e.target.name === 'text') { ui.text[e.target.dataset.id] = e.target.value;fit(); } };
  async function open(next, person, force) {
    const changed = next !== scope || person !== who;if (!changed && !force && (x.loading || x.stores.length)) return paint();
    if (changed) { Object.assign(ui, { at: 'list', text: {}, note: '', undo: null, pressed: false, store: null }); }scope = next;who = person;marks = read();const mine = ++turn;for (const k of Object.keys(ledgers)) delete ledgers[k];Object.assign(x, { stores: [], total: 0, loading: true, failed: '' });paint();
    try { const list = await api.stores(scope);if (mine !== turn) return;x.total = list.length;const queue = [...list], M = window.FranWalletModel;
      await Promise.all([0, 1].map(async () => { while (queue.length && mine === turn) { const w = queue.shift();let s;try { s = check(await api.store(w.id), M, today()); } catch { s = { id: w.id, name: short(w), error: true, questions: [] }; }if (mine !== turn) return;x.stores.push({ ...s, id: w.id, name: short(w) });if (x.stores.length < x.total) paint(); } }));
      if (mine === turn && x.stores.length && x.stores.every((s) => s.error)) x.failed = 'all';
    } catch { if (mine === turn) x.failed = 'list'; }if (mine !== turn) return;x.loading = false;paint('page');
  }
  return { open, paint, ui, x, forget: () => { turn++;scope = undefined;who = null;marks = {};Object.assign(ui, { at: 'list', text: {}, note: '', undo: null, pressed: false, store: null });for (const k of Object.keys(ledgers)) delete ledgers[k];x.stores = [];x.loading = false;host.innerHTML = ''; } };
}

// ---------- made-up stores for ?books=demo and the tests ----------
function demo(today) {
  const months = Array.from({ length: 13 }, (_, i) => new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 13 + i, 15)).toISOString().slice(0, 7)), labels = months.map((k) => at(k + '-15', { month: 'short', year: 'numeric' })), last = months[10], fill = (v, x = {}) => months.map((_, i) => (i in x ? x[i] : i > 11 ? null : v));
  const store = (id, name, sales, costs, x = {}) => { const income = months.map((_, i) => (i > 11 ? 0 : i === 11 && !x.december ? 240 : Math.round(sales * (1 + ((i * 7) % 5 - 2) / 60)))), rows = [{ kind: 'section', name: 'Income', depth: 0, values: [] }, { kind: 'account', name: '4010 Storefront Revenue', depth: 1, values: income.map((v, i) => (i > 10 && !x.december ? null : v)) }, { kind: 'summary', name: 'Total Income', depth: 0, values: income }, { kind: 'section', name: 'Cost of Goods Sold', depth: 0, values: [] }, { kind: 'account', name: '5110 Ingredients', depth: 1, values: income.map((v, i) => (i > 11 ? null : Math.round((i === 11 ? sales : v) * .27))) }, { kind: 'account', name: '5310 Bakers', depth: 1, values: income.map((v, i) => (i > 11 ? null : Math.round((i === 11 ? sales : v) * .29))) }, { kind: 'section', name: 'Expenses', depth: 0, values: [] }, ...Object.entries(costs).map(([n, values]) => ({ kind: 'account', name: n, depth: 1, values })), { kind: 'account', name: '7210 Royalty Fee', depth: 1, values: income.map((v, i) => (i > 11 ? null : Math.round((i === 11 ? sales : v) * .08))) }];
    const spent = months.map((_, i) => total(rows.filter((r) => r.kind === 'account' && !/Revenue/.test(r.name)).map((r) => r.values[i] || 0)));
    return { wallet: { id, name, wallet_type: 'store' }, books: [{ last_synced: today, snapshot: { monthly: { months: labels, income, cogs: months.map(() => 0), expenses: spent, net_operating_income: income.map((v, i) => v - spent[i]), net_income: income.map((v, i) => v - spent[i]) }, pl_detail: { months: labels, rows }, book_close_date: x.closed || '', monthly_synced_at: today, balance_sheet: { liability_accounts: x.owed || [] }, balance_sheet_date: today } }] }; };
  const rent = fill(5200), fix = (n) => fill(60, { 10: n }), end = at(last + '-15', {}) && new Date(Date.UTC(+last.slice(0, 4), +last.slice(5, 7), 0)).toISOString().slice(0, 10);
  const all = [store('s1', 'Lakeview', 48200, { '6710 Rent & Lease': rent, '6760 Repairs & Maintenance': fix(3910), '6010 Insurance': fill(540) }), store('s2', 'Northside', 41900, { '6710 Rent & Lease': fill(4800, { 10: null }), '6760 Repairs & Maintenance': fix(75), '6010 Insurance': fill(510) }), store('s3', 'Eastgate', 37400, { '6710 Rent & Lease': rent, '6760 Repairs & Maintenance': fix(40), '6055 Taxes': fill(null, { 10: 1480 }) }, { owed: [{ name: '2130 Store card', group: 'CreditCards', balance: -2260.4 }] }), store('s4', 'Harbor', 52600, { '6710 Rent & Lease': rent, '6760 Repairs & Maintenance': fix(80) }, { closed: end })];
  const pay = (id, d, amount, merchant, x = {}) => ({ id, date: `${last}-${d}`, amount, merchant, name: merchant, account_id: 'a1', pending: false, ...x }), books = { s1: [pay('t1', '14', 3850, 'Canyon Plumbing'), pay('t2', '03', 5200, 'Lakeview Plaza LLC'), pay('t3', '20', 212.4, 'Sample Foods')], s2: [pay('t4', '09', 88, 'Sample Foods')], s3: [pay('t5', '18', 1480, 'County Treasurer')] };
  return { rows: all, stores: async (one) => all.filter((s) => !one || s.wallet.id === one).map((s) => s.wallet), store: async (id) => all.find((s) => s.wallet.id === id), ledger: async (id) => ({ accounts: [{ id: 'a1', institution: 'Sample Bank', name: 'Checking', mask: '1111' }], transactions: books[id] || [] }),
    desk: () => ({ bills: [{ kind: 'bill', store: 'Lakeview', vendor: 'Canyon Plumbing', title: 'Burst pipe under the front sink', invoice_no: '2207', amount_cents: 385000, amount_state: 'agreed', status: 'done' }], mails: [{ from: 'Canyon Plumbing', subject: 'Invoice 2207, front sink', at: `${last}-12`, store: 'Lakeview' }] }) };
}

// ---------- wallet.html ----------
async function call(fn, body) { const { data: { session } } = await sb.auth.getSession();if (!session) throw Error('SIGN_IN');const r = await fetch(SUPABASE_URL + '/functions/v1/' + fn, { method: 'POST', signal: AbortSignal.timeout(45e3), headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(body) }), d = await r.json().catch(() => null);if (!r.ok || !d) throw Error('READ');return d; }
function attach() {
  const asked = new URLSearchParams(location.search).get('books') === 'demo', today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), none = { getItem: () => null, setItem() {} };
  if (asked) { const host = document.createElement('div');host.className = 'fwk fme';document.body.append(host);document.documentElement.classList.add('fwk-open');const view = mount(host, { api: demo(today()), today, store: none, go: () => {}, demo: true });window.FranMonthEnd.view = view;return view.open(null, 'demo'); }
  const main = document.querySelector('#view-wallet .main'), nav = document.getElementById('release-nav');if (!main || !nav) return;
  const person = () => (typeof ME === 'undefined' ? null : ME?.id || null), wallet = () => (typeof WALLET_ID === 'undefined' ? null : WALLET_ID), own = () => (typeof WALLETS === 'undefined' ? [] : WALLETS).filter((w) => !w.access_role && !w.team_role), here = () => own().find((w) => w.id === wallet()), isStore = (w) => !['management', 'holding'].includes(w.wallet_type);
  const theirs = () => !!person() && own().some(isStore) && (wallet() === 'all' || !!here()), scope = () => (here() && isStore(here()) ? wallet() : 'all');
  let state = null, at = null, seen = null;
  const api = {
    stores: async (one) => { const list = own().filter(isStore);if (one !== 'all') return list.filter((w) => w.id === one);const shut = await Promise.all(list.map((w) => window.FranPortfolio?.closedFor ? window.FranPortfolio.closedFor(w.id).catch(() => null) : null));return list.filter((_, i) => shut[i] !== true); },
    store: async (id) => (state?.wallet?.id === id ? state : call('location', { action: 'load', wallet_id: id })), ledger: (id, month) => call('spend-ledger', { action: 'load', wallet_id: id, month }),
    /* Only the shared list and the shared mailbox. A person's own inbox is never read here. */
    desk: () => { const k = window.FranHome?.known?.();return { bills: [...(k?.team?.items || []), ...(k?.team?.ended || [])].filter((i) => i.kind === 'bill'), mails: [...(k?.box?.open || []), ...(k?.box?.waiting || [])].filter((m) => m.kind !== 'todo') }; },
  };
  /* The conversation with the accounting team holds 600 characters and belongs to one store, so it is offered only when the message fits an open one. */
  const reply = (body) => { const open = scope() !== 'all' && body.length <= 600 && (state?.records || []).some((r) => r.kind === 'service' && r.data?.service === 'books' && r.ticket?.status !== 'resolved');return open ? () => window.dispatchEvent(new CustomEvent('fran:service-message', { detail: { service: 'books', note: body, reply: true } })) : null; };
  const go = (route, id) => { if (id && id !== wallet()) setActiveWallet(id);window.switchTab(route); };
  const page = document.createElement('div'), host = document.createElement('div'), button = document.createElement('button');page.className = 'page';page.id = 'page-monthend';host.className = 'fwk fwk-in fme';page.append(host);main.append(page);
  button.type = 'button';button.className = 'nav-item release-nav';button.dataset.page = 'monthend';button.innerHTML = '<span>Month end</span>';button.hidden = true;button.onclick = () => window.switchTab('monthend');
  const view = mount(host, { api, today, store: localStorage, go, reply });window.FranMonthEnd.view = view;
  const show = () => { if (scope() !== 'all' && state?.wallet?.id !== scope()) return;view.open(scope(), person()); };
  const old = window.switchTab;window.switchTab = function (route, ...a) { if (route === 'monthend' && !theirs()) route = 'dashboard';at = route;old(route, ...a);button.classList.toggle('active', route === 'monthend');button.setAttribute('aria-current', route === 'monthend' ? 'page' : 'false');if (route === 'monthend') show(); };
  let soon = 0;for (const e of ['fran:home', 'fran:team']) window.addEventListener(e, () => { if (at !== 'monthend') return;clearTimeout(soon);soon = setTimeout(() => view.paint(), 60); });
  window.addEventListener('fran:location', (e) => { state = e.detail;setTimeout(() => { const spot = nav.querySelector('[data-page=capital]') || nav.querySelector('[data-page=banking]');if (spot && spot.nextElementSibling !== button) spot.after(button);button.hidden = !theirs();if (seen !== person()) { seen = person();view.forget(); }if (at === 'monthend') theirs() ? show() : window.switchTab('dashboard'); }); });
}
const core = { check, costLines, royalties, found, draft, message, closing, standing, mailto };
if (typeof module !== 'undefined') module.exports = { ...core, demo };
if (typeof window !== 'undefined' && window.document) { window.FranMonthEnd = { mount, demo, core };attach(); }
})();
