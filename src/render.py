#!/usr/bin/env python3
"""macro by maryam · page renderer.

Every text, image, list and SEO field comes from a content dict: the defaults in src/content.json,
overlaid with what the admin CMS has published (Supabase). Used by server.py (live, per request)
and by build.py (static files)."""
import os, re, json, html, copy, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULTS_PATH = os.path.join(HERE, 'content.json')
PAGES = ['index', 'about', 'gallery', 'projects', 'book', 'faq', 'contact']
SUPA = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js"
FONTS = "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;1,300;1,400&family=IBM+Plex+Mono:wght@400&family=Lato:wght@300;400;700&family=Noto+Kufi+Arabic:wght@300;400;500&family=Noto+Naskh+Arabic:wght@400;500&display=swap"

# ---------- content ----------
def load_defaults():
    with open(DEFAULTS_PATH, encoding='utf-8') as f:
        return json.load(f)

def merge(base, over):
    """Dicts merge key by key (new default keys survive old saves); lists and values are replaced."""
    if over is None:
        return copy.deepcopy(base)
    if isinstance(base, dict) and isinstance(over, dict):
        out = copy.deepcopy(base)
        for k, v in over.items():
            out[k] = merge(base[k], v) if k in base else copy.deepcopy(v)
        return out
    return copy.deepcopy(over)

def build_content(overrides=None, defaults=None):
    c = copy.deepcopy(defaults) if defaults is not None else load_defaults()
    for k, v in (overrides or {}).items():
        if k.startswith('_') or v is None or (isinstance(v, dict) and v.get('_reset')):
            continue
        c[k] = merge(c.get(k), v) if k in c else copy.deepcopy(v)
    return c

C = None          # the content being rendered (set by render_all / render_path)
LASTMOD = None    # date shown in sitemap.xml

# ---------- helpers ----------
def T(L, en, ar): return en if L == 'en' else ar
def esc(s): return html.escape(str(s if s is not None else ''), quote=True)
def strip_tags(s): return re.sub(r'<[^>]+>', '', str(s or ''))
def attr(s): return esc(strip_tags(s))
def t(L, key):
    v = C['text'].get(key) or {}
    return v.get(L) or v.get('en') or ''
def ta(L, key): return attr(t(L, key))
def bi(o, f, L): return (o or {}).get(f'{f}_{L}') or (o or {}).get(f'{f}_en') or ''
def bia(o, f, L): return attr(bi(o, f, L))
def lab(o, L): return (o or {}).get(L) or (o or {}).get('en') or ''
def paras(s): return '</p><p>'.join(esc(x).replace('\n', '<br>') for x in re.split(r'\n\s*\n', str(s or '').strip()))
def faq_groups():
    groups = {}
    for q in faqs():
        groups.setdefault(q.get('group_en', ''), []).append(q)
    return list(groups.items())
def S(k): return (C.get('site') or {}).get(k, '')
def safe_url(u):
    """Links typed in the admin: web, mail and phone links or site-relative paths only (no javascript:, data: …)."""
    u = str(u or '').strip()
    if re.match(r'^(https?://|mailto:|tel:)', u, re.I): return u
    if re.match(r'^[a-z][a-z0-9+.-]*:', u, re.I): return ''
    return u if re.match(r'^[/#A-Za-z0-9._-]', u) else ''
def json_script(obj):
    """JSON placed inside <script>: '<' is escaped so no value can close the tag."""
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c').replace('\u2028', '\\u2028').replace('\u2029', '\\u2029')
def name(L): return S('name_' + L) or S('name_en')
def navname(p, L): n = C['nav'].get(p, {}); return n.get(L) or n.get('en') or p
def in_menu(p): return C['nav'].get(p, {}).get('menu', True)
def domain(): return (C['seo'].get('domain') or '').rstrip('/')
def url(L, page):
    p = '' if page == 'index' else f"{page}.html"
    return f"{domain()}/{'ar/' if L == 'ar' else ''}{p}"
def M(k): return C['media'].get(k) or {}
def is_abs(p): return bool(re.match(r'^(https?:|data:|blob:)', p or ''))
def src_of(p, A): return p if is_abs(p) else A + (p or '')
def abs_of(p): return p if re.match(r'^https?:', p or '') else f"{domain()}/{p or ''}"
def img(k, A): return src_of(M(k).get('src', ''), A)
def th(k, A): m = M(k); return src_of(m.get('thumb') or m.get('src', ''), A)
def alt(k, L): return bia(M(k), 'alt', L)
def tag_img(k, L, A, thumb=True, cls='', lazy=True, extra=''):
    m = M(k)
    w, h = ((m.get('tw') or m.get('w')), (m.get('th') or m.get('h'))) if thumb else (m.get('w'), m.get('h'))
    src = th(k, A) if thumb else img(k, A)
    c = f' class="{cls}"' if cls else ''
    wh = f' width="{w}" height="{h}"' if w and h else ''
    ld = ' loading="lazy" decoding="async"' if lazy else ''
    return f'<img{c} src="{esc(src)}"{wh} alt="{alt(k, L)}"{ld}{extra}>'
def gallery_items(): return [g for g in C['gallery'] if g.get('visible', True) and g.get('media') in C['media']]
def gitem(media_key):
    """(item, catalogue index) of the visible gallery item that uses this image, or (None, None)."""
    for i, g in enumerate(gallery_items()):
        if g['media'] == media_key:
            return g, i
    return None, None
def projects(): return [p for p in C['projects'] if p.get('visible', True)]
def faqs(): return [q for q in C['faq'] if q.get('visible', True)]
def cats(): return C['gallery_cats']
def wa_digits(): return re.sub(r'\D', '', S('phone'))
def ig_url(): return f"https://www.instagram.com/{S('instagram')}/" if S('instagram') else ''
def fill(s, **kw):
    for k, v in kw.items():
        s = s.replace('{' + k + '}', str(v))
    return s

def label(L, g, i):
    return (f'<span class="no">{t(L,"common.no")}{i+1:02d}</span><span class="nm">{bi(g,"name",L)}</span>'
            f'<span class="tx{" it" if g.get("italic") else ""}">{esc(g.get("taxon",""))}</span>')


CHEV = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>'

