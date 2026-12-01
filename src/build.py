#!/usr/bin/env python3
"""Static build for macro by maryam.

    python3 src/build.py          pages from src/content.json (the defaults)
    python3 src/build.py --live   pages from the content published in the admin (Supabase)

On Replit the site runs on server.py, which renders pages from published content on every
request, so a rebuild is only needed after changing code, CSS or the default content.
The build also writes the assets, admin.html, the Supabase SQL and a static copy of every page
(a fallback for static hosting and for when Supabase cannot be reached).
"""
import os, sys, json, shutil, datetime, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import render
from admin_page import admin_html

ROOT = os.path.normpath(os.path.join(HERE, '..'))
OUT = os.path.join(ROOT, 'public')
SB = os.path.join(ROOT, 'supabase')

CONFIG_JS = """// Supabase connection. Fill both values to switch bookings, leads and the CMS from preview to live.
// Find them in Supabase → Project Settings → API ("Project URL" and the "anon public" key).
// The anon key is safe to publish. Never put the service_role key here.
// On Replit you can leave these empty and set SUPABASE_URL and SUPABASE_ANON_KEY in Secrets instead.
// Until both are filled, the website shows no booking dates and the admin cannot be signed in to.
window.MBM_CONFIG = {
  supabaseUrl: "",
  supabaseAnonKey: ""
};
"""


def sql_str(v):
    if v is None: return 'null'
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, (int, float)): return str(v)
    if isinstance(v, (list, tuple)): return 'array[' + ','.join(sql_str(x) for x in v) + ']::text[]'
    return "'" + str(v).replace("'", "''") + "'"


def seed_sql():
    inc_en = ["Macro photos for learning & discussion before the walk", "Interactive exploration challenge during the walk", "Drinks & snacks", "Headlamps", "Full trip guidance experience"]
    inc_ar = ["صور ماكرو للتعلّم والنقاش قبل الجولة", "تحدٍّ استكشافي تفاعلي خلال الجولة", "مشروبات ووجبات خفيفة", "مصابيح رأس", "تجربة إرشاد كاملة طوال الرحلة"]
    vals = ['macro_walk', 'Macro Walk', 'جولة ماكرو', '2026-04-04', '09:00', '11:30', 'Mushrif Park, Dubai', 'حديقة مشرف، دبي', 150, 15, inc_en, inc_ar,
            "I commit to respecting nature, keeping the area clean and following Mushrif Park rules, and I understand that each participant is responsible for their own safety during the walk.",
            "ألتزم باحترام الطبيعة والحفاظ على نظافة المكان واتباع أنظمة حديقة مشرف، وأدرك أن كل مشارك مسؤول عن سلامته الشخصية خلال الجولة.", False]
    return ("-- macro by maryam · starter data. Run once, after schema.sql.\n"
            "-- Website content (texts, images, SEO…) needs no seed: the site uses src/content.json until you publish edits from the admin.\n"
            "-- Template trip (hidden). In the admin calendar, open it, set a date, tick 'Visible' and save, or use 'Duplicate to this date'.\n"
            "insert into public.trips(kind,title_en,title_ar,trip_date,start_time,end_time,location_en,location_ar,price_aed,capacity,includes_en,includes_ar,rules_en,rules_ar,published)\n"
            "select " + ",".join(sql_str(v) for v in vals) + "\nwhere not exists (select 1 from public.trips);\n")


def supabase_config():
    url, key = os.environ.get('SUPABASE_URL', ''), os.environ.get('SUPABASE_ANON_KEY', '')
    if not (url and key):
        import re
        try:
            js = open(os.path.join(OUT, 'assets', 'config.js')).read()
            url = url or (re.search(r'supabaseUrl:\s*"([^"]*)"', js) or [None, ''])[1]
            key = key or (re.search(r'supabaseAnonKey:\s*"([^"]*)"', js) or [None, ''])[1]
        except OSError:
            pass
    return url.rstrip('/'), key


def fetch_published():
    url, key = supabase_config()
    if not (url and key):
        sys.exit('--live needs SUPABASE_URL and SUPABASE_ANON_KEY (Replit Secrets or public/assets/config.js).')
    req = urllib.request.Request(f'{url}/rest/v1/rpc/public_cms', data=b'{}', method='POST',
                                 headers={'apikey': key, 'Authorization': f'Bearer {key}', 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=20) as r:
        data = json.loads(r.read() or b'{}') or {}
    print(f"live content: {len([k for k in data if not k.startswith('_')])} published sections")
    return data


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(text)


def build(live=False):
    defaults = render.load_defaults()
    overrides = fetch_published() if live else {}
    content = render.build_content(overrides, defaults)
    lastmod = (overrides.get('_published_at') or '')[:10] or datetime.date.today().isoformat()

    os.makedirs(f'{OUT}/assets', exist_ok=True)
    write(f'{OUT}/assets/site.css', ''.join(open(f'{HERE}/{f}', encoding='utf-8').read() for f in ('base.css', 'extra.css', 'book.css')))
    for f in ('site.js', 'data.js', 'book.js', 'admin.js', 'cms.js', 'admin.css'):
        shutil.copy(f'{HERE}/{f}', f'{OUT}/assets/{f}')
    shutil.copy(f'{HERE}/content.json', f'{OUT}/assets/content.json')     # defaults the admin edits against
    if not os.path.exists(f'{OUT}/assets/config.js'):                      # never overwrite saved keys
        write(f'{OUT}/assets/config.js', CONFIG_JS)
    for f in ('favicon.png', 'apple-touch-icon.png'):
        shutil.copy(f'{HERE}/{f}', f'{OUT}/{f}')
    write(f'{OUT}/admin.html', admin_html(content['tracking'].get('gsc', '')))

    for rel, text in render.render_all(content, lastmod).items():
        write(f'{OUT}/{rel}', text)

    os.makedirs(SB, exist_ok=True)
    shutil.copy(f'{HERE}/supabase/schema.sql', f'{SB}/schema.sql')
    write(f'{SB}/seed.sql', seed_sql())

    for p in render.PAGES:
        s = content['seo']['pages'][p]
        print(f"{p:9s} title {len(s['title_en']):3d}/{len(s['title_ar']):3d}  desc {len(s['desc_en']):3d}/{len(s['desc_ar']):3d}")


if __name__ == '__main__':
    build(live='--live' in sys.argv)
