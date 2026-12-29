/* Today: one person's own brief, tasks and messages, from their own Gmail, Slack and Granola.
   Data: the `my-desk` edge function. The tab appears only for people it is switched on for.
   Demo: wallet.html?today=demo shows made-up people and messages, never calls the network and sends nothing. */
(() => {
'use strict';
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NAME = { google: 'Gmail', slack: 'Slack', granola: 'Granola' }, KIND = { google: 'email', slack: 'Slack message' };
const ERRORS = {
  UNAUTHORIZED: 'Your FranWallet session ended. Sign in again.', NOTHING_CONNECTED: 'Connect Gmail, Slack or Granola first.', BRIEF_JUST_MADE: 'Your brief was refreshed a moment ago.', BRIEF_LIMIT_REACHED: 'That’s all the refreshes for today. Your list still works, and tomorrow’s brief will be fresh.',
  BRIEF_UNAVAILABLE: 'The brief could not be written just now. Your list is unchanged. Try again in a few minutes.', CLAUDE_NOT_SET_UP: 'The brief isn’t set up yet. Your list still works.', SERVICE_NOT_SET_UP: 'That connection isn’t set up in FranWallet yet.',
  MESSAGE_RECIPIENT_INVALID: 'Check who this goes to. Use one email address, or pick someone from Slack.', MESSAGE_EMPTY: 'Write the message first.', MESSAGE_SUBJECT_MISSING: 'Add a subject.', MESSAGE_TOO_LONG: 'That message is too long to send from here.',
  MESSAGE_CHANGED: 'This message changed since you read it. Nothing was sent. Read it again, then send.', MESSAGE_ALREADY_HANDLED: 'This message was already handled. Nothing was sent again.', SENDING_NOT_OPEN_YET: 'Nothing was sent. During the trial you can message only yourself.',
  ACCOUNT_IS_READ_ONLY: 'Nothing was sent. FranWallet can only read this account.', NOT_CONNECTED: 'Connect that account first.', SIGN_IN_REQUIRED: 'That account needs you to sign in again.', SIGN_IN_EXPIRED: 'That sign-in timed out or was already used. Please start again.',
  SERVICE_UNREACHABLE: 'That service could not be reached. Try again in a few minutes.', SERVICE_BUSY: 'That service asked us to slow down. Try again in a few minutes.', NOTHING_ALLOWED: 'Nothing was allowed on that screen, so the account wasn’t connected.',
};
const wording = (code) => ERRORS[code] || 'Something went wrong. Try again in a moment.';
const dayText = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const due = (d, today) => !d ? '' : d < today ? 'Overdue' : d === today ? 'Due today' : d === addDays(today, 1) ? 'Tomorrow' : new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const live = (v, p) => v.connections.find((c) => c.provider === p && c.status === 'active');

// ---------- page ----------
const btn = (act, label, cls = '', data = '') => `<button type="button" class="fdk-btn ${cls}" data-act="${act}" ${data}>${label}</button>`;
/** One task is open at a time; the others are a single line each, so the list never reads as a wall of buttons. */
function taskHtml(t, v, ui, now) {
  const tag = due(t.due_on, v.day), open = t.id === now, name = `${E(t.title)}${tag ? ` <i class="${tag === 'Overdue' ? 'fdk-late' : ''}">${E(tag)}</i>` : ''}`;
  if (!open && !ui.evening) return `<li data-task="${E(t.id)}"><button type="button" class="fdk-row" data-act="open"><h3>${name}</h3></button></li>`;
  const from = t.source_label ? (NAME[t.source] ? NAME[t.source] + ' · ' : '') + (t.source_url ? `<a href="${E(t.source_url)}" target="_blank" rel="noopener noreferrer">${E(t.source_label)}</a>` : E(t.source_label)) : 'Added by hand';
  const reply = t.reply && !ui.evening, writing = ui.compose?.task_id === t.id;
  return `<li data-task="${E(t.id)}"><h3>${name}</h3>${ui.evening ? '' : `<p>${from}</p>${t.quote ? `<blockquote>${E(t.quote)}</blockquote>` : ''}`}
    ${writing ? composeHtml(ui, v) : `<div class="fdk-acts">${reply ? btn('reply', 'Reply', 'fdk-main') : ''}${btn('done', 'Done', reply || ui.evening ? '' : 'fdk-main')}${btn('tomorrow', 'Tomorrow', 'fdk-quiet')}${btn('drop', 'Drop', 'fdk-quiet')}</div>`}</li>`;
}
/** Everything that will be sent is on screen, with who it comes from on the button. */
function composeHtml(ui, v) {
  const c = ui.compose, from = live(v, c.provider), open = [...String(c.body || '').matchAll(/\[[^\]\n]{1,80}\]/g)].length;
  const who = c.provider === 'google' ? `<label>To<input name="to" type="email" required value="${E(c.to)}" autocomplete="off"></label>` : c.to ? `<p class="fdk-to">To <b>${E(c.label)}</b> on Slack ${c.task_id ? '' : btn('unpick', 'Change', 'fdk-quiet')}</p>` : `<label>To<input name="find" placeholder="Name or #channel" autocomplete="off" value="${E(c.find)}"></label><div class="fdk-found">${(c.found || []).map((p) => btn('pick', E(p.label), '', `data-id="${E(p.id)}" data-label="${E(p.label)}"`)).join('')}</div>`;
  const both = !c.task_id && live(v, 'google') && live(v, 'slack') ? `<div class="fdk-seg" role="group" aria-label="Send with">${['google', 'slack'].map((p) => `<button type="button" data-act="service" data-id="${p}" aria-pressed="${c.provider === p}">${NAME[p]}</button>`).join('')}</div>` : '';
  if (!from) return `<div class="fdk-compose"><p>Connect ${NAME[c.provider]} to send this from here.</p>${btn('connect', 'Connect ' + NAME[c.provider], 'fdk-main', `data-id="${c.provider}"`)}${btn('cancel', 'Cancel', 'fdk-quiet')}</div>`;
  if (!from.can_send) return `<div class="fdk-compose"><p>FranWallet can only read ${E(from.account)}, so it can’t send this.</p>${btn('cancel', 'Close', 'fdk-quiet')}</div>`;
  return `<form class="fdk-compose" data-form="send">${both}${who}${c.provider === 'google' ? `<label>Subject<input name="subject" required maxlength="200" value="${E(c.subject)}"></label>` : ''}<label>Message<textarea name="body" rows="6" required maxlength="8000">${E(c.body)}</textarea></label>${open ? '<p class="fdk-note">Fill in the parts in [brackets] before you send.</p>' : ''}<p class="fdk-problem" role="alert">${E(c.problem)}</p><div class="fdk-acts"><button class="fdk-btn fdk-main" type="submit">Send ${KIND[c.provider]} from ${E(from.account)}</button>${btn('cancel', 'Cancel', 'fdk-quiet')}</div></form>`;
}
function waitingHtml(v) {
  const list = v.messages.filter((m) => m.status === 'draft' && m.by_app || m.status === 'unknown' || m.status === 'failed');if (!list.length) return '';
  return `<section class="fdk-card"><h2>Waiting for your OK</h2><ul>${list.map((m) => `<li data-message="${E(m.id)}"><p>${m.status === 'unknown' ? 'This may have been sent. Check your sent messages before writing again.' : m.status === 'failed' ? 'This was not sent.' : 'Prepared in a connected app. Not sent yet.'}</p><h3>To ${E(m.label)}${m.label !== m.to && m.provider === 'google' ? ` (${E(m.to)})` : ''}</h3>${m.subject ? `<p><b>${E(m.subject)}</b></p>` : ''}<p class="fdk-body">${E(m.body)}</p><div class="fdk-acts">${m.status === 'draft' ? btn('approve', 'Send ' + KIND[m.provider], 'fdk-main') : ''}${btn('discard', m.status === 'draft' ? 'Don’t send' : 'Clear', 'fdk-quiet')}</div></li>`).join('')}</ul></section>`;
}
function accountsHtml(v, ui) {
  const row = (c) => `<li><div><b>${NAME[c.provider]}</b><p>${c.status === 'active' ? E(c.account) + (c.provider === 'granola' || !c.can_send ? ' · read only' : ' · reads, and sends when you press send') : c.status === 'reauthorization_required' ? 'Needs you to sign in again' : { google: 'Your inbox, and sending from your address', slack: 'Messages to you, and sending as you', granola: 'Next steps from your meeting notes' }[c.provider]}</p></div>${c.status === 'active' ? btn('disconnect', 'Disconnect', 'fdk-quiet', `data-id="${c.provider}"`) : btn('connect', c.status === 'reauthorization_required' ? 'Sign in again' : 'Connect', 'fdk-main', `data-id="${c.provider}"`)}</li>`;
  const shown = v.connections.filter((c) => c.available !== false || c.status !== 'not_connected'), list = shown.length ? `<ul class="fdk-accounts">${shown.map(row).join('')}</ul>` : '';
  const apps = v.prefs.apps_access;
  return `<details class="fdk-more" data-open="accounts" ${ui.open.accounts ? 'open' : ''}><summary>Accounts and settings</summary>${list}
    ${v.brief_here === false || !v.connections.some((c) => c.status === 'active') ? '' : `<label class="fdk-check"><input type="checkbox" data-act="morning" ${v.prefs.morning_brief ? 'checked' : ''}> Have my brief ready each morning</label>`}
    <label>In Claude and other connected apps<select data-act="apps">${[['off', 'Keep Today private'], ['read', 'Let them read my list and brief'], ['send', 'Let them write my brief, add tasks and prepare messages']].map(([k, l]) => `<option value="${k}" ${apps === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    ${apps === 'send' ? `<p>An app can send only to people on this list. Anything else waits here for your OK.</p><ul class="fdk-accounts">${v.people.map((p) => `<li><div><b>${E(p.label)}</b><p>${NAME[p.provider]}${p.label !== p.recipient && p.provider === 'google' ? ' · ' + E(p.recipient) : ''}</p></div>${btn('unperson', 'Remove', 'fdk-quiet', `data-id="${E(p.recipient)}" data-provider="${p.provider}"`)}</li>`).join('') || '<li><p>Nobody yet.</p></li>'}</ul><form data-form="person" class="fdk-add"><input name="to" type="email" required aria-label="Email address to allow" placeholder="Email address to allow"><button class="fdk-btn">Allow</button></form>` : ''}</details>`;
}
/** Before the first brief: one next step. The person's own Claude does the reading, on their own plan, so nothing else has to be set up. */
const SAY_THIS = 'Make my FranWallet brief for today.';
function startHtml(v) {
  const on = v.prefs.apps_access === 'send', here = v.connections.some((c) => c.available !== false) && v.brief_here !== false;
  return `<section class="fdk-card"><h2>${on ? 'Now ask Claude' : 'Get your first brief'}</h2>${on ? `<p>Open Claude, where FranWallet and your email, Slack or meeting notes are connected, and say:</p><blockquote>${SAY_THIS}</blockquote><div class="fdk-acts">${btn('copy_ask', 'Copy', 'fdk-main')}${btn('look', 'I’ve done that', 'fdk-quiet')}</div>` : `<p>Your own Claude can read your email, Slack and meeting notes and put what matters here. It runs on your Claude plan, and only you see the result.</p><p>This also lets apps connected to your FranWallet add tasks and prepare messages. You can turn it off under Accounts and settings.</p><div class="fdk-acts">${btn('own_claude', 'Use my Claude', 'fdk-main')}</div>`}${here ? '<p>Or connect your accounts to FranWallet under Accounts and settings, below.</p>' : ''}</section>`;
}
function html(v, ui) {
  const failed = (v.brief?.sources || []).filter((s) => s.error).map((s) => NAME[s.provider]), some = v.connections.some((c) => c.status === 'active'), lapsed = v.connections.filter((c) => c.status === 'reauthorization_required');
  const open = [...v.first, ...v.more], all = [...open, ...v.later], now = all.some((t) => t.id === ui.at) ? ui.at : v.first[0]?.id, list = (ts) => `<ul>${ts.map((t) => taskHtml(t, v, ui, now)).join('')}</ul>`;
  const add = `<form data-form="task" class="fdk-add"><input name="title" required maxlength="200" aria-label="Add a task" placeholder="Add a task"><input name="due_on" type="date" aria-label="Due date, if any"><button class="fdk-btn">Add</button></form>`;
  const start = `<section class="fdk-card"><h2>${v.first.length ? 'First' : 'Your list is clear'}</h2>${v.first.length ? list(v.first) : '<p>Nothing is waiting on you.</p>'}${add}</section>
    ${v.more.length ? `<details class="fdk-more" data-open="more" ${ui.open.more ? 'open' : ''}><summary>${v.more.length} more when you’re ready</summary><div class="fdk-card">${list(v.more)}</div></details>` : ''}
    ${v.later.length ? `<details class="fdk-more" data-open="later" ${ui.open.later ? 'open' : ''}><summary>${v.later.length} set for later</summary><div class="fdk-card">${list(v.later)}</div></details>` : ''}`;
  const sent = v.messages.filter((m) => m.status === 'sent' && m.sent_at && new Date(m.sent_at).toDateString() === new Date().toDateString()).length;
  const wrap = `<section class="fdk-card"><h2>Finished today</h2>${v.done_today.length ? `<ul class="fdk-done">${v.done_today.map((t) => `<li data-task="${E(t.id)}">${E(t.title)} ${btn('reopen', 'Undo', 'fdk-quiet')}</li>`).join('')}</ul>` : '<p>Nothing checked off yet.</p>'}${sent ? `<p>${sent} message${sent > 1 ? 's' : ''} sent.</p>` : ''}</section>
    <section class="fdk-card"><h2>${open.length ? 'Still open' : 'Nothing left open'}</h2>${open.length ? list(open) + `<div class="fdk-acts">${btn('all_tomorrow', 'Move all to tomorrow', 'fdk-main')}</div>` : '<p>You’re done for today.</p>'}</section>`;
  return `<div class="fdk ph-no-capture"><header><p>${E(dayText(v.day))}${ui.demo ? ' · Made-up example. Nothing here is sent.' : ''}</p><h1 tabindex="-1">${E(ui.evening ? 'Close out the day' : v.brief?.headline || (some ? 'Ready when you are' : 'Start your day here'))}</h1>
    <div class="fdk-bar"><div class="fdk-seg" role="group" aria-label="View"><button type="button" data-act="start" aria-pressed="${!ui.evening}">Start the day</button><button type="button" data-act="evening" aria-pressed="${!!ui.evening}">Wrap up</button></div>${some && v.brief_here !== false && !ui.evening ? btn('brief', ui.busy ? 'Reading your messages…' : v.brief ? 'Refresh' : 'Get my brief', v.brief ? 'fdk-quiet' : 'fdk-main', ui.busy ? 'disabled' : '') : ''}${live(v, 'google') || live(v, 'slack') ? btn('write', 'New message', 'fdk-quiet') : ''}</div></header>
    <p class="fdk-say" role="status">${E(ui.say)}</p>${failed.length && !ui.evening ? `<p class="fdk-note">${E(failed.join(' and '))} couldn’t be read, so this brief may be missing something.</p>` : ''}${lapsed.map((c) => `<p class="fdk-note">${NAME[c.provider]} needs you to sign in again. ${btn('connect', 'Sign in', '', `data-id="${c.provider}"`)}</p>`).join('')}
    ${ui.compose && !ui.compose.task_id ? `<section class="fdk-card"><h2>New message</h2>${composeHtml(ui, v)}</section>` : ''}${waitingHtml(v)}${ui.evening ? wrap : (some || lapsed.length || v.brief ? '' : startHtml(v)) + start}${accountsHtml(v, ui)}</div>`;
}

// ---------- made-up example ----------
function demo() {
  const day = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), t = (id, title, x) => ({ id, title, due_on: null, kind: 'do', status: 'open', source: 'manual', source_label: null, source_url: null, quote: null, reply: null, ...x });
  let tasks = [t('1', 'Send Dana the December sales report', { due_on: day, kind: 'reply', source: 'google', source_label: 'Dana Reed · December sales report', quote: 'Could you send the December sales report by the end of today?', reply: { provider: 'google', to: 'dana@example.com', label: 'Dana Reed', subject: 'Re: December sales report', text: 'Hi Dana,\n\nHere are the December sales for [store]: [amount].\n\nThanks' } }),
    t('2', 'Approve Friday’s schedule for Northside', { kind: 'decide', source: 'slack', source_label: 'Ben · Direct message', quote: 'can you approve the Friday schedule? two people asked to swap', reply: { provider: 'slack', to: 'U0000BEN1', label: 'Ben', text: 'Approved, go ahead with the swap.' } }),
    t('3', 'Call the insurance broker about the renewal', { source: 'granola', source_label: 'Weekly operations meeting', quote: 'Call the insurance broker before the renewal date' }),
    t('4', 'Pick a repair quote for the walk-in cooler', { kind: 'decide', source: 'google', source_label: 'Cold Air Service · Two quotes', quote: 'Let us know which of the two quotes you prefer' }), t('5', 'Order holiday boxes'), t('6', 'Review January labor plan', { due_on: addDays(day, 3), source: 'granola', source_label: 'Labor planning', quote: 'Review the January plan together' })];
  const done = [], messages = [];let prefs = { timezone: 'America/Denver', morning_brief: true, apps_access: 'off' }, people = [];
  const connections = [['google', 'you@example.com', true], ['slack', 'Sample Team', true], ['granola', 'you@example.com', false]].map(([provider, account, can_send]) => ({ provider, account, can_send, can_read: true, status: 'active' }));
  return async (b) => {
    const x = tasks.find((y) => y.id === b.task_id) || done.find((y) => y.id === b.task_id);
    if (b.action === 'update_task') { if (b.due_on) x.due_on = b.due_on;if (b.status) { x.status = b.status;tasks = tasks.filter((y) => y !== x);if (done.includes(x)) done.splice(done.indexOf(x), 1);if (b.status === 'done') done.unshift(x);if (b.status === 'open') tasks.unshift(x); } }
    if (b.action === 'add_task') tasks.push(t(String(Math.random()), b.title, { due_on: b.due_on || null }));
    if (b.action === 'save_prefs') prefs = { ...prefs, ...b };if (b.action === 'add_person') people.push({ provider: b.provider, recipient: b.to, label: b.to });if (b.action === 'remove_person') people = people.filter((p) => p.recipient !== b.to);
    if (b.action === 'find_people') return { people: [{ id: 'U0000BEN1', label: 'Ben' }, { id: 'C0000OPS1', label: '#operations' }].filter((p) => p.label.toLowerCase().includes(b.query.toLowerCase())) };
    if (b.action === 'prepare_message') { const m = { id: String(messages.length), provider: b.provider, to: b.to, label: b.label || b.to, subject: b.subject, body: b.body, fingerprint: 'x', status: 'draft', task_id: b.task_id };messages.unshift(m);return { message: m }; }
    if (b.action === 'send_message') { const m = messages.find((y) => y.id === b.message_id);m.status = 'sent';m.sent_at = new Date().toISOString();const y = tasks.find((z) => z.id === m.task_id);if (y) { tasks = tasks.filter((z) => z !== y);done.unshift(y); } }
    const rank = (y) => y.due_on && y.due_on <= day ? 0 : y.kind === 'do' ? 2 : 1, now = tasks.filter((y) => !y.due_on || y.due_on <= day).sort((p, q) => rank(p) - rank(q));
    const view = { day, brief: { headline: 'Dana needs the December sales report today.', sources: [] }, first: now.slice(0, 3), more: now.slice(3), later: tasks.filter((y) => y.due_on > day), done_today: [...done], messages, connections, prefs, people, sending: 'on' };
    return b.action === 'send_message' ? { status: 'sent', today: view } : view;
  };
}

// ---------- behaviour ----------
async function network(body) {
  const { data: { session } } = await sb.auth.getSession();if (!session) throw Object.assign(Error(), { code: 'UNAUTHORIZED' });
  const r = await fetch(SUPABASE_URL + '/functions/v1/my-desk', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw Object.assign(Error(), { code: j.error });return j; // no code: we don't know what happened
}
function mount(host, { api = network, isDemo = false, go = (u) => location.assign(u), first = null } = {}) {
  let v = first, find = 0;const ui = { open: {}, evening: false, compose: null, say: '', demo: isDemo, at: null, busy: false };
  const paint = () => { host.innerHTML = html(v, ui); }, keep = () => { const f = host.querySelector('[data-form=send]');if (f && ui.compose) for (const k of ['to', 'subject', 'body', 'find']) if (f.elements[k]) ui.compose[k] = f.elements[k].value; };
  const run = async (body, say = '') => { try { v = await api(body);ui.say = say;paint();return true; } catch (e) { keep();ui.say = wording(e.code);paint();return false; } };
  const task = (e) => { const id = e.closest('[data-task]')?.dataset.task;return [...v.first, ...v.more, ...v.later, ...v.done_today].find((t) => t.id === id); };
  const outcome = (r) => { ui.say = r.status === 'sent' ? 'Sent.' : r.status === 'unknown' ? 'We can’t tell if that was sent. Check your sent messages before trying again.' : 'That was not sent. ' + wording(r.error);v = r.today;paint(); };
  const acts = {
    start: () => { ui.evening = false;ui.say = '';paint(); }, evening: () => { ui.evening = true;ui.compose = null;ui.say = '';paint(); },
    brief: async () => { ui.busy = true;ui.say = '';paint();ui.busy = false;const ok = await run({ action: 'brief' });if (ok) host.querySelector('h1').focus(); },
    open: (b) => { ui.at = task(b).id;ui.compose = null;ui.say = '';paint();host.querySelector(`[data-task="${CSS.escape(ui.at)}"] .fdk-acts button`)?.focus(); },
    done: (b) => run({ action: 'update_task', task_id: task(b).id, status: 'done' }, 'Done. You can undo it under Wrap up.'), drop: (b) => run({ action: 'update_task', task_id: task(b).id, status: 'dismissed' }, 'Dropped. It won’t come back.'),
    tomorrow: (b) => run({ action: 'update_task', task_id: task(b).id, due_on: addDays(v.day, 1) }, 'Moved to tomorrow.'), reopen: (b) => run({ action: 'update_task', task_id: task(b).id, status: 'open' }),
    all_tomorrow: async () => { for (const t of [...v.first, ...v.more]) if (!await run({ action: 'update_task', task_id: t.id, due_on: addDays(v.day, 1) })) return;ui.say = 'Everything still open is set for tomorrow.';paint(); },
    reply: (b) => { const t = task(b);ui.at = t.id;ui.compose = { task_id: t.id, provider: t.reply.provider, to: t.reply.to, label: t.reply.label, subject: t.reply.subject, body: t.reply.text };ui.say = '';paint();host.querySelector('textarea')?.focus(); },
    write: () => { ui.compose = { provider: live(v, 'google') ? 'google' : 'slack', to: '', subject: '', body: '' };ui.say = '';paint();host.querySelector('.fdk-compose input')?.focus(); },
    service: (b) => { keep();ui.compose = { ...ui.compose, provider: b.dataset.id, to: '', label: '', found: [], find: '' };paint(); }, cancel: () => { ui.compose = null;paint(); },
    pick: (b) => { keep();ui.compose.to = b.dataset.id;ui.compose.label = b.dataset.label;paint(); }, unpick: () => { keep();ui.compose.to = '';paint(); },
    own_claude: () => run({ action: 'save_prefs', apps_access: 'send', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }), look: () => run({ action: 'view' }),
    copy_ask: async () => { try { await navigator.clipboard.writeText(SAY_THIS);ui.say = 'Copied. Paste it into Claude.'; } catch { ui.say = 'Select the text and copy it.'; }paint(); },
    connect: async (b) => { try { go((await api({ action: 'begin', provider: b.dataset.id })).url); } catch (e) { ui.say = wording(e.code);paint(); } }, disconnect: (b) => run({ action: 'disconnect', provider: b.dataset.id }, NAME[b.dataset.id] + ' is disconnected. Your list stays.'),
    approve: async (b) => { const m = v.messages.find((x) => x.id === b.closest('[data-message]').dataset.message);b.disabled = true;try { outcome(await api({ action: 'send_message', message_id: m.id, fingerprint: m.fingerprint })); } catch (e) { await run({ action: 'view' });ui.say = wording(e.code);paint(); } },
    discard: (b) => run({ action: 'discard_message', message_id: b.closest('[data-message]').dataset.message }), unperson: (b) => run({ action: 'remove_person', provider: b.dataset.provider, to: b.dataset.id }),
  };
  host.onclick = (e) => { const b = e.target.closest('button[data-act]');if (b && !b.disabled) return acts[b.dataset.act]?.(b); };
  host.onchange = (e) => { const a = e.target.dataset.act;if (a === 'morning') return run({ action: 'save_prefs', morning_brief: e.target.checked, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }, 'Saved.');if (a === 'apps') return run({ action: 'save_prefs', apps_access: e.target.value }, 'Saved.'); };
  host.addEventListener('toggle', (e) => { if (e.target.dataset?.open) ui.open[e.target.dataset.open] = e.target.open; }, true);
  host.oninput = async (e) => {
    if (e.target.name !== 'find') return;const mine = ++find, query = e.target.value;if (query.length < 2) return;await new Promise((r) => setTimeout(r, 300));if (mine !== find) return;
    try { const { people } = await api({ action: 'find_people', query });if (mine !== find || !ui.compose) return;keep();ui.compose.found = people;paint();const i = host.querySelector('[name=find]');i?.focus();i?.setSelectionRange(i.value.length, i.value.length); } catch (x) { ui.say = wording(x.code);keep();paint(); }
  };
  host.onsubmit = async (e) => {
    e.preventDefault();const f = e.target, d = Object.fromEntries(new FormData(f));
    if (f.dataset.form === 'task') return run({ action: 'add_task', title: d.title, due_on: d.due_on || null }, 'Added.');
    if (f.dataset.form === 'person') return run({ action: 'add_person', provider: 'google', to: d.to });
    keep();const c = ui.compose;if (c.sending) return;
    if (/\[[^\]\n]{1,80}\]/.test(c.body)) { c.problem = 'Fill in the parts in [brackets] first.';return paint(); }
    c.sending = true;f.querySelector('[type=submit]').disabled = true;
    try { const { message: m } = await api({ action: 'prepare_message', provider: c.provider, to: c.to, label: c.label || c.to, subject: c.subject, body: c.body, task_id: c.task_id }), r = await api({ action: 'send_message', message_id: m.id, fingerprint: m.fingerprint });ui.compose = null;outcome(r); }
    // If the answer itself was lost, the message may have gone out: show what the server knows instead of offering to send again.
    catch (x) { c.sending = false;if (x.code) { c.problem = wording(x.code);paint(); } else { ui.compose = null;await run({ action: 'view' });ui.say = 'The connection dropped. Check your sent messages before trying again.';paint(); } }
  };
  const load = async () => { if (!v) host.innerHTML = '<div class="fdk"><p role="status">Loading your day…</p></div>';try { v = await api({ action: 'view' });paint(); } catch (e) { host.innerHTML = `<div class="fdk"><p role="alert">${E(wording(e.code))}</p></div>`; } };
  if (v) paint();return { load, ui };
}

// ---------- wallet.html: a tab above the others, only when it is switched on for this person ----------
function attach() {
  const main = document.querySelector('#view-wallet .main'), nav = document.getElementById('release-nav');if (!main || !nav) return;
  const wanted = new URLSearchParams(location.search).get('today'), isDemo = wanted === 'demo', api = isDemo ? demo() : network, person = () => typeof ME === 'undefined' ? null : ME?.id || null;
  let on = null, busy = false, landing = !!wanted; // a link to Today wins over the wallet's own first page, until the person clicks something
  for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, () => { landing = false; }, { capture: true, once: true });
  const mark = (route) => { on.button.classList.toggle('active', route === 'today');on.button.setAttribute('aria-current', route === 'today' ? 'page' : 'false'); };
  const old = window.switchTab;window.switchTab = function (route, ...a) {
    if (route === 'today' && !on) route = 'dashboard';if (on && landing && route === 'dashboard') route = 'today';
    old(route, ...a);if (!on) return;mark(route);if (route === 'today' && !on.view.ui.compose) on.view.load();
  };
  const off = () => { on.page.remove();on.button.remove();on = null; };
  const check = async () => {
    const who = person();if (on && on.who !== who) off(); // signed out, or someone else signed in: nothing of theirs stays on screen
    if (on) return place();if (busy || !who) return;busy = true;let first = null;try { first = await api({ action: 'view' }); } catch { /* not switched on for this person */ }
    busy = false;if (!first || person() !== who) return;
    const page = document.createElement('div'), button = document.createElement('button');page.className = 'page';page.id = 'page-today';main.append(page);button.type = 'button';button.className = 'nav-item release-nav';button.dataset.page = 'today';button.innerHTML = '<span>Today</span>';button.onclick = () => window.switchTab('today');
    on = { who, page, button, view: mount(page, { api, isDemo, first }) };place();if (landing) window.switchTab('today');
  };
  const place = () => { if (nav.hidden) nav.before(on.button);else if (nav.firstChild !== on.button) nav.prepend(on.button); };
  window.addEventListener('fran:location', () => setTimeout(check));
}
window.FranDesk = { mount, demo, core: { html, due, addDays, wording } };attach();
})();
