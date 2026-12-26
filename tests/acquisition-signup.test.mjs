import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import '../fran-acquisition.js';
import {launchPlan} from '../mcp/public-assessments.mjs';
const {sourceHint,signupAttribution}=globalThis.FranAcquisition;
test('campaign and channel hints survive signup, without arbitrary inputs',()=>{
 assert.deepEqual(signupAttribution('?campaign=fran_launch&source=chatgpt&email=private@example.com&token=secret'),{v:1,campaign:'fran_launch',intent:'launch',source_hint:'chatgpt'});
});
test('unknown and malicious labels are rejected',()=>{
 assert.equal(signupAttribution('?campaign=__proto__&source=chatgpt'),null);
 assert.equal(signupAttribution('?campaign=fran_exit&source=private@example.com').source_hint,'unknown');
 assert.equal(sourceHint('','https://evil.example/chatgpt/'),'unknown');
 assert.equal(sourceHint('','https://franwallet.com/chatgpt/?token=secret'),'chatgpt');
 assert.equal(sourceHint('?source=broker',''),'broker');
 assert.equal(signupAttribution('?campaign=fran_operate').intent,'operate');
});
test('existing or uncertain entity is not routed to new formation',()=>{
 const input={operating_state:'UT',entity_status:'existing',locations:1,ownership_status:'known'};
 assert.equal(new URL(launchPlan(input).optional_save_url).searchParams.get('intent'),'existing');
 assert.equal(new URL(launchPlan({...input,entity_status:'unsure'}).optional_save_url).searchParams.get('intent'),'unsure');
});
test('wallet adds only allowlisted acquisition object to OTP sign-up',()=>{
 const html=fs.readFileSync('wallet.html','utf8');
 assert.match(html,/fran-acquisition\.js\?v=20261223-1/);
 assert.match(html,/signupAttribution\(location\.search, document\.referrer\)/);
 assert.match(html,/signupData\.fran_acquisition_v1 = attribution/);
 assert.match(html,/signInWithOtp\(\{ email, options:\{ emailRedirectTo:'https:\/\/franwallet\.com\/wallet\.html', data: signupData/);
});
