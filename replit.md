# Running on Replit

This is an existing static English/Arabic photography website. Keep its Python
builder, plain JavaScript, and `public/` layout.

## Preview

Use the **Start application** workflow (or Run). It runs:

```sh
python3 -m http.server 5000 --bind 0.0.0.0 --directory public
```

The server uses only Python's standard library; no installation or build is
needed to serve the committed website. Only `public/` is exposed.

- English: `/`
- Arabic: `/ar/`
- Booking: `/book.html` and `/ar/book.html`
- Admin: `/admin.html`

## Backend status

The imported `public/assets/config.js` has empty Supabase settings. Booking and
admin therefore run in the project's existing preview mode with example data;
bookings and admin changes are not saved to a live backend.

For live use, follow `SETUP.md` to provision Supabase, apply the existing SQL, and
create an admin. Configure the project URL and public anon key in
`public/assets/config.js`. Never put a service-role key in browser code. No
replacement database or authentication provider is required.

## Editing

Edit page content in `src/build.py` and the styles/scripts in `src/`, then run
`python3 src/build.py` to regenerate `public/`. Rebuilding requires Pillow
(see `README.md`); serving the existing output does not. Supabase setup and
publishing are separate from running the development preview.
