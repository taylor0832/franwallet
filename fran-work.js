/* The new Today and Work, as a preview. Nobody sees it unless the address asks for it:
     /wallet?new=demo   made-up stores, no sign-in, no network
     /wallet?new=1      the signed-in owner's own records, the ones Home already loaded
   Every job sits on one list and moves through five steps: found, ready, asked, answered, checked.
   Nothing here sends a message or moves money. A person sends from their own email and says so; then the job waits,
   comes back on the day it was due, and only counts as checked when the store's own records show it. */
(() => {
'use strict';
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const DAY = 864e5, move = (d, n) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10), isDay = (s) => /^\d{4}-\d{2}-\d{2}/.test(String(s || '')), day10 = (s) => String(s || '').slice(0, 10), weekday = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
const nice = (d) => new Date(day10(d) + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }), long = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }), named = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
const money = (c) => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const word = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n), jobs = (n) => `${n} job${n === 1 ? '' : 's'}`;
/** Two working days on, which is long enough to answer and short enough not to be forgotten. */
const followUp = (d) => { let n = 0;while (n < 2) { d = move(d, 1);if (weekday(d) % 6) n++; }return d; };
const STEPS = ['Found', 'Ready', 'Asked', 'Answered', 'Checked'], KINDS = ['Money', 'People', 'Vendors', 'Records', 'Stores'];

// ---------- one list from every place work turns up ----------
const BY_ID = { bank: 'Money', short: 'Money', bill: 'Money', review: 'Money', payroll: 'People', schedule: 'People', insurance: 'Records', books: 'Records', close: 'Records' }, BY_TOPIC = { landlord: 'Vendors', vendor: 'Vendors', insurance: 'Records', staff: 'People', money: 'Money' };
function kindOf(id, title, topic) {
  const t = String(title || '');if (BY_ID[id]) return BY_ID[id];if (/^(bill|debt|profit)-/.test(id)) return 'Money';if (/^labor-/.test(id)) return 'People';if (/^(policy|deadline|renew|setup|formation)/.test(id)) return 'Records';if (BY_TOPIC[topic]) return BY_TOPIC[topic];
  if (/\b(payroll|schedule|shifts?|hire|manager|timesheets?|labor)\b/i.test(t)) return 'People';if (/\b(invoice|pay|bank|tax|loan|refund)\b/i.test(t)) return 'Money';if (/\b(quotes?|vendor|supplier|repair|order|delivery|attorney|landlord)\b/i.test(t)) return 'Vendors';if (/\b(insurance|licen[cs]e|report|books|statements?|lease|documents?|policy|certificate)\b/i.test(t)) return 'Records';return 'Stores';
}
/** Work the wallet can see is finished by itself: the record that raised it now reads as current. Anything else that drops off the list still needs a person to say so. */
const PROVES = { bank: 'Every bank connection is up to date again.', payroll: 'The newest payroll is on file.', insurance: 'No saved policy has ended or ends within 60 days.', books: 'QuickBooks is updating again at every store.' };
const plain = (s) => String(s || '').replace(/^(\s*(re|fwd?)\s*:)+\s*/i, '');
/** A letter goes first only when writing to someone is the whole job. Signing in to a bank or planning a week is done on its own page. */
const LETS = (s) => !!s.draft && !['bank', 'schedule'].includes(s.id);
const nudge = (d) => ({ ...d, subject: /^Following up: /.test(d.subject) ? d.subject : 'Following up: ' + d.subject, text: d.text.replace(/^Hi([^\n]*),\n\n/, 'Hi$1,\n\nChecking in on the note below. Where does it stand, and is there anything you need from me?\n\n') });

