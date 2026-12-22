import {planFirstWeek,firstWeekTool} from '../labor-planner.mjs';
// Pure calculations/planning only. No data storage, network, credentials or provider actions.
const STATES = new Set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '));
const amount = (v,k) => { if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>1e9) throw new Error('Invalid '+k); return v; };
const enumValue = (v,k,allowed) => {if(!allowed.includes(v))throw new Error('Invalid '+k);return v;};
const state = v => {if(!STATES.has(v))throw new Error('Select a US state or DC');return v;};
const obj = x => {if(!x||typeof x!=='object'||Array.isArray(x))throw new Error('Invalid inputs');return x;};
const keys = (x,allowed) => {for(const k of Object.keys(x))if(!allowed.includes(k))throw new Error('Unexpected input: '+k);};
const round = x=>Math.round(x*100)/100;
const start = 'https://franwallet.com/wallet.html';
export function launchPlan(input){
 const x=obj(input);keys(x,['operating_state','entity_status','locations','ownership_status']);
 const jurisdiction=state(x.operating_state);
 const entity=enumValue(x.entity_status,'entity_status',['new','existing','unsure']);
 const ownership=enumValue(x.ownership_status,'ownership_status',['known','unsure']);
 if(!Number.isInteger(x.locations)||x.locations<1||x.locations>1000)throw Error('Invalid locations');
 const review=[];
 if(entity==='existing')review.push('Confirm whether your existing entity is appropriate for the new location and whether registration is needed in its operating state.');
 if(entity==='unsure')review.push('Confirm whether a legal entity already exists before preparing a filing.');
 if(ownership==='unsure')review.push('Confirm ownership and management authority with an attorney or accountant.');
 return {journey:'launch',operating_state:jurisdiction,locations:x.locations,
 next_actions:['Confirm franchise agreement, lease and lender requirements against the entity details.','Confirm legal structure, owners, formation jurisdiction and registered-agent needs with advisers.','Prepare an opening checklist for applicable registrations, banking, insurance, payroll, accounting and permits.'],
 review,filing_status:'not_submitted',provider_status:'not_verified',
 limitation:'Planning checklist, not a filing or legal/tax determination. Verify current state requirements and provider quote before approval.',
 sources:['https://www.irs.gov/businesses/small-businesses-self-employed/business-structures','https://www.irs.gov/businesses/small-businesses-self-employed/get-an-employer-identification-number'],
 optional_save_url:start+'?intent=new&campaign=fran_launch'};
}
export function operatingCheck(input){
 const x=obj(input), items=['labor','cogs','rent','royalties','marketing','other_operating_cost'];
 keys(x,['period','net_sales',...items,'debt_service']);
 const period=enumValue(x.period,'period',['week','month','quarter','year']);
 const revenue=amount(x.net_sales,'net_sales');
 const missing=items.filter(k=>x[k]===undefined);
 const costs={};for(const k of items)if(x[k]!==undefined)costs[k]=amount(x[k],k);
 const ratios=Object.fromEntries(Object.entries(costs).map(([k,v])=>[k,revenue>0?round(v/revenue*100):null]));
 const debt=x.debt_service===undefined?null:amount(x.debt_service,'debt_service');
 const operating=missing.length?null:round(revenue-Object.values(costs).reduce((a,b)=>a+b,0));
 return {journey:'operate',period,net_sales:revenue,expense_ratios_percent:ratios,missing_inputs:missing,
 simplified_operating_result:operating,operating_margin_percent:operating!==null&&revenue>0?round(operating/revenue*100):null,
 after_debt_service_scenario:operating!==null&&debt!==null?round(operating-debt):null,
 limitation:'USD amounts from the same period. Labor includes employer burden; costs must not overlap. Simplified pre-tax operating calculation, not verified earnings, EBITDA, cash flow or financing eligibility. No industry benchmark assumed.',
 optional_save_url:start+'?intent=existing&campaign=fran_operate'};
}
export function exitPlan(input){
 const x=obj(input);keys(x,['operating_state','scope','other_active_locations','obligations','owner_authority']);
 const jurisdiction=state(x.operating_state);
 const scope=enumValue(x.scope,'scope',['location_only','entire_entity','sale','unsure']);
 const remaining=enumValue(x.other_active_locations,'other_active_locations',['yes','no','unsure']);
 const authority=enumValue(x.owner_authority,'owner_authority',['confirmed','unconfirmed']);
 const obligations=enumValue(x.obligations,'obligations',['present','none_reported','unknown']);
 const review=['Review franchise notices/transfer, lease, lender agreements and personal guarantees.','Plan employee obligations, final payroll, accounting and tax filings.','Organize assets, permits, insurance, records and written evidence of obligations.'];
 if(scope==='location_only'||remaining==='yes')review.unshift('Do not dissolve a shared legal entity merely because one location closes.');
 if(scope==='sale')review.unshift('Review transaction and transfer terms with appropriate advisers; sale is not automatically dissolution.');
 if(scope==='unsure'||remaining==='unsure'||authority==='unconfirmed'||obligations!=='none_reported')review.push('Resolve scope, authority and outstanding obligations with qualified legal/accounting advisers before filing.');
 return {journey:'exit',operating_state:jurisdiction,scope,other_active_locations:remaining,next_actions:review,
 entity_dissolution:'not_authorized',provider_dissolution_capability:'unverified',
 limitation:'Planning only. Closing a location does not terminate contracts, debt or guarantees. No filing, account cancellation or legal determination has been made.',
 sources:['https://www.irs.gov/businesses/small-businesses-self-employed/closing-a-business'],
 optional_save_url:start+'?intent=existing&campaign=fran_exit'};
}
export const definitions=[
 {name:'franchise_launch_plan',title:'Plan a franchise opening',description:'Use when someone is opening or expanding a US franchise and wants a practical setup checklist. Does not choose a legal structure, create an entity, submit filings, or quote Northwest services.',inputSchema:{type:'object',additionalProperties:false,required:['operating_state','entity_status','locations','ownership_status'],properties:{operating_state:{type:'string',enum:[...STATES]},entity_status:{type:'string',enum:['new','existing','unsure']},locations:{type:'integer',minimum:1,maximum:1000},ownership_status:{type:'string',enum:['known','unsure']}}}},
 {name:'franchise_operating_check',title:'Calculate franchise operating costs and margins',description:'Use when a franchise owner supplies same-period net sales and operating costs to calculate labor ratios and simplified margin. Do not use for verified account records, loan approval, tax advice or investment decisions.',inputSchema:{type:'object',additionalProperties:false,required:['period','net_sales'],properties:{period:{type:'string',enum:['week','month','quarter','year']},...Object.fromEntries(['net_sales','labor','cogs','rent','royalties','marketing','other_operating_cost','debt_service'].map(k=>[k,{type:'number',minimum:0,maximum:1e9}]))}}},
 {name:'franchise_exit_plan',title:'Plan a franchise location closure or business wind-down',description:'Use when an owner considers closing a US franchise location, dissolving its entity, or selling it and needs a preparatory checklist. Does not dissolve an entity, release liabilities, cancel accounts or provide legal advice.',inputSchema:{type:'object',additionalProperties:false,required:['operating_state','scope','other_active_locations','obligations','owner_authority'],properties:{operating_state:{type:'string',enum:[...STATES]},scope:{type:'string',enum:['location_only','entire_entity','sale','unsure']},other_active_locations:{type:'string',enum:['yes','no','unsure']},obligations:{type:'string',enum:['present','none_reported','unknown']},owner_authority:{type:'string',enum:['confirmed','unconfirmed']}}}}
,firstWeekTool].map(d=>({...d,annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false},securitySchemes:[{type:'noauth'}],_meta:{securitySchemes:[{type:'noauth'}]}}));
const handlers={franchise_launch_plan:launchPlan,franchise_operating_check:operatingCheck,franchise_exit_plan:exitPlan,franchise_first_week_labor_plan:planFirstWeek};
export function callPublicTool(name,args){if(!Object.hasOwn(handlers,name))throw Error('Unknown public tool');return handlers[name](args);}
