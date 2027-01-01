/* Home: the first screen for every wallet a person owns. The dashboards sit behind it on their own tabs. ?home=demo shows made-up stores.
   Nothing here calls an AI. Suggestions are rules over records the wallet already loaded, each says which records it read,
   and a typed question opens in the person's own Claude, on their own plan. */
(() => { 'use strict';
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const DAY = 864e5, day10 = (s) => String(s || '').slice(0, 10), isDay = (s) => /^\d{4}-\d{2}-\d{2}/.test(String(s || '')), gap = (d, today) => Math.round((Date.parse(day10(d)) - Date.parse(today)) / DAY);
const num = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null, money = (n) => n === null ? '—' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
const nice = (d) => new Date(day10(d) + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }), month = (k) => new Date(k + '-15T12:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
const short = (w) => String(w.name || '').replace(/^Crumbl — /, ''), count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, and = (l) => l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l.at(-1) : l[0] || '';
const when = (d, today) => { if (!isDay(d)) return ['', false];const n = gap(d, today);return [n < -1 ? `${-n} days late` : n === -1 ? 'Due yesterday' : n === 0 ? 'Due today' : n === 1 ? 'Due tomorrow' : 'Due ' + nice(d), n <= 0]; };
/** Opens the person's own Claude with the request written out. They still press send there. */
const claudeLink = (say) => 'claude://claude.ai/new?q=' + encodeURIComponent(say);
const ask = (q) => 'Use my FranWallet connection. ' + q;
/** A question typed while one wallet is open says which one. Without the name, Claude answers for every store, and a management or parent company is left out. */
const asking = (x, q) => ask(x.here ? `This is about ${x.here.name}${x.here.parent ? ', which is a company, not a store' : ''}. Answer for it unless I name another one. ${q}` : q);

// ---------- what is ready to start ----------
/** Across stores: one line per kind of problem, however many stores have it. Same rules as "needs attention" on the portfolio dashboard. */
function storeStarts(rows, today) {
  const on = rows.filter((r) => !r.error && r.summary && r.wallet.wallet_type !== 'holding'), out = [];if (!on.length) return out;
  const add = (id, rank, list, x) => { if (!list.length) return;const s = { id, rank, list, read: `Checked ${count(on.length, 'store')}`, ...x };out.push({ ...s, draft: letter(id, s) }); };
  const at = (l) => l.length === 1 ? l[0].name || short(l[0].r.wallet) : l.length === on.length ? `all ${l.length} stores` : `${l.length} stores`;
  const line = (r, note, route, late) => ({ wallet: r.wallet.id, name: short(r.wallet), note, route, late });
  const bank = on.filter((r) => r.summary.bankAction).map((r) => line(r, `${r.summary.bankStatus || 'Needs a new sign-in'}${isDay(r.summary.bankDate) ? '. Last balance ' + nice(r.summary.bankDate) : ''}`, 'banking', true));
  add('bank', 90, bank, { title: `Reconnect the bank at ${at(bank)}`, why: 'Balances have stopped updating', late: true, say: bank.length === 1 ? 'The bank needs someone to sign in again. Until then, the cash figure for this store is old. Open it and follow the bank’s own sign-in.' : 'These bank connections need someone to sign in again. Until then, the cash figure for these stores is old. Open one and follow the bank’s own sign-in.', act: 'Reconnect', ask: ask('Which of my stores have a bank connection that needs attention, and how old is each balance?') });
  const low = on.map((r) => ({ r, w: weekOfPay(r.summary.pay?.months) })).filter(({ r, w }) => tight(r.summary.cash, r.summary.bankDate, w, today)).sort((a, b) => a.r.summary.cash - b.r.summary.cash);
  if (low.length) out.push({ ...SHORT, list: low.map(({ r, w }) => ({ ...line(r, `${money(Number(r.summary.cash))} in the bank. A week of payroll is about ${money(w.cost)}`, 'capital', true), here: true })), read: `Checked ${count(on.length, 'store')}`, title: `${low.length === 1 ? short(low[0].r.wallet) + ' has' : at(low)[0].toUpperCase() + at(low).slice(1) + ' have'} less than a week of payroll in the bank`, why: low.length === 1 ? `${money(Number(low[0].r.summary.cash))} on ${nice(low[0].r.summary.bankDate)}` : `${short(low[0].r.wallet)} has the least, ${money(Number(low[0].r.summary.cash))}`, say: 'Capital calls works out how much each store needs, by which day, and writes the message to the owners for you to send.', ask: ask('Which stores have less cash than their next payroll and the bills due this week, and how much does each one need? Don’t send anything.') });
  const payEnd = (s) => (s.pay?.months || []).map((m) => m.end).filter(isDay).sort().at(-1), pay = on.filter((r) => payEnd(r.summary) && -gap(payEnd(r.summary), today) > 10).map((r) => line(r, `On file through ${nice(payEnd(r.summary))}`, 'payroll'));
  add('payroll', 80, pay, { title: `Bring payroll up to date at ${at(pay)}`, why: 'Nothing on file for the last 10 days', say: pay.length === 1 ? 'The newest payroll on file for this store is more than 10 days old, so labor cost for this month is short. Open it to add the latest report.' : 'The newest payroll on file for these stores is more than 10 days old, so labor cost for this month is short. Open one to add the latest report.', act: 'Open payroll', ask: ask('Which stores are missing recent payroll, and what is the last pay date on file for each?') });
  const plan = scheduleGaps(on, today);
  add('schedule', 78, plan.list, { by: move(plan.start, -1), title: `Post next week’s schedule at ${at(plan.list)}`, why: `The week starts ${nice(plan.start)}`, say: 'Shifts ran here in the last two weeks, but next week is empty or not posted in When I Work. A schedule posted in the last few hours may not show here yet.', act: 'Plan next week', plan: true, ask: ask('Which stores have shifts missing or not posted for next week in When I Work?') });
  const ends = on.flatMap((r) => (r.summary.insurance || []).filter((p) => isDay(p.expiration) && gap(p.expiration, today) <= 60).map((p) => ({ r, p, n: gap(p.expiration, today) }))).sort((a, b) => a.n - b.n), over = ends.filter((x) => x.n < 0).length;
  add('insurance', over ? 85 : ends[0]?.n <= 14 ? 82 : 60, ends.map(({ r, p, n }) => line(r, `${p.coverage_type || 'Policy'}${p.carrier ? ', ' + p.carrier : ''}. ${n < 0 ? 'Ended' : 'Ends'} ${nice(p.expiration)}`, 'insurance', n < 0)), { title: ends.length === 1 ? `Check the insurance at ${short(ends[0].r.wallet)}` : `Check ${ends.length} insurance policies`, why: over ? `${over === ends.length ? (over === 1 ? 'The saved policy has' : 'The saved policies have') : over + (over === 1 ? ' has' : ' have')} ended` : (ends.length === 1 ? 'Ends ' : 'First one ends ') + nice(ends[0]?.p.expiration), late: !!over, say: over ? 'These dates come from the policy files saved in each store. If a policy was renewed, save the new one and this clears. If it wasn’t, call the broker today.' : 'These dates come from the policy files saved in each store. Ask the broker for the renewal, then save the new policy.', act: 'Open insurance', ask: ask('List every insurance policy that has ended or ends in the next 60 days, by store, with the carrier. Then draft one email to the broker asking for the renewals. Don’t send anything.') });
  const none = on.filter((r) => !r.summary.latest).map((r) => line(r, 'Not connected', 'books')), old = on.filter((r) => r.summary.latest && isDay(r.summary.booksDate) && -gap(r.summary.booksDate, today) > 2).map((r) => line(r, `Last updated ${nice(r.summary.booksDate)}`, 'books'));
  add('books', 65, [...old, ...none], { title: old.length ? `Get QuickBooks updating at ${at([...old, ...none])}` : `Connect QuickBooks at ${at(none)}`, why: old.length ? 'Sales and profit may be behind' : 'No sales or profit yet', say: 'Sales, profit and labor percent all come from QuickBooks. Open a store to connect it again.', act: 'Open accounting', ask: ask('Which stores have QuickBooks figures that are out of date or missing?') });
  // From the 15th, last month's books should be in. A month counts as in when QuickBooks no longer marks it as partial.
  const last = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 15)).toISOString().slice(0, 7), shut = (s) => (s.financial || []).some((f) => f.key === last && !f.partial && !f.source_incomplete && num(f.income) !== null), open = +today.slice(8) >= 15 ? on.filter((r) => r.summary.latest && !shut(r.summary)).map((r) => line(r, `${month(last)} isn’t finished`, 'books')) : [];
  add('close', 55, open, { title: `Finish the ${month(last)} books at ${at(open)}`, why: `${on.length - open.length} of ${on.length} stores are done`, say: `QuickBooks still shows ${month(last)} as unfinished here, so these stores are left out of the sales and profit totals. Your bookkeeper can usually finish this.`, act: 'Open accounting', ask: ask(`Which stores haven’t finished their ${month(last)} books, and what looks missing in each? Draft a short note to my bookkeeper. Don’t send anything.`) });
  const bill = on.filter((r) => r.summary.bill?.connected && r.summary.bill.incomplete).map((r) => line(r, 'Card spend is incomplete', 'banking'));
  add('bill', 50, bill, { title: `Check BILL card spend at ${at(bill)}`, why: 'The last update didn’t finish', say: 'BILL sent only part of the card spend for these stores. Open one and update it again.', act: 'Open finance', ask: ask('Which stores have incomplete BILL card spend?') });
  return out;
}
/** Weeks run Monday to Sunday, the same as Payroll and the Sunday plan. A store with no shifts in the last two weeks is left out, because it may not be running. */
const move = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10), weekStart = (today) => move(today, -((new Date(today + 'T12:00:00Z').getUTCDay() + 6) % 7));
const shifts = (r, from, to) => (r.summary.scheduling?.days || []).filter((d) => d.date >= from && d.date <= to).reduce((a, d) => ({ hours: a.hours + (num(d.hours) || 0), posted: a.posted + (num(d.published_hours) ?? num(d.hours) ?? 0) }), { hours: 0, posted: 0 });
function scheduleGaps(rows, today) {
  const start = move(weekStart(today), 7), end = move(start, 6);if (gap(start, today) > 5) return { start, list: [] }; // from Wednesday on
  return { start, list: rows.filter((r) => shifts(r, move(today, -14), move(today, -1)).hours > 0).map((r) => ({ r, w: shifts(r, start, end) })).filter(({ w }) => w.hours - w.posted > .5 || !w.hours).map(({ r, w }) => ({ wallet: r.wallet.id, name: short(r.wallet), note: w.hours ? `${Math.round(w.hours - w.posted)} of ${Math.round(w.hours)} hours not posted` : 'No shifts yet', route: 'payroll', late: false })) };
}
/** The message that goes with a piece of work, written from the same records. It is shown to change and copy; nothing here sends it. */
const LETTER = {
  bank: (l) => ['whoever signs in to the bank', 'Bank sign-in needed', `Hi,\n\nThese bank connections need a fresh sign-in before balances will update:\n${l}\n\nCan you let me know a time today when we can do it together? It takes a couple of minutes.\n\nThanks`],
  payroll: (l) => ['whoever runs payroll', 'Latest payroll reports', `Hi,\n\nCould you send me the newest payroll report for these stores?\n${l}\n\nThanks`],
  schedule: (l, s) => ['the store managers', 'Next week’s schedule', `Hi,\n\nNext week’s schedule isn’t fully posted in When I Work. ${s.why}.\n${l}\n\nCan you finish and post it today so everyone knows their shifts?\n\nThanks`],
  insurance: (l) => ['your insurance broker', 'Policy renewal', `Hi,\n\nOur records show these policy dates:\n${l}\n\nPlease send the renewal documents, or tell me where the renewal stands and what you need from us.\n\nThanks`],
  close: (l, s) => ['your bookkeeper', s.title, `Hi,\n\nQuickBooks still shows last month as unfinished for these stores:\n${l}\n\nWhat is left for each one, what do you need from me, and when will they be done?\n\nThanks`] };
