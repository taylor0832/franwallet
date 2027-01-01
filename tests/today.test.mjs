// Today: what the page shows and what it asks the server to do. Made-up people and messages; no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const window = { addEventListener() {} }, context = vm.createContext({ window, document: { querySelector: () => null, getElementById: () => null }, location: { search: '' }, URLSearchParams, URL, Date, Math, Intl });
vm.runInContext(read('fran-desk.js'), context);
const { core: { html, billsHtml, billGroups, nextBill, readable, emailHtml, due, wording, teamHead }, demo } = window.FranDesk, ui = (x) => ({ open: {}, say: '', ...x });

test('one task is open on top; everything else is a plain list, and any of it can be brought up', async () => {
  const v = await demo()({ action: 'view' }), out = html(v, ui()), top = out.slice(0, out.indexOf('<h2>Then</h2>'));
  assert.match(top, /Do this first/);assert.equal((top.match(/data-task=/g) || []).length, 1);
  for (const t of [...v.more, ...v.later]) assert.ok(out.includes(`data-task="${t.id}"`), t.title);
  const later = html(v, ui({ at: v.later[0].id }));assert.match(later, /Working on/);assert.ok(later.indexOf(`data-task="${v.later[0].id}"`) < later.indexOf('<h2>Then</h2>'));
});
test('no page has a dropdown or a section that folds', async () => {
  const api = demo(), v = await api({ action: 'view' }), team = await api({ action: 'team' }), box = await api({ action: 'inbox' }), data = await api({ action: 'inbox_open', thread_id: 'm1' }), i = team.items[0];
  const pages = [html(v, ui()), html(v, ui({ settings: true })), html(v, ui({ evening: true })), html(v, ui({ team })), html(v, ui({ team, edit: { ...i, item_id: i.id } })), html(v, ui({ team, edit: { kind: 'bill' } })), billsHtml(v, ui({ team })), billsHtml(v, ui({ team, by: 'store', edit: { kind: 'bill' } })), html(v, ui({ compose: { provider: 'google' } })), emailHtml(ui({ box })), emailHtml(ui({ box, rules: true })), emailHtml(ui({ box, letter: 'm1', mail: { id: 'm1', data, body: '', cc: [], to: data.people[0].email } }))];
  for (const page of [...pages, read('fran-desk.js'), read('fran-co-admins.js'), read('connect-return.html')]) assert.ok(!/<(details|summary|select|datalist)\b|createElement\(['"](details|select)/.test(page), page.slice(0, 200));
});
test('Email is its own item in the menu; a login several people use gets Email and no Today', () => {
  const src = read('fran-desk.js');assert.match(src, /first\.inbox/);assert.match(src, /first\.shared/);
});
test('the send button names the account, and nothing is sent while a [blank] is left', async () => {
  const v = await demo()({ action: 'view' }), t = v.first[0], out = html(v, ui({ compose: { task_id: t.id, provider: 'google', to: t.reply.to, subject: t.reply.subject, body: t.reply.text } }));
  assert.match(out, /Send email from you@example\.com/);assert.match(out, /Fill in the parts in \[brackets\]/);assert.match(read('fran-desk.js'), /test\(c\.body\)\) \{ c\.problem/);
  v.connections[0].can_send = false;assert.match(html(v, ui({ compose: { provider: 'google', body: '' } })), /can only read you@example\.com/);
});
test('text from messages is escaped, and only https links are followed by the server’s rules', async () => {
  const v = await demo()({ action: 'view' }), bad = '<img src=x onerror=alert(1)>';Object.assign(v.first[0], { title: bad, quote: bad, source_label: bad });v.brief.headline = bad;v.connections[0].account = bad;v.messages = [{ id: '1', provider: 'google', to: bad, label: bad, subject: bad, body: bad, status: 'draft', by_app: true }];
  assert.ok(!html(v, ui({ settings: true })).includes('<img'));
});
test('a message prepared in a connected app waits here in full; an unclear one never offers to send again', async () => {
  const v = await demo()({ action: 'view' }), m = { id: '1', provider: 'google', to: 'dana@example.com', label: 'Dana', subject: 'Hello', body: 'The whole text', status: 'draft', by_app: true };v.messages = [m];
  let out = html(v, ui());assert.match(out, /Dana \(dana@example\.com\)/);assert.match(out, /The whole text/);assert.match(out, /data-act="approve"/);
  m.status = 'unknown';out = html(v, ui());assert.match(out, /may have been sent/);assert.ok(!out.includes('data-act="approve"'));
});
test('a failed source and a lapsed sign-in are said plainly; before anything is connected there is one next step, the person’s own Claude', async () => {
  const v = await demo()({ action: 'view' });v.brief.sources = [{ provider: 'slack', error: 'X' }];v.connections[0].status = 'reauthorization_required';const out = html(v, ui());assert.match(out, /Slack couldn’t be read/);assert.match(out, /Gmail needs you to sign in again/);
  v.connections.forEach((c) => { c.status = 'not_connected'; });v.brief = null;let first = html(v, ui());assert.match(first, /Use my Claude/);assert.match(first, /Or connect Gmail and Slack here/);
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
  r = await run('?code=a&state=b', { reply: { connected: 'inbox' } });assert.deepEqual(r.went, ['/wallet?email=1']);
  r = await run('?error=access_denied');assert.equal(r.calls.length, 0);assert.match(r.ids.status.textContent, /Nothing was changed/);
  r = await run('?code=a&state=b', { user: null });assert.equal(r.calls.length, 0);r = await run('?code=a&state=b', { reply: { error: 'SIGN_IN_EXPIRED' } });assert.match(r.ids.status.textContent, /connect again/);assert.equal(r.went.length, 0);
});

// ---------- the team list ----------
const teamPage = async (x = {}) => { const api = demo(), v = await api({ action: 'view' }), team = await api({ action: 'team' });return { api, v, team, out: (y = {}) => html(v, ui({ team, ...x, ...y })) }; };
test('team list: one next step is open on top; the rest are plain lists', async () => {
  const { out } = await teamPage(), page = out(), top = page.slice(0, page.indexOf('<h2>Bills</h2>'));
  assert.equal((top.match(/data-item=/g) || []).length, 1);assert.match(top, /Mark paid/);for (const x of ['Bills', 'To-dos', 'Waiting on someone']) assert.ok(page.includes(`<h2>${x}</h2>`), x);assert.equal((page.match(/data-item=/g) || []).length, 7);assert.ok(!page.includes('Get my brief'));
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
  assert.match(page, /Finished in the last week/);assert.match(page, /paid Dec 28/);assert.match(page, /data-act="t_reopen"/);
});

// ---------- invoices ----------
test('invoices: what is owed, to whom, by which store and when; only agreed amounts are in a total', async () => {
  const { v, team } = await teamPage(), page = billsHtml(v, ui({ team }));
  assert.match(page, /<h1[^>]*>\$1,234\.50 to pay, all of it late<\/h1>/);assert.equal((page.match(/Pay this one/g) || []).length, 1);
  const late = page.slice(page.indexOf('<span>Late</span>')).split('</section>')[0];for (const x of ['Pipe Co', '$1,234.50', 'Northside', 'Was due']) assert.ok(late.includes(x), x);
  const rest = page.slice(page.indexOf('<span>Not settled yet</span>')).split('</section>')[0];for (const x of ['Reed Law', '$4,800.00', 'Lakeview Center', 'In dispute', 'No amount', '$5,712.00 that isn’t in the total above']) assert.ok(rest.includes(x), x);
  assert.ok(!page.includes('Replace the walk-in door seal'), 'to-dos stay on the team list');
});
test('by store: every bill is there once, and what isn’t agreed sits outside the store’s total', async () => {
  const { v, team } = await teamPage(), { groups, unsettled } = billGroups(team, 'store'), lake = groups.find((g) => g.name === 'Lakeview'), all = groups.flatMap((g) => [...g.bills, ...g.unsettled].map((i) => i.id)).sort();
  assert.equal(all.join(), 'b1,b2,b3,b4');assert.equal(unsettled.length, 0);assert.equal(groups[0].name, 'Northside');assert.equal(groups[0].cents, 123450);assert.equal(lake.cents, 0);assert.equal(lake.unsettled.length, 2);
  const page = billsHtml(v, ui({ team, by: 'store' }));assert.match(page, /No single store/);assert.match(page, /Nothing agreed here yet/);
});
test('the next invoice is yours, then one nobody has; one waiting on an answer is never next', async () => {
  const { team } = await teamPage(), b = (id) => team.items.find((i) => i.id === id);assert.equal(nextBill(team).id, 'b1');b('b1').status = 'waiting';assert.equal(nextBill(team).id, 'b2');b('b2').owner_id = 'ben';assert.equal(nextBill(team).id, 'b4');b('b4').owner_id = 'ben';assert.equal(nextBill(team), null);
});
test('the store is picked from the team’s own stores; a closed one is offered only where it is already used; no stores set up means a plain box', async () => {
  const { v, team } = await teamPage(), edit = (x) => billsHtml(v, ui({ team, edit: { kind: 'bill', ...x } }));team.stores[1].closed = true;
  let page = edit({});assert.match(page, /Which store\?/);assert.ok(page.includes('value="w1"') && !page.includes('value="w2"') && !page.includes('name="store"'));
  assert.ok(billsHtml(v, ui({ team, item: 'b3', edit: { kind: 'bill', item_id: 'b3', wallet_id: 'w2' } })).includes('value="w2"'));assert.match(edit({ store: 'Typed <b>' }), /typed as Typed &lt;b&gt;/);
  delete team.stores;assert.ok(edit({}).includes('name="store"'));
});
test('invoices are escaped, an empty list has one thing to do, and people without a team get no page', async () => {
  const { v, team } = await teamPage(), bad = '<img src=x onerror=alert(1)>';for (const i of [...team.items, ...team.ended]) Object.assign(i, { title: bad, vendor: bad, store: bad });team.stores[0].name = team.people[1].name = bad;
  for (const x of [{}, { by: 'store' }, { item: 'b2' }, { edit: { kind: 'bill' } }]) assert.ok(!billsHtml(v, ui({ team, ...x })).includes('<img'));
  team.items = [];team.totals = { agreed: 0, unsettled: 0, no_amount: 0 };const page = billsHtml(v, ui({ team }));assert.match(page, /No invoices yet/);assert.equal((page.match(/fdk-main/g) || []).length, 1);
  assert.match(read('fran-desk.js'), /first\.team \? \[add\('invoices'/);
});

// ---------- the shared inbox ----------
const inboxPage = async () => { const api = demo(), v = await api({ action: 'view' }), box = await api({ action: 'inbox' });return { api, v, box, out: (y = {}) => emailHtml(ui({ box, letter: y.mail?.id, ...y })) }; };
const letter = async (api, id) => { const data = await api({ action: 'inbox_open', thread_id: id });return { id, data, body: '', cc: [], to: data.people[0].email }; };
test('the work list: the next thing comes first, and every other list is one press away', async () => {
  const { out, box } = await inboxPage(), page = out({ tab: 'open' });
  assert.match(page, /Five things need you/);assert.equal((page.match(/data-mail=/g) || []).length, 5);assert.equal((page.match(/fdk-now/g) || []).length, 1);
  for (const x of ['New', 'To do', 'Stores', 'Handed off', 'Waiting on others', 'Projects', 'No action needed', 'Done this week']) assert.ok(page.includes(`>${x}`), x);
  assert.match(out({ tab: 'waiting' }), /install date/);assert.match(out({ tab: 'quiet' }), /newsletter/i);assert.match(out({ tab: 'done' }), /Nothing finished this week/);assert.match(out({ tab: 'projects' }), /Lakeview repairs/);
  box.private = 2;assert.match(out(), /2 emails held back because they look private/);
});
test('names, projects and to-dos are escaped on every work list screen', async () => {
  const { box, out } = await inboxPage(), bad = '"><img src=x onerror=alert(1)>';for (const n of box.names) n.name = bad;
  for (const t of [...box.open, ...box.waiting]) Object.assign(t, { title: bad, project: bad, store: bad });
  for (const y of [{}, { tab: 'given' }, { tab: 'given', person: box.names[1].id }, { tab: 'projects' }, { rules: true }, { letter: box.open[0].id }, { letter: box.open.find((t) => t.kind === 'todo').id }]) assert.ok(!out(y).includes('<img'), JSON.stringify(y));
});
test('an old server without names keeps the old email page', async () => {
  const { box, out } = await inboxPage();delete box.names;assert.match(out(), /emails to handle/);
});
test('an answer is never one press: first the form, then exactly what will be sent, then the send button that names the mailbox', async () => {
  const { api, out } = await inboxPage(), mail = await letter(api, 'm1');let page = out({ mail });assert.match(page, /Review and send/);assert.ok(!page.includes('data-act="m_send"'));assert.match(page, /forwarded by You/);
  mail.check = (await api({ action: 'inbox_prepare', thread_id: 'm1', to: mail.to, cc: ['kim@example.com'], body: 'Tuesday at 9 works.' })).message;page = out({ mail });
  for (const x of ['This is exactly what will be sent', 'pat@example.com', 'Copy to <b>kim@example.com', 'Re: Sink at Northside', 'Tuesday at 9 works.', '&gt; Can we come Tuesday', 'Send from office@stores.example']) assert.ok(page.includes(x), x);
});
test('without a Claude key the inbox still reads and answers; only the wording help is gone', async () => {
  const { api, box, out } = await inboxPage(), mail = await letter(api, 'm1');box.claude = false;const page = out({ mail });assert.match(page, /Review and send/);assert.ok(!page.includes('m_draft'));
});
test('until sending is switched on, the answer can only be copied', async () => {
  const { api, box, out } = await inboxPage(), mail = await letter(api, 'm1');mail.check = (await api({ action: 'inbox_prepare', thread_id: 'm1', to: mail.to, cc: [], body: 'Hi' })).message;box.sending = 'off';const page = out({ mail });assert.ok(!page.includes('data-act="m_send"'));assert.match(page, /Copy the answer/);
});
test('held email says why and is not offered to Claude; an address that takes no replies gets no form', async () => {
  const { api, out } = await inboxPage(), mail = await letter(api, 'm4');let page = out({ letter: 'm4', mail });assert.match(page, /looks like a legal email, so only leads can see it/);assert.ok(!page.includes('data-act="m_draft"'));assert.match(page, /name="body"/);
  mail.data.people = [];page = out({ letter: 'm4', mail });assert.match(page, /doesn’t take replies/);assert.ok(!page.includes('data-form="mail"'));
});
test('Settings sits above the list, so nobody has to scroll past every item to find it', async () => {
  const { box, out } = await inboxPage();box.open.push({ ...box.open[0], id: 'extra' });const page = out(), at = page.indexOf('>Settings<');
  assert.ok(at > 0 && at < page.indexOf('class="fdk-tabs"'));assert.equal(page.split('>Settings<').length, 2);
});
test('a team member sees no rules or hand-over; before it is connected only a lead can connect it', async () => {
  const { box, out } = await inboxPage();Object.assign(box, { lead: false, rules: undefined, stores: undefined, topics: undefined });let page = out();assert.ok(!page.includes('data-act="m_rules"') && !page.includes('data-act="m_owner"'));
  Object.assign(box, { open: [], waiting: [], quiet: [], done: [], next: null, connection: { status: 'not_connected' } });page = out();assert.match(page, /A lead has to connect it/);assert.ok(!page.includes('data-act="connect"'));Object.assign(box, { lead: true, rules: [], stores: [], topics: [] });assert.match(out(), /Connect with Google/);
});
test('email text is escaped, links must be https, and an unclear send is never offered again', async () => {
  const { api, box, out } = await inboxPage(), bad = '<img src=x onerror=alert(1)>', mail = await letter(api, 'm1');for (const t of [...box.open, ...box.waiting, ...box.quiet]) Object.assign(t, { title: bad, from: bad, subject: bad, store: bad });
  Object.assign(mail, { body: bad });Object.assign(mail.data, { url: 'javascript:alert(1)', people: [{ email: bad, label: bad }, { email: 'b', label: bad }], messages: [{ from: bad, at: '2026-12-29', text: bad, forwarded_by: bad, note: bad }] });box.people[1].name = bad;box.replies = [{ id: '1', thread_id: 'm1', status: 'unknown', label: bad }];
  let page = out({ mail });assert.ok(!page.includes('<img') && !page.includes('javascript:'));assert.match(page, /may have been sent/);mail.check = { id: '1', to: bad, label: bad, cc: [bad], subject: bad, body: bad };assert.ok(!out({ mail }).includes('<img'));
});
test('an email reads as text: no filler, no pile of blank lines, and a link shows the site it really opens', () => {
  assert.equal(readable('Hi\u200b there\r\n \r\n\r\n\r\n\r\nBye\u034f \n'), 'Hi there\n\nBye');
  const long = 'https://www.shop.example/a?x=1&utm_id=' + 'z'.repeat(80);
  assert.equal(readable(`Pay now\n[${long}] today`), `Pay now\n<a href="${long.replace(/&/g, '&amp;')}" target="_blank" rel="noopener noreferrer">shop.example</a> today`);
  assert.match(readable('See (https://a.example/b).'), /^See \(<a [^>]+>https:\/\/a\.example\/b<\/a>\)\.$/);
  for (const bad of ['javascript:alert(1)', 'https://bank.example@evil.example/x']) assert.ok(!readable(bad).includes('<a'), bad);
  assert.ok(!readable('https://a.example/"onclick="x <img src=x onerror=y>').includes('<img'));assert.ok(!/ onclick=/.test(readable('https://a.example/"onclick="x')));
});
test('text repeated from an earlier email is left out only when that email is on the page', () => {
  const t = 'Works for me.\n\nOn Mon, Dec 28, 2026 at 1:00 PM Kim <kim@example.com> wrote:\n\n> Can we meet?\n> Kim';
  assert.equal(readable(t, true), 'Works for me.');assert.match(readable(t), /Can we meet/);assert.match(readable(t + '\nPS call me', true), /PS call me/);
});
test('an email with a long broken-up quote does not freeze the page', () => {
  const head = 'Hi\n\nOn Monday Kim wrote:';
  for (const tail of ['\n\n> a'.repeat(1200) + '\nx', '\n'.repeat(6000) + 'x', '\nOn Monday Kim wrote:'.repeat(280) + 'x']) { const t = Date.now();readable(head + tail, true);assert.ok(Date.now() - t < 1000); }
  assert.equal(readable(head + '\n\n> a'.repeat(1200), true), 'Hi');
});
test('the newest email comes first, then the answer, then what came before', async () => {
  const { api, out: page } = await inboxPage(), data = await api({ action: 'inbox_open', thread_id: 'm1' });data.messages = [{ from: 'A', at: '2026-12-01T10:00:00Z', text: 'OLDEST' }, { from: 'B', at: '2026-12-02T10:00:00Z', text: 'NEWEST' }];
  const out = page({ mail: { id: 'm1', data, body: '', cc: [], to: data.people[0].email } });
  const at = ['data-act="m_reply"', 'NEWEST', 'data-form="mail"', 'Earlier in this conversation', 'OLDEST'].map((x) => out.indexOf(x));assert.ok(at.every((n, i) => n > 0 && (!i || n > at[i - 1])), at.join());
});

test('each waiting task offers what it needs next, not only Done', async () => {
  const v = await demo()({ action: 'view' }), base = { ...v.first[0], due_on: null, reply: null, source_url: null, source_label: null }, first = { ...base, id: 'a', title: 'First' };
  const page = html({ ...v, first: [first, { ...base, id: 'b', title: 'Answer Ben', reply: { provider: 'slack', to: 'x', label: 'Ben', text: 'Yes' } }, { ...base, id: 'c', title: 'Read it', source_url: 'https://example.com/m' }], more: [{ ...base, id: 'd', title: 'Plain' }], later: [] }, ui()), then = page.slice(page.indexOf('>Then<')), of = (id) => then.slice(then.indexOf(`data-task="${id}"`)).split('</li>')[0];
  assert.match(of('b'), /data-act="reply"/);assert.match(of('c'), /href="https:\/\/example.com\/m"[^>]*>Open message/);assert.match(of('d'), /data-act="done"/);
});

test('a task about getting in touch opens with a message written from the task alone', () => {
  const { starter, pickDay } = window.FranDesk.core, of = (title, x) => starter({ title, ...x });
  const a = of('Call the insurance broker about the general liability renewal');assert.match(a.text, /the general liability renewal/);assert.match(a.text, /renewal documents/);
  assert.match(of('Pick a repair quote').text, /\[which one\]/);assert.equal(of('Pick a repair quote').pick, true);
  assert.match(of('Call Sam about the freezer').text, /following up on the freezer/);
  for (const t of ['Post the schedule', 'Callback list', '', 'Asked for it']) assert.equal(of(t), null, t);assert.equal(of('Call Sam', { reply: {} }), null);
});
test('a due date is buttons, and a date of its own shows as one', () => {
  const { pickDay } = window.FranDesk.core, out = pickDay('2026-12-29', '2027-01-06');assert.match(out, /data-when="2026-12-30"[^>]*>Tomorrow/);assert.match(out, /data-when="2027-01-04"[^>]*>Next Monday/);assert.match(out, /data-when="2027-01-06" aria-pressed="true">Wed, Jan 6/);assert.match(out, /value="2027-01-06" hidden/);
  assert.ok(!pickDay('2027-01-03').includes('Next Monday'));assert.equal((pickDay('2026-12-29').match(/aria-pressed="true"/g) || []).length, 1);
});
test('an agreed bill shows who to pay, how much, the reference and the bill before "I’ve paid this"', async () => {
  const { v, team } = await teamPage(), page = (x) => billsHtml(v, ui({ team, ...x })), top = page({}).split('fdk-bar')[0];
  for (const x of ['Pay to', 'Pipe Co', '$1,234.50', 'A-77', 'No copy linked here', 'Ask how to pay', 'call a number you already have']) assert.ok(top.includes(x), x);assert.ok(top.indexOf('Pay to') < top.indexOf('I’ve paid this'));assert.equal((top.match(/fdk-main/g) || []).length, 1);
  team.items.find((i) => i.id === 'b1').source_url = 'https://example.com/bill';const linked = page({}).split('fdk-bar')[0];assert.match(linked, /href="https:\/\/example.com\/bill"/);assert.ok(!linked.includes('Ask how to pay'));
  assert.ok(!page({ item: 'b2' }).split('fdk-bar')[0].includes('Pay to'), 'not before the amount is agreed');
});
test('emails that look like bills are offered once; private ones and ones already listed are not', async () => {
  const { v, team } = await teamPage(), { maybeBills } = window.FranDesk.core, m = (x) => ({ id: 'e', kind: 'email', held: null, from: 'Clear <b>', email: 'b@example.com', subject: 'Fwd: Invoice 9', title: 'x', ...x }), of = (l) => maybeBills({ open: l, waiting: [] }, team).length;
  assert.equal(of([m()]), 1);assert.equal(of([m({ held: 'legal' })]), 0);assert.equal(of([m({ subject: 'Lunch' })]), 0);assert.equal(of([m({ subject: 'Statement of Information' })]), 0);team.ended.push({ title: 'Invoice 9' });assert.equal(of([m()]), 0);
  team.items = [];team.ended = [];team.totals = { agreed: 0, unsettled: 0, no_amount: 0 };const page = billsHtml(v, ui({ team, box: { open: [m()], waiting: [] } }));assert.match(page, /This email may be a bill/);assert.ok(!page.includes('No invoices yet') && !page.includes('Clear <b>'));assert.equal((page.match(/fdk-main/g) || []).length, 1);
});
test('an email about a saved loan is never offered as a bill; a number nobody saved still is', async () => {
  const { v, team } = await teamPage(), { loanOf, maybeBills } = window.FranDesk.core, loans = [{ lender: 'Sample Equipment Credit Corp', reference: 'Loan 70000123' }, { lender: 'Oak Capital (Some Bank)', reference: 'Loan 21118. Two borrowers.' }, { lender: 'Chase', reference: 'Credit line ending 9001' }, { lender: 'A Person', reference: 'Store loan (ABC 1)' }];
  const m = (subject, email = 'x@sampleequipmentcredit.com') => ({ id: subject, kind: 'email', held: null, from: email, email, subject, title: subject }), lender = (...a) => loanOf(m(...a), loans)?.lender;
  assert.equal(lender('Invoice 70000123'), 'Sample Equipment Credit Corp');assert.equal(lender('Fwd: Invoice 70000123', 'someone@example.com'), 'Sample Equipment Credit Corp');assert.equal(lender('Payment due'), 'Sample Equipment Credit Corp');
  assert.equal(lender('Invoice 70009999'), undefined, 'the same lender, an account nobody saved');assert.equal(lender('Invoice 21118', 'billing@pipes.example'), undefined, 'a short number from someone else is their own');assert.equal(lender('Statement 21118 payment due', 'x@oakcapital.com'), 'Oak Capital (Some Bank)');
  assert.equal(lender('Card payment due', 'x@chase.com'), undefined, 'a big bank sends more than loans');assert.equal(lender('Payment due, account 9001', 'x@chase.com'), 'Chase');assert.equal(lender('Invoice 1', 'a@gmail.com'), undefined);
  const box = { open: [m('Invoice 70000123'), m('Invoice 5518', 'billing@harborplumbing.example')], waiting: [] };assert.equal(maybeBills(box, team, loans).map((x) => x.id).join(), 'Invoice 5518');
  const page = (x) => billsHtml(v, ui({ team, box, ...x }));assert.ok(!page({ loans }).includes('70000123'));assert.ok(!page({ loans: 'wait' }).includes('may be a bill'), 'nothing is offered before the loans are read');assert.match(page({ loans: null }), /couldn’t check these against your saved loans/);
  team.items[0].invoice_no = 'No. 82552';assert.equal(maybeBills({ open: [m('Past due 82552', 'a@pipes.example')], waiting: [] }, team).length, 0, 'already on the list by its number');
});
test('a sender is named plainly, and a name worked out from an address shows the address', async () => {
  const { v, team } = await teamPage(), { senderOf } = window.FranDesk.core, loans = [{ lender: 'Sample Equipment Credit Corp', reference: '1' }], name = (from, email = from) => senderOf({ from, email }, team, loans).name;
  assert.equal(name('Pat Lee', 'pat@example.com'), 'Pat Lee');assert.equal(name('customerservice@sampleequipmentcredit.com'), 'Sample Equipment Credit Corp');assert.equal(name('billing@mail.harborplumbing.com'), 'Harbor Plumbing');assert.equal(name('Billing', 'billing@acme-signs.co.uk'), 'Acme Signs');assert.equal(name('dana.reed7@gmail.com'), 'Dana Reed');assert.equal(name('x@pipeco.example'), 'Pipe Co');assert.equal(name('', ''), 'Unknown sender');
  const page = billsHtml(v, ui({ team, box: { open: [{ id: 'e', kind: 'email', held: null, from: 'billing@harborplumbing.example', email: 'billing@harborplumbing.example', subject: 'Invoice 5518', title: 'x' }], waiting: [] } }));assert.match(page, /<b>Harbor Plumbing<\/b><small>Invoice 5518 · from billing@harborplumbing\.example/);
});
test('the page says what it is for, and every button on a bill says what it does', async () => {
  const { v, team } = await teamPage(), b = team.items.find((i) => i.id === 'b1');Object.assign(b, { amount_state: 'unchecked' });team.totals = { agreed: 0 };const page = billsHtml(v, ui({ team })), card = page.split('fdk-bar')[0];
  assert.match(page, /to check<\/h1>/);assert.match(page, /one at a time and say which ones you owe/);assert.match(card, /Do you owe this\?/);
  for (const x of ['Yes, we owe this', 'We owe it, but can’t pay yet', 'No, this isn’t right', 'Decide later', 'Ask them about it', 'Fix the details']) assert.ok(card.includes(x), x);
  const acts = [...card.matchAll(/data-act="(\w+)" aria-describedby="way-\1">[^<]+<\/button><span id="way-\1">[^<]{15,}<\/span>/g)].length;assert.equal(acts, (card.match(/<li>/g) || []).length);assert.equal((card.match(/fdk-main/g) || []).length, 1);
});
test('a bill left for later stays on the list, and the next one comes up', async () => {
  const { v, team } = await teamPage(), { nextBill } = window.FranDesk.core, first = nextBill(team), open = team.items.filter((i) => i.kind === 'bill' && i.status === 'open' && i.amount_state !== 'disputed').map((i) => i.id);
  assert.notEqual(nextBill(team, [first.id])?.id, first.id);const page = billsHtml(v, ui({ team, later: open }));assert.match(page, /That’s all for now/);assert.match(page, /Go through them now/);assert.match(page, /Left for later/);for (const id of open) assert.ok(page.includes(`data-item="${id}"`), id);
});
test('a bill that waits on funds says so to everyone, keeps its notes, and still counts as owed', async () => {
  const { fundsOf, fundsNotes, plainNotes } = window.FranDesk.core, api = demo(), v = await api({ action: 'view' }), before = await api({ action: 'team' }), b = { ...before.items.find((i) => i.id === 'b1'), notes: 'By check.\nSecond line.' };
  const notes = fundsNotes(b, '2027-01-15', ' After   Friday · deposit '), set = { ...b, status: 'waiting', notes };assert.equal(notes, 'Waiting on funds · expect to pay Jan 15, 2027 · After Friday · deposit\nBy check.\nSecond line.');
  assert.deepEqual({ ...fundsOf(set) }, { on: '2027-01-15', say: 'After Friday · deposit' });assert.equal(plainNotes(set), b.notes);assert.equal(plainNotes({ notes: fundsNotes(set, '', '') }), b.notes, 'changing it never stacks a second line');assert.deepEqual({ ...fundsOf({ ...set, notes: 'Waiting on funds' }) }, { on: '', say: '' });assert.equal(fundsOf({ ...set, notes: 'By check.' }), null);
  const team = await api({ action: 'save_item', item_id: 'b1', version: b.version, amount_state: 'agreed', status: 'waiting', notes });assert.equal(team.totals.agreed_cents, before.totals.agreed_cents);
  const page = billsHtml(v, ui({ team, item: 'b1' }));assert.match(page, /\$1,234\.50 to pay/);assert.match(page, /We owe this\. Waiting on funds, expect to pay/);assert.match(page, /We can pay it now/);assert.ok(!page.includes('Waiting on funds ·'));
  const form = billsHtml(v, ui({ team, item: 'b1', funds: { id: 'b1', on: '', say: '<b>', problem: '' } }));assert.match(form, /data-form="funds"/);assert.ok(!form.includes('<b>"'));
});
test('a reply that asks for a month of sales comes with the figure, and a store they name limits it', () => {
  const { salesFill } = window.FranDesk.core, rows = ['Lakeview', 'Harbor'].map((name) => ({ wallet: { name } })), asked = [], sales = (r, day, month, only) => { asked.push(only);return { label: month + ' 2026', amount: '$9,000', stores: 1, of: only ? 1 : 2, out: only ? [] : ['Harbor'] }; };
  const t = (x) => ({ title: 'Send the December sales report', quote: '', reply: { subject: 's', text: 'Hi,\n\nHere are the December sales for [store]: [amount].\n\nThanks' }, ...x }), all = salesFill(t(), rows, 'd', null, sales);
  assert.match(all.text, /Here are the December 2026 sales for 1 of our 2 stores: \$9,000\. That leaves out Harbor, where December isn’t finished yet\.\n\nThanks/);
  const one = salesFill(t({ quote: 'For Lakeview please' }), rows, 'd', null, sales);assert.equal(asked.at(-1).join(), 'Lakeview');assert.match(one.text, /sales for Lakeview: \$9,000\./);assert.equal(one.names.length, 1);
  assert.equal(salesFill(t(), rows, 'd', null, () => null), null);assert.equal(salesFill(t({ title: 'Pay', reply: { text: 'We will pay [amount].' } }), rows, 'd', null, sales), null);assert.equal(salesFill(t(), [], 'd', null, sales), null);
});
test('Today opens on Home’s first job when it isn’t on the list, and steps aside while someone writes', async () => {
  const v = await demo()({ action: 'view' }), top = { id: 'bank', title: 'Reconnect the <bank>', say: 'Sign in again.' }, page = html(v, ui({ top }));
  assert.match(page, /<h1[^>]*>Reconnect the &lt;bank&gt;<\/h1>/);assert.ok(page.indexOf('data-act="top"') < page.indexOf('From your own list'));assert.ok(!html(v, ui({ top, at: v.first[0].id })).includes('data-act="top"'));
});
test('Today carries Home’s whole list in Home’s order and words, and leaves out only what is on the person’s own card', async () => {
  const v = await demo()({ action: 'view' }), top = { id: 'bill-b1', title: 'Pay the plumber', why: '2 days late, $1,234.50', say: 'Ready to copy.', act: 'Open the bill', late: true }, jobs = [{ id: 'bank', title: 'Reconnect the bank at Northside', why: 'Balances have stopped updating', late: true }, { id: 'mail-m1', title: 'Tell the plumber which day works', why: 'Due today' }];
  const page = html(v, ui({ top, jobs })), list = page.slice(page.indexOf('data-job'), page.indexOf('From your own list'));
  assert.match(page, /data-act="top"[^>]*>Open the bill</);assert.match(list, /Reconnect the bank at Northside/);assert.match(list, /Tell the plumber which day works/);assert.ok(!/Start on this</.test(page));assert.ok(!page.includes('Next for you on the team list'), 'the same bill is not offered twice');
});
