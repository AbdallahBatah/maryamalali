# macro by maryam

Bilingual (English / Arabic) website for Emirati macro photographer **Maryam Aalali**: availability calendar, bank-transfer booking form, lead tracking, and an admin CMS that edits every text, image, SEO/GEO setting, the sitemap and llms.txt without touching code.

## Folders

| Path | What it is |
| --- | --- |
| `server.py` | The web server (Python standard library). Renders pages, sitemap, robots and llms.txt from content published in the admin. Runs on Replit Autoscale. |
| `public/` | Static files: CSS, JS, images, `admin.html`, plus a static copy of every page (fallback). |
| `src/content.json` | Default website content. The admin stores edits on top of it in Supabase. |
| `src/render.py` | Page templates (English at `/`, Arabic at `/ar/`), JSON-LD, sitemap, robots, llms.txt. |
| `src/admin_page.py`, `src/admin.js`, `src/cms.js` | Admin: overview, leads, bookings, calendar (`admin.js`) and website CMS (`cms.js`). |
| `src/build.py` | Copies assets to `public/` and writes static pages. `--live` builds from published content. |
| `supabase/` | `schema.sql` (tables, security rules, functions, storage) and `seed.sql` (template trip). |
| `originals/` | Original photos, brand guidelines and portfolio. Not deployed. |
| `SETUP.md` | Go-live guide: Supabase, admin login, Replit Secrets and deployment, daily use. |

## How publishing works

1. Edit in `/admin.html` → **Save draft** (stored in `cms_content.draft`).
2. **Preview** renders any page with your drafts on the live server.
3. **Publish** moves all drafts live in one step, saves a version in `cms_history` and tells the server to refresh. Visitors see the change on the next page load.
4. **Restore** loads any earlier version as drafts.

## Development

```sh
python3 src/build.py   # after changing anything in src/ (Python 3.12+)
python3 server.py      # http://localhost:5000
```

Without Supabase settings, everything runs in preview mode with example data stored in the browser.

Brand identity by Ola Allouz. All photographs © Maryam Aalali.