const letter = (kind, s) => { const f = LETTER[kind];if (!f) return null;const [to, subject, text] = f((s.list || []).map((l) => `- ${l.name}: ${l.note}`).join('\n'), s);return { to, subject, text }; };
function oneLetter(p, name) {
  const hi = (t) => `Hi,\n\n${t}\n\nThanks`, id = String(p.id);
  if (id.startsWith('debt-')) return { to: 'the lender', subject: `Payoff statement for ${name}`, text: hi(`Our records for ${name} say: ${p.finding}\n\nPlease send a current payoff statement, and tell me what the options are to renew or refinance and what you would need from us.`) };
  if (id.startsWith('policy-name-')) return { to: 'your insurance broker', subject: `Named insured for ${name}`, text: hi(`We need to confirm the named insured on a policy for ${name}. ${p.finding}\n\nPlease confirm in writing who the policy covers, and send a corrected policy or endorsement if it needs one.`) };
  if (id.startsWith('deadline-')) return { to: 'whoever handles it', subject: `${p.title} for ${name}`, text: hi(`Where do we stand on this for ${name}: ${p.title}? The date we have is ${plain(p.period)}.\n\nIf it’s done, please send me the confirmation. If not, what is left and who has it?`) };
  if (id.startsWith('profit-')) return { to: 'your bookkeeper', subject: `Recent loss at ${name}`, text: hi(`QuickBooks shows this for ${name}: ${p.finding}\n\nCould you tell me the three largest reasons, and whether anything in those months is still unfinished or in the wrong place?`) };
  if (id.startsWith('labor-')) return { to: 'the store manager', subject: `Labor at ${name}`, text: hi(`Labor ran above our target at ${name}. ${p.finding}\n\nWhich shifts could we trim next week without hurting service?`) };
  return null;
}
/** A week of payroll at the pace of the newest month on file, so a bank balance can be held against something real. */
function weekOfPay(months) {
  const m = (months || []).filter((q) => !q.partial && num(q.cost) !== null && isDay(q.start) && isDay(q.end) && -gap(q.start, q.end) >= 13).sort((a, b) => a.end.localeCompare(b.end)).at(-1);
  return m ? { cost: Number(m.cost) / (1 - gap(m.start, m.end)) * 7, end: m.end } : null;
}
/** Only said when both figures exist and the balance is from the last few days: a missing balance is never a low one. */
const tight = (cash, asOf, pay, today) => num(cash) !== null && pay && pay.cost > 0 && isDay(asOf) && -gap(asOf, today) <= 4 && -gap(pay.end, today) <= 75 && Number(cash) < pay.cost;
const SHORT = { id: 'short', rank: 97, late: true, act: 'See what’s needed', route: 'capital', more: ['This compares the bank balance with the newest payroll on file. It doesn’t count money on its way in.'] };
/** One store: the wallet model's own priorities, with where each came from. */
const GOES = { finance: 'books', debt: 'debt', task: 'entity', payroll: 'payroll', insurance: 'insurance' }, OPEN = { books: 'Open accounting', debt: 'Open the debt schedule', entity: 'Open deadlines', payroll: 'Open payroll', insurance: 'Open insurance' };
const plain = (t) => String(t ?? '').replace(/\b\d{4}-\d{2}-\d{2}\b/g, (d) => `${nice(d)}, ${d.slice(0, 4)}`);
const oneStarts = (name, list) => list.map((q) => ({ ...q, title: plain(q.title), finding: plain(q.finding), uncertainty: plain(q.uncertainty) })).map((p) => { const route = GOES[p.action] || 'dashboard';return { id: p.id, rank: p.rank, title: p.title, why: p.finding, late: p.rank >= 95, read: `Read ${p.source}`, say: p.finding, more: [p.uncertainty, p.outcome && 'Finished when you have: ' + p.outcome.charAt(0).toLowerCase() + p.outcome.slice(1)].filter(Boolean), route, act: OPEN[route] || 'Open', draft: oneLetter(p, name), ask: ask(`For ${name}: ${p.title}. ${p.finding} Look at the records, tell me what they show and what is missing, and suggest the next step.`) }; });
function oneShort(M, state, today) {
  const cash = M.cash(state), dates = M.accounts(state).map((a) => a.synced).filter(isDay).map(day10).sort(), y = +today.slice(0, 4), pay = weekOfPay([y - 1, y].flatMap((n) => M.payroll(state, String(n)).months)), name = short(state.wallet);
  return ['management', 'holding'].includes(state.wallet.wallet_type) || !tight(cash, dates[0], pay, today) ? [] : [{ ...SHORT, title: 'Less than a week of payroll in the bank', why: `${money(cash)} on ${nice(dates[0])}`, read: 'Read the bank balance and payroll', say: `There was ${money(cash)} in the bank on ${nice(dates[0])}. A week of payroll here is about ${money(pay.cost)}. Capital calls works out how much is needed, by which day, and writes the message to the owners for you to send.`, ask: ask(`For ${name}: is there enough cash for the next payroll and the bills due this week, and if not, how much is needed? Don’t send anything.`) }];
}
/** One store gets the checks the all-stores list runs, from the same records its own pages show: next week's shifts, dates coming up and payments to look over. */
function oneMore(M, state, today, { renewals = [], review = 0, list = [], shut = false } = {}) {
  if (shut || ['management', 'holding'].includes(state.wallet.wallet_type)) return [];
  const out = [], name = short(state.wallet), y = +today.slice(0, 4), days = new Map([y - 1, y, y + 1].flatMap((n) => M.scheduling(state, n)?.days || []).map((d) => [d.date, d])), live = state.laborStatus === 'ready' ? state.labor : null, next = live?.ahead?.[1];
  const plan = scheduleGaps([{ wallet: state.wallet, summary: { scheduling: { days: [...days.values()] } } }], today);let note = plan.list[0]?.note;
  // Payroll's own count of published hours wins where it has one, so the two pages never disagree.
  if (next && next.start === plan.start) { if (next.published_hours > 0) { if (note === 'No shifts yet') note = ''; } else note = gap(plan.start, today) > 5 || next.closed ? '' : note || ((live.weeks || []).slice(-2).some((w) => w.worked_hours > 0) ? 'No shifts posted yet' : ''); }
  if (note && !live?.closed && state.laborStatus !== 'loading') { const s = { id: 'schedule', rank: 78, by: move(plan.start, -1), title: 'Post next week’s schedule', why: `${note}. The week starts ${nice(plan.start)}`, say: 'The plan works out how many hours the store can afford each day. Post the shifts in When I Work and this clears.', act: 'Plan next week', plan: true, route: 'payroll', read: 'Read the When I Work schedule', ask: ask(`For ${name}: how many hours should next week’s schedule have, by day, to stay at the labor goal?`) };out.push({ ...s, draft: letter('schedule', { why: `The week starts ${nice(plan.start)}`, list: [{ name, note }] }) }); }
  const said = list.map((p) => `${day10(p.period)} ${p.title}`), due = renewals.filter((r) => isDay(r.date) && gap(r.date, today) <= 60 && !said.includes(`${day10(r.date)} ${r.title}`));
  for (const r of due.slice(0, 3)) { const n = gap(r.date, today), policy = r.kind === 'Insurance', late = n < 0, verb = late ? 'Was due' : n === 0 ? 'Due today' : 'Due';out.push({ id: `renew-${day10(r.date)}-${r.title}`, rank: late ? 85 : n <= 14 ? 82 : 60, title: late ? `Check on this: ${r.title}` : `Start on this: ${r.title}`, why: `${verb}${n === 0 ? '' : ' ' + nice(r.date)}${n > 0 ? `, in ${count(n, 'day')}` : ''}`, late, route: policy ? 'insurance' : 'company', act: policy ? 'Open insurance' : 'Open company dates', read: `Read ${r.source || 'your saved dates'}`, say: r.suggested ? 'This date is suggested, so check it against the official notice first.' : late ? 'It may already be done. If it is, save the new record and this clears.' : policy ? 'Ask the broker for the renewal now, then save the new policy here.' : 'It’s close enough to start on now.', draft: policy ? { to: 'your insurance broker', subject: `${r.title} for ${name}`, text: `Hi,\n\nOur ${r.title.replace(/ renewal$/i, '').toLowerCase()} policy for ${name} ${late ? 'ended' : 'ends'} ${nice(r.date)}, ${day10(r.date).slice(0, 4)}.\n\nPlease send the renewal terms and tell me what you need from us.\n\nThanks` } : { to: 'whoever handles it', subject: `${r.title} for ${name}`, text: `Hi,\n\nWhere do we stand on this for ${name}: ${r.title}? The date we have is ${nice(r.date)}, ${day10(r.date).slice(0, 4)}.\n\nIf it’s done, please send me the confirmation. If not, what is left and who has it?\n\nThanks` }, ask: ask(`For ${name}: ${r.title}, ${late ? 'due' : 'coming up'} ${day10(r.date)}. What do the records show, what is missing, and what should I do next?`) }); }
  if (review > 0) out.push({ id: 'review', rank: 58, title: `Review ${count(review, 'payment')}`, why: 'Not looked at yet this month', say: 'Each payment needs a category, so the books and the spending figures are right. Fran suggests one where it can.', act: 'Review payments', route: 'banking', review: true, read: 'Read this month’s bank transactions', ask: ask(`For ${name}: list this month’s bank payments that haven’t been reviewed, largest first, and suggest a category for each. Don’t change anything.`) });
  return out;
}
/** Business email and the person's own list. Email held back as private never shows here. */
// A late email or to-do sits just under late store work: that work opens with its next step already written.
function deskStarts(box, mine, today, team = null) {
  // A lead sees what nobody has yet. Anyone else has only their own work here, so all of it counts.
  const most = box?.lead === false ? 5 : 2, out = [], mails = (box?.open || []).filter((t) => !t.held && (box.lead === false || !t.given_to));
  for (const t of [...mails].sort((a, b) => String(a.due_on || '9').localeCompare(String(b.due_on || '9'))).slice(0, most)) { const [d, late] = when(t.due_on, today), todo = t.kind === 'todo';out.push({ id: 'mail-' + t.id, rank: late ? 84 : 72, title: String(t.title || t.subject).replace(/^(\s*(re|fwd?)\s*:)+\s*/i, '') || t.subject, why: [d, todo ? 'To-do' : 'Email from ' + t.from].filter(Boolean).join(', '), late, mail: t.id, act: todo ? 'Open it' : 'Read and reply', read: todo ? 'From your list' : 'From your business email', say: todo ? t.title : `${t.from} wrote about “${t.subject}”.`, more: t.store ? ['Store: ' + t.store] : [] }); }
  for (const t of (mine?.first || []).slice(0, 1)) { const [d, late] = when(t.due_on, today);out.push({ id: 'task-' + t.id, rank: late ? 83 : 70, title: t.title, why: d || 'On your own list', late, route: 'today', act: 'Open Today', read: t.source_label ? 'From ' + t.source_label : 'From your own list', say: t.quote ? `“${t.quote}”` : t.title }); }
  // A bill that is late, or due in the next three days, and is this person's or nobody's yet. One that someone else has, or that waits on an answer, is not the next step.
  const owed = (team?.items || []).filter((i) => i.kind === 'bill' && i.status === 'open' && (!i.owner_id || i.owner_id === team.me) && isDay(i.due_on) && gap(i.due_on, today) <= 3).sort((a, b) => a.due_on.localeCompare(b.due_on)).slice(0, 2);
  for (const i of owed) { const [d, due] = when(i.due_on, today), n = gap(i.due_on, today), cost = i.amount_cents ? '$' + (i.amount_cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '', ok = cost && i.amount_state === 'agreed', who = [i.vendor || i.title, i.store].filter(Boolean).join(' for ');out.push({ id: 'bill-' + i.id, rank: n < 0 ? 96 : n === 0 ? 92 : 79, title: i.title, why: [d, cost || 'No amount yet', i.store].filter(Boolean).join(', '), late: due, bill: i.id, route: 'invoices', act: ok ? 'Open the bill' : 'Settle the amount', read: 'From your invoices', say: ok ? `${cost} is owed to ${who}${i.invoice_no ? `, invoice ${i.invoice_no}` : ''}. The payment details are ready to copy. FranWallet doesn’t move money, so mark it paid once it has gone out.` : `The amount owed to ${who} isn’t agreed yet. Settle that first, then pay it.`, ask: ask(`There is a bill due for ${who}${cost ? `, ${cost}` : ''}. Check whether it has already been paid from the bank, and tell me what you find. Don’t pay or send anything.`) }); }
  return { out, left: Math.max(0, mails.length - most) };
}
/** Someone who runs stores gets their own work and the schedule. Banks, books and policies are other people's jobs, so they never show as something to do. */
const RUNS = ['schedule'];
const starts = (x) => [...(x.rows ? storeStarts(x.rows, x.today).filter((s) => !x.runs || RUNS.includes(s.id)) : []), ...(x.one ? [...oneStarts(x.one.name, x.one.list), ...(x.one.short || []), ...(x.one.more || [])] : []), ...(x.setup || []), ...(x.desk || [])].sort((a, b) => b.rank - a.rank);

/** The one job to start with: the same on Home and on Today. Something put off until later doesn't count. */
const firstJob = (x, off = {}) => starts(x).find((s) => !off[s.id]) || null;
/** A month's sales, for a message that asks for them: the newest month by that name, which stores it covers and which it leaves out. */
function monthSales(rows, today, name, only = null) {
  const at = MONTHS.indexOf(String(name || '').slice(0, 3).toLowerCase());if (at < 0) return null;
  const now = +today.slice(5, 7) - 1, year = +today.slice(0, 4) - (at >= now ? 1 : 0), key = `${year}-${String(at + 1).padStart(2, '0')}`, on = (rows || []).filter((r) => !r.error && r.summary && !['holding', 'management'].includes(r.wallet.wallet_type) && (!only || only.includes(short(r.wallet)))), got = [], out = [];
  for (const r of on) { const f = (r.summary.financial || []).find((q) => q.key === key && !q.partial && !q.source_incomplete && num(q.income) !== null);if (f) got.push(Number(f.income));else if (!['closed', 'sold'].includes(r.summary.company?.operating_status)) out.push(short(r.wallet)); }
  return got.length ? { label: `${month(key)} ${year}`, amount: money(got.reduce((a, b) => a + b, 0)), stores: got.length, of: got.length + out.length, out } : null;
}
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// ---------- what stands out: a figure, what it means, and the page it came from ----------
/** Every line names its period and how many stores it covers. A comparison uses only stores that finished both months. */
function storeInsights(x) {
  const on = (x.rows || []).filter((r) => !r.error && r.summary && r.wallet.wallet_type !== 'holding'), P = x.P, n = on.length, of = (k) => n === 1 ? '' : k === n ? `all ${n} stores` : `${k} of ${n} stores`, out = [];
  /** Which stores a figure leaves out, and why. More than three are counted instead of named. */
  const missing = (set, why) => { const gone = on.filter((r) => !set.includes(r));if (!gone.length || n === 1) return '';if (gone.length > 3) return ` Leaves out ${gone.length} stores.`;const by = new Map();for (const r of gone) { const w = why(r);by.set(w, [...(by.get(w) || []), short(r.wallet)]); }return ' ' + [...by].map(([w, names]) => `Leaves out ${names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names.at(-1) : names[0]}: ${w}.`).join(' '); };
  const cash = on.filter((r) => num(r.summary.cash) !== null).sort((a, b) => a.summary.cash - b.summary.cash);
  if (cash.length) { const d = cash.map((r) => r.summary.bankDate).filter(isDay).map(day10).sort(), low = cash[0];out.push(['banking', money(cash.reduce((a, r) => a + Number(r.summary.cash), 0)), `In the bank across ${of(cash.length) || 'your store'}`, `${cash.length > 1 ? `${short(low.wallet)} has the least, ${money(Number(low.summary.cash))}. ` : ''}${d.length ? d[0] === d.at(-1) ? `Balances from ${nice(d[0])}.` : `Balances from ${nice(d[0])} to ${nice(d.at(-1))}.` : ''}${missing(cash, () => 'no bank balance on file')}`]); }
  const f = (r, k) => (r.summary.financial || []).find((q) => q.key === k && !q.partial && !q.source_incomplete && num(q.income) !== null);let last = null;
  if (P) for (let o = -1; o >= -6 && !last; o--) { const k = P.range('month', o, x.today).start.slice(0, 7), set = on.filter((r) => f(r, k));if (set.length && set.length * 2 >= n) last = { o, k, set, before: P.range('month', o - 1, x.today).start.slice(0, 7) }; }
  if (last) {
    const { k, set, before } = last, sum = (l, key, m) => l.reduce((a, r) => a + Number(f(r, m)[key]), 0), both = set.filter((r) => f(r, before)), was = sum(both, 'income', before), ch = both.length && was > 0 ? (sum(both, 'income', k) - was) / was * 100 : null;
    out.push(['books', money(sum(set, 'income', k)), `${month(k)} sales${of(set.length) ? ', ' + of(set.length) : ''}`, (ch === null ? '' : `${Math.abs(ch) < .05 ? 'The same as' : `${ch > 0 ? 'Up' : 'Down'} ${Math.abs(ch).toFixed(1)}% from`} ${month(before)}${both.length < set.length ? `, for the ${both.length} stores with both months` : ''}.`) + missing(set, (r) => (r.summary.financial || []).length ? `${month(k)} books aren’t finished` : 'no QuickBooks months on file')]);
    const made = set.filter((r) => num(f(r, k).operating) !== null).sort((a, b) => f(a, k).operating - f(b, k).operating), lost = made.filter((r) => f(r, k).operating < 0);
    if (made.length > 1) out.push(['books', lost.length ? `${lost.length} of ${made.length}` : money(sum(made, 'operating', k)), lost.length ? `${lost.length === 1 ? 'store' : 'stores'} lost money in ${month(k)}` : `${month(k)} operating income, ${of(made.length)}`, lost.length ? `${short(lost[0].wallet)} was furthest behind, at ${money(Number(f(lost[0], k).operating))} operating income. This can still change until the books are closed.` : `${short(made.at(-1).wallet)} made the most, ${money(Number(f(made.at(-1), k).operating))}.`, true]);
    const b = P.bookedLabor(on, P.range('month', last.o, x.today)), top = [...b.stores || []].sort((p, q) => q.ratio - p.ratio)[0];
    if (b.ratio !== null && num(b.ratio) !== null) out.push(['payroll', b.ratio.toFixed(1) + '%', `of ${month(k)} sales went to labor${of(b.count) ? ', ' + of(b.count) : ''}`, `${b.count > 1 ? `${short(top.row.wallet)} was highest, at ${top.ratio.toFixed(1)}%. ` : ''}From QuickBooks. Payroll uses Gusto, so its figure can differ.`]);
  }
  return out;
}
/** The newest finished week with a labor percent, worked out by the same code as the Payroll page. */
function oneWeek(state) {
  const L = typeof window === 'undefined' ? null : window.FranStoreLabor;if (state.laborStatus !== 'ready' || !state.labor || !L) return null;
  const list = L.weeks(state.labor, []), at = L.headline(list);return list.find((w) => w.start === at.start) || null;
}
/** One store, from the same model its dashboard uses. */
function oneInsights(M, state, today) {
  const out = [], cash = M.cash(state), dates = M.accounts(state).map((a) => a.synced).filter(isDay).map(day10).sort(), pts = M.finances(state, today).filter((p) => !p.partial && !p.source_incomplete && p.income !== null), last = pts.at(-1), prev = pts.at(-2), adj = last && prev && (+last.key.slice(0, 4) * 12 + +last.key.slice(5, 7)) - (+prev.key.slice(0, 4) * 12 + +prev.key.slice(5, 7)) === 1;
  if (num(cash) !== null) out.push(['banking', money(cash), 'In the bank', dates.length ? `Balance from ${nice(dates[0])}.` : '']);
  else if (M.bankReview(state).length) out.push(['banking', count(M.accounts(state).length, 'account'), 'connected, not added up', 'The same bank looks connected twice, so a total could count your cash double. Open Finance to check.']);
  if (last) {
    const ch = adj && prev.income > 0 ? (last.income - prev.income) / prev.income * 100 : null;out.push(['books', money(last.income), `${month(last.key)} sales`, ch === null ? '' : `${Math.abs(ch) < .05 ? 'The same as' : `${ch > 0 ? 'Up' : 'Down'} ${Math.abs(ch).toFixed(1)}% from`} ${month(prev.key)}.`]);
    if (last.operating !== null) out.push(['books', money(last.operating), `${month(last.key)} operating income`, last.income > 0 ? `${(last.operating / last.income * 100).toFixed(1)}% of sales.` : '']);
  }
  // The labor figure is the one Payroll opens with. QuickBooks' month stands in, and says so, only when no finished week can be read.
  const week = oneWeek(state);
  if (week) out.push(['payroll', week.percent.toFixed(1) + '%', `of sales went to labor, ${nice(week.start)} to ${nice(week.end)}`, `${money(num(week.sales))} in sales, ${Math.round(week.hours).toLocaleString('en-US')} hours worked.`]);
  else if (last && last.labor !== null && last.labor !== undefined && last.income > 0 && state.laborStatus !== 'loading') out.push(['payroll', (last.labor / last.income * 100).toFixed(1) + '%', `of ${month(last.key)} sales went to labor`, `${money(last.labor)} in QuickBooks. Payroll uses Gusto, so its figure can differ.`]);
  const debts = (state.records || []).filter((r) => r.kind === 'debt');if (debts.length && debts.every((r) => num(r.data.balance) !== null)) out.push(['debt', money(debts.reduce((a, r) => a + Number(r.data.balance), 0)), `Owed on ${count(debts.length, 'loan')}`, 'From your debt schedule.']);
  return out.slice(0, 5);
}
/** For someone who runs stores: hours, labor and sales. Cash, loans and profit are never read here, even if they came along. */
function runInsights(x) {
  const rows = (x.rows || []).filter((r) => !r.error && r.summary && r.wallet.wallet_type !== 'holding').map((r) => ({ wallet: r.wallet, summary: { scheduling: r.summary.scheduling, pay: r.summary.pay, financial: (r.summary.financial || []).map(({ key, start, end, partial, source_incomplete, income, labor }) => ({ key, start, end, partial, source_incomplete, income, labor })) } })), from = weekStart(x.today), to = move(from, 6), out = [];
  const week = rows.map((r) => ({ r, h: shifts(r, from, to).hours })).filter((w) => w.h > 0).sort((a, b) => b.h - a.h);
  if (week.length) out.push(['payroll', Math.round(week.reduce((a, w) => a + w.h, 0)).toLocaleString('en-US'), 'hours scheduled this week', `${nice(from)} to ${nice(to)}, ${count(week.length, 'store')}. ${week.length > 1 ? `${short(week[0].r.wallet)} has the most, ${Math.round(week[0].h)}.` : ''}`]);
  return [...out, ...storeInsights({ ...x, rows }).sort((a, b) => (b[0] === 'payroll') - (a[0] === 'payroll')).map((i) => i[0] === 'books' ? ['dashboard', ...i.slice(1)] : i)];
}
const insights = (x) => x.runs ? runInsights(x) : x.rows ? storeInsights(x) : x.one?.insights || [];
function sources(x) {
  const on = (x.rows || []).filter((r) => !r.error && r.summary).map((r) => r.summary), has = (f) => on.some(f);
  if (x.runs) return [has((s) => s.scheduling?.end) && 'When I Work', has((s) => (s.pay?.months || []).length) && 'Gusto', has((s) => (s.financial || []).length) && 'QuickBooks'].filter(Boolean);
  return [...(x.box ? ['business email'] : []), ...(x.one ? x.one.sources : [has((s) => (s.accounts || []).length) && 'bank accounts', has((s) => s.latest) && 'QuickBooks', has((s) => (s.pay?.months || []).length) && 'Gusto', has((s) => s.scheduling?.end) && 'When I Work', has((s) => s.bill?.connected) && 'BILL', has((s) => (s.insurance || []).length) && 'policy files'].filter(Boolean))];
}
/** Which page a typed question is about, so the figures are one press away whether or not Claude is used. */
const ABOUT = [['banking', 'Finance', /\b(cash|bank|balance|spend|card|bill)/i], ['debt', 'Debt', /\b(loan|debt|lender|owe)/i], ['payroll', 'Payroll', /\b(payroll|labor|hours|shift|schedule|overtime|tips?)\b/i], ['books', 'Accounting', /\b(sales|revenue|profit|margin|books|quickbooks|expenses?)\b/i], ['insurance', 'Insurance', /\b(insurance|policy|policies|certificate|coverage)\b/i], ['entity', 'Deadlines', /\b(deadline|filing|license|permit|renewal)/i], ['documents', 'Data rooms', /\b(data room|lease|document|file)/i], ['email', 'Email', /\b(e-?mail|inbox|reply)/i]];
const about = (q, pages) => ABOUT.filter(([r, , re]) => re.test(q) && (r !== 'email' || pages.email) && !(r === 'debt' && pages.all)).slice(0, 2);

// ---------- the page ----------
const B = (act, label, cls = '', extra = '') => `<button type="button" class="fhm-btn ${cls}" data-h="${act}" ${extra}>${label}</button>`;
/** What the button says: the job, and the store when there is one to name. Today uses the same words. */
const goLabel = (s) => { const l = s.list?.[0];return l && !l.here ? `${s.act}: ${l.name}` : s.act; }, moreLabel = (s) => s.draft ? 'Check the message' : s.list?.length > 1 ? `See all ${s.list.length} stores` : 'More about this';
/** The first thing, open on Home: what was found and the button that does it. With several stores, the button takes the one that needs it most. */
function firstHtml(s) {
  const l = s.list?.[0];
  return `<div class="fhm-first"><h3>${E(s.title)}</h3><p class="${s.late ? 'late' : ''}">${E(s.why)}</p>${s.say && s.say !== s.why ? `<p>${E(s.say)}</p>` : ''}<div class="fhm-acts">${B('go', E(goLabel(s)), 'fhm-go', `data-id="${E(s.id)}"${l ? ' data-i="0"' : ''}`)}${B('start', moreLabel(s), 'plain', `data-id="${E(s.id)}"`)}</div></div>`;
}
function homeHtml(x, ui) {
  const all = starts(x), now = all.filter((s) => !ui.off[s.id]), done = all.filter((s) => ui.off[s.id]?.to), see = sources(x), first = now[0], six = now.slice(1, 5), rest = now.length - six.length - (first ? 1 : 0), notes = insights(x);
  const wait = x.loading ? `<li class="fhm-quiet" role="status">Reading your stores${x.total ? `, ${(x.rows || []).length} of ${x.total}` : ''}…</li>` : '';
  return `<div class="fhm ph-no-capture"><div class="fhm-top">${x.demo ? '<p class="fhm-quiet">Made-up stores. Nothing here is real.</p>' : ''}${x.preview ? `<p class="fhm-quiet">${E(x.preview)}</p>` : ''}<h1 tabindex="-1">What should we get started on today?</h1>
    <form class="fhm-box" data-h-form="ask"><textarea name="q" rows="2" required maxlength="1500" aria-label="Ask a question" placeholder="Ask about ${x.here ? E(x.here.name) : 'a store'}, or say what you want done">${E(ui.q)}</textarea><div><span>Goes to your own Claude. No Claude? You’ll get the page with the figures.</span><button class="fhm-btn">Ask</button></div></form></div>
    <div class="fhm-two"><section aria-labelledby="fhm-ready"><h2 id="fhm-ready">${first ? 'Start here' : 'Today'}</h2>${first ? firstHtml(first) : ''}${six.length ? '<h2 class="fhm-then">Then</h2>' : ''}<ul class="fhm-list">${six.map((s) => `<li><button type="button" data-h="start" data-id="${E(s.id)}"><b>${E(s.title)}</b><small class="${s.late ? 'late' : ''}">${E(s.why)}</small>${s.draft ? '<small>Message written, ready for you to check</small>' : ''}</button></li>`).join('')}${wait}${!now.length && x.checking ? '<li class="fhm-quiet" role="status">Checking next week’s shifts and this month’s payments…</li>' : ''}${!now.length && !x.loading && !x.checking ? `<li class="fhm-quiet">${see.length ? `Nothing needs you right now. Fran checked your ${E(and(see))}.` : 'Nothing needs you right now.'}</li>` : ''}${done.map((s) => `<li class="fhm-quiet">${E(s.title)}. ${E(ui.off[s.id].to)} has it. ${B('undo', 'Show it here again', 'plain', `data-id="${E(s.id)}"`)}</li>`).join('')}</ul>
      ${rest > 0 || x.left ? `<div class="fhm-acts">${rest > 0 ? B('all', `See all ${now.length}`, 'plain') : ''}${x.left ? B('email', `${count(x.left, 'more email')} to handle`, 'plain') : ''}</div>` : ''}${x.failed ? `<p class="fhm-quiet">${count(x.failed, 'store')} couldn’t be read, so something may be missing.</p>` : ''}</section>
    ${notes.length || !x.loading ? `<section aria-labelledby="fhm-boards"><h2 id="fhm-boards">What stands out</h2><ul class="fhm-list fhm-boards">${notes.map(([r, v, l, n]) => `<li><button type="button" data-h="board" data-route="${r}"><strong>${E(v)}</strong><b>${E(l)}</b>${n ? `<small>${E(n)}</small>` : ''}</button></li>`).join('') || '<li class="fhm-quiet">Your numbers show here once a bank or QuickBooks is connected.</li>'}</ul>${B('board', 'Open the dashboard', 'plain', 'data-route="dashboard"')}</section>` : ''}</div>${see.length && now.length ? `<p class="fhm-sees">Fran is reading your ${E(and(see))}.</p>` : ''}</div>`;
}
const allHtml = (x, ui) => { const now = starts(x).filter((s) => !ui.off[s.id]);return `<div class="fhm ph-no-capture"><div class="fhm-col">${B('home', '‹ Home', 'plain')}<h1 tabindex="-1">${count(now.length, 'thing')} ready to start</h1><ul class="fhm-list">${now.map((s) => `<li><button type="button" data-h="start" data-id="${E(s.id)}"><b>${E(s.title)}</b><small class="${s.late ? 'late' : ''}">${E(s.why)}</small></button></li>`).join('')}</ul></div></div>`; };
/** The other person sees only this line, so it has to name the stores. */
const handTitle = (s) => (s.list?.length > 1 ? `${s.title}: ${s.list.map((l) => l.name).join(', ')}` : s.title).slice(0, 200);
const mailto = (subject, text) => `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`;
const handNote = (s, p, due) => `Hi ${p.name.split(' ')[0]},\n\nCan you take this one? ${handTitle(s)}${due ? ` by ${nice(due)}` : ''}. It’s on our FranWallet to-do list with your name on it.\n\nThanks`;
const core = () => typeof window === 'undefined' ? null : window.FranDesk?.core;
/** Handing it over: exactly what the other person would see, and the date, before anything is saved. */
const handHtml = (s, p, ui) => `<div class="fhm-hand"><h2>What ${E(p.name)} will see</h2><div class="fhm-seen"><b>${E(handTitle(s))}</b><small data-due>${ui.due ? 'Due ' + nice(ui.due) : 'No date'}</small></div><p class="fhm-quiet">Only this line. No bank balances, loans or messages come with it, and it gives no new access to FranWallet.</p>
  ${core()?.pickDay ? core().pickDay(ui.day, ui.due, 'due') : `<label>Due <input type="date" name="due" value="${E(ui.due || '')}"></label>`}<div class="fhm-acts">${B('give', `Put it on ${E(p.name)}’s list`, 'fhm-go', `data-id="${E(p.id)}"`)}${B('unpick', 'Cancel', 'plain')}</div></div>`;
function workHtml(s, x, ui) {
  const people = x.people || [], to = ui.to, gone = ui.off[s.id], next = starts(x).find((o) => o.id !== s.id && !ui.off[o.id]);
  const body = gone ? `<div class="fhm-result"><h2>${gone.to ? `${E(gone.to)} has it now` : 'Set aside until tomorrow'}</h2><p>${gone.to ? `It’s on the to-do list${gone.due ? `, due ${nice(gone.due)}` : ''}. FranWallet didn’t message them, so here is a note you can send.` : 'It comes back if it still needs doing.'}</p>${gone.to ? `<blockquote>${E(handNote(s, { name: gone.to }, gone.due)).replace(/\n/g, '<br>')}</blockquote>${B('copy_note', ui.said === 'note' ? 'Copied' : 'Copy note')}` : ''}${B('undo', gone.to ? 'Show it on Home again' : 'Undo', 'plain', `data-id="${E(s.id)}"`)}</div>`
    : `${s.list ? `<ul class="fhm-stores">${s.list.map((l, i) => `<li><button type="button" data-h="go" data-i="${i}"><span><b>${E(l.name)}</b><small class="${l.late ? 'late' : ''}">${E(l.note)}</small></span><em>${E(s.act)}</em></button></li>`).join('')}</ul>` : `<div class="fhm-acts">${B('go', E(s.act), 'fhm-go')}</div>`}
      ${s.draft ? `<div class="fhm-letter"><h2>Message for ${E(s.draft.to)}</h2><textarea name="letter" rows="9" maxlength="4000" aria-label="Message">${E(ui.letter ?? s.draft.text)}</textarea><div class="fhm-acts">${B('copy_letter', ui.said === 'letter' ? 'Copied' : 'Copy message')}<a class="fhm-btn plain" data-h="mailto" href="${E(mailto(s.draft.subject, ui.letter ?? s.draft.text))}">Open in my email</a></div><p class="fhm-quiet">Written from your records. Change anything you like. Nothing is sent from here.</p></div>` : ''}
      ${people.length && !s.mail ? to ? handHtml(s, to, ui) : `<div class="fhm-give"><h2>Or give it to someone</h2><div class="fhm-acts">${people.map((p) => B('pick', E(p.name), '', `data-id="${E(p.id)}"`)).join('')}</div></div>` : ''}
      <div class="fhm-acts">${s.ask ? `<a class="fhm-btn" data-h="claude" href="${E(claudeLink(s.ask))}">Work on it in my Claude</a>` : ''}${B('later', 'Not today', 'plain')}</div>${ui.away ? awayHtml() : ''}`;
  return `<div class="fhm ph-no-capture"><div class="fhm-col">${B('home', '‹ Home', 'plain')}<h1 class="fhm-mine" tabindex="-1">${E(s.title)}</h1><div class="fhm-fran"><p class="fhm-did">${E(s.read)}</p><p>${E(s.say)}</p>${(s.more || []).map((m) => `<p class="fhm-quiet">${E(m)}</p>`).join('')}${ui.problem ? `<p class="late" role="alert">${E(ui.problem)}</p>` : ''}${body}</div>
    ${gone && next ? `<div class="fhm-acts">${B('start', 'Next: ' + E(next.title), 'fhm-go', `data-id="${E(next.id)}"`)}</div>` : ''}</div></div>`;
}
const awayHtml = () => `<div class="fhm-result" role="status"><h2>Press send in Claude</h2><p>Your question is typed in for you. Claude needs FranWallet connected under this sign-in, and the answer shows there.</p>${B('copy', 'Claude didn’t open? Copy the question')}</div>`;
function askedHtml(x, ui) {
  const found = about(ui.q, { email: !!x.box, all: !!x.rows }), near = found.length ? found : [['dashboard', 'Dashboard']];
  return `<div class="fhm ph-no-capture"><div class="fhm-col">${B('home', '‹ Home', 'plain')}<h1 class="fhm-mine" tabindex="-1">${E(ui.q)}</h1><div class="fhm-fran"><p>Your own Claude can answer this from your FranWallet records, on your Claude plan. Without Claude, the figures are on the page below.</p><div class="fhm-acts"><a class="fhm-btn fhm-go" data-h="claude" href="${E(claudeLink(asking(x, ui.q)))}">Open it in Claude</a></div>${ui.away ? awayHtml() : ''}
    ${near.length ? `<div class="fhm-give"><h2>Or see the figures here</h2><div class="fhm-acts">${near.map(([r, l]) => B('board', l, '', `data-route="${r}"`)).join('')}</div></div>` : ''}${ui.copied ? `<p role="status">${E(ui.copied)}</p>` : ''}</div></div></div>`;
}
const pageHtml = (x, ui) => { const s = ui.at && ui.kept;return s ? workHtml(s, x, ui) : ui.asked ? askedHtml(x, ui) : ui.all ? allHtml(x, ui) : homeHtml(x, ui); };

/** go(route, walletId, label) leaves for another page; give(item, person) puts it on the team's list; both belong to the wallet. */
function mount(host, { data, go, give, today, store }) {
  const saved = () => { try { return JSON.parse(store.getItem('fran-home-off') || '{}'); } catch { return {}; } }, keep = () => { try { store.setItem('fran-home-off', JSON.stringify(ui.off)); } catch { /* it just comes back sooner */ } };
  const ui = { q: '', at: null, kept: null, asked: false, all: false, away: false, copied: '', problem: '', off: Object.fromEntries(Object.entries(saved()).filter(([, v]) => v.until > today())) };
  const paint = (move) => { const f = host.querySelector('[name=q]'), typing = f && document.activeElement === f, a = typing && f.selectionStart;if (f) ui.q = f.value;const w = host.querySelector('[name=letter]');if (w) ui.letter = w.value;const d = host.querySelector('[name=due]');if (d && ui.to) ui.due = d.value;ui.day = today();host.innerHTML = pageHtml(data(), ui);core()?.fit?.(host);if (typing && !move) { const n = host.querySelector('[name=q]');n?.focus();n?.setSelectionRange(a, a); } if (move) { window.scrollTo?.(0, 0);host.querySelector('h1')?.focus({ preventScroll: true }); } };
  const home = () => { Object.assign(ui, { at: null, kept: null, asked: false, all: false, away: false, copied: '', problem: '', q: '' });const f = host.querySelector('[name=q]');if (f) f.value = '';paint(true); };
  const fresh = { to: null, due: '', letter: null, said: '' }, soonest = (s) => { const d = new Date(Date.parse(today()) + (s.late ? 1 : 3) * DAY);while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);const day = d.toISOString().slice(0, 10);return s.by && s.by < day ? s.by < today() ? today() : s.by : day; };
  const open = (id, kept) => { const s = starts(data()).find((o) => o.id === id) || kept;if (!s) return home();Object.assign(ui, fresh, { at: id, kept: s, asked: false, away: false, copied: '', problem: '' });paint(true); };
  const copied = async (text, what) => { try { await navigator.clipboard.writeText(text);ui.said = what;ui.problem = ''; } catch { ui.problem = 'Copying didn’t work. Select the words instead.'; }paint(); };
  const begin = (s, i = 0) => { if (s.run) return s.run();const l = s.list?.[i];return s.mail ? go('email', null, s.title, s) : go(l?.route || s.route, l?.here ? null : l?.wallet, s.title, s); };
  const acts = {
    home, all: () => { ui.all = true;paint(true); }, start: (b) => open(b.dataset.id), email: () => go('email'), board: (b) => go(b.dataset.route, null, ui.asked ? ui.q : null),
    go: (b) => { const s = b.dataset.id ? starts(data()).find((o) => o.id === b.dataset.id) : ui.kept;if (!s) return home();return begin(s, +b.dataset.i || 0); },
    later: () => { ui.off[ui.at] = { until: new Date(Date.parse(today()) + DAY).toISOString().slice(0, 10) };keep();paint(true); }, undo: (b) => { const o = ui.off[b.dataset.id];delete ui.off[b.dataset.id];keep();ui.problem = o?.to ? `It’s still on the to-do list for ${o.to}.` : '';paint(true); },
    give: async (b) => { const p = data().people.find((q) => q.id === b.dataset.id), s = ui.kept;if (ui.busy) return;ui.busy = true;ui.problem = '';const due = host.querySelector('[name=due]')?.value || '';try { await give(s, p, due || null);ui.off[s.id] = { to: p.name, due, until: new Date(Date.parse(today()) + 4 * DAY).toISOString().slice(0, 10) };keep(); } catch { ui.problem = 'That didn’t go on the list. Try again in a minute.'; }ui.busy = false;if (ui.kept === s) paint(true); },
    pick: (b) => { ui.to = data().people.find((q) => q.id === b.dataset.id) || null;ui.due = soonest(ui.kept);ui.problem = '';paint();host.querySelector('.fhm-hand .fhm-go')?.focus(); }, unpick: () => { const d = host.querySelector('[name=due]');d?.remove();ui.to = null;paint(); },
    mailto: (b) => { const t = host.querySelector('[name=letter]')?.value;if (t) b.href = mailto(ui.kept.draft.subject, t); }, copy_letter: () => copied(host.querySelector('[name=letter]').value, 'letter'), copy_note: () => { const g = ui.off[ui.at];return copied(handNote(ui.kept, { name: g.to }, g.due), 'note'); },
    claude: () => { setTimeout(() => { ui.away = true;paint(); }, 400); }, copy: async () => { try { await navigator.clipboard.writeText(ui.kept?.ask || asking(data(), ui.q));ui.copied = 'Copied. Paste it into Claude.'; } catch { ui.copied = 'Copying didn’t work. Select your question above instead.'; }if (ui.kept) ui.problem = ui.copied;paint(); },
  };
  host.onclick = (e) => { const b = e.target.closest('[data-h]');if (b) return acts[b.dataset.h]?.(b); };
  host.oninput = (e) => { if (e.target.name === 'letter') core()?.fit?.(host); };
  host.onchange = (e) => { if (e.target.name !== 'due') return;ui.due = e.target.value;const s = host.querySelector('[data-due]');if (s) s.textContent = ui.due ? 'Due ' + nice(ui.due) : 'No date'; };
  host.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.name === 'q') { e.preventDefault();e.target.form.requestSubmit(); } };
  host.onsubmit = (e) => { e.preventDefault();ui.q = e.target.elements.q.value.trim();if (!ui.q) return;ui.asked = true;ui.away = false;paint(true); };
  return { paint, home, open, begin, ui };
}