def header(L, page, A):
    other = ('ar/' if L=='en' else '../') + ('index' if page=='index' else page) + '.html'
    cur = lambda p: ' aria-current="page"' if p==page else ''
    G = gallery_items(); lay = C['layout']
    gcount = {c['id']: sum(1 for g in G if g['cat']==c['id']) for c in cats()}
    gg, gi = gitem(lay['menu_gallery'])
    mm_about = f'''
      <div class="mm" id="mm-about"><div class="wrap mm-in">
        <div class="mm-intro"><p class="eyebrow">{t(L,'menu.about_maryam')}</p><p class="mm-lede">{t(L,'menu.an_emirati_macro_photographer')}</p><a class="tlink" href="about.html">{t(L,'menu.meet_maryam')} <span class="arrow">→</span></a></div>
        <ul class="mm-links">
          <li><a href="about.html#story"><b>{t(L,'menu.my_story')}</b><small>{t(L,'menu.from_a_garden_curiosity')}</small></a></li>
          <li><a href="about.html#practice"><b>{t(L,'menu.what_i_do')}</b><small>{t(L,'menu.documentation_trips_workshops_exhibitions')}</small></a></li>
          <li><a href="about.html#lens"><b>{t(L,'menu.behind_the_lens')}</b><small>{t(L,'menu.fieldwork_from_first_light')}</small></a></li>
          <li><a href="faq.html"><b>{t(L,'menu.questions')}</b><small>{t(L,'menu.macro_photography_trips_and')}</small></a></li>
        </ul>
        <a class="mm-feat" href="about.html">{tag_img(lay['menu_about'],L,A)}<span class="label"><span class="nm">{t(L,'menu.maryam_aalali_in_the')}</span></span></a>
      </div></div>'''
    cats_html = ''.join(f'<li><a href="gallery.html#{c["id"]}"><b>{lab(c,L)}<sup>{gcount.get(c["id"],0)}</sup></b><small>{bi(c,"desc",L)}</small></a></li>' for c in cats())
    mm_gal = f'''
      <div class="mm" id="mm-gallery"><div class="wrap mm-in">
        <div class="mm-intro"><p class="eyebrow">{t(L,'menu.gallery')}</p><p class="mm-lede">{fill(t(L,'menu.gallery_lede'),count=len(G))}</p><a class="tlink" href="gallery.html">{t(L,'menu.view_all')} <span class="arrow">→</span></a></div>
        <ul class="mm-links">{cats_html}</ul>
        <a class="mm-feat" href="gallery.html#{gg['cat'] if gg else ''}">{tag_img(lay['menu_gallery'],L,A)}<span class="label">{label(L,gg,gi) if gg else ''}</span></a>
      </div></div>'''
    projs = ''.join(f'<li><a href="projects.html#{p["id"]}"><b>{bi(p,"title",L)}</b><small>{bi(p,"short",L)}</small></a></li>' for p in projects())
    mm_proj = f'''
      <div class="mm" id="mm-projects"><div class="wrap mm-in">
        <div class="mm-intro"><p class="eyebrow">{t(L,'menu.projects')}</p><p class="mm-lede">{t(L,'menu.exploration_trips_childrens_workshops')}</p><a class="tlink" href="book.html">{t(L,'menu.see_available_dates')} <span class="arrow">→</span></a></div>
        <ul class="mm-links">{projs}</ul>
        <a class="mm-feat" href="projects.html#trips">{tag_img(lay['menu_projects'],L,A)}<span class="label"><span class="nm">{t(L,'menu.night_exploration_trip')}</span></span></a>
      </div></div>'''
    def mmli(p, panel):
        if not in_menu(p): return ''
        return (f'<li class="has-mm"><a href="{p}.html"{cur(p)}>{navname(p,L)}</a>'
                f'<button class="mm-t" type="button" aria-expanded="false" aria-controls="mm-{p}" aria-label="{attr(fill(t(L,"menu.show_menu"),name=navname(p,L)))}">{CHEV}</button>{panel}</li>')
    def li(p):
        return f'<li><a href="{p}.html"{cur(p)}>{navname(p,L)}</a></li>' if in_menu(p) else ''
    return f'''<header class="bar">
  <div class="wrap bar-in">
    <a class="brand" href="index.html" aria-label="{ta(L,'menu.macro_by_maryam_home')}"><span class="mark" aria-hidden="true"></span><span class="word">{esc(S('brand'))}</span></a>
    <nav class="nav" id="nav" aria-label="{ta(L,'menu.main')}">
      <ul class="menu">
        {li('index')}
        {mmli('about',mm_about)}
        {mmli('gallery',mm_gal)}
        {mmli('projects',mm_proj)}
        {li('faq')}
        {li('contact')}
        {f'<li class="cta-li"><a class="nav-cta" href="book.html"{cur("book")}>{navname("book",L)}</a></li>' if in_menu('book') else ''}
      </ul>
    </nav>
    <a class="lang" href="{other}" hreflang="{T(L,'ar','en')}" lang="{T(L,'ar','en')}">{T(L,"عربي","English")}</a>
    <button class="menu-btn" id="menuBtn" type="button" aria-expanded="false" aria-controls="nav">{t(L,'menu.menu')}</button>
  </div>
</header>'''

def footer(L, page, A):
    other = ('ar/' if L=='en' else '../') + page + '.html'
    pages = ''.join(f'<li><a href="{p}.html">{navname(p,L)}</a></li>' for p in PAGES if in_menu(p))
    projs = ''.join(f'<li><a href="projects.html#{p["id"]}">{bi(p,"title",L)}</a></li>' for p in projects())
    cats_html = ''.join(f'<li><a href="gallery.html#{c["id"]}">{lab(c,L)}</a></li>' for c in cats())
    contact = ''.join([
        f'<li><a class="ltr" href="mailto:{esc(S("email"))}">{esc(S("email"))}</a></li>' if S('email') else '',
        f'<li><a class="ltr" href="https://wa.me/{wa_digits()}" target="_blank" rel="noopener">{esc(S("phone_display") or S("phone"))}</a></li>' if S('phone') else '',
        f'<li><a class="ltr" href="{esc(ig_url())}" target="_blank" rel="noopener">@{esc(S("instagram"))}</a></li>' if S('instagram') else '',
        ''.join(f'<li><a class="ltr" href="{esc(safe_url(x.get("url")))}" target="_blank" rel="noopener">{esc(x.get("label",""))}</a></li>' for x in (S('socials') or []) if safe_url(x.get('url'))),
        f'<li>{esc(bi(C["site"],"location",L))}</li>'])
    return f'''<footer>
  <div class="wrap">
    <div class="fgrid">
      <div class="fbrand">
        <span class="mark" aria-hidden="true"></span>
        <p style="font:400 1.1rem/1 var(--f-mark)">{esc(S('brand'))}</p>
        <p class="tag">{t(L,'footer.small_details_extraordinary_worlds')}</p>
        <p class="d">{t(L,'footer.maryam_aalali_is_an')}</p>
      </div>
      <nav class="fcol" aria-label="{ta(L,'footer.site_pages')}"><p class="fh">{t(L,'footer.pages')}</p><ul>{pages}<li><a href="{other}" hreflang="{T(L,'ar','en')}" lang="{T(L,'ar','en')}">{t(L,'footer.other_language')}</a></li></ul></nav>
      <nav class="fcol" aria-label="{ta(L,'footer.projects')}"><p class="fh">{t(L,'footer.projects')}</p><ul>{projs}</ul></nav>
      <nav class="fcol" aria-label="{ta(L,'footer.gallery')}"><p class="fh">{t(L,'footer.gallery')}</p><ul>{cats_html}</ul></nav>
      <div class="fcol"><p class="fh">{t(L,'footer.contact')}</p><ul>
        {contact}</ul></div>
    </div>
    <div class="fine">
      <span>© {datetime.date.today().year} {esc(S('copyright'))} · {t(L,'footer.all_photographs_protected')}</span>
      <span><a href="{A}sitemap.xml">{t(L,'footer.sitemap')}</a> · <a href="{A}admin.html" rel="nofollow">{t(L,'footer.admin')}</a> · {t(L,'footer.brand_identity_by_ola')}{credit(L)}</span>
    </div>
  </div>
</footer>'''

