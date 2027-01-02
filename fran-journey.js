/* Set up with Fran: the first-run journey for a single location.
   One steering question at a time on the left; the Wallet assembling itself on the right.
   Creation reuses the existing location form and save path (validation, rollback, goal save).
   Uploads, provider invites and partner invites happen inside the conversation through the same
   endpoints as their dedicated screens. Provider authorization still happens on the provider's own
   screen, and the journey picks up again on return. "Saved" comes only from server-backed records;
   everything else is labeled as started, invited, exploring, draft prepared or later. "Help requested"
   appears only once a consented service request is saved. */
(()=>{'use strict'
const $=id=>document.getElementById(id),E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
const wait=ms=>new Promise(r=>setTimeout(r,reduce()?0:ms))
const metric=(n,p)=>{try{window.posthog?.capture(n,p)}catch(_){}}
const memberId=()=>typeof ME!=='undefined'&&ME?.id||''
/* The owner's first answer is kept on this device and on their own account, so it follows them to another device. */
const FA=()=>'fran_first_answer:'+memberId(),faOk=a=>!!a&&a.sales>0&&a.wage>0
function firstAnswer(){try{const a=JSON.parse(localStorage.getItem(FA())||'null');return faOk(a)?a:null}catch(_){return null}}
function keepFirstAnswer(a){try{localStorage.setItem(FA(),JSON.stringify(a))}catch(_){}try{sb.auth.updateUser({data:{fran_first_answer:a}}).catch(()=>{})}catch(_){}}
let faAsked=''
function syncFirstAnswer(){const m=memberId();if(!m||faAsked===m||typeof sb==='undefined')return;faAsked=m;sb.auth.getUser().then(({data})=>{const a=data?.user?.user_metadata?.fran_first_answer;if(faOk(a)&&memberId()===m&&!firstAnswer()){try{localStorage.setItem(FA(),JSON.stringify({sales:+a.sales,wage:+a.wage,at:+a.at||Date.now()}))}catch(_){return}renderHome()}}).catch(()=>{})}
const actions=()=>window.FRAN_SETUP_ACTIONS,journeyApi=()=>window.FRAN_SETUP_JOURNEY
const ICON={
 entity:'<path d="M4 21V5l8-3 8 3v16"/><path d="M9 21v-5h6v5M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01"/>',
 lease:'<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
 banking:'<path d="M3 9 12 4l9 5"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>',
 accounting:'<path d="M4 19V5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2Zm0 0a2 2 0 0 0 2 2h12"/><path d="M8 8h6M8 12h6"/>',
 payroll:'<circle cx="9" cy="8" r="3"/><path d="M3 20c.7-3.4 3-5 6-5s5.3 1.6 6 5"/><path d="M16 4.5a3 3 0 0 1 0 6M18 15c1.8.6 2.8 2.2 3 5"/>',
 van:'<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
 insurance:'<path d="M12 3 5 6v5c0 4.4 2.9 8.3 7 10 4.1-1.7 7-5.6 7-10V6l-7-3Z"/>',
 check:'<path d="m5 12 4 4 10-10"/>',drive:'<path d="M8 4h8l6 10-4 6H6l-4-6 6-10Z"/><path d="m8 4 6 10H2M16 4l-6 10M22 14H10"/>',upload:'<path d="M12 16V4M7 9l5-5 5 5"/><path d="M5 20h14"/>',link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',people:'<circle cx="9" cy="8" r="3"/><path d="M3 20c.7-3.4 3-5 6-5s5.3 1.6 6 5M17 11v6M14 14h6"/>'}
const svg=n=>'<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+(ICON[n]||'')+'</svg>'

/* ---------- the six parts of a Wallet ---------- */
const SLOTS={
 entity:{name:'Company',noun:'company',hub:'company',topic:'company'},
 lease:{name:'Lease',noun:'lease',hub:'files'},
 banking:{name:'Bank',noun:'bank account',hub:'banking',topic:'bank'},
 accounting:{name:'Books',noun:'books',hub:'books',topic:'qbo'},
 payroll:{name:'Payroll',noun:'payroll',hub:'payroll',topic:'payroll'},
 insurance:{name:'Insurance',noun:'insurance',hub:'insurance',topic:'insurance'}}
const UNLOCKS=[
 {name:'Ask your Wallet',needs:['any']},{name:'Monthly numbers',needs:['accounting']},{name:'Cash view',needs:['banking']},
 {name:'Labor planning',needs:['payroll']},{name:'Renewal calendar',needs:['lease','insurance'],any:true},{name:'Data room',needs:['entity','lease']}]
/* The card always shows the six parts in one stable order; the plan only decides which question comes next. */
const CANON=['entity','lease','banking','accounting','payroll','insurance']
const HUBKEY={entity:'company',lease:'lease',banking:'banking',accounting:'books',payroll:'payroll',insurance:'insurance'}
const ORDERS={
 preopening:['entity','banking','lease','insurance','accounting','payroll'],
 mobile:['entity','banking','insurance','accounting','payroll','lease'],
 maintain:['entity','accounting','banking','payroll','insurance','lease'],
 financing:['entity','accounting','banking','lease','insurance','payroll'],
 exit:['entity','lease','accounting','banking','insurance','payroll']}
const WHY={
 preopening:{entity:'Your EIN, bank account, lease and insurance are all opened in the company’s name, so it comes first.',banking:'Opened with your formation papers and EIN; keeps business money separate from day one.',lease:'Usually signed by your company, so it follows the company and bank account.',insurance:'Your landlord and franchisor usually ask for proof before you open.',accounting:'Start clean books before the first sale.',payroll:'Ready before your first hire.'},
 operating:{accounting:'Your monthly numbers, with the reporting period on each one.',banking:'What’s in the bank and what moved, with the date of each balance.',payroll:'Your largest controllable cost.',insurance:'Coverage limits and renewal dates in one place.',lease:'Rent, term and renewal dates.',entity:'Owners, EIN and filings lenders will ask for.'}}

/* ---------- state ----------
   Owner choices (later, started, invited, exploring, drafted, do-it-yourself) are kept on the server as one
   validated `setup` record per location, so they follow the owner to any device. The server copy is
   authoritative; this session's edits that are not yet saved sit on top until the save succeeds. Clocks
   are never compared. "Saved" is never stored: it is always read from records. */
let loc=null,life=null,dialog=null,phase=null,draft={},stepKey=null,busy=false,server=null,persistTimer=null,pending=null,lastPut=0
const key=()=>'fran_journey:'+memberId()+':'+(loc?.wallet?.id||'new')
/* "requested" is never stored: it is read from a consented service request the owner actually saved.
   Opening a service profile is "exploring"; preparing an editable request is "drafted". */
const CHOICES=['later','started','invited','exploring','drafted','diy']
const LEASE_TYPES=[['lease','Signed lease'],['loi_signed','Signed letter of intent (LOI)'],['draft','Draft lease or unsigned LOI'],['other','Something else']]
const LEASE_COUNTS=['lease','loi_signed']
/* Older copies may hold "requested" from before a request was required; read them as exploring. */
const legacy=slots=>Object.fromEntries(Object.entries(slots||{}).map(([k,v])=>[k,v==='requested'?'exploring':v]))
function local(){try{const l=JSON.parse(localStorage.getItem(key())||'{}');if(l.slots)l.slots=legacy(l.slots);return l}catch(_){return {}}}
function fromServer(d){const o={slots:legacy(d.parts),finished:!!d.finished};for(const k of ['order','stage','formed','people','last','lease_doc'])if(d[k]&&(!Array.isArray(d[k])||d[k].length))o[k]=d[k];return o}
function store(){const l=local();if(!server)return {...l,...(pending||{})};return {...l,...fromServer(server.data||{}),...(pending||{})}}
function save(p){pending={...(pending||{}),...p};const next={...store(),ts:Date.now()};try{localStorage.setItem(key(),JSON.stringify(next))}catch(_){}if(loc?.wallet&&owned()){clearTimeout(persistTimer);persistTimer=setTimeout(persist,400)}}
async function api(fn,action,body){const {data:{session}}=await sb.auth.getSession();if(!session)throw Error('Please sign in again.')
 const r=await fetch(SUPABASE_URL+'/functions/v1/'+fn,{method:'POST',headers:{'Content-Type':'application/json',apikey:SUPABASE_ANON_KEY,Authorization:'Bearer '+session.access_token},body:JSON.stringify({action,wallet_id:loc.wallet.id,...body})})
 const d=await r.json().catch(()=>({}));if(!r.ok)throw Object.assign(Error(d.error||'That didn’t go through. Please try again.'),{status:r.status});return d}
async function persist(){const s=store(),w=loc?.wallet;if(!w||!owned()||typeof sb==='undefined')return
 const data={parts:Object.fromEntries(Object.entries(s.slots||{}).filter(([,v])=>CHOICES.includes(v))),order:s.order||[],stage:s.stage||'',formed:s.formed||'',people:s.people||'',last:s.last||'',finished:!!s.finished,...(s.lease_doc?{lease_doc:s.lease_doc}:{})}
 const sent=pending;try{await api('lifecycle','save',{kind:'setup',request_id:'setup',data});if(loc?.wallet?.id!==w.id)return;server={data,updated_at:new Date().toISOString()};lastPut=Date.now();if(pending===sent)pending=null}catch(_){/* Unsaved edits stay on top of the server copy; the next change retries. */}}
/* A business that doesn't lease a space: kept on the server as the lease being the owner's own affair, which the saved record already allows. */
function mark(slot,status){if(slot==='lease'&&status==='none')status='diy';const s=store();save({slots:{...(s.slots||{}),[slot]:status}});renderWallet()}
const owned=()=>!!loc?.wallet&&!loc.wallet.access_role
/* A lease counts when the owner confirmed lease terms, or confirmed on upload that the file is a signed lease or
   signed LOI and that file is still in the location. A lease document already on file also counts (see recorded()),
   unless the owner said on upload that it is a draft or unsigned. */
function leaseSaved(){if((life?.records||[]).some(r=>r.kind==='lease'))return true;const d=store().lease_doc
 return !!(d&&LEASE_COUNTS.includes(d.type)&&(loc?.records||[]).some(r=>r.kind==='document'&&(d.id&&r.id?r.id===d.id:r.data?.name===d.name)))}
/* A consented request the owner saved: a service request for this part, or a consented formation-help review. */
const SERVICE_FOR={entity:['entity','legal'],accounting:['books'],payroll:['payroll'],insurance:['insurance'],banking:['support']}
function requestSaved(slot){if(slot==='entity'&&(life?.records||[]).some(r=>r.kind==='entity'&&r.data?.stage==='formation_help'&&r.data?.consent===true))return true
 return (loc?.records||[]).some(r=>r.kind==='service'&&r.data?.consent===true&&(SERVICE_FOR[slot]||[]).includes(r.data?.service)&&(slot!=='banking'||/\bbank/i.test(r.data?.note||'')))}
/* A part is saved when a record for it exists: a connection, an owner-entered record, or a document on file that is
   that record (a signed lease, a policy, a P&L, a bank statement, formation papers). A lease the owner marked as a
   draft or unsigned LOI on upload never counts. */
const docs=()=>(loc?.records||[]).filter(r=>r.kind==='document'&&r.data)
const draftLease=r=>{const d=store().lease_doc;return !!d&&!LEASE_COUNTS.includes(d.type)&&(d.id&&r.id?r.id===d.id:r.data.name===d.name)}
const EVIDENCE={
 lease:r=>!draftLease(r)&&!/\b(draft|unsigned|template)\b/i.test(r.data.name||'')&&(r.data.category==='Lease'||/^(lease|loi_signed)$/.test(r.data.document_type||'')||/\blease\b|\bLOI\b|letter of intent/i.test(r.data.name||'')),
 insurance:r=>r.data.category==='Insurance'||/^insurance_/.test(r.data.document_type||'')||/insurance|\bcoi\b|declarations page|certificate of liability/i.test(r.data.name||''),
 accounting:r=>/profit|balance_sheet|income_statement|financial_statement/.test(r.data.document_type||'')||/\bp&l\b|profit (and|&) loss|balance sheet|income statement/i.test(r.data.name||''),
 banking:r=>/bank_statement/.test(r.data.document_type||'')||/bank statement|checking statement/i.test(r.data.name||''),
 payroll:r=>/payroll/.test(r.data.document_type||'')||/payroll (register|summary|journal|report)/i.test(r.data.name||''),
 entity:r=>/articles|operating_agreement|ein_letter|formation/.test(r.data.document_type||'')||/articles of (organization|incorporation)|operating agreement|\bEIN\b|\bCP ?575\b|certificate of formation/i.test(r.data.name||'')}
/* A policy the owner typed in is kept as its renewal deadline: what it covers, who insures it and the day it ends. */
const typedPolicy=r=>r.kind==='compliance'&&/^Renew insurance: /.test(r.data?.title||'')
function recorded(slot){const R=loc?.records||[]
 if(slot==='accounting'&&loc?.books?.length)return true
 if(slot==='banking'&&loc?.banks?.length)return true
 if(slot==='payroll'&&R.some(r=>r.kind==='payroll'))return true
 if(slot==='insurance'&&(R.some(r=>r.kind==='insurance')||(life?.records||[]).some(typedPolicy)))return true
 if(slot==='entity'&&(life?.records||[]).some(r=>r.kind==='entity'&&(r.data?.legal_name||r.data?.name||r.data?.ein)))return true
 return docs().some(EVIDENCE[slot]||(()=>false))}
/* Company setup that was started but not yet paid for or filed. */
function companyOpen(){const fs=window.FranFormation?.status?.();return !!(fs&&loc&&fs.walletId===loc.wallet.id&&fs.unfinished)}
function saved(slot){if(slot==='entity'&&store().slots?.entity!=='diy'&&companyOpen())return false;if(slot==='lease'?leaseSaved():!!journeyApi()?.catalog?.().find(x=>x.id===SLOTS[slot].topic)?.saved)return true;return recorded(slot)}
function profile(){return actions()?.profile?.()||null}
function stage(){const s=store();return s.stage||((life?.records||[]).find(r=>r.kind==='entity')?.data?.operating_status==='preopening'?'preopening':profile()?.stage)||'operating'}
/* The company always comes first: every other part (bank, books, payroll) asks for it. */
function order(){const s=store(),o=s.order||(stage()==='preopening'?ORDERS.preopening:ORDERS[profile()?.goal]||ORDERS.maintain);return ['entity',...o.filter(x=>x!=='entity')]}
function status(slot){if(saved(slot))return 'saved';const mine=store().slots?.[slot];if(slot==='lease'&&mine==='diy')return 'none';if(slot==='entity'&&mine==='diy')return 'diy';if(slot==='entity'&&companyOpen())return 'started';if(requestSaved(slot))return 'requested';const v=store().slots?.[slot]||'empty';return v==='requested'?'exploring':v}
const LABEL={saved:'Saved',started:'In progress',invited:'Invited',requested:'Help requested',exploring:'Exploring options',drafted:'Draft prepared',later:'Later',empty:'Not started',diy:'On your list',none:'Not needed'}
function readyCount(){return Object.keys(SLOTS).filter(saved).length}
/* Invited, requested, explored, drafted and do-it-yourself parts already have a path; they wait on the list rather than being asked again. */
const PARKED=['none','later','invited','requested','exploring','drafted','diy']
/* A company with a name but no EIN or owners is still worth one question: its papers fill those in. Asked once. */
function entityThin(){const d=(life?.records||[]).find(r=>r.kind==='entity')?.data||{};return !(d.ein&&(d.owners||[]).length)}
const due=s=>!saved(s)?!PARKED.includes(status(s)):s==='entity'&&entityThin()&&!store().slots?.entity
function nextSlot(from){const o=order(),start=from?o.indexOf(from)+1:0;return o.slice(start).find(due)||null}

/* ---------- shell ---------- */
function shell(){if(dialog)return dialog
dialog=document.createElement('dialog');dialog.id='fran-journey';dialog.className='fj';dialog.setAttribute('aria-label','Set up your Wallet with Fran')
dialog.innerHTML='<div class="fj-top"><span class="fj-brand"><b></b> Set up with Fran</span><span class="fj-phase" data-fj-phase></span><button type="button" class="fj-exit" data-fj-exit>Save & exit</button></div><div class="fj-main"><section class="fj-chat"><div class="fj-log" role="log" aria-live="polite" aria-label="Setup conversation"></div><div class="fj-turn" data-fj-turn></div></section><aside class="fj-wallet" aria-label="Your Wallet, as it comes together"></aside></div>'
dialog.addEventListener('cancel',e=>{if(phase==='create'&&busy)e.preventDefault()})
dialog.addEventListener('close',()=>{if(phase==='create')window.FranEntry?.pause(memberId());showPill();renderHome();metric('journey_closed',{phase,ready:loc?readyCount():0})})
dialog.querySelector('[data-fj-exit]').onclick=()=>{if(phase==='create'&&!loc?.wallet){if(!confirm('Leave setup? Your wallet hasn’t been created yet.'))return}dialog.close()}
document.body.append(dialog);return dialog}
const log=()=>dialog.querySelector('.fj-log'),turn=()=>dialog.querySelector('[data-fj-turn]')
function setPhase(t){dialog.querySelector('[data-fj-phase]').textContent=t}
let said=0
/* Something finished after the first answer: the usual first 30 days with real dates, counted from today. */
function laborAnswer(sales,wage){const usd=n=>'$'+Math.round(n).toLocaleString('en-US'),hrs=p=>Math.round(sales*p/wage).toLocaleString('en-US');return '<p><strong>About '+hrs(.25)+' crew hours a week.</strong> That’s what '+usd(sales)+' in weekly sales pays for at a 25% labor goal and '+usd(wage)+' an hour.</p><div class="fj-days"><div><b>20% goal</b><span>'+hrs(.2)+' hours, '+usd(sales*.2)+' of pay</span></div><div><b>25% goal</b><span>'+hrs(.25)+' hours, '+usd(sales*.25)+' of pay</span></div><div><b>30% goal</b><span>'+hrs(.3)+' hours, '+usd(sales*.3)+' of pay</span></div></div><p class="fj-plan-note">Count this week’s scheduled hours against it. This is hourly pay only, from the two numbers you typed. Payroll taxes and salaried managers are extra, and your brand may set its own goal.</p>'}
/* The published total for the owner's state, from the same table the public setup page shows. Says nothing when the state isn't listed or the file can't be read. */
async function stateFee(code){try{const name=STATE_FULL[code];if(!name)return '';const r=await fetch('/formation-prices.json',{cache:'no-cache'});if(!r.ok)return '';const d=await r.json(),row=d.states?.[name];if(!row&&d.states)return '<p><strong>FranWallet’s paid filing isn’t open in '+E(name)+' yet.</strong> You can file with the state yourself, or have an attorney do it. Your setup guide shows how, and every other step works the same.</p>';if(!row||!/^\$[\d.,]+$/.test(row.llc))return '';return '<p><strong>Forming an LLC in '+E(name)+' is '+E(row.llc)+' in total.</strong> That’s the $297 service, with the first year of registered agent service, plus '+E(name)+'’s filing fee, as of '+E(d.as_of)+'. The registered agent renews at $199 a year, and we ask before charging it. '+(/^\$/.test(row.corporation)?'A corporation is '+E(row.corporation)+'. ':'')+'You see the total again before you pay, and nothing is filed until then.</p>'}catch(_){return ''}}
function plan30(){const day=n=>new Date(Date.now()+n*864e5).toLocaleDateString('en-US',{month:'short',day:'numeric'});return '<p>Here’s your first 30 days, starting today. I’ll track each step with you.</p><div class="fj-days">'+[['Today','Name your Wallet and choose your company type'],['By '+day(7),'Company filed with the state. $297 plus your state’s filing fee, and you see the total before you pay'],['By '+day(14),'EIN from the IRS. Free at irs.gov, and you apply yourself'],['By '+day(21),'Business bank account opened and connected'],['After that','Location, books, insurance and payroll, one at a time']].map(([a,b])=>'<div><b>'+a+'</b><span>'+b+'</span></div>').join('')+'</div><p class="fj-plan-note">A typical order. State approval times vary, so your dates move with your state.</p>'}
async function say(html,{lead=false}={}){const m=document.createElement('div');m.className='fj-msg fran'+(lead?' lead':'');m.innerHTML='<span class="fj-avatar" aria-hidden="true"></span><div class="fj-bubble" id="fj-q-'+(++said)+'"><span class="fj-typing" aria-hidden="true"><i></i><i></i><i></i></span></div>';log().append(m);scroll()
await wait(420);m.querySelector('.fj-bubble').innerHTML=html;scroll();await wait(120)}
function you(text){const m=document.createElement('div');m.className='fj-msg you';m.innerHTML='<div class="fj-bubble">'+E(text)+'</div>';log().append(m);scroll()}
function scroll(){const l=dialog.querySelector('.fj-chat');requestAnimationFrame(()=>l.scrollTo({top:l.scrollHeight,behavior:reduce()?'auto':'smooth'}))}
function clearTurn(){turn().innerHTML=''}
/* The question a turn answers: the latest thing Fran said. Inputs and choice groups are named by it. */
const question=()=>{const q=[...log().querySelectorAll('.fj-msg.fran .fj-bubble[id]')].pop();return q?q.id:''}
/* A turn is one question: choices (cards) and/or an input. Resolves with the picked value. */
function ask({choices=[],input=null,skip=null,note=''}){return new Promise(resolve=>{const t=turn();t.innerHTML='';const q=question(),named=q?' aria-labelledby="'+q+'"':''
 if(input){const f=document.createElement('form');f.className='fj-input';const by=input.label?'':named;f.innerHTML=(input.label?'<label for="fj-in">'+E(input.label)+'</label>':'')+'<div>'+(input.options?'<select id="fj-in" required'+by+'><option value="">'+E(input.placeholder||'Choose')+'</option>'+input.options.map(o=>'<option value="'+E(o[0])+'">'+E(o[1])+'</option>').join('')+'</select>':'<input id="fj-in"'+by+(input.hint?' aria-describedby="fj-in-hint"':'')+' type="'+(input.type||'text')+'" autocomplete="'+(input.type==='email'?'email':'off')+'" '+(input.required===false?'':'required ')+'maxlength="'+(input.max||(input.type==='email'?254:80))+'" placeholder="'+E(input.placeholder||'')+'" value="'+E(input.value||'')+'">')+'<button type="submit">'+E(input.button||'Continue')+' →</button></div>'+(input.hint?'<small id="fj-in-hint">'+E(input.hint)+'</small>':'')
  f.onsubmit=e=>{e.preventDefault();const el=f.querySelector('#fj-in'),v=el.value.trim();if(input.required!==false&&!v){el.focus();return}const shown=input.options?(input.options.find(o=>o[0]===v)||[])[1]:v;if(shown)you(shown);clearTurn();resolve(v)}
  t.append(f);if(input.live)f.querySelector('#fj-in').oninput=e=>input.live(e.target.value)}
 if(choices.length){const g=document.createElement('div');g.className='fj-choices'+(choices.length>3?' grid':'');g.setAttribute('role','group');if(q)g.setAttribute('aria-labelledby',q);else g.setAttribute('aria-label','Choose an answer')
  g.innerHTML=choices.map((c,i)=>'<button type="button" class="fj-choice'+(c.primary?' primary':'')+(c.commit?' commit':'')+'" data-i="'+i+'">'+(c.icon?'<span class="fj-ci">'+svg(c.icon)+'</span>':'')+'<span><strong>'+E(c.label)+'</strong>'+(c.sub?'<small>'+E(c.sub)+'</small>':'')+'</span>'+(c.tag?'<em>'+E(c.tag)+'</em>':'')+'</button>').join('')
  g.querySelectorAll('button').forEach(b=>b.onclick=()=>{const c=choices[b.dataset.i];if(c.echo!==false)you(c.label);clearTurn();resolve(c.value??c.label)});t.append(g)}
 if(note){const n=document.createElement('p');n.className='fj-note';n.innerHTML=note;t.append(n)}
 if(skip){const s=document.createElement('button');s.type='button';s.className='fj-skip';s.textContent=skip.label;s.onclick=()=>{you(skip.label);clearTurn();resolve(skip.value)};t.append(s)}
 requestAnimationFrame(()=>(t.querySelector('#fj-in')||t.querySelector('.fj-choice.primary')||t.querySelector('.fj-choice'))?.focus({preventScroll:true}));scroll()})}

/* ---------- the Wallet card ---------- */
function renderWallet(){if(!dialog)return
const w=dialog.querySelector('.fj-wallet'),name=loc?.wallet?.name||draft.name||'Your wallet',brand=draft.brand||loc?.wallet?.brand||(draft.candidates?.length?'Comparing '+draft.candidates.join(', '):Object.prototype.hasOwnProperty.call(draft||{},'brand')||loc?'Brand not decided yet':''),sub=[brand,loc?.wallet?.state||draft.state].filter(Boolean).join(' · ')
const o=CANON
const n=loc?readyCount():0,count=loc?window.FranGuide?.count?.()||null:null
const einRow=()=>{const on=!!(life?.records||[]).find(r=>r.kind==='entity')?.data?.ein;return '<li class="fj-slot" data-state="'+(loc&&on?'saved':'empty')+'"><span class="fj-slot-icon">'+svg(loc&&on?'check':'entity')+'</span><span class="fj-slot-name">EIN</span><span class="fj-slot-state">'+(loc?on?LABEL.saved:LABEL.empty:'')+'</span></li>'}
const rows=o.map(s=>{const st=loc?status(s):(s==='entity'&&draft.legal?'pending':'empty'),cur=s===stepKey
 return '<li class="fj-slot" data-state="'+st+'"'+(cur?' aria-current="step"':'')+'><span class="fj-slot-icon">'+svg(st==='saved'?'check':s)+'</span><span class="fj-slot-name">'+E(SLOTS[s].name)+'</span><span class="fj-slot-state">'+E(cur&&st==='empty'?'Up next':st==='pending'?'Ready to save':LABEL[st]||'')+'</span></li>'+(s==='entity'&&count?einRow():'')}).join('')
const have=s=>loc&&(s==='any'?Object.keys(SLOTS).some(saved):saved(s))
const unlocks=UNLOCKS.map(u=>{const on=u.any?u.needs.some(have):u.needs.every(have);return '<span class="fj-unlock'+(on?' on':'')+'">'+(on?'✓ ':'')+E(u.name)+'</span>'}).join('')
w.innerHTML='<div class="fj-card'+(draft.name||loc?' named':'')+'"><div class="fj-card-head"><span class="fj-card-mark">FRANWALLET</span><span class="fj-card-count">'+(count&&count.done?count.done+' of '+count.of:n&&!count?n+' of 6':'Just started')+'</span></div><h2>'+E(name)+'</h2><p>'+E(sub||'Private workspace for your franchise business')+'</p><div class="fj-meter" aria-hidden="true"><i style="width:'+Math.round(count?count.done/count.of*100:n/6*100)+'%"></i></div><ol class="fj-slots">'+rows+'</ol></div><div class="fj-unlocks"><small>WHAT YOUR WALLET UNLOCKS</small><div>'+unlocks+'</div></div><p class="fj-trust">Private to this wallet. Connections are read-only. Nothing is sent or shared without your say-so.</p>'}

/* ---------- phase A: create the location in conversation ----------
   Answers given before the Wallet exists are kept on this device for up to 30 days, so an owner can stop and pick up
   later. They hold no legal or identity details and are cleared as soon as the Wallet is created. */
const draftKey=()=>'fran_journey_draft:'+(memberId()||'signed-out')
const DRAFT_DAYS=30
function keepDraft(){try{localStorage.setItem(draftKey(),JSON.stringify({...draft,saved_at:Date.now()}))}catch(_){}}
function priorDraft(){try{const d=JSON.parse(localStorage.getItem(draftKey())||sessionStorage.getItem(draftKey())||'null');if(!d||typeof d!=='object'||Array.isArray(d)||!['name','brand'].some(k=>typeof d[k]==='string')||'name' in d&&(typeof d.name!=='string'||!d.name.trim()))return null;if(d.saved_at&&Date.now()-d.saved_at>DRAFT_DAYS*864e5){dropDraft();return null}delete d.saved_at;return d}catch(_){return null}}
function dropDraft(){try{localStorage.removeItem(draftKey());sessionStorage.removeItem(draftKey())}catch(_){}}
/* The path to opening, in four stages. Everything is visible: the current stage lists its steps, later ones get one line. */
function roadmap(d){const have=d.formed==='yes',place={lease:['Secure your space','lease','Choose the site with your franchisor, sign the lease, then permits and build-out.'],mobile:['Get your setup ready','van','Vehicle, equipment or home office, local licenses, and your service area.']}[d.venue]||['Decide where you’ll operate','lease','Storefront, mobile or home-based. You only need a lease if you need a space.']
 const stages=[have?['Add your company','entity',['Legal name, EIN and owners','Formation papers']]:['Set up your company','entity',['Name and structure','State filing','EIN, the federal tax ID','Ownership in writing']],
  ['Get your money in order','banking','Business bank account, funding if you need it, and your books.'],place,
  ['Get ready to open','insurance','Insurance, your team and payroll, and your franchisor’s training.']]
 return '<ol class="fj-route">'+stages.map(([t,i,what],n)=>'<li'+(n?'':' class="is-now"')+'><span class="fj-route-ic" aria-hidden="true">'+svg(i)+'</span><div><small>'+(n?'Stage '+(n+1):'Stage 1 · You start here')+'</small><strong>'+E(t)+'</strong>'+(Array.isArray(what)?'<ul>'+what.map(x=>'<li>'+E(x)+'</li>').join('')+'</ul>':'<p>'+E(what)+'</p>')+'</div></li>').join('')+'</ol>'}
async function create(){if(busy||dialog?.open&&phase==='create')return;phase='create';shell();log().innerHTML='';clearTurn();draft={};stepKey=null;setPhase('Step 1 of 2 · Create your free wallet');renderWallet();if(!dialog.open)dialog.showModal()
metric('journey_started',{phase:'create'})
let entry;try{entry=await window.FranEntry.claim(memberId());window.FRAN_ENTRY_FLOW=entry;}catch(e){await say(E(e.message));return}
const savedDraft=priorDraft(),prior=savedDraft?.flowId===entry.id?savedDraft:null;
await say('<strong>Welcome to FranWallet.</strong> I’m Fran. Your wallet keeps your company, its records and the people who help you in one private place, from first idea to opening day and beyond.',{lead:true})
await say('<strong>First, we’ll create your free wallet.</strong> It takes about a minute. Then '+(entry.intent==='existing'?'you’ll add your company inside it.':entry.intent?'you’ll set up your company inside it.':'you choose what to do inside it.')+' Creating a wallet does not form a company or notify the person who referred you.')
if(prior){await say('Welcome back. I kept the answers you gave earlier on this device'+(prior.name?' for <strong>'+E(prior.name)+'</strong>':'')+'. '+(entry.phase==='creating'?'Creation may have saved records already; we will recover the same wallet.':'Nothing has been created yet.'))
 const c=await ask({choices:[{label:'Continue where I left off',value:'keep',primary:true},{label:'Start over',value:'reset'}]})
 if(c==='keep'){draft=prior;renderWallet()}else dropDraft()}
const has=k=>Object.prototype.hasOwnProperty.call(draft,k)
draft.flowId=entry.id;if(entry.intent)draft.formed={new:'no',existing:'yes',unsure:'unsure'}[entry.intent];
if(entry.phase==='creating'){const created=typeof WALLETS!=='undefined'&&WALLETS.find(w=>w.id===entry.walletId);if(created&&!draft.name){draft.name=created.name;draft.state=created.state||'';}await say('An interrupted setup is waiting. We will recover the same wallet and preserve anything already saved.');}
if(!has('formed')){const first=typeof WALLETS==='undefined'||!WALLETS.length
 await say(first?'What would you like to do first?':'Where are you starting with your company?')
 const formed=await ask({choices:[{label:'Set up a new company',value:'no',sub:'Plan it first; nothing is filed'},{label:'I already have a company',value:'yes',sub:'Confirm and organize its records'},{label:'I’m not sure yet',value:'unsure',sub:'Check what exists before deciding'},...(first?[{label:'Get my free launch assessment',value:'tool:assessment',sub:'A few questions, then your next steps'},{label:'Plan my labor budget',value:'tool:labor',sub:'Affordable hours for your first week'}]:[])]})
 metric('journey_first_choice',{choice:formed});if(formed.startsWith('tool:')){window.FranEntry.openTool(formed.slice(5));return}
 draft.formed=formed;entry=await window.FranEntry.setIntent(memberId(),entry.id,{no:'new',yes:'existing',unsure:'unsure'}[formed]);keepDraft()
 if(formed!=='yes')await say(plan30())}
/* Brand comes before the name: an owner still talking to a broker can say so first, and nothing about the name depends on it. */
/* Brand defaults to Not decided yet (saved as blank, never a guessed brand). Candidate brands are kept in this
   device's draft only: there is no durable brand catalog yet. */
if(!has('brand')){await say(draft.formed==='yes'?'Which franchise brand is it?':'Have you chosen a franchise brand? Not decided yet is fine. Many owners start here while comparing options.')
 const knows=draft.formed==='yes',none={label:'Not decided yet',sub:'Keep exploring; you can add a brand later',value:'none',primary:!knows},known={label:'I know the brand',sub:'Add it to this wallet',value:'known',primary:knows}
 const b=await ask({choices:[...(knows?[known,none]:[none,known]),{label:'I’m comparing a few',sub:'Pick up to five from the list',value:'compare'}]})
 draft.brand='';draft.candidates=[]
 if(b==='known')draft.brand=(await pickBrands())[0]||''
 if(b==='compare')draft.candidates=await pickBrands(5)
 keepDraft();renderWallet()}
/* The owner's own name, asked once here so no pop-up interrupts the first screen after setup. Saved on their member row. */
const member=(()=>{try{return typeof ME!=='undefined'&&ME?ME:null}catch(_){return null}})()
if(member&&!String(member.name||'').trim()&&!draft.askedName){await say('What should we call you?')
 const who=await ask({input:{label:'Your name',placeholder:'First and last name',button:'Continue',required:false,max:80,hint:'Your wallet greets you by name and signs messages to your team with it.'},skip:{label:'Not now',value:''}})
 draft.askedName=true;keepDraft();const mine=String(who||'').replace(/\s+/g,' ').trim().slice(0,80)
 if(mine.length>=2){try{const {error}=await sb.from('members').update({name:mine,updated_at:new Date().toISOString()}).eq('id',member.id);if(!error){member.name=mine;window.FranProfile?.refresh?.()}}catch(_){}}
 else{try{localStorage.setItem('fran_profile_skip:'+member.id,'1')}catch(_){}}}
if(!has('name')){await say('What should we call your wallet?')
 const name=await ask({input:{label:'Wallet name',placeholder:'Smith Enterprises',button:'Continue',hint:'Just a label for your private workspace, so use anything you’ll recognize. It isn’t your company’s legal name, a DBA or a location. You can change it anytime.',live:v=>{draft.name=v;renderWallet()}},skip:{label:'Name it later',value:'My wallet'}});draft.name=name;keepDraft();renderWallet()}
if(!has('stage')&&draft.formed==='no'){draft.stage='preopening';keepDraft()}
if(!has('stage')){await say('Where is the business today?')
 draft.stage=await ask({choices:[{label:'Getting ready to open',sub:'Signing, building out or hiring',value:'preopening',icon:'lease'},{label:'Open and operating',sub:'Already serving customers',value:'operating',icon:'accounting'}]});keepDraft();renderWallet()}
/* A store that is already open gets a real answer from two numbers the owner knows, before any account is connected. */
if(draft.stage==='operating'&&!draft.laborAsked){draft.laborAsked=true;keepDraft();const num=v=>{const n=Number(String(v||'').replace(/[^0-9.]/g,''));return Number.isFinite(n)&&n>0?n:0}
 await say('Two quick numbers and I’ll give you one back. About how much does the store sell in a typical week?')
 const sales=num(await ask({input:{label:'Weekly sales, in dollars',placeholder:'For example, 12000',button:'Continue',required:false,max:12},skip:{label:'Skip this',value:''}}))
 if(sales){await say('What’s the average hourly pay for your crew?')
  const wage=num(await ask({input:{label:'Average hourly pay, in dollars',placeholder:'For example, 16',button:'Show my number',required:false,max:8},skip:{label:'Skip this',value:''}}))
  if(wage){draft.weeklySales=sales;draft.avgWage=wage;keepDraft();keepFirstAnswer({sales,wage,at:Date.now()});await say(laborAnswer(sales,wage))}}}
if(!has('venue')&&draft.stage==='preopening'){await say('Where will you run the business?')
 draft.venue=await ask({choices:[{label:'A storefront or leased space',value:'lease',icon:'lease'},{label:'Mobile or from home',sub:'No lease needed to start',value:'mobile',icon:'van'},{label:'Not decided yet',sub:'It often depends on the brand',value:''}]});keepDraft()}
if(!has('state')){await say(draft.stage==='preopening'?'Which state will it operate in?':'Which state does it operate in?')
 draft.state=await pickState();keepDraft();renderWallet()
 if(draft.state&&draft.formed!=='yes'){const fee=await stateFee(draft.state);if(fee)await say(fee)}}
if(draft.formed==='yes'&&!has('legal')){await say('What’s the legal name?');draft.legal=await ask({input:{placeholder:'For example, Eastlake Cookies LLC',required:false,button:'Save name'},skip:{label:'I’ll add it later',value:''}});keepDraft()}
draft.entityType='';renderWallet()
if(!has('goal')&&draft.stage==='preopening'&&draft.formed!=='yes'){draft.goal='maintain';keepDraft()}
if(!has('goal')){await say('Last question. What’s the next big milestone for the business? I’ll put the right things first.')
 draft.goal=await ask({choices:draft.stage==='preopening'?[{label:'Opening day',sub:'Get every piece in place to open',value:'maintain',primary:true},{label:'Financing the build-out',sub:'Organized for lenders from the start',value:'financing'}]:[{label:'Clearer monthly numbers',sub:'Know cash, profit and labor',value:'maintain',primary:true},{label:'Financing or refinancing',sub:'Records organized for lender review',value:'financing'},{label:'Selling someday',sub:'Records organized for a buyer’s review',value:'exit'}]});keepDraft();renderWallet()}
const pre=draft.stage==='preopening',plan=pre?(draft.venue==='mobile'?ORDERS.mobile:ORDERS.preopening):ORDERS[draft.goal]||ORDERS.maintain
if(pre)await say('<strong>Here’s your path to opening day.</strong> Four stages, and you’re at the first one.'+roadmap(draft)+'<small class="fj-why">Some of this overlaps, and your franchisor’s own opening checklist comes first. Haven’t signed your franchise agreement yet? Ask your franchisor and attorney whether your company should exist before you sign.</small>')
else await say('Here’s your plan. Most owners do it in this order:<ol class="fj-plan">'+plan.map(x=>'<li><strong>'+E(SLOTS[x].name)+'</strong><span>'+E(WHY.operating[x])+'</span></li>').join('')+'</ol>You can add what you have, invite a helper or leave a step for later.')
const go=await ask({choices:[{label:'Create my wallet',sub:draft.name,value:'go',primary:true,commit:true,echo:false}],note:draft.formed==='yes'?'Free to start. Nothing connects, uploads or sends without your OK.':'Free. Next, set up your company in about 5 minutes. Nothing is filed or charged yet.'})
if(go!=='go')return
await createWallet(plan)}
/* Brand search: type a few letters, close is fine, or browse by type. Anything not listed can be added as typed. */
function pickBrands(max=1){return new Promise(resolve=>{const B=window.FranBrands,many=max>1,t=turn(),picked=[];let type=''
 t.innerHTML='<div class="fj-brands"><label for="fj-in">'+(many?'Search for the brands you’re comparing':'Search for your brand')+'</label><ul class="fj-picked" aria-label="Brands you picked"></ul><input id="fj-in" type="search" autocomplete="off" spellcheck="false" maxlength="80" placeholder="Start typing a brand" aria-describedby="fj-in-hint"><small id="fj-in-hint">A few letters are enough, and close spelling is fine.'+(many?' Pick up to '+max+'.':'')+'</small><div class="fj-types" role="group" aria-label="Browse by type"></div><div class="fj-results" role="group" aria-label="Matching brands"></div><p class="fj-brands-status" role="status"></p>'+(many?'<button type="button" class="fj-go" data-done disabled>Continue</button>':'')+'<button type="button" class="fj-skip" data-none>Not decided yet</button></div>'
 const q=s=>t.querySelector(s),input=q('#fj-in'),status=q('.fj-brands-status'),clean=v=>String(v||'').replace(/\s+/g,' ').trim().slice(0,80)
 const finish=v=>{you(v.length?v.join(', '):'Not decided yet');clearTurn();resolve(v)}
 const add=(name,custom)=>{const known=B?.exact(name);name=known?known.name:clean(name);if(!name)return;metric('journey_brand_picked',{listed:!!known,comparing:many});if(!many)return finish([name])
  if(!picked.some(x=>x.toLowerCase()===name.toLowerCase())&&picked.length<max)picked.push(name);input.value='';type='';draw();status.textContent=name+' added.'+(picked.length>=max?' That’s '+max+', the most you can compare here.':'');(input.disabled?q('[data-done]'):input).focus()}
 const button=(label,tag,run,cls='')=>{const b=document.createElement('button');b.type='button';b.className='fj-brand-hit'+cls;b.innerHTML='<strong>'+E(label)+'</strong>'+(tag?'<small>'+E(tag)+'</small>':'');b.onclick=run;return b}
 function draw(){const text=clean(input.value),full=many&&picked.length>=max,hits=full?[]:text?B?.search(text)||[]:type?B.ofType(type):[];input.disabled=full
  if(many){const ul=q('.fj-picked');ul.replaceChildren(...picked.map(n=>{const li=document.createElement('li'),b=document.createElement('button');b.type='button';b.innerHTML=E(n)+' <span aria-hidden="true">×</span>';b.setAttribute('aria-label','Remove '+n);b.onclick=()=>{picked.splice(picked.indexOf(n),1);status.textContent=n+' removed.';draw();input.focus()};li.append(b);return li}));q('[data-done]').disabled=!picked.length}
  const types=q('.fj-types');types.hidden=!!text||full||!B;if(B)types.replaceChildren(...Object.entries(B.TYPES).map(([k,l])=>{const b=document.createElement('button');b.type='button';b.textContent=l;b.setAttribute('aria-pressed',String(k===type));b.onclick=()=>{type=type===k?'':k;draw();q('.fj-types [aria-pressed=true]')?.focus()};return b}))
  const list=hits.filter(b=>!picked.includes(b.name)).map(b=>button(b.name,B.TYPES[b.type],()=>add(b.name)))
  if(text&&!full&&!B?.exact(text))list.push(button('Add “'+text+'”',hits.length?'Not the one you mean? Use what you typed':'We don’t have this one yet. Add it as you typed it',()=>add(text),' is-add'))
  q('.fj-results').replaceChildren(...list);q('.fj-results').classList.toggle('is-browse',!text&&!!type)
  if(text)status.textContent=hits.length?hits.length+(hits.length===1?' match':' matches'):'No match in our list.'}
 input.oninput=draw;input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(clean(input.value))q('.fj-results button')?.focus()}else if(e.key==='ArrowDown'){e.preventDefault();q('.fj-results button')?.focus()}}
 q('[data-none]').onclick=()=>finish([]);if(many)q('[data-done]').onclick=()=>finish([...picked]);draw();requestAnimationFrame(()=>input.focus({preventScroll:true}));scroll()})}
/* State: type a few letters, then tap the match. Tapping answers at once, so there is no menu and no second button. */
const STATE_FULL={AL:'Alabama',AK:'Alaska',AZ:'Arizona',AR:'Arkansas',CA:'California',CO:'Colorado',CT:'Connecticut',DE:'Delaware',DC:'District of Columbia',FL:'Florida',GA:'Georgia',HI:'Hawaii',ID:'Idaho',IL:'Illinois',IN:'Indiana',IA:'Iowa',KS:'Kansas',KY:'Kentucky',LA:'Louisiana',ME:'Maine',MD:'Maryland',MA:'Massachusetts',MI:'Michigan',MN:'Minnesota',MS:'Mississippi',MO:'Missouri',MT:'Montana',NE:'Nebraska',NV:'Nevada',NH:'New Hampshire',NJ:'New Jersey',NM:'New Mexico',NY:'New York',NC:'North Carolina',ND:'North Dakota',OH:'Ohio',OK:'Oklahoma',OR:'Oregon',PA:'Pennsylvania',RI:'Rhode Island',SC:'South Carolina',SD:'South Dakota',TN:'Tennessee',TX:'Texas',UT:'Utah',VT:'Vermont',VA:'Virginia',WA:'Washington',WV:'West Virginia',WI:'Wisconsin',WY:'Wyoming',PR:'Puerto Rico'}
function matchStates(word){const q=String(word||'').trim().toLowerCase().replace(/\s+/g,' '),all=STATES().map(([c])=>[c,STATE_FULL[c]||c]);if(!q)return []
 const exact=all.filter(([c,n])=>c.toLowerCase()===q||n.toLowerCase()===q);if(exact.length)return exact
 return all.filter(([c,n])=>n.toLowerCase().startsWith(q)||n.toLowerCase().split(' ').some(w=>w.startsWith(q))).slice(0,8)}
function pickState(){return new Promise(resolve=>{const t=turn();
 t.innerHTML='<form class="fj-states" novalidate><label for="fj-in">Type your state</label><input id="fj-in" type="text" autocomplete="address-level1" spellcheck="false" maxlength="40" placeholder="For example, Utah" aria-describedby="fj-in-hint"><small id="fj-in-hint">A few letters are enough.</small><div class="fj-state-list" role="group" aria-label="Matching states"></div><p class="fj-brands-status" role="status"></p><button type="button" class="fj-skip" data-none>Operating state not decided yet</button></form>'
 const form=t.querySelector('form'),input=t.querySelector('#fj-in'),list=t.querySelector('.fj-state-list'),status=t.querySelector('[role=status]')
 const finish=(code,name)=>{if(name)you(name);clearTurn();resolve(code)}
 const paint=()=>{const hits=matchStates(input.value);list.innerHTML=hits.map(([c,n])=>'<button type="button" class="fj-state" data-code="'+E(c)+'">'+E(n)+'</button>').join('');status.textContent=input.value.trim()&&!hits.length?'No state matches that. Check the spelling.':'';list.querySelectorAll('button').forEach(b=>b.onclick=()=>finish(b.dataset.code,b.textContent))}
 input.oninput=paint;form.onsubmit=e=>{e.preventDefault();const hits=matchStates(input.value);if(hits.length===1)finish(hits[0][0],hits[0][1]);else{if(!input.value.trim())status.textContent='Type your state, or choose “not decided yet” below.';input.focus()}}
 t.querySelector('[data-none]').onclick=()=>finish('','Not decided yet');input.focus({preventScroll:true})})}
function STATES(){const codes=typeof STATE_CODES!=='undefined'?STATE_CODES:[];return codes.map(c=>[c,c])}
const entryFlowId=()=>window.FRAN_ENTRY_FLOW?.id||draft.flowId||'';
async function createWallet(plan){if(busy)return;busy=true;setPhase('Creating your Wallet');const t=turn();t.innerHTML='<ul class="fj-building" aria-live="polite"><li data-b="1">Creating your wallet, '+E(draft.name)+'</li><li data-b="2">Saving the company profile</li><li data-b="3">Building your plan</li></ul>'
const form=$('wallet-form');dialog.querySelector('[data-fj-exit]').disabled=true;try{window.FRAN_JOURNEY_ORIGINAL_OPEN?.('create');$('wallet-modal').classList.add('hidden')
 form.elements.wallet_name.value=draft.name;form.elements.state.value=draft.state;form.elements.operating_status.value=draft.stage;if(form.elements.brand)form.elements.brand.value=draft.brand||''
 form.elements.entity_intent.value={no:'new',yes:'existing',unsure:'unsure'}[draft.formed];form.elements.creation_flow_id.value=entryFlowId();window.FRAN_ENTRY_PLAN=plan;
 if(form.elements.legal_name)form.elements.legal_name.value=draft.legal||'';if(form.elements.entity_type&&draft.entityType)form.elements.entity_type.value=draft.entityType
 const radio=form.querySelector('[name=onboarding_goal][value="'+draft.goal+'"]');if(radio)radio.checked=true
 window.FRAN_ENTRY_CREATED=null;WMODE='create';WSTEP=3
 t.querySelector('[data-b="1"]').classList.add('on');pendingPlan={plan,stage:draft.stage,formed:draft.formed,venue:draft.venue||''}
 await submitWalletModal()
 $('wallet-modal').classList.add('hidden')
 if(!window.FRAN_ENTRY_CREATED?.wallet||window.FRAN_ENTRY_CREATED.wallet.id!==window.FranEntry.get(memberId())?.walletId||!WALLETS.some(w=>w.id===window.FRAN_ENTRY_CREATED.wallet.id)){throw new Error($('wallet-modal-error')?.textContent||'We couldn’t create the wallet.')}
 dropDraft();t.querySelectorAll('li').forEach(li=>li.classList.add('on','done'))
}catch(e){busy=false;dialog.querySelector('[data-fj-exit]').disabled=false;pendingPlan=null;t.innerHTML='';await say('That didn’t save: '+E(e.message||'please try again')+' Your answers are still here.');const r=await ask({choices:[{label:'Try again',value:'retry',primary:true}]});if(r==='retry')return createWallet(plan);return}
busy=false;dialog.querySelector('[data-fj-exit]').disabled=false}
let pendingPlan=null

/* ---------- phase B: the six parts, one at a time ---------- */
async function afterCreate(){const p=pendingPlan;pendingPlan=null;if(!p)return
const recovered=window.FRAN_ENTRY_CREATED?.setup;if(recovered){server={data:recovered};pending=null;try{localStorage.setItem(key(),JSON.stringify(fromServer(recovered)))}catch(_){}}
phase='slots';document.querySelectorAll('#view-wallet .main>.notice.ok').forEach(n=>n.remove());renderWallet();setPhase(p.stage==='preopening'&&p.formed!=='yes'?'Step 2 of 2 · Set up your company':'Step 2 of 2 · Fill your Wallet')
await say('<strong>'+E(loc.wallet.name)+' is live.</strong> '+(saved('entity')?'Your company name is already in. ':'')+'Let’s fill it in, one piece at a time. You can do most of it right here.')
if(p.venue==='mobile'&&!saved('lease'))mark('lease','none')
metric('journey_wallet_created',{stage:p.stage})
if(!window.FranGuide)return runSlots()
/* Signup ends here. A new company starts now or waits on Home; an open store drops in what it has. Every other part is a step in the setup guide. */
if(p.stage==='preopening'){stepKey='entity';renderWallet();let r;do{r=await slot('entity')}while(r==='back');if(r==='left')return}
else{await gather();await vendors()}
stepKey=null;renderWallet();await handoff()}
async function handoff(){save({finished:true});metric('journey_handed_to_guide',{ready:readyCount()})
await say('<strong>Your setup guide is ready.</strong> It’s on Home, in order. Each step says what to have ready, how to do it, how long it takes and what it costs. Do one at a time and stop whenever you like.')
await ask({choices:[{label:'Open my setup guide',value:'home',primary:true,echo:false}]})
dialog.close();window.switchTab?.('home')}
async function resume(trigger='button'){if(!owned())return false
if(pendingPlan||(dialog?.open&&phase))return true
shell();phase='slots';$('fran-connectors')?.close();if(!dialog.open){log().innerHTML='';clearTurn();dialog.showModal()}
setPhase('Fill your Wallet · '+readyCount()+' of 6 saved');renderWallet();metric('journey_resumed',{trigger,ready:readyCount()})
const last=store().last
if(await returned())return true
if(last&&saved(last))await say('<strong>✓ '+E(SLOTS[last].name)+' is saved.</strong> '+(readyCount()<6?'Nice. On to the next one.':'That was the last one.'))
else if(last&&(trigger==='return'||store().slots?.[last]==='started'))await say(trigger==='return'?'Welcome back. '+E(SLOTS[last].name)+' isn’t showing as saved yet. If you finished on the provider’s screen it can take a moment; otherwise we can try another way.':'Welcome back. '+E(SLOTS[last].name)+' isn’t showing as saved yet. Want to finish it, or move on?')
else{await say('Welcome back to <strong>'+E(loc.wallet.name)+'</strong>'+(loc.wallet.brand?' ('+E(loc.wallet.brand)+(loc.wallet.state?' · '+E(loc.wallet.state):'')+')':'')+'. '+(readyCount()?readyCount()+' of 6 parts are saved.':'Nothing is saved yet.')+' Where do you want to start?')
 const open=order().filter(x=>!saved(x)&&status(x)!=='none'),first=nextSlot()||open[0]
 if(open.length>1){const pick=await ask({choices:open.map(x=>({label:SLOTS[x].name,sub:x===first?'Recommended: '+WHY[stage()==='preopening'?'preopening':'operating'][x]:LABEL[status(x)],value:x,primary:x===first,icon:x})),skip:{label:'Not now',value:''}});if(!pick){dialog.close();return true}await runSlots(pick);return true}}
await runSlots(last&&(trigger==='return'||store().slots?.[last]==='started')&&!saved(last)?last:null);return true}
/* One job from the setup guide, in this same window: add the papers and check what was read, invite the person who has them, or connect QuickBooks.
   It ends back on the step it came from. */
const GUIDE_FILE={entity:['Other','Upload your articles, operating agreement or EIN letter','entity'],lease:['Lease','Upload your signed lease','lease',{types:LEASE_TYPES}],insurance:['Legal & insurance','Upload your policy or declarations page'],accounting:['Financial statements','Upload a recent P&L'],banking:['Financial statements','Upload a recent bank statement']}
const GUIDE_WHO={entity:['entity','attorney'],accounting:['accounting','accountant or bookkeeper'],payroll:['payroll','payroll provider'],insurance:['insurance','insurance agent']}
async function runOne(s,what){const who=s==='partner',all=s==='all';if(!owned()||!who&&!all&&!SLOTS[s]||dialog?.open)return false
shell();phase='slots';stepKey=who||all?null:s;log().innerHTML='';clearTurn();dialog.showModal();try{history.pushState({fg:{entity:'company',banking:'bank',accounting:'books',all:'steps'}[s]||s},'')}catch(_){};setPhase((who?'Your people':all?'Your files':SLOTS[s].name)+' · '+loc.wallet.name);renderWallet();metric('guide_run',{slot:s,what})
const r=who?await people(true):all?await gather():s==='payroll'&&what==='file'?await payrollFlow(s):what==='type'?await policyFlow():what==='file'?await uploadFlow(s,...GUIDE_FILE[s]):what==='invite'?await inviteFlow(s,...GUIDE_WHO[s]):await connectFlow(s,'qbo')
if(r==='left')return true
if(r!=='back'&&dialog.open)await ask({choices:[{label:'Back to my setup guide',value:'go',primary:true,echo:false}]})
stepKey=null;if(dialog.open)dialog.close();return true}
async function runSlots(retry){if(stage()==='operating'&&!store().gathered&&!retry){await gather();await vendors()}
let s=retry||nextSlot()
while(s){stepKey=s;save({current:s});renderWallet();let r;do{r=await slot(s)}while(r==='back');if(r==='left')return;s=nextSlot(s)||nextSlot()}
stepKey=null;renderWallet();if(!store().plan_asked)await planStep();await people();await finish()}
/* Opening a page, a provider's screen or a request isn't progress. A part changes when something is saved, sent or invited. */
function leave(slot,fn){save({last:slot});window.FRAN_HUB?.quiet?.(SLOTS[slot].hub,8000);metric('journey_handoff',{slot});dialog.close();setTimeout(fn,60);return 'left'}
const help=service=>()=>dispatchEvent(new CustomEvent('fran:service-profile',{detail:{service}}))
const formationGuide=()=>dispatchEvent(new CustomEvent('fran:rehearsal-open'))
const incorporate=path=>()=>dispatchEvent(new CustomEvent('fran:incorporate-open',{detail:{path}}))
async function laterOrNext(s,reason){mark(s,'later');renderWallet();await say('No problem. I’ll keep '+E(SLOTS[s].noun)+' on your list'+(reason?' '+reason:'')+'.');return 'next'}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))

