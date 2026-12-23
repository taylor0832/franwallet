import test from 'node:test';
import assert from 'node:assert/strict';
import {launchPlan,operatingCheck,exitPlan,definitions,callPublicTool} from '../mcp/public-assessments.mjs';
const launch={operating_state:'UT',entity_status:'new',locations:1,ownership_status:'known'};
const exit={operating_state:'CA',scope:'location_only',other_active_locations:'yes',obligations:'present',owner_authority:'confirmed'};
const op={period:'month',net_sales:50000,labor:12500,cogs:15000,rent:4000,royalties:3000,marketing:1000,other_operating_cost:4000,debt_service:2000};
test('four distinct noauth read-only tools',()=>{assert.equal(definitions.length,4);for(const d of definitions){assert.equal(d.annotations.readOnlyHint,true);assert.equal(d.securitySchemes[0].type,'noauth');assert.equal(d.inputSchema.additionalProperties,false);}});
test('new franchise plan never files',()=>{assert.equal(launchPlan(launch).filing_status,'not_submitted');});
test('unknown ownership review',()=>{assert.ok(launchPlan({...launch,ownership_status:'unsure'}).review.length);});
test('existing entity review',()=>{assert.ok(launchPlan({...launch,entity_status:'existing'}).review.length);});
test('reject unsupported state',()=>assert.throws(()=>launchPlan({...launch,operating_state:'XX'})));
test('reject unexpected sensitive data',()=>assert.throws(()=>launchPlan({...launch,ssn:'synthetic'})));
test('correct operating arithmetic',()=>{let r=operatingCheck(op);assert.equal(r.expense_ratios_percent.labor,25);assert.equal(r.simplified_operating_result,10500);assert.equal(r.after_debt_service_scenario,8500);assert.equal(r.operating_margin_percent,21);});
test('missing costs are not assumed zero',()=>{let r=operatingCheck({period:'week',net_sales:10000,labor:2500});assert.equal(r.simplified_operating_result,null);assert.equal(r.missing_inputs.length,5);assert.equal(r.expense_ratios_percent.labor,25);});
test('zero revenue avoids divide by zero',()=>assert.equal(operatingCheck({...op,net_sales:0}).expense_ratios_percent.labor,null));
test('reject invalid amounts',()=>{for(const n of [-1,Infinity,NaN,'100'])assert.throws(()=>operatingCheck({...op,labor:n}));});
test('zero expense is accepted explicitly',()=>assert.equal(operatingCheck({...op,labor:0}).expense_ratios_percent.labor,0));
test('shared entity closure stays blocked',()=>{let r=exitPlan(exit);assert.match(r.next_actions[0],/Do not dissolve/);assert.equal(r.entity_dissolution,'not_authorized');});
test('uncertain closure routes to advisor',()=>assert.ok(exitPlan({...exit,scope:'unsure',owner_authority:'unconfirmed'}).next_actions.some(a=>a.includes('advisers'))));
test('sale distinguished from dissolution',()=>assert.ok(exitPlan({...exit,scope:'sale'}).next_actions.some(a=>a.includes('transfer'))));
test('unknown private tool is not callable',()=>assert.throws(()=>callPublicTool('get_wallet_summary',{})));
test('prototype properties cannot invoke tools',()=>assert.throws(()=>callPublicTool('constructor',{})));
test('save URLs disclose no inputs',()=>{assert.ok(!launchPlan(launch).optional_save_url.includes('UT'));assert.ok(!operatingCheck(op).optional_save_url.includes('50000'));});


test('launch guidance adapts to buyer phase and entity status',()=>{const exploring=launchPlan({...launch,business_stage:'exploring'});assert.match(exploring.next_actions[0],/working capital/);assert.ok(exploring.recommended_services.some(s=>s.includes('formation')));const expansion=launchPlan({...launch,business_stage:'operating',entity_status:'existing',locations:2});assert.match(expansion.next_actions[0],/duplicate entity/);assert.ok(expansion.review.some(s=>s.includes('each location')));assert.ok(!expansion.recommended_services.some(s=>s.includes('formation')));});
test('launch stage optional, unknown state rejected and no PII in URLs',()=>{assert.equal(launchPlan(launch).business_stage,'unsure');assert.throws(()=>launchPlan({...launch,business_stage:'invalid'}));assert.ok(!launchPlan({...launch,business_stage:'pre_opening'}).optional_save_url.includes('pre_opening'));});
test('new launch tool retains four required inputs',()=>{const d=definitions.find(d=>d.name==='franchise_launch_plan');assert.equal(d.inputSchema.required.length,4);assert.ok(d.inputSchema.properties.business_stage);});