/** x is what Home knows. asked holds the messages this person said they sent: { id: { title, kind, to, at, follow, draft } }. */
function build(x, starts, asked = {}) {
  const today = x.today, off = x.off || {}, need = [], hand = [], done = [], seen = new Set(), full = !x.loading && !x.failed;
  const at = (d) => !isDay(d) ? '' : d < today ? `${nice(d)}, late` : d === today ? 'Today' : d === move(today, 1) ? 'Tomorrow' : nice(d);
  const name = (id, list) => (list || []).find((p) => p.id === id)?.name, items = x.team?.items || [], mails = [...(x.box?.open || []), ...(x.box?.waiting || [])].filter((m) => !m.held);
  const put = (to, j) => { if (seen.has(j.id)) return;seen.add(j.id);to.push({ log: [], ...j, kind: j.kind || kindOf(j.id, j.title, j.topic) }); };
  for (const s of starts) {
    const a = asked[s.id], i = s.bill && items.find((q) => q.id === s.bill), m = s.mail && mails.find((q) => q.id === s.mail), store = m?.store || i?.store || (s.list?.length === 1 ? s.list[0].name : s.list?.length ? `${s.list.length} stores` : x.one?.name || ''), owed = i && i.amount_state === 'agreed' && i.amount_cents;
    const j = { id: s.id, s, store, title: s.title, why: s.say || s.why, by: s.bill || m ? at(i?.due_on || m?.due_on) : s.by ? 'By ' + named(s.by) : s.late ? 'Late' : '', short: s.why, topic: m?.topic, late: s.late, rows: !LETS(s) && s.list?.length ? s.list.map((l) => [l.name, l.note]) : null, draft: LETS(s) ? s.draft : null, log: [[today, s.read]] };
    if (owed) Object.assign(j, { bill: i, rows: [['Pay to', i.vendor || 'Not filled in yet'], ['Amount', money(i.amount_cents)], ...(i.invoice_no ? [['Invoice', i.invoice_no]] : []), ...(i.due_on ? [['Due', nice(i.due_on)]] : [])] });
    const base = LETS(s) || owed || m?.drafted ? 1 : 0;
    if (a) {
      const log = [...j.log, [a.at, `You wrote to ${a.to}.`]];
      if (a.follow > today) put(hand, { ...j, log, step: 2, asked: true, short: `Waiting on ${a.to}. It comes back ${named(a.follow)}.`, next: `If it still shows on ${named(a.follow)}, this comes back to Today with a follow-up ready.` });
      else put(need, { ...j, log: [...log, [today, 'Still showing in the records, so it came back.']], step: 2, title: `Follow up with ${a.to}: ${a.title}`, why: `You wrote on ${nice(a.at)} and the records haven’t changed.`, draft: nudge(a.draft), by: 'No answer yet' });
    } else if (off[s.id]) { if (!off[s.id].to) put(hand, { ...j, step: base, later: true, rest: true, short: `Put off until ${named(off[s.id].until)}.`, next: `It comes back to Today on ${named(off[s.id].until)}.` });else seen.add(s.id); } else put(need, { ...j, step: base });
  }
  for (const [id, a] of Object.entries(asked)) if (!seen.has(id)) {
    const log = [[a.at, `You wrote to ${a.to}.`]], j = { id, title: a.title, kind: a.kind, asked: true };
    if (!full) put(hand, { ...j, log, step: 2, short: `Waiting on ${a.to}.`, next: 'Some stores haven’t loaded, so this can’t be checked yet.' });
    else if (PROVES[id]) put(done, { ...j, log: [...log, [today, PROVES[id]]], step: 4, short: PROVES[id], next: 'Nothing left to do.' });
    else if (a.keep > today) put(hand, { ...j, log, step: 2, short: `You said it isn’t finished. It comes back ${named(a.keep)}.`, next: `I ask you again on ${named(a.keep)}.` });
    else put(need, { ...j, log: [...log, [today, 'It dropped off the list.']], step: 3, title: `Is this finished? ${a.title}`, why: `You wrote to ${a.to} on ${nice(a.at)}, and it no longer shows in the records. That isn’t proof, so it needs your eye.`, confirm: true, by: '' });
  }
  for (const i of items) { const id = 'bill-' + i.id, who = name(i.owner_id, x.team.people), mine = i.owner_id === x.team.me, wrote = i.wrote && [day10(i.wrote.at), `${i.wrote.by} wrote to ${i.wrote.to}.`], cost = i.amount_cents ? money(i.amount_cents) + (i.amount_state === 'disputed' ? ', in dispute' : i.amount_state === 'agreed' ? '' : ', not checked') : i.kind === 'bill' ? 'no amount yet' : '', wait = i.status === 'waiting';
    put(hand, { id: i.kind === 'bill' ? id : 'item-' + i.id, title: i.title, store: i.store, topic: i.kind === 'bill' ? 'money' : '', step: wait ? 2 : who && !mine ? 2 : 0, short: [wait ? `Waiting on ${i.wrote?.to || i.vendor || 'an answer'}` : who ? mine ? 'Yours' : `With ${who}` : 'Nobody has this yet', cost, i.due_on && 'due ' + at(i.due_on).replace(/^T/, 't')].filter(Boolean).join(', ') + '.', log: [wrote].filter(Boolean), next: wait ? 'It stays here until someone marks it answered.' : i.due_on ? 'It moves to Today when it’s due.' : 'It has no date, so nothing will bring it back. Give it one on the team list.', open: i.kind === 'bill' ? { bill: i.id } : { route: 'today' }, rest: !wait && (!who || mine) }); }
  for (const m of mails) { const who = name(m.given_to, x.box.names) || (m.owner_id !== x.box.me ? name(m.owner_id, x.box.people) : ''), wait = m.status === 'waiting', todo = m.kind === 'todo';
    put(hand, { id: 'mail-' + m.id, title: plain(m.title || m.subject), store: m.store, topic: m.topic, step: wait || who ? 2 : 0, short: [wait ? `Waiting on ${m.from}` : who ? `With ${who}` : todo ? 'On the to-do list' : `Email from ${m.from}`, m.due_on && 'due ' + at(m.due_on).replace(/^T/, 't')].filter(Boolean).join(', ') + '.', log: m.at ? [[day10(m.at), todo ? 'Added to the list.' : wait ? `You answered ${m.from}.` : `${m.from} wrote.`]] : [], next: wait ? 'When they write back, it returns to your email.' : 'Open it to answer, or give it to someone.', open: { mail: m.id }, rest: !wait && !who }); }
  for (const t of [...(x.mine?.first || []), ...(x.mine?.more || []), ...(x.mine?.later || [])]) put(hand, { id: 'task-' + t.id, title: t.title, step: 0, rest: true, short: ['On your own list', t.due_on && 'due ' + at(t.due_on).replace(/^T/, 't')].filter(Boolean).join(', ') + '.', next: 'Only you see this one.', open: { route: 'today' } });
  for (const i of x.team?.ended || []) if (i.status !== 'dropped') put(done, { id: 'end-' + i.id, title: i.title, store: i.store, topic: i.kind === 'bill' ? 'money' : '', step: 3, item: i, short: i.paid_on ? `Marked paid ${nice(i.paid_on)}. Not matched to the bank.` : 'Marked done.', log: i.paid_on ? [[i.paid_on, `Marked paid${i.amount_cents ? ', ' + money(i.amount_cents) : ''}.`]] : [], next: i.kind === 'bill' ? 'Look for it in the bank. FranWallet doesn’t match one-time bills by itself yet.' : 'Nothing left to do.' });
  for (const m of x.box?.done || []) if (!m.held) put(done, { id: 'mail-' + m.id, title: plain(m.title || m.subject), store: m.store, topic: m.topic, step: 3, short: 'Marked done.', next: 'Nothing left to do.' });
  // Out with someone first, then what is on a list with a date, then the rest. Whatever was put off goes last.
  const turn = (j) => j.later ? 3 : !j.rest ? 0 : /\bdue\b/.test(j.short) ? 1 : 2;hand.sort((p, q) => turn(p) - turn(q));
  return { need, hand, done };
}

