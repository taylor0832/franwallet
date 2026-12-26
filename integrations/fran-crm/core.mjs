// HubSpot receives only verified, owner-requested Marketplace inquiries.
// Retry by email, never edit names, subscriptions, owner, or lifecycle stage.
export const fields=[["franwallet_journey","FranWallet journey","Latest requested Wallet journey, such as launch, operate or exit."],["franwallet_source_hint","FranWallet source hint","Self-reported referral label. This is not verified channel attribution."],["franwallet_provider_request","FranWallet provider request","Category of the latest explicit marketplace request from a verified owner."],["franwallet_request_at","FranWallet request date","Time of the last marketplace request in UTC (ISO 8601)."]];
export async function ready(api){
 const account=await api('/account-info/v3/details');
 if(Number(account.portalId)!==46504216)throw Error('wrong_portal');
 const root='/crm/v3/properties/contacts';
 const schema=await api(root);
 for(const [name,label,description] of fields){
  const existing=schema.results.find(p=>p.name===name);
  if(existing){if(existing.type!=='string'||existing.modificationMetadata?.readOnlyValue)throw Error('property_conflict');continue;}
  await api(root,'POST',{name,label,description,groupName:'contactinformation',type:'string',fieldType:'text'});
 }
}
export async function sync(api,row){
 if(!['payroll','books','entity','insurance'].includes(row.service)||!row.email||!Number.isFinite(Date.parse(row.created_at)))throw Error('invalid_request');
 const root='/crm/v3/objects/contacts';
 const response=await api(root+'/search','POST',{filterGroups:[{filters:[{propertyName:'email',operator:'EQ',value:row.email}]}],properties:['email',...fields.map(x=>x[0])],limit:2});
 if(response.total>1||!Array.isArray(response.results)||response.results.length>1)throw Error('ambiguous_contact');
 const current=response.results[0],at=new Date(row.created_at).toISOString();
 const props={franwallet_request_at:at,franwallet_provider_request:row.service,franwallet_source_hint:['web_assessment','chatgpt','claude','broker','fran_mcp','website'].includes(row.source)?row.source:'unknown',franwallet_journey:['launch','operate','exit'].includes(row.journey)?row.journey:'unknown'};
 if(current){
  if(!/^\d+$/.test(current.id)||current.properties.email?.toLowerCase()!==row.email.toLowerCase())throw Error('ambiguous_contact');
  const prior=Date.parse(current.properties.franwallet_request_at);
  if(prior>Date.parse(at))return 'superseded';
  if(Object.entries(props).every(([k,v])=>current.properties[k]===v))return 'synced';
  await api(root+'/'+current.id,'PATCH',{properties:props});
 }else await api(root,'POST',{properties:{email:row.email,...props}});
 return 'synced';
}
