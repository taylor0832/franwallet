/* Gusto, in one place: the words for every answer the gusto-mcp-sync function can give, whether a store needs someone,
   the one line Home and Payroll (one store or all) show, and the one door every "Connect Gusto" button opens (/gusto-connect).
   The Gusto page loads this file too. It only reads; signing in, matching and loading happen on that page. */
(function () {
'use strict';
const LATE = 144 * 36e5; // six days, the same limit as the health check
const LATER = 'Please try again in a few minutes.', KEPT = 'so nothing was saved for these months. Payroll saved earlier is unchanged.', ODD = 'Gusto sent an answer FranWallet couldn’t read, so nothing was changed. Please try again later.', OURS = 'Something went wrong on our side, and nothing was changed. Please reload the page and try again.';
const MESSAGES = {
  OWNER_ONLY: 'Only the owner of these stores can connect or change Gusto.',
  UNAUTHORIZED: 'Your FranWallet session ended. Sign in again.',
  OPEN_FRANWALLET_TO_CONNECT: 'A connected app can’t change this. Open FranWallet yourself to manage Gusto.',
  CONNECTED_APP_READ_ONLY: 'A connected app can only read. Open FranWallet yourself to manage Gusto.',
  GUSTO_SIGN_IN_EXPIRED: 'That Gusto sign-in timed out or was already used. Please start again.',
  GUSTO_SIGN_IN_INCOMPLETE: 'The Gusto sign-in didn’t finish. Nothing was changed. Please start again.',
  GUSTO_SIGN_IN_REQUIRED: 'Gusto needs you to sign in again. Your store matches are kept.',
  GUSTO_ACCESS_REFUSED: 'Gusto refused the sign-in for these stores. Please sign in to Gusto again.',
  GUSTO_NO_COMPANIES: 'That Gusto login doesn’t run payroll for any company. Use the login that does.',
  GUSTO_NOT_CONNECTED: 'Gusto isn’t connected yet.',
  GUSTO_REGISTRATION_REFUSED: 'Gusto didn’t accept FranWallet’s connection request. Nothing was changed.',
  GUSTO_REGISTRATION_CLOSED: 'Gusto isn’t accepting new connections right now. Nothing was changed.',
  GUSTO_DISCOVERY_FAILED: 'Gusto’s sign-in page couldn’t be reached. ' + LATER,
  GUSTO_DISCOVERY_INVALID: 'Gusto’s sign-in address didn’t look right, so FranWallet stopped. Nothing was changed.',
  GUSTO_COMPANY_TAKEN: 'That Gusto company is already matched to another store.',
  GUSTO_COMPANY_UNKNOWN: 'This Gusto sign-in can’t see that company. Add the Gusto login that runs its payroll.',
  GUSTO_COMPANY_MISMATCH: 'Gusto sent payroll for a different company, so nothing was saved. Check which company this store is matched to.',
  GUSTO_STORE_NOT_MATCHED: 'Match this store to a Gusto company first.',
  GUSTO_MONTHS_INVALID: 'Those months can’t be read. Please reload the page and try again.',
  GUSTO_CONNECTION_IN_USE: 'FranWallet is already reading Gusto. ' + LATER,
  GUSTO_BUSY: 'Gusto asked us to slow down. ' + LATER,
  GUSTO_UNREACHABLE: 'Gusto couldn’t be reached. ' + LATER,
  GUSTO_CALL_FAILED: 'Gusto couldn’t answer this time. ' + LATER,
  GUSTO_RESPONSE_INVALID: ODD,
  GUSTO_RESPONSE_TOO_LARGE: 'Gusto sent more than FranWallet can read at once, so nothing was changed. Please message us.',
  GUSTO_TOTALS_DO_NOT_MATCH: 'A payroll’s employee lines didn’t add up to Gusto’s own total, ' + KEPT,
  GUSTO_AMOUNT_MISSING: 'Gusto left out an amount, ' + KEPT,
  GUSTO_EMPLOYEES_INCOMPLETE: 'Gusto sent an incomplete employee list, ' + KEPT,
  GUSTO_RUN_CHANGED: 'A payroll changed in Gusto while it was being read, ' + KEPT,
  GUSTO_RUN_OUTSIDE_WINDOW: 'Gusto sent a payroll from a different month, ' + KEPT,
  GUSTO_TOO_MANY_COMPANIES: 'That Gusto login has more companies than FranWallet can read. Please message us.',
  GUSTO_TOO_MANY_EMPLOYEES: 'A payroll has more people on it than FranWallet can read. Please message us.',
  GUSTO_TOO_MANY_RUNS: 'There are more payrolls in a month than FranWallet can read. Please message us.',
  GUSTO_STORAGE_UNAVAILABLE: 'FranWallet couldn’t save or read its own records just now. ' + LATER,
  GUSTO_SYNC_FAILED: 'The last refresh stopped before it finished. It tries again on its own.',
  GUSTO_REQUEST_NOT_ALLOWED: 'FranWallet only reads finished payroll, so it stopped that request. Nothing was changed.',
  POST_REQUIRED: 'FranWallet didn’t understand that request. Please reload the page.',
  REQUEST_TOO_LARGE: 'That was too much to send at once. Please reload the page and try again.',
  UNKNOWN_ACTION: 'This page is out of date. Please reload it.',
  OFFLINE: 'FranWallet couldn’t be reached. Check your internet connection and try again.'
};
const say = (code) => MESSAGES[code] || (/^GUSTO_TOKEN_HTTP_/.test(code) ? 'Gusto couldn’t renew the sign-in this time. ' + LATER : /^GUSTO_HTTP_/.test(code) ? 'Gusto had a problem on its side. ' + LATER : OURS);

const day = (at, long) => new Date(at).toLocaleDateString('en-US', { month: long ? 'long' : 'short', day: 'numeric' });
/** A pay date is a calendar day, so it must not move with the reader's time zone. */
const payday = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const next = (at) => !at ? 'Next refresh: Tuesday or Thursday morning' : Date.parse(at) <= Date.now() ? 'Refreshing this morning' : 'Next refresh: ' + new Date(at).toLocaleDateString('en-US', { weekday: 'long' }) + ' morning, ' + day(at, true);
/** What is wrong at one store: sign_in, failed, late, setup (matched, never brought in) or null. */
const problem = (s) => !s.enabled_at && !s.last_success_at ? 'setup' : !s.connected || s.last_error === 'GUSTO_SIGN_IN_REQUIRED' ? 'sign_in' : s.last_error ? 'failed' : !s.last_success_at || Date.now() - Date.parse(s.last_success_at) > LATE ? 'late' : null;
/** An owner who disconnected on purpose still has the old matches on file. Those stores are not waiting for anyone. */
const named = (v) => (v?.status === 'not_connected' ? [] : v?.stores || []).map((s) => ({ ...s, name: s.name || v.wallets?.find((w) => w.id === s.wallet_id)?.name || 'A store' }));
const others = (v) => (v?.shared || []).filter((o) => o.status !== 'not_connected');
/** A closed store's last payrolls still come in, but it is never counted and nobody is asked to fix it. */
const live = (stores) => (stores || []).filter((s) => !s.closed);
const at = (list) => list.length === 1 ? list[0].name : list.length + ' stores';
/** The worst problem first. Fixing the sign-in comes before anything else, because nothing can be read without it. */
const worst = (stores) => { for (const kind of ['sign_in', 'failed', 'late']) { const list = stores.filter((s) => problem(s) === kind); if (list.length) return { kind, list }; } return null; };
/** Where one store stands: { s, owner } for the person's own, { s, by } for one they co-admin, or null. */
function find(v, id) {
  const own = named(v).find((s) => s.wallet_id === id); if (own) return { s: own };
  for (const o of others(v)) { const s = (o.stores || []).find((x) => x.wallet_id === id); if (s) return { s, by: o.managed_by || 'The owner' }; }
  return null;
}
function open(id) { location.assign('/gusto-connect?store=' + encodeURIComponent(id || (typeof WALLET_ID === 'undefined' ? '' : WALLET_ID) || '')); }
/** Is this store's payroll coming in from someone other than Gusto? The newest saved payroll decides. */
const elsewhere = (records) => { const last = (records || []).filter((r) => r.kind === 'payroll').map((r) => r.data || {}).sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))).at(-1); return !!last && !/gusto/i.test(last.provider || ''); };

