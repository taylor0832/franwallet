import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

/* fran-sections.js moves company setup into a tab panel: #fw-entity > [data-workspace-panel=entity] > .life-entity-section > #life-formation.
   The review step tidies the page by hiding what sits beside setup. Hiding a panel, or the tabs, leaves the owner a blank page and no way to pay. */
test('the review step never hides the tabs or the panel that holds company setup', () => {
  const css = fs.readFileSync('fran-incorporate.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]*finc-focus[^{}]*)\{([^}]*)\}/g)].filter(r => /display\s*:\s*none/.test(r[2]));
  assert.ok(rules.length, 'the focus rule is present');
  for (const [, selectors] of rules) for (const s of selectors.split(/,(?![^(]*\))/).map(x => x.trim())) {
    const within = s.replace('#fw-entity.finc-focus', '').trim();
    assert.match(within, /^(>\s*\[data-workspace-panel=["']?entity["']?\]\s*>|\.life-entity-section\s*>)\s*:not\((\.life-entity-section|#life-formation)\)$/, s);
  }
});

test('company setup still lives in the panel the focus rule names', () => {
  const js = fs.readFileSync('fran-sections.js', 'utf8');
  assert.match(js, /edit=panel\(host,'entity'\)/);
  assert.match(js, /if\(n\.querySelector\('#life-entity-form'\)\)edit\.append\(n\)/);
});
