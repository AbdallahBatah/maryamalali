#!/usr/bin/env python3
"""macro by maryam · web server (Replit Autoscale, or any host that runs Python 3.12+).

Renders every page, sitemap.xml, robots.txt and llms.txt from the content published in the admin
(Supabase), so changes go live without rebuilding. Everything else is served from public/.

  python3 server.py              # listens on $PORT (default 5000)

Supabase settings come from public/assets/config.js, or from the SUPABASE_URL and SUPABASE_ANON_KEY
environment variables (Replit Secrets). With neither, the site runs on the defaults in src/content.json.
Standard library only.
"""
import os, sys, re, json, time, gzip, hashlib, secrets, threading, mimetypes, datetime, urllib.request, urllib.error, urllib.parse
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

ROOT = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.join(ROOT, 'public')
sys.path.insert(0, os.path.join(ROOT, 'src'))
import render  # noqa: E402

TTL = int(os.environ.get('CONTENT_TTL', '60'))          # seconds between checks for newly published content
PORT = int(os.environ.get('PORT', '5000'))
mimetypes.add_type('text/plain; charset=utf-8', '.txt')
mimetypes.add_type('text/html; charset=utf-8', '.html')
mimetypes.add_type('application/javascript; charset=utf-8', '.js')
mimetypes.add_type('text/css; charset=utf-8', '.css')
mimetypes.add_type('image/webp', '.webp')
mimetypes.add_type('image/avif', '.avif')


def read_config():
    url, key = os.environ.get('SUPABASE_URL', ''), os.environ.get('SUPABASE_ANON_KEY', '')
    if not (url and key):
        try:
            txt = open(os.path.join(PUBLIC, 'assets', 'config.js'), encoding='utf-8').read()
            url = url or (re.search(r'supabaseUrl:\s*"([^"]*)"', txt) or [None, ''])[1]
            key = key or (re.search(r'supabaseAnonKey:\s*"([^"]*)"', txt) or [None, ''])[1]
        except OSError:
            pass
    return url.rstrip('/'), key


def is_secret_key(key):
    """True for a Supabase service_role / secret key, which must never reach a browser."""
    if key.startswith('sb_secret_'):
        return True
    try:
        import base64
        part = key.split('.')[1]
        payload = json.loads(base64.urlsafe_b64decode(part + '=' * (-len(part) % 4)))
        return payload.get('role') == 'service_role'
    except Exception:
        return False


SB_URL, SB_KEY = read_config()
if SB_KEY and is_secret_key(SB_KEY):
    print('REFUSING TO START LIVE MODE: SUPABASE_ANON_KEY holds the service_role (secret) key. '
          'Use the "anon public" key from Supabase → Project Settings → API.', flush=True)
    SB_URL, SB_KEY = '', ''
if SB_URL and not re.match(r'^https://[A-Za-z0-9.-]+(:\d+)?$', SB_URL) and not re.match(r'^http://(127\.0\.0\.1|localhost)(:\d+)?$', SB_URL):
    print('SUPABASE_URL must look like https://xxxx.supabase.co', flush=True)
    SB_URL, SB_KEY = '', ''
LIVE = bool(SB_URL and SB_KEY)


def log(*a):
    print(datetime.datetime.now().strftime('%H:%M:%S'), *a, flush=True)


def sb(method, path, token=None, body=None, timeout=10):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(SB_URL + path, data=data, method=method)
    req.add_header('apikey', SB_KEY)
    req.add_header('Authorization', 'Bearer ' + (token or SB_KEY))
    if data is not None:
        req.add_header('Content-Type', 'application/json')
    with urllib.request.urlopen(req, timeout=timeout) as r:
        raw = r.read()
        return json.loads(raw) if raw else None


