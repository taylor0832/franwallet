/* Store team: people who see sales, hours and store issues on chosen stores, and nothing else.
   What each person is paid is a separate choice, off unless an owner or co-admin turns it on.
   Three pages. "Your stores" is what they open. "Next week" is the labor plan for those stores, to read only. "People" is where an owner or co-admin adds and removes them.
   The server decides what each answer holds; this file only shows it. Nothing here sends an email. */
(() => { 'use strict';
const ROLE = 'operations', DAY = 864e5, OPEN = ['home', 'stores', 'week', 'email', 'today'];
const E = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MESSAGES = {
  OWNER_ONLY: 'Only the owner or a co-admin of these stores can add or remove people.',
  HAS_OTHER_ACCESS: 'That person can already see more than this on one of these stores. Remove their other access first, then add them here.',
  STORES_ONLY: 'Choose stores only. Parent companies hold loans and ownership.',
  STORE_TEAM_INVALID: 'Enter one email address and choose at least one store.',
  CONFIRMED_EMAIL_REQUIRED: 'Confirm the email on your own sign-in first.',
};
const SEES = ['Daily, weekly and monthly sales', 'Scheduled and worked hours', 'Labor cost as a store total', 'Missed clock-outs, open shifts and other store issues', 'Next week’s labor plan, to read but not change'], PAY = 'What each person is paid: hours, gross pay and tips', NOT = ['Bank accounts and cash', 'Loans and bills', 'Profit', 'Documents and company papers'];
const plural = (n, one) => n + ' ' + one + (n === 1 ? '' : 's'), short = (name) => String(name || '').replace(/^Crumbl\s*[—-]\s*/, '');
const isDay = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || ''), nice = (d) => isDay(d) ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(d)) : '';
const dated = (t) => E(t).replace(/\b\d{4}-\d{2}-\d{2}\b/g, nice), money = (n) => n === null || n === undefined ? 'Not saved' : '$' + Math.round(n).toLocaleString('en-US'), hrs = (n) => n === null || n === undefined ? 'Not read' : Math.round(n).toLocaleString('en-US');
const move = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10), weekStart = (d) => move(d, -((new Date(d).getUTCDay() + 1) % 7)); // the work week runs Saturday to Friday

// ---------- which wallets these are ----------
const isStore = (wallets, id) => wallets.some((w) => w.id === id && w.access_role === ROLE);
/** True for someone whose every wallet is one of these: they get only the pages in OPEN. */
const only = (wallets) => wallets.length > 0 && wallets.every((w) => w.access_role === ROLE);
/** Add the stores this person was named on. A wallet they already have keeps the access it came with. */
const merge = (wallets, mine) => [...wallets, ...(mine || []).filter((w) => !wallets.some((x) => x.id === w.id)).map((w) => ({ ...w, access_role: ROLE }))];

