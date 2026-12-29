/* Today: one person's own brief, tasks and messages, from their own Gmail, Slack and Granola.
   Email: the shared mailbox, on its own page in the same menu. A login several people use gets Email and nothing personal.
   Nothing here folds away: one thing is open, everything else is a plain list, and choices are buttons.
   Data: the `my-desk` edge function. The pages appear only for people they are switched on for.
   Demo: wallet.html?today=demo or ?email=demo shows made-up people and messages, never calls the network and sends nothing. */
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
  NO_TEAM: 'You’re not on a team list yet.', ITEM_CHANGED: 'Someone else changed this a moment ago, so your change wasn’t saved. This is the latest.', ITEM_NOT_FOUND: 'That is no longer on the team list.', ALREADY_ON_TEAM_LIST: 'That is already on the team list.', OWNER_NOT_ON_TEAM: 'That person is not on this team.',
  AMOUNT_INVALID: 'Check the amount. Use a figure like 1,250.00, or leave it empty.', CONTACT_EMAIL_INVALID: 'Check the email address.', TASK_TITLE_MISSING: 'Say what it is first.', PAID_DATE_MISSING: 'Add the day it was paid.', PAID_DATE_IN_FUTURE: 'The paid date can’t be in the future.',
  WORDING_LIMIT_REACHED: 'That’s all the help with wording for today. You can still write it yourself.', DRAFT_UNAVAILABLE: 'The wording could not be written just now. You can still write it yourself.', SAY_WHAT_YOU_WANT: 'Say in a few words what you want to tell them.',
  SHARED_LOGIN: 'More than one person uses this sign-in, so personal accounts can’t be connected here. Sign in with your own email for that.', NO_INBOX: 'You’re not on a shared inbox yet.', LEADS_ONLY: 'Only a lead can do that.', EMAIL_NOT_FOUND: 'That email isn’t on your list any more.', HELD_EMAIL: 'This email is private to leads, so Claude won’t write the answer. You can write it yourself.', JUST_SORTED: 'New email was checked a moment ago.',
  CONVERSATION_MOVED: 'Someone wrote in this conversation after you opened it. Nothing was sent. Open the email again to read the latest.', FILL_IN_THE_BRACKETS: 'Fill in the parts in [brackets] first.', ACCOUNT_CANT_READ: 'FranWallet isn’t allowed to read this mailbox. Connect it again and allow reading.', RULE_EMPTY: 'Pick a kind of email or a store.',
  SERVICE_UNREACHABLE: 'That service could not be reached. Try again in a few minutes.', SERVICE_BUSY: 'That service asked us to slow down. Try again in a few minutes.', NOTHING_ALLOWED: 'Nothing was allowed on that screen, so the account wasn’t connected.',
};
const wording = (code) => ERRORS[code] || 'Something went wrong. Try again in a moment.';
const dayText = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const shortDay = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const due = (d, today) => !d ? '' : d < today ? 'Overdue' : d === today ? 'Due today' : d === addDays(today, 1) ? 'Tomorrow' : shortDay(d);
const live = (v, p) => v.connections.find((c) => c.provider === p && c.status === 'active');

// ---------- page ----------
const btn = (act, label, cls = '', data = '') => `<button type="button" class="fdk-btn ${cls}" data-act="${act}" ${data}>${label}</button>`;
/** A question with a few answers, all of them in sight. */
const choice = (name, label, all, value, x = '') => `<fieldset class="fdk-choice"><legend>${label}</legend><div>${all.map(([k, l]) => `<label><input type="radio" name="${name}" value="${E(k)}" ${String(value ?? '') === String(k) ? 'checked' : ''} ${x}><span>${E(l)}</span></label>`).join('')}</div></fieldset>`;
/** One line in a list. Pressing it brings it to the top of the page, where there is room to work on it. */
const row = (kind, id, act, name, line, end = '') => `<li data-${kind}="${E(id)}"><button type="button" class="fdk-row" data-act="${act}"><h3>${name}</h3>${line ? `<p>${line}</p>` : ''}</button>${end}</li>`;
const named = (title, tag) => `${E(title)}${tag ? ` <i class="${tag === 'Overdue' ? 'fdk-late' : ''}">${E(tag)}</i>` : ''}`;
const section = (label, inside) => `<section class="fdk-card"><h2>${label}</h2>${inside}</section>`;
function taskHtml(t, v, ui) {
  const name = named(t.title, due(t.due_on, v.day)), from = t.source_label ? (NAME[t.source] ? NAME[t.source] + ' · ' : '') + (t.source_url ? `<a href="${E(t.source_url)}" target="_blank" rel="noopener noreferrer">${E(t.source_label)}</a>` : E(t.source_label)) : 'Added by hand';
  const reply = t.reply && !ui.evening, writing = ui.compose?.task_id === t.id;
  return `<div data-task="${E(t.id)}"><h3>${name}</h3>${ui.evening ? '' : `<p>${from}</p>${t.quote ? `<blockquote>${E(t.quote)}</blockquote>` : ''}`}
    ${ui.share?.id === t.id ? shareHtml(ui.share) : writing ? composeHtml(ui, v) : `<div class="fdk-acts">${reply ? btn('reply', 'Reply', 'fdk-main') : ''}${btn('done', 'Done', reply || ui.evening ? '' : 'fdk-main')}${btn('tomorrow', 'Tomorrow', 'fdk-quiet')}${btn('drop', 'Drop', 'fdk-quiet')}${v.team && !ui.evening ? btn('share', 'Give to team', 'fdk-quiet') : ''}</div>`}</div>`;
}
/** What the team will see, checked and editable first: the title can carry private wording too. */
const shareHtml = (s) => `<form class="fdk-compose" data-form="share"><p>Your team will see only this title and date. They won’t see the message, who it’s from or a link to it.</p><label>What the team will see<input name="title" required maxlength="200" value="${E(s.title)}" autocomplete="off"></label><label>Due<input type="date" name="due_on" value="${E(s.due_on)}"></label><p class="fdk-problem" role="alert">${E(s.problem)}</p><div class="fdk-acts"><button class="fdk-btn fdk-main">Give to team</button>${btn('unshare', 'Cancel', 'fdk-quiet')}</div></form>`;
/** Everything that will be sent is on screen, with who it comes from on the button. */
function composeHtml(ui, v) {
  const c = ui.compose, from = live(v, c.provider), open = [...String(c.body || '').matchAll(/\[[^\]\n]{1,80}\]/g)].length;
  const who = c.provider === 'google' ? `<label>To<input name="to" type="email" required value="${E(c.to)}" autocomplete="off"></label>` : c.to ? `<p class="fdk-to">To <b>${E(c.label)}</b> on Slack ${c.task_id ? '' : btn('unpick', 'Change', 'fdk-quiet')}</p>` : `<label>To<input name="find" placeholder="Name or #channel" autocomplete="off" value="${E(c.find)}"></label><div class="fdk-found">${(c.found || []).map((p) => btn('pick', E(p.label), '', `data-id="${E(p.id)}" data-label="${E(p.label)}"`)).join('')}</div>`;
  const both = !c.task_id && live(v, 'google') && live(v, 'slack') ? `<div class="fdk-seg" role="group" aria-label="Send with">${['google', 'slack'].map((p) => `<button type="button" data-act="service" data-id="${p}" aria-pressed="${c.provider === p}">${NAME[p]}</button>`).join('')}</div>` : '';
  if (!from && v.connections.some((x) => x.provider === c.provider && x.available === false)) return `<div class="fdk-compose"><p>${NAME[c.provider]} isn’t set up in FranWallet yet.</p>${btn('cancel', 'Close', 'fdk-quiet')}</div>`;
  if (!from) return `<div class="fdk-compose"><p>Connect ${NAME[c.provider]} to send this from here.</p>${btn('connect', 'Connect ' + NAME[c.provider], 'fdk-main', `data-id="${c.provider}"`)}${btn('cancel', 'Cancel', 'fdk-quiet')}</div>`;
  if (!from.can_send) return `<div class="fdk-compose"><p>FranWallet can only read ${E(from.account)}, so it can’t send this.</p>${btn('cancel', 'Close', 'fdk-quiet')}</div>`;
  // Its own form, so pressing Enter here can never send the message.
  const help = c.item_id && v.brief_here !== false ? `<form class="fdk-add fdk-word" data-form="word"><input name="ask" maxlength="500" aria-label="What do you want to say?" placeholder="What do you want to say?" value="${E(c.ask)}"><button class="fdk-btn" ${c.wording ? 'disabled' : ''}>${c.wording ? 'Writing…' : 'Write it for me'}</button></form>` : '';
  return `<div class="fdk-compose">${help}<form class="fdk-send" data-form="send">${both}${who}${c.provider === 'google' ? `<label>Subject<input name="subject" required maxlength="200" value="${E(c.subject)}"></label>` : ''}<label>Message<textarea name="body" rows="6" required maxlength="8000">${E(c.body)}</textarea></label>${open ? '<p class="fdk-note">Fill in the parts in [brackets] before you send.</p>' : ''}<p class="fdk-problem" role="alert">${E(c.problem)}</p><div class="fdk-acts"><button class="fdk-btn fdk-main" type="submit">Send ${KIND[c.provider]} from ${E(from.account)}</button>${btn('cancel', 'Cancel', 'fdk-quiet')}</div></form></div>`;
}