/** Home's one line, or null when nobody is needed. */
function homeLine(v) {
  if (!v) return null;
  const own = worst(live(named(v))), other = own ? null : others(v).map((o) => ({ by: o.managed_by || 'the owner', w: worst(live(o.stores)) })).find((x) => x.w), w = own || other?.w; if (!w) return null;
  const since = w.list.map((s) => s.last_success_at).filter(Boolean).sort()[0], saved = ' Payroll already saved stays in FranWallet.', x = { id: 'gusto', rank: w.kind === 'sign_in' ? 97 : 72, read: 'From your Gusto connection', run: () => open() };
  if (w.kind === 'sign_in') return own ? { ...x, title: 'Sign in to Gusto again', why: 'New payroll has stopped at ' + at(w.list), say: 'Gusto ended FranWallet’s sign-in, so new payroll isn’t coming in. Sign in once and it picks up where it left off.' + saved, act: 'Sign in to Gusto' }
    : { ...x, title: 'Gusto needs a new sign-in', why: 'New payroll has stopped at ' + at(w.list), say: 'Ask ' + other.by + ' to sign in to Gusto again. Only that login can.' + saved, act: 'See which stores' };
  const tail = own ? '' : ' ' + other.by + ' manages this connection.';
  if (w.kind === 'failed') return { ...x, title: 'Gusto payroll didn’t refresh at ' + at(w.list), why: since ? 'Last refreshed ' + day(since) : 'Not refreshed yet', say: (w.list.length === 1 ? say(w.list[0].last_error) : 'Open the Gusto page to see what happened at each store.') + tail, act: 'See what happened' };
  return { ...x, title: 'Gusto payroll is out of date at ' + at(w.list), why: since ? 'Last refreshed ' + day(since) : 'Not refreshed yet', say: 'It normally refreshes every Tuesday and Thursday morning.' + tail, act: own ? 'Refresh it' : 'See which stores' };
}
/** All-stores Payroll's line: the worst problem with its one button, or when payroll last refreshed. Null when no store is on Gusto. */
function allLine(v) {
  const own = live(named(v)), theirs = others(v).flatMap((o) => live(o.stores).map((s) => ({ ...s, by: o.managed_by || 'the owner' }))), mine = worst(own), w = mine || worst(theirs), on = [...own, ...theirs].filter((s) => problem(s) !== 'setup');
  if (w) {
    const where = at(w.list), since = w.list.map((s) => s.last_success_at).filter(Boolean).sort()[0];
    if (w.kind === 'sign_in') return { tone: 'bad', text: (mine ? 'Gusto needs you to sign in again.' : 'Gusto needs a new sign-in from ' + w.list[0].by + '.') + ' New payroll has stopped at ' + where + '.', act: mine ? 'Sign in to Gusto' : 'See what to do' };
    if (w.kind === 'failed') return { tone: 'bad', text: 'The last Gusto refresh didn’t work at ' + where + '.' + (w.list.length === 1 ? ' ' + say(w.list[0].last_error) : ''), act: mine ? 'Fix it' : 'See what happened' };
    return { tone: 'bad', text: 'Gusto payroll is out of date at ' + where + '.' + (since ? ' Last refreshed ' + day(since) + '.' : ''), act: mine ? 'Refresh it' : 'See what happened' };
  }
  if (on.length) return { tone: 'ok', text: 'Gusto refreshed ' + day(on.map((s) => s.last_success_at).sort()[0]) + ' at ' + at(on) + '. ' + next(v.next_refresh) + '.', act: 'Gusto connection' };
  if (own.length) return { tone: 'plain', text: 'Your stores are matched to Gusto, but payroll hasn’t been brought in yet.', act: 'Finish setup' };
  return v.status === 'active' && !named(v).length ? { tone: 'plain', text: 'Gusto is connected, but no store is matched to a Gusto company yet.', act: 'Match your stores' } : null;
}
/** Payroll's line for what is on screen, one store or 'all': where the Gusto figures stand, and the way to the page.
 *  paidElsewhere: this store's payroll already comes in from someone else, so Gusto isn't something it is missing. */
