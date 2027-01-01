/* Three kinds of office work the new Today and Work (fran-work.js) can prepare: supply budgets and orders, sales reports for landlords, and
   messages to local businesses. This file only works things out. It has no page, no network and no store's real data, and it never sends.
   Anything not known stays empty and is named. It is never filled with a guess. */
(() => {
'use strict';
const DAY = 864e5, move = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10), weekday = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
const at = (d, o) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { ...o, timeZone: 'UTC' }), nice = (d) => at(d, { month: 'short', day: 'numeric' }), month = (m) => at(m + '-15', { month: 'long' });
const span = (a, b) => `${nice(a)} to ${a.slice(0, 7) === b.slice(0, 7) ? at(b, { day: 'numeric' }) : nice(b)}`, dollars = (v) => '$' + Math.round(v).toLocaleString('en-US'), exact = (v) => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), known = (v) => typeof v === 'number' && Number.isFinite(v);
/** What a person typed: "$28,531.88" is a number, an empty box is not zero. */
const number = (s) => { const t = String(s ?? '').replace(/[$,\s]/g, '');return /^\d+(\.\d+)?$|^\.\d+$/.test(t) ? Number(t) : null; };

/** The week orders are being placed for: this one until Wednesday, then the next. Weeks start on Monday. */
const orderWeek = (today) => { const monday = move(today, -((weekday(today) + 6) % 7));return [1, 2, 3].includes(weekday(today)) ? monday : move(monday, 7); };

// ---------- supplies ----------
const SHARE = 16;
/** supply: { week, share, vendor, from, stores: [{ name, projected, paid, sales }] }. paid and sales cover the same past dates, named in past. */
function budgets(supply) {
  const share = supply.share ?? SHARE, rows = supply.stores.map((s) => ({ ...s, budget: known(s.projected) ? Math.round(s.projected * share / 100) : null, spent: known(s.paid) && known(s.sales) && s.sales > 0 ? Math.round(s.paid / s.sales * 1000) / 10 : null }));
  const ready = rows.filter((r) => r.budget !== null), past = rows.filter((r) => r.spent !== null), sum = (l, k) => l.reduce((t, r) => t + r[k], 0);
  return { share, rows, ready, missing: rows.filter((r) => r.budget === null).map((r) => r.name), total: sum(ready, 'budget'), spent: past.length && past.length === rows.length ? Math.round(sum(past, 'paid') / sum(past, 'sales') * 1000) / 10 : null, over: past.filter((r) => r.spent > share).length, above: past.length === rows.length ? sum(past, 'paid') - sum(past, 'sales') * share / 100 : null };
}
function supplyJob(supply, today) {
  const b = budgets(supply);if (!b.ready.length) return null;const end = move(supply.week, 5), when = span(supply.week, end), vendor = supply.vendor || 'supply', basis = supply.basis || 'projected sales', cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
  return { id: `supply-${supply.week}`, kind: 'Stores', ends: true, title: `Send the ${vendor} budgets for ${when}`, list: b.ready.map((r) => ({ name: r.name })), why: `${dollars(b.total)} across ${b.ready.length} stores`, by: supply.week > today ? supply.week : today,
    say: `${b.share}% of ${basis} comes to ${dollars(b.total)} for ${b.ready.length} store${b.ready.length === 1 ? '' : 's'}.${b.spent !== null && b.spent > b.share ? ` Over ${supply.past}, the bank shows ${b.spent}% went to ${vendor}, so ${b.over} of ${b.rows.length} stores need to order less than usual.` : ''}${b.missing.length ? ` No projection yet for ${b.missing.join(', ')}.` : ''}`,
    draft: { to: supply.to || 'whoever places the orders', email: supply.email || '', subject: `${cap(vendor)} budgets for ${when}`, text: `Hi${supply.name ? ' ' + supply.name : ''},\n\n${supply.intro || `Here is what each store can spend on ${vendor} for ${when}. It is ${b.share}% of ${basis}.`}\n\n${b.ready.map((r) => `${r.name}: ${dollars(r.budget)}`).join('\n')}\n\n${supply.close || 'If a store needs more than this, tell me before the order goes in and what it’s for.'}\n\nThanks` },
    table: { head: ['Store', cap(basis), 'Budget', ...(b.spent !== null ? [`Spent, ${supply.past}`] : [])], rows: b.rows.map((r) => [r.name, known(r.projected) ? dollars(r.projected) : 'Not known', r.budget === null ? 'Not known' : dollars(r.budget), ...(b.spent !== null ? [`${r.spent}%`] : [])]), note: [supply.from, supply.note].filter(Boolean).join(' ') }, read: `Worked out from ${basis}.` };
}
const ITEMS = ['Flour', 'Sugar', 'Oil', 'Eggs', 'Butter', 'Cream cheese', 'Molasses'];
/** What to order, in whole cases. The count is taken before the delivery comes, so what the store uses in between has to be added back.
    One empty box means the amount isn't known, and an order is never worked out from an unknown. */