// ---------- screens ----------
const B = (act, label, cls = '', data = '') => `<button type="button" class="fwk-${cls || 'alt'}" data-fwk="${act}" ${data}>${label}</button>`, idOf = (j) => `data-id="${E(j.id)}"`;
const bars = (step) => `<span class="fwk-bars" aria-hidden="true">${STEPS.map((_, i) => `<i class="${i <= step ? step === 4 ? 'ok' : 'on' : ''}"></i>`).join('')}</span>`;
const line = (j, steps = false, needs = false) => `<li><button type="button" class="fwk-row" data-fwk="job" ${idOf(j)}><span><b>${E(j.title)}</b><small>${E([needs ? 'Needs you' : '', j.store, j.short].filter(Boolean).join('. ').replace(/\.\./g, '.'))}</small></span>${steps ? `<span class="fwk-step">${bars(j.step)}<small>${STEPS[j.step]}</small></span>` : ''}</button></li>`;
const mailto = (d, text) => `mailto:?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`, textOf = (j, ui) => ui.text[j.id] ?? j.draft.text;
const then = (j, today) => j.draft ? `you say it’s sent, and it comes back ${named(followUp(today))} if nothing has changed.` : j.bill ? 'it moves to finished, marked as paid by you.' : j.confirm ? 'it moves to finished.' : 'this clears by itself once the records are up to date.';
function actsHtml(j, ui, day) {
  const d = idOf(j), sent = ui.out === j.id, out = [];
  if (j.confirm) out.push(B('yes', 'Yes, it’s finished', 'go', d), B('reopen', 'Not yet', '', d));
  else if (j.draft) out.push(sent ? B('sent', 'I sent it', 'go', d) : `<a class="fwk-go" data-fwk="mail" ${d} href="${E(mailto(j.draft, textOf(j, ui)))}">Open in my email</a>`, B('copy', 'Copy the message', '', d));
  else if (j.bill) out.push(B('paid', 'I paid it', 'go', d), B('begin', 'Open the bill', '', d));
  else if (j.s) out.push(B('begin', E(globalThis.FranHome?.core?.goLabel?.(j.s) || j.s.act || 'Open'), 'go', d));
  if (!j.confirm) out.push(B('later', 'Bring it back tomorrow', '', d));
  return `<div class="fwk-acts">${out.join('')}</div><p class="fwk-then"><b>After that:</b> ${E(sent && j.draft ? `it comes back ${named(followUp(day))} if nothing has changed.` : then(j, day))}</p>`;
}
const MOST = 5;
const bodyHtml = (j, ui) => j.draft ? `<div class="fwk-paper"><label for="fwk-text">Message to ${E(j.draft.to)}. Type in it to change it.</label><textarea id="fwk-text" name="text" ${idOf(j)} rows="6">${E(textOf(j, ui))}</textarea></div>` : j.rows ? `<dl class="fwk-paper fwk-sum">${j.rows.slice(0, MOST).map(([a, b]) => `<div><dt>${E(a)}</dt><dd>${E(b)}</dd></div>`).join('')}</dl>${j.rows.length > MOST ? `<p>And ${j.rows.length - MOST} more. ${B('job', 'See every store', 'link', idOf(j))}</p>` : ''}` : '';
const cardHtml = (j, ui, day) => `<article class="fwk-card fwk-${j.kind.toLowerCase()}"><p class="fwk-top"><span>${E(j.store || j.kind)}</span><span>${E(j.by)}</span></p><h2 tabindex="-1">${E(j.title)}</h2><p class="fwk-why">${E(j.why)}</p>${bodyHtml(j, ui)}${actsHtml(j, ui, day)}</article>`;
const noteHtml = (ui) => ui.note ? `<div class="fwk-note" role="status"><span>${E(ui.note.text)}</span>${ui.note.undo ? B('undo', 'Undo', 'link') : ''}</div>` : '';
function todayHtml(l, x, ui) {
  const order = ui.first && l.need.some((j) => j.id === ui.first) ? [l.need.find((j) => j.id === ui.first), ...l.need.filter((j) => j.id !== ui.first)] : l.need, [front, ...rest] = order, next = rest.slice(0, 3), more = rest.length - next.length, wait = l.hand.filter((j) => !j.rest), n = l.need.length;
  const head = x.loading ? 'Reading your stores.' : `${n ? cap(word(n)) + (n === 1 ? ' thing needs you.' : ' things need you.') : 'You’re done for now.'}${wait.length ? ` ${cap(word(wait.length))} ${wait.length === 1 ? 'is' : 'are'} waiting on someone else.` : ''}`;
  return `<p class="fwk-day">${E(long(x.today))}</p><h1 tabindex="-1">${E(head)}</h1>${x.failed ? `<p class="fwk-warn" role="alert">${x.failed} store${x.failed === 1 ? '' : 's'} didn’t load, so this list may be short.</p>` : ''}<div class="fwk-two"><section aria-label="Needs you">${noteHtml(ui)}
    <div class="fwk-wallet">${next.slice().reverse().map((j) => `<button type="button" class="fwk-peek fwk-${j.kind.toLowerCase()}" data-fwk="pull" ${idOf(j)}><span>${E(j.title)}</span><span>${E(j.by)}</span></button>`).join('')}${front ? cardHtml(front, ui, x.today) : x.loading ? '<article class="fwk-card fwk-stores"><h2>One moment.</h2><p>Your cash, bills, schedules and email are loading.</p></article>' : '<article class="fwk-card fwk-money"><h2 tabindex="-1">That was everything.</h2><p>Something comes back here only when it needs you.</p></article>'}
    <div class="fwk-pocket"><b>${more > 0 ? `${more} more behind these` : `${jobs(l.need.length + l.hand.length)} open`}</b>${B('work', 'See all the work', 'pock')}</div></div>
    ${ui.canAdd ? `<form class="fwk-add" data-fwk-form="add"><label for="fwk-add">Need something else done?</label><div><input id="fwk-add" name="add" maxlength="200" autocomplete="off" value="${E(ui.add)}" placeholder="Get three quotes for a new mixer"><button class="fwk-go">Add it to the list</button></div></form>` : ''}</section>
    <section aria-label="Everything else"><h2>Waiting on someone</h2>${wait.length ? `<ul>${wait.slice(0, 6).map((j) => line(j)).join('')}</ul>${wait.length > 6 ? B('work', `See all ${wait.length}`, 'link') : ''}` : '<p class="fwk-soft">Nothing is out with anyone right now.</p>'}<h2>Finished this week</h2>${l.done.length ? `<ul>${l.done.slice(0, 5).map((j) => line(j)).join('')}</ul>` : '<p class="fwk-soft">Nothing yet.</p>'}</section></div>`;
}
function workHtml(l, x, ui) {
  const all = [...l.need.map((j) => [j, true]), ...l.hand.map((j) => [j, false]), ...l.done.map((j) => [j, false])], show = all.filter(([j]) => ui.kind === 'All' || j.kind === ui.kind);
  return `<h1 tabindex="-1">${l.need.length + l.hand.length} jobs open, ${l.done.length} finished</h1><p class="fwk-lede">Every job moves through the same five steps. “Checked” means the records show it, not just that someone said so.</p>${noteHtml(ui)}<div class="fwk-pills" role="group" aria-label="Show">${['All', ...KINDS.filter((k) => all.some(([j]) => j.kind === k))].map((k) => `<button type="button" data-fwk="kind" data-id="${k}" aria-pressed="${ui.kind === k}">${k}</button>`).join('')}</div><ul class="fwk-all">${show.map(([j, n]) => line(j, true, n)).join('')}</ul>`;
}
function jobHtml(j, needs, x, ui) {
  const people = needs && !j.confirm ? (x.people || []) : [];
  return `${B('back', ui.from === 'work' ? 'Back to Work' : 'Back to Today', 'link')}<h1 tabindex="-1">${E(j.title)}</h1><p class="fwk-lede">${E([j.store, needs ? j.why : j.short].filter(Boolean).join('. '))}</p>${noteHtml(ui)}<ol class="fwk-steps" aria-label="Steps">${STEPS.map((s, i) => `<li class="${i <= j.step ? j.step === 4 ? 'ok' : 'on' : ''}" ${i === j.step ? 'aria-current="step"' : ''}>${s}</li>`).join('')}</ol><div class="fwk-two"><section class="fwk-next fwk-${j.kind.toLowerCase()}"><h2>${needs ? 'What it needs' : 'What happens next'}</h2>${needs ? (j.rows ? `<dl class="fwk-paper fwk-sum">${j.rows.map(([a, b]) => `<div><dt>${E(a)}</dt><dd>${E(b)}</dd></div>`).join('')}</dl>` : bodyHtml(j, ui)) + actsHtml(j, ui, x.today) : `<p>${E(j.next || '')}</p><div class="fwk-acts">${j.open ? B('open', 'Open it', 'go', idOf(j)) : ''}${j.later ? B('now', 'Bring it back now', 'go', idOf(j)) : ''}${j.asked && j.step === 2 ? B('now', 'They answered', 'go', idOf(j)) : ''}</div>`}</section>
    <section>${j.log?.length ? `<h2>What has happened</h2><ul class="fwk-log">${j.log.map(([t, d]) => `<li><span>${t === x.today ? 'Today' : E(nice(t))}</span><span>${E(d)}</span></li>`).join('')}</ul>` : ''}${people.length && ui.canAdd ? `<h2>Someone else’s job?</h2><p class="fwk-soft">It goes on the team’s to-do list under their name. No message is sent.</p><div class="fwk-acts">${people.map((p) => B('give', E(p.name), '', `${idOf(j)} data-who="${E(p.id)}"`)).join('')}</div>` : ''}</section></div>`;
}

