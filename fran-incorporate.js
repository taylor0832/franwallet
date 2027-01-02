/* Incorporate: the guided company setup in Company → Compliance & entity.
   Company → Owners → Taxes → Addresses → Review → Pay. Each step saves to the location's entity record through the lifecycle
   API. The confirmed setup is priced on the server and paid through Stripe; after payment FranWallet submits the filing
   through Northwest Registered Agent and this page shows each step. Nothing here files or charges by itself. */
(()=>{'use strict';
const C=window.FranFormationCore;if(!C?.incorporationGaps)return;
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const metric=(n,p)=>{try{window.posthog?.capture(n,p)}catch(_){}}; /* step, path and counts only: never names or addresses */
const STATE_NAMES={AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming',PR:'Puerto Rico'};
const stateLabel=s=>STATE_NAMES[s]||(s==='unsure'?'Not sure yet':'Not chosen');
const STEPS=[['company','Company'],['owners','Owners'],['taxes','Taxes'],['addresses','Addresses'],['review','Review']];
const tag=(t,tone='')=>'<em class="finc-tag'+(tone?' is-'+tone:'')+'">'+E(t)+'</em>';
const STRUCTURES=[['LLC','LLC','Protects your personal assets from the business’s debts and lawsuits, with simple upkeep and flexible tax options. Works with money from friends and family and with bank or SBA loans.',tag('Most franchise owners','ok')],
 ['Corporation','Corporation','Mainly for raising money from institutional investors such as venture funds, which usually require one. Comes with a board, bylaws and more formal upkeep.'],
 ['Undecided','Not sure yet','Keep going. Most franchise owners choose an LLC; review will flag this so you can confirm it with your accountant or attorney.']];
const ELECTION_HELP={default:['Keep the default','The simplest start: nothing extra to file. You can request a different treatment later.',tag('Most new owners','ok')],
 s_corp:['Request S corporation treatment','Can lower self-employment tax once profits are steady, but you must run payroll and pay yourself a reasonable salary. Owners generally must be U.S. individuals. Filed separately with the IRS on Form 2553, which has a deadline.',tag('Separate IRS filing')],
 c_corp:['Request C corporation treatment','Rare for a single franchise location. Usually only when investors or a specific tax plan call for it. Filed separately with the IRS on Form 8832.',tag('Separate IRS filing')],
 undecided:['Decide later with my accountant','That’s fine. Review will flag it, and nothing is filed until you approve.']};
const support='<button type="button" class="finc-link finc-support" data-finc-support>Questions? Message your formation team</button>';
const memory=new Map(); /* wallet id → working state, so a lifecycle re-render never loses unsaved input */
const draftKey=id=>'fran-incorporate-draft:'+id;
let host=null,ctx=null,st=null,busy=false,pendingFocus=null,typingTimer=null;

/* ---------- state ---------- */
function fromRecord(e,wallet){const j=C.normalizeJourney(e.formation_journey)||C.normalizeJourney({}),inc=j.incorporation||C.normalizeIncorporation({});
 const saved=!!j.incorporation,path=j.path==='existing'||e.stage==='existing'?'existing':j.path==='help'?'help':j.path==='new'?'new':'';
 /* A new setup starts from what most owners choose. Every choice is shown at review and can be changed. */
 if(!saved){inc.tax_election='default';inc.agent='service';}
 let name=String(e.name||''),ending=inc.ending;if(ending&&name.toLowerCase().endsWith(' '+ending.toLowerCase()))name=name.slice(0,-(ending.length+1));else if(ending&&name)ending='';
 const owners=Array.isArray(e.owners)&&e.owners.length?e.owners.map(o=>({name:o.name||'',percentage:o.percentage??''})):[{name:'',percentage:''}];
 return {path,step:inc.step,inc,journey:j,details:{base:name,dba:e.dba||'',jurisdiction:e.jurisdiction||(j.jurisdiction_unsure?'unsure':'')||(path==='existing'?'':wallet.state||''),entity_type:['LLC','Corporation'].includes(e.entity_type)?e.entity_type:(path?(saved||path!=='new'?'Undecided':'LLC'):''),owners,physical_address:e.physical_address||'',mailing_address:e.mailing_address||''},
  errors:{},message:'',error:false,dirty:false,serverAt:Date.parse(j.updated_at)||0,serverSig:JSON.stringify([e.name||'',e.dba||'',e.jurisdiction||'',e.entity_type||'',e.owners||[],e.physical_address||'',e.mailing_address||'',e.stage||''])};}
const compose=base=>{const b=String(base||'').trim(),end=st.inc.ending;return b&&end&&!b.toLowerCase().endsWith(end.toLowerCase())?b+' '+end:b;};
const legalName=d=>compose(d.base);
const facts=()=>({name:legalName(st.details),entity_type:st.details.entity_type,jurisdiction:st.details.jurisdiction,owners:st.details.owners,physical_address:st.details.physical_address,mailing_address:st.inc.mailing_same?st.details.physical_address:st.details.mailing_address});
const confirmed=()=>!!st.inc.confirmed_fingerprint&&st.inc.confirmed_fingerprint===C.incorporationFingerprint(facts(),st.inc);
const changedSinceConfirm=()=>!!st.inc.confirmed_fingerprint&&!confirmed();
function writeDraft(){try{localStorage.setItem(draftKey(ctx.wallet.id),JSON.stringify({at:Date.now(),path:st.path,step:st.step,inc:st.inc,details:st.details}))}catch(_){}}
function readDraft(id){try{const d=JSON.parse(localStorage.getItem(draftKey(id))||'null');return d&&typeof d==='object'&&d.details&&typeof d.details==='object'?d:null}catch(_){return null}}
const clearDraft=id=>{try{localStorage.removeItem(draftKey(id))}catch(_){}};

/* ---------- checkout and filing ---------- */
/* service-commerce prices the saved, confirmed setup (formation_status), opens Stripe checkout (formation_checkout) and
   tracks the order after payment. The page shows only what the server reports and echoes the price it showed. */
const orders=new Map(); /* wallet id → {state:'loading'|'ready'|'error', data} */
let paying=false;
async function serviceApi(action,body={}){if(typeof sb==='undefined'||typeof SUPABASE_URL==='undefined')throw Error('Sign in again to continue.');
 const {data:{session}}=await sb.auth.getSession();if(!session)throw Error('Sign in again to continue.');
 const r=await fetch(SUPABASE_URL+'/functions/v1/service-commerce',{method:'POST',headers:{'Content-Type':'application/json',apikey:typeof SUPABASE_ANON_KEY==='undefined'?'':SUPABASE_ANON_KEY,Authorization:'Bearer '+session.access_token},body:JSON.stringify({action,wallet_id:ctx.wallet.id,...body})});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(Error(d.error||'Please retry.'),{status:r.status});return d;}
async function loadOrder(force=false,refresh=false){const id=ctx?.wallet?.id,prev=orders.get(id);if(!id||(!force&&prev&&prev.state!=='error'))return;
 orders.set(id,{...prev,state:prev?.state==='ready'?'ready':'loading'});
 try{const r=await serviceApi('formation_status',refresh?{refresh:true}:{});orders.set(id,{state:'ready',data:r});}
 catch(e){orders.set(id,{...prev,state:'error',message:e.message});}
 if(ctx?.wallet?.id===id)render();}
const statusOf=()=>orders.get(ctx?.wallet?.id)||{state:'idle'};
const order=()=>statusOf().data?.order||null;
const paidOrder=()=>{const o=order();return o&&o.status!=='awaiting_payment'?o:null;};
/* The price shown is the server's price for exactly the details the owner confirmed. */
const priceOf=()=>{const d=statusOf().data;return d?.price?.available&&d.setup?.fingerprint===st.inc.confirmed_fingerprint?d.price:null;};
/* Prices for every open state and structure, from the same server pricing checkout uses. Empty until the server sends them. */
const menu=()=>statusOf().data?.menu||null;
const quoteFor=(state,type)=>menu()?.[st.inc.agent==='own'?'own':'service']?.[state]?.[type]||null;
const estimate=()=>quoteFor(st.details.jurisdiction,st.details.entity_type);
function priceNote(){const d=st.details,m=menu(),name=STATE_NAMES[d.jurisdiction];if(!m||st.path==='existing')return '';
 const wrap=(html,tone='')=>'<div class="finc-price'+tone+'" id="finc-price" role="status">'+html+'</div>';
 if(!name)return wrap('<b>Choose a state to see your price.</b> Checkout is open in '+E(openStates())+'.');
 const types=['LLC','Corporation'].filter(t=>quoteFor(d.jurisdiction,t)),q=estimate();
 if(q)return wrap('<b>'+whole(q.amount)+' total in '+E(name)+'</b> <span>'+q.lines.map(l=>E(l.label)+' '+whole(l.amount)).join(' + ')+'. You pay only after you review everything.</span>');
 if(d.entity_type==='Undecided'&&types.length)return wrap('<b>'+E(name)+': '+types.map(t=>t+' '+whole(quoteFor(d.jurisdiction,t).amount)).join(' · ')+'</b> <span>Total, including the state fee.</span>');
 return wrap('<b>Online checkout isn’t open for '+(types.length?'a '+E(d.entity_type.toLowerCase())+' in ':'')+E(name)+' yet.</b> <span>'+(types.length?'It is open for an '+types[0]+' there. ':'')+'You can still prepare and save your details, and your formation team can help you directly.</span>',' is-closed');}
const openStates=()=>{const n=Object.keys(menu()?.service||{}).map(k=>STATE_NAMES[k]).filter(Boolean).sort();return n.length>1?n.slice(0,-1).join(', ')+' and '+n.at(-1):n.join('');};
const ORDER_PHASE={queued:'queued',submitting:'submitted',submitted:'submitted',filed:'filed',needs_attention:'attention',canceled:'ended'};
/* Where the company is: confirm → pay → queued → submitted → filed (or unpriced / attention / ended). */
function phase(){const o=order(),r=statusOf().data?.request,s=statusOf();
 if(o&&o.status!=='awaiting_payment')return ORDER_PHASE[o.status]||'queued';
 if(r&&!r.direct&&r.status!=='scope_review')return 'legacy'; /* sent to the formation team before checkout existed */
 if(!confirmed())return 'confirm';
 if(s.state==='idle'||s.state==='loading')return 'checking';
 if(s.state==='error'||s.data?.setup?.fingerprint!==st.inc.confirmed_fingerprint)return 'unknown';
 return priceOf()?'pay':'unpriced';}
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2}).format(n/100);
const whole=n=>money(n).replace(/\.00$/,'');
const dateOf=v=>v?new Date(v).toLocaleDateString('en-US',{month:'long',day:'numeric'}):'';
async function pay(){if(paying||busy)return;read();const p=priceOf();if(!confirmed()||!p)return;
 if(!host.querySelector('#finc-terms')?.checked){st.errors={terms:'Agree to the terms to continue.'};pendingFocus='#finc-terms';render();return;}
 paying=true;st.errors={};st.error=false;st.message='Opening secure checkout…';render();
 try{if(st.dirty&&!await persist())return;
  const r=await serviceApi('formation_checkout',{consent:true,fingerprint:st.inc.confirmed_fingerprint,amount:p.amount});
  if(r.paid){st.message='This formation is already paid.';await loadOrder(true);return;}
  metric('incorporate_checkout_opened',{amount:p.amount});window.location.assign(r.url);}
 catch(e){st.error=true;st.message='Checkout didn’t open, and nothing was charged. '+(e.status>=500||!e.message?'The problem is on our side and your details are saved. Try again in a few minutes, or message your formation team.':e.message);pendingFocus='#finc-status';loadOrder(true);}
 finally{paying=false;render();}}
const openRequest=()=>dispatchEvent(new CustomEvent('fran:service-open',{detail:{service:'entity'}}));
/* Back from Stripe: confirm the payment on the server, then say what happened. */
function handleReturn(){const q=new URLSearchParams(location.search),id=q.get('formation_return');if(!id||q.get('service_wallet')!==ctx.wallet.id)return;
 const canceled=q.get('formation_canceled')==='1';['formation_return','formation_canceled','service_wallet'].forEach(k=>q.delete(k));
 try{history.replaceState(null,'',location.pathname+(q.toString()?'?'+q:'')+location.hash)}catch(_){}
 st.error=false;st.message=canceled?'Checkout closed. Nothing was charged; your details are saved.':'Confirming your payment…';
 requestAnimationFrame(()=>{window.switchTab?.('entity');window.FranLifecycleUI?.showFormation?.();focusHeading();});
 loadOrder(true,!canceled).then(()=>{if(canceled)return;const o=paidOrder();st.justPaid=!!o;st.message=o?'':'Your payment is still being confirmed. This page updates when it is.';pendingFocus='#finc-heading';render();});}

/* ---------- saving ---------- */
function patch(){const d=st.details,f=facts(),now=new Date().toISOString(),stage=st.path==='existing'?'existing':'planning';
 const owners=d.owners.filter(o=>String(o.name||'').trim()).map(o=>({name:String(o.name).trim(),percentage:o.percentage===''||o.percentage===null?null:Number(o.percentage)}));
 return {name:f.name,dba:String(d.dba||'').trim(),jurisdiction:STATE_NAMES[d.jurisdiction]?d.jurisdiction:'',entity_type:['LLC','Corporation'].includes(d.entity_type)?d.entity_type:'Undecided',owners,
  physical_address:String(d.physical_address||'').trim(),mailing_address:String(f.mailing_address||'').trim(),stage,
  formation_journey:{...st.journey,path:st.path||'',step:st.step==='review'?'review':'prepare',jurisdiction_unsure:d.jurisdiction==='unsure',incorporation:{...st.inc,step:st.step},updated_at:now}};}
/* Saves run one at a time. A save asked for while one is in flight waits for it, then sends the latest answers. */
let inflight=null;
async function persist(message){while(inflight)await inflight.catch(()=>{});inflight=save(message);try{return await inflight}finally{inflight=null}}
async function save(message){const s=st,id=ctx.wallet.id;busy=true;s.message='Saving…';s.error=false;render();
 try{const body=patch(),r=await ctx.save(body);if(r?.stale)return false;s.dirty=false;clearTimeout(s.draftTimer);s.journey={...s.journey,...body.formation_journey};s.serverAt=Date.parse(body.formation_journey.updated_at);clearDraft(id);s.message=message||'Saved to '+ctx.wallet.name+'.';return true;}
 catch(e){s.error=true;s.message='Not saved yet: '+(e.message||'Please retry.')+' Your answers are kept on this device.';try{localStorage.setItem(draftKey(id),JSON.stringify({at:Date.now(),path:s.path,step:s.step,inc:s.inc,details:s.details}))}catch(_){}pendingFocus='#finc-status';return false;}
 finally{busy=false;memory.set(id,s);if(ctx.wallet.id===id&&host?.isConnected)render();}}

/* ---------- views ---------- */
const pill=(text,tone='')=>'<span class="finc-pill'+(tone?' is-'+tone:'')+'">'+E(text)+'</span>';
const field=(id,label,input,{hint='',err=''}={})=>'<div class="finc-field'+(err?' has-error':'')+'"><label for="finc-'+id+'">'+label+'</label>'+(hint?'<small id="finc-'+id+'-hint">'+hint+'</small>':'')+input+(err?'<p class="finc-error" id="finc-'+id+'-error">'+E(err)+'</p>':'')+'</div>';
const described=(id,{hint,err})=>{const ids=[hint?'finc-'+id+'-hint':'',err?'finc-'+id+'-error':''].filter(Boolean).join(' ');return (ids?' aria-describedby="'+ids+'"':'')+(err?' aria-invalid="true"':'');};
const text=(id,value,opts={})=>field(id,opts.label,'<input id="finc-'+id+'" name="'+id+'" type="text" autocomplete="'+(opts.auto||'off')+'" maxlength="'+(opts.max||180)+'" value="'+E(value)+'"'+(opts.placeholder?' placeholder="'+E(opts.placeholder)+'"':'')+described(id,opts)+'>',opts);
const radios=(name,items,value,legend,{err='',hint=''}={})=>'<fieldset class="finc-choices'+(err?' has-error':'')+'"'+(err?' aria-describedby="finc-'+name+'-error"':'')+'><legend>'+legend+'</legend>'+(hint?'<p class="finc-hint">'+hint+'</p>':'')+items.map(([v,l,sub,tag])=>'<label class="finc-choice"><input type="radio" name="'+name+'" value="'+E(v)+'"'+(v===value?' checked':'')+'><span><strong>'+E(l)+(tag?' '+tag:'')+'</strong>'+(sub?'<small>'+E(sub)+'</small>':'')+'</span></label>').join('')+(err?'<p class="finc-error" id="finc-'+name+'-error">'+E(err)+'</p>':'')+'</fieldset>';
function errorSummary(){const errs=Object.entries(st.errors);if(!errs.length)return '';return '<div class="finc-summary" role="alert" tabindex="-1" id="finc-error-summary"><b>Fix '+(errs.length===1?'this':'these '+errs.length)+' to continue</b><ul>'+errs.map(([k,m])=>'<li><a href="#finc-'+E(k)+'">'+E(m)+'</a></li>').join('')+'</ul></div>';}

function intro(){const w=E(ctx.wallet.name);return '<div class="finc-intro"><p class="finc-eyebrow">Company setup in '+w+' · about 5 minutes</p><h2 id="finc-heading" tabindex="-1">Set up your company</h2><p class="finc-lede">Your company comes first: your EIN, bank account, lease and insurance are all opened in its name. FranWallet walks you through it and helps you get it right the first time.</p>'
 +'<div class="finc-paths" role="group" aria-label="Where are you starting?">'
 +'<button type="button" class="finc-path is-primary" data-finc-path="new"><strong>Start a new company</strong><small>Set up an LLC or corporation, step by step</small><span aria-hidden="true">→</span></button>'
 +'<button type="button" class="finc-path" data-finc-path="existing"><strong>I already have a company</strong><small>Record it once; no duplicate filing</small><span aria-hidden="true">→</span></button>'
 +'<button type="button" class="finc-path" data-finc-path="help"><strong>I’m not sure yet</strong><small>Start preparing; open questions are flagged, not blocking</small><span aria-hidden="true">→</span></button></div>'
 +'<h3 class="finc-how-title">How it works</h3><ol class="finc-how"><li><b>Answer five short sections.</b> Each choice is explained in plain language, with what fits most franchise owners.</li><li><b>Review your company profile.</b> We flag anything missing or inconsistent before it can hold up your filing.</li><li><b>Pay once.</b> The formation fee is $297 plus your state’s filing fee, and you see the total as soon as you pick a state. After payment FranWallet submits your filing through Northwest Registered Agent.</li></ol>'
 +'<p class="finc-truth"><b>Good to know:</b> your answers save after every step. Stop any time and pick up from your wallet’s Home.</p>'+support+'</div>';}

function stepper(){const gaps=C.incorporationGaps(facts(),st.inc),open=new Set(gaps.map(g=>g[0])),i=STEPS.findIndex(s=>s[0]===st.step);
 return '<nav class="finc-steps" aria-label="Company setup steps"><p class="finc-steps-count">Step '+(i+1)+' of '+STEPS.length+' · '+STEPS[i][1]+'</p><ol>'+STEPS.map(([k,l],n)=>{const cur=k===st.step,state=cur?'current':k==='review'?(confirmed()?'done':''):(n<i||st.visited?.[k])?(open.has(k)?'open':'done'):'';
  return '<li class="is-'+(state||'todo')+'"><button type="button" data-finc-step="'+k+'"'+(cur?' aria-current="step"':'')+'><span class="finc-dot" aria-hidden="true">'+(state==='done'?'✓':n+1)+'</span><span>'+l+(state==='open'?'<small>Needs a decision</small>':'')+'</span></button></li>';}).join('')+'</ol></nav>';}

function sidecard(){const f=facts(),tax=C.defaultTax(f.entity_type,f.owners),total=C.ownershipTotal(f.owners),owners=f.owners.filter(o=>String(o.name||'').trim());
 const row=(l,v,muted)=>'<div><dt>'+l+'</dt><dd'+(muted?' class="is-muted"':'')+'>'+E(v)+'</dd></div>';
 return '<aside class="finc-card" aria-label="Your company so far"><p class="finc-card-mark">YOUR COMPANY</p><p class="finc-card-name">'+E(f.name||'Name not chosen')+'</p><dl>'
  +row('Structure',f.entity_type&&f.entity_type!=='Undecided'?f.entity_type:'Not sure yet',!f.entity_type||f.entity_type==='Undecided')
  +row('Formation state',stateLabel(f.jurisdiction),!STATE_NAMES[f.jurisdiction])
  +row('Owners',owners.length?owners.length+(owners.length===1?' owner':' owners')+(total!==null?' · '+total+'%':''):'None added',!owners.length)
  +row('Taxes',st.inc.tax_election==='default'?tax.label+' (default)':st.inc.tax_election==='undecided'?'Not decided yet':C.ELECTIONS[st.inc.tax_election].replace('Request ','')+' · not submitted',st.inc.tax_election==='undecided')
  +row('Registered agent',st.inc.agent==='own'?(st.inc.agent_name||'Name needed'):st.inc.agent==='service'?'Registered agent service':'Decide later',st.inc.agent==='later')
  +(paidOrder()?row('Paid',money(paidOrder().amount)):estimate()?row('Total price',money((priceOf()||estimate()).amount)):'')
  +'</dl><p class="finc-card-foot">'+cardStatus()+'</p></aside>';}
const CARD={pay:['Ready to pay','attn'],unpriced:['Details confirmed','ok'],queued:['Paid · filing next','attn'],submitted:['With Northwest','attn'],filed:['Filed','ok'],attention:['Needs a closer look','attn'],ended:['Checkout ended',''],legacy:['With your formation team','attn']};
const cardStatus=()=>{const c=st.path&&st.path!=='existing'&&CARD[phase()];return c?pill(c[0],c[1]):confirmed()?pill('Details confirmed','ok'):pill('Draft · nothing filed');};

/* Most franchise agreements don't let an owner use the brand in the company's legal name. Say so while it's easy to change. */
const plain=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
function brandNote(){const brand=String(ctx?.wallet?.brand||'').trim(),b=plain(brand);if(b.length<4||st.path==='existing')return '';
 return [st.details.base,st.inc.name_backup].some(n=>plain(n).includes(b))?'<b>This name uses '+E(brand)+'.</b> Most franchise agreements don’t allow the brand in a company’s legal name. Check yours before you file, or pick a name without it.':'';}
function companyStep(){const d=st.details,e=st.errors,endings=C.ENDINGS[d.entity_type]||[],existing=st.path==='existing';
 if(endings.length&&!endings.includes(st.inc.ending))st.inc.ending=endings[0];if(!endings.length)st.inc.ending='';
 return '<h3 id="finc-heading" tabindex="-1">'+(existing?'Your company':'Name and structure')+'</h3><p class="finc-sub">'+(existing?'Use the details on your formation documents.':'The state confirms your name is available when we file. A backup keeps things moving if it’s taken.')+'</p>'
 +text('name',d.base,{label:existing?'Legal name':'Company name · first choice',hint:existing?'Exactly as it appears on your formation documents.':'The legal name on state records. It can be different from your wallet name.',err:e.name,placeholder:existing?'':'For example, Rivera Family Foods'})
 +(endings.length?chips('ending',endings.map(x=>[x,x]),st.inc.ending,'Ending'):'')
 +(existing?'':text('name_backup',st.inc.name_backup,{label:'Backup name <span class="finc-opt">(optional)</span>',hint:'Used only if your first choice isn’t available.',placeholder:'For example, Rivera Hospitality'}))
 +(d.base&&endings.length?'<p class="finc-preview">Registered as <b>'+E(legalName(d))+'</b>'+(st.inc.name_backup&&!existing?', or <b>'+E(compose(st.inc.name_backup))+'</b> if it’s taken':'')+'</p>':'')
 +'<p class="finc-note" data-finc-brand role="status">'+brandNote()+'</p>'
 +radios('entity_type',existing?STRUCTURES.slice(0,2):STRUCTURES,d.entity_type,'Structure',{err:e.entity_type,hint:existing?'':'Not legal advice. If something about your situation is unusual, ask the FranWallet team or your attorney.'})
 +stateChoices(existing)+priceNote()
 +'<fieldset class="finc-dba"><legend>DBA <span class="finc-opt">(optional)</span></legend><p class="finc-hint">“Doing business as”: the name customers see, if it’s different. It’s registered separately, so you can add it later.</p><div class="finc-pair">'
 +text('dba',d.dba,{label:'Customer-facing name',max:180,placeholder:'For example, Jersey Mike’s Austin'})+(st.inc.dba_backup?text('dba_backup',st.inc.dba_backup,{label:'Backup',max:180}):'')+'</div></fieldset>';}

function ownersStep(){const d=st.details,total=C.ownershipTotal(d.owners),n=d.owners.filter(o=>String(o.name||'').trim()).length;
 return '<h3 id="finc-heading" tabindex="-1">Who owns the company?</h3><p class="finc-sub">List the legal owners and their share. A spouse, manager or advisor is not an owner unless they hold a share.</p>'
 +'<div class="finc-owners">'+d.owners.map((o,i)=>{const err=st.errors['owner_'+i];return '<div class="finc-owner'+(err?' has-error':'')+'"><div class="finc-field"><label for="finc-owner_'+i+'">Owner '+(i+1)+' name</label><input id="finc-owner_'+i+'" data-owner="'+i+'" data-key="name" type="text" maxlength="180" autocomplete="off" value="'+E(o.name)+'"'+(err?' aria-invalid="true" aria-describedby="finc-owner_'+i+'-error"':'')+'></div><div class="finc-field finc-pct"><label for="finc-owner_pct_'+i+'">Share</label><span class="finc-pct-wrap"><input id="finc-owner_pct_'+i+'" data-owner="'+i+'" data-key="percentage" type="number" inputmode="decimal" min="0" max="100" step="0.01" value="'+E(o.percentage)+'"><span aria-hidden="true">%</span></span></div>'+(d.owners.length>1?'<button type="button" class="finc-link" data-finc-remove="'+i+'">Remove<span class="finc-sr"> owner '+(i+1)+'</span></button>':'')+(err?'<p class="finc-error" id="finc-owner_'+i+'-error">'+E(err)+'</p>':'')+'</div>';}).join('')+'</div>'
 +(d.owners.length<20?'<button type="button" class="btn btn-ghost finc-add" data-finc-add-owner>Add another owner</button>':'')
 +'<p class="finc-total'+(total===100?' is-ok':n?' is-warn':'')+'" aria-live="polite">'+(n?total===null?'Add a share for each owner.':'Total '+total+'%'+(total===100?' ✓':' · shares should add up to 100%'):'Add at least one owner to continue to review.')+'</p>';}

function taxesStep(){const f=facts(),tax=C.defaultTax(f.entity_type,f.owners),allowed=C.electionsFor(f.entity_type),v=allowed.includes(st.inc.tax_election)?st.inc.tax_election:'undecided';
 return '<h3 id="finc-heading" tabindex="-1">How the company is taxed</h3><p class="finc-sub">Most new owners keep the default. You can change it later with your accountant.</p>'
 +'<div class="finc-default"><p class="finc-eyebrow">Your default, based on your answers</p><p class="finc-default-v">'+E(tax.label)+'</p><p>'+E(tax.note)+'</p></div>'
 +(f.entity_type==='Undecided'||!f.entity_type?'<p class="finc-note">Choose LLC or corporation on the Company step to see your options.</p>':'')
 +radios('tax_election',allowed.map(k=>[k,ELECTION_HELP[k][0],ELECTION_HELP[k][1],ELECTION_HELP[k][2]||'']),v,'What would you like to do?',{err:st.errors.tax_election})
 +(v==='s_corp'||v==='c_corp'?'<p class="finc-truth"><b>Not submitted.</b> This records your choice for your accountant and your review. The election is a separate IRS filing made after the company exists; FranWallet doesn’t file it.</p>':'')
 +'<p class="finc-note">General information, not tax advice.</p>';}

const agentPrice=()=>{const m=menu(),q=estimate();return m?.renewal&&q&&!q.lines.some(l=>l.key==='agent')?'The first year is included in the formation fee. It then renews at '+whole(m.renewal)+' a year, and we ask you before each renewal.':'You’ll see the price before you pay.';};
function addressesStep(){const d=st.details,i=st.inc;
 return '<h3 id="finc-heading" tabindex="-1">Addresses</h3><p class="finc-sub">Where legal notices, customers and mail should reach you.</p>'
 +'<section class="finc-block"><h4>Registered agent</h4><p class="finc-hint">Every state requires one. The agent accepts legal papers and state notices for your company, and its address is public.</p>'
 +'<ul class="finc-why"><li>Its address is listed as the agent’s, so yours doesn’t have to be</li><li>Someone is there during business hours to accept legal papers</li><li>Notices are passed to you, so they don’t sit unopened before your store opens</li></ul>'
 +radios('agent',[['service','Registered agent service','A professional registered agent in your formation state, arranged by FranWallet. '+agentPrice(),tag('Recommended','ok')],['own','I’ll name my own agent','You or someone you choose, with a street address in the formation state and available during business hours. That address becomes public.'],['later','Decide later','Review will flag it.']],i.agent,'Who will be the registered agent?',{err:st.errors.agent})
 +(i.agent==='own'?text('agent_name',i.agent_name,{label:'Registered agent name',err:st.errors.agent_name,max:120}):'')+'</section>'
 +'<section class="finc-block"><h4>Business address</h4>'+text('physical_address',d.physical_address,{label:'Where the business operates',hint:'Your location’s street address. No location yet, or working from home? Your home address is fine, but many states make this address public.',auto:'street-address',max:300})+'</section>'
 +'<section class="finc-block"><h4>Mailing address</h4><label class="finc-check"><input type="checkbox" name="mailing_same"'+(i.mailing_same?' checked':'')+'> Same as the business address</label>'
 +(i.mailing_same?'':text('mailing_address',d.mailing_address,{label:'Mailing address',hint:'Where you want ordinary business mail.',max:300}))
 +'<label class="finc-check"><input type="checkbox" name="mail_interest"'+(i.mail_interest?' checked':'')+'> I’d like a business address so my home address can stay private</label>'
 +'<p class="finc-note">Useful if you work from home. Tick this and we’ll contact you before we file about what your state allows and any cost. It isn’t part of checkout. A bank may still ask for your home or street address.</p></section>';}

/* Open decisions with a usual answer can be settled right here, so review is never a dead end. */
const RECOMMEND={'Tax treatment':['Keep the default',()=>{st.inc.tax_election='default';}],'Registered agent':['Use the registered agent service',()=>{st.inc.agent='service';}]};
const PAYING=['pay','checking','unknown'],PAID_PHASES=['queued','submitted','filed','attention'];
function reviewDetails(){const f=facts(),tax=C.defaultTax(f.entity_type,f.owners),owners=f.owners.filter(o=>String(o.name||'').trim());
 const section=(step,title,rows)=>'<section class="finc-rv"><div class="finc-rv-head"><h4>'+title+'</h4><button type="button" class="finc-link" data-finc-step="'+step+'">Edit<span class="finc-sr"> '+title+'</span></button></div><dl>'+rows.map(([l,v])=>'<div><dt>'+l+'</dt><dd>'+v+'</dd></div>').join('')+'</dl></section>';
 const need=v=>'<span class="finc-need">'+E(v)+'</span>';
 return ''
 +section('company','Company',[['Legal name',f.name?E(f.name):need('Not chosen')],['Structure',f.entity_type&&f.entity_type!=='Undecided'?E(f.entity_type):need('Not sure yet')],['Formation state',STATE_NAMES[f.jurisdiction]?E(stateLabel(f.jurisdiction)):need('Not chosen')],...(st.inc.name_backup?[['Backup name',E(compose(st.inc.name_backup))]]:[]),['DBA',E([st.details.dba,st.inc.dba_backup].filter(Boolean).join(' · backup: ')||'None')]])
 +section('owners','Owners',owners.length?owners.map(o=>[E(o.name),o.percentage===''||o.percentage===null?need('Share missing'):E(o.percentage+'%')]):[['Owners',need('None added')]])
 +section('taxes','Taxes',[['Default treatment',E(tax.label)],['Your choice',st.inc.tax_election==='undecided'?need('Not decided yet'):E(C.ELECTIONS[st.inc.tax_election])],...(['s_corp','c_corp'].includes(st.inc.tax_election)?[['Election status',pill('Not submitted','attn')]]:[])])
 +section('addresses','Addresses',[['Registered agent',st.inc.agent==='later'?need('Decide later'):st.inc.agent==='own'?(st.inc.agent_name?E(st.inc.agent_name):need('Name needed')):'Registered agent service'+(paidOrder()||priceOf()||estimate()?'':' '+pill('Price shown before you pay'))],['Business address',f.physical_address?E(f.physical_address):need('Not added')],['Mailing address',st.inc.mailing_same?'Same as business address':E(f.mailing_address||'Not added')],...(st.inc.mail_interest?[['Mailing address service','Requested · we’ll confirm options with you']]:[])]);}
function reviewStep(){const gaps=C.incorporationGaps(facts(),st.inc),ok=confirmed(),P=phase(),details=P==='confirm'?reviewDetails():'',[title,sub]=ok?(HEADINGS[P]||HEADINGS.send)():['Review your company','Check that everything is right. Confirming doesn’t file or charge anything.'];
 return '<h3 id="finc-heading" tabindex="-1">'+E(title)+'</h3><p class="finc-sub">'+E(sub)+'</p>'
 +(changedSinceConfirm()?'<div class="finc-alert" role="status"><b>Details changed after you confirmed.</b> Review and confirm again.</div>':'')
 +(gaps.length?'<div class="finc-gaps"><p><b>'+gaps.length+(gaps.length===1?' decision':' decisions')+' before you can confirm</b></p><ul>'+gaps.map(([s,l])=>'<li><button type="button" class="finc-link" data-finc-step="'+s+'">'+E(l)+'</button>'+(RECOMMEND[l]?' <button type="button" class="btn btn-ghost finc-use" data-finc-recommend="'+E(l)+'">'+RECOMMEND[l][0]+'</button>':'')+'</li>').join('')+'</ul></div>':'')
 +(PAYING.includes(P)?costs()+terms():P==='confirm'?details+costs()
   +'<div class="finc-confirm'+(st.errors.confirm?' has-error':'')+'"><label class="finc-check"><input type="checkbox" id="finc-confirm" name="confirm"'+(gaps.length?' disabled':'')+(st.errors.confirm?' aria-invalid="true" aria-describedby="finc-confirm-error"':'')+'> I confirm these details are correct and I’m authorized to prepare this company.</label>'+(st.errors.confirm?'<p class="finc-error" id="finc-confirm-error">'+E(st.errors.confirm)+'</p>':'')+'</div>':costs());}
/* Below the main action: what happens next, and the confirmed details folded away once they no longer need a decision. */
function reviewAfter(){const P=phase(),ok=confirmed();
 return nextSteps(ok)+(P==='confirm'||PAYING.includes(P)?'':'<section class="finc-rv finc-after"><h4>Your company details</h4>'+reviewDetails()+'</section>')
  +(PAYING.includes(P)?'<p class="finc-more"><button type="button" class="finc-link" data-finc-step="company">Edit company details</button> <button type="button" class="finc-link" data-finc-brief>Download summary</button></p>':'');}

const HEADINGS={
 pay:()=>['Your company is ready to file','Review the price, agree to the terms and pay. After payment FranWallet submits your filing through Northwest Registered Agent.'],
 checking:()=>HEADINGS.pay(),unknown:()=>HEADINGS.pay(),
 unpriced:()=>['Your details are saved. Nothing is filed yet','Paid filing for '+stateLabel(st.details.jurisdiction)+' isn’t open yet. You can file with the state yourself: your setup guide has the steps, under “I’ll file it myself”.'],
 legacy:()=>['Your formation request is open','Your formation team is working from the details you sent. Open your request for their updates.']};
function costs(){const P=phase(),p=priceOf(),o=paidOrder(),q=o||p?null:estimate(),lines=o?o.lines:p?p.lines:q?q.lines:null,renewal=o?o.renewal:p?p.renewal:q&&st.inc.agent==='service'?menu().renewal:null;
 const rows=lines?[...lines.map(l=>[l.label,money(l.amount)]),['Total'+(o?' paid':' today'),money((o||p||q).amount)]]
  :P==='unpriced'?[['Paid filing','Not open in this state yet']]:[['State filing fee','Shown before you pay'],['Formation service','Shown before you pay'],...(st.inc.agent==='service'?[['Registered agent, first year','Shown before you pay']]:[])];
 rows.push(...(st.inc.mail_interest?[['Mailing address and forwarding','Not included · we’ll contact you']]:[]),['Tax election filing',st.inc.tax_election==='default'?'Not needed with your tax choice':'Not included']);
 const note=o?'Paid '+dateOf(o.paid_at)+'.'+(renewal?' The registered agent renews at '+whole(renewal)+' a year; you approve each renewal.':'')
  :p?'You pay once at checkout.'+(renewal?' The registered agent renews at '+whole(renewal)+' a year; you approve each renewal.':'')+' Nothing is charged until you pay.'
  :q?'You pay once, after you confirm these details.'+(renewal?' The registered agent renews at '+whole(renewal)+' a year; you approve each renewal.':'')
  :P==='unpriced'?'Checkout for '+stateLabel(st.details.jurisdiction)+' isn’t open yet, so there is nothing to pay here. If you file it yourself, you pay the state’s own fee.':'You’ll see the full price before you pay.';
 return '<section class="finc-rv"><h4>Costs</h4><table class="finc-costs"><tbody>'+rows.map(([l,v],i)=>'<tr'+(lines&&i===lines.length?' class="is-total"':'')+'><th scope="row">'+E(l)+'</th><td>'+E(v)+'</td></tr>').join('')+'</tbody></table><p class="finc-note">'+E(note)+'</p></section>';}
function terms(){const p=priceOf();if(phase()!=='pay'||!p)return '';const err=st.errors.terms;
 return (ctx?.wallet?.brand?'':'<div class="finc-alert"><b>No brand chosen yet?</b> You can wait. Your details stay saved. Ask an attorney whether to set up the company now or after you choose, because a state’s filing fee usually isn’t refunded.</div>')+'<section class="finc-terms"><h4>Terms</h4><p>'+E(p.terms)+'</p></section><div class="finc-confirm'+(err?' has-error':'')+'"><label class="finc-check"><input type="checkbox" id="finc-terms" name="terms"'+(err?' aria-invalid="true" aria-describedby="finc-terms-error"':'')+'> I agree to these terms and authorize FranWallet to submit this filing through Northwest Registered Agent.</label>'+(err?'<p class="finc-error" id="finc-terms-error">'+E(err)+'</p>':'')+'</div>';}
function nextSteps(ok){const row=(who,what,status,tone)=>'<li><span class="finc-who">'+who+'</span><span class="finc-what">'+what+'</span>'+pill(status,tone)+'</li>';
 const P=phase(),at={confirm:0,pay:1,checking:1,unknown:1,unpriced:1,ended:1,queued:2,attention:2,submitted:3,filed:5}[P]??1,past=i=>at>i;
 const step=(i,now='Up next')=>past(i)?['Done','ok']:at===i?[now,'attn']:['Not started',''];
 if(P==='legacy')return '';
 return '<section class="finc-rv finc-next"><h4>What happens next</h4><ol>'
  +row('You','Confirm your company details',...(ok||past(0)?['Done','ok']:['Up next','']))
  +row('You',P==='unpriced'?'File with the state yourself':'Pay at checkout',...step(1))
  +row('FranWallet','Place your filing with Northwest Registered Agent, and ask you for anything still missing',...(P==='attention'?['Needs a closer look','attn']:step(2,'In progress')))
  +row('State','Review and approve the filing. Times vary by state',...(P==='filed'?['Complete','ok']:step(3,'In progress')))
  +row('You','EIN, operating agreement and business bank account',...(P==='filed'?['Up next','attn']:['After approval','']))+'</ol></section>';}

function existingDone(){const f=facts();return '<h3 id="finc-heading" tabindex="-1">'+E(f.name)+' is on record</h3><p class="finc-sub">Saved as an existing company, so FranWallet won’t prepare a new formation for it.</p>'
 +'<div class="finc-next-actions"><button type="button" class="btn btn-primary" data-finc-open="record">Add EIN and owners</button><button type="button" class="btn btn-ghost" data-finc-open="dataroom">Store formation documents</button><button type="button" class="finc-link" data-finc-step="company">Edit company details</button></div>';}

function actions(){const i=STEPS.findIndex(s=>s[0]===st.step),last=st.step==='review';if(st.path==='existing'&&st.step==='review')return '';
 const primary=last?(confirmed()||paidOrder()||phase()==='legacy'?checkoutAction():'<button type="button" class="btn btn-primary" data-finc-confirm'+(C.incorporationGaps(facts(),st.inc).length?' disabled':'')+'>Confirm details</button>'):'<button type="button" class="btn btn-primary" data-finc-next>'+(st.path==='existing'?'Save company':'Save and continue')+'</button>';
 return '<div class="finc-actions">'+primary+(i>0&&st.path!=='existing'&&!(last&&(PAYING.includes(phase())||PAID_PHASES.includes(phase())))?'<button type="button" class="btn btn-ghost" data-finc-step="'+STEPS[i-1][0]+'">Back</button>':'')+(last?PAYING.includes(phase())?'':'<button type="button" class="btn btn-ghost" data-finc-brief>Download summary</button>':'<button type="button" class="btn btn-ghost" data-finc-later>Save and finish later</button>')+'</div>'+support
  +(last?checkoutNote():'');}
function checkoutAction(){const P=phase(),d=statusOf().data,p=priceOf(),btn=(label,attr,extra='')=>'<button type="button" class="btn btn-primary" '+attr+extra+'>'+label+'</button>';
 if(P==='pay'){const blocked=paying||d?.can_pay!==true,again=order()?.status==='awaiting_payment';return btn(paying?'Opening checkout…':(again?'Continue to payment · ':'Pay ')+money(p.amount)+(again?'':' and file'),'data-finc-pay',(blocked?' disabled':'')+' aria-describedby="finc-pay-why"');}
 if(P==='checking')return btn('Checking the price…','data-finc-pay',' disabled');
 if(P==='unknown')return btn('Check the price again','data-finc-team-retry');
 if(P==='unpriced')return btn('Message the FranWallet team','data-finc-support');
 if(P==='legacy')return btn('View request','data-finc-request');
 return '';}
function checkoutNote(){const P=phase(),d=statusOf().data,o=paidOrder();
 if(o&&st.inc.confirmed_fingerprint!==o.fingerprint&&!['ended'].includes(P))return '<p class="finc-note">Your filing uses the details you paid for on '+E(dateOf(o.paid_at))+'. To change anything, message the FranWallet team.</p>';
 if(P==='pay')return '<p class="finc-note" id="finc-pay-why">'+(d?.can_pay!==true?'Only the wallet owner can pay for the formation.':'Secure checkout by Stripe. Nothing is charged until you pay.')+'</p>';
 if(P==='unknown')return '<p class="finc-note">We couldn’t load the price for your confirmed details. <button type="button" class="finc-link" data-finc-team-retry>Check again</button></p>';
 return '';}

/* ---------- after payment: one page that says who is working, and one next move for the owner ---------- */
const AFTER_PAY=[...PAID_PHASES,'ended'];
const isPaidView=()=>!!st?.path&&st.path!=='existing'&&AFTER_PAY.includes(phase());
const orderName=()=>paidOrder()?.name||facts().name||'Your company';
const stateName=()=>STATE_NAMES[paidOrder()?.jurisdiction||st.details.jurisdiction]||'the state';
const cap=t=>t.charAt(0).toUpperCase()+t.slice(1);
/* What the owner skipped or drafted is a convenience for this device. Real progress always comes from saved records. */
const moveKey=id=>'fran-next-moves:'+id;
function moveState(){try{const v=JSON.parse(localStorage.getItem(moveKey(ctx.wallet.id))||'{}');return v&&typeof v==='object'?v:{}}catch(_){return {}}}
function setMove(id,value){const v=moveState();if(value)v[id]=value;else delete v[id];try{localStorage.setItem(moveKey(ctx.wallet.id),JSON.stringify(v))}catch(_){}}
const saved=slot=>{try{return !!window.FRAN_JOURNEY?.saved?.(slot)}catch(_){return false}};
const area=key=>()=>window.FRAN_HUB?.openArea?.(key,'after_payment');
const MANAGERS={owners:['The owners','The owners will run the company themselves. Please use this for the filing.'],manager:['A manager we choose','We want to name a manager to run the company. Please tell me what you need for the filing.']};
function moves(){const f=facts(),llc=f.entity_type!=='Corporation',filed=phase()==='filed',v=moveState();
 const early=[
  {id:'plan',label:'Opening plan',title:'Work out what it costs to open',why:'Put your opening costs and funding in one place. Your lender and franchisor will both ask for it.',go:()=>window.switchTab?.('bizplan'),cta:'Start my opening plan',done:()=>!!window.FranBizPlan?.saved?.()},
  {id:'team',label:'Accountant or attorney',title:'Who’s helping you open?',why:'Invite your accountant or attorney into this wallet so they can add documents and answer questions here. It’s free, they see this location only, and you send the link yourself.',invites:[['accounting','Invite my accountant'],['entity','Invite my attorney']],none:'I’m doing this solo',done:()=>moveState().team==='invited'},
  {id:'lease',label:'Lease',title:'Have you signed a lease?',why:'Add it and Fran pulls out the rent and key dates for you to check. If you’re still looking, skip this and come back.',go:area('lease'),cta:'Add my lease',none:'I won’t have a lease',done:()=>saved('lease')},
  {id:'insurance',label:'Insurance',title:'Line up your insurance',why:'Landlords and franchisors usually want proof of coverage before you open. Add a policy or ask for help finding one.',go:area('insurance'),cta:'Set up insurance',done:()=>saved('insurance')}];
 const managers={id:'managers',label:'Who runs the company',title:'Who will run '+orderName()+'?',why:'Your formation team may need this to place the filing. Pick one and Fran drafts the message for you to send.',choices:MANAGERS,done:()=>v.managers==='sent'};
 const official=[
  {id:'ein',label:'EIN',sub:'Your federal tax ID, free from the IRS',title:'Get your EIN from the IRS',ein:true,done:()=>!!ctx.entity?.ein},
  {id:'agreement',label:llc?'Operating agreement':'Bylaws',sub:llc?'Puts who owns and decides what in writing':'The rules your board and officers follow',title:llc?'Put your ownership in writing':'Adopt your bylaws',why:llc?'An operating agreement records who owns what and who makes decisions. Banks often ask for it. Add your signed copy, or ask an attorney to draft one.':'Bylaws set out how your board and officers run the company. Banks often ask for them. Add your signed copy, or ask an attorney to draft them.',go:()=>window.switchTab?.('dataroom'),cta:'Add the signed copy',own:'I have this',done:()=>v.agreement==='have'},
  {id:'banking',label:'Business bank account',sub:'Opened in the company’s name',title:'Open your business bank account',why:'Bring your state approval, EIN letter and '+(llc?'operating agreement':'bylaws')+'. Once it’s open, connect it here so Fran can track your opening costs.',go:area('banking'),cta:'Connect the account',bank:true,papers:llc?'operating agreement':'bylaws',done:()=>saved('banking')}];
 return {now:filed?[...official,...early]:[...(llc&&phase()==='queued'?[managers]:[]),...early],later:filed?[]:official};}
const settled=m=>m.done()||moveState()[m.id]==='none';
function currentMove(){const all=moves().now,v=moveState();return all.find(m=>m.id===st.move&&!settled(m))||all.find(m=>!settled(m)&&v[m.id]!=='skip')||null;}

const STAGE_AT={queued:1,attention:1,submitted:2,filed:4};
function track(){const P=phase(),at=STAGE_AT[P],o=paidOrder(),place=cap(stateName());
 const stops=[['Paid',dateOf(o?.paid_at)],['Placed with Northwest',P==='attention'?'We’re checking':at===1?'We’re on this now':dateOf(o?.submitted_at)],[place+(at>2?' approved it':' reviews it'),at===2?'In review now':at>2?dateOf(o?.filed_at):'Timing varies by state'],['Ready to open accounts',at>3?'You’re here':'EIN, then banking']];
 return '<ol class="finc-track'+(st.justPaid?' is-new':'')+'" aria-label="Filing progress">'+stops.map(([l,sub],i)=>{const k=at>i?'done':at===i?'now':'todo';return '<li class="is-'+k+'"'+(k==='now'?' aria-current="step"':'')+'><span class="finc-stop" aria-hidden="true">'+(k==='done'?'✓':'')+'</span><span class="finc-stop-copy"><b>'+E(l)+'</b><small>'+E(sub)+(k==='done'?'<span class="finc-sr"> (done)</span>':'')+'</small></span></li>';}).join('')+'</ol>';}
function hero(){const P=phase(),state=stateName();
 const [lead,copy]={queued:['Payment received. We’ll take it from here.','Your formation team is placing the filing with Northwest Registered Agent. We’ll email you when it’s placed and again when it’s complete, and we’ll ask if anything is missing.'],
  submitted:['Your filing is on its way to '+state+'.','Northwest Registered Agent has your order and submits it to the state. We’ll email you as soon as it’s complete.'],
  filed:['Your filing is complete. Congratulations!','Now you can get your EIN, sign your company documents and open the bank account. Fran takes you through them in order.'],
  attention:['We’re taking a closer look at your filing.','The FranWallet team is checking it and will contact you. Nothing is sent again until we’ve checked with you.'],
  ended:['This order was canceled.','Nothing more will be filed from this order. Your company details are still saved here.']}[P];
 return '<section class="finc-hero is-'+P+'"><p class="finc-hero-lead">'+E(lead)+'</p><h3 id="finc-heading" class="finc-plate" tabindex="-1">'+E(orderName())+'</h3><p class="finc-hero-copy">'+E(copy)+'</p>'+(P==='ended'?'':track())+(P==='filed'?'<p class="finc-share"><button type="button" data-finc-share>Share the news</button><span id="finc-shared" role="status"></span></p>':'')+'</section>';}
/* The owner's own announcement. A company's name is public once the state files it; nothing else from the wallet is included. */
async function share(){const text=orderName()+' is official. I set up the company with FranWallet.',url='https://franwallet.com/?ref=company-formed',note=t=>{const n=host.querySelector('#finc-shared');if(n)n.textContent=t;};metric('after_payment_share',{});
 if(navigator.share){try{await navigator.share({text,url});return;}catch(e){if(e.name==='AbortError')return;}}
 try{await navigator.clipboard.writeText(text+' '+url);note('Copied. Paste it wherever you like.');}catch(_){note(text+' '+url);}}
function moveCard(){const P=phase(),m=currentMove(),v=moveState(),fran='<span class="finc-fran" aria-hidden="true">F</span>',btn=(l,attr,kind='btn-primary')=>'<button type="button" class="btn '+kind+'" '+attr+'>'+l+'</button>';
 const wrap=(say,title,body)=>'<section class="finc-move" aria-labelledby="finc-move-title">'+fran+'<div class="finc-move-body"><p class="finc-say">'+E(say)+'</p><h4 id="finc-move-title" tabindex="-1">'+E(title)+'</h4>'+body+'</div></section>';
 if(P==='ended'||P==='attention')return wrap(P==='ended'?'I can help you pick this back up.':'You don’t need to do anything yet.',P==='ended'?'Want to start again, or have a refund question?':'Have something to add?','<p>'+(P==='ended'?'Your team can reopen the filing or tell you where a refund stands.':'If you think a name, owner or address needs correcting, tell your team now.')+'</p><div class="finc-move-actions">'+btn('Message your formation team','data-finc-support')+'</div>');
 if(!m){const skipped=moves().now.some(x=>!settled(x));return wrap(P==='filed'?'That’s everything on this page.':'You’re ahead of schedule.',skipped?'Nothing else needs you today':'You’re all caught up','<p>'+(P==='filed'?'Your Home page has what comes next for opening.':'I’ll have your EIN steps ready here once '+E(stateName())+' approves the company.')+(skipped?' The steps you skipped are listed below whenever you want them.':'')+'</p><div class="finc-move-actions">'+btn('Go to Home','data-finc-dash','btn-ghost')+'</div>');}
 const say=P==='filed'?'Here’s your next step.':'While we handle the filing, let’s get you ahead.',skip=btn('Skip for now','data-finc-skip="'+m.id+'"','btn-ghost');
 if(m.choices){const picked=v.managers&&m.choices[v.managers]?v.managers:'';
  if(picked)return wrap(say,'Send your answer to the team','<p>You chose <b>'+E(m.choices[picked][0].toLowerCase())+'</b>. Press Send in the message Fran drafted, then mark it sent here.</p><div class="finc-move-actions">'+btn('I sent it','data-finc-sent')+btn('Open the message again','data-finc-manager="'+picked+'"','btn-ghost')+'<button type="button" class="finc-link" data-finc-manager="">Change my answer</button></div>');
  return wrap(say,m.title,'<p>'+E(m.why)+'</p><div class="finc-pick">'+Object.entries(m.choices).map(([k,[l]])=>'<button type="button" data-finc-manager="'+k+'">'+E(l)+'</button>').join('')+'</div><div class="finc-move-actions">'+skip+'</div>');}
 if(m.ein){const err=st.errors.ein;return wrap(say,m.title,'<p>It’s free, and online applicants get the number right away. Set aside one sitting, because the IRS form can’t be saved partway.</p>'
   +'<ol class="finc-do"><li><p>Apply on IRS.gov with this exact name: <b>'+E(orderName())+'</b></p><a class="btn btn-primary" href="'+IRS+'" target="_blank" rel="noopener noreferrer">Open the IRS application<span class="finc-sr"> (new tab)</span></a></li>'
   +'<li><label for="finc-ein">Enter the EIN they give you</label><div class="finc-ein"><input id="finc-ein" type="text" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="12-3456789" value="'+E(st.einDraft||'')+'"'+(err?' aria-invalid="true" aria-describedby="finc-ein-error"':'')+'><button type="button" class="btn btn-ghost" data-finc-ein'+(busy?' disabled':'')+'>Save EIN</button></div>'+(err?'<p class="finc-error" id="finc-ein-error">'+E(err)+'</p>':'')+'</li></ol>'
   +'<p class="finc-note">The IRS application asks for a Social Security number. Enter it only on the IRS’s own site, irs.gov. Don’t enter it here or send it to us.</p><div class="finc-move-actions">'+skip+'</div>');}
 if(m.bank)return wrap(say,m.title,'<p>Any bank works. Open the account in the company’s exact legal name: <b>'+E(orderName())+'</b></p>'
   +'<ol class="finc-do"><li><p>Bring what most banks ask for: your state approval, your EIN letter from the IRS, your '+E(m.papers)+' and a photo ID. Ask your bank first if it needs anything else.</p></li>'
   +'<li><p>Once the account is open, connect it here. The connection is read-only, and Fran uses it to track your opening costs.</p>'+btn(E(m.cta),'data-finc-go="'+m.id+'"')+'</li></ol>'
   +'<div class="finc-move-actions">'+skip+'</div>');
 if(m.invites&&String(v.team||'').startsWith('open:')){const k=v.team.slice(5),who=k==='entity'?'attorney':'accountant';return wrap(say,'Did the invitation go out?','<p>Create the link in the invitation window and send it to your '+who+' yourself. Mark this done once it’s sent.</p><div class="finc-move-actions">'+btn('I sent the invitation','data-finc-invited')+btn('Open the invitation again','data-finc-invite="'+E(k)+'"','btn-ghost')+'<button type="button" class="finc-link" data-finc-uninvite>Not now</button></div>');}
 if(m.invites)return wrap(say,m.title,'<p>'+E(m.why)+'</p><div class="finc-move-actions">'+m.invites.map(([k,l],i)=>btn(E(l),'data-finc-invite="'+k+'"',i?'btn-ghost':'btn-primary')).join('')+skip+'<button type="button" class="finc-link" data-finc-none="'+m.id+'">'+E(m.none)+'</button></div>');
 return wrap(say,m.title,'<p>'+E(m.why)+'</p><div class="finc-move-actions">'+btn(E(m.cta),'data-finc-go="'+m.id+'"')+(m.own?btn(E(m.own),'data-finc-have="'+m.id+'"','btn-ghost'):'')+skip+(m.none?'<button type="button" class="finc-link" data-finc-none="'+m.id+'">'+E(m.none)+'</button>':'')+'</div>');}
const IRS='https://www.irs.gov/businesses/small-businesses-self-employed/get-an-employer-identification-number';
function road(){const P=phase();if(P==='ended'||P==='attention')return '';const {now,later}=moves(),cur=currentMove(),v=moveState();
 const row=m=>{const none=v[m.id]==='none',done=m.done(),here=cur?.id===m.id;return '<li class="'+(done||none?'is-done':here?'is-now':'')+'"><span class="finc-tick" aria-hidden="true">'+(done||none?'✓':'')+'</span><span>'+E(m.label)+'</span>'+(done||none?'<small>'+(none?'Not needed':'Done')+'</small>':here?'<small>Up now</small>':'<button type="button" class="finc-link" data-finc-move="'+m.id+'">'+(v[m.id]==='skip'?'Pick back up':'Do this now')+'<span class="finc-sr">: '+E(m.label)+'</span></button>')+'</li>';};
 return '<section class="finc-road'+(later.length?'':' is-single')+'"><div><h4>'+(P==='filed'?'Your steps to opening':'You can do these now')+'</h4><ul>'+now.map(row).join('')+'</ul></div>'
  +(later.length?'<div><h4>These open when '+E(stateName())+' approves</h4><ul>'+later.map(m=>'<li class="is-later"><span class="finc-tick" aria-hidden="true"></span><span>'+E(m.label)+'<em>'+E(m.sub)+'</em></span></li>').join('')+'</ul></div>':'')+'</section>';}
function receipt(){const o=paidOrder(),P=phase(),f=facts(),same=st.inc.confirmed_fingerprint===o.fingerprint,owners=f.owners.filter(x=>String(x.name||'').trim());
 const dl=rows=>'<dl>'+rows.map(([l,v])=>'<div><dt>'+E(l)+'</dt><dd>'+E(v)+'</dd></div>').join('')+'</dl>';
 return '<section class="finc-receipt"><div><h4>'+(P==='ended'?'Your order':'Your receipt')+'</h4>'+dl([...(o.lines||[]).map(l=>[l.label,money(l.amount)]),[P==='ended'?'Order total':'Total paid',money(o.amount)]])
  +(o.renewal&&P!=='ended'?'<p class="finc-note">The registered agent renews at '+whole(o.renewal)+' a year. You approve each renewal.</p>':'')+'</div>'
  +'<div><h4>'+(P==='filed'?'What was filed':P==='ended'?'Your saved details':'What we’re filing')+'</h4>'+dl([['Legal name',orderName()],['State',cap(stateName())],...(same?[['Structure',f.entity_type],[owners.length===1?'Owner':'Owners',owners.map(x=>x.name+(x.percentage===''||x.percentage==null?'':' '+x.percentage+'%')).join(', ')],['Business address',f.physical_address]]:[]),...(st.inc.mail_interest&&P!=='ended'?[['Mail forwarding','Requested. We’ll contact you with options.']]:[])])
  +(same||P==='ended'?'':'<p class="finc-note">This filing uses the details you paid for on '+E(dateOf(o.paid_at))+', not your later edits.</p>')+'</div>'
  +'<p class="finc-receipt-foot">Need something changed? <button type="button" class="finc-link" data-finc-support>Message your formation team</button> <button type="button" class="finc-link" data-finc-brief>Download summary</button>'+(['filed','ended'].includes(P)&&!st.record?' <button type="button" class="finc-link" data-finc-record>Open my full company record</button>':'')+'</p></section>';}
const paidView=()=>hero()+moveCard();
function bindPaid(){const on=(sel,fn)=>host.querySelectorAll(sel).forEach(b=>b.onclick=()=>fn(b)),next=()=>{st.move='';st.errors={};pendingFocus='#finc-move-title';render();};
 on('[data-finc-skip]',b=>{metric('after_payment_skipped',{move:b.dataset.fincSkip});setMove(b.dataset.fincSkip,'skip');next();});
 on('[data-finc-none]',b=>{setMove(b.dataset.fincNone,'none');next();});on('[data-finc-have]',b=>{setMove(b.dataset.fincHave,'have');next();});
 on('[data-finc-sent]',()=>{setMove('managers','sent');next();});
 on('[data-finc-move]',b=>{setMove(b.dataset.fincMove,'');st.move=b.dataset.fincMove;pendingFocus='#finc-move-title';render();});
 on('[data-finc-go]',b=>{const m=moves().now.find(x=>x.id===b.dataset.fincGo);metric('after_payment_move',{move:m?.id});m?.go();});
 /* Opening the invitation is not sending it: the step is done only when the owner says the link went out. */
 on('[data-finc-invite]',b=>{const k=b.dataset.fincInvite;metric('after_payment_invite',{scope:k});if(moveState().team!=='invited')setMove('team','open:'+k);st.move='team';pendingFocus='#finc-move-title';render();dispatchEvent(new CustomEvent('fran:invite-provider',{detail:{scope:k}}));});
 on('[data-finc-invited]',()=>{setMove('team','invited');next();});
 on('[data-finc-uninvite]',()=>{setMove('team','');st.move='team';pendingFocus='#finc-move-title';render();});
 on('[data-finc-share]',share);
 on('[data-finc-dash]',()=>{window.switchTab?.('dashboard');window.scrollTo?.(0,0);});
 on('[data-finc-record]',()=>window.FranLifecycleUI?.openRecord?.('ein'));
 on('[data-finc-manager]',b=>{const k=b.dataset.fincManager;setMove('managers',k);st.move='managers';pendingFocus='#finc-move-title';render();
  if(k)dispatchEvent(new CustomEvent('fran:service-message',{detail:{service:'entity',note:MANAGERS[k][1]}}));});
 const ein=host.querySelector('#finc-ein');if(ein){ein.oninput=()=>{st.einDraft=ein.value;};ein.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();saveEin();}};}
 on('[data-finc-ein]',saveEin);}