// ---------- the team list: shared to-dos and one-time bills ----------
const money = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const STATE = { unchecked: 'Amount not checked yet', disputed: 'In dispute' };
const itemLine = (i, t) => { const owner = t.people.find((p) => p.id === i.owner_id)?.name;return [i.kind === 'bill' ? i.amount_cents ? money(i.amount_cents) : 'No amount yet' : '', i.store, owner ? (i.owner_id === t.me ? 'Yours' : owner) : 'Nobody has this yet'].filter(Boolean).map(E).join(' · '); };
const itemRow = (i, t) => row('item', i.id, 't_open', named(i.title, due(i.due_on, t.day)), itemLine(i, t));
function itemHtml(i, t, v, ui) {
  const bill = i.kind === 'bill';if (ui.edit?.item_id === i.id) return `<div data-item="${E(i.id)}">${editHtml(ui.edit, t)}</div>`;
  const facts = [bill && i.vendor, bill && i.invoice_no && 'Invoice ' + i.invoice_no, bill && STATE[i.amount_state], i.status === 'waiting' && 'Waiting on someone'].filter(Boolean).map(E).join(' · ');
  const from = i.source_url ? `<p>From <a href="${E(i.source_url)}" target="_blank" rel="noopener noreferrer">${E(i.source_label || NAME[i.source] || 'the source')}</a></p>` : '', wrote = i.wrote ? `<p>${E(i.wrote.by)} wrote to ${E(i.wrote.to)} on ${E(new Date(i.wrote.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}.</p>` : '';
  const settled = !bill || i.amount_state === 'agreed' && i.amount_cents, acts = ui.paying === i.id
    ? `<form class="fdk-compose" data-form="paid"><label>Paid on<input type="date" name="paid_on" required max="${E(t.day)}" value="${E(t.day)}"></label><p>This keeps a record for the team. FranWallet doesn’t move any money.</p><div class="fdk-acts"><button class="fdk-btn fdk-main">Save as paid</button>${btn('t_unpay', 'Cancel', 'fdk-quiet')}</div></form>`
    : ui.compose?.item_id === i.id ? composeHtml(ui, v) : `<div class="fdk-acts">${settled ? bill ? btn('t_pay', 'Mark paid', 'fdk-main') : btn('t_done', 'Done', 'fdk-main') : ''}${btn('t_write', 'Write about it', settled ? '' : 'fdk-main')}${!settled && i.amount_cents ? btn('t_agree', 'Amount is right') : ''}${i.owner_id ? '' : btn('t_take', 'I’ll take it', 'fdk-quiet')}${btn('t_edit', 'Edit', 'fdk-quiet')}</div>`;
  return `<div data-item="${E(i.id)}"><h3>${named(i.title, due(i.due_on, t.day))}</h3><p>${itemLine(i, t)}</p>${facts ? `<p>${facts}</p>` : ''}${i.notes ? `<p class="fdk-body">${E(i.notes)}</p>` : ''}${from}${wrote}${acts}</div>`;
}
/** Adding asks only for what is needed to start. Editing shows every field at once. */
function editHtml(e, t) {
  const bill = e.kind === 'bill', field = (name, label, x = '') => `<label>${label}<input name="${name}" value="${E(e[name])}" autocomplete="off" ${x}></label>`;
  return `<form class="fdk-compose" data-form="item">${field('title', bill ? 'What is it for?' : 'What needs doing?', 'required maxlength="200"')}
    <div class="fdk-two">${bill ? field('vendor', 'Who gets paid?', 'maxlength="120"') + field('amount', 'Amount', 'inputmode="decimal" placeholder="Leave empty if not known"') : ''}${field('due_on', bill ? 'Pay by' : 'Due', 'type="date"')}${field('store', 'Store', 'maxlength="80"')}</div>
    ${choice('owner_id', 'Who has it?', [['', 'Nobody yet'], ...t.people.map((p) => [p.id, p.name])], e.owner_id)}
    ${bill ? choice('amount_state', 'Is the amount right?', [['unchecked', 'Not checked yet'], ['agreed', 'Yes, we owe this'], ['disputed', 'No, we dispute it']], e.amount_state) : ''}
    ${e.item_id ? `${choice('status', 'Where is it?', [['open', 'Open'], ['waiting', 'Waiting on someone'], ['dropped', 'Take it off the list']], e.status)}<div class="fdk-two">${bill ? field('invoice_no', 'Invoice number', 'maxlength="60"') : ''}${field('contact_name', 'Who to write to', 'maxlength="120"')}${field('contact_email', 'Their email', 'type="email"')}</div><label>Notes<textarea name="notes" rows="3" maxlength="1000">${E(e.notes)}</textarea></label>` : ''}
    <p class="fdk-problem" role="alert">${E(e.problem)}</p><div class="fdk-acts"><button class="fdk-btn fdk-main">${e.item_id ? 'Save' : bill ? 'Add bill' : 'Add to-do'}</button>${btn('t_close', 'Cancel', 'fdk-quiet')}</div></form>`;
}
/** The one to work on is on top. Everything else is a plain list under it. */
function teamHtml(t, v, ui) {
  const now = t.items.find((i) => i.id === ui.item) || t.items.find((i) => i.id === t.next), rest = t.items.filter((i) => i !== now), adding = ui.edit && !ui.edit.item_id;
  const list = (label, is) => is.length ? section(label, `<ul>${is.map((i) => itemRow(i, t)).join('')}</ul>`) : '', at = (kind) => rest.filter((i) => i.status === 'open' && i.kind === kind);
  return `${adding ? section(ui.edit.kind === 'bill' ? 'New bill' : 'New to-do', editHtml(ui.edit, t)) : section(now ? now.id === t.next ? 'Do this first' : 'Working on' : 'Nothing here needs you', now ? itemHtml(now, t, v, ui) : '<p>What’s left is with someone else, or waiting on an answer.</p>')}
    ${adding ? '' : `<div class="fdk-acts">${btn('t_bill', 'Add a bill')}${btn('t_todo', 'Add a to-do')}</div>`}
    ${list('Bills', at('bill'))}${list('To-dos', at('todo'))}${list('Waiting on someone', rest.filter((i) => i.status === 'waiting'))}
    ${t.ended.length ? section('Finished in the last week', `<ul class="fdk-done">${t.ended.map((i) => `<li data-item="${E(i.id)}"><span>${E(i.title)}${i.paid_on ? ` · paid ${E(shortDay(i.paid_on))}` : i.status === 'dropped' ? ' · taken off' : ''}</span> ${btn('t_reopen', 'Undo', 'fdk-quiet')}</li>`).join('')}</ul>`) : ''}`;
}
/** Only agreed amounts make the headline. What isn't settled is said next to it, never added in. */
function teamHead({ totals: s, full }) {
  const head = s.agreed ? `${money(s.agreed_cents)} to pay${s.late ? s.late_cents === s.agreed_cents ? ', all of it late' : `, ${money(s.late_cents)} of it late` : ''}` : 'No agreed bills to pay', more = [s.unsettled && `${plural(s.unsettled, 'more bill')} not settled yet (${money(s.unsettled_cents)})`, s.no_amount && `${plural(s.no_amount, 'bill')} with no amount`, full === false && 'more on the list than this page can add up'].filter(Boolean);
  return [head, more.length ? 'Not counted: ' + more.join(', ') + '.' : ''];
}