// ---------- made-up stores for ?home=demo and the tests ----------
function demo(today) {
  const back = (n) => new Date(Date.parse(today) - n * DAY).toISOString().slice(0, 10), k = (o) => new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1 + o, 15)).toISOString().slice(0, 7), end = (key) => new Date(Date.UTC(+key.slice(0, 4), +key.slice(5, 7), 0)).toISOString().slice(0, 10);
  const row = (id, name, cash, sales, x = {}) => ({ wallet: { id, name, wallet_type: 'store' }, summary: { cash, bankDate: today, bankAction: false, bankStatus: 'Current', accounts: [{ type: 'checking', available: cash }], latest: { key: k(-1) }, booksDate: today, financial: [-3, -2, -1].map((o) => ({ key: k(o), start: k(o) + '-01', end: end(k(o)), income: sales + o * 900, operating: sales * .1, labor: Math.round(sales * .27), partial: false })), pay: { months: [{ start: today.slice(0, 8) + '01', end: back(+today.slice(8) > 3 ? 2 : 0), cost: sales * .22, hours: 900 }] }, insurance: [{ coverage_type: 'General liability', carrier: 'Sample Mutual', expiration: back(-200) }], bill: { connected: true, incomplete: false }, scheduling: { end: move(today, 13), days: Array.from({ length: 28 }, (_, i) => ({ date: move(today, i - 14), hours: 34, shifts: 6, published_hours: 34 })) }, ...x } });
  const next = move(weekStart(today), 7), later = (posted) => ({ scheduling: { end: move(today, 13), days: Array.from({ length: 28 }, (_, i) => move(today, i - 14)).filter((d) => posted !== null || d < next).map((date) => ({ date, hours: 31, shifts: 5, published_hours: date < next ? 31 : posted })) } });
  return [row('s1', 'Lakeview', 31200, 82400), row('s2', 'Northside', 24750, 73900, { bankAction: true, bankStatus: 'Sign in again', bankDate: back(6) }), row('s3', 'Eastgate', 15480, 61200, { ...later(null), insurance: [{ coverage_type: 'General liability', carrier: 'Sample Mutual', expiration: back(-12) }] }), row('s4', 'Harbor', 19870, 58800, { ...later(20), financial: [-3, -2].map((o) => ({ key: k(o), start: k(o) + '-01', end: end(k(o)), income: 58000, operating: 5000, partial: false })) })];
}

