/* Capital calls: what each company needs from its owners, by which day, each owner's part, and what has come in.
   Reads the cash check (`wallet-finance`, get_coming_up) and saves through the capital_* database functions, for a wallet's owner or co-admin only.
   Nothing here moves money or sends a message. Demo: /wallet?capital=demo shows made-up companies and never calls the network. */
(() => { 'use strict';
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const DAYS = 14, DAY = 864e5, plus = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10), cents = (n) => Math.round(Number(n) * 100), known = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
const usd = (c) => { const n = Math.abs(c) / 100;return (c < 0 ? '−' : '') + n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: c % 100 ? 2 : 0, maximumFractionDigits: 2 }); };
const nice = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }), short = (n) => String(n || '').replace(/^Crumbl — /, ''), count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, and = (l) => l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l.at(-1) : l[0] || '';
const sum = (l, f) => l.reduce((a, x) => a + f(x), 0), pct = (n) => String(Number(n)) + '%';
/** Typed dollars to cents. Empty is null; anything unclear is an error, never a guess. */
function typed(v, what = 'an amount') { const t = String(v ?? '').replace(/[$,\s]/g, '');if (!t) return null;if (!/^\d{1,7}(\.\d{1,2})?$/.test(t)) throw Error(`Enter ${what} as a number, like 1200.50.`);return cents(t); }

// ---------- the arithmetic, all in whole cents ----------
/** Whole cents that always add up to the total. Same rule as capital_split in the database. */
function split(total, owners) {
  const rows = owners.map((o, i) => { const units = BigInt(total) * BigInt(Math.round(Number(o.percent) * 1e4)), base = units / 1000000n;return { i, name: o.name, percent: Number(o.percent), amount_cents: Number(base), rest: units % 1000000n }; });
  let spare = total - sum(rows, (r) => r.amount_cents);for (const r of [...rows].sort((a, b) => a.rest === b.rest ? a.i - b.i : a.rest > b.rest ? -1 : 1)) if (spare > 0) { r.amount_cents++;spare--; }
  return rows.map(({ name, percent, amount_cents }) => ({ name, percent, amount_cents }));
}
const whole = (owners) => owners?.length > 0 && Math.round(sum(owners, (o) => Number(o.percent) * 1e4)) === 1e6;
const got = (share) => sum(share.receipts, (r) => r.amount_cents), received = (call) => sum(call.shares, got), owed = (call) => sum(call.shares, (s) => Math.max(0, s.amount_cents - got(s)));
/** Money a call will still bring this store. A receipt counts as in the bank only once a balance from a later day exists, also after the call is finished. */
const coming = (calls, store, day) => sum(calls.filter((c) => c.status !== 'cancelled'), (c) => { const s = c.stores.find((x) => x.id === store);if (!s) return 0;const inBank = sum(c.shares, (h) => sum(h.receipts.filter((r) => r.received_on < day), (r) => r.amount_cents));return Math.round(s.amount_cents * Math.max(0, c.total_cents - inBank) / c.total_cents); });
/** Bills in the forecast that can't be trusted as they stand. A month-end insurance payment carried on as a weekly one would ask owners for it again, so it is left out and named.
    A payroll with no sure day stays in and is named. */
