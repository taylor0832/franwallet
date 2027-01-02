// The new Today and Work (preview only): one list, five steps, nothing sent, nothing called finished without proof. Made-up stores only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), src = read('fran-work.js'), window = {};
globalThis.document = { querySelector: () => null, getElementById: () => null, body: null };globalThis.location = { search: '' };
new Function('window', 'sb', 'SUPABASE_URL', 'SUPABASE_ANON_KEY', read('fran-desk.js'))(window);new Function('window', read('fran-home.js'))(window);new Function('window', src)(window);
const { build, followUp, nudge } = window.FranWork.core, day = '2027-01-01';
const letter = { to: 'your insurance broker', subject: 'Policy renewal', text: 'Hi,\n\nPlease send the renewal.\n\nThanks' };
const job = (id, x = {}) => ({ id, title: 'Check the insurance at Eastgate', why: 'Ended Dec 20', say: 'Ask the broker.', read: 'Checked 4 stores', list: [{ name: 'Eastgate', note: 'Ended Dec 20' }], draft: letter, ...x }), x = (o) => ({ today: day, ...o });
const asked = (id, follow = '2027-01-05') => ({ [id]: { title: 'Check the insurance at Eastgate', kind: 'Records', to: 'your insurance broker', at: '2026-12-30', follow, draft: letter } });