async function saveEin(){if(busy)return;const raw=String(st.einDraft||'').trim();
 if(!/^\d{2}-?\d{7}$/.test(raw)){st.errors={ein:'Enter the 9 digits from your IRS letter, like 12-3456789.'};pendingFocus='#finc-ein';render();return;}
 const s=st,id=ctx.wallet.id,ein=raw.replace(/^(\d{2})-?(\d{7})$/,'$1-$2');busy=true;s.errors={};s.error=false;s.message='Saving…';render();
 try{const r=await ctx.save({ein});if(r?.stale)return;s.einDraft='';s.message='EIN saved.';if(ctx.wallet.id===id)ctx.entity={...(ctx.entity||{}),ein};pendingFocus='#finc-move-title';metric('after_payment_ein_saved',{});}
 catch(e){s.errors={ein:'Your EIN wasn’t saved: '+(e.message||'Please retry.')};s.message='';pendingFocus='#finc-ein';}
 finally{busy=false;if(ctx.wallet.id===id)render();}}
/* The full record stays out of the way until the owner asks for it, here or from anywhere else in the wallet. */
function reveal(){if(!st)return;st.record=true;if(host?.isConnected)render();}

function render(){if(ctx&&st?.path&&st.path!=='existing'&&statusOf().state==='idle')loadOrder(); /* price and order status, once per wallet */
 homeCard();if(!host?.isConnected)return;host.classList.add('finc');
 /* A re-render (often a lifecycle refresh after a save) must not take the field the owner is typing in. */
 const was=document.activeElement,keep=was&&was.id&&host.contains(was)?{id:was.id,start:was.selectionStart,end:was.selectionEnd}:null;
 const status='<p id="finc-status" class="finc-status'+(st.error?' is-error':'')+'" role="'+(st.error?'alert':'status')+'" tabindex="-1">'+E(st.message)+(st.error?' <button type="button" class="finc-link" data-finc-retry>Retry</button>':'')+'</p>';
 if(!st.path){host.innerHTML=intro()+status;focusPage();bind();return;}
 if(isPaidView()){host.innerHTML='<form class="finc-main finc-paid" id="finc-form" novalidate'+(busy?' aria-busy="true"':'')+'>'+paidView()+status+road()+receipt()+'</form>';host.querySelector('#finc-form').onsubmit=e=>e.preventDefault();focusPage();bind();bindPaid();settle(keep);st.justPaid=false;return;}
 if(phase()==='checking'&&st.path!=='existing'&&st.step==='review'){host.innerHTML='<h3 id="finc-heading" tabindex="-1">'+E(facts().name||'Your company')+'</h3><p class="finc-sub" role="status">'+E(st.message||'Getting the latest…')+'</p>';focusPage();return;}
 const body=st.path==='existing'&&st.step==='review'?existingDone():({company:companyStep,owners:ownersStep,taxes:taxesStep,addresses:addressesStep,review:reviewStep})[st.step]();
 host.innerHTML='<div class="finc-top"><div><p class="finc-eyebrow">'+(st.path==='existing'?'Existing company':'Company setup')+' · '+E(ctx.wallet.name)+'</p></div><button type="button" class="finc-link" data-finc-path="">Change starting point</button></div>'
  +(st.path==='existing'?'':stepper())+'<div class="finc-layout'+(st.step==='review'?' is-review':'')+'"><form class="finc-main" id="finc-form" novalidate'+(busy?' aria-busy="true"':'')+'>'+errorSummary()+body+actions()+status+(st.step==='review'&&st.path!=='existing'?reviewAfter():'')+'</form>'+(st.path==='existing'?'':sidecard())+'</div>';
 focusPage();bind();settle(keep);}
