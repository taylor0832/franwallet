// Public, no-auth scenario calculator. Pure math; no employee data, network or provider writes.
const fields = { weekly_net_sales:[0,1e8], target_percent:[0,100], loaded_hourly_cost:[0.01,1000], weekly_fixed_labor:[0,1e7], minimum_coverage_hours:[0,10000], planned_hours:[0,10000] };
const money=n=>Math.round((n+Number.EPSILON)*100)/100;
const down=n=>Math.floor(n*2+1e-9)/2;
export function planFirstWeek(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Enter a weekly scenario.');
  for(const k of Object.keys(input))if(!Object.hasOwn(fields,k))throw Error('Unexpected field: '+k);
  for(const [k,[lo,hi]] of Object.entries(fields)){
    if(k==='planned_hours'&&!Object.hasOwn(input,k))continue;
    const v=input[k];if(typeof v!=='number'||!Number.isFinite(v)||v<lo||v>hi)throw Error('Enter a valid '+k.replaceAll('_',' ')+'.');
  }
  const {weekly_net_sales:s,target_percent:t,loaded_hourly_cost:r,weekly_fixed_labor:f,minimum_coverage_hours:m,planned_hours:p}=input;
  const target=money(s*t/100), capacity=down(Math.max(0,target-f)/r);
  const floorCost=money(f+m*r), floorGap=money(Math.max(0,floorCost-target));
  const plannedCost=p===undefined?null:money(f+p*r);
  return {type:'illustrative_weekly_scenario',target_labor_dollars:target,affordable_variable_hours:capacity,
    minimum_coverage_hours:m,minimum_coverage_cost:floorCost,minimum_coverage_gap:floorGap,
    calculated_variable_hours:Math.max(m,capacity),coverage_conflict:floorGap>0,
    planned_cost:plannedCost,planned_labor_percent:plannedCost===null||s===0?null:money(plannedCost/s*100),
    planned_budget_variance:plannedCost===null?null:money(plannedCost-target),
    review_required:floorGap>0||s===0||(p!==undefined&&p<m),
    limitation:'Planning estimate only; variable paid hours exclude fixed salaried hours/costs. The entered floor is not validated coverage or legal compliance. Do not cut below coverage or publish a schedule based on this calculation. Verify actual wage, employer burden, overtime, breaks and role coverage separately.',
    next_step:floorGap>0?'Review sales assumptions, costs and staffing coverage before approving a schedule.':'Review day-by-day opening, closing, skill coverage and availability before drafting shifts.',
    optional_save_url:'https://franwallet.com/wallet.html?intent=new&campaign=fran_launch'};
}
export const firstWeekTool={name:'franchise_first_week_labor_plan',title:'Estimate a new franchise’s first-week labor budget',
 description:'Use when a new franchise or small-business owner asks how many variable paid staff hours they can afford for a projected week, or whether their planned staffing fits a labor budget. Ask for missing assumptions; do not choose a labor target or coverage floor. Not for actual payroll, compliance, employee scheduling or payroll submission.',
 inputSchema:{type:'object',additionalProperties:false,required:Object.keys(fields).filter(k=>k!=='planned_hours'),properties:Object.fromEntries(Object.entries(fields).map(([k,[minimum,maximum]])=>[k,{type:'number',minimum,maximum,description:({weekly_net_sales:'Projected weekly net sales in USD',target_percent:'Owner-selected all-in labor percentage (0–100)',loaded_hourly_cost:'USD per variable paid hour including employer burden; no double counting',weekly_fixed_labor:'Weekly fixed labor cost in USD, excluding variable payroll',minimum_coverage_hours:'Owner-entered variable paid hours floor, not a validated staffing plan',planned_hours:'Optional draft variable paid hours, excludes fixed salaried hours'})[k]}]))},
 annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},securitySchemes:[{type:'noauth'}],_meta:{securitySchemes:[{type:'noauth'}]}};
