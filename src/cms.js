/* macro by maryam · website CMS (texts, images, SEO, GEO, sitemap, tracking, publishing).
   Edits are saved as drafts in Supabase (cms_content). "Publish" puts every draft live at once and keeps a version
   in history. The live server re-renders pages from published content, so no rebuild is needed. */
(function(){
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const {esc, toast, openDrawer, closeDrawer, armDelete} = window.ADM;
const C = MBM.cms;
const SEP = '/';
const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const isReset = v => isObj(v) && v._reset === true;
const PAGES = ['index','about','gallery','projects','book','faq','contact'];
const PAGE_LABEL = {index:'Home', about:'About Maryam', gallery:'Gallery', projects:'Projects', book:'Book a trip', faq:'FAQ', contact:'Contact'};
const fileOf = p => p === 'index' ? '' : p + '.html';
const slug = s => String(s||'').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9\s-]/g,' ').trim().replace(/[\s_]+/g,'-').replace(/-+/g,'-').slice(0,60);
const fmtWhen = s => s ? new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'}).format(new Date(s)) : '—';

let D = null, rows = {};
const cache = {};          // view → {W: working copy of its sections, dirty: Set}

function merge(base, over){
  if (over === undefined || over === null) return clone(base);
  if (isObj(base) && isObj(over)){ const o = clone(base); for (const k in over) o[k] = k in base ? merge(base[k], over[k]) : clone(over[k]); return o; }
  return clone(over);
}
function current(key){
  const r = rows[key];
  if (r && r.draft !== null && r.draft !== undefined) return isReset(r.draft) ? clone(D[key]) : merge(D[key], r.draft);
  if (r && r.published !== null && r.published !== undefined && !isReset(r.published)) return merge(D[key], r.published);
  return clone(D[key]);
}
function liveValue(key){ const r = rows[key]; return r && r.published != null && !isReset(r.published) ? merge(D[key], r.published) : clone(D[key]); }
const pendingKeys = () => Object.keys(rows).filter(k => rows[k].draft !== null && rows[k].draft !== undefined);
function content(){ const c = {}; Object.keys(D).forEach(k => c[k] = current(k)); return c; }
const getP = (o, p) => p.split(SEP).reduce((x, k) => x == null ? undefined : x[k], o);
function setP(o, p, v){ const ks = p.split(SEP); let x = o; for (let i = 0; i < ks.length - 1; i++){ if (x[ks[i]] == null) x[ks[i]] = /^\d+$/.test(ks[i+1]) ? [] : {}; x = x[ks[i]]; } x[ks[ks.length-1]] = v; }

/* ---------- publish status in the top bar and nav ---------- */
function updatePending(){
  const n = pendingKeys().length;
  const b = $('#pubBadge'); if (b) b.textContent = n || '';
  const t = $('#pubTop'); if (t){ t.textContent = n ? `${n} unpublished change${n>1?'s':''} · Publish` : 'All changes published'; t.classList.toggle('attn', !!n); }
  $$('.a-nav a[data-cms]').forEach(a => { const v = a.getAttribute('href').slice(1); a.classList.toggle('unsaved', !!(cache[v] && cache[v].dirty.size)); });
}

/* ---------- field builders (all bind to the working copy through data-b paths) ---------- */
const val = (W, p) => { const v = getP(W, p); return v == null ? '' : v; };
const counter = (p, min, max) => `<span class="cnt" data-cnt="${p}" data-min="${min}" data-max="${max}"></span>`;
function inp(W, p, label, o={}){
  const id = 'f-' + p.replace(/[^\w]/g,'_');
  return `<div class="field${o.cls?' '+o.cls:''}"${o.dir?` dir="${o.dir}"`:''}><label for="${id}">${label}${o.max?counter(p,o.min||0,o.max):''}</label>
    ${o.area ? `<textarea id="${id}" data-b="${p}" rows="${o.rows||3}"${o.mono?' class="mono"':''}${o.ph?` placeholder="${esc(o.ph)}"`:''}>${esc(val(W,p))}</textarea>`
             : `<input id="${id}" data-b="${p}" type="${o.type||'text'}" value="${esc(val(W,p))}"${o.ph?` placeholder="${esc(o.ph)}"`:''}${o.type==='number'?' step="any"':''}${o.ltr?' dir="ltr"':''}>`}
    ${o.hint?`<small class="fhint">${o.hint}</small>`:''}</div>`;
}
function bi(W, base, label, o={}){   // base path without the _en/_ar suffix, e.g. "projects/0/title"
  return `<div class="g2 bi">${inp(W, base+'_en', label+' <i>EN</i>', o)}${inp(W, base+'_ar', label+' <i>AR</i>', Object.assign({}, o, {dir:'rtl'}))}</div>`;
}
function bi2(W, base, label, o={}){  // object with .en / .ar
  return `<div class="g2 bi">${inp(W, base+'/en', label+' <i>EN</i>', o)}${inp(W, base+'/ar', label+' <i>AR</i>', Object.assign({}, o, {dir:'rtl'}))}</div>`;
}
const chk = (W, p, label, hint) => `<label class="switch"><input type="checkbox" data-b="${p}" ${getP(W,p)?'checked':''}><span>${label}${hint?` <small class="muted">${hint}</small>`:''}</span></label>`;
function sel(W, p, label, opts, o={}){
  const id = 'f-' + p.replace(/[^\w]/g,'_'), v = String(val(W,p));
  return `<div class="field"><label for="${id}">${label}</label><select id="${id}" data-b="${p}">${opts.map(([k,l])=>`<option value="${esc(k)}"${String(k)===v?' selected':''}>${esc(l)}</option>`).join('')}</select>${o.hint?`<small class="fhint">${o.hint}</small>`:''}</div>`;
}
function lines(W, p, label, o={}){
  const id = 'f-' + p.replace(/[^\w]/g,'_');
  return `<div class="field"><label for="${id}">${label}</label><textarea id="${id}" data-b="${p}" data-lines rows="${o.rows||4}"${o.ltr?' dir="ltr"':''}>${esc((getP(W,p)||[]).join('\n'))}</textarea>${o.hint?`<small class="fhint">${o.hint}</small>`:''}</div>`;
}
function thumbOf(key, W){ const m = (W && W.media || current('media'))[key]; return m ? (m.thumb || m.src) : ''; }
function pick(W, p, label, o={}){
  const k = getP(W, p), m = (W.media || current('media'))[k];
  return `<div class="pick${o.small?' sm':''}"><span class="plabel">${label}</span><button type="button" class="pick-btn" data-pick="${p}" aria-label="Change image: ${esc(label)}">
    ${m ? `<img src="${esc(m.thumb||m.src)}" alt="">` : '<span class="ph">No image</span>'}<span class="pick-ch">Change</span></button>${o.clear&&k?`<button type="button" class="tlink small" data-act="clear" data-p="${p}">Remove</button>`:''}</div>`;
}
function listTools(listPath, i, n){
  return `<span class="li-tools"><button type="button" class="ib" data-act="up" data-list="${listPath}" data-i="${i}" ${i===0?'disabled':''} aria-label="Move up">↑</button><button type="button" class="ib" data-act="down" data-list="${listPath}" data-i="${i}" ${i===n-1?'disabled':''} aria-label="Move down">↓</button><button type="button" class="ib del" data-act="del" data-list="${listPath}" data-i="${i}" aria-label="Remove">✕</button></span>`;
}