/* Put focus where the last action asked for it, or back in the field being typed in. */
function settle(keep){const target=pendingFocus&&host.querySelector(pendingFocus);if(target)target.focus({preventScroll:false});
 else if(keep){const el=document.getElementById(keep.id);if(el&&host.contains(el)){el.focus({preventScroll:true});try{if(keep.start!=null)el.setSelectionRange(keep.start,keep.end)}catch(_){}}}
 pendingFocus=null;}

/* From the first question to payment, company setup has the page to itself: tabs, the record form, deadlines and offers step out of the way.
   Once it's paid, only the record form does; the tabs come back. */
function focusPage(){const on=!!st.path&&st.path!=='existing'&&!isPaidView()&&(st.step!=='review'||['confirm',...PAYING].includes(phase()));
 document.getElementById('page-entity')?.classList.toggle('finc-focus',on);document.getElementById('fw-entity')?.classList.toggle('finc-focus',on||isPaidView()&&!st.record);}

/* ---------- input ---------- */
function read(form=host.querySelector('#finc-form')){if(!form)return;const d=st.details,i=st.inc,v=n=>form.elements[n]?.value;
 if(form.elements.name)d.base=v('name');if(form.elements.name_backup)i.name_backup=v('name_backup');if(form.elements.dba_backup)i.dba_backup=v('dba_backup');if(form.elements.mail_interest)i.mail_interest=form.elements.mail_interest.checked;if(form.elements.ending)i.ending=v('ending');if(form.elements.dba)d.dba=v('dba');if(form.elements.jurisdiction)d.jurisdiction=v('jurisdiction')||d.jurisdiction;
 if(form.elements.jurisdiction_other){const typed=v('jurisdiction_other').trim(),code=findState(typed);if(code){d.jurisdiction=code;st.stateDraft='';}else st.stateDraft=typed;}
 const type=form.querySelector('[name=entity_type]:checked');if(type)d.entity_type=type.value;
 form.querySelectorAll('[data-owner]').forEach(el=>{const o=d.owners[+el.dataset.owner];if(o)o[el.dataset.key]=el.value;});
 const tax=form.querySelector('[name=tax_election]:checked');if(tax)i.tax_election=tax.value;
 const agent=form.querySelector('[name=agent]:checked');if(agent)i.agent=agent.value;if(form.elements.agent_name)i.agent_name=v('agent_name');
 if(form.elements.physical_address)d.physical_address=v('physical_address');if(form.elements.mailing_same)i.mailing_same=form.elements.mailing_same.checked;if(form.elements.mailing_address)d.mailing_address=v('mailing_address');}