/* Upload inside the conversation: same signed-upload endpoints as Data rooms, explicit consent first. */
function filePicker(label,{multiple=false,types=null,accept='.pdf,.png,.jpg,.jpeg,.heic,.csv,.xlsx,.xls,.txt,.doc,.docx,.pptx,.dwg',note='',consent:agree='',go:goText='Upload',back='Choose another way',drive=true}={}){return new Promise(resolve=>{const t=turn(),name=loc.wallet.name
 t.innerHTML='<form class="fj-drop"><label class="fj-dropzone"><input type="file"'+(multiple?' multiple':'')+' accept="'+accept+'"><span class="fj-ci">'+svg('upload')+'</span><strong>'+E(label)+'</strong><small>'+(note?E(note):multiple?'Drop them all here or choose files · PDFs, spreadsheets, photos, plans · up to 25 MB each':'Drop it here or choose a file · PDF, photo, spreadsheet or text · up to 25 MB')+'</small><em data-file></em></label>'+(types?'<fieldset class="fj-doctype"><legend>What is this document?</legend>'+types.map(([v,l])=>'<label><input type="radio" name="fj-doctype" value="'+E(v)+'"> '+E(l)+'</label>').join('')+'</fieldset>':'')+'<label class="fj-consent"><input type="checkbox"> '+(agree?E(agree):'Store it privately with '+E(name)+' and let Fran read it. Nothing is shared.')+'</label><div class="fj-drop-actions"><button type="submit" class="fj-go">'+E(goText)+'</button><button type="button" class="fj-skip" data-back>'+E(back)+'</button></div><p class="fj-err" role="alert"></p></form>'
 const f=t.querySelector('form'),input=f.querySelector('input[type=file]'),consent=f.querySelector('.fj-consent input'),go=f.querySelector('.fj-go'),zone=f.querySelector('.fj-dropzone'),err=f.querySelector('.fj-err')
 let file=null,picked=[];const kind=()=>f.querySelector('[name=fj-doctype]:checked')?.value||'',missing=()=>!file?'Choose a file first.':types&&!kind()?'Pick what kind of document this is.':!consent.checked?'Tick the box so Fran can save a private copy.':'',sync=()=>{if(!missing())err.textContent=''}
 f.querySelectorAll('[name=fj-doctype]').forEach(r=>r.onchange=sync)
 const take=list=>{err.textContent='';const all=[...(list||[])];if(!all.length)return;const big=all.filter(x=>x.size>25*1024*1024),ok=all.filter(x=>x.size<=25*1024*1024);if(big.length)err.textContent=big.map(x=>x.name).join(', ')+(big.length===1?' is':' are')+' over 25 MB and will be skipped.';if(!ok.length){if(!multiple||!picked.length)file=null;sync();return}/* A second choice adds to the first, so files from two folders go in together. */picked=multiple?[...picked,...ok.filter(x=>!picked.some(y=>y.name===x.name&&y.size===x.size))]:[];file=multiple?picked:ok[0];f.querySelector('[data-file]').textContent=multiple?picked.length+' file'+(picked.length===1?'':'s')+': '+picked.map(x=>x.name).join(', ')+'. Choose again to add more.':ok[0].name;zone.classList.add('has-file');sync()}
 input.onchange=()=>take(input.files);consent.onchange=sync
 zone.ondragover=e=>{e.preventDefault();zone.classList.add('over')};zone.ondragleave=()=>zone.classList.remove('over');zone.ondrop=e=>{e.preventDefault();zone.classList.remove('over');take(multiple?e.dataTransfer.files:[e.dataTransfer.files[0]])}
 f.onsubmit=e=>{e.preventDefault();const why=missing();if(why){err.textContent=why;(!file?input:types&&!kind()?f.querySelector('[name=fj-doctype]'):consent).focus();return}{if(types)file.fjType=kind();clearTurn();resolve(file)}}
 f.querySelector('[data-back]').onclick=()=>{clearTurn();resolve(null)}
 if(drive&&driveOn()){const b=document.createElement('button');b.type='button';b.className='fj-drive';b.innerHTML=svg('upload')+'<span>Choose from Google Drive</span>';zone.after(b);b.onclick=async()=>{if(types&&!kind()){err.textContent='Choose what kind of document this is first.';f.querySelector('[name=fj-doctype]')?.focus();return}if(!consent.checked){err.textContent='Check the box below first so Fran can save private copies.';consent.focus();return}const picked=kind();clearTurn();const got=await fromDrive();if(!got){resolve(await filePicker(label,{multiple}));return}if(!multiple&&got.length>1)await say('I’ll use '+E(got[0].name)+' for this step.');if(types&&got[0])got[0].fjType=picked;resolve(multiple?got:got[0])}}
 requestAnimationFrame(()=>input.focus({preventScroll:true}));scroll()})}
