import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('approval screen fits any assistant and names the sensitive records it can read',()=>{
 const s=fs.readFileSync('fran-connect.html','utf8').split('id="consent"')[1].split('</section>')[0];
 assert.ok(!/ChatGPT/.test(s));
 for(const t of ['Bank balances, bank and card transactions, sales and delivery payouts','loans, bills and upcoming payments','Payroll records, including each employee’s pay','They can only read them.','save reply drafts','only after you turn that on there','Employee names and timesheet hours','text of stored documents','an app you trust','id="scopes"','id="approve"','id="deny"'])assert.ok(s.includes(t),t);
});