/* A short set of choices shown as buttons, with nothing folded into a menu. */
const chips=(name,items,value,legend,{err='',hint=''}={})=>'<fieldset class="finc-chips'+(err?' has-error':'')+'"'+(err?' aria-describedby="finc-'+name+'-error"':'')+'><legend>'+legend+'</legend>'+(hint?'<p class="finc-hint">'+hint+'</p>':'')+'<div class="finc-chip-row">'+items.map(([v,l])=>'<label class="finc-chip"><input type="radio" name="'+name+'" value="'+E(v)+'"'+(v===value?' checked':'')+'><span>'+E(l)+'</span></label>').join('')+'</div>'+(err?'<p class="finc-error" id="finc-'+name+'-error">'+E(err)+'</p>':'')+'</fieldset>';
/* The state someone typed, as its two-letter code: a full name or the code itself, in any case. */
const findState=t=>{const q=String(t||'').trim().toLowerCase().replace(/\s+/g,' ');if(!q)return '';const hit=Object.entries(STATE_NAMES).find(([k,v])=>k.toLowerCase()===q||v.toLowerCase()===q);return hit?hit[0]:'';};
/* States shown as buttons: where the wallet operates, the one already chosen, then every state with a set price. Any other
   state is typed below them. */
function stateChoices(existing){const d=st.details,e=st.errors,offered=Object.keys(menu()?.service||{}).filter(k=>STATE_NAMES[k]).sort((a,b)=>STATE_NAMES[a].localeCompare(STATE_NAMES[b]));
 const codes=[...new Set([STATE_NAMES[ctx.wallet.state]?ctx.wallet.state:'',STATE_NAMES[d.jurisdiction]?d.jurisdiction:'',...offered].filter(Boolean))],items=codes.map(k=>[k,STATE_NAMES[k]]);
 if(!existing)items.push(['unsure','Not sure yet']);
 return chips('jurisdiction',items,d.jurisdiction,existing?'State where it was formed':'Formation state',{hint:'Usually the state where '+E(ctx.wallet.name)+' operates'+(ctx.wallet.state&&STATE_NAMES[ctx.wallet.state]?' ('+STATE_NAMES[ctx.wallet.state]+')':'')+'. Forming somewhere else typically means registering in your operating state as well, with a second set of fees.',err:st.stateDraft?'':e.jurisdiction})
  +text('jurisdiction_other',st.stateDraft||'',{label:'A different state <span class="finc-opt">(optional)</span>',hint:'Type its name, such as Ohio.',max:40,err:st.stateDraft?e.jurisdiction:''});}
