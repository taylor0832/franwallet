import {planFirstWeek} from './labor-planner.mjs';
const form=document.getElementById('first-week-labor');
const results=document.getElementById('first-week-results');
if(form&&results){
 const labels={weekly_net_sales:10000,target_percent:25,loaded_hourly_cost:20,weekly_fixed_labor:500,minimum_coverage_hours:90,planned_hours:110};
 const usd=v=>Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(v);
 function run(){if(!form.reportValidity())return;try{
  const input={};for(const [k,v] of new FormData(form)){if(v!=='')input[k]=Number(v);}
  const r=planFirstWeek(input);
  results.replaceChildren();
  const title=document.createElement('h3');title.textContent=r.coverage_conflict?'Your coverage floor exceeds the budget':'Your first-week planning estimate';results.append(title);
  const list=document.createElement('dl');[['Budget',usd(r.target_labor_dollars)],['Affordable variable paid hours',r.affordable_variable_hours+' h'],['Minimum coverage cost',usd(r.minimum_coverage_cost)],['Floor over budget',usd(r.minimum_coverage_gap)],['Draft labor cost',r.planned_cost===null?'Not entered':usd(r.planned_cost)],['Draft labor share',r.planned_labor_percent===null?'Unknown':r.planned_labor_percent+'%']].forEach(([k,v])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=v;list.append(dt,dd);});results.append(list);
  for(const s of [r.next_step,r.limitation]){const p=document.createElement('p');p.textContent=s;results.append(p);}
 }catch(e){results.textContent=e.message;}}
 form.addEventListener('submit',e=>{e.preventDefault();run();});
 form.querySelector('[data-example]').addEventListener('click',()=>{Object.entries(labels).forEach(([k,v])=>form.elements[k].value=v);run();});
}
