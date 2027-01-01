// What the person who opens a shared room sees. Runs room.js against a small stand-in page; invented data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../room.js', import.meta.url), 'utf8');
const nodes = () => { const made = new Map(); return (id) => { if (!made.has(id)) made.set(id, { id, innerHTML: '', textContent: '', hidden: id === 'room-login', value: '', querySelectorAll: () => [], querySelector: () => null, scrollIntoView() {}, addEventListener() {} }); return made.get(id); }; };
async function open({ status = 200, body, hash = '#' + 'a'.repeat(64) }) {
  const get = nodes(), calls = []; let tabs = [];
  get('room').querySelectorAll = (q) => q === '[data-rp-section]' ? (tabs = [...get('room').innerHTML.matchAll(/data-rp-section="([^"]+)"/g)].map((m) => ({ dataset: { rpSection: m[1] } }))) : [];
  const context = vm.createContext({ URLSearchParams, URL, Intl, JSON, Error, String, Number, Map, Set, Object, console, setTimeout,
    location: { search: '', hash, pathname: '/room' }, history: { replaceState() {} }, addEventListener() {},
    document: { getElementById: get, body: { classList: { add() {} } } },
    roomAuth: { auth: { signInWithOtp: async () => ({}), getSession: async () => ({ data: { session: null } }) } },
    fetch: async (url, init) => { calls.push(JSON.parse(init.body)); return { ok: status < 400, status, json: async () => body }; } });
  context.window = context; for (const f of ['fran-wallet-model.js', 'fran-room-presentation.js']) vm.runInContext(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), context); vm.runInContext(source, context);
  await new Promise((r) => setTimeout(r, 10));
  return { get, calls, shared: context.FranRoomPresentation, section: (name) => { tabs.find((t) => t.dataset.rpSection === name).onclick(); return get('room').innerHTML; } };
}
const room = (payload = {}, extra = {}) => ({ room_id: 'r', title: 'Sample', created_at: '2027-01-01T08:00:00Z', expires_at: '2027-01-31T08:00:00Z', access_mode: 'recipients', documents: [{ id: 'd', name: 'Policy.pdf', category: 'insurance_policy' }], payload: { location: 'Sample Store', audience: 'lender', debts: [], presentation: { documents: [] }, ...payload }, ...extra });

const loan = { lender: 'Example Bank', balance: 100, payment: 5, maturity: '2033-06-01', as_of: '2026-12-20' };
test('a shared room has one menu and one heading', async () => {
  const shown = (await open({ body: room({ debts: [loan], presentation: { name: 'Sample Store', documents: [{ id: 'd', name: 'Policy.pdf', section: 'insurance' }], debts: [loan] } }) })).get('room').innerHTML;
  assert.equal(shown.match(/<nav/g).length, 1); assert.equal(shown.match(/>Overview</g).length, 1); assert.equal(shown.match(/<h[12]>Sample Store</g).length, 1);
  assert.match(shown, /data-rp-section="debt"[^>]*>Loans</); assert.match(shown, /data-rp-section="questions"[^>]*>Questions</);
  assert.doesNotMatch(shown, /Debt &|value scenario|Owner-prepared snapshot/i);
});
test('dates read like dates', async () => {
  const shown = (await open({ body: room() })).get('room').innerHTML;
  assert.match(shown, /Until Jan 31, 2027/); assert.match(shown, /As of Jan 1, 2027/); assert.doesNotMatch(shown.replace(/datetime=\S+/g, ''), /\d{4}-\d{2}-\d{2}/);
});
test('an ended or wrong link says so and never shows a sign-in box or the store', async () => {
  for (const status of [404, 410]) {
    const { get } = await open({ status, body: { error: 'This link has ended.' } });
    assert.match(get('room').innerHTML, /<h1>This room can’t be opened<\/h1>/); assert.match(get('room').innerHTML, /This link has ended\./);
    assert.match(get('room').innerHTML, /mailto:\?subject=/, 'a message to write, addressed to nobody'); assert.doesNotMatch(get('room').innerHTML, /Try again/); assert.equal(get('room-login').hidden, true); assert.doesNotMatch(get('room').innerHTML, /Sample Store/);
  }
});
test('a named person is asked to sign in, once, with the reason beside the box', async () => {
  const { get } = await open({ status: 403, body: { error: 'Shared with a different email.' } });
  assert.equal(get('room-login').hidden, false); assert.equal(get('login-status').textContent, 'Shared with a different email.'); assert.equal(get('room').hidden, true);
});
test('a link with no key never asks the server', async () => {
  const { calls, get } = await open({ hash: '#nope', body: {} });
  assert.equal(calls.length, 0); assert.match(get('room').innerHTML, /full link/);
});
test('a fault on our side can be tried again', async () => {
  assert.match((await open({ status: 503, body: { error: 'Busy.' } })).get('room').innerHTML, /Try again/);
});
test('signing in asks for the email first and the code after it is sent', async () => {
  const { get } = await open({ status: 401, body: { error: 'Sign in.' } });
  assert.equal(get('email-step').hidden, false); assert.equal(get('code-step').hidden, true);
  get('login-email').value = 'a@example.com'; await get('send-code').onclick({ target: {} });
  assert.equal(get('email-step').hidden, true); assert.equal(get('code-step').hidden, false); assert.match(get('login-status').textContent, /a@example\.com/);
  get('other-email').onclick(); assert.equal(get('email-step').hidden, false); assert.equal(get('code-step').hidden, true);
  const page = fs.readFileSync(new URL('../room.html', import.meta.url), 'utf8'); assert.match(page, /id="code-step" hidden/);
});
test('the file page only offers kinds of files that were shared, and calls loans Loans', async () => {
  const documents = [{ id: 'd', name: 'Example loan note.pdf', category: 'loan' }];
  const o = await open({ body: room({ debts: [loan], presentation: { name: 'Sample Store', documents: [], debts: [loan] } }, { documents }) });
  const html = o.section('all'); const kinds = [...html.matchAll(/data-category="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(kinds, ['all', 'debt']); assert.match(html, /data-category="debt"[^>]*>Loans</); assert.doesNotMatch(html, />Debt</);
});
test('a section with no files does not show an empty file search', async () => {
  const html = (await open({ body: room() })).shared.render({ name: 'S', documents: [], debts: [loan] }, { section: 'debt', owner: false });
  assert.doesNotMatch(html, /0 files|Find a record/);
});