// ---------- wallet.html ----------
function attach() {
  const asked = new URLSearchParams(location.search), main = document.querySelector('#view-wallet .main'), nav = document.getElementById('release-nav');if (!main || !nav) return;
  const isDemo = asked.get('home') === 'demo', elsewhere = ['today', 'email', 'invoices'].some((k) => asked.has(k)), today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), person = () => typeof ME === 'undefined' ? null : ME?.id || null;
  let state = null, life = null, box = null, mine = null, team = null, who = null, at = 'dashboard', trail = null, landed = null;
  const page = document.createElement('div'), button = document.createElement('button'), bar = document.createElement('div');page.className = 'page';page.id = 'page-home';main.append(page);button.type = 'button';button.className = 'nav-item release-nav';button.dataset.page = 'home';button.innerHTML = '<span>Home</span>';button.hidden = true;bar.className = 'fhm-trail';bar.hidden = true;main.prepend(bar);
  const wallet = () => typeof WALLET_ID === 'undefined' ? null : WALLET_ID, list = () => typeof WALLETS === 'undefined' ? [] : WALLETS, everyone = () => wallet() === 'all', api = window.FranDesk && (isDemo ? window.FranDesk.demo() : window.FranDesk.api), M = window.FranWalletModel;
  /** Home is for wallets the person owns. Someone with no store yet, or with limited access, keeps the page made for them. */
  const RUN = 'operations', seeAs = asked.get('as') === RUN, limited = () => list().filter((w) => w.access_role === RUN), runner = () => !!person() && limited().length > 0 && !list().some((w) => !w.access_role && !w.team_role);let ran = null;
  const theirs = () => { if (!person()) return false;if (runner()) return true;const own = list().filter((w) => !w.access_role && !w.team_role);return everyone() ? own.length > 0 : own.some((w) => w.id === wallet()); };
  const setup = () => { // what a store still has to connect, through the same screens the setup guide uses
    const A = window.FRAN_SETUP_ACTIONS, F = window.FranFormation, f = F?.status?.(), out = [];
    if (f && f.walletId === state.wallet.id && (f.withTeam || f.unfinished) && f.phase !== 'done') out.push({ id: 'formation', rank: 99, title: f.title, why: 'Your new company', say: f.sub, act: f.action, read: 'From your company setup', run: () => F.open() });
    if (A) for (const [k, title, why, say] of [['bank', 'Connect the bank account', 'So cash shows up here', 'You sign in on your bank’s own screen. FranWallet can read balances and transactions. It can’t move money, and it never sees your password.'], ['qbo', 'Connect QuickBooks', 'For sales, profit and labor', 'You sign in on QuickBooks’ own screen. If someone else keeps your books, you can invite them instead.'], ['payroll', 'Add your payroll', 'To see what labor costs', 'Connect Gusto, or add a report from the payroll service you use.']]) if (!A.connected(k)) out.push({ id: 'setup-' + k, rank: 45, title, why, say, act: 'Continue', read: `Not in ${short(state.wallet)} yet`, run: () => A.preflight(k) });
    return out;
  };
  /** Payments still to review, from the list the Finance page reads. Home asks for it once for each store, and gives up quietly. */
  let ledger = null, asked4 = null;const wantsLedger = () => (state.banks || []).length > 0 && !!window.FranSpendLedger, reviews = () => ledger?.wallet === state.wallet.id ? M.toReview(ledger.data) : 0, shut = () => ['closed', 'sold'].includes((life?.records || []).find((r) => r.kind === 'entity')?.data?.operating_status);
  const readLedger = () => { if (at !== 'home' || !state || asked4 === state.wallet.id || !wantsLedger() || ledger?.wallet === state.wallet.id) return;const id = asked4 = state.wallet.id;window.FranSpendLedger.ensure();setTimeout(() => { if (ledger?.wallet !== id && state?.wallet.id === id) { ledger = { wallet: id, data: null };soon(); } }, 15e3); };
  const data = () => {
    const x = { today: today(), P: window.FranPortfolioModel, demo: isDemo, people: [], box, desk: [], left: 0 }, d = deskStarts(box, mine, x.today, seeAs || runner() ? null : team);x.desk = d.out;x.left = d.left;
    x.people = box?.names?.length && box.lead ? box.names : team?.people?.length > 1 ? team.people : [];
    if (seeAs || runner()) x.runs = true;
    if (seeAs) { // the owner looking at what someone who runs stores will open to
      const to = String(asked.get('name') || '').trim().toLowerCase(), n = to && box?.names?.find((q) => q.name.toLowerCase() === to), own = n ? { ...box, lead: false, open: box.open.filter((t) => t.given_to === n.id) } : null, w = deskStarts(own, null, x.today);
      Object.assign(x, { desk: w.out, left: w.left, box: own, people: [], preview: `This is what ${n ? n.name : 'someone who runs stores'} will open to: their own to-dos, hours, labor and sales. No cash, loans or profit.` });
    }
    if (isDemo) return { ...x, rows: demo(x.today) };
    if (runner()) { const all = limited();if (ran?.who !== person()) { const mark = ran = { who: person(), rows: [], total: all.length };window.FranPortfolio?.readAll?.(all, (r) => { if (ran === mark) { mark.rows.push(r);soon(); } }).catch(() => { if (ran === mark) { mark.total = mark.rows.length;soon(); } }); }return { ...x, rows: ran.rows.filter((r) => !['closed', 'sold'].includes(r.summary?.company?.operating_status)), total: ran.total, loading: ran.rows.length < ran.total, failed: ran.rows.length < ran.total ? 0 : ran.rows.filter((r) => r.error).length }; }
    const w = everyone() ? null : list().find((q) => q.id === wallet());if (w) x.here = { name: short(w), parent: ['management', 'holding'].includes(w.wallet_type) };
    if (everyone()) { const p = window.FranPortfolio?.peek?.() || { rows: [], loading: true, total: 0 };return { ...x, rows: p.rows, loading: p.loading, total: p.total, failed: p.loading ? 0 : p.rows.filter((r) => r.error).length }; }
    if (!state) return { ...x, loading: true };
    const r = state.records || [];x.setup = setup();x.one = { name: short(state.wallet), list: M ? M.priorities(state, life, x.today) : [], short: M ? oneShort(M, state, x.today) : [], more: M ? oneMore(M, state, x.today, { renewals: window.FranRenewals?.() || [], review: reviews(), list: M.priorities(state, life, x.today), shut: shut() }) : [], insights: M ? oneInsights(M, state, x.today) : [], sources: [(state.banks || []).length && 'bank accounts', (state.books || []).length && 'QuickBooks', r.some((q) => q.kind === 'payroll') && 'payroll', r.some((q) => q.kind === 'document') && 'saved files'].filter(Boolean) };
    x.checking = state.laborStatus === 'loading' || wantsLedger() && ledger?.wallet !== state.wallet.id;return x;
  };
  const switchOn = (route) => window.switchTab(route);
  const go = (route, id, label, s) => { trail = label ? { label, from: wallet(), at: view.ui.at, kept: view.ui.kept } : null;if (id && !isDemo && id !== wallet()) setActiveWallet(id);const D = window.FranDesk;
    if (isDemo && (s?.mail || s?.bill)) return location.assign(`?${s.mail ? 'email' : 'invoices'}=demo&open=${encodeURIComponent(s.mail || s.bill)}`);
    if (s?.mail && D?.openMail) return D.openMail(s.mail);if (s?.bill && D?.openBill) return D.openBill(s.bill);if (s?.plan && !isDemo && !runner() && window.FranLaborAgent?.open) return window.FranLaborAgent.open();switchOn(route);
    if (s?.review) document.querySelector('#page-banking [data-fin-view="transactions"]')?.click(); };
  const give = async (s, p, due) => { const title = handTitle(s);if (box?.names?.length) box = await api({ action: 'inbox_add', title, due_on: due, given_to: p.id });else team = await api({ action: 'save_item', kind: 'todo', title, due_on: due, owner_id: p.id, amount_state: 'unchecked' }); };
  /** Today opens on the same job as Home, and its replies use the same sales figures. Nothing is offered until every store has been read. */
  const ready = () => { if (!theirs()) return null;const x = data();return x.loading ? null : x; };
  Object.assign(window.FranHome, { first: () => { const x = ready();return x && firstJob(x, view.ui.off); }, list: () => { const x = ready();return x ? starts(x).filter((s) => !view.ui.off[s.id]) : []; }, begin: (id) => { const s = starts(data()).find((o) => o.id === id);if (s) view.begin(s); }, rows: () => ready()?.rows || [], day: today, work: (id) => { trail = null;switchOn('home');view.open(id); } });
  const view = mount(page, { data, go, give, today, store: isDemo ? { getItem: () => null, setItem() {} } : localStorage });
  /** The way back: shown on whichever page a piece of work led to, until the person is home again or closes it. */
  const crumb = () => { bar.hidden = !trail || at === 'home';if (!bar.hidden) bar.innerHTML = `<button type="button" class="fhm-btn plain" data-back>‹ Back to: ${E(trail.label)}</button><button type="button" class="fhm-btn plain" data-end aria-label="Close this bar">Close</button>`; };
  bar.onclick = (e) => { if (e.target.closest('[data-end]')) { trail = null;return crumb(); }if (!e.target.closest('[data-back]')) return;const t = trail;if (t.from && t.from !== wallet() && !isDemo) setActiveWallet(t.from);switchOn('home');if (t.at) view.open(t.at, t.kept); };
  /** Home can be ready before the wallet has finished opening. The wallet's own first page, the dashboard, must not replace it then. */
  let early = false;const starting = () => !!document.getElementById('view-wallet')?.classList.contains('hidden');
  const old = window.switchTab;window.switchTab = function (route, ...a) { if (early && route === 'dashboard' && at === 'home') route = 'home';if (!starting()) early = false;if (route === 'home' && !theirs()) route = 'dashboard';at = route;old(route, ...a);button.classList.toggle('active', route === 'home');button.setAttribute('aria-current', route === 'home' ? 'page' : 'false');crumb();if (route === 'home') { view.paint();readLedger(); } };
  button.onclick = () => { trail = null;view.home();switchOn('home'); };
  /** The example can open on one job, so Today's example leads to the same place. */
  let want = isDemo ? asked.get('job') : null;
  const soon = () => { if (want && at === 'home' && starts(data()).some((s) => s.id === want)) { const job = want;want = null;view.open(job); }
    if (at === 'home') { view.paint();readLedger(); }window.dispatchEvent(new Event('fran:home')); };
  const desk = async () => { const id = person();if (who !== id) box = mine = team = null;if (!id || who === id || !api) return void (who = id);who = id;try { const v = await api({ action: 'view' });if (person() !== id) return;mine = v.shared ? null : v;if (v.inbox || isDemo) { const b = await api({ action: 'inbox' });if (person() === id) box = b;if (b.lead && !isDemo && b.connection.status === 'active' && !(Date.now() - Date.parse(b.sorted_at) < 15 * 6e4)) api({ action: 'inbox_sort' }).then((n) => { if (person() === id) { box = n;soon(); } }).catch(() => { /* Email says why on its own page */ }); }if (!v.shared && v.team) { const t = await api({ action: 'team' });if (person() === id) team = t; } } catch { /* Email and Today aren't switched on for this person */ }if (person() === id) soon(); };
  window.addEventListener('fran:location', (e) => {
    state = e.detail && !e.detail.wallet.access_role ? e.detail : null;if (!state || life?.id !== state.wallet.id) life = null;
    setTimeout(() => {
      const mineToSee = theirs();nav.prepend(button);button.hidden = !mineToSee;if (mineToSee) nav.hidden = false;window.FranDesk?.place?.();const label = nav.querySelector('[data-page=dashboard] span');if (label) label.textContent = mineToSee ? 'Dashboard' : 'Home';
      if (!mineToSee && at === 'home') switchOn('dashboard');desk();
      // Signing in opens Home once. A link that asked for another page keeps it, and so does the person's own choice afterwards.
      if (mineToSee && landed !== person()) { landed = person();if (at === 'dashboard' && !elsewhere && !(state && asked.has('view'))) { const u = new URL(location.href);if (state) u.searchParams.set('view', 'home');else u.searchParams.delete('view');history.replaceState(null, '', u);early = starting();return switchOn('home'); } }soon();
    });
  });
  window.addEventListener('fran:readiness', (e) => { life = e.detail?.life && e.detail.location ? { ...e.detail.life, id: e.detail.location.wallet?.id } : null;soon(); });for (const e of ['fran:portfolio', 'fran:store-labor']) window.addEventListener(e, soon);window.addEventListener('fran:ledger', (e) => { ledger = e.detail;soon(); });window.addEventListener('fran:team', (e) => { if (team && e.detail?.items) { team = e.detail;soon(); } });window.addEventListener('fran:formation-status', soon);
}
window.FranHome = { mount, demo, core: { starts, firstJob, goLabel, moreLabel, oneMore, oneWeek, monthSales, storeStarts, oneStarts, oneShort, weekOfPay, deskStarts, insights, storeInsights, runInsights, scheduleGaps, weekStart, oneInsights, sources, about, pageHtml, claudeLink } };attach();
})();
