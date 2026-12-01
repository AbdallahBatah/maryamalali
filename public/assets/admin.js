(function(){
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const A = MBM.admin;
const esc = s => String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const LOC='en-GB';
const fmtDate=(d,o={day:'numeric',month:'short',year:'numeric'})=>new Intl.DateTimeFormat(LOC,o).format(new Date(d+'T00:00:00'));
const fmtTime=t=>{if(!t)return'';const[h,m]=t.split(':');return new Intl.DateTimeFormat(LOC,{hour:'numeric',minute:'2-digit'}).format(new Date(2000,0,1,+h,+m))};
const fmtWhen=s=>new Intl.DateTimeFormat(LOC,{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}).format(new Date(s));
const money=n=>(+n).toLocaleString('en',{maximumFractionDigits:2});
const todayIso=MBM.iso(new Date());
const KINDS={macro_walk:'Macro walk',night_walk:'Night walk',kids_trip:"Children's trip",workshop:'Photography workshop',exhibition:'Exhibition'};
const CATS={butterflies:'Butterflies & moths',bees:'Bees & wasps',spiders:'Spiders',other:'Other insects'};

let trips=[], bookings=[], leads=[], month=new Date(new Date().getFullYear(),new Date().getMonth(),1);
const view = { status:'all', trip:'upcoming', q:'' };

/* ---------- toast + drawer ---------- */
function toast(msg, bad){const t=$('#toast');t.textContent=msg;t.className='toast'+(bad?' bad':'');t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>t.hidden=true,3200)}
function openDrawer(html){const d=$('#drawer');d.querySelector('.drawer-in').classList.remove('wide');$('#drawerBody').innerHTML=html;d.hidden=false;document.body.style.overflow='hidden';setTimeout(()=>{const f=d.querySelector('input,select,textarea,button:not(#drawerClose)');f&&f.focus()},50)}
function closeDrawer(){$('#drawer').hidden=true;document.body.style.overflow=''}
$('#drawerClose').onclick=closeDrawer;
$('#drawer').addEventListener('click',e=>{if(e.target.id==='drawer')closeDrawer()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#drawer').hidden)closeDrawer()});
const errMsg = e => ({trip_has_bookings:'This trip has bookings. Hide it from the website instead of deleting it.'}[e.code]) ||
  (/foreign key|violates/.test(e.message||'')?'This trip has bookings. Hide it from the website instead of deleting it.':
  'Could not save. Check your connection and try again. ('+(e.message||e.code||'error')+')');

/* two-step delete button */
function armDelete(btn, run){btn.addEventListener('click',async()=>{if(btn.dataset.armed){btn.disabled=true;try{await run()}catch(e){toast(errMsg(e),1);btn.disabled=false}return}
  btn.dataset.armed='1';const o=btn.textContent;btn.textContent='Click again to delete';btn.classList.add('armed');setTimeout(()=>{delete btn.dataset.armed;btn.textContent=o;btn.classList.remove('armed')},4000)})}

window.ADM = {esc, toast, openDrawer, closeDrawer, armDelete, errMsg:(e)=>errMsg(e), fmtWhen};

const seatsTaken = id => bookings.filter(b=>b.trip_id===id&&b.status!=='cancelled').reduce((s,b)=>s+b.adults+b.children,0);
const tripOf = id => trips.find(t=>t.id===id);
const tripLabel = t => t ? `${t.title_en} · ${fmtDate(t.trip_date,{day:'numeric',month:'short'})} ${fmtTime(t.start_time)}` : 'Deleted trip';

/* ---------- routing ---------- */
const OPS = {overview:()=>renderOverview(), leads:()=>renderLeads(), bookings:()=>renderBookings(), calendar:()=>renderCalendar()};
async function route(){
  let v=location.hash.slice(1); const cmsViews=window.CMS?CMS.views:[];
  if(!OPS[v]&&!cmsViews.includes(v)) v='overview';
  $$('.a-nav a').forEach(a=>a.getAttribute('href')==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  $$('[data-view]').forEach(s=>s.hidden=s.dataset.view!==(OPS[v]?v:'cms'));
  $('.a-main').scrollTop=0; window.scrollTo(0,0);
  if(OPS[v]) OPS[v](); else await CMS.render(v);
}
async function refresh(){
  [trips, bookings, leads] = await Promise.all([A.trips(), A.bookings(), A.leads()]);
  $('#pendingBadge').textContent = bookings.filter(b=>b.status==='pending').length || '';
  $('#leadsBadge').textContent = leads.filter(l=>l.status==='new').length || '';
}

/* ---------- overview ---------- */
const host=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch(e){return ''}};
const channel=l=>{const a=l.attribution||{};if(a.utm_source)return a.utm_source+(a.utm_medium?' / '+a.utm_medium:'');if(a.gclid)return 'google / cpc';if(a.fbclid)return 'facebook / paid';if(a.referrer)return host(a.referrer)+' / referral';return 'direct';};
function renderOverview(){
  const up=trips.filter(t=>t.trip_date>=todayIso), pending=bookings.filter(b=>b.status==='pending');
  const next=up.filter(t=>t.published).slice(0,5);
  const since7=Date.now()-7*864e5, since30=Date.now()-30*864e5;
  const new7=leads.filter(l=>new Date(l.created_at)>=since7);
  const monthKey=todayIso.slice(0,7);
  const revenue=bookings.filter(b=>b.status==='confirmed'&&(tripOf(b.trip_id)||{}).trip_date?.slice(0,7)===monthKey).reduce((s,b)=>s+(+b.total_aed||0),0);
  const unpub=window.CMS?CMS.pendingCount():0;
  $('#ovTiles').innerHTML=`
    <a class="tile${leads.some(l=>l.status==='new')?' attn':''}" href="#leads" data-lstatus="new"><span>New leads · 7 days</span><b>${new7.length}</b><small>${leads.filter(l=>l.status==='new').length} waiting for a reply</small></a>
    <a class="tile${pending.length?' attn':''}" href="#bookings" data-status="pending"><span>Bookings to check</span><b>${pending.length}</b><small>Pending payment confirmation</small></a>
    <a class="tile" href="#calendar"><span>Upcoming trips</span><b>${up.length}</b><small>${up.filter(t=>!t.published).length} hidden from the website</small></a>
    <div class="tile"><span>Confirmed this month</span><b>${money(revenue)}</b><small>AED from trips in ${new Intl.DateTimeFormat(LOC,{month:'long'}).format(new Date())}</small></div>
    <a class="tile${unpub?' attn':''}" href="#publish"><span>Website changes</span><b>${unpub}</b><small>${unpub?'Saved, not published yet':'Everything is published'}</small></a>`;
  const by={}; leads.filter(l=>new Date(l.created_at)>=since30).forEach(l=>{const c=channel(l);by[c]=(by[c]||0)+1});
  const rowsC=Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,8), max=Math.max(1,...rowsC.map(r=>r[1]));
  $('#ovChannels').innerHTML = rowsC.length ? rowsC.map(([c,n])=>`<div class="hbar"><span>${esc(c)}</span><i><b style="width:${Math.round(n/max*100)}%"></b></i><em>${n}</em></div>`).join('')
    : `<p class="empty">No leads in the last 30 days.</p>`;
  $('#ovTrips').innerHTML = next.length ? next.map(t=>{const taken=seatsTaken(t.id),pct=Math.min(100,Math.round(taken/t.capacity*100));
    return `<button type="button" class="ov-trip" data-edit="${t.id}"><span class="ov-date">${fmtDate(t.trip_date,{day:'numeric',month:'short'})}<small>${fmtTime(t.start_time)}</small></span>
      <span class="ov-main"><b>${esc(t.title_en)}</b><span class="bar"><i style="width:${pct}%"></i></span><small>${taken} / ${t.capacity} booked</small></span></button>`}).join('')
    : `<p class="empty">No upcoming published trips. <a href="#calendar">Add one in the calendar.</a></p>`;
  $('#ovLeads').innerHTML = leads.length ? leadRows(leads.slice(0,6)) : `<p class="empty">No leads yet.</p>`;
}
document.addEventListener('click',e=>{const a=e.target.closest('[data-status]');if(a&&a.classList.contains('tile')){view.status=a.dataset.status}
  const l=e.target.closest('[data-lstatus]');if(l){lv.status=l.dataset.lstatus;lv.range='all'}});

/* ---------- calendar ---------- */
function renderCalendar(){
  const y=month.getFullYear(),m=month.getMonth(),lead=(new Date(y,m,1).getDay()+6)%7,days=new Date(y,m+1,0).getDate();
  $('#acTitle').textContent=new Intl.DateTimeFormat(LOC,{month:'long',year:'numeric'}).format(month);
  let h=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>`<span class="ac-dow">${d}</span>`).join('');
  for(let i=0;i<lead;i++)h+='<span class="ac-cell pad"></span>';
  for(let d=1;d<=days;d++){
    const key=MBM.iso(new Date(y,m,d)), list=trips.filter(t=>t.trip_date===key);
    h+=`<div class="ac-cell${key<todayIso?' past':''}${key===todayIso?' today':''}"><div class="ac-top"><span>${d}</span>${key>=todayIso?`<button type="button" class="ac-add" data-new="${key}" aria-label="Add trip on ${fmtDate(key)}">+</button>`:''}</div>
      ${list.map(t=>`<button type="button" class="ac-trip k-${t.kind}${t.published?'':' draft'}" data-edit="${t.id}"><b>${fmtTime(t.start_time)}</b> ${esc(t.title_en)}<small>${seatsTaken(t.id)}/${t.capacity}${t.published?'':' · hidden'}</small></button>`).join('')}</div>`;
  }
  $('#acGrid').innerHTML=h;
  const inMonth=trips.filter(t=>{const d=new Date(t.trip_date+'T00:00:00');return d.getFullYear()===y&&d.getMonth()===m});
  $('#acList').innerHTML = inMonth.length ? `<table class="tbl"><thead><tr><th>Date</th><th>Trip</th><th>Price</th><th>Booked</th><th>Website</th></tr></thead><tbody>${inMonth.map(t=>`
    <tr data-edit="${t.id}" tabindex="0"><td>${fmtDate(t.trip_date,{weekday:'short',day:'numeric',month:'short'})} · ${fmtTime(t.start_time)}</td><td>${esc(t.title_en)}<small>${esc(t.location_en)}</small></td>
    <td class="num">${money(t.price_aed)} AED</td><td class="num">${seatsTaken(t.id)} / ${t.capacity}</td><td>${t.published?'<span class="pill ok">Visible</span>':'<span class="pill">Hidden</span>'}</td></tr>`).join('')}</tbody></table>`
    : `<p class="empty">No trips this month. Use + on a day or “New trip”.</p>`;
}
$('#acPrev').onclick=()=>{month=new Date(month.getFullYear(),month.getMonth()-1,1);renderCalendar()};
$('#acNext').onclick=()=>{month=new Date(month.getFullYear(),month.getMonth()+1,1);renderCalendar()};
$('#acNew').onclick=()=>tripForm(null, todayIso);
document.addEventListener('click',e=>{
  const ed=e.target.closest('[data-edit]'); if(ed){tripForm(tripOf(ed.dataset.edit));return}
  const nw=e.target.closest('[data-new]'); if(nw){tripForm(null,nw.dataset.new)}
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('tr[data-edit],tr[data-booking]'))e.target.click()});