LIGHTBOX = lambda L: f'''<div class="lb" id="lb" hidden role="dialog" aria-modal="true" aria-label="{ta(L,'common.photograph_viewer')}">
  <div class="lb-top"><span id="lbCount"></span><button class="lb-x" id="lbClose" type="button">{t(L,'common.close')}</button></div>
  <div class="lb-stage" id="lbStage"><img id="lbImg" alt="">
    <button class="lb-nav lb-prev" id="lbPrev" type="button" aria-label="{ta(L,'common.previous_photograph')}"><span>←</span></button>
    <button class="lb-nav lb-next" id="lbNext" type="button" aria-label="{ta(L,'common.next_photograph')}"><span>→</span></button></div>
  <div class="label" id="lbLabel"></div>
</div>'''

def credit(L):
    u, n = S('credit_url'), S('credit_name_' + L) or S('credit_name_en')
    if not (u and n and re.match(r'^https://', u)): return ''
    return f' · {t(L,"footer.powered_by")} <a class="credit" href="{esc(u)}" target="_blank" rel="noopener">{esc(n)}</a>'

def crumbs(L, page):
    return (f'<nav aria-label="{ta(L,'common.breadcrumb')}"><ol class="crumbs"><li><a href="index.html">{navname("index",L)}</a></li>'
            f'<li aria-current="page">{navname(page,L)}</li></ol></nav>')

def work_fig(L, A, k, cls, big):
    g, i = gitem(k)
    m = M(k)
    cap = f'<figcaption class="label">{label(L,g,i)}</figcaption>' if g else ''
    nm = bia(g, 'name', L) if g else alt(k, L)
    return (f'<figure class="work {cls}" style="--ar:{m.get("w")}/{m.get("h")}"><button class="lb-open" type="button" data-full="{esc(img(k,A))}" aria-label="{ta(L,'common.view_photograph')}{nm}">'
            f'{tag_img(k,L,A,thumb=not big)}</button>{cap}</figure>')

# ---------- pages ----------
def p_index(L, A):
    lay = C['layout']; G = gallery_items()
    slots = [('w-a r1',1),('w-b r1',0),('w-c r2',1),('w-d r2',0),('w-e r2',0)]
    works = ''.join(work_fig(L,A,k,c,b) for k,(c,b) in zip(lay['home_works'], slots) if k in C['media'])
    rows = ''.join(f'<a class="row" href="projects.html#{p["id"]}"><h3>{bi(p,"title",L)}</h3><p>{bi(p,"short",L)}</p>{tag_img(p["thumb"],L,A,cls="thumb")}</a>' for p in projects())
    byid = {q.get('id'): q for q in faqs()}
    teaser = ''.join(f'<a href="faq.html"><span>{bi(q,"q",L)}</span><span class="arrow">→</span></a>' for q in (byid.get(x) for x in lay.get('home_faq', [])) if q)
    hero = lay['hero']; hm = M(hero)
    return f'''
<div class="hero">
  <div class="hero-media" id="stage">
    <img id="heroImg" src="{esc(img(hero,A))}" width="{hm.get('w')}" height="{hm.get('h')}" alt="{alt(hero,L)}" fetchpriority="high">
    <div class="hero-shade"></div>
    <div class="lens" id="lens" aria-hidden="true">
      <svg viewBox="0 0 230 230" fill="none" stroke="rgba(246,243,237,.55)" stroke-width="1"><line x1="70" y1="160" x2="160" y2="160"/><line x1="70" y1="152" x2="70" y2="160"/><line x1="79" y1="156" x2="79" y2="160"/><line x1="88" y1="156" x2="88" y2="160"/><line x1="97" y1="156" x2="97" y2="160"/><line x1="106" y1="156" x2="106" y2="160"/><line x1="115" y1="150" x2="115" y2="160"/><line x1="124" y1="156" x2="124" y2="160"/><line x1="133" y1="156" x2="133" y2="160"/><line x1="142" y1="156" x2="142" y2="160"/><line x1="151" y1="156" x2="151" y2="160"/><line x1="160" y1="152" x2="160" y2="160"/><line x1="115" y1="103" x2="115" y2="127"/><line x1="103" y1="115" x2="127" y2="115"/></svg>
      <b>×2.5</b>
    </div>
    <p class="hint"><i></i>{t(L,'home.loupe_2_5_move')}</p>
  </div>
  <div class="hero-copy"><div class="wrap"><div class="inner">
    <h1><span class="kicker">{t(L,'home.emirati_macro_photographer_uae')}</span>{t(L,'home.see_what_i_see')}</h1>
    <p class="sub">{t(L,'home.i_photograph_the_insects')}</p>
    <div class="ctas">
      <a class="btn solid" href="gallery.html">{t(L,'home.view_the_gallery')} <span class="arrow">→</span></a>
      <a class="btn" href="book.html">{t(L,'home.book_a_trip')}</a>
    </div>
  </div></div></div>
</div>

<section class="band paper">
  <div class="wrap intro-grid">
    <div style="display:grid;gap:1.6rem;min-width:0">
      <p class="eyebrow">{esc(S('name_en'))} · <span lang="ar">{esc(S('name_ar'))}</span></p>
      <h2 class="statement">{t(L,'home.every_small_creature_has')}</h2>
    </div>
    <div class="intro-aside">
      <p>{t(L,'home.im_an_emirati_photographer')}</p>
      <a class="tlink" href="about.html#story">{t(L,'home.read_my_story')} <span class="arrow">→</span></a>
    </div>
  </div>
</section>

<section class="band">
  <div class="wrap">
    <div class="head">
      <div class="titles">
        <p class="eyebrow">{t(L,'home.macro_documentation_of_uae')}</p>
        <h2>{t(L,'home.selected_works')}</h2>
      </div>
      <a class="tlink" href="gallery.html">{fill(t(L,'home.full_gallery'),count=len(G))} <span class="arrow">→</span></a>
    </div>
    <div class="works">{works}</div>
  </div>
</section>

<section class="band surface">
  <div class="wrap">
    <div class="head">
      <div class="titles">
        <p class="eyebrow">{t(L,'home.in_the_field')}</p>
        <h2>{t(L,'home.projects')}</h2>
      </div>
      <p class="muted" style="max-width:28em">{t(L,'home.local_documentation_exploration_trips')}</p>
    </div>
    <div class="rows">{rows}</div>
  </div>
</section>

<section class="night">
  {tag_img(lay['home_night'],L,A,thumb=False)}
  <div class="cap"><div class="wrap"><p>{t(L,'home.the_work_happens_close')}</p></div></div>
</section>

<section class="band paper">
  <div class="wrap cta-grid" style="align-items:start">
    <div style="display:grid;gap:1.4rem;min-width:0">
      <p class="eyebrow">{t(L,'home.questions')}</p>
      <h2 style="font-size:var(--s-h2)">{t(L,'home.planning_a_trip_or')}</h2>
      <a class="tlink" href="faq.html">{t(L,'home.all_questions')} <span class="arrow">→</span></a>
    </div>
    <div class="faq-teaser">{teaser}</div>
  </div>
</section>

<section class="band">
  <div class="wrap cta-grid">
    <div style="display:grid;gap:1.4rem;min-width:0">
      <p class="eyebrow">{t(L,'home.work_with_maryam')}</p>
      <h2>{t(L,'home.prints_exhibitions_field_trips')}</h2>
    </div>
    <div style="display:grid;gap:1.4rem;justify-items:start;min-width:0">
      <p class="muted">{t(L,'home.for_schools_museums_nature')}</p>
      <p class="mailbig">{esc(S('email'))}</p>
      <a class="btn" href="contact.html">{t(L,'home.start_an_inquiry')} <span class="arrow">→</span></a>
    </div>
  </div>
</section>'''