// ---------- your stores ----------
/** One payday at a time. A figure Gusto didn't list says so. */
function payHtml(x) {
  if (!x.pays) return '';
  const runs = x.pay?.payrolls || [], run = runs.find((p) => p.payday + p.period_start === x.payday) || runs[0], dollars = (n) => n === null ? 'Not listed' : '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), hours = (n) => n === null ? 'Not listed' : n.toLocaleString('en-US');
  return `<section aria-labelledby="fst-pay"><h2 id="fst-pay">Pay by person</h2>${x.pay === undefined ? '<p class="fhm-quiet" role="status">Reading payroll…</p>' : x.pay === null ? '<p class="late" role="alert">Payroll couldn’t be read just now.</p>' : !run ? '<p class="fhm-quiet">No payroll is saved for the last six weeks.</p>' : `
    <div class="fst-days" role="group" aria-label="Payday">${runs.map((p) => `<button type="button" class="fhm-btn" data-st="payday" data-id="${E(p.payday + p.period_start)}" aria-pressed="${p === run}">${nice(p.payday)}</button>`).join('')}</div>
    <p class="fhm-quiet">${run.period_start ? `For work from ${nice(run.period_start)} to ${nice(run.period_end)}. ` : ''}Gross pay is before taxes and includes tips.</p>
    <div class="fst-wide"><table><tr><th scope="col">Person</th><th scope="col">Hours</th><th scope="col">Overtime</th><th scope="col">Tips</th><th scope="col">Gross pay</th></tr>${run.people.map((p) => `<tr><th scope="row">${E(p.name)}</th><td>${hours(p.regular_hours)}</td><td>${p.overtime_hours === null ? '' : hours(p.overtime_hours)}</td><td>${dollars(p.tips)}</td><td>${dollars(p.gross_pay)}</td></tr>`).join('')}</table></div>`}</section>`;
}
/** One row per store. A figure that could not be read stays unknown; it is never shown as zero. */
function table({ sales, labor, issues }, today) {
  const from = weekStart(today), by = new Map(), row = (id, name) => by.get(id) || by.set(id, { id, name: short(name), sales: null, hours: null, issues: null }).get(id);
  for (const s of sales?.stores || []) row(s.wallet_id, s.store).sales = s;
  for (const s of labor?.stores || []) { const sum = (key, list) => list.some((d) => d[key] !== null) ? list.reduce((n, d) => n + (Number(d[key]) || 0), 0) : null, week = s.days.filter((d) => d.date >= from && d.date <= move(from, 6));row(s.wallet_id, s.store).hours = { worked: sum('worked_hours', week.filter((d) => d.date <= today)), scheduled: sum('scheduled_hours', week), gap: week.some((d) => d.date < today && d.worked_hours === null), days: week }; }
  for (const s of issues?.stores || []) row(s.wallet_id, s.store).issues = s.issues;
  return [...by.values()].sort((a, b) => (b.issues?.length || 0) - (a.issues?.length || 0) || a.name.localeCompare(b.name));
}
const todo = (r) => r.issues === null ? 'Not checked' : r.issues.length ? plural(r.issues.length, 'thing') + ' to sort out' : 'Nothing to sort out';
const B = (act, label, cls = '', extra = '') => `<button type="button" class="fhm-btn ${cls}" data-st="${act}" ${extra}>${label}</button>`;
function storesHtml(x, today) {
  if (x.loading) return '<div class="fhm fst"><h1 tabindex="-1">Your stores</h1><p class="fhm-quiet" role="status">Reading sales and hours…</p></div>';
  const rows = table(x, today), open = rows.find((r) => r.id === x.at);if (open) return storeHtml(open, x, today);
  const first = rows.find((r) => r.issues?.length), total = x.sales?.total, end = x.sales?.periods?.yesterday?.end, off = [!x.sales && 'Sales', !x.labor && 'Hours', !x.issues && 'Store issues'].filter(Boolean);
  const figure = (label, v, partial) => `<div><dt>${label}</dt><dd>${v}</dd>${partial ? '<small class="late">Some days are missing</small>' : ''}</div>`;
  return `<div class="fhm fst"><h1 tabindex="-1">Your stores</h1>${off.length ? `<p class="late" role="alert">${off.join(' and ')} couldn’t be read just now. ${B('again', 'Try again', 'plain')}</p>` : ''}
    ${total ? `<dl class="fst-top">${figure(`Sales on ${nice(end)}`, money(total.yesterday.net_sales), total.yesterday.partial)}${figure('Week to date', money(total.week_to_date.net_sales), total.week_to_date.partial)}${figure('Month to date', money(total.month_to_date.net_sales), total.month_to_date.partial)}</dl>` : ''}
    ${first ? `<div class="fst-next"><p><b>Start with ${E(first.name)}.</b> ${dated(first.issues[0].what)}.</p>${B('open', 'Open ' + E(first.name), 'fhm-go', `data-id="${E(first.id)}"`)}</div>` : ''}
    <ul class="fst-list" aria-label="Stores">${rows.map((r) => `<li><button type="button" data-st="open" data-id="${E(r.id)}"><b>${E(r.name)}</b><span><small>${end ? nice(end) : 'Yesterday'}</small>${money(r.sales?.yesterday.net_sales)}</span><span><small>Month to date</small>${money(r.sales?.month_to_date.net_sales)}</span><span><small>Hours this week</small>${r.hours && (r.hours.worked !== null || r.hours.scheduled !== null) ? `${hrs(r.hours.worked)} of ${hrs(r.hours.scheduled)}` : 'Not read'}</span><em class="${r.issues?.length ? 'late' : ''}">${todo(r)}</em></button></li>`).join('') || '<li class="fhm-quiet">No stores to show yet.</li>'}</ul>
    <p class="fhm-quiet">Sales come from the Crumbl dashboard and hours from When I Work. Hours show worked so far, of what is scheduled for Saturday to Friday.</p></div>`;
}
function storeHtml(r, x, today) {
  const days = Array.from({ length: 7 }, (_, i) => move(today, -1 - i)), sold = new Map((r.sales?.days || []).map((d) => [d.date, d.net_sales])), begins = x.sales?.periods ? [x.sales.periods.week_to_date.start, x.sales.periods.month_to_date.start].sort()[0] : today;
  return `<div class="fhm fst">${B('stores', '‹ All stores', 'plain')}<h1 tabindex="-1">${E(r.name)}</h1>
    <section aria-labelledby="fst-do"><h2 id="fst-do">${todo(r)}</h2><ul class="fst-issues">${(r.issues || []).map((i) => `<li><b>${dated(i.what)}</b><p>${dated(i.next_step)}</p>${i.people?.length ? `<p class="fst-names">${i.people.map((p) => `<span>${E(p.name)}, ${nice(p.date)}</span>`).join('')}</p>` : ''}${i.kind === 'open_shifts' ? `<p class="fst-names">${i.days.map((d) => `<span>${nice(d)}</span>`).join('')}</p>` : ''}</li>`).join('')}</ul></section>
    <div class="fst-two"><section aria-labelledby="fst-sales"><h2 id="fst-sales">Sales by day</h2><table>${days.filter((d) => d >= begins).map((d) => `<tr><th scope="row">${nice(d)}</th><td>${money(sold.get(d))}</td></tr>`).join('') || '<tr><td>Sales couldn’t be read just now.</td></tr>'}</table></section>
    <section aria-labelledby="fst-hours"><h2 id="fst-hours">Hours this week</h2>${r.hours ? `<table><tr><th scope="col">Day</th><th scope="col">Worked</th><th scope="col">Scheduled</th></tr>${r.hours.days.map((d) => `<tr><th scope="row">${nice(d.date)}</th><td>${d.date > today ? '' : hrs(d.worked_hours)}</td><td>${hrs(d.scheduled_hours)}</td></tr>`).join('')}</table>` : '<p class="fhm-quiet">When I Work isn’t connected or couldn’t be read.</p>'}</section></div>${payHtml(x)}</div>`;
}

