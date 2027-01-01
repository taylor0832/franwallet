// What the person who opens a shared room sees. Runs room.js against a small stand-in page; invented data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../room.js', import.meta.url), 'utf8');
const nodes = () => { const made = new Map(); return (id) => { if (!made.has(id)) made.set(id, { id, innerHTML: '', textContent: '', hidden: id === 'room-login', value: '', querySelectorAll: () => [], querySelector: () => null, scrollIntoView() {}, addEventListener() {} }); return made.get(id); }; };
async function open({ status = 200, body, hash = '#' + 'a'.repeat(64) }) {
  const get = nodes(), calls = [];
  const context = vm.createContext({ URLSearchParams, URL, Intl, JSON, Error, String, Number, Map, Set, Object, console, setTimeout,
    location: { search: '', hash, pathname: '/room' }, history: { replaceState() {} }, addEventListener() {},
    document: { getElementById: get, body: { classList: { add() {} } } },
    roomAuth: { auth: { getSession: async () => ({ data: { session: null } }) } },
    FranRoomPresentation: { render: () => '<p>the business</p>', valuationView: () => '<p>value</p>' },
    fetch: async (url, init) => { calls.push(JSON.parse(init.body)); return { ok: status < 400, status, json: async () => body }; } });
  context.window = context; vm.runInContext(source, context);
  await new Promise((r) => setTimeout(r, 10));
  return { get, calls };
}
const room = (payload = {}, extra = {}) => ({ room_id: 'r', title: 'Sample', created_at: '2027-01-01T08:00:00Z', expires_at: '2027-01-31T08:00:00Z', access_mode: 'recipients', documents: [{ id: 'd', name: 'Policy.pdf', category: 'insurance_policy' }], payload: { location: 'Sample Store', audience: 'lender', debts: [], presentation: { documents: [] }, ...payload }, ...extra });

test('a lender is not offered a value page the owner did not share', async () => {
  const shown = (await open({ body: room() })).get('room').innerHTML;
  assert.doesNotMatch(shown, /data-tab="valuation"/); assert.match(shown, /data-tab="questions"/);
  assert.match((await open({ body: room({ presentation: { documents: [], valuation: { version: 1 } } }) })).get('room').innerHTML, /data-tab="valuation"[^>]*>Value</);
});
test('dates read like dates', async () => {
  const shown = (await open({ body: room() })).get('room').innerHTML;
  assert.match(shown, /Until Jan 31, 2027/); assert.match(shown, /As of Jan 1, 2027/);
});
test('an ended or wrong link says so and never shows a sign-in box or the store', async () => {
  for (const status of [404, 410]) {
    const { get } = await open({ status, body: { error: 'This link has ended.' } });
    assert.match(get('room').innerHTML, /<h1>This room can’t be opened<\/h1>/); assert.match(get('room').innerHTML, /This link has ended\./);
    assert.equal(get('room-login').hidden, true); assert.doesNotMatch(get('room').innerHTML, /Sample Store/);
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
