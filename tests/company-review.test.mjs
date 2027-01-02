import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

/* fran-sections.js moves company setup into a tab panel: #fw-entity > [data-workspace-panel=entity] > .life-entity-section > #life-formation.
   Setup tidies the page by hiding what sits beside it, tabs included. Hiding anything that contains setup leaves the owner a blank page and no way to pay,
   so each hiding rule must skip whatever holds #life-formation. */
test('focused setup never hides anything that holds company setup', () => {
  const css = fs.readFileSync('fran-incorporate.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]*finc-focus[^{}]*)\{([^}]*)\}/g)].filter(r => /display\s*:\s*none/.test(r[2]));
  assert.ok(rules.length, 'the focus rule is present');
  for (const [, selectors] of rules) for (const s of selectors.split(/,(?=\s*#)(?!#life-formation)/).map(x => x.trim())) {
    if (s === '#page-entity.finc-focus>:not(#fw-entity)') continue; /* #fw-entity is the page's own container for setup */
    assert.match(s, /^(?:#page-entity\.finc-focus #fw-entity|#fw-entity\.finc-focus.*)>\s*:not\((?:#life-formation,)?:has\(#life-formation\)\)$/, s);
  }
});

test('company setup still lives in the panel the focus rule names', () => {
  const js = fs.readFileSync('fran-sections.js', 'utf8');
  assert.match(js, /edit=panel\(host,'entity'\)/);
  assert.match(js, /if\(n\.querySelector\('#life-entity-form'\)\)edit\.append\(n\)/);
});

test('Home keeps an unfinished company as the next step instead of counting it as saved', () => {
  assert.match(fs.readFileSync('fran-incorporate.js', 'utf8'), /publishStatus\(\{[^}]*unfinished/);
  assert.match(fs.readFileSync('fran-journey.js', 'utf8'), /slot==='entity'&&store\(\)\.slots\?\.entity!=='diy'&&companyOpen\(\)\)return false/);
});