// ---------- next week ----------
const GAP = 4, dayName = (d) => new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(d)), known = (v) => v !== null && v !== undefined, set = (n) => known(n) ? h1(n) : 'Not set', h1 = (n) => known(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 1 }) : 'Not read', hoursOf = (n) => h1(n) + (Math.abs(n) === 1 ? ' hour' : ' hours');
/** What stands between this store and its plan, the largest thing first. Empty when nothing does. late: worth opening first. */
function weekState(s) {
  const done = s.status === 'approved', plan = done ? 'the plan' : 'the suggestion', asks = (s.missing || []).join(' ').replace('Someone still has', 'The owner still has');
  const w = s.next_week || {}, bare = (w.days || []).filter((d) => d.open && d.published_hours === 0), off = known(w.published_hours) && known(w.planned_hours) ? w.published_hours - w.planned_hours : null;
  if (s.status === 'missing' || !known(w.planned_hours) && s.status !== 'waiting') return { rank: 0, late: true, text: 'No plan yet', more: (s.missing || []).join(' ') || 'This store’s plan couldn’t be worked out.' };
  if (w.published_hours === 0) return { rank: 1, late: true, text: 'No shifts published', more: `Nothing is published in When I Work yet. ${s.status === 'waiting' ? asks || 'The owner still has to choose the hours for this week.' : done ? `The plan is ${hoursOf(w.planned_hours)}.` : `The suggestion is ${hoursOf(w.planned_hours)}, and the owner hasn’t approved it yet.`}` };
  if (bare.length) return { rank: 2, late: true, text: `${plural(bare.length, 'open day')} without shifts`, more: `${bare.map((d) => dayName(d.date)).join(' and ')} ${bare.length === 1 ? 'has' : 'have'} no published shifts.` };
  if (s.status === 'waiting') return { rank: 3, late: false, text: 'Waiting for an answer', more: `${asks || 'The owner still has a question to answer about this store’s week.'} Leave the schedule as it is for now.` };
  if (off !== null && Math.abs(off) > GAP) return { rank: 4, late: done, text: `${hoursOf(Math.abs(off))} ${off > 0 ? 'over' : 'under'} ${plan}`, more: `${hoursOf(w.published_hours)} are published and ${plan} is ${hoursOf(w.planned_hours)}. ${done ? off > 0 ? `Take ${hoursOf(off)} off the schedule in When I Work.` : `Add ${hoursOf(-off)} to the schedule in When I Work.` : 'The owner hasn’t approved it yet, so leave the schedule as it is for now.'}` };
  return { rank: 5, late: false, text: known(off) ? done ? 'On plan' : 'Close to the suggestion' : 'Schedule not read', more: '' };
}
const weekRows = (p) => (p.stores || []).map((s) => ({ ...s, name: short(s.name), state: weekState(s) })).sort((a, b) => a.state.rank - b.state.rank || a.name.localeCompare(b.name));
const hoursLabel = (rows) => rows.every((r) => r.status === 'approved') ? 'Planned hours' : 'Suggested hours';
const fact = (label, v, note = '', late = false) => `<div><dt>${label}</dt><dd>${v}</dd>${note ? `<small class="${late ? 'late' : ''}">${note}</small>` : ''}</div>`;
/** x.plan: undefined while it is being read, null when it couldn't be, otherwise the server's answer. Nothing here can be changed or sent. */
function weekHtml(x) {
  const p = x.plan, head = (sub) => `<h1 tabindex="-1">Next week</h1>${sub}`;
  if (p === undefined) return `<div class="fhm fst">${head('<p class="fhm-quiet" role="status">Reading the plan…</p>')}</div>`;
  if (p === null) return `<div class="fhm fst">${head('<p class="late" role="alert">The plan couldn’t be read just now.</p>')}${B('week-again', 'Try again', 'fhm-go')}</div>`;
  const rows = weekRows(p), open = rows.find((r) => r.wallet_id === x.at);if (open) return weekStoreHtml(open, x.today, rows.some((r) => r.labor_shown === true));
  const first = rows.find((r) => r.state.late), span = rows.map((r) => r.next_week).find((w) => w?.start), sum = (key) => { const has = rows.filter((r) => known(r.next_week?.[key]));return { v: has.length ? has.reduce((n, r) => n + r.next_week[key], 0) : null, out: rows.length - has.length }; };
  const total = (label, key, show) => { const t = sum(key);return fact(label, show(t.v), t.out && t.v !== null ? `${plural(t.out, 'store')} left out` : '', true); }, whole = (n) => known(n) ? Math.round(n).toLocaleString('en-US') : 'Not read';
  // People subtract one hours total from the other, so each is shown only when it covers every store.
  const hoursTotal = (label, key, none) => { const t = sum(key);return t.out ? fact(label, 'Not complete', `${plural(t.out, 'store')} ${none}`, true) : fact(label, whole(t.v)); };
  return `<div class="fhm fst">${head(span ? `<p class="fhm-quiet">${nice(span.start)} to ${nice(span.end)}</p>` : '')}
    ${rows.length ? `<dl class="fst-top">${total('Expected sales', 'expected_sales', money)}${hoursTotal(hoursLabel(rows), 'planned_hours', 'not set yet')}${hoursTotal('Published hours', 'published_hours', 'not read')}</dl>` : ''}
    ${first ? `<div class="fst-next"><p><b>Start with ${E(first.name)}.</b> ${E(first.state.more)}</p>${B('week-open', 'Open ' + E(first.name), 'fhm-go', `data-id="${E(first.wallet_id)}"`)}</div>` : rows.length && rows.every((r) => r.state.rank === 5 && r.state.more === '' && known(r.next_week?.published_hours)) ? `<p>Every store’s published schedule is close to ${hoursLabel(rows) === 'Planned hours' ? 'its plan' : 'what’s suggested'}.</p>` : ''}
    <ul class="fst-list" aria-label="Stores">${rows.map((r) => `<li><button type="button" data-st="week-open" data-id="${E(r.wallet_id)}"><b>${E(r.name)}</b><span><small>Expected sales</small>${money(r.next_week?.expected_sales)}</span><span><small>${hoursLabel([r]).split(' ')[0]}</small>${set(r.next_week?.planned_hours)}</span><span><small>Published</small>${h1(r.next_week?.published_hours)}</span><em class="${r.state.late ? 'late' : ''}">${E(r.state.text)}</em></button></li>`).join('') || '<li class="fhm-quiet">No stores to plan yet.</li>'}</ul>
    <p class="fhm-quiet">${hoursLabel(rows) === 'Planned hours' ? 'This is the approved plan. Only the owner can change it.' : 'Suggested hours aren’t final until the owner approves them.'}</p></div>`;
}
function weekStoreHtml(r, today = '', others = false) {
  // Until its Saturday is over, the week before the planned one is still this week, and its totals aren't in.
  const w = r.next_week || {}, l = r.last_week || {}, running = !!today && !!l.end && l.end >= today, percent = (n) => known(n) ? n + '% of sales' : 'Not known', goal = known(r.goal_percent) ? `Goal ${r.goal_percent}%` : '', labor = (o) => r.labor_shown === true ? fact('Labor', percent(o.labor_percent), goal, known(o.labor_percent) && known(r.goal_percent) && o.labor_percent > r.goal_percent) : '';
  return `<div class="fhm fst">${B('week', '‹ Next week', 'plain')}<h1 tabindex="-1">${E(r.name)}</h1>
    <div class="fst-plan"><h2>${E(r.state.text)}</h2>${r.state.more ? `<p>${E(r.state.more)}</p>` : ''}</div>
    <section aria-labelledby="fst-plan-next"><h2 id="fst-plan-next">${w.start ? `${nice(w.start)} to ${nice(w.end)}` : 'Next week'}${r.status === 'approved' ? ', approved' : ', not approved yet'}</h2><dl class="fst-top">${fact('Expected sales', money(w.expected_sales))}${fact(hoursLabel([r]), set(w.planned_hours), known(w.goal_hours) ? `Goal hours ${h1(w.goal_hours)}` : '')}${fact('Published hours', h1(w.published_hours))}${labor(w)}</dl>
    ${w.days?.length ? `<table><tr><th scope="col">Day</th><th scope="col">Published</th><th scope="col">${r.status === 'approved' ? 'Plan' : 'Suggested'}</th></tr>${w.days.filter((d) => d.open || d.published_hours).map((d) => `<tr><th scope="row">${dayName(d.date)}</th><td>${h1(d.published_hours)}</td><td>${set(d.planned_hours)}</td></tr>`).join('')}</table>` : ''}${others && r.labor_shown !== true ? '<p class="fhm-quiet">Labor as a share of sales isn’t shown for this store.</p>' : ''}</section>
    ${running ? `<section aria-labelledby="fst-plan-last"><h2 id="fst-plan-last">This week, ${nice(l.start)} to ${nice(l.end)}</h2><p>Sales and worked hours show here once the week is over.${known(l.scheduled_hours) ? ` ${hoursOf(l.scheduled_hours)} are scheduled.` : ''}</p></section></div>` : `<section aria-labelledby="fst-plan-last"><h2 id="fst-plan-last">${l.start ? `Last week, ${nice(l.start)} to ${nice(l.end)}` : 'Last week'}</h2><dl class="fst-top">${fact('Sales', money(l.sales), l.closed_dates?.length ? 'Closed ' + l.closed_dates.map(nice).join(', ') : '')}${fact('Worked hours', h1(l.worked_hours), known(l.scheduled_hours) ? `Scheduled ${h1(l.scheduled_hours)}` : '')}${labor(l)}</dl>
    ${l.unapproved_entries ? `<p class="late">${l.unapproved_entries === 1 ? '1 timesheet entry isn’t' : l.unapproved_entries + ' timesheet entries aren’t'} approved yet, so these hours can still change.</p>` : ''}</section></div>`}`;
}