const lastDays = (d) => new Date(Date.parse(d) + 3 * DAY).toISOString().slice(0, 7) !== String(d).slice(0, 7);
function doubt(item, lines) {
  const l = lines.find((q) => q.item === item);
  if (/^insurance/i.test(item) && l?.repeats === 'weekly' && l.label === 'Estimate' && l.last_date && lastDays(l.last_date)) return { out: true, note: `Insurance isn’t counted. The last payment, ${usd(cents(l.last_amount))} on ${nice(l.last_date)}, looks like the month-end one, not a weekly one` };
  return null;
}
/** Days US banks move money: no weekends or Federal Reserve holidays. A holiday on a Saturday isn't moved to Friday; one on a Sunday closes Monday. */
function bankDay(d) {
  const t = new Date(d), w = t.getUTCDay(), m = t.getUTCMonth() + 1, n = t.getUTCDate(), nth = Math.ceil(n / 7), fixed = (q) => ['1-1', '6-19', '7-4', '11-11', '12-25'].includes(`${q.getUTCMonth() + 1}-${q.getUTCDate()}`);
  if (w === 0 || w === 6 || fixed(t) || w === 1 && fixed(new Date(+t - DAY))) return false;
  return !(w === 1 && (nth === 3 && (m === 1 || m === 2) || m === 5 && n > 24 || m === 9 && nth === 1 || m === 10 && nth === 2) || w === 4 && m === 11 && nth === 4);
}
/** The day to ask for money by: the last bank day on or before the day it's needed, or the next one if that has passed. */
const askDay = (d, from = '') => { let t = d;while (!bankDay(t)) t = plus(t, -1);if (t < from) for (t = from; !bankDay(t);) t = plus(t, 1);return t; };
/** When the payroll day isn't steady, the cash check counts it the day before payday. Gusto takes it up to 4 business days before payday, so this is the same check with payroll that early. */
const workBack = (d, n) => { let t = d;while (n) { t = plus(t, -1);if (bankDay(t)) n--; }return t; };
function early(check, lines) {
  const l = lines.find((q) => q.item === 'Payroll debit' && q.label === 'Unknown' && !q.date && q.needed_by?.length);if (!l || !check?.steps?.length) return null;
  const steps = check.steps.map((s) => ({ ...s, items: [...(s.items || [])] })), days = [];
  for (const d of l.needed_by) {
    const from = steps.find((s) => s.date === d), i = from ? from.items.findIndex((q) => q.item === 'Payroll debit') : -1, to = steps.find((s) => s.date >= workBack(d, 3));if (i < 0 || !to || to.date >= d) continue;
    const [pay] = from.items.splice(i, 1);if (!known(pay.amount)) return null;to.items.push(pay);days.push([to.date, d]);for (const s of steps) if (s.date >= to.date && s.date < d) s.left_cautious = (cents(s.left_cautious) - cents(pay.amount)) / 100;
  }
  return days.length ? { check: { ...check, steps }, on: days[0][0], late: days[0][1], why: l.reason || '' } : null;
}
/** One store: how far below its floor the cautious cash estimate goes, and by which day the money has to be there. */
function need({ check, lines: listed = [], floor, bills = [], until, onTheWay = 0 }) {
  if (!check || !known(check.balance) || !Array.isArray(check.steps) || !check.steps.length || check.steps.some((s) => !known(s.left_cautious))) return { unknown: true };
  const notes = new Set();let back = 0;const all = check.steps.map((s) => { const items = (s.items || []).filter((i) => { const d = doubt(i.item, listed);if (d && s.date <= until) notes.add(d.note);if (d?.out && known(i.amount)) { back += cents(i.amount);return false; }return true; });return { ...s, items, left: cents(s.left_cautious) + back }; });
  const steps = all.filter((s) => s.date <= until), first = check.steps[0].date;if (!steps.length) return { unknown: true };
  const due = bills.filter((b) => b.amount_state === 'agreed' && known(b.amount_cents) && b.due_on && b.due_on <= until).map((b) => ({ ...b, on: b.due_on < first ? first : b.due_on }));
  const days = [...new Set([...steps.map((s) => s.date), ...due.map((b) => b.on)])].sort(), by = [];let low = null, most = 0;
  for (const d of days) {
    const left = steps.filter((s) => s.date <= d).at(-1).left - sum(due.filter((b) => b.on <= d), (b) => b.amount_cents);if (!low || left < low.left) low = { date: d, left };
    const ask = Math.ceil(Math.max(0, floor - left - onTheWay) / 100) * 100;if (ask > most) { by.push({ date: d, cents: ask - most });most = ask; }
  }
  const items = new Map(), add = (name, c, d) => { const x = items.get(name) || { name, cents: 0, date: d };x.cents += c;items.set(name, x); };
  const upTo = steps.filter((x) => x.date <= low.date), detail = [];
  // A late bill is counted today, but its line keeps the day it was expected. Some bills have no line at all.
  const lineOn = (i, date) => listed.find((q) => q.item === i.item && q.date === date && q.cash_out !== false && [q.amount, q.last_amount].some((v) => known(v) && cents(v) === cents(i.amount))) || listed.find((q) => q.item === i.item && q.date === date && q.cash_out !== false);
  const lineOf = (i, date) => lineOn(i, date) || (i.expected_date ? lineOn(i, i.expected_date) : undefined);
  for (const s of upTo) for (const i of s.items) if (known(i.amount)) {
    const name = i.item === 'Payroll debit' ? 'Payroll' : i.item, l = lineOf(i, s.date);
    const said = i.status || l?.status, status = said === 'confirmed' || said === 'expected' ? said : '', ranged = status === 'expected' && known(l?.low) && known(l?.high), why = l?.reason ? `. ${l.reason}` : '';
    add(name, cents(i.amount), s.date);detail.push({ name, cents: cents(i.amount), date: s.date, status, low: ranged ? cents(l.low) : null, high: ranged ? cents(l.high) : null, from: status === 'confirmed' ? `Confirmed${why}` : status ? `Estimate${ranged ? `, ${usd(cents(l.low))} to ${usd(cents(l.high))}` : ''}${why}` : l?.amount_status === 'so far' ? `Card charges so far, ${nice(l.charges_from)} to ${nice(l.charges_to)}. More can be added` : l?.amount_status === 'week not started' ? `That week hasn’t started. Repeats the last payment${l.last_date ? `, ${nice(l.last_date)}` : ''}` : l ? `${l.label === 'Estimate' ? 'Estimate' : l.label === 'Confirmed' ? 'Date confirmed by you' : `Date from ${l.source}`}${l.last_date ? `, last paid ${nice(l.last_date)}` : ''}` : 'Estimate' });
  }
  for (const b of due.filter((x) => x.on <= low.date)) { add(b.title, b.amount_cents, b.on);detail.push({ name: b.title, cents: b.amount_cents, date: b.on, status: 'confirmed', low: null, high: null, from: 'Invoice you agreed' }); }
  // Only shown when it really adds up to the lowest point.
  const sales = sum(upTo, (s) => cents(s.deposits_estimate || 0)), other = sum(upTo, (s) => cents(s.other_spending_estimate || 0)), adds = Math.abs(cents(check.balance) + sales - other - sum(detail, (i) => i.cents) - low.left) <= 2;
  // Only said when the forecast itself tells confirmed from estimated. A bill with no range is counted at its one figure and the count is kept.
  const told = listed.some((l) => l.status === 'confirmed' || l.status === 'expected'), guess = detail.filter((d) => d.status !== 'confirmed'), at = (k) => sum(guess, (d) => d[k] ?? d.cents);
  const kinds = told ? { confirmed: sum(detail.filter((d) => d.status === 'confirmed'), (d) => d.cents), expected: sum(guess, (d) => d.cents), low: at('low'), high: at('high'), unranged: guess.filter((d) => d.low === null).length } : null;
  // Every day through the window again, with each estimated bill at its highest. The worst day can come after the lowest one.
  let over = 0, worst = 0;if (kinds) for (const d of days) {
    for (const t of steps.filter((t) => t.date === d)) for (const i of t.items) { const l = lineOf(i, t.date);if (known(i.amount) && (i.status || l?.status) === 'expected' && known(l?.low) && known(l?.high)) over += Math.max(0, cents(l.high) - cents(i.amount)); }
    worst = Math.max(worst, Math.ceil(Math.max(0, floor - (steps.filter((t) => t.date <= d).at(-1).left - sum(due.filter((b) => b.on <= d), (b) => b.amount_cents)) + over - onTheWay) / 100) * 100);
  }
  const more = Math.max(0, worst - most);
  const noRent = listed.length > 0 && !listed.some((l) => l.item === 'Rent') && !check.steps.some((s) => (s.items || []).some((i) => i.item === 'Rent'));
  return { short: most, by, low, kinds, more, noRent, sales, other, detail, adds, notes: [...notes], balance: cents(check.balance), as_of: check.as_of, stale: !!check.not_from_today, saved: known(check.saved_balance) ? cents(check.saved_balance) : null, since: ['deposits', 'payments'].map((k) => cents(check.since_balance?.[k] || 0)), read_at: check.bank_read_at || null, items: [...items.values()].sort((a, b) => b.cents - a.cents), bills: due.filter((b) => !b.call_id && b.on <= low.date).map((b) => b.item_id), onTheWay, apart: [...(check.not_counted || []).map((t) => { const l = listed.find((q) => q.item === t && q.label === 'Unknown' && q.cash_out !== false && known(q.last_amount) && q.last_date);return l ? `${t} (last paid ${usd(cents(l.last_amount))} on ${nice(l.last_date)})` : t; }), ...bills.filter((b) => !due.some((x) => x.item_id === b.item_id) && !(b.amount_state === 'agreed' && known(b.amount_cents) && b.due_on)).map((b) => `${b.title} (${b.amount_state === 'disputed' ? 'disputed' : b.amount_state !== 'agreed' ? 'not checked' : known(b.amount_cents) ? 'no due date' : 'amount not known'})`)] };
}
/** The day each part of the money is needed. Follows a typed amount: less money keeps the earliest days, extra goes on the last day. */
function byDay(parts, until, from = '') {
  const days = new Map(), add = (on, c) => { const d = askDay(on, from);if (c > 0) days.set(d, (days.get(d) || 0) + c); };
  for (const p of parts) { let left = p.cents;for (const b of p.need?.by || []) { const c = Math.min(left, b.cents);add(b.date, c);left -= c; }add(p.need?.by?.at(-1)?.date || until, left); }
  return [...days].sort(([a], [b]) => a < b ? -1 : 1).map(([date, c]) => ({ date, cents: c }));
}
/** One or two dates to send money by, with the stores named. Small amounts go with the earlier date, and everything after the second date goes with it. */
const SMALL = 25000;
function sendBy(asked, until, from) {
  const out = [];for (const d of byDay(asked, until, from)) { const at = out.at(-1);if (at && (out.length === 2 || d.cents < SMALL)) at.cents += d.cents, at.to = d.date;else out.push({ date: d.date, to: d.date, cents: d.cents }); }
  return out.map((g, i) => ({ date: g.date, cents: g.cents, stores: asked.map((r) => ({ id: r.id, name: short(r.name), cents: sum(byDay([r], until, from).filter((d) => d.date >= g.date && (!out[i + 1] || d.date < out[i + 1].date)), (d) => d.cents) })).filter((r) => r.cents) }));
}
/** The dates a saved call asks for, as they stood on the amounts screen. They are kept with each store, and always add up to the call. */
const storeDays = (s) => { const d = s.basis?.send;return Array.isArray(d) && d.length && sum(d, (q) => q.cents) === s.amount_cents ? d : [{ date: s.needed_by, cents: s.amount_cents }]; };
const callDays = (call) => { const m = new Map();for (const s of call.stores) for (const d of storeDays(s)) m.set(d.date, (m.get(d.date) || 0) + d.cents);return m.size ? [...m].sort(([a], [b]) => a < b ? -1 : 1).map(([date, c]) => ({ date, cents: c })) : [{ date: call.needed_by, cents: call.total_cents }]; };
/** One owner's part for each date. The parts add up to the owner's total and to each date's total, to the cent. */
function ownerDays(days, shares, i) { let run = 0, before = 0;return days.map((d, k) => { run += d.cents;const upTo = k === days.length - 1 ? shares[i].amount_cents : split(run, shares)[i].amount_cents, c = upTo - before;before = upTo;return { date: d.date, cents: c }; }).filter((d) => d.cents); }
/** What an owner still has to send for each date. Money received counts toward the earliest date first. */
const leftDays = (days, shares, i) => { let g = got(shares[i]);return ownerDays(days, shares, i).map((d) => { const off = Math.min(g, d.cents);g -= off;return { ...d, cents: d.cents - off }; }).filter((d) => d.cents > 0); };
const byDates = (days) => and(days.map((d) => `${usd(d.cents)} by ${nice(d.date)}`));
/** The next date of a call that isn't fully in, and how much is missing for it. */
const nextDue = (call) => { const days = callDays(call), all = call.shares.flatMap((_, i) => leftDays(days, call.shares, i)), date = all.map((d) => d.date).sort()[0];return date ? { date, cents: sum(all.filter((d) => d.date === date), (d) => d.cents) } : null; };
/** A company's stores without the ones closed for good. */
const running = (co, x) => co.stores.filter((s) => !x.checks[s.id]?.closed);
function needOf(co, x, s) {
  const got = x.checks[s.id], check = got?.check, lines = got?.lines || [], go = (c) => need({ check: c, lines, floor: s.floor_cents ?? 0, bills: x.bills.filter((b) => b.wallet_id === s.id), until: plus(x.today, x.days), onTheWay: c ? coming(co.calls, s.id, c.as_of || x.today) : 0 });
  if (got?.error) return { unknown: true };const late = go(check), e = early(check, lines), soon = e && go(e.check);if (!soon || late.unknown || soon.short === late.short) return late;
  const isLate = !!x.late?.[s.id];return { ...(isLate ? late : soon), choice: { isLate, why: e.why, soon: [e.on, soon.short], late: [e.late, late.short] } };
}
function plan(co, x, amounts = {}) {
  const until = plus(x.today, x.days), rows = running(co, x).map((s) => { const got = x.checks[s.id], n = needOf(co, x, s);return { ...s, waiting: !got, need: n, cents: amounts[s.id] ?? n.short ?? 0 }; });
  const asked = rows.filter((r) => r.cents > 0), total = sum(asked, (r) => r.cents);
  return { until, rows, asked, total, days: sendBy(asked, until, x.today), shares: whole(co.owners) && total ? split(total, co.owners) : [], unknown: rows.filter((r) => !r.waiting && r.need.unknown), waiting: rows.some((r) => r.waiting), ready: whole(co.owners) && rows.every((r) => known(r.floor_cents)) };
}
/** How much more owners would need if food and other unlisted spending ran half again as high for its first week. Never added to the amount asked for. */
function heavier(list, x) {
  const checks = Object.fromEntries(Object.entries(x.checks).map(([k, got]) => {
    const c = got?.check, from = c?.steps?.find((s) => s.other_spending_estimate > 0)?.date;if (!from) return [k, got];
    let more = 0;return [k, { ...got, check: { ...c, steps: c.steps.map((s) => { const o = s.date >= from && s.date < plus(from, 7) ? Math.round(cents(s.other_spending_estimate || 0) / 2) : 0;more += o;return { ...s, other_spending_estimate: (cents(s.other_spending_estimate || 0) + o) / 100, left_cautious: known(s.left_cautious) ? (cents(s.left_cautious) - more) / 100 : s.left_cautious }; }) } }];
  }));
  return sum(list, (co) => Math.max(0, plan(co, { ...x, checks }).total - plan(co, x).total));
}
const closed = (today) => bankDay(today) ? '' : `<p>Banks are closed today. ${nice(askDay(today, today))} is the first day money can arrive.</p>`;
const heavyHtml = (list, x) => { const c = heavier(list, x);return c ? `<p class="fcc-quiet">Not included: if food and other usual spending runs 50% higher for a week, owners would need about ${usd(c)} more.</p>` : ''; };
const hello = (n) => { const w = String(n).trim().split(/\s+/);return w.length === 2 && !/^(llc|inc\.?|trust|group|holdings|partners|company|co\.?|lp|family)$/i.test(w[1]) ? w[0] : w.join(' '); };
function message(co, call, s) {
  const days = callDays(call), i = call.shares ? call.shares.findIndex((h) => h === s || h.id && h.id === s.id) : -1, in_ = got(s), left = Math.max(0, s.amount_cents - in_), rest = i < 0 ? [] : leftDays(days, call.shares, i), dated = (l) => !l.length ? '' : l.length > 1 ? `: ${byDates(l)}` : ` by ${nice(l[0].date)}`;
  return `Hi ${hello(s.name)},\n\n${short(co.name)} ${in_ ? `has ${usd(in_)} from you and still ` : ''}needs ${usd(left)} from you${dated(rest)}.\n\nYour part is ${pct(s.percent)}, or ${usd(s.amount_cents)}, of the ${usd(call.total_cents)} the company needs${dated(days)}. It covers ${and(call.stores.map((r) => `${short(r.name)} (${usd(r.amount_cents)})`))}.\n\nThese amounts are estimates, still being checked against the bank.`;
}