def p_about(L, A):
    lay = C['layout']
    strip = ''.join(tag_img(k,L,A) for k in lay['about_strip'] if k in C['media'])
    pr = ''.join(f'<a href="{esc(safe_url(x.get("href")))}"><h3>{bi(x,"title",L)}</h3><p>{bi(x,"text",L)}</p></a>' for x in C['practice'])
    return f'''
<section class="band paper" style="padding-top:clamp(2.5rem,5vw,4rem)">
  <div class="wrap" style="display:grid;gap:clamp(2rem,4vw,3.5rem)">
    {crumbs(L,'about')}
    <div class="about-top">
      <figure>
        {tag_img(lay['about_portrait'],L,A,thumb=False,lazy=False)}
        <figcaption class="figcap">{t(L,'about.in_the_field_checking')}</figcaption>
      </figure>
      <div class="who">
        <div class="namepair">
          <h1><span class="kicker" style="color:var(--sage)">{t(L,'about.about_emirati_macro_photographer')}</span>{esc(name(L))}</h1>
          <span class="other" lang="{T(L,'ar','en')}">{esc(name('ar' if L=='en' else 'en'))}</span>
        </div>
        <p class="lead">{t(L,'about.an_emirati_dedicated_to')}</p>
        <p class="muted">{t(L,'about.i_believe_every_small')}</p>
      </div>
    </div>
  </div>
</section>

<section class="band" id="story">
  <div class="wrap story">
    <div class="imgs">{tag_img(lay['about_story'],L,A,thumb=False)}</div>
    <div class="txt">
      <p class="eyebrow">{t(L,'about.my_story')}</p>
      <h2>{t(L,'about.a_garden_curiosity_that')}</h2>
      <p>{t(L,'about.i_grew_up_watching')}</p>
      <p>{t(L,'about.with_every_image_i')}</p>
      <p class="pull">{t(L,'about.my_macro_journey_is')}</p>
    </div>
  </div>
</section>

<section class="band paper" id="practice">
  <div class="wrap">
    <div class="head"><div class="titles">
      <p class="eyebrow">{t(L,'about.what_i_do')}</p>
      <h2>{t(L,'about.theres_lots_of_magic')}</h2>
    </div></div>
    <div class="practice">{pr}</div>
  </div>
</section>

<section class="band" id="lens">
  <div class="wrap">
    <div class="head"><div class="titles">
      <p class="eyebrow">{t(L,'about.behind_the_lens')}</p>
      <h2>{t(L,'about.fieldwork_in_the_uae')}</h2>
    </div></div>
    <div class="strip">{strip}</div>
  </div>
</section>'''

def p_gallery(L, A):
    G = gallery_items()
    allc = [{'id':'all','en':t(L,'gallery.all'),'ar':t(L,'gallery.all')}] + cats()
    counts = {c['id']: (len(G) if c['id']=='all' else sum(1 for g in G if g['cat']==c['id'])) for c in allc}
    fl = ''.join(f'<button type="button" data-f="{c["id"]}" aria-pressed="{"true" if c["id"]=="all" else "false"}">{lab(c,L)}<sup>{counts[c["id"]]}</sup></button>' for c in allc)
    items = ''.join(
        f'<figure class="g-item" data-cat="{g["cat"]}"><button class="lb-open" type="button" data-full="{esc(img(g["media"],A))}" aria-label="{ta(L,"gallery.view_photograph")}{bia(g,"name",L)}">{tag_img(g["media"],L,A)}</button><figcaption class="label">{label(L,g,i)}</figcaption></figure>'
        for i,g in enumerate(G))
    return f'''
<div class="wrap">
  <div class="phead">
    {crumbs(L,'gallery')}
    <h1><span class="kicker">{t(L,'gallery.macro_documentation_of_uae')}</span>{t(L,'gallery.macro_photography_gallery')}</h1>
    <p class="lead muted">{t(L,'gallery.insects_spiders_bees_and')}</p>
  </div>
  <div class="filters" id="filters" role="group" aria-label="{ta(L,'gallery.filter_photographs')}">{fl}</div>
  <div class="masonry" id="masonry">{items}</div>
  <p class="seo-intro" style="padding-block:1rem 4rem">{t(L,'gallery.this_gallery_is_part')} <a href="contact.html" style="color:var(--sand)">{t(L,'gallery.send_an_inquiry')}</a></p>
</div>'''

def p_projects(L, A):
    def col(ks):
        ks = [k for k in ks if k in C['media']][:3]
        two = len(ks) == 2
        cls = ['c2','c3'] if two else ['c1','c2','c3']
        return f'<div class="collage{" two" if two else ""}">' + ''.join(tag_img(k,L,A,thumb=(c!='c1' and not two),cls=c) for k,c in zip(ks,cls)) + '</div>'
    out = ''
    for n, p in enumerate(projects()):
        tags = '<div class="fmt">' + ''.join(f'<span>{lab(x,L)}</span>' for x in p.get('tags', [])) + '</div>'
        link = f'<a class="tlink" href="{esc(safe_url(p["link_href"]))}">{bi(p,"link_text",L)} <span class="arrow">→</span></a>' if p.get('link_href') and bi(p,'link_text',L) else ''
        out += f'''
  <article class="proj{" flip" if n % 2 else ""}" id="{esc(p['id'])}">
    <div class="txt">
      <p class="eyebrow">{bi(p,'eyebrow',L)}</p>
      <h2>{bi(p,'title',L)}</h2>
      <p>{bi(p,'body',L)}</p>
      {tags}
      {link}
    </div>
    {col(p.get('images', []))}
  </article>'''
    return f'''
<div class="wrap">
  <div class="phead">
    {crumbs(L,'projects')}
    <h1><span class="kicker">{t(L,'projects.exploration_trips_childrens_trips')}</span>{t(L,'projects.looking_closer_together')}</h1>
    <p class="lead muted">{t(L,'projects.alongside_my_own_documentation')}</p>
  </div>
  {out}
  <div class="proj" style="display:block">
    <div class="proj-cta">
      <p class="eyebrow">{t(L,'projects.bring_it_to_you')}</p>
      <h2>{t(L,'projects.planning_a_trip_workshop')}</h2>
      <div style="display:flex;flex-wrap:wrap;gap:.8rem"><a class="btn solid" href="book.html">{t(L,'projects.book_a_trip')} <span class="arrow">→</span></a><a class="btn" href="contact.html">{t(L,'projects.get_in_touch')}</a><a class="btn" href="faq.html">{t(L,'projects.read_the_faq')}</a></div>
    </div>
  </div>
</div>'''