// ---------- people ----------
/** One entry per person, with the stores they were named on. */
function people(view) {
  const names = new Map(view.stores.map((s) => [s.id, s.name])), by = new Map();
  for (const p of view.people) if (names.has(p.wallet_id)) by.set(p.email, [...(by.get(p.email) || []), { id: p.wallet_id, name: names.get(p.wallet_id), pay: p.sees_pay === true }]);
  return [...by].map(([email, stores]) => ({ email, stores, pay: stores.filter((s) => s.pay) }));
}
const scope = (pay) => `<div class="fst-two"><section><h2>They see</h2><ul class="fst-yes">${[...SEES, ...(pay ? [PAY] : [])].map((s) => `<li>${s}</li>`).join('')}</ul></section><section><h2>They never see</h2><ul class="fst-no">${[...NOT, ...(pay ? ['Taxes, deductions and take-home pay'] : pay === false ? ['What anyone is paid'] : [])].map((s) => `<li>${s}</li>`).join('')}</ul></section></div>`;
const names = (stores, all) => stores.length === all && all > 1 ? `All ${all} stores` : stores.map((s) => E(short(s.name))).join(', ');
function peopleHtml(view, ui) {
  const note = (ui.note ? `<p class="fst-note" role="status">${E(ui.note)}</p>` : '') + (ui.error ? `<p class="late" role="alert">${E(ui.error)}</p>` : '');
  if (!view) return `<div class="fhm fst"><h1 tabindex="-1">People</h1>${note || '<p class="fhm-quiet" role="status">Loading…</p>'}</div>`;
  const c = ui.change;
  if (ui.step === 'add') return `<div class="fhm fst">${B('people', '‹ People', 'plain')}<h1 tabindex="-1">Add someone to your stores</h1>${note}<form data-st-form><label class="fst-mail">Their sign-in email<input type="email" name="email" required maxlength="254" autocomplete="off" value="${E(c?.email)}"></label><fieldset><legend>Which stores</legend><label class="fst-check"><input type="checkbox" data-st-all ${c && c.stores.length === view.stores.length ? 'checked' : ''}> All ${view.stores.length}</label>${view.stores.map((s) => `<label class="fst-check"><input type="checkbox" name="store" value="${E(s.id)}" ${c?.stores.some((x) => x.id === s.id) ? 'checked' : ''}> ${E(short(s.name))}</label>`).join('')}</fieldset><fieldset><legend>Pay</legend><label class="fst-check fst-line"><input type="checkbox" name="pay" ${c?.pay ? 'checked' : ''}> Also show what each person is paid: hours, gross pay and tips</label></fieldset><button class="fhm-btn fhm-go">Review</button></form></div>`;
  if (ui.step === 'check') return `<div class="fhm fst">${B(c.on && !c.set ? 'edit' : 'people', '‹ Back', 'plain')}<h1 tabindex="-1">${c.set ? (c.pay ? `Show pay to ${E(c.email)}?` : `Stop showing pay to ${E(c.email)}?`) : `${c.on ? 'Add' : 'Remove'} ${E(c.email)}?`}</h1><p>${names(c.stores, view.stores.length)}</p>${note}${c.on ? scope(!!c.pay) + (c.set ? '<p class="fhm-quiet">This changes right away, here and in Claude or ChatGPT.</p>' : '<p class="fhm-quiet">No email is sent. Tell them yourself. Send them franwallet.com/wallet?team=1. They sign in with this exact address.</p>') : '<p>They lose access right away, here and in Claude or ChatGPT.</p>'}${B('yes', c.set ? (c.pay ? 'Show pay' : 'Stop showing pay') : c.on ? 'Give access' : 'Remove access', 'fhm-go', ui.busy ? 'disabled' : '')}</div>`;
  const now = people(view);
  return `<div class="fhm fst"><h1 tabindex="-1">People</h1>${note}<p>Give someone a login for store work, without bank accounts, loans or profit.</p>${B('add', 'Add someone', 'fhm-go')}
    ${now.length ? `<ul class="fst-people">${now.map((p) => `<li><div><b>${E(p.email)}</b><small>${names(p.stores, view.stores.length)}</small><small>${p.pay.length ? `Sees what each person is paid${p.pay.length < p.stores.length ? ' at ' + names(p.pay, 0) : ''}` : 'Doesn’t see pay'}</small></div><span class="fst-acts">${B('pay', p.pay.length ? 'Stop showing pay' : 'Show pay', '', `data-email="${E(p.email)}"`)}${B('remove', 'Remove', '', `data-email="${E(p.email)}"`)}</span></li>`).join('')}</ul>` : '<p class="fhm-quiet">Nobody has this kind of login yet.</p>'}${scope()}<p>What each person is paid stays hidden unless you turn it on for someone.</p>
    <p class="fhm-quiet">Co-admins and full team members see more than this. They’re listed under Settings and in the wallet menu.</p></div>`;
}

