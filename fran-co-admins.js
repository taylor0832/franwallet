/* Co-admins: a wallet's owner names someone who can run chosen wallets with them. The server checks ownership on every
   request; this screen only shows what it answers. Nothing here sends an email. */
(() => { 'use strict';
const E = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MESSAGES = {
  OWNER_ONLY: 'Only the owner of these wallets can add or remove a co-admin.',
  ALREADY_THE_OWNER: 'That is your own sign-in. You already own these wallets.',
  READ_ONLY_ACCESS_FIRST: 'That person has read-only access to one of these wallets. Remove it under Team members first, then add them here.',
  CO_ADMIN_INVALID: 'Enter one email address and choose at least one wallet.',
  NOT_A_CO_ADMIN: 'That person is no longer a co-admin on one of these wallets. Close this and open it again.',
  CONFIRMED_EMAIL_REQUIRED: 'Confirm the email on your own sign-in first.',
};
const plural = (n, one) => n + ' ' + one + (n === 1 ? '' : 's');
/** Put the wallets this person co-admins in their list as if they were their own, so totals include them. */
function merge(wallets, mine) {
  const out = wallets.slice();
  for (const w of mine || []) {
    const i = out.findIndex((x) => x.id === w.id), row = { ...(i < 0 ? {} : out[i]), ...w, co_admin: true };
    delete row.team_role; delete row.access_role;
    if (i < 0) out.push(row); else out[i] = row;
  }
  return out;
}
/** Whose records to read: the open wallet's owner, or every owner behind the "all" view. */
function owners(wallets, active, me) {
  if (active) return [active.team_role === 'team_member' || active.co_admin ? active.member_id : me];
  if (split.length) return [chosen];
  return [...new Set([me, ...wallets.filter((w) => w.co_admin).map((w) => w.member_id)])];
}
let split = [], chosen = null;
const KEY = 'fw-client', managed = (w) => !w.access_role && !w.team_role;
/** The owners behind the wallets this person runs, when there is more than one: their own first, then each client, named for its parent company. */
function clients(wallets, me) {
  const by = new Map(); for (const w of wallets) if (managed(w)) { const id = w.co_admin ? w.member_id : me; by.set(id, [...(by.get(id) || []), w]); }
  if (by.size < 2) return [];
  return [...by].sort(([a], [b]) => (b === me) - (a === me)).map(([id, list]) => { const top = list.find((w) => w.wallet_type === 'management') || list.find((w) => w.wallet_type === 'holding') || list[0];
    return { id, name: id === me ? 'Your own wallets' : top.name, stores: list.filter((w) => !['management', 'holding'].includes(w.wallet_type)).length }; });
}
/** One client at a time: two owners' stores are never in the same list or total. The open wallet decides, then the last choice. */
function only(wallets, me, open) {
  split = clients(wallets, me); if (!split.length) return wallets;
  const at = wallets.find((w) => w.id === open && managed(w)); let saved = null; try { saved = localStorage.getItem(KEY + ':' + me); } catch { /* private window */ }
  chosen = at ? (at.co_admin ? at.member_id : me) : split.some((c) => c.id === saved) ? saved : [...split].sort((a, b) => b.stores - a.stores)[0].id;
  return wallets.filter((w) => !managed(w) || (w.co_admin ? w.member_id : me) === chosen);
}
const choices = () => split.map((c) => ({ ...c, on: c.id === chosen }));
/** Starts the page again, so nothing of the client just left stays on a screen. */
function choose(id, me, walletKey) { try { localStorage.setItem(KEY + ':' + me, id); localStorage.setItem(walletKey, 'all'); } catch { /* private window */ } location.reload(); }
const LISTS = 'landlord reports, papers to gather and outreach';
/** Who sees the office lists: 'all', 'some' or 'none' of the person's wallets. Undefined while the server doesn't say. */
const listsFor = (wallets) => { const on = wallets.filter((w) => w.lists === true).length;return wallets.every((w) => typeof w.lists !== 'boolean') ? undefined : on === wallets.length ? 'all' : on ? 'some' : 'none'; };
const switchHtml = (p) => p.lists === undefined ? '' : '<p>' + (p.lists === 'all' ? 'Sees your office lists: ' + LISTS + '.' : p.lists === 'some' ? 'Sees your office lists (' + LISTS + ') on ' + p.wallets.filter((w) => w.lists).map((w) => E(w.name)).join(', ') + ' only.' : 'Doesn’t see your office lists: ' + LISTS + '.') + '</p>';
const switchButtons = (p) => (p.lists && p.lists !== 'all' ? '<button type="button" class="btn btn-ghost" data-fca="show" data-email="' + E(p.email) + '">Show the lists</button>' : '') + (p.lists && p.lists !== 'none' ? '<button type="button" class="btn btn-ghost" data-fca="hide" data-email="' + E(p.email) + '">Hide the lists</button>' : '');
/** One entry per person, with the wallets they co-admin. */
function people(view) {
  const names = new Map(view.wallets.map((w) => [w.id, w.name])), by = new Map();
  for (const r of view.co_admins) if (names.has(r.wallet_id)) by.set(r.email, [...(by.get(r.email) || []), { id: r.wallet_id, name: names.get(r.wallet_id), lists: r.sees_office }]);
  return [...by].map(([email, wallets]) => ({ email, wallets, lists: listsFor(wallets) }));
}
const names = (list) => '<ul class="fca-names">' + list.map((w) => '<li>' + E(w.name) + '</li>').join('') + '</ul>';
function listHtml(view, note) {
  const now = people(view);
  return '<h2>Co-admins</h2><p>A co-admin can do what you can on the wallets you choose: payroll, bank and bookkeeping connections, documents and team invites. Only you can file for a company, pay or cancel, or add and remove co-admins.</p>' +
    (note ? '<p class="fca-note" role="status">' + E(note) + '</p>' : '') +
    (now.length ? now.map((p) => '<section class="fca-person"><strong>' + E(p.email) + '</strong><p>' + plural(p.wallets.length, 'wallet') + ': ' + p.wallets.map((w) => E(w.name)).join(', ') + '</p>' + switchHtml(p) + '<div class="fca-actions">' + switchButtons(p) + '<button type="button" class="btn btn-ghost" data-fca="remove" data-email="' + E(p.email) + '">Remove</button></div></section>').join('') : '<p>No co-admins yet.</p>') +
    '<form data-fca-form><h3>Add a co-admin</h3><label>Their sign-in email<input type="email" name="email" required maxlength="254" autocomplete="off"></label><fieldset><legend>Wallets</legend><label class="fca-check"><input type="checkbox" data-fca-all> All ' + view.wallets.length + '</label>' +
    view.wallets.map((w) => '<label class="fca-check"><input type="checkbox" name="wallet" value="' + E(w.id) + '"> ' + E(w.name) + '</label>').join('') + '</fieldset>' + (view.lists ? '<label class="fca-check" style="margin-bottom:16px"><input type="checkbox" name="lists"> Show them your office lists: ' + LISTS + '</label>' : '') + '<button class="btn btn-primary">Review</button></form>';
}
function confirmHtml(change) {
  const n = plural(change.wallets.length, 'wallet');
  if (change.office) return '<h2>' + (change.lists ? 'Show the office lists?' : 'Hide the office lists?') + '</h2><p><strong>' + E(change.email) + '</strong> ' + (change.lists ? 'will see ' : 'will stop seeing ') + LISTS + ' for ' + n + ':</p>' + names(change.wallets) +
    '<p>' + (change.lists ? 'They can also mark that work as sent or done.' : 'It takes effect right away. They stay a co-admin, so payroll, banks and documents stay open to them.') + '</p><div class="fca-actions"><button type="button" class="btn btn-ghost" data-fca="back">Back</button><button type="button" class="btn btn-primary" data-fca="yes">' + (change.lists ? 'Show the lists' : 'Hide the lists') + '</button></div>';
  return '<h2>' + (change.on ? 'Add this co-admin?' : 'Remove this co-admin?') + '</h2><p><strong>' + E(change.email) + '</strong> ' + (change.on ? 'will be able to see payroll and manage connections and the team on ' : 'will lose co-admin access right away to ') + n + ':</p>' + names(change.wallets) + (change.on && typeof change.lists === 'boolean' ? '<p>They ' + (change.lists ? 'will also see' : 'won’t see') + ' your office lists: ' + LISTS + '.</p>' : '') +
    '<p>' + (change.on ? 'No email is sent. Send them franwallet.com/wallet?team=1 yourself. They sign in with this exact address.' : 'If they were a team member before, they stay one.') + '</p><div class="fca-actions"><button type="button" class="btn btn-ghost" data-fca="back">Back</button><button type="button" class="btn btn-primary" data-fca="yes">' + (change.on ? 'Add to ' : 'Remove from ') + n + '</button></div>';
}
async function api(body) {
  const { data: { session } } = await sb.auth.getSession(); if (!session) throw Error('Please sign in again.');
  const r = await fetch(SUPABASE_URL + '/functions/v1/wallet-admins', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(body) });
  const answer = await r.json().catch(() => ({})); if (!r.ok) throw Error(MESSAGES[answer.error] || 'That did not work. Please try again.');
  return answer;
}
/** Whether the server has the switch. Before it does, nothing about the lists is offered. */
const seen = (v) => ({ ...v, lists: v.office_switch === true });
let dialog, view, change;
function draw(html, error) {
  dialog.innerHTML = '<button type="button" class="fca-close" data-fca="close" aria-label="Close">×</button>' + html + (error ? '<p class="fca-error" role="alert">' + E(error) + '</p>' : '');
}
function build() {
  const style = document.createElement('style');
  style.textContent = '.fca{width:min(520px,calc(100vw - 32px));box-sizing:border-box;border:0;border-radius:16px;padding:24px;margin:auto;max-height:calc(100dvh - 32px);overflow:auto;line-height:1.5}.fca p,.fca h3{margin:12px 0}.fca-close{float:right;margin:-12px -12px 0 0;border:0;background:none;font-size:24px;min-width:44px;min-height:44px;cursor:pointer}.fca label{display:block;margin:12px 0}.fca input[type=email]{display:block;width:100%;box-sizing:border-box;padding:12px;margin-top:6px}.fca fieldset{border:1px solid var(--g200);border-radius:10px;max-height:240px;overflow:auto;margin:0 0 16px;padding:4px 14px 8px}.fca .fca-check{display:flex;gap:10px;align-items:center;min-height:32px;margin:4px 0}.fca-person{border-top:1px solid var(--g200);padding:12px 0;overflow-wrap:anywhere}.fca-names{max-height:200px;overflow:auto;margin:8px 0;padding-left:22px}.fca-actions{display:flex;gap:10px;flex-wrap:wrap}.fca-error{color:#B42318}';
  document.head.append(style); dialog = document.createElement('dialog'); dialog.className = 'fca'; dialog.setAttribute('aria-label', 'Co-admins'); document.body.append(dialog);
  dialog.addEventListener('change', (e) => { const boxes = [...dialog.querySelectorAll('[name=wallet]')], all = dialog.querySelector('[data-fca-all]'); if (e.target === all) boxes.forEach((b) => { b.checked = all.checked; }); else if (e.target.name === 'wallet') all.checked = boxes.every((b) => b.checked); });
  dialog.addEventListener('submit', (e) => {
    e.preventDefault(); const ids = new Set([...dialog.querySelectorAll('[name=wallet]:checked')].map((b) => b.value));
    if (!ids.size) { let p = dialog.querySelector('.fca-error'); if (!p) { p = document.createElement('p'); p.className = 'fca-error'; p.setAttribute('role', 'alert'); dialog.append(p); } p.textContent = 'Choose at least one wallet.'; return; }
    change = { on: true, email: e.target.elements.email.value.trim().toLowerCase(), wallets: view.wallets.filter((w) => ids.has(w.id)), ...(e.target.elements.lists ? { lists: e.target.elements.lists.checked } : {}) }; draw(confirmHtml(change));
  });
  dialog.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-fca]'); if (!b) return; const what = b.dataset.fca;
    if (what === 'close') return dialog.close(); if (what === 'back') return draw(listHtml(view));
    if (what === 'remove') { change = { on: false, ...people(view).find((p) => p.email === b.dataset.email) }; return draw(confirmHtml(change)); }
    if (what === 'show' || what === 'hide') { const p = people(view).find((x) => x.email === b.dataset.email); change = { office: true, email: p.email, lists: what === 'show', wallets: p.wallets.filter((w) => w.lists !== (what === 'show')) }; return draw(confirmHtml(change)); }
    b.disabled = true;
    try { view = seen(await api({ action: change.office ? 'office' : change.on ? 'add' : 'remove', email: change.email, wallet_ids: change.wallets.map((w) => w.id), ...(change.office || change.on && typeof change.lists === 'boolean' ? { sees_office: change.lists } : {}) })); draw(listHtml(view, change.office ? change.email + (change.lists ? ' now sees' : ' no longer sees') + ' your office lists.' : change.email + (change.on ? ' is now a co-admin on ' : ' is no longer a co-admin on ') + plural(change.wallets.length, 'wallet') + '.' + (change.on ? ' No email was sent.' : ''))); }
    catch (x) { draw(confirmHtml(change), x.message); }
  });
}
async function open() {
  if (!dialog) build(); draw('<h2>Co-admins</h2><p>Loading…</p>'); if (!dialog.open) dialog.showModal();
  try { view = seen(await api({ action: 'list' })); draw(listHtml(view)); } catch (x) { draw('<h2>Co-admins</h2>', x.message); }
}
/** The wallets someone else's owner named this person on. A failure leaves the list as it was. */
async function mine() { try { return (await api({ action: 'mine' })).wallets || []; } catch { return []; } }
window.FranCoAdmins = { open, mine, merge, owners, only, choices, choose, core: { clients, people, listHtml, confirmHtml } };
})();
