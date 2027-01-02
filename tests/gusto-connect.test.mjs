/* The Gusto page and the one door to it, in a pretend browser: no network, no real account, made-up stores. */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const read=f=>fs.readFileSync(f,'utf8'),html=read('gusto-connect.html'),js=read('gusto-connect.js'),shared=read('fran-gusto.js'),codes=JSON.parse(read('tests/fixtures/gusto-mcp-codes.json'));
const tick=async()=>{for(let i=0;i<60;i++)await new Promise(r=>setImmediate(r));};
class Node{constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.hidden=false;this.own='';this.value='';this.className='';}set textContent(v){this.own=v;this.children=[];}get textContent(){return this.own+this.children.map(c=>c.textContent??c).join('');}focus(){}append(...n){this.children.push(...n);}replaceChildren(...n){this.own='';this.children=n;}all(){return this.children.flatMap(c=>[c,...(c.all?.()||[])]);}querySelector(s){return this.all().find(n=>n.tag===s||s[0]==='.'&&String(n.className).split(' ').includes(s.slice(1)));}}
const NOW=Date.parse('2027-01-02T05:00:00Z');
class Clock extends Date{constructor(...a){super(...(a.length?a:[NOW]));}static now(){return NOW;}}
async function page({search='',user={id:'u'},reply,wait,from}){
 const ids=Object.fromEntries([...html.matchAll(/<(\w+)[^>]*?\bid="([\w-]+)"([^>]*)>/g)].map(m=>{const n=new Node(m[2]);n.hidden=/\bhidden\b/.test(m[0]);n.href=/\bhref="([^"]*)"/.exec(m[0])?.[1];return [m[2],n];})),calls=[],went=[];
 ids.status.textContent=/id="status"[^>]*>([^<]*)</.exec(html)[1];
 const kept=new Map(),w={URLSearchParams,encodeURIComponent,sessionStorage:{getItem:k=>kept.get(k)??null,setItem:(k,v)=>kept.set(k,String(v)),removeItem:k=>kept.delete(k)},location:{search,pathname:'/gusto-connect',assign:u=>went.push(u)},history:{replaceState:(_s,_t,u)=>{w.location.search='';w.shown=u;}},Date:Clock,console:{warn(){}},
  document:{getElementById:id=>ids[id],createElement:t=>new Node(t),querySelectorAll:s=>s==='.store'?ids.list.children:[]},
  supabase:{createClient:()=>{w.searchAtClient=w.location.search;return {auth:{getUser:async()=>({data:{user}})},functions:{invoke:async(name,{body})=>{calls.push(JSON.parse(JSON.stringify(body)));assert.equal(name,'gusto-mcp-sync');if(wait)await wait;const r=reply(body);return r.error?{error:{context:{json:async()=>r}}}:{data:r};}}};}}};
 if(from)kept.set('fran_gusto_from',from);w.window=w;const c=vm.createContext(w);for(const s of [html.match(/<script>([\s\S]*?)<\/script>/)[1],shared,js])vm.runInContext(s,c);await tick();
 const shown=()=>Object.entries(ids).filter(([k,n])=>n.hidden===false&&['signin','verify','connect','now','shared','setup','picker','leave'].includes(k)).map(([k])=>k);
 return {w,ids,calls,went,shown,click:async id=>{ids[id].onclick({preventDefault(){}});await tick();},rows:()=>ids.list.children,note:i=>ids.list.children[i].querySelector('small').textContent,text:id=>id==='now'?['now-title','now-note','now-list','unmatched-note'].map(k=>ids[k].textContent).join(' '):ids[id].textContent};
}
const ok=(n,x={})=>({wallet_id:'w'+n,company_uuid:'c'+n,enabled_at:'2026-12-29T21:00:00Z',last_success_at:'2026-12-31T13:00:00Z',last_error:null,connected:true,newest_payday:'2027-01-08',...x});
const names=['Northside','Southside','Harbor'],base={status:'active',sign_in_again:false,wallets:names.map((name,i)=>({id:'w'+(i+1),name,wallet_type:'location'})),companies:names.map((n,i)=>({company_uuid:'c'+(i+1),name:n+' LLC',suggested_wallet_id:'w'+(i+1)})),stores:[ok(1),ok(2),ok(3)],shared:[],next_refresh:'2027-01-05T13:00:00.000Z'};
const fresh={...base,wallets:base.wallets.slice(0,2),companies:[{company_uuid:'c1',name:'Sample One LLC',suggested_wallet_id:'w1'},{company_uuid:'c2',name:'Sample Two LLC',suggested_wallet_id:null}],stores:[]};
const none={...base,status:'not_connected',companies:[],stores:[]},theirs=(stores,x={})=>({...none,wallets:[],shared:[{managed_by:'pa•••@sample.test',status:'active',stores:stores.map(({company_uuid:_,...s},i)=>({...s,name:names[i]})),...x}]});

test('Gusto’s one-time code leaves the address before any other script runs, then finishes the sign-in once',async()=>{
 assert.ok(html.indexOf('GUSTO_RETURN')<html.indexOf('src='),'first script on the page');
 const p=await page({search:'?code=abc&state=xyz',reply:()=>fresh});
 assert.equal(p.w.shown,'/gusto-connect');assert.equal(p.w.searchAtClient,'');assert.deepEqual(p.calls,[{action:'finish',code:'abc',state:'xyz'}]);assert.deepEqual(p.shown(),['setup']);
});
test('a declined or expired sign-in says so and changes nothing',async()=>{
 let p=await page({search:'?error=access_denied',reply:()=>none});assert.match(p.text('status'),/not connected\. Nothing was changed/);assert.deepEqual(p.shown(),['connect']);
 p=await page({search:'?code=a&state=b',reply:b=>b.action==='finish'?{error:'GUSTO_SIGN_IN_EXPIRED'}:none});assert.match(p.text('status'),/start again/);
 p=await page({search:'?code=a&state=b',user:null,reply:()=>assert.fail('no call before sign-in')});assert.match(p.text('status'),/Sign in to FranWallet to finish/);
});
test('the page says it is loading until it has something to show',async()=>{
 assert.match(html,/<p id="status" role="status">Opening your Gusto connection…<\/p>/,'there before any script runs');let go;const p=await page({reply:()=>base,wait:new Promise(r=>{go=r;})});
 assert.match(p.text('status'),/Opening your Gusto connection…/);assert.deepEqual(p.shown(),[]);go();await tick();assert.deepEqual(p.shown(),['now']);assert.equal(p.text('status'),'');
});
test('a connected owner opens on each store’s last refresh and newest payday, with nothing to press',async()=>{
 const p=await page({reply:()=>base}),t=p.text('now');assert.deepEqual(p.shown(),['now']);assert.match(t,/All 3 stores are up to date/);assert.match(t,/Next refresh: Tuesday morning, January 5/);
 for(const n of names)assert.ok(t.includes(n));assert.equal((t.match(/Newest payday Jan 8/g)||[]).length,3);assert.equal((t.match(/Refreshed Dec 31/g)||[]).length,3);assert.equal(p.ids['now-act'].hidden,true);assert.deepEqual(p.calls,[{action:'status'}]);
});
test('a button appears only when something is wrong, and there is one',async()=>{
 const failed=await page({reply:b=>b.action==='load'?{months:[{month:'2027-01',saved:3}]}:{...base,stores:[ok(1,{last_error:'GUSTO_HTTP_502'}),ok(2),ok(3)]}});
 assert.match(failed.text('now'),/Northside didn’t refresh/);assert.match(failed.text('now'),/Gusto had a problem on its side/);assert.equal(failed.ids['now-act'].hidden,false);assert.equal(failed.text('now-act'),'Refresh now');
 await failed.click('now-act');assert.deepEqual(failed.calls.filter(c=>c.action==='load'),[{action:'load',wallet_id:'w1',months:['2026-12','2027-01','2027-02']}],'only the store that needs it');
 const late=await page({reply:()=>({...base,stores:[ok(1,{last_success_at:'2026-12-24T13:00:00Z'}),ok(2),ok(3)]})});assert.match(late.text('now'),/Northside is out of date/);assert.equal(late.text('now-act'),'Refresh now');
 const lost=await page({reply:b=>b.action==='begin'?{url:'https://mcp.api.gusto.com/oauth/authorize?x=1'}:{...base,status:'reauthorization_required',sign_in_again:true,companies:[],stores:base.stores.map(s=>({...s,connected:false,last_error:'GUSTO_SIGN_IN_REQUIRED'}))}});
 assert.deepEqual(lost.shown(),['now']);assert.match(lost.text('now'),/Gusto needs you to sign in again/);assert.match(lost.text('now'),/Payroll already saved stays/);assert.equal(lost.text('now-act'),'Sign in to Gusto');await lost.click('now-act');assert.deepEqual(lost.went,['https://mcp.api.gusto.com/oauth/authorize?x=1']);
 const half=await page({reply:()=>({...base,sign_in_again:true,stores:[ok(1,{connected:false}),ok(2),ok(3)]})});assert.match(half.text('now'),/Northside/);assert.equal(half.text('now-act'),'Sign in to Gusto');
});
test('a co-admin sees every store and who manages it, and cannot start or change a connection',async()=>{
 for(const own of [[],[{id:'mine',name:'My own store',wallet_type:'location'}]]){
  const p=await page({reply:()=>({...theirs(base.stores),wallets:own})}),t=p.text('shared');assert.deepEqual(p.shown(),['shared']);assert.match(t,/All 3 stores are up to date/);assert.match(t,/pa•••@sample\.test manages this connection/);for(const n of names)assert.ok(t.includes(n));assert.match(t,/Newest payday Jan 8/);assert.match(t,/Next refresh: Tuesday morning/);
  assert.ok(!p.ids.shared.all().some(n=>n.tag==='button'),'nothing to press');
 }
 const lost=await page({reply:()=>theirs(base.stores.map(s=>({...s,connected:false})),{status:'reauthorization_required'})});assert.match(lost.text('shared'),/Gusto needs a new sign-in/);assert.match(lost.text('shared'),/Ask pa•••@sample\.test to open this page/);assert.deepEqual(lost.shown(),['shared']);
 const never=await page({reply:()=>theirs([],{status:'not_connected'})});assert.match(never.text('shared'),/Gusto isn’t connected/);assert.deepEqual(never.shown(),['shared']);
 // Their own store is a separate thing: only its own Connect button, which names it, opens that.
 const mine=await page({search:'?store=mine',reply:()=>({...theirs(base.stores),wallets:[{id:'mine',name:'My own store',wallet_type:'location'}]})});assert.deepEqual(mine.shown(),['connect','shared']);assert.match(mine.text('connect-title'),/My own store/);
});
test('setup shows only while a Gusto company or store still needs it',async()=>{
 const p=await page({reply:()=>fresh});assert.deepEqual(p.shown(),['setup']);
 const extra={...base,companies:[...base.companies,{company_uuid:'c9',name:'New Shop LLC',suggested_wallet_id:null}]},q=await page({reply:()=>extra});assert.deepEqual(q.shown(),['now']);assert.match(q.text('unmatched-note'),/New Shop LLC isn’t matched to a store/);await q.click('match-now');assert.deepEqual(q.shown(),['setup']);
 const half=await page({reply:()=>({...base,stores:[ok(1),ok(2,{enabled_at:null,last_success_at:null})]})});assert.deepEqual(half.shown(),['now']);assert.match(half.text('unmatched-note'),/Southside/);assert.match(half.text('now'),/Northside is up to date/);
});
test('checking comes before loading, and differences are shown in dollars',async()=>{
 let loaded=false;const p=await page({reply:b=>b.action==='check'?{months:b.months.map((month,i)=>({month,runs:2,status:i===1?'differs':'nothing_to_compare',saved_gross:10,gusto_gross:1234.5}))}:b.action==='load'?(loaded=true,{months:b.months.map(month=>({month,saved:2}))}):loaded?{...fresh,companies:[fresh.companies[0]],stores:[ok(1)]}:fresh});
 assert.equal(p.ids.load.hidden,true);assert.equal(p.note(0),'Suggested match');assert.equal(p.rows()[1].querySelector('span').textContent,'Not in Gusto');
 await p.click('check');assert.deepEqual(p.calls.map(c=>c.action),['status','match','check']);assert.match(p.note(0),/^8 payrolls since \w+ 1\. .*\$1,234\.50 in Gusto and \$10\.00 here\.$/);assert.equal(p.ids.load.hidden,false);
 p.rows()[1].querySelector('button').onclick();assert.equal(p.ids.setup.hidden,true);assert.deepEqual(p.ids.choices.children.map(c=>c.own),['Sample One LLC','Sample Two LLC','Not in Gusto']);assert.equal(p.ids.choices.children[0].querySelector('small').textContent,'Now matched to Northside');
 p.ids.back.onclick();assert.equal(p.ids.setup.hidden,false);assert.equal(p.ids.load.hidden,false,'looking changes nothing');
 p.rows()[1].querySelector('button').onclick();p.ids.choices.children[1].onclick();assert.equal(p.rows()[1].querySelector('span').textContent,'Sample Two LLC');assert.equal(p.ids.load.hidden,true,'a changed match must be checked again');assert.ok(!p.calls.some(c=>c.company_uuid==='c2'),'choosing saves nothing');
 p.rows()[1].querySelector('button').onclick();p.ids.choices.children[2].onclick();
 await p.click('load');assert.deepEqual(p.calls.filter(c=>c.action==='load').map(c=>c.months.length),[2,2]);assert.deepEqual(p.shown(),['now'],'done: back to the stores');assert.match(p.text('status'),/8 payrolls saved/);
});
test('two stores can’t share a company, and leaving Gusto starts at Gusto’s address',async()=>{
 const p=await page({reply:b=>b.action==='begin'?{url:'https://mcp.api.gusto.com/oauth/authorize?x=1'}:fresh});p.rows()[1].querySelector('button').onclick();p.ids.choices.children[0].onclick();await p.click('check');assert.match(p.text('status'),/same Gusto company/);assert.ok(!p.calls.some(c=>c.action==='match'));
 await p.click('another');assert.deepEqual(p.went,['https://mcp.api.gusto.com/oauth/authorize?x=1']);
});
test('disconnecting asks on the page first, and can be backed out of',async()=>{
 assert.doesNotMatch(js+shared,/\b(confirm|alert|prompt)\(/);const p=await page({reply:b=>b.action==='disconnect'?none:base});await p.click('disconnect');assert.deepEqual(p.shown(),['leave']);assert.match(p.text('leave-what'),/3 stores/);assert.equal(p.calls.length,1,'nothing sent yet');
 p.ids.keep.onclick();assert.deepEqual(p.shown(),['now']);await p.click('disconnect');await p.click('leave-yes');assert.deepEqual(p.calls.map(c=>c.action),['status','disconnect']);assert.deepEqual(p.shown(),['connect']);assert.match(p.text('status'),/Gusto is disconnected\. Payroll already saved stays/);
});
test('every code the function can return has plain words, and none is ever printed',async()=>{
 assert.ok(codes.length>=44);const p=await page({reply:()=>base}),{say}=p.w.FranGusto,other=say('SOMETHING_NEW');
 for(const c of codes){const t=say(c);assert.ok(t.length>20,c);assert.doesNotMatch(t,/[A-Z]{2,}_|HTTP|\b[45]\d\d\b|undefined/,c);if(c!=='GUSTO_REQUEST_FAILED')assert.notEqual(t,other,c+' needs words of its own');}
 assert.doesNotMatch(other,/SOMETHING_NEW/);
 for(const c of [...codes,'SOMETHING_NEW']){const q=await page({reply:()=>({error:c})});assert.equal(q.text('status'),say(c));assert.ok(!q.text('status').includes(c));}
 assert.match((await page({reply:()=>({error:'Connected apps can only read.',code:'CONNECTED_APP_READ_ONLY'})})).text('status'),/connected app/);
});
test('the new page works with the function that is live today',async()=>{
 const old=({shared,next_refresh,...v})=>({...v,stores:v.stores.map(({newest_payday,...s})=>s),wallets:v.wallets.map(({wallet_type,...w})=>w)});
 const p=await page({reply:()=>old(base)});assert.deepEqual(p.shown(),['now']);assert.match(p.text('now'),/Next refresh: Tuesday or Thursday morning/);assert.doesNotMatch(p.text('now'),/payday|undefined|null/);
 assert.deepEqual((await page({reply:()=>old(none)})).shown(),['connect']);assert.match((await page({reply:()=>({error:'OWNER_ONLY'})})).text('status'),/Only the owner/);
});
test('a closed store is listed apart and never counted, for the owner and a co-admin',async()=>{
 const shut=ok(3,{closed:true,last_success_at:'2026-12-20T13:00:00Z'}),v={...base,stores:[ok(1,{closed:false}),ok(2,{closed:false}),shut]},p=await page({reply:()=>v});
 assert.equal(p.text('now-title'),'All 2 stores are up to date');assert.equal(p.ids['now-act'].hidden,true,'an old refresh at a closed store needs nobody');assert.match(p.text('now-list'),/Closed.*Harbor/s);assert.ok(p.text('now-list').indexOf('Harbor')>p.text('now-list').indexOf('Southside'));
 await p.click('disconnect');assert.match(p.text('leave-what'),/your 2 stores/);
 const co=(await page({reply:()=>theirs(v.stores)})).text('shared');assert.match(co,/All 2 stores are up to date/);assert.match(co,/Closed.*Harbor/s);
 const lost=await page({reply:()=>({...v,status:'reauthorization_required',sign_in_again:true,stores:v.stores.map(s=>({...s,connected:false}))})});assert.match(lost.text('now-note'),/stopped at 2 stores/);
 const only=await page({reply:()=>({...base,stores:[shut]})}),list=await page({reply:()=>({...fresh,wallets:fresh.wallets.map((w,i)=>({...w,closed:i===1}))})});assert.equal(list.note(1),'Closed');assert.doesNotMatch(only.text('now'),/All 0|up to date/);assert.match(only.text('now-title'),/closed/);
 const g=core();assert.equal(g.homeLine({...base,stores:[ok(1),shut]}),null);assert.doesNotMatch(JSON.stringify(g.payrollLine(v,'w3')),/out of date|sign in|Refresh it/i);assert.match(g.payrollLine(v,'w3').text,/closed/);
 assert.equal(g.payrollLine({...base,wallets:[{id:'w9',name:'Shut',wallet_type:'location',closed:true}],stores:[]},'w9',false),null,'nothing to connect at a closed store');
});
test('"Back to Payroll" goes back to the store, or all stores, the person came from',async()=>{
 const link=async x=>(await page({reply:()=>base,...x})).ids.home.href;
 assert.equal(await link({search:'?store=all'}),'/wallet?view=payroll&store=all');assert.equal(await link({search:'?store=w2'}),'/wallet?view=payroll&store=w2');assert.equal(await link({}),'/wallet?view=payroll');
 // Gusto sends people back with its own address, so the way home is remembered in this tab.
 assert.equal(await link({search:'?code=a&state=b',from:'all'}),'/wallet?view=payroll&store=all');assert.equal(await link({search:'?store=%22%3E%3Cb'}),'/wallet?view=payroll','nothing odd reaches the link');
});
test('nothing on the page is a dropdown or folds away',()=>assert.doesNotMatch(html+js+shared,/<select|<details|createElement\('(select|details)'\)/));

/* One line for the owner, on Home and Payroll. */
const core=()=>{const w={Date:Clock,console};w.window=w;vm.runInContext(shared,vm.createContext(w));return w.FranGusto;},plain=v=>JSON.parse(JSON.stringify(v));
test('Home gets one plain line with one button when Gusto needs someone, and nothing when it does not',()=>{
 const g=core(),line=v=>g.homeLine(v);for(const v of [base,none,theirs(base.stores),theirs([],{status:'not_connected'}),null])assert.equal(line(v),null);
 const lost=line({...base,stores:[ok(1,{connected:false}),ok(2,{connected:false}),ok(3,{last_error:'GUSTO_HTTP_502'})]});assert.equal(lost.title,'Sign in to Gusto again');assert.equal(lost.act,'Sign in to Gusto');assert.match(lost.why,/2 stores/);
 const failed=line({...base,stores:[ok(1,{last_error:'GUSTO_TOTALS_DO_NOT_MATCH'}),ok(2),ok(3)]});assert.equal(failed.title,'Gusto payroll didn’t refresh at Northside');
 const late=line({...base,stores:[ok(1,{last_success_at:'2026-12-26T04:00:00Z'}),ok(2),ok(3)]});assert.match(late.title,/out of date at Northside/);assert.match(late.why,/Dec 2[56]/);
 assert.equal(line({...base,stores:[ok(1,{last_success_at:'2026-12-27T06:00:00Z'})]}),null,'six days is the limit, as in the health check');
 const co=line(theirs([ok(1,{connected:false})],{status:'reauthorization_required'}));assert.equal(co.title,'Gusto needs a new sign-in');assert.match(co.say,/pa•••@sample\.test/);assert.equal(co.act,'See which stores');
 for(const l of [lost,failed,late,co])assert.equal(typeof l.run,'function');
});
test('all-stores Payroll gets one line: when it last refreshed, or the problem with one button',()=>{
 const g=core(),l=v=>plain(g.payrollLine(v,'all'));
 assert.deepEqual(l(base),{tone:'ok',text:'Gusto refreshed Dec 31 at 3 stores. Next refresh: Tuesday morning, January 5.',act:'Gusto connection'});
 assert.match(l({...base,stores:[ok(1),ok(2),ok(3,{closed:true})]}).text,/at 2 stores/);
 const lost=l({...base,stores:base.stores.map(s=>({...s,connected:false}))});assert.deepEqual(lost,{tone:'bad',text:'Gusto needs you to sign in again. New payroll has stopped at 3 stores.',act:'Sign in to Gusto'});
 assert.match(l({...base,stores:[ok(1),ok(2,{last_error:'GUSTO_HTTP_502'}),ok(3)]}).text,/didn’t work at Southside\. Gusto had a problem/);assert.equal(l({...base,stores:[ok(1,{last_success_at:'2026-12-20T13:00:00Z'}),ok(2)]}).act,'Refresh it');
 const co=l(theirs(base.stores.map(s=>({...s,connected:false}))));assert.match(co.text,/new sign-in from pa•••@sample\.test/);assert.equal(co.act,'See what to do');assert.equal(l(theirs(base.stores)).act,'Gusto connection');
 assert.equal(l({...base,stores:[]}).act,'Match your stores');assert.equal(l({...base,stores:[ok(1,{enabled_at:null,last_success_at:null})]}).act,'Finish setup');
 for(const v of [none,null,theirs([],{status:'not_connected'})])assert.equal(g.payrollLine(v,'all'),null,'never connected: nothing is missing here');
});
test('a store whose payroll already comes from somewhere else is not asked to connect Gusto',()=>{
 const g=core(),rec=(provider,date='2026-12-30')=>({kind:'payroll',data:{provider,date}});
 for(const v of [none,{...base,stores:[]}])assert.equal(g.payrollLine(v,'w1',true),null);assert.equal(g.payrollLine(none,'w1',false).act,'Connect Gusto');assert.equal(g.payrollLine(base,'w1',true).act,'Gusto connection','a store on Gusto keeps its line');
 assert.equal(g.elsewhere([rec('ADP')]),true);assert.equal(g.elsewhere([rec(undefined)]),true,'payroll is coming in, whoever runs it');assert.equal(g.elsewhere([rec('Gusto')]),false);assert.equal(g.elsewhere([rec('ADP','2025-01-01'),rec('Gusto')]),false,'the newest one counts');assert.equal(g.elsewhere([{kind:'sales_week',data:{}}]),false);assert.equal(g.elsewhere([]),false);
});
test('an owner who chose to disconnect is not chased, and the page offers to connect',async()=>{
 const off={...base,status:'not_connected',companies:[],stores:base.stores.map(s=>({...s,connected:false}))},g=core();assert.equal(g.homeLine(off),null);assert.equal(g.payrollLine(off,'w1').act,'Connect Gusto');assert.deepEqual((await page({reply:()=>off})).shown(),['connect']);
 const co=theirs(off.stores,{status:'not_connected'});assert.equal(g.homeLine(co),null);assert.equal(g.payrollLine(co,'w1'),null);assert.match((await page({reply:()=>co})).text('shared'),/Gusto isn’t connected/);
});
test('Payroll says where its Gusto figures stand for this store, with a way to the page',()=>{
 const g=core(),s=(v,id='w1')=>plain(g.payrollLine(v,id));assert.deepEqual(s(base),{tone:'ok',text:'Gusto refreshed Dec 31. Next refresh: Tuesday morning, January 5.',act:'Gusto connection'});
 assert.equal(s({...base,stores:[ok(1,{connected:false})]}).act,'Sign in to Gusto');assert.equal(s({...base,stores:[ok(1,{last_error:'GUSTO_HTTP_502'})]}).tone,'bad');
 assert.equal(s(none).act,'Connect Gusto');assert.equal(s({...base,stores:[]}).act,'Match this store');assert.equal(s(theirs(base.stores)).act,'Gusto connection');assert.match(s(theirs([ok(1,{connected:false})])).act,/See/);
 assert.equal(s(base,'someone-else'),null,'a store this login neither owns nor co-admins');assert.equal(s(theirs([],{status:'not_connected'}),'w1'),null);assert.equal(s(null),null);
 for(const wallet_type of ['holding','management'])assert.equal(s({...base,wallets:[...base.wallets,{id:'office',name:'Sample Holdings',wallet_type}]},'office'),null,'an office is never told to match a store');
});
test('every Connect Gusto or Connect payroll button leads to the page, and nothing says it is not available',()=>{
 const wallet=read('wallet.html'),on=read('fran-onboarding.js'),we=read('fran-wallet-experience.js'),hub=read('fran-hub.js'),journey=read('fran-journey.js'),health=read('fran-health.js');
 assert.match(shared,/'\/gusto-connect\?store='/);assert.match(on,/id==='payroll'\)return has&&h\?\.state!=='attention'\?window\.switchTab\?\.\('payroll'\):window\.FranGusto\.open\(\)/);assert.doesNotMatch(on,/awaiting provider approval|payrollLive/);
 assert.match(we,/function payrollConnect\(\)\{window\.FranGusto\.open\(\);\}/);assert.doesNotMatch(we,/Live Gusto connection not available yet|Checking Gusto connection/);assert.doesNotMatch(hub,/t\.matches\('\[data-payroll-connect\]'\)/);assert.doesNotMatch(journey,/Live connection isn’t enabled yet/);
 assert.match(wallet,/\$\('connect-gusto'\)\.addEventListener\('click', \(\)=>FranGusto\.open\(\)\)/);assert.doesNotMatch(wallet,/Gusto connection not yet available|Live Gusto connections are awaiting|Live payroll connections are not available/);assert.match(health,/data-gusto-open/);
 assert.ok(wallet.indexOf('fran-gusto.js')<wallet.indexOf('fran-home.js')&&wallet.includes('fran-gusto.js'));
});
