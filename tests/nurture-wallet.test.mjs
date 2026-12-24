import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../onboarding/core.js';
const c=globalThis.FranOnboarding;
test('reminders require opt in and expire',()=>{
 const enrolled_at='2026-10-01T00:00:00Z';
 for(const [day,expected] of [[0,null],[1,1],[2,1],[3,2],[6,2],[7,null]])for(const enabled of [false,true])assert.equal(c.due({enabled,enrolled_at},Date.parse(enrolled_at)+day*86400000),enabled?expected:null);
});
test('two distinct messages at each progress point with opt-out controls',()=>{
 for(let step=0;step<4;step++){
 const pair=[1,2].map(n=>c.email(step,n,'https://franwallet.com/stop'));
 assert.notEqual(pair[0].subject,pair[1].subject);
 for(const msg of pair)for(const part of [msg.text,msg.html]){assert.ok(part.includes('https://franwallet.com/stop'));assert.ok(part.includes('https://franwallet.com/wallet.html'));}
 }
});
test('delivery failures and completed wallets stop reminders',()=>{
 for(const event of ['complained','bounced','failed','suppressed'])assert.equal(c.deliveryDecision({available:true,event}),'stop');
 assert.equal(c.deliveryDecision({available:false}),'hold');
 assert.equal(c.progress({name:'UT'},[{kind:'document',id:'abc'}],[{kind:'readiness_profile'},{kind:'entity'}]).complete,true);
});
