import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {calc,loanPayment} from '../free-tools/calc.js';import {TOOLS,FN} from '../free-tools/tools.js';import {SKILLS,LISTS,skillFile,listFile} from '../free-tools/library.js';
import {all,find,starting,merged,read,work,result,form,plain,urlOf,esc} from '../free-tools/view.js';
import {toolkitPages,toolkitFiles} from '../scripts/toolkit-pages.mjs';
const text=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const base=id=>{const t=find(id);return read(t,starting(t)).v;};const run=(id,change={})=>FN(find(id))({...base(id),...change});
const near=(a,b,d=.01)=>assert.ok(Math.abs(a-b)<=d,`${a} is not ${b}`);

test('franchisees and franchisors get the same number of each kind',()=>{
 for(const [list,n] of [[TOOLS,6],[SKILLS,4],[LISTS,2]])for(const side of ['zee','zor'])assert.equal(list.filter(x=>x.side===side).length,n);
 assert.equal(new Set(all.map(x=>x.id)).size,24);for(const t of TOOLS)for(const n of t.next)assert.equal(find(n)?.side,t.side,t.id+' -> '+n);
});
// Expected figures below were worked out by hand from the definitions, not copied from the tool.
test('franchisee arithmetic',()=>{
 near(run('break-even').raw,19000/.35);assert.match(run('break-even',{cogs:80}).value,/No break-even/);
 const lab=run('labor-hours');assert.ok(lab.raw*13.5*1.1<=13800*.25);assert.equal(lab.plan[6],0);assert.ok(lab.plan.slice(0,6).every(h=>h>=26));assert.ok(run('labor-hours',{min:60}).bad);
 near(run('royalty-check').raw,350);assert.match(run('royalty-check').say,/gross sales/);assert.equal(run('royalty-check',{base:'gross'}).value,'It matches');
 near(loanPayment(300000,10.5,10),4048.05);near(loanPayment(1200,0,1),100);near(run('loan-cover').raw,58800/(4048.05*12),.0001);
 near(run('payback').raw,780000*(1-.74)-(7800+450)*12);assert.equal(run('payback',{sales:200000}).value,'No payback');
});
test('cash forecast pays each bill on its date, short months included',()=>{
 const v={start:'2027-01-30',opening:10000,cushion:0,sales:0,cost:0,payroll:1000,payDate:'2027-02-05',payEvery:'14',rent:500,rentDay:31,loan:0,loanDay:1,other:0,otherDay:1,once:200,onceDate:'2027-03-01'};
 // Ninety-one days: paydays Feb 5, 19, Mar 5, 19, Apr 2, 16, 30; rent Jan 31, Feb 28, Mar 31, Apr 30.
 const r=calc.cash13(v);assert.equal(r.end,10000-7*1000-4*500-200);assert.equal(r.lowDay,'2027-04-30');assert.equal(calc.cash13({...v,payEvery:'7'}).end,10000-13*1000-2000-200);
});
test('franchisor arithmetic',()=>{
 const f=run('royalty-forecast',{units:10,auv:100000,royalty:10,open:0,close:0,growth:0});assert.equal(f.raw,100000);
 const g=run('royalty-forecast',{units:10,auv:100000,royalty:10,open:2,close:10,growth:0,ramp:50});near(g.out[0].royalty,10000*(9+.5+.5));assert.equal(g.out[0].units,11);
 const s=calc.unitStats({list:'A 100\nB 200\nStore 3: $1,200\nno number'});assert.equal(s.raw,200);assert.equal(s.avg,500);assert.equal(s.above,1);assert.match(s.note,/Skipped 1 line/);
 assert.equal(run('item-20').raw,1);assert.match(run('item-20').say,/Year 3 starts with 25, but year 2 ended with 24/);
 const n=run('signing-cost');assert.equal(n.raw,600);assert.equal(n.per,27000);
 const w=run('network-check');assert.equal(w.raw[0].name,'Cedar Park');near(w.raw[0].change,(58200/67900-1)*100);assert.match(calc.network({list:'"Main, East",900,1000,30,10',drop:5,labor:28,visit:90}).value,/Main, East/);
});
test('FDD dates follow the 14-day, 7-day and 120-day rules',()=>{
 const v={fdd:'2027-02-01',changed:'',sign:'2027-02-15',fye:'2026-12-31'};
 assert.equal(calc.fddDates(v).raw,'2027-02-16');assert.ok(calc.fddDates(v).bad);assert.ok(!calc.fddDates({...v,sign:'2027-02-16'}).bad);
 assert.equal(calc.fddDates({...v,changed:'2027-02-10'}).raw,'2027-02-18');assert.equal(calc.fddDates({...v,changed:'2027-02-03'}).raw,'2027-02-16');assert.equal(calc.fddDates(v).update,'2027-04-30');
});
test('bad or old saved entries never break a tool, and typed text is never treated as HTML',()=>{
 for(const t of TOOLS){for(const saved of [undefined,null,5,'x',{nope:1},Object.fromEntries(Object.keys(starting(t)).map(k=>[k,{a:1}])),Object.fromEntries(Object.keys(starting(t)).map(k=>[k,'']))]){const raw=merged(t,saved),html=form(t,raw)+result(t,work(t,raw));assert.doesNotMatch(html,/NaN|undefined|Infinity|\[object/,t.id);}
  assert.doesNotMatch(plain(t,work(t,starting(t)).r),/NaN|undefined/,t.id);}
 const t=find('network-check'),html=result(t,work(t,{...starting(t),list:'<img src=x onerror=alert(1)>,900,1000,30,10'}))+form(t,{...starting(t),list:'</textarea><script>'});assert.doesNotMatch(html,/<img|<script/);
 assert.equal(read(find('break-even'),{...starting(find('break-even')),cogs:'140'}).bad.cogs,'Use 100 or less.');
});
test('each tool has a real page with its own title and address, listed for search and AI readers',()=>{
 const titles=new Set(),map=text('sitemap.xml'),llms=text('llms.txt');
 for(const p of toolkitPages){const html=text(p.slug+'/index.html'),url='https://franwallet.com/'+p.slug+'/';assert.ok(!titles.has(p.title));titles.add(p.title);assert.ok(html.includes(`<link rel="canonical" href="${url}">`));assert.equal((html.match(/<h1[ >]/g)||[]).length,1,p.slug);assert.ok(map.includes(`<loc>${url}</loc>`));assert.ok(llms.includes(url));JSON.parse(html.match(/ld\+json">(.*?)<\/script>/s)[1]);
  for(const [,u] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)){const f=u.replace(/[?#].*/,'').slice(1);assert.ok([f||'index.html',f+'index.html',f+'.html'].some(x=>fs.existsSync(new URL('../'+x,import.meta.url))&&!x.endsWith('/')),p.slug+' -> '+u);}}
 for(const x of all)assert.ok(text('free-tools/index.html').includes(`href="${urlOf(x.id)}"`),x.id);
 for(const f of ['index.html','skills.html','claude/index.html'])assert.ok(text(f).includes('href="/free-tools/'),f);
});
test('downloads match what the page shows',()=>{for(const [f,body] of toolkitFiles)assert.equal(text(f),body,f);for(const s of SKILLS){assert.match(skillFile(s),new RegExp(`^---\\nname: ${s.id}\\ndescription: [^\\n:]+\\n---\\n`));}for(const l of LISTS)assert.equal((listFile(l).match(/- \[ \] /g)||[]).length,l.groups.flatMap(g=>g[1]).length);});
test('no menus or folded sections, and nothing typed leaves the browser',()=>{
 for(const p of toolkitPages)assert.doesNotMatch(text(p.slug+'/index.html'),/<select|<details|<summary|aria-expanded/,p.slug);
 for(const f of ['app','view','calc','tools','library']){const s=text(`free-tools/${f}.js`);assert.doesNotMatch(s,/fetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|posthog|gtag|new Image|<select|<details/,f);}
 for(const p of toolkitPages)assert.doesNotMatch(text(p.slug+'/index.html'),/posthog|googletagmanager|<script[^>]+src="https?:/,p.slug);
});