const TEMPLATE = {kind:'macro_walk', title_en:'Macro Walk', title_ar:'جولة ماكرو', start_time:'09:00', end_time:'11:30', location_en:'Mushrif Park, Dubai', location_ar:'حديقة مشرف، دبي',
  price_aed:150, child_price_aed:null, capacity:15, map_url:'',
  description_en:'', description_ar:'',
  includes_en:["Macro photos for learning & discussion before the walk","Interactive exploration challenge during the walk","Drinks & snacks","Headlamps","Full trip guidance experience"],
  includes_ar:["صور ماكرو للتعلّم والنقاش قبل الجولة","تحدٍّ استكشافي تفاعلي خلال الجولة","مشروبات ووجبات خفيفة","مصابيح رأس","تجربة إرشاد كاملة طوال الرحلة"],
  rules_en:'I commit to respecting nature, keeping the area clean and following Mushrif Park rules, and I understand that each participant is responsible for their own safety during the walk.',
  rules_ar:'ألتزم باحترام الطبيعة والحفاظ على نظافة المكان واتباع أنظمة حديقة مشرف، وأدرك أن كل مشارك مسؤول عن سلامته الشخصية خلال الجولة.', published:true};

function tripForm(t, date){
  const isNew=!t; t = t || Object.assign({}, TEMPLATE, {trip_date:date});
  const taken = isNew?0:seatsTaken(t.id);
  const opt=Object.entries(KINDS).map(([k,v])=>`<option value="${k}"${t.kind===k?' selected':''}>${v}</option>`).join('');
  openDrawer(`
  <form id="tripForm" class="aform" novalidate>
    <p class="eyebrow">${isNew?'New trip':'Edit trip'}</p>
    <h2>${isNew?'Add a trip to the calendar':esc(t.title_en)}</h2>
    ${isNew?'':`<p class="muted small">${taken} of ${t.capacity} seats booked · <a href="#bookings" data-filter-trip="${t.id}">See bookings</a></p>`}
    <label class="switch"><input type="checkbox" name="published" ${t.published?'checked':''}><span>Visible on the website and open for booking</span></label>
    <div class="g2">
      <div class="field"><label for="t-kind">Type</label><select id="t-kind" name="kind">${opt}</select></div>
      <div class="field"><label for="t-cap">Seats (capacity)</label><input id="t-cap" name="capacity" type="number" min="1" value="${t.capacity}"></div>
    </div>
    <div class="g2">
      <div class="field"><label for="t-ten">Title (English)</label><input id="t-ten" name="title_en" value="${esc(t.title_en)}"></div>
      <div class="field" dir="rtl"><label for="t-tar">العنوان (عربي)</label><input id="t-tar" name="title_ar" value="${esc(t.title_ar)}"></div>
    </div>
    <div class="g3">
      <div class="field"><label for="t-date">Date</label><input id="t-date" name="trip_date" type="date" value="${t.trip_date}"></div>
      <div class="field"><label for="t-st">Starts</label><input id="t-st" name="start_time" type="time" value="${(t.start_time||'').slice(0,5)}"></div>
      <div class="field"><label for="t-et">Ends</label><input id="t-et" name="end_time" type="time" value="${(t.end_time||'').slice(0,5)}"></div>
    </div>
    <div class="g2">
      <div class="field"><label for="t-len">Location (English)</label><input id="t-len" name="location_en" value="${esc(t.location_en)}"></div>
      <div class="field" dir="rtl"><label for="t-lar">الموقع (عربي)</label><input id="t-lar" name="location_ar" value="${esc(t.location_ar)}"></div>
    </div>
    <div class="field"><label for="t-map">Map link (optional)</label><input id="t-map" name="map_url" type="url" value="${esc(t.map_url||'')}" placeholder="https://maps.google.com/…"></div>
    <div class="g2">
      <div class="field"><label for="t-pr">Price per person (AED)</label><input id="t-pr" name="price_aed" type="number" min="0" step="1" value="${t.price_aed}"></div>
      <div class="field"><label for="t-cp">Child price (AED, leave empty if same)</label><input id="t-cp" name="child_price_aed" type="number" min="0" step="1" value="${t.child_price_aed??''}"></div>
    </div>
    <div class="g2">
      <div class="field"><label for="t-den">Description (English)</label><textarea id="t-den" name="description_en" rows="3">${esc(t.description_en)}</textarea></div>
      <div class="field" dir="rtl"><label for="t-dar">الوصف (عربي)</label><textarea id="t-dar" name="description_ar" rows="3">${esc(t.description_ar)}</textarea></div>
    </div>
    <div class="g2">
      <div class="field"><label for="t-ien">What's included (one per line)</label><textarea id="t-ien" name="includes_en" rows="5">${esc((t.includes_en||[]).join('\n'))}</textarea></div>
      <div class="field" dir="rtl"><label for="t-iar">ما تشمله الرحلة (سطر لكل بند)</label><textarea id="t-iar" name="includes_ar" rows="5">${esc((t.includes_ar||[]).join('\n'))}</textarea></div>
    </div>
    <div class="g2">
      <div class="field"><label for="t-ren">Rules participants agree to</label><textarea id="t-ren" name="rules_en" rows="4">${esc(t.rules_en)}</textarea></div>
      <div class="field" dir="rtl"><label for="t-rar">التعليمات التي يوافق عليها المشارك</label><textarea id="t-rar" name="rules_ar" rows="4">${esc(t.rules_ar)}</textarea></div>
    </div>
    <p class="err" id="tErr" hidden></p>
    <div class="a-actions">
      <button class="btn solid" type="submit">${isNew?'Add trip':'Save changes'}</button>
      ${isNew?'':`<span class="dup"><input id="t-dup" type="date" aria-label="Duplicate to date" value="${t.trip_date}"><button class="btn" type="button" id="dupBtn">Duplicate to this date</button></span>
      <button class="btn" type="button" id="copyLink">Copy booking link</button>
      <button class="btn danger" type="button" id="delTrip">Delete</button>`}
    </div>
  </form>`);
  const f=$('#tripForm');
  const read=()=>({ id:t.id, kind:f.kind.value, title_en:f.title_en.value.trim(), title_ar:f.title_ar.value.trim(), trip_date:f.trip_date.value,
    start_time:f.start_time.value, end_time:f.end_time.value||null, location_en:f.location_en.value.trim(), location_ar:f.location_ar.value.trim(),
    map_url:f.map_url.value.trim()||null, price_aed:+f.price_aed.value||0, child_price_aed:f.child_price_aed.value===''?null:+f.child_price_aed.value,
    capacity:Math.max(1,+f.capacity.value||1), description_en:f.description_en.value.trim(), description_ar:f.description_ar.value.trim(),
    includes_en:f.includes_en.value.split('\n').map(s=>s.trim()).filter(Boolean), includes_ar:f.includes_ar.value.split('\n').map(s=>s.trim()).filter(Boolean),
    rules_en:f.rules_en.value.trim(), rules_ar:f.rules_ar.value.trim(), published:f.published.checked });
  const check=r=>{ if(!r.title_en) return 'Add an English title.'; if(!r.trip_date) return 'Choose a date.'; if(!r.start_time) return 'Add a start time.';
    if(!isNew && r.capacity<taken) return `Capacity can't be lower than the ${taken} seats already booked.`; return ''; };
  f.addEventListener('submit',async e=>{e.preventDefault();const r=read(),p=check(r);const er=$('#tErr');er.hidden=!p;er.textContent=p;if(p)return;
    try{await A.saveTrip(r);await refresh();closeDrawer();toast(isNew?'Trip added':'Trip saved');route()}catch(x){er.textContent=errMsg(x);er.hidden=false}});
  if(!isNew){
    $('#dupBtn').onclick=async()=>{const r=read();delete r.id;r.trip_date=$('#t-dup').value;if(!r.trip_date)return;
      try{await A.saveTrip(r);await refresh();closeDrawer();toast('Trip duplicated to '+fmtDate(r.trip_date));route()}catch(x){toast(errMsg(x),1)}};
    $('#copyLink').onclick=()=>{const u=new URL('book.html#trip-'+t.id, location.href).href;try{navigator.clipboard.writeText(u).then(()=>toast('Booking link copied'),()=>toast(u))}catch(_){toast(u)}};
    armDelete($('#delTrip'),async()=>{await A.deleteTrip(t.id);await refresh();closeDrawer();toast('Trip deleted');route()});
  }
}

