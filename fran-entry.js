/* Entity intent only in durable browser storage. No names, email, tokens or URLs are stored here.
 * Same-browser OTP/reload recovery; another browser/device asks again instead of guessing.
 */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root?.document){root.FranEntry=api.browser(root);}})(typeof window==='undefined'?null:window,()=>{
'use strict';const choices=Object.freeze({new:'Set up a new company',existing:'I already have a company',unsure:'I’m not sure yet'}),TTL=30*86400000;
const choiceHelp=Object.freeze({new:'Plan an LLC or corporation. Nothing is filed until you approve it.',existing:'Record your company once and organize its documents.',unsure:'Answer a few questions. Open decisions are flagged, not blocking.'});
/* One sign-in serves every free tool. A link such as /wallet?start=assessment remembers only this short key, never a URL,
 * so sign-in can send the owner to a page on this list and nowhere else. Add a new tool here and link to it with ?start=. */
const TOOLS=Object.freeze({
 assessment:Object.freeze({path:'/assess/?journey=launch',title:'Get your free launch assessment.',copy:'Start with your email. We’ll take you straight to the assessment, and your free account is ready whenever you want it.'}),
 labor:Object.freeze({path:'/insights/franchise-labor-cost/#first-week-title',title:'Plan your labor budget.',copy:'Start with your email. We’ll take you straight to the labor calculator, and your free account is ready whenever you want it.'})
}),TOOL_TTL=86400000;
const isTool=x=>typeof x==='string'&&Object.prototype.hasOwnProperty.call(TOOLS,x);
const isIntent=x=>typeof x==='string'&&Object.prototype.hasOwnProperty.call(choices,x);
const isUuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
const safeKeys=(f,allowed)=>f&&typeof f==='object'&&!Array.isArray(f)&&Object.keys(f).every(k=>allowed.includes(k));
function routeContext(search='',hash=''){
 const q=new URLSearchParams(search),h=new URLSearchParams(String(hash).replace(/^#/,''));
 // Inspect key presence, never retain callback values, tokens or the URL.
 if(['service_return','service_canceled','qbo','gusto','plaid','oauth_state_id','team_wallet','invite','invitation','billing','billing_wallet','service_view','location','wallet'].some(k=>q.has(k)))return {kind:'return'};
 if(['code','state','error','error_code','access_token','refresh_token','token','token_hash','type'].some(k=>q.has(k)||h.has(k)))return {kind:'auth'};
 if(q.has('view')&&q.get('view')&&q.get('view')!=='dashboard')return {kind:'destination'};
 return {kind:'home'};
}
function entryDecision({signedIn=false,needsFirstLocation=false,hasIntent=false,paused=false,search='',hash=''}={}){
 if(!signedIn)return 'signin';
 if(routeContext(search,hash).kind!=='home')return 'defer';
 if(hasIntent&&paused)return 'offer';
 return needsFirstLocation||hasIntent?'start':'normal';
}
function toolStore(storage,now=()=>Date.now()){
 const key='fran_entry_tool';
 const peek=()=>{try{const t=JSON.parse(storage.getItem(key)||'null');return safeKeys(t,['tool','at'])&&isTool(t.tool)&&Number.isFinite(t.at)&&now()-t.at>=0&&now()-t.at<TOOL_TTL?t.tool:null}catch{return null}};
 const clear=()=>{try{storage.removeItem(key)}catch{}};
 return {peek,clear,remember:t=>{if(!isTool(t))return false;try{storage.setItem(key,JSON.stringify({tool:t,at:now()}));return true}catch{return false}},take:()=>{const t=peek();clear();return t;}};
}
function store(storage,uuid,now=()=>Date.now()){
 const key=m=>'fran_entry_v1:'+m,read=k=>{try{return JSON.parse(storage.getItem(k)||'null')}catch{return null}},write=(k,v)=>{storage.setItem(k,JSON.stringify(v));if(storage.getItem(k)!==JSON.stringify(v))throw Error('Setup recovery storage is unavailable.');return v;};
 const valid=f=>safeKeys(f,['v','id','intent','createdAt'])&&f.v===1&&isIntent(f.intent)&&isUuid(f.id)&&Number.isFinite(f.createdAt)&&f.createdAt>0&&now()-f.createdAt>=0&&now()-f.createdAt<TTL;
 function pending(){const f=read(key('pending'));return valid(f)?{v:1,id:f.id,intent:f.intent,createdAt:f.createdAt}:null;}
 function choose(intent){if(!isIntent(intent))throw Error('Choose your entity starting point.');const old=pending();return write(key('pending'),old?.intent===intent?old:{v:1,id:uuid(),intent,createdAt:now()});}
 function get(member){const f=read(key(member));if(!safeKeys(f,['v','id','intent','createdAt','member','walletId','phase','paused'])||f.v!==1||f.member!==member||!isUuid(f.id)||!isUuid(f.walletId)||!Number.isFinite(f.createdAt)||f.createdAt<=0||!['draft','creating','complete'].includes(f.phase)||!(isIntent(f.intent)||f.intent===''&&f.phase==='draft')||f.paused!==undefined&&typeof f.paused!=='boolean')return null;return {v:1,id:f.id,intent:f.intent,createdAt:f.createdAt,member:f.member,walletId:f.walletId,phase:f.phase,paused:f.paused===true};}
 function update(member,id,patch){const f=get(member);if(!f||f.id!==id)throw Error('This setup changed. Reload your saved progress.');return write(key(member),{...f,...patch});}
 function claim(member){if(!member)throw Error('Sign in before creating a wallet.');let f=get(member);const p=pending();if(f&&f.phase!=='complete'){if(p&&p.id!==f.id){if(f.phase==='draft')f=update(member,f.id,{intent:p.intent});storage.removeItem(key('pending'));}return update(member,f.id,{paused:false});}f={v:1,id:p?.id||uuid(),intent:p?.intent||'',createdAt:p?.createdAt||now(),member,walletId:uuid(),phase:'draft',paused:false};write(key(member),f);storage.removeItem(key('pending'));return f;}
 function pause(member){let f=get(member);if(!f&&pending())f=claim(member);if(!f||f.phase==='complete')return f;storage.removeItem(key('pending'));return update(member,f.id,{paused:true});}
 return {pending,choose,get,claim,pause,clearPending:()=>storage.removeItem(key('pending')),discard:member=>{const f=get(member);if(f&&f.phase==='draft')storage.removeItem(key(member));storage.removeItem(key('pending'));},hasIntent:member=>!!pending()||!!(get(member)&&get(member).phase!=='complete'),setIntent:(m,id,intent)=>{if(!isIntent(intent))throw Error('Choose your entity starting point.');if(get(m)?.phase!=='draft')throw Error('Recover the saved wallet before changing its entity intent.');return update(m,id,{intent});},creating:(m,id)=>update(m,id,{phase:'creating'}),complete:(m,id)=>update(m,id,{phase:'complete'})};
}

async function createOnce({state,member,flowId,db,call,name,operatingState='',brand='',entity,profile,setup,lock}){
 if(!lock)throw Error('This browser cannot safely coordinate wallet creation. Use a browser with Web Locks support.');
 return lock('fran-wallet-create:'+member,async()=>{
  const f=state.get(member);if(!f||f.id!==flowId||!isIntent(f.intent))throw Error('Resume the entity choice before creating a wallet.');state.creating(member,flowId);
  const lookup=async()=>{const r=await db.from('wallets').select().eq('id',f.walletId).eq('member_id',member).maybeSingle();if(r.error)throw Error('Wallet creation could not be confirmed. Resume this same setup.');return r.data;};
  let wallet=await lookup();if(!wallet){const r=await db.from('wallets').insert({id:f.walletId,member_id:member,name,state:operatingState||null,brand:brand||null}).select().single();wallet=r.data;if(r.error||!wallet)wallet=await lookup();if(!wallet)throw Error('Wallet creation could not be confirmed. Resume this same setup.');}
  if(wallet.member_id!==member)throw Error('Wallet ownership could not be confirmed.');
  const snapshot=await call('load',{},wallet.id);if(!Array.isArray(snapshot.records))throw Error('Saved setup could not be confirmed. Resume this same setup.');const records=snapshot.records;
  // Existing records win on recovery. Never delete a wallet or overwrite its saved legal/profile/setup data.
  if(!records.some(r=>r.kind==='entity'))await call('save',{kind:'entity',request_id:'entry-'+f.id,data:{...entity,onboarding_draft:true,stage:f.intent==='existing'?'existing':'planning'}},wallet.id);
  if(!records.some(r=>r.kind==='readiness_profile'))await call('readiness_profile',{data:profile},wallet.id);
  const existing=records.find(r=>r.kind==='setup');const setupData=existing?.data||{...setup,formed:{new:'no',existing:'yes',unsure:'unsure'}[f.intent]};
  if(!existing)await call('save',{kind:'setup',request_id:'entry-'+f.id,data:setupData},wallet.id);
  state.complete(member,flowId);return {wallet,setup:setupData};
 });
}
function browser(w){let storage;try{storage=w.localStorage}catch{storage={getItem:()=>null,setItem:()=>{throw Error('Browser storage is required to recover setup safely.');},removeItem:()=>{}}}const state=store(storage,()=>w.crypto.randomUUID()),tools=toolStore(storage);let dialog;const hiddenForPage=new Set(),returnPriority=new Set();
const coordinated=(member,fn)=>w.navigator.locks?w.navigator.locks.request('fran-wallet-create:'+member,fn):Promise.reject(Error('This browser needs Web Locks support to safely recover setup.'));

 function renderChoice(host,redirect){host.innerHTML='<h2>Open your franchise Wallet</h2><p>Choose where you are today. Creating a wallet never forms a legal entity.</p><div class="entry-choices">'+Object.entries(choices).map(([k,v])=>{const id='entry-help-'+k+'-'+(host.id||'dialog');return '<div class="entry-option'+(k==='new'?' is-primary':'')+'"><button type="button" class="btn btn-primary" data-entry-intent="'+k+'" aria-describedby="'+id+'">'+v+'</button><small id="'+id+'">'+choiceHelp[k]+'</small></div>'}).join('')+'</div><p data-entry-status role="status"></p>';host.querySelectorAll('[data-entry-intent]').forEach(b=>{b.onclick=()=>{try{state.choose(b.dataset.entryIntent);try{w.sessionStorage.removeItem('fran_entry_link');}catch{}host.querySelector('[data-entry-status]').textContent='Saved: '+choices[b.dataset.entryIntent]+'. Continue with your email below.';host.querySelectorAll('[data-entry-intent]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));headline(b.dataset.entryIntent);if(redirect)w.location.href='/wallet';}catch(e){host.querySelector('[data-entry-status]').textContent=e.message;}}});const picked=state.pending();if(picked)host.querySelector('[data-entry-status]').textContent='Saved starting point: '+choices[picked.intent]+'.';headline(picked?.intent);}
 /* The sign-in page speaks to the starting point the owner chose. */
 function headline(intent,tool){const h=w.document.querySelector('.signin-main h1'),p=w.document.querySelector('.signin-main .sc-sub');if(!h||!p)return;const copy={new:['Start a Wallet for your new franchise.','Keep your launch documents together. If you need an LLC or corporation, set it up here for $297 plus your state’s filing fee. You see the total before you pay, and nothing is filed until then.'],existing:['Bring your business into one Wallet.','Add your company documents, connect your books and invite the people who handle payroll.'],unsure:['Open your Wallet while you plan.','Sign in with your email. Fran helps you check what exists and prepares what doesn’t, without making you decide everything today.']}[intent],picked=isTool(tool)?[TOOLS[tool].title,TOOLS[tool].copy]:copy;if(!picked)return;h.dataset.entryDefault??=h.textContent;h.textContent=picked[0];p.textContent=picked[1];}
 function openChoice(){if(!dialog){dialog=w.document.createElement('dialog');dialog.setAttribute('aria-label','Choose your entity starting point');dialog.innerHTML='<button type="button" class="entry-close" data-entry-close aria-label="Close"><span aria-hidden="true">×</span></button><section></section>';dialog.querySelector('[data-entry-close]').onclick=()=>dialog.close();w.document.body.append(dialog);renderChoice(dialog.querySelector('section'),true);}dialog.showModal();}
 function renderResume(member){const old=w.document.getElementById('fran-entry-resume');old?.remove();if(!state.hasIntent(member)||hiddenForPage.has(member))return;const main=w.document.querySelector('#view-wallet .main');if(!main)return;const box=w.document.createElement('section');box.id='fran-entry-resume';box.setAttribute('aria-label','Saved wallet setup');box.innerHTML='<p role="status">Your unfinished wallet setup is saved. Finish your current task first, or resume when you are ready.</p><div><button type="button" class="btn btn-ghost" data-entry-resume>Resume wallet setup</button><button type="button" class="btn btn-ghost" data-entry-later>Keep setup for later</button>'+(state.get(member)?.phase==='creating'?'':'<button type="button" class="btn btn-ghost" data-entry-discard>Discard this setup</button>')+'</div>';main.prepend(box);
box.querySelector('[data-entry-discard]')?.addEventListener('click',()=>{try{state.discard(member);}catch{}hiddenForPage.add(member);box.remove();});
 box.querySelector('[data-entry-resume]').onclick=async()=>{try{if(!state.hasIntent(member))return renderResume(member);box.querySelectorAll('button').forEach(b=>b.disabled=true);await coordinated(member,()=>state.claim(member));box.remove();w.openWalletModal?.('create');}catch{box.querySelector('[role=status]').textContent='Saved setup could not resume safely. Refresh and try again.';box.querySelectorAll('button').forEach(b=>b.disabled=false);}};
 box.querySelector('[data-entry-later]').onclick=async()=>{try{await coordinated(member,()=>state.pause(member));hiddenForPage.add(member);box.remove();}catch{box.querySelector('[role=status]').textContent='Setup is still saved. This browser could not pause its reminder.';}};
 }
 function afterSignIn(member,needsFirstLocation){let fromLink=false;try{fromLink=w.sessionStorage.getItem('fran_entry_link')==='1';w.sessionStorage.removeItem('fran_entry_link');}catch{}
 /* An owner who already has a wallet and arrives from a start-page link is signing back in, not starting another wallet. */
 if(member&&!needsFirstLocation&&fromLink&&!state.get(member))state.clearPending();
 /* A tool link finishes at the tool. Payment, invitation and provider returns still come first. */
 if(member&&['home','auth'].includes(routeContext(w.location.search,w.location.hash).kind)){const tool=tools.take();if(tool){openTool(tool);return 'defer';}}
 let action=entryDecision({signedIn:!!member,needsFirstLocation,hasIntent:state.hasIntent(member),paused:state.get(member)?.paused===true,search:w.location.search,hash:w.location.hash});if(action==='defer'&&member)returnPriority.add(member);if(action==='start'&&returnPriority.has(member))action='offer';if(action==='start')w.document.getElementById('fran-entry-resume')?.remove();else if(member)renderResume(member);return action;}
 function openTool(tool){if(!isTool(tool))return false;w.location.assign(TOOLS[tool].path);return true;}
 function pause(member){return coordinated(member,()=>state.pause(member)).then(()=>renderResume(member)).catch(()=>{});}
 /* A start link can pre-pick the starting point (wallet.html?intent=new). It never overrides a choice already saved in this browser. */
 function presetFromLink(){try{const u=new URL(w.location.href),start=u.searchParams.get('start'),pre=u.searchParams.get('intent')||(start==='company'?'new':null);if(isTool(start)){tools.remember(start);u.searchParams.delete('start');}else if(pre)tools.clear();if(!u.searchParams.has('intent')&&!pre&&!isTool(start))return;u.searchParams.delete('intent');w.history.replaceState(w.history.state,'',u.pathname+(u.searchParams.size?'?'+u.searchParams.toString():'')+u.hash);if(isIntent(pre)){state.choose(pre);try{w.sessionStorage.setItem('fran_entry_link','1');}catch{}}}catch{}}
 /* Sign-in asks for an email and nothing else. What the owner came for is asked once, after sign-in, unless a link already said. */
 function mount(){presetFromLink();headline(state.pending()?.intent,tools.peek());}
 if(w.document.readyState==='loading')w.document.addEventListener('DOMContentLoaded',mount);else mount();
 return {...state,tool:tools.peek,rememberTool:tools.remember,openTool,claim:member=>{if(!w.navigator.locks)return Promise.reject(Error('This browser needs Web Locks support to safely recover setup.'));return w.navigator.locks.request('fran-wallet-create:'+member,()=>state.claim(member));},setIntent:(member,id,intent)=>w.navigator.locks.request('fran-wallet-create:'+member,()=>state.setIntent(member,id,intent)),openChoice,afterSignIn,renderResume,pause,routeContext,createWalletOnce:opts=>createOnce({...opts,state,lock:w.navigator.locks?.request.bind(w.navigator.locks)}),labels:choices};
}
return {store,toolStore,tools:TOOLS,createOnce,browser,choices,routeContext,entryDecision};});
