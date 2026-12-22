import test from 'node:test';import assert from 'node:assert/strict';
import {createPreviewServer} from '../mcp/preview-http.mjs';
test('local public MCP transport smoke test',async()=>{
const server=createPreviewServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/mcp';
const call=async(method,params={},extra={})=>fetch(url,{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream',...extra},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
try{
 let r=await call('initialize',{protocolVersion:'2025-11-25'});assert.equal((await r.json()).result.protocolVersion,'2025-11-25');
 r=await call('tools/list');assert.equal((await r.json()).result.tools.length,4);
 r=await call('tools/call',{name:'franchise_operating_check',arguments:{period:'week',net_sales:10000,labor:2500}});assert.equal((await r.json()).result.structuredContent.expense_ratios_percent.labor,25);
 r=await call('tools/call',{name:'franchise_first_week_labor_plan',arguments:{weekly_net_sales:10000,target_percent:25,loaded_hourly_cost:20,weekly_fixed_labor:500,minimum_coverage_hours:90}});assert.equal((await r.json()).result.structuredContent.affordable_variable_hours,100);
 r=await call('tools/call',{name:'get_wallet_summary',arguments:{}});assert.equal((await r.json()).result.isError,true);
 r=await call('tools/call',{name:'franchise_launch_plan',arguments:{operating_state:'UT',entity_status:'new',locations:1,ownership_status:'known',secret:'test'}});assert.equal((await r.json()).result.isError,true);
 r=await call('tools/list',{}, {origin:'https://bad.invalid'});assert.equal(r.status,403);
 r=await call('tools/list',{}, {authorization:'Bearer synthetic'});assert.equal(r.status,400);
 r=await call('tools/list',{}, {'mcp-protocol-version':'invalid'});assert.equal(r.status,400);
 r=await call('unknown');assert.equal((await r.json()).error.code,-32601);
 r=await fetch(url);assert.equal(r.status,405);
}finally{await new Promise(r=>server.close(r));}
});