// ---------- behaviour ----------
/** records() is what Home knows; home does the real work (begin, put, give, api, took). Everything a press changes can be undone. */
function mount(host, { records, starts, home, store, say, today, demo = false }) {
  const ui = { view: 'today', from: 'today', id: null, kind: 'All', first: null, text: {}, add: '', note: null, out: null, asked: {}, who: null, canAdd: true, busy: false };
  const key = (x) => `fran-work:${x.who}:${x.scope}`, load = (x) => { if (ui.who === key(x)) return;Object.assign(ui, { who: key(x), view: 'today', id: null, first: null, text: {}, add: '', note: null, out: null });try { ui.asked = JSON.parse(store.getItem(key(x)) || '{}'); } catch { ui.asked = {}; } }, keep = () => { try { store.setItem(ui.who, JSON.stringify(ui.asked)); } catch { /* it lasts until the page closes */ } };
  let x = null, l = null, last = '';
  const read = () => { x = records();if (!x) return false;load(x);ui.canAdd = !!(x.box?.names || x.team);l = build(x, starts(x), ui.asked);return true; }, find = (id) => [...l.need, ...l.hand, ...l.done].find((j) => j.id === id), needs = (id) => l.need.some((j) => j.id === id);
  const fit = () => { for (const t of host.querySelectorAll('textarea')) { t.style.height = 'auto';t.style.height = t.scrollHeight + 2 + 'px'; } };
  function paint(jump) {
    if (!read()) { host.hidden = true;last = '';return; }
    if (ui.view === 'job' && !find(ui.id)) ui.view = ui.from;const j = ui.view === 'job' && find(ui.id);
    const html = `<header class="fwk-head"><span class="fwk-brand"><img src="/assets/brand/franwallet-icon-64.png" alt="">FranWallet</span><nav aria-label="Main">${[['today', 'Today'], ['work', 'Work']].map(([v, n]) => `<button type="button" data-fwk="${v}" ${(ui.view === 'job' ? ui.from : ui.view) === v ? 'aria-current="page"' : ''}>${n}</button>`).join('')}</nav>${demo ? '<span class="fwk-who">Made-up stores</span>' : B('leave', 'Today’s FranWallet', 'link')}</header><main class="fwk-main">${j ? jobHtml(j, needs(j.id), x, ui) : ui.view === 'work' ? workHtml(l, x, ui) : todayHtml(l, x, ui)}</main>`;
    if (html === last && !jump) return;const f = document.activeElement, was = host.contains(f) && /^(INPUT|TEXTAREA)$/.test(f.tagName) ? [f.id, f.selectionStart, f.selectionEnd] : null;
    host.innerHTML = last = html;fit();if (was && !jump) { const n = document.getElementById(was[0]);n?.focus({ preventScroll: true });n?.setSelectionRange?.(was[1], was[2]); }
    if (jump) { if (jump === 'page') host.scrollTop = 0;(host.querySelector(jump === 'card' ? '.fwk-card h2' : 'h1') || host.querySelector('h1'))?.focus({ preventScroll: true }); }
  }
  const go = (view, x2 = {}) => { Object.assign(ui, { view, note: null, out: null }, x2);paint('page'); }, settle = (text, undo) => { ui.note = { text, undo };ui.out = null;if (ui.view === 'job') ui.view = ui.from;ui.first = null;paint('card'); };
  const wait = async (fn) => { if (ui.busy) return;ui.busy = true;try { await fn(); } catch { ui.note = { text: 'That didn’t save. Nothing changed. Try again in a minute.' };paint(); } finally { ui.busy = false; } };
  const bill = (i, change) => home.api({ action: 'save_item', item_id: i.id, version: i.version, ...change }).then((t) => { home.took(t);return t; });
  const acts = {
    today: () => go('today'), work: () => go('work'), back: () => go(ui.from), leave: () => home.leave(), kind: (j, b) => { ui.kind = b.dataset.id;paint(); }, job: (j) => go('job', { id: j.id, from: ui.view === 'job' ? ui.from : ui.view }), pull: (j) => { Object.assign(ui, { first: j.id, note: null, out: null });paint('card'); },
    begin: (j) => home.begin(j.id, j), open: (j) => home.open(j.open, j), mail: (j) => { setTimeout(() => { ui.out = j.id;ui.note = null;paint(); }, 300); },
    copy: async (j) => { ui.out = j.id;try { await navigator.clipboard.writeText(textOf(j, ui));ui.note = { text: 'Copied. Paste it where you write to them.' }; } catch { ui.note = { text: 'Copying didn’t work. Select the words in the message instead.' }; }paint(); },
    sent: (j) => { const old = ui.asked[j.id], follow = followUp(x.today);ui.asked[j.id] = { title: old?.title || j.title, kind: j.kind, to: j.draft.to, at: x.today, follow, draft: { ...j.draft, text: textOf(j, ui) } };const words = ui.text[j.id];delete ui.text[j.id];keep();settle(`Noted. It comes back ${named(follow)} if nothing has changed.`, () => { if (old) ui.asked[j.id] = old;else delete ui.asked[j.id];if (words !== undefined) ui.text[j.id] = words;keep(); }); },
    later: (j) => { const until = move(x.today, 1);if (j.step === 2 && ui.asked[j.id]) { const old = ui.asked[j.id];ui.asked[j.id] = { ...old, follow: until };keep();return settle('OK. It comes back tomorrow.', () => { ui.asked[j.id] = old;keep(); }); }home.put(j.id, { until });settle('OK. It comes back tomorrow.', () => home.put(j.id, null)); },
    now: (j) => { if (ui.asked[j.id]) { delete ui.asked[j.id];keep(); } else home.put(j.id, null);ui.first = j.id;go('today'); },
    yes: (j) => { const old = ui.asked[j.id];delete ui.asked[j.id];keep();settle('Good. It’s off the list.', () => { ui.asked[j.id] = old;keep(); }); }, reopen: (j) => { const old = ui.asked[j.id];ui.asked[j.id] = { ...old, keep: followUp(x.today) };keep();settle('OK. It stays open.', () => { ui.asked[j.id] = old;keep(); }); },
    paid: (j) => wait(async () => { const i = j.bill, t = await bill(i, { status: 'done', paid_on: x.today });settle('Saved as paid today. FranWallet didn’t move any money.', () => wait(async () => { const now = [...(t.ended || []), ...(t.items || [])].find((q) => q.id === i.id);await bill(now || i, { status: 'open' });paint('card'); })); }),
    give: (j, b) => wait(async () => { const p = x.people.find((q) => q.id === b.dataset.who);await home.give(j.s || { title: j.title }, p, null);if (j.s) home.put(j.id, { to: p.name, until: move(x.today, 4) });settle(`It’s on the list for ${p.name}. No message was sent.`); }),
    undo: () => { const u = ui.note?.undo;ui.note = null;u?.();ui.busy ? null : paint('card'); },
  };
  host.onclick = (e) => { const b = e.target.closest('[data-fwk]');if (!b || !l) return;const j = b.dataset.id ? find(b.dataset.id) : null;if (b.dataset.id && !j && b.dataset.fwk !== 'kind') return paint();if (b.dataset.fwk === 'mail') b.href = mailto(j.draft, textOf(j, ui));acts[b.dataset.fwk]?.(j, b); };
  host.oninput = (e) => { if (e.target.name === 'text') { ui.text[e.target.dataset.id] = e.target.value;fit(); } if (e.target.name === 'add') ui.add = e.target.value; };
  host.onsubmit = (e) => { e.preventDefault();const t = e.target.elements.add.value.trim();if (t) wait(async () => { await home.add(t);ui.add = '';ui.note = { text: `“${t}” is on the to-do list.` };const f = host.querySelector('#fwk-add');if (f) f.value = '';paint(); }); };
  return { paint, ui, list: () => l };
}