/* ---------- images: resize in the browser, upload, describe ---------- */
function loadImg(file){ return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image_unreadable')); i.src = URL.createObjectURL(file); }); }
function toJpeg(img, max){
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob(b => b ? res({blob:b, w:c.width, h:c.height}) : rej(new Error('resize_failed')), 'image/jpeg', 0.86));
}
async function uploadImage(file, base){
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) throw Object.assign(new Error('Use a JPG, PNG or WebP image.'), {user:true});
  const img = await loadImg(file), full = await toJpeg(img, 2000), small = await toJpeg(img, 900);
  const name = `${slug(base) || 'photo'}-${Date.now().toString(36)}.jpg`;
  const src = await C.uploadImage(full.blob, name), thumb = await C.uploadImage(small.blob, 'thumbs/' + name);
  return {src, thumb, w: full.w, h: full.h, tw: small.w, th: small.h};
}
function usage(key, c){
  const L = c.layout, u = [];
  if (L.hero === key) u.push('Home: hero');
  (L.home_works||[]).forEach((k,i) => k === key && u.push(`Home: selected work ${i+1}`));
  if (L.home_night === key) u.push('Home: night band');
  if (L.menu_about === key) u.push('Menu: About panel'); if (L.menu_gallery === key) u.push('Menu: Gallery panel'); if (L.menu_projects === key) u.push('Menu: Projects panel');
  if (L.about_portrait === key) u.push('About: portrait'); if (L.about_story === key) u.push('About: story');
  (L.about_strip||[]).forEach((k,i) => k === key && u.push(`About: field strip ${i+1}`));
  c.gallery.forEach(g => g.media === key && u.push('Gallery' + (g.visible === false ? ' (hidden)' : '')));
  c.projects.forEach(p => { if ((p.images||[]).includes(key)) u.push(`Project: ${p.title_en}`); if (p.thumb === key) u.push(`Project list: ${p.title_en}`); });
  Object.entries(c.seo.pages).forEach(([p,s]) => s.og_image === key && u.push(`Share image: ${PAGE_LABEL[p]}`));
  if ((c.geo.person||{}).image === key) u.push('Schema: person image');
  return u;
}
function pickMedia(W, onPick, currentKey){
  const media = W.media || current('media'), keys = Object.keys(media);
  openDrawer(`<p class="eyebrow">Images</p><h2>Choose an image</h2>
    <div class="toolbar"><input type="search" id="pkQ" placeholder="Search by file name or description" aria-label="Search images"><label class="btn up-btn">Upload new<input type="file" id="pkUp" accept="image/jpeg,image/png,image/webp" hidden></label></div>
    <div class="mgrid pk" id="pkGrid">${keys.map(k => `<button type="button" class="mcard${k===currentKey?' on':''}" data-k="${esc(k)}" data-s="${esc((k+' '+(media[k].alt_en||'')).toLowerCase())}"><img src="${esc(media[k].thumb||media[k].src)}" alt="" loading="lazy"><span>${esc(k)}</span></button>`).join('')}</div>`);
  $('#pkGrid').onclick = e => { const b = e.target.closest('[data-k]'); if (b){ onPick(b.dataset.k); closeDrawer(); } };
  $('#pkQ').oninput = e => { const q = e.target.value.toLowerCase(); $$('#pkGrid .mcard').forEach(c => c.hidden = q && !c.dataset.s.includes(q)); };
  $('#pkUp').onchange = e => { const f = e.target.files[0]; if (f) mediaForm(null, W, k => onPick(k), f); };
}
/* add or edit one image; W must contain .media */
function mediaForm(key, W, onDone, presetFile){
  const isNew = !key, m = isNew ? {alt_en:'', alt_ar:''} : W.media[key];
  const c = Object.assign(content(), W), used = isNew ? [] : usage(key, c);
  openDrawer(`<form class="aform" id="mForm" novalidate><p class="eyebrow">${isNew?'New image':'Image'}</p><h2>${isNew?'Upload an image':esc(key)}</h2>
    ${isNew?'':`<img class="mprev" src="${esc(m.src)}" alt=""><p class="muted small">${m.w||'?'} × ${m.h||'?'} px · ${esc((m.src||'').split('/').pop())}</p>`}
    <div class="field"><label for="m-file">${isNew?'Photograph (JPG, PNG or WebP)':'Replace with a new file (optional)'}</label><input id="m-file" type="file" accept="image/jpeg,image/png,image/webp"><small class="fhint">Resized automatically to 2000 px and a 900 px thumbnail.</small></div>
    <div class="field"><label for="m-alt-en">Alt text EN ${'<span class="cnt" id="cntEn"></span>'}</label><textarea id="m-alt-en" rows="3" placeholder="What the photo shows · species · Maryam Aalali · UAE">${esc(m.alt_en)}</textarea>
      <small class="fhint">Describe the photo for Google Images and screen readers. Mention the subject, Maryam Aalali and the UAE where it is natural.</small></div>
    <div class="field" dir="rtl"><label for="m-alt-ar">النص البديل AR <span class="cnt" id="cntAr"></span></label><textarea id="m-alt-ar" rows="3">${esc(m.alt_ar)}</textarea></div>
    ${isNew?`<div class="field"><label for="m-key">Image name (used in the file name)</label><input id="m-key" dir="ltr" placeholder="e.g. jumping-spider-ghaf-macro-uae"><small class="fhint">Lowercase words separated by hyphens. Filled from the English alt text if left empty.</small></div>`:''}
    ${used.length?`<h3 class="sub">Used on</h3><ul class="used">${used.map(u=>`<li>${esc(u)}</li>`).join('')}</ul>`:(isNew?'':'<p class="muted small">Not used anywhere on the site.</p>')}
    <p class="err" id="mErr" hidden></p>
    <div class="a-actions"><button class="btn solid" type="submit" id="mSave">${isNew?'Upload':'Apply'}</button>${!isNew&&!used.length?'<button class="btn danger" type="button" id="mDel">Delete image</button>':''}</div></form>`);
  const cnt = (ta, out) => { const n = ta.value.length; out.textContent = n + '/125'; out.className = 'cnt ' + (n === 0 ? 'bad' : n > 125 ? 'warn' : 'ok'); };
  const en = $('#m-alt-en'), ar = $('#m-alt-ar'); cnt(en, $('#cntEn')); cnt(ar, $('#cntAr'));
  en.oninput = () => cnt(en, $('#cntEn')); ar.oninput = () => cnt(ar, $('#cntAr'));
  if (presetFile){ const dt = new DataTransfer(); dt.items.add(presetFile); $('#m-file').files = dt.files; }
  $('#mForm').addEventListener('submit', async e => {
    e.preventDefault(); const er = $('#mErr'); er.hidden = true;
    const file = $('#m-file').files[0], altEn = en.value.trim(), altAr = ar.value.trim();
    if (isNew && !file){ er.textContent = 'Choose an image to upload.'; er.hidden = false; return; }
    if (!altEn || !altAr){ er.textContent = 'Add the alt text in both languages. It helps the photo appear in image search.'; er.hidden = false; return; }
    let k = key;
    if (isNew){ k = slug($('#m-key').value) || slug(altEn).split('-').slice(0,6).join('-') || 'photo'; let n = 2, b = k; while (W.media[k]) k = `${b}-${n++}`; }
    const btn = $('#mSave'); btn.disabled = true; btn.textContent = 'Uploading…';
    try {
      const up = file ? await uploadImage(file, k) : {};
      W.media[k] = Object.assign({}, isNew ? {} : W.media[k], up, {alt_en: altEn, alt_ar: altAr});
      markDirty('media'); closeDrawer(); toast(file ? 'Image uploaded. Save to keep it.' : 'Image details updated. Save to keep them.');
      onDone && onDone(k);
    } catch(x){ er.textContent = x.user ? x.message : 'Upload failed. Check your connection and try again.'; er.hidden = false; btn.disabled = false; btn.textContent = isNew ? 'Upload' : 'Apply'; }
  });
  if ($('#mDel')) armDelete($('#mDel'), async () => { const src = W.media[key].src, th = W.media[key].thumb; delete W.media[key]; markDirty('media'); closeDrawer(); toast('Image removed. Save to confirm.'); C.removeImage(src).catch(()=>{}); C.removeImage(th).catch(()=>{}); rerender(); });
}