// ---------- the screens ----------
const B = (act, label, cls = '', extra = '') => `<button type="button" class="fcc-btn ${cls}" data-c="${act}" ${extra}>${label}</button>`, id = (v) => `data-id="${E(v)}"`, back = (label = 'Capital calls') => B('list', '‹ ' + E(label), 'plain'), wrap = (h) => `<div class="fcc ph-no-capture">${h}</div>`, oops = (ui) => `<p class="fcc-late" role="alert">${E(ui.problem || '')}</p>`;
const CHECK = '<p class="fcc-check">These amounts are estimates, still being checked against the bank. Check each store before you ask anyone for money.</p>', on = (d, today) => d <= today ? 'today' : `by ${nice(d)}`;
const row = (act, key, title, note, value, late) => `<li><button type="button" data-c="${act}" ${id(key)}><span><b>${E(title)}</b><small class="${late ? 'fcc-late' : ''}">${E(note)}</small></span><strong>${value}</strong></button></li>`;
/** The list. A login that looks after two owners with set-up companies gets a part per owner, so their money is never added together. */
function listHtml(x, ui) {
  const who = [...new Map(x.companies.map((c) => [c.client_id, c.client_name])).entries()], several = new Set(x.companies.filter((c) => c.client_id && plan(c, x).ready).map((c) => c.client_id)).size > 1;
  const parts = several ? who.map(([key, name]) => ({ name: name || 'Another owner', ...listPart({ ...x, companies: x.companies.filter((c) => c.client_id === key) }, 'h3') })) : [listPart(x, 'h2')];
  const ahead = `<div class="fcc-acts" role="group" aria-label="How far ahead">${[7, 14].map((n) => `<button type="button" class="fcc-btn" data-c="days" data-n="${n}" aria-pressed="${x.days === n}">Next ${n} days</button>`).join('')}</div>`;
  return wrap(`${x.demo ? '<p class="fcc-quiet">Made-up companies. Nothing here is real.</p>' : ''}<h1 tabindex="-1">Capital calls</h1>${parts.some((p) => p.check) ? CHECK : ''}${several ? '' : parts[0].lead || '<p>What each company needs from its owners to keep every store above its cash floor.</p>'}
    ${ahead}
    ${oops(ui)}${several ? parts.map((p) => `<section class="fcc-client"><h2>${E(p.name)}</h2>${p.lead}${p.rest}</section>`).join('') : parts[0].rest}`);
}
function listPart(x, H) {
  const open = [], needs = [], fine = [], old = [], lost = [], todo = [], all = x.companies.map((co) => ({ co, p: plan(co, x) })), set = all.filter((a) => a.p.ready && a.p.total), busy = all.some((a) => a.p.waiting);
  for (const { co, p } of all) {
    const name = short(co.name);
    for (const c of co.calls) { const left = owed(c), due = nextDue(c);if (c.status === 'open') open.push(row('call', c.id, name, left ? `${usd(received(c))} of ${usd(c.total_cents)} received. ${usd(due.cents)} needed by ${nice(due.date)}` : 'Every part is in', left ? usd(left) + ' owed' : 'All in', left && due.date < x.today));else old.push(row('call', c.id, name, `${nice(c.created_at.slice(0, 10))}. ${c.status === 'done' ? 'Received in full' : 'Cancelled'}`, usd(c.total_cents))); }
    if (p.ready) lost.push(...p.unknown.map((r) => short(r.name)));
    if (p.waiting) needs.push(`<li class="fcc-quiet" role="status">Checking ${E(name)}…</li>`);
    else if (p.total) needs.push(row(p.ready ? 'draft' : 'setup', co.id, name, p.ready ? `${count(p.asked.length, 'store')} below the cash floor. First money needed ${on(p.days[0].date, x.today)}` : 'Add the cash floor and the owners first', usd(p.total)));
    else if (!p.ready) todo.push(row('setup', co.id, name, 'Add the cash floor and the owners', 'Set up'));
    else if (p.unknown.length < p.rows.length) fine.push(co);
  }
  const first = set.map((a) => a.p.days[0].date).sort()[0], total = sum(set, (a) => a.p.total), soon = sum(set, (a) => sum(a.p.days.filter((d) => d.date === first), (d) => d.cents)), start = set.filter((a) => a.p.days[0].date === first).sort((a, b) => b.p.days[0].cents - a.p.days[0].cents)[0], people = new Set(set.flatMap((a) => a.co.owners.map((o) => o.name.trim().toLowerCase()))).size;
  const stores = x.companies.flatMap((c) => c.stores).filter((q) => !q.shut && !x.checks[q.id]?.closed), seen = stores.filter((q) => x.checks[q.id]).length;
  const lead = busy ? `<p class="fcc-quiet" role="status">Adding up what’s needed. ${seen} of ${count(stores.length, 'store')} checked…</p>` : set.length ? `<div class="fcc-lead"><p class="fcc-big">${usd(total)} needed through ${nice(plus(x.today, x.days))}</p><p>${soon < total ? `${usd(soon)} of it is needed ${on(first, x.today)}` : `All of it is needed ${on(first, x.today)}`}, from ${count(people, 'owner')} in ${set.length === 1 ? '1 company' : set.length + ' companies'}. It keeps every store above its cash floor in a slow week of sales.</p>${closed(x.today)}${heavyHtml(x.companies.filter((c) => all.some((a) => a.co === c && a.p.ready)), x)}<div class="fcc-acts">${B('draft', 'Review and prepare the messages', 'go', id(start.co.id))}${set.length > 1 ? `<span class="fcc-quiet">Starts with ${E(stop(short(start.co.name)))} Nothing is sent.</span>` : '<span class="fcc-quiet">Nothing is sent.</span>'}</div></div>` : '';
  const box = (h, l) => l.length ? `<section><${H}>${h}</${H}><ul class="fcc-list">${l.join('')}</ul></section>` : '';
  return { check: !!set.length || busy, lead, rest: `${box('Waiting for money', open)}${box('Needs money', needs)}${box('Not set up yet', todo)}${lost.length ? `<p class="fcc-late">No answer for ${E(and(lost))}, so ${lost.length === 1 ? 'it is' : 'they are'} not in these totals.</p>` : ''}
    ${fine.length ? `<section><${H}>Above the floor</${H}><ul class="fcc-list">${fine.map((c) => row('setup', c.id, short(c.name), 'No call needed', 'Floor and owners')).join('')}</ul></section>` : ''}${!x.companies.length ? '<p class="fcc-quiet">You don’t own or co-manage a store here yet.</p>' : ''}${box('Past calls', old)}` };
}
const lines = (l) => `<ul class="fcc-lines">${l.map(([a, b, c]) => `<li><span>${E(a)}${c ? `<small>${E(c)}</small>` : ''}</span><b>${b}</b></li>`).join('')}</ul>`;
function totalsHtml(co, x, amounts) {
  const p = plan(co, x, amounts), bad = p.asked.some((r) => r.need.unknown);
  return `<section><h2>When to send it</h2>${p.total ? lines(p.days.map((d) => [d.date <= x.today ? 'Today' : `By ${nice(d.date)}`, usd(d.cents), d.stores.map((r) => `${r.name} ${usd(r.cents)}`).join(', ')])) : '<p class="fcc-quiet">Enter an amount for at least one store.</p>'}</section>
    <section><h2>Each owner’s part of ${usd(p.total)}</h2>${lines(p.shares.map((s, i) => [s.name, usd(s.amount_cents), `${pct(s.percent)}${p.days.length > 1 ? `. ${byDates(ownerDays(p.days, p.shares, i))}` : ''}`]))}<p class="fcc-quiet">From: ${E(co.owners_source)}. ${B('setup', 'Change the floor or owners', 'plain', id(co.id))}</p></section>
    ${bad ? '<p class="fcc-late">One of these stores has no cash estimate. Its amount is only what you typed.</p>' : ''}`;
}
/** Payroll with no steady day: both amounts, one press to choose. The earlier day is used until then, so the ask isn't too small. */
const pick = (r, c) => `<p class="fcc-late">Payroll has no steady day here. This store needs ${usd(c.late[1])}, or ${usd(c.soon[1])} if payroll leaves ${nice(c.soon[0])}.</p><div class="fcc-acts" role="group" aria-label="Payroll day for ${E(short(r.name))}">${[[0, c.soon], [1, c.late]].map(([k, [d, n]]) => `<button type="button" class="fcc-btn" data-c="payday" data-id="${E(r.id)}" data-late="${k}" aria-pressed="${!!k === c.isLate}">${nice(d)}: ${usd(n)}</button>`).join('')}</div>`;
/** The balance the bank gave, when it was read, and what its feed shows after that. */
function bankText(n, text) {
  const [inn, out] = n.since, split = n.saved !== null && (inn || out), at = n.read_at ? new Date(n.read_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }) : '';
  return `Bank balance ${usd(split ? n.saved : n.balance)}${n.stale ? text ? `, from ${nice(n.as_of)}, not today` : `, <b class="fcc-late">from ${nice(n.as_of)}, not today</b>` : at ? `, read today at ${text ? at : E(at)}` : ', read today'}.${split ? ` Since then the bank shows ${and([inn ? `${usd(inn)} in` : '', out ? `${usd(out)} out` : ''].filter(Boolean))}.` : ''}`;
}
/** Which of a store's bills are known and which are estimates. Says nothing when the forecast doesn't tell them apart. */
const kindsHtml = (n) => { const k = n.kinds;if (!k || !(k.confirmed || k.expected || n.more)) return '';return `<p>Through ${nice(n.low.date)}: ${[k.confirmed ? `confirmed bills ${usd(k.confirmed)}` : 'no confirmed bills', k.expected ? `estimated bills about ${usd(k.expected)}${k.high > k.low ? ` (${usd(k.low)} to ${usd(k.high)})` : ''}` : ''].filter(Boolean).join(', ')}.${n.more ? ` If every estimated bill in the days ahead comes in at its highest, the store would need ${usd(n.more)} more.` : ''}</p>`; };
const sumUp = (p) => p.total ? `${usd(p.total)} from ${count(p.shares.length, 'owner')}` : 'No amount yet';
function draftHtml(co, x, ui) {
  const p = plan(co, x, ui.amounts), apart = p.rows.filter((r) => r.need.apart?.length);
  const store = (r) => { const n = r.need, f = E(short(r.name));return `<li><label><span><b>${f}</b><small>${n.unknown ? 'No cash estimate for this store' : `Lowest point ${usd(n.low.left)} on ${nice(n.low.date)}. Floor ${usd(r.floor_cents)}`}</small></span><input inputmode="decimal" name="${E(r.id)}" aria-label="Amount for ${f}" value="${E(ui.typing?.[r.id] ?? (r.cents ? (r.cents / 100).toLocaleString('en-US') : ''))}" placeholder="0"></label>${n.unknown ? '' : `<p class="fcc-quiet">${bankText(n)}${n.adds ? ` Plus ${usd(n.sales)} in expected sales` : ''}${n.items.length ? `${n.adds ? ', less' : ' Due by then:'} ${E(and([...n.items.map((i) => `${i.name} ${usd(i.cents)}`), ...(n.adds && n.other ? [`${usd(n.other)} other spending`] : [])]))}` : n.adds && n.other ? `, less ${usd(n.other)} other spending` : ''}${n.adds || n.items.length ? '.' : ''}${n.onTheWay ? ` ${usd(n.onTheWay)} from another call isn’t in that balance yet, and is already taken off.` : ''}</p>${kindsHtml(n)}${n.notes.map((t) => `<p class="fcc-late">${E(t)}.</p>`).join('')}${n.choice ? pick(r, n.choice) : ''}<div>${B('store', 'Check how this adds up', 'plain', id(r.id))}</div>`}</li>`; };
  return wrap(`${back()}<h1 tabindex="-1">Money for ${E(short(co.name))}</h1>${CHECK}<form data-c-form="start"><div class="fcc-lead"><p class="fcc-big" data-sumup>${sumUp(p)}</p><div class="fcc-acts"><button class="fcc-btn go" ${p.total ? '' : 'disabled'}>Save and see the messages</button><span class="fcc-quiet">Nothing is sent.</span></div>${oops(ui)}</div>${closed(x.today)}${heavyHtml([co], x)}<p>Change any amount. The parts below follow.</p><ul class="fcc-stores">${p.rows.map(store).join('')}</ul><div data-totals>${totalsHtml(co, x, ui.amounts)}</div>
    ${apart.length ? `<section><h2>Not in these amounts</h2><p class="fcc-quiet">No reliable date or amount yet. Add money above if one is coming.</p>${lines(apart.map((r) => [short(r.name), '', r.need.apart.join(', ')]))}</section>` : ''}
    </form>`);
}
/** One store's amount, line by line, so it can be checked against the bank. */
function storeHtml(co, x, ui) {
  const r = plan(co, x, ui.amounts).rows.find((q) => q.id === ui.store), n = r.need, ask = n.short ? n.short : 0, minus = (c) => '−' + usd(c);
  return wrap(`${B('amounts', '‹ Money for ' + E(short(co.name)), 'plain')}<h1 tabindex="-1">How ${E(short(r.name))} adds up</h1>${CHECK}${n.notes.map((t) => `<p class="fcc-late">${E(t)}.</p>`).join('')}${n.choice ? pick(r, n.choice) + (n.choice.why ? `<p class="fcc-quiet">What the bank shows: ${E(n.choice.why)}.</p>` : '') : ''}${kindsHtml(n)}
    <section><h2>Cash through ${nice(n.low.date)}, the lowest day</h2>${lines([['In the bank', usd(n.balance), bankText(n, true)], ...(n.adds ? [['Expected sales deposits', '+' + usd(n.sales), 'The cautious figure: a slow week from the last 8']] : []), ...n.detail.map((i) => [i.status === 'expected' ? `${i.name}, estimate` : i.name, (i.status === 'expected' ? 'about ' : '') + minus(i.cents), `${nice(i.date)}. ${i.from}`]), ...(n.adds && n.other ? [['Other usual spending', minus(n.other), 'Estimate, for food and anything that isn’t a listed bill. It can include payments to your own other companies']] : []), ['Lowest point', usd(n.low.left), n.adds ? '' : 'From the cash check. The lines above don’t add up to it exactly']])}</section>
    <section><h2>What the store needs</h2>${lines([['Cash floor', usd(r.floor_cents ?? 0)], ['Lowest point', usd(n.low.left)], ...(n.onTheWay ? [['Coming from another call', usd(n.onTheWay)]] : []), ['Needed from owners', usd(ask), ask ? 'Rounded up to a whole dollar' : 'Already above the floor']])}</section>
    ${n.noRent ? `<p>No rent is listed through ${nice(plus(x.today, x.days))}. Check that it’s already paid.</p>` : ''}${n.apart?.length ? `<section><h2>Not in this amount</h2><p>${E(n.apart.join(', '))}</p><p class="fcc-quiet">No reliable date or amount yet.</p></section>` : ''}<div class="fcc-acts">${B('amounts', 'Back to the amounts', 'go')}</div>`);
}
function setupHtml(co, x, ui) {
  const f = ui.form, total = sum(f.owners, (o) => Number(o.percent) || 0);
  return wrap(`${back()}<h1 tabindex="-1">${E(short(co.name))}</h1><form data-c-form="setup"><section><h2>Lowest cash each store should have</h2><ul class="fcc-stores">${running(co, x).map((s) => `<li><label><span><b>${E(short(s.name))}</b></span><input inputmode="decimal" name="floor-${E(s.id)}" aria-label="Cash floor for ${E(short(s.name))}" value="${E(f.floors[s.id] ?? '')}" placeholder="Amount"></label></li>`).join('')}</ul></section>
    <section><h2>Owners and their shares</h2>${f.owners.map((o, i) => `<div class="fcc-owner"><label>Name<input name="name-${i}" maxlength="80" autocomplete="off" value="${E(o.name)}"></label><label>Percent<input name="percent-${i}" inputmode="decimal" autocomplete="off" value="${E(o.percent)}"></label></div>`).join('')}<div class="fcc-acts">${B('owner', 'Add another owner')}<span data-sum>${sumText(total)}</span></div></section>
    <section><h2>Where the shares come from</h2><label class="fcc-one">The signed document, or who confirmed it<input name="source" maxlength="200" autocomplete="off" value="${E(f.source)}"></label></section>${oops(ui)}<div class="fcc-acts"><button class="fcc-btn go">Save</button></div></form>`);
}
const sumText = (t) => Math.abs(t - 100) < 1e-6 ? 'Adds up to 100%' : `Adds up to ${Number(t.toFixed(4))}%. It has to be 100%`;
function callHtml(co, call, x, ui) {
  const left = owed(call), due = nextDue(call), days = callDays(call), on = call.status === 'open', any = received(call) > 0, fresh = on && ui.fresh === call.id, next = fresh ? call.shares.find((s) => !ui.sent?.includes(s.id)) : null;
  const who = (s) => { const g = got(s), o = Math.max(0, s.amount_cents - g), over = g - s.amount_cents;return `<li><div class="fcc-who"><span><b>${E(s.name)}</b><small>${pct(s.percent)}, ${usd(s.amount_cents)}${days.length > 1 ? `. ${byDates(ownerDays(days, call.shares, call.shares.indexOf(s)))}` : ''}</small></span><strong class="${o ? '' : 'fcc-in'}">${o ? usd(o) + ' owed' : over > 0 ? `In, ${usd(over)} over` : 'All in'}</strong></div>
    ${s.receipts.map((r) => `<p class="fcc-quiet">${usd(r.amount_cents)} received ${nice(r.received_on)} ${on ? B('undo', 'Take this back', 'plain', id(r.id)) : ''}</p>`).join('')}${on && o ? `${fresh ? `<p class="fcc-msg">${E(message(co, call, s))}</p>` : ''}<div class="fcc-acts">${fresh ? B('copy', ui.sent?.includes(s.id) ? 'Copied' : 'Copy this message', next === s ? 'go' : '', id(s.id)) + B('receive', 'Record money received', 'plain', id(s.id)) : B('receive', 'Record money received', '', id(s.id)) + B('copy', ui.copied === s.id ? 'Copied' : 'Copy a message', 'plain', id(s.id))}${B('owner-page', 'Preview their page', 'plain', id(s.id))}</div>` : ''}</li>`; };
  return wrap(`${back()}<h1 tabindex="-1">${call.status === 'cancelled' ? `Cancelled call for ${usd(call.total_cents)}` : `${usd(received(call))} of ${usd(call.total_cents)} received`}</h1><p>${E(stop(short(co.name)))} ${days.length > 1 ? `It needs ${byDates(days)}` : `Needed by ${nice(days[0].date)}`}.${on && left && due.date < x.today ? ` <b class="fcc-late">${usd(due.cents)} was needed by ${nice(due.date)} and isn’t in.</b>` : ''}</p>${on && left ? CHECK : ''}${fresh ? '<p>The call is saved. Nothing was sent. Copy each owner’s message and send it yourself.</p>' : ''}${oops(ui)}
    ${on && !left ? `<div class="fcc-acts">${B('finish', 'Finish this call', 'go', 'data-to="done"')}</div>` : ''}<section><h2>Owners</h2><ul class="fcc-cards">${call.shares.map(who).join('')}</ul>${ui.copyText ? `<label class="fcc-one">Copying didn’t work. Select this instead.<textarea readonly rows="5">${E(ui.copyText)}</textarea></label>` : ''}</section>
    <section><h2>Where it goes</h2>${lines(call.stores.map((s) => [short(s.name), usd(s.amount_cents), [storeDays(s).length > 1 ? byDates(storeDays(s)) : `By ${nice(storeDays(s)[0].date)}`, ...(s.basis?.items || []).slice(0, 6).map((i) => `${i.name} ${usd(i.cents)}`)].join(', ')]))}</section>
    <p class="fcc-quiet">Shares from: ${E(call.owners_source)}. ${on && !any ? B('finish', 'Cancel this call', 'plain', 'data-to="cancelled"') : !on ? B('finish', 'Open it again', 'plain', 'data-to="open"') : ''}</p>`);
}
/** The page one owner would see: their part, why it's needed and the bills behind it, for this company only. No store balances and nothing about the other owners. A preview. It makes no link, sends nothing and has no way to pay. */
function ownerHtml(co, call, s) {
  const days = callDays(call), i = call.shares.indexOf(s), rest = leftDays(days, call.shares, i), left = Math.max(0, s.amount_cents - got(s)), firm = E(short(co.name));
  const why = (r) => { const items = r.basis?.items || [];return `<section><h2>${E(short(r.name))} needs ${usd(r.amount_cents)}</h2>${items.length ? `<p class="fcc-quiet">Bills coming up</p>${lines(items.map((q) => [q.name, usd(q.cents), q.date ? nice(q.date) : '']))}` : '<p>No bills are listed for this store.</p>'}</section>`; };
  return wrap(`${B('back', '‹ Back to the call', 'plain')}<p class="fcc-preview"><b>This is a preview of ${E(s.name)}’s page.</b> There is no link to it, and nothing was sent. It leaves out store balances and the other owners’ parts.</p>
    <article class="fcc-page"><h1 tabindex="-1">${left ? `${firm} needs ${usd(rest[0].cents)} from you by ${nice(rest[0].date)}` : `Your part for ${firm} is in`}</h1>${rest.length > 1 ? `<p>Then ${byDates(rest.slice(1))}.</p>` : ''}<p>Your part is ${pct(s.percent)} of ${usd(call.total_cents)}, or ${usd(s.amount_cents)}.${got(s) ? ` ${usd(got(s))} is in${left ? `, so ${usd(left)} is left` : ''}.` : ''}</p>
    ${left ? '<p class="fcc-check">These amounts are estimates, still being checked against the bank.</p>' : ''}<p>The money keeps each store above the lowest cash it should have. Cash on hand and expected sales cover the rest of these bills.</p>${call.stores.map(why).join('')}
    <p class="fcc-quiet">Shares from: ${E(call.owners_source)}. This page only shows ${firm}. You can’t pay or change anything here.</p></article>`);
}
const receiveHtml = (s, x, ui) => wrap(`${B('back', '‹ Back to the call', 'plain')}<h1 tabindex="-1">Money from ${E(s.name)}</h1><p>${usd(Math.max(0, s.amount_cents - got(s)))} is still owed. This is a note for your records. It doesn’t move money.</p><form data-c-form="receive"><label class="fcc-one">Amount received<input name="amount" inputmode="decimal" autocomplete="off" value="${E(ui.keep?.amount ?? ((Math.max(0, s.amount_cents - got(s))) / 100).toFixed(2))}"></label><label class="fcc-one">Day it reached the bank<input type="date" name="on" required max="${x.today}" value="${E(ui.keep?.on ?? x.today)}"></label>${oops(ui)}<div class="fcc-acts"><button class="fcc-btn go">Save</button></div></form>`);

