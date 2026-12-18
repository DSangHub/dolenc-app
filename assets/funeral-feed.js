(function(){
 const make=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
 function card(d,showDistance=false){
  const a=make('article','funeral-card'+(d.style==='embossed'?' embossed':''));
  a.append(make('div','ornament',d.style==='embossed'?'❦':'✧'),make('p','heading','Funeral Announcement'),make('h3','',d.loved_one),make('p','tribute',d.tribute));
  let date=d.service_date||'';if(/^\d{4}-\d{2}-\d{2}$/.test(date)){date=new Date(date+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'})}
  let t=d.service_time||'';if(/^\d\d:\d\d$/.test(t)){const [h,m]=t.split(':').map(Number);t=(h%12||12)+':'+String(m).padStart(2,'0')+(h<12?' AM':' PM')}
  a.append(make('p','detail',[date,t&&t+' (local time)',d.venue_name,d.venue_address,d.venue_zip].filter(Boolean).join('\n')));
  if(showDistance&&Number.isFinite(Number(d.distance_miles)))a.append(make('p','distance',Math.round(Number(d.distance_miles))+' miles away'));
  return a;
 }
 window.dolencFuneralCard=card;
 for(const root of document.querySelectorAll('[data-funeral-feed]')){
  const viewport=root.querySelector('[data-viewport]'),status=root.querySelector('[data-status]'),geo=root.querySelector('[data-geo]'),zipForm=root.querySelector('[data-zip-form]'),pause=root.querySelector('[data-pause]');
  let epoch=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,hover=false,focused=false,cards=[],next=0,timer;
  function updatePause(){pause.textContent=paused?'Resume scrolling':'Pause scrolling';pause.hidden=cards.length<2;}
  function clearFeed(){clearInterval(timer);cards=[];next=0;viewport.replaceChildren();updatePause()}
  function display(rows){clearFeed();cards=rows.map(d=>card(d,true));viewport.append(...cards);viewport.scrollTop=0;updatePause();if(cards.length>1)timer=setInterval(()=>{if(paused||hover||focused||root.hidden||document.hidden)return;next=(next+1)%cards.length;viewport.scrollTo({top:cards[next].getBoundingClientRect().top-viewport.getBoundingClientRect().top+viewport.scrollTop,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});},6500)}
  async function load(payload,token=++epoch){clearFeed();status.textContent='Finding announcements within 50 miles…';try{const r=await fetch('/api/funeral-announcements',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'nearby',...payload})});const j=await r.json();if(token!==epoch)return;if(!r.ok)throw Error(j.error||'Could not load announcements.');display(j.announcements||[]);status.textContent=cards.length?cards.length+' local announcement'+(cards.length===1?'':'s')+' within 50 miles'+(j.approximate?' of the ZIP center (approximate).':'.'):'No published announcements within 50 miles'+(j.approximate?' of this ZIP center.':'.');}catch(e){if(token===epoch)status.textContent=e.message}}
  geo.onclick=()=>{const token=++epoch;clearFeed();if(!navigator.geolocation){status.textContent='Location unavailable. Enter a ZIP code.';return}status.textContent='Waiting for location permission…';navigator.geolocation.getCurrentPosition(p=>{if(token===epoch)load({lat:p.coords.latitude,lon:p.coords.longitude},token)},()=>{if(token===epoch)status.textContent='Location unavailable. Enter a ZIP code instead.'},{enableHighAccuracy:false,timeout:12000,maximumAge:60000})};
  zipForm.onsubmit=e=>{e.preventDefault();load({zip:root.querySelector('[data-zip]').value.trim()})};
  pause.onclick=()=>{paused=!paused;updatePause()};viewport.addEventListener('mouseenter',()=>hover=true);viewport.addEventListener('mouseleave',()=>hover=false);viewport.addEventListener('focusin',()=>focused=true);viewport.addEventListener('focusout',()=>focused=false);
 }
})();