/* Store team: people who see sales, hours and store issues on chosen stores, and nothing else.
   Two pages. "Your stores" is what they open. "People" is where an owner or co-admin adds and removes them.
   The server decides what each answer holds; this file only shows it. Nothing here sends an email. */
(() => { 'use strict';
const ROLE = 'operations', DAY = 864e5, OPEN = ['home', 'stores', 'email', 'today'];
const E = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MESSAGES = {
  OWNER_ONLY: 'Only the owner or a co-admin of these stores can add or remove people.',
  HAS_OTHER_ACCESS: 'That person can already see more than this on one of these stores. Remove their other access first, then add them here.',
  STORES_ONLY: 'Choose stores only. Parent companies hold loans and ownership.',
  STORE_TEAM_INVALID: 'Enter one email address and choose at least one store.',
  CONFIRMED_EMAIL_REQUIRED: 'Confirm the email on your own sign-in first.',
};
const SEES = ['Daily, weekly and monthly sales', 'Scheduled and worked hours', 'Labor cost as a store total', 'Missed clock-outs, open shifts and other store issues'], NOT = ['Bank accounts and cash', 'Loans and bills', 'Profit', 'What anyone is paid', 'Documents and company papers'];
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
    <section aria-labelledby="fst-hours"><h2 id="fst-hours">Hours this week</h2>${r.hours ? `<table><tr><th scope="col">Day</th><th scope="col">Worked</th><th scope="col">Scheduled</th></tr>${r.hours.days.map((d) => `<tr><th scope="row">${nice(d.date)}</th><td>${d.date > today ? '' : hrs(d.worked_hours)}</td><td>${hrs(d.scheduled_hours)}</td></tr>`).join('')}</table>` : '<p class="fhm-quiet">When I Work isn’t connected or couldn’t be read.</p>'}</section></div></div>`;
}

// ---------- people ----------
/** One entry per person, with the stores they were named on. */
function people(view) {
  const names = new Map(view.stores.map((s) => [s.id, s.name])), by = new Map();
  for (const p of view.people) if (names.has(p.wallet_id)) by.set(p.email, [...(by.get(p.email) || []), { id: p.wallet_id, name: names.get(p.wallet_id) }]);
  return [...by].map(([email, stores]) => ({ email, stores }));
}
const scope = () => `<div class="fst-two"><section><h2>They see</h2><ul class="fst-yes">${SEES.map((s) => `<li>${s}</li>`).join('')}</ul></section><section><h2>They never see</h2><ul class="fst-no">${NOT.map((s) => `<li>${s}</li>`).join('')}</ul></section></div>`;
const names = (stores, all) => stores.length === all && all > 1 ? `All ${all} stores` : stores.map((s) => E(short(s.name))).join(', ');
function peopleHtml(view, ui) {
  const note = (ui.note ? `<p class="fst-note" role="status">${E(ui.note)}</p>` : '') + (ui.error ? `<p class="late" role="alert">${E(ui.error)}</p>` : '');
  if (!view) return `<div class="fhm fst"><h1 tabindex="-1">People</h1>${note || '<p class="fhm-quiet" role="status">Loading…</p>'}</div>`;
  const c = ui.change;
  if (ui.step === 'add') return `<div class="fhm fst">${B('people', '‹ People', 'plain')}<h1 tabindex="-1">Add someone to your stores</h1>${note}<form data-st-form><label class="fst-mail">Their sign-in email<input type="email" name="email" required maxlength="254" autocomplete="off" value="${E(c?.email)}"></label><fieldset><legend>Which stores</legend><label class="fst-check"><input type="checkbox" data-st-all ${c && c.stores.length === view.stores.length ? 'checked' : ''}> All ${view.stores.length}</label>${view.stores.map((s) => `<label class="fst-check"><input type="checkbox" name="store" value="${E(s.id)}" ${c?.stores.some((x) => x.id === s.id) ? 'checked' : ''}> ${E(short(s.name))}</label>`).join('')}</fieldset><button class="fhm-btn fhm-go">Review</button></form></div>`;
  if (ui.step === 'check') return `<div class="fhm fst">${B(c.on ? 'edit' : 'people', '‹ Back', 'plain')}<h1 tabindex="-1">${c.on ? 'Add' : 'Remove'} ${E(c.email)}?</h1><p>${names(c.stores, view.stores.length)}</p>${note}${c.on ? scope() + '<p class="fhm-quiet">No email is sent. Tell them yourself. They sign in at franwallet.com with this exact address.</p>' : '<p>They lose access right away, here and in Claude or ChatGPT.</p>'}${B('yes', c.on ? 'Give access' : 'Remove access', 'fhm-go', ui.busy ? 'disabled' : '')}</div>`;
  const now = people(view);
  return `<div class="fhm fst"><h1 tabindex="-1">People</h1>${note}<p>Give someone a login that shows store work and nothing private.</p>${B('add', 'Add someone', 'fhm-go')}
    ${now.length ? `<ul class="fst-people">${now.map((p) => `<li><div><b>${E(p.email)}</b><small>${names(p.stores, view.stores.length)}</small></div>${B('remove', 'Remove', '', `data-email="${E(p.email)}"`)}</li>`).join('')}</ul>` : '<p class="fhm-quiet">Nobody has this kind of login yet.</p>'}${scope()}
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
function attach() {
  const main = document.querySelector('#view-wallet .main'), nav = document.getElementById('release-nav');if (!main || !nav) return;
  const list = () => typeof WALLETS === 'undefined' ? [] : WALLETS, person = () => typeof ME === 'undefined' ? null : ME?.id || null, today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const make = (route, label) => { const page = document.createElement('div'), button = document.createElement('button');page.className = 'page';page.id = 'page-' + route;main.append(page);button.type = 'button';button.className = 'nav-item release-nav';button.dataset.page = route;button.innerHTML = `<span>${label}</span>`;button.hidden = true;button.onclick = () => { if (route === 'stores') x.at = null;else Object.assign(ui, { step: null, note: '', error: '' });window.switchTab(route); };return { page, button }; };
  let x = { loading: true }, ui = {}, view = null, who = null, at = null;const stores = make('stores', 'Your stores'), team = make('people', 'People');
  const focus = (page) => { window.scrollTo?.(0, 0);page.querySelector('h1')?.focus({ preventScroll: true }); };
  const paint = (move) => { stores.page.innerHTML = storesHtml(x, today());if (move) focus(stores.page); }, draw = (move) => { team.page.innerHTML = peopleHtml(view, ui);if (move) focus(team.page); };
  const read = async () => { const id = person(), from = weekStart(today()), get = (action, more) => api({ action, ...more }).catch(() => null);x = { loading: true, at: x.at };paint();const [sales, labor, issues] = await Promise.all([get('sales'), get('labor', { start: from, end: move(from, 6) }), get('issues')]);if (person() !== id) return;x = { sales, labor, issues, at: x.at };paint(); };
  const load = async () => { const id = person();draw();try { const v = await api({ action: 'list' });if (person() === id) { view = v;ui.error = ''; } } catch (e) { ui.error = e.message; }if (person() === id && !ui.step) draw(); };
  const acts = {
    again: read, stores: () => { x.at = null;paint(true); }, open: (b) => { x.at = b.dataset.id;paint(true); },
    people: () => { ui = {};draw(true); }, add: () => { ui = { step: 'add' };draw(true); }, edit: () => { ui.step = 'add';ui.error = '';draw(true); }, remove: (b) => { ui = { step: 'check', change: { on: false, ...people(view).find((p) => p.email === b.dataset.email) } };draw(true); },
    yes: async () => { if (ui.busy) return;const c = ui.change, id = person();ui.busy = true;ui.error = '';draw();try { const v = await api({ action: c.on ? 'add' : 'remove', email: c.email, wallet_ids: c.stores.map((s) => s.id) });if (person() !== id) return;view = v;ui = { note: c.on ? `${c.email} can now see ${plural(c.stores.length, 'store')}. No email was sent.` : `${c.email} no longer has access.` }; } catch (e) { ui.busy = false;ui.error = e.message; }draw(true); },
  };
  for (const p of [stores.page, team.page]) p.addEventListener('click', (e) => { const b = e.target.closest('[data-st]');if (b) acts[b.dataset.st]?.(b); });
  team.page.addEventListener('change', (e) => { const boxes = [...team.page.querySelectorAll('[name=store]')], all = team.page.querySelector('[data-st-all]');if (e.target === all) boxes.forEach((b) => { b.checked = all.checked; });else if (e.target.name === 'store') all.checked = boxes.every((b) => b.checked); });
  team.page.addEventListener('submit', (e) => { e.preventDefault();const ids = new Set([...team.page.querySelectorAll('[name=store]:checked')].map((b) => b.value)), change = { on: true, email: e.target.elements.email.value.trim().toLowerCase(), stores: view.stores.filter((s) => ids.has(s.id)) };ui = { step: ids.size ? 'check' : 'add', change, error: ids.size ? '' : 'Choose at least one store.' };draw(!!ids.size); });
  const old = window.switchTab;window.switchTab = function (route, ...a) {
    const mineOnly = only(list()), has = list().some((w) => w.access_role === ROLE);
    if (mineOnly && !OPEN.includes(route)) route = route === 'dashboard' && at !== 'home' ? 'home' : 'stores'; /* Home's own "Open the dashboard" leads to their stores. */if (route === 'stores' && !has || route === 'people' && team.button.hidden) route = 'dashboard';
    at = route;old(route, ...a);
    for (const p of [stores, team]) { const on = p.button.dataset.page === route;p.button.classList.toggle('active', on);p.button.setAttribute('aria-current', on ? 'page' : 'false'); }
    if (route === 'stores') read();if (route === 'people') load();
  };
  // Choosing one of these stores anywhere opens it here, once the click that chose it has finished.
  show = (id) => setTimeout(() => { x.at = id;window.switchTab('stores'); });
  window.addEventListener('fran:location', () => setTimeout(() => {
    if (who !== person()) { who = person();x = { loading: true };ui = {};view = null;stores.page.innerHTML = team.page.innerHTML = ''; }
    const mineOnly = only(list()), home = nav.querySelector('[data-page=home]'), settings = nav.querySelector('[data-page=settings]');document.body.classList.toggle('store-team-only', !!who && mineOnly);
    stores.button.hidden = !who || !list().some((w) => w.access_role === ROLE);team.button.hidden = !who || !list().some((w) => !w.access_role && !w.team_role);
    if (home) home.after(stores.button);else nav.prepend(stores.button);if (settings) settings.before(team.button);else nav.append(team.button);if (mineOnly) nav.hidden = false;
    if (at === 'people' && team.button.hidden || at === 'stores' && stores.button.hidden) window.switchTab('dashboard');
  }));
}
window.FranStoreTeam = { ROLE, merge, mine, only, isStore, attach, request: (wallet_id) => api({ action: 'portfolio_summary', wallet_id }), open: (id) => show?.(id), core: { table, storesHtml, people, peopleHtml, weekStart } };
})();
