/* macro by maryam · data layer
   live:    Supabase is configured (assets/config.js). Real bookings, leads, admin login and CMS.
   demo:    config.js sets demo:true (the review copy only). Example data kept in this browser; admin login "demo".
   offline: neither. The public site shows no booking dates and the admin cannot be entered. */
(function(){
const cfg = window.MBM_CONFIG || {};
// read before the Supabase client consumes the URL: a password-reset link lands on admin.html#...type=recovery
const AUTH_HASH = /(^|[#&])(type=recovery|error_code=)/.test(location.hash) ? new URLSearchParams(location.hash.slice(1)) : null;
// a service_role / secret key would give every visitor full database access: never use it in the browser
const isSecretKey = k => /^sb_secret_/.test(k||'') || (() => { try { return JSON.parse(atob(String(k).split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role === 'service_role'; } catch(e) { return false; } })();
if (cfg.supabaseAnonKey && isSecretKey(cfg.supabaseAnonKey)) console.error('config.js holds the Supabase service_role key. Replace it with the anon public key.');
const LIVE = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && !isSecretKey(cfg.supabaseAnonKey) && window.supabase && window.supabase.createClient);
const DEMO = !LIVE && cfg.demo === true;
const MODE = LIVE ? 'live' : DEMO ? 'demo' : 'offline';
const sb = LIVE ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true}}) : null;
const offline = () => { const e = new Error('not_connected'); e.code = 'not_connected'; return e; };

const pad = n => String(n).padStart(2,'0');
const iso = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-'+Date.now()+'-'+Math.random().toString(16).slice(2));
const err = (code, detail) => { const e = new Error(code); e.code = code; e.detail = detail; return e; };
const unwrap = ({data, error}) => { if (error) throw err((error.message||'').match(/^[a-z_]+$/) ? error.message : 'request_failed', error.message); return data; };
const clone = o => JSON.parse(JSON.stringify(o));
const store = { get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch(e) { return null; } },
                set(k,v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch(e) { return false; } } };

/* ---------------- first/last touch attribution (UTM, click ids, referrer) ---------------- */
const ATTR_KEY = 'mbm-attr';   // written by site.js on every page
function attribution(){
  const s = store.get(ATTR_KEY) || {}, last = s.last || {}, first = s.first || {};
  const pick = last.utm_source || last.gclid || last.fbclid ? last : first;   // last non-direct touch, else first touch
  return Object.assign({}, pick, {first_seen: first.first_seen || '', landing_page: first.landing_page || pick.landing_page || ''});
}
function track(event, params){
  try { if (window.gtag) window.gtag('event', event, params || {}); } catch(e) {}
  try { if (window.fbq) window.fbq('track', event === 'generate_lead' ? 'Lead' : 'Schedule', params || {}); } catch(e) {}
}

/* ---------------- preview-mode store ---------------- */
const DEMO_KEY = 'mbm-demo-v3';
const INCLUDES_EN = ["Macro photos for learning & discussion before the walk","Interactive exploration challenge during the walk","Drinks & snacks","Headlamps","Full trip guidance experience"];
const INCLUDES_AR = ["صور ماكرو للتعلّم والنقاش قبل الجولة","تحدٍّ استكشافي تفاعلي خلال الجولة","مشروبات ووجبات خفيفة","مصابيح رأس","تجربة إرشاد كاملة طوال الرحلة"];
const RULES_EN = "I commit to respecting nature, keeping the area clean and following Mushrif Park rules, and I understand that each participant is responsible for their own safety during the walk.";
const RULES_AR = "ألتزم باحترام الطبيعة والحفاظ على نظافة المكان واتباع أنظمة حديقة مشرف، وأدرك أن كل مشارك مسؤول عن سلامته الشخصية خلال الجولة.";
function nextDow(from, dow, plusWeeks){ const d=new Date(from); d.setDate(d.getDate()+((dow-d.getDay()+7)%7||7)+7*plusWeeks); return d; }
function daysAgo(n, h){ const d = new Date(); d.setDate(d.getDate()-n); d.setHours(h||10, 15, 0, 0); return d.toISOString(); }
function demoSeed(){
  const now = new Date();
  const mk = (o) => Object.assign({id:uid(), kind:'macro_walk', title_en:'Macro Walk', title_ar:'جولة ماكرو', start_time:'09:00', end_time:'11:30',
    location_en:'Mushrif Park, Dubai', location_ar:'حديقة مشرف، دبي', map_url:'', price_aed:150, child_price_aed:null, capacity:15,
    description_en:"A guided morning walk into the macro world: learn to find, observe and photograph insects and spiders in their habitat.",
    description_ar:"جولة صباحية بإرشاد في عالم الماكرو: تعلّم كيف تجد الحشرات والعناكب وتراقبها وتصوّرها في بيئتها الطبيعية.",
    includes_en:INCLUDES_EN, includes_ar:INCLUDES_AR, rules_en:RULES_EN, rules_ar:RULES_AR, published:true, example:true}, o);
  const trips = [
    mk({trip_date: iso(nextDow(now,6,0))}),
    mk({trip_date: iso(nextDow(now,5,1)), kind:'night_walk', title_en:'Night Macro Walk', title_ar:'جولة ماكرو ليلية', start_time:'19:00', end_time:'21:30',
        description_en:"After dark, with headlamps and diffused flash, we look for the species that only come out at night.",
        description_ar:"بعد حلول الظلام، ومع مصابيح الرأس والفلاش الموزّع، نبحث عن الكائنات التي لا تظهر إلا ليلاً.", capacity:12}),
    mk({trip_date: iso(nextDow(now,6,2)), kind:'kids_trip', title_en:"Little Explorers: Children's Macro Trip", title_ar:'المستكشفون الصغار: رحلة ماكرو للأطفال',
        start_time:'08:30', end_time:'10:30', price_aed:120, child_price_aed:100, capacity:20,
        description_en:"A gentle trip for children aged 6 and up with a parent: magnifiers, printed macro photos and an insect-spotting challenge.",
        description_ar:"رحلة لطيفة للأطفال من عمر 6 سنوات فما فوق برفقة أحد الوالدين: عدسات مكبّرة وصور ماكرو مطبوعة وتحدٍّ لاكتشاف الحشرات."}),
    mk({trip_date: iso(nextDow(now,6,4))}),
  ];
  const b = (t, o) => Object.assign({id:uid(), ref:Math.random().toString(16).slice(2,10).toUpperCase(), trip_id:t.id, email:'example@example.com',
    allergies:false, allergy_details:'', photo_consent:true, rules_agreed:true, receipt_path:'', lang:'en', status:'pending', admin_note:'', attribution:{}, created_at:daysAgo(1), example:true}, o);
  const bookings = [
    b(trips[0], {contact_name:'Example booking (Aisha)', mobile:'+971 50 000 0001', adults:1, children:2, total_aed:450, status:'confirmed', created_at:daysAgo(3),
      attribution:{utm_source:'instagram', utm_medium:'social', utm_campaign:'winter-walks'},
      participants:[{type:'adult',name:'Aisha'},{type:'child',name:'Hamdan',age:8,parent_mobile:'+971 50 000 0001'},{type:'child',name:'Mariam',age:6,parent_mobile:'+971 50 000 0001'}]}),
    b(trips[0], {contact_name:'Example booking (Omar)', mobile:'+971 50 000 0002', adults:2, children:0, total_aed:300, allergies:true, allergy_details:'Peanuts',
      attribution:{utm_source:'google', utm_medium:'cpc', utm_campaign:'macro-walk-dubai'},
      participants:[{type:'adult',name:'Omar'},{type:'adult',name:'Sara'}]}),
  ];
  const L = (o) => Object.assign({id:uid(), source:'contact_form', email:'', phone:'', topic:'', message:'', lang:'en', page:'/contact.html', attribution:{},
    status:'new', notes:'', value_aed:null, booking_id:null, created_at:daysAgo(0), updated_at:daysAgo(0), example:true}, o);
  const leads = [
    L({name:'Example lead (Fatima, school)', email:'fatima@example.com', topic:"Children's trip or workshop", message:'We are a primary school in Al Barsha and would like a workshop for 25 pupils in February.', attribution:{utm_source:'google', utm_medium:'organic'}, created_at:daysAgo(0,9)}),
    L({name:'Example lead (Khalid)', email:'khalid@example.com', topic:'Print purchase', message:'I would like a large print of No. 01, the jumping spider. What sizes do you offer?', status:'contacted', lang:'ar', page:'/ar/contact.html', attribution:{utm_source:'instagram', utm_medium:'social', utm_campaign:'gallery-launch'}, created_at:daysAgo(2)}),
    L({name:'Example lead (Museum)', email:'events@example.com', topic:'Exhibition', message:'Interested in an outdoor exhibition for our spring nature week.', status:'qualified', value_aed:4000, created_at:daysAgo(6)}),
    L({name:'Example booking (Aisha)', email:'example@example.com', phone:'+971 50 000 0001', source:'booking', topic:'Macro Walk', message:'3 participant(s)', value_aed:450, status:'won', page:'book', booking_id:bookings[0].id, attribution:bookings[0].attribution, created_at:daysAgo(3)}),
    L({name:'Example booking (Omar)', email:'example@example.com', phone:'+971 50 000 0002', source:'booking', topic:'Macro Walk', message:'2 participant(s)', value_aed:300, page:'book', booking_id:bookings[1].id, attribution:bookings[1].attribution, created_at:daysAgo(1)}),
    L({name:'Example lead (Sara)', email:'sara@example.com', topic:'Photography workshop', message:'Do you run evening photography workshops for adults?', status:'lost', attribution:{referrer:'https://www.facebook.com/'}, created_at:daysAgo(12)}),
  ];
  return {trips, bookings, leads, receipts:{}, cms:{rows:{}, history:[]}};
}
let demo = null;
function loadDemo(){
  if (!DEMO) throw offline();
  if (demo) return demo;
  demo = store.get(DEMO_KEY);
  if (!demo || !demo.trips) demo = demoSeed();
  demo.receipts = demo.receipts || {}; demo.leads = demo.leads || []; demo.cms = demo.cms || {rows:{}, history:[]};
  return demo;
}
function saveDemo(){ if (!store.set(DEMO_KEY, demo)) store.set(DEMO_KEY, Object.assign({}, demo, {receipts:{}})); }
const seatsLeft = (t, bookings) => Math.max(0, t.capacity - bookings.filter(b => b.trip_id===t.id && b.status!=='cancelled').reduce((s,b)=>s+b.adults+b.children,0));
const delay = (v) => new Promise(r => setTimeout(() => r(v), 150));

/* ---------------- public API (website) ---------------- */
const api = {
  live: LIVE, demo: DEMO, mode: MODE, iso, attribution, track,
  async trips(from, to){
    if (LIVE) return unwrap(await sb.rpc('public_trips', {from_date: from, to_date: to}));
    if (!DEMO) return [];
    const d = loadDemo();
    return delay(d.trips.filter(t => t.published && t.trip_date>=from && t.trip_date<=to)
      .sort((a,b)=>(a.trip_date+a.start_time).localeCompare(b.trip_date+b.start_time))
      .map(t => Object.assign({}, t, {seats_left: seatsLeft(t, d.bookings)})));
  },
  /* bank details, booking note and contact details are rendered into the page by the server */
  async settings(){ return clone(window.MBM_SITE || {}); },
  async uploadReceipt(file, tripId){
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,5) || 'jpg';
    const path = tripId + '/' + uid() + '.' + ext;
    if (LIVE){ unwrap(await sb.storage.from('receipts').upload(path, file, {contentType: file.type || undefined, upsert:false})); return path; }
    if (!DEMO) throw offline();
    const d = loadDemo();
    d.receipts[path] = file.size < 1.5*1024*1024
      ? await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = () => r(URL.createObjectURL(file)); fr.readAsDataURL(file); })
      : URL.createObjectURL(file);
    return delay(path);
  },
  async book(p){
    p = Object.assign({attribution: attribution()}, p);
    let res;
    if (LIVE){ const {data, error} = await sb.rpc('create_booking', {p}); if (error) throw err((error.message||'').match(/[a-z_]+/)?.[0] || 'request_failed'); res = data; }
    else if (!DEMO) throw offline();
    else {
      const d = loadDemo(), t = d.trips.find(x => x.id===p.trip_id && x.published);
      if (!t) throw err('trip_not_found');
      if (p.adults + p.children > seatsLeft(t, d.bookings)) throw err('not_enough_seats');
      const total = p.adults*t.price_aed + p.children*(t.child_price_aed ?? t.price_aed);
      const ref = Math.random().toString(16).slice(2,10).toUpperCase(), id = uid(), now = new Date().toISOString();
      d.bookings.unshift(Object.assign({id, ref, status:'pending', admin_note:'', created_at:now, total_aed:total}, p));
      d.leads.unshift({id:uid(), source:'booking', name:p.contact_name, email:p.email, phone:p.mobile, topic:t.title_en+' · '+t.trip_date, message:(p.adults+p.children)+' participant(s), booking '+ref,
        lang:p.lang, page:'book', attribution:p.attribution, status:'new', notes:'', value_aed:total, booking_id:id, created_at:now, updated_at:now});
      saveDemo(); res = await delay({ref, total_aed: total});
    }
    track('generate_lead', {method:'booking', currency:'AED', value:+res.total_aed});
    return res;
  },
  async submitLead(p){
    p = Object.assign({attribution: attribution(), page: location.pathname}, p);
    if (LIVE){ const {error} = await sb.rpc('submit_lead', {p}); if (error) throw err((error.message||'').match(/[a-z_]+/)?.[0] || 'request_failed'); }
    else if (!DEMO) throw offline();
    else {
      if (p.company) return {ok:true};
      const d = loadDemo(), now = new Date().toISOString();
      d.leads.unshift({id:uid(), source:'contact_form', name:p.name, email:p.email, phone:p.phone||'', topic:p.topic||'', message:p.message, lang:p.lang, page:p.page,
        attribution:p.attribution, status:'new', notes:'', value_aed:null, booking_id:null, created_at:now, updated_at:now});
      saveDemo(); await delay();
    }
    track('generate_lead', {method:'contact_form', topic:p.topic||''});
    return {ok:true};
  },

  /* ---------------- admin API ---------------- */
  admin: {
    /* sign-in. Demo copy: password "demo"; the session lasts until the tab is closed. */
    authHash: AUTH_HASH ? Object.fromEntries(AUTH_HASH) : null,
    async session(){
      if (LIVE){ const {data} = await sb.auth.getSession(); return data.session; }
      try { return DEMO && sessionStorage.getItem('mbm-demo-auth') === '1' ? {demo:true} : null; } catch(e){ return null; }
    },
    async token(){ if (!LIVE) return null; const {data} = await sb.auth.getSession(); return data.session && data.session.access_token; },
    async signIn(email, password){
      if (LIVE){ const {data, error} = await sb.auth.signInWithPassword({email, password}); if (error) throw err(error.status === 429 ? 'rate_limited' : /invalid/i.test(error.message) ? 'invalid_login' : /confirm/i.test(error.message) ? 'not_confirmed' : 'request_failed', error.message); return data.session; }
      if (!DEMO) throw offline();
      await delay(); if (password !== 'demo') throw err('invalid_login');
      try { sessionStorage.setItem('mbm-demo-auth', '1'); } catch(e){}
      return {demo:true};
    },
    async signOut(){ if (LIVE){ try { await sb.auth.signOut(); } catch(e){} } try { sessionStorage.removeItem('mbm-demo-auth'); } catch(e){} },
    async isAdmin(){ if (LIVE) return unwrap(await sb.rpc('is_admin')) === true; return DEMO; },
    async resetPassword(email){
      if (!LIVE) throw offline();
      const {error} = await sb.auth.resetPasswordForEmail(email, {redirectTo: location.origin + location.pathname});
      if (error) throw err(error.status === 429 ? 'rate_limited' : 'request_failed', error.message);
    },
    async updatePassword(password){
      if (!LIVE) throw offline();
      const {error} = await sb.auth.updateUser({password});
      if (error) throw err(/weak|short|least/i.test(error.message) ? 'weak_password' : /same|different/i.test(error.message) ? 'same_password' : 'request_failed', error.message);
    },
    onAuthChange(cb){ if (LIVE) sb.auth.onAuthStateChange((ev, session) => cb(ev, session)); },
    async trips(){
      if (LIVE) return unwrap(await sb.from('trips').select('*').order('trip_date').order('start_time'));
      return delay(loadDemo().trips.slice().sort((a,b)=>(a.trip_date+a.start_time).localeCompare(b.trip_date+b.start_time)));
    },
    async saveTrip(t){
      const row = Object.assign({}, t); delete row.seats_left; delete row.example; delete row.created_at;
      if (LIVE){
        row.updated_at = new Date().toISOString();
        if (row.id) return unwrap(await sb.from('trips').update(row).eq('id', row.id).select().single());
        delete row.id; return unwrap(await sb.from('trips').insert(row).select().single());
      }
      const d = loadDemo();
      if (row.id){ const i = d.trips.findIndex(x=>x.id===row.id); d.trips[i] = Object.assign(d.trips[i], row); saveDemo(); return delay(d.trips[i]); }
      row.id = uid(); d.trips.push(row); saveDemo(); return delay(row);
    },
    async deleteTrip(id){
      if (LIVE){ unwrap(await sb.from('trips').delete().eq('id', id)); return; }
      const d = loadDemo(); if (d.bookings.some(b=>b.trip_id===id)) throw err('trip_has_bookings');
      d.trips = d.trips.filter(x=>x.id!==id); saveDemo();
    },
    async bookings(){
      if (LIVE) return unwrap(await sb.from('bookings').select('*').order('created_at', {ascending:false}));
      return delay(loadDemo().bookings.slice());
    },
    async updateBooking(id, patch){
      if (LIVE) return unwrap(await sb.from('bookings').update(patch).eq('id', id).select().single());
      const d = loadDemo(), b = d.bookings.find(x=>x.id===id); Object.assign(b, patch); saveDemo(); return delay(b);
    },
    async receiptUrl(path){
      if (!path) return null;
      if (LIVE) return unwrap(await sb.storage.from('receipts').createSignedUrl(path, 600)).signedUrl;
      return loadDemo().receipts[path] || null;
    },
    /* leads */
    async leads(){
      if (LIVE) return unwrap(await sb.from('leads').select('*').order('created_at', {ascending:false}).limit(5000));
      return delay(loadDemo().leads.slice());
    },
    async saveLead(row){
      row = Object.assign({}, row); delete row.example; row.updated_at = new Date().toISOString();
      if (LIVE){
        if (row.id) return unwrap(await sb.from('leads').update(row).eq('id', row.id).select().single());
        delete row.id; return unwrap(await sb.from('leads').insert(row).select().single());
      }
      const d = loadDemo();
      if (row.id){ const l = d.leads.find(x=>x.id===row.id); Object.assign(l, row); saveDemo(); return delay(l); }
      row.id = uid(); row.created_at = row.updated_at; d.leads.unshift(row); saveDemo(); return delay(row);
    },
    async deleteLead(id){
      if (LIVE){ unwrap(await sb.from('leads').delete().eq('id', id)); return; }
      const d = loadDemo(); d.leads = d.leads.filter(x=>x.id!==id); saveDemo();
    },
    resetDemo(){ if (!LIVE){ demo = demoSeed(); saveDemo(); } },
  },

  /* ---------------- CMS (website content) ---------------- */
  cms: {
    defaults: null,
    async loadDefaults(){
      if (!this.defaults) this.defaults = await (await fetch(new URL('assets/content.json', document.baseURI), {cache:'no-cache'})).json();
      return this.defaults;
    },
    /* {key: {draft, published, updated_at, published_at}} */
    async rows(){
      if (LIVE){
        const rows = unwrap(await sb.from('cms_content').select('key,draft,published,updated_at,published_at'));
        const o = {}; rows.forEach(r => o[r.key] = r); return o;
      }
      return clone(loadDemo().cms.rows);
    },
    async save(key, value){
      const now = new Date().toISOString();
      if (LIVE){ unwrap(await sb.from('cms_content').upsert({key, draft:value, updated_at:now})); return; }
      const c = loadDemo().cms; c.rows[key] = Object.assign(c.rows[key] || {published:null, published_at:null}, {draft:value, updated_at:now}); saveDemo();
    },
    async discard(key){
      if (LIVE){ unwrap(await sb.from('cms_content').update({draft:null}).eq('key', key)); return; }
      const c = loadDemo().cms; if (c.rows[key]) c.rows[key].draft = null; saveDemo();
    },
    async publish(note){
      let res;
      if (LIVE){
        res = unwrap(await sb.rpc('publish_cms', {note: note || null}));
        try { await this.revalidate(); } catch(e) { res.revalidate_error = e.message; }
        return res;
      }
      const c = loadDemo().cms, now = new Date().toISOString(); let n = 0;
      Object.values(c.rows).forEach(r => { if (r.draft !== null && r.draft !== undefined){ r.published = r.draft; r.draft = null; r.published_at = now; n++; } });
      const snap = {}; Object.entries(c.rows).forEach(([k,r]) => { if (r.published && !r.published._reset) snap[k] = r.published; });
      c.history.unshift({id: (c.history[0] ? c.history[0].id + 1 : 1), created_at: now, note: note || '', changed: n, snapshot: snap});
      c.history = c.history.slice(0, 30); saveDemo();
      return {changed: n};
    },
    async history(){
      if (LIVE) return unwrap(await sb.from('cms_history').select('id,created_at,note,changed').order('id', {ascending:false}).limit(50));
      return loadDemo().cms.history.map(h => ({id:h.id, created_at:h.created_at, note:h.note, changed:h.changed}));
    },
    async snapshot(id){
      if (LIVE) return unwrap(await sb.from('cms_history').select('snapshot').eq('id', id).single()).snapshot;
      return clone((loadDemo().cms.history.find(h => h.id === id) || {}).snapshot || {});
    },
    async restore(id){
      if (LIVE){ unwrap(await sb.rpc('restore_cms', {history_id: id})); return; }
      const c = loadDemo().cms, h = c.history.find(x => x.id === id); if (!h) throw err('not_found');
      const now = new Date().toISOString();
      Object.keys(c.rows).forEach(k => { c.rows[k].draft = h.snapshot[k] !== undefined ? clone(h.snapshot[k]) : {_reset:true}; c.rows[k].updated_at = now; });
      Object.keys(h.snapshot).forEach(k => { if (!c.rows[k]) c.rows[k] = {draft: clone(h.snapshot[k]), published:null, updated_at:now}; });
      saveDemo();
    },
    /* the live server re-reads published content right away */
    async revalidate(){
      const tok = await api.admin.token();
      const r = await fetch(new URL('/api/revalidate', location.origin), {method:'POST', headers:{Authorization:'Bearer '+tok}});
      if (!r.ok) throw err(r.status === 404 ? 'no_server' : 'revalidate_failed');
      return r.json();
    },
    async status(){
      try { const r = await fetch(new URL('/api/status', location.origin), {cache:'no-store'}); return r.ok ? await r.json() : null; } catch(e) { return null; }
    },
    /* renders a page (or llms.txt, sitemap.xml, robots.txt) with drafts + the unsaved edits in `overrides` */
    async preview(path, overrides){
      if (!LIVE) throw err('preview_needs_server');
      const tok = await api.admin.token();
      const r = await fetch(new URL('/api/preview', location.origin), {method:'POST', headers:{Authorization:'Bearer '+tok, 'Content-Type':'application/json'},
        body: JSON.stringify({path, overrides: overrides || {}})});
      if ([404,405,501,503].includes(r.status)) throw err('preview_needs_server');
      if (r.status === 401) throw err('not_admin');
      if (!r.ok) throw err('preview_failed');
      return r.json();   // {url: a short-lived link to the rendered page, type}
    },
    /* resized JPEGs → Supabase Storage 'media' bucket, served by the site at /media/... */
    async uploadImage(blob, path){
      if (LIVE){ unwrap(await sb.storage.from('media').upload(path, blob, {contentType:'image/jpeg', upsert:false, cacheControl:'31536000'})); return 'media/' + path; }
      return URL.createObjectURL(blob);
    },
    async removeImage(src){
      if (LIVE && src && src.startsWith('media/')){ await sb.storage.from('media').remove([src.slice(6)]); }
    },
  }
};
window.MBM = api;
})();