/* Google's picker opens on the page, under this dialog; step out of the dialog while it's open, then come back. */
let driving=false
const driveOn=()=>!!window.FRAN_DRIVE?.enabled?.(life?.drive)
async function fromDrive(){driving=true;try{window.FRAN_DRIVE.preload().catch(()=>{})}catch(_){}dialog.close();let r=null,err=null
 try{r=await window.FRAN_DRIVE.pick(life.drive,{onStatus:t=>{if(!dialog.open)dialog.showModal();progress(t)}})}catch(e){err=e}
 if(!dialog.open)dialog.showModal();driving=false;clearTurn()
 if(err){await say('Google Drive didn’t finish: '+E(err.message)+' You can try again, or download the files and drop them here.');return null}
 if(!r){await say('No files chosen from Drive.');return null}
 if(r.folderEmpty&&!r.files.length){await say('I couldn’t see inside that folder. In the picker, open the folder and select the files themselves.');return null}
 if(r.skipped.length)await say('I couldn’t copy '+r.skipped.length+' file'+(r.skipped.length===1?'':'s')+': '+r.skipped.map(x=>E(x.name)+' ('+E(x.reason)+')').join(', ')+'.')
 metric('journey_drive_picked',{files:r.files.length,skipped:r.skipped.length});return r.files.length?r.files:null}