function payrollLine(v, id, paidElsewhere = false) {
  if (!v) return null;
  if (id === 'all') return allLine(v);
  const f = find(v, id);
  if (!f) return paidElsewhere || !v.wallets?.some((w) => w.id === id && !w.closed && (!w.wallet_type || w.wallet_type === 'location')) ? null : v.status === 'active' ? { tone: 'plain', text: 'Gusto is connected, but this store isn’t matched to a Gusto company.', act: 'Match this store' } : { tone: 'plain', text: 'Connect Gusto and finished payroll comes in on its own, twice a week.', act: 'Connect Gusto' };
  if (f.s.closed) return { tone: 'plain', text: 'This store is closed.' + (f.s.last_success_at ? ' Gusto last refreshed ' + day(f.s.last_success_at) + '.' : ''), act: 'Gusto connection' };
  const p = problem(f.s), mine = !f.by;
  if (p === 'sign_in') return { tone: 'bad', text: mine ? 'Gusto needs you to sign in again. New payroll has stopped here.' : 'Gusto needs a new sign-in from ' + f.by + '. New payroll has stopped here.', act: mine ? 'Sign in to Gusto' : 'See what to do' };
  if (p === 'setup') return { tone: 'plain', text: 'This store is matched to Gusto, but its payroll hasn’t been brought in yet.', act: mine ? 'Finish setup' : 'Gusto connection' };
  if (p === 'failed') return { tone: 'bad', text: 'The last Gusto refresh didn’t work here. ' + say(f.s.last_error), act: mine ? 'Fix it' : 'See what happened' };
  if (p === 'late') return { tone: 'bad', text: 'Gusto payroll is out of date here.' + (f.s.last_success_at ? ' Last refreshed ' + day(f.s.last_success_at) + '.' : ''), act: mine ? 'Refresh it' : 'See what happened' };
  return { tone: 'ok', text: 'Gusto refreshed ' + day(f.s.last_success_at) + '. ' + next(v.next_refresh) + '.', act: 'Gusto connection' };
}