function orderLine({ have, use, need }) { const [h, u, n] = [have, use, need].map(number);return h === null || u === null || n === null ? null : Math.max(0, Math.ceil(Math.round((n + u - h) * 1000) / 1000)); }
function order(rows) { const lines = rows.map((r) => ({ ...r, order: orderLine(r) })), touched = lines.filter((r) => r.have || r.use || r.need);return { lines, buy: lines.filter((r) => r.order > 0), enough: lines.filter((r) => r.order === 0), open: lines.filter((r) => r.order === null), started: touched.length > 0, ready: lines.length > 0 && lines.every((r) => r.order !== null) }; }
const orderText = (store, o) => `Order for ${store}\n\n${o.buy.map((r) => `${r.name}: ${r.order} case${r.order === 1 ? '' : 's'}`).join('\n') || 'Nothing to order.'}${o.enough.length ? `\n\nEnough on hand: ${o.enough.map((r) => r.name).join(', ')}` : ''}${o.open.length ? `\n\nNot worked out yet: ${o.open.map((r) => r.name).join(', ')}` : ''}`;

// ---------- sales reports for landlords ----------
const TOKEN = '[gross sales]';
/** What earlier months say this month's gross should be near. It is a check on what someone types, never the figure that gets sent. */
function expected(r) { const p = (r.past || []).filter((m) => known(m.gross) && known(m.net) && m.net > 0).map((m) => m.gross / m.net);return p.length < 2 || !known(r.net) ? null : { low: r.net * Math.min(...p), high: r.net * Math.max(...p), months: p.length }; }
function checkGross(r, typed) {
  const v = number(typed);if (v === null || v <= 0) return { ok: false, say: typed ? 'Type it as a dollar amount, such as 28,531.88.' : '' };
  const e = expected(r);if (!e) return { ok: true, value: v, say: known(r.net) ? `Net sales in FranWallet were ${exact(r.net)}.` : '' };
  const near = v >= e.low * .97 && v <= e.high * 1.03;return { ok: true, value: v, odd: !near, say: near ? 'That fits the earlier months.' : `That’s outside what the last ${e.months} months point to (${dollars(e.low)} to ${dollars(e.high)}). Check the month and the store before it goes.` };
}
/** r.months is 3 for a quarter. r.firm false means there is no due date, only the day it usually goes out. r.last is the one sent before. r.missing counts days of sales not loaded yet. */
function reportJob(r0, today) {
  const first = new Date(Date.UTC(+r0.month.slice(0, 4), +r0.month.slice(5, 7) - 3, 15)).toISOString().slice(0, 7), r = { ...r0, usual: r0.usual || (r0.firm === false ? `It usually goes out around ${nice(r0.due)}.` : ''), read: r0.last ? `${month(r0.last.month)}’s was marked sent ${nice(r0.last.at)}.` : r0.read };
  const m = r.months === 3 ? `${month(first)} to ${month(r.month)}` : month(r.month), y = r.month.slice(0, 4), e = expected(r), typed = !r.attach;
  return { id: `report-${r.id || `${r.month}-${r.store}`}`, kind: 'Records', ends: true, title: `Send ${r.store}’s ${m} sales to the landlord`, list: [{ name: r.store }], why: r.usual || `Due ${nice(r.due)}`, due: r.due, around: !!r.usual, late: !r.usual && r.due < today, read: r.read || '',
    say: `${r.usual || `Due ${nice(r.due)}.`} ${typed ? `The message is written. It needs one number from Crumbl’s own ${m} report: gross sales, not net.` : `The message is written. Attach Crumbl’s ${m} sales report before you send it.`}${r.missing ? ` ${r.missing} day${r.missing === 1 ? '' : 's'} of sales ${r.missing === 1 ? 'hasn’t' : 'haven’t'} loaded yet, so there’s no net figure to compare it with.` : ''}${r.note ? ' ' + r.note : ''}`,
    draft: { to: r.to, email: r.email, cc: r.cc || '', subject: `${r.store} Crumbl gross sales, ${m} ${y}`, text: `Hi,\n\n${typed ? `Here are the gross sales for Crumbl ${r.store}.\n\n${m} ${y}: ${TOKEN}` : `The ${m} ${y} gross sales report for Crumbl ${r.store} is attached.`}\n\nThanks` },
    ...(typed ? { fill: { label: `${m} gross sales, from Crumbl’s report`, hint: e ? `FranWallet’s net sales were ${exact(r.net)}. Earlier months put gross near ${dollars(e.low)} to ${dollars(e.high)}.` : known(r.net) ? `FranWallet’s net sales were ${exact(r.net)}.` : '', check: (v) => checkGross(r, v) } } : { attach: `Attach: Crumbl’s ${m} sales report for ${r.store}${known(r.net) ? `. Its net sales should read ${exact(r.net)}` : ''}.` }) };
}

