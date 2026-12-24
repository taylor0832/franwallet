import {definitions,callPublicTool} from './public-assessments.mjs';
const versions=['2025-11-25','2025-06-18','2025-03-26'];
const origins=new Set(['https://franwallet.com','https://chatgpt.com','https://claude.ai']);
const limit=16384;
export async function handle(req){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin'};
 const reply=(status,data)=>new Response(data==null?null:JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json'}});
 const origin=req.headers.get('origin');
 if(origin!==null&&!origins.has(origin))return reply(403,{error:'Origin denied'});
 if(origin)headers['Access-Control-Allow-Origin']=origin;
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Accept, MCP-Protocol-Version, MCP-Method, MCP-Name'}});
 if(req.method!=='POST'){headers.Allow='POST, OPTIONS';return reply(405,{error:'Use MCP POST'});}
 if(req.headers.has('authorization')||req.headers.has('cookie'))return reply(400,{error:'Use without credentials'});
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return reply(415,{error:'Expected JSON'});
 const protocol=req.headers.get('mcp-protocol-version');
 if(protocol!==null&&!versions.includes(protocol))return reply(400,{error:'Unsupported protocol version'});
 let id=null;
 const error=(code,message,status=200)=>reply(status,{jsonrpc:'2.0',id,error:{code,message}});
 const ok=result=>reply(200,{jsonrpc:'2.0',id,result});
 if(Number(req.headers.get('content-length'))>limit)return reply(413,{error:'Payload too large'});
 let msg;
 try{
  const reader=req.body?.getReader(),buf=new Uint8Array(limit);let offset=0;
  if(!reader)return error(-32700,'Parse error',400);
  while(true){const {value,done}=await reader.read();if(done)break;
   if(offset+value.length>limit){await reader.cancel();return reply(413,{error:'Payload too large'});}
   buf.set(value,offset);offset+=value.length;
  }
  msg=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,offset)));
 }catch{return error(-32700,'Parse error',400);}
 if(!msg||msg.jsonrpc!=='2.0'||typeof msg.method!=='string'||('id' in msg&&typeof msg.id!=='string'&&!Number.isSafeInteger(msg.id)))return error(-32600,'Invalid Request',400);
 if(!('id' in msg))return reply(202,null);
 id=msg.id;
 const p=msg.params??{};
 if(typeof p!=='object'||Array.isArray(p))return error(-32602,'Invalid params');
 switch(msg.method){
 case 'initialize':return ok({protocolVersion:versions.includes(p.protocolVersion)?p.protocolVersion:versions[0],capabilities:{tools:{listChanged:false}},serverInfo:{name:'franwallet-public',version:'1.0.0'},instructions:'Estimate franchise launch, operating, staffing and closure scenarios using only the required planning inputs. Never send owner names, records, account numbers or credentials. The optional Wallet link opens a separate workspace. No inputs are saved there.'});
 case 'ping':return ok({});
 case 'tools/list':return ok({tools:definitions});
 case 'tools/call':
  if(typeof p.name!=='string'||!definitions.some(d=>d.name===p.name))return error(-32602,'Unknown public tool');
  try{
   const data=callPublicTool(p.name,p.arguments);
   const u=new URL(data.optional_save_url);u.searchParams.set('source','fran_mcp');
   if(p.name==='franchise_first_week_labor_plan')u.searchParams.set('intent','unsure');
   data.optional_save_url=u.href;
   return ok({structuredContent:data,content:[{type:'text',text:JSON.stringify(data)}]});
  }catch{return ok({isError:true,content:[{type:'text',text:'Check required fields, units and allowed values. Do not include personal details.'}]});}
 default:return error(-32601,'Method not found');
 }
}
if(import.meta.main&&typeof Deno!=='undefined')Deno.serve(handle);
