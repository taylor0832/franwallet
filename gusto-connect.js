/* Owner page for the live Gusto connection. Same Supabase project and session as wallet.html. Public anon key only. */
const client = supabase.createClient('https://nlshvthmcnwuygaeague.supabase.co', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5sc2h2dGhtY253dXlnYWVhZ3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkxMjM4NTksImV4cCI6MjA5NDY5OTg1OX0.fOTXhlZWtl8MOtC7kJnc8JI8TEvBm2J518mDXKkPGyA');
const el = (id) => document.getElementById(id);
const status = (message) => {el('status').textContent = message;};
const {say, next, day, payday, problem, named, live, worst, at} = FranGusto;
async function api(body) {
 const {data, error} = await client.functions.invoke('gusto-mcp-sync', {body});
 if (!error) return data;
 let code = 'OFFLINE';try {const said = await error.context.json();code = said.code || said.error || '';} catch {}
 console.warn('Gusto page:', code); // for support; the page itself only ever shows plain words
 throw Object.assign(Error(say(code)), {code});
}
/** This month and the three before it, oldest first. */
const months = () => {const now = new Date();return [3, 2, 1, 0].map(n => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - n, 1)).toISOString().slice(0, 7));};
const monthName = (m) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-US', {month:'long', timeZone:'UTC'});
const money = (n) => n.toLocaleString('en-US', {style:'currency', currency:'USD'});
/** Where the person came from: one store, or 'all'. Gusto's own site sends them back without it, so this tab remembers. */
const STORE = (() => {
 let from = window.GUSTO_RETURN?.store || '';try {if (from) sessionStorage.setItem('fran_gusto_from', from);else from = sessionStorage.getItem('fran_gusto_from') || '';} catch {}
 return /^[\w-]{1,40}$/.test(from) ? from : null;
})();
if (STORE) el('home').href = '/wallet?view=payroll&store=' + STORE;
let names = new Map();
const companyName = (id) => !id ? 'Not in Gusto' : names.get(id) || 'Needs its Gusto login again';
/** Choosing a company is a screen of its own: every company is a visible button, and nothing is saved here. */
function pick(row) {
 const show = (picking) => {el('picker').hidden = !picking;el('setup').hidden = picking;};
 el('picker-title').textContent = 'Which Gusto company pays ' + row.dataset.name + '?';status('');
 el('choices').replaceChildren(...[...new Set([...names.keys(), row.dataset.company, ''])].map(id => {
  const choice = document.createElement('button'), used = id && rows().find(r => r !== row && r.dataset.company === id);
  choice.type = 'button';choice.textContent = companyName(id);choice.ariaPressed = String(id === row.dataset.company);
  if (used) {const note = document.createElement('small');note.textContent = 'Now matched to ' + used.dataset.name;choice.append(note);}
  choice.onclick = () => {
   if (id !== row.dataset.company) {row.dataset.company = id;row.querySelector('span').textContent = companyName(id);row.querySelector('small').textContent = '';el('load').hidden = true;}
   show(false);row.querySelector('button').focus();
  };
  return choice;
 }));
 el('back').onclick = () => {show(false);row.querySelector('button').focus();};
 show(true);el('picker-title').focus();
}
const SCREENS = ['connect', 'now', 'shared', 'setup', 'picker', 'leave'];
const only = (...shown) => {for (const id of SCREENS) el(id).hidden = !shown.includes(id);};
const make = (tag, text, name) => {const n = document.createElement(tag);n.textContent = text;if (name) n.className = name;return n;};
/** One store: when it last refreshed, its newest payday, and what is wrong if anything is. */
function line(s) {
 const row = make('div', '', 'row'), wrong = s.closed ? null : problem(s);
 row.append(make('strong', s.name), make('span', s.newest_payday ? 'Newest payday ' + payday(s.newest_payday) : '', 'due'), make('small', s.last_success_at ? 'Refreshed ' + day(s.last_success_at) + ', ' + new Date(s.last_success_at).toLocaleTimeString('en-US', {hour:'numeric', minute:'2-digit'}) : 'Not refreshed yet'));
 if (wrong && wrong !== 'setup') row.append(make('p', wrong === 'sign_in' ? 'Waiting for a Gusto sign-in.' : wrong === 'failed' ? say(s.last_error) : 'No refresh for more than six days.', 'bad'));
 return row;
}
/** The stores that need someone come first. */
const inOrder = (stores) => [...stores].sort((a, b) => Number(!problem(a)) - Number(!problem(b)) || a.name.localeCompare(b.name));
/** The open stores, then any closed ones under their own heading. */
const lines = (open, shut) => [...inOrder(open).map(line), ...(shut.length ? [make('h3', 'Closed, not counted above'), ...inOrder(shut).map(line)] : [])];
const headline = (stores, w, mine) => !stores.length ? 'Every store here has closed' : w?.kind === 'sign_in' ? mine ? 'Gusto needs you to sign in again' : 'Gusto needs a new sign-in' : w?.kind === 'failed' ? at(w.list) + ' didn’t refresh' : w ? at(w.list) + (w.list.length === 1 ? ' is' : ' are') + ' out of date' : stores.length === 1 ? stores[0].name + ' is up to date' : 'All ' + stores.length + ' stores are up to date';
let current = null;
const months3 = () => {const now = new Date();return [-1, 0, 1].map(n => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + n, 1)).toISOString().slice(0, 7));};
function showNow(view) {
 const all = named(view), ready = all.filter(s => problem(s) !== 'setup'), stores = live(ready), w = worst(stores), matched = new Set(all.map(s => s.company_uuid)), spare = view.companies.filter(c => !matched.has(c.company_uuid)).map(c => c.name), waiting = live(all).filter(s => problem(s) === 'setup').map(s => s.name);
 el('now-title').textContent = headline(stores, w, true);
 el('now-note').textContent = w?.kind === 'sign_in' ? 'New payroll has stopped at ' + at(w.list) + '. Sign in once and it picks up where it left off. Payroll already saved stays.' : next(view.next_refresh) + '.';
 const act = el('now-act');act.hidden = !w;act.textContent = w?.kind === 'sign_in' ? 'Sign in to Gusto' : 'Refresh now';act.onclick = w?.kind === 'sign_in' ? begin : guard(() => refreshStores(w.list));
 el('now-list').replaceChildren(...lines(stores, ready.filter(s => s.closed)));
 el('unmatched').hidden = !spare.length && !waiting.length;
 el('unmatched-note').textContent = [spare.length ? spare.join(', ') + (spare.length === 1 ? ' isn’t' : ' aren’t') + ' matched to a store.' : '', waiting.length ? waiting.join(', ') + (waiting.length === 1 ? ' is' : ' are') + ' matched, but payroll hasn’t been brought in yet.' : ''].filter(Boolean).join(' ');
}
/** A co-admin can look. Only the login that made the connection can change it, so there is nothing to press. */
function showShared(view) {
 el('shared').replaceChildren(...view.shared.flatMap(o => {
  const by = o.managed_by || 'The owner', ready = o.stores.filter(s => problem(s) !== 'setup'), stores = live(ready), w = worst(stores);
  if (o.status === 'not_connected' || !ready.length) return [make('h2', o.status === 'not_connected' ? 'Gusto isn’t connected' : 'Gusto setup isn’t finished'), make('p', by + ' owns these stores. Ask them to open this page and ' + (o.status === 'not_connected' ? 'connect Gusto.' : 'finish matching the stores.'))];
  return [make('h2', headline(stores, w, false)), make('p', w?.kind === 'sign_in' ? 'New payroll has stopped at ' + at(w.list) + '. Ask ' + by + ' to open this page and sign in to Gusto. Payroll already saved stays.' : next(view.next_refresh) + '.'), ...lines(stores, ready.filter(s => s.closed)), make('p', by + ' manages this connection. You can see it here, and only that login can change it.', 'note')];
 }));
}
function render(view) {
 current = view;status('');
 const shared = view.shared || [], ready = named(view).some(s => problem(s) !== 'setup'), from = view.wallets.find(w => w.id === STORE);
 // Someone who already sees another login's connection is not asked to start a second one, unless they came from a store of their own.
 if (!ready && view.status !== 'active') {
  const connect = !shared.length || !!from || view.status === 'reauthorization_required';el('connect-title').textContent = shared.length && from ? 'Connect Gusto for ' + from.name : 'Connect Gusto';only(...(connect ? ['connect'] : []), ...(shared.length ? ['shared'] : []));
  if (view.status === 'reauthorization_required') status(say('GUSTO_SIGN_IN_REQUIRED'));
 } else {only(ready ? 'now' : 'setup', ...(shared.length ? ['shared'] : []));if (ready) showNow(view);}
 if (shared.length) showShared(view);
 showSetup(view);el('setup-back').hidden = !ready;
}
function showSetup(view) {
 el('load').hidden = true;names = new Map(view.companies.map(c => [c.company_uuid, c.name]));
 el('list').replaceChildren(...view.wallets.map(wallet => {
  const saved = view.stores.find(s => s.wallet_id === wallet.id), suggested = view.companies.find(c => c.suggested_wallet_id === wallet.id);
  const row = document.createElement('div');row.className = 'store';row.dataset.wallet = wallet.id;row.dataset.name = wallet.name;row.dataset.saved = saved?.company_uuid || '';
  const label = document.createElement('strong'), company = document.createElement('span'), change = document.createElement('button'), note = document.createElement('small');
  label.textContent = wallet.name;change.type = 'button';change.className = 'secondary';change.textContent = 'Change';change.ariaLabel = 'Change the Gusto company for ' + wallet.name;change.onclick = () => pick(row);
  row.dataset.company = saved?.company_uuid || suggested?.company_uuid || '';company.textContent = companyName(row.dataset.company);
  note.textContent = saved && !saved.connected ? 'Needs its Gusto login again' : saved?.last_error ? say(saved.last_error) : saved?.last_success_at ? 'Refreshed ' + day(saved.last_success_at) : saved ? 'Matched, not brought in yet' : wallet.closed ? 'Closed' : suggested ? 'Suggested match' : '';
  row.append(label, company, change, note);return row;
 }));
}
/** Read last month, this month and next for the stores that need it, one at a time, then show where they stand. */
async function refreshStores(list) {
 const failed = [];let done = 0;
 for (const s of list) {status('Refreshing ' + s.name + ', ' + (++done) + ' of ' + list.length + '. Keep this page open.');try {await api({action:'load', wallet_id:s.wallet_id, months:months3()});} catch (error) {failed.push(s.name);if (['UNAUTHORIZED', 'GUSTO_SIGN_IN_REQUIRED'].includes(error.code)) break;}}
 render(await api({action:'status'}));status(failed.length ? 'Still not refreshed: ' + failed.join(', ') + '.' : 'Done. ' + at(list) + (list.length === 1 ? ' is' : ' are') + ' up to date.');
}
async function refresh() {
 const {data:{user}} = await client.auth.getUser();
 el('signin').hidden = !!user;if (!user) {only();status(window.GUSTO_RETURN?.code ? 'Sign in to FranWallet to finish connecting Gusto.' : 'Use the email associated with FranWallet.');return;}
 el('verify').hidden = true;const back = window.GUSTO_RETURN;window.GUSTO_RETURN = null;
 if (back?.code && back.state) {
  status('Finishing the Gusto connection…');
  try {return render(await api({action:'finish', code:back.code, state:back.state}));} catch (error) {render(await api({action:'status'}));throw error;}
 }
 render(await api({action:'status'}));
 if (back?.error) status('Gusto was not connected. Nothing was changed.');
}
const guard = (fn) => async (event) => {
 event.preventDefault();const buttons = [...document.querySelectorAll('button')];buttons.forEach(b => {b.disabled = true;});
 try {await fn(event);} catch (error) {status(error.message);} finally {buttons.forEach(b => {b.disabled = false;});}
};
el('signin').onsubmit = guard(async (event) => {
 const email = el('email').value.trim(), password = el('password').value;
 if (event.submitter?.value !== 'code' && password) {const {error} = await client.auth.signInWithPassword({email, password});el('password').value = '';if (error) throw error;return refresh();}
 const {error} = await client.auth.signInWithOtp({email, options:{shouldCreateUser:false}});if (error) throw error;
 el('verify').hidden = false;status('Check your email for the code.');
});
el('verify').onsubmit = guard(async () => {
 const {error} = await client.auth.verifyOtp({email:el('email').value.trim(), token:el('code').value.trim(), type:'email'});if (error) throw error;return refresh();
});
const begin = guard(async () => {status('Opening Gusto…');location.assign((await api({action:'begin'})).url);});
el('begin').onclick = begin;el('another').onclick = begin;el('other-login').onclick = begin;
const openSetup = () => {status('');only('setup');};
el('match-now').onclick = openSetup;el('change').onclick = openSetup;el('setup-back').onclick = () => render(current);
const rows = () => [...document.querySelectorAll('.store')];
/** Save changed matches. Stores set to “Not in Gusto” stop updating; payroll already saved stays. */
async function match() {
 const chosen = rows().filter(r => r.dataset.company), values = chosen.map(r => r.dataset.company);
 if (new Set(values).size !== values.length) throw Error('Two stores are matched to the same Gusto company.');
 const changed = rows().filter(r => r.dataset.company !== r.dataset.saved);
 for (const row of changed) if (row.dataset.saved) {await api({action:'unmatch', wallet_id:row.dataset.wallet});row.dataset.saved = '';}
 for (const row of changed) {const value = row.dataset.company;if (value) {await api({action:'match', wallet_id:row.dataset.wallet, company_uuid:value});row.dataset.saved = value;}}
 if (!chosen.length) throw Error('Match at least one store first.');
 return chosen;
}
async function each(chosen, verb, work) {
 const failed = [];let done = 0;
 for (const row of chosen) {
  const note = row.querySelector('small');note.textContent = 'Reading…';status(verb + ' store ' + (++done) + ' of ' + chosen.length + '. Keep this page open.');
  try {note.textContent = await work(row.dataset.wallet);}
  catch (error) {failed.push(row.dataset.name);note.textContent = error.message;if (['UNAUTHORIZED', 'GUSTO_SIGN_IN_REQUIRED'].includes(error.code) && chosen.length === 1) throw error;}
 }
 return failed;
}
const compared = (list) => {
 const runs = list.reduce((n, m) => n + m.runs, 0), off = list.filter(m => m.status === 'differs'), same = list.filter(m => m.status === 'matches');
 return runs + (runs === 1 ? ' payroll' : ' payrolls') + ' since ' + monthName(list[0].month) + ' 1. ' + (off.length ? 'Different from what FranWallet has saved: ' + off.map(m => monthName(m.month) + ' is ' + money(m.gusto_gross) + ' in Gusto and ' + money(m.saved_gross) + ' here').join('; ') + '.' : same.length ? 'Gross pay matches what FranWallet has saved for ' + same.map(m => monthName(m.month)).join(', ') + '.' : 'No saved payroll to compare with.');
};
el('check').onclick = guard(async () => {
 const chosen = await match(), failed = await each(chosen, 'Checking', async (wallet_id) => compared((await api({action:'check', wallet_id, months:months()})).months));
 el('load').hidden = failed.length === chosen.length;
 status(failed.length ? 'Could not check: ' + failed.join(', ') + '. No payroll has been saved.' : 'Checked. No payroll has been saved yet. If the companies look right, bring payroll in.');
});
el('load').onclick = guard(async () => {
 let n = 0;const chosen = await match(), m = months(), failed = await each(chosen, 'Bringing in', async (wallet_id) => {let here = 0;for (const pair of [m.slice(0, 2), m.slice(2)]) here += (await api({action:'load', wallet_id, months:pair})).months.reduce((s, x) => s + x.saved, 0);n += here;return 'Up to date: ' + here + (here === 1 ? ' payroll' : ' payrolls') + ' saved';});
 if (failed.length < chosen.length) render(await api({action:'status'}));
 status(failed.length ? 'Done, except: ' + failed.join(', ') + '.' : 'Done. ' + n + (n === 1 ? ' payroll' : ' payrolls') + ' saved.');
});
el('disconnect').onclick = () => {
 const n = live(named(current)).length || named(current).length;el('leave-what').textContent = 'New payroll stops coming in for ' + (n === 1 ? 'your store' : 'your ' + n + ' stores') + '. Payroll already saved stays in FranWallet.';status('');only('leave');el('leave-title').focus();
};
el('keep').onclick = () => {render(current);el('disconnect').focus();};
el('leave-yes').onclick = guard(async () => {const left = await api({action:'disconnect'});render({...left, stores:[]});status('Gusto is disconnected. Payroll already saved stays in FranWallet.');});
refresh().catch(error => status(error.message));
