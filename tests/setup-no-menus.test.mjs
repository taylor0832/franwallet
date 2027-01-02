import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('company setup, signup and the launch assessment have no menus or folded sections', () => {
  for (const f of ['fran-incorporate.js', 'assess/index.html', 'assess/assessment.mjs']) assert.doesNotMatch(read(f), /<select|node\('select'\)|<details/, f);
  const journey = read('fran-journey.js');
  assert.match(journey, /draft\.state=await pickState\(\)/);
  assert.doesNotMatch(journey, /options:STATES\(\)/);
});

test('the formation price reads the same before and after sign-in', () => {
  assert.match(read('fran-entry.js'), /\$297 plus your state’s filing fee/);
  const wallet = read('wallet.html');
  assert.match(wallet, /\$297 <span>plus your state’s filing fee<\/span>/);
  assert.doesNotMatch(wallet, /quote required|Request a provider quote/);
  assert.doesNotMatch(read('fran-entry.js'), /provider’s quote/);
});

test('signup asks the owner’s name in the conversation and never asks for a Social Security number', () => {
  const journey = read('fran-journey.js');
  assert.match(journey, /What should we call you\?/);
  assert.ok(journey.indexOf('What should we call you?') < journey.indexOf('What should we call your wallet?'));
  assert.doesNotMatch(journey, /social security|\bSSN\b/i);
});

test('the bank step names what to bring and keeps one action', () => {
  const page = read('fran-incorporate.js');
  assert.match(page, /Bring what most banks ask for/);
  assert.match(page, /cta:'Connect the account',bank:true/);
});

test('this release loads fresh copies of the changed files', () => {
  const wallet = read('wallet.html');
  for (const f of ['fran-incorporate.js', 'fran-entry.js']) assert.ok(wallet.includes(f + '?v=20261230-setup-1'), f);assert.ok(wallet.includes('fran-incorporate.css?v=20261230-setup-2'), 'fran-incorporate.css');
  assert.ok(wallet.includes('fran-journey.js?v=20270101-plan-6'), 'fran-journey.js');assert.ok(wallet.includes('fran-journey.css?v=20270101-plan-7'), 'fran-journey.css');
  assert.ok(wallet.includes('fran-public.js?v=20270101-light-2'), 'fran-public.js');
  assert.ok(wallet.includes('fran-entry.css?v=20270104-logins-2'), 'fran-entry.css');
});

test('signup quotes the same formation totals the public page shows', () => {
  const prices = JSON.parse(read('formation-prices.json')), page = read('franchise-entity-setup/index.html');
  assert.equal(Object.keys(prices.states).length, 10);
  for (const [state, row] of Object.entries(prices.states)) assert.ok(page.includes('<th scope="row">' + state + '</th><td>' + row.llc + '</td><td>' + row.corporation + '</td>'), state);
  assert.ok(page.includes('Total to form a company, ' + prices.as_of));
  assert.match(read('fran-journey.js'), /formation-prices\.json/);
});

test('the company page leads with a state picker and keeps its questions on their own page', () => {
  const page = read('franchise-entity-setup/index.html'), questions = read('franchise-entity-setup/questions/index.html');
  assert.match(page, /data-fw-price/);
  assert.match(page, /fran-state-price\.mjs/);
  assert.doesNotMatch(page, /<select|<details/);
  assert.doesNotMatch(page, /id="questions"/);
  assert.match(page, /href="\/franchise-entity-setup\/questions\/"/);
  assert.match(questions, /Does opening a FranWallet form my LLC\?/);
  assert.match(questions, /"@type":"FAQPage"/);
  assert.doesNotMatch(read('fran-state-price.mjs'), /innerHTML/);
});
