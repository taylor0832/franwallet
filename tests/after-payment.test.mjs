import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const js = fs.readFileSync('fran-incorporate.js', 'utf8');

test('after payment the owner sees one guided page, not the editable company record', () => {
  assert.match(js, /if\(isPaidView\(\)\)\{host\.innerHTML=/, 'paid phases render their own page');
  assert.match(js, /isPaidView\(\)&&!st\.record\)/, 'the record form stays hidden until the owner asks for it');
  const paid = js.slice(js.indexOf('/* ---------- after payment'), js.indexOf('function render()'));
  assert.doesNotMatch(paid, /<details|<summary/, 'no fold-out toggles on the paid page');
  assert.equal((paid.match(/<input/g) || []).length, 1, 'the only field is the EIN, and only once the filing is complete');
});

test('the paid page never asks for a Social Security number and promises no dates', () => {
  const paid = js.slice(js.indexOf('/* ---------- after payment'), js.indexOf('function render()'));
  assert.match(paid, /Don’t enter it here or send it to us/);
  assert.doesNotMatch(paid, /name="ssn"|business days|within \d+ (days|hours)/i);
  assert.match(paid, /https:\/\/www\.irs\.gov\/businesses\/small-businesses-self-employed\/get-an-employer-identification-number/);
});

test('sharing the news includes the company name and a link, nothing else from the wallet', () => {
  const share = js.slice(js.indexOf('async function share()'), js.indexOf('function moveCard()'));
  assert.match(share, /orderName\(\)\+' is official/);
  assert.doesNotMatch(share, /amount|owners|address|ein|wallet\.id/i);
});

test('inviting an accountant or attorney is done only once the owner says it was sent', () => {
  const click = js.slice(js.indexOf("on('[data-finc-invite]'"), js.indexOf("on('[data-finc-invited]'"));
  assert.doesNotMatch(click, /setMove\('team','invited'\)/, 'opening the invitation does not finish the step');
  assert.match(js, /on\('\[data-finc-invited\]',\(\)=>\{setMove\('team','invited'\)/);
});

test('the wallet loads the new paid page', () => {
  const html = fs.readFileSync('wallet.html', 'utf8');
  assert.match(html, /fran-incorporate\.css\?v=20261226-signup-1/);
  assert.match(html, /fran-incorporate\.js\?v=20261226-signup-1/);
});