async function api(body) {
  const { data: { session } } = await sb.auth.getSession();if (!session) throw Error('Please sign in again.');
  const r = await fetch(SUPABASE_URL + '/functions/v1/store-team', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(body) });
  const answer = await r.json().catch(() => ({}));if (!r.ok) throw Error(MESSAGES[answer.error] || 'That did not work. Please try again.');return answer;
}
/** The stores someone else's owner named this person on. A failure leaves the list as it was. */
async function mine() { try { return (await api({ action: 'mine' })).wallets || []; } catch { return []; } }

let show = null;
/** The sign-in page for someone an owner added: franwallet.com/wallet?team=1. Without it, that page talks to new owners about starting a company. */
function door(doc = document, search = location.search) {
  const box = doc.getElementById('view-signin');if (!box || new URLSearchParams(search).get('team') !== '1') return false;
  const say = (q, text) => { const e = box.querySelector(q);if (e) e.textContent = text; };
  for (const q of ['.live-chip', '.signin-next']) { const e = box.querySelector(q);if (e) e.style.display = 'none'; }
  const entry = box.querySelector('.signin-entry');if (entry) { entry.style.gridTemplateColumns = '1fr';entry.parentElement.style.maxWidth = '560px'; }
  say('.signin-main h1', 'Sign in to see your stores.');say('.signin-main .sc-sub', 'Use the email address you were added with. Nothing needs setting up.');
  const small = box.querySelector('.su-toolkit'), privacy = small?.querySelector('a');if (small) small.replaceChildren('No password needed. We’ll email you a secure link and an 8-digit code. ', ...(privacy ? [privacy, '.'] : []));
  const sent = box.querySelector('#signin-ok p')?.lastChild;if (sent) sent.textContent = '. The link works once and expires in one hour. Your stores open right after.';
  say('#signin-verify', 'Open my stores');return true;
}
function attach() {
  door();
  const main = document.querySelector('#view-wallet .main'), nav = document.getElementById('release-nav');if (!main || !nav) return;
  const list = () => typeof WALLETS === 'undefined' ? [] : WALLETS, person = () => typeof ME === 'undefined' ? null : ME?.id || null, today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const make = (route, label) => { const page = document.createElement('div'), button = document.createElement('button');page.className = 'page';page.id = 'page-' + route;main.append(page);button.type = 'button';button.className = 'nav-item release-nav';button.dataset.page = route;button.innerHTML = `<span>${label}</span>`;button.hidden = true;button.onclick = () => { if (route === 'stores') x.at = null;else if (route === 'week') w.at = null;else Object.assign(ui, { step: null, note: '', error: '' });window.switchTab(route); };return { page, button }; };
  let x = { loading: true }, ui = {}, view = null, who = null, at = null;const stores = make('stores', 'Your stores'), plan = make('week', 'Next week'), team = make('people', 'People');let w = {};
  const focus = (page) => { window.scrollTo?.(0, 0);page.querySelector('h1')?.focus({ preventScroll: true }); };
  const paint = (move) => { stores.page.innerHTML = storesHtml(x, today());if (move) focus(stores.page); }, draw = (move) => { team.page.innerHTML = peopleHtml(view, ui);if (move) focus(team.page); };
  const read = async () => { const id = person(), from = weekStart(today()), get = (action, more) => api({ action, ...more }).catch(() => null);x = { loading: true, at: x.at };if (x.at) readPay();paint();const [sales, labor, issues] = await Promise.all([get('sales'), get('labor', { start: from, end: move(from, 6) }), get('issues')]);if (person() !== id) return;x = { sales, labor, issues, at: x.at, pays: x.pays, pay: x.pay, payday: x.payday };paint(); };
  const drawWeek = (move) => { plan.page.innerHTML = weekHtml({ ...w, today: today() });if (move) focus(plan.page); }, readWeek = async () => { const id = person();w = { at: w.at };drawWeek();const got = await window.FranLaborAgent.api('team_week').then((v) => Array.isArray(v?.stores) ? v : null).catch(() => null);if (person() !== id) return;w = { plan: got, at: w.at };drawWeek(); };
  const readPay = async () => { const id = person(), store = x.at, w = list().find((w) => w.id === store);x.pays = w?.access_role === ROLE && w.sees_pay === true;x.pay = undefined;x.payday = null;if (!x.pays) return;const got = await api({ action: 'pay', wallet_id: store }).then((v) => v.stores[0] || null).catch(() => null);if (person() !== id || x.at !== store) return;x.pay = got;paint(); };
  const load = async () => { const id = person();draw();try { const v = await api({ action: 'list' });if (person() === id) { view = v;ui.error = ''; } } catch (e) { ui.error = e.message; }if (person() === id && !ui.step) draw(); };
  const acts = {
    again: read, stores: () => { x.at = null;paint(true); }, open: (b) => { x.at = b.dataset.id;readPay();paint(true); }, payday: (b) => { x.payday = b.dataset.id;paint();[...stores.page.querySelectorAll('[data-st=payday]')].find((n) => n.dataset.id === x.payday)?.focus(); },
    week: () => { w.at = null;drawWeek(true); }, 'week-open': (b) => { w.at = b.dataset.id;drawWeek(true); }, 'week-again': readWeek,
    people: () => { ui = {};draw(true); }, add: () => { ui = { step: 'add' };draw(true); }, edit: () => { ui.step = 'add';ui.error = '';draw(true); }, remove: (b) => { ui = { step: 'check', change: { on: false, ...people(view).find((p) => p.email === b.dataset.email) } };draw(true); },
    pay: (b) => { const p = people(view).find((p) => p.email === b.dataset.email);ui = { step: 'check', change: { on: true, set: true, email: p.email, stores: p.stores, pay: !p.pay.length } };draw(true); },
    yes: async () => { if (ui.busy) return;const c = ui.change, id = person();ui.busy = true;ui.error = '';draw();try { const v = await api({ action: c.on ? 'add' : 'remove', email: c.email, wallet_ids: c.stores.map((s) => s.id), ...(c.on ? { sees_pay: !!c.pay } : {}) });if (person() !== id) return;view = v;ui = { note: c.set ? `${c.email} ${c.pay ? 'can now see' : 'no longer sees'} what each person is paid.` : c.on ? `${c.email} can now see ${plural(c.stores.length, 'store')}. No email was sent.` : `${c.email} no longer has access.` }; } catch (e) { ui.busy = false;ui.error = e.message; }draw(true); },
  };
  for (const p of [stores.page, plan.page, team.page]) p.addEventListener('click', (e) => { const b = e.target.closest('[data-st]');if (b) acts[b.dataset.st]?.(b); });
  team.page.addEventListener('change', (e) => { const boxes = [...team.page.querySelectorAll('[name=store]')], all = team.page.querySelector('[data-st-all]');if (e.target === all) boxes.forEach((b) => { b.checked = all.checked; });else if (e.target.name === 'store') all.checked = boxes.every((b) => b.checked); });
  team.page.addEventListener('submit', (e) => { e.preventDefault();const ids = new Set([...team.page.querySelectorAll('[name=store]:checked')].map((b) => b.value)), change = { on: true, pay: e.target.elements.pay.checked, email: e.target.elements.email.value.trim().toLowerCase(), stores: view.stores.filter((s) => ids.has(s.id)) };ui = { step: ids.size ? 'check' : 'add', change, error: ids.size ? '' : 'Choose at least one store.' };draw(!!ids.size); });
  const old = window.switchTab;window.switchTab = function (route, ...a) {
    const mineOnly = only(list()), has = list().some((w) => w.access_role === ROLE);
    if (mineOnly && route === 'sunday-review') route = 'week';if (mineOnly && !OPEN.includes(route)) route = route === 'dashboard' && !document.getElementById('page-home')?.classList.contains('active') ? 'home' : 'stores'; /* Home's own "Open the dashboard" leads to their stores. */if ((route === 'stores' || route === 'week') && !has || route === 'people' && team.button.hidden) route = 'dashboard';
    at = route;old(route, ...a);
    for (const p of [stores, plan, team]) { const on = p.button.dataset.page === route;p.button.classList.toggle('active', on);p.button.setAttribute('aria-current', on ? 'page' : 'false'); }
    if (route === 'stores') read();if (route === 'week') readWeek();if (route === 'people') load();
  };
  // Choosing one of these stores anywhere opens it here, once the click that chose it has finished.
  show = (id) => setTimeout(() => { x.at = id;window.switchTab('stores'); });
  window.addEventListener('fran:location', () => setTimeout(() => {
    if (who !== person()) { who = person();x = { loading: true };ui = {};view = null;w = {};stores.page.innerHTML = plan.page.innerHTML = team.page.innerHTML = ''; }
    const mineOnly = only(list()), home = nav.querySelector('[data-page=home]'), settings = nav.querySelector('[data-page=settings]');document.body.classList.toggle('store-team-only', !!who && mineOnly);
    stores.button.hidden = plan.button.hidden = !who || !list().some((w) => w.access_role === ROLE);team.button.hidden = !who || !list().some((w) => !w.access_role && !w.team_role);
    if (home) home.after(stores.button);else nav.prepend(stores.button);stores.button.after(plan.button);if (settings) settings.before(team.button);else nav.append(team.button);if (mineOnly) nav.hidden = false;
    if (at === 'people' && team.button.hidden || (at === 'stores' || at === 'week') && stores.button.hidden) window.switchTab('dashboard');
  }));
}
window.FranStoreTeam = { ROLE, merge, mine, only, isStore, attach, door, request: (wallet_id) => api({ action: 'portfolio_summary', wallet_id }), open: (id) => show?.(id), core: { table, storesHtml, weekHtml, weekState, people, peopleHtml, weekStart } };
})();
