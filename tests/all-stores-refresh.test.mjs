import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const code = readFileSync(new URL('../fran-portfolio.js', import.meta.url), 'utf8');
const block = code.slice(code.indexOf('const KEEP_MS='), code.indexOf('async function load('));

// The keep/reuse helpers, run on their own with a stand-in for the page around them.
function harness({ wallets, now = 1_000_000 }) {
  const store = new Map();
  const ctx = { ME: { id: 'me' }, marks: { a: 'operating' }, laborMeta: { goals: [] }, planGoals: [], debts: { loans: [] }, cache: null,
    ownerWallets: () => wallets, Date: { now: () => ctx.now }, now, JSON, Object, Map,
    sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) } };
  Object.defineProperty(ctx.sessionStorage, 'keys', { value: () => [...store.keys()] });
  vm.createContext(ctx);
  vm.runInContext(block.replace('Object.keys(sessionStorage)', 'sessionStorage.keys()') + ';this.kept=kept;this.keep=keep;this.forget=forget;this.setCache=(c)=>{cache=c};this.setDebts=(d)=>{debts=d};', ctx);
  return { ctx, store };
}
const W = [{ id: 'a', name: 'A', wallet_type: 'location' }, { id: 'b', name: 'B', wallet_type: 'location' }, { id: 'm', name: 'M', wallet_type: 'management' }];
const rows = (ws) => ws.filter((w) => w.wallet_type !== 'management').map((wallet) => ({ wallet, summary: { cash: 1 } }));

test('a refresh within two minutes reuses the all-stores answers', () => {
  const { ctx } = harness({ wallets: W });
  ctx.setCache(rows(W)); ctx.keep();
  ctx.now += 60_000;
  const k = ctx.kept();
  assert.equal(k.rows.length, 2);
  assert.equal(k.rows[0].wallet.id, 'a');
});
test('after two minutes, or with a different list of stores, everything is read again', () => {
  const { ctx } = harness({ wallets: W });
  ctx.setCache(rows(W)); ctx.keep();
  ctx.now += 121_000;
  assert.equal(ctx.kept(), null);
  const other = harness({ wallets: W });
  other.ctx.setCache(rows(W)); other.ctx.keep();
  W.push({ id: 'c', name: 'C', wallet_type: 'location' });
  assert.equal(other.ctx.kept(), null);
  W.pop();
});
test('a load with a failed store or failed loans is never kept, and sign-out or Refresh clears it', () => {
  const { ctx, store } = harness({ wallets: W });
  ctx.setCache([{ wallet: W[0], summary: {} }, { wallet: W[1], error: true }]); ctx.keep();
  assert.equal(store.size, 0);
  ctx.setCache(rows(W)); ctx.setDebts({ failed: true, loans: [] }); ctx.keep();
  assert.equal(store.size, 0);
  ctx.setDebts({ loans: [] }); ctx.keep();
  assert.equal(store.size, 1);
  ctx.forget();
  assert.equal(store.size, 0);
  assert.match(code, /if\(force\)forget\(\);/);
  assert.match(code, /'fran:location',\(\)=>\{if\(!ME\)forget\(\);/);
});
test('only the first load after the page opens reuses what was kept', () => {
  assert.match(code, /if\(firstLoad&&!force&&isPortfolio\(\)\)\{firstLoad=false;const k=kept\(\);/);
});
