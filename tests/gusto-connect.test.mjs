/* The owner's Gusto page in a pretend browser: no network, no real account. */
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const html=fs.readFileSync('gusto-connect.html','utf8'),js=fs.readFileSync('gusto-connect.js','utf8');
const tick=async()=>{for(let i=0;i<60;i++)await new Promise(r=>setImmediate(r));};
class Node{constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.hidden=false;this.textContent='';this.value='';}focus(){}append(...n){this.children.push(...n);}replaceChildren(...n){this.children=n;}all(){return this.children.flatMap(c=>[c,...(c.all?.()||[])]);}querySelector(s){return this.all().find(n=>n.tag===s);}}
async function page({search='',user={id:'u'},reply}){
 const ids=Object.fromEntries([...html.matchAll(/id="([\w-]+)"/g)].map(m=>[m[1],new Node(m[1])])),calls=[],went=[];
 const w={URLSearchParams,location:{search,pathname:'/gusto-connect',assign:u=>went.push(u)},history:{replaceState:(_s,_t,u)=>{w.location.search='';w.shown=u;}},confirm:()=>true,Date,console,
  document:{getElementById:id=>ids[id],createElement:t=>new Node(t),querySelectorAll:s=>s==='.store'?ids.list.children:[]},
  supabase:{createClient:()=>{w.searchAtClient=w.location.search;return {auth:{getUser:async()=>({data:{user}})},functions:{invoke:async(name,{body})=>{calls.push(body);assert.equal(name,'gusto-mcp-sync');const r=reply(body);return r.error?{error:{context:{json:async()=>r}}}:{data:r};}}};}}};
 w.window=w;const c=vm.createContext(w);vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],c);vm.runInContext(js,c);await tick();
 return {w,ids,calls,went,click:async id=>{ids[id].onclick({preventDefault(){}});await tick();},rows:()=>ids.list.children,note:i=>ids.list.children[i].querySelector('small').textContent};
}
const view={status:'active',sign_in_again:false,wallets:[{id:'w1',name:'Northside'},{id:'w2',name:'Southside'}],companies:[{company_uuid:'c1',name:'Sample One LLC',suggested_wallet_id:'w1'},{company_uuid:'c2',name:'Sample Two LLC',suggested_wallet_id:null}],stores:[]};
test('Gusto’s one-time code leaves the address before any other script runs, then finishes the sign-in once',async()=>{
 assert.ok(html.indexOf('GUSTO_RETURN')<html.indexOf('src='),'first script on the page');
 const p=await page({search:'?code=abc&state=xyz',reply:()=>view});
 assert.equal(p.w.shown,'/gusto-connect');assert.equal(p.w.searchAtClient,'');assert.deepEqual(JSON.parse(JSON.stringify(p.calls)),[{action:'finish',code:'abc',state:'xyz'}]);assert.equal(p.ids.stores.hidden,false);
});
test('a declined or expired sign-in says so and changes nothing',async()=>{
 const no={...view,status:'not_connected',companies:[]};let p=await page({search:'?error=access_denied',reply:()=>no});assert.match(p.ids.status.textContent,/not connected\. Nothing was changed/);assert.equal(p.ids.connect.hidden,false);
 p=await page({search:'?code=a&state=b',reply:b=>b.action==='finish'?{error:'GUSTO_SIGN_IN_EXPIRED'}:no});assert.match(p.ids.status.textContent,/start again/);
 p=await page({search:'?code=a&state=b',user:null,reply:()=>assert.fail('no call before sign-in')});assert.match(p.ids.status.textContent,/Sign in to FranWallet to finish/);
});
test('checking comes before loading, and differences are shown in dollars',async()=>{
 const p=await page({reply:b=>b.action==='check'?{months:b.months.map((month,i)=>({month,runs:2,status:i===1?'differs':'nothing_to_compare',saved_gross:10,gusto_gross:1234.5}))}:b.action==='load'?{months:b.months.map(month=>({month,saved:2}))}:view});
 assert.equal(p.ids.load.hidden,true);assert.equal(p.note(0),'Suggested match');assert.equal(p.rows()[1].querySelector('span').textContent,'Not in Gusto');
 await p.click('check');assert.deepEqual(p.calls.map(c=>c.action),['status','match','check']);assert.match(p.note(0),/^8 payrolls since \w+ 1\. .*\$1,234\.50 in Gusto and \$10\.00 here\.$/);assert.equal(p.ids.load.hidden,false);
 p.rows()[1].querySelector('button').onclick();assert.equal(p.ids.stores.hidden,true);assert.deepEqual(p.ids.choices.children.map(c=>c.textContent),['Sample One LLC','Sample Two LLC','Not in Gusto']);assert.equal(p.ids.choices.children[0].querySelector('small').textContent,'Now matched to Northside');
 p.ids.back.onclick();assert.equal(p.ids.stores.hidden,false);assert.equal(p.ids.load.hidden,false,'looking changes nothing');
 p.rows()[1].querySelector('button').onclick();p.ids.choices.children[1].onclick();assert.equal(p.rows()[1].querySelector('span').textContent,'Sample Two LLC');assert.equal(p.ids.load.hidden,true,'a changed match must be checked again');assert.ok(!p.calls.some(c=>c.company_uuid==='c2'),'choosing saves nothing');
 p.rows()[1].querySelector('button').onclick();p.ids.choices.children[2].onclick();
 await p.click('load');assert.deepEqual(p.calls.filter(c=>c.action==='load').map(c=>c.months.length),[2,2]);assert.equal(p.note(0),'Up to date: 8 payrolls saved');
});
test('two stores can’t share a company, and leaving Gusto starts at Gusto’s address',async()=>{
 const p=await page({reply:b=>b.action==='begin'?{url:'https://mcp.api.gusto.com/oauth/authorize?x=1'}:view});p.rows()[1].querySelector('button').onclick();p.ids.choices.children[0].onclick();await p.click('check');assert.match(p.ids.status.textContent,/same Gusto company/);assert.ok(!p.calls.some(c=>c.action==='match'));
 await p.click('another');assert.deepEqual(p.went,['https://mcp.api.gusto.com/oauth/authorize?x=1']);
});
test('nothing on the page is a dropdown or folds away',()=>assert.doesNotMatch(html+js,/<select|<details|createElement\('(select|details)'\)/));