// ---------- local businesses ----------
const weekdays = (d, n) => { while (n > 0) { d = move(d, 1);if (weekday(d) % 6) n--; }return d; };
/** A few at a time, so every message gets a real answer from a person. The rest wait their turn by date. */
function growJobs(list, today, { a_day = 2, asked = {} } = {}) {
  let n = 0;const first = weekday(today) % 6 ? today : weekdays(today, 1);
  return list.map((g) => { const id = `grow-${g.id}`, day = asked[id] ? today : weekdays(first, Math.floor(n++ / a_day));
    return { id, kind: 'Growth', title: g.title, list: [{ name: g.store }], why: g.why, say: g.say, wait: day > today ? day : '', phone: g.phone || '', days: 4, read: g.read || '', draft: { to: g.to, email: g.email || '', cc: g.cc || '', subject: g.subject || g.title, text: g.text } }; });
}
/** Dated office work with nothing to write: what to gather, and where it is. */
const fileJob = (f, today) => ({ id: `file-${f.id}`, kind: 'Records', store: f.store || '', title: f.title, why: `Due ${nice(f.due)}`, due: f.due, late: f.due < today, list: f.rows.map(([name, note]) => ({ name, note })), say: f.say, link: f.link, finish: f.finish, read: f.read || '', where: f.where });

/** Everything, in the order it should be done: supplies, then whatever is due soonest, then growth. */
function make(data, today, asked = {}) {
  const dated = [...(data.reports || []).map((r) => reportJob(r, today)), ...(data.files || []).map((f) => fileJob(f, today))].sort((a, b) => a.due.localeCompare(b.due));
  return [data.supply && supplyJob(data.supply, today), ...dated, ...growJobs(data.grow || [], today, { asked })].filter(Boolean);
}

/** Made-up stores and businesses for ?new=demo and the tests. */
function demo(today) {
  const week = orderWeek(today), last = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 15)).toISOString().slice(0, 7), due = (n) => today.slice(0, 8) + n;
  return { supply: { week, past: 'the last two months', vendor: 'supply', from: 'Projected sales come from the labor plan.', note: 'Spending is what left the bank.', stores: [{ name: 'Lakeview', projected: 14200, paid: 15900, sales: 84100 }, { name: 'Northside', projected: 12650, paid: 9800, sales: 75300 }, { name: 'Eastgate', projected: 10900, paid: 13400, sales: 62800 }, { name: 'Harbor', projected: 9850, paid: 10100, sales: 59900 }] },
    reports: [{ store: 'Harbor', month: last, due: due(28), to: 'Sample Property Group', email: 'sales@landlord.example', net: 31200, past: [{ gross: 33100, net: 32000 }, { gross: 30900, net: 30000 }, { gross: 35250, net: 34000 }], read: 'Lease: monthly sales by the 28th' }],
    grow: [{ id: 'hospital', store: 'Lakeview', title: 'Ask Sample Hospital about cookies for the night shift', to: 'Jo, human resources', phone: '(555) 010-0142', why: 'Ten minutes from the store', say: 'Ten minutes from Lakeview, and night crews rarely get food brought in. A call gets further than an email here.', text: 'Hi Jo, I run the Crumbl ten minutes from you. We’d like to bring cookies for your night crew one evening, boxed and labeled, handed over at whichever door you choose.\n\nAsk: who plans staff appreciation, and is there a date coming up we could help with?' },
      { id: 'school', store: 'Northside', title: 'Offer Sample School District a teacher appreciation order', to: 'the district office', email: 'office@school.example', why: 'The district’s largest employer', say: 'It’s the biggest employer near Northside. The message asks for the right person, which is the only thing needed this week.', text: 'Hi,\n\nI run the Crumbl near Northside. Schools have been asking us about boxed cookies for staff days, and I’d like to help with yours.\n\nWho plans teacher appreciation for the district? I can send a menu and hold a date.\n\nThanks' }] };
}
/** The lists saved for an owner's stores (my-desk, "office"), as make() reads them, with what has been marked sent or finished. Only stores on the screen count. */
function saved(work, shown) {
  const mine = (work || []).filter((w) => shown.has(w.wallet_id)), of = (kind) => mine.filter((w) => w.kind === kind);
  return { data: { reports: of('report'), files: of('file'), grow: of('grow') }, rows: Object.fromEntries(mine.map((w) => [`${w.kind}-${w.id}`, w])) };
}
window.FranJobs = { make, saved, demo, budgets, orderWeek, order, orderLine, orderText, expected, checkGross, number, span, dollars, weekdays, ITEMS, SHARE, TOKEN };
})();
