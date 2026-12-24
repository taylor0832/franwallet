import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const src = fs.readFileSync('fran-ref.js', 'utf8');
function visit(search, saved = {}, blocked = false) {
  const m = new Map(Object.entries(saved)), check = () => { if (blocked) throw new Error('storage blocked'); };
  const localStorage = { getItem: k => { check(); return m.get(k) ?? null; }, setItem: (k, v) => { check(); m.set(k, String(v)); } };
  vm.runInNewContext(src, { location: { search }, localStorage, URLSearchParams });
  return Object.fromEntries(m);
}

test('a referral code on a public page is kept, and the latest one wins like on the home, start and wallet pages', () => {
  assert.deepEqual(visit('?ref=company-formed'), { fran_ref: 'company-formed' });
  assert.deepEqual(visit('?ref=%20Side-Kick%20'), { fran_ref: 'side-kick' });
  assert.deepEqual(visit('?ref=new-partner', { fran_ref: 'old-partner' }), { fran_ref: 'new-partner' });
});

test('a page without a usable code leaves the saved one alone', () => {
  const saved = { fran_ref: 'old-partner' };
  for (const search of ['', '?ref=', '?utm_source=x', '?ref=%3Cscript%3E', '?ref=https://example.invalid', '?ref=you@example.com', '?ref=%E0%A4%A', '?ref=' + 'a'.repeat(41)])
    assert.deepEqual(visit(search, saved), saved, search);
});

test('blocked storage never breaks the page', () => {
  assert.doesNotThrow(() => visit('?ref=company-formed', {}, true));
});
