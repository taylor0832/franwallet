// The weekly plan and the Sunday review are drawn from the same drafts, and only people the server lists ever see either. The real page code on made-up stores, with a stand-in for the browser; no network.
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
import {sundayReview} from '../scripts/sunday-review-fixture.mjs';
const WEEK = '2027-03-08', read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), tick = () => new Promise(r => setTimeout(r, 5));
/** Loads the page files the way wallet.html does. say answers the server for one action, or leaves it to the made-up stores. */
function browser(say = () => undefined) {
  const calls = [], on = {}, shown = [], heading = {children: [], append(b) {this.children.push(b);}, querySelector() {return this.children[0] || null;}};
  const element = () => ({dataset: {}, innerHTML: '', listeners: {}, addEventListener(k, f) {this.listeners[k] = f;}, contains: () => false, querySelector: () => null, scrollIntoView() {}, remove() {heading.children = heading.children.filter(x => x !== this);}});
  let page;const doc = {createElement: () => {const e = element();page ??= e;return e;}, querySelector: q => q === '#page-payroll .main-hdr' ? heading : q === '#page-payroll' ? null : {append() {}}, getElementById: () => ({focus() {}, scrollIntoView() {}}), addEventListener() {}, activeElement: null};
  const box = {console, setTimeout, clearTimeout, CSS: {escape: x => x}, navigator: {}, document: doc, switchTab: t => shown.push(t), escapeHtml: x => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;')};box.window = box;box.globalThis = box;box.addEventListener = (k, f) => (on[k] ||= []).push(f);
  let user = 'ada:all';box.FranLaborAgent = {scope: () => user, api: async (action, body = {}) => {calls.push(action);const r = say(action, body, user);if (r instanceof Error) throw r;return structuredClone(r ?? sundayReview({action, ...body}));}};
  vm.createContext(box);for (const f of ['fran-sunday-hours.js', 'fran-sunday-review-core.js', 'fran-sunday-review.js']) vm.runInContext(read(f), box);
  const click = dataset => page.listeners.click({target: {closest: () => ({dataset, getAttribute: () => null})}});
  return {box, calls, shown, heading, click, html: () => page.innerHTML, be: who => {user = who;}, moved: () => on['fran:location'].forEach(f => f())};
}
const text = h => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
/** Store name to hours, sales and labor as printed in the table on screen. */
const table = (html, cols) => Object.fromEntries([...html.matchAll(/<tr[^>]*><th scope="row">(.*?)<\/th>(.*?)<\/tr>/g)].map(([, name, rest]) => {const td = [...rest.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(x => /value="([^"]+)"/.exec(x[1])?.[1].replace(/^/, '$') ?? text(x[1]));return [text(name), cols.map(i => td[i])];}));
const cards = html => Object.fromEntries([...html.matchAll(/<h4 id="[^"]+">(.*?)<\/h4>(?:<p><b>(.*?) hours<\/b>)?/g)].map(([, name, h]) => [text(name), h ?? null]));

test('the weekly plan and every step of the review print the same hours, sales and labor for every store', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, 'plan');
  const compare = () => {
    b.click({srGoto: 'plan'});const plan = table(b.html(), [0, 1, 2]);b.click({srGoto: '2'});const sales = table(b.html(), [0, 3, 4]);b.click({srGoto: '3'});const hours = cards(b.html());
    assert.equal(Object.keys(plan).length, 10);
    for (const [name, [money, h, percent]] of Object.entries(plan)) {if (name.startsWith('All ')) {assert.deepEqual(sales[name], [money, h, percent]);continue;}assert.equal(hours[name], h === 'Not known yet' ? null : h, name);if (sales[name]) assert.deepEqual(sales[name], [money, h, percent], name);else assert.equal(money, 'Not known yet');}
    return plan;
  };
  const before = compare();
  // Answering the shared question, picking an option and typing sales move both.
  b.click({srDay: '2027-03-12', pick: 'open'});await tick();await tick();const after = compare();assert.notDeepEqual(after, before);assert.ok(Object.values(after).filter(v => v[1] === 'Not known yet').length <= 1);
  b.box.FranSundayReview.open(WEEK, '3');await tick();const again = compare();assert.deepEqual(again, after);
});
test('a store drafted well under the hours it works is never in a group approval, and says both choices with their labor percent', async () => {
  const b = browser();await b.box.FranSundayReview.open(WEEK, '3');const html = b.html(), judge = html.split('sr-group judgment')[1].split('sr-group ')[0];
  assert.match(text(judge), /Hazel Court, UT/);assert.match(text(judge), /less than the store has been working: \d+, \d+ and \d+ hours in its last three full weeks\./);
  assert.match(text(judge), /Go to the goal 116 hours, labor near [\d.]+% Keep recent hours 146 hours, labor near [\d.]+% Keep it as published 108 hours/);assert.doesNotMatch(judge, /data-sr-group|data-sr-approve="hazel"|Hazel[^]*Suggested/);
  const saves = () => b.calls.filter(c => c === 'draft').length;b.click({srGroup: 'judgment'});await tick();assert.equal(saves(), 0);
});
test('people the server does not list get no button and no review, and the server is asked only once', async () => {
  for (const no of [{on: false}, {}, {on: 'true'}, Error('Unknown labor action.')]) {
    const b = browser(a => a === 'sunday_access' ? no : undefined);b.moved();b.moved();await tick();await b.box.FranSundayReview.open(WEEK);await b.box.FranSundayReview.open(WEEK, 'plan');
    assert.deepEqual([b.calls, b.shown, b.heading.children.length, b.html()], [['sunday_access'], [], 0, '']);
  }
});
test('the button goes when someone who is not listed signs in after someone who is', async () => {
  const b = browser((a, _b, who) => a === 'sunday_access' ? {on: who.startsWith('ada')} : undefined);b.moved();await tick();assert.equal(b.heading.children.length, 1);
  b.be('bo:all');b.moved();await tick();assert.equal(b.heading.children.length, 0);b.be(':all');b.moved();await tick();assert.equal(b.heading.children.length, 0);
});
test('the planner hands listed people to the review and keeps its own page for everyone else', () => {
  const s = read('fran-labor-agent.js');assert.match(s, /if \(!demo && review\(\) && await review\(\)\.allowed\(\)\) return review\(\)\.open\(linkedWeek\(\), "plan"\);/);assert.doesNotMatch(s, /data-sr-open/);
});
test('the month and week plans have no folded sections, and nothing in the review names a person', () => {
  const s = read('fran-labor-agent.js'), part = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
  for (const x of [part('function periodControls', 'function renderMonth'), part('function renderMonth', 'function renderPortfolio'), part('function renderPortfolio', '\n  }\n')]) assert.doesNotMatch(x, /<details|<summary|<select/);
  for (const f of ['fran-sunday-review.js', 'fran-sunday-review-core.js', 'fran-labor-agent.js']) assert.doesNotMatch(read(f), /@coverpanda|@bbfranchise/);
});