function progress(text){turn().innerHTML='<p class="fj-progress" role="status"><span class="fj-spin" aria-hidden="true"></span>'+E(text)+'</p>';scroll()}
/* Payroll: read the totals out of a spreadsheet on this device, or type them. Names and pay details never leave the device. */
async function payrollFlow(s,given=null){
 if(!given)await say('<span class="fj-step">'+svg('payroll')+'Payroll</span>Add your latest payroll report, from ADP, Paychex, Gusto or any other service.<small class="fj-why">A CSV or Excel file works best. Only the dates and totals are saved. Names and pay details stay on this device.</small>')
 let runs=[];const file=given||await filePicker('Choose your payroll report',{accept:'.csv,.xlsx',note:'Drop it here or choose a file · CSV or Excel',consent:'Save the pay dates and totals with '+loc.wallet.name+'. Nothing is shared.',go:'Read the totals',back:'No file? Type the totals',drive:false})
 if(file){if(!given)you(file.name);progress('Reading the totals…');try{runs=window.FranCore.payRuns(window.FranCore.parseCSV(await window.FranImport.read(file)))}catch(e){clearTurn();await say(E(e.message))}clearTurn()
  if(!runs.length)await say('I couldn’t find the pay date, wages and employer taxes in that file. They’re on the summary page of the report. Type them here and we’re done.')}
 if(runs.length>1){await say('I found <strong>'+runs.length+' pay runs</strong>. Check them against your report.<div class="fj-days">'+runs.slice(0,8).map(r=>'<div><b>'+E(r.date)+'</b><span>'+money(r.gross)+' wages, '+money(r.taxes)+' employer taxes'+(r.benefits?', '+money(r.benefits)+' benefits':'')+'</span></div>').join('')+'</div>'+(runs.length>8?'<p>And '+(runs.length-8)+' more.</p>':''))
  const c=await ask({choices:[{label:'They’re right. Save them',value:'save',primary:true},{label:'Type one pay run instead',value:'type'}],skip:{label:'Don’t save these',value:'no'}});if(c==='no')return 'back';if(c==='save')return savePay(s,runs)}
 else if(runs.length)await say('Here’s what I found. Check it against your report and fix anything that’s off.')
 const named=(/adp|paychex|gusto|square|toast|quickbooks|rippling/i.exec(file?.name||'')||[''])[0],label={adp:'ADP',quickbooks:'QuickBooks'}[named.toLowerCase()]||named.charAt(0).toUpperCase()+named.slice(1).toLowerCase()
 const one=await payForm({...(runs.length===1?runs[0]:{}),provider:runs[0]?.provider||label});return one?savePay(s,[one]):'back'}
function payForm(v){return new Promise(resolve=>{const t=turn(),f=(n,l,type,hint,val)=>'<label>'+l+'<input name="'+n+'" '+(type==='money'?'type="text" inputmode="decimal"':'type="'+type+'"')+' value="'+E(val??'')+'" autocomplete="off" maxlength="40"'+(hint?' placeholder="'+E(hint)+'"':'')+'></label>'
 t.innerHTML='<form class="fj-pay" novalidate>'+f('provider','Payroll service','text','For example, ADP',v.provider)+f('date','Pay date','date','',v.date)+f('gross','Gross wages','money','$ before anything is taken out',v.gross)+f('taxes','Employer taxes','money','$ the company’s share',v.taxes)+f('benefits','Employer benefits, if any','money','$0',v.benefits||'')+'<p class="fj-err" role="alert"></p><div class="fj-drop-actions"><button type="submit" class="fj-go">Save this pay run</button><button type="button" class="fj-skip" data-back>Not now</button></div></form>'
 const form=t.querySelector('form'),err=t.querySelector('.fj-err'),num=x=>{const c=String(x||'').replace(/[$,\s]/g,'');return c===''?null:Number(c)}
 form.onsubmit=e=>{e.preventDefault();const d=Object.fromEntries(new FormData(form)),g=num(d.gross),x=num(d.taxes),b=num(d.benefits)??0,bad=!d.provider.trim()?['provider','Type the name of your payroll service.']:!d.date?['date','Choose the pay date.']:!(g>0)?['gross','Type the gross wages, like 14250.']:!(x>=0)||x===null?['taxes','Type the employer taxes. Put 0 if there were none.']:!(b>=0)?['benefits','Type a number, or leave it empty.']:null
  if(bad){err.textContent=bad[1];form.elements[bad[0]].focus();return}you(d.provider.trim()+', '+d.date+', '+money(g)+' wages');clearTurn();resolve({provider:d.provider.trim(),date:d.date,gross:g,taxes:x,benefits:b})}
 t.querySelector('[data-back]').onclick=()=>{clearTurn();resolve(null)};requestAnimationFrame(()=>form.elements.provider.focus({preventScroll:true}));scroll()})}
