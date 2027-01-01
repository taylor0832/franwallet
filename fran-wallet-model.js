/* Pure, location-scoped presentation calculations. Missing is never zero. */
(function(root){'use strict';
const number=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
const sum=(rows,key)=>rows.length&&rows.every(r=>number(r[key])!==null)?rows.reduce((n,r)=>n+Number(r[key]),0):null;
const monthNames=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function monthKey(label){if(/^\d{4}-\d{2}/.test(label))return label.slice(0,7);const m=/^(\w{3})(?: \d{1,2}[–-]\d{1,2},)? (\d{4})$/.exec(label||'');return m&&monthNames.includes(m[1])?m[2]+'-'+String(monthNames.indexOf(m[1])+1).padStart(2,'0'):null;}
function finances(location,today=new Date().toISOString().slice(0,10)){
 if(location?.books?.length!==1)return [];
 const m=location.books[0].snapshot?.monthly||{},detail=location.books[0].snapshot?.pl_detail||{};
 const snapshot=location.books[0].snapshot||{};
 const quality=(label,key,i)=>{const ix=(detail.months||[]).indexOf(label),rows=detail.rows||[],missing=ix<0?[]:rows.filter(r=>r.kind==='account'&&r.depth===1&&/revenue/i.test(r.name)&&r.values?.slice(Math.max(0,ix-3),ix).some((v,j)=>number(v)>0&&number(v)>=(number(m.income?.[Math.max(0,ix-3)+j])??Infinity)*.2)&&number(r.values?.[ix])===null).map(r=>r.name),closed=!!key&&!!snapshot.book_close_date&&snapshot.book_close_date>=new Date(Date.UTC(+key?.slice(0,4),+key?.slice(5,7),0)).toISOString().slice(0,10);
 return {close_status:closed?'closed':'unconfirmed',missing_sales_accounts:missing,source_incomplete:missing.length>0||snapshot.month_status?.[key]==='open',status:missing.length?'Incomplete sales':closed?'Books closed':'Reported · close unconfirmed'};};
 const category=(name,label)=>number((detail.rows||[]).find(r=>r.kind==='summary'&&r.name===name)?.values?.[(detail.months||[]).indexOf(label)]);
 return (m.months||[]).map((label,i)=>{const key=monthKey(label),income=number(m.income?.[i]),cogs=number(m.cogs?.[i]),q=quality(label,key,i);return {...q,label,key,index:i,income,cogs,labor_in_cogs:accountLines(location,key,'Cost of Goods Sold').some(l=>/53\d\d|bakers|managers|payroll|labor/i.test(l.name)),food:category('Total 5100 Food Goods',label),labor:category('Total 5300 Cost of Labor',label),expenses:number(m.expenses?.[i]),net:number(m.net_income?.[i]),operating:number(m.net_operating_income?.[i]),gross:number(m.gross_profit?.[i])??(income!==null&&cogs!==null?income-cogs:null),start:key?(key+'-'+String(/ (\d{1,2})[–-]/.exec(label)?.[1]||1).padStart(2,'0')):null,end:key?(key+'-'+String(/[–-](\d{1,2}),/.exec(label)?.[1]||new Date(Date.UTC(+key.slice(0,4),+key.slice(5,7),0)).getUTCDate()).padStart(2,'0')):null,partial:q.source_incomplete||!key||key>=today.slice(0,7)||/ \d{1,2}[–-]\d{1,2},/.test(label)};}).filter(r=>r.key).sort((a,b)=>a.key.localeCompare(b.key));
}
/** Labels of months that are still running or whose main sales are not posted yet. */
function openMonths(books,today){return new Set(finances({books},today).filter(p=>p.partial).map(p=>p.label));}
function trailing(points,end,count=6,field='net'){const selected=points.filter(p=>p.key<=end&&!p.partial).slice(-count);if(selected.length!==count)return null;const expected=new Date(end+'-15T12:00:00Z');for(let i=count-1;i>=0;i--){if(selected[i].key!==expected.toISOString().slice(0,7))return null;expected.setUTCMonth(expected.getUTCMonth()-1);}return sum(selected,field);}
// Labor cost never includes tips. Gusto gross carries reported tips, so remove them and the
// employer cost that rides on them in the same proportion: employer cost × (gross − tips) ÷ gross.
function laborCost(r){const base=number(r.employer_cost)??(Number(r.gross)+Number(r.taxes)+Number(r.benefits)),g=number(r.gross),t=number(r.tips)||0;return t>0&&g>0&&t<g?base*(g-t)/g:base;}
function payroll(location,year){
 const all=(location?.records||[]).filter(r=>r.kind==='payroll'&&String(r.data.period_start||r.data.date).startsWith(String(year))),groups=new Map();
 const range=d=>({start:d.period_start||d.date,end:d.period_end||d.date});
 const isSummary=d=>!!d.period_start&&!!d.period_end;
 // Prefer a complete finer-grained history to overlapping cumulative reports.
 const records=all.filter(r=>{if(!isSummary(r.data))return true;const p=range(r.data),finer=all.filter(x=>x!==r&&isSummary(x.data)&&x.data.period_start>=p.start&&x.data.period_end<=p.end&&(x.data.period_start!==p.start||x.data.period_end!==p.end)).sort((a,b)=>a.data.period_start.localeCompare(b.data.period_start));let next=p.start;for(const x of finer){if(x.data.period_start!==next)continue;next=new Date(Date.parse(x.data.period_end+'T12:00:00Z')+864e5).toISOString().slice(0,10);}return next!==new Date(Date.parse(p.end+'T12:00:00Z')+864e5).toISOString().slice(0,10);});
 for(const r of records){const d=r.data,p=range(d),key=isSummary(d)?p.start+':'+p.end:String(d.date).slice(0,7);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(d);}
 const financial=finances(location),people=new Map(),roles=new Map();
 for(const {data:r}of records){for(const p of r.employees||[]){const id=p.id||p.name,prev=people.get(id)||{...p,gross:0,net:0,hours:0,overtime:0,hoursKnown:true,netKnown:true};prev.gross+=number(p.gross)||0;prev.net+=number(p.net)||0;prev.hours+=number(p.hours)||0;prev.overtime+=number(p.overtime)||0;prev.hoursKnown&&=number(p.hours)!==null;prev.netKnown&&=number(p.net)!==null;people.set(id,prev);}for(const role of r.roles||[])roles.set(role.role,(roles.get(role.role)||0)+(number(role.scheduled_hours)||0));}
 const months=[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([group,rows])=>{
  const summary=isSummary(rows[0]),start=summary?rows[0].period_start:group+'-01',end=summary?rows[0].period_end:new Date(Date.UTC(Number(group.slice(0,4)),Number(group.slice(5,7)),0)).toISOString().slice(0,10),key=summary?group:group;
  const keys=[];let cursor=start.slice(0,7);while(cursor<=end.slice(0,7)){keys.push(cursor);const d=new Date(cursor+'-15T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);cursor=d.toISOString().slice(0,7);}
  const overlap=records.some(r=>!rows.includes(r.data)&&range(r.data).start<=end&&range(r.data).end>=start);
  const exact=start.endsWith('-01')&&end===new Date(Date.UTC(Number(end.slice(0,4)),Number(end.slice(5,7)),0)).toISOString().slice(0,10),sales=keys.map(k=>financial.find(f=>f.key===k));
  const income=exact&&!overlap&&sales.every(f=>f&&!f.partial&&f.income!==null)?sum(sales,'income'):null;
  const gross=sum(rows,'gross'),taxes=sum(rows,'taxes'),benefits=sum(rows,'benefits'),cost=rows.every(r=>number(r.employer_cost)!==null||['gross','taxes','benefits'].every(k=>number(r[k])!==null))?rows.reduce((n,r)=>n+laborCost(r),0):null,providerCost=rows.every(r=>number(r.employer_cost)!==null||['gross','taxes','benefits'].every(k=>number(r[k])!==null))?rows.reduce((n,r)=>n+(number(r.employer_cost)??(Number(r.gross)+Number(r.taxes)+Number(r.benefits))),0):null,hours=rows.every(r=>number(r.total_paid_hours)!==null||(number(r.hours)!==null&&number(r.overtime)!==null))?rows.reduce((n,r)=>n+(number(r.total_paid_hours)??(Number(r.hours)+Number(r.overtime))),0):null;
  const label=keys.length===1?monthNames[Number(start.slice(5,7))-1]:keys.length===3&&[1,4,7,10].includes(Number(start.slice(5,7)))?'Q'+Math.ceil(Number(start.slice(5,7))/3):start+' – '+end;
  return {key,label,start,end,rows,gross,taxes,benefits,cost,providerCost,hours,overtime:sum(rows,'overtime'),tips:sum(rows,'tips'),scheduled:sum(rows,'scheduled_hours'),scheduledCost:sum(rows,'scheduled_labor_cost'),income,ratio:income>0&&cost!==null?cost/income*100:null,overlap,partial:rows.some(r=>r.partial)||end>=new Date().toISOString().slice(0,7)+'-01'};
 });
 const overlap=months.some(m=>m.overlap);let coveredThrough=String(year)+'-01-01',continuous=months.length>0;for(const m of months){if(m.start!==coveredThrough){continuous=false;break;}coveredThrough=new Date(Date.parse(m.end+'T12:00:00Z')+864e5).toISOString().slice(0,10);}const coverage={continuous:continuous&&!overlap,start:months[0]?.start||null,end:months.at(-1)?.end||null};
 return {records,months,coverage,people:[...people.values()].sort((a,b)=>b.gross-a.gross),roles:[...roles].sort((a,b)=>b[1]-a[1]),cost:overlap?null:sum(months,'cost'),hours:overlap?null:sum(months,'hours'),gross:overlap?null:sum(months,'gross'),taxes:overlap?null:sum(months,'taxes')};
}
function accountLines(location,key,group){
 const detail=location?.books?.[0]?.snapshot?.pl_detail||{},ix=(detail.months||[]).findIndex(l=>monthKey(l)===key),rows=detail.rows||[];
 if(ix<0)return [];
 const start=rows.findIndex(r=>r.kind==='section'&&(r.name===group||r.name.replace(/^\d+\s+/,'')===group));
 if(start<0)return [];const depth=rows[start].depth,selected=[];
 for(let j=start+1;j<rows.length;j++){const row=rows[j];if(row.depth<=depth)break;if(row.kind==='account')selected.push({name:row.name,value:number(row.values?.[ix]),depth:row.depth});}
 return selected;
}
function reconcileLabor(location,key){
 const book=finances(location).find(p=>p.key===key),pay=payroll(location,key.slice(0,4)).months.find(p=>p.start===key+'-01'&&p.end===new Date(Date.UTC(+key.slice(0,4),+key.slice(5,7),0)).toISOString().slice(0,10));
 const lines=accountLines(location,key,'Cost of Labor'),nonPayroll=lines.filter(l=>/fulfillment|drive fees/i.test(l.name)),extra=nonPayroll.length&&nonPayroll.every(l=>l.value!==null)?nonPayroll.reduce((s,l)=>s+l.value,0):0;
 const raw=book?.labor!=null&&pay?.cost!=null?book.labor-pay.cost:null;
 return {book,pay,lines,nonPayroll,extra,raw,difference:raw===null?null:raw-extra,status:book?.close_status==='closed'&&raw!==null&&Math.abs(raw-extra)<.02?'Reconciled':'Needs review'};
}
function scheduling(location,year){
 const sources=(location?.records||[]).filter(r=>r.kind==='document'&&r.data.schedule_summary&&(String(r.data.schedule_summary.start||'').startsWith(String(year))||String(r.data.schedule_summary.end||'').startsWith(String(year)))).sort((a,b)=>String(b.data.imported_at||b.updated_at||'').localeCompare(String(a.data.imported_at||a.updated_at||'')));
 if(!sources.length)return null;
 const latest=sources[0],d=latest.data.schedule_summary,base={document_id:latest.id,imported_at:latest.data.imported_at||latest.updated_at,provider:latest.data.provider||'When I Work',basis:'scheduled shift date',roles:d.roles||[]};
 // Each export is a dated snapshot. Merge by shift date: a newer export replaces every date inside its own
 // range, older exports fill dates it does not cover, and no date is ever counted twice.
 const dated=sources.filter(r=>Array.isArray(r.data.schedule_summary.days)&&r.data.schedule_summary.start&&r.data.schedule_summary.end);
 // Exports without daily detail cannot be merged safely; use them only when nothing dated exists.
 if(dated.length<=1){const one=dated[0]||latest,x=one.data.schedule_summary;return {...base,document_id:one.id,imported_at:one.data.imported_at||one.updated_at,start:x.start,end:x.end,hours:number(x.hours),shifts:number(x.shifts),cost:number(x.cost),months:x.months||[],days:x.days||[]};}
 const days=new Map(),covered=[];
 for(const r of dated){const x=r.data.schedule_summary,inside=date=>covered.some(c=>date>=c.start&&date<=c.end);for(const day of x.days)if(!inside(day.date)&&!days.has(day.date))days.set(day.date,{date:day.date,hours:number(day.hours)||0,shifts:number(day.shifts)||0,published_hours:number(day.published_hours)});covered.push({start:x.start,end:x.end});}
 const list=[...days.values()].sort((a,b)=>a.date.localeCompare(b.date)).filter(x=>x.date.startsWith(String(year))),months=new Map();
 for(const x of list){const k=x.date.slice(0,7),m=months.get(k)||{key:k,hours:0,shifts:0,published_hours:0};m.hours=Math.round((m.hours+x.hours)*100)/100;m.shifts+=x.shifts;m.published_hours=x.published_hours===null||m.published_hours===null?null:Math.round((m.published_hours+x.published_hours)*100)/100;months.set(k,m);}
 const start=dated.map(r=>r.data.schedule_summary.start).sort()[0],stop=dated.map(r=>r.data.schedule_summary.end).sort().at(-1);
 // Continuous coverage only: a gap between exports ends the merged range at the gap.
 let end=start;for(const c of [...covered].sort((a,b)=>a.start.localeCompare(b.start))){if(c.start<=new Date(Date.parse(end+'T12:00:00Z')+864e5).toISOString().slice(0,10)&&c.end>end)end=c.end;}
 return {...base,start:start<String(year)+'-01-01'?String(year)+'-01-01':start,end:end>stop?stop:end,hours:Math.round(list.reduce((n,x)=>n+x.hours,0)*100)/100,shifts:list.reduce((n,x)=>n+x.shifts,0),cost:null,months:[...months.values()],days:list,sources:dated.length};
}
function policyStatus(d,today=new Date().toISOString().slice(0,10)){if(!d.expiration||!d.effective)return {label:'Dates needed',tone:'notice'};if(d.effective>today)return {label:'Starts '+d.effective,tone:'notice'};const days=Math.ceil((Date.parse(d.expiration+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/864e5);return {label:days<=0?'Term ended':days<=60?'Renews in '+days+' days':'In policy term',tone:days<=0?'danger':days<=60?'notice':'good',days};}
function accounts(location){return (location?.banks||[]).flatMap(b=>(b.accounts||[]).map(a=>({...a,institution:b.institution,synced:b.last_synced})));}
// A matching label and last four are a review signal, not proof of identity.
function bankReview(location){const groups=new Map();(location?.banks||[]).forEach((b,i)=>(b.accounts||[]).forEach(a=>{if(!a.mask||!b.institution)return;const key=[b.institution,a.mask,a.name||'',a.type||''].join('|').toLowerCase();const g=groups.get(key)||[];g.push({connection:b.item_id||i,institution:b.institution,name:a.name,mask:a.mask});groups.set(key,g)}));return [...groups.values()].filter(g=>new Set(g.map(a=>a.connection)).size>1);}
function cash(location){if(bankReview(location).length)return null;const a=accounts(location).filter(a=>['depository','checking','savings','cash management'].includes(a.type));return a.length&&a.every(a=>number(a.available)!==null)?a.reduce((n,a)=>n+Number(a.available),0):null;}
function readiness(location,life,today=new Date().toISOString().slice(0,10)){
 const rows=location?.records||[],docs=rows.filter(r=>r.kind==='document'),entity=(life?.records||[]).find(r=>r.kind==='entity')?.data||{},owners=Array.isArray(entity.owners)?entity.owners.filter(o=>o?.name):[],complete=finances(location,today).filter(p=>!p.partial),bankAccounts=accounts(location),pay=rows.filter(r=>r.kind==='payroll'),debts=rows.filter(r=>r.kind==='debt'),noDebt=rows.some(r=>r.kind==='debt_status'&&r.data.no_debt),policy=docs.filter(r=>r.data.document_type==='insurance_policy'&&r.data.record_status!=='historical'),has=name=>docs.some(r=>name.test([r.data.name,r.data.document_type,r.data.category].join(' '))),latestPay=pay.map(r=>String(r.data.date||r.data.period_end||'').slice(0,10)).filter(Boolean).sort().at(-1),latestBank=(location?.banks||[]).map(b=>String(b.last_synced||'').slice(0,10)).filter(Boolean).sort()[0],days=date=>date?Math.floor((Date.parse(today+'T00:00:00Z')-Date.parse(date+'T00:00:00Z'))/864e5):Infinity;
 const signal=(id,title,status,detail,route)=>({id,title,status,detail,route});
 const monthAge=key=>{if(!/^\d{4}-\d{2}$/.test(key||''))return Infinity;const [y,m]=key.split('-').map(Number),[ty,tm]=today.slice(0,7).split('-').map(Number);return (ty-y)*12+(tm-m);};
 const latestFinancial=complete.at(-1)?.key,financialCurrent=location?.books?.length===1&&complete.length>=6&&monthAge(latestFinancial)<=2;
 const policyStates=policy.map(r=>policyStatus(r.data,today)),policyActive=policy.length&&policyStates.every(s=>s.tone==='good'||(s.tone==='notice'&&/^Renews in/.test(s.label))),policyReviewed=policy.length&&policy.every(r=>!['incomplete','awaiting_review'].includes(r.data.extraction_status)&&r.data.named_insured_status!=='awaiting_review');
 const identityFields=[entity.name,entity.entity_type,entity.jurisdiction,entity.ein,entity.physical_address,entity.mailing_address],identityKnown=identityFields.filter(Boolean).length;
 const payCoverage=payroll(location,today.slice(0,4)).coverage;
 const tenancyReview=docs.find(r=>r.data.current_tenancy_status==='awaiting_assignment_review');
 const signals=[
  signal('identity','Business identity',identityKnown===identityFields.length?'current':entity.name?'review':'missing',identityKnown===identityFields.length?'Legal name, EIN and addresses are recorded.':identityKnown+' of '+identityFields.length+' core identity fields are recorded.','entity'),
  signal('ownership','Ownership & authority',owners.length&&owners.every(o=>number(o.percentage)!==null)?'current':owners.length?'review':'missing',owners.length?(owners.length+' current owner'+(owners.length===1?'':'s')+' recorded'+(owners.every(o=>number(o.percentage)!==null)?' with interests.':' · interests need confirmation.')):'Current owners are not recorded.','entity'),
  signal('financials','Financial performance',financialCurrent?'current':location?.books?.length?'review':'missing',location?.books?.length===1?(complete.length+' complete reported month'+(complete.length===1?'':'s')+' available'+(latestFinancial?' · latest '+latestFinancial+(monthAge(latestFinancial)>2?' needs refresh.':'.'):'.')):'A location-level books connection is needed.','books'),
  signal('cash','Cash evidence',bankAccounts.length&&!bankReview(location).length&&days(latestBank)<=7?'current':bankAccounts.length?'review':'missing',bankReview(location).length?'Possible duplicate bank connections need review before using a combined balance.':bankAccounts.length?(bankAccounts.length+' account'+(bankAccounts.length===1?'':'s')+' connected · last sync '+(latestBank||'not recorded')+'.'):'No bank account is assigned to this wallet.','banking'),
  signal('payroll','Payroll continuity',pay.length&&payCoverage.continuous&&days(latestPay)<=45?'current':pay.length?'review':'missing',pay.length?((payCoverage.continuous?'Continuous YTD reports':'Review report coverage')+' · through '+(payCoverage.end||latestPay||'not recorded')+'.'):'No payroll summaries are saved.','payroll'),
  signal('debt','Debt schedule',noDebt||debts.length&&debts.every(r=>number(r.data.balance)!==null&&r.data.maturity)?'current':debts.length?'review':'missing',noDebt?'No debt is owner-confirmed.':debts.length?(debts.length+' loan'+(debts.length===1?'':'s')+' recorded'+(debts.every(r=>number(r.data.balance)!==null&&r.data.maturity)?' with balance and maturity.':' · terms need confirmation.')):'Debt status is not confirmed.','debt'),
  signal('premises','Premises & franchise',tenancyReview?'review':has(/lease/i)&&has(/franchise|fdd/i)?'current':has(/lease|franchise|fdd/i)?'review':'missing',tenancyReview?'Lease names a predecessor tenant. Current entity assignment or landlord consent needs review.':has(/lease/i)&&has(/franchise|fdd/i)?'Lease and franchise records are attached.':'Attach or review both the lease and franchise records.','documents'),
  signal('insurance','Insurance evidence',policyActive&&policyReviewed?'current':policy.length?'review':'missing',policy.length?(policy.length+' polic'+(policy.length===1?'y':'ies')+' on file'+(!policyActive?' · term status needs review.':!policyReviewed?' · extraction or named insured needs review.':'.')):'No current policy is identified.','insurance')
 ];
 const current=signals.filter(s=>s.status==='current').length,score=Math.round(current/signals.length*100);
 return {score,current,total:signals.length,signals,next:signals.filter(s=>s.status!=='current').slice(0,3),label:score>=88?'Ready to package':score>=63?'Building the packet':score>=38?'Building the record':'Getting started',note:'Evidence preparation score, not creditworthiness or lender approval.'};
}
function priorities(location,life,today=new Date().toISOString().slice(0,10)){
 const items=[],money=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(v),rows=location?.records||[],points=finances(location,today).filter(p=>!p.partial),last=points.at(-1),six=last?trailing(points,last.key):null;
 if(six!==null&&six<0)items.push({id:'profit-'+last.key,service:'books',rank:80,title:'Explain the six-month loss',period:points.filter(p=>p.key<=last.key).slice(-6)[0].label+' – '+last.label,source:'QuickBooks monthly reports',finding:money(Math.abs(six))+' net loss across six consecutive reported months.',uncertainty:'Calendar-complete reports are not necessarily reconciled or closed.',outcome:'A reviewed explanation of sales, cost of goods and operating expenses, with an agreed next action.',action:'finance'});
 for(const r of rows.filter(r=>r.kind==='debt'&&r.data.maturity)){
 const d=r.data,days=Math.ceil((Date.parse(d.maturity)-Date.parse(today))/86400000);if(days>180)continue;
 items.push({id:'debt-'+r.id,service:'debt',rank:days<30?100:70,title:days<0?'Confirm the loan’s maturity outcome':'Prepare for loan maturity',period:d.maturity,source:'Owner-recorded debt schedule · balance as of '+(d.as_of||'unknown'),finding:(d.lender||'Recorded loan')+' matures '+d.maturity+(number(d.balance)!==null?' with '+money(d.balance)+' recorded balance.':'.'),uncertainty:'The recorded balance may differ from a current payoff statement.',outcome:'A confirmed payoff statement and a documented repayment or financing plan.',action:'debt'});}
 for(const r of (life?.records||[]).filter(r=>r.kind==='compliance'&&!['complete','completed'].includes(r.data.status)&&r.data.due)){
 const d=r.data,days=Math.ceil((Date.parse(d.due)-Date.parse(today))/86400000);if(days>45||/loan|maturity/i.test(d.title))continue;
 items.push({id:'deadline-'+r.id,service:/insurance|policy/i.test(d.title)?'insurance':'entity',rank:days<7?95:75,title:d.title,period:d.due,source:d.source||'Saved deadline',finding:days<0?'Recorded due date has passed. Confirm the outcome.':'Recorded due date is '+days+' days away.',uncertainty:'A saved reminder does not establish the legal requirement or filing status.',outcome:'Confirmation of the requirement and the completed filing or supporting record.',action:'task',recordId:r.id});}
 const goal=(location?.goals||[]).find(g=>g.metric==='labor_percent');
 if(goal){const data=payroll(location,today.slice(0,4)),month=data.months.filter(m=>m.key<today.slice(0,7)&&!m.partial&&m.ratio!==null).at(-1);if(month&&month.ratio>number(goal.target))items.push({id:'labor-'+month.key,service:'payroll',rank:65,title:'Review labor above your target',period:month.key,source:'Imported payroll / QuickBooks sales',finding:month.ratio.toFixed(1)+'% employer payroll cost versus your '+goal.target+'% target.',uncertainty:'Pay-date timing and incomplete imports can affect this comparison.',outcome:'A reconciled comparison and a staffing action appropriate to your business.',action:'payroll',month:month.key});}
 const policyConflict=rows.find(r=>r.kind==='document'&&r.data.document_type==='insurance_policy'&&r.data.named_insured_status==='awaiting_review');
 if(policyConflict){const d=policyConflict.data;items.push({id:'policy-name-'+policyConflict.id,service:'insurance',rank:98,title:'Confirm the policy’s named insured',period:[d.effective,d.expiration].filter(Boolean).join(' – ')||'Current policy term',source:d.name||'Saved insurance policy',finding:d.named_insured_review_note||('The policy names '+(d.named_insured||'an entity that needs review')+'.'),uncertainty:'A name mismatch can affect how the policy applies. Only the insurance carrier or licensed representative can confirm or correct it.',outcome:'Written confirmation of the correct named insured and a corrected policy or endorsement saved to this wallet.',action:'insurance',recordId:policyConflict.id});}
 return items.sort((a,b)=>b.rank-a.rank||a.id.localeCompare(b.id));
}
function percentOfSales(value,period){const v=number(value),sales=number(period?.income);return v===null||sales===null||sales<=0||period?.partial||period?.source_incomplete?null:v/sales*100;}
/** Payments nobody has looked at yet: posted, not marked reviewed and not already in QuickBooks. Finance and Home count them the same way. */
const toReview=ledger=>(ledger?.transactions||[]).filter(t=>!t.pending&&!t.reviewed&&!t.accounting_synced).length;
const api={toReview,laborCost,percentOfSales,accountLines,reconcileLabor,number,sum,monthKey,finances,openMonths,trailing,payroll,scheduling,policyStatus,accounts,bankReview,cash,readiness,priorities};root.FranWalletModel=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
