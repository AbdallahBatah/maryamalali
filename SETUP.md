# macro by maryam: go-live guide

Until the site is connected to Supabase (database, file storage, admin login), the booking page shows no dates (visitors are asked to contact Maryam) and the admin sign-in page says it is not connected. Nobody can enter the admin. Follow these steps once.

## 1. Create the Supabase project (10 minutes)

1. Sign up at supabase.com and create a project. Pick the region closest to the UAE that is offered, and keep the database password somewhere safe.
2. **SQL Editor → New query**: paste all of `supabase/schema.sql` and **Run**. It creates the tables (trips, bookings, leads, website content and history), the security rules and two storage buckets: `receipts` (private) and `media` (public, for images uploaded in the admin). It is safe to run again after updates.
3. New query: paste `supabase/seed.sql` and **Run**. It adds a hidden "Macro Walk" template trip. Website content needs no seed: the site uses its built-in content until you publish edits.

## 2. Create Maryam's admin login

1. **Authentication → Users → Add user → Create new user**. Enter her email and a strong password (at least 12 characters, not used anywhere else), tick **Auto confirm user**.
2. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up". Under **Email**, turn on **Prevent use of leaked passwords** if your plan offers it.
3. **Authentication → URL Configuration**: set **Site URL** to `https://YOUR-DOMAIN` and add `https://YOUR-DOMAIN/admin.html` to **Redirect URLs**. The "Forgot your password?" email links there.
4. SQL Editor (with her real email):

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'maryamaalali@live.com';
```

Add a second admin the same way.

## 3. Connect the website

**Project Settings → API**: copy the **Project URL** and the **anon public** key.

In Replit, **Tools → Secrets**: add `SUPABASE_URL` and `SUPABASE_ANON_KEY`. That is all: the server passes the same two public values to the browser, so `public/assets/config.js` can stay empty. (Only for static hosting without `server.py`, paste them into `config.js` instead.)

The anon key is designed to be public. Never use the `service_role` / secret key: the server refuses to start in live mode if it finds one.

## 4. Deploy on Replit

1. **Deploy → Autoscale** (already set in `.replit`: run command `python3 server.py`, port 5000). Do not use a Static deployment: published CMS edits would not appear.
2. Connect the domain under **Deployments → Settings → Link a domain**.
3. In the admin, **SEO → Website address**: set the real domain (default `https://macrobymaryam.com`), then **Publish**. It is used in canonical links, hreflang, the sitemap, robots.txt and llms.txt.
4. Submit `https://YOUR-DOMAIN/sitemap.xml` once in Google Search Console and Bing Webmaster Tools. It updates itself whenever you publish.

## 5. Test once

1. `/admin` → sign in. Try **Forgot your password?** once to check the reset email arrives.
2. **Calendar & trips**: open the hidden Macro Walk template, **Duplicate to this date** with a future date, open the copy, tick **Visible**, save.
3. Book it on `/book.html` with a test receipt. Send a test message from `/contact.html`.
4. Admin **Leads**: both appear, with their source. **Bookings**: open the booking, check the receipt, then cancel it.
5. **Pages & text**: change one word on the home page → **Save draft** → **Publish** → reload the website.

## Daily use (for Maryam)

**Business**
- **Overview**: new leads, bookings to check, next trips, where enquiries come from, unpublished website changes.
- **Leads**: every contact-form message and booking, with campaign/source (UTM, Google Ads, Meta, referral). Set the status (New → Contacted → Qualified → Won / Lost), a value and notes. Export to Excel or CSV.
- **Bookings**: check the receipt, **Confirm payment** or cancel. Export bookings or the participant list (names, children's ages, parents' mobiles, allergies) to Excel or CSV.
- **Calendar & trips**: add, edit, hide or duplicate trips.

**Website** (edits are drafts until published)
- **Pages & text**: every heading, paragraph and button, English and Arabic.
- **Menu & layout**: menu names, which pages show in the menu, which photo goes in each spot (hero, selected works, About portrait…).
- **Images**: upload or replace photos (resized automatically), write alt text, see where each photo is used.
- **Gallery**, **Projects**, **FAQ**: add, edit, reorder, hide.
- **Contact & payment**: email, phone, Instagram, other profiles, bank details on the booking form, contact-form topics.

**Search & AI**
- **SEO**: title and description per page and language with a Google preview and a health checklist; share image; noindex; sitemap priority.
- **GEO & llms.txt**: the summary AI assistants read, key facts, structured data about Maryam and her services, which AI crawlers are allowed.
- **Sitemap & robots**: what search engines may crawl.
- **Tracking**: GA4, Search Console, Bing, Google Tag Manager, Meta Pixel, custom code.

**Publish & history**: see what is waiting, publish everything with a note, go back to any earlier version, download or load a full content backup, export all texts to Excel for translation or proofreading.

## Security

- **Sign-in**: only accounts in the `admins` table can enter; other Supabase accounts are refused, and every admin action is checked again by the database (row-level security), not only by the page. After 5 wrong passwords the form pauses, and Supabase rate-limits sign-in attempts. The admin signs out after 45 minutes without activity.
- **What visitors can do**: submit the contact form and bookings (validated by the database, with size and rate limits), and upload a receipt only into the folder of a bookable trip. They cannot read bookings, leads, receipts or drafts.
- **The admin page** runs with a strict Content-Security-Policy, cannot be framed by other sites, and is excluded from search engines. Page previews open in a sandbox with no access to the sign-in.
- **Exports** neutralise spreadsheet formulas typed into forms by visitors.
- **Custom code** (Tracking → Custom code) runs on every public page. Paste snippets only from providers you trust.
- **Recommended**: turn on two-factor authentication on the Supabase and Replit accounts themselves, keep the GitHub repository private, and review **Authentication → Users** from time to time.

## Good to know

- **Seats** are checked by the database at the moment of booking, so two people can't take the last seat. Cancelled bookings free their seats.
- **Spam**: the contact form has a hidden trap field and a limit of 5 messages per email per hour.
- **Privacy**: bookings hold children's names, ages and allergy details. Only admins can read bookings, leads and receipts. Delete old bookings and receipts after each season.
- **Email alerts** for new leads and bookings are not set up yet. Next step: a Supabase Database Webhook on `leads` that emails through a service such as Resend.
- **Supabase free plan** projects may pause after a period of inactivity; check current plan terms. If Supabase is unreachable, the website keeps showing the last published content.
