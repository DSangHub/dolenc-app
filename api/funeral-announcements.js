const {user,respond}=require('./_lib');
const {catalog,uuid,app,table,safeFields,dbClient,requestedMode,stripeFor,trim,validateDetails,reserve,moderate,generate,geocode,lookupZip}=require('../lib/funeral-announcement');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','no-store');
 if(req.method==='GET')return respond(res,200,{ai_configured:!!process.env.OPENAI_API_KEY,checkout_mode:requestedMode()});
 if(req.method!=='POST')return respond(res,405,{error:'Method not allowed'});
 try{
 const b=req.body||{},db=dbClient();
 if(b.action==='nearby'){
  const coords=b.zip?await lookupZip(b.zip):{lat:b.lat,lon:b.lon};
  if(typeof coords.lat!=='number'||typeof coords.lon!=='number'||!Number.isFinite(coords.lat)||!Number.isFinite(coords.lon)||Math.abs(coords.lat)>90||Math.abs(coords.lon)>180)throw Error('Choose a valid location.');
  const {data,error}=await db.rpc('dolenc_funeral_nearby',{p_lat:coords.lat,p_lon:coords.lon});
  if(error)throw Error('Local announcements are temporarily unavailable.');
  return respond(res,200,{announcements:data||[],approximate:!!b.zip});
 }
 const u=await user(req,db);
 if(!u.email_confirmed_at||!u.email||u.is_anonymous)throw Error('Sign in with a verified email.');
 if(b.action==='generate'){
  const name=trim(b.loved_one,100),memory=b.memory?trim(b.memory,600):'';
  if(!name||memory===null)throw Error('Enter a name and up to 600 characters of memories.');
  await reserve(db,u.id,'generate',5);
  return respond(res,200,{tribute:await generate({loved_one:name},memory)});
 }
 if(b.action==='list'){
  const {data,error}=await db.from(table).select(safeFields).eq('owner_id',u.id).order('created_at',{ascending:false}).limit(50);
  if(error)throw Error('Could not load your announcements.');
  return respond(res,200,{announcements:data});
 }
 if(!uuid.test(b.id||''))throw Error('Invalid announcement ID.');
 const read=async()=>{const {data,error}=await db.from(table).select('*').eq('owner_id',u.id).eq('id',b.id).maybeSingle();if(error)throw Error('Could not load your announcement.');return data};
 if(b.action==='hide'){
  const {data,error}=await db.from(table).update({hidden_at:new Date().toISOString()}).eq('owner_id',u.id).eq('id',b.id).select('id').maybeSingle();
  if(error||!data)throw Error('Announcement not found.');
  return respond(res,200,{hidden:true});
 }
 if(b.action!=='checkout')throw Error('Invalid action.');
 let o=await read();
 if(!o){
  if(b.consent!==true||!Object.hasOwn(catalog,b.style))throw Error('Review and approve your card before payment.');
  const details=validateDetails(b),tribute=trim(b.tribute,700);
  if(!tribute)throw Error('Enter a tribute of up to 700 characters.');
  await reserve(db,u.id,'checkout',10);
  await moderate(JSON.stringify({name:details.loved_one,venue:details.venue_name,address:details.venue_address,tribute}));
  const coordinates=await geocode(details);
  const row={id:b.id,owner_id:u.id,style:b.style,price_cents:catalog[b.style].cents,...details,...coordinates,tribute,payment_mode:requestedMode()};
  const {data,error}=await db.from(table).insert(row).select('*').single();
  if(error&&error.code==='23505')o=await read();else if(error)throw Error('Could not save announcement.');else o=data;
  if(!o)throw Error('Could not save announcement.');
 }
 if(o.hidden_at||o.payment_status!=='pending'||Date.parse(o.publish_until)<=Date.now())throw Error('This order is no longer available for checkout.');
 const stripe=await stripeFor(o.payment_mode,true);
 const metadata={type:'funeral_announcement',announcement_id:o.id};
 const success=app+'/funeral-announcements.html?order='+o.id;
 let s;
 if(o.checkout_session_id)s=await stripe.checkout.sessions.retrieve(o.checkout_session_id);
 else{
  if(Date.now()-Date.parse(o.created_at)>23*3600000)throw Error('This order is too old to resume securely. Create a new card.');
  s=await stripe.checkout.sessions.create({mode:'payment',line_items:[{price_data:{currency:'usd',unit_amount:o.price_cents,product_data:{name:catalog[o.style].label}},quantity:1}],payment_method_types:['card'],metadata,payment_intent_data:{metadata},success_url:success,cancel_url:success},{idempotencyKey:'funeral-announcement-'+o.id});
  const {error}=await db.from(table).update({checkout_session_id:s.id}).eq('id',o.id).eq('owner_id',u.id);
  if(error)throw Error('Could not save checkout. Retry from your saved cards.');
 }
 if(s.livemode!==(o.payment_mode==='live')||s.metadata?.announcement_id!==o.id||s.amount_total!==o.price_cents||s.currency!=='usd')throw Error('Checkout verification failed.');
 if(s.status!=='open'||!s.url)return respond(res,200,{status:'awaiting_confirmation'});
 if(new URL(s.url).origin!=='https://checkout.stripe.com')throw Error('Invalid checkout link.');
 return respond(res,200,{url:s.url,mode:o.payment_mode});
 }catch(e){
 const publicErrors=/^(Sign in|Invalid session|Enter |Choose |Daily card |AI |This content |Could not |ZIP code |Review |Invalid announcement ID|Invalid action|This order |Local announcements |Live announcement checkout |Checkout verification |Invalid checkout link|Sandbox only)/;
 return respond(res,/^(Sign in|Invalid session)/.test(e.message)?401:400,{error:publicErrors.test(e.message||'')?e.message:'Announcement service is temporarily unavailable. Please try again.'});
 }
};