def p_faq(L, A):
    groups = ''
    for _, qs in faq_groups():
        items = ''.join(f'<details><summary>{esc(bi(q,"q",L))}</summary><div class="ans"><p>{paras(bi(q,"a",L))}</p></div></details>' for q in qs)
        groups += f'<section class="faq-group"><h2>{bi(qs[0],"group",L)}</h2><div class="faq-list">{items}</div></section>'
    return f'''
<div class="wrap faq">
  <div class="phead">
    {crumbs(L,'faq')}
    <h1><span class="kicker">{t(L,'faq.macro_photography_trips_workshops')}</span>{t(L,'faq.frequently_asked_questions')}</h1>
    <p class="lead muted">{t(L,'faq.everything_about_maryams_work')} <a href="contact.html" style="color:var(--sand)">{t(L,'faq.ask_maryam_directly')}</a></p>
  </div>
  <div id="faqGroups">{groups}</div>
  <div class="proj" style="display:block"><div class="proj-cta">
    <h2>{t(L,'faq.ready_to_book_a')}</h2>
    <div style="display:flex;flex-wrap:wrap;gap:.8rem"><a class="btn solid" href="book.html">{t(L,'faq.see_available_dates')} <span class="arrow">→</span></a><a class="btn" href="contact.html">{t(L,'faq.contact_maryam')}</a></div>
  </div></div>
</div>'''

def p_contact(L, A):
    chips = ''.join(f'<label><input type="radio" name="topic" id="t-{i}" value="{attr(lab(x,L))}"{" checked" if i==0 else ""}><span>{lab(x,L)}</span></label>' for i,x in enumerate(C['topics']))
    cp = t(L,'contact.copy')
    details = ''.join([
        f'<div class="detail"><dt>{t(L,"contact.email")}</dt><dd><a class="v" href="mailto:{esc(S("email"))}">{esc(S("email"))}</a><button class="copy" type="button" data-copy="{esc(S("email"))}">{cp}</button></dd></div>' if S('email') else '',
        f'<div class="detail"><dt>{t(L,"contact.phone_whatsapp")}</dt><dd><a class="v" href="https://wa.me/{wa_digits()}" target="_blank" rel="noopener">{esc(S("phone_display") or S("phone"))}</a><button class="copy" type="button" data-copy="{esc(S("phone"))}">{cp}</button></dd></div>' if S('phone') else '',
        f'<div class="detail"><dt>{t(L,"contact.instagram")}</dt><dd><a class="v" href="{esc(ig_url())}" target="_blank" rel="noopener">@{esc(S("instagram"))}</a></dd></div>' if S('instagram') else '',
        f'<div class="detail"><dt>{t(L,"contact.based_in")}</dt><dd><span>{esc(bi(C["site"],"location",L))}</span></dd></div>'])
    return f'''
<div class="wrap contact">
  <div style="min-width:0">
    {crumbs(L,'contact')}
    <h1 style="margin-top:2rem"><span class="kicker">{t(L,'contact.book_a_trip_workshop')}</span>{t(L,'contact.lets_look_closer_together')}</h1>
    <p class="lead muted" style="margin-top:1.5rem">{t(L,'contact.prints_exhibitions_exploration_trips')}</p>
    <dl class="details">
      {details}
    </dl>
  </div>
  <form class="inq" id="inq" novalidate data-sending="{ta(L,'contact.sending')}" data-failed="{ta(L,'contact.send_failed')}">
    <h2>{t(L,'contact.send_an_inquiry')}</h2>
    <div class="two">
      <div class="field"><label for="f-name">{t(L,'contact.your_name')}</label><input id="f-name" name="name" type="text" autocomplete="name" placeholder="{ta(L,'contact.full_name')}"></div>
      <div class="field"><label for="f-email">{t(L,'contact.email_2')}</label><input id="f-email" name="email" type="email" autocomplete="email" placeholder="you@example.com"></div>
    </div>
    <fieldset class="field"><legend>{t(L,'contact.what_is_it_about')}</legend><div class="chips">{chips}</div></fieldset>
    <div class="field"><label for="f-msg">{t(L,'contact.message')}</label><textarea id="f-msg" name="message" placeholder="{ta(L,'contact.dates_location_group_size')}"></textarea></div>
    <div class="hp" aria-hidden="true"><label for="f-company">Company</label><input id="f-company" name="company" type="text" tabindex="-1" autocomplete="off"></div>
    <p class="err" id="err" hidden></p>
    <div><button class="btn solid" type="submit" id="inqSubmit">{t(L,'contact.prepare_message')} <span class="arrow">→</span></button></div>
    <div class="ready" id="ready" hidden>
      <p>{fill(t(L,'contact.your_message_is_ready'),email=esc(S('email')))}</p>
      <pre id="readyTxt"></pre>
      <div class="acts"><button class="btn" type="button" id="copyMsg">{t(L,'contact.copy_message')}</button><a class="btn" id="mailMsg" href="mailto:{esc(S('email'))}">{t(L,'contact.open_in_email')}</a></div>
    </div>
    <div class="sent" id="sent" hidden tabindex="-1"><h3>{t(L,'contact.sent_title')}</h3><p>{t(L,'contact.sent_text')}</p></div>
  </form>
</div>'''