async function savePay(s,runs){const rows=runs.map(r=>({provider:r.provider||'Payroll report',date:r.date,gross:r.gross,taxes:r.taxes,benefits:r.benefits||0,reference:(r.provider||'Payroll report')+' '+r.date}))
 for(;;){progress('Saving…');try{const r=await api('location','import',{kind:'payroll',rows});try{await window.refreshLocation?.(true)}catch(_){}clearTurn();metric('journey_inline',{slot:s,action:'payroll'});renderWallet()
   await say(r.saved===0?'That pay run was already saved, so nothing was added twice.':'<strong>✓ Payroll is saved.</strong> '+(rows.length>1?rows.length+' pay runs are':'Your labor cost is')+' on your Payroll page. Add the next report after each payday.');return 'next'}
  catch(e){clearTurn();await say('That didn’t save ('+E(e.message)+').');const c=await ask({choices:[{label:'Try again',value:'go',primary:true}],skip:{label:'Not now',value:'no'}});if(c==='no')return 'back'}}}
async function uploadFlow(s,category,label,hint,{track=true,types=null}={}){for(;;){const file=await filePicker(label,{types});if(!file)return 'back'
 const reading=hint&&window.FranDetails?window.FranDetails.readFile(file,hint):null
 progress('Saving '+file.name+' privately…')
 try{const signed=await api('location','upload_url',{name:file.name,size:file.size,category});const {error}=await sb.storage.from('location-docs').uploadToSignedUrl(signed.path,signed.token,file,{contentType:file.type||'application/octet-stream'});if(error)throw Error(error.message);await api('location','finish_upload',{...signed,name:file.name,category})}
 catch(e){clearTurn();await say('That upload didn’t finish ('+E(e.message)+'). Nothing was saved. Let’s try again.');continue}
 you('Uploaded '+file.name+(file.fjType?' ('+(LEASE_TYPES.find(x=>x[0]===file.fjType)||[,''])[1].toLowerCase()+')':''));if(track){mark(s,'started');save({last:s})}
 if(s==='lease'&&file.fjType){save({lease_doc:{name:String(file.name).slice(0,200),type:file.fjType}});renderWallet()}window.FRAN_HUB?.quiet?.(SLOTS[s].hub,5000);metric('journey_inline',{slot:s,action:'upload',hint:hint||''})
 const r=reading?await reading:null
 if(r&&r.kind&&r.found>=2)await details(s,file,r);else if(hint&&TYPED[hint])await typeIt(s,file.name,hint);else await reward(s,file.name)
 if(s==='insurance'&&!saved('insurance')&&await policyFlow(file.name)==='back')await say(LATER_POLICY)
 if(s==='lease'&&file.fjType&&!saved('lease'))await say('It’s saved privately with '+E(loc.wallet.name)+'. Lease turns to Saved when you add the signed lease or a signed LOI, or confirm the lease terms.')
 return 'next'}}
/* A file that couldn't be read never ends the step: its few details can be typed right here. */
const TYPED={entity:'the legal name, state and owners',lease:'the landlord, rent and end date',loan:'the lender, amount, rate and term'}
const LATER_POLICY='That’s fine. The file is saved in Data rooms, and the insurance step stays open until the end date is in.'
async function typeIt(s,name,kind){clearTurn();try{await window.refreshLocation?.(true)}catch(_){}
 await say('<strong>'+E(name)+'</strong> is saved, but I couldn’t read it. Scans and photos often can’t be read. Type '+TYPED[kind]+' here and you’re done.')
 const r=await window.FranDetails.review(turn(),kind,{},{fileName:name,docId:findDoc(name)?.id||'',edit:true,typed:true});clearTurn();renderWallet();renderHome()
 if(!r){await say('No problem. The file is saved, and you can add these any time on the Company page.');return}
 await say('<strong>✓ Saved to your Wallet.</strong> '+window.FranDetails.summary(r));if(r.kind==='entity')await inviteNamed(r.owners)}
async function policyFlow(name=''){await say((name?'<strong>'+E(name)+'</strong> is saved, but I couldn’t find its end date. ':'')+'Type what the policy says. It’s on the first page, often called the declarations page.')
 for(let v={};;){v=await policyForm(v);if(!v)return 'back';progress('Saving…')
  try{const data={title:('Renew insurance: '+v.covers+' with '+v.insurer).slice(0,160),due:v.ends,source:name?'Typed by you from '+name:'Typed by you',status:'open'};await api('lifecycle','save',{kind:'compliance',data,request_id:crypto.randomUUID()});try{await window.refreshLocation?.(true)}catch(_){}
   if(!(life?.records||[]).some(typedPolicy)&&life)life={...life,records:[...(life.records||[]),{kind:'compliance',data}]};clearTurn();renderWallet();renderHome();metric('journey_policy_typed',{})
   await say('<strong>✓ Insurance is saved.</strong> '+E(v.covers)+' with '+E(v.insurer)+', ends '+E(new Date(v.ends+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}))+'. The date is on your Insurance page and with your deadlines.')
   const more=await ask({choices:[{label:'That’s all of them',value:'done',primary:true},{label:'Type another policy',value:'more'}]});if(more==='done')return 'next';v={}}
  catch(e){clearTurn();await say('That didn’t save ('+E(e.message)+'). Nothing was lost. Try again.')}}}
function policyForm(v){return new Promise(resolve=>{const t=turn(),f=(n,l,type,hint)=>'<label>'+l+'<input name="'+n+'" type="'+type+'" value="'+E(v[n]||'')+'" autocomplete="off" maxlength="60"'+(hint?' placeholder="'+E(hint)+'"':'')+'></label>'
 t.innerHTML='<form class="fj-pay" novalidate>'+f('insurer','Insurance company','text','The name on the policy')+f('covers','What it covers','text','For example, General liability')+f('ends','End date','date')+'<p class="fj-err" role="alert"></p><div class="fj-drop-actions"><button type="submit" class="fj-go">Save this policy</button><button type="button" class="fj-skip" data-back>Not now</button></div></form>'
 const form=t.querySelector('form'),err=t.querySelector('.fj-err'),now=new Date().toISOString().slice(0,10)
 form.onsubmit=e=>{e.preventDefault();const d=Object.fromEntries([...new FormData(form)].map(([k,x])=>[k,String(x).trim()])),bad=!d.insurer?['insurer','Type the insurance company’s name.']:!d.covers?['covers','Type what it covers, like General liability.']:!/^\d{4}-\d{2}-\d{2}$/.test(d.ends)?['ends','Choose the day the policy ends.']:d.ends<now?['ends','That policy has already ended. Add the one that’s in force now.']:null
  if(bad){err.textContent=bad[1];form.elements[bad[0]].focus();return}you(d.covers+', '+d.insurer);clearTurn();resolve(d)}
 t.querySelector('[data-back]').onclick=()=>{clearTurn();resolve(null)};requestAnimationFrame(()=>form.elements.insurer.focus({preventScroll:true}));scroll()})}
/* The other owners named in the papers. Someone who already added a partner isn't asked again. */
async function inviteNamed(owners){const rest=window.FranDetails.others(owners);if(!rest.length||(owners||[]).length<2||store().people==='inv')return;await say('You own this with '+rest.map(o=>E(o.name)).join(' and ')+'. Want them to see this wallet too?');if(await window.FranDetails.inviteOwners(turn(),owners))save({people:'inv'});clearTurn()}
/* The magic moment: what the document says, ready to check and save into the Wallet. */
async function details(s,file,r){progress('Reading '+file.name+'…');try{await window.refreshLocation?.(true)}catch(_){}const docId=findDoc(file.name)?.id||'';clearTurn()
 await say('I read <strong>'+E(file.name)+'</strong>. Here’s what I found. Check it, fix anything that’s off, and save it to your Wallet.')
 const saved=await window.FranDetails.review(turn(),r.kind,r.fields,{fileName:file.name,docId});clearTurn();renderWallet();renderHome();showPill()
 if(!saved){await say('No problem. The file is saved privately; you can add these details anytime from '+(r.kind==='loan'?'Finance → Debt schedule':'Company')+'.');return}
 metric('journey_first_value',{slot:s,type:r.kind,saved:true});await say('<strong>✓ Saved to your Wallet.</strong> '+window.FranDetails.summary(saved))
 if(saved.kind==='entity')await inviteNamed(saved.owners)
 if(s!=='banking'&&saved&&isSaved(s))await say('<strong>✓ '+E(SLOTS[s].name)+' is saved.</strong>')}
const isSaved=x=>saved(x)
/* The first-value moment: show only what was actually read from the file, with its source. */
const TYPE={lease:'Lease',insurance_policy:'Insurance policy',tax_return:'Tax return',bank_statement:'Bank statement',operating_agreement:'Operating agreement',articles_of_organization:'Articles of organization',franchise_agreement:'Franchise agreement'}
const money=v=>Number.isFinite(Number(v))&&v!==null&&v!==''?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(Number(v)):''
function findDoc(name){return (loc?.records||[]).filter(r=>r.kind==='document'&&r.data?.name===name).sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))[0]||null}
const READING=['queued','pending','processing','extracting']
const readDone=d=>!!(d&&(d.document_type||d.summary||d.ingestion&&d.ingestion.status&&!READING.includes(d.ingestion.status)))
function facts(d){const rows=[],ing=d.ingestion||{};const add=(k,v)=>{if(v)rows.push('<div><dt>'+E(k)+'</dt><dd>'+E(v)+'</dd></div>')}
 add('Document',TYPE[d.document_type]||(d.document_type?String(d.document_type).replace(/_/g,' '):''))
 add('Signature',d.signature_status);add('Carrier',d.carrier);add('Policy number',d.policy_number)
 if(d.effective||d.expiration)add('Term',[d.effective,d.expiration].filter(Boolean).join(' to '))
 add('Annual premium',money(d.annual_premium));add('General liability (each occurrence)',money(d.general_liability_each_occurrence))
 if(!d.document_type&&ing.suggested_category)add('Looks like',ing.suggested_category)
 if(Number.isFinite(ing.total_units)&&ing.total_units>0)add('Readable',ing.readable_units+' of '+ing.total_units+' page'+(ing.total_units===1?'':'s'))
 if(ing.status==='failed')add('Status','I couldn’t read the text. The original is saved.')
 return (rows.length?'<dl class="fj-facts">'+rows.join('')+'</dl>':'')+(d.summary?'<p class="fj-found">'+E(d.summary)+'</p>':'')+(ing.note?'<p class="fj-why">'+E(ing.note)+'</p>':'')}
const MISSED={entity:'The EIN and owners are still blank. Type the EIN in your setup guide, and add owners on the Company page.',banking:'To see a balance here, connect the account.',lease:'The rent and dates are still blank. A clearer copy or the original PDF usually works.',accounting:'To see monthly numbers, connect QuickBooks or try the spreadsheet version of the report.'}
async function reward(s,name){await say('Got it. <strong>'+E(name)+'</strong> is saved privately with '+E(loc.wallet.name)+'. Give me a moment to read it.')
 progress('Reading '+name+'…');let doc=null;const until=Date.now()+(reduce()?20000:45000)
 while(Date.now()<until){try{await window.refreshLocation?.(true)}catch(_){}doc=findDoc(name);if(readDone(doc?.data))break;await sleep(3500)}
 clearTurn();renderWallet();showPill();renderHome()
 const found=readDone(doc?.data)
 if(found){metric('journey_first_value',{slot:s,type:doc.data.document_type||doc.data.ingestion?.suggested_category||'text'});const d=doc.data,some=d.document_type||d.summary||d.carrier||d.policy_number||d.effective||d.expiration;if(!some)await say('I saved '+E(name)+', but couldn’t pick out any details from it. '+(MISSED[s]||'If it’s a photo or a scan, a clearer copy or the original PDF usually works.'));else await say((doc.data.ingestion?.status==='failed'?'I saved '+E(name)+', but couldn’t read its text:':'Here’s what I found in '+E(name)+':')+facts(doc.data)+'<small class="fj-why">Read from your file today. Check anything important against the original in Data rooms.</small>')}
 else await say('I’m still reading '+E(name)+'. Nothing is lost: it’s in Data rooms now, and '+E(SLOTS[s].name.toLowerCase())+' turns to Saved here as soon as I can confirm what it is.')
 if(saved(s))await say('<strong>✓ '+E(SLOTS[s].name)+' is saved.</strong>')}

/* Invite the provider who already has it: a private link for one email and this location only. The owner sends it. */
const CAN={accounting:'connect QuickBooks and add financial reports',payroll:'add payroll reports',insurance:'add policy documents',entity:'add company documents'}
/* With a way to send it from here, sending is the main button and leaving is the quiet one. */
async function linkTurn(url,extra){return new Promise(resolve=>{const t=turn();t.innerHTML='<div class="fj-link"><span class="fj-ci">'+svg('link')+'</span><input readonly aria-label="Invitation link" value="'+E(url)+'"><button type="button" data-copy>Copy link</button></div>'+(extra||'')+'<div class="fj-drop-actions"><button type="button" class="'+(extra?'fj-skip':'fj-go')+'" data-done>'+(extra?'I’ll send it later':'Continue')+'</button></div><p class="fj-err" role="status"></p>'
 const st=t.querySelector('.fj-err');t.querySelector('[data-copy]').onclick=async e=>{try{await navigator.clipboard.writeText(url);e.target.textContent='Copied';st.textContent='Link copied. Send it by text or email.'}catch(_){t.querySelector('input').select();st.textContent='Select the link and copy it.'}}
 t.querySelectorAll('[data-extra]').forEach(b=>b.onclick=()=>resolve(b.dataset.extra));t.querySelector('[data-done]').onclick=()=>{clearTurn();resolve('done')};requestAnimationFrame(()=>t.querySelector('[data-copy]').focus({preventScroll:true}));scroll()})}
async function inviteFlow(s,scope,who){await say('What’s your '+E(who)+'’s email? They’ll be able to '+E(CAN[scope])+' for '+E(loc.wallet.name)+' only, and can’t see your other files, balances or shared rooms. You’ll see the email before anything is sent.')
 for(;;){const email=(await ask({input:{type:'email',placeholder:'name@firm.com',button:'Preview the invite'},skip:{label:'Choose another way',value:''}})).toLowerCase();if(!email)return 'back'
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){await say('That doesn’t look like an email address. Try again?');continue}
  progress('Creating the invite…')
  try{const d=await api('contributors','create',{scope,email});clearTurn();mark(s,'invited');save({last:s});metric('journey_inline',{slot:s,action:'invite'})
   if(window.FRAN_INVITE){const how=await window.FRAN_INVITE.open({call:(a,b)=>api('contributors',a,b),grantId:d.grant.id,url:d.url,email,scope,location:loc.wallet.name,who})
    await say(how==='sent'?'<strong>✓ Invitation sent to '+E(email)+'.</strong> It comes from FranWallet on your behalf, and replies go to you. I’ll show it here when they’ve added their part.':how==='copied'?'Message copied. Paste it into a text to '+E(email)+'. The link works for 30 days.':how==='mailto'?'Your email app has the invitation ready to send to '+E(email)+'.':'The invite for <strong>'+E(email)+'</strong> is saved. Send it anytime from '+E(SLOTS[s].name)+'.')
    if(how==='none'){const c=await ask({choices:[{label:'Send it now',value:'again',primary:true},{label:'Continue',value:'go'}]});if(c==='again'){const h2=await window.FRAN_INVITE.open({call:(a,b)=>api('contributors',a,b),grantId:d.grant.id,url:d.url,email,scope,location:loc.wallet.name,who});if(h2==='sent')await say('<strong>✓ Invitation sent to '+E(email)+'.</strong>')}}
    renderWallet();return 'next'}
   await say('Your invite for <strong>'+E(email)+'</strong> is ready. It lasts 30 days. Copy it and send it however you like.');await linkTurn(d.url);renderWallet();return 'next'}
  catch(e){clearTurn();await say('I couldn’t create that invite ('+E(e.message)+').')}}}
