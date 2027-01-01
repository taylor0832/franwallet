/* The data room screens: one list of what a lender asks for, one next step, and a package that is checked before anyone sees it.
   Nothing here shares on its own. A link is made only by the owner pressing "Create the link" after ticking that they checked it. */
(() => {
'use strict';
const Bank = window.FranBankRoom, $ = (id) => document.getElementById(id), E = escapeHtml;
if (!Bank || !document.getElementById('page-documents')) return;
const ROUTES = ['documents', 'readiness', 'dataroom'], WHO = { lender: 'a lender', buyer: 'a buyer', team: 'your team' };
const SHOWS = [['include_company', 'Company details', 'Legal name, tax ID (EIN), address and owners'], ['include_financials', 'Monthly sales and profit', 'From QuickBooks, by month'], ['include_debt', 'Loan list', 'Off until you tick it. Check each balance first.'], ['include_payroll', 'Payroll totals', 'No names and no individual pay'], ['include_request', 'What you are asking for', 'Amount, reason and timing'], ['include_balances', 'Bank balances today', 'Account names, last four digits and balances']];
let state = null, life = null, page = null, ui = fresh(), host = null;
function fresh() { return { view: 'home', item: null, audience: 'lender', draft: null, query: '', note: '', bad: false, busy: false, link: null, history: {} }; }
const mine = () => !!state?.wallet && !state.wallet.access_role && (!state.wallet.wallet_type || state.wallet.wallet_type === 'location');
const nice = (d) => d ? new Date(String(d).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : 'no date';
const B = (act, text, kind = '', arg = '') => `<button type="button" class="bkr-btn ${kind}" data-k="${act}"${arg ? ` data-a="${E(arg)}"` : ''}>${E(text)}</button>`;
const row = (act, arg, title, small, right, tone = '') => `<li><button type="button" data-k="${act}" data-a="${E(arg)}"><span><b>${E(title)}</b><small>${E(small)}</small></span><em class="${tone}">${E(right)}</em></button></li>`;
const docs = () => (state.records || []).filter((r) => r.kind === 'document');
const list = () => Bank.checklist(state, life, { audience: ui.audience === 'buyer' ? 'buyer' : 'lender' });
const title = (text) => `<h1 tabindex="-1">${E(text)}</h1>`;
const note = () => `<p class="bkr-note${ui.bad ? ' bad' : ''}" role="status">${E(ui.note)}</p>`;

function tabs(on) { return `<nav class="bkr-tabs" aria-label="Data room">${[['home', 'Checklist'], ['records', 'All files'], ['sharing', 'Sharing']].map(([id, label]) => `<button type="button" data-k="tab" data-a="${id}" aria-current="${on === id ? 'page' : 'false'}">${label}</button>`).join('')}</nav>`; }
function home() {
  const l = list(), who = WHO[l.audience], n = l.next;
  return `${title(l.next ? `${l.ready} of ${l.total} records are ready for ${who}` : `Everything ${who} usually asks for is here`)}
    ${n ? `<section class="bkr-next"><small>Next</small><h2>${E(n.title)}</h2><p>${E(n.detail)}</p><div class="bkr-acts">${B('item', n.action.label, 'go', n.id)}${B('prepare', `Share with ${who}`, '', l.audience)}</div></section>` : `<div class="bkr-acts">${B('prepare', `Share with ${who}`, 'go', l.audience)}</div>`}
    <ul class="bkr-list">${l.items.map((i) => row('item', i.id, i.title, i.detail, i.label, i.state)).join('')}</ul>
    <div class="bkr-acts">${l.audience === 'lender' ? B('audience', 'Show what a buyer asks for', 'plain', 'buyer') : B('audience', 'Show what a lender asks for', 'plain', 'lender')}</div>
    <p class="bkr-quiet">A usual list, not one lender’s rules. Nothing here has been shared.</p>`;
}
function item() {
  const i = list().items.find((x) => x.id === ui.item);if (!i) { ui.view = 'home';return home(); }
  return `${B('tab', '← Back to the checklist', 'plain', 'home')}${title(i.title)}<p>${E(i.why)}</p>
    <p class="bkr-state ${i.state}"><b>${E(i.label)}.</b> ${E(i.detail)}</p>
    <div class="bkr-acts">${i.action.upload ? `<label class="bkr-btn go bkr-file">${E(i.action.label)}<input type="file" data-upload="${E(i.upload)}" accept=".pdf,.csv,.xlsx,.txt,.png,.jpg,.jpeg"></label>` : B('route', i.action.label, 'go', i.action.route)}${i.action.upload && i.id !== 'bank_statements' && docs().length ? B('pick', 'Use a file already saved', '', i.id) : ''}</div>${note()}
    ${i.files.length ? `<section><h2>Saved for this</h2><ul class="bkr-list">${i.files.map((f) => row('open', f.id, f.name, '', 'Open')).join('')}</ul></section>` : ''}
    ${i.id === 'insurance' ? '' : i.state === 'skip' ? `<div class="bkr-acts">${B('unskip', 'It does apply after all', 'plain', i.id)}</div>` : `<div class="bkr-acts">${B('skip', 'This doesn’t apply to this store', 'plain', i.id)}</div>`}`;
}
function pick() {
  const i = list().items.find((x) => x.id === ui.item), q = ui.query.toLowerCase(), best = Bank.likely(state, life, i.id), rest = docs().filter((d) => (d.data.name || '').toLowerCase().includes(q)), all = q ? rest : rest.filter((d) => best.includes(d.id)).concat(rest.filter((d) => !best.includes(d.id))), shown = all.slice(0, 12);
  const none = !q && !best.length ? `<p class="bkr-state check"><b>No saved file looks like this yet.</b> Add it on the page before, or pick from everything below.</p>` : '';
  return `${B('item', '← Back', 'plain', ui.item)}${title('Which file is it?')}<p>Pick the file that covers “${E(i.title)}”. Open it first if you aren’t sure.</p>
    <label class="bkr-one">Find a file<input type="search" data-find value="${E(ui.query)}" placeholder="Type part of its name"></label>${none}${note()}
    <ul class="bkr-list bkr-pair">${shown.map((d) => `<li><span><b>${E(d.data.name || 'Saved file')}</b>${best.includes(d.id) ? '<small>Likely match</small>' : ''}</span><span>${B('open', 'Open', '', d.id)}${B('use', 'Use this', '', d.id)}</span></li>`).join('') || '<li><span>No file has that name.</span></li>'}</ul>${all.length > shown.length ? `<p class="bkr-quiet">Showing 12 of ${all.length}. Type a name to narrow it down.</p>` : ''}`;
}
function skip() {
  const i = list().items.find((x) => x.id === ui.item);
  return `${B('item', '← Back', 'plain', ui.item)}${title('Why doesn’t it apply?')}<p>“${E(i.title)}” will leave the count. Say why, so you remember when someone asks.</p><form data-form="skip"><label class="bkr-one">Reason<textarea name="note" required maxlength="600" rows="3"></textarea></label><div class="bkr-acts"><button class="bkr-btn go">Save</button></div></form>${note()}`;
}
/* ---- Files: a plain list first. The tables we make from the records have a page each. ---- */
const MADE = { debt: ['Loan list', 'Debt & lending'], banking: ['Bank and card balances', 'Financial statements'], financials: ['Sales and profit by month', 'Financial statements'], entity: ['Company details', 'Legal & insurance'], payroll: ['Payroll totals', 'Payroll summary'] };
const reports = () => window.FranRoomIndex.reportRows(state, life), report = (id) => reports().find((r) => r.id === id);
const SECTION = { financials: 'Books and taxes', banking: 'Bank', entity: 'Company', franchise: 'Lease and franchise', debt: 'Loans', payroll: 'Payroll', insurance: 'Insurance', other: 'Other' };
function records() {
  const q = ui.query.toLowerCase(), index = window.FranRoomIndex.build(state, life).rows.filter((r) => r.kind === 'document').sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
  const found = index.filter((r) => (r.name + ' ' + (SECTION[r.section] || '')).toLowerCase().includes(q)), shown = ui.all ? found : found.slice(0, 20), made = reports();
  return `${title(index.length === 1 ? '1 file saved' : `${index.length} files saved`)}
    <div class="bkr-acts"><label class="bkr-btn go bkr-file">Add a file<input type="file" data-upload="Other" accept=".pdf,.csv,.xlsx,.txt,.png,.jpg,.jpeg"></label>${index.length ? B('manage', 'Sort or remove files', '') : ''}</div>${note()}
    ${index.length > 8 ? `<label class="bkr-one">Find a file<input type="search" data-find value="${E(ui.query)}" placeholder="Lease, insurance, statement"></label>` : ''}
    <ul class="bkr-list">${shown.map((r) => row('open', r.id, r.name, `${SECTION[r.section] || 'Other'}${r.date ? ', saved ' + nice(r.date) : ''}${r.needs_review ? '. Check what this is before you share it.' : ''}`, 'Open')).join('') || `<li><span>${q ? 'No file has that name.' : 'Files you add show here. They stay private.'}</span></li>`}</ul>
    ${found.length > shown.length ? `<div class="bkr-acts">${B('all', `Show all ${found.length}`, '')}</div>` : ''}
    ${made.length && !q ? `<section><h2>Made from your records</h2><ul class="bkr-list">${made.map((r) => row('table', r.id, MADE[r.id]?.[0] || r.name, '', 'See it')).join('')}</ul></section>` : ''}`;
}
function table() {
  const r = report(ui.table);if (!r) { ui.view = 'records';return records(); }
  return `${B('tab', '← Back to all files', 'plain', 'records')}${title(MADE[r.id]?.[0] || r.name)}<p>${E(about(r))}</p>
    <div class="bkr-acts">${B('download', 'Download', 'go', r.id)}${B('savecopy', 'Save as a file here', '', r.id)}</div>${note()}
    <div class="bkr-table${r.columns.length > 3 ? ' wide' : ''}"><table><thead><tr>${r.columns.map((c) => `<th scope="col">${E(c)}</th>`).join('')}</tr></thead><tbody>${r.rows.map((cells) => `<tr>${cells.map((c, i) => i ? `<td data-label="${E(r.columns[i])}">${E(c ?? 'Not recorded')}</td>` : `<th scope="row">${E(c ?? 'Not recorded')}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
// Where the figures come from, and what to watch for, in two lines at most.
const ABOUT = { debt: 'From your saved loans. No lender has confirmed these balances.', banking: 'From your connected bank. Card room is not cash.', entity: 'From your saved company details.', payroll: 'From your imported payroll reports. No names and no individual pay.' };
function about(r) { if (r.id !== 'financials') return ABOUT[r.id] || r.note;const open = r.rows.map((c) => String(c[0])).filter((c) => /not complete/i.test(c)).map((c) => c.split(' · ')[0]).map((m) => /^\d{4}-\d{2}/.test(m) ? nice(m.slice(0, 7) + '-01').replace(/ 1,/, '') : m);return `From QuickBooks.${open.length ? ` ${open.join(' and ')} ${open.length === 1 ? 'isn’t' : 'aren’t'} complete yet, so don’t read ${open.length === 1 ? 'it' : 'them'} as a loss.` : ''}`; }
const csv = (r) => [[MADE[r.id]?.[0] || r.name], [r.note], r.columns, ...r.rows].map((cells) => cells.map((c) => '"' + String(c ?? 'Not recorded').replace(/^[=+@-]/, "'$&").replace(/"/g, '""') + '"').join(',')).join('\r\n');
function download(r) { const url = URL.createObjectURL(new Blob([csv(r)], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');a.href = url;a.download = `${MADE[r.id]?.[0] || r.name}.csv`;a.click();setTimeout(() => URL.revokeObjectURL(url), 1000); }
function manage() { return `${B('tab', '← Back to all files', 'plain', 'records')}${title('Sort or remove files')}`; }
function sharing() {
  const rooms = (state.rooms || []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))), live = (r) => !r.revoked && Date.parse(r.expires_at) > Date.now();
  const on = rooms.filter(live), past = rooms.filter((r) => !live(r));
  const card = (r) => `<li><span><b>${E(r.title)}</b><small>${r.access_mode === 'recipients' ? E((r.recipient_emails || []).join(', ') || 'Named people only') : 'Anyone with the link'}. ${live(r) ? 'Ends ' + nice(r.expires_at) : r.revoked ? 'Access ended' : 'Ended ' + nice(r.expires_at)}.</small></span><span>${live(r) ? `<a class="bkr-btn" href="room.html?room=${encodeURIComponent(r.id)}">Open</a>` : ''}${B('history', 'Who opened it', '', r.id)}${live(r) ? B('end', 'End access', '', r.id) : ''}</span>${ui.history[r.id] ? `<div class="bkr-history">${ui.history[r.id]}</div>` : ''}</li>`;
  return `${title(on.length ? `${on.length} shared right now` : 'Nothing is shared right now')}<p>Each package is a dated copy. People see only what you picked, and you can end access any time.</p>
    <div class="bkr-acts">${B('prepare', 'Prepare for a lender', 'go', 'lender')}${B('prepare', 'For a buyer', '', 'buyer')}${B('prepare', 'For my team', '', 'team')}</div>${note()}
    ${on.length ? `<ul class="bkr-list bkr-pair">${on.map(card).join('')}</ul>` : ''}${past.length ? `<section><h2>Ended</h2><ul class="bkr-list bkr-pair">${past.map(card).join('')}</ul></section>` : ''}`;
}
/* ---- The package: check it, preview it, choose who gets it. ---- */
function begin(audience) {
  const p = Bank.packageFor(state, life, audience === 'lender' ? 'lender' : 'buyer');
  ui.audience = audience;ui.link = null;ui.draft = { audience, files: new Set(p.files.map((f) => f.id)), flags: { ...p.flags }, emails: '', mode: 'recipients', days: 7, title: `${state.wallet.name}, ${audience === 'lender' ? 'lender' : audience === 'buyer' ? 'buyer' : 'team'} review`, checked: false };go('review');
}
const available = (key) => ({ include_company: (life.records || []).some((r) => r.kind === 'entity'), include_financials: (state.books || []).length === 1, include_debt: (state.records || []).some((r) => r.kind === 'debt'), include_payroll: (state.records || []).some((r) => r.kind === 'payroll'), include_request: ui.draft.audience === 'lender' && (life.records || []).some((r) => r.kind === 'financing'), include_balances: (state.banks || []).some((b) => (b.accounts || []).length) })[key];
const tick = (name, value, on, label, small) => `<li><label><input type="checkbox" name="${name}" value="${E(value)}"${on ? ' checked' : ''}><span><b>${E(label)}</b>${small ? `<small>${E(small)}</small>` : ''}</span></label></li>`;
function review() {
  const d = ui.draft, p = Bank.packageFor(state, life, d.audience === 'lender' ? 'lender' : 'buyer'), by = new Map(docs().map((r) => [r.id, r.data.name || 'Saved file'])), why = new Map(p.files.map((f) => [f.id, f.why])), files = [...new Set([...p.files.map((f) => f.id), ...d.files])].filter((id) => by.has(id));
  return `${B('tab', '← Back to sharing', 'plain', 'sharing')}${title(`Check what ${WHO[d.audience]} will see`)}<p>Picked for you from this store’s records. Untick anything you want to keep private. Nothing is shared yet.</p>
    <section><h2>Summaries</h2><ul class="bkr-list bkr-ticks">${SHOWS.filter(([k]) => available(k)).map(([k, label, small]) => tick('flag', k, d.flags[k], label, small)).join('') || '<li><span>No summaries are available yet.</span></li>'}</ul></section>
    <section><h2>Files</h2><ul class="bkr-list bkr-ticks">${files.map((id) => tick('file', id, d.files.has(id), by.get(id), why.get(id) || 'Added by you')).join('') || '<li><span>No saved file matches what they ask for yet.</span></li>'}</ul><div class="bkr-acts">${B('go', 'Add another file', 'plain', 'more')}</div></section>
    ${p.gaps.length ? `<section><h2>They may also ask for</h2><ul class="bkr-plain">${p.gaps.map((g) => `<li><b>${E(g.title)}.</b> ${E(g.detail)}</li>`).join('')}</ul></section>` : ''}
    <div class="bkr-acts">${B('go', 'Choose who gets it', 'go', 'who')}${B('go', 'See it the way they will', '', 'preview')}</div>`;
}
function more() {
  const d = ui.draft, q = ui.query.toLowerCase(), all = docs().filter((r) => !d.files.has(r.id) && (r.data.name || '').toLowerCase().includes(q)), shown = all.slice(0, 12);
  return `${B('go', '← Back to the package', 'plain', 'review')}${title('Add another file')}<p>Open a file before you add it. Check it for tax IDs, full account numbers and anything about staff.</p><label class="bkr-one">Find a file<input type="search" data-find value="${E(ui.query)}" placeholder="Type part of its name"></label>
    <ul class="bkr-list bkr-pair">${shown.map((r) => `<li><span><b>${E(r.data.name || 'Saved file')}</b></span><span>${B('open', 'Open', '', r.id)}${B('add', 'Add', '', r.id)}</span></li>`).join('') || '<li><span>No other file has that name.</span></li>'}</ul>${all.length > shown.length ? `<p class="bkr-quiet">Showing 12 of ${all.length}. Type a name to narrow it down.</p>` : ''}`;
}
function preview() {
  const P = window.FranRoomPresentation, p = P.selected(state, life, { ...ui.draft.flags, document_ids: [...ui.draft.files] });
  return `${B('go', '← Back to the package', 'plain', 'review')}<p class="bkr-state check"><b>Only you can see this.</b> It is what ${E(WHO[ui.draft.audience])} would open.</p><div class="bkr-preview">${P.render(p, { section: ui.section || 'overview', owner: false, all: true })}</div><div class="bkr-acts">${B('go', 'Choose who gets it', 'go', 'who')}</div>`;
}
const choice = (name, value, on, label) => `<button type="button" class="bkr-btn" data-k="set" data-a="${name}:${value}" aria-pressed="${on}">${E(label)}</button>`;
function who() {
  const d = ui.draft, shows = SHOWS.filter(([k]) => d.flags[k] && available(k)).length;
  return `${B('go', '← Back to the package', 'plain', 'review')}${title('Who gets it?')}<form data-form="publish">
    <section><h2>Who can open it</h2><div class="bkr-acts">${choice('mode', 'recipients', d.mode === 'recipients', 'Only people I name')}${choice('mode', 'link', d.mode === 'link', 'Anyone with the link')}</div></section>
    ${d.mode === 'recipients' ? `<label class="bkr-one">Their email<input name="emails" type="text" autocomplete="off" value="${E(d.emails)}" placeholder="name@bank.com" required><small>They sign in with this exact email. Put a comma between two people.</small></label>` : '<p class="bkr-state old"><b>Less private.</b> Anyone who is forwarded the link can open it.</p>'}
    <section><h2>Access ends after</h2><div class="bkr-acts">${[[1, '1 day'], [7, '7 days'], [30, '30 days']].map(([n, l]) => choice('days', n, d.days === n, l)).join('')}</div></section>
    <label class="bkr-one">Name of this package<input name="title" value="${E(d.title)}" maxlength="120" required></label>
    <label class="bkr-check"><input type="checkbox" name="checked"${d.checked ? ' checked' : ''} required><span>I checked the ${d.files.size} ${d.files.size === 1 ? 'file' : 'files'} and ${shows} ${shows === 1 ? 'summary' : 'summaries'} and want to share them.</span></label>
    <div class="bkr-acts"><button class="bkr-btn go"${ui.busy ? ' disabled' : ''}>${ui.busy ? 'Creating…' : 'Create the link'}</button></div></form>${note()}<p class="bkr-quiet">This makes a link for you to send. We don’t email anyone.</p>`;
}
function done() {
  return `${title('The link is ready')}<p>Copy it now. It is shown only once. Send it yourself when you are ready.</p><label class="bkr-one">Link<input readonly data-link value="${E(ui.link)}"></label><div class="bkr-acts">${B('copy', 'Copy the link', 'go')}${B('tab', 'Done', '', 'sharing')}</div>${note()}`;
}
const VIEWS = { home, item, pick, skip, records, table, manage, sharing, review, more, preview, who, done }, TAB = { home: 'home', item: 'home', pick: 'home', skip: 'home', records: 'records', table: 'records', manage: 'records' };

/* ---- Placing the screens over the pages they replace. ---- */
function current() { return ROUTES.find((r) => $('page-' + r)?.classList.contains('active')) || null; }
function render(focus = false) {
  const on = mine() ? current() : null;
  for (const r of ROUTES) { const p = $('page-' + r);if (p && (p !== $('page-' + on))) p.classList.remove('bkr-on', 'bkr-files'); }
  if (!on) { host?.remove();return; }
  page = $('page-' + on);if (!host) { host = document.createElement('div');host.id = 'bank-room';host.className = 'bkr';host.addEventListener('click', click);host.addEventListener('input', typing);host.addEventListener('change', typing);host.addEventListener('submit', submit); }
  const legacy = on === 'documents' && ui.view === 'manage';
  page.classList.toggle('bkr-on', !legacy);page.classList.toggle('bkr-files', !!legacy);
  if (page.firstElementChild !== host) page.prepend(host);
  const caret = host.contains(document.activeElement) && document.activeElement.matches('[data-find]') ? document.activeElement.selectionStart : null;
  host.innerHTML = tabs(TAB[ui.view] || 'sharing') + (legacy ? manage() : life ? VIEWS[ui.view]() : '<p class="bkr-quiet" role="status">Opening this store’s records…</p>');
  if (caret !== null) { const f = host.querySelector('[data-find]');f?.focus();f?.setSelectionRange(caret, caret); }
  if (focus) { host.querySelector('h1')?.focus({ preventScroll: true });window.scrollTo(0, 0); }
}
function go(view, route) {
  ui.view = view;ui.note = '';ui.bad = false;ui.query = '';
  const want = route || (TAB[view] ? 'documents' : 'dataroom');
  if (current() !== want) { keep = true;try { window.switchTab(want); } finally { keep = false; } }
  render(true);
}
let keep = false;
const before = window.switchTab;
window.switchTab = function (route, ...args) {
  const out = before(route, ...args);
  if (ROUTES.includes(route) && mine() && !keep) { ui.view = route === 'dataroom' ? 'sharing' : 'home';ui.note = ''; }
  render();return out;
};
async function call(fn, action, body = {}) {
  const wallet = state.wallet.id, { data: { session } } = await sb.auth.getSession();if (!session) throw Error('Please sign in again.');
  const r = await fetch(SUPABASE_URL + '/functions/v1/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ action, wallet_id: wallet, ...body }) }), d = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(d.error || 'That didn’t work. Please try again.');return d;
}
async function work(fn) {
  if (ui.busy || window.locationWorkspaceBusy) return;const wallet = state.wallet.id;ui.busy = window.locationWorkspaceBusy = true;ui.bad = false;ui.note = '';
  host.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  try { await fn(() => state?.wallet?.id === wallet); } catch (e) { if (state?.wallet?.id === wallet) { ui.note = e.message;ui.bad = true; } } finally { ui.busy = window.locationWorkspaceBusy = false;render(); }
}
const today = () => new Date().toISOString().slice(0, 10);
const saveEvidence = (id, data) => call('lifecycle', 'readiness_evidence', { requirement: id, data: { as_of: today(), confirmed: true, document_ids: [], ...data } });
function click(e) {
  const rp = e.target.closest('[data-rp-section],[data-rp-file]');
  if (rp) { if (rp.dataset.rpFile) openFile(rp.dataset.rpFile);else { ui.section = rp.dataset.rpSection;render(); } return; }
  const b = e.target.closest('[data-k]');if (!b) return;const a = b.dataset.a;
  ({
    tab: () => { ui.all = false;go(a); }, all: () => { ui.all = true;render(); }, table: () => { ui.table = a;go('table'); },
    download: () => download(report(a)), savecopy: () => { const t = report(a);upload(new File([csv(t)], `${MADE[a]?.[0] || t.name} ${today()}.csv`, { type: 'text/csv' }), MADE[a]?.[1] || 'Other'); },
    manage: () => { go('manage', 'documents');const hub = $('location-document-hub');if (hub) hub.hidden = false; },
    item: () => { ui.item = a;go('item'); }, pick: () => go('pick'), skip: () => go('skip'), go: () => { if (a === 'preview') ui.section = 'overview';go(a); },
    audience: () => { ui.audience = a;go('home'); }, prepare: () => begin(a), route: () => window.switchTab(a), open: () => openFile(a),
    add: () => { ui.draft.files.add(a);ui.draft.checked = false;go('review'); },
    set: () => { const [k, v] = a.split(':');ui.draft[k] = k === 'days' ? Number(v) : v;render(); },
    use: () => work(async (same) => { await saveEvidence(ui.item, { status: 'attached', document_ids: [a], note: 'Owner picked this file for the checklist.' });window.refreshLocation?.(true);if (same()) { ui.view = 'item';ui.note = 'Saved. The checklist updates in a moment.'; } }),
    unskip: () => work(async () => { await call('lifecycle', 'readiness_reset', { requirement: a });window.refreshLocation?.(true); }),
    end: () => work(async () => { await call('location', 'revoke', { id: a });window.refreshLocation?.(true);ui.note = 'Access ended. Copies they already downloaded can’t be taken back.'; }),
    history: () => work(async () => { const r = await call('location', 'room_activity', { id: a });ui.history[a] = r.events?.length ? '<ul>' + r.events.slice(0, 20).map((x) => `<li>${E(new Date(x.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }))}, ${E(x.actor_email || 'someone with the link')}, ${E(String(x.action || '').replace(/_/g, ' '))}</li>`).join('') + '</ul>' : '<p>Nobody has opened it yet.</p>'; }),
    copy: async () => { try { await navigator.clipboard.writeText(ui.link);ui.note = 'Copied.'; } catch { ui.note = 'Select the link and copy it.'; } render(); },
  })[b.dataset.k]?.();
}
const openFile = (id) => window.dispatchEvent(new CustomEvent('fran:open-document', { detail: { id, wallet_id: state.wallet.id } }));
function typing(e) {
  const t = e.target;
  if (t.matches('[data-find]')) { if (e.type === 'input') { ui.query = t.value;render(); } return; }
  if (t.dataset.upload) { if (e.type === 'change' && t.files[0]) upload(t.files[0], t.dataset.upload);return; }
  const d = ui.draft;if (!d) return;
  if (t.name === 'flag') { d.flags[t.value] = t.checked;d.checked = false; } else if (t.name === 'file') { t.checked ? d.files.add(t.value) : d.files.delete(t.value);d.checked = false; } else if (['emails', 'title'].includes(t.name)) d[t.name] = t.value;else if (t.name === 'checked') d.checked = t.checked;
}
function upload(file, category) {
  work(async (same) => {
    if (file.size > 25e6) throw Error('That file is over 25 MB. Save a smaller copy and try again.');
    const signed = await call('location', 'upload_url', { name: file.name, size: file.size, category }), { error } = await sb.storage.from('location-docs').uploadToSignedUrl(signed.path, signed.token, file, { contentType: file.type || 'application/octet-stream' });
    if (error) throw Error('The file didn’t upload. Please try again.');
    await call('location', 'finish_upload', { ...signed, name: file.name, category });window.refreshLocation?.(true);if (same()) ui.note = `${file.name} is saved and private. If it isn’t counted in a minute, press “Use a file already saved”.`;
  });
}
function submit(e) {
  e.preventDefault();const f = e.target;
  if (f.dataset.form === 'skip') { const text = f.elements.note.value.trim();return work(async (same) => { await saveEvidence(ui.item, { status: 'exception', note: text });window.refreshLocation?.(true);if (same()) { ui.view = 'home';ui.note = ''; } }); }
  if (f.dataset.form !== 'publish') return;
  const d = ui.draft, emails = d.emails.split(',').map((x) => x.trim()).filter(Boolean);
  work(async (same) => {
    if (!d.checked) throw Error('Tick the box once you have checked everything.');
    if (d.mode === 'recipients' && (!emails.length || emails.some((x) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x)))) throw Error('Enter a full email address, like name@bank.com.');
    if (!d.files.size && !Object.values(d.flags).some(Boolean)) throw Error('Pick at least one file or summary to share.');
    if (!await window.requireLocationPro()) return;
    const r = await call('location', 'publish', { title: d.title, audience: d.audience, access_mode: d.mode, recipient_emails: d.mode === 'recipients' ? emails : [], days: d.days, include_value: false, ...d.flags, document_ids: [...d.files] });
    if (!same()) return;ui.link = r.url;ui.view = 'done';ui.draft = null;window.refreshLocation?.(true);
  });
}
window.addEventListener('fran:location', (e) => { const next = e.detail;if (next?.wallet?.id !== state?.wallet?.id) { ui = fresh();life = null; }state = next;render(); });
window.addEventListener('fran:readiness', (e) => { if (e.detail?.location?.wallet?.id !== state?.wallet?.id) return;life = e.detail.life;state = e.detail.location || state;render(); });
window.addEventListener('fran:room-section', () => { if (mine() && ui.view === 'home') { ui.view = 'records';render(); } });
window.addEventListener('fran:open-evidence', (e) => { if (mine() && life && list().items.some((i) => i.id === e.detail?.id)) { ui.item = e.detail.id;go('item'); } });
})();
