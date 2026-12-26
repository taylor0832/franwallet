/* First-party signup attribution. URL labels are self-reported hints, never proof of platform referral or authorization. */
(function(root){
 'use strict';
 const campaigns=Object.freeze({fran_launch:'launch',fran_operate:'operate',fran_exit:'exit'});
 const sources=new Set(['web_assessment','chatgpt','claude','broker','fran_mcp','website','unknown']);
 function allowedSource(v){return sources.has(v)?v:null;}
 function sourceHint(search='',referrer=''){
  const q=new URLSearchParams(search);
  const explicit=allowedSource(q.get('source'))||allowedSource(q.get('utm_source'));
  if(explicit)return explicit;
  try{const u=new URL(referrer);if(u.origin==='https://franwallet.com'){
   if(u.pathname==='/chatgpt/')return 'chatgpt';
   if(u.pathname==='/claude/')return 'claude';
   if(u.pathname==='/franchise-partners/')return 'broker';
   if(u.pathname==='/assess/')return 'web_assessment';
   return 'website';
  }}catch(_){}
  return 'unknown';
 }
 function signupAttribution(search='',referrer=''){
  const q=new URLSearchParams(search);const campaign=q.get('campaign');
  if(!Object.hasOwn(campaigns,campaign))return null;
  return {v:1,campaign,intent:campaigns[campaign],source_hint:sourceHint(search,referrer)};
 }
 root.FranAcquisition=Object.freeze({sourceHint,signupAttribution});
})(typeof window!=='undefined'?window:globalThis);
