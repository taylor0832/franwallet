import {ready,sync} from './core.mjs';
const base=Deno.env.get('SUPABASE_URL')+'/rest/v1/';
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const dbHeaders={'Content-Type':'application/json',apikey:key,Authorization:'Bearer '+key};
async function rpc(name,body){
 const res=await fetch(base+'rpc/'+name,{method:'POST',headers:dbHeaders,body:JSON.stringify(body),signal:AbortSignal.timeout(6000)});
 if(!res.ok)throw Error('db_error');
 return res.json();
}
async function api(path,method='GET',data){
 const token=Deno.env.get('FRAN_HUBSPOT_TOKEN');
 if(!token)throw Error('missing_token');
 const res=await fetch('https://api.hubapi.com'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(6500),redirect:'error'});
 if(!res.ok)throw Error('hubspot_'+res.status);
 return res.json();
}
const safe=e=>/^(missing_token|wrong_portal|hubspot_\d{3}|db_error|property_conflict|invalid_request|ambiguous_contact)$/.test(e?.message)?e.message:'transport_error';
Deno.serve(async req=>{
 const deny=()=>new Response(null,{status:403});
 const nonce=req.headers.get('x-fran-job');
 if(req.method!=='POST'||!nonce||!/^([a-f0-9-]{36})$/.test(nonce))return deny();
 try{
  if(!await rpc('fran_crm_take_job',{p_nonce:nonce}))return deny();
  await ready(api);
  const rows=await rpc('fran_crm_claim',{});
  let synced=0;
  for(const row of rows){
   let state;
   try{state=await sync(api,row);}catch(e){state=safe(e);}
   await rpc('fran_crm_finish',{p_id:row.id,p_ticket:row.ticket,p_result:state});
   if(state==='synced')synced++;
  }
  return Response.json({state:'ready',processed:rows.length,synced});
 }catch(e){return Response.json({state:safe(e)},{status:503});}
});
