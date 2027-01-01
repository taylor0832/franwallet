/* Owner page for the live Gusto connection. Same Supabase project and session as wallet.html. Public anon key only. */
const client = supabase.createClient('https://nlshvthmcnwuygaeague.supabase.co', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5sc2h2dGhtY253dXlnYWVhZ3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkxMjM4NTksImV4cCI6MjA5NDY5OTg1OX0.fOTXhlZWtl8MOtC7kJnc8JI8TEvBm2J518mDXKkPGyA');
const el = (id) => document.getElementById(id);
const status = (message) => {el('status').textContent = message;};
const MESSAGES = {
 OWNER_ONLY:'Only the owner of these stores can connect Gusto.',
 GUSTO_SIGN_IN_EXPIRED:'That Gusto sign-in timed out or was already used. Please start again.',
 GUSTO_SIGN_IN_REQUIRED:'Gusto needs you to sign in again. Your store matches are kept.',
 GUSTO_NO_COMPANIES:'That Gusto login does not administer payroll for any company.',
 GUSTO_REGISTRATION_REFUSED:'Gusto did not accept FranWallet’s connection request. Nothing was changed.',
 GUSTO_REGISTRATION_CLOSED:'Gusto is not accepting new connections right now. Nothing was changed.',
 GUSTO_COMPANY_TAKEN:'That Gusto company is already matched to another store.',
 GUSTO_CONNECTION_IN_USE:'FranWallet is already reading Gusto. Please try again in a few minutes.',
 GUSTO_BUSY:'Gusto asked us to slow down. Please try again in a few minutes.',
 GUSTO_UNREACHABLE:'Gusto could not be reached. Please try again in a few minutes.',
 GUSTO_TOTALS_DO_NOT_MATCH:'A payroll’s employee lines did not add up to Gusto’s own total, so nothing was saved for these months.',
 GUSTO_EMPLOYEES_INCOMPLETE:'Gusto sent an incomplete employee list, so nothing was saved for these months.',
 UNAUTHORIZED:'Your FranWallet session ended. Sign in again.',
};
async function api(body) {
 const {data, error} = await client.functions.invoke('gusto-mcp-sync', {body});
 if (!error) return data;
 let code = '';try {code = (await error.context.json()).error;} catch {}
 throw Object.assign(Error(MESSAGES[code] || 'Something went wrong' + (code ? ' (' + code + ')' : '') + '.'), {code});
}
/** This month and the three before it, oldest first. */
const months = () => {const now = new Date();return [3, 2, 1, 0].map(n => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - n, 1)).toISOString().slice(0, 7));};
const monthName = (m) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-US', {month:'long', timeZone:'UTC'});
const money = (n) => n.toLocaleString('en-US', {style:'currency', currency:'USD'});
let names = new Map();
const companyName = (id) => !id ? 'Not in Gusto' : names.get(id) || 'Needs its Gusto login again';
/** Choosing a company is a screen of its own: every company is a visible button, and nothing is saved here. */
function pick(row) {
 const show = (picking) => {el('picker').hidden = !picking;el('stores').hidden = picking;};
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
function render(view) {
 el('picker').hidden = true;el('connect').hidden = view.status === 'active';el('stores').hidden = view.status !== 'active';el('load').hidden = true;
 if (view.status !== 'active') return status(view.status === 'reauthorization_required' ? MESSAGES.GUSTO_SIGN_IN_REQUIRED : '');
 names = new Map(view.companies.map(c => [c.company_uuid, c.name]));
 el('list').replaceChildren(...view.wallets.map(wallet => {
  const saved = view.stores.find(s => s.wallet_id === wallet.id), suggested = view.companies.find(c => c.suggested_wallet_id === wallet.id);
  const row = document.createElement('div');row.className = 'store';row.dataset.wallet = wallet.id;row.dataset.name = wallet.name;row.dataset.saved = saved?.company_uuid || '';
  const label = document.createElement('strong'), company = document.createElement('span'), change = document.createElement('button'), note = document.createElement('small');
  label.textContent = wallet.name;change.type = 'button';change.className = 'secondary';change.textContent = 'Change';change.ariaLabel = 'Change the Gusto company for ' + wallet.name;change.onclick = () => pick(row);
  row.dataset.company = saved?.company_uuid || suggested?.company_uuid || '';company.textContent = companyName(row.dataset.company);
  note.textContent = saved && !saved.connected ? 'Needs its Gusto login again' : saved?.last_error ? MESSAGES[saved.last_error] || 'Last read failed: ' + saved.last_error : saved?.last_success_at ? 'Last read ' + new Date(saved.last_success_at).toLocaleString() : saved ? 'Matched, not read yet' : suggested ? 'Suggested match' : '';
  row.append(label, company, change, note);return row;
 }));
 status(view.sign_in_again ? 'Connected. One earlier Gusto login needs you to sign in again: choose “Add another Gusto login”.' : 'Connected to Gusto.');
}
async function refresh() {
 const {data:{user}} = await client.auth.getUser();
 el('signin').hidden = !!user;if (!user) {status(window.GUSTO_RETURN?.code ? 'Sign in to FranWallet to finish connecting Gusto.' : 'Use the email associated with FranWallet.');return;}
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
el('begin').onclick = begin;el('another').onclick = begin;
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
 const chosen = await match(), m = months(), failed = await each(chosen, 'Bringing in', async (wallet_id) => {let n = 0;for (const pair of [m.slice(0, 2), m.slice(2)]) n += (await api({action:'load', wallet_id, months:pair})).months.reduce((s, x) => s + x.saved, 0);return 'Up to date: ' + n + (n === 1 ? ' payroll' : ' payrolls') + ' saved';});
 status(failed.length ? 'Done, except: ' + failed.join(', ') + '.' : 'Done. ' + (chosen.length === 1 ? 'The store is' : 'All ' + chosen.length + ' stores are') + ' up to date, and will refresh on Tuesday and Thursday mornings.');
});
el('disconnect').onclick = guard(async () => {if (confirm('Disconnect Gusto? Payroll already saved stays in FranWallet.')) render(await api({action:'disconnect'}));});
refresh().catch(error => status(error.message));
