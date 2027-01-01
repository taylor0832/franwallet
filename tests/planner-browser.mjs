// A stand-in browser for the planner's real page code, on made-up stores. No network.
import {readFileSync} from 'node:fs';import vm from 'node:vm';
import {sundayReview} from '../scripts/sunday-review-fixture.mjs';
export const WEEK = '2027-03-08', read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), tick = (ms = 5) => new Promise(r => setTimeout(r, ms));
/** Loads the page files the way wallet.html does. say answers the server for one action, or leaves it to the made-up stores. */
export function browser(say = () => undefined, {agent = false, search = '', wallets = [], wallet = 'all'} = {}) {
  const calls = [], sent = [], seen = {}, on = {}, shown = [], heading = {children: [], append(b) {this.children.push(b);}, querySelector() {return this.children[0] || null;}};
  const element = () => ({dataset: {}, innerHTML: '', listeners: {}, addEventListener(k, f) {this.listeners[k] = f;}, contains: () => false, querySelector: () => null, scrollIntoView() {}, remove() {heading.children = heading.children.filter(x => x !== this);}});
  let page;const doc = {createElement: () => {const e = element();page ??= e;return e;}, querySelector: q => q === '#page-payroll .main-hdr' ? heading : q === '#page-payroll' ? null : {append() {}}, getElementById: () => ({focus() {}, scrollIntoView() {}}), addEventListener: (k, f) => (seen[k] ||= []).push(f), body: {append() {}}, activeElement: null};
  const box = {console, setTimeout, clearTimeout, CSS: {escape: x => x}, navigator: {}, document: doc, switchTab: t => shown.push(t), escapeHtml: x => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;')};box.window = box;box.globalThis = box;box.addEventListener = (k, f) => (on[k] ||= []).push(f);
  let user = 'ada:all';box.FranLaborAgent = {scope: () => user, api: async (action, body = {}) => {calls.push(action);sent.push({action, ...body});const r = say(action, body, user);if (r instanceof Error) throw r;return structuredClone(r ?? sundayReview({action, ...body}));}};
  Object.assign(box, {WALLETS: wallets, WALLET_ID: wallet, location: {search, hash: '', pathname: '/wallet'}, history: {replaceState() {}}, URLSearchParams, localStorage: {getItem: () => null, setItem() {}, removeItem() {}}});
  vm.createContext(box);for (const f of ['fran-sunday-hours.js', 'fran-sunday-review-core.js', 'fran-sunday-review.js']) vm.runInContext(read(f), box);
  // The real opening code, with the server call kept as the stand-in above.
  if (agent) {const {api} = box.FranLaborAgent;Object.assign(box, {ME: {id: 'ada', email: 'ada@example.test'}, sb: {auth: {getSession: async () => ({data: {session: {access_token: 'x'}}})}}, SUPABASE_URL: '', SUPABASE_ANON_KEY: '', fetch: async (_u, o) => {const {action, ...body} = JSON.parse(o.body);try {const r = await api(action, body);return {ok: true, json: async () => r};} catch (e) {if (e.message === 'Failed to fetch') throw e;return {ok: false, json: async () => ({error: e.message})};}}});vm.runInContext(read('fran-labor-agent.js'), box);}
  const click = dataset => page.listeners.click({target: {closest: () => ({dataset, getAttribute: () => null})}});
  const press = attribute => seen.click.forEach(f => f({target: {closest: q => q === '[' + attribute + ']' ? {} : null}}));
  const submit = (dataset, elements) => page.listeners.submit({preventDefault() {}, target: {dataset, elements}});
  return {box, calls, sent, press, submit, shown, heading, click, html: () => page.innerHTML, be: who => {user = who;}, moved: () => on['fran:location'].forEach(f => f())};
}
export const text = h => h.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
