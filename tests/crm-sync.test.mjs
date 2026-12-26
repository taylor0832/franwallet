import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ready,sync,fields} from '../integrations/fran-crm/core.mjs';
const row={email:'qa@example.invalid',service:'books',created_at:'2026-12-23T23:10:00Z',journey:'launch',source:'fran_mcp',note:'private',intake:'private'};
test('wrong portal stops before schema access',async()=>{let calls=0;await assert.rejects(ready(async()=>{calls++;return {portalId:0}}),/wrong_portal/);assert.equal(calls,1)});
test('only missing fields provisioned',async()=>{
 const created=[];await ready(async(path,method,data)=>{if(path.includes('account-info'))return {portalId:46504216};if(method==='POST')created.push(data.name);else return {results:[{name:fields[0][0],type:'string'}]};});assert.equal(created.length,3);
});
test('create once, skip duplicate, prevent old overwrites, isolate PII and reject unexpected services',async()=>{
 let contact,writes=0;
 const api=async(path,method,data)=>{
 if(path.endsWith('search'))return {total:contact?1:0,results:contact?[contact]:[]};
 assert.doesNotMatch(JSON.stringify(data),/private|subscription|lifecyclestage|intake/);writes++;contact={id:'123',properties:{...contact?.properties,...data.properties}};
 };
 assert.equal(await sync(api,row),'synced');assert.equal(await sync(api,row),'synced');assert.equal(writes,1);
 assert.equal(await sync(api,{...row,created_at:'2020-01-01'}),'superseded');
 await sync(api,{...row,service:'entity',source:'evil',created_at:'2026-12-24'});assert.equal(contact.properties.franwallet_source_hint,'unknown');assert.equal(writes,2);
 await assert.rejects(sync(api,{...row,service:'invalid'}),/invalid_request/);
});
test('provider API errors do not report success',async()=>{await assert.rejects(sync(async()=>{throw Error('hubspot_429')},row),/hubspot_429/)});