/* ---------- bookings ---------- */
function bookingRows(list){
  return `<table class="tbl"><thead><tr><th>Ref</th><th>Received</th><th>Trip</th><th>Contact</th><th class="num">People</th><th class="num">Total</th><th>Status</th></tr></thead><tbody>${
    list.map(b=>`<tr data-booking="${b.id}" tabindex="0"><td class="mono">${esc(b.ref)}</td><td>${fmtWhen(b.created_at)}</td><td>${esc(tripLabel(tripOf(b.trip_id)))}</td>
    <td>${esc(b.contact_name)}<small dir="ltr">${esc(b.mobile)}</small></td><td class="num">${b.adults}A · ${b.children}C${b.allergies?' <span class="pill warn" title="Allergies">!</span>':''}</td>
    <td class="num">${money(b.total_aed)} AED</td><td><span class="pill ${b.status==='confirmed'?'ok':b.status==='cancelled'?'off':'warn'}">${b.status}</span></td></tr>`).join('')}</tbody></table>`;
}
function filtered(){
  return bookings.filter(b=>{
    const t=tripOf(b.trip_id);
    if(view.status!=='all'&&b.status!==view.status) return false;
    if(view.trip==='upcoming'&&!(t&&t.trip_date>=todayIso)) return false;
    if(view.trip!=='upcoming'&&view.trip!=='all'&&b.trip_id!==view.trip) return false;
    if(view.q){const q=view.q.toLowerCase();if(![b.ref,b.contact_name,b.mobile,b.email].join(' ').toLowerCase().includes(q))return false}
    return true;
  });
}
function renderBookings(){
  const opts=[['upcoming','Upcoming trips'],['all','All trips']].concat(trips.slice().reverse().map(t=>[t.id,tripLabel(t)]));
  $('#bkTrip').innerHTML=opts.map(([v,l])=>`<option value="${v}"${view.trip===v?' selected':''}>${esc(l)}</option>`).join('');
  $$('#bkStatus button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.s===view.status));
  $('#bkSearch').value=view.q;
  const list=filtered();
  const t=tripOf(view.trip);
  if(t){const act=bookings.filter(b=>b.trip_id===t.id&&b.status!=='cancelled');const ad=act.reduce((s,b)=>s+b.adults,0),ch=act.reduce((s,b)=>s+b.children,0);
    $('#bkRoster').innerHTML=`<b>${esc(t.title_en)}</b> · ${fmtDate(t.trip_date,{weekday:'long',day:'numeric',month:'long'})} · ${ad} adults, ${ch} children · ${Math.max(0,t.capacity-ad-ch)} seats left`;$('#bkRoster').hidden=false}
  else $('#bkRoster').hidden=true;
  $('#bkTable').innerHTML = list.length ? bookingRows(list) : `<p class="empty">No bookings match these filters.</p>`;
}
$('#bkTrip').onchange=e=>{view.trip=e.target.value;renderBookings()};
$('#bkStatus').addEventListener('click',e=>{const b=e.target.closest('[data-s]');if(b){view.status=b.dataset.s;renderBookings()}});
$('#bkSearch').addEventListener('input',e=>{view.q=e.target.value.trim();renderBookings()});
document.addEventListener('click',e=>{const a=e.target.closest('[data-filter-trip]');if(a){view.trip=a.dataset.filterTrip;view.status='all';closeDrawer()}});
document.addEventListener('click',e=>{const r=e.target.closest('[data-booking]');if(r)bookingDetail(bookings.find(b=>b.id===r.dataset.booking))});
function bookingExport(fmt){
  const H=['Ref','Received','Trip','Trip date','Contact','Mobile','Email','Adults','Children','Participants','Allergies','Allergy details','Photo consent','Total AED','Status','Campaign','Note'];
  exportRows('bookings',H,filtered().map(b=>{const t=tripOf(b.trip_id);return [b.ref,b.created_at,t?t.title_en:'',t?t.trip_date:'',b.contact_name,b.mobile,b.email,b.adults,b.children,
    (b.participants||[]).map(p=>p.type==='child'?`${p.name} (child, ${p.age}, parent ${p.parent_mobile})`:`${p.name} (adult)`).join('; '),
    b.allergies?'Yes':'No',b.allergy_details||'',b.photo_consent?'Yes':'No',+b.total_aed,b.status,channel(b),b.admin_note||'']}),fmt);
}
function rosterExport(fmt){
  const H=['Trip','Trip date','Start','Booking ref','Status','Participant','Type','Age','Parent mobile','Booked by','Mobile','Allergies','Photo consent'];
  const rows=[];filtered().filter(b=>b.status!=='cancelled').forEach(b=>{const t=tripOf(b.trip_id)||{};(b.participants||[]).forEach(p=>rows.push([t.title_en||'',t.trip_date||'',fmtTime(t.start_time),b.ref,b.status,p.name,p.type==='child'?'Child':'Adult',p.type==='child'?p.age:'',p.type==='child'?p.parent_mobile:'',b.contact_name,b.mobile,b.allergies?(b.allergy_details||'Yes'):'No',b.photo_consent?'Yes':'No']))});
  exportRows('participants',H,rows,fmt);
}
$('#bkExport').addEventListener('click',e=>{const b=e.target.closest('[data-fmt]');if(b)bookingExport(b.dataset.fmt)});
$('#bkRosterExport').addEventListener('click',e=>{const b=e.target.closest('[data-fmt]');if(b)rosterExport(b.dataset.fmt)});

async function bookingDetail(b){
  const t=tripOf(b.trip_id), wa=b.mobile.replace(/[^\d]/g,'');
  const ppl=(b.participants||[]).map((p,i)=>`<tr><td>${i+1}</td><td>${esc(p.name)}</td><td>${p.type==='child'?'Child':'Adult'}</td><td class="num">${p.type==='child'?esc(p.age):''}</td><td dir="ltr">${p.type==='child'?esc(p.parent_mobile):''}</td></tr>`).join('');
  openDrawer(`
    <p class="eyebrow">Booking ${esc(b.ref)}</p>
    <h2>${esc(b.contact_name)}</h2>
    <p class="muted small">${esc(tripLabel(t))} · received ${fmtWhen(b.created_at)} · ${b.lang==='ar'?'Arabic':'English'} form</p>
    <div class="statusbar" role="group" aria-label="Booking status">
      ${['pending','confirmed','cancelled'].map(s=>`<button type="button" class="btn${b.status===s?' solid':''}" data-set="${s}" aria-pressed="${b.status===s}">${s==='pending'?'Pending':s==='confirmed'?'Confirm payment':'Cancel booking'}</button>`).join('')}
    </div>
    <dl class="kv">
      <div><dt>Mobile</dt><dd dir="ltr">${esc(b.mobile)} · <a href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a></dd></div>
      <div><dt>Email</dt><dd>${esc(b.email)}</dd></div>
      <div><dt>Total</dt><dd>${money(b.total_aed)} AED · ${b.adults} adult${b.adults===1?'':'s'}, ${b.children} child${b.children===1?'':'ren'}</dd></div>
      <div><dt>Allergies</dt><dd>${b.allergies?`<span class="pill warn">Yes</span> ${esc(b.allergy_details)}`:'None'}</dd></div>
      <div><dt>Photo consent</dt><dd>${b.photo_consent?'Agrees to appear in photos':'<span class="pill warn">Does not agree</span> to appear in photos'}</dd></div>
      <div><dt>Rules</dt><dd>${b.rules_agreed?'Agreed':'Not agreed'}</dd></div>
    </dl>
    <h3 class="sub">Participants</h3>
    <table class="tbl compact"><thead><tr><th>#</th><th>Name</th><th>Type</th><th class="num">Age</th><th>Parent mobile</th></tr></thead><tbody>${ppl}</tbody></table>
    <h3 class="sub">Payment receipt</h3>
    <div id="receipt" class="receipt"><p class="muted small">Loading receipt…</p></div>
    <div class="field"><label for="b-note">Private note</label><textarea id="b-note" rows="3">${esc(b.admin_note||'')}</textarea></div>
    <div class="a-actions"><button class="btn" type="button" id="saveNote">Save note</button></div>`);
  $$('[data-set]').forEach(btn=>btn.onclick=async()=>{try{const r=await A.updateBooking(b.id,{status:btn.dataset.set});Object.assign(b,r);await refresh();toast('Booking marked '+btn.dataset.set);bookingDetail(b);route()}catch(x){toast(errMsg(x),1)}});
  $('#saveNote').onclick=async()=>{try{await A.updateBooking(b.id,{admin_note:$('#b-note').value});b.admin_note=$('#b-note').value;toast('Note saved')}catch(x){toast(errMsg(x),1)}};
  try{
    const u=await A.receiptUrl(b.receipt_path), box=$('#receipt');
    if(!u){box.innerHTML=`<p class="muted small">${b.example?'Example booking: no receipt file.':'Receipt file not available.'}</p>`;return}
    box.innerHTML = /\.pdf($|\?)/i.test(b.receipt_path) ? `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">Open PDF receipt</a>`
      : `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Payment receipt uploaded by ${esc(b.contact_name)}"></a><a class="tlink" href="${esc(u)}" target="_blank" rel="noopener">Open full size</a>`;
  }catch(x){$('#receipt').innerHTML='<p class="err">Could not load the receipt.</p>'}
}

/* ---------- exports: CSV opens in any spreadsheet app, .xlsx in Excel ---------- */
function download(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
let xlsxLoading=null;
function loadXLSX(){if(window.XLSX)return Promise.resolve(window.XLSX);if(!xlsxLoading)xlsxLoading=new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';s.onload=()=>res(window.XLSX);s.onerror=()=>{xlsxLoading=null;rej(new Error('xlsx'))};document.head.appendChild(s)});return xlsxLoading}
/* spreadsheet formula injection: text from website visitors must never start a formula (=, +, -, @) */
const cell=v=>{const t=String(v??'');return /^[=+\-@\t\r]/.test(t)&&!/^[+-]?[\d\s().]+$/.test(t)?"'"+t:t};
async function exportRows(name,H,rows,fmt){
  if(!rows.length){toast('Nothing to export with these filters.',1);return}
  if(fmt==='xlsx'){
    try{const X=await loadXLSX(),ws=X.utils.aoa_to_sheet([H,...rows.map(r=>r.map(v=>typeof v==='string'?cell(v):v))]);
      ws['!cols']=H.map((h,i)=>({wch:Math.min(50,Math.max(String(h).length,...rows.slice(0,300).map(r=>String(r[i]??'').length))+2)}));
      const wb=X.utils.book_new();X.utils.book_append_sheet(wb,ws,name.slice(0,31));
      download(new Blob([X.write(wb,{bookType:'xlsx',type:'array'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),`${name}-${todayIso}.xlsx`);
      toast(`Exported ${rows.length} rows to Excel`);return}
    catch(e){toast('Excel export could not load, so a CSV was exported instead.',1)}
  }
  const csv='﻿'+[H,...rows].map(r=>r.map(v=>`"${cell(v).replace(/"/g,'""')}"`).join(',')).join('\r\n');
  download(new Blob([csv],{type:'text/csv;charset=utf-8'}),`${name}-${todayIso}.csv`);toast(`Exported ${rows.length} rows`);
}
window.ADM.exportRows=exportRows;

/* ---------- leads ---------- */
const LSTATUS={new:'New',contacted:'Contacted',qualified:'Qualified',won:'Won',lost:'Lost'};
const LSOURCE={contact_form:'Contact form',booking:'Booking',manual:'Added manually'};
const lv={status:'all',source:'all',range:'30',q:''};
const pillFor=s=>({new:'warn',contacted:'',qualified:'info',won:'ok',lost:'off'}[s]||'');
function leadsFiltered(){
  const since=lv.range==='all'?0:Date.now()-(+lv.range)*864e5, q=lv.q.toLowerCase();
  return leads.filter(l=>(lv.status==='all'||l.status===lv.status)&&(lv.source==='all'||l.source===lv.source)&&new Date(l.created_at).getTime()>=since
    &&(!q||[l.name,l.email,l.phone,l.topic,l.message,channel(l)].join(' ').toLowerCase().includes(q)));
}
function leadRows(list){
  return `<table class="tbl"><thead><tr><th>Received</th><th>Name</th><th>Source</th><th>Topic</th><th>Channel</th><th class="num">Value</th><th>Status</th></tr></thead><tbody>${
    list.map(l=>`<tr data-lead="${l.id}" tabindex="0"><td>${fmtWhen(l.created_at)}</td><td>${esc(l.name)}<small>${esc(l.email||l.phone)}</small></td>
    <td><span class="pill">${LSOURCE[l.source]||l.source}</span></td><td>${esc(l.topic)}</td><td>${esc(channel(l))}</td>
    <td class="num">${l.value_aed?money(l.value_aed):''}</td><td><span class="pill ${pillFor(l.status)}">${LSTATUS[l.status]||l.status}</span></td></tr>`).join('')}</tbody></table>`;
}
function renderLeads(){
  $$('#ldStatus button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.s===lv.status));
  $('#ldSource').value=lv.source;$('#ldRange').value=lv.range;$('#ldSearch').value=lv.q;
  const list=leadsFiltered(), won=list.filter(l=>l.status==='won');
  const val=won.reduce((s,l)=>s+(+l.value_aed||0),0), closed=list.filter(l=>l.status==='won'||l.status==='lost').length;
  $('#ldSummary').innerHTML=`<span><b>${list.length}</b> leads</span><span><b>${list.filter(l=>l.status==='new').length}</b> new</span>
    <span><b>${closed?Math.round(won.length/closed*100):0}%</b> won of closed</span><span><b>${money(val)}</b> AED won</span>`;
  $('#ldTable').innerHTML=list.length?leadRows(list):`<p class="empty">No leads match these filters.</p>`;
}
$('#ldStatus').addEventListener('click',e=>{const b=e.target.closest('[data-s]');if(b){lv.status=b.dataset.s;renderLeads()}});
$('#ldSource').onchange=e=>{lv.source=e.target.value;renderLeads()};
$('#ldRange').onchange=e=>{lv.range=e.target.value;renderLeads()};
$('#ldSearch').addEventListener('input',e=>{lv.q=e.target.value.trim();renderLeads()});
$('#ldNew').onclick=()=>leadForm();
$('#ldExport').addEventListener('click',e=>{const b=e.target.closest('[data-fmt]');if(!b)return;
  const H=['Received','Name','Email','Phone','Source','Topic','Message','Status','Value AED','Notes','Language','Page','utm_source','utm_medium','utm_campaign','utm_term','utm_content','Referrer','Landing page','Booking ref'];
  exportRows('leads',H,leadsFiltered().map(l=>{const a=l.attribution||{},bk=bookings.find(x=>x.id===l.booking_id);
    return [l.created_at,l.name,l.email,l.phone,LSOURCE[l.source]||l.source,l.topic,l.message,LSTATUS[l.status]||l.status,l.value_aed??'',l.notes,l.lang,l.page,
      a.utm_source||'',a.utm_medium||'',a.utm_campaign||'',a.utm_term||'',a.utm_content||'',a.referrer||'',a.landing_page||'',bk?bk.ref:'']}),b.dataset.fmt)});
document.addEventListener('click',e=>{const r=e.target.closest('[data-lead]');if(r)leadDetail(leads.find(l=>l.id===r.dataset.lead))});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('tr[data-lead]'))e.target.click()});
function leadDetail(l){
  if(!l)return;
  const a=l.attribution||{},wa=(l.phone||'').replace(/[^\d]/g,''),bk=bookings.find(x=>x.id===l.booking_id);
  const attr=Object.entries(a).filter(([,v])=>v).map(([k,v])=>`<div><dt>${esc(k.replace(/_/g,' '))}</dt><dd>${/^https?:/.test(v)?`<a href="${esc(v)}" target="_blank" rel="noopener">${esc(v)}</a>`:esc(v)}</dd></div>`).join('');
  openDrawer(`
    <p class="eyebrow">${LSOURCE[l.source]||l.source} · ${fmtWhen(l.created_at)}</p>
    <h2>${esc(l.name)}</h2>
    <div class="statusbar" role="group" aria-label="Lead status">${Object.entries(LSTATUS).map(([k,v])=>`<button type="button" class="btn${l.status===k?' solid':''}" data-lset="${k}" aria-pressed="${l.status===k}">${v}</button>`).join('')}</div>
    <dl class="kv">
      ${l.email?`<div><dt>Email</dt><dd><a href="mailto:${esc(l.email)}">${esc(l.email)}</a></dd></div>`:''}
      ${l.phone?`<div><dt>Phone</dt><dd dir="ltr">${esc(l.phone)}${wa?` · <a href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a>`:''}</dd></div>`:''}
      <div><dt>Topic</dt><dd>${esc(l.topic)||'—'}</dd></div>
      <div><dt>Language</dt><dd>${l.lang==='ar'?'Arabic':'English'} · ${esc(l.page)}</dd></div>
      ${bk?`<div><dt>Booking</dt><dd><button type="button" class="tlink" data-booking="${bk.id}">${esc(bk.ref)} · ${esc(tripLabel(tripOf(bk.trip_id)))} · ${bk.status}</button></dd></div>`:''}
    </dl>
    ${l.message?`<h3 class="sub">Message</h3><p class="msg">${esc(l.message)}</p>`:''}
    <h3 class="sub">Campaign attribution</h3>
    ${attr?`<dl class="kv">${attr}</dl>`:`<p class="muted small">Direct visit: no campaign tags or referring site.</p>`}
    <form class="aform" id="leadEdit" novalidate>
      <div class="g2"><div class="field"><label for="l-val">Deal value (AED)</label><input id="l-val" type="number" min="0" step="1" value="${l.value_aed??''}"></div></div>
      <div class="field"><label for="l-notes">Private notes</label><textarea id="l-notes" rows="4">${esc(l.notes||'')}</textarea></div>
      <div class="a-actions"><button class="btn solid" type="submit">Save</button><button class="btn danger" type="button" id="lDel">Delete lead</button></div>
    </form>`);
  $$('[data-lset]').forEach(btn=>btn.onclick=async()=>{try{Object.assign(l,await A.saveLead({id:l.id,status:btn.dataset.lset}));await refresh();toast('Lead marked '+LSTATUS[btn.dataset.lset].toLowerCase());leadDetail(l);if(location.hash==='#leads'||location.hash==='#overview'||!location.hash)route()}catch(x){toast(errMsg(x),1)}});
  $('#leadEdit').addEventListener('submit',async e=>{e.preventDefault();const v=$('#l-val').value;
    try{Object.assign(l,await A.saveLead({id:l.id,notes:$('#l-notes').value,value_aed:v===''?null:+v}));await refresh();toast('Lead saved');route()}catch(x){toast(errMsg(x),1)}});
  armDelete($('#lDel'),async()=>{await A.deleteLead(l.id);await refresh();closeDrawer();toast('Lead deleted');route()});
}
function leadForm(){
  openDrawer(`<form class="aform" id="leadNew" novalidate><p class="eyebrow">New lead</p><h2>Add a lead</h2>
    <p class="muted small">For enquiries that came by phone, WhatsApp, email or in person.</p>
    <div class="g2"><div class="field"><label for="n-name">Name</label><input id="n-name"></div><div class="field"><label for="n-topic">Topic</label><input id="n-topic" placeholder="e.g. School workshop"></div></div>
    <div class="g2"><div class="field"><label for="n-email">Email</label><input id="n-email" type="email"></div><div class="field"><label for="n-phone">Phone</label><input id="n-phone" type="tel" dir="ltr"></div></div>
    <div class="g2"><div class="field"><label for="n-src">How did they find Maryam?</label><input id="n-src" placeholder="e.g. instagram, friend, exhibition"></div><div class="field"><label for="n-val">Deal value (AED, optional)</label><input id="n-val" type="number" min="0"></div></div>
    <div class="field"><label for="n-msg">Notes</label><textarea id="n-msg" rows="4"></textarea></div>
    <p class="err" id="nErr" hidden></p>
    <div class="a-actions"><button class="btn solid" type="submit">Add lead</button></div></form>`);
  $('#leadNew').addEventListener('submit',async e=>{e.preventDefault();const name=$('#n-name').value.trim();
    if(!name){$('#nErr').textContent='Add a name.';$('#nErr').hidden=false;return}
    const src=$('#n-src').value.trim(),v=$('#n-val').value;
    try{await A.saveLead({source:'manual',name,email:$('#n-email').value.trim(),phone:$('#n-phone').value.trim(),topic:$('#n-topic').value.trim(),message:$('#n-msg').value.trim(),
      lang:'en',page:'',status:'new',notes:'',value_aed:v===''?null:+v,attribution:src?{utm_source:src.toLowerCase(),utm_medium:'offline'}:{}});
      await refresh();closeDrawer();toast('Lead added');location.hash='#leads';route()}catch(x){$('#nErr').textContent=errMsg(x);$('#nErr').hidden=false}});
}

/* ---------- sign-in, password reset, inactivity sign-out ---------- */
const IDLE_MIN=45, FORMS={loginForm:'Admin sign in',forgotForm:'Reset your password',resetForm:'Set a new password',loginOffline:'Admin'};
let lastActive=Date.now(), idleTimer=null, entered=false, fails=0, lockUntil=0;
function showLogin(form, note){
  Object.keys(FORMS).forEach(id=>$('#'+id).hidden=id!==form);
  $('#lTitle').textContent=FORMS[form]; const n=$('#lNote'); n.hidden=!note; n.textContent=note||'';
  $('#login').hidden=false; $('#app').hidden=true; document.title=FORMS[form]+' · macro by maryam';
  const f=$('#'+form).querySelector('input'); if(f) setTimeout(()=>f.focus(),30);
}
async function enter(){
  entered=true; $('#login').hidden=true; $('#app').hidden=false; document.title='Admin · macro by maryam';
  $('#modeBadge').textContent=MBM.live?'Live':'Review copy'; $('#modeBadge').className='pill '+(MBM.live?'ok':'warn');
  $('#demoBar').hidden=!MBM.demo;
  try{await Promise.all([refresh(), window.CMS?CMS.init():null])}catch(x){toast(errMsg(x),1)}
  lastActive=Date.now(); clearInterval(idleTimer); idleTimer=setInterval(checkIdle,30000);
  if(!location.hash||/=/.test(location.hash)) history.replaceState(null,'',location.pathname+'#overview');
  route();
}
async function leave(note){
  entered=false; clearInterval(idleTimer); closeDrawer(); await A.signOut();
  $('#l-pass').value=''; showLogin('loginForm', note);
}
function checkIdle(){ if(entered&&Date.now()-lastActive>IDLE_MIN*60000) leave(`Signed out after ${IDLE_MIN} minutes without activity. Unsaved edits are kept until you close this tab.`); }
['pointerdown','keydown','wheel','touchstart'].forEach(ev=>document.addEventListener(ev,()=>{lastActive=Date.now()},{passive:true,capture:true}));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkIdle()});
A.onAuthChange((ev)=>{
  if(ev==='PASSWORD_RECOVERY') showLogin('resetForm');
  if(ev==='SIGNED_OUT'&&entered) leave('Your session has ended. Sign in again to continue.');
});
window.addEventListener('hashchange',()=>{if(entered)route()});
$('#signOut').onclick=()=>leave('You are signed out.');
$('#resetDemo').onclick=async()=>{A.resetDemo();await refresh();if(window.CMS)await CMS.init(true);route();toast('Example data reset')};
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-pw]'); if(t){const i=$('#'+t.dataset.pw),show=i.type==='password';i.type=show?'text':'password';t.textContent=show?'Hide':'Show';t.setAttribute('aria-label',show?'Hide password':'Show password');return}
  if(e.target.closest('[data-back]')) showLogin('loginForm');
});
$('#toForgot').onclick=()=>{$('#f-email').value=$('#l-email').value;showLogin('forgotForm')};
const emailOk=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
function fail(el,msg){el.textContent=msg;el.hidden=false}

