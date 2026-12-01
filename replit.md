# Running on Replit

English/Arabic photography website with bookings, leads and a CMS. Keep the Python
renderer, plain JavaScript and the `public/` layout.

## How it runs

`server.py` (Python standard library only, no installs) serves the site on port 5000:

- Pages, `sitemap.xml`, `robots.txt` and `llms.txt` are rendered from the content
  published in the admin (Supabase table `cms_content`), merged over the defaults in
  `src/content.json`. Content is cached for 60 seconds and refreshed at once when the
  admin publishes.
- Everything else (CSS, JS, images, `admin.html`) is served from `public/`.
- `/media/*` serves images uploaded in the admin (Supabase Storage bucket `media`).
- `/api/status`, `/api/revalidate` and `/api/preview` are used by the admin.
  The last two require an admin login.
- If Supabase is not configured or cannot be reached, the server uses the last good
  content, or the defaults. The site never goes down because of the CMS.

Deployment type: **Autoscale** (`.replit` → `[deployment]`, run `python3 server.py`).
Static deployment would lose live CMS publishing.

## Secrets

Set these in **Tools → Secrets** (the deployment uses them too):

| Secret | Value |
| --- | --- |
| `SUPABASE_URL` | `https://xxxx.supabase.co` (Supabase → Project Settings → API) |
| `SUPABASE_ANON_KEY` | the **anon public** key |

The server also serves them to the browser as `/assets/config.js`, so nothing else
needs editing. The anon key is public by design. **Never** use the `service_role`
key anywhere in this project: the server refuses to go live with it.

## URLs

- English `/`, Arabic `/ar/`, booking `/book.html`, admin `/admin` (sign-in required).

## Editing code

- Page templates: `src/render.py`. Admin page: `src/admin_page.py`.
- Default content (texts, images, SEO, GEO…): `src/content.json`. Day-to-day
  edits are made in the admin, not here.
- Styles and scripts: `src/*.css`, `src/*.js`.
- After changing anything in `src/`, run `python3 src/build.py` to copy assets to
  `public/` and refresh the static fallback pages. Requires Python 3.12+.