const SAY = { SIGN_IN: 'Please sign in again.', NOT_ALLOWED: 'Only the owner or a co-admin can do this.', NOT_100: 'The shares have to add up to exactly 100%.', OWNERS_NEEDED: 'Add the owners first.', OWNER_INVALID: 'Give every owner a name and a percent.', OWNER_TWICE: 'The same owner is listed twice.', SOURCE_NEEDED: 'Say where the shares come from.', SPLIT_CHANGED: 'The owners were changed while this was open. Go back and check the parts again.', BILL_TAKEN: 'One of these invoices is already on another call. Go back and look again.', BILL_CHANGED: 'One of these invoices has changed. Go back and look again.', AMOUNT_INVALID: 'Enter an amount above zero.', DATE_INVALID: 'Check the date.', CALL_FINISHED: 'This call is already finished.', STILL_OWED: 'Some money is still owed.', MONEY_RECEIVED: 'Money has come in for this call, so it can’t be cancelled.' };
const plainError = (e) => { const code = Object.keys(SAY).find((k) => String(e?.message).includes(k));return Error(code ? SAY[code] : e?.code === 'PGRST202' ? 'Capital calls isn’t switched on yet.' : 'That didn’t work. Nothing was changed as far as we can tell. Try again.'); };

/** api: view() and save(name, args) both answer the saved state; check(store) answers {check, closed}. */
function mount(host, { api, today, demo = false, uuid = () => crypto.randomUUID() }) {
  const x = { today: today(), days: DAYS, demo, companies: [], bills: [], checks: {} }, ui = { at: 'list', amounts: {}, typing: {}, problem: '' };let scope = null, ticket = 0, busy = false, loaded = 0, line = [], going = 0, away = false, finished = () => {}, reading = null;
  const co = () => x.companies.find((c) => c.id === ui.id || c.calls.some((k) => k.id === ui.id)), call = () => co()?.calls.find((k) => k.id === ui.id), share = () => call()?.shares.find((s) => s.id === ui.share);
  const html = () => { const c = co();return ui.at === 'draft' && c ? draftHtml(c, x, ui) : ui.at === 'store' && c ? storeHtml(c, x, ui) : ui.at === 'setup' && c ? setupHtml(c, x, ui) : ui.at === 'receive' && share() ? receiveHtml(share(), x, ui) : ui.at === 'owner' && share() ? ownerHtml(c, call(), share()) : ui.at === 'call' && call() ? callHtml(c, call(), x, ui) : listHtml(x, ui); };
  const paint = (move) => { host.innerHTML = html();if (move) { window.scrollTo?.(0, 0);host.querySelector('h1')?.focus({ preventScroll: true }); } };
  const show = (at, o = {}) => { Object.assign(ui, { at, problem: '', copied: '', copyText: '', keep: null }, o);paint(true); };
  const take = (v) => { x.companies = (v.companies || []).filter((c) => c.stores.length && (!scope || c.id === scope || c.stores.some((s) => s.id === scope)));x.bills = v.bills || []; };
  /** Checks the stores still in line, never more than three at once, even after a refresh. Nothing new starts while the person is on another page; the rest is picked up when they come back. */
  const check = async () => { const mine = ticket, s = line.shift();going++;let a;try { a = await api.check(s); } catch { a = { error: true }; }going--;if (mine === ticket) { x.checks[s] = a;if (ui.at === 'list') paint(); }run(); };
  const run = () => { while (!away && going < 3 && line.length) check();if (!going && !line.length) finished(); };
  /** One read for every store, shared by a refresh that comes while it is still on its way. */
  const readAll = () => { if (!reading) { const now = reading = api.checkAll();const clear = () => { if (reading === now) reading = null; };now.then(clear, clear); }return reading; };
  const refresh = async () => {
    const mine = ++ticket;line = [];x.today = today();loaded = Date.now();if (!x.companies.length) host.innerHTML = wrap('<h1 tabindex="-1">Capital calls</h1><p role="status">Checking your stores…</p>');
    // The store figures are the slow read. It starts beside the list of companies, not after it.
    const ahead = api.checkAll ? readAll() : null;ahead?.catch(() => {});
    try { const v = await api.view();if (mine !== ticket) return;take(v);x.checks = {};if (ui.at === 'list') paint();
      const ids = x.companies.flatMap((c) => c.stores.map((s) => s.id));
      if (api.checkAll && ids.length > 1) {
        let each;try { each = await (ahead || readAll()); } catch (e) { if (mine !== ticket) return;if (ui.at === 'list') throw e;loaded = 0;each = () => ({ error: true }); }
        if (mine !== ticket) return;if (each) { for (const id of ids) x.checks[id] = each(id);if (ui.at === 'list') paint();return; }
      }
      line = ids;await new Promise((r) => { finished = r;run(); });
    } catch (e) { if (mine !== ticket) return;loaded = 0;host.innerHTML = wrap(`<h1 tabindex="-1">Capital calls</h1><p class="fcc-late" role="alert">${E(plainError(e).message)}</p><div class="fcc-acts">${B('again', 'Try again')}</div>`); }
  };
  const save = async (name, args, then) => { if (busy) return;busy = true;host.querySelectorAll('button').forEach((b) => { b.disabled = true; });ui.problem = '';try { take(await api.save(name, args));busy = false;then(); } catch (e) { busy = false;ui.problem = plainError(e).message;paint(); } };
  const keepForm = () => { const f = host.querySelector('[data-c-form=setup]');if (f) { const d = Object.fromEntries(new FormData(f));for (const s of running(co(), x)) ui.form.floors[s.id] = d['floor-' + s.id];ui.form.owners = ui.form.owners.map((_, i) => ({ name: d['name-' + i], percent: d['percent-' + i] }));ui.form.source = d.source; } };
  const wrong = (e) => { ui.problem = e.message;paint(); };
  const acts = {
    again: refresh, list: () => show('list'), back: () => show('call'), days: (b) => { x.days = +b.dataset.n;paint(); }, call: (b) => show('call', { id: b.dataset.id }), receive: (b) => show('receive', { share: b.dataset.id, key: uuid() }), 'owner-page': (b) => show('owner', { share: b.dataset.id }),
    payday: (b) => { const k = b.dataset.id;x.late = { ...x.late, [k]: b.dataset.late === '1' };for (const o of [ui.amounts, ui.typing]) delete o[k];paint();host.querySelector(`[data-c=payday][data-id="${k}"][aria-pressed=true]`)?.focus(); }, store: (b) => show('store', { store: b.dataset.id }), amounts: () => show('draft'), draft: (b) => show('draft', { id: b.dataset.id, amounts: {}, typing: {}, key: uuid() }),
    setup: (b) => { ui.id = b.dataset.id;const c = co(), own = c.owners.map((o) => ({ name: o.name, percent: String(Number(o.percent)) }));while (own.length < 2) own.push({ name: '', percent: '' });show('setup', { form: { floors: Object.fromEntries(c.stores.map((s) => [s.id, known(s.floor_cents) ? String(s.floor_cents / 100) : ''])), owners: own, source: c.owners_source || '' } }); },
    owner: () => { keepForm();if (ui.form.owners.length < 20) ui.form.owners.push({ name: '', percent: '' });paint();host.querySelector(`[name="name-${ui.form.owners.length - 1}"]`)?.focus(); },
    undo: (b) => save('capital_take_back_receipt', { p_id: b.dataset.id }, paint), finish: (b) => save('capital_finish_call', { p_id: ui.id, p_status: b.dataset.to }, () => show('call')),
    copy: async (b) => { const s = call().shares.find((h) => h.id === b.dataset.id), t = message(co(), call(), s);try { await navigator.clipboard.writeText(t);ui.copied = s.id;ui.sent = [...(ui.sent || []), s.id];ui.copyText = ''; } catch { ui.copied = '';ui.copyText = t; }paint(); },
  };
  const forms = {
    setup: () => { keepForm();const f = ui.form, own = f.owners.filter((o) => String(o.name).trim() || String(o.percent).trim());let floors;
      try { floors = running(co(), x).map((s) => { const c = typed(f.floors[s.id], 'the cash floor');if (c === null) throw Error(`Enter the lowest cash for ${short(s.name)}. Use 0 if it has none.`);return { wallet_id: s.id, floor_cents: c }; });if (own.some((o) => !String(o.name).trim() || !/^\d{1,3}(\.\d{1,4})?$/.test(String(o.percent).trim()) || !(Number(o.percent) > 0))) throw Error(SAY.OWNER_INVALID);if (!whole(own)) throw Error(SAY.NOT_100);if (!f.source.trim()) throw Error(SAY.SOURCE_NEEDED); } catch (e) { return wrong(e); }
      save('capital_save_setup', { p_company: co().id, p_floors: floors, p_owners: own.map((o) => ({ name: o.name.trim(), percent: String(o.percent).trim() })), p_source: f.source.trim() }, () => show('list')); },
    start: (f) => { const c = co();try { readAmounts(f); } catch (e) { return wrong(e); }const p = plan(c, x, ui.amounts);if (!p.total) return wrong(Error('Enter an amount for at least one store.'));
      save('capital_start_call', { p_id: ui.key, p_company: c.id, p_stores: p.asked.map((r) => { const send = p.days.flatMap((d) => d.stores.filter((q) => q.id === r.id).map((q) => ({ date: d.date, cents: q.cents })));return { wallet_id: r.id, amount_cents: r.cents, needed_by: send[0].date, basis: r.need.unknown ? { send } : { send, balance_cents: r.need.balance, as_of: r.need.as_of, floor_cents: r.floor_cents, lowest_cents: r.need.low.left, lowest_on: r.need.low.date, items: r.need.items } }; }), p_shares: p.shares.map((s) => ({ name: s.name, amount_cents: s.amount_cents })), p_bills: p.asked.flatMap((r) => r.need.bills || []) }, () => show('call', { id: ui.key, fresh: ui.key, sent: [] })); },
    receive: (f) => { const d = Object.fromEntries(new FormData(f));ui.keep = d;let c;try { c = typed(d.amount);if (!c) throw Error(SAY.AMOUNT_INVALID); } catch (e) { return wrong(e); }save('capital_record_receipt', { p_id: ui.key, p_share: ui.share, p_amount_cents: c, p_received_on: d.on }, () => show('call')); },
  };
  const readAmounts = (f) => { ui.typing = Object.fromEntries(new FormData(f));const next = {};for (const [k, v] of Object.entries(ui.typing)) next[k] = typed(v) ?? 0;ui.amounts = next; };
  host.onclick = (e) => { const b = e.target.closest('[data-c]');if (b && !busy) return acts[b.dataset.c]?.(b); };
  host.onsubmit = (e) => { e.preventDefault();if (!busy) forms[e.target.dataset.cForm]?.(e.target); };
  host.oninput = (e) => { const f = e.target.form;if (f?.dataset.cForm === 'start') { try { readAmounts(f);host.querySelector('[data-totals]').innerHTML = totalsHtml(co(), x, ui.amounts);host.querySelector('[data-sumup]').textContent = sumUp(plan(co(), x, ui.amounts));host.querySelector('.go').disabled = !plan(co(), x, ui.amounts).total; } catch { host.querySelector('.go').disabled = true; } }else if (f?.dataset.cForm === 'setup' && /^percent/.test(e.target.name)) f.querySelector('[data-sum]').textContent = sumText(sum([...f.querySelectorAll('[name^=percent]')], (i) => Number(i.value) || 0)); };
  /** Opens the page for one wallet, or for every company when scope is empty. */
  return { ui, x, refresh, leave: () => { away = true; }, open: (next) => { away = false;if (next !== scope || !loaded || Date.now() - loaded > 3e5) { if (next !== scope) { x.companies = [];ui.at = 'list'; }scope = next;if (ui.at === 'list' || !x.companies.length) return refresh(); }run(); }, forget: () => { ticket++;line = [];reading = null;loaded = 0;x.companies = [];x.checks = {};ui.at = 'list';host.innerHTML = ''; } };
}

