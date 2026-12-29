// Today: what the page shows and what it asks the server to do. Made-up people and messages; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const window = { addEventListener() {} }, context = vm.createContext({ window, document: { querySelector: () => null, getElementById: () => null }, location: { search: '' }, URLSearchParams, Date, Math, Intl });
vm.runInContext(read('fran-desk.js'), context);
const { core: { html, due, wording, teamHead }, demo } = window.FranDesk, ui = (x) => ({ open: {}, say: '', ...x });

test('three tasks at most are shown first, one of them open; the rest stay folded', async () => {
  const v = await demo()({ action: 'view' }), out = html(v, ui()), first = out.slice(0, out.indexOf('more when you'));
  assert.equal((first.match(/data-task=/g) || []).length, 3);assert.equal((first.match(/data-act="done"/g) || []).length, 1);assert.match(out, /<summary>2 more when you’re ready/);assert.match(out, /<summary>1 set for later/);
});
test('the send button names the account, and nothing is sent while a [blank] is left', async () => {
  const v = await demo()({ action: 'view' }), t = v.first[0], out = html(v, ui({ compose: { task_id: t.id, provider: 'google', to: t.reply.to, subject: t.reply.subject, body: t.reply.text } }));
  assert.match(out, /Send email from you@example\.com/);assert.match(out, /Fill in the parts in \[brackets\]/);assert.match(read('fran-desk.js'), /test\(c\.body\)\) \{ c\.problem/);
  v.connections[0].can_send = false;assert.match(html(v, ui({ compose: { provider: 'google', body: '' } })), /can only read you@example\.com/);
});
test('text from messages is escaped, and only https links are followed by the server’s rules', async () => {
  const v = await demo()({ action: 'view' }), bad = '<img src=x onerror=alert(1)>';Object.assign(v.first[0], { title: bad, quote: bad, source_label: bad });v.brief.headline = bad;v.connections[0].account = bad;v.messages = [{ id: '1', provider: 'google', to: bad, label: bad, subject: bad, body: bad, status: 'draft', by_app: true }];
  assert.ok(!html(v, ui({ open: { accounts: true } })).includes('<img'));
});
test('a message prepared in a connected app waits here in full; an unclear one never offers to send again', async () => {
  const v = await demo()({ action: 'view' }), m = { id: '1', provider: 'google', to: 'dana@example.com', label: 'Dana', subject: 'Hello', body: 'The whole text', status: 'draft', by_app: true };v.messages = [m];
  let out = html(v, ui());assert.match(out, /Dana \(dana@example\.com\)/);assert.match(out, /The whole text/);assert.match(out, /data-act="approve"/);
  m.status = 'unknown';out = html(v, ui());assert.match(out, /may have been sent/);assert.ok(!out.includes('data-act="approve"'));
});
test('a failed source and a lapsed sign-in are said plainly; before anything is connected there is one next step, the person’s own Claude', async () => {
  const v = await demo()({ action: 'view' });v.brief.sources = [{ provider: 'slack', error: 'X' }];v.connections[0].status = 'reauthorization_required';const out = html(v, ui());assert.match(out, /Slack couldn’t be read/);assert.match(out, /Gmail needs you to sign in again/);
  v.connections.forEach((c) => { c.status = 'not_connected'; });v.brief = null;let first = html(v, ui());assert.match(first, /Use my Claude/);assert.match(first, /Or connect your accounts/);
  v.connections.forEach((c) => { c.available = false; });v.brief_here = false;v.prefs.apps_access = 'send';first = html(v, ui());assert.match(first, /Make my FranWallet brief for today/);assert.ok(!/data-act="(connect|brief|morning)"/.test(first), 'nothing that isn’t set up is offered');
  assert.equal(due('2026-12-28', '2026-12-29'), 'Overdue');assert.equal(due('2026-12-30', '2026-12-29'), 'Tomorrow');assert.ok(!/sent/i.test(wording(undefined)), 'an unknown error never claims that nothing was sent');
});
test('the return page takes the code out of the address before anything loads, then finishes once', async () => {
  const page = read('connect-return.html');assert.ok(page.indexOf('DESK_RETURN') < page.indexOf('src='));
  const run = async (search, { user = { id: 'u' }, reply = {} } = {}) => {
    const ids = { status: {}, back: { hidden: true } }, calls = [], went = [], w = { URLSearchParams, location: { search, pathname: '/connect-return', replace: (u) => went.push(u) }, history: { replaceState: () => { w.location.search = ''; } }, document: { getElementById: (i) => ids[i] },
      supabase: { createClient: () => ({ auth: { getUser: async () => ({ data: { user } }) }, functions: { invoke: async (n, { body }) => { calls.push([n, body, w.location.search]);return reply.error ? { error: { context: { json: async () => reply } } } : { data: reply }; } } }) } };
    w.window = w;const c = vm.createContext(w);vm.runInContext(page.match(/<script>([\s\S]*?)<\/script>/)[1], c);vm.runInContext(read('connect-return.js'), c);await new Promise((r) => setTimeout(r, 5));return { ids, went, calls: JSON.parse(JSON.stringify(calls)) };
  };
  let r = await run('?code=a&state=b');assert.deepEqual(r.calls, [['my-desk', { action: 'finish', code: 'a', state: 'b' }, '']]);assert.deepEqual(r.went, ['/wallet?today=1']);
  r = await run('?error=access_denied');assert.equal(r.calls.length, 0);assert.match(r.ids.status.textContent, /Nothing was changed/);
  r = await run('?code=a&state=b', { user: null });assert.equal(r.calls.length, 0);r = await run('?code=a&state=b', { reply: { error: 'SIGN_IN_EXPIRED' } });assert.match(r.ids.status.textContent, /connect again/);assert.equal(r.went.length, 0);
});