/* Provider authorization stays on the provider’s screen; say exactly what happens first. */
const PROVIDER={qbo:['QuickBooks','accounting reports and company details you authorize','create, edit or pay anything'],bank:['Plaid','only the accounts, balances and activity you approve','move money or see your bank login'],payroll:['Gusto','payroll summaries and labor totals','run or change payroll']}
async function connectFlow(s,connector){if(connector==='qbo'&&typeof window.qboCall==='function')return qboFlow(s);const [p,reads,cant]=PROVIDER[connector]
 await say('You’ll approve read-only access on '+E(p)+'’s own screen. Fran can read '+E(reads)+'; it can’t '+E(cant)+'. When you’re done, I’ll pick up right here.')
 const c=await ask({choices:[{label:'Continue to '+p,value:'go',primary:true},{label:'Choose another way',value:'back'}]});if(c!=='go')return 'back'
 save({awaiting:s});return leave(s,()=>actions()?.run?.(connector))}

const QBO_RESULT={
 inuse:'That QuickBooks company is already connected under a different FranWallet login, so I didn’t move it. Sign in with that login to manage it, or connect a different company here.',
 moved:'QuickBooks is connected here. That company was attached to another of your locations before; it now belongs to this one.',
 error:'QuickBooks didn’t finish connecting. Nothing changed. You can try again.',
 closed:'The QuickBooks window closed before it finished. Nothing changed.'}
function qboButton(){return new Promise(resolve=>{const t=turn();t.innerHTML='<div class="fj-choices"><button type="button" class="fj-choice primary" data-go><span class="fj-ci">'+svg('accounting')+'</span><span><strong>Continue to QuickBooks</strong><small>Opens Intuit’s sign-in in a small window</small></span></button><button type="button" class="fj-choice" data-back><span><strong>Choose another way</strong></span></button></div>'
 /* The window opens inside the click itself so browsers don't block it. */
 t.querySelector('[data-go]').onclick=()=>{const pop=window.open('about:blank','fran_oauth','width=560,height=720');if(pop)try{pop.document.title='QuickBooks · FranWallet';pop.document.body.innerHTML='<p style="font:16px system-ui;color:#173b32;padding:32px">Opening QuickBooks…</p>'}catch(_){}you('Continue to QuickBooks');clearTurn();resolve({pop})}
 t.querySelector('[data-back]').onclick=()=>{clearTurn();resolve(null)};requestAnimationFrame(()=>t.querySelector('[data-go]').focus({preventScroll:true}));scroll()})}
function oauthResult(pop){return new Promise(resolve=>{let done=false;const finish=r=>{if(done)return;done=true;removeEventListener('message',on);clearInterval(timer);resolve(r)}
 const on=e=>{if(e.origin===location.origin&&e.data?.type==='fran-oauth'&&e.data.provider==='qbo')finish(e.data.result||'error')}
 addEventListener('message',on);const timer=setInterval(()=>{if(pop.closed)setTimeout(()=>finish('closed'),600)},500)})}
async function confirmBooks(){progress('QuickBooks is connected. Pulling your books…');for(let i=0;i<12&&!saved('accounting');i++){try{await window.refreshLocation?.(true)}catch(_){}if(!saved('accounting'))await sleep(1200)}try{window.renderQbo?.();window.renderOverview?.()}catch(_){}clearTurn();return saved('accounting')}
async function qboFlow(s){await say('You’ll approve read-only access on QuickBooks’ own screen, in a small window. Fran can read '+E(PROVIDER.qbo[1])+'; it can’t '+E(PROVIDER.qbo[2])+'. I’ll wait right here.')
 for(;;){const go=await qboButton();if(!go)return 'back';let url
  try{url=(await window.qboCall({action:'start'})).authorize_url}catch(e){go.pop?.close();await say('QuickBooks isn’t available right now ('+E(e.message)+'). You can upload a P&L instead and connect later.');const c=await ask({choices:[{label:'Upload a P&L',value:'up',primary:true,icon:'upload'},{label:'Choose another way',value:'back'}]});return c==='up'?uploadFlow(s,'Financial statements','Upload a recent P&L'):'back'}
  metric('journey_qbo_started',{popup:!!go.pop})
  if(!go.pop){save({awaiting:s,last:s});try{sessionStorage.setItem('fran_journey_return','accounting')}catch(_){}location.href=url;return 'left'}
  go.pop.location.href=url;save({last:s})
  turn().innerHTML='<p class="fj-progress" role="status"><span class="fj-spin" aria-hidden="true"></span>Waiting for QuickBooks. Finish in the window that opened.</p><button type="button" class="fj-skip" data-cancel>Cancel</button>';turn().querySelector('[data-cancel]').onclick=()=>{try{go.pop.close()}catch(_){}};scroll()
  const r=await oauthResult(go.pop);clearTurn();metric('journey_qbo_result',{result:r})
  if(r==='connected'||r==='moved'){if(r==='moved')await say(QBO_RESULT.moved);if(await confirmBooks()){await say('<strong>✓ Books saved.</strong> QuickBooks is connected to '+E(loc.wallet.name)+'.');renderWallet();return 'next'}
   await say('QuickBooks connected, and your books are still loading. I’ll keep going; they’ll appear on Accounting shortly.');return 'next'}
  await say(QBO_RESULT[r]||QBO_RESULT.error)
  const c=await ask({choices:[{label:r==='inuse'?'Connect a different company':'Try again',value:'again',primary:true,icon:'accounting'},{label:'Invite my accountant',sub:'They connect it for you',value:'inv',icon:'people',tag:'Free'},{label:'Upload a P&L instead',value:'up',icon:'upload'}],skip:{label:'Later',value:'later'}})
  if(c==='inv')return inviteFlow(s,'accounting','accountant or bookkeeper');if(c==='up')return uploadFlow(s,'Financial statements','Upload a recent P&L');if(c==='later')return laterOrNext(s)}}
/* Back from a same-tab redirect (popup blocked): say what happened, then carry on. */
async function returned(){const q=new URLSearchParams(location.search),r=q.get('qbo');let flag='';try{flag=sessionStorage.getItem('fran_journey_return')||'';sessionStorage.removeItem('fran_journey_return')}catch(_){}
 if(!r||flag!=='accounting')return false;history.replaceState(null,'',location.pathname+location.hash)
 if((r==='connected'||r==='moved')&&await confirmBooks()){await say('<strong>✓ Books saved.</strong> QuickBooks is connected to '+E(loc.wallet.name)+'. On to the next one.');await runSlots(nextSlot('accounting')||nextSlot());return true}
 await say(QBO_RESULT[r]||QBO_RESULT.error);await runSlots('accounting');return true}
async function slot(s){const n=loc.wallet.name,st=loc.wallet.state||'your state',pre=stage()==='preopening',payrollManual=actions()?.connectorHealth?.('payroll')?.state==='manual'
const head=(t,why)=>say('<span class="fj-step">'+svg(s)+E(SLOTS[s].name)+'</span>'+t+(why?'<small class="fj-why">'+E(why)+'</small>':''))
const W=WHY[pre?'preopening':'operating'][s]
if(s==='entity'){
 /* "Not sure" gets one clarifying question first: papers in hand, or help working it out. */
 if(store().formed==='unsure'&&!saved('entity')&&store().slots?.entity!=='diy'){await head('You weren’t sure whether the company behind '+E(n)+' has been formed. That’s common. Do you have papers like articles of organization, an operating agreement or an EIN letter?',W)
  const c=await ask({choices:[{label:'I have documents',sub:'Upload them and I’ll read the legal name, EIN, state and owners',value:'up',primary:true,icon:'upload'},{label:'Start preparing a company',sub:'Open questions are flagged, not blocking · about 5 minutes',value:'guide',icon:'entity'},{label:'Ask my attorney',sub:'Invite them to add the documents, free',value:'att',icon:'people',tag:'Free'}],skip:{label:'Later',value:'later'}})
  if(c==='up'){const r=await uploadFlow(s,'Other','Upload your articles, operating agreement or EIN letter','entity');if(r!=='back')return r;return 'back'}
  if(c==='guide')return leave(s,incorporate('help'))
  if(c==='att')return inviteFlow(s,'entity','attorney')
  return laterOrNext(s,'until you know more')}
 if(store().formed==='no'&&!saved('entity')&&store().slots?.entity!=='diy'){await head('Let’s set up your company inside '+E(n)+'. Five short steps: name, owners, taxes, addresses, review. I explain each choice as we go, and your answers save after every step, so you can stop and pick it up again from Home.',W)
  const c=await ask({choices:[{label:'Start incorporating',sub:'About 5 minutes · saves as you go · nothing is filed or charged',value:'guide',primary:true,icon:'entity'},{label:'I’ll do it myself',sub:'I’ll give you the three steps',value:'diy'},{label:'My attorney is handling it',sub:'Invite them to add the documents, free',value:'att',icon:'people',tag:'Free'}],skip:{label:'Later',value:'later'}})
  if(c==='guide')return leave(s,incorporate('new'));
  if(c==='att')return inviteFlow(s,'entity','attorney')
  if(c==='diy'){mark(s,'diy');await say('Here’s the short version:<ol class="fj-plan"><li><strong>Prepare your filing with your provider</strong><span>Confirm structure, formation state, owners, registered agent and any legal review before filing.</span></li><li><strong>Get your EIN</strong><span>Confirm eligibility and the current application process directly with the IRS; save its official confirmation.</span></li><li><strong>Bring them here</strong><span>Upload them and I’ll read the details.</span></li></ol>');const d=await ask({choices:[{label:'I have them now',value:'up',primary:true,icon:'upload'},{label:'Continue setup',value:'next'}]});if(d==='up'){const r=await uploadFlow(s,'Other','Upload your articles, operating agreement or EIN letter','entity');if(r!=='back')return r}return 'next'}
  return laterOrNext(s,'for when it’s formed')}
 await head(saved('entity')?'Your company name is saved. Add the formation papers or EIN letter and I’ll fill in the EIN, state and owners.':'Let’s add the company behind '+E(n)+'.',W)
 const c=await ask({choices:[{label:'Upload formation documents',sub:'I’ll read the legal name, EIN, state and owners',value:'up',primary:true,icon:'upload'},{label:'Type the details',sub:'Legal name, EIN and owners',value:'type'},{label:'Invite my attorney',sub:'They add it for you',value:'att',icon:'people',tag:'Free'}],skip:{label:saved('entity')?'Good for now':'Later',value:'later'}})
 if(c==='up')return uploadFlow(s,'Other','Upload your articles, operating agreement or EIN letter','entity');if(c==='type')return leave(s,incorporate('existing'));if(c==='att')return inviteFlow(s,'entity','attorney')
 if(saved('entity')){mark(s,'later');return 'next'}return laterOrNext(s)}
if(s==='lease'){await head('Where are you on the lease for '+E(n)+'?',W)
 const c=await ask({choices:[{label:'It’s signed',sub:'I’ll read the landlord, dates, base rent and CAM',value:'signed',primary:true,icon:'upload'},{label:'Still negotiating',sub:'Upload the LOI or draft',value:'loi'},...(pre?[{label:'Still looking for a site',value:'site'}]:[])],skip:{label:'Later',value:'later'}})
 if(c==='signed')return uploadFlow(s,'Lease','Upload your signed lease','lease',{types:LEASE_TYPES});if(c==='loi')return uploadFlow(s,'Lease','Upload the LOI or draft lease','lease',{types:LEASE_TYPES})
 return laterOrNext(s,c==='site'?'for when you have a site':'')}
if(s==='banking'){const r=await bankStep();if(r==='next'&&!store().loan_asked&&!(life?.records||[]).some(x=>x.kind==='loan'))await loans();return r}
return slotRest(s)}
/* Loans live with the bank step: read the note and build the schedule. Asked once; never counts as a Wallet part on its own. */
async function loans(){save({loan_asked:true});await say('<span class="fj-step">'+svg('banking')+'Loans</span>Is there a loan on '+E(loc.wallet.name)+', like an SBA, bank or equipment loan?<small class="fj-why">Upload the note and I’ll read the lender, your contact, the amount, rate and term, and build the month-by-month schedule.</small>')
 const c=await ask({choices:[{label:'Yes, upload the loan document',sub:'Promissory note or loan agreement',value:'up',primary:true,icon:'upload'},{label:'No loans',value:'none'}],skip:{label:'Later',value:'later'}})
 if(c==='up'){const r=await uploadFlow('banking','Debt & lending','Upload your promissory note or loan agreement','loan',{track:false});if(r==='back')return loans()}
 else if(c==='none')await say('Got it. No loans to track.')}
async function bankStep(){const s='banking',n=loc.wallet.name,pre=stage()==='preopening',W=WHY[pre?'preopening':'operating'][s],head=(t,why)=>say('<span class="fj-step">'+svg(s)+E(SLOTS[s].name)+'</span>'+t+(why?'<small class="fj-why">'+E(why)+'</small>':''))
{await head('Does the business have its own bank account yet?',W)
 const c=await ask({choices:[{label:'Yes, connect it',sub:'Read-only through Plaid. Fran can’t move money.',value:'plaid',primary:true,icon:'banking'},{label:'Yes, I’ll upload a statement',value:'stmt',icon:'upload'},{label:'Not yet',sub:'I’ll help you get one',value:'no'}],skip:{label:'Later',value:'later'}})
 if(c==='plaid')return connectFlow(s,'bank');if(c==='stmt'){const r=await uploadFlow(s,'Financial statements','Upload a recent bank statement');if(r==='next')await say('Connecting the account through Plaid keeps balances current. You can do that anytime from Finance.');return r}
 if(c==='no'){await say('You’ll need your formation documents and EIN to open one.'+(saved('entity')?'':' That’s why the company comes first.'));const d=await ask({choices:[{label:'Help me choose a bank',sub:'Prepares an editable request for you to review and send. Nothing is applied for.',value:'help',primary:true},{label:'I’ll open one myself',value:'diy'}]});if(d==='help')return leave(s,()=>journeyApi()?.draft?.('bank'));mark(s,'diy');return 'next'}
 return laterOrNext(s)}}
async function slotRest(s){const n=loc.wallet.name,st=loc.wallet.state||'your state',pre=stage()==='preopening',payrollManual=actions()?.connectorHealth?.('payroll')?.state==='manual'
const head=(t,why)=>say('<span class="fj-step">'+svg(s)+E(SLOTS[s].name)+'</span>'+t+(why?'<small class="fj-why">'+E(why)+'</small>':''))
const W=WHY[pre?'preopening':'operating'][s]
if(s==='accounting'){const qboLive=window.FRAN_HUB?.qboLive?.()!==false;await head('Who keeps the books for '+E(n)+'?',W)
 const c=await ask({choices:[{label:'I use QuickBooks',sub:qboLive?'Connect it in about a minute':'Upload a P&L from QuickBooks for now',value:'qbo',primary:true,icon:'accounting'},{label:'My accountant or bookkeeper',sub:'Invite them to connect it for you',value:'inv',icon:'people',tag:'Free'},{label:'No one yet',sub:'See FranWallet bookkeeping or other options',value:'none'},{label:'Spreadsheets or other software',sub:'Upload a recent P&L',value:'up'}],skip:{label:'Later',value:'later'}})
 if(c==='qbo')return qboLive?connectFlow(s,'qbo'):uploadFlow(s,'Financial statements','Upload a recent P&L from QuickBooks')
 if(c==='inv')return inviteFlow(s,'accounting','accountant or bookkeeper');if(c==='up')return uploadFlow(s,'Financial statements','Upload a recent P&L')
 if(c==='none')return leave(s,help('books'));return laterOrNext(s)}
if(s==='payroll'){await head(pre?'Will you have employees on payroll soon?':'How do you run payroll today?',W)
 const c=await ask({choices:[{label:'Gusto',sub:payrollManual?'Import a Gusto report now. Live connection isn’t enabled yet.':'Connect it, read-only',value:'gusto',primary:true,icon:'payroll'},{label:'Another provider',sub:'ADP, Paychex, Square, Toast…',value:'other'},{label:pre?'Not yet. Help me set it up':'I need a payroll provider',sub:'See FranWallet payroll options',value:'help'}],skip:{label:pre?'Later, before my first hire':'Later',value:'later'}})
 if(c==='gusto')return payrollManual?payrollFlow(s):connectFlow(s,'payroll')
 if(c==='other'){const d=await ask({choices:[{label:'Import a payroll report',sub:'Fran reads the dates and totals, or type them',value:'imp',primary:true},{label:'Invite my payroll provider',sub:'They add reports for you',value:'inv',icon:'people',tag:'Free'},{label:'Back',value:'back'}]});if(d==='imp')return payrollFlow(s);if(d==='inv')return inviteFlow(s,'payroll','payroll provider');return 'back'}
 if(c==='help')return leave(s,help('payroll'));return laterOrNext(s,pre?'for before your first hire':'')}
if(s==='insurance'){await head('Is '+E(n)+' insured yet?',W)
 const c=await ask({choices:[{label:'Yes, I have a policy',sub:'Upload the declarations page; I’ll read limits and dates',value:'up',primary:true,icon:'upload'},{label:'My agent has it',sub:'Invite them to add policies',value:'inv',icon:'people',tag:'Free'},{label:'Not yet',sub:'Get coverage options from CoverPanda Insurance',value:'help'}],skip:{label:'Later',value:'later'}})
 if(c==='up')return uploadFlow(s,'Legal & insurance','Upload your policy or declarations page');if(c==='inv')return inviteFlow(s,'insurance','insurance agent');if(c==='help')return leave(s,help('insurance'))
 return laterOrNext(s)}
return 'next'}