// ---------- ?new=demo: made-up stores, kept in this window only ----------
async function demoParts(day) {
  const H = window.FranHome, api = window.FranDesk.demo(), rows = H.demo(day), off = {};let [box, mine, team] = await Promise.all([api({ action: 'inbox' }), api({ action: 'view' }), api({ action: 'team' })]);
  return { records: () => ({ today: day, rows, box, mine, team, off, people: box.names, desk: H.core.deskStarts(box, mine, day, team).out, scope: 'all', who: 'demo' }),
    home: { api, took: (t) => { team = t; }, put: (id, v) => { if (v) off[id] = v;else delete off[id]; }, give: async (s, p) => { box = await api({ action: 'inbox_add', title: s.title });const m = box.open.find((q) => q.title === s.title);if (m) m.given_to = p.id; }, add: async (title) => { box = await api({ action: 'inbox_add', title }); } } };
}
function attach() {
  const mode = new URLSearchParams(location.search).get('new');if (!['1', 'demo'].includes(mode) || !window.FranHome || !window.FranDesk) return;
  const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), host = document.createElement('div'), back = document.createElement('button'), C = window.FranHome.core;host.className = 'fwk';host.id = 'fran-work';host.hidden = true;back.type = 'button';back.className = 'fwk-return';back.textContent = 'Back to the new Today';back.hidden = true;document.body.append(host, back);
  const wallet = document.getElementById('view-wallet'), show = (on) => { host.hidden = !on;document.documentElement.classList.toggle('fwk-open', on);if (wallet) wallet.inert = on; };
  if (mode === 'demo') return demoParts(today()).then(({ records, home }) => { let view = null;const tell = (j) => { view.ui.note = { text: `In your own wallet, this opens the page for “${j.title}”.` };view.paint(); };Object.assign(home, { begin: (id, j) => tell(j), open: (to, j) => tell(j) });view = mount(host, { records, starts: C.starts, home, store: { getItem: () => null, setItem() {} }, demo: true });show(true);view.paint('page');window.FranWork.view = view; });
  let away = false;const H = window.FranHome, out = () => { away = true;show(false);back.hidden = false; }, known = () => H.known?.() || null;
  const home = { api: (b) => H.api(b), took: (t) => H.took(t), put: (id, v) => H.put(id, v), give: (s, p, due) => H.give(s, p, due), add: (title) => H.give({ title }, { id: null }, null), leave: out, begin: (id) => { out();H.begin(id); }, open: (to) => { out();to.mail ? window.FranDesk.openMail(to.mail) : to.bill ? window.FranDesk.openBill(to.bill) : window.switchTab(to.route); } };
  const view = mount(host, { records: known, starts: C.starts, home, store: localStorage }), ready = () => !!wallet && !wallet.classList.contains('hidden') && !!known();
  const look = () => { if (away) return void (back.hidden = !ready());if (!ready()) return show(false);const first = host.hidden;show(true);view.paint(first ? 'page' : null); };
  back.onclick = () => { away = false;back.hidden = true;look(); };
  let soon = 0;for (const e of ['fran:home', 'fran:location', 'fran:portfolio', 'fran:team']) window.addEventListener(e, () => { clearTimeout(soon);soon = setTimeout(look, 30); });if (wallet) new MutationObserver(look).observe(wallet, { attributes: true, attributeFilter: ['class'] });look();window.FranWork.view = view;
}
window.FranWork = { mount, core: { build, followUp, kindOf, nudge, STEPS } };if (document.body) attach();
})();