// ---------- the team list ----------
const teamPage = async (x = {}) => { const api = demo(), v = await api({ action: 'view' }), team = await api({ action: 'team' });return { api, v, team, out: (y = {}) => html(v, ui({ team, ...x, ...y })) }; };
test('team list: one next step is open, everything else is folded behind a count', async () => {
  const { out } = await teamPage(), page = out(), first = page.slice(0, page.indexOf('<details'));
  assert.equal((first.match(/data-item=/g) || []).length, 1);assert.match(first, /Mark paid/);for (const x of ['Bills · 3', 'To-dos · 2', 'Waiting on someone · 1']) assert.ok(page.includes(x), x);assert.ok(!page.includes('Get my brief') && !page.includes('Accounts and settings'));
});
test('the headline adds up agreed bills only and says what is left out', async () => {
  const { team } = await teamPage();assert.deepEqual([...teamHead(team)], ['$1,234.50 to pay, all of it late', 'Not counted: 2 more bills not settled yet ($5,712.00), 1 bill with no amount.']);
  assert.deepEqual([...teamHead({ totals: { agreed: 0, unsettled: 0, no_amount: 0 } })], ['No agreed bills to pay', '']);
});
test('a bill that is not agreed offers a question, not "Mark paid"; marking paid says no money moves', async () => {
  const { out } = await teamPage(), li = (page, id) => page.slice(page.indexOf(`data-item="${id}"`)).split('</li>')[0];
  const b2 = li(out({ item: 'b2' }), 'b2');assert.ok(!b2.includes('Mark paid'));assert.match(b2, /fdk-main" data-act="t_write"/);assert.match(b2, /Amount is right/);assert.match(li(out({ paying: 'b1' }), 'b1'), /doesn’t move any money/);
});
test('asking for wording is a separate form from sending, so Enter there can not send', async () => {
  const { team, out } = await teamPage(), i = team.items.find((x) => x.id === 'b1'), page = out({ compose: { item_id: 'b1', provider: 'google', to: i.contact_email, ...i.starter } });
  const word = page.slice(page.indexOf('data-form="word"'), page.indexOf('data-form="send"'));assert.ok(word.includes('name="ask"') && word.includes('</form>'));assert.match(page, /Send email from you@example\.com/);
});
test('without FranWallet’s own Claude key the message box stays and the wording request goes; a service that isn’t set up is not offered', async () => {
  const { v, team, out } = await teamPage(), i = team.items.find((x) => x.id === 'b1'), compose = { item_id: 'b1', provider: 'google', to: i.contact_email, ...i.starter };
  v.brief_here = false;let page = out({ compose });assert.ok(!page.includes('data-form="word"') && !page.includes('Write it for me'));assert.match(page, /name="body"/);assert.match(page, /Send email from you@example\.com/);
  const g = v.connections.find((c) => c.provider === 'google');g.status = 'not_connected';assert.match(out({ compose }), /Connect Gmail/);
  g.available = false;page = out({ compose });assert.ok(!page.includes('Connect Gmail'));assert.match(page, /Gmail isn’t set up in FranWallet yet/);
});
test('running out of wording for the day says so and leaves the person able to write', () => { assert.match(wording('WORDING_LIMIT_REACHED'), /still write it yourself/); });
test('team records are escaped, and people without a team see nothing new', async () => {
  const { team, v, out } = await teamPage(), bad = '<img src=x onerror=alert(1)>';for (const i of team.items) Object.assign(i, { title: bad, vendor: bad, store: bad, notes: bad, invoice_no: bad, wrote: { by: bad, to: bad, at: '2026-12-29' }, source_url: 'https://a.example', source_label: bad });team.people[0].name = bad;v.team.next.title = bad;
  for (const x of [{}, { item: 'b2' }, { edit: { ...team.items[0], item_id: team.items[0].id } }, { team: null }]) assert.ok(!out(x).includes('<img'));
  v.team = null;const page = html(v, ui());assert.ok(!page.includes('Team list') && !page.includes('Give to team'));
});
test('giving a task to the team shows exactly what they will see first, and it can be reworded', async () => {
  const { api, v, out } = await teamPage(), t = v.first[0], page = html(v, ui({ share: { id: t.id, title: t.title, due_on: t.due_on } })), form = page.slice(page.indexOf('data-form="share"')).split('</form>')[0];
  assert.match(form, /Your team will see only this title and date/);assert.ok(form.includes('name="title"') && !form.includes(t.source_label) && !form.includes(t.quote));
  assert.ok(!html(v, ui({ share: { id: t.id, title: '"><img src=x>', due_on: '' } })).includes('<img'));
  await api({ action: 'share_task', task_id: t.id, title: 'Send the sales report', due_on: null });const team = await api({ action: 'team' }), i = team.items.find((x) => x.id === 's' + t.id);
  assert.equal(i.title, 'Send the sales report');assert.ok(!JSON.stringify(i).includes('Dana'));assert.ok(out({ team }).includes('Send the sales report'));
});
test('finished items show the day they were paid, and can be undone', async () => {
  const { api, team, out } = await teamPage(), after = await api({ action: 'save_item', item_id: 'b1', version: team.items[0].version, status: 'done', paid_on: '2026-12-28' }), page = out({ team: after });
  assert.match(page, /Finished in the last week · 1/);assert.match(page, /paid Dec 28/);assert.match(page, /data-act="t_reopen"/);
});

// ---------- the shared inbox ----------
const inboxPage = async () => { const api = demo(), v = await api({ action: 'view' }), box = await api({ action: 'inbox' });return { api, v, box, out: (y = {}) => html(v, ui({ box, ...y })) }; };
const letter = async (api, id) => { const data = await api({ action: 'inbox_open', thread_id: id });return { id, data, body: '', cc: [], to: data.people[0].email }; };
test('inbox: one next email is open, everything else is folded behind a count', async () => {
  const { out, v } = await inboxPage(), page = out(), first = page.slice(0, page.indexOf('<details'));
  assert.equal((first.match(/data-mail=/g) || []).length, 1);assert.match(page, /4 emails to handle/);for (const x of ['Nobody has these yet · 1', 'Held for leads · 1', 'With someone else · 1', 'Waiting on an answer · 1', 'Nothing to do · 1']) assert.ok(page.includes(x), x);
  assert.ok(!page.includes('Accounts and settings') && !page.includes('Get my brief'));v.inbox = false;assert.ok(!html(v, ui()).includes('data-act="inbox"'), 'people without a shared inbox see nothing new');
});
test('an answer is never one press: first the form, then exactly what will be sent, then the send button that names the mailbox', async () => {
  const { api, out } = await inboxPage(), mail = await letter(api, 'm1');let page = out({ mail });assert.match(page, /Check before sending/);assert.ok(!page.includes('data-act="m_send"'));assert.match(page, /forwarded by You/);
  mail.check = (await api({ action: 'inbox_prepare', thread_id: 'm1', to: mail.to, cc: ['kim@example.com'], body: 'Tuesday at 9 works.' })).message;page = out({ mail });
  for (const x of ['This is exactly what will be sent', 'pat@example.com', 'Copy to <b>kim@example.com', 'Re: Sink at Northside', 'Tuesday at 9 works.', '&gt; Can we come Tuesday', 'Send from office@stores.example']) assert.ok(page.includes(x), x);
});
test('until sending is switched on, the answer can only be copied', async () => {
  const { api, box, out } = await inboxPage(), mail = await letter(api, 'm1');mail.check = (await api({ action: 'inbox_prepare', thread_id: 'm1', to: mail.to, cc: [], body: 'Hi' })).message;box.sending = 'off';const page = out({ mail });assert.ok(!page.includes('data-act="m_send"'));assert.match(page, /Copy the answer/);
});
test('held email says why and is not offered to Claude; an address that takes no replies gets no form', async () => {
  const { api, out } = await inboxPage(), mail = await letter(api, 'm4');let page = out({ letter: 'm4', mail });assert.match(page, /looks like a legal email, so only leads can see it/);assert.ok(!page.includes('data-act="m_draft"'));assert.match(page, /name="body"/);
  mail.data.people = [];page = out({ letter: 'm4', mail });assert.match(page, /doesn’t take replies/);assert.ok(!page.includes('data-form="mail"'));
});
test('a team member sees no rules or hand-over; before it is connected only a lead can connect it', async () => {
  const { box, out } = await inboxPage();Object.assign(box, { lead: false, rules: undefined, stores: undefined, topics: undefined });let page = out();assert.ok(!page.includes('Who gets what') && !page.includes('data-act="m_owner"'));
  Object.assign(box, { open: [], next: null, connection: { status: 'not_connected' } });page = out();assert.match(page, /A lead has to connect it/);assert.ok(!page.includes('data-act="connect"'));Object.assign(box, { lead: true, rules: [], stores: [], topics: [] });assert.match(out(), /Connect office@stores\.example/);
});
test('email text is escaped, links must be https, and an unclear send is never offered again', async () => {
  const { api, box, out } = await inboxPage(), bad = '<img src=x onerror=alert(1)>', mail = await letter(api, 'm1');for (const t of [...box.open, ...box.waiting, ...box.quiet]) Object.assign(t, { title: bad, from: bad, subject: bad, store: bad });
  Object.assign(mail, { body: bad });Object.assign(mail.data, { url: 'javascript:alert(1)', people: [{ email: bad, label: bad }, { email: 'b', label: bad }], messages: [{ from: bad, at: '2026-12-29', text: bad, forwarded_by: bad, note: bad }] });box.people[1].name = bad;box.replies = [{ id: '1', thread_id: 'm1', status: 'unknown', label: bad }];
  let page = out({ mail });assert.ok(!page.includes('<img') && !page.includes('javascript:'));assert.match(page, /may have been sent/);mail.check = { id: '1', to: bad, label: bad, cc: [bad], subject: bad, body: bad };assert.ok(!out({ mail }).includes('<img'));
});