test('a sent message waits, then comes back with a follow-up if the records still show the problem', () => {
  const wait = build(x(), [job('insurance')], asked('insurance'));assert.equal(wait.need.length, 0);assert.equal(wait.hand[0].step, 2);
  const back = build(x(), [job('insurance')], asked('insurance', day));assert.equal(back.need.length, 1);assert.match(back.need[0].title, /^Follow up with your insurance broker/);assert.match(back.need[0].draft.subject, /^Following up: /);
  assert.equal(nudge(nudge(letter)).subject, 'Following up: Policy renewal');
});
test('a job is checked only when the records prove it', () => {
  assert.equal(build(x(), [], asked('insurance')).done[0].step, 4);
  const unsure = build(x(), [], asked('deadline-7'));assert.equal(unsure.done.length, 0);assert.equal(unsure.need[0].confirm, true);
  for (const o of [{ loading: true }, { failed: 1 }]) { const l = build(x(o), [], asked('insurance'));assert.equal(l.done.length + l.need.length, 0, 'a store that didn’t load proves nothing');assert.equal(l.hand.length, 1); }
});
test('a bill marked paid is never called checked, and private email never shows', () => {
  const l = build(x({ team: { me: 'me', people: [], items: [], ended: [{ id: '1', kind: 'bill', title: 'Sink', status: 'done', paid_on: day, amount_cents: 100 }] }, box: { me: 'me', names: [], people: [], open: [{ id: 'm1', kind: 'email', title: 'Private', from: 'A', held: 'legal' }], waiting: [], done: [{ id: 'm2', title: 'Private too', held: 'legal' }] } }), []);
  assert.equal(l.done.length, 1);assert.equal(l.done[0].step, 3);assert.match(l.done[0].short, /Not matched to the bank/);assert.doesNotMatch(JSON.stringify(l), /Private/);
});
test('a message goes straight from Gmail only with one address, nothing to attach and Gmail connected for sending', () => {
  const { direct } = window.FranWork.core, ui = { mailbox: 'me@example.com' }, d = (draft, s = {}) => direct({ draft: { to: 'Dana', subject: 's', text: 't', ...draft }, s }, ui);
  assert.equal(d({ email: 'dana@landlord.example' }), true);assert.equal(d({ email: ' dana@landlord.example ' }), true);
  assert.equal(d({ email: '' }), false, 'no address');assert.equal(d({ email: 'a@x.example, b@x.example' }), false, 'two addresses');assert.equal(d({ email: 'a@x.example', cc: 'b@x.example' }), false, 'a copy line');
  assert.equal(d({ email: 'a@x.example' }, { attach: 'Attach the report.' }), false);assert.equal(d({ email: 'a@x.example' }, { phone: '(555) 010-0142' }), false);
  assert.equal(direct({ draft: { email: 'a@x.example' }, s: {} }, { mailbox: '' }), false, 'Gmail isn’t connected');
});
test('a message FranWallet sent is proof; a person’s word is not', () => {
  const sent = { title: 'Send Harbor’s sales', kind: 'Records', to: 'Sample Property Group', at: day, done: true, said: 'Sent to Sample Property Group from your Gmail.' }, said = { ...sent, said: 'You sent it to Sample Property Group.' };
  const a = build(x(), [job('report-1', { ends: true })], { 'report-1': sent }).done[0], b = build(x(), [job('report-1', { ends: true })], { 'report-1': said }).done[0];
  assert.equal(a.step, 4);assert.match(a.next, /went out from FranWallet/);assert.equal(b.step, 3);assert.match(b.next, /because you said so/);
  const wait = build(x(), [job('insurance')], { insurance: { ...asked('insurance').insurance, sent: true } }).hand[0];assert.match(wait.log.at(-1)[1], /^Sent to your insurance broker from your Gmail\.$/);
});
test('what was read and raised nothing is listed, and a count is never rounded up', () => {
  const { checked } = window.FranWork.core, row = (name, summary) => ({ wallet: { id: name, name }, summary });
  const fine = { bankDate: day, pay: { through: '2026-12-31' }, latest: true, booksDate: day, insurance: [{ expiration: '2027-04-30' }], scheduling: { days: [{ date: '2026-12-28', hours: 40 }, { date: '2027-01-04', hours: 40, published_hours: 40 }] } };
  const rows = [row('Lakeview', fine), row('Northside', { ...fine, bankAction: true, bankDate: '2026-12-20' }), row('Eastgate', { ...fine, latest: false, booksDate: null }), { wallet: { id: 'x' }, error: true }];
  const c = Object.fromEntries(checked(x({ rows }), [{ id: 'bank', list: [{ name: 'Northside' }] }]).map((k) => [k.id, k]));
  assert.equal(c.bank.state, 'you');assert.equal(c.bank.note, 'Northside is on your list');
  assert.equal(c.payroll.state, 'ok');assert.equal(c.payroll.note, 'On file at all 3 stores, newest payday Dec 31');
  assert.equal(c.books.state, 'part');assert.equal(c.books.note, 'Updated at 2 of 3 stores, newest today');
  assert.equal(c.insurance.note, '3 policies on file, none ending within 60 days');assert.equal(c.schedule.state, 'ok', 'Jan 1, 2027 is a Friday');
  assert.equal(checked(x({ rows, today: '2027-01-05' }), []).find((k) => k.id === 'schedule').note, 'Next week is checked from Wednesday');
  const unposted = rows.map((r) => r.summary ? { ...r, summary: { ...r.summary, scheduling: { days: [{ date: '2026-12-28', hours: 40 }] } } } : r), gap = checked(x({ rows: unposted }), []).find((k) => k.id === 'schedule');assert.equal(gap.state, 'part');assert.equal(gap.note, 'Next week isn’t fully posted at 3 stores', 'a gap with no job on the list is still named');
  assert.deepEqual(checked(x({ rows, loading: true }), []), []);assert.equal(checked(x({ rows: [row('Harbor', {})] }), []).find((k) => k.id === 'bank').note, 'No balance to read yet');
});
test('an email is a job only when something has to be done about it; the rest are counted, not listed', () => {
  const mail = (id, o = {}) => ({ id, subject: 'Subject ' + id, from: 'Pat', status: 'open', owner_id: 'me', ...o });
  const open = [mail('receipt', { hint: { do: 'nothing' } }), mail('news', { needs: 'nothing' }), mail('plain', { subject: 'FINAL NOTICE: account sent to collections' }), mail('reply', { needs: 'reply' }), mail('pay', { hint: { do: 'pay' } }), mail('dated', { due_on: '2027-01-04' }), mail('todo', { kind: 'todo', hint: { do: 'nothing' } }), mail('given', { given_to: 'ben', hint: { do: 'nothing' } }), mail('held', { held: true, needs: 'reply' })];
  const l = build(x({ box: { me: 'me', open, waiting: [mail('wait', { status: 'waiting' })], names: [{ id: 'ben', name: 'Ben' }] } }), []);
  assert.deepEqual(l.hand.map((j) => j.id).sort(), ['mail-dated', 'mail-given', 'mail-pay', 'mail-plain', 'mail-reply', 'mail-todo', 'mail-wait']);assert.equal(l.quiet, 2, 'a receipt and a newsletter; a held one is private and not counted');
  const unread = l.hand.find((j) => j.id === 'mail-plain');assert.equal(unread.fresh, true);assert.equal(unread.title, 'Read the email from Pat', 'a job is named for what to do');assert.match(unread.short, /FINAL NOTICE/, 'the subject line stays in the small print');assert.match(unread.short, /Not sorted yet, so it may need you/, 'an email nobody has read is never called nothing to do');assert.ok(!l.hand.filter((j) => j.id !== 'mail-plain').some((j) => j.fresh));
  const ids = window.FranHome.core.deskStarts({ lead: false, open: [open[0], open[1], open[3], open[6]] }, null, day).out.map((q) => q.id);assert.deepEqual(ids.sort(), ['mail-reply', 'mail-todo'], 'Today’s cards never start from a receipt or a newsletter');
});
test('one store’s page gets the checked list from its own summary, and a gap with no job is never called fine', () => {
  const { checked } = window.FranWork.core, one = (summary) => Object.fromEntries(checked(x({ one: { name: 'Harbor' }, check: [{ wallet: { id: 'h', name: 'Harbor' }, summary }] }), []).map((k) => [k.id, k]));
  const ok = one({ bankDate: day, pay: { through: '2026-12-31' }, latest: true, booksDate: day, insurance: [{ expiration: '2027-04-30' }] });
  assert.equal(ok.bank.note, 'Read at this store, newest today');assert.equal(ok.payroll.state, 'ok');assert.equal(ok.insurance.note, '1 policy on file, none ending within 60 days');
  const bad = one({ bankDate: '2026-12-20', bankAction: true, insurance: [{ expiration: '2027-01-20' }, { expiration: '2027-06-01' }] });
  assert.equal(bad.bank.note, 'The bank needs a new sign-in');assert.notEqual(bad.bank.state, 'ok');assert.equal(bad.insurance.state, 'part');assert.equal(bad.insurance.note, '1 of 2 saved policies has ended or ends within 60 days');assert.equal(bad.payroll.note, 'No pay run to read yet');
});
test('follow-ups skip the weekend', () => { assert.equal(followUp('2027-01-01'), '2027-01-05');assert.equal(followUp('2027-01-04'), '2027-01-06'); });
test('no dropdowns or folded parts, a message leaves only from the send press, and it stays off until the person opens it', () => {
  assert.doesNotMatch(src, /<(details|summary|select)\b/);assert.doesNotMatch(src, /inbox_send|inbox_prepare/);
  // One place sends, and it is the press on the card's own button.
  assert.equal(src.split('send_message').length, 2);assert.equal(src.split('prepare_message').length, 2);const press = src.slice(src.indexOf('    send: async (j) =>'), src.indexOf('    sent: (j) =>'));assert.match(press, /prepare_message[\s\S]*send_message/);assert.match(press, /!direct\(j, ui\)\) return/);assert.match(src, /mode === '1' \|\| asked\.get\('view'\) === 'now'/);assert.ok(read('wallet.html').indexOf('fran-work.js') > read('wallet.html').indexOf('fran-home.js'));
});