/* ---------- Journey 2: an operating owner brings everything in at once ---------- */
const PILE_ICON={lease:'lease',loan:'banking',entity:'entity',insurance:'insurance',franchise:'entity',financials:'accounting',payroll:'payroll',buildout:'lease',plans:'lease',business_plan:'accounting',projections:'accounting',other:'upload'}
let planDocs=[]
async function gather(){save({gathered:true});const drive=driveOn();if(drive)window.FRAN_DRIVE.preload().catch(()=>{})
 await say('<span class="fj-step">'+svg('upload')+'What you already have</span>Let’s bring in what you already have, all at once: lease, loan papers, company documents, insurance, financial statements, build-out contracts, plans, projections. I’ll sort everything and pull out the key details.<small class="fj-why">Each file is stored privately with '+E(loc.wallet.name)+'. Nothing is shared.</small>')
 for(;;){const c=await ask({choices:[{label:'Add a batch of files',sub:'Drop a whole folder’s worth. I’ll sort it.',value:'batch',primary:true,icon:'upload'},...(drive?[{label:'Connect Google Drive',sub:'Pick files from Drive. Private copies are kept here.',value:'drive'}]:[]),{label:'I’ll do this later',sub:'Your setup guide lists what to add and where to find it',value:'one'}]})
  if(c==='one')return 'back'
  if(c==='drive'){if(!driveOn()){await say('Google Drive isn’t available right now. Download the folder from Drive and drop the files here instead.');continue}await say('Google will ask you to sign in and pick files or a folder. Fran only gets the files you pick, and saves private copies to '+E(loc.wallet.name)+'.');const got=await fromDrive();if(!got)continue;await batch(got);return}
  const files=await filePicker('Add your documents',{multiple:true});if(!files)continue;await batch(files);return}}
async function batch(files){you('Added '+files.length+' file'+(files.length===1?'':'s'))
 const t=turn();t.innerHTML='<ul class="fj-inbox" aria-live="polite">'+files.map((f,i)=>'<li data-i="'+i+'"><span class="fj-ci">'+svg('upload')+'</span><span class="fj-inbox-name">'+E(f.name)+'</span><em>Reading…</em></li>').join('')+'</ul>';scroll()
 const results=[]
 for(let i=0;i<files.length;i++){const f=files[i],row=t.querySelector('[data-i="'+i+'"]');let text='',read={kind:null,found:0}
  try{text=await window.FranExtract.textOf(f)}catch(_){text=''}const sorted=window.FranExtract.classify(text,f.name)
  if(sorted.details&&text.trim().length>40)read=window.FranExtract.read(text,f.name,sorted.type)
  row.querySelector('.fj-ci').innerHTML=svg(PILE_ICON[sorted.type]);row.querySelector('em').textContent=sorted.label+' · saving…'
  try{const signed=await api('location','upload_url',{name:f.name,size:f.size,category:sorted.category});const {error}=await sb.storage.from('location-docs').uploadToSignedUrl(signed.path,signed.token,f,{contentType:f.type||'application/octet-stream'});if(error)throw Error(error.message);await api('location','finish_upload',{...signed,name:f.name,category:sorted.category})
   row.querySelector('em').textContent=sorted.label+(read.found>=2?' · details found':' · saved');row.dataset.state=read.found>=2?'found':'saved';results.push({file:f,sorted,read,blank:text.trim().length<40})}
  catch(e){row.querySelector('em').textContent='Didn’t save: '+e.message;row.dataset.state='failed'}}
 try{await window.refreshLocation?.(true)}catch(_){}
 /* Nothing in the file or its name says what it is, so the owner does, once, and the step it belongs to gets its details. */
 for(const r of results.filter(r=>r.sorted.type==='other'&&r.blank).slice(0,5)){clearTurn();await say('I couldn’t read <strong>'+E(r.file.name)+'</strong>. What is it?');const type=await ask({choices:[['insurance','An insurance policy'],['entity','Company papers'],['lease','A lease'],['loan','Loan papers'],['other','Something else']].map(([value,label])=>({value,label,icon:PILE_ICON[value]}))});if(type!=='other')r.sorted={...r.sorted,type,label:{insurance:'Insurance',entity:'Company papers',lease:'Lease',loan:'Loan'}[type]}}
 const piles={};for(const r of results)(piles[r.sorted.label]=piles[r.sorted.label]||[]).push(r)
 const found=results.filter(r=>r.read.found>=2)
 planDocs=results.filter(r=>['business_plan','projections'].includes(r.sorted.type)).map(r=>({id:findDoc(r.file.name)?.id||'',name:r.file.name,kind:r.sorted.type}))
 for(const r of results){const slot={lease:'lease',entity:'entity',insurance:'insurance',financials:'accounting',payroll:'payroll'}[r.sorted.type];if(slot&&!saved(slot)&&!store().slots?.[slot])mark(slot,'started')}
 metric('journey_batch',{files:files.length,saved:results.length,found:found.length})
 await say('I sorted '+results.length+' of '+files.length+' file'+(files.length===1?'':'s')+':<ul class="fj-piles">'+Object.entries(piles).map(([k,v])=>'<li><strong>'+v.length+'</strong> '+E(k)+'</li>').join('')+'</ul>'+(found.length?'I read the details in '+found.map(r=>E(r.file.name)).join(', ')+'. Let’s check them one at a time.':'Everything is saved privately in Data rooms.'))
 for(const r of found){const docId=findDoc(r.file.name)?.id||'',slot={lease:'lease',entity:'entity',loan:'banking'}[r.read.kind]
  await say('<span class="fj-step">'+svg(PILE_ICON[r.read.kind])+E(r.sorted.label)+'</span>Here’s what I found in <strong>'+E(r.file.name)+'</strong>.')
  const saved_=await window.FranDetails.review(turn(),r.read.kind,r.read.fields,{fileName:r.file.name,docId});clearTurn();renderWallet()
  if(!saved_){await say('Skipped. It’s still saved; you can add the details later.');continue}
  await say('<strong>✓ Saved.</strong> '+window.FranDetails.summary(saved_))
  if(saved_.kind==='entity')await inviteNamed(saved_.owners)
  if(slot&&slot!=='banking')renderHome()}
 /* Whatever couldn't be read is named, and its details can be typed now. A payroll report gives its totals without being asked for twice. */
 for(const r of results.filter(r=>r.read.found<2)){const type=r.sorted.type,slot={lease:'lease',entity:'entity',insurance:'insurance',payroll:'payroll'}[type]
  if(type==='payroll'&&/\.(csv|xlsx)$/i.test(r.file.name)&&!saved('payroll')){await say('<span class="fj-step">'+svg('payroll')+'Payroll</span>Next, <strong>'+E(r.file.name)+'</strong>.');await payrollFlow('payroll',r.file)}
  else if(type==='insurance'&&!saved('insurance')){if(await policyFlow(r.file.name)==='back')await say(LATER_POLICY)}
  else if(TYPED[type]&&(type!=='entity'||!store().typed_entity)){if(type==='entity')save({typed_entity:true});await typeIt(slot||'banking',r.file.name,type)}}
 if(planDocs.length)await say('I’ll link '+planDocs.map(d=>'<strong>'+E(d.name)+'</strong>').join(', ')+' to your business plan.')}
/* Multiplayer: the people who already do the work connect their part. Free. */
const VENDORS=[['accounting','accountant or bookkeeper','My accountant or bookkeeper','They connect QuickBooks and add reports'],['payroll','payroll provider','My payroll provider','They add payroll reports'],['insurance','insurance agent','My insurance agent','They add policies and certificates'],['entity','attorney','My attorney or entity service','They add company documents']]
async function vendors(){if(store().vendors_asked)return;save({vendors_asked:true})
 const open=VENDORS.filter(([scope])=>{const slot={accounting:'accounting',payroll:'payroll',insurance:'insurance',entity:'entity'}[scope];return !saved(slot)&&!['invited','requested'].includes(status(slot))});if(!open.length)return
 await say('<span class="fj-step">'+svg('people')+'Who already helps you</span>Who already helps you run '+E(loc.wallet.name)+'? Invite them and they’ll connect their part for you.<small class="fj-why">Free. Each invite works for one email and this location only. You’ll see each email before it’s sent.</small>')
 const picked=await new Promise(resolve=>{const t=turn();t.innerHTML='<div class="fj-multi" role="group" aria-label="Who helps you">'+open.map(([scope,,label,sub])=>'<label class="fj-choice"><input type="checkbox" value="'+scope+'"><span><strong>'+E(label)+'</strong><small>'+E(sub)+'</small></span><em>Free</em></label>').join('')+'</div><div class="fj-drop-actions"><button type="button" class="fj-go" data-go>Invite them</button><button type="button" class="fj-skip" data-none>No one yet</button></div>'
  t.querySelector('[data-go]').onclick=()=>{const v=[...t.querySelectorAll('input:checked')].map(x=>x.value);clearTurn();resolve(v)};t.querySelector('[data-none]').onclick=()=>{clearTurn();resolve([])};scroll();requestAnimationFrame(()=>t.querySelector('input')?.focus({preventScroll:true}))})
 if(!picked.length){you('No one yet');return}
 you(picked.map(sc=>VENDORS.find(v=>v[0]===sc)[2]).join(', '))
 for(const scope of picked){const [,who]=VENDORS.find(v=>v[0]===scope),slot={accounting:'accounting',payroll:'payroll',insurance:'insurance',entity:'entity'}[scope];stepKey=slot;renderWallet();await inviteFlow(slot,scope,who)}
 stepKey=null;renderWallet()}
/* The plan: start fresh or connect what exists, built from what the Wallet already knows. */
async function planStep(){save({plan_asked:true});const pre=stage()==='preopening',has=window.FranBizPlan?.saved?.()
 if(!window.FranBizPlan)return
 await say('<span class="fj-step">'+svg('accounting')+'Business plan</span>'+(has?'Your business plan is in the Wallet. Want to update it with what we just added?':pre?'Let’s put your opening plan on paper: what it costs to open, how you’ll fund it, and your first three years. It’s what a lender asks for.':'Do you have a business plan or projections? I’ll keep yours current against your real numbers every month.')+'<small class="fj-why">'+(pre?'Built from your lease, loan and what you tell me. Editable anytime.':'It starts from your actual results when QuickBooks is connected.')+'</small>')
 const c=await ask({choices:[{label:has?'Update my plan':pre?'Build my opening plan':'Build it with Fran',sub:pre?'Costs, funding and projections in a few minutes':'Start from your current numbers',value:'fresh',primary:true,icon:'accounting'},...(has?[]:[{label:'I have one already',sub:planDocs.length?'Link '+planDocs.map(d=>d.name).join(', '):'Upload your plan or projections',value:'existing',icon:'upload'}])],skip:{label:'Later',value:'later'}})
 if(c==='later'){await say('No problem. Your business plan is in the sidebar whenever you’re ready.');return}
 if(c==='existing'&&!planDocs.length){const r=await uploadFlow('accounting','Other','Upload your business plan or projections',null,{track:false});if(r==='back')return planStep();const d=(loc?.records||[]).filter(x=>x.kind==='document').sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||'')))[0];if(d)planDocs=[{id:d.id,name:d.data?.name||'Plan',kind:/project|forecast|pro ?forma|\.xlsx?$|\.csv$/i.test(d.data?.name||'')?'projections':'business_plan'}]}
 if(c==='existing')await say('Linked. Now the few numbers that drive your projections, so I can track plan versus actual.')
 const plan=await window.FranBizPlan.quickStart(turn(),{stage:pre?'preopening':'operating',documents:planDocs});clearTurn()
 if(!plan){await say('No problem. Your business plan is in the sidebar whenever you’re ready.');return}
 metric('journey_plan',{stage:stage(),mode:c,docs:planDocs.length})
 await say('<strong>✓ Your plan is saved.</strong> Here’s the first look:'+window.FranBizPlan.brief(plan)+'<small class="fj-why">Calculated from your assumptions'+(Object.keys(plan.assumptions?.sources||{}).some(k=>!/^Starting/.test(plan.assumptions.sources[k]))?' and your Wallet records':'')+'. Open the full plan to add your story, adjust costs, and print a lender summary.</small>')}

/* Your people: add a business partner inside the conversation. Adding them grants nothing until they
   sign in with that email; the invitation goes out only when the owner copies it or presses Send. */
async function people(now){if(!now){if(store().people)return;stepKey=null;renderWallet()}
await say(now?'<span class="fj-step">'+svg('people')+'Your people</span>What email will your partner sign in with?':'<span class="fj-step">'+svg('people')+'Your people</span>Does anyone else own or run '+E(loc.wallet.name)+' with you?<small class="fj-why">Partners can manage this location’s connections, records, documents and sharing. They don’t see your other locations.</small>')
for(;;){const c=now?'inv':await ask({choices:[{label:'Invite a business partner',sub:'Add them by email',value:'inv',primary:true,icon:'people'},{label:'Just me for now',value:'solo'}]})
 if(c==='solo'){save({people:'solo'});return}
 const email=(await ask({input:{type:'email',placeholder:'partner@example.com',button:'Add partner'},skip:{label:'Back',value:''}})).toLowerCase();if(!email){if(now)return 'back';continue}
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){await say('That doesn’t look like an email address.');continue}
 progress('Adding '+email+'…')
 try{await api('location','grant_team',{email});clearTurn();save({people:'inv'});metric('journey_inline',{slot:'people',action:'partner'})
  await say('<strong>'+E(email)+'</strong> is added. They’ll get access when they sign in with that email. How do you want to send the invitation?')
  const url='https://franwallet.com/wallet?team_wallet='+encodeURIComponent(loc.wallet.id)
  const r=await linkTurn(url,'<div class="fj-drop-actions"><button type="button" class="fj-go" data-extra="email">Email the invitation to '+E(email)+'</button></div>')
  if(r==='email'){progress('Sending…');try{await api('location','send_team_invite',{email,invite_id:crypto.randomUUID()});clearTurn();await say('Invitation email sent to '+E(email)+'.')}catch(e){clearTurn();await say('The email didn’t send ('+E(e.message)+'). You can copy the link instead.');await linkTurn(url)}}
  return}catch(e){clearTurn();await say('I couldn’t add that partner ('+E(e.message)+').')}}}
async function finish(){const s=Object.keys(SLOTS),done=s.filter(saved),open=s.filter(x=>!saved(x)&&status(x)!=='none')
setPhase('Your Wallet is set up')
await say('<strong>'+E(loc.wallet.name)+'’s Wallet is set up.</strong> '+(done.length?done.length+' of 6 parts are saved.':'Nothing is saved yet, and that’s fine.')+(open.length?' The rest are on your list on Home, on any device.':' Every part is in.')+'<ul class="fj-summary">'+s.map(x=>'<li data-state="'+status(x)+'">'+svg(saved(x)?'check':x)+'<span>'+E(SLOTS[x].name)+'</span><em>'+E(LABEL[status(x)])+'</em></li>').join('')+'</ul>')
await say('Your Wallet is free. <strong>Location Pro</strong> adds written answers from Fran about your records, and your FranWallet team can run your books, payroll or insurance for you. You don’t need either to keep going.')
save({finished:true});metric('journey_finished',{ready:done.length})
const waiting=s.filter(x=>['later','started','diy'].includes(status(x)))
const c=await ask({choices:[{label:'Open my Wallet',value:'home',primary:true,echo:false},...(waiting.length?[{label:'Work on what’s left',sub:waiting.map(x=>SLOTS[x].name).join(', '),value:'more'}]:[]),{label:'Ask Fran a question',value:'ask',echo:false}]})
if(c==='more'){const st=store(),slots={...(st.slots||{})};waiting.forEach(x=>delete slots[x]);save({slots,finished:false});return runSlots()}
dialog.close();window.switchTab?.(c==='ask'?'ask':window.FranHome?'home':'dashboard')}

/* ---------- no floating pill ----------
   Setup progress lives in one calm card on Home (below). Nothing floats over working pages and nothing opens on its own. */
function showPill(){const p=$('fran-journey-pill');if(p)p.hidden=true}

