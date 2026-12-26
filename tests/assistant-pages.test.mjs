import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const pages=JSON.parse(fs.readFileSync('marketing/content.json','utf8')).pages;
const section=(slug,heading)=>pages.find(p=>p.slug===slug).sections.find(s=>s.heading===heading)?.html;
test('Claude and ChatGPT pages ask the same questions and state the same limits',()=>{
 for(const heading of ['Questions you can ask','What NAME can and cannot do']){
  const claude=section('claude',heading.replace('NAME','Claude')),chatgpt=section('chatgpt',heading.replace('NAME','ChatGPT'));
  assert.ok(claude&&chatgpt,heading);assert.equal(claude.replaceAll('Claude','NAME'),chatgpt.replaceAll('ChatGPT','NAME'));
 }
});
test('assistant pages list the records the approval screen lists',()=>{
 const screen=fs.readFileSync('fran-connect.html','utf8').toLowerCase();
 for(const slug of ['claude','chatgpt']){const page=fs.readFileSync(slug+'/index.html','utf8').toLowerCase();
  for(const t of ['bank and card transactions, sales and delivery payouts','accounting reports, loans, bills and upcoming payments','payroll records, including each employee’s pay','labor hours and budgets','employee names and timesheet hours','document names and the text of stored documents']){assert.ok(screen.includes(t),'approval screen: '+t);assert.ok(page.includes(t),slug+': '+t);}
 }
});
test('both assistant pages cover connecting, information use, training and the same common questions',()=>{
 for(const [slug,name,setting] of [['claude','Claude','Help Improve our AI models'],['chatgpt','ChatGPT','Improve the model for everyone']]){
  assert.ok(section(slug,'Connect FranWallet to '+name),slug);const info=section(slug,'What happens to your information');
  for(const text of [setting,'To stop access','href="/privacy"','does not delete past conversations'])assert.ok(info.includes(text),slug+': '+text);
 }
 const faqs=(slug,name)=>JSON.stringify(pages.find(p=>p.slug===slug).faqs).replaceAll(name,'NAME');
 assert.equal(faqs('claude','Claude'),faqs('chatgpt','ChatGPT'));
});
