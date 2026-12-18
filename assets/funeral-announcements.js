(function(){
 const $=id=>document.getElementById(id),form=$('form'),status=$('form-status'),auth=$('auth-status'),mode=$('mode'),saved=$('saved'),savedStatus=$('saved-status');
 const c=window.supabase?.createClient?.('https://atxozpzesilcjwwglyvj.supabase.co','sb_publishable_QKzH7SMRP6E0H3tAZ-JeDA_TGy1mBT1');
 let account=null,settings=null,preview=null,orderId=null,busy=false;
 const wantOrder=new URLSearchParams(location.search).get('order');
 function fields(){const d=Object.fromEntries(new FormData(form));delete d.memory;return d}
 function price(d){return d.style==='embossed'?'$29.95':'$19.95'}
 function controls(){
  $('generate').disabled=busy||!account||!settings?.ai_configured;
  $('checkout').disabled=busy||!account||!settings?.ai_configured||!preview||!$('consent').checked;
  $('checkout').textContent=(settings?.checkout_mode==='live'?'Pay ':'Test checkout · ')+(preview?price(preview):'');
 }
 function invalidate(){preview=null;orderId=null;$('consent').checked=false;$('preview-panel').hidden=true;controls()}
 form.addEventListener('input',invalidate);
 $('consent').onchange=controls;
 async function api(data){
  if(!c)throw Error('Account service unavailable.');
  const {data:s}=await c.auth.getSession();if(!s.session)throw Error('Sign in to continue.');
  const r=await fetch('/api/funeral-announcements',{method:'POST',headers:{Authorization:'Bearer '+s.session.access_token,'Content-Type':'application/json'},body:JSON.stringify(data)});
  const j=await r.json();if(!r.ok)throw Error(j.error||'Request failed.');return j;
 }
 async function accountCheck(){
  account=null;
  if(c){try{const {data}=await c.auth.getUser();if(data.user?.email_confirmed_at)account=data.user;else if(data.user)auth.textContent='Please verify your email address first.';}catch{}}
  auth.textContent=account?'Signed in as '+account.email:'Sign in with a verified email, then return and refresh.';
  $('signin').hidden=!!account;controls();if(account)await load();else saved.textContent='Sign in to view your saved announcements.';
 }
 async function config(){
  try{const r=await fetch('/api/funeral-announcements');if(!r.ok)throw Error();settings=await r.json();mode.textContent=settings.checkout_mode==='live'?'Live checkout · Paid, approved announcements can appear in the public feed.':'Sandbox checkout · No real charge. Test cards stay private.';
  if(!settings.ai_configured)mode.textContent+=' OpenAI configuration is pending. You can prepare your own preview; checkout requires AI moderation.';}catch{mode.textContent='Announcement service temporarily unavailable.'}controls();
 }
 $('refresh').onclick=accountCheck;$('load').onclick=load;
 $('generate').onclick=async()=>{
  const loved_one=form.elements.loved_one.value.trim(),memory=form.elements.memory.value.trim();
  if(!loved_one){$('ai-status').textContent='Enter your loved one’s name first.';form.elements.loved_one.focus();return}
  busy=true;controls();$('ai-status').textContent='Creating a heartfelt tribute…';
  try{const j=await api({action:'generate',loved_one,memory});form.elements.tribute.value=j.tribute;invalidate();$('ai-status').textContent='Your draft is ready. Edit it if you wish, then preview the card.'}
  catch(e){$('ai-status').textContent=e.message}finally{busy=false;controls()}
 };
 form.onsubmit=e=>{e.preventDefault();preview=fields();orderId=crypto.randomUUID();$('consent').checked=false;$('preview').replaceChildren(window.dolencFuneralCard(preview));$('preview-panel').hidden=false;status.textContent='';$('preview-panel').scrollIntoView({block:'nearest'});controls()};
 async function checkout(data){
  busy=true;controls();status.textContent='Preparing secure checkout…';
  try{const j=await api({action:'checkout',...data});if(j.url){if(new URL(j.url).origin!=='https://checkout.stripe.com')throw Error('Invalid checkout link.');location.assign(j.url);return}
  status.textContent='Awaiting Stripe payment confirmation. Refresh your announcements shortly.';await load();}
  catch(e){status.textContent=e.message;await load()}finally{busy=false;controls()}
 }
 $('checkout').onclick=()=>{if(preview&&$('consent').checked&&!busy)checkout({...preview,id:orderId,consent:true})};
 function node(tag,text,cls){const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n}
 async function load(){
  if(!account){saved.textContent='Sign in to view your saved announcements.';return}
  savedStatus.textContent='Loading…';
  try{const j=await api({action:'list'});saved.replaceChildren();if(!j.announcements.length)saved.textContent='No saved announcements yet.';
  for(const d of j.announcements){
   const box=document.createElement('article');box.className='saved';const label=d.hidden_at?'Hidden':d.payment_status==='paid'?(d.payment_mode==='test'?'Test payment confirmed — private preview':Date.parse(d.publish_until)<=Date.now()?'Paid — announcement ended':'Paid — published'):d.payment_status;
   box.append(node('h3',d.loved_one),node('p',price(d)+' · '+(d.payment_mode==='test'?'Sandbox':'Live')+' · '+label,'muted'));
   if(d.id===wantOrder)box.append(node('p','Checkout return: status is confirmed only by Stripe webhook.','notice'));
   const details=document.createElement('details');details.append(node('summary','View card'),window.dolencFuneralCard(d));box.append(details);
   const actions=document.createElement('div');actions.className='actions';
   if(d.payment_status==='pending'&&!d.hidden_at&&Date.parse(d.publish_until)>Date.now()){const btn=node('button','Resume '+(d.payment_mode==='test'?'test ':'')+'checkout');btn.onclick=()=>{if(!busy)checkout({id:d.id})};actions.append(btn)}
   if(!d.hidden_at){const btn=node('button','Hide announcement','secondary');btn.onclick=async()=>{if(!confirm('Hide this announcement from public view? This does not cancel or refund a payment.'))return;btn.disabled=true;try{await api({action:'hide',id:d.id});await load()}catch(e){savedStatus.textContent=e.message;btn.disabled=false}};actions.append(btn)}
   box.append(actions);saved.append(box);
  }savedStatus.textContent='';if(wantOrder&&!j.announcements.some(d=>d.id===wantOrder))savedStatus.textContent='Order not found in this account.';
  }catch(e){savedStatus.textContent=e.message}
 }
 controls();config();accountCheck();window.addEventListener('focus',accountCheck);
})();