// ---------- email: the list on the left, the conversation and the answer on the right; nothing goes out until a person has read exactly what will be sent ----------
const TOPIC = { landlord: 'Landlords', vendor: 'Vendors', insurance: 'Insurance', corporate: 'Corporate', marketing: 'Marketing', staff: 'Staff', money: 'Money', other: 'Everything else' };
const HOLD = { legal: 'This looks like a legal email', lender: 'This looks like a lender email', staff: 'This is about someone on staff', personal: 'This looks personal', security: 'This is a sign-in or security email', unsorted: 'Claude couldn’t sort this one' };
const when = (at) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const short = (at) => { const d = new Date(at);return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const BOXES = [['open', 'To do', 'Nothing needs an answer'], ['waiting', 'Waiting', 'Nobody owes you an answer'], ['quiet', 'No action', 'Nothing here'], ['done', 'Done', 'Nothing finished this week']];
const boxOf = (b, id) => BOXES.find(([k]) => b[k].some((t) => t.id === id))?.[0];
function mailRow(t, b, now) {
  const tag = ['open', 'waiting'].includes(t.status) ? due(t.due_on, b.day) : '', owner = b.people.find((p) => p.id === t.owner_id), who = t.held ? 'Private' : b.people.length > 1 ? owner ? owner.id === b.me ? 'Yours' : owner.name : 'Nobody has this yet' : '';
  const line = [t.title === t.subject ? '' : t.subject, t.store, who].filter(Boolean).map(E).join(' · ');
  return `<li data-mail="${E(t.id)}"><button type="button" data-act="m_open" ${t.id === now ? 'aria-current="true"' : ''}><span class="fdk-from"><b>${E(t.from)}</b><time>${E(short(t.at))}</time></span><span class="fdk-what">${named(t.title, tag)}</span>${line ? `<small>${line}</small>` : ''}</button></li>`;
}
function letterHtml(t, b, ui) {
  const m = ui.mail?.id === t.id ? ui.mail : { id: t.id, loading: true }, sent = b.replies.find((x) => x.thread_id === t.id && x.status === 'sent');
  const give = b.lead && b.people.length > 1 && !t.held && t.status !== 'done' ? choice('owner', 'Who has it?', [['', 'Nobody yet'], ...b.people.map((p) => [p.id, p.id === b.me ? 'You' : p.name])], t.owner_id, 'data-act="m_owner"') : '';
  return `<article class="fdk-letter" data-mail="${E(t.id)}">${btn('m_list', '‹ All email', 'fdk-quiet fdk-back')}<header><h2 tabindex="-1">${E(t.subject)}</h2>${t.title === t.subject ? '' : `<p class="fdk-next">${E(t.title)}</p>`}
    <div class="fdk-acts">${m.data?.people.length && !m.check ? btn('m_reply', 'Reply', 'fdk-main') : ''}${t.status === 'done' ? btn('m_reopen', 'Put it back') : `${btn('m_done', 'Done')}${t.status === 'open' ? btn('m_wait', 'Waiting on them') : btn('m_reopen', 'Back to to-do')}`}${/^https:\/\//.test(m.data?.url || '') ? `<a class="fdk-btn fdk-quiet" href="${E(m.data.url)}" target="_blank" rel="noopener noreferrer">Open in Gmail</a>` : ''}</div></header>
    ${t.held ? `<p class="fdk-note">${HOLD[t.held] || 'This is private'}, so only leads can see it. ${b.lead && t.held !== 'security' ? btn('m_share', 'It’s fine to share') : ''}</p>` : ''}${give}${sent ? `<p>${E(sent.approved_by || 'Someone')} answered ${E(sent.label)} on ${E(when(sent.approved_at))}.</p>` : ''}${openHtml(m, t, b)}</article>`;
}
/** Email text without the clutter: invisible filler, runs of empty lines, and web addresses longer than what they say. A link always shows the site it really goes to. */
const site = (u) => { try { const x = new URL(u);return x.username ? '' : x.hostname.replace(/^www\./, ''); } catch { return ''; } };
function readable(text, repeats = false) {
  let t = String(text || '').replace(/[\u00ad\u034f\u061c\u200b-\u200f\u2060-\u2064\ufeff]/g, '').replace(/\r\n?/g, '\n').replace(/[^\S\n]+$/gm, '');
  if (repeats) t = t.replace(/\n+On [^\n]{5,200}(?:\n[^\n]{0,200})?wrote:[^\S\n]*(?:\n(?:>[^\n]*)?)+$/, '') || t;
  t = t.replace(/\n{3,}/g, '\n\n').trim();
  const out = [];let at = 0;
  for (const m of t.matchAll(/[[<(]?\bhttps?:\/\/[^\s\]<>]+[\]>]?/g)) {
    const wrapped = /^[[<]/.test(m[0]), round = m[0][0] === '(', url = m[0].replace(/^[[<(]/, '').replace(/[\]>]$/, '').replace(/[.,;:!?'")]+$/, ''), host = site(url);if (!host) continue;
    out.push(E(t.slice(at, m.index)), round ? '(' : '', `<a href="${E(url)}" target="_blank" rel="noopener noreferrer">${E(wrapped || url.length > 60 ? host : url)}</a>`);at = m.index + (wrapped ? m[0].length : (round ? 1 : 0) + url.length);
  }
  return out.join('') + E(t.slice(at));
}
/** The newest email, the answer, then what came before it. */
function openHtml(m, t, b) {
  if (m.loading) return '<p role="status">Opening the email…</p>';if (!m.data) return `<p class="fdk-problem" role="alert">${E(m.problem)}</p>`;
  const one = (x) => `<div class="fdk-mail${x.mine ? ' fdk-ours' : ''}"><p><b>${E(x.mine ? b.address : x.from)}</b> · ${E(when(x.at))}${x.forwarded_by ? ` · forwarded by ${E(x.forwarded_by)}` : ''}</p>${x.note ? `<p class="fdk-note">${E(x.forwarded_by)} wrote: ${E(x.note)}</p>` : ''}<p class="fdk-body">${readable(x.text, m.data.messages.length > 1 && !x.forwarded_by)}</p></div>`;
  const all = m.data.messages, before = all.slice(0, -1).reverse();
  return (all.length ? one(all.at(-1)) : '') + answerHtml(m, t, b) + (before.length ? `<h2>Earlier in this conversation</h2>${before.map(one).join('')}` : '');
}
function answerHtml(m, t, b) {
  const d = m.data;if (!d.people.length) return '<p>This came from an address that doesn’t take replies.</p>';
  if (m.check) {
    const x = m.check;
    return `<div class="fdk-compose"><h2>This is exactly what will be sent</h2><p>From <b>${E(b.address)}</b><br>To <b>${E(x.label)}</b>${x.label === x.to ? '' : ` (${E(x.to)})`}${x.cc.length ? `<br>Copy to <b>${x.cc.map(E).join(', ')}</b>` : ''}<br>Subject <b>${E(x.subject)}</b></p><p class="fdk-mail fdk-body">${E(x.body)}</p>${b.sending === 'off' ? '<p class="fdk-note">Sending from FranWallet isn’t switched on yet. Copy the answer and paste it into Gmail.</p>' : b.sending === 'self' ? '<p class="fdk-note">During the trial, this inbox can answer only you.</p>' : ''}<p class="fdk-problem" role="alert">${E(m.problem)}</p>
      <div class="fdk-acts">${b.sending === 'off' ? btn('m_copy', 'Copy the answer', 'fdk-main') : btn('m_send', m.sending ? 'Sending…' : 'Send from ' + E(b.address), 'fdk-main', m.sending ? 'disabled' : '')}${btn('m_back', 'Change it', 'fdk-quiet', m.sending ? 'disabled' : '')}</div></div>`;
  }
  const others = d.people.filter((p) => p.email !== m.to), open = /\[[^\]\n]{1,200}\]/.test(m.body), help = b.claude !== false && !t.held;
  return `<form class="fdk-compose" data-form="mail">${d.people.length > 1 ? choice('to', 'Reply to', d.people.map((p) => [p.email, p.label]), m.to, 'data-act="m_to"') : `<p class="fdk-to">Reply to <b>${E(d.people[0].label)}</b></p>`}
    ${others.length ? `<fieldset class="fdk-choice"><legend>Send a copy to</legend><div>${others.map((p) => `<label><input type="checkbox" name="cc" value="${E(p.email)}" ${m.cc.includes(p.email) ? 'checked' : ''}><span>${E(p.label)}</span></label>`).join('')}</div></fieldset>` : ''}
    <label>Your answer<textarea name="body" rows="7" maxlength="8000" required>${E(m.body)}</textarea></label>${open ? '<p class="fdk-note">Fill in the parts in [brackets] before you send.</p>' : ''}<p class="fdk-problem" role="alert">${E(m.problem)}</p>
    <div class="fdk-acts"><button class="fdk-btn fdk-main">Review and send</button>${help ? btn('m_draft', m.wording ? 'Writing…' : m.body ? 'Write it again' : 'Write it for me', '', m.wording ? 'disabled' : '') : ''}</div></form>`;
}
/** Its own page: every kind of email and every store, with the people who can have it next to each. */
function rulesHtml(b) {
  const people = b.people.map((p) => [p.id, p.id === b.me ? 'You' : p.name]), owner = (topic, store) => b.rules.find((r) => (r.topic || '') === topic && (r.store || '') === store)?.owner_id || '';
  const line = (label, topic, store) => `<li><b>${E(label)}</b><div class="fdk-pick" role="group" aria-label="${E(label)} goes to">${[['', 'Nobody'], ...people].map(([id, name]) => `<button type="button" data-act="m_rule" data-topic="${E(topic)}" data-store="${E(store)}" data-id="${E(id)}" aria-pressed="${owner(topic, store) === id}">${E(name)}</button>`).join('')}</div></li>`;
  const both = b.rules.filter((r) => r.topic && r.store), grid = (rows) => `<ul class="fdk-grid">${rows.join('')}</ul>`;
  return `${b.people.length > 1 ? section('Who gets each kind of email', grid(b.topics.map((t) => line(TOPIC[t] || t, t, '')))) + (b.stores.length ? section('Who gets each store', '<p>The kind of email decides first. The store decides when no kind is set.</p>' + grid(b.stores.map((x) => line(x, '', x)))) : '') + (both.length ? section('Exceptions', grid(both.map((r) => line(`${TOPIC[r.topic]} for ${r.store}`, r.topic, r.store)))) : '') : ''}
    ${section('Mailbox', `<ul class="fdk-accounts"><li><div><b>${E(b.address)}</b><p>${b.connection.status === 'active' ? 'Connected' : 'Not connected'}</p></div>${b.connection.status === 'active' ? btn('m_off', 'Disconnect') : btn('connect', 'Connect', 'fdk-main', 'data-id="inbox"')}</li></ul>`)}`;
}
function emailHtml(ui) {
  const b = ui.box, on = b.connection.status === 'active', every = BOXES.flatMap(([k]) => b[k]), empty = !on && !every.length;
  const head = (title, more, bar = '') => `<div class="fdk fdk-wide ph-no-capture ${ui.letter && !ui.rules ? 'fdk-reading' : ''}"><header><p>${E(more)}</p><h1 tabindex="-1">${E(title)}</h1>${bar ? `<div class="fdk-bar">${bar}</div>` : ''}</header><p class="fdk-say" role="status">${E(ui.say)}</p>`;
  if (ui.rules) return head('Email settings', b.address) + `<div class="fdk-acts">${btn('m_rules_off', '‹ Back to email')}</div>${rulesHtml(b)}</div>`;
  if (empty) return head('Email', b.address) + section(b.connection.status === 'not_connected' ? 'Connect ' + E(b.address) : 'The mailbox needs a new sign-in', b.lead ? `<p>Choose ${E(b.address)} on the Google screen. New email shows up here, and you answer it here. Nothing is sent until you press send.</p><div class="fdk-acts">${btn('connect', 'Connect with Google', 'fdk-main', 'data-id="inbox"')}</div>` : '<p>A lead has to connect it first.</p>') + '</div>';
  const tab = ui.tab || 'open', list = b[tab], now = every.find((t) => t.id === ui.letter), trouble = b.replies.filter((x) => ['failed', 'unknown'].includes(x.status));
  const notes = `${on ? '' : `<p class="fdk-note">New email isn’t coming in. ${b.lead ? btn('connect', 'Sign in to Google again', '', 'data-id="inbox"') : 'A lead has to sign in again.'}</p>`}${b.last_error ? '<p class="fdk-note">The last check for new email didn’t finish. Nothing was lost.</p>' : ''}${b.private ? `<p class="fdk-note">${plural(b.private, 'email')} held back because ${b.private === 1 ? 'it looks' : 'they look'} private. ${b.private === 1 ? 'It is' : 'They are'} still in Gmail, and a lead sees ${b.private === 1 ? 'it' : 'them'} here when signed in with their own email.</p>` : ''}
    ${trouble.map((x) => `<p class="fdk-note">${x.status === 'unknown' ? `The answer to ${E(x.label)} may have been sent. Look in the mailbox’s Sent folder before writing again.` : `The answer to ${E(x.label)} was not sent.`}</p>`).join('')}`;
  return head(inboxHead(b), `${b.address}${b.sorted_at ? ' · checked ' + short(b.sorted_at) : ''}${ui.demo ? ' · Made-up example. Nothing here is sent.' : ''}`, `<div class="fdk-seg" role="group" aria-label="Email">${BOXES.map(([k, l]) => `<button type="button" data-act="m_tab" data-id="${k}" aria-pressed="${tab === k}">${l}${b[k].length ? ` <span>${b[k].length}</span>` : ''}</button>`).join('')}</div>${on ? btn('m_sort', ui.busy ? 'Checking…' : 'Check for new email', 'fdk-quiet', ui.busy ? 'disabled' : '') : ''}${b.lead ? btn('m_rules', 'Settings', 'fdk-quiet') : ''}`) + `${notes}
    <div class="fdk-inbox"><ul class="fdk-list" aria-label="${E(BOXES.find(([k]) => k === tab)[1])}">${list.map((t) => mailRow(t, b, ui.letter)).join('') || `<li class="fdk-none">${BOXES.find(([k]) => k === tab)[2]}.</li>`}</ul>${now ? letterHtml(now, b, ui) : '<div class="fdk-letter fdk-none"><p>Pick an email to read it.</p></div>'}</div></div>`;
}
const inboxHead = (b) => b.open.length ? `${plural(b.open.length, 'email')} to handle` : 'The inbox is clear';
function waitingHtml(v) {
  const list = v.messages.filter((m) => m.status === 'draft' && m.by_app || m.status === 'unknown' || m.status === 'failed');if (!list.length) return '';
  return `<section class="fdk-card"><h2>Waiting for your OK</h2><ul>${list.map((m) => `<li data-message="${E(m.id)}"><p>${m.status === 'unknown' ? 'This may have been sent. Check your sent messages before writing again.' : m.status === 'failed' ? 'This was not sent.' : 'Prepared in a connected app. Not sent yet.'}</p><h3>To ${E(m.label)}${m.label !== m.to && m.provider === 'google' ? ` (${E(m.to)})` : ''}</h3>${m.subject ? `<p><b>${E(m.subject)}</b></p>` : ''}<p class="fdk-body">${E(m.body)}</p><div class="fdk-acts">${m.status === 'draft' ? btn('approve', 'Send ' + KIND[m.provider], 'fdk-main') : ''}${btn('discard', m.status === 'draft' ? 'Don’t send' : 'Clear', 'fdk-quiet')}</div></li>`).join('')}</ul></section>`;
}
function accountsHtml(v) {
  const account = (c) => `<li><div><b>${NAME[c.provider]}</b><p>${c.status === 'active' ? E(c.account) + (c.provider === 'granola' || !c.can_send ? ' · read only' : ' · reads, and sends when you press send') : c.status === 'reauthorization_required' ? 'Needs you to sign in again' : { google: 'Your inbox, and sending from your address', slack: 'Messages to you, and sending as you', granola: 'Next steps from your meeting notes' }[c.provider]}</p></div>${c.status === 'active' ? btn('disconnect', 'Disconnect', 'fdk-quiet', `data-id="${c.provider}"`) : btn('connect', c.status === 'reauthorization_required' ? 'Sign in again' : 'Connect', 'fdk-main', `data-id="${c.provider}"`)}</li>`;
  const shown = v.connections.filter((c) => c.available !== false || c.status !== 'not_connected'), list = shown.length ? `<ul class="fdk-accounts">${shown.map(account).join('')}</ul>` : '';
  const apps = v.prefs.apps_access;
  return `${list ? section('Accounts', list) : ''}${v.brief_here === false || !v.connections.some((c) => c.status === 'active') ? '' : section('Morning brief', `<label class="fdk-check"><input type="checkbox" data-act="morning" ${v.prefs.morning_brief ? 'checked' : ''}> Have my brief ready each morning</label>`)}
    ${section('Claude and other connected apps', choice('apps', 'What they can do here', [['off', 'Nothing. Keep Today private'], ['read', 'Read my list and brief'], ['send', 'Write my brief, add tasks and prepare messages']], apps, 'data-act="apps"') + (apps === 'send' ? `<p>An app can send only to people on this list. Anything else waits here for your OK.</p><ul class="fdk-accounts">${v.people.map((p) => `<li><div><b>${E(p.label)}</b><p>${NAME[p.provider]}${p.label !== p.recipient && p.provider === 'google' ? ' · ' + E(p.recipient) : ''}</p></div>${btn('unperson', 'Remove', 'fdk-quiet', `data-id="${E(p.recipient)}" data-provider="${p.provider}"`)}</li>`).join('') || '<li><p>Nobody yet.</p></li>'}</ul><form data-form="person" class="fdk-add"><input name="to" type="email" required aria-label="Email address to allow" placeholder="Email address to allow"><button class="fdk-btn">Allow</button></form>` : ''))}`;
}
/** Before the first brief: one next step. The person's own Claude does the reading, on their own plan, so nothing else has to be set up. */
const SAY_THIS = 'Make my FranWallet brief for today.';
function startHtml(v) {
  const on = v.prefs.apps_access === 'send', here = v.connections.some((c) => c.available !== false) && v.brief_here !== false;
  return `<section class="fdk-card"><h2>${on ? 'Now ask Claude' : 'Get your first brief'}</h2>${on ? `<p>Open Claude, where FranWallet and your email, Slack or meeting notes are connected, and say:</p><blockquote>${SAY_THIS}</blockquote><div class="fdk-acts">${btn('copy_ask', 'Copy', 'fdk-main')}${btn('look', 'I’ve done that', 'fdk-quiet')}</div>` : `<p>Your own Claude can read your email, Slack and meeting notes and put what matters here. It runs on your Claude plan, and only you see the result.</p><p>This also lets apps connected to your FranWallet add tasks and prepare messages. You can turn it off under Settings.</p><div class="fdk-acts">${btn('own_claude', 'Use my Claude', 'fdk-main')}</div>`}${here ? `<div class="fdk-acts">${btn('settings', 'Or connect Gmail and Slack here')}</div>` : ''}</section>`;
}
function html(v, ui) {
  const failed = (v.brief?.sources || []).filter((s) => s.error).map((s) => NAME[s.provider]), some = v.connections.some((c) => c.status === 'active'), lapsed = v.connections.filter((c) => c.status === 'reauthorization_required');
  const open = [...v.first, ...v.more], all = [...open, ...v.later], now = all.find((t) => t.id === ui.at) || v.first[0], rest = open.filter((t) => t !== now), later = v.later.filter((t) => t !== now), lines = (ts, end) => `<ul>${ts.map((t) => row('task', t.id, 'open', named(t.title, due(t.due_on, v.day)), '', end)).join('')}</ul>`;
  const add = `<form data-form="task" class="fdk-add"><input name="title" required maxlength="200" aria-label="Add a task" placeholder="Add a task"><input name="due_on" type="date" aria-label="Due date, if any"><button class="fdk-btn">Add</button></form>`;
  const start = `${section(now ? now === v.first[0] ? 'Do this first' : 'Working on' : 'Your list is clear', now ? taskHtml(now, v, ui) : '<p>Nothing is waiting on you.</p>')}
    ${section(rest.length ? 'Then' : 'Add to your list', (rest.length ? lines(rest, btn('done', 'Done', 'fdk-quiet')) : '') + add)}${later.length ? section('Later', lines(later, '')) : ''}`;
  const team = v.team?.next && !ui.evening ? `<button type="button" class="fdk-team" data-act="team"><span>Next for you on the team list</span><b>${E(v.team.next.title)}</b></button>` : '';
  const sent = v.messages.filter((m) => m.status === 'sent' && m.sent_at && new Date(m.sent_at).toDateString() === new Date().toDateString()).length;
  const wrap = `<section class="fdk-card"><h2>Finished today</h2>${v.done_today.length ? `<ul class="fdk-done">${v.done_today.map((t) => `<li data-task="${E(t.id)}">${E(t.title)} ${btn('reopen', 'Undo', 'fdk-quiet')}</li>`).join('')}</ul>` : '<p>Nothing checked off yet.</p>'}${sent ? `<p>${sent} message${sent > 1 ? 's' : ''} sent.</p>` : ''}</section>
    <section class="fdk-card"><h2>${open.length ? 'Still open' : 'Nothing left open'}</h2>${open.length ? `<ul>${open.map((t) => `<li>${taskHtml(t, v, ui)}</li>`).join('')}</ul><div class="fdk-acts">${btn('all_tomorrow', 'Move all to tomorrow', 'fdk-main')}</div>` : '<p>You’re done for today.</p>'}</section>`;
  const onTeam = ui.team, plain = onTeam || ui.settings, [head, apart] = onTeam ? teamHead(onTeam) : [ui.settings ? 'Settings' : ui.evening ? 'Close out the day' : v.brief?.headline || (some ? 'Ready when you are' : 'Start your day here'), ''];
  return `<div class="fdk ph-no-capture"><header><p>${E(dayText(v.day))}${ui.demo ? ' · Made-up example. Nothing here is sent.' : ''}</p><h1 tabindex="-1">${E(head)}</h1>${apart ? `<p class="fdk-apart">${E(apart)}</p>` : ''}
    <div class="fdk-bar"><div class="fdk-seg" role="group" aria-label="View"><button type="button" data-act="start" aria-pressed="${!ui.evening && !plain}">My day</button>${v.team ? `<button type="button" data-act="team" aria-pressed="${!!ui.team}">Team list</button>` : ''}<button type="button" data-act="evening" aria-pressed="${!!ui.evening && !plain}">Wrap up</button><button type="button" data-act="settings" aria-pressed="${!!ui.settings}">Settings</button></div>${some && v.brief_here !== false && !ui.evening && !plain ? btn('brief', ui.busy ? 'Reading your messages…' : v.brief ? 'Refresh' : 'Get my brief', v.brief ? 'fdk-quiet' : 'fdk-main', ui.busy ? 'disabled' : '') : ''}${!plain && (live(v, 'google') || live(v, 'slack')) ? btn('write', 'New message', 'fdk-quiet') : ''}</div></header>
    <p class="fdk-say" role="status">${E(ui.say)}</p>${failed.length && !ui.evening && !plain ? `<p class="fdk-note">${E(failed.join(' and '))} couldn’t be read, so this brief may be missing something.</p>` : ''}${lapsed.map((c) => `<p class="fdk-note">${NAME[c.provider]} needs you to sign in again. ${btn('connect', 'Sign in', '', `data-id="${c.provider}"`)}</p>`).join('')}
    ${ui.settings ? accountsHtml(v) : onTeam ? teamHtml(onTeam, v, ui) : `${ui.compose && !ui.compose.task_id ? section('New message', composeHtml(ui, v)) : ''}${waitingHtml(v)}${ui.evening ? wrap : (some || lapsed.length || v.brief ? '' : startHtml(v)) + start + team}`}</div>`;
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
  const it = (id, kind, title, x) => ({ id, kind, title, store: null, owner_id: null, due_on: null, status: 'open', notes: null, vendor: null, amount_cents: null, invoice_no: null, amount_state: 'unchecked', paid_on: null, contact_name: null, contact_email: null, source: 'manual', source_url: null, version: 1, wrote: null, ...x });
  const items = [it('b1', 'bill', 'Pay the plumber for the new sink', { store: 'Northside', owner_id: 'me', due_on: addDays(day, -2), vendor: 'Pipe Co', amount_cents: 123450, invoice_no: 'A-77', amount_state: 'agreed', contact_name: 'Pat Lee', contact_email: 'pat@example.com' }), it('b2', 'bill', 'Attorney’s December invoice', { owner_id: 'me', due_on: addDays(day, 4), vendor: 'Reed Law', amount_cents: 480000, notes: 'Two owners may be splitting this. Check the share before paying.', contact_name: 'Dana Reed', contact_email: 'dana@example.com' }), it('b3', 'bill', 'Late rent charge', { store: 'Lakeview', owner_id: 'ben', vendor: 'Lakeview Center', amount_cents: 91200, amount_state: 'disputed' }), it('b4', 'bill', 'Oven repair', { store: 'Lakeview', vendor: 'Hot Line Service' }),
    it('t1', 'todo', 'Replace the walk-in door seal', { store: 'Northside', due_on: addDays(day, 2) }), it('t2', 'todo', 'Send the new hire paperwork', { store: 'Lakeview', owner_id: 'ben' }), it('t3', 'todo', 'Landlord to approve the new sign', { store: 'Northside', owner_id: 'me', status: 'waiting', wrote: { by: 'You', to: 'Lakeview Center', at: new Date().toISOString() } })];
  const teamView = () => {
    const on = items.filter((i) => ['open', 'waiting'].includes(i.status)).sort((p, q) => String(p.due_on || '9').localeCompare(String(q.due_on || '9'))), bills = on.filter((i) => i.kind === 'bill'), sum = (l) => l.reduce((n, i) => n + i.amount_cents, 0), ok = bills.filter((i) => i.amount_state === 'agreed' && i.amount_cents), un = bills.filter((i) => i.amount_state !== 'agreed' && i.amount_cents), late = ok.filter((i) => i.due_on && i.due_on < day), open = on.filter((i) => i.status === 'open');
    const starter = (i) => ({ subject: i.invoice_no ? 'Invoice ' + i.invoice_no : i.title, body: `Hi${i.contact_name ? ' ' + i.contact_name.split(' ')[0] : ''},\n\n${i.kind === 'bill' && i.amount_state !== 'agreed' ? 'Could you send me the bill, with the amount owed and the due date?' : i.kind === 'bill' ? `We have your bill down as ${money(i.amount_cents)}. We plan to pay it on [date].` : '[What you want to say]'}\n\nThanks` });
    return JSON.parse(JSON.stringify({ day, team: 'Sample stores', me: 'me', people: [{ id: 'me', name: 'You' }, { id: 'ben', name: 'Ben' }], next: (open.find((i) => i.owner_id === 'me') || open.find((i) => !i.owner_id))?.id || null, items: on.map((i) => ({ ...i, starter: starter(i) })), ended: items.filter((i) => !on.includes(i)), totals: { agreed_cents: sum(ok), agreed: ok.length, unsettled_cents: sum(un), unsettled: un.length, no_amount: bills.filter((i) => !i.amount_cents).length, late_cents: sum(late), late: late.length } }));
  };
  // The shared inbox. Everyone and everything in it is made up.
  const ago = (h) => new Date(Date.now() - h * 36e5).toISOString(), l = (id, title, x) => ({ id, title, from: '', email: '', subject: '', at: ago(3), store: null, topic: 'other', needs: 'reply', due_on: null, held: null, owner_id: null, status: 'open', version: 1, ...x });
  const mails = [l('m1', 'Tell the plumber which day works', { from: 'Pat Lee', email: 'pat@example.com', subject: 'Sink at Northside', store: 'Northside', topic: 'vendor', owner_id: 'me', due_on: day }), l('m2', 'Send the landlord November sales', { from: 'Lakeview Center', email: 'office@example.com', subject: 'Sales report due', store: 'Lakeview', topic: 'landlord', owner_id: 'ben', due_on: addDays(day, 2) }), l('m3', 'Confirm the new delivery window', { from: 'Dana Reed', email: 'dana@example.com', subject: 'Delivery times in January', topic: 'vendor' }), l('m4', 'Read the attorney’s letter', { from: 'Reed Law', email: 'law@example.com', subject: 'Letter attached', held: 'legal', needs: 'do' }),
    l('m5', 'Sign company to confirm the install date', { from: 'Bright Signs', email: 'signs@example.com', subject: 'Install date', store: 'Northside', topic: 'vendor', owner_id: 'me', status: 'waiting', at: ago(30) }), l('m6', 'January marketing newsletter', { from: 'Brand team', email: 'brand@example.com', subject: 'January newsletter', topic: 'corporate', needs: 'nothing', at: ago(20) })];
  const said = { m1: [{ from: 'Pat Lee', at: ago(28), text: 'The part for the sink arrives Tuesday.' }, { from: 'Pat Lee', at: ago(3), text: 'Can we come Tuesday at 9 or Wednesday at 2? The visit takes about an hour and the back room has to be clear.', forwarded_by: 'You', note: 'Please answer by today' }], m2: [{ from: 'Lakeview Center', at: ago(3), text: 'Please send gross sales for November by the end of the week.' }], m3: [{ from: 'Dana Reed', at: ago(3), text: 'From January we can deliver between 6 and 8 in the morning. Does that work for you?' }], m4: [{ from: 'Reed Law', at: ago(3), text: 'Please see the attached letter and call me when you have read it.' }], m5: [{ from: 'Bright Signs', at: ago(40), text: 'We are checking with the crew.' }], m6: [{ from: 'Brand team', at: ago(20), text: 'Here is what is new in January.' }] };
  const replies = [];let rules = [{ id: 'r1', topic: 'landlord', store: null, owner_id: 'ben' }, { id: 'r2', topic: 'vendor', store: 'Northside', owner_id: 'me' }], checked = ago(1);
  const inboxView = () => { const open = mails.filter((m) => m.status === 'open' && m.needs !== 'nothing').sort((p, q) => String(p.due_on || '9').localeCompare(String(q.due_on || '9')));return JSON.parse(JSON.stringify({ day, address: 'office@stores.example', name: 'Sample stores', lead: true, claude: true, private: 0, me: 'me', sending: 'on', sorted_at: checked, last_error: null, connection: { status: 'active', can_read: true, can_send: true }, next: (open.find((m) => m.owner_id === 'me') || open[0])?.id || null, open, waiting: mails.filter((m) => m.status === 'waiting'), quiet: mails.filter((m) => m.status === 'open' && m.needs === 'nothing'), done: mails.filter((m) => m.status === 'done'), replies, people: [{ id: 'me', name: 'You', lead: true }, { id: 'ben', name: 'Ben' }], rules, stores: ['Northside', 'Lakeview'], topics: Object.keys(TOPIC) })); };
  const inbox = (b) => {
    const m = mails.find((x) => x.id === b.thread_id);
    if (b.action === 'inbox_sort') checked = new Date().toISOString();
    if (b.action === 'inbox_open') return { card: { ...m }, draft: null, newest: 'n', people: [{ email: m.email, label: m.from }, ...(m.id === 'm1' ? [{ email: 'kim@example.com', label: 'Kim Lee' }] : [])], messages: said[m.id], url: '' };
    if (b.action === 'inbox_draft') return { draft: m.id === 'm1' ? 'Hi Pat,\n\n[Tuesday at 9 or Wednesday at 2] works for us. We’ll have the back room clear.\n\nThanks' : `Hi ${m.from.split(' ')[0]},\n\n[Your answer]\n\nThanks` };
    if (b.action === 'inbox_update') { for (const k of ['status', 'owner_id', 'held']) if (b[k] !== undefined) m[k] = b[k] || null;m.version++; }
    if (b.action === 'inbox_rule') { rules = rules.filter((r) => (r.topic || '') !== (b.topic || '') || (r.store || '') !== (b.store || ''));if (b.owner_id) rules.push({ id: String(Math.random()), topic: b.topic || null, store: b.store || null, owner_id: b.owner_id }); }
    if (b.action === 'inbox_prepare') { const x = { id: String(replies.length), thread_id: m.id, to: b.to, label: b.to === m.email ? m.from : 'Kim Lee', cc: b.cc, subject: 'Re: ' + m.subject, body: b.body + (m.id === 'm1' ? `\n\n${m.from} wrote:\n> ${said.m1[1].text}` : ''), fingerprint: 'x', status: 'draft' };replies.unshift(x);return { message: x, from: 'office@stores.example' }; }
    if (b.action === 'inbox_send') { const x = replies.find((y) => y.id === b.message_id);Object.assign(x, { status: 'sent', approved_by: 'You', approved_at: new Date().toISOString() });mails.find((y) => y.id === x.thread_id).status = 'waiting';return { status: 'sent', inbox: inboxView() }; }
    return inboxView();
  };
  return async (b) => {
    if (/^inbox/.test(b.action)) return inbox(b);
    if (b.action === 'save_item') { let i = items.find((y) => y.id === b.item_id);if (!i) items.push(i = it(String(Math.random()), b.kind, b.title));for (const k of Object.keys(i)) if (b[k] !== undefined && !['kind', 'version'].includes(k)) i[k] = b[k] || null;if (b.amount !== undefined) i.amount_cents = Math.round(Number(String(b.amount).replace(/[$,]/g, '')) * 100) || null;if (b.status && b.status !== 'done') i.paid_on = null;i.version++; }
    if (['team', 'save_item'].includes(b.action)) return teamView();
    if (b.action === 'write_message') { const i = items.find((y) => y.id === b.item_id);return { subject: i.title, body: `Hi${i.contact_name ? ' ' + i.contact_name.split(' ')[0] : ''},\n\n${b.ask.replace(/[.\s]*$/, '.')}\n\nThanks` }; }
    const x = tasks.find((y) => y.id === b.task_id) || done.find((y) => y.id === b.task_id);
    if (b.action === 'update_task') { if (b.due_on) x.due_on = b.due_on;if (b.status) { x.status = b.status;tasks = tasks.filter((y) => y !== x);if (done.includes(x)) done.splice(done.indexOf(x), 1);if (b.status === 'done') done.unshift(x);if (b.status === 'open') tasks.unshift(x); } }
    if (b.action === 'add_task') tasks.push(t(String(Math.random()), b.title, { due_on: b.due_on || null }));
    if (b.action === 'save_prefs') prefs = { ...prefs, ...b };if (b.action === 'add_person') people.push({ provider: b.provider, recipient: b.to, label: b.to });if (b.action === 'remove_person') people = people.filter((p) => p.recipient !== b.to);
    if (b.action === 'find_people') return { people: [{ id: 'U0000BEN1', label: 'Ben' }, { id: 'C0000OPS1', label: '#operations' }].filter((p) => p.label.toLowerCase().includes(b.query.toLowerCase())) };
    if (b.action === 'prepare_message') { const m = { id: String(messages.length), provider: b.provider, to: b.to, label: b.label || b.to, subject: b.subject, body: b.body, fingerprint: 'x', status: 'draft', task_id: b.task_id, item_id: b.item_id };messages.unshift(m);return { message: m }; }
    if (b.action === 'send_message') { const m = messages.find((y) => y.id === b.message_id);m.status = 'sent';m.sent_at = new Date().toISOString();const y = tasks.find((z) => z.id === m.task_id);if (y) { tasks = tasks.filter((z) => z !== y);done.unshift(y); }const i = items.find((z) => z.id === m.item_id);if (i) i.wrote = { by: 'You', to: m.label, at: m.sent_at }; }
    if (b.action === 'share_task') { tasks = tasks.filter((y) => y !== x);items.push(it('s' + x.id, 'todo', b.title, { due_on: b.due_on })); }
    const rank = (y) => y.due_on && y.due_on <= day ? 0 : y.kind === 'do' ? 2 : 1, now = tasks.filter((y) => !y.due_on || y.due_on <= day).sort((p, q) => rank(p) - rank(q));
    const view = { day, brief: { headline: 'Dana needs the December sales report today.', sources: [] }, first: now.slice(0, 3), more: now.slice(3), later: tasks.filter((y) => y.due_on > day), done_today: [...done], messages, connections, prefs, people, sending: 'on', inbox: true, team: { yours: items.filter((i) => i.owner_id === 'me' && i.status === 'open').length, next: items.find((i) => i.owner_id === 'me' && i.status === 'open') || null } };
    return b.action === 'send_message' ? { status: 'sent', today: view } : view;
  };
}

// ---------- behaviour ----------
async function network(body) {
  const { data: { session } } = await sb.auth.getSession();if (!session) throw Object.assign(Error(), { code: 'UNAUTHORIZED' });
  const r = await fetch(SUPABASE_URL + '/functions/v1/my-desk', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + session.access_token }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw Object.assign(Error(), { code: j.error });return j; // no code: we don't know what happened
}
function mount(host, { api = network, isDemo = false, go = (u) => location.assign(u), first = null, email = false, wide = () => true } = {}) {
  let v = first, find = 0;const ui = { evening: false, drafts: {}, settings: false, rules: false, tab: 'open', compose: null, say: '', demo: isDemo, at: null, busy: false, team: null, item: null, edit: null, paying: null, share: null, box: null, letter: null, mail: null };
  /** The open email scrolls on its own beside the list, so a redraw keeps the reader's place in it. */
  let shown = null;
  const paint = () => { const at = shown === ui.letter ? host.querySelector('.fdk-letter')?.scrollTop : 0;host.innerHTML = email ? emailHtml(ui) : html(v, ui);shown = ui.letter;const l = at && host.querySelector('.fdk-letter');if (l) l.scrollTop = at; }, keep = () => { const f = host.querySelector('[data-form=send]');if (f && ui.compose) for (const k of ['to', 'subject', 'body', 'find']) if (f.elements[k]) ui.compose[k] = f.elements[k].value;const w = host.querySelector('[data-form=word]');if (w && ui.compose) ui.compose.ask = w.elements.ask.value;const e = host.querySelector('[data-form=item]');if (e && ui.edit) Object.assign(ui.edit, Object.fromEntries(new FormData(e)));const s = host.querySelector('[data-form=share]');if (s && ui.share) Object.assign(ui.share, Object.fromEntries(new FormData(s)));const m = host.querySelector('[data-form=mail]');if (m && ui.mail) { const at = new FormData(m);ui.mail.body = m.elements.body.value;if (at.get('to')) ui.mail.to = at.get('to');ui.mail.cc = new FormData(m).getAll('cc').filter((x) => x !== ui.mail.to); } };
  const run = async (body, say = '') => { try { v = await api(body);ui.say = say;paint();return true; } catch (e) { keep();ui.say = wording(e.code);paint();return false; } };
  const task = (e) => { const id = e.closest('[data-task]')?.dataset.task;return [...v.first, ...v.more, ...v.later, ...v.done_today].find((t) => t.id === id); };
  const item = (e) => { const id = e.closest('[data-item]')?.dataset.item;return [...ui.team.items, ...ui.team.ended].find((i) => i.id === id); };
  /** Change the team list. If someone else got there first, show their version instead of writing over it. */
  const runTeam = async (body, say = '') => {
    try { ui.team = await api(body);ui.edit = ui.paying = null;ui.compose = null;ui.say = say;paint();return true; }
    catch (e) { keep();if (e.code === 'ITEM_CHANGED') { try { ui.team = await api({ action: 'team' });ui.edit = ui.paying = null; } catch { /* the message below still holds */ } } if (ui.edit) ui.edit.problem = wording(e.code);ui.say = ui.edit ? '' : wording(e.code);paint();return false; }
  };
  const change = (b, x, say) => { const i = item(b);return runTeam({ action: 'save_item', item_id: i.id, version: i.version, ...x }, say); }, blank = (kind) => () => { ui.edit = { kind, amount_state: 'unchecked', owner_id: '' };ui.compose = ui.paying = null;ui.say = '';paint();host.querySelector('[name=title]')?.focus(); };
  const letter = (e) => { const id = e.closest('[data-mail]')?.dataset.mail, b = ui.box;return [...b.open, ...b.waiting, ...b.quiet, ...b.done].find((t) => t.id === id); };
  /** Change the inbox. A half-written answer stays unless the change was about that email. */
  const runInbox = async (body, say = '', done = false) => {
    try { const box = await api(body);keep();ui.box = box;ui.say = say;if (done) await settle();else paint();return true; }
    catch (e) { keep();if (e.code === 'ITEM_CHANGED') try { ui.box = await api({ action: 'inbox' }); } catch { /* the message below still holds */ } ui.say = wording(e.code);paint();return false; }
  };
  const tell = (b, x, say, done) => { const t = letter(b);return runInbox({ action: 'inbox_update', thread_id: t.id, version: t.version, ...x }, say, done); };
  const top = () => host.querySelector('h1')?.scrollIntoView?.({ block: 'start' });
  /** After one email is dealt with: the next one on a wide screen, the list on a phone. */
  const settle = async () => { host.querySelector('[data-form=mail]')?.remove();ui.mail = ui.letter = null;const next = ui.box[ui.tab][0];if (next && wide() && !ui.rules && ui.box.connection.status === 'active') { const opened = openMail(next, false);if (ui.say) top();return opened; }paint();if (ui.say) top(); };
  /** A half-written answer is kept while other email is read. */
  const stash = () => { keep();const m = ui.mail;if (m?.data) ui.drafts[m.id] = m.body; };
  const openMail = async (t, focus = true) => {
    stash();const m = ui.mail = { id: t.id, loading: true, body: '', cc: [], to: '' };ui.letter = t.id;paint();if (focus) { host.querySelector('.fdk-letter h2')?.focus?.({ preventScroll: true });if (!wide()) top(); }
    try { const d = await api({ action: 'inbox_open', thread_id: t.id });Object.assign(m, { data: d, body: ui.drafts[t.id] || d.draft || '', to: d.people[0]?.email || '' }); } catch (e) { m.problem = wording(e.code); }
    m.loading = false;if (ui.mail === m) paint();
  };
  const checkMail = async (quiet) => { keep();ui.busy = true;if (!quiet) ui.say = '';paint();ui.busy = false;
    try { const box = await api({ action: 'inbox_sort' }), { added = 0, left = 0 } = box;keep();ui.box = box;ui.say = added ? `${plural(added, 'new email')}.${left ? ` ${left} more to go. Check again in a minute.` : ''}` : quiet ? '' : 'Nothing new.'; }
    catch (e) { keep();if (!quiet || e.code !== 'JUST_SORTED') ui.say = wording(e.code); }
    if (ui.letter || !wide()) paint();else await settle(); };
  const teamOff = () => { ui.settings = false;ui.team = ui.edit = ui.paying = ui.compose = ui.item = ui.share = null; };
  const outcome = async (r, team) => { if (team) try { ui.team = await api({ action: 'team' }); } catch { /* the list shows again on the next visit */ } ui.say = r.status === 'sent' ? team ? 'Sent. It stays on the list until you finish it.' : 'Sent.' : r.status === 'unknown' ? 'We can’t tell if that was sent. Check your sent messages before trying again.' : 'That was not sent. ' + wording(r.error);v = r.today;paint(); };
  const acts = {
    m_sort: () => checkMail(false), m_open: (b) => { ui.say = '';return openMail(letter(b)); }, m_reply: () => { const a = host.querySelector('[data-form=mail] textarea');a?.scrollIntoView({ block: 'center' });a?.focus({ preventScroll: true }); }, m_list: () => { stash();ui.mail = ui.letter = null;ui.say = '';paint(); },
    m_tab: (b) => { stash();ui.tab = b.dataset.id;ui.say = '';return settle(); }, m_rules: () => { keep();ui.rules = true;ui.say = '';paint();top(); }, m_rules_off: () => { ui.rules = false;ui.say = '';return ui.letter ? paint() : settle(); },
    m_rule: (b) => runInbox({ action: 'inbox_rule', topic: b.dataset.topic || null, store: b.dataset.store || null, owner_id: b.dataset.id || null }, 'Saved.'),
    m_draft: async () => { keep();const m = ui.mail;if (m.wording) return;m.wording = true;m.problem = '';paint();let draft = null;try { draft = (await api({ action: 'inbox_draft', thread_id: m.id })).draft; } catch (e) { m.problem = wording(e.code); }if (ui.mail !== m) return;keep();m.wording = false;if (draft !== null) m.body = draft;paint();host.querySelector('[data-form=mail] textarea')?.focus(); },
    m_back: () => { ui.mail.check = null;ui.mail.problem = '';paint();host.querySelector('[data-form=mail] textarea')?.focus(); },
    m_copy: async () => { try { await navigator.clipboard.writeText(ui.mail.check.body);ui.say = 'Copied. Paste it into your answer in Gmail.'; } catch { ui.say = 'Select the text and copy it.'; }paint(); },
    m_send: async () => {
      const m = ui.mail;if (m.sending) return;m.sending = true;m.problem = '';paint();
      try { const r = await api({ action: 'inbox_send', message_id: m.check.id, fingerprint: m.check.fingerprint });if (r.status === 'sent') delete ui.drafts[m.id];ui.box = r.inbox;ui.say = r.status === 'sent' ? `Sent to ${m.check.label}.` : r.status === 'unknown' ? 'We can’t tell if that was sent. Look in the mailbox’s Sent folder before trying again.' : 'That was not sent. ' + wording(r.error);await settle(); }
      // No code means the answer was lost on the way, so the email may have gone out: never offer to send it again.
      catch (e) { m.sending = false;if (e.code) { m.problem = wording(e.code);paint(); } else { ui.mail = ui.letter = null;await runInbox({ action: 'inbox' });ui.say = 'The connection dropped. Look in the mailbox’s Sent folder before trying again.';paint(); } }
    },
    m_done: (b) => tell(b, { status: 'done' }, 'Moved to Done.', true), m_wait: (b) => tell(b, { status: 'waiting' }, 'Set aside until they answer.', true), m_reopen: (b) => tell(b, { status: 'open' }, 'Back on the list.', true), m_share: (b) => tell(b, { held: false }, 'It can go to anyone on the team now.'),
    m_off: () => runInbox({ action: 'inbox_disconnect' }, 'The shared inbox is disconnected. Your list stays.'),
    team: async () => { teamOff();ui.evening = false;if (!await runTeam({ action: 'team' })) return;host.querySelector('h1').focus(); }, settings: () => { teamOff();ui.settings = true;ui.evening = false;ui.say = '';paint(); },
    t_open: (b) => { ui.item = item(b).id;ui.edit = ui.paying = ui.compose = null;ui.say = '';paint();top();host.querySelector('[data-item] .fdk-acts button')?.focus({ preventScroll: true }); },
    t_bill: blank('bill'), t_todo: blank('todo'), t_close: () => { ui.edit = null;paint(); }, t_pay: (b) => { ui.paying = ui.item = item(b).id;ui.edit = ui.compose = null;paint();host.querySelector('[name=paid_on]')?.focus(); }, t_unpay: () => { ui.paying = null;paint(); },
    t_done: (b) => change(b, { status: 'done' }, 'Done. You can undo it under Finished.'), t_agree: (b) => change(b, { amount_state: 'agreed' }, 'Counted in what’s left to pay.'), t_take: (b) => change(b, { owner_id: ui.team.me }, 'It’s yours.'), t_reopen: (b) => change(b, { status: 'open' }, 'Back on the list.'),
    t_edit: (b) => { const i = item(b);ui.item = i.id;ui.edit = { ...i, item_id: i.id, amount: i.amount_cents ? (i.amount_cents / 100).toFixed(2) : '' };ui.compose = ui.paying = null;ui.say = '';paint();host.querySelector('[name=title]')?.focus(); },
    t_write: (b) => { const i = item(b), mail = i.contact_email || !live(v, 'slack');ui.item = i.id;ui.edit = ui.paying = null;ui.compose = { item_id: i.id, provider: mail ? 'google' : 'slack', to: mail ? i.contact_email || '' : '', label: mail ? i.contact_name || i.contact_email || '' : '', ...i.starter };ui.say = '';paint();(host.querySelector('[name=ask]') || host.querySelector('.fdk-send [name=body]'))?.focus(); },
    share: (b) => { const t = task(b);ui.at = t.id;ui.share = { id: t.id, title: t.title, due_on: t.due_on || '' };ui.compose = null;ui.say = '';paint();host.querySelector('[data-form=share] [name=title]')?.focus(); }, unshare: () => { ui.share = null;paint(); },
    start: () => { const back = ui.team;teamOff();ui.evening = false;ui.say = '';return back ? run({ action: 'view' }) : paint(); }, evening: () => { teamOff();ui.evening = true;ui.compose = null;ui.say = '';paint(); },
    brief: async () => { ui.busy = true;ui.say = '';paint();ui.busy = false;const ok = await run({ action: 'brief' });if (ok) host.querySelector('h1').focus(); },
    open: (b) => { ui.at = task(b).id;ui.compose = ui.share = null;ui.say = '';paint();top();host.querySelector('[data-task] .fdk-acts button')?.focus({ preventScroll: true }); },
    done: (b) => run({ action: 'update_task', task_id: task(b).id, status: 'done' }, 'Done. You can undo it under Wrap up.'), drop: (b) => run({ action: 'update_task', task_id: task(b).id, status: 'dismissed' }, 'Dropped. It won’t come back.'),
    tomorrow: (b) => run({ action: 'update_task', task_id: task(b).id, due_on: addDays(v.day, 1) }, 'Moved to tomorrow.'), reopen: (b) => run({ action: 'update_task', task_id: task(b).id, status: 'open' }),
    all_tomorrow: async () => { for (const t of [...v.first, ...v.more]) if (!await run({ action: 'update_task', task_id: t.id, due_on: addDays(v.day, 1) })) return;ui.say = 'Everything still open is set for tomorrow.';paint(); },
    reply: (b) => { const t = task(b);ui.at = t.id;ui.compose = { task_id: t.id, provider: t.reply.provider, to: t.reply.to, label: t.reply.label, subject: t.reply.subject, body: t.reply.text };ui.say = '';paint();host.querySelector('textarea')?.focus(); },
    write: () => { ui.compose = { provider: live(v, 'google') ? 'google' : 'slack', to: '', subject: '', body: '' };ui.say = '';paint();host.querySelector('.fdk-compose input')?.focus(); },
    service: (b) => { keep();const i = b.dataset.id === 'google' && ui.compose.item_id ? item(b) : null;ui.compose = { ...ui.compose, provider: b.dataset.id, to: i?.contact_email || '', label: i?.contact_name || '', found: [], find: '' };paint(); }, cancel: () => { ui.compose = null;paint(); },
    pick: (b) => { keep();ui.compose.to = b.dataset.id;ui.compose.label = b.dataset.label;paint(); }, unpick: () => { keep();ui.compose.to = '';paint(); },
    own_claude: () => run({ action: 'save_prefs', apps_access: 'send', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }), look: () => run({ action: 'view' }),
    copy_ask: async () => { try { await navigator.clipboard.writeText(SAY_THIS);ui.say = 'Copied. Paste it into Claude.'; } catch { ui.say = 'Select the text and copy it.'; }paint(); },
    connect: async (b) => { try { go((await api({ action: 'begin', provider: b.dataset.id })).url); } catch (e) { ui.say = wording(e.code);paint(); } }, disconnect: (b) => run({ action: 'disconnect', provider: b.dataset.id }, NAME[b.dataset.id] + ' is disconnected. Your list stays.'),
    approve: async (b) => { const m = v.messages.find((x) => x.id === b.closest('[data-message]').dataset.message);b.disabled = true;try { outcome(await api({ action: 'send_message', message_id: m.id, fingerprint: m.fingerprint })); } catch (e) { await run({ action: 'view' });ui.say = wording(e.code);paint(); } },
    discard: (b) => run({ action: 'discard_message', message_id: b.closest('[data-message]').dataset.message }), unperson: (b) => run({ action: 'remove_person', provider: b.dataset.provider, to: b.dataset.id }),
  };
  host.onclick = (e) => { const b = e.target.closest('button[data-act]');if (b && !b.disabled) return acts[b.dataset.act]?.(b); };
  host.onchange = (e) => { const a = e.target.dataset.act;if (a === 'm_owner') return tell(e.target, { owner_id: e.target.value || null }, e.target.value ? 'Handed over.' : 'Nobody has it now.');if (a === 'm_to') { keep();return paint(); }if (a === 'morning') return run({ action: 'save_prefs', morning_brief: e.target.checked, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }, 'Saved.');if (a === 'apps') return run({ action: 'save_prefs', apps_access: e.target.value }, 'Saved.'); };
  host.oninput = async (e) => {
    if (e.target.name !== 'find') return;const mine = ++find, query = e.target.value;if (query.length < 2) return;await new Promise((r) => setTimeout(r, 300));if (mine !== find) return;
    try { const { people } = await api({ action: 'find_people', query });if (mine !== find || !ui.compose) return;keep();ui.compose.found = people;paint();const i = host.querySelector('[name=find]');i?.focus();i?.setSelectionRange(i.value.length, i.value.length); } catch (x) { ui.say = wording(x.code);keep();paint(); }
  };
  host.onsubmit = async (e) => {
    e.preventDefault();const f = e.target, d = Object.fromEntries(new FormData(f));
    if (f.dataset.form === 'task') return run({ action: 'add_task', title: d.title, due_on: d.due_on || null }, 'Added.');
    if (f.dataset.form === 'person') return run({ action: 'add_person', provider: 'google', to: d.to });
    if (f.dataset.form === 'share') { keep();const s = ui.share;if (s.busy) return;s.busy = true;try { v = await api({ action: 'share_task', task_id: s.id, title: s.title, due_on: s.due_on || null });ui.share = null;ui.say = 'It’s on the team list now.'; } catch (x) { s.busy = false;s.problem = wording(x.code); } return paint(); }
    if (f.dataset.form === 'paid') return change(f, { status: 'done', paid_on: d.paid_on }, 'Saved as paid. You can undo it under Finished.');
    if (f.dataset.form === 'item') { keep();const { kind, item_id, version } = ui.edit;return runTeam({ action: 'save_item', kind, item_id, version, ...d }, item_id ? 'Saved.' : 'Added.'); }
    if (f.dataset.form === 'mail') {
      keep();const m = ui.mail;if (m.checking) return;if (/\[[^\]\n]{1,200}\]/.test(m.body)) { m.problem = 'Fill in the parts in [brackets] first.';return paint(); }
      m.checking = true;m.problem = '';try { m.check = (await api({ action: 'inbox_prepare', thread_id: m.id, newest: m.data.newest, to: m.to, cc: m.cc, body: m.body })).message; } catch (x) { m.problem = wording(x.code); }
      m.checking = false;if (ui.mail === m) { paint();host.querySelector('[data-act=m_send]')?.focus(); }return;
    }
    if (f.dataset.form === 'word') {
      keep();const c = ui.compose;if (c.wording) return;c.wording = true;c.problem = '';paint();
      try { const w = await api({ action: 'write_message', item_id: c.item_id, ask: c.ask, label: c.label });if (ui.compose !== c) return;keep();Object.assign(c, w, { wording: false }); } catch (x) { if (ui.compose !== c) return;keep();c.wording = false;c.problem = wording(x.code); }
      return paint();
    }
    keep();const c = ui.compose;if (c.sending) return;
    if (/\[[^\]\n]{1,80}\]/.test(c.body)) { c.problem = 'Fill in the parts in [brackets] first.';return paint(); }
    c.sending = true;f.querySelector('[type=submit]').disabled = true;
    try { const { message: m } = await api({ action: 'prepare_message', provider: c.provider, to: c.to, label: c.label || c.to, subject: c.subject, body: c.body, task_id: c.task_id, item_id: c.item_id }), r = await api({ action: 'send_message', message_id: m.id, fingerprint: m.fingerprint });ui.compose = null;await outcome(r, !!c.item_id); }
    // If the answer itself was lost, the message may have gone out: show what the server knows instead of offering to send again.
    catch (x) { c.sending = false;if (x.code) { c.problem = wording(x.code);paint(); } else { ui.compose = null;await run({ action: 'view' });ui.say = 'The connection dropped. Check your sent messages before trying again.';paint(); } }
  };
  const load = async () => {
    if (!v && !ui.box) host.innerHTML = `<div class="fdk"><p role="status">${email ? 'Opening your email…' : 'Loading your day…'}</p></div>`;
    try {
      if (!email) { v = await api({ action: 'view' });if (ui.team) ui.team = await api({ action: 'team' });return paint(); }
      ui.box = await api({ action: 'inbox' });if (ui.letter && !boxOf(ui.box, ui.letter)) ui.letter = ui.mail = null;
      const on = ui.box.connection.status === 'active';if (on && !(Date.now() - Date.parse(ui.box.sorted_at) < 5 * 6e4)) return await checkMail(true);if (ui.letter || !on) paint();else await settle();
    } catch (e) { host.innerHTML = `<div class="fdk"><p role="alert">${E(wording(e.code))}</p></div>`; }
  };
  /** Another page asks for one email: show that one, not the next in line. */
  const openLetter = async (id) => { ui.rules = false;ui.letter = id;ui.mail = null;await load();const k = ui.box && boxOf(ui.box, id);if (k) { ui.tab = k;await openMail(ui.box[k].find((t) => t.id === id)); } };
  if (v) paint();return { load, ui, openLetter };
}

// ---------- wallet.html: Today and Email above the other pages, only where they are switched on for this person ----------
function attach() {
  const main = document.querySelector('#view-wallet .main'), nav = document.getElementById('release-nav');if (!main || !nav) return;
  const asked = new URLSearchParams(location.search), wanted = asked.has('email') ? 'email' : asked.has('today') ? 'today' : null, isDemo = [asked.get('email'), asked.get('today')].includes('demo'), api = isDemo ? demo() : network, person = () => typeof ME === 'undefined' ? null : ME?.id || null;
  let on = null, busy = false, landing = wanted; // a link to one of these pages wins over the wallet's own first page, until the person clicks something
  for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, () => { landing = null; }, { capture: true, once: true });
  const mark = (route) => { for (const p of on.pages) { p.button.classList.toggle('active', route === p.route);p.button.setAttribute('aria-current', route === p.route ? 'page' : 'false'); } };
  const at = (route) => on?.pages.find((p) => p.route === route) || on?.pages[0], jump = () => document.getElementById('ux-jump');
  const old = window.switchTab;window.switchTab = function (route, ...a) {
    if (['today', 'email'].includes(route)) route = at(route)?.route || 'dashboard';if (on && landing && route === 'dashboard') route = at(landing).route;
    old(route, ...a);if (!on) return;mark(route);const p = on.pages.find((x) => x.route === route), ui = p?.view.ui;if (p && !ui.compose && !ui.edit && !ui.mail?.body && !ui.mail?.check) p.view.load();
  };
  const off = () => { for (const p of on.pages) { p.page.remove();p.button.remove();p.option.remove(); }on = null; };
  const add = (route, label, options) => {
    const page = document.createElement('div'), button = document.createElement('button'), option = new Option(label, route);page.className = 'page';page.id = 'page-' + route;main.append(page);button.type = 'button';button.className = 'nav-item release-nav';button.dataset.page = route;button.innerHTML = `<span>${label}</span>`;button.onclick = () => window.switchTab(route);
    jump()?.prepend(option);return { route, page, button, option, view: mount(page, { api, isDemo, ...options }) };
  };
  const check = async () => {
    const who = person();if (on && on.who !== who) off(); // signed out, or someone else signed in: nothing of theirs stays on screen
    if (on) return place();if (busy || !who) return;busy = true;let first = null;try { first = await api({ action: 'view' }); } catch { /* not switched on for this person */ }
    busy = false;if (!first || person() !== who) return;
    // A login several people use has no Today: there is nothing personal to show, and nothing personal can be connected.
    const pages = [...(first.inbox ? [add('email', 'Email', { email: true, wide: () => matchMedia('(min-width:901px)').matches })] : []), ...(first.shared ? [] : [add('today', 'Today', { first })])];if (!pages.length) return;
    on = { who, pages: pages.reverse() };place();if (landing) window.switchTab(landing);
  };
  window.FranDesk.openMail = (id) => { const p = on?.pages.find((x) => x.route === 'email');if (!p) return;landing = null;p.view.ui.letter = id;p.view.ui.mail = null;window.switchTab('email');p.view.openLetter(id); };
  /** Home stays first in the menu; these sit right under it. */
  const place = () => { const b = on.pages.map((p) => p.button), home = nav.querySelector('[data-page=home]');if (home && !home.hidden && !nav.hidden) { if (home.nextElementSibling !== b[0]) home.after(...b); } else if (nav.hidden) on.pages.forEach((p) => nav.before(p.button));else if (nav.firstChild !== on.pages[0].button) nav.prepend(...on.pages.map((p) => p.button)); };
  window.FranDesk.place = () => { if (on) place(); };
  window.addEventListener('fran:location', () => setTimeout(check));
}
window.FranDesk = { mount, demo, api: network, core: { html, readable, emailHtml, due, addDays, wording, teamHead, inboxHead } };attach();
})();
