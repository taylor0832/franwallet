// Banking screen: hidden accounts stay out of the visible list and come back with Show. Made-up ids only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../wallet.html', import.meta.url), 'utf8');
// The two pure helpers live inline on the banking screen; evaluate just them.
const src = ['visibleBankAccounts', 'hiddenBankAccounts'].map(name => {
  const m = html.match(new RegExp('function ' + name + '\\(r\\)\\{[\\s\\S]*?\\n\\}'));
  assert.ok(m, name + ' is defined in wallet.html');
  return m[0];
}).join('\n');
const context = vm.createContext({});
vm.runInContext(src + ';this.v=visibleBankAccounts;this.h=hiddenBankAccounts;', context);
const { v, h } = context;

const row = { accounts: [{ id: 'a1', name: 'Checking' }, { id: 'a2', name: 'Savings' }, { id: 'a3', name: 'Extra' }], hidden_accounts: ['a3'] };

const ids = list => JSON.stringify([...list].map(a => a.id));
test('hidden ids are out of the visible list and in the hidden list', () => {
  assert.equal(ids(v(row)), '["a1","a2"]');
  assert.equal(ids(h(row)), '["a3"]');
});
test('a row without the column shows everything and hides nothing', () => {
  assert.equal(ids(v({ accounts: row.accounts })), '["a1","a2","a3"]');
  assert.equal(ids(h({ accounts: row.accounts })), '[]');
  assert.equal(ids(v({})), '[]');
});
test('the screen wires Hide and Show to the plaid function, with a flat hidden section (no folded section)', () => {
  assert.match(html, /action:'hide_accounts'/);
  assert.match(html, /action:'show_accounts'/);
  assert.match(html, /data-bank-hide=/);
  assert.match(html, /data-bank-show=/);
  const section = html.match(/<div class="bank-hidden">[\s\S]*?<\/div>':''\)/)?.[0] || '';
  assert.ok(section.includes('Hidden accounts'));
  assert.ok(!/<details|<summary/.test(section), 'the hidden section is flat');
});
test('the banking and overview reads select hidden_accounts so the filter has its data', () => {
  assert.match(html, /select\('item_id,institution,accounts,hidden_accounts,balances,last_synced'\)/);
  assert.match(html, /select\('wallet_id,accounts,hidden_accounts'\)/);
  assert.match(html, /select\('item_id,wallet_id,institution,accounts,hidden_accounts,last_synced'\)/);
});
