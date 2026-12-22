// Local integration harness: never deploy this as the production MCP transport.
// Supports the legacy handshake-era JSON subset for smoke testing public-only dispatch.
import {createServer} from 'node:http';
import {definitions,callPublicTool} from './public-assessments.mjs';
const versions=new Set(['2025-03-26','2025-06-18','2025-11-25']);
const MAX=16384;
const defaultVersion='2025-11-25';
const json=(res,status,body)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body));};
const rpc=(id,result)=>({jsonrpc:'2.0',id,result});
const error=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
export function createPreviewServer(){
 return createServer(async(req,res)=>{
 const host=req.headers.host||'';
 if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)||req.headers.origin){json(res,403,{error:'Forbidden origin or host'});return;}
 if(req.url!=='/mcp'){json(res,404,{error:'Not found'});return;}
 if(req.method!=='POST'){res.writeHead(405,{'allow':'POST'});res.end();return;}
 if(req.headers.authorization){json(res,400,{error:'Public-only preview does not accept credentials'});return;}
 const protocol=req.headers['mcp-protocol-version'];if(protocol&&!versions.has(protocol)){json(res,400,{error:'Unsupported preview protocol'});return;}
 if(!String(req.headers['content-type']||'').startsWith('application/json')){json(res,415,{error:'Use application/json'});return;}
 let chunks=[],size=0;
 try{for await(const chunk of req){size+=chunk.length;if(size>MAX){json(res,413,{error:'Request too large'});return;}chunks.push(chunk);}}
 catch{json(res,400,{error:'Invalid body'});return;}
 let x;try{x=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{json(res,400,error(null,-32700,'Parse error'));return;}
 if(!x||Array.isArray(x)||x.jsonrpc!=='2.0'||typeof x.method!=='string'||('id'in x&&!(typeof x.id==='string'||Number.isFinite(x.id)))){json(res,400,error(null,-32600,'Invalid Request'));return;}
 const id=x.id;
 if(id===undefined){if(x.method==='notifications/initialized'){res.writeHead(202);res.end();return;}res.writeHead(202);res.end();return;}
 if(x.method==='initialize'){const protocolVersion=versions.has(x.params?.protocolVersion)?x.params.protocolVersion:defaultVersion;json(res,200,rpc(id,{protocolVersion,capabilities:{tools:{}},serverInfo:{name:'fran-public-preview',version:'0.1.0'},instructions:'Use for public launch, operating or closure planning. No authentication or filings.'}));return;}
 if(x.method==='ping'){json(res,200,rpc(id,{}));return;}
 if(x.method==='tools/list'){json(res,200,rpc(id,{tools:definitions}));return;}
 if(x.method==='tools/call'){try{const val=callPublicTool(x.params?.name,x.params?.arguments);json(res,200,rpc(id,{content:[{type:'text',text:JSON.stringify(val)}],structuredContent:val}));}catch{json(res,200,rpc(id,{isError:true,content:[{type:'text',text:'Invalid public tool request. Check the tool and arguments.'}]}));}return;}
 json(res,200,error(id,-32601,'Method not found'));
 });
}
