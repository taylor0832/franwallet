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
/** The page's weeks. saved is what the older weekly reports hold; it fills only a week with no daily sales at all. */
function weeks(labor,saved){
 const was=new Map(saved.map(w=>[w.start,w]));
 return labor.weeks.map(w=>{const none=w.sales===null&&(w.missing_sales||[]).length>=6?was.get(w.start):null,use=none?.sales!=null;
  return {start:w.start,end:day(6)(w.start),sales:use?none.sales:w.sales,salesSource:use?none.salesSource:'saved daily sales',salesFinal:true,missing:use?[]:w.missing_sales||[],closed:w.closed_dates||[],hours:w.worked_hours,hoursFinal:!w.unapproved_entries,unapproved:w.unapproved_entries||0,scheduled:w.scheduled_hours,scheduledBasis:'published',percent:w.worked_hours>0?number(w.labor_percent):null,cost:number(w.labor_cost),parts:w.labor_parts,estimate:w.labor_basis!=='payroll'};});
}
/** The newest finished week with a labor percent, and what the week after it is waiting for. */
function headline(list){const last=list.at(-1),best=[...list].reverse().find(w=>w.percent!==null)||null;return {start:best?.start??null,why:!last||best===last?'':last.sales===null?'sales':!(last.hours>0)?'hours':'cost'};}
const useful=l=>(l.weeks||[]).some(w=>w.sales!==null||w.worked_hours>0)||!!(l.payroll_months||[]).length;
let ticket=0;
async function load(state){
 const mine=++ticket;if(!state?.wallet||state.wallet.access_role||!root.FranLaborAgent)return;
 const tell=(status,labor)=>{if(mine!==ticket)return;state.labor=labor;state.laborStatus=status;root.dispatchEvent(new CustomEvent('fran:store-labor',{detail:state}));};
 state.laborStatus='loading';let timer;
 try{const labor=await Promise.race([root.FranLaborAgent.api('store_labor',{wallet_id:state.wallet.id}),new Promise((_,no)=>{timer=setTimeout(()=>no(Error('The current records took too long to load.')),30000);})]);
  if(mine!==ticket||labor.wallet_id!==state.wallet.id)return;if(!useful(labor))return tell('none',null);apply(state,labor);tell('ready',labor);
 }catch(_){tell('failed',null);}finally{clearTimeout(timer);}
}
root.addEventListener?.('fran:location',e=>{load(e.detail);});
root.FranStoreLabor={apply,weeks,headline,useful,load};
})(typeof window!=='undefined'?window:globalThis);
