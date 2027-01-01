import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const home=fs.readFileSync('index.html','utf8');
const landing=home.slice(home.indexOf('id="s-landing"'),home.indexOf('<!-- ===== ACTIVATING'));
const primary=landing.slice(0,landing.indexOf('id="land-pricing"'));
test('launch first, no authentication before assessment',()=>{
 assert.match(primary,/Get my free launch plan/);
 for(const goal of ['launch','operate','exit']) assert.ok(primary.includes('/assess/?journey='+goal+'&amp;source=website'));
 assert.match(primary,/\/franchise-entity-setup\//);
 assert.match(primary,/No account or card needed/);
});
test('operator functionality and existing prices remain available',()=>{
 assert.match(landing,/\$49/);assert.match(landing,/\$299/);
 assert.doesNotMatch(landing,/<details|<summary/);assert.match(landing,/Open the sample store/);
 assert.match(landing,/enterDemo\(\)/);assert.match(landing,/href="\/wallet"/);
});
test('small screens have one-column journeys and clear focus',()=>{
 assert.match(home,/@media\(max-width:760px\).*?grid-template-columns:1fr/);
 assert.match(home,/#s-landing a:focus-visible/);
});