def p_book(L, A):
    dows = [T(L,a,b) for a,b in [("Mon","ن"),("Tue","ث"),("Wed","ر"),("Thu","خ"),("Fri","ج"),("Sat","س"),("Sun","ح")]]
    yn = lambda name, yes_id: (f'<div class="radios"><label><input type="radio" name="{name}" id="{yes_id}" value="yes"><span>{t(L,'book.yes')}</span></label>'
                               f'<label><input type="radio" name="{name}" id="{yes_id}-no" value="no"><span>{t(L,'book.no')}</span></label></div>')
    return f"""
<div class="wrap">
  <div class="phead">
    {crumbs(L,'book')}
    <h1><span class="kicker">{t(L,'book.exploration_trips_night_walks')}</span>{t(L,'book.book_a_trip')}</h1>
    <p class="lead muted">{t(L,'book.choose_a_date_in')}</p>
  </div>
  <p class="demo-note" id="demoNote" hidden></p>
  <section class="bk" aria-label="{ta(L,'book.availability_calendar')}">
    <div class="cal" id="cal">
      <div class="cal-head"><h2 id="calTitle" aria-live="polite"></h2>
        <div class="cal-nav"><button type="button" id="calPrev" aria-label="{ta(L,'book.previous_month')}"><span>←</span></button><button type="button" id="calNext" aria-label="{ta(L,'book.next_month')}"><span>→</span></button></div></div>
      <div class="cal-dow">{''.join(f'<span>{d}</span>' for d in dows)}</div>
      <div class="cal-grid" id="calGrid"></div>
      <div class="cal-legend"><span><i></i>{t(L,'book.seats_available')}</span><span class="lf"><i></i>{t(L,'book.fully_booked')}</span></div>
    </div>
    <div style="min-width:0">
      <div class="slots-head"><p class="eyebrow" id="slotsHead"></p><button type="button" class="tlink" id="slotsAll" hidden>{t(L,'book.show_the_whole_month')}</button></div>
      <div id="slots" aria-live="polite"></div>
    </div>
  </section>

  <section class="book-wrap" id="bookWrap" hidden>
    <div class="bf">
      <aside class="bf-trip">
        <p class="eyebrow">{t(L,'book.your_trip')}</p>
        <h2 id="bfTitle"></h2>
        <div class="bf-meta" id="bfMeta"></div>
        <div id="bfIntro"></div>
        <ul id="bfIncludes"></ul>
        <button type="button" class="tlink" id="bfChange" style="justify-self:start">{t(L,'book.choose_another_date')}</button>
      </aside>
      <div style="min-width:0">
      <form id="bookForm" novalidate>
        <ol class="steps">
          <li class="step"><div class="step-h"><h3>{t(L,'book.participants')}</h3></div>
            <div class="counters">
              <div class="counter"><label for="f-adults">{t(L,'book.adults')}<small>{t(L,'book.18_and_over')}</small></label>
                <div class="stepper"><button type="button" id="adultsDec" aria-label="{ta(L,'book.fewer_adults')}">−</button><output id="adultsOut" aria-live="polite">1</output><button type="button" id="adultsInc" aria-label="{ta(L,'book.more_adults')}">+</button></div>
                <input type="hidden" id="f-adults" name="adults" value="1"></div>
              <div class="counter"><label for="f-children">{t(L,'book.children')}<small>{t(L,'book.under_18')}</small></label>
                <div class="stepper"><button type="button" id="childrenDec" aria-label="{ta(L,'book.fewer_children')}">−</button><output id="childrenOut" aria-live="polite">0</output><button type="button" id="childrenInc" aria-label="{ta(L,'book.more_children')}">+</button></div>
                <input type="hidden" id="f-children" name="children" value="0"></div>
            </div>
            <p class="privacy">{t(L,'book.add_the_name_of')}</p>
            <div id="people"></div>
          </li>
          <li class="step"><div class="step-h"><h3>{t(L,'book.your_contact_details')}</h3></div>
            <div class="field"><label for="f-name">{t(L,'book.name')} *</label><input id="f-name" name="contact_name" type="text" autocomplete="name"></div>
            <div class="two">
              <div class="field"><label for="f-mobile">{t(L,'book.mobile_number')} *</label><input id="f-mobile" name="mobile" type="tel" dir="ltr" autocomplete="tel" placeholder="+971 5x xxx xxxx"></div>
              <div class="field"><label for="f-email">{t(L,'book.email')} *</label><input id="f-email" name="email" type="email" autocomplete="email" placeholder="you@example.com"></div>
            </div>
          </li>
          <li class="step"><div class="step-h"><h3>{t(L,'book.health_and_consent')}</h3></div>
            <fieldset class="field"><legend class="qlabel">{t(L,'book.do_you_or_any')} *</legend>{yn('allergies','f-allergy')}</fieldset>
            <div class="field" id="allergyBox" hidden><label for="f-allergy-details">{t(L,'book.if_yes_please_specify')} *</label><textarea id="f-allergy-details" name="allergy_details" rows="2"></textarea></div>
            <fieldset class="field"><legend class="qlabel">{t(L,'book.i_agree_to_appear')} *</legend>{yn('photo','f-photo')}</fieldset>
            <label class="agree"><input type="checkbox" id="f-rules" name="rules"><span id="bfRules"></span></label>
          </li>
          <li class="step"><div class="step-h"><h3>{t(L,'book.pay_by_bank_transfer')}</h3></div>
            <div class="totalbox"><span>{t(L,'book.total_to_transfer')}</span><b id="bfTotal">0 AED</b><span id="bfCalc" style="flex-basis:100%"></span></div>
            <dl class="bank" id="bank"></dl>
          </li>
          <li class="step"><div class="step-h"><h3>{t(L,'book.upload_payment_receipt')}</h3></div>
            <div class="drop"><b>{t(L,'book.choose_the_receipt_file')} *</b><small>{t(L,'book.image_or_pdf_up')}</small>
              <input id="f-receipt" name="receipt" type="file" accept="image/*,application/pdf" aria-label="{ta(L,'book.upload_payment_receipt')}"><span id="receiptName"></span></div>
          </li>
        </ol>
        <p class="err" id="bfErr" hidden role="alert"></p>
        <div style="display:grid;gap:1rem;justify-items:start;padding-top:1rem">
          <button class="btn solid" type="submit" id="bfSubmit">{t(L,'book.submit_registration')} <span class="arrow">→</span></button>
          <p class="privacy">{t(L,'book.your_details_and_receipt')}</p>
        </div>
      </form>
      <div class="done" id="done" hidden tabindex="-1">
        <p class="eyebrow">{t(L,'book.registration_received')}</p>
        <h2>{t(L,'book.thank_you_see_you')}</h2>
        <p>{t(L,'book.your_reference')}: <span class="ref" id="doneRef"></span></p>
        <p class="muted" id="doneSum"></p>
        <p>{t(L,'book.maryam_will_confirm_your')}</p>
        <button class="btn" type="button" id="doneAgain">{t(L,'book.book_another_trip')}</button>
      </div>
      </div>
    </div>
  </section>
</div>"""


BUILDERS = {'book': p_book, 'index': p_index, 'about': p_about, 'gallery': p_gallery, 'projects': p_projects, 'faq': p_faq, 'contact': p_contact}

def seo(page): return C['seo']['pages'].get(page, {})
def og_key(page): return seo(page).get('og_image') if seo(page).get('og_image') in C['media'] else C['layout'].get('hero')

def page_images(page):
    lay = C['layout']
    ks = {'index': [lay['hero']] + list(lay['home_works']) + [lay['home_night']],
          'about': [lay['about_portrait'], lay['about_story']] + list(lay['about_strip']),
          'gallery': [g['media'] for g in gallery_items()],
          'projects': [k for p in projects() for k in p.get('images', [])]}.get(page, [])
    ks = ks + [og_key(page)]
    seen, out = set(), []
    for k in ks:
        if k in C['media'] and k not in seen:
            seen.add(k); out.append(k)
    return out