// ---------- supplies, landlord reports and local businesses (fran-jobs.js) ----------
new Function('window', read('fran-jobs.js'))(window);const J = window.FranJobs;
test('a supply budget is a share of projected sales, and a store with no projection is named, not guessed', () => {
  const b = J.budgets({ stores: [{ name: 'A', projected: 10000, paid: 2000, sales: 10000 }, { name: 'B', projected: null, paid: 1000, sales: 10000 }] });
  assert.equal(b.total, 1600);assert.deepEqual(b.missing, ['B']);assert.equal(b.spent, 15);assert.equal(b.over, 1);
  assert.equal(J.budgets({ stores: [{ name: 'A', projected: 1, paid: 1, sales: 1 }, { name: 'B', projected: 1 }] }).spent, null, 'one store without spending leaves the total unknown');
  const [s] = J.make({ supply: { week: '2027-01-04', stores: [{ name: 'A', projected: 10000 }, { name: 'B', projected: null }] } }, day);assert.match(s.say, /No projection yet for B/);assert.doesNotMatch(s.draft.text, /B:/);
  assert.equal(J.make({ supply: { week: '2027-01-04', stores: [{ name: 'B', projected: null }] } }, day).length, 0);
  assert.deepEqual(['2027-01-01', '2027-01-03', '2027-01-04', '2027-01-06', '2027-01-07'].map(J.orderWeek), ['2027-01-04', '2027-01-04', '2027-01-04', '2027-01-04', '2027-01-11']);
});
test('an order adds back what is used before the delivery, rounds up, and is never made from an empty box', () => {
  assert.equal(J.orderLine({ have: '3.5', use: '1', need: '6' }), 4);assert.equal(J.orderLine({ have: '9', use: '1', need: '6' }), 0);assert.equal(J.orderLine({ have: '0.3', use: '0.1', need: '0.2' }), 0);
  assert.equal(J.orderLine({ have: '3', need: '6' }), null);assert.equal(J.orderLine({ have: 'a few', use: '0', need: '6' }), null);
  const o = J.order([{ name: 'Flour', have: '1', use: '0', need: '2' }, { name: 'Eggs', have: '1' }]);assert.equal(o.ready, false);assert.match(J.orderText('A', o), /Flour: 1 case\b/);assert.match(J.orderText('A', o), /Not worked out yet: Eggs/);
});
test('a landlord report waits for the real gross figure and never fills in net sales', () => {
  const data = J.demo(day), r = J.make({ reports: data.reports }, day)[0];assert.match(r.draft.text, /\[gross sales\]/);assert.doesNotMatch(r.draft.text, /31,200/);
  assert.equal(r.fill.check('').ok, false);assert.equal(r.fill.check('lots').ok, false);assert.equal(r.fill.check('$32,300.10').value, 32300.1);assert.equal(r.fill.check('32,300.10').odd, false);assert.equal(r.fill.check('52,300').odd, true);
  const a = { [r.id]: { title: r.title, kind: 'Records', to: 'x', at: day, done: true, said: 'You sent it.' } }, l = build(x(), [r], a);assert.equal(l.done[0].step, 3, 'said, not proven');assert.equal(l.need.length, 0);
});
test('outreach goes out a couple a day, comes back for a follow-up, and ends when they answer', () => {
  const grow = ['a', 'b', 'c'].map((id) => ({ id, store: 'S', title: 'Write to ' + id, to: id, say: '', text: 'Hi,\n\nHello' })), at = (d, asked) => build({ today: d }, J.make({ grow }, d, asked), asked);
  const one = at(day, {});assert.deepEqual([one.need.length, one.hand.length], [2, 1]);assert.match(one.hand[0].short, /Monday, Jan 4/);
  const wrote = { 'grow-a': { title: 'Write to a', kind: 'Growth', to: 'a', at: day, follow: '2027-01-07', draft: letter } };assert.equal(at(day, wrote).need.length, 2, 'the next one moves up');
  assert.match(at('2027-01-07', wrote).need[0].title, /^Follow up with a/);
});
test('the jobs file holds no address, name or figure from a real store', () => { const s = read('fran-jobs.js');assert.deepEqual([...new Set(s.match(/[\w.]+@[\w.]+/g))], ['sales@landlord.example', 'office@school.example']);assert.doesNotMatch(s, /fetch\(|localStorage|XMLHttp/); });
test('a monthly report compares with what was sent before, names missing sales days, and covers a quarter', () => {
  const J = window.FranJobs, one = (o) => J.make({ reports: [{ id: 'q', store: 'Harbor', month: '2026-12', due: '2027-01-20', to: 'Sample Property Group', email: 'sales@landlord.example', net: 1000, past: [{ gross: 1100, net: 1000 }, { gross: 1050, net: 1000 }], ...o }] }, '2027-01-25')[0];
  const a = one({ last: { month: '2026-11', at: '2026-12-07' } });assert.equal(a.read, 'November’s was marked sent Dec 7.');assert.equal(a.late, true);assert.match(a.fill.hint, /\$1,050 to \$1,100/);
  const b = one({ firm: false, net: null, missing: 2 });assert.equal(b.late, false);assert.match(b.say, /usually goes out around Jan 20\. .*2 days of sales haven’t loaded yet/);assert.equal(b.fill.hint, '');
  const c = one({ months: 3, attach: true });assert.match(c.title, /October to December sales/);assert.match(c.draft.subject, /October to December 2026/);
});

test('a bill set aside as waiting says Asked only when a message to someone is on record', () => {
  const bill = (id, o = {}) => ({ id, kind: 'bill', title: 'Pay ' + id, vendor: 'Acme Locks', store: 'Harbor', status: 'waiting', amount_cents: 12000, ...o });
  const l = build(x({ team: { me: 'me', people: [{ id: 'ben', name: 'Ben' }], items: [bill('quiet'), bill('wrote', { wrote: { by: 'You', to: 'Acme Locks', at: '2026-12-29T10:00:00Z' } }), bill('ben', { owner_id: 'ben' })] } }), []), by = Object.fromEntries(l.hand.map((j) => [j.id, j]));
  assert.equal(by['bill-quiet'].step, 0, 'nobody was asked, so it is only found');assert.equal(by['bill-quiet'].short, 'On hold. $120.00 to confirm.', 'said plainly, and nothing is claimed about messages nobody recorded');assert.doesNotMatch(by['bill-quiet'].short, /Waiting on/);assert.equal(by['bill-quiet'].rest, true);
  assert.equal(by['bill-wrote'].step, 2);assert.match(by['bill-wrote'].short, /^Waiting on Acme Locks/);assert.equal(by['bill-ben'].step, 2);assert.match(by['bill-ben'].short, /^With Ben/);
});
test('an email joins its bill only when sender, store and details agree, and is named inside the job', () => {
  const items = [{ id: 'b1', kind: 'bill', title: 'Pay the workers’ comp bill', vendor: 'The Granite Mutual', store: 'Harbor', status: 'open', due_on: '2027-01-10', invoice_no: 'GM-1001', amount_cents: 45000 }];
  const mail = (id, o = {}) => ({ id, kind: 'email', from: 'Granite Mutual', subject: 'Your bill is ready', status: 'open', owner_id: 'me', at: '2026-12-30T09:00:00Z', hint: { do: 'pay', store: 'Harbor' }, ...o });
  const open = [mail('same'), mail('same-date', { hint: { do: 'pay', store: 'Harbor', due_on: '2027-01-10' } }), mail('other-store', { hint: { do: 'pay', store: 'Eastgate' } }), mail('other-date', { hint: { do: 'pay', store: 'Harbor', due_on: '2027-02-10' } }), mail('other-invoice', { subject: 'Invoice GM-2002 is ready' }), mail('other-amount', { subject: 'You owe $612.00' }), mail('no-store', { hint: { do: 'pay' } }), mail('unsorted', { hint: undefined }), mail('todo', { kind: 'todo', title: 'Call Granite' }), mail('other-firm', { from: 'Slate Mutual' })];
  const l = build(x({ team: { me: 'me', people: [], items }, box: { me: 'me', names: [], people: [], open, waiting: [] } }), []), job = l.hand.find((j) => j.id === 'bill-b1'), ids = l.hand.map((j) => j.id);
  assert.deepEqual(job.mails.map((m) => m.id), ['same', 'same-date']);assert.match(job.short, /Two emails are about it\.$/);assert.ok(job.log.some(([, d]) => /Granite Mutual wrote: “Your bill is ready”/.test(d)));
  for (const id of ['other-store', 'other-date', 'other-invoice', 'other-amount', 'no-store', 'unsorted', 'todo', 'other-firm']) assert.ok(ids.includes('mail-' + id), id + ' stays on the list by itself');assert.ok(!ids.includes('mail-same'));
  const two = build(x({ team: { me: 'me', people: [], items: [...items, { ...items[0], id: 'b2', invoice_no: 'GM-1002' }] }, box: { me: 'me', names: [], people: [], open: [mail('same')], waiting: [] } }), []);assert.ok(two.hand.some((j) => j.id === 'mail-same'), 'two bills fit, so the email is not guessed into either');
  const first = build(x({ team: { me: 'me', people: [], items }, box: { me: 'me', names: [], people: [], open: [mail('same')], waiting: [] } }), [{ id: 'mail-same', mail: 'same', title: 'Your bill is ready', why: 'Email from Granite Mutual' }]);assert.equal(first.need.length, 0, 'the same email is not a second card on Today');
});
test('your own test message and emails about saved loans stay off Work; an email job is named for what to do', () => {
  const mail = (id, o = {}) => ({ id, kind: 'email', from: 'Pat', email: 'pat@example.com', subject: 'Subject ' + id, status: 'open', owner_id: 'me', ...o });
  const box = { me: 'me', names: [], people: [], open: [mail('loan', { from: 'Ridge Lending', subject: 'Contract 55512345 payment notice', hint: { do: 'pay', store: 'Harbor' } }), mail('loan-like', { from: 'Ridge Lending', subject: 'Contract 99900011 payment notice', hint: { do: 'pay' } }), mail('named', { hint: { do: 'pay', title: 'Check the payment Pat says is missing' } }), mail('reply', { needs: 'reply' }), mail('save', { hint: { do: 'save' } })], waiting: [mail('self', { status: 'waiting', email: 'Owner@Example.com', subject: 'Trying it out' }), mail('out', { status: 'waiting' })] };
  const l = build(x({ email: 'owner@example.com', loans: [{ reference: '55512345', lender: 'Ridge Lending' }], box }), [{ id: 'mail-self', mail: 'self', title: 'Trying it out' }, { id: 'mail-reply', mail: 'reply', title: 'Subject reply', why: 'Email from Pat' }]), all = [...l.need, ...l.hand], by = Object.fromEntries(all.map((j) => [j.id, j]));
  assert.ok(!by['mail-self'], 'a note waiting on your own address is not out with anyone');assert.ok(by['mail-out']);assert.ok(!by['mail-loan']);assert.equal(l.loans, 1);assert.ok(by['mail-loan-like'], 'a number that is not a saved loan stays');
  assert.equal(by['mail-named'].title, 'Check the payment Pat says is missing');assert.equal(by['mail-reply'].title, 'Answer Pat');assert.equal(by['mail-save'].title, 'Save what Pat sent');assert.equal(by['mail-loan-like'].title, 'Check what Ridge Lending says is owed');assert.match(by['mail-save'].short, /“Subject save”/);
  for (const j of all) assert.doesNotMatch(j.title, /^Subject /, 'no job is named by a raw subject line');
});

test('while the stores are still being read, neither page counts jobs', () => {
  const { workHtml, todayHtml } = window.FranWork.core, ui = { show: 'need', text: {}, fill: {} }, empty = x({ loading: true }), l = build(empty, []);
  assert.match(workHtml(l, empty, ui), /Reading your stores\./);assert.doesNotMatch(workHtml(l, empty, ui), /jobs? open/);assert.doesNotMatch(todayHtml(l, empty, ui), /\b(0|no) jobs? open/i);assert.match(todayHtml(l, empty, ui), /Still reading your stores/);
  const some = x({ loading: true, team: { me: 'me', people: [], items: [{ id: 'b', kind: 'bill', title: 'Pay the locksmith', status: 'open' }] } }), part = build(some, []);assert.match(workHtml(part, some, ui), /Still reading your stores\./);assert.match(workHtml(part, some, ui), /On the list <small>1<\/small>/);assert.match(workHtml(part, some, { ...ui, show: 'list' }), /Pay the locksmith/);assert.doesNotMatch(workHtml(part, some, ui), /jobs? need you/);
  const ready = x({}), done = build(ready, []);assert.match(workHtml(done, ready, ui), /<h1[^>]*>Nothing needs you right now\.<\/h1>/);
});
test('a bill waiting on funds says so, the same as Invoices, and is not called Asked', () => {
  const { fundsNotes } = window.FranDesk.core, i = { id: 'f', kind: 'bill', title: 'Pay the sign maker', vendor: 'Bright Signs', status: 'waiting', amount_state: 'agreed', amount_cents: 80000 };i.notes = fundsNotes(i, '2027-01-08', '');
  const j = build(x({ team: { me: 'me', people: [], items: [i] } }), []).hand[0];assert.equal(j.step, 1);assert.match(j.short, /^Waiting on funds, expect to pay Jan 8\. \$800\.00\.$/);assert.doesNotMatch(j.short, /Waiting on Bright|no message on record|Nobody has this yet/);
});

test('a bill says who has it, how much and when, the way a person would', () => {
  const bill = (id, o = {}) => ({ id, kind: 'bill', title: 'Pay ' + id, vendor: 'Acme Locks', store: 'Harbor', status: 'open', amount_cents: 33000, ...o });
  const items = [bill('late', { due_on: '2026-11-02' }), bill('mine', { owner_id: 'me', amount_state: 'agreed', due_on: '2026-12-31' }), bill('row', { status: 'waiting', amount_state: 'disputed', due_on: '2026-11-20' }), bill('soon', { amount_state: 'agreed', due_on: '2027-01-08' }), bill('held', { status: 'waiting', owner_id: 'me', due_on: null }), bill('blank', { amount_cents: null })];
  const by = Object.fromEntries(build(x({ team: { me: 'me', people: [{ id: 'me', name: 'Me' }], items } }), []).hand.map((j) => [j.id, j.short]));
  assert.equal(by['bill-late'], 'Nobody has this yet. $330.00 to confirm, was due Nov 2.');assert.equal(by['bill-mine'], 'Yours. $330.00, was due Dec 31.');assert.equal(by['bill-row'], 'On hold. $330.00 in dispute, was due Nov 20.');
  assert.equal(by['bill-soon'], 'Nobody has this yet. $330.00, due Jan 8.');assert.equal(by['bill-held'], 'Yours, on hold. $330.00 to confirm.');assert.equal(by['bill-blank'], 'Nobody has this yet. No amount yet.');
  for (const t of Object.values(by)) assert.doesNotMatch(t, /set aside|not checked|on record|, late/, 'no system wording');
});
test('a notice that a payment failed joins the one bill already due, whoever at the company sent it; the same notice twice is one job', () => {
  const items = [{ id: 'card', kind: 'bill', title: 'Pay the declined card balance', vendor: 'PAYLY Spend card', store: 'Harbor', status: 'waiting', due_on: '2026-12-30', amount_cents: 72529 }];
  const mail = (id, o = {}) => ({ id, kind: 'email', from: 'PAYLY', email: 'notices@inform.payly.example', subject: 'PAYLY card account payment declined', status: 'open', owner_id: 'me', at: '2026-12-22T09:00:00Z', hint: { do: 'pay', store: 'Cookie Co — Harbor, CA', due_on: '2027-01-01', title: 'Check the payment PAYLY says is missing' }, ...o });
  const open = [mail('first'), mail('second', { at: '2026-12-29T09:00:00Z' }), mail('person', { from: 'Sam Rivers', email: 'sam.rivers@hq.payly.example', subject: 'Resolve with us - Harbor', hint: { do: 'do', store: 'Cookie Co — Harbor, CA' } }), mail('next-bill', { subject: 'Your January statement', hint: { do: 'pay', store: 'Cookie Co — Harbor, CA', due_on: '2027-01-15' } }), mail('other-store', { hint: { do: 'pay', store: 'Cookie Co — Eastgate, CA', due_on: '2027-01-01' } })];
  const starts = [{ id: 'mail-first', mail: 'first', title: 'Check the payment PAYLY says is missing', why: 'Email from PAYLY' }], l = build(x({ team: { me: 'me', people: [], items }, box: { me: 'me', names: [], people: [], open, waiting: [] } }), starts), job = l.hand.find((j) => j.id === 'bill-card'), ids = [...l.need, ...l.hand].map((j) => j.id);
  assert.deepEqual(job.mails.map((m) => m.id), ['first', 'second', 'person'], 'both notices and the collector’s email sit inside the bill');assert.equal(l.need.length, 0, 'the notice is not a second card on Today');assert.match(job.short, /^On hold\. \$725\.29 to confirm, was due Dec 30\. Three emails are about it\.$/);
  assert.ok(ids.includes('mail-next-bill'), 'a statement with a later date of its own is a different bill');assert.ok(ids.includes('mail-other-store'), 'another store’s notice stays apart');assert.equal(ids.length, 3);
  const alone = build(x({ box: { me: 'me', names: [], people: [], open: [mail('first'), mail('second'), mail('unread', { hint: undefined, store: 'Harbor' }), mail('nowhere', { hint: { do: 'pay' } }), mail('nowhere-2', { hint: { do: 'pay' } })], waiting: [] } }), starts), all = [...alone.need, ...alone.hand];
  assert.deepEqual(all.map((j) => j.id).sort(), ['mail-first', 'mail-nowhere', 'mail-nowhere-2', 'mail-unread'], 'with no bill, the notice sent twice is still one job; an unread copy and ones with no store stay apart');
  const one = alone.need[0];assert.equal(one.store, 'Harbor', 'the store the email is about, said the short way');assert.deepEqual(one.mails.map((m) => m.id), ['second']);assert.match(one.short, /Sent twice\.$/);
});
test('an email job names a person or company, never a raw address, and says the store once', () => {
  const mail = (id, o = {}) => ({ id, kind: 'email', from: 'Pat', email: 'pat@example.com', subject: 'Subject ' + id, status: 'open', owner_id: 'me', at: '2026-12-31T15:00:00Z', ...o });
  const open = [mail('address', { from: 'kay@granitepropertiesexample.com', email: 'kay@granitepropertiesexample.com', subject: 'Rent Statement', hint: { do: 'pay', store: 'Cookie Co — Harbor, CA', title: 'Check the payment kay@granitepropertiesexample.com says is missing' } }), mail('role', { from: 'customerservice@rentpaymentexample.com', email: 'customerservice@rentpaymentexample.com', subject: 'Your LAST autopay is in 5 days', hint: { do: 'do', store: 'Cookie Co — Harbor, CA' } }), mail('empty', { subject: 'cookie-Harbor', hint: { do: 'reply', store: 'Cookie Co — Harbor, CA' } })];
  const l = build(x({ box: { me: 'me', names: [], people: [], open, waiting: [] } }), []), by = Object.fromEntries(l.hand.map((j) => [j.id, j]));
  assert.equal(by['mail-address'].title, 'Check the payment Granitepropertiesexample says is missing'.replace('Granitepropertiesexample', window.FranDesk.core.senderOf(open[0], { items: [], ended: [] }).name));assert.doesNotMatch(by['mail-address'].title, /@/);
  assert.match(by['mail-role'].title, /^See what .+ needs$/);assert.doesNotMatch(by['mail-role'].title, /@|Read the email/);assert.equal(by['mail-role'].short, '“Your LAST autopay is in 5 days”, Dec 31.');
  assert.equal(by['mail-empty'].title, 'Answer Pat');assert.equal(by['mail-empty'].short, 'Wrote Dec 31.', 'a subject that only repeats the store is left out');for (const j of l.hand) assert.equal(j.store, 'Harbor');
  const { workHtml } = window.FranWork.core, ready = x({ box: { me: 'me', names: [], people: [], open, waiting: [] }, team: { me: 'me', people: [], items: [{ id: 'b', kind: 'bill', title: 'Pay the past due charge', store: 'Harbor', status: 'open' }] } }), page = workHtml(build(ready, [{ id: 'bill-b', bill: 'b', title: 'Pay the past due charge', why: '81 days late, $322.74, Harbor', late: true }]), ready, { show: 'need', text: {}, fill: {} });
  assert.match(page, /<small>Harbor\. 81 days late, \$322\.74<\/small>/, 'the store leads the small print and is not repeated after it');assert.doesNotMatch(page, /Harbor[^<]*Harbor/);
});
test('Work opens on what needs you; the rest is one press away, each with its count', () => {
  const { workHtml } = window.FranWork.core, mail = (id, o = {}) => ({ id, kind: 'email', from: 'Pat', subject: 'Subject ' + id, status: 'open', owner_id: 'me', ...o });
  const items = Array.from({ length: 6 }, (_, n) => ({ id: 'b' + n, kind: 'bill', title: 'Pay bill ' + n, store: 'Harbor', status: 'open' })), ready = x({ team: { me: 'me', people: [], items }, box: { me: 'me', names: [], people: [], open: [mail('r', { needs: 'reply' }), mail('u')], waiting: [mail('w', { status: 'waiting' })] } });
  const l = build(ready, [{ id: 'bill-b0', bill: 'b0', title: 'Pay bill 0', why: 'Late', late: true }]), ui = { show: 'need', text: {}, fill: {} }, first = workHtml(l, ready, ui);
  assert.match(first, /<h1[^>]*>One job needs you\.<\/h1>/);assert.equal((first.match(/class="fwk-row"/g) || []).length, 1, 'only what needs you is listed at first');
  assert.match(first, /data-show="need" aria-pressed="true">Needs you <small>1<\/small>/);assert.match(first, /data-show="out" aria-pressed="false">Waiting on someone <small>1<\/small>/);assert.match(first, /data-show="list" aria-pressed="false">On the list <small>7<\/small>/);assert.doesNotMatch(first, /data-show="done"/, 'a set with nothing in it has no button');
  const rest = workHtml(l, ready, { ...ui, show: 'list' });assert.equal((rest.match(/class="fwk-row"/g) || []).length, 7);assert.match(rest, /Emails not sorted yet <span>1<\/span>/);assert.match(rest, /Bills <span>5<\/span>/);assert.match(rest, /Emails <span>1<\/span>/);
  assert.doesNotMatch(first + rest, /<details|<select|<summary/, 'nothing is folded away or in a dropdown');assert.match(workHtml(l, ready, { ...ui, show: 'done' }), /aria-pressed="true">Needs you/, 'an empty set falls back to what needs you');
});
test('a failed-payment notice never hides a second bill: it joins only the bill due within two weeks of it, and a fresh one brings that bill to Needs you', () => {
  const bill = (o = {}) => ({ id: 'rent', kind: 'bill', title: 'Pay the October rent', vendor: 'Granite Properties', store: 'Harbor', status: 'waiting', due_on: '2026-10-12', amount_cents: 32274, updated_at: '2027-01-01T20:00:00Z', ...o });
  const mail = (id, o = {}) => ({ id, kind: 'email', from: 'Granite Properties', email: 'billing@graniteproperties.example', subject: 'Your January payment was returned', status: 'open', owner_id: 'me', at: '2026-12-31T09:00:00Z', hint: { do: 'pay', store: 'Harbor', due_on: '2027-01-01' }, ...o });
  const go = (items, open, off = {}) => build(x({ off, team: { me: 'me', people: [], items }, box: { me: 'me', names: [], people: [], open, waiting: [] } }), []), ids = (l, k) => l[k].map((j) => j.id);
  const old = go([bill()], [mail('jan')]);assert.ok(ids(old, 'hand').includes('mail-jan'), 'a notice sent eleven weeks after the bill was due is about something else');assert.ok(!old.hand.find((j) => j.id === 'bill-rent').mails);
  assert.ok(ids(go([bill({ due_on: null })], [mail('jan')]), 'hand').includes('mail-jan'), 'a bill with no due date is never guessed at');
  const quiet = go([bill({ due_on: '2026-12-30' })], [mail('dec', { at: '2026-12-29T09:00:00Z' })]), held = quiet.hand.find((j) => j.id === 'bill-rent');assert.deepEqual(held.mails.map((m) => m.id), ['dec']);assert.equal(quiet.need.length, 0, 'the bill was changed after the notice came, so it stays on hold');assert.match(held.short, /^On hold\./);
  const fresh = go([bill({ due_on: '2026-12-30', updated_at: '2026-12-30T08:00:00Z' })], [mail('new')]), up = fresh.need[0];assert.equal(up?.id, 'bill-rent', 'a payment failed after anyone last touched the bill, so it leads what needs you');assert.ok(!ids(fresh, 'hand').includes('bill-rent'));
  assert.match(up.short, /^Granite Properties says a payment failed, Dec 31\. On hold\. \$322\.74 to confirm, was due Dec 30\. One email is about it\.$/);assert.match(up.why, /wrote on Dec 31 that a payment failed\. Nobody has changed this bill since then\./);assert.deepEqual(up.open, { bill: 'rent' });
  const { todayHtml } = window.FranWork.core, ready = x({ team: { me: 'me', people: [], items: [] } });assert.match(todayHtml(fresh, ready, { text: {}, fill: {} }), /data-fwk="open"[^>]*>Open the bill</, 'the card has one thing to press');
  const later = go([bill({ due_on: '2026-12-30', updated_at: '2026-12-30T08:00:00Z' })], [mail('new')], { 'bill-rent': { until: '2027-01-02' } });assert.equal(later.need.length, 0, 'Not today puts it back until tomorrow');
});
test('the same subject a month apart is two jobs; only copies within two weeks, giving the same date, are one', () => {
  const mail = (id, at, o = {}) => ({ id, kind: 'email', from: 'Granite Properties', email: 'billing@graniteproperties.example', subject: 'Rent Statement', status: 'open', owner_id: 'me', at, hint: { do: 'pay', store: 'Harbor' }, ...o });
  const go = (open) => build(x({ box: { me: 'me', names: [], people: [], open, waiting: [] } }), []).hand;
  assert.deepEqual(go([mail('dec', '2026-12-01T09:00:00Z'), mail('jan', '2026-12-31T09:00:00Z')]).map((j) => j.id), ['mail-dec', 'mail-jan'], 'a monthly statement is a new job each month');
  const week = go([mail('a', '2026-12-22T09:00:00Z'), mail('b', '2026-12-29T09:00:00Z')]);assert.deepEqual(week.map((j) => j.id), ['mail-a']);assert.deepEqual(week[0].mails.map((m) => m.id), ['b']);assert.match(week[0].short, /Sent twice\.$/);
  assert.equal(go([mail('a', '2026-12-22T09:00:00Z', { hint: { do: 'pay', store: 'Harbor', due_on: '2027-01-01' } }), mail('b', '2026-12-29T09:00:00Z', { hint: { do: 'pay', store: 'Harbor', due_on: '2027-02-01' } })]).length, 2, 'another due date is another bill');
  assert.equal(go([mail('a', null), mail('b', null)]).length, 2, 'with no day on either, nothing is joined');
});