function validate(step){read();const e=C.validateIncorporation(step,{...facts(),entity_type:st.details.entity_type},st.inc);
 if(step==='company'&&st.stateDraft)e.jurisdiction='We couldn’t match “'+st.stateDraft.slice(0,40)+'” to a state. Check the spelling, or choose one above.';
 if(step==='company'&&st.path==='existing'){if(!e.jurisdiction&&!STATE_NAMES[st.details.jurisdiction])e.jurisdiction='Choose the state where the company was formed.';if(!['LLC','Corporation'].includes(st.details.entity_type))e.entity_type='Choose the structure on your formation documents.';}
 if(step==='company'&&!e.name&&!String(st.details.base||'').trim())e.name=st.path==='existing'?'Enter the legal name on your formation documents.':e.name;
 st.errors=e;return !Object.keys(e).length;}
async function goTo(step,{save=true}={}){read();st.visited={...(st.visited||{}),[st.step]:true};const from=st.step;st.step=step;st.errors={};pendingFocus='#finc-heading';metric('incorporate_step_viewed',{step,path:st.path});
 if(save&&st.dirty){const ok=await persist();if(!ok&&st.error){st.step=from;render();return;}}else render();}
function bind(){
 host.querySelectorAll('[data-finc-path]').forEach(b=>b.onclick=()=>{const p=b.dataset.fincPath;if(p===st.path)return;if(!p){st.path='';st.message='';render();pendingFocus='#finc-heading';return;}
  st.path=p;st.step='company';st.dirty=true;if(p!=='existing'&&!st.details.entity_type)st.details.entity_type=p==='new'?'LLC':'Undecided';if(p==='existing'&&st.details.jurisdiction==='unsure')st.details.jurisdiction='';metric('incorporate_path_selected',{path:p});pendingFocus='#finc-heading';
  /* An existing company is saved with its details (the record requires a legal name); a new one saves its place now. */
  if(p==='existing'){st.message='';render();return;}
  persist('Started. Your answers save as you go.');});
 host.querySelectorAll('[data-finc-step]').forEach(b=>b.onclick=()=>goTo(b.dataset.fincStep));
 host.querySelector('[data-finc-next]')?.addEventListener('click',async()=>{if(!validate(st.step)){pendingFocus='#finc-error-summary';render();return;}st.dirty=true;
  if(st.path==='existing'){st.visited={company:true};st.step='review';pendingFocus='#finc-heading';const ok=await persist('Saved as an existing company.');if(!ok&&st.error){st.step='company';render();}return;}
  const i=STEPS.findIndex(s=>s[0]===st.step);await goTo(STEPS[i+1][0]);});
 host.querySelector('[data-finc-confirm]')?.addEventListener('click',async()=>{read();const box=host.querySelector('#finc-confirm');if(!box?.checked){st.errors={confirm:'Tick the box to confirm these exact details.'};pendingFocus='#finc-confirm';render();return;}
  if(C.incorporationGaps(facts(),st.inc).length)return;const prev={...st.inc};st.inc.confirmed_fingerprint=C.incorporationFingerprint(facts(),st.inc);st.inc.confirmed_at=new Date().toISOString();st.dirty=true;st.errors={};pendingFocus='#finc-heading';metric('incorporate_confirmed',{owners:facts().owners.length});
  const ok=await persist('Details confirmed. Nothing was filed or charged.');if(ok)loadOrder(true);if(!ok){st.inc.confirmed_fingerprint=prev.confirmed_fingerprint;st.inc.confirmed_at=prev.confirmed_at;render();}});
 host.querySelector('[data-finc-add-owner]')?.addEventListener('click',()=>{read();st.details.owners.push({name:'',percentage:''});st.dirty=true;pendingFocus='#finc-owner_'+(st.details.owners.length-1);render();});
 host.querySelectorAll('[data-finc-remove]').forEach(b=>b.onclick=()=>{read();st.details.owners.splice(+b.dataset.fincRemove,1);st.dirty=true;st.errors={};pendingFocus='#finc-owner_0';render();});
 host.querySelectorAll('[data-finc-recommend]').forEach(b=>b.onclick=()=>{read();RECOMMEND[b.dataset.fincRecommend]?.[1]();st.dirty=true;pendingFocus='#finc-heading';persist('Updated. You can change this any time before you pay.');});
 host.querySelector('[data-finc-retry]')?.addEventListener('click',()=>persist());
 host.querySelector('[data-finc-later]')?.addEventListener('click',async()=>{read();st.dirty=true;const ok=await persist('Saved. Pick up where you left off from your wallet’s Home any time.');if(!ok)return;metric('incorporate_saved_for_later',{step:st.step});window.switchTab?.('dashboard');window.scrollTo?.(0,0);document.getElementById('finc-home-title')?.focus?.();});
 host.querySelectorAll('[data-finc-support],[data-finc-message]').forEach(b=>b.onclick=()=>dispatchEvent(new CustomEvent('fran:service-message',{detail:{service:'entity'}})));
 host.querySelector('[data-finc-brief]')?.addEventListener('click',brief);
 host.querySelector('[data-finc-pay]')?.addEventListener('click',pay);
 host.querySelector('[data-finc-request]')?.addEventListener('click',openRequest);
 host.querySelectorAll('[data-finc-team-retry]').forEach(b=>b.onclick=()=>loadOrder(true));
 host.querySelectorAll('[data-finc-open]').forEach(b=>b.onclick=()=>b.dataset.fincOpen==='record'?window.FranLifecycleUI?.openRecord?.('ein'):window.switchTab?.('dataroom'));
 host.querySelectorAll('#finc-error-summary a').forEach(a=>a.onclick=e=>{e.preventDefault();host.querySelector(a.getAttribute('href'))?.focus();});
 const form=host.querySelector('#finc-form');if(!form)return;form.onsubmit=e=>{e.preventDefault();host.querySelector('[data-finc-next],[data-finc-confirm]')?.click();};
 /* Choices that change what the step shows re-render at once; typing is kept in memory and on this device. */
 form.addEventListener('change',e=>{if(e.target.matches('[name=entity_type],[name=tax_election],[name=agent],[name=mailing_same],[name=mail_interest],[name=ending],[name=jurisdiction],[name=jurisdiction_other]')){if(e.target.name==='jurisdiction'&&form.elements.jurisdiction_other)form.elements.jurisdiction_other.value='';read();if(/^jurisdiction/.test(e.target.name)&&!st.stateDraft&&st.errors)delete st.errors.jurisdiction;st.dirty=true;const id=e.target.id||'';pendingFocus=id?'#'+id:'[name="'+e.target.name+'"]:checked';render();}});
 form.addEventListener('input',e=>{st.dirty=true;read(e.currentTarget);
  /* A corrected field drops its own error (and its line in the summary) without a re-render. */
  const key=(e.target.id||'').replace(/^finc-/,'').replace(/^owner_pct_/,'owner_');if(st.errors[key]){delete st.errors[key];const f=e.target.closest('.finc-field,.finc-owner');f?.classList.remove('has-error');f?.querySelector('.finc-error')?.remove();e.target.removeAttribute('aria-invalid');e.target.removeAttribute('aria-describedby');host.querySelector('#finc-error-summary a[href="#finc-'+key+'"]')?.parentElement.remove();if(!Object.keys(st.errors).length)host.querySelector('#finc-error-summary')?.remove();}if(e.target.dataset.owner!==undefined||['name','name_backup','agent_name','physical_address'].includes(e.target.name)){clearTimeout(typingTimer);typingTimer=setTimeout(()=>{read();refreshLive();},120);}clearTimeout(st.draftTimer);st.draftTimer=setTimeout(()=>{read();if(st.dirty)writeDraft();},400);});}