# ---------- structured data ----------
def jsonld(L, page):
    s = seo(page); title, desc = bi(s, 'title', L), bi(s, 'desc', L)
    u = url(L, page); D = domain(); geo = C['geo']; pr = geo.get('person', {})
    pid = f"{D}/#maryam"
    person = {"@type": "Person", "@id": pid, "name": S('name_en'), "alternateName": S('name_ar'),
              "jobTitle": bi(pr, 'job', L), "nationality": {"@type": "Country", "name": pr.get('nationality') or 'United Arab Emirates'},
              "description": bi(pr, 'desc', L), "knowsAbout": [k for k in pr.get('knows', []) if k],
              "image": abs_of(M(pr.get('image')).get('src', '')) if pr.get('image') in C['media'] else None,
              "url": f"{D}/", "email": f"mailto:{S('email')}" if S('email') else None, "telephone": S('phone') or None,
              "sameAs": [x for x in pr.get('same_as', []) if re.match(r'^https?://', str(x or ''))], "workLocation": {"@type": "Country", "name": pr.get('area') or 'United Arab Emirates'}}
    person = {k: v for k, v in person.items() if v not in (None, '', [])}
    website = {"@type": "WebSite", "@id": f"{D}/#website", "url": f"{D}/", "name": C['seo'].get('site_name_en'), "alternateName": C['seo'].get('site_name_ar'),
               "inLanguage": ["en", "ar"], "publisher": {"@id": pid}}
    if S('credit_url') and re.match(r'^https://', S('credit_url')):
        website["creator"] = {"@type": "Person", "name": S('credit_name_en'), "url": S('credit_url')}
    ptype = {'index': 'WebPage', 'about': 'AboutPage', 'gallery': 'ImageGallery', 'projects': 'CollectionPage', 'faq': 'FAQPage', 'contact': 'ContactPage', 'book': 'WebPage'}[page]
    wp = {"@type": ptype, "@id": u + "#webpage", "url": u, "name": title, "description": desc, "inLanguage": L, "isPartOf": {"@id": f"{D}/#website"},
          "about": {"@id": pid}, "primaryImageOfPage": {"@type": "ImageObject", "url": abs_of(M(og_key(page)).get('src', ''))}}
    graph = [person, website, wp]
    if page != 'index':
        graph.append({"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": navname('index', L), "item": url(L, 'index')},
            {"@type": "ListItem", "position": 2, "name": navname(page, L), "item": u}]})
    if page == 'gallery':
        wp["image"] = [{"@type": "ImageObject", "contentUrl": abs_of(M(g['media']).get('src', '')), "name": bi(g, 'name', L) + f" ({g.get('taxon','')})",
                        "caption": bi(M(g['media']), 'alt', L), "creator": {"@id": pid}, "copyrightHolder": {"@id": pid},
                        "creditText": S('name_en'), "contentLocation": {"@type": "Country", "name": pr.get('area') or 'United Arab Emirates'}} for g in gallery_items()]
    if page == 'projects':
        for sv in geo.get('services', []):
            graph.append({"@type": "Service", "name": bi(sv, 'name', L), "description": bi(sv, 'desc', L), "provider": {"@id": pid},
                          "areaServed": {"@type": "Country", "name": pr.get('area') or 'United Arab Emirates'}})
    if page == 'faq':
        wp["mainEntity"] = [{"@type": "Question", "name": bi(q, 'q', L), "acceptedAnswer": {"@type": "Answer", "text": bi(q, 'a', L)}} for q in faqs()]
    return json_script({"@context": "https://schema.org", "@graph": graph})

# ---------- head + tracking ----------
def tracking_head():
    tr = C.get('tracking') or {}
    out = []
    if tr.get('gsc'): out.append(f'<meta name="google-site-verification" content="{esc(tr["gsc"])}">')
    if tr.get('bing'): out.append(f'<meta name="msvalidate.01" content="{esc(tr["bing"])}">')
    ga = re.sub(r'[^A-Za-z0-9-]', '', tr.get('ga4') or '')
    if ga:
        out.append(f'<script async src="https://www.googletagmanager.com/gtag/js?id={ga}"></script>\n<script>\n  window.dataLayer = window.dataLayer || [];\n  function gtag(){{dataLayer.push(arguments);}}\n  gtag(\'js\', new Date());\n  gtag(\'config\', \'{ga}\');\n</script>')
    gtm = re.sub(r'[^A-Za-z0-9-]', '', tr.get('gtm') or '')
    if gtm:
        out.append(f"<script>(function(w,d,s,l,i){{w[l]=w[l]||[];w[l].push({{'gtm.start':new Date().getTime(),event:'gtm.js'}});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);}})(window,document,'script','dataLayer','{gtm}');</script>")
    px = re.sub(r'\D', '', tr.get('meta_pixel') or '')
    if px:
        out.append(f"<script>!function(f,b,e,v,n,t,s){{if(f.fbq)return;n=f.fbq=function(){{n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)}};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','{px}');fbq('track','PageView');</script>")
    if tr.get('head_code'): out.append(tr['head_code'])
    return '\n'.join(out)

def tracking_body():
    tr = C.get('tracking') or {}
    out = []
    gtm = re.sub(r'[^A-Za-z0-9-]', '', tr.get('gtm') or '')
    if gtm: out.append(f'<noscript><iframe src="https://www.googletagmanager.com/ns.html?id={gtm}" height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>')
    if tr.get('body_code'): out.append(tr['body_code'])
    return ('\n'.join(out) + '\n') if out else ''

def head(L, page, A):
    s = seo(page); title, desc = bi(s, 'title', L), bi(s, 'desc', L)
    og = og_key(page)
    hero = C['layout']['hero']
    pre = f'\n<link rel="preload" as="image" href="{esc(img(hero,A))}" fetchpriority="high">' if page == 'index' else ''
    robots = 'noindex, follow' if s.get('noindex') else 'index, follow, max-image-preview:large'
    trk = tracking_head()
    return f'''<title>{esc(title)}</title>
{trk + chr(10) if trk else ''}<meta name="claude:viewport-fit-sides" content="cover">
<meta name="description" content="{esc(desc)}">
<meta name="robots" content="{robots}">
<meta name="author" content="{esc(S('name_en'))}">
<meta name="theme-color" content="#161615">
<link rel="canonical" href="{url(L,page)}">
<link rel="alternate" hreflang="en" href="{url('en',page)}">
<link rel="alternate" hreflang="ar" href="{url('ar',page)}">
<link rel="alternate" hreflang="x-default" href="{url('en',page)}">
<meta property="og:type" content="{'profile' if page=='about' else 'website'}">
<meta property="og:site_name" content="{esc(C['seo'].get('site_name_' + L) or C['seo'].get('site_name_en'))}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url(L,page)}">
<meta property="og:image" content="{esc(abs_of(M(og).get('src','')))}">
<meta property="og:image:alt" content="{alt(og,L)}">
<meta property="og:locale" content="{T(L,'en_AE','ar_AE')}">
<meta property="og:locale:alternate" content="{T(L,'ar_AE','en_AE')}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(desc)}">
<meta name="twitter:image" content="{esc(abs_of(M(og).get('src','')))}">
<link rel="icon" type="image/png" href="{A}favicon.png">
<link rel="apple-touch-icon" href="{A}apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="{FONTS}">
<link rel="stylesheet" href="{A}assets/site.css">{pre}
<script type="application/ld+json">{jsonld(L,page)}</script>'''