// ---------- made-up companies for ?capital=demo and the tests ----------
function demo(today) {
  const st = (sid, name, floor) => ({ id: sid, name, floor_cents: floor }), steps = (start, list) => { let left = start;return list.map(([n, item, amount, sales]) => ({ date: plus(today, n), items: item ? [{ item, amount }] : [], deposits_estimate: sales + 200, other_spending_estimate: 200, left_cautious: Math.round((left += sales - (item ? amount : 0)) * 100) / 100 })); };
  const check = (balance, list, x = {}) => ({ balance, as_of: today, not_from_today: false, steps: steps(balance, list), not_counted: ['Sales tax'], ...x });
  const v = { bills_ready: true, bills: [{ item_id: 'b1', wallet_id: 's1', title: 'Oven repair', vendor: 'Sample Repair', amount_cents: 84050, due_on: plus(today, 6), amount_state: 'agreed', call_id: null }, { item_id: 'b2', wallet_id: 's2', title: 'Sign repair', vendor: 'Sample Signs', amount_cents: null, due_on: null, amount_state: 'unchecked', call_id: null }], companies: [
    { id: 'c1', name: 'Sample Holdings', holding: true, owners: [{ name: 'Avery Stone', percent: 40 }, { name: 'Jordan Lee', percent: 35 }, { name: 'Riley Chen', percent: 25 }], owners_source: 'Sample agreement', stores: [st('s1', 'Lakeview', 500000), st('s2', 'Northside', 500000), st('s3', 'Eastgate', 500000), st('s5', 'Parkside', 500000)], calls: [] },
    { id: 'c2', name: 'Harbor Street LLC', holding: false, owners: [], owners_source: null, stores: [st('s4', 'Harbor', null)], calls: [] }] };
  const checks = { s1: check(6200, [[1, 'Rent', 5400, 900], [5, 'Payroll debit', 3100, 2600], [8, 'Royalties', 1150, 1900], [12, 'Payroll debit', 3100, 2700]]), s2: check(4100, [[2, 'Insurance', 640, 1500], [5, 'Payroll debit', 2900, 2100], [9, 'Rent', 4800, 2300]]), s3: check(14800, [[1, 'Rent', 4100, 1200], [5, 'Payroll debit', 2700, 2900]]), s5: check(6300, [[1, 'Rent', 1900, 700], [2, 'Royalties', 1100, 500], [3, '', 0, 600], [4, '', 0, 600], [5, '', 0, 600], [6, 'Payroll debit', 2400, 600], [7, '', 0, 900], [8, '', 0, 900]]), s4: check(3900, [[3, 'Payroll debit', 2300, 1700], [6, 'Rent', 4100, 1100]]) };
  const listed = { s2: [{ item: 'Sales tax', label: 'Unknown', last_amount: 412.6, last_date: plus(today, -20), cash_out: true }], s1: [{ item: 'Rent', date: plus(today, 1), label: 'On file', source: 'Lease, page 2', last_amount: 5400, last_date: plus(today, -30), cash_out: true, status: 'confirmed', reason: 'Lease, page 2' }, { item: 'Payroll debit', date: plus(today, 5), last_amount: 3100, last_date: plus(today, -2), cash_out: true, label: 'Estimate', status: 'expected', low: 2700, high: 3500, reason: 'Hours worked last week' }], s5: [{ item: 'Payroll debit', label: 'Unknown', date: null, reason: 'The last debits were on a Monday, a Thursday and a Friday', needed_by: [plus(today, 6)], cash_out: true }] };
  const copy = () => JSON.parse(JSON.stringify(v)), find = (k) => v.companies.flatMap((c) => c.calls).find((c) => c.id === k), part = (k) => v.companies.flatMap((c) => c.calls).flatMap((c) => c.shares).find((s) => s.id === k);
  const save = { capital_save_setup: (a) => { const c = v.companies.find((q) => q.id === a.p_company);c.owners = a.p_owners.map((o) => ({ ...o, percent: Number(o.percent) }));c.owners_source = a.p_source;for (const f of a.p_floors) c.stores.find((s) => s.id === f.wallet_id).floor_cents = f.floor_cents; },
    capital_start_call: (a) => { const c = v.companies.find((q) => q.id === a.p_company), total = sum(a.p_stores, (s) => s.amount_cents);c.calls.unshift({ id: a.p_id, status: 'open', needed_by: a.p_stores.map((s) => s.needed_by).sort()[0], total_cents: total, created_at: today, owners_source: c.owners_source, stores: a.p_stores.map((s) => ({ ...s, id: s.wallet_id, name: c.stores.find((q) => q.id === s.wallet_id).name })), shares: split(total, c.owners).map((s, i) => ({ ...s, id: a.p_id + '-' + i, receipts: [] })) });for (const b of v.bills) if (a.p_bills.includes(b.item_id)) b.call_id = a.p_id; },
    capital_record_receipt: (a) => { part(a.p_share).receipts.push({ id: a.p_id, amount_cents: a.p_amount_cents, received_on: a.p_received_on }); }, capital_take_back_receipt: (a) => { for (const c of v.companies) for (const k of c.calls) for (const s of k.shares) s.receipts = s.receipts.filter((r) => r.id !== a.p_id); },
    capital_finish_call: (a) => { find(a.p_id).status = a.p_status;if (a.p_status === 'cancelled') for (const b of v.bills) if (b.call_id === a.p_id) b.call_id = null; } };
  return { view: async () => copy(), check: async (s) => ({ check: checks[s], lines: listed[s] || [], closed: false }), save: async (name, a) => { save[name](a);return copy(); } };
}

