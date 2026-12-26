import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../mcp/public-server.mjs';
const req=(body,headers={})=>handle(new Request('https://franwallet.com/mcp',{method:'POST',headers:{'content-type':'application/json',...headers},body:typeof body==='string'?body:JSON.stringify(body)}));
const rpc=(method,params={})=>req({jsonrpc:'2.0',method,id:1,params}).then(r=>r.json());
test('MCP initialization, notifications, list and ping',async()=>{
 assert.equal((await rpc('initialize',{protocolVersion:'2025-06-18'})).result.protocolVersion,'2025-06-18');
 assert.equal((await req({jsonrpc:'2.0',method:'notifications/initialized'})).status,202);
 assert.equal((await rpc('tools/list')).result.tools.length,4);
 assert.deepEqual((await rpc('ping')).result,{});
});
test('public endpoint rejects invalid inputs and private tools',async()=>{
 for(const [body,headers,status] of [['{',{},400],['x'.repeat(16385),{},413],[{}, {origin:'https://example.invalid'},403],[{}, {authorization:'Bearer test'},400],[{}, {'mcp-protocol-version':'invalid'},400],[{}, {'content-type':'text/plain'},415]])assert.equal((await req(body,headers)).status,status);
 assert.equal((await rpc('tools/call',{name:'get_wallet_summary'})).error.code,-32602);
 const bad=await rpc('tools/call',{name:'franchise_operating_check',arguments:{period:'week',net_sales:1,email:'unknown@example.invalid'}});
 assert.equal(bad.result.isError,true);assert.ok(!JSON.stringify(bad).includes('unknown@example'));
});
test('2000 synthetic mixed requests in groups of 40 preserve results and attribution',async()=>{
 const cases=[['franchise_launch_plan',{operating_state:'UT',locations:1,ownership_status:'known',entity_status:'new'},'filing_status','not_submitted'],['franchise_operating_check',{period:'week',net_sales:50000,labor:12500},'period','week'],['franchise_exit_plan',{operating_state:'CA',scope:'location_only',other_active_locations:'yes',owner_authority:'confirmed',obligations:'present'},'entity_dissolution','not_authorized'],['franchise_first_week_labor_plan',{weekly_net_sales:10000,target_percent:25,loaded_hourly_cost:20,weekly_fixed_labor:500,minimum_coverage_hours:90},'affordable_variable_hours',100]];
 for(let i=0;i<50;i++)await Promise.all(Array.from({length:40},async(_,j)=>{
  const [name,args,key,value]=cases[j%4],r=(await rpc('tools/call',{name,arguments:args})).result.structuredContent;
  assert.equal(r[key],value);assert.equal(new URL(r.optional_save_url).searchParams.get('source'),'fran_mcp');
 }));
});