/* Update the live total, name preview and company card without moving focus. */
function refreshLive(){const t=host.querySelector('.finc-total');if(t){const n=document.createElement('div');n.innerHTML=ownersStep();t.replaceWith(n.querySelector('.finc-total'));}
 const p=host.querySelector('.finc-preview');if(p)p.innerHTML='Registered as <b>'+E(legalName(st.details))+'</b>'+(st.inc.name_backup&&st.path!=='existing'?', or <b>'+E(compose(st.inc.name_backup))+'</b> if it’s taken':'');const brand=host.querySelector('[data-finc-brand]');if(brand)brand.innerHTML=brandNote();
 const card=host.querySelector('.finc-card');if(card){const n=document.createElement('div');n.innerHTML=sidecard();card.replaceWith(n.firstElementChild);}}

function brief(){const f=facts(),tax=C.defaultTax(f.entity_type,f.owners),lines=['FRANWALLET COMPANY SETUP SUMMARY','Not a filing, legal opinion, tax election or order.','Prepared: '+new Date().toISOString().slice(0,10),'Wallet: '+ctx.wallet.name,'',
 'Legal name: '+(f.name||'Not chosen'),'Structure: '+(f.entity_type||'Not sure yet'),'Formation state: '+stateLabel(f.jurisdiction),...(st.inc.name_backup?['Backup name: '+compose(st.inc.name_backup)]:[]),'DBA: '+([st.details.dba,st.inc.dba_backup].filter(Boolean).join(' (backup: ')+(st.inc.dba_backup&&st.details.dba?')':'')||'None'),'',
 'Owners:',...f.owners.filter(o=>String(o.name||'').trim()).map(o=>'  '+o.name+' · '+(o.percentage===''?'share missing':o.percentage+'%')),'',
 'Default tax treatment: '+tax.label,'Requested tax treatment: '+C.ELECTIONS[st.inc.tax_election]+(['s_corp','c_corp'].includes(st.inc.tax_election)?' (NOT SUBMITTED)':''),'Registered agent: '+(st.inc.agent==='own'?st.inc.agent_name:C.AGENTS[st.inc.agent]),'Business address: '+(f.physical_address||'Not added'),'Mailing address: '+(st.inc.mailing_same?'Same as business address':f.mailing_address||'Not added'),...(st.inc.mail_interest?['Mailing address service: requested, to be confirmed']:[]),'',
 'Status: '+(paidOrder()?'Paid. Filing through Northwest Registered Agent.':confirmed()?'Details confirmed by the owner on '+String(st.inc.confirmed_at).slice(0,10)+'. Not filed.':'Draft. Not filed.'),'Costs: '+(paidOrder()?money(paidOrder().amount)+' paid.':'shown before you pay. Nothing was charged.'),'No EIN, SSN or payment details are included.'];
 const url=URL.createObjectURL(new Blob([lines.join('\n')],{type:'text/plain'})),a=document.createElement('a');a.href=url;a.download='company-setup-summary.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);metric('incorporate_summary_downloaded',{});}

/* ---------- Home: the one next step until the company is set up ---------- */
let status=null;
function publishStatus(next){if(JSON.stringify(next)===JSON.stringify(status))return;status=next;window.dispatchEvent(new CustomEvent('fran:formation-status',{detail:status}));}
function homeCard(){const page=document.getElementById('page-dashboard'),hdr=page?.querySelector('.main-hdr');if(!hdr||!ctx||!st)return;
 let card=document.getElementById('finc-home');
 if(st.path==='existing'||(!st.path&&ctx.entity?.stage!=='planning')){card?.remove();return;}
 const f=facts(),i=STEPS.findIndex(x=>x[0]===st.step),ok=confirmed(),started=!!st.path,pct=ok?100:started?Math.round(i/STEPS.length*100):0,P=started?phase():'confirm',after=['queued','submitted','filed','attention','ended','legacy'].includes(P);
 const move=P!=='attention'&&isPaidView()?currentMove():null,upNext=move?' Your next step: '+E(move.label==='EIN'?'your EIN':move.label.charAt(0).toLowerCase()+move.label.slice(1))+'.':'';
 const HOME={pay:['is ready to file','Review the price and pay. After payment FranWallet submits your filing through Northwest Registered Agent.','Review and pay'],unpriced:['isn’t filed yet','Your details are saved. Paid filing isn’t open in your state yet, so file with the state yourself.','View my details'],
  queued:['is paid for, and we’re placing the filing','Nothing for you to do on the filing.'+upNext,'See my next step'],submitted:['is with Northwest','Northwest Registered Agent submits it to the state. We’ll email you when it’s complete.'+upNext,'See my next step'],
  filed:['is filed',upNext.trim()||'Your company steps are done.',upNext?'See my next step':'View company'],attention:['needs a closer look','The FranWallet team has been told and will contact you.','View company'],ended:['order was canceled','Nothing more will be filed from it. Message the FranWallet team to start again.','View company'],legacy:['is with your formation team','Open your request for their updates.','View company']};
 const h=HOME[P]||(ok?HOME.pay:null);
 const title=h&&(after||ok)?E(f.name)+' '+h[0]:started?'Continue setting up '+E(f.name||'your company'):'Your first step: set up your company';
 const sub=h&&(after||ok)?h[1]:started?'Step '+(i+1)+' of '+STEPS.length+' · '+STEPS[i][1]+'. Your answers are saved; pick up right where you left off.':'Name, owners, taxes and addresses, checked for gaps. About 5 minutes. Nothing is filed or charged.';
 /* Home's setup card reads this, so the owner's next step waits on the paid filing instead of skipping past it. */
 /* Unfinished setup is also the owner's next step: a saved name is not a formed company, so Home must not move on to the bank. */
 const unfinished=started&&!after&&ctx.entity?.stage!=='existing',ready=ok&&!!h;
 publishStatus({walletId:ctx.wallet.id,phase:P,unfinished,withTeam:after&&P!=='filed',title:after||(unfinished&&ready)?(f.name||'Your company')+' '+h[0]:unfinished?'Continue setting up '+(f.name||'your company'):'',sub:after||unfinished?sub:'',action:after||(unfinished&&ready)?h[2]:unfinished?'Continue company setup':''});
 if(!card){card=document.createElement('section');card.id='finc-home';card.className='finc-home';card.setAttribute('aria-labelledby','finc-home-title');hdr.after(card);}
 card.innerHTML='<div class="finc-home-copy"><p class="finc-home-eyebrow">'+(after?'Company setup · filing':'Your next step')+'</p><h2 id="finc-home-title">'+title+'</h2><p>'+sub+'</p><div class="finc-home-bar" role="progressbar" aria-label="Company setup progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><i style="width:'+pct+'%"></i></div></div>'
  +'<button type="button" class="finc-home-go" data-finc-home>'+(h&&(after||ok)?h[2]:started?'Continue':'Start company setup')+' <span aria-hidden="true">→</span></button>';
 card.querySelector('[data-finc-home]').onclick=()=>open({path:started?'':'new'});}
window.addEventListener('fran:location',e=>{if(!e.detail||e.detail.wallet?.id!==ctx?.wallet?.id)document.getElementById('finc-home')?.remove();});

/* ---------- mount ---------- */
function mount(el,c){host=el;ctx=c;if(!host)return;const id=c.wallet.id,mem=memory.get(id),fresh=fromRecord(c.entity||{},c.wallet);
 /* Keep this tab's state through lifecycle re-renders unless the saved record is newer (another tab or device). */
 /* The record form and the Company card save without touching the journey's time, so also compare the saved fields themselves. */
 if(mem&&(mem.dirty||(mem.serverAt>=fresh.serverAt&&mem.serverSig===fresh.serverSig)))st=mem;else{st=fresh;const draft=readDraft(id);if(draft&&draft.at>st.serverAt){st.path=draft.path||st.path;st.step=draft.step||st.step;st.inc={...st.inc,...C.normalizeIncorporation(draft.inc)};st.details={...st.details,...draft.details};st.dirty=true;st.message='Restored answers you hadn’t saved yet on this device.';}}
 if(st.path&&st.step!=='company')st.visited=Object.fromEntries(STEPS.slice(0,STEPS.findIndex(s=>s[0]===st.step)).map(s=>[s[0],true]));
 const queued=pendingOpen?.walletId===id?pendingOpen:null;if(queued){pendingOpen=null;choose(queued.path);}
 memory.set(id,st);handleReturn();handleStart();render();if(queued)requestAnimationFrame(focusHeading);}
/* Partner links (for example ?ref=franchise-sidekick&start=company) open company setup once, after sign-in. */
function handleStart(){const q=new URLSearchParams(location.search);if(q.get('start')!=='company')return;q.delete('start');
 try{history.replaceState(null,'',location.pathname+(q.toString()?'?'+q:'')+location.hash)}catch(_){}
 metric('incorporate_partner_link',{});requestAnimationFrame(()=>open({path:st.path?'':'new'}));}
/* Anywhere in the app: open the company setup and move focus to it. */
/* A path chosen before this wallet's setup has mounted waits for that wallet, never another one. */
let pendingOpen=null;
const currentWallet=()=>typeof WALLET_ID!=='undefined'?WALLET_ID:ctx?.wallet?.id;
function choose(path){if(!path||st.path)return;st.path=path;st.step='company';st.dirty=true;if(!st.details.entity_type)st.details.entity_type=path==='new'?'LLC':'Undecided';}
function focusHeading(){const h=document.getElementById('finc-heading');(host?.isConnected?host:h)?.scrollIntoView({block:'start'});h?.focus({preventScroll:true});}
function open({path}={}){if(ctx&&statusOf().state!=='idle')loadOrder(true);window.switchTab?.('entity');window.FranLifecycleUI?.showFormation?.();metric('incorporate_opened',{});
 if(!st||ctx?.wallet?.id!==currentWallet()){pendingOpen={walletId:currentWallet(),path:path||''};return;}
 requestAnimationFrame(()=>{choose(path);render();focusHeading();});}
document.addEventListener('click',e=>{if(!e.target.closest('[data-formation-open]'))return;e.preventDefault();open();});
window.addEventListener('fran:incorporate-open',e=>open(e.detail||{}));
/* The order moves on the server (payment, Northwest): refresh when the owner comes back to the page. */
window.addEventListener('fran:service-changed',e=>{if(e.detail?.service==='entity'&&ctx)loadOrder(true);});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&ctx&&statusOf().state!=='idle')loadOrder(true);});
window.FranFormation={mount,open,status:()=>status,reveal,_reset:()=>memory.clear()};
})();
