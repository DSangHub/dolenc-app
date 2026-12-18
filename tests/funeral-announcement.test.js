const {test}=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');
const original=Module._load;
Module._load=function(name,parent,...rest){
 if(name==='@supabase/supabase-js')return {createClient:()=>({})};
 if(name==='../api/_lib')return {env:()=>({stripe:{}}),liveStripe:()=>({})};
 return original.call(this,name,parent,...rest);
};
const f=require('../lib/funeral-announcement');Module._load=original;
const future=new Date(Date.now()+86400000*7).toISOString().slice(0,10);
const details={loved_one:'Test Person',venue_name:'Test Chapel',venue_address:'100 Test Street, Sacramento, CA',venue_zip:'95814',service_date:future,service_time:'12:30'};
test('exact server prices and validated date/address inputs',()=>{
 assert.equal(f.catalog.simple.cents,1995);assert.equal(f.catalog.embossed.cents,2995);
 assert.equal(f.validateDetails(details).venue_zip,'95814');
 for(const patch of [{venue_zip:'test'},{service_date:'2026-02-30'},{service_time:'24:00'},{venue_address:''}])assert.throws(()=>f.validateDetails({...details,...patch}));
});
test('sandbox is default, live needs explicit configuration',()=>{
 const original=process.env.FUNERAL_ANNOUNCEMENTS_LIVE_ENABLED;
 delete process.env.FUNERAL_ANNOUNCEMENTS_LIVE_ENABLED;assert.equal(f.requestedMode(),'test');
 process.env.FUNERAL_ANNOUNCEMENTS_LIVE_ENABLED='true';assert.equal(f.requestedMode(),'live');
 if(original===undefined)delete process.env.FUNERAL_ANNOUNCEMENTS_LIVE_ENABLED;else process.env.FUNERAL_ANNOUNCEMENTS_LIVE_ENABLED=original;
});
function fakeDb(row){let patch;const q={select(){return q},eq(){return q},maybeSingle:async()=>({data:row}),update(p){patch=p;return q},then(resolve){resolve({data:[{id:row.id}]})}};return {from:()=>q,get patch(){return patch}}}
const id='12345678-1234-1234-1234-123456789abc';
const order={id,price_cents:1995,payment_status:'pending',checkout_session_id:'cs_test_1'};
const session={id:'cs_test_1',metadata:{type:'funeral_announcement',announcement_id:id},livemode:false,mode:'payment',currency:'usd',amount_total:1995,payment_status:'paid',payment_intent:'pi_test'};
const event={type:'checkout.session.completed',data:{object:session}};
test('verified paid test event stays private, incorrect amount and wrong mode rejected',async()=>{
 const db=fakeDb(order),stripe={checkout:{sessions:{retrieve:async()=>session}}};
 assert.equal(await f.reconcile(db,stripe,event,'test'),true);
 assert.equal(db.patch.payment_status,'paid');assert.ok(!db.patch.published_at);
 await assert.rejects(f.reconcile(fakeDb(order),{checkout:{sessions:{retrieve:async()=>({...session,amount_total:2995})}}},event,'test'));
 await assert.rejects(f.reconcile(fakeDb(order),stripe,event,'live'));
});
test('live paid event publishes and refund hides the announcement',async()=>{
 const db=fakeDb(order),live={...session,livemode:true};
 await f.reconcile(db,{checkout:{sessions:{retrieve:async()=>live}}},event,'live');assert.ok(db.patch.published_at);
 const refundDb=fakeDb({...order,payment_status:'paid',payment_intent_id:'pi_test'});
 await f.reconcile(refundDb,{paymentIntents:{retrieve:async()=>({id:'pi_test',metadata:session.metadata,livemode:true,currency:'usd',amount:1995})}},{type:'charge.refunded',data:{object:{payment_intent:'pi_test'}}},'live');
 assert.equal(refundDb.patch.payment_status,'refunded');assert.ok(refundDb.patch.hidden_at);
});