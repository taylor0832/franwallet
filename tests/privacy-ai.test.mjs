import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
test('privacy page covers AI connections: what is read, sent, and how to stop',()=>{
 const s=fs.readFileSync('privacy.html','utf8');const part=s.split('id="ai-connections"')[1]?.split('<h2')[0]||'';
 for(const t of ['Claude','ChatGPT','timesheet hours','only read','Anthropic','OpenAI','href="/fran-connect.html"'])assert.ok(part.includes(t),t);
});
test('privacy page and approval screen name the same records and the same limit',()=>{
 const part=fs.readFileSync('privacy.html','utf8').split('id="ai-connections"')[1].split('<h2')[0].toLowerCase();
 const screen=fs.readFileSync('fran-connect.html','utf8').toLowerCase();
 for(const t of ['name','email','locations','bank balances','bank and card transactions','sales and delivery payouts','accounting reports','loans, bills and upcoming payments','payroll records','each employee’s pay','labor hours and budgets','employee names and timesheet hours','document names and the text of stored documents','save reply drafts','send your own messages','cannot move money']){assert.ok(screen.includes(t),'approval screen: '+t);assert.ok(part.includes(t),'privacy page: '+t);}
});
test('support page points to both Claude and ChatGPT',()=>{
 const s=fs.readFileSync('support.html','utf8');for(const h of ['href="/claude/"','href="/chatgpt/"','href="/privacy#ai-connections"'])assert.ok(s.includes(h),h);
});
test('privacy page says what is received and logged, without promising chat text can never arrive',()=>{
 const part=fs.readFileSync('privacy.html','utf8').split('id="ai-connections"')[1].split('<h2')[0];
 for(const t of ['used to filter','do not ask for your conversation history','approximate location or language','technical logs','your account ID','a record of each connection you approve'])assert.ok(part.includes(t),t);
 assert.doesNotMatch(part,/do(es)? not receive your conversation/i);
});
