import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
globalThis.window = globalThis;globalThis.document ??= { addEventListener() {}, getElementById: () => null, querySelector: () => null };
new Function(read('fran-desk.js')).call(globalThis);
const { core: { emailHtml, storeNamed, townsOnly }, demo } = window.FranDesk, ui = (x) => ({ open: {}, say: '', ...x });
const plan = (t, x = {}) => ({ id: t.id, do: t.hint?.do || 'do', stores: t.hint?.store ? [t.hint.store] : [], could: t.hint?.stores || [], file: t.hint?.file || null, kind: t.hint?.paper || null, title: t.hint?.title || t.subject, due_on: t.hint?.due_on || '', who: '', ...x });
const start = async () => { const api = demo(), box = await api({ action: 'inbox' });return { api, box, fresh: box.open.filter((t) => t.hint) }; };

test('a new email opens filled in, with one main button and nothing folded away', async () => {
  const { box, fresh } = await start();assert.ok(fresh.length >= 3);
  for (const t of fresh) { const out = emailHtml(ui({ box, letter: t.id, plan: plan(t) })), card = out.slice(out.indexOf('<article'), out.indexOf('</article>'));assert.ok((card.match(/fdk-main/g) || []).length <= 1, t.subject);assert.doesNotMatch(out, /<select|<details|<summary/); }
});
test('an email that names no store asks which one', async () => {
  const { box, fresh } = await start(), t = fresh.find((x) => !x.hint.store && !x.hint.stores?.length);assert.ok(t);
  const out = emailHtml(ui({ box, letter: t.id, plan: plan(t) }));assert.match(out, /Which store is this for\?/);for (const n of box.stores) assert.ok(out.includes(`data-name="${n}"`), n);
});
test('a person who can’t save to a store is told who can, and gets no button that fails', async () => {
  const { box, fresh } = await start(), t = fresh.find((x) => x.hint.do === 'save');box.places = box.places.filter((p) => p.name !== t.hint.store);
  const out = emailHtml(ui({ box, letter: t.id, plan: plan(t) }));assert.match(out, /Only the owner of/);assert.doesNotMatch(out, /data-act="n_save"/);
});
test('a paper with no date found says so', async () => {
  const { box, fresh } = await start(), t = fresh.find((x) => x.hint.do === 'save');assert.match(emailHtml(ui({ box, letter: t.id, plan: plan(t, { ends: '' }) })), /couldn’t find the date/);
});
test('words from an email are escaped on the new card and on the store page', async () => {
  const { box, fresh } = await start(), bad = '"><img src=x onerror=alert(1)>';for (const t of fresh) { Object.assign(t, { from: bad, subject: bad });for (const f of t.files || []) f.name = bad;Object.assign(t.hint, { why: bad, title: bad }); }
  for (const t of fresh) assert.ok(!emailHtml(ui({ box, letter: t.id, plan: plan(t, { why: bad }) })).includes('<img'));
  assert.ok(!emailHtml(ui({ box, tab: 'stores', store: box.stores[0] })).includes('<img'));
});
test('before the server knows about stores, the page still shows the earlier to-do list', async () => {
  const { box } = await start();delete box.places;for (const t of box.open) { delete t.hint;delete t.files;delete t.placed; }
  const out = emailHtml(ui({ box }));assert.doesNotMatch(out, /fdk-new/);assert.match(out, /need you/);assert.doesNotMatch(out, />Stores</);
});
test('the card, its undo and the store page reach a phone without a sideways scroll rule', () => { const css = read('fran-desk.css');assert.match(css, /\.fdk-new\{[^}]*overflow-wrap:anywhere/);assert.match(css, /@media\(max-width:600px\)\{\.fdk-new/); });
test('another page can name a store by its full wallet name or its id', () => {
  const b = { stores: ['Hill', 'Spring Hill', 'Northside'], places: [{ name: 'Northside', wallet_id: 'w1' }] };
  assert.deepEqual(['Northside', 'Brand — Northside, CA', 'w1', 'Brand — Spring Hill, TN', 'Brand — Elsewhere, CA', null].map((x) => storeNamed(b, x)), ['Northside', 'Northside', 'Northside', 'Spring Hill', null, null]);
});
test('a mailbox that lists full wallet names shows the town, and sends the full name back', async () => {
  const sent = [], all = ['Brand — Northside, CA', 'Brand — Lakeview, MI', 'Brand — Twin, CA', 'Brand — Twin, MI'], api = townsOnly(async (b) => { sent.push(b);return { stores: all, places: [{ name: all[0], wallet_id: 'w1' }], open: [{ id: 'a', title: all[0], store: null, hint: { store: all[0], stores: all.slice(0, 2) } }], papers: [{ store: all[1] }], filed: { store: all[0] } }; });
  const r = await api({ action: 'inbox' });assert.deepEqual(r.stores, ['Northside', 'Lakeview', all[2], all[3]], 'two towns with one name keep their full names');
  assert.deepEqual([r.places[0].name, r.open[0].hint.store, r.open[0].hint.stores, r.papers[0].store, r.filed.store, r.open[0].title], ['Northside', 'Northside', ['Northside', 'Lakeview'], 'Lakeview', 'Northside', all[0]]);
  await api({ action: 'inbox_file', store: 'Northside' });await api({ action: 'inbox_update', store: null });await api({ action: 'save_item', store: 'Northside' });assert.deepEqual(sent.slice(1).map((b) => b.store), [all[0], null, 'Northside']);
});