// ---------- inside the wallet ----------
let view = null, asked = null, here = null;
/** For the setup screens: { problem, label, note } once the answer is in, or null when this store isn't on Gusto. */
function store(id) { const f = find(view, id); if (!f) return null; const p = f.s.closed ? null : problem(f.s), l = p && payrollLine(view, id); return { problem: p, label: { sign_in: 'Needs a Gusto sign-in', failed: 'Last refresh didn’t work', late: 'Out of date', setup: 'Not brought in yet' }[p] || 'Connected', note: l ? l.text : '' }; }
function paint() {
  const id = typeof WALLET_ID === 'undefined' ? null : WALLET_ID, known = here?.wallet?.id === id;
  // Until this store's own records are in, nobody can say that payroll is missing.
  const l = id === 'all' || known || find(view, id) ? payrollLine(view, id, known && elsewhere(here.records)) : null, top = document.querySelector(id === 'all' ? '[data-pf-view=payroll]' : '#page-payroll .main-hdr'); let box = document.getElementById('fran-gusto-line');
  if (!l || !top) return box?.remove();
  if (!box) { box = document.createElement('div'); box.id = 'fran-gusto-line'; }
  if (top.nextElementSibling !== box) top.after(box);
  box.className = 'fgu ' + l.tone; const text = document.createElement('p'), go = document.createElement('button');
  text.textContent = l.text; go.type = 'button'; go.className = 'wallet-button'; go.textContent = l.act; go.dataset.gustoOpen = ''; box.replaceChildren(text, go);
}
async function readStatus() {
  const who = typeof ME === 'undefined' ? null : ME?.id || null;
  if (!who || asked === who) return paint();
  // Someone with limited access has nothing here, so nothing is asked for.
  if (typeof WALLETS === 'undefined' || !WALLETS.some((w) => !w.access_role)) return;
  asked = who; view = null;
  try { const { data, error } = await sb.functions.invoke('gusto-mcp-sync', { body: { action: 'status' } }); if (ME?.id === who && !error) view = data; } catch { /* Payroll and Home say nothing rather than guess */ }
  paint(); window.dispatchEvent(new Event('fran:gusto'));
}
function attach() {
  document.addEventListener('click', (e) => { if (e.target.closest?.('[data-gusto-open]')) open(); });
  window.addEventListener('fran:location', (e) => { here = e.detail || null; setTimeout(readStatus); });
}
window.FranGusto = { MESSAGES, say, next, day, payday, problem, named, live, worst, at, find, elsewhere, homeLine, payrollLine, paint, open, store, home: () => homeLine(view) };
if (typeof document !== 'undefined' && document.getElementById?.('view-wallet')) attach();
})();