class Store:
    """Published content + rendered pages, refreshed every TTL seconds or on /api/revalidate."""

    def __init__(self):
        self.lock = threading.RLock()
        self.defaults = render.load_defaults()
        self.content, self.version, self.lastmod = None, None, None
        self.fetched, self.pages, self.error = 0.0, {}, None

    def _refresh(self):
        overrides = {}
        if LIVE:
            try:
                overrides = sb('POST', '/rest/v1/rpc/public_cms', body={}) or {}
                self.error = None
            except Exception as e:  # keep serving the last good content
                self.error = f'{type(e).__name__}: {e}'
                log('content fetch failed:', self.error)
                if self.content is not None:
                    self.fetched = time.time() - TTL + 15   # try again in 15 s
                    return
        version = hashlib.sha1(json.dumps(overrides, sort_keys=True).encode()).hexdigest()[:12]
        if version != self.version:
            self.content = render.build_content(overrides, self.defaults)
            self.version, self.pages = version, {}
            self.lastmod = (overrides.get('_published_at') or '')[:10] or datetime.date.today().isoformat()
            log('content version', version)
        self.fetched = time.time()

    def get(self):
        with self.lock:
            if self.content is None or time.time() - self.fetched > TTL:
                self._refresh()
            return self.content, self.version, self.lastmod

    def render(self, path):
        content, version, lastmod = self.get()
        with self.lock:                      # render.py uses a module-level context: one render at a time
            key = (version, path)
            if key in self.pages:
                return self.pages[key], version
            r = render.render_path(content, path, lastmod)
            if r is not None:            # cache real pages only, so random URLs can't grow memory
                self.pages[key] = r
            return r, version

    def invalidate(self):
        with self.lock:
            self.fetched = 0
        return self.get()[1]


STORE = Store()


def verify_admin(handler):
    """Returns the caller's access token when it belongs to a Supabase admin, else None."""
    h = handler.headers.get('Authorization', '')
    if not (LIVE and h.startswith('Bearer ')):
        return None
    tok = h[7:].strip()
    try:
        user = sb('GET', '/auth/v1/user', token=tok)
        if not (user and user.get('id')):
            return None
        return tok if sb('POST', '/rest/v1/rpc/is_admin', token=tok, body={}) is True else None
    except Exception as e:
        log('admin check failed:', e)
        return None


SECURITY_HEADERS = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Strict-Transport-Security': 'max-age=31536000',   # browsers ignore it on plain http (local preview)
}
SB_ORIGIN = SB_URL if LIVE else ''
CONFIG_JS = ('// Served by server.py from SUPABASE_URL and SUPABASE_ANON_KEY (public values).\n'
             f'window.MBM_CONFIG = {json.dumps({"supabaseUrl": SB_URL, "supabaseAnonKey": SB_KEY})};\n') if LIVE else ''
# The admin holds the sign-in session, so it only runs code from this site and two pinned CDNs.
ADMIN_CSP = '; '.join([
    "default-src 'self'",
    "script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    f"img-src 'self' data: blob: {SB_ORIGIN}".strip(),
    f"connect-src 'self' {SB_ORIGIN} {SB_ORIGIN.replace('https://', 'wss://')}".strip(),
    "frame-src 'self'",
    "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
])
ADMIN_HEADERS = {'Content-Security-Policy': ADMIN_CSP, 'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex, nofollow, noarchive'}


class Previews:
    """Rendered draft previews, fetched by the admin's preview frame through an unguessable short-lived link."""
    TTL, MAX = 600, 40

    def __init__(self):
        self.lock, self.items = threading.Lock(), {}

    def put(self, ctype, text):
        tok = secrets.token_urlsafe(24)
        with self.lock:
            now = time.time()
            self.items = {k: v for k, v in self.items.items() if v[0] > now}
            while len(self.items) >= self.MAX:
                self.items.pop(next(iter(self.items)))
            self.items[tok] = (now + self.TTL, ctype, text)
        return tok

    def get(self, tok):
        with self.lock:
            v = self.items.get(tok)
            return v[1:] if v and v[0] > time.time() else None


PREVIEWS = Previews()


NOT_FOUND = '''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page not found</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#161615;color:#F6F3ED;font:300 17px/1.6 Lato,Arial,sans-serif;text-align:center;padding:24px}
a{color:#A9B69A}h1{font:300 2.4rem/1.1 Georgia,serif;margin:0 0 .6rem}</style>
<div><h1>This page doesn't exist.</h1><p><a href="/">Go to the home page</a> · <a href="/ar/">الصفحة الرئيسية</a></p></div></html>'''