/* ---------- SEO checks ---------- */
function seoChecks(c){
  const out = [], add = (level, text, href) => out.push({level, text, href});
  const titles = {};
  PAGES.forEach(p => ['en','ar'].forEach(L => {
    const s = c.seo.pages[p] || {}, t = (s['title_'+L]||'').trim(), d = (s['desc_'+L]||'').trim(), nm = `${PAGE_LABEL[p]} (${L.toUpperCase()})`;
    if (!t) add('bad', `${nm}: missing page title`, '#seo'); else if (t.length > 60) add('warn', `${nm}: title is ${t.length} characters; Google shows about 60`, '#seo'); else if (t.length < 25) add('warn', `${nm}: title is short (${t.length} characters)`, '#seo');
    if (!d) add('bad', `${nm}: missing meta description`, '#seo'); else if (d.length > 160) add('warn', `${nm}: description is ${d.length} characters; aim for 120–160`, '#seo'); else if (d.length < 70) add('warn', `${nm}: description is short (${d.length} characters)`, '#seo');
    if (t) (titles[L+t] = titles[L+t] || []).push(nm);
    if (s.noindex && L === 'en') add('info', `${PAGE_LABEL[p]} is hidden from search engines (noindex)`, '#seo');
  }));
  Object.values(titles).filter(v => v.length > 1).forEach(v => add('warn', `Same title on ${v.join(' and ')}`, '#seo'));
  const media = c.media, usedKeys = new Set(Object.keys(media).filter(k => usage(k, c).length));
  const noAlt = [...usedKeys].filter(k => !media[k].alt_en || !media[k].alt_ar);
  if (noAlt.length) add('bad', `${noAlt.length} image${noAlt.length>1?'s':''} on the site without alt text in both languages`, '#media');
  if (!/^https:\/\/[^/]+\.[a-z]{2,}$/i.test((c.seo.domain||'').replace(/\/$/,''))) add('bad', 'Website address must start with https:// and have no path', '#seo');
  if (!c.tracking.gsc) add('warn', 'Google Search Console verification is not set', '#tracking');
  if (!c.tracking.ga4 && !c.tracking.gtm) add('warn', 'No Google Analytics measurement ID', '#tracking');
  if (!(c.geo.summary_en||'').trim()) add('warn', 'llms.txt has no summary for AI assistants', '#geo');
  if (c.faq.filter(q => q.visible !== false).length < 5) add('info', 'Fewer than 5 FAQ answers: FAQs feed Google rich results and AI answers', '#faq');
  const blocked = Object.entries(c.geo.ai_bots||{}).filter(([,ok]) => !ok).map(([b]) => b);
  if (blocked.length) add('info', `Blocked AI crawlers: ${blocked.join(', ')}`, '#geo');
  const total = PAGES.length * 2 * 2 + 4, bad = out.filter(x => x.level === 'bad').length, warn = out.filter(x => x.level === 'warn').length;
  return {items: out, score: Math.max(0, Math.round(100 - (bad * 2 + warn) / total * 100))};
}
function serp(c, p, L){
  const s = c.seo.pages[p] || {}, t = s['title_'+L] || '', d = s['desc_'+L] || '';
  const host = (c.seo.domain||'').replace(/^https?:\/\//,'').replace(/\/$/,'');
  const path = [L === 'ar' ? 'ar' : '', fileOf(p)].filter(Boolean).join(' › ');
  const cut = (x, n) => x.length > n ? x.slice(0, n-1).trimEnd() + '…' : x;
  return `<div class="serp" dir="${L==='ar'?'rtl':'ltr'}"><div class="serp-site"><span class="serp-ic"></span><span><b>${esc(c.seo['site_name_'+L]||c.seo.site_name_en)}</b><small dir="ltr">${esc(host)}${path?' › '+esc(path):''}</small></span></div>
    <div class="serp-t">${esc(cut(t, 62)) || '<i>No title</i>'}</div><div class="serp-d">${esc(cut(d, 160)) || '<i>No description</i>'}</div></div>`;
}

/* ---------- views ---------- */
const TEXT_GROUPS = [['home','Home'],['about','About'],['gallery','Gallery'],['projects','Projects'],['book','Book a trip'],['faq','FAQ page'],['contact','Contact'],['menu','Menu'],['footer','Footer'],['common','Shared labels']];
let textGroup = 'home', textQ = '';
const AI_BOTS = {GPTBot:'OpenAI training', 'OAI-SearchBot':'ChatGPT search', 'ChatGPT-User':'ChatGPT browsing for a user', ClaudeBot:'Anthropic training', 'Claude-SearchBot':'Claude search',
  PerplexityBot:'Perplexity answers', 'Google-Extended':'Gemini / Google AI training', 'Applebot-Extended':'Apple AI training', CCBot:'Common Crawl (used by many AI models)', 'meta-externalagent':'Meta AI', Bytespider:'ByteDance / TikTok AI'};
const LINK_OPTS = [['gallery.html','Gallery'],['gallery.html#butterflies','Gallery · butterflies'],['gallery.html#bees','Gallery · bees & wasps'],['gallery.html#spiders','Gallery · spiders'],['gallery.html#other','Gallery · other insects'],['book.html','Book a trip'],['contact.html','Contact'],['faq.html','FAQ'],['about.html','About'],['projects.html','Projects']];

const VIEWS = {
  text: { title:'Pages & text', keys:['text'], desc:'Every heading, paragraph, button and label on the site, in English and Arabic. Short HTML like <em>…</em> and <br> is allowed.',
    preview: () => (textGroup === 'menu' || textGroup === 'footer' || textGroup === 'common') ? '/index.html' : '/' + (textGroup === 'home' ? 'index' : textGroup) + '.html',
    render(W){
      const def = D.text, q = textQ.toLowerCase();
      const keys = Object.keys(W.text).filter(k => q ? (k + ' ' + W.text[k].en + ' ' + W.text[k].ar).toLowerCase().includes(q) : k.startsWith(textGroup + '.'));
      return `<div class="toolbar"><div class="seg" role="group" aria-label="Page">${TEXT_GROUPS.map(([g,l]) => `<button type="button" data-tg="${g}" aria-pressed="${!q && g===textGroup}">${l}</button>`).join('')}</div>
        <input type="search" id="textQ" value="${esc(textQ)}" placeholder="Search all text" aria-label="Search all text"></div>
        <div class="tfields">${keys.map(k => { const d = def[k] || {}, edited = d.en !== W.text[k].en || d.ar !== W.text[k].ar, ph = ((d.en||'').match(/\{[a-z]+\}/g)||[]);
          return `<div class="tf"><div class="tf-h"><b>${esc((d.en||k).replace(/<[^>]+>/g,'').slice(0,80))}</b><code>${esc(k)}</code>${edited?`<span class="pill warn">Edited</span><button type="button" class="tlink small" data-act="resettext" data-k="${esc(k)}">Reset to original</button>`:''}</div>
          <div class="g2"><div class="field"><textarea data-b="text${SEP}${k}${SEP}en" data-auto rows="1" aria-label="${esc(k)} English">${esc(W.text[k].en)}</textarea></div><div class="field" dir="rtl"><textarea data-b="text${SEP}${k}${SEP}ar" data-auto rows="1" aria-label="${esc(k)} Arabic">${esc(W.text[k].ar)}</textarea></div></div>
          ${ph.length?`<small class="fhint">Keep ${ph.join(' ')}: it is filled in automatically.</small>`:''}</div>`; }).join('') || '<p class="empty">No text matches.</p>'}</div>`;
    }},
  layout: { title:'Menu & page layout', keys:['nav','layout','media'], desc:'Menu names, which pages show in the menu, and which photographs appear in each fixed spot of the pages.', preview: () => '/index.html',
    render(W){
      const L = W.layout, faqs = current('faq');
      return `<h2>Menu</h2><div class="tbl-wrap"><table class="tbl edit"><thead><tr><th>Page</th><th>Name EN</th><th>Name AR</th><th>In menu</th></tr></thead><tbody>${PAGES.map(p => `<tr><td>${PAGE_LABEL[p]}<small>/${fileOf(p)}</small></td>
        <td><input data-b="nav/${p}/en" value="${esc(W.nav[p].en)}" aria-label="${PAGE_LABEL[p]} menu name English"></td><td dir="rtl"><input data-b="nav/${p}/ar" value="${esc(W.nav[p].ar)}" aria-label="${PAGE_LABEL[p]} menu name Arabic"></td>
        <td><label class="switch"><input type="checkbox" data-b="nav/${p}/menu" ${W.nav[p].menu!==false?'checked':''} aria-label="Show ${PAGE_LABEL[p]} in menu"><span></span></label></td></tr>`).join('')}</tbody></table></div>
        <h2>Home page</h2><div class="picks">${pick(W,'layout/hero','Hero (loupe image)')}${pick(W,'layout/home_night','Night band')}</div>
        <h3 class="sub">Selected works (5)</h3><div class="picks">${[0,1,2,3,4].map(i => pick(W,`layout/home_works/${i}`,`Work ${i+1}`,{small:true})).join('')}</div>
        <h3 class="sub">Questions shown on the home page</h3><div class="g3">${[0,1,2].map(i => sel(W,`layout/home_faq/${i}`,`Question ${i+1}`, faqs.map(q => [q.id, q.q_en]))).join('')}</div>
        <h2>About page</h2><div class="picks">${pick(W,'layout/about_portrait','Portrait')}${pick(W,'layout/about_story','My story')}</div>
        <h3 class="sub">Behind the lens strip (4)</h3><div class="picks">${[0,1,2,3].map(i => pick(W,`layout/about_strip/${i}`,`Photo ${i+1}`,{small:true})).join('')}</div>
        <h2>Mega menu panels</h2><div class="picks">${pick(W,'layout/menu_about','About panel',{small:true})}${pick(W,'layout/menu_gallery','Gallery panel',{small:true})}${pick(W,'layout/menu_projects','Projects panel',{small:true})}</div>`;
    }},
  media: { title:'Images', keys:['media'], desc:'Every image the site uses. Replace a photo, or write alt text so it appears in Google Images and works with screen readers.', preview: () => '/gallery.html',
    render(W){
      const c = Object.assign(content(), W), keys = Object.keys(W.media);
      return `<div class="toolbar"><button type="button" class="btn solid" data-act="upload">Upload image</button><input type="search" id="mQ" placeholder="Search images" aria-label="Search images">
        <label class="switch"><input type="checkbox" id="mMissing"><span>Missing alt text only</span></label></div>
        <div class="mgrid" id="mGrid">${keys.map(k => { const m = W.media[k], u = usage(k, c), ok = m.alt_en && m.alt_ar;
          return `<button type="button" class="mcard${ok?'':' noalt'}" data-mk="${esc(k)}" data-s="${esc((k+' '+m.alt_en).toLowerCase())}"><img src="${esc(m.thumb||m.src)}" alt="" loading="lazy">
            <span>${esc(k)}</span><small>${ok?'Alt text ✓':'<b>Alt text missing</b>'} · ${u.length?`used ${u.length}×`:'not used'}</small></button>`; }).join('')}</div>`;
    }},
  gallery: { title:'Gallery', keys:['gallery','gallery_cats','media'], desc:'The photographs in the gallery, their order, names and scientific groups. Catalogue numbers (No. 01…) follow this order.', preview: () => '/gallery.html',
    render(W){
      const cats = W.gallery_cats.map(c => [c.id, c.en]);
      return `<div class="a-head"><h2>Photographs</h2><button type="button" class="btn solid" data-act="gadd">Add photograph</button></div>
        <div class="glist">${W.gallery.map((g,i) => `<div class="gl${g.visible===false?' off':''}">${pick(W,`gallery/${i}/media`,`No. ${String(i+1).padStart(2,'0')}`,{small:true})}
          <div class="gl-f">${bi(W,`gallery/${i}/name`,'Name')}<div class="g3">${inp(W,`gallery/${i}/taxon`,'Scientific group',{ltr:true})}${sel(W,`gallery/${i}/cat`,'Section',cats)}<div class="sw-col">${chk(W,`gallery/${i}/italic`,'Italic name')}${chk(W,`gallery/${i}/visible`,'Visible')}</div></div></div>
          ${listTools('gallery', i, W.gallery.length)}</div>`).join('')}</div>
        <h2>Sections</h2><div class="cards">${W.gallery_cats.map((c,i) => `<div class="card"><p class="eyebrow">#${esc(c.id)}</p>${bi2(W,`gallery_cats/${i}`,'Name')}${bi(W,`gallery_cats/${i}/desc`,'Menu description')}</div>`).join('')}</div>`;
    }},
  projects: { title:'Projects', keys:['projects','practice','media'], desc:'The projects page, the projects list on the home page and in the menu, and the “What I do” cards on the About page.', preview: () => '/projects.html',
    render(W){
      return `<div class="a-head"><h2>Projects</h2><button type="button" class="btn solid" data-act="padd">Add project</button></div>
        ${W.projects.map((p,i) => `<details class="card proj-ed"${i===0?' open':''}><summary><b>${esc(p.title_en||'New project')}</b>${p.visible===false?'<span class="pill">Hidden</span>':''}${listTools('projects', i, W.projects.length)}</summary>
          <div class="g3">${inp(W,`projects/${i}/id`,'Anchor (projects.html#…)',{ltr:true,hint:'Lowercase, no spaces. Used in links.'})}<div class="sw-col">${chk(W,`projects/${i}/visible`,'Visible on the website')}</div></div>
          ${bi(W,`projects/${i}/title`,'Title')}${bi(W,`projects/${i}/short`,'Short line (home & menu)')}${bi(W,`projects/${i}/eyebrow`,'Small label above the title')}
          ${bi(W,`projects/${i}/body`,'Description',{area:true,rows:5})}
          <h3 class="sub">Tags</h3>${(p.tags||[]).map((t,j) => `<div class="tagrow">${bi2(W,`projects/${i}/tags/${j}`,'Tag')}${listTools(`projects${SEP}${i}${SEP}tags`, j, p.tags.length)}</div>`).join('')}<button type="button" class="tlink small" data-act="tadd" data-i="${i}">Add tag</button>
          <h3 class="sub">Photographs (2 or 3; the first one is large when there are 3)</h3><div class="picks">${[0,1,2].map(j => pick(W,`projects/${i}/images/${j}`,`Photo ${j+1}`,{small:true,clear:j===2})).join('')}${pick(W,`projects/${i}/thumb`,'List thumbnail',{small:true})}</div>
          <div class="g3">${inp(W,`projects/${i}/link_text_en`,'Link text EN')}${inp(W,`projects/${i}/link_text_ar`,'Link text AR',{dir:'rtl'})}${sel(W,`projects/${i}/link_href`,'Link goes to',LINK_OPTS.concat([['','No link']]))}</div>
        </details>`).join('')}
        <div class="a-head"><h2>About page · “What I do” cards</h2><button type="button" class="btn" data-act="pradd">Add card</button></div>
        <div class="cards">${W.practice.map((x,i) => `<div class="card">${listTools('practice', i, W.practice.length)}${bi(W,`practice/${i}/title`,'Title')}${bi(W,`practice/${i}/text`,'Text',{area:true,rows:2})}
          ${sel(W,`practice/${i}/href`,'Links to', W.projects.map(p => ['projects.html#'+p.id, 'Project: '+p.title_en]).concat(LINK_OPTS))}</div>`).join('')}</div>`;
    }},
  faq: { title:'FAQ', keys:['faq'], desc:'Questions on the FAQ page. They also feed Google FAQ results (schema) and llms.txt for AI assistants. Questions with the same section name are grouped.', preview: () => '/faq.html',
    render(W){
      return `<div class="a-head"><span></span><button type="button" class="btn solid" data-act="qadd">Add question</button></div>
        ${W.faq.map((q,i) => `<details class="card"${i<1?' open':''}><summary><b>${esc(q.q_en||'New question')}</b><small class="muted">${esc(q.group_en)}</small>${q.visible===false?'<span class="pill">Hidden</span>':''}${listTools('faq', i, W.faq.length)}</summary>
          ${bi(W,`faq/${i}/group`,'Section')}${bi(W,`faq/${i}/q`,'Question')}${bi(W,`faq/${i}/a`,'Answer',{area:true,rows:4,hint:'Leave an empty line between paragraphs.'})}${chk(W,`faq/${i}/visible`,'Visible on the website')}</details>`).join('')}`;
    }},
  business: { title:'Contact & payment', keys:['site','booking','topics'], desc:'Contact details used across the site, the bank details shown on the booking form, and the topics on the contact form.', preview: () => '/contact.html',
    render(W){
      return `<h2>Identity</h2>${bi(W,'site/name','Name')}<div class="g2">${inp(W,'site/brand','Brand word mark',{hint:'Shown next to the logo, e.g. “macro by maryam”.'})}${inp(W,'site/copyright','Copyright holder')}</div>
        <h2>Contact</h2><div class="g2">${inp(W,'site/email','Email',{type:'email',ltr:true})}${inp(W,'site/instagram','Instagram username',{ltr:true,hint:'Without @'})}</div>
        <div class="g2">${inp(W,'site/phone','Phone / WhatsApp (international)',{ltr:true,ph:'+9715XXXXXXXX'})}${inp(W,'site/phone_display','Phone as displayed',{ltr:true,ph:'+971 5X XXX XXXX'})}</div>
        ${bi(W,'site/location','Based in')}
        <h3 class="sub">Other profiles (footer, schema sameAs)</h3>${(W.site.socials||[]).map((x,i) => `<div class="tagrow"><div class="g2">${inp(W,`site/socials/${i}/label`,'Label',{ph:'YouTube'})}${inp(W,`site/socials/${i}/url`,'URL',{ltr:true,ph:'https://'})}</div>${listTools(`site${SEP}socials`, i, W.site.socials.length)}</div>`).join('')}
        <button type="button" class="tlink small" data-act="soadd">Add profile</button>
        <h2>Booking form</h2>${bi(W,'booking/note','Message at the top of the form',{area:true,rows:2})}
        <div class="g3">${inp(W,'booking/bank_name','Bank name')}${inp(W,'booking/account_holder','Account holder')}${inp(W,'booking/account_number','Account number',{ltr:true})}</div>
        <div class="g3">${inp(W,'booking/iban','IBAN',{ltr:true})}${inp(W,'booking/swift','SWIFT / BIC',{ltr:true})}${inp(W,'booking/currency','Currency',{ltr:true})}</div>
        <p class="muted small">Check every digit before publishing: visitors copy these details to pay.</p>
        <div class="a-head"><h2>Contact form topics</h2><button type="button" class="btn" data-act="toadd">Add topic</button></div>
        ${W.topics.map((x,i) => `<div class="tagrow">${bi2(W,`topics/${i}`,'Topic')}${listTools('topics', i, W.topics.length)}</div>`).join('')}`;
    }},
  seo: { title:'SEO', keys:['seo','media'], desc:'Titles and descriptions Google shows, share images, and indexing per page. The checklist updates as you type.', preview: () => '/index.html',
    render(W){
      const c = Object.assign(content(), W), chk2 = seoChecks(c);
      const freq = ['always','hourly','daily','weekly','monthly','yearly','never'].map(x => [x,x]), prio = ['1.0','0.9','0.8','0.7','0.6','0.5','0.4','0.3'].map(x => [x,x]);
      return `<div class="health"><div class="score ${chk2.score>=90?'ok':chk2.score>=70?'warn':'bad'}"><b>${chk2.score}</b><span>SEO health</span></div>
        <ul>${chk2.items.map(x => `<li class="${x.level}"><a href="${x.href}">${esc(x.text)}</a></li>`).join('') || '<li class="ok">No issues found.</li>'}</ul></div>
        <h2>Website</h2><div class="g3">${inp(W,'seo/domain','Website address',{ltr:true,hint:'Used for canonical links, hreflang, sitemap and share previews.'})}${inp(W,'seo/site_name_en','Site name EN')}${inp(W,'seo/site_name_ar','Site name AR',{dir:'rtl'})}</div>
        ${chk(W,'seo/image_sitemap','Include images in sitemap.xml','helps Google Images')}
        <h2>Pages</h2>${PAGES.map(p => `<details class="card seo-p"${p==='index'?' open':''}><summary><b>${PAGE_LABEL[p]}</b><small class="muted">/${fileOf(p)}</small>${W.seo.pages[p].noindex?'<span class="pill warn">noindex</span>':''}</summary>
          <div class="g2"><div>${inp(W,`seo/pages/${p}/title_en`,'Title EN',{max:60,min:30})}${inp(W,`seo/pages/${p}/desc_en`,'Description EN',{area:true,rows:3,max:160,min:120})}<div data-serp="${p}/en">${serp(c,p,'en')}</div></div>
          <div dir="rtl">${inp(W,`seo/pages/${p}/title_ar`,'العنوان AR',{max:60,min:30})}${inp(W,`seo/pages/${p}/desc_ar`,'الوصف AR',{area:true,rows:3,max:160,min:120})}<div data-serp="${p}/ar">${serp(c,p,'ar')}</div></div></div>
          <div class="g3 seo-x">${pick(W,`seo/pages/${p}/og_image`,'Share image (WhatsApp, LinkedIn…)',{small:true})}<div class="sw-col">${chk(W,`seo/pages/${p}/noindex`,'Hide from search engines (noindex)')}${chk(W,`seo/pages/${p}/sitemap`,'Include in sitemap.xml')}</div>
          <div class="g2">${sel(W,`seo/pages/${p}/priority`,'Sitemap priority',prio)}${sel(W,`seo/pages/${p}/changefreq`,'Change frequency',freq)}</div></div></details>`).join('')}`;
    }},
  geo: { title:'GEO & llms.txt', keys:['geo','media'], desc:'How AI assistants (ChatGPT, Claude, Perplexity, Gemini) read and describe Maryam: the llms.txt summary, structured data about her and her services, and which AI crawlers may visit.', preview: () => '/llms.txt',
    render(W){
      const g = W.geo;
      return `<h2>llms.txt</h2><p class="muted small">A plain-text brief at <code>/llms.txt</code> that AI tools read to understand the site.</p>
        ${inp(W,'geo/summary_en','Summary (one paragraph, English)',{area:true,rows:4,hint:'Who she is, what she does, where. Write it the way you want AI answers to describe her.'})}
        ${inp(W,'geo/notes_en','Notes',{area:true,rows:2})}
        ${lines(W,'geo/facts','Key facts (one per line)',{rows:7,hint:'Contact details and the list of species in the gallery are added automatically.'})}
        <div class="sw-row">${chk(W,'geo/include_pages','List every page')}${chk(W,'geo/include_faq','Include the FAQ')}${chk(W,'geo/include_gallery','List gallery species')}</div>
        ${inp(W,'geo/extra_md','Extra section (Markdown)',{area:true,rows:4,mono:true,ph:'## Press\n- Featured in …'})}
        <h2>Structured data about Maryam (schema.org Person)</h2>
        ${bi(W,'geo/person/job','Job title')}${bi(W,'geo/person/desc','Short description',{area:true,rows:2})}
        <div class="g3">${pick(W,'geo/person/image','Photo of Maryam',{small:true})}${inp(W,'geo/person/nationality','Nationality')}${inp(W,'geo/person/area','Area served')}</div>
        <div class="g2">${lines(W,'geo/person/knows','Topics she is an expert in (one per line)',{rows:6})}${lines(W,'geo/person/same_as','Her profiles elsewhere (one URL per line)',{rows:6,ltr:true,hint:'Instagram, YouTube, press pages… Helps search engines and AI connect them to her.'})}</div>
        <div class="a-head"><h2>Services (schema.org Service)</h2><button type="button" class="btn" data-act="svadd">Add service</button></div>
        <div class="cards">${(g.services||[]).map((sv,i) => `<div class="card">${listTools(`geo${SEP}services`, i, g.services.length)}${bi(W,`geo/services/${i}/name`,'Service')}${bi(W,`geo/services/${i}/desc`,'Description',{area:true,rows:2})}</div>`).join('')}</div>
        <h2>AI crawlers</h2><p class="muted small">Allowed crawlers can read the site and cite it in AI answers. Blocking one adds a rule to robots.txt.</p>
        <div class="bots">${Object.keys(AI_BOTS).concat(Object.keys(g.ai_bots||{}).filter(b => !AI_BOTS[b])).map(b => `<label class="switch"><input type="checkbox" data-b="geo/ai_bots/${b}" ${(g.ai_bots||{})[b]!==false?'checked':''}><span><b>${esc(b)}</b> <small class="muted">${esc(AI_BOTS[b]||'')}</small></span></label>`).join('')}</div>
        <div class="a-actions"><button type="button" class="btn" data-act="pv" data-path="/llms.txt">Preview llms.txt</button></div>`;
    }},
  sitemap: { title:'Sitemap & robots', keys:['robots','seo'], desc:'Which addresses search engines may crawl, and the sitemap they read. Page priorities and noindex are set on the SEO screen.', preview: () => '/sitemap.xml',
    render(W){
      const dom = (W.seo.domain||'').replace(/\/$/,''), inc = PAGES.filter(p => W.seo.pages[p].sitemap !== false && !W.seo.pages[p].noindex);
      return `<h2>sitemap.xml</h2><p class="muted small">${inc.length * 2} addresses (English and Arabic), each with its images and language alternates. Submit <code>${esc(dom)}/sitemap.xml</code> once in Google Search Console and Bing Webmaster Tools; it updates itself.</p>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Page</th><th>In sitemap</th><th>Priority</th><th>Frequency</th></tr></thead><tbody>${PAGES.map(p => { const s = W.seo.pages[p];
          return `<tr><td>${PAGE_LABEL[p]}<small dir="ltr">${esc(dom)}/${fileOf(p)}</small></td><td>${s.noindex?'<span class="pill warn">noindex</span>':s.sitemap===false?'<span class="pill">No</span>':'<span class="pill ok">Yes</span>'}</td><td class="num">${esc(s.priority)}</td><td>${esc(s.changefreq)}</td></tr>`; }).join('')}</tbody></table></div>
        <h2>robots.txt</h2>${lines(W,'robots/disallow','Blocked paths (one per line)',{rows:4,ltr:true,hint:'Keep /admin.html and /api/ blocked.'})}
        ${inp(W,'robots/extra','Extra rules',{area:true,rows:4,mono:true,ph:'User-agent: SomeBot\nDisallow: /'})}
        <p class="muted small">AI crawler rules are set on the GEO screen.</p>
        <div class="a-actions"><button type="button" class="btn" data-act="pv" data-path="/robots.txt">Preview robots.txt</button><button type="button" class="btn" data-act="pv" data-path="/sitemap.xml">Preview sitemap.xml</button></div>`;
    }},
  tracking: { title:'Tracking & verification', keys:['tracking'], desc:'Analytics and search-console codes added to every page. Lead and booking forms send a generate_lead event to Google Analytics and a Lead event to Meta.', preview: () => '/index.html',
    render(W){
      return `<div class="g2">${inp(W,'tracking/ga4','Google Analytics 4 measurement ID',{ltr:true,ph:'G-XXXXXXXXXX'})}${inp(W,'tracking/gtm','Google Tag Manager container ID',{ltr:true,ph:'GTM-XXXXXXX',hint:'Optional. If you use GTM for GA4, leave the GA4 field empty to avoid double counting.'})}</div>
        <div class="g2">${inp(W,'tracking/gsc','Google Search Console verification code',{ltr:true,hint:'Only the content="…" value of the HTML tag.'})}${inp(W,'tracking/bing','Bing Webmaster verification code',{ltr:true})}</div>
        <div class="g2">${inp(W,'tracking/meta_pixel','Meta (Facebook / Instagram) Pixel ID',{ltr:true,ph:'123456789012345'})}<div></div></div>
        <h2>Custom code</h2><p class="muted small">For other tools (TikTok pixel, Hotjar, Clarity). Code runs on every page, so paste only snippets from trusted providers.</p>
        ${inp(W,'tracking/head_code','Inside <head>',{area:true,rows:5,mono:true})}${inp(W,'tracking/body_code','Start of <body>',{area:true,rows:4,mono:true})}`;
    }},
};
const VIEW_NAMES = Object.keys(VIEWS).concat(['publish']);

/* ---------- view shell: working copy, save bar, preview ---------- */
let active = null;
function ws(v){
  if (!cache[v]){ const W = {}; VIEWS[v].keys.forEach(k => W[k] = current(k)); cache[v] = {W, dirty: new Set()}; }
  return cache[v];
}
function markDirty(key){ const s = cache[active]; if (!s) return; s.dirty.add(key); $('#saveBar').hidden = false; updatePending(); }
function rerender(){ if (active) renderView(active, true); }
function renderView(v, keepScroll){
  const y = window.scrollY, V = VIEWS[v], s = ws(v);
  $('#cmsView').innerHTML = `<div class="a-head"><div><h1>${V.title}</h1><p>${esc(V.desc)}</p></div>
      <div class="a-actions"><button type="button" class="btn" data-act="preview">Preview</button></div></div>
    <div class="cms-body aform">${V.render(s.W)}</div>
    <div class="savebar" id="saveBar"${s.dirty.size?'':' hidden'}><span>Unsaved changes</span><button type="button" class="btn" data-act="discard">Discard</button><button type="button" class="btn" data-act="save">Save draft</button><button type="button" class="btn solid" data-act="savepub">Save &amp; publish</button></div>`;
  $$('#cmsView [data-auto]').forEach(autosize); $$('#cmsView [data-cnt]').forEach(updCnt);
  if (keepScroll) window.scrollTo(0, y);
}
function autosize(t){ t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 420) + 'px'; }
function updCnt(el){
  const v = String(getP(cache[active].W, el.dataset.cnt) || ''), n = v.length, min = +el.dataset.min, max = +el.dataset.max;
  el.textContent = n + '/' + max; el.className = 'cnt ' + (!n ? 'bad' : n > max ? 'warn' : n < min ? 'warn' : 'ok');
}
async function save(andPublish){
  const s = cache[active]; if (!s || !s.dirty.size) return;
  const btn = $(`#saveBar [data-act=${andPublish ? 'savepub' : 'save'}]`), label = btn.innerHTML;
  $$('#saveBar button').forEach(b => b.disabled = true); btn.textContent = andPublish ? 'Publishing…' : 'Saving…';
  try {
    for (const k of s.dirty){ await C.save(k, s.W[k]); }
    rows = await C.rows();
    Object.keys(cache).forEach(v => { if (v !== active && !cache[v].dirty.size) delete cache[v]; });
    s.dirty.clear(); $('#saveBar').hidden = true;
    if (andPublish){
      const r = await C.publish('Quick publish · ' + VIEWS[active].title);
      rows = await C.rows(); Object.keys(cache).forEach(v => { if (!cache[v].dirty.size) delete cache[v]; });
      toast(!MBM.live ? 'Published in this review copy (example data).' : r.revalidate_error ? 'Published. The website shows it within a minute.' : 'Published. The website is updated.');
    } else toast('Saved as a draft. Publish to put it on the website.');
    updatePending();
  } catch(x){ toast(x && x.code === 'not_admin' ? 'Your session has expired. Sign in again.' : 'Could not save. Check your connection and try again. Your edits are still here.', 1); }
  finally { $$('#saveBar button').forEach(b => b.disabled = false); btn.innerHTML = label; }
}
async function preview(path){
  const s = cache[active], over = s ? Object.fromEntries([...VIEWS[active].keys].map(k => [k, s.W[k]])) : {};
  let pages = PAGES.flatMap(p => [['/'+(p==='index'?'index':p)+'.html', PAGE_LABEL[p]+' · EN'], ['/ar/'+(p==='index'?'index':p)+'.html', PAGE_LABEL[p]+' · AR']]).concat([['/llms.txt','llms.txt'],['/sitemap.xml','sitemap.xml'],['/robots.txt','robots.txt']]);
  openDrawer(`<p class="eyebrow">Preview · drafts and unsaved changes</p><div class="pv-head"><h2>Preview</h2><select id="pvPath" aria-label="Page to preview">${pages.map(([p,l]) => `<option value="${p}"${p===path?' selected':''}>${l}</option>`).join('')}</select></div><div id="pvBody" class="pv-body"><p class="muted">Rendering…</p></div>`);
  $('.drawer-in').classList.add('wide');
  const go = async p => {
    const box = $('#pvBody'); box.innerHTML = '<p class="muted">Rendering…</p>';
    try {
      const res = await C.preview(p, over);
      if (res.type !== 'text/html'){ const t = await (await fetch(res.url, {cache:'no-store'})).text(); box.innerHTML = `<pre class="code">${esc(t)}</pre>`; return; }
      const f = document.createElement('iframe'); f.className = 'pv-frame'; f.setAttribute('sandbox', 'allow-scripts allow-popups'); f.title = 'Page preview'; f.src = res.url; box.innerHTML = ''; box.appendChild(f);
    } catch(x){
      box.innerHTML = x.code === 'preview_needs_server'
        ? `<p class="muted">Page previews are rendered by the live server, so they work in the live admin on Replit. In this review copy, use Save &amp; publish and open the page.</p>`
        : x.code === 'not_admin' ? `<p class="err">Your session has expired. Sign in again to preview.</p>`
        : `<p class="err">The preview could not be rendered. Try again in a moment.</p>`;
    }
  };
  $('#pvPath').onchange = e => go(e.target.value);
  go(path);
}