def public_settings():
    """The few values the booking and contact scripts need in the browser."""
    b = C.get('booking') or {}
    return {'bank': {k: b.get(k, '') for k in ('bank_name', 'account_holder', 'account_number', 'iban', 'swift', 'currency')},
            'booking_note': {'en': b.get('note_en', ''), 'ar': b.get('note_ar', '')},
            'contact': {'email': S('email'), 'phone': S('phone'), 'instagram': S('instagram')}}

def scripts(page, A):
    s = ''
    if page in ('book', 'contact'):
        data = json_script(public_settings())
        s += f'<script>window.MBM_SITE={data};</script>\n'
        s += f'<script src="{A}assets/config.js"></script>\n<script src="{SUPA}"></script>\n<script src="{A}assets/data.js"></script>\n'
    s += f'<script src="{A}assets/site.js" defer></script>'
    if page == 'book': s += f'\n<script src="{A}assets/book.js" defer></script>'
    return s

def page_html(L, page, full=True):
    A = '' if L == 'en' else '../'
    body = (header(L, page, A) + f'\n<main id="main">{BUILDERS[page](L,A)}\n</main>\n' + footer(L, page, A) + '\n' + LIGHTBOX(L) + '\n' + scripts(page, A))
    if not full:   # artifact preview entry page: the host supplies doctype/html/head/body
        return head(L, page, A) + '\n' + tracking_body() + body
    return (f'<!doctype html>\n<html lang="{L}" dir="{T(L,"ltr","rtl")}">\n<head>\n<meta charset="utf-8">\n'
            f'<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n{head(L,page,A)}\n</head>\n<body>\n{tracking_body()}{body}\n</body>\n</html>\n')

# ---------- sitemap, robots, llms ----------
def sitemap():
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">']
    for L in ('en', 'ar'):
        for p in PAGES:
            s = seo(p)
            if not s.get('sitemap', True) or s.get('noindex'):
                continue
            out.append('  <url>')
            out.append(f'    <loc>{url(L,p)}</loc>')
            out.append(f'    <lastmod>{LASTMOD or datetime.date.today().isoformat()}</lastmod>')
            out.append(f'    <changefreq>{esc(s.get("changefreq","monthly"))}</changefreq>')
            out.append(f'    <priority>{esc(s.get("priority","0.5"))}</priority>')
            for l2 in ('en', 'ar'):
                out.append(f'    <xhtml:link rel="alternate" hreflang="{l2}" href="{url(l2,p)}"/>')
            out.append(f'    <xhtml:link rel="alternate" hreflang="x-default" href="{url("en",p)}"/>')
            if C['seo'].get('image_sitemap', True):
                for k in page_images(p):
                    out.append(f'    <image:image><image:loc>{esc(abs_of(M(k).get("src","")))}</image:loc></image:image>')
            out.append('  </url>')
    out.append('</urlset>')
    return '\n'.join(out) + '\n'

def robots():
    r = C.get('robots') or {}
    bots = (C['geo'].get('ai_bots') or {})
    out = [f"# {S('brand')}", "User-agent: *", "Allow: /"] + [f"Disallow: {d}" for d in r.get('disallow', []) if d]
    blocked = [b for b, ok in bots.items() if not ok]
    for b in blocked:
        out += ['', f'User-agent: {b}', 'Disallow: /']
    if (r.get('extra') or '').strip():
        out += ['', r['extra'].strip()]
    out += ['', f"Sitemap: {domain()}/sitemap.xml"]
    return '\n'.join(out) + '\n'

def llms():
    geo = C['geo']
    pg = lambda L: '\n'.join(f"- [{navname(p,L)}]({url(L,p)}): {bi(seo(p),'desc',L)}" for p in PAGES if not seo(p).get('noindex'))
    out = [f"# {C['seo'].get('site_name_en')}", '', f"> {geo.get('summary_en','').strip()}", '']
    if geo.get('notes_en'): out += [geo['notes_en'].strip(), '']
    facts = [f for f in geo.get('facts', []) if f.strip()]
    c = [x for x in [S('email'), f"{S('phone_display') or S('phone')} (phone and WhatsApp)" if S('phone') else '', f"Instagram @{S('instagram')}" if S('instagram') else ''] if x]
    if c: facts.append('Contact: ' + ' · '.join(c))
    if geo.get('include_gallery', True):
        species = ', '.join(sorted({f"{g['name_en']} ({g.get('taxon','')})" for g in gallery_items()}))
        if species: facts.append(f"Subjects in the gallery: {species}")
    if facts: out += ['## Key facts', ''] + [f'- {f}' for f in facts] + ['']
    if geo.get('include_pages', True):
        out += ['## Pages (English)', '', pg('en'), '', '## الصفحات (العربية)', '', pg('ar'), '']
    if geo.get('include_faq', True) and faqs():
        out += ['## FAQ', ''] + [f"- **{q['q_en']}** {q['a_en']}" for q in faqs()] + ['']
        out += ['## الأسئلة الشائعة', ''] + [f"- **{q['q_ar']}** {q['a_ar']}" for q in faqs()] + ['']
    if (geo.get('extra_md') or '').strip():
        out += [geo['extra_md'].strip(), '']
    opt = [f"- [Sitemap]({domain()}/sitemap.xml)"] + [f"- [Instagram]({ig_url()})"] * bool(S('instagram'))
    out += ['## Optional', ''] + opt
    return '\n'.join(out) + '\n'

# ---------- entry points ----------
ROUTES = {}
for _L in ('en', 'ar'):
    for _p in PAGES:
        ROUTES[f"/{'ar/' if _L == 'ar' else ''}{_p}.html"] = (_L, _p)

def render_path(content, path, lastmod=None):
    """Render one URL path ('/about.html', '/ar/', '/sitemap.xml'...). Returns (content_type, text) or None."""
    global C, LASTMOD
    path = path.split('?')[0]
    if path in ('/', ''): path = '/index.html'
    if path == '/ar' or path == '/ar/': path = '/ar/index.html'
    C, LASTMOD = content, lastmod
    try:
        if path in ROUTES:
            L, p = ROUTES[path]
            return 'text/html; charset=utf-8', page_html(L, p)
        if path == '/sitemap.xml': return 'application/xml; charset=utf-8', sitemap()
        if path == '/robots.txt': return 'text/plain; charset=utf-8', robots()
        if path == '/llms.txt': return 'text/plain; charset=utf-8', llms()
        return None
    finally:
        C = None

def render_all(content, lastmod=None):
    """Every generated file: {relative path: text}."""
    out = {}
    for path in list(ROUTES) + ['/sitemap.xml', '/robots.txt', '/llms.txt']:
        out[path.lstrip('/')] = render_path(content, path, lastmod)[1]
    return out
