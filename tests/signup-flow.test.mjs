import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const read=p=>fs.readFileSync(p,'utf8');
const module={exports:{}};vm.runInNewContext(read('fran-entry.js'),{module,URLSearchParams,URL,Error});
const {tools,toolStore}=module.exports;
const memory=()=>{const m=new Map();return {m,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};};
test('every tool link lands on a real page of this site',()=>{
 for(const [name,t] of Object.entries(tools)){assert.match(t.path,/^\/[a-z]/,name);const u=new URL(t.path,'https://franwallet.com');assert.equal(u.origin,'https://franwallet.com');
  const html=read('.'+u.pathname+'index.html');if(u.hash)assert.ok(html.includes('id="'+u.hash.slice(1)+'"'),name);}
});
test('a tool link survives sign-in once, then clears',()=>{
 const s=memory();toolStore(s,()=>1000).remember('labor');const t=toolStore(s,()=>2000);
 assert.equal(t.peek(),'labor');assert.equal(t.take(),'labor');assert.equal(t.take(),null);
});
test('only listed tools are remembered, never an address, and an old one expires',()=>{
 const s=memory(),t=toolStore(s,()=>1000);
 for(const bad of ['https://example.invalid','//example.invalid','constructor','__proto__','company','',null,{}])assert.equal(t.remember(bad),false);
 assert.equal(s.m.size,0);t.remember('assessment');assert.equal(toolStore(s,()=>1000+864e5).peek(),null);
 s.setItem('fran_entry_tool',JSON.stringify({tool:'labor',at:1,url:'https://example.invalid'}));assert.equal(toolStore(s,()=>2).peek(),null);
});
test('sign-in asks for the email only; the choice comes after',()=>{
 const src=read('fran-entry.js');assert.ok(!src.includes('fran-entry-choice'));
 const html=read('wallet.html'),main=html.slice(html.indexOf('class="signin-main"'),html.indexOf('id="signin-ok"'));
 assert.equal((main.match(/<input /g)||[]).length,1);
 assert.ok(html.includes('signupData.fran_start'));
});
test('setup asks what they need, then brand, then a wallet name',()=>{
 const s=read('fran-journey.js'),at=x=>{const i=s.indexOf(x);assert.ok(i>0,x);return i;};
 assert.ok(at('What would you like to do first?')<at('Have you chosen a franchise brand?'));
 assert.ok(at('Have you chosen a franchise brand?')<at('What should we call your wallet?'));
 assert.ok(!s.includes('what do you call this location'));
});
const directory={exports:{}};vm.runInNewContext(read('fran-brands.js'),{module:directory});const brands=directory.exports;
test('brand search forgives spelling and short forms, and lists no brand twice',()=>{
 for(const [typed,name] of [['jersey mikes','Jersey Mike\'s Subs'],['crumble','Crumbl'],['DQ','Dairy Queen'],['orange theory','Orangetheory Fitness'],['mcdonalds','McDonald\'s'],['wing stop','Wingstop'],['dominoes','Domino\'s'],['kona','Kona Ice']])assert.equal(brands.search(typed)[0]?.name,name,typed);
 assert.equal(brands.search('zzqx unknown brand').length,0);assert.equal(brands.exact('jersey mike’s subs').name,'Jersey Mike\'s Subs');
 assert.equal(new Set(brands.LIST.map(b=>b.tight)).size,brands.LIST.length);
});