// ---------- wallet.html ----------
/** A name that closes a sentence: "Sample Holdings Inc." keeps its one period. */
const stop = (name) => { const n = String(name || '').trim();return /[.!?]$/.test(n) ? n : n + '.'; };
/** Only stores are asked for a cash floor. A store already known to be closed is marked, so it is not counted among the stores being checked. A group or company record that comes back standing as its own store is left out, and so is a company left with no store. `wallets` is the list the person can open; when it is empty nothing is judged. */
const storesOnly = (v, wallets, shut) => { const kind = new Map((wallets || []).map((w) => [w.id, w.wallet_type]));if (!kind.size) return v;
  const isStore = (s) => kind.has(s.id) && !['management', 'holding'].includes(kind.get(s.id));
  return { ...v, companies: (v.companies || []).map((c) => ({ ...c, stores: (c.stores || []).filter(isStore).map((q) => shut?.(q.id) ? { ...q, shut: true } : q) })).filter((c) => c.stores.length) }; };
const live = {
  view: async () => storesOnly(await live.save('capital_view', {}), typeof WALLETS === 'undefined' ? [] : WALLETS, window.FranPortfolio?.isShut),
  save: async (name, args) => { const { data, error } = await sb.rpc(name, args);if (error) throw error;return data; },
  ask: async (body) => {
    const { data: { session } } = await sb.auth.getSession();if (!session) throw Error('SIGN_IN');
    const r = await fetch(SUPABASE_URL + '/functions/v1/wallet-finance', { method: 'POST', signal: AbortSignal.timeout(6e4), headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ action: 'get_coming_up', days: DAYS, ...body }) }), a = await r.json().catch(() => null);
    if (!r.ok || !a) throw Error('CHECK');return a;
  },
  check: async (store) => {
    const a = await live.ask({ wallet_id: store });if (a.closed_stores?.length) return { closed: true };
    // A part that could not be read may be a missing bill. Better no estimate than one that is too low.
    if (a.unavailable?.length || !a.cash_check?.[0]) return { error: true };return { check: a.cash_check[0], lines: a.lines || [], closed: false };
  },
  /** Every store in one answer, which is far lighter than one answer per store. Null when the server can't do that yet; then it isn't asked again. */
  checkAll: async () => { if (live.old) return null;const a = await live.ask({ detail: 'full' });if (a.answer_version !== 2) { live.old = true;return null; }return eachStore(a); },
};
/** One store's part of an answer for every store. A store that is missing, unread or without daily steps gets no estimate. A login with two owners gets one answer per owner; a store only ever uses its own rows. */
const eachStore = (a) => (store) => {
  const parts = [a, ...(a.separate_clients ? a.clients || [] : []).flatMap((c) => [c, c.answer || {}])], mine = (key) => parts.flatMap((p) => p[key] || []).filter((r) => r.wallet_id === store), check = mine('cash_check')[0];
  if (mine('closed_stores').length) return { closed: true };
  if (mine('unavailable').length || !check?.steps?.length) return { error: true };return { check, lines: mine('lines'), closed: false };
};
function attach() {
  const main = document.querySelector('#view-wallet .main'), nav = document.getElementById('release-nav');if (!main || !nav) return;
  const isDemo = new URLSearchParams(location.search).get('capital') === 'demo', today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), person = () => typeof ME === 'undefined' ? null : ME?.id || null;
  const wallet = () => typeof WALLET_ID === 'undefined' ? null : WALLET_ID, own = () => (typeof WALLETS === 'undefined' ? [] : WALLETS).filter((w) => !w.access_role && !w.team_role), here = () => own().find((w) => w.id === wallet());
  const theirs = () => !!person() && own().length > 0 && (wallet() === 'all' || !!here()), scope = () => isDemo || wallet() === 'all' || here()?.wallet_type === 'management' ? null : wallet();
  const page = document.createElement('div'), button = document.createElement('button');page.className = 'page';page.id = 'page-capital';main.append(page);button.type = 'button';button.className = 'nav-item release-nav';button.dataset.page = 'capital';button.innerHTML = '<span>Capital calls</span>';button.hidden = true;
  const view = mount(page, { api: isDemo ? demo(today()) : live, today, demo: isDemo });let who = null, at = null;
  const old = window.switchTab;window.switchTab = function (route, ...a) { if (route === 'capital' && !theirs()) route = 'dashboard';at = route;old(route, ...a);if (route === 'capital') view.open(scope());else view.leave(); };
  button.onclick = () => { if (view.ui.at !== 'list' && view.x.companies.length) { view.ui.at = 'list';view.refresh(); }window.switchTab('capital'); };
  window.addEventListener('fran:location', () => setTimeout(() => {
    const spot = nav.querySelector('[data-page=banking]');if (spot && spot.nextElementSibling !== button) spot.after(button);button.hidden = !theirs();
    if (who !== person()) { who = person();view.forget(); }if (at === 'capital') { if (theirs()) view.open(scope());else window.switchTab('dashboard'); }
    if (isDemo && theirs() && !attach.shown) { attach.shown = true;setTimeout(() => window.switchTab('capital'), 50); }
  }));
}
window.FranCapital = { mount, demo, core: { storesOnly, stop, eachStore, bankDay, split, need, heavier, byDay, sendBy, plan, coming, message, typed, whole, listHtml, callDays, ownerDays, leftDays } };attach();
})();