/* ---------- Home: a compact setup card ----------
   One line of progress, the next part with the action that completes it, and everything else on request.
   For the lease, both ways to add the signed copy sit side by side. */
const hub=()=>window.FRAN_HUB
function nextActions(next){if(!next)return ''
 if(next==='lease')return '<div class="fj-home-pair" role="group" aria-label="Add your signed lease"><button type="button" class="fj-btn primary" data-fj-do="file">'+svg('upload')+'Upload the signed lease</button><button type="button" class="fj-btn" data-fj-do="drive"'+(driveOn()?'':' aria-describedby="fj-drive-off"')+'>'+svg('drive')+'Pick from Google Drive</button></div>'+(driveOn()?'':'<p class="fj-home-fine" id="fj-drive-off">Google Drive opens the same import used in Data rooms. If it isn’t switched on for your account yet, download the lease from Drive and upload it.</p>')
 return '<div class="fj-home-pair"><button type="button" class="fj-btn primary" data-fj-do="area">Set up '+E(next==='accounting'?'your books':SLOTS[next].noun)+'</button></div>'}
let wantHome=false,homeWatch=null
/* Home is redrawn by its own script; put the card back whenever a redraw drops it. */
function watchHome(dash){if(homeWatch)return;homeWatch=new MutationObserver(()=>{if(wantHome&&!$('fj-home'))requestAnimationFrame(()=>{if(wantHome&&!$('fj-home'))renderHome()})});homeWatch.observe(dash,{childList:true,subtree:true})}
function renderHome(){const dash=$('page-dashboard');let h=$('fj-home')
wantHome=!!(dash&&loc&&owned()&&profile());if(dash)watchHome(dash)
if(!wantHome){h?.remove();document.body.classList.remove('fj-home-on');return}
if(!h){h=document.createElement('section');h.id='fj-home';h.className='fj-home';h.setAttribute('aria-labelledby','fj-home-title')}
const n=readyCount(),next=n<6?order().find(x=>!saved(x)&&due(x))||null:null,pre=stage()==='preopening',why=WHY[pre?'preopening':'operating']
document.body.classList.add('fj-home-on');h.dataset.complete=String(n===6)
/* While the company is being set up or is with the formation team (quote, filing, an update to send), that is the owner's next step: the bank account, lease and EIN all wait on it. */
const fs=window.FranFormation?.status?.(),forming=!!(fs&&fs.walletId===loc.wallet.id&&(fs.withTeam||fs.unfinished)&&fs.phase!=='done')
/* While a store is being set up, this sits under its heading and leads the page. Once most parts are in, the week's figures lead and it moves to the end. */
const settled=!pre&&n>=4&&!forming,foot=settled&&dash.querySelector('#wallet-home>.sx-layout')
const anchor=foot||dash.querySelector('#wallet-home>.wallet-heading')||dash.querySelector('.main-hdr');if(anchor){if(anchor.nextElementSibling!==h)anchor.after(h)}else if(dash.firstElementChild!==h)dash.prepend(h)
const title=forming?E(fs.title)+'.':n===6?E(loc.wallet.name)+' is fully set up.':next?'Next: '+E(next==='accounting'?'your books':'your '+SLOTS[next].noun)+'.':'Pick up what’s left for '+E(loc.wallet.name)+'.'
/* With no next step, say exactly where each remaining part stands; never imply a request that wasn't sent. */
const rest=CANON.filter(x=>!saved(x)).map(status),count=k=>rest.filter(x=>x===k).length
const where=[[count('invited'),'invited'],[count('requested'),'with a help request you sent'],[count('exploring'),'exploring options'],[count('drafted'),'with a draft request to review'],[count('later')+count('diy')+count('started'),'on your list']].filter(([c])=>c).map(([c,t])=>c+' '+t)
const sub=forming?fs.sub:n===6?'Every part is in. Fran flags anything that goes out of date.':next?why[next]:'Everything else has a path: '+where.join(', ')+'.'
const grid='<ol class="fj-home-grid">'+CANON.map(x=>{const st=status(x);return '<li data-state="'+st+'"'+(x===next?' data-next':'')+'><button type="button" data-fj-area="'+x+'"><span class="fj-slot-icon">'+svg(st==='saved'?'check':x)+'</span><span><strong>'+E(SLOTS[x].name)+'</strong><small>'+E(x===next&&st!=='saved'?'Up next':LABEL[st])+'</small></span></button></li>'}).join('')+'</ol>'
let answer='';try{const a=firstAnswer();if(!a&&!pre)syncFirstAnswer();if(a&&!pre){const usd=v=>'$'+Math.round(v).toLocaleString('en-US');answer='<div class="fj-home-answer"><small>Your first answer · '+new Date(a.at).toLocaleDateString('en-US',{month:'short',day:'numeric'})+'</small><strong>About '+Math.round(a.sales*.25/a.wage).toLocaleString('en-US')+' crew hours a week</strong><p>That’s what '+usd(a.sales)+' in weekly sales pays for at a 25% labor goal and '+usd(a.wage)+' an hour, from the two numbers you typed. Connect payroll and this uses your real hours instead.</p></div>'}}catch(_){}
/* While the setup guide leads Home, this card only says where it stands and opens the same step. */
const guide=window.FranGuide?.active?.(),step=guide&&window.FranGuide.first()
if(guide){h.innerHTML=answer+'<div class="fj-home-row"><div class="fj-home-copy"><small>Your setup</small><h2 id="fj-home-title">'+E(step?(step.own?step.title:'Next: '+step.title.charAt(0).toLowerCase()+step.title.slice(1))+'.':'Nothing needs you right now.')+'</h2><p>'+E(step?step.why:'What’s left is set aside or with someone else.')+'</p></div></div><div class="fj-home-pair"><button type="button" class="fj-btn primary" data-fj-guide>Open my setup guide</button></div>'
 h.querySelector('[data-fj-guide]').onclick=()=>window.switchTab?.('home');return}
h.innerHTML=answer+'<div class="fj-home-row"'+(n===0?' data-fresh':'')+'><span class="fj-home-ring" style="--p:'+Math.round(n/6*100)+'" aria-hidden="true"><b>'+n+'</b>/6</span><div class="fj-home-copy"><small>'+(n===0?'Your Wallet is open':'Setup · '+n+' of 6 saved')+'</small><h2 id="fj-home-title">'+title+'</h2><p>'+E(sub)+'</p></div>'+(n<6?'<button type="button" class="fj-textbtn fj-home-fran" data-fj-continue>Continue with Fran</button>':'')+'</div>'
 +(forming?'<div class="fj-home-pair"><button type="button" class="fj-btn primary" data-fj-formation>'+E(fs.action)+'</button></div>':n<6?nextActions(next):'')
 +'<div class="fj-home-more"><h3 class="fj-home-sub">All six parts</h3>'+grid+'</div>'
h.querySelector('[data-fj-formation]')?.addEventListener('click',()=>window.FranFormation?.open?.())
h.querySelector('[data-fj-continue]')?.addEventListener('click',()=>resume('home'))
h.querySelectorAll('[data-fj-do]').forEach(b=>b.onclick=()=>{const k=HUBKEY[next],a=b.dataset.fjDo;metric('setup_card_action',{slot:next,action:a});if(a==='area')return hub()?.openArea?.(k,'home_card');hub()?.perform?.(k,a)})
h.querySelectorAll('[data-fj-area]').forEach(b=>b.onclick=()=>hub()?.openArea?.(HUBKEY[b.dataset.fjArea],'home_tile'))}

/* ---------- first visit: what a finished Wallet looks like ----------
   A brand-new owner (signed in, no location yet) sees an example Home, blurred and clearly labeled, with one
   centered prompt to start. A short tour is optional. Every figure in the example is fictional. */
const SAMPLE='<div class="fj-sample" aria-hidden="true" inert>'
 +'<div class="fj-sample-head"><div><small>Sample Bakery · Example store</small><h1>Good morning.</h1></div><span class="fj-sample-pills"><i class="on">✓ Point of sale</i><i class="on">✓ QuickBooks</i><i class="on">✓ Gusto</i><i>+ Insurance</i></span></div>'
 +'<div class="fj-sample-hero"><small>This week’s sales</small><strong>$18,420</strong><div class="fj-sample-strip"><span>Labor <b>24.8%</b></span><span>Cash <b>$41,200</b></span><span>Next payroll <b>Fri</b></span></div><em>Plan next week →</em></div>'
 +'<div class="fj-sample-stats"><div class="s-green"><small>Available cash</small><strong>$41,200</strong><span>3 accounts · today</span></div><div class="s-orange"><small>Labor cost</small><strong>$4,570</strong><span>Last pay period</span></div><div class="s-blue"><small>Net sales</small><strong>$73,900</strong><span>September · closed</span></div><div class="s-purple"><small>Scheduled hours</small><strong>412 h</strong><span>Next week</span></div></div>'
 +'<div class="fj-sample-rows"><div><b>Lease</b><span>Renews Mar 2029 · rent $6,200/mo</span></div><div><b>Insurance</b><span>General liability · renews Jan 14</span></div><div><b>Books</b><span>September closed · net income $8,310</span></div></div></div>'
const TOUR=[
 ['One Home for the whole business','Cash, sales and labor for each store, with the date beside every number.'],
 ['Numbers you can check','Every figure links to its source: the bank, QuickBooks, payroll or the document it came from.'],
 ['Plan labor every week','Payroll and your schedule meet sales, so next week’s plan is ready before Monday.'],
 ['Records ready when you need them','Lease, insurance and company papers in one place, with renewal dates. Share a data room with a lender in a few clicks.']]
const ROAD=['Business plan','Ownership team','Incorporate','Finance stack: bank, cards, loan','Insurance','Accounting (QuickBooks)','Payroll']
let welcomeHost=null,tourAt=-1
function welcome(){const dash=$('page-dashboard');if(!dash)return create()
 window.switchTab?.('dashboard');document.body.classList.add('fj-welcome-on')
 if(!welcomeHost){welcomeHost=document.createElement('section');welcomeHost.id='fj-welcome';welcomeHost.className='fj-welcome'}
 dash.prepend(welcomeHost);tourAt=-1;paintWelcome();metric('welcome_shown',{})}
function paintWelcome(){const w=welcomeHost;if(!w)return
 const card=tourAt<0?'<small class="fj-eyebrow">Welcome to FranWallet</small><h2 id="fj-welcome-title">This is what a finished Wallet looks like.</h2><p>Behind this card is an example Home with made-up figures. Yours fills in as you add your company, bank, books and payroll. Most owners start with the company.</p><ol class="fj-road" aria-label="Your path as a new franchisee">'+ROAD.map(r=>'<li>'+E(r)+'</li>').join('')+'</ol><div class="fj-welcome-actions"><button type="button" class="fj-btn primary" data-fj-welcome-start>Start setting up my company</button><button type="button" class="fj-btn" data-fw-tour>Take the 1-minute tour</button></div><p class="fj-home-fine">Free to start. Nothing connects, uploads or sends without your OK.</p>'
  :tourAt<TOUR.length?'<small class="fj-eyebrow">Tour · '+(tourAt+1)+' of '+TOUR.length+'</small><h2 id="fj-welcome-title">'+E(TOUR[tourAt][0])+'</h2><p>'+E(TOUR[tourAt][1])+'</p><div class="fj-dots" aria-hidden="true">'+TOUR.map((_,i)=>'<i'+(i===tourAt?' class="on"':'')+'></i>').join('')+'</div><div class="fj-welcome-actions"><button type="button" class="fj-btn primary" data-fw-tour-next>'+(tourAt===TOUR.length-1?'See where to start':'Next')+'</button><button type="button" class="fj-textbtn" data-fw-tour-skip>Skip tour</button></div>'
  :'<small class="fj-eyebrow">Your path as a new franchisee</small><h2 id="fj-welcome-title">Seven steps from signing to opening.</h2><ol class="fj-road" aria-label="Your path as a new franchisee">'+ROAD.map(r=>'<li>'+E(r)+'</li>').join('')+'</ol><p>Fran keeps your place in each one. You can do them in any order; the company comes first because the bank, landlord and payroll all ask for it.</p><div class="fj-welcome-actions"><button type="button" class="fj-btn primary" data-fj-welcome-start>Start setting up my company</button></div>'
 w.innerHTML=SAMPLE+'<div class="fj-welcome-layer"><span class="fj-sample-tag">Example Home · fictional figures</span><div class="fj-welcome-card" role="region" aria-labelledby="fj-welcome-title" tabindex="-1">'+card+'</div></div>'
 w.querySelectorAll('[data-fj-welcome-start]').forEach(b=>b.onclick=()=>{metric('welcome_start',{tour:tourAt});create()})
 w.querySelector('[data-fw-tour]')?.addEventListener('click',()=>{tourAt=0;metric('welcome_tour',{});paintWelcome()})
 w.querySelector('[data-fw-tour-next]')?.addEventListener('click',()=>{tourAt++;paintWelcome()})
 w.querySelector('[data-fw-tour-skip]')?.addEventListener('click',()=>{tourAt=TOUR.length;paintWelcome()})
 requestAnimationFrame(()=>(w.querySelector('.fj-welcome-card .primary')||w.querySelector('.fj-welcome-card'))?.focus({preventScroll:true}))}
function dropWelcome(){welcomeHost?.remove();welcomeHost=null;document.body.classList.remove('fj-welcome-on')}
/* ---------- wiring ---------- */
const orig=window.openWalletModal
if(orig){window.FRAN_JOURNEY_ORIGINAL_OPEN=orig
 window.openWalletModal=function(mode,...a){if((mode||'create')==='create')return create();return orig.call(this,mode,...a)}}
window.addEventListener('fran:location',e=>{const prev=loc?.wallet?.id;loc=e.detail;if(loc?.wallet)dropWelcome();if(prev!==loc?.wallet?.id){life=null;server=null;pending=null;lastPut=0}if(prev&&prev!==loc?.wallet?.id&&dialog?.open&&phase!=='create')dialog.close();renderWallet();showPill();renderHome()})
window.addEventListener('fran:readiness',e=>{if(e.detail?.location?.wallet?.id!==loc?.wallet?.id)return;life=e.detail.life;/* A refresh fetched just before our own save lands can carry the previous copy; keep what we just wrote. */const row=(life?.records||[]).find(r=>r.kind==='setup');if(row&&!(server&&Date.now()-lastPut<15000))server={data:row.data||{},updated_at:row.updated_at||row.created_at};renderWallet();showPill();renderHome()
 /* Back from a provider’s authorization screen: continue the conversation once per return. */
 const waiting=store().awaiting;if(waiting&&owned()&&!dialog?.open&&!pendingPlan){save({awaiting:''});setTimeout(()=>resume('return'),300)}})
/* Continue once this wallet's data arrives; if the refresh is slow, continue with the wallet just created and let the data fill in. */
window.addEventListener('fran:onboarding-created',e=>{if(!pendingPlan)return;const id=e.detail?.wallet_id,started=Date.now();const go=()=>{if(loc?.wallet?.id===id)return afterCreate();const w=typeof WALLETS!=='undefined'&&WALLETS.find(x=>x.id===id);if(w&&Date.now()-started>2500){loc={wallet:w,records:[],books:[],banks:[]};return afterCreate()}setTimeout(go,120)};go()})
window.addEventListener('fran:connector-result',()=>setTimeout(showPill,200))
window.addEventListener('fran:formation-status',()=>{if(wantHome)renderHome()})
document.addEventListener('click',()=>setTimeout(showPill,80))
const FROM_HUB={company:'entity',lease:'lease',banking:'banking',books:'accounting',payroll:'payroll',insurance:'insurance'}
window.FRAN_JOURNEY={create,resume,saved,note:(hubKey,action)=>{const slot=FROM_HUB[hubKey];if(!slot||!loc||saved(slot))return;save({last:slot})},ready:()=>loc?readyCount():0,refresh:()=>{renderWallet();showPill();renderHome()},active:()=>!!dialog?.open||!!pendingPlan||driving,state:()=>store(),
 /* Setup never opens on its own for a location that exists: the Home card carries it. Returning true tells the
    onboarding guide that setup is handled, so it doesn't open its own dialog either. */
 autoResume:()=>{if(pendingPlan||dialog?.open)return true;return owned()},
 driveOn,welcome,
 /* For the setup guide (fran-guide.js): this wallet's record, and where each part stands. */
 info:()=>loc?.wallet?{wallet:loc.wallet,life,owned:owned(),profile:profile(),pre:stage()==='preopening',formed:store().formed==='yes',people:store().people||'',status}:null,
 stateName:code=>STATE_FULL[code]||'',run:runOne,choose:(slot,status)=>{if(!SLOTS[slot]||!owned())return;if(status)mark(slot,status);else{const slots={...(store().slots||{})};delete slots[slot];save({slots});renderWallet()}renderHome()}}
})()
