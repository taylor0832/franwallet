/* The data room screens: one list of what a lender asks for, one next step, and a package that is checked before anyone sees it.
   Nothing here shares on its own. A link is made only by the owner pressing "Create the link" after ticking that they checked it. */
(() => {
'use strict';
const Bank = window.FranBankRoom, Views = window.FranRoomViews, $ = (id) => document.getElementById(id), E = escapeHtml;
if (!Bank || !Views || !document.getElementById('page-documents')) return;
const ROUTES = ['documents', 'readiness', 'dataroom'], WHO = { lender: 'a lender', buyer: 'a buyer', team: 'your team' };
const SHOWS = [['include_company', 'Company details', 'Legal name, tax ID (EIN), address and owners'], ['include_financials', 'Monthly sales and profit', 'From QuickBooks, by month'], ['include_debt', 'Loan list', 'Off until you tick it. Check each balance first.'], ['include_payroll', 'Payroll totals', 'No names and no individual pay'], ['include_request', 'What you are asking for', 'Amount, reason and timing'], ['include_balances', 'Bank balances today', 'Account names, last four digits and balances']];
let state = null, life = null, page = null, ui = fresh(), host = null;
function fresh() { return { view: 'home', item: null, audience: 'lender', draft: null, group: null, query: '', note: '', bad: false, busy: false, link: null, history: {}, text: {}, shelf: null, market: null, job: null }; }
const mine = () => !!state?.wallet && !state.wallet.access_role && (!state.wallet.wallet_type || state.wallet.wallet_type === 'location');
const nice = (d) => d ? new Date(String(d).slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : 'no date';
const B = (act, text, kind = '', arg = '') => `<button type="button" class="bkr-btn ${kind}" data-k="${act}"${arg ? ` data-a="${E(arg)}"` : ''}>${E(text)}</button>`;
const row = (act, arg, title, small, right, tone = '') => `<li><button type="button" data-k="${act}" data-a="${E(arg)}"><span><b>${E(title)}</b><small>${E(small)}</small></span><em class="${tone}">${E(right)}</em></button></li>`;
// The store on screen: one being checked inside a group, or the store the owner is in.
const at = () => ui.group?.at ? ui.group.stores.find((s) => s.id === ui.group.at) : null, S = () => at()?.state || state, L = () => at()?.life || life, D = () => at()?.draft || ui.draft;
const docs = () => (S().records || []).filter((r) => r.kind === 'document');
const list = () => Bank.checklist(state, life, { audience: ui.audience === 'buyer' ? 'buyer' : 'lender' });
const title = (text) => `<h1 tabindex="-1">${E(text)}</h1>`;
const note = () => `<p class="bkr-note${ui.bad ? ' bad' : ''}" role="status">${E(ui.note)}</p>`;

/* The board, when no one store is open: every store the owner has, each from its own checklist. Kept for ten minutes so going back and forth is instant. */
const many_ = () => typeof WALLET_ID !== 'undefined' && WALLET_ID === 'all' && own().length > 0, FRESH = 6e5;
let all = { at: 0, stores: [], busy: false, error: '' }, pending = null;
const day0 = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
/* What this person said they asked for. It stays in this browser until the shared work list is live, and clears itself when the paper arrives. */
const askKey = () => 'fran-rooms:' + ((typeof ME !== 'undefined' && ME?.id) || 'me'), readAsked = () => { try { return JSON.parse(localStorage.getItem(askKey()) || '{}'); } catch { return {}; } };
const asked = () => { const out = readAsked();for (const s of Object.values(out)) for (const a of Object.values(s)) a.due = a.follow <= day0();return out; };
function setAsked(ids, item, value) { const now = readAsked();for (const id of ids) { now[id] = { ...now[id] };if (value) now[id][item] = value;else delete now[id][item]; }try { localStorage.setItem(askKey(), JSON.stringify(now)); } catch { ui.note = 'This browser can’t remember that you sent it.';ui.bad = true; } }
const workdays = (d, n) => { while (n) { d = new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);if (new Date(d + 'T12:00:00Z').getUTCDay() % 6) n -= 1; }return d; };
async function loadAll(force = false) {
  if (all.busy || (!force && all.stores.length && Date.now() - all.at < FRESH && all.stores.every((s) => s.state))) return;
  const mark = all = { at: Date.now(), stores: force ? [] : all.stores.filter((s) => s.state && Date.now() - all.at < FRESH), busy: true, error: '' };
  try { await status();const old = new Map(mark.stores.map((s) => [s.id, s]));mark.stores = own().map((w) => old.get(w.id) || blank(w));if (many_()) render();await openStores(mark.stores);payAll(mark.stores); } catch (e) { mark.error = e.message; } finally { mark.busy = false;if (many_()) render(); }
}
const shown = () => { const m = Bank.markets(own()).find((x) => x.id === ui.market);return m ? all.stores.filter((s) => m.ids.includes(s.id)) : all.stores; }, boardNow = () => Bank.board(shown(), { today: day0() });
function board() {
  if (all.error) return `${title('Your stores didn’t open')}<p>${E(all.error)}</p><div class="bkr-acts">${B('retry', 'Try again', 'go')}</div>`;
  if (!all.stores.some((s) => s.state) || all.busy) return `${title('Opening every store')}<p class="bkr-note" role="status">This takes a few seconds.</p>`;
  const b = boardNow(), a = asked(), data = JSON.stringify(Bank.brief(b, a)).replace(/</g, '\\u003c');
  return `${note()}${Views.board({ b, asked: a, market: ui.market, markets: Bank.markets(own()) })}<script type="application/json" data-room-brief>${data}</script>`;
}
const jobNow = () => { const j = boardNow().jobs.find((x) => x.key === ui.job), a = asked(), list = j ? j.stores.filter((s) => !(a[s.id]?.[j.id] && !a[s.id][j.id].due)) : [];return { j, list, a, ask: j && !j.confirm && list.length ? Bank.request(j.id, list) : null }; };
function job() { const { j, list, a, ask } = jobNow();if (!j) { ui.view = 'board';return board(); }return note() + Views.job({ j, list, ask, text: ui.text['job:' + j.key], asked: a }); }

function tabs(on) { return `<nav class="bkr-tabs" aria-label="Data room">${(many_() ? [['board', 'Every store'], ['everywhere', 'Shared links']] : [['home', 'The room'], ['records', 'All files'], ['sharing', 'Sharing']]).map(([id, label]) => `<button type="button" data-k="${id === 'everywhere' ? id : 'tab'}" data-a="${id}" aria-current="${on === id ? 'page' : 'false'}">${label}</button>`).join('')}</nav>`; }
const mineAsked = () => asked()[state.wallet.id] || {};
function home() { return note() + Views.room({ name: called(), list: list(), asked: mineAsked(), group: own().length > 1 }); }
const called = () => Bank.callIt(state.wallet, own());
const self = () => ({ id: state.wallet.id, name: called(), life }), companyName = () => (life?.records || []).find((r) => r.kind === 'entity')?.data?.name || '';
const askFor = (i) => ['ready', 'skip'].includes(i.state) || i.confirm ? null : Bank.request(i.id, [{ ...self(), company: companyName(), item: i }]);
/** What the email page calls each paper it can find in the mail. */
const MAIL = { insurance: 'insurance', lease: 'lease', franchise: 'franchise', business_returns: 'tax', bank_statements: 'bank' };
function item() {
  const i = list().items.find((x) => x.id === ui.item);if (!i) { ui.view = 'home';return home(); }
  const used = new Set(i.files.map((f) => f.id)), by = new Map(docs().map((d) => [d.id, d.data.name || 'Saved file'])), here = i.id === 'bank_statements' ? [] : Bank.likely(state, life, i.id).filter((id) => !used.has(id)).map((id) => ({ id, name: by.get(id) })), others = all.stores.filter((s) => s.state);
  return note() + Views.item({ i, store: called(), here, away: Bank.elsewhere(i.id, self(), others), searched: others.length > 0, group: own().length > 1, ask: askFor(i), asked: mineAsked()[i.id], text: ui.text[i.id], email: !!MAIL[i.id] && typeof window.FranDesk?.openEmail === 'function' });
}
function pick() {
  const i = list().items.find((x) => x.id === ui.item), q = ui.query.toLowerCase(), best = Bank.likely(state, life, i.id), rest = docs().filter((d) => (d.data.name || '').toLowerCase().includes(q)), all = q ? rest : rest.filter((d) => best.includes(d.id)).concat(rest.filter((d) => !best.includes(d.id))), shown = all.slice(0, 12);
  const none = !q && !best.length ? `<p class="bkr-state check"><b>No saved file looks like this yet.</b> Add it on the page before, or pick from everything below.</p>` : '';
  return `${B('item', 'Back', 'plain', ui.item)}${title('Which file is it?')}<p>Pick the file that covers “${E(i.title)}”. Open it first if you aren’t sure.</p>
    <label class="bkr-one">Find a file<input type="search" data-find value="${E(ui.query)}" placeholder="Type part of its name"></label>${none}${note()}
    <ul class="bkr-list bkr-pair">${shown.map((d) => `<li><span><b>${E(d.data.name || 'Saved file')}</b>${best.includes(d.id) ? '<small>Likely match</small>' : ''}</span><span>${B('open', 'Open', '', d.id)}${B('use', 'Use this', '', d.id)}</span></li>`).join('') || '<li><span>No file has that name.</span></li>'}</ul>${all.length > shown.length ? `<p class="bkr-quiet">Showing 12 of ${all.length}. Type a name to narrow it down.</p>` : ''}`;
}
function skip() {
  const i = list().items.find((x) => x.id === ui.item);
  return `${B('item', 'Back', 'plain', ui.item)}${title('Why doesn’t it apply?')}<p>“${E(i.title)}” will leave the count. Say why, so you remember when someone asks.</p><form data-form="skip"><label class="bkr-one">Reason<textarea name="note" required maxlength="600" rows="3"></textarea></label><div class="bkr-acts"><button class="bkr-btn go">Save</button></div></form>${note()}`;
}
/* ---- Files: a plain list first. The tables we make from the records have a page each. ---- */
const MADE = { debt: ['Loan list', 'Debt & lending'], banking: ['Bank and card balances', 'Financial statements'], financials: ['Sales and profit by month', 'Financial statements'], entity: ['Company details', 'Legal & insurance'], payroll: ['Payroll totals', 'Payroll summary'] };
const reports = () => window.FranRoomIndex.reportRows(state, life), report = (id) => reports().find((r) => r.id === id);
function records() {
  const made = reports(), list = `${made.length ? `<section><h2>Made from your records</h2><ul class="bkr-list">${made.map((r) => row('table', r.id, MADE[r.id]?.[0] || r.name, '', 'See it')).join('')}</ul></section>` : ''}`;
  return note() + Views.files({ shelves: Bank.shelves(state, life), at: ui.shelf, query: ui.query, made: list });
}
function table() {
  const r = report(ui.table);if (!r) { ui.view = 'records';return records(); }
  return `${B('tab', 'Back to all files', 'plain', 'records')}${title(MADE[r.id]?.[0] || r.name)}<p>${E(about(r))}</p>
    <div class="bkr-acts">${B('download', 'Download', 'go', r.id)}${B('savecopy', 'Save as a file here', '', r.id)}</div>${note()}
    <div class="bkr-table${r.columns.length > 3 ? ' wide' : ''}"><table><thead><tr>${r.columns.map((c) => `<th scope="col">${E(c)}</th>`).join('')}</tr></thead><tbody>${r.rows.map((cells) => `<tr>${cells.map((c, i) => i ? `<td data-label="${E(r.columns[i])}">${E(c ?? 'Not recorded')}</td>` : `<th scope="row">${E(c ?? 'Not recorded')}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
// Where the figures come from, and what to watch for, in two lines at most.
const ABOUT = { debt: 'From your saved loans. No lender has confirmed these balances.', banking: 'From your connected bank. Card room is not cash.', entity: 'From your saved company details.', payroll: 'From your imported payroll reports. No names and no individual pay.' };
function about(r) { if (r.id !== 'financials') return ABOUT[r.id] || r.note;const open = r.rows.map((c) => String(c[0])).filter((c) => /not complete/i.test(c)).map((c) => c.split(' · ')[0]).map((m) => /^\d{4}-\d{2}/.test(m) ? nice(m.slice(0, 7) + '-01').replace(/ 1,/, '') : m);return `From QuickBooks.${open.length ? ` ${open.join(' and ')} ${open.length === 1 ? 'isn’t' : 'aren’t'} complete yet, so don’t read ${open.length === 1 ? 'it' : 'them'} as a loss.` : ''}`; }
const cell = (c) => typeof c === 'number' ? String(c) : '"' + String(c ?? 'Not recorded').replace(/^[=+@-]/, "'$&").replace(/"/g, '""') + '"';
const csv = (r) => [[MADE[r.id]?.[0] || r.name], [r.note], r.columns, ...r.rows].map((cells) => cells.map(cell).join(',')).join('\r\n');
function download(r) { save(csv(r), `${MADE[r.id]?.[0] || r.name}.csv`); }
function save(text, name) { const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a');a.href = url;a.download = name;a.click();setTimeout(() => URL.revokeObjectURL(url), 1000); }
function manage() { return `${B('tab', 'Back to all files', 'plain', 'records')}${title('Sort or remove files')}`; }
function sharing() {
  const rooms = (state.rooms || []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))), live = (r) => !r.revoked && Date.parse(r.expires_at) > Date.now();
  const on = rooms.filter(live), past = rooms.filter((r) => !live(r));
  const card = (r) => `<li><span><b>${E(r.title)}</b><small>${r.access_mode === 'recipients' ? E((r.recipient_emails || []).join(', ') || 'Named people only') : 'Anyone with the link'}. ${live(r) ? 'Ends ' + nice(r.expires_at) : r.revoked ? 'Access ended' : 'Ended ' + nice(r.expires_at)}.</small></span><span>${live(r) ? `<a class="bkr-btn" href="room.html?room=${encodeURIComponent(r.id)}">Open</a>` : ''}${B('history', 'Who opened it', '', r.id)}${live(r) ? B('end', 'End access', '', r.id) : ''}</span>${ui.history[r.id] ? `<div class="bkr-history">${ui.history[r.id]}</div>` : ''}</li>`;
  return `${title(on.length ? `${on.length} shared right now` : 'Nothing is shared right now')}<p>Each package is a dated copy. People see only what you picked, and you can end access any time.</p>
    <div class="bkr-acts">${B('prepare', 'Prepare for a lender', 'go', 'lender')}${B('prepare', 'For a buyer', '', 'buyer')}${B('prepare', 'For my team', '', 'team')}</div>${own().length > 1 ? `<section class="bkr-next"><h2>More than one store?</h2><p>Send a lender every store, or one market, in one go. Each store keeps its own link.</p><div class="bkr-acts">${B('several', 'Share several stores')}${B('everywhere', 'See every store’s links')}</div></section>` : ''}${note()}
    ${on.length ? `<ul class="bkr-list bkr-pair">${on.map(card).join('')}</ul>` : ''}${past.length ? `<section><h2>Ended</h2><ul class="bkr-list bkr-pair">${past.map(card).join('')}</ul></section>` : ''}`;
}
/* ---- The package: check it, preview it, choose who gets it. ---- */
const starter = (name, where, records, audience) => { const p = Bank.packageFor(where, records, audience === 'lender' ? 'lender' : 'buyer');return { audience, files: new Set(p.files.map((f) => f.id)), flags: { ...p.flags }, emails: '', mode: 'recipients', days: 7, title: `${name}, ${audience === 'lender' ? 'lender' : audience === 'buyer' ? 'buyer' : 'team'} review`, checked: false }; };
function begin(audience) { ui.group = null;ui.audience = audience;ui.link = null;ui.draft = starter(state.wallet.name, state, life, audience);go('review'); }
const available = (key) => here({ state: S(), life: L(), draft: D() }, key);
const here = ({ state, life, draft }, key) => ({ include_company: (life.records || []).some((r) => r.kind === 'entity'), include_financials: (state.books || []).length === 1, include_debt: (state.records || []).some((r) => r.kind === 'debt'), include_payroll: (state.records || []).some((r) => r.kind === 'payroll'), include_request: draft.audience === 'lender' && (life.records || []).some((r) => r.kind === 'financing'), include_balances: (state.banks || []).some((b) => (b.accounts || []).length) })[key];
const tick = (name, value, on, label, small) => `<li><label><input type="checkbox" name="${name}" value="${E(value)}"${on ? ' checked' : ''}><span><b>${E(label)}</b>${small ? `<small>${E(small)}</small>` : ''}</span></label></li>`;
function review() {
  const d = D(), p = Bank.packageFor(S(), L(), d.audience === 'lender' ? 'lender' : 'buyer'), by = new Map(docs().map((r) => [r.id, r.data.name || 'Saved file'])), why = new Map(p.files.map((f) => [f.id, f.why])), files = [...new Set([...p.files.map((f) => f.id), ...d.files])].filter((id) => by.has(id));
  return `${at() ? B('go', 'Back to the stores', 'plain', 'gather') : backShare()}${title(at() ? `${at().name}: check what ${WHO[d.audience]} will see` : `Check what ${WHO[d.audience]} will see`)}<p>Picked for you from this store’s records. Untick anything you want to keep private. Nothing is shared yet.</p>
    <section><h2>Summaries</h2><ul class="bkr-list bkr-ticks">${SHOWS.filter(([k]) => available(k)).map(([k, label, small]) => tick('flag', k, d.flags[k], label, small)).join('') || '<li><span>No summaries are available yet.</span></li>'}</ul></section>
    <section><h2>Files</h2><ul class="bkr-list bkr-ticks">${files.map((id) => tick('file', id, d.files.has(id), by.get(id), why.get(id) || 'Added by you')).join('') || '<li><span>No saved file matches what they ask for yet.</span></li>'}</ul><div class="bkr-acts">${B('go', 'Add another file', 'plain', 'more')}</div></section>
    ${p.gaps.length ? `<section><h2>They may also ask for</h2><ul class="bkr-plain">${p.gaps.map((g) => `<li><b>${E(g.title)}.</b> ${E(g.detail)}</li>`).join('')}</ul></section>` : ''}
    <div class="bkr-acts">${at() ? B('okay', 'I checked this store', 'go') : B('go', 'Choose who gets it', 'go', 'who')}${B('go', 'See it the way they will', '', 'preview')}</div>${note()}`;
}
function more() {
  const d = D(), q = ui.query.toLowerCase(), all = docs().filter((r) => !d.files.has(r.id) && (r.data.name || '').toLowerCase().includes(q)), shown = all.slice(0, 12);
  return `${B('go', 'Back to the package', 'plain', 'review')}${title('Add another file')}<p>Open a file before you add it. Check it for tax IDs, full account numbers and anything about staff.</p><label class="bkr-one">Find a file<input type="search" data-find value="${E(ui.query)}" placeholder="Type part of its name"></label>
    <ul class="bkr-list bkr-pair">${shown.map((r) => `<li><span><b>${E(r.data.name || 'Saved file')}</b></span><span>${B('open', 'Open', '', r.id)}${B('add', 'Add', '', r.id)}</span></li>`).join('') || '<li><span>No other file has that name.</span></li>'}</ul>${all.length > shown.length ? `<p class="bkr-quiet">Showing 12 of ${all.length}. Type a name to narrow it down.</p>` : ''}${note()}`;
}
function preview() {
  const P = window.FranRoomPresentation, p = P.selected(S(), L(), { ...D().flags, document_ids: [...D().files] });
  return `${B('go', 'Back to the package', 'plain', 'review')}<p class="bkr-state check"><b>Only you can see this.</b> It is what ${E(WHO[D().audience])} would open.</p><div class="bkr-preview">${P.render(p, { section: ui.section || 'overview', owner: false, all: true })}</div><div class="bkr-acts">${at() ? B('okay', 'I checked this store', 'go') : B('go', 'Choose who gets it', 'go', 'who')}</div>${note()}`;
}
const choice = (name, value, on, label) => `<button type="button" class="bkr-btn" data-k="set" data-a="${name}:${value}" aria-pressed="${on}">${E(label)}</button>`;
function who() {
  const d = D(), shows = SHOWS.filter(([k]) => d.flags[k] && available(k)).length;
  return `${B('go', 'Back to the package', 'plain', 'review')}${title('Who gets it?')}<form data-form="publish">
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
/* ---- Several stores: pick them, check each one, then one list of links. Nothing is shared until the last step. ---- */
const own = () => Bank.openStores(typeof WALLETS === 'undefined' ? [] : WALLETS, ui.status || {}), many = (n) => `${n} ${n === 1 ? 'store' : 'stores'}`;
const backShare = () => many_() ? B('tab', 'Back to all stores', 'plain', 'board') : B('tab', 'Back to sharing', 'plain', 'sharing');
function stores() {
  const all = own(), g = ui.group, n = g.picked.size;
  return `${backShare()}${title('Which stores?')}<p>Closed stores and parent companies are left out.</p>
    <div class="bkr-acts">${Bank.markets(all).map((m) => `<button type="button" class="bkr-btn" data-k="market" data-a="${E(m.id)}" aria-pressed="${m.ids.length === n && m.ids.every((id) => g.picked.has(id))}">${E(m.label)}</button>`).join('')}</div>
    <ul class="bkr-list bkr-ticks">${all.map((w) => tick('store', w.id, g.picked.has(w.id), Bank.callIt(w, all), '')).join('')}</ul>
    <div class="bkr-acts">${B('gather', n ? `Open ${many(n)}` : 'Pick a store first', 'go')}</div>${note()}`;
}
const SHORT = { funding_plan: 'loan request', current_financials: 'profit and loss with balance sheet', business_returns: 'tax returns', bank_statements: 'bank statements', debt: 'loan list', labor: 'payroll', entity: 'company papers', franchise: 'franchise agreement', lease: 'lease', insurance: 'insurance' };
function gather() {
  const g = ui.group, left = g.stores.filter((s) => !s.ok), on = g.stores.filter((s) => s.state);
  const gaps = Bank.groupGaps(on.map((s) => ({ id: s.id, gaps: Bank.packageFor(s.state, s.life, 'lender').gaps.map((x) => SHORT[x.id] || x.title.toLowerCase()) })));
  const small = (s) => { if (!s.state) return s.error;const mine = gaps.own[s.id], d = s.draft, sums = SHOWS.filter(([k]) => d.flags[k] && here(s, k)).length;return `${d.files.size} ${d.files.size === 1 ? 'file' : 'files'}, ${sums} ${sums === 1 ? 'summary' : 'summaries'}. ${mine.length ? `${gaps.shared.length ? 'Also missing' : 'Still missing'} or old here: ${mine.join(', ')}.` : gaps.shared.length ? 'Nothing else is missing here.' : 'Nothing is missing.'}`; };
  return `${B('go', 'Back to the store list', 'plain', 'stores')}${title(left.length ? `Check ${left.length === g.stores.length ? many(left.length) : `${left.length} more`}` : `All ${many(g.stores.length)} checked`)}<p>Each package is filled in from that store’s records. Nothing is shared yet.</p>${gaps.shared.length ? `<p><b>Missing or old at ${on.length === 2 ? 'both' : `all ${on.length}`} stores:</b> ${E(gaps.shared.join(', '))}.</p>` : ''}
    <ul class="bkr-list bkr-pair">${g.stores.map((s) => `<li><span><b>${E(s.name)}</b><small>${E(small(s))}</small></span><span>${s.state ? `<em class="${s.ok ? '' : 'check'}">${s.ok ? 'Checked' : 'Not checked'}</em>${B('check', s.ok ? 'Look again' : 'Check it', s === left.find((x) => x.state) ? 'go' : '', s.id)}` : B('gather', 'Try again')}${B('leave', 'Leave out', '', s.id)}</span></li>`).join('')}</ul>${note()}
    ${Bank.groupReady(g.stores) ? `<div class="bkr-acts">${B('go', 'Choose who gets them', 'go', 'gwho')}${B('go', 'See the totals', '', 'gtotal')}</div>` : on.length ? '<p class="bkr-quiet">Once every store is checked you choose who gets them.</p>' : ''}`;
}
const totals = () => Bank.groupTotals(ui.group.stores.filter((s) => s.state).map((s) => ({ id: s.id, name: s.name, points: s.draft.flags.include_financials ? window.FranWalletModel.finances(s.state) : [], debts: s.draft.flags.include_debt ? (s.state.records || []).filter((r) => r.kind === 'debt').map((r) => r.data) : [] })));
const whyOut = (o) => { const s = ui.group.stores.find((x) => x.id === o.id);return here(s, 'include_financials') && !s.draft.flags.include_financials ? 'You left its sales and profit out.' : o.why; };
const usd = (n) => n === null ? 'Not known' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n);
function gtotal() {
  const t = totals(), all = ui.group.stores.length;
  return `${B('go', 'Back to the stores', 'plain', 'gather')}${title(t.rows.length ? `${t.label}, ${t.rows.length === all ? many(all) : `${t.rows.length} of ${all} stores`}` : 'No totals yet')}<p>${t.rows.length ? 'From QuickBooks. Nothing has been adjusted, and the books can still change.' : 'No store has a finished month you chose to share.'}</p>
    ${t.out.length ? `<div class="bkr-state old"><b>Not in the total.</b><ul class="bkr-plain">${t.out.map((o) => `<li>${E(o.name)}: ${E(whyOut(o))}</li>`).join('')}</ul></div>` : ''}
    ${t.rows.length ? `<div class="bkr-table"><table><thead><tr><th scope="col">Store</th><th scope="col">Sales</th><th scope="col">Net operating income</th></tr></thead><tbody>${t.rows.map((x) => `<tr><th scope="row">${E(x.name)}</th><td>${usd(x.income)}</td><td>${usd(x.operating)}</td></tr>`).join('')}<tr class="bkr-sum"><th scope="row">Total</th><td>${usd(t.income)}</td><td>${usd(t.operating)}</td></tr></tbody></table></div>` : ''}
    ${ui.group.stores.some((s) => s.draft?.flags.include_debt) ? `<p><b>Loans you ticked: ${usd(t.loans)}.</b> ${t.shared_loans ? 'A loan saved at two stores is counted once. ' : ''}Loans a parent company holds are not in here.</p>` : ''}
    <div class="bkr-acts">${t.rows.length ? B('totalcsv', 'Download the totals', 'go') : ''}</div>${note()}<p class="bkr-quiet">Lenders open one page per store. To give them this total too, download it and send it with the links.</p>`;
}
function totalFile() {
  const t = totals(), lines = [[`Sales and profit, ${t.label}`], ['From QuickBooks. Not adjusted. The books can still change.'], ['Store', 'Sales', 'Net operating income'], ...t.rows.map((x) => [x.name, x.income, x.operating]), ['Total', t.income, t.operating], ...t.out.map((o) => [`Not in the total: ${o.name}`, whyOut(o)])];
  save(lines.map((c) => c.map(cell).join(',')).join('\r\n'), `Group totals, ${t.label}.csv`);
}
function gwho() {
  const g = ui.group, loans = g.stores.filter((s) => s.draft.flags.include_debt).length, cash = g.stores.filter((s) => s.draft.flags.include_balances).length;
  return `${B('go', 'Back to the stores', 'plain', 'gather')}${title('Who gets them?')}<form data-form="group"><label class="bkr-one">Their email<input name="emails" type="text" autocomplete="off" value="${E(g.emails)}" placeholder="name@bank.com" required><small>They sign in with this exact email. Put a comma between two people.</small></label>
    <section><h2>Access ends after</h2><div class="bkr-acts">${[[1, '1 day'], [7, '7 days'], [30, '30 days']].map(([n, l]) => choice('days', n, g.days === n, l)).join('')}</div></section>
    <p class="bkr-state check"><b>${many(g.stores.length)}.</b> ${loans ? `Loans are included at ${loans}.` : 'Loans are left out.'} ${cash ? `Bank balances are included at ${cash}.` : 'Bank balances are left out.'}</p>
    <label class="bkr-check"><input type="checkbox" name="checked"${g.checked ? ' checked' : ''} required><span>I checked every store and want to share them with this person.</span></label>
    <div class="bkr-acts"><button class="bkr-btn go"${ui.busy ? ' disabled' : ''}>${ui.busy ? 'Creating…' : `Create ${g.stores.length} ${g.stores.length === 1 ? 'link' : 'links'}`}</button></div></form>${note()}<p class="bkr-quiet">This makes one link per store for you to send. We don’t email anyone.</p>`;
}
const until = (days) => nice(new Date(Date.now() + days * 864e5).toISOString()), emailsOf = (text) => text.split(',').map((x) => x.trim()).filter(Boolean);
function gdone() {
  const g = ui.group, made = g.stores.filter((s) => s.url), failed = g.stores.filter((s) => !s.url);
  return `${title(failed.length ? `${made.length} of ${g.stores.length} links are ready` : `${made.length} links are ready`)}${failed.length ? `<section class="bkr-next"><h2>${E(failed.map((s) => s.name).join(', '))} didn’t work</h2><p>${E(failed[0].error)}</p><div class="bkr-acts">${B('again', failed.length === 1 ? 'Try that store again' : 'Try those again', 'go')}</div></section>` : ''}
    ${made.length ? `<p>Copy this now. The links are shown only once. Send it yourself when you are ready.</p><label class="bkr-one bkr-wide">Message<textarea readonly data-link rows="${Math.min(16, 3 + made.length * 3)}">${E(Bank.groupMessage(made.map((s) => ({ ...s, name: s.full })), { emails: emailsOf(g.emails), until: until(g.days) }))}</textarea></label><div class="bkr-acts">${B('copyall', 'Copy the message', failed.length ? '' : 'go')}${totals().rows.length ? B('totalcsv', 'Download the totals') : ''}${B('everywhere', 'See or end these links')}</div>` : ''}${note()}`;
}
function everywhere() {
  const g = ui.group, rows = g.stores.flatMap((s) => (s.state?.rooms || []).filter((x) => !x.revoked && Date.parse(x.expires_at) > Date.now()).map((x) => ({ ...x, store: s }))), lost = g.stores.filter((s) => !s.state);
  return `${backShare()}${title(rows.length ? `${rows.length} ${rows.length === 1 ? 'link works' : 'links work'} right now` : 'No links work right now')}<p>Every store you own, closed ones too.</p>${lost.length ? `<p class="bkr-state old"><b>Not checked:</b> ${E(lost.map((s) => s.name).join(', '))}. These may still have links that work.</p>` : ''}${note()}
    ${rows.length ? `<ul class="bkr-list bkr-pair">${rows.map((x) => `<li><span><b>${E(x.store.name)}</b><small>${x.access_mode === 'recipients' ? E((x.recipient_emails || []).join(', ') || 'Named people only') : 'Anyone with the link'}. Ends ${nice(x.expires_at)}.</small></span><span>${B('endat', 'End access', '', x.store.id + ':' + x.id)}</span></li>`).join('')}</ul>` : ''}${rows.length > 1 ? `<div class="bkr-acts">${B('endall', `End access to all ${rows.length}`)}</div>` : ''}`;
}
/** Opens the picked stores three at a time. One that fails says so and never counts as checked. */
/** Payroll runs come from the payroll connection, which the store's own records don't carry. One store at a time, and a miss changes nothing. */
const paid = new Map();
async function pay(where) {
  const id = where?.wallet?.id;if (!id || where.pay) return false;
  if (!paid.has(id)) paid.set(id, call('location', 'portfolio_summary', { wallet_id: id }).then((d) => d?.summary?.pay || d?.pay || null).catch(() => { paid.delete(id);return null; }));
  const got = await paid.get(id);if (!got || where.pay) return false;where.pay = got;return true;
}
async function payAll(list) { let any = false;for (const s of list) if (s.state && await pay(s.state)) any = true;if (any && many_()) render(); }
async function openStores(list) {
  let done = 0;const queue = list.filter((s) => !s.state);
  await Promise.all(Array.from({ length: 3 }, async () => { while (queue.length) { const s = queue.shift();try { const [where, records] = await Promise.all([call('location', 'load', { wallet_id: s.id }), call('lifecycle', 'load', { wallet_id: s.id })]);if (where?.wallet?.id !== s.id) throw Error('This store’s records didn’t open.');s.state = where;s.life = records;s.draft = starter(s.full, where, records, 'lender');s.error = ''; } catch (e) { s.error = e.message; } done += 1;const p = host?.querySelector('.bkr-note');if (p) p.textContent = `Opening stores, ${done} of ${list.length}…`; } }));
}
/** A store the board already opened starts its package fresh, unchecked. */
const again = (s) => s && { ...s, ok: false, url: undefined, draft: starter(s.full, s.state, s.life, 'lender') };
const blank = (w) => ({ id: w.id, name: Bank.callIt(w, own()), full: w.name, state: null, life: null, draft: null, ok: false, error: '' });
const share = () => Bank.publishAll(ui.group.stores, async (s) => {
  if (!(await call('billing', 'status', { wallet_id: s.id })).pro) throw Error('This store needs Location Pro before it can be shared.');
  const d = s.draft, g = ui.group;return call('location', 'publish', { wallet_id: s.id, title: d.title, audience: 'lender', access_mode: 'recipients', recipient_emails: emailsOf(g.emails), days: g.days, include_value: false, ...d.flags, document_ids: [...d.files] });
});
const VIEWS = { board, job, stores, gather, gtotal, gwho, gdone, everywhere, home, item, pick, skip, records, table, manage, sharing, review, more, preview, who, done }, TAB = { board: 'board', job: 'board', home: 'home', item: 'home', pick: 'home', skip: 'home', records: 'records', table: 'records', manage: 'records' };

/* ---- Placing the screens over the pages they replace. ---- */
function current() { return ROUTES.find((r) => $('page-' + r)?.classList.contains('active')) || null; }
function render(focus = false) {
  const every = many_(), on = every || mine() ? current() : null;
  if (every && on && !EVERY.has(ui.view)) ui.view = 'board';
  for (const r of ROUTES) { const p = $('page-' + r);if (p && (p !== $('page-' + on))) p.classList.remove('bkr-on', 'bkr-files'); }
  if (!on) { host?.remove();return; }
  page = $('page-' + on);if (!host) { host = document.createElement('div');host.id = 'bank-room';host.className = 'bkr';host.addEventListener('click', click);host.addEventListener('input', typing);host.addEventListener('change', typing);host.addEventListener('submit', submit); }
  const legacy = on === 'documents' && ui.view === 'manage';
  page.classList.toggle('bkr-on', !legacy);page.classList.toggle('bkr-files', !!legacy);
  if (page.firstElementChild !== host) page.prepend(host);
  const caret = host.contains(document.activeElement) && document.activeElement.matches('[data-find]') ? document.activeElement.selectionStart : null;
  host.classList.toggle('wide', ['board', 'home'].includes(ui.view));
  host.innerHTML = tabs(TAB[ui.view] || (every ? (ui.view === 'everywhere' ? 'everywhere' : 'board') : 'sharing')) + (legacy ? manage() : every || life ? VIEWS[ui.view]() : '<p class="bkr-quiet" role="status">Opening this store’s records…</p>');
  if (caret !== null) { const f = host.querySelector('[data-find]');f?.focus();f?.setSelectionRange(caret, caret); }
  if (focus) { host.querySelector('h1')?.focus({ preventScroll: true });window.scrollTo(0, 0); }
}
function go(view, route, store = null) {
  ui.view = view;ui.note = '';ui.bad = false;ui.query = '';if (ui.group && (store || !['review', 'more', 'preview'].includes(view))) ui.group.at = store;
  const want = route || (many_() || TAB[view] ? 'documents' : 'dataroom');
  if (current() !== want) { keep = true;try { window.switchTab(want); } finally { keep = false; } }
  render(true);
}
const EVERY = new Set(['board', 'job', 'stores', 'gather', 'gtotal', 'gwho', 'gdone', 'everywhere', 'review', 'more', 'preview']);
let keep = false;
const before = window.switchTab;
window.switchTab = function (route, ...args) {
  const out = before(route, ...args);
  if (ROUTES.includes(route) && many_() && !keep) { ui = { ...fresh(), view: 'board', market: ui.market };state = life = null;loadAll(); }
  else if (ROUTES.includes(route) && mine() && !keep) { ui.view = route === 'dataroom' ? 'sharing' : 'home';ui.note = ''; }
  render();return out;
};
async function call(fn, action, body = {}) {
  const wallet = state?.wallet?.id, { data: { session } } = await sb.auth.getSession();if (!session) throw Error('Please sign in again.');
  const r = await fetch(SUPABASE_URL + '/functions/v1/' + fn, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ action, wallet_id: wallet, ...body }) }), d = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(d.error || 'That didn’t work. Please try again.');return d;
}
async function work(fn) {
  if (ui.busy || window.locationWorkspaceBusy) return;const wallet = state?.wallet?.id;ui.busy = window.locationWorkspaceBusy = true;ui.bad = false;ui.note = '';
  host.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  try { await fn(() => state?.wallet?.id === wallet); } catch (e) { if (state?.wallet?.id === wallet) { ui.note = e.message;ui.bad = true; } } finally { ui.busy = window.locationWorkspaceBusy = false;render(); }
}
const today = () => new Date().toISOString().slice(0, 10);
/* The server refuses a checklist answer until the store has a goal on file. A store opened straight into the data room never chose one, so the room files the lender goal itself. */
async function goalFirst() {
  if ((life?.records || []).some((r) => r.kind === 'readiness_profile')) return;
  const wallet = state.wallet, data = { goal: 'financing', stage: wallet.operating_status === 'preopening' ? 'preopening' : 'operating', premises: 'undecided', purpose: 'working_capital' };
  await call('lifecycle', 'readiness_profile', { data });
  if (state?.wallet?.id === wallet.id && life) life = { ...life, records: [...(life.records || []), { kind: 'readiness_profile', data }] };
}
const saveEvidence = async (id, data) => { await goalFirst();return call('lifecycle', 'readiness_evidence', { requirement: id, data: { as_of: today(), confirmed: true, document_ids: [], ...data } }); };
function click(e) {
  const rp = e.target.closest('[data-rp-section],[data-rp-file]');
  if (rp) { if (rp.dataset.rpFile) openFile(rp.dataset.rpFile);else { ui.section = rp.dataset.rpSection;render(); } return; }
  const b = e.target.closest('[data-k]');if (!b) return;const a = b.dataset.a;
  ({
    tab: () => { if (a === 'board') ui.group = null;go(a); }, shelf: () => { ui.shelf = a;render(); }, place: () => { ui.market = a === 'all' ? null : a;render(); }, retry: () => loadAll(true),
    everystore: () => { window.setActiveWallet('all');window.switchTab('documents'); }, job: () => { ui.job = a;go('job'); },
    cell: () => { const [id, paper] = a.split(':');pending = { id, paper };window.setActiveWallet(id);window.switchTab('documents'); },
    mail: () => { const r = letterNow();if (r) b.href = Views.mailto(r, ui.text[r.key]); },
    copyletter: async () => { const r = letterNow();try { await navigator.clipboard.writeText(ui.text[r.key] ?? r.text);ui.note = 'Copied. Paste it where you write to them.';ui.bad = false; } catch { ui.note = 'Copying didn’t work. Select the words in the message instead.';ui.bad = true; } render(); },
    sent: () => { const r = letterNow(), follow = workdays(day0(), 3);setAsked(r.ids, r.item, { to: r.to, at: day0(), follow });ui.note = `Noted. It comes back ${nice(follow)} if nothing has arrived.`;ui.bad = false;if (many_()) ui.view = 'board';else ui.view = 'home';render(true); },
    unask: () => { setAsked([state.wallet.id], a, null);ui.note = 'OK. It’s back on the list.';ui.bad = false;render(); },
    search: () => work(async () => { await loadAll();ui.note = Bank.elsewhere(ui.item, self(), all.stores).length ? '' : 'No other store has a file with this store’s name on it.'; }),
    email: () => { if (window.FranDesk.openEmail(state.wallet.name, MAIL[a]) === false) { ui.note = 'The shared mailbox isn’t open to this sign-in, so there is no email to look through.';ui.bad = true;render(); } },
    openaway: () => work(async () => { const [id, file] = a.split(':');saveBlob(await fetchFile(id, file), nameAt(id, file));ui.note = 'Saved to your downloads.'; }),
    bring: () => work(async (same) => { const [id, file] = a.split(':'), blob = await fetchFile(id, file), name = nameAt(id, file), i = list().items.find((x) => x.id === ui.item);if (!same()) return;await put(new File([blob], name, { type: blob.type }), i.upload || 'Other');window.refreshLocation?.(true);ui.note = `A copy of ${name} is here now. The other store still has its own.`; }), table: () => { ui.table = a;go('table'); },
    download: () => download(report(a)), savecopy: () => { const t = report(a);upload(new File([csv(t)], `${MADE[a]?.[0] || t.name} ${today()}.csv`, { type: 'text/csv' }), MADE[a]?.[1] || 'Other'); },
    manage: () => { go('manage', 'documents');const hub = $('location-document-hub');if (hub) hub.hidden = false; },
    item: () => { ui.item = a;go('item'); }, pick: () => go('pick'), skip: () => go('skip'), go: () => { if (a === 'preview') ui.section = 'overview';go(a); },
    audience: () => { ui.audience = a;go('home'); }, prepare: () => begin(a), route: () => window.switchTab(a), open: () => openFile(a),
    add: () => { D().files.add(a);D().checked = false;if (at()) at().ok = false;go('review'); },
    set: () => { const [k, v] = a.split(':');(ui.view === 'gwho' ? ui.group : ui.draft)[k] = k === 'days' ? Number(v) : v;render(); },
    use: () => work(async (same) => { await saveEvidence(ui.item, { status: 'attached', document_ids: [a], note: 'Owner picked this file for the checklist.' });window.refreshLocation?.(true);if (same()) { ui.view = 'item';ui.note = 'Saved. The checklist updates in a moment.'; } }),
    right: () => work(async (same) => { const i = list().items.find((x) => x.id === ui.item);await saveEvidence(ui.item, { status: 'attached', document_ids: i.files.map((f) => f.id), note: 'Owner opened these and confirmed the company and store.' });window.refreshLocation?.(true);if (same()) ui.note = 'Saved. The checklist updates in a moment.'; }),
    unskip: () => work(async () => { await call('lifecycle', 'readiness_reset', { requirement: a });window.refreshLocation?.(true); }),
    end: () => work(async () => { await call('location', 'revoke', { id: a });window.refreshLocation?.(true);ui.note = 'Access ended. Copies they already downloaded can’t be taken back.'; }),
    history: () => work(async () => { const r = await call('location', 'room_activity', { id: a });ui.history[a] = r.events?.length ? '<ul>' + r.events.slice(0, 20).map((x) => `<li>${E(new Date(x.created_at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }))}, ${E(x.actor_email || 'someone with the link')}, ${E(String(x.action || '').replace(/_/g, ' '))}</li>`).join('') + '</ul>' : '<p>Nobody has opened it yet.</p>'; }),
    several: () => work(async () => { await status();ui.group = { picked: new Set(own().map((w) => w.id)), stores: [], emails: '', days: 7, checked: false, at: null };ui.view = 'stores'; }),
    market: () => { ui.group.picked = new Set(Bank.markets(own()).find((m) => m.id === a).ids);render(); },
    gather: () => work(async () => { const g = ui.group;if (!g.picked.size) throw Error('Tick at least one store.');g.stores = own().filter((w) => g.picked.has(w.id)).map((w) => g.stores.find((s) => s.id === w.id) || again(all.stores.find((s) => s.id === w.id && s.state)) || blank(w));g.checked = false;await openStores(g.stores);ui.view = 'gather'; }),
    check: () => { ui.section = 'overview';ui.audience = 'lender';go('review', null, a); }, leave: () => { const g = ui.group;g.picked.delete(a);g.stores = g.stores.filter((s) => s.id !== a);g.checked = false;go(g.stores.length ? 'gather' : 'stores'); },
    okay: () => { const s = at();if (!s.draft.files.size && !Object.values(s.draft.flags).some(Boolean)) { ui.note = 'Pick at least one file or summary, or leave this store out.';ui.bad = true;ui.view = 'gather';ui.group.at = null;return render(true); } s.ok = true;const next = ui.group.stores.find((x) => x.state && !x.ok);go(next ? 'review' : 'gather', null, next?.id); },
    again: () => work(async () => { await share(); }), everywhere: () => work(async () => { const list = Bank.openStores(typeof WALLETS === 'undefined' ? [] : WALLETS).map(blank);await openStores(list);ui.group = { picked: new Set(), stores: list, emails: '', days: 7, checked: false, at: null };ui.view = 'everywhere'; }),
    endat: () => work(async () => { const [id, room] = a.split(':');await finish([[id, room]]); }),
    endall: () => work(async () => finish(ui.group.stores.flatMap((s) => (s.state?.rooms || []).filter((x) => !x.revoked && Date.parse(x.expires_at) > Date.now()).map((x) => [s.id, x.id])))),
    totalcsv: () => totalFile(), copyall: async () => { try { await navigator.clipboard.writeText(host.querySelector('[data-link]').value);ui.note = 'Copied.'; } catch { ui.note = 'Select the message and copy it.'; } render(); },
    copy: async () => { try { await navigator.clipboard.writeText(ui.link);ui.note = 'Copied.'; } catch { ui.note = 'Select the link and copy it.'; } render(); },
  })[b.dataset.k]?.();
}
/** Which stores are closed. If that can't be read, say so instead of offering a closed store. */
async function status() { const { stores: rows } = await call('wallet-finance', 'store_status');if (!Array.isArray(rows)) throw Error('We couldn’t check which stores are open. Please try again.');ui.status = Object.fromEntries(rows.map((x) => [x.wallet_id, x.operating_status])); }
async function finish(pairs) {
  const failed = [];for (const [id, room] of pairs) { const s = ui.group.stores.find((x) => x.id === id);try { await call('location', 'revoke', { wallet_id: id, id: room });const r = s.state.rooms.find((x) => x.id === room);if (r) r.revoked = true; } catch { failed.push(s.name); } }
  window.refreshLocation?.(true);if (failed.length) throw Error(`Access did not end at ${failed.join(', ')}. Try again.`);ui.note = 'Access ended. Copies they already downloaded can’t be taken back.';
}
const fetchFile = async (walletId, id) => { const { data: { session } } = await sb.auth.getSession(), got = await fetch(SUPABASE_URL + '/functions/v1/location', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session?.access_token }, body: JSON.stringify({ action: 'download', wallet_id: walletId, id }) });if (!got.ok) throw Error('That file didn’t open. Please try again.');return got.blob(); };
const saveBlob = (blob, name) => { const url = URL.createObjectURL(blob), a = document.createElement('a');a.href = url;a.download = name;a.click();setTimeout(() => URL.revokeObjectURL(url), 1000); }, nameAt = (walletId, id) => ((all.stores.find((s) => s.id === walletId) || at())?.state?.records || []).find((r) => r.id === id)?.data.name || 'file';
const openFile = (id) => at() ? work(async () => { const s = at();saveBlob(await fetchFile(s.id, id), (s.state.records || []).find((x) => x.id === id)?.data.name || 'file');ui.note = 'Saved to your downloads.'; }) : window.dispatchEvent(new CustomEvent('fran:open-document', { detail: { id, wallet_id: state.wallet.id } }));
/** The message on the screen: for one store's paper, or for one paper across stores. */
function letterNow() {
  if (ui.view === 'job') { const { j, list, ask } = jobNow();return ask && { ...ask, key: 'job:' + j.key, item: j.id, ids: list.map((s) => s.id) }; }
  const i = list().items.find((x) => x.id === ui.item), r = i && askFor(i);return r && { ...r, key: i.id, item: i.id, ids: [state.wallet.id] };
}
function typing(e) {
  const t = e.target;
  if (t.dataset.letter) { ui.text[t.dataset.letter] = t.value;return; }
  if (t.matches('[data-find]')) { if (e.type === 'input') { ui.query = t.value;render(); } return; }
  if (t.dataset.upload) { if (e.type === 'change' && t.files[0]) upload([...t.files], t.dataset.upload);return; }
  const g = ui.group;if (g && t.name === 'store') { t.checked ? g.picked.add(t.value) : g.picked.delete(t.value);if (e.type === 'change') render();return; }
  if (g && ui.view === 'gwho') { if (t.name === 'emails') g.emails = t.value;else if (t.name === 'checked') g.checked = t.checked;return; }
  if (at()) at().ok = false;
  const d = D();if (!d) return;
  if (t.name === 'flag') { d.flags[t.value] = t.checked;d.checked = false; } else if (t.name === 'file') { t.checked ? d.files.add(t.value) : d.files.delete(t.value);d.checked = false; } else if (['emails', 'title'].includes(t.name)) d[t.name] = t.value;else if (t.name === 'checked') d.checked = t.checked;
}
async function put(file, category) {
  if (file.size > 25e6) throw Error(`${file.name} is over 25 MB. Save a smaller copy and try again.`);
  const signed = await call('location', 'upload_url', { name: file.name, size: file.size, category }), { error } = await sb.storage.from('location-docs').uploadToSignedUrl(signed.path, signed.token, file, { contentType: file.type || 'application/octet-stream' });
  if (error) throw Error(`${file.name} didn’t upload. Please try again.`);
  await call('location', 'finish_upload', { ...signed, name: file.name, category });
}
function upload(files, category) {
  files = [files].flat();
  work(async (same) => {
    let done = 0;try { for (const f of files) { if (!same()) return;await put(f, category);done += 1; } } catch (e) { throw Error(done ? `${done} of ${files.length} saved. ${e.message}` : e.message); } finally { if (done) window.refreshLocation?.(true); }
    if (same()) ui.note = `${files.length === 1 ? files[0].name + ' is' : files.length + ' files are'} saved and private. If it isn’t counted in a minute, press “Use a file already saved”.`;
  });
}
function submit(e) {
  e.preventDefault();const f = e.target;
  if (f.dataset.form === 'skip') { const text = f.elements.note.value.trim();return work(async (same) => { await saveEvidence(ui.item, { status: 'exception', note: text });window.refreshLocation?.(true);if (same()) { ui.view = 'home';ui.note = ''; } }); }
  if (f.dataset.form === 'group') return work(async (same) => {
    const g = ui.group, emails = emailsOf(g.emails);if (!g.checked || !Bank.groupReady(g.stores)) throw Error('Check every store, then tick the box.');
    if (!emails.length || emails.some((x) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x))) throw Error('Enter a full email address, like name@bank.com.');
    await share();if (same()) { ui.view = 'gdone';window.refreshLocation?.(true); }
  });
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
window.addEventListener('fran:location', (e) => { const next = e.detail;if (many_()) { state = life = null;render();return; }if (next?.wallet?.id !== state?.wallet?.id) { ui = fresh();life = null; }state = next;render();pay(next).then((got) => { if (got && state === next) render(); }); });
window.addEventListener('fran:readiness', (e) => { if (e.detail?.location?.wallet?.id !== state?.wallet?.id) return;life = e.detail.life;state = e.detail.location || state;const s = all.stores.find((x) => x.id === state.wallet.id);if (s) Object.assign(s, { state, life });if (pending?.id === state.wallet.id) { ui.view = pending.paper ? 'item' : 'home';ui.item = pending.paper || null;pending = null;render(true); } else render(); });
window.addEventListener('fran:room-section', () => { if (mine() && ui.view === 'home') { ui.view = 'records';render(); } });
window.addEventListener('fran:open-evidence', (e) => { if (mine() && life && list().items.some((i) => i.id === e.detail?.id)) { ui.item = e.detail.id;go('item'); } });
})();