/* ---------- events (delegated once on #cmsView) ---------- */
function bindEvents(){
  const root = $('#cmsView');
  root.addEventListener('input', e => {
    const t = e.target, p = t.dataset.b;
    if (t.id === 'textQ'){ textQ = t.value; clearTimeout(bindEvents.tq); bindEvents.tq = setTimeout(() => { renderView('text'); const q = $('#textQ'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 250); return; }
    if (t.id === 'mQ' || t.id === 'mMissing'){ filterMedia(); return; }
    if (!p) return;
    const s = cache[active]; let v;
    if (t.type === 'checkbox') v = t.checked; else if (t.type === 'number') v = t.value === '' ? null : +t.value;
    else if ('lines' in t.dataset) v = t.value.split('\n').map(x => x.trim()).filter(Boolean); else v = t.value;
    setP(s.W, p, v); markDirty(p.split(SEP)[0]);
    if ('auto' in t.dataset) autosize(t);
    $$(`#cmsView [data-cnt="${p}"]`).forEach(updCnt);
    const m = p.match(/^seo\/pages\/(\w+)\/(title|desc)_(en|ar)$/);
    if (m){ const box = $(`[data-serp="${m[1]}/${m[3]}"]`); if (box) box.innerHTML = serp(Object.assign(content(), s.W), m[1], m[3]); }
  });
  root.addEventListener('change', e => { if (e.target.matches('select[data-b], input[type=checkbox][data-b]')) e.target.dispatchEvent(new Event('input', {bubbles:true})); if (e.target.id === 'mMissing') filterMedia(); });
  root.addEventListener('click', async e => {
    const tg = e.target.closest('[data-tg]'); if (tg){ textGroup = tg.dataset.tg; textQ = ''; renderView('text'); return; }
    const pk = e.target.closest('[data-pick]');
    if (pk){ const s = cache[active]; if (!s.W.media) s.W.media = current('media'); pickMedia(s.W, k => { setP(s.W, pk.dataset.pick, k); markDirty(pk.dataset.pick.split(SEP)[0]); rerender(); }, getP(s.W, pk.dataset.pick)); return; }
    const mc = e.target.closest('[data-mk]'); if (mc){ mediaForm(mc.dataset.mk, cache[active].W, () => rerender()); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    e.preventDefault();
    const s = cache[active], W = s && s.W, a = b.dataset.act;
    if (a === 'save') return save(false);
    if (a === 'savepub') return save(true);
    if (a === 'discard'){ delete cache[active]; renderView(active); updatePending(); toast('Changes discarded'); return; }
    if (a === 'preview') return preview(VIEWS[active].preview());
    if (a === 'pv') return preview(b.dataset.path);
    if (a === 'upload') return mediaForm(null, W, () => rerender());
    if (['up','down','del'].includes(a)){
      const list = getP(W, b.dataset.list), i = +b.dataset.i;
      if (a === 'del') list.splice(i, 1); else { const j = a === 'up' ? i - 1 : i + 1; [list[i], list[j]] = [list[j], list[i]]; }
      markDirty(b.dataset.list.split(SEP)[0]); rerender(); return;
    }
    if (a === 'clear'){ const p = b.dataset.p, parts = p.split(SEP), idx = +parts.pop(), arr = getP(W, parts.join(SEP)); if (Array.isArray(arr)) arr.splice(idx, 1); else setP(W, p, ''); markDirty(p.split(SEP)[0]); rerender(); return; }
    if (a === 'resettext'){ W.text[b.dataset.k] = clone(D.text[b.dataset.k]); markDirty('text'); rerender(); return; }
    const add = (list, item, key) => { getP(W, list).push(item); markDirty(key || list.split(SEP)[0]); rerender(); };
    if (a === 'tadd') return add(`projects${SEP}${b.dataset.i}${SEP}tags`, {en:'', ar:''}, 'projects');
    if (a === 'padd'){ W.projects.push({id:'project-'+(W.projects.length+1), visible:false, title_en:'New project', title_ar:'', short_en:'', short_ar:'', eyebrow_en:'', eyebrow_ar:'', body_en:'', body_ar:'', tags:[], images:[], thumb:'', link_text_en:'', link_text_ar:'', link_href:''}); markDirty('projects'); rerender(); toast('Project added (hidden until you tick Visible)'); return; }
    if (a === 'pradd') return add('practice', {href:'projects.html', title_en:'', title_ar:'', text_en:'', text_ar:''});
    if (a === 'qadd'){ const last = W.faq[W.faq.length-1] || {}; W.faq.push({id:'q'+Date.now().toString(36), group_en:last.group_en||'', group_ar:last.group_ar||'', q_en:'', q_ar:'', a_en:'', a_ar:'', visible:true}); markDirty('faq'); rerender(); window.scrollTo(0, document.body.scrollHeight); return; }
    if (a === 'toadd') return add('topics', {en:'', ar:''});
    if (a === 'soadd'){ W.site.socials = W.site.socials || []; return add(`site${SEP}socials`, {label:'', url:''}, 'site'); }
    if (a === 'svadd') return add(`geo${SEP}services`, {name_en:'', name_ar:'', desc_en:'', desc_ar:''}, 'geo');
    if (a === 'gadd'){
      const inGallery = new Set(W.gallery.map(g => g.media));
      pickMedia(W, k => { W.gallery.push({media:k, cat:'other', name_en:'', name_ar:'', taxon:'', italic:false, visible:true}); markDirty('gallery'); if (!inGallery.has(k)) toast('Added at the end of the gallery. Add its name and section.'); rerender(); window.scrollTo(0, 0); });
      return;
    }
  });
}
function filterMedia(){
  const q = ($('#mQ')||{}).value || '', miss = ($('#mMissing')||{}).checked;
  $$('#mGrid .mcard').forEach(c => c.hidden = (q && !c.dataset.s.includes(q.toLowerCase())) || (miss && !c.classList.contains('noalt')));
}

/* ---------- publish & history ---------- */
const SECTION_LABEL = {site:'Contact & identity', text:'Pages & text', nav:'Menu', layout:'Page images', media:'Images', gallery:'Gallery', gallery_cats:'Gallery sections', projects:'Projects',
  practice:'About · What I do', faq:'FAQ', topics:'Contact form topics', booking:'Booking & bank details', seo:'SEO', geo:'GEO & llms.txt', robots:'robots.txt', tracking:'Tracking'};
async function renderPublish(){
  const pend = pendingKeys();
  $('#cmsView').innerHTML = `<div class="a-head"><div><h1>Publish & history</h1><p>Saved drafts stay invisible until you publish. Every publish is kept as a version you can go back to.</p></div></div>
    <div class="cms-body aform">
      <div class="card pub">${pend.length ? `<h2>${pend.length} section${pend.length>1?'s':''} ready to publish</h2>
        <ul class="pend">${pend.map(k => `<li><b>${SECTION_LABEL[k]||k}</b><small class="muted">saved ${fmtWhen(rows[k].updated_at)}</small>${isReset(rows[k].draft)?'<span class="pill warn">Back to original</span>':''}<button type="button" class="tlink small" data-pdis="${k}">Discard</button></li>`).join('')}</ul>
        <div class="field"><label for="pubNote">What changed? (optional, shown in history)</label><input id="pubNote" placeholder="e.g. Winter trips text, new gallery photos"></div>
        <div class="a-actions"><button type="button" class="btn solid" id="pubGo">Publish to the website</button><button type="button" class="btn" data-act="preview-home">Preview home page</button></div>`
        : `<h2>Everything is published</h2><p class="muted">Edit any section, save it as a draft, and publish it here.</p>`}</div>
      <div class="card" id="srvStatus"><p class="muted small">Checking the live server…</p></div>
      <h2>Version history</h2><div class="tbl-wrap" id="histTbl"><p class="muted">Loading…</p></div>
      <h2>Backup</h2><p class="muted small">Download all website content as one JSON file, or load a backup as drafts.</p>
      <div class="a-actions"><button type="button" class="btn" id="bkDown">Download content backup</button><label class="btn up-btn">Load a backup…<input type="file" id="bkUp" accept="application/json,.json" hidden></label>
        <button type="button" class="btn" id="exText">Export all text (spreadsheet)</button></div>
    </div>`;
  if ($('#pubGo')) $('#pubGo').onclick = async () => {
    const btn = $('#pubGo'); btn.disabled = true; btn.textContent = 'Publishing…';
    try { const r = await C.publish($('#pubNote').value.trim()); rows = await C.rows(); Object.keys(cache).forEach(v => { if (!cache[v].dirty.size) delete cache[v]; }); updatePending();
      toast(MBM.live ? (r.revalidate_error ? 'Published. The website shows it within a minute.' : 'Published. The website is updated.') : `Published ${r.changed} section${r.changed===1?'':'s'} in this review copy.`); renderPublish(); }
    catch(x){ toast('Publishing failed. Your drafts are safe; try again.', 1); btn.disabled = false; btn.textContent = 'Publish to the website'; }
  };
  $$('[data-pdis]').forEach(b => armDelete(b, async () => { await C.discard(b.dataset.pdis); rows = await C.rows(); delete cache[Object.keys(VIEWS).find(v => VIEWS[v].keys.includes(b.dataset.pdis))]; updatePending(); renderPublish(); toast('Draft discarded'); }));
  const ph = $('[data-act="preview-home"]'); if (ph) ph.onclick = () => { active = null; preview('/index.html'); };
  C.status().then(st => {
    const box = $('#srvStatus'); if (!box) return;
    box.innerHTML = !MBM.live ? `<h3>Review copy</h3><p class="muted small">This copy uses example data saved in this browser, so publishing here does not change the real website. The live admin publishes straight to the website.</p>`
      : st ? `<h3>Live server <span class="pill ${st.error?'warn':'ok'}">${st.error?'Using last good content':'Connected'}</span></h3><p class="muted small">Content version ${esc(st.version)} · checked ${st.checked_seconds_ago}s ago · sitemap date ${esc(st.lastmod)}${st.error?` · ${esc(st.error)}`:''}</p>`
      : `<h3>Static hosting</h3><p class="muted small">This admin is not running on the live server, so published changes appear after the next site build (python3 src/build.py --live).</p>`;
  });
  try {
    const h = await C.history();
    $('#histTbl').innerHTML = h.length ? `<table class="tbl"><thead><tr><th>Published</th><th>Note</th><th class="num">Sections</th><th></th></tr></thead><tbody>${h.map((x,i) => `<tr><td>${fmtWhen(x.created_at)}${i===0?' <span class="pill ok">Live</span>':''}</td><td>${esc(x.note||'—')}</td><td class="num">${x.changed}</td>
      <td class="row-act"><button type="button" class="tlink small" data-hdl="${x.id}">Download</button>${i>0?` <button type="button" class="tlink small" data-hres="${x.id}">Restore as draft</button>`:''}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Nothing published yet.</p>';
    $$('[data-hdl]').forEach(b => b.onclick = async () => dl(await C.snapshot(+b.dataset.hdl), `website-version-${b.dataset.hdl}.json`));
    $$('[data-hres]').forEach(b => armDelete(b, async () => { await C.restore(+b.dataset.hres); rows = await C.rows(); Object.keys(cache).forEach(k => delete cache[k]); updatePending(); renderPublish(); toast('That version is loaded as drafts. Publish to put it live.'); }));
  } catch(x){ $('#histTbl').innerHTML = '<p class="err">Could not load the history.</p>'; }
  $('#bkDown').onclick = () => dl(Object.assign({_exported: new Date().toISOString(), _site: 'macro by maryam'}, content()), 'website-content-backup.json');
  $('#bkUp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const data = JSON.parse(await f.text()); const keys = Object.keys(D).filter(k => data[k] !== undefined);
      if (!keys.length) throw new Error('empty');
      for (const k of keys) await C.save(k, data[k]); rows = await C.rows(); Object.keys(cache).forEach(k => delete cache[k]); updatePending(); renderPublish();
      toast(`Loaded ${keys.length} sections as drafts. Review, then publish.`); }
    catch(x){ toast('That file is not a content backup from this site.', 1); }
  };
  $('#exText').onclick = () => { const t = current('text'); ADM.exportRows('website-text', ['Key','English','Arabic'], Object.keys(t).map(k => [k, t[k].en, t[k].ar]), 'xlsx'); };
}
function dl(obj, name){ const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 1)], {type:'application/json'})); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }

/* ---------- public interface for admin.js ---------- */
window.CMS = {
  views: VIEW_NAMES,
  pendingCount: () => pendingKeys().length,
  async init(reset){ if (reset) Object.keys(cache).forEach(k => delete cache[k]); D = await C.loadDefaults(); rows = await C.rows(); updatePending(); },
  async render(v){
    if (!D) await this.init();
    active = v === 'publish' ? null : v;
    if (v === 'publish') return renderPublish();
    renderView(v); updatePending();
  },
};
bindEvents();
const pubTop = $('#pubTop'); if (pubTop) pubTop.onclick = () => { location.hash = '#publish'; };
window.addEventListener('beforeunload', e => { if (Object.values(cache).some(c => c.dirty.size)){ e.preventDefault(); e.returnValue = ''; } });
})();
