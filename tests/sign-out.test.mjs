import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

// Stand-in for the sign-in service: signOut() with no scope means 'global', as in supabase-js v2.
function signInService(){
 const sessions=new Set(['this browser','ChatGPT','Claude']);
 return {sessions,auth:{async signOut({scope='global'}={}){
  if(scope==='global')sessions.clear();
  else if(scope==='local')sessions.delete('this browser');
  else throw Error('unexpected scope '+scope);
 }}};
}
const node=()=>({style:{},classList:{remove(){}},value:'',hidden:false});

test('wallet: signing out ends this browser only, and keeps ChatGPT and Claude connected',async()=>{
 const line=fs.readFileSync('wallet.html','utf8').split('\n').find(l=>l.startsWith("$('signout').addEventListener('click'"));
 assert.ok(line,'sign-out button handler not found');
 const sb=signInService();let click;
 const nodes={signout:{addEventListener:(_,f)=>{click=f;}}};
 vm.runInNewContext(line,{sb,location:{hash:'#home'},boot(){},$:id=>nodes[id]??=node()});
 await click();
 assert.deepEqual([...sb.sessions],['ChatGPT','Claude']);
});

test('partner page: signing out ends this browser only',async()=>{
 const line=fs.readFileSync('partner.html','utf8').split('\n').find(l=>l.startsWith('async function signout()'));
 assert.ok(line,'sign-out function not found');
 const auth=signInService();
 await vm.runInNewContext(line+';signout()',{auth,el:node,route(){}});
 assert.deepEqual([...auth.sessions],['ChatGPT','Claude']);
});

test('no page signs out without saying how far it reaches',()=>{
 for(const f of fs.readdirSync('.').filter(f=>/\.(html|js|mjs)$/.test(f)))
  assert.doesNotMatch(fs.readFileSync(f,'utf8'),/\.signOut\(\s*\)/,f);
});