$('#loginForm').addEventListener('submit',async e=>{
  e.preventDefault(); const er=$('#lErr'), btn=e.target.querySelector('button[type=submit]'); er.hidden=true;
  const email=$('#l-email').value.trim(), pw=$('#l-pass').value;
  if(Date.now()<lockUntil) return fail(er,`Too many attempts. Try again in ${Math.ceil((lockUntil-Date.now())/1000)} seconds.`);
  if(!emailOk(email)) return fail(er,'Enter the admin email address.');
  if(!pw) return fail(er,'Enter the password.');
  btn.disabled=true; btn.textContent='Signing in…';
  try{
    await A.signIn(email,pw);
    if(!(await A.isAdmin())){await A.signOut();throw Object.assign(new Error('not_admin'),{code:'not_admin'})}
    fails=0; $('#l-pass').value=''; enter();
  }catch(x){
    if(x.code==='invalid_login'||x.code==='not_admin'){fails++; if(fails>=5) lockUntil=Date.now()+Math.min(15*60000,30000*2**(fails-5));}
    fail(er,{invalid_login:'Email or password is incorrect.',not_admin:'This account does not have admin access.',rate_limited:'Too many sign-in attempts. Wait a few minutes, then try again.',
      not_confirmed:'This account is not confirmed yet. Confirm it in Supabase → Authentication → Users.'}[x.code]||'Could not sign in. Check your connection and try again.');
  }finally{btn.disabled=false;btn.textContent='Sign in'}
});
$('#forgotForm').addEventListener('submit',async e=>{
  e.preventDefault(); const er=$('#fErr'), btn=e.target.querySelector('button[type=submit]'), email=$('#f-email').value.trim(); er.hidden=true;
  if(!emailOk(email)) return fail(er,'Enter the admin email address.');
  btn.disabled=true;
  try{ await A.resetPassword(email); showLogin('loginForm','If this email belongs to an admin account, a link to set a new password is on its way. It works once, for one hour.'); }
  catch(x){ fail(er, x.code==='not_connected'?'Password reset works on the live admin only.':x.code==='rate_limited'?'A reset email was sent recently. Wait a minute, then try again.':'Could not send the email. Check your connection and try again.'); }
  finally{btn.disabled=false}
});
$('#resetForm').addEventListener('submit',async e=>{
  e.preventDefault(); const er=$('#rErr'), btn=e.target.querySelector('button[type=submit]'), p1=$('#r-pass').value, p2=$('#r-pass2').value; er.hidden=true;
  if(p1.length<10||!/[A-Za-z]/.test(p1)||!/\d/.test(p1)) return fail(er,'Use at least 10 characters, with letters and numbers.');
  if(p1!==p2) return fail(er,'The two passwords are different.');
  btn.disabled=true;
  try{
    await A.updatePassword(p1); $('#r-pass').value=$('#r-pass2').value='';
    if(await A.isAdmin()){ await enter(); toast('Password updated'); }
    else { await A.signOut(); showLogin('loginForm','Password updated. This account does not have admin access.'); }
  }catch(x){ fail(er, x.code==='weak_password'?'That password is too weak. Make it longer.':x.code==='same_password'?'Choose a password different from the old one.':'The link has expired. Request a new one from “Forgot your password?”.'); }
  finally{btn.disabled=false}
});

(async()=>{
  if(MBM.mode==='offline') return showLogin('loginOffline');
  $('#demoHint').hidden=!MBM.demo;
  const h=A.authHash;
  if(h&&h.error_code){ history.replaceState(null,'',location.pathname); return showLogin('forgotForm','That reset link has expired or was already used. Request a new one below.'); }
  if(h&&h.type==='recovery') return showLogin('resetForm');
  $('#lNote').hidden=false; $('#lNote').textContent='Checking your session…';
  try{ const s=await A.session(); if(s&&await A.isAdmin()) return enter(); }catch(_){}
  showLogin('loginForm');
})();
})();