class Handler(BaseHTTPRequestHandler):
    server_version = 'mbm'
    sys_version = ''
    timeout = 30                    # drop clients that open a connection and send nothing

    def log_message(self, fmt, *args):
        if os.environ.get('ACCESS_LOG'):
            log(self.address_string(), fmt % args)

    # ---------- responses ----------
    def send(self, status, body, ctype='text/html; charset=utf-8', cache='no-cache', etag=None, extra=None):
        if isinstance(body, str):
            body = body.encode('utf-8')
        if etag and self.headers.get('If-None-Match') == etag:
            self.send_response(304); self.send_header('ETag', etag); self.end_headers(); return
        gz = len(body) > 1024 and 'gzip' in self.headers.get('Accept-Encoding', '') and re.match(r'(text/|application/(json|xml|javascript))', ctype)
        if gz:
            body = gzip.compress(body, 6)
        self.send_response(status)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', cache)
        for k, v in {**SECURITY_HEADERS, **(extra or {})}.items(): self.send_header(k, v)
        if gz: self.send_header('Content-Encoding', 'gzip'); self.send_header('Vary', 'Accept-Encoding')
        if etag: self.send_header('ETag', etag)
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def json(self, status, obj):
        self.send(status, json.dumps(obj), 'application/json; charset=utf-8')

    def body_json(self, limit=2_000_000):
        try:
            n = int(self.headers.get('Content-Length') or 0)
        except ValueError:
            raise ValueError('bad_length')
        if n < 0 or n > limit: raise ValueError('too_large')
        data = json.loads(self.rfile.read(n) or b'{}')
        if not isinstance(data, dict): raise ValueError('bad_body')
        return data

    # ---------- GET ----------
    def do_HEAD(self): self.do_GET()

    def do_GET(self):
        path = urllib.parse.unquote(urllib.parse.urlsplit(self.path).path)
        try:
            if path == '/api/status':
                c, v, lastmod = STORE.get()
                return self.json(200, {'mode': 'server', 'supabase': LIVE, 'version': v, 'lastmod': lastmod,
                                       'checked_seconds_ago': round(time.time() - STORE.fetched), 'error': STORE.error})
            if path.startswith('/media/'):
                return self.media(path[len('/media/'):])
            if path.startswith('/api/preview/'):
                v = PREVIEWS.get(path[len('/api/preview/'):])
                if not v:
                    return self.send(404, NOT_FOUND)
                # sandbox: the preview runs as an isolated origin, with no access to the admin's sign-in
                return self.send(200, v[1], v[0], cache='no-store',
                                 extra={'Content-Security-Policy': 'sandbox allow-scripts allow-popups', 'X-Robots-Tag': 'noindex, nofollow'})
            if path.startswith('/api/'):
                return self.json(404, {'error': 'not_found'})
            if path == '/assets/config.js' and LIVE:
                # Replit Secrets are enough: the browser gets the same public URL and anon key from here
                return self.send(200, CONFIG_JS, 'application/javascript; charset=utf-8', cache='no-cache')
            if path == '/ar':
                return self.send(301, '', extra={'Location': '/ar/'})
            if path in ('/admin', '/admin/'):
                path = '/admin.html'
            r, version = STORE.render(path)
            if r:
                ctype, text = r
                return self.send(200, text, ctype, cache='public, max-age=0, must-revalidate', etag=f'"{version}-{hashlib.md5(path.encode()).hexdigest()[:6]}"')
            return self.static(path)
        except Exception as e:
            log('error', path, repr(e))
            return self.send(500, 'Server error', 'text/plain; charset=utf-8')

    def static(self, path):
        full = os.path.realpath(os.path.join(PUBLIC, path.lstrip('/')))
        if not full.startswith(PUBLIC + os.sep) or os.path.basename(full).startswith('.'):
            return self.send(404, NOT_FOUND)
        if os.path.isdir(full):
            return self.send(404, NOT_FOUND)
        if not os.path.isfile(full):
            return self.send(404, NOT_FOUND)
        ctype = mimetypes.guess_type(full)[0] or 'application/octet-stream'
        st = os.stat(full)
        etag = f'"{int(st.st_mtime)}-{st.st_size}"'
        if path.startswith('/img/') or path in ('/favicon.png', '/apple-touch-icon.png'):
            cache = 'public, max-age=2592000'
        elif path == '/admin.html' or path.endswith('config.js'):
            cache = 'no-store'
        else:
            cache = 'public, max-age=300'
        extra = ADMIN_HEADERS if path == '/admin.html' else None
        with open(full, 'rb') as f:
            return self.send(200, f.read(), ctype, cache=cache, etag=etag, extra=extra)

    def media(self, rel):
        """Images uploaded in the admin live in Supabase Storage; serve them from our own domain."""
        if not LIVE or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._/-]{0,200}', rel) or '..' in rel:
            return self.send(404, NOT_FOUND)
        try:
            req = urllib.request.Request(f'{SB_URL}/storage/v1/object/public/media/{urllib.parse.quote(rel)}')
            with urllib.request.urlopen(req, timeout=20) as r:
                data, ctype = r.read(16_000_001), r.headers.get('Content-Type', 'image/jpeg')
            if not re.match(r'image/(jpeg|png|webp|avif)$', ctype.split(';')[0].strip()) or len(data) > 16_000_000:
                return self.send(404, NOT_FOUND)
            return self.send(200, data, ctype, cache='public, max-age=2592000, immutable')
        except urllib.error.HTTPError as e:
            return self.send(404 if e.code in (400, 404) else 502, NOT_FOUND)
        except Exception as e:
            log('media error', rel, e)
            return self.send(502, 'Image unavailable', 'text/plain; charset=utf-8')

    # ---------- POST (admin only) ----------
    def do_POST(self):
        path = urllib.parse.urlsplit(self.path).path
        if path not in ('/api/revalidate', '/api/preview'):
            return self.json(404, {'error': 'not_found'})
        if not LIVE:
            return self.json(503, {'error': 'not_connected'})
        tok = verify_admin(self)
        if not tok:
            return self.json(401, {'error': 'not_admin'})
        try:
            if path == '/api/revalidate':
                return self.json(200, {'ok': True, 'version': STORE.invalidate()})
            return self.preview(tok, self.body_json())
        except ValueError as e:
            return self.json(400, {'error': str(e)})
        except Exception as e:
            log('admin api error', path, repr(e))
            return self.json(500, {'error': 'server_error'})

    def preview(self, tok, body):
        """Render one page with the saved drafts (and any unsaved edits sent by the admin)."""
        rows = sb('GET', '/rest/v1/cms_content?select=key,draft,published', token=tok) or []
        over = {}
        for r in rows:
            v = r['draft'] if r.get('draft') is not None else r.get('published')
            if v is not None:
                over[r['key']] = v
        for k, v in (body.get('overrides') or {}).items():
            over[k] = v
        # {"_reset": true} means "back to the built-in defaults" for that section
        over = {k: v for k, v in over.items() if v is not None and not (isinstance(v, dict) and v.get('_reset'))}
        content = render.build_content(over, STORE.defaults)
        path = str(body.get('path') or '/index.html')[:200]
        r = render.render_path(content, path, datetime.date.today().isoformat())
        if not r:
            return self.json(404, {'error': 'unknown_page'})
        ctype, text = r
        if ctype.startswith('text/html'):   # relative links resolve as on the real page
            base = '/ar/' if str(path).startswith('/ar/') else '/'
            text = text.replace('<head>\n', f'<head>\n<base href="{base}">\n', 1)
        tok = PREVIEWS.put(ctype, text)
        return self.json(200, {'url': '/api/preview/' + tok, 'type': ctype.split(';')[0]})


def main():
    srv = ThreadingHTTPServer(('0.0.0.0', PORT), Handler)
    srv.daemon_threads = True
    log(f'macro by maryam on :{PORT} · Supabase {"connected: " + SB_URL if LIVE else "not configured (defaults only)"}')
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
