/* Owner page for the live When I Work connection. Same Supabase project and session as wallet.html. Public anon key only. */
const client = supabase.createClient('https://nlshvthmcnwuygaeague.supabase.co', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5sc2h2dGhtY253dXlnYWVhZ3VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkxMjM4NTksImV4cCI6MjA5NDY5OTg1OX0.fOTXhlZWtl8MOtC7kJnc8JI8TEvBm2J518mDXKkPGyA');
const el = (id) => document.getElementById(id);
const status = (message) => {el('status').textContent = message;};
const MESSAGES = {
 OWNER_ONLY:'Only the owner of these stores or a co-admin can connect When I Work.',
 WIW_ALL_STORES_REQUIRED:'One When I Work sign-in serves all of the owner’s stores, so only the owner or a co-admin on all of them can change it.',
 WIW_SIGN_IN_REQUIRED:'When I Work did not accept that sign-in. Check the email, password and developer key.',
 WIW_SIGN_IN_FAILED:'When I Work did not return a usable session. Please try again.',
 WIW_ADMIN_REQUIRED:'That When I Work login is not an account administrator for any store.',
 WIW_LOCATION_TAKEN:'That When I Work location is already matched to another store.',
 WIW_UNREACHABLE:'When I Work could not be reached. Please try again in a few minutes.',
 UNAUTHORIZED:'Your FranWallet session ended. Sign in again.',
};
let owner = '';
async function api(body) {
 if (owner && !body.wallet_id) body = {...body, wallet_id:owner};
 const {data, error} = await client.functions.invoke('wheniwork-sync', {body});
 if (!error) return data;
 let code = '';try {code = (await error.context.json()).error;} catch {}
 throw Object.assign(Error(MESSAGES[code] || 'Something went wrong' + (code ? ' (' + code + ')' : '') + '.'), {code});
}
const day = (offset) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
function render(view) {
 // A co-admin can work on more than one owner's stores, one owner at a time.
 const groups = view.groups || [];el('group').hidden = !groups.length;
 el('group-choice').replaceChildren(...groups.map(g => new Option(g.yours ? 'My own stores' : g.name + (g.stores > 1 ? ' and ' + (g.stores - 1) + ' more' : ''), g.wallet_id, false, g.current)));
 const change = view.can_connect !== false;for (const id of ['start', 'disconnect']) el(id).hidden = !change;
 el('wiw').hidden = view.status === 'active' || !change;
 el('stores').hidden = view.status !== 'active';
 if (!change && view.status !== 'active') return status(MESSAGES.WIW_ALL_STORES_REQUIRED);
 if (view.status === 'reauthorization_required') return status('When I Work needs you to sign in again. Your store matches are kept.');
 if (view.status !== 'active') return status('');
 const options = view.workplaces.flatMap(w => w.locations.map(l => ({value:w.account_id + '/' + l.location_id, label:w.company + ' · ' + l.name})));
 el('list').replaceChildren(...view.wallets.map(wallet => {
  const saved = view.stores.find(s => s.wallet_id === wallet.id), suggested = view.workplaces.find(w => w.suggestion?.wallet_id === wallet.id);
  const row = document.createElement('div');row.className = 'store';row.dataset.wallet = wallet.id;row.dataset.name = wallet.name;
  const label = document.createElement('label'), select = document.createElement('select'), note = document.createElement('small');
  label.textContent = wallet.name;select.add(new Option('Not in When I Work', ''));for (const o of options) select.add(new Option(o.label, o.value));
  select.disabled = !change;select.value = saved ? saved.account_id + '/' + saved.location_id : suggested ? suggested.account_id + '/' + suggested.suggestion.location_id : '';
  row.dataset.saved = saved ? select.value : '';
  note.textContent = saved?.last_error ? 'Last read failed: ' + saved.last_error : saved?.last_success_at ? 'Last read ' + new Date(saved.last_success_at).toLocaleString() : saved ? 'Matched, not read yet' : select.value ? 'Suggested match' : '';
  label.append(select);row.append(label, note);return row;
 }));
 status('Connected to When I Work.');
}
async function refresh() {
 const {data:{user}} = await client.auth.getUser();
 el('signin').hidden = !!user;if (!user) {status('Use the email associated with FranWallet.');return;}
 el('verify').hidden = true;render(await api({action:'status'}));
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
el('wiw').onsubmit = guard(async () => {
 const body = {action:'connect', email:el('wiw-email').value.trim(), password:el('wiw-password').value, developer_key:el('wiw-key').value.trim()};
 el('wiw-password').value = '';el('wiw-key').value = '';status('Signing in to When I Work…');render(await api(body));
});
el('start').onclick = guard(async () => {
 const rows = [...document.querySelectorAll('.store')], chosen = rows.filter(r => r.querySelector('select').value), values = chosen.map(r => r.querySelector('select').value);
 if (!chosen.length) throw Error('Match at least one store first.');
 if (new Set(values).size !== values.length) throw Error('Two stores are matched to the same When I Work location.');
 for (const row of chosen) {const value = row.querySelector('select').value;if (value !== row.dataset.saved) {const [account_id, location_id] = value.split('/');await api({action:'match', wallet_id:row.dataset.wallet, account_id, location_id});row.dataset.saved = value;}}
 const failed = [];let done = 0;
 for (const row of chosen) {
  const note = row.querySelector('small');note.textContent = 'Reading…';status('Reading store ' + (++done) + ' of ' + chosen.length + '. Keep this page open.');
  try {await api({action:'sync', wallet_id:row.dataset.wallet, start:day(-65), end:day(-30)});await api({action:'sync', wallet_id:row.dataset.wallet, start:day(-29), end:day(12)});note.textContent = 'Up to date';}
  catch (error) {failed.push(row.dataset.name);note.textContent = error.message;if (error.code === 'WIW_SIGN_IN_REQUIRED') throw error;}
 }
 status(failed.length ? 'Done, except: ' + failed.join(', ') + '.' : 'Done. All ' + chosen.length + ' stores are up to date.');
});
el('group-choice').onchange = guard(async () => {owner = el('group-choice').value;render(await api({action:'status'}));});
el('disconnect').onclick = guard(async () => {if (confirm('Disconnect When I Work? Saved schedules and hours stay in FranWallet.')) render(await api({action:'disconnect'}));});
refresh().catch(error => status(error.message));
