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
  NO_TEAM: 'You’re not on a team list yet.', ITEM_CHANGED: 'Someone else changed this a moment ago, so your change wasn’t saved. This is the latest.', ITEM_NOT_FOUND: 'That is no longer on the team list.', ALREADY_ON_TEAM_LIST: 'That is already on the team list.', OWNER_NOT_ON_TEAM: 'That person is not on this team.',
  AMOUNT_INVALID: 'Check the amount. Use a figure like 1,250.00, or leave it empty.', CONTACT_EMAIL_INVALID: 'Check the email address.', TASK_TITLE_MISSING: 'Say what it is first.', PAID_DATE_MISSING: 'Add the day it was paid.', PAID_DATE_IN_FUTURE: 'The paid date can’t be in the future.',
  WORDING_LIMIT_REACHED: 'That’s all the help with wording for today. You can still write it yourself.', DRAFT_UNAVAILABLE: 'The wording could not be written just now. You can still write it yourself.', SAY_WHAT_YOU_WANT: 'Say in a few words what you want to tell them.',
  NO_INBOX: 'You’re not on a shared inbox yet.', LEADS_ONLY: 'Only a lead can do that.', EMAIL_NOT_FOUND: 'That email isn’t on your list any more.', HELD_EMAIL: 'This email is private to leads, so Claude won’t write the answer. You can write it yourself.', JUST_SORTED: 'New email was checked a moment ago.',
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
/** One task is open at a time; the others are a single line each, so the list never reads as a wall of buttons. */
function taskHtml(t, v, ui, now) {
  const tag = due(t.due_on, v.day), open = t.id === now, name = `${E(t.title)}${tag ? ` <i class="${tag === 'Overdue' ? 'fdk-late' : ''}">${E(tag)}</i>` : ''}`;
  if (!open && !ui.evening) return `<li data-task="${E(t.id)}"><button type="button" class="fdk-row" data-act="open"><h3>${name}</h3></button></li>`;
  const from = t.source_label ? (NAME[t.source] ? NAME[t.source] + ' · ' : '') + (t.source_url ? `<a href="${E(t.source_url)}" target="_blank" rel="noopener noreferrer">${E(t.source_label)}</a>` : E(t.source_label)) : 'Added by hand';
  const reply = t.reply && !ui.evening, writing = ui.compose?.task_id === t.id;
  return `<li data-task="${E(t.id)}"><h3>${name}</h3>${ui.evening ? '' : `<p>${from}</p>${t.quote ? `<blockquote>${E(t.quote)}</blockquote>` : ''}`}
    ${ui.share?.id === t.id ? shareHtml(ui.share) : writing ? composeHtml(ui, v) : `<div class="fdk-acts">${reply ? btn('reply', 'Reply', 'fdk-main') : ''}${btn('done', 'Done', reply || ui.evening ? '' : 'fdk-main')}${btn('tomorrow', 'Tomorrow', 'fdk-quiet')}${btn('drop', 'Drop', 'fdk-quiet')}${v.team && !ui.evening ? btn('share', 'Give to team', 'fdk-quiet') : ''}</div>`}</li>`;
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
function itemHtml(i, t, v, ui, now) {
  const tag = i.status === 'done' ? '' : due(i.due_on, t.day), late = tag === 'Overdue', bill = i.kind === 'bill', amount = bill ? i.amount_cents ? money(i.amount_cents) : 'No amount yet' : '', name = `${E(i.title)}${tag ? ` <i class="${late ? 'fdk-late' : ''}">${E(tag)}</i>` : ''}`;
  const owner = t.people.find((p) => p.id === i.owner_id)?.name, line = [amount, i.store, owner ? (i.owner_id === t.me ? 'Yours' : owner) : 'Nobody has this yet'].filter(Boolean).map(E).join(' · ');
  if (i.id !== now) return `<li data-item="${E(i.id)}"><button type="button" class="fdk-row" data-act="t_open"><h3>${name}</h3><p>${line}</p></button></li>`;
  if (ui.edit?.item_id === i.id) return `<li data-item="${E(i.id)}">${editHtml(ui.edit, t)}</li>`;
  const facts = [bill && i.vendor, bill && i.invoice_no && 'Invoice ' + i.invoice_no, bill && STATE[i.amount_state], i.status === 'waiting' && 'Waiting on someone'].filter(Boolean).map(E).join(' · ');
  const from = i.source_url ? `<p>From <a href="${E(i.source_url)}" target="_blank" rel="noopener noreferrer">${E(i.source_label || NAME[i.source] || 'the source')}</a></p>` : '', wrote = i.wrote ? `<p>${E(i.wrote.by)} wrote to ${E(i.wrote.to)} on ${E(new Date(i.wrote.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}.</p>` : '';
  const settled = !bill || i.amount_state === 'agreed' && i.amount_cents, acts = ui.paying === i.id
    ? `<form class="fdk-compose" data-form="paid"><label>Paid on<input type="date" name="paid_on" required max="${E(t.day)}" value="${E(t.day)}"></label><p>This keeps a record for the team. FranWallet doesn’t move any money.</p><div class="fdk-acts"><button class="fdk-btn fdk-main">Save as paid</button>${btn('t_unpay', 'Cancel', 'fdk-quiet')}</div></form>`
    : ui.compose?.item_id === i.id ? composeHtml(ui, v) : `<div class="fdk-acts">${settled ? bill ? btn('t_pay', 'Mark paid', 'fdk-main') : btn('t_done', 'Done', 'fdk-main') : ''}${btn('t_write', 'Write about it', settled ? '' : 'fdk-main')}${!settled && i.amount_cents ? btn('t_agree', 'Amount is right') : ''}${i.owner_id ? '' : btn('t_take', 'I’ll take it', 'fdk-quiet')}${btn('t_edit', 'Edit', 'fdk-quiet')}</div>`;
  return `<li data-item="${E(i.id)}"><h3>${name}</h3><p>${line}</p>${facts ? `<p>${facts}</p>` : ''}${i.notes ? `<p class="fdk-body">${E(i.notes)}</p>` : ''}${from}${wrote}${acts}</li>`;
}
function editHtml(e, t) {
  const bill = e.kind === 'bill', field = (name, label, x = '') => `<label>${label}<input name="${name}" value="${E(e[name])}" autocomplete="off" ${x}></label>`, pick = (name, label, all) => `<label>${label}<select name="${name}">${all.map(([k, l]) => `<option value="${E(k)}" ${String(e[name] ?? '') === k ? 'selected' : ''}>${E(l)}</option>`).join('')}</select></label>`;
  return `<form class="fdk-compose" data-form="item">${field('title', bill ? 'What is it for?' : 'What needs doing?', 'required maxlength="200"')}
    <div class="fdk-two">${bill ? field('vendor', 'Who gets paid?', 'maxlength="120"') + field('amount', 'Amount', 'inputmode="decimal" placeholder="Leave empty if not known"') : ''}${field('due_on', bill ? 'Pay by' : 'Due', 'type="date"')}${pick('owner_id', 'Who has it?', [['', 'Nobody yet'], ...t.people.map((p) => [p.id, p.name])])}</div>
    ${bill ? pick('amount_state', 'Is the amount right?', [['unchecked', 'Not checked yet'], ['agreed', 'Yes, we owe this'], ['disputed', 'No, we dispute it']]) : ''}
    <details ${e.item_id ? 'open' : ''}><summary>More details</summary><div class="fdk-two">${field('store', 'Store', 'maxlength="80"')}${bill ? field('invoice_no', 'Invoice number', 'maxlength="60"') : ''}${field('contact_name', 'Who to write to', 'maxlength="120"')}${field('contact_email', 'Their email', 'type="email"')}${e.item_id ? pick('status', 'Status', [['open', 'Open'], ['waiting', 'Waiting on someone'], ['dropped', 'Take it off the list']]) : ''}</div><label>Notes<textarea name="notes" rows="3" maxlength="1000">${E(e.notes)}</textarea></label></details>
    <p class="fdk-problem" role="alert">${E(e.problem)}</p><div class="fdk-acts"><button class="fdk-btn fdk-main">${e.item_id ? 'Save' : bill ? 'Add bill' : 'Add to-do'}</button>${btn('t_close', 'Cancel', 'fdk-quiet')}</div></form>`;
}
/** One next step on top. Everything else is folded, with its count, until the person opens it. */
function teamHtml(t, v, ui) {
  const now = t.items.some((i) => i.id === ui.item) ? ui.item : t.next, first = t.items.find((i) => i.id === t.next), rest = t.items.filter((i) => i.id !== t.next), list = (is) => `<ul>${is.map((i) => itemHtml(i, t, v, ui, now)).join('')}</ul>`;
  const fold = (key, label, is) => is.length ? `<details class="fdk-more" data-open="${key}" ${ui.open[key] || is.some((i) => i.id === ui.item) ? 'open' : ''}><summary>${label} · ${is.length}</summary><div class="fdk-card">${list(is)}</div></details>` : '';
  const at = (kind) => rest.filter((i) => i.status === 'open' && i.kind === kind), adding = ui.edit && !ui.edit.item_id;
  return `<section class="fdk-card"><h2>${first ? 'First' : 'Nothing here needs you'}</h2>${first ? list([first]) : '<p>What’s left is with someone else, or waiting on an answer.</p>'}${adding ? editHtml(ui.edit, t) : `<div class="fdk-acts">${btn('t_bill', 'Add a bill', 'fdk-quiet')}${btn('t_todo', 'Add a to-do', 'fdk-quiet')}</div>`}</section>
    ${fold('bills', 'Bills', at('bill'))}${fold('todos', 'To-dos', at('todo'))}${fold('waiting', 'Waiting on someone', rest.filter((i) => i.status === 'waiting'))}
    ${t.ended.length ? `<details class="fdk-more" data-open="ended" ${ui.open.ended ? 'open' : ''}><summary>Finished in the last week · ${t.ended.length}</summary><div class="fdk-card"><ul class="fdk-done">${t.ended.map((i) => `<li data-item="${E(i.id)}"><span>${E(i.title)}${i.paid_on ? ` · paid ${E(shortDay(i.paid_on))}` : i.status === 'dropped' ? ' · taken off' : ''}</span> ${btn('t_reopen', 'Undo', 'fdk-quiet')}</li>`).join('')}</ul></div></details>` : ''}`;
}
/** Only agreed amounts make the headline. What isn't settled is said next to it, never added in. */
function teamHead({ totals: s, full }) {
  const head = s.agreed ? `${money(s.agreed_cents)} to pay${s.late ? s.late_cents === s.agreed_cents ? ', all of it late' : `, ${money(s.late_cents)} of it late` : ''}` : 'No agreed bills to pay', more = [s.unsettled && `${plural(s.unsettled, 'more bill')} not settled yet (${money(s.unsettled_cents)})`, s.no_amount && `${plural(s.no_amount, 'bill')} with no amount`, full === false && 'more on the list than this page can add up'].filter(Boolean);
  return [head, more.length ? 'Not counted: ' + more.join(', ') + '.' : ''];
}

// ---------- the shared inbox: one next email, and nothing goes out until a person has read exactly what will be sent ----------
const TOPIC = { landlord: 'Landlord', vendor: 'Vendor', insurance: 'Insurance', corporate: 'Corporate', marketing: 'Marketing', staff: 'Staff', money: 'Money', other: 'Other' };
const HOLD = { legal: 'This looks like a legal email', lender: 'This looks like a lender email', staff: 'This is about someone on staff', personal: 'This looks personal', security: 'This is a sign-in or security email', unsorted: 'Claude couldn’t sort this one' };
const when = (at) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function mailHtml(t, b, ui, now) {
  const tag = ['open', 'waiting'].includes(t.status) ? due(t.due_on, b.day) : '', name = `${E(t.title)}${tag ? ` <i class="${tag === 'Overdue' ? 'fdk-late' : ''}">${E(tag)}</i>` : ''}`, owner = b.people.find((p) => p.id === t.owner_id);
  const line = [t.from, t.store, t.held ? 'Leads only' : owner ? owner.id === b.me ? 'Yours' : owner.name : 'Nobody has this yet'].filter(Boolean).map(E).join(' · ');
  if (t.id !== now) return `<li data-mail="${E(t.id)}"><button type="button" class="fdk-row" data-act="m_pick"><h3>${name}</h3><p>${line}</p></button></li>`;
  const m = ui.mail?.id === t.id ? ui.mail : null, sent = b.replies.find((x) => x.thread_id === t.id && x.status === 'sent');
  const give = b.lead ? `<label class="fdk-give">Who has it?<select data-act="m_owner"><option value="">Nobody yet</option>${b.people.map((p) => `<option value="${E(p.id)}" ${p.id === t.owner_id ? 'selected' : ''}>${E(p.id === b.me ? 'You' : p.name)}</option>`).join('')}</select></label>` : '';
  const acts = t.status === 'done' ? btn('m_reopen', 'Put it back', 'fdk-quiet') : `${m ? '' : btn('m_open', 'Open email', 'fdk-main')}${btn('m_done', 'Done', 'fdk-quiet')}${t.status === 'open' ? btn('m_wait', 'Waiting on them', 'fdk-quiet') : btn('m_reopen', 'Back to open', 'fdk-quiet')}`;
  return `<li data-mail="${E(t.id)}"><h3>${name}</h3><p>${line}</p><p>${E(t.subject)} · ${E(when(t.at))}</p>${t.held ? `<p class="fdk-note">${HOLD[t.held] || 'This is private'}, so only leads can see it. ${b.lead && t.held !== 'security' ? btn('m_share', 'It’s fine to share', 'fdk-quiet') : ''}</p>` : ''}${sent ? `<p>${E(sent.approved_by || 'Someone')} answered ${E(sent.label)} on ${E(when(sent.approved_at))}.</p>` : ''}
    ${m ? openHtml(m, t, b) : ''}<div class="fdk-acts">${acts}</div>${m || t.status === 'done' || t.held ? '' : give}</li>`;
}
/** The conversation as it is in the mailbox right now, then the answer. */
function openHtml(m, t, b) {
  if (m.loading) return '<p role="status">Opening the email…</p>';if (!m.data) return `<p class="fdk-problem" role="alert">${E(m.problem)}</p>`;
  const d = m.data, one = (x) => `<div class="fdk-mail"><p><b>${E(x.mine ? b.address : x.from)}</b> · ${E(when(x.at))}${x.forwarded_by ? ` · forwarded by ${E(x.forwarded_by)}` : ''}</p>${x.note ? `<p class="fdk-note">${E(x.forwarded_by)} wrote: ${E(x.note)}</p>` : ''}<p class="fdk-body">${E(x.text)}</p></div>`, all = d.messages, old = all.slice(0, -1);
  const link = /^https:\/\//.test(d.url || '') ? `<p><a href="${E(d.url)}" target="_blank" rel="noopener noreferrer">Open in Gmail</a></p>` : '';
  return `${old.length ? `<details><summary>${plural(old.length, 'earlier message')}</summary>${old.map(one).join('')}</details>` : ''}${all.length ? one(all.at(-1)) : ''}${link}${answerHtml(m, t, b)}`;
}
function answerHtml(m, t, b) {
  const d = m.data;if (!d.people.length) return '<p>This came from an address that doesn’t take replies.</p>';
  if (m.check) {
    const x = m.check, self = b.sending === 'self';
    return `<div class="fdk-compose"><h2>This is exactly what will be sent</h2><p>From <b>${E(b.address)}</b><br>To <b>${E(x.label)}</b>${x.label === x.to ? '' : ` (${E(x.to)})`}${x.cc.length ? `<br>Copy to <b>${x.cc.map(E).join(', ')}</b>` : ''}<br>Subject <b>${E(x.subject)}</b></p><p class="fdk-mail fdk-body">${E(x.body)}</p>${b.sending === 'off' ? '<p class="fdk-note">Sending from this inbox isn’t switched on yet. You can copy the answer and send it from Gmail.</p>' : self ? '<p class="fdk-note">During the trial, this inbox can answer only you.</p>' : ''}<p class="fdk-problem" role="alert">${E(m.problem)}</p>
      <div class="fdk-acts">${b.sending === 'off' ? btn('m_copy', 'Copy the answer', 'fdk-main') : btn('m_send', m.sending ? 'Sending…' : 'Send from ' + E(b.address), 'fdk-main', m.sending ? 'disabled' : '')}${btn('m_back', 'Change it', 'fdk-quiet', m.sending ? 'disabled' : '')}</div></div>`;
  }
  const others = d.people.filter((p) => p.email !== m.to), open = /\[[^\]\n]{1,200}\]/.test(m.body);
  return `<form class="fdk-compose" data-form="mail">${d.people.length > 1 ? `<label>To<select name="to" data-act="m_to">${d.people.map((p) => `<option value="${E(p.email)}" ${p.email === m.to ? 'selected' : ''}>${E(p.label === p.email ? p.email : `${p.label} (${p.email})`)}</option>`).join('')}</select></label>` : `<p class="fdk-to">To <b>${E(d.people[0].label)}</b></p>`}
    ${others.length ? `<details ${m.cc.length ? 'open' : ''}><summary>Send a copy to others in this conversation</summary>${others.map((p) => `<label class="fdk-check"><input type="checkbox" name="cc" value="${E(p.email)}" ${m.cc.includes(p.email) ? 'checked' : ''}> ${E(p.label)}</label>`).join('')}</details>` : ''}
    <label>Your answer<textarea name="body" rows="7" maxlength="8000" required>${E(m.body)}</textarea></label>${open ? '<p class="fdk-note">Fill in the parts in [brackets] before you send.</p>' : ''}<p class="fdk-problem" role="alert">${E(m.problem)}</p>
    <div class="fdk-acts">${m.body || t.held ? '' : btn('m_draft', m.wording ? 'Writing…' : 'Write it for me', 'fdk-main', m.wording ? 'disabled' : '')}<button class="fdk-btn ${m.body || t.held ? 'fdk-main' : ''}">Check before sending</button>${m.body && !t.held ? btn('m_draft', m.wording ? 'Writing…' : 'Write it again', 'fdk-quiet', m.wording ? 'disabled' : '') : ''}</div></form>`;
}
function rulesHtml(b, ui) {
  const who = (id) => id === b.me ? 'You' : b.people.find((p) => p.id === id)?.name || 'Nobody', pick = (name, label, all) => `<label>${label}<select name="${name}">${all.map(([k, l]) => `<option value="${E(k)}">${E(l)}</option>`).join('')}</select></label>`;
  return `<details class="fdk-more" data-open="rules" ${ui.open.rules ? 'open' : ''}><summary>Who gets what</summary>${b.rules.length ? `<ul class="fdk-accounts">${b.rules.map((r) => `<li><div><b>${E([r.topic ? TOPIC[r.topic] : 'Everything', r.store && 'for ' + r.store].filter(Boolean).join(' '))}</b><p>${E(who(r.owner_id))}</p></div>${btn('m_unrule', 'Remove', 'fdk-quiet', `data-topic="${E(r.topic || '')}" data-store="${E(r.store || '')}"`)}</li>`).join('')}</ul>` : '<p>No rules yet, so new email waits for a lead to hand it out.</p>'}
    <form class="fdk-compose" data-form="rule"><div class="fdk-two">${pick('topic', 'Kind of email', [['', 'Any kind'], ...b.topics.map((t) => [t, TOPIC[t] || t])])}${pick('store', 'Store', [['', 'Any store'], ...b.stores.map((x) => [x, x])])}${pick('owner_id', 'Goes to', b.people.map((p) => [p.id, p.id === b.me ? 'You' : p.name]))}</div><div class="fdk-acts"><button class="fdk-btn">Add rule</button></div></form>
    ${b.connection.status === 'active' ? `<div class="fdk-acts">${btn('m_off', 'Disconnect ' + E(b.address), 'fdk-quiet')}</div>` : ''}</details>`;
}
function inboxHtml(b, ui) {
  if (b.connection.status !== 'active' && !b.open.length) return `<section class="fdk-card"><h2>${b.connection.status === 'not_connected' ? 'Connect the shared inbox' : 'The shared inbox needs a new sign-in'}</h2>${b.lead ? `<p>Sign in to Google as ${E(b.address)}. FranWallet reads new email there and puts each one on someone’s list. Nothing is sent until one of you approves it.</p><div class="fdk-acts">${btn('connect', 'Connect ' + E(b.address), 'fdk-main', 'data-id="inbox"')}</div>` : '<p>A lead has to connect it first.</p>'}</section>${b.lead ? rulesHtml(b, ui) : ''}`;
  const every = [...b.open, ...b.waiting, ...b.quiet, ...b.done], now = every.some((t) => t.id === ui.letter) ? ui.letter : b.next, first = b.open.find((t) => t.id === b.next), rest = b.open.filter((t) => t.id !== b.next), list = (ts) => `<ul>${ts.map((t) => mailHtml(t, b, ui, now)).join('')}</ul>`;
  const fold = (key, label, ts) => ts.length ? `<details class="fdk-more" data-open="${key}" ${ui.open[key] || ts.some((t) => t.id === ui.letter) ? 'open' : ''}><summary>${label} · ${ts.length}</summary><div class="fdk-card">${list(ts)}</div></details>` : '';
  const trouble = b.replies.filter((x) => ['failed', 'unknown'].includes(x.status));
  return `${b.connection.status === 'active' ? '' : `<p class="fdk-note">New email isn’t coming in. ${b.lead ? btn('connect', 'Connect ' + E(b.address), '', 'data-id="inbox"') : 'A lead has to sign in again.'}</p>`}${b.last_error ? '<p class="fdk-note">The last check for new email didn’t finish. Nothing was lost. Check again in a few minutes.</p>' : ''}
    ${trouble.map((x) => `<p class="fdk-note">${x.status === 'unknown' ? `The answer to ${E(x.label)} may have been sent. Look in the mailbox’s Sent folder before writing again.` : `The answer to ${E(x.label)} was not sent.`}</p>`).join('')}
    <section class="fdk-card"><h2>${first ? 'First' : 'No email needs you'}</h2>${first ? list([first]) : '<p>New email shows up here when it needs someone.</p>'}</section>
    ${fold('m_yours', 'Yours', rest.filter((t) => t.owner_id === b.me && !t.held))}${fold('m_none', 'Nobody has these yet', rest.filter((t) => !t.owner_id && !t.held))}${fold('m_held', 'Held for leads', rest.filter((t) => t.held))}${fold('m_others', 'With someone else', rest.filter((t) => t.owner_id && t.owner_id !== b.me && !t.held))}${fold('m_wait', 'Waiting on an answer', b.waiting)}${fold('m_quiet', 'Nothing to do', b.quiet)}${fold('m_done', 'Finished in the last week', b.done)}
    ${b.lead ? rulesHtml(b, ui) : ''}`;
}
const inboxHead = (b) => b.connection.status === 'not_connected' ? 'One inbox for the whole team' : b.open.length ? `${plural(b.open.length, 'email')} to handle` : 'The inbox is clear';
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
  const team = v.team?.next && !ui.evening ? `<button type="button" class="fdk-team" data-act="team"><span>Next for you on the team list</span><b>${E(v.team.next.title)}</b></button>` : '';
  const sent = v.messages.filter((m) => m.status === 'sent' && m.sent_at && new Date(m.sent_at).toDateString() === new Date().toDateString()).length;
  const wrap = `<section class="fdk-card"><h2>Finished today</h2>${v.done_today.length ? `<ul class="fdk-done">${v.done_today.map((t) => `<li data-task="${E(t.id)}">${E(t.title)} ${btn('reopen', 'Undo', 'fdk-quiet')}</li>`).join('')}</ul>` : '<p>Nothing checked off yet.</p>'}${sent ? `<p>${sent} message${sent > 1 ? 's' : ''} sent.</p>` : ''}</section>
    <section class="fdk-card"><h2>${open.length ? 'Still open' : 'Nothing left open'}</h2>${open.length ? list(open) + `<div class="fdk-acts">${btn('all_tomorrow', 'Move all to tomorrow', 'fdk-main')}</div>` : '<p>You’re done for today.</p>'}</section>`;
  const onTeam = ui.team || ui.box, box = ui.box, [head, apart] = box ? [inboxHead(box), box.connection.status === 'active' ? `${box.address}${box.sorted_at ? ' · checked ' + when(box.sorted_at) : ''}` : ''] : onTeam ? teamHead(onTeam) : [];
  return `<div class="fdk ph-no-capture"><header><p>${E(dayText(v.day))}${ui.demo ? ' · Made-up example. Nothing here is sent.' : ''}</p><h1 tabindex="-1">${E(onTeam ? head : ui.evening ? 'Close out the day' : v.brief?.headline || (some ? 'Ready when you are' : 'Start your day here'))}</h1>${apart ? `<p class="fdk-apart">${E(apart)}</p>` : ''}
    <div class="fdk-bar"><div class="fdk-seg" role="group" aria-label="View"><button type="button" data-act="start" aria-pressed="${!ui.evening && !onTeam}">Start the day</button>${v.team ? `<button type="button" data-act="team" aria-pressed="${!!ui.team}">Team list</button>` : ''}${v.inbox ? `<button type="button" data-act="inbox" aria-pressed="${!!box}">Inbox</button>` : ''}<button type="button" data-act="evening" aria-pressed="${!!ui.evening && !onTeam}">Wrap up</button></div>${some && v.brief_here !== false && !ui.evening && !onTeam ? btn('brief', ui.busy ? 'Reading your messages…' : v.brief ? 'Refresh' : 'Get my brief', v.brief ? 'fdk-quiet' : 'fdk-main', ui.busy ? 'disabled' : '') : ''}${box?.connection.status === 'active' ? btn('m_sort', ui.busy ? 'Checking…' : 'Check for new email', 'fdk-quiet', ui.busy ? 'disabled' : '') : ''}${!onTeam && (live(v, 'google') || live(v, 'slack')) ? btn('write', 'New message', 'fdk-quiet') : ''}</div></header>
    <p class="fdk-say" role="status">${E(ui.say)}</p>${failed.length && !ui.evening && !onTeam ? `<p class="fdk-note">${E(failed.join(' and '))} couldn’t be read, so this brief may be missing something.</p>` : ''}${lapsed.map((c) => `<p class="fdk-note">${NAME[c.provider]} needs you to sign in again. ${btn('connect', 'Sign in', '', `data-id="${c.provider}"`)}</p>`).join('')}
    ${box ? inboxHtml(box, ui) + '</div>' : onTeam ? teamHtml(onTeam, v, ui) + '</div>' : `${ui.compose && !ui.compose.task_id ? `<section class="fdk-card"><h2>New message</h2>${composeHtml(ui, v)}</section>` : ''}${waitingHtml(v)}${ui.evening ? wrap : (some || lapsed.length || v.brief ? '' : startHtml(v)) + start + team}${accountsHtml(v, ui)}</div>`}`;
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
  const inboxView = () => { const open = mails.filter((m) => m.status === 'open' && m.needs !== 'nothing').sort((p, q) => String(p.due_on || '9').localeCompare(String(q.due_on || '9')));return JSON.parse(JSON.stringify({ day, address: 'office@stores.example', name: 'Sample stores', lead: true, me: 'me', sending: 'on', sorted_at: checked, last_error: null, connection: { status: 'active', can_read: true, can_send: true }, next: (open.find((m) => m.owner_id === 'me') || open[0])?.id || null, open, waiting: mails.filter((m) => m.status === 'waiting'), quiet: mails.filter((m) => m.status === 'open' && m.needs === 'nothing'), done: mails.filter((m) => m.status === 'done'), replies, people: [{ id: 'me', name: 'You', lead: true }, { id: 'ben', name: 'Ben' }], rules, stores: ['Northside', 'Lakeview'], topics: Object.keys(TOPIC) })); };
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
function mount(host, { api = network, isDemo = false, go = (u) => location.assign(u), first = null } = {}) {
  let v = first, find = 0;const ui = { open: {}, evening: false, compose: null, say: '', demo: isDemo, at: null, busy: false, team: null, item: null, edit: null, paying: null, share: null, box: null, letter: null, mail: null };
  const paint = () => { host.innerHTML = html(v, ui); }, keep = () => { const f = host.querySelector('[data-form=send]');if (f && ui.compose) for (const k of ['to', 'subject', 'body', 'find']) if (f.elements[k]) ui.compose[k] = f.elements[k].value;const w = host.querySelector('[data-form=word]');if (w && ui.compose) ui.compose.ask = w.elements.ask.value;const e = host.querySelector('[data-form=item]');if (e && ui.edit) Object.assign(ui.edit, Object.fromEntries(new FormData(e)));const s = host.querySelector('[data-form=share]');if (s && ui.share) Object.assign(ui.share, Object.fromEntries(new FormData(s)));const m = host.querySelector('[data-form=mail]');if (m && ui.mail) { ui.mail.body = m.elements.body.value;if (m.elements.to) ui.mail.to = m.elements.to.value;ui.mail.cc = new FormData(m).getAll('cc').filter((x) => x !== ui.mail.to); } };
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
    try { const box = await api(body);keep();ui.box = box;if (done) ui.mail = ui.letter = null;ui.say = say;paint();return true; }
    catch (e) { keep();if (e.code === 'ITEM_CHANGED') try { ui.box = await api({ action: 'inbox' }); } catch { /* the message below still holds */ } ui.say = wording(e.code);paint();return false; }
  };
  const tell = (b, x, say, done) => { const t = letter(b);return runInbox({ action: 'inbox_update', thread_id: t.id, version: t.version, ...x }, say, done); };
  const teamOff = () => { ui.box = ui.mail = ui.letter = ui.team = ui.edit = ui.paying = ui.compose = ui.item = ui.share = null; };
  const outcome = async (r, team) => { if (team) try { ui.team = await api({ action: 'team' }); } catch { /* the list shows again on the next visit */ } ui.say = r.status === 'sent' ? team ? 'Sent. It stays on the list until you finish it.' : 'Sent.' : r.status === 'unknown' ? 'We can’t tell if that was sent. Check your sent messages before trying again.' : 'That was not sent. ' + wording(r.error);v = r.today;paint(); };
  const acts = {
    inbox: async () => { teamOff();ui.evening = false;if (await runInbox({ action: 'inbox' })) host.querySelector('h1').focus(); },
    m_sort: async () => { keep();ui.busy = true;ui.say = '';paint();ui.busy = false;if (await runInbox({ action: 'inbox_sort' })) { const { added = 0, left = 0 } = ui.box;ui.say = (added ? `${plural(added, 'new email')} sorted.` : 'Nothing new.') + (left ? ` ${left} more to go. Check again in a minute.` : '');paint(); } },
    m_pick: (b) => { ui.letter = letter(b).id;ui.mail = null;ui.say = '';paint();host.querySelector(`[data-mail="${CSS.escape(ui.letter)}"] .fdk-acts button`)?.focus(); },
    m_open: async (b) => {
      const t = letter(b), m = ui.mail = { id: t.id, loading: true, body: '', cc: [], to: '' };ui.letter = t.id;ui.say = '';paint();
      try { const d = await api({ action: 'inbox_open', thread_id: t.id });Object.assign(m, { data: d, body: d.draft || '', to: d.people[0]?.email || '' }); } catch (e) { m.problem = wording(e.code); }
      m.loading = false;if (ui.mail === m) { paint();host.querySelector('.fdk-mail')?.scrollIntoView?.({ block: 'nearest' }); }
    },
    m_draft: async () => { keep();const m = ui.mail;if (m.wording) return;m.wording = true;m.problem = '';paint();let draft = null;try { draft = (await api({ action: 'inbox_draft', thread_id: m.id })).draft; } catch (e) { m.problem = wording(e.code); }if (ui.mail !== m) return;keep();m.wording = false;if (draft !== null) m.body = draft;paint();host.querySelector('[data-form=mail] textarea')?.focus(); },
    m_back: () => { ui.mail.check = null;ui.mail.problem = '';paint();host.querySelector('[data-form=mail] textarea')?.focus(); },
    m_copy: async () => { try { await navigator.clipboard.writeText(ui.mail.check.body);ui.say = 'Copied. Paste it into your answer in Gmail.'; } catch { ui.say = 'Select the text and copy it.'; }paint(); },
    m_send: async () => {
      const m = ui.mail;if (m.sending) return;m.sending = true;m.problem = '';paint();
      try { const r = await api({ action: 'inbox_send', message_id: m.check.id, fingerprint: m.check.fingerprint });ui.box = r.inbox;ui.mail = ui.letter = null;ui.say = r.status === 'sent' ? `Sent to ${m.check.label}.` : r.status === 'unknown' ? 'We can’t tell if that was sent. Look in the mailbox’s Sent folder before trying again.' : 'That was not sent. ' + wording(r.error);paint(); }
      // No code means the answer was lost on the way, so the email may have gone out: never offer to send it again.
      catch (e) { m.sending = false;if (e.code) { m.problem = wording(e.code);paint(); } else { ui.mail = ui.letter = null;await runInbox({ action: 'inbox' });ui.say = 'The connection dropped. Look in the mailbox’s Sent folder before trying again.';paint(); } }
    },
    m_done: (b) => tell(b, { status: 'done' }, 'Done. You can put it back under Finished.', true), m_wait: (b) => tell(b, { status: 'waiting' }, 'Set aside until they answer.', true), m_reopen: (b) => tell(b, { status: 'open' }, 'Back on the list.', true), m_share: (b) => tell(b, { held: false }, 'It can go to anyone on the team now.'),
    m_unrule: (b) => runInbox({ action: 'inbox_rule', topic: b.dataset.topic || null, store: b.dataset.store || null, owner_id: null }, 'Rule removed.'), m_off: () => runInbox({ action: 'inbox_disconnect' }, 'The shared inbox is disconnected. Your list stays.'),
    team: async () => { teamOff();ui.evening = false;if (!await runTeam({ action: 'team' })) return;host.querySelector('h1').focus(); },
    t_open: (b) => { ui.item = item(b).id;ui.edit = ui.paying = ui.compose = null;ui.say = '';paint();host.querySelector(`[data-item="${CSS.escape(ui.item)}"] .fdk-acts button`)?.focus(); },
    t_bill: blank('bill'), t_todo: blank('todo'), t_close: () => { ui.edit = null;paint(); }, t_pay: (b) => { ui.paying = ui.item = item(b).id;ui.edit = ui.compose = null;paint();host.querySelector('[name=paid_on]')?.focus(); }, t_unpay: () => { ui.paying = null;paint(); },
    t_done: (b) => change(b, { status: 'done' }, 'Done. You can undo it under Finished.'), t_agree: (b) => change(b, { amount_state: 'agreed' }, 'Counted in what’s left to pay.'), t_take: (b) => change(b, { owner_id: ui.team.me }, 'It’s yours.'), t_reopen: (b) => change(b, { status: 'open' }, 'Back on the list.'),
    t_edit: (b) => { const i = item(b);ui.item = i.id;ui.edit = { ...i, item_id: i.id, amount: i.amount_cents ? (i.amount_cents / 100).toFixed(2) : '' };ui.compose = ui.paying = null;ui.say = '';paint();host.querySelector('[name=title]')?.focus(); },
    t_write: (b) => { const i = item(b), mail = i.contact_email || !live(v, 'slack');ui.item = i.id;ui.edit = ui.paying = null;ui.compose = { item_id: i.id, provider: mail ? 'google' : 'slack', to: mail ? i.contact_email || '' : '', label: mail ? i.contact_name || i.contact_email || '' : '', ...i.starter };ui.say = '';paint();(host.querySelector('[name=ask]') || host.querySelector('.fdk-send [name=body]'))?.focus(); },
    share: (b) => { const t = task(b);ui.at = t.id;ui.share = { id: t.id, title: t.title, due_on: t.due_on || '' };ui.compose = null;ui.say = '';paint();host.querySelector('[data-form=share] [name=title]')?.focus(); }, unshare: () => { ui.share = null;paint(); },
    start: () => { const back = ui.team || ui.box;teamOff();ui.evening = false;ui.say = '';return back ? run({ action: 'view' }) : paint(); }, evening: () => { teamOff();ui.evening = true;ui.compose = null;ui.say = '';paint(); },
    brief: async () => { ui.busy = true;ui.say = '';paint();ui.busy = false;const ok = await run({ action: 'brief' });if (ok) host.querySelector('h1').focus(); },
    open: (b) => { ui.at = task(b).id;ui.compose = ui.share = null;ui.say = '';paint();host.querySelector(`[data-task="${CSS.escape(ui.at)}"] .fdk-acts button`)?.focus(); },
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
  host.addEventListener('toggle', (e) => { if (e.target.dataset?.open) ui.open[e.target.dataset.open] = e.target.open; }, true);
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
    if (f.dataset.form === 'rule') return runInbox({ action: 'inbox_rule', topic: d.topic || null, store: d.store || null, owner_id: d.owner_id }, 'Rule added. Email nobody chose by hand follows it.');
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
  const load = async () => { if (!v) host.innerHTML = '<div class="fdk"><p role="status">Loading your day…</p></div>';try { v = await api({ action: 'view' });if (ui.team) ui.team = await api({ action: 'team' });if (ui.box) ui.box = await api({ action: 'inbox' });paint(); } catch (e) { host.innerHTML = `<div class="fdk"><p role="alert">${E(wording(e.code))}</p></div>`; } };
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
    old(route, ...a);if (!on) return;mark(route);if (route === 'today' && !on.view.ui.compose && !on.view.ui.edit && !on.view.ui.mail) on.view.load();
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
window.FranDesk = { mount, demo, core: { html, due, addDays, wording, teamHead, inboxHead } };attach();
})();
