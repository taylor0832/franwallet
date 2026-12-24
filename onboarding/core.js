/* Same saved outcomes as the wallet; no financial detail enters an email. */
(function(root){
function progress(wallet,records,life){
 const ids=new Set(records.filter(r=>r.kind==='document').map(r=>r.id));
 const source=ids.size>0||records.some(r=>['bank_connection','books_connection'].includes(r.kind))||life.some(r=>r.kind==='source');
 const reviewed=life.some(r=>r.kind==='readiness_evidence'&&r.data?.status==='attached'&&r.data.document_ids?.some(id=>ids.has(id)))||life.some(r=>['entity','compliance'].includes(r.kind))||records.some(r=>['debt','valuation'].includes(r.kind));
 const done=[!!wallet.name?.trim()&&wallet.name.trim().toLowerCase()!=='my wallet',life.some(r=>r.kind==='readiness_profile'),source,reviewed];
 return {done,index:done.findIndex(x=>!x),complete:done.every(Boolean)};
}
function due(preference,now=Date.now()){
 if(!preference.enabled)return null;
 const age=now-Date.parse(preference.enrolled_at);
 if(age>=7*86400000||age<86400000)return null;
 return age>=3*86400000?2:1;
}
function email(step,slot,url){
 const subjects=slot===1?['Name your first location','Choose what you want to track','Add one document or connect your books','Check one detail in your Wallet']:['Your first Wallet can start with a nickname','Pick one priority for your location','Already have a bookkeeper? Start there','Give your records a quick check'];
 const paragraphs=slot===1?['Use a working name like Main Street if you have not signed a lease. You can update it later.','Choose the goal you need first. Your Wallet will show which documents to gather.','Start with your franchise agreement or a recent report. You can also connect QuickBooks from Books.','Review a saved document and confirm the date or company details you want to track.']:['A location name gives your formation paperwork, lease and payroll reports a place to go. Open your Wallet and name the location.','Choose one goal in your Wallet. You can return later to add documents and connect your accounts.','Invite your accountant or add a report yourself. If you need a provider, compare options in the Marketplace. Providers deliver services under separate terms.','Check one saved detail against the original document. Confirm the company name or the next deadline before moving on.'];
 const text=`${slot===2?'One last setup reminder.':'Your wallet is waiting where you left it.'}\n\n${paragraphs[step]}\n\nContinue your setup: https://franwallet.com/wallet.html\n\nNo payment or account connection is required. Your saved records remain private until you choose to share them.\n\nNeed a hand? Reply to Taylor at taylor@coverpanda.co.\n\nStop setup reminders: ${url}\nYou requested these reminders in your wallet. We send at most two and stop when setup is complete.`;
 const html=`<!doctype html><html><body style="margin:0;background:#f4f7f6;font-family:Arial,sans-serif;color:#173c3b"><div style="max-width:540px;margin:0 auto;padding:40px 24px"><p style="font-weight:bold;font-size:22px">FranWallet</p><h1 style="font-size:28px;line-height:1.2">${subjects[step]}</h1><p style="font-size:16px;line-height:1.6">${paragraphs[step]}</p><p style="margin:28px 0"><a href="https://franwallet.com/wallet.html" style="background:#173c3b;color:#fff;padding:14px 20px;border-radius:8px;display:inline-block;text-decoration:none">Continue my setup →</a></p><p style="font-size:14px;line-height:1.6">No payment or account connection required. Your records stay private until you choose to share them.</p><p style="font-size:14px;line-height:1.6">Need a hand? Reply to Taylor.</p><hr style="border:0;border-top:1px solid #dce5e2;margin:28px 0"><p style="font-size:12px;line-height:1.6;color:#526663">${slot===2?'This is your last setup reminder.':'You requested setup reminders in your wallet.'} At most two emails; reminders stop when setup is complete.<br><a style="color:#173c3b" href="${url}">Stop setup reminders</a></p></div></body></html>`;
 return {subject:subjects[step],text,html};
}
function deliveryDecision(result){if(!result.available)return 'hold';if(['bounced','complained','suppressed','failed'].includes(result.event))return 'stop';return ['delivered','opened','clicked'].includes(result.event)?'continue':'hold';}
const api={progress,due,email,deliveryDecision};if(typeof module==='object'&&module.exports)module.exports=api;root.FranOnboarding=api;
})(globalThis);
