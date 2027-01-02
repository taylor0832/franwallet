/* One store's current sales, hours and payroll for its Payroll page. The server adds them up from daily sales, When I Work and Gusto with the Sunday plan's own
   engine, so the page, the review and the email agree. Older weekly reports and payroll imports are used only for dates the current records do not cover. */
(function(root){'use strict';
const day=n=>v=>new Date(Date.parse(v+'T12:00:00Z')+n*864e5).toISOString().slice(0,10),number=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
const span=d=>{const start=d.period_start||String(d.date).slice(0,7)+'-01',end=d.period_end||day(-1)(day(31)(String(d.date).slice(0,7)+'-01').slice(0,7)+'-01');return {start,end};};
/** Puts the synced payroll months in place of older imports for the same dates. Every reader of saved payroll on the page then sees one current set. */
function apply(state,labor){
 const isPay=r=>r.kind==='payroll',rest=state.records.flatMap(r=>isPay(r)&&r.live?r.replaces:[r]),old=rest.filter(isPay).map(r=>({r,...span(r.data)}));
 const monthEnd=m=>day(-1)(day(31)(m.period_start).slice(0,7)+'-01'),within=(o,m)=>o.start>=m.period_start&&o.end<=monthEnd(m),touches=(o,m)=>o.start<=monthEnd(m)&&o.end>=m.period_start;
 const months=(labor.payroll_months||[]).filter(m=>old.every(o=>!touches(o,m)||within(o,m))),gone=new Set();
 const rows=months.map(m=>{const was=old.filter(o=>within(o,m)),all=k=>was.flatMap(o=>o.r.data[k]||[]);was.forEach(o=>gone.add(o.r));
  return {id:'gusto-live-'+m.period_start.slice(0,7),wallet_id:state.wallet?.id,kind:'payroll',live:true,replaces:was.map(o=>o.r),updated_at:m.synced_at,data:{date:m.period_end,period_start:m.period_start,period_end:m.period_end,partial:m.partial,provider:'Gusto',reference:'Gusto pay runs by pay date ('+m.runs+')',runs:m.runs,gross:m.gross,tips:m.tips,taxes:m.taxes,benefits:Math.round((m.employer_cost-m.gross-m.taxes)*100)/100,employer_cost:m.employer_cost,report_start:months[0].period_start,report_end:months.at(-1).period_end,hours:m.hours,overtime:m.overtime,imported_at:m.synced_at,employees:all('employees'),roles:all('roles'),source_document_ids:[...new Set(all('source_document_ids'))]}};});
 state.records=[...rest.filter(r=>!gone.has(r)),...rows].sort((a,b)=>isPay(a)&&isPay(b)?span(a.data).start.localeCompare(span(b.data).start):0);
}
/* Pay by person, for the Employees tab. */
const nameKey=v=>String(v||'').replace(/\s+/g,' ').trim().toLowerCase(),cents=v=>Math.round((v+Number.EPSILON)*100)/100;
const live=(state,year)=>(state.records||[]).filter(r=>r.kind==='payroll'&&r.live&&(!year||String(r.data.date).startsWith(String(year))));
/** Puts each person's pay from the Gusto runs into the synced months. A month counts only when its runs add up to the month's own total; the others are returned, and keep the names they had. */
function addPeople(state,runs){
 const known=new Map(),today=state.labor?.today||'',saved=new Map();
 for(const r of state.records||[])if(r.kind==='payroll')for(const o of r.live?r.replaces:[r])for(const e of o.data.employees||[])known.set(nameKey(e.name),{...known.get(nameKey(e.name)),...e});
 for(const j of runs||[])if(j?.payroll_id&&j.payday&&(!today||j.payday<=today))saved.set(j.payroll_id,j);
 const short=[];
 for(const r of live(state)){const month=r.data.period_start.slice(0,7),list=[...saved.values()].filter(j=>j.payday.slice(0,7)===month),people=new Map();if(r.data.people==='runs')continue;
  if(list.length!==r.data.runs||Math.abs(list.reduce((t,j)=>t+(number(j.gross)||0),0)-r.data.gross)>.02){short.push(month);continue;}
  for(const j of list)for(const e of j.employees||[]){const key=nameKey(e.name),v=e.values_by_type||{},was=known.get(key)||{name:String(e.name||'').replace(/\s+/g,' ').trim()},hours=over=>Object.entries(v).reduce((t,[k,x])=>/\(hours\)$/i.test(k)&&/overtime|double time/i.test(k)===over?t+(number(x)||0):t,0);known.set(key,was);
   const x=people.get(key)||{...was,gross:0,net:0,hours:0,overtime:0};x.gross=cents(x.gross+(number(v['Gross Earnings'])||0));x.net=cents(x.net+(number(v['Net Pay'])||0));x.hours=cents(x.hours+hours(false));x.overtime=cents(x.overtime+hours(true));people.set(key,x);}
  r.data.employees=[...people.values()];r.data.people='runs';}
 return short;
}
/** The last date the older reports hold names for, in a year. */
const namesThrough=(records,year)=>records.filter(r=>r.kind==='payroll').flatMap(r=>r.live?r.replaces:[r]).filter(r=>r.data.employees?.length&&String(r.data.date).startsWith(String(year))).map(r=>span(r.data).end).sort().at(-1)||null;
/** Every saved Gusto run between two pay dates. The server answers the store's owner only. */
async function readRuns(wallet,start,end){
 const {data:{session}}=await sb.auth.getSession();if(!session)throw Error('Sign in again.');const runs=[];
 for(let offset=0;offset!=null;){const r=await fetch(SUPABASE_URL+'/functions/v1/wallet-finance',{method:'POST',headers:{'Content-Type':'application/json',apikey:SUPABASE_ANON_KEY,Authorization:'Bearer '+session.access_token},body:JSON.stringify({action:'get_payroll_journal',wallet_id:wallet,start,end,offset,limit:500})});
  const answer=await r.json().catch(()=>null);if(!r.ok||!Array.isArray(answer?.data)||answer.wallet_id!==wallet)throw Object.assign(Error('Pay by person could not be loaded.'),{status:r.status});runs.push(...answer.data);offset=answer.pagination?.next_offset??null;}
 return runs;
}
/** Loads one year of pay by person for the open store, once. state.payPeople[year].status: loading, ready, owner (only the owner may see it) or failed. */
async function people(state,year,read=readRuns){
 const rows=live(state,year),got=state.payPeople??={};if(!rows.length||got[year]&&got[year].status!=='failed')return;
 const tell=x=>{got[year]=x;if(state.payPeople===got)root.dispatchEvent(new CustomEvent('fran:pay-people',{detail:state}));};tell({status:'loading'});
 try{const last=year+'-12-31',today=state.labor?.today||last,runs=await read(state.wallet.id,rows.map(r=>r.data.period_start).sort()[0],today<last?today:last);if(state.payPeople!==got)return;
  const short=addPeople(state,runs).filter(m=>m.startsWith(String(year)));tell({status:'ready',short,through:rows.map(r=>r.data.period_end).sort().at(-1)});
 }catch(e){tell({status:e.status===403?'owner':'failed'});}
}
/** The page's weeks. saved is what the older weekly reports hold; it fills only a week with no daily sales at all. */
function weeks(labor,saved){
 const was=new Map(saved.map(w=>[w.start,w]));
 return labor.weeks.map(w=>{const none=w.sales===null&&(w.missing_sales||[]).length>=6?was.get(w.start):null,use=none?.sales!=null;
  return {start:w.start,end:day(6)(w.start),sales:use?none.sales:w.sales,salesSource:use?none.salesSource:'saved daily sales',salesFinal:true,missing:use?[]:w.missing_sales||[],closed:w.closed_dates||[],hours:w.worked_hours,hoursFinal:!w.unapproved_entries,unapproved:w.unapproved_entries||0,scheduled:w.scheduled_hours,scheduledBasis:'published',percent:w.worked_hours>0?number(w.labor_percent):null,cost:number(w.labor_cost),parts:w.labor_parts,estimate:w.labor_basis!=='payroll'};});
}
/** The newest finished week with a labor percent, and what the week after it is waiting for. */
function headline(list){const last=list.at(-1),best=[...list].reverse().find(w=>w.percent!==null)||null;return {start:best?.start??null,why:!last||best===last?'':last.sales===null?'sales':!(last.hours>0)?'hours':'cost'};}
/** The Monday of the newest finished week. Stores are closed Sundays, so a week is over on Sunday, as it is in the Sunday plan. */
function lastWeek(today){const d=new Date(today+'T12:00:00Z').getUTCDay();return day(d===0?-6:-d-6)(today);}
const useful=l=>(l.weeks||[]).some(w=>w.sales!==null||w.worked_hours>0)||!!(l.payroll_months||[]).length;
let ticket=0;
async function load(state){
 const mine=++ticket;if(!state?.wallet||state.wallet.access_role||!root.FranLaborAgent)return;
 const tell=(status,labor)=>{if(mine!==ticket)return;state.labor=labor;state.laborStatus=status;root.dispatchEvent(new CustomEvent('fran:store-labor',{detail:state}));};
 state.laborStatus='loading';let timer;
 try{const labor=await Promise.race([root.FranLaborAgent.api('store_labor',{wallet_id:state.wallet.id}),new Promise((_,no)=>{timer=setTimeout(()=>no(Error('The current records took too long to load.')),30000);})]);
  if(mine!==ticket)return;if(labor?.wallet_id!==state.wallet.id)return tell('failed',null);if(!useful(labor))return tell('none',null);apply(state,labor);state.payPeople={};tell('ready',labor);
 }catch(_){tell('failed',null);}finally{clearTimeout(timer);}
}
root.addEventListener?.('fran:location',e=>{load(e.detail);});
root.FranStoreLabor={apply,addPeople,people,namesThrough,weeks,headline,lastWeek,useful,load};
})(typeof window!=='undefined'?window:globalThis);
