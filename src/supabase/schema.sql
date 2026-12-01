-- =====================================================================
-- macro by maryam · Supabase schema (v2: CMS + leads)
-- Run once in Supabase → SQL Editor → New query → paste → Run. Then run seed.sql.
-- Safe to re-run: every statement is "create if not exists" or "create or replace".
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- admins ----------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;   -- no policies: only the functions below read it

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------- trips (the calendar) ----------
create table if not exists public.trips (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null default 'macro_walk'
                  check (kind in ('macro_walk','night_walk','kids_trip','workshop','exhibition')),
  title_en        text not null,
  title_ar        text not null default '',
  trip_date       date not null,
  start_time      time not null,
  end_time        time,
  location_en     text not null default '',
  location_ar     text not null default '',
  map_url         text,
  price_aed       numeric(10,2) not null default 0 check (price_aed >= 0),
  child_price_aed numeric(10,2) check (child_price_aed >= 0),      -- empty = same as adult price
  capacity        int not null default 15 check (capacity > 0),
  description_en  text not null default '',
  description_ar  text not null default '',
  includes_en     text[] not null default '{}',
  includes_ar     text[] not null default '{}',
  rules_en        text not null default '',
  rules_ar        text not null default '',
  published       boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists trips_date_idx on public.trips (trip_date);

-- ---------- bookings ----------
create table if not exists public.bookings (
  id              uuid primary key default gen_random_uuid(),
  ref             text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
  trip_id         uuid not null references public.trips(id) on delete restrict,
  contact_name    text not null,
  mobile          text not null,
  email           text not null,
  adults          int not null default 0 check (adults >= 0),
  children        int not null default 0 check (children >= 0),
  participants    jsonb not null default '[]'::jsonb,   -- [{type:'adult',name} | {type:'child',name,age,parent_mobile}]
  total_aed       numeric(10,2) not null,
  allergies       boolean not null default false,
  allergy_details text,
  photo_consent   boolean not null,
  rules_agreed    boolean not null check (rules_agreed),
  receipt_path    text not null,
  lang            text not null default 'en',
  status          text not null default 'pending' check (status in ('pending','confirmed','cancelled')),
  admin_note      text,
  attribution     jsonb not null default '{}'::jsonb,   -- utm_source, utm_medium, utm_campaign, referrer, landing page
  created_at      timestamptz not null default now(),
  check (adults + children > 0)
);
alter table public.bookings add column if not exists attribution jsonb not null default '{}'::jsonb;
create index if not exists bookings_trip_idx on public.bookings (trip_id);

-- ---------- leads (contact form + every booking) ----------
create table if not exists public.leads (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  source      text not null default 'contact_form' check (source in ('contact_form','booking','manual')),
  name        text not null,
  email       text not null default '',
  phone       text not null default '',
  topic       text not null default '',
  message     text not null default '',
  lang        text not null default 'en',
  page        text not null default '',
  attribution jsonb not null default '{}'::jsonb,
  status      text not null default 'new' check (status in ('new','contacted','qualified','won','lost')),
  notes       text not null default '',
  value_aed   numeric(10,2),
  booking_id  uuid references public.bookings(id) on delete set null
);
create index if not exists leads_created_idx on public.leads (created_at desc);
create index if not exists leads_email_idx on public.leads (lower(email));

-- ---------- website content (CMS) ----------
-- One row per content section (text, media, seo, geo...). `draft` = saved in the admin, not live yet.
-- `published` = live on the website. NULL draft = no pending change; {"_reset": true} = back to the built-in defaults.
create table if not exists public.cms_content (
  key          text primary key,
  draft        jsonb,
  published    jsonb,
  updated_at   timestamptz not null default now(),
  updated_by   uuid,
  published_at timestamptz
);
create table if not exists public.cms_history (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  created_by  uuid,
  note        text,
  changed     int not null default 0,
  snapshot    jsonb not null                      -- every published section at that moment
);

-- ---------- row level security ----------
alter table public.trips       enable row level security;
alter table public.bookings    enable row level security;
alter table public.leads       enable row level security;
alter table public.cms_content enable row level security;
alter table public.cms_history enable row level security;

drop policy if exists "read published trips" on public.trips;
create policy "read published trips" on public.trips for select using (published or public.is_admin());
drop policy if exists "admins manage trips" on public.trips;
create policy "admins manage trips" on public.trips for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- bookings and leads: visitors never read or write the tables directly (they use the functions below)
drop policy if exists "admins manage bookings" on public.bookings;
create policy "admins manage bookings" on public.bookings for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins manage leads" on public.leads;
create policy "admins manage leads" on public.leads for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins manage cms" on public.cms_content;
create policy "admins manage cms" on public.cms_content for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins read history" on public.cms_history;
create policy "admins read history" on public.cms_history for select to authenticated using (public.is_admin());

-- ---------- public availability (seats left, without exposing bookings) ----------
create or replace function public.public_trips(from_date date, to_date date)
returns table (
  id uuid, kind text, title_en text, title_ar text, trip_date date, start_time time, end_time time,
  location_en text, location_ar text, map_url text, price_aed numeric, child_price_aed numeric,
  capacity int, description_en text, description_ar text, includes_en text[], includes_ar text[],
  rules_en text, rules_ar text, seats_left int
)
language sql stable security definer set search_path = public as $$
  select t.id, t.kind, t.title_en, t.title_ar, t.trip_date, t.start_time, t.end_time,
         t.location_en, t.location_ar, t.map_url, t.price_aed, t.child_price_aed,
         t.capacity, t.description_en, t.description_ar, t.includes_en, t.includes_ar,
         t.rules_en, t.rules_ar,
         greatest(t.capacity - coalesce((select sum(b.adults + b.children) from public.bookings b
                                         where b.trip_id = t.id and b.status <> 'cancelled'), 0), 0)::int
  from public.trips t
  where t.published and t.trip_date between from_date and to_date
  order by t.trip_date, t.start_time;
$$;
grant execute on function public.public_trips(date, date) to anon, authenticated;

-- keeps only the attribution keys we use, as short strings
create or replace function public.clean_attribution(a jsonb)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_object_agg(k, left(a->>k, 300)), '{}'::jsonb)
  from unnest(array['utm_source','utm_medium','utm_campaign','utm_term','utm_content','gclid','fbclid','referrer','landing_page','first_seen']) k
  where jsonb_typeof(a) = 'object' and coalesce(a->>k, '') <> '';
$$;

-- ---------- create a booking (checks seats atomically, also records a lead) ----------
create or replace function public.create_booking(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  t      public.trips%rowtype;
  a      int := coalesce((p->>'adults')::int, 0);
  c      int := coalesce((p->>'children')::int, 0);
  taken  int;
  total  numeric;
  r      public.bookings%rowtype;
begin
  select * into t from public.trips where id = (p->>'trip_id')::uuid and published for update;
  if not found then raise exception 'trip_not_found'; end if;
  if t.trip_date < (now() at time zone 'Asia/Dubai')::date then raise exception 'trip_closed'; end if;
  if a < 0 or c < 0 or a + c < 1 or a + c > 30 then raise exception 'bad_count'; end if;
  if coalesce(trim(p->>'contact_name'),'') = '' or coalesce(trim(p->>'mobile'),'') = ''
     or coalesce(trim(p->>'email'),'') = '' then raise exception 'missing_fields'; end if;
  if jsonb_typeof(p->'participants') <> 'array' or jsonb_array_length(p->'participants') <> a + c then
    raise exception 'bad_participants'; end if;
  if coalesce(p->>'receipt_path','') not like (t.id::text || '/%') then raise exception 'bad_receipt'; end if;
  if coalesce((p->>'rules_agreed')::boolean, false) is not true then raise exception 'rules_not_agreed'; end if;
  if pg_column_size(p) > 40000 then raise exception 'too_large'; end if;
  if (select count(*) from public.bookings where lower(email) = lower(trim(p->>'email')) and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.bookings where created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'too_many'; end if;

  select coalesce(sum(adults + children), 0) into taken
  from public.bookings where trip_id = t.id and status <> 'cancelled';
  if taken + a + c > t.capacity then raise exception 'not_enough_seats'; end if;

  total := a * t.price_aed + c * coalesce(t.child_price_aed, t.price_aed);

  insert into public.bookings (trip_id, contact_name, mobile, email, adults, children, participants, total_aed,
                               allergies, allergy_details, photo_consent, rules_agreed, receipt_path, lang, attribution)
  values (t.id, left(trim(p->>'contact_name'),120), left(trim(p->>'mobile'),40), left(trim(p->>'email'),160),
          a, c, p->'participants', total,
          coalesce((p->>'allergies')::boolean, false), left(p->>'allergy_details', 1000),
          coalesce((p->>'photo_consent')::boolean, false), true, p->>'receipt_path',
          case when p->>'lang' = 'ar' then 'ar' else 'en' end, public.clean_attribution(p->'attribution'))
  returning * into r;

  insert into public.leads (source, name, email, phone, topic, message, lang, page, attribution, value_aed, booking_id)
  values ('booking', r.contact_name, r.email, r.mobile, left(t.title_en || ' · ' || to_char(t.trip_date, 'DD Mon YYYY'), 200),
          (a + c) || ' participant(s), booking ' || r.ref, r.lang, 'book', r.attribution, total, r.id);

  return jsonb_build_object('ref', r.ref, 'total_aed', r.total_aed);
end $$;
grant execute on function public.create_booking(jsonb) to anon, authenticated;

-- ---------- contact form → lead (validated, honeypot, max 5 per email per hour) ----------
create or replace function public.submit_lead(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  nm text := left(trim(coalesce(p->>'name','')), 120);
  em text := left(trim(coalesce(p->>'email','')), 160);
  r  public.leads%rowtype;
begin
  if coalesce(p->>'company','') <> '' then return jsonb_build_object('ok', true); end if;   -- bot filled the hidden field
  if nm = '' then raise exception 'missing_name'; end if;
  if em !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'bad_email'; end if;
  if length(coalesce(p->>'message','')) < 10 then raise exception 'short_message'; end if;
  if pg_column_size(p) > 20000 then raise exception 'too_large'; end if;
  if (select count(*) from public.leads where lower(email) = lower(em) and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.leads where source = 'contact_form' and created_at > now() - interval '10 minutes') >= 60 then
    raise exception 'too_many'; end if;
  insert into public.leads (source, name, email, phone, topic, message, lang, page, attribution)
  values ('contact_form', nm, em, left(trim(coalesce(p->>'phone','')), 40), left(coalesce(p->>'topic',''), 120),
          left(p->>'message', 5000), case when p->>'lang' = 'ar' then 'ar' else 'en' end, left(coalesce(p->>'page',''), 200),
          public.clean_attribution(p->'attribution'))
  returning * into r;
  return jsonb_build_object('ok', true);
end $$;
grant execute on function public.submit_lead(jsonb) to anon, authenticated;

-- ---------- CMS: live content, publish, history ----------
create or replace function public.public_cms()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(key, published) filter (where published is not null and not coalesce(published @> '{"_reset": true}'::jsonb, false)), '{}'::jsonb)
         || jsonb_build_object('_published_at', max(published_at))
  from public.cms_content;
$$;
grant execute on function public.public_cms() to anon, authenticated;

create or replace function public.publish_cms(note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n int; hid bigint;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  update public.cms_content set published = draft, draft = null, published_at = now()
   where draft is not null;
  get diagnostics n = row_count;
  insert into public.cms_history (created_by, note, changed, snapshot)
  select auth.uid(), left(note, 300), n,
         coalesce(jsonb_object_agg(key, published) filter (where published is not null and not coalesce(published @> '{"_reset": true}'::jsonb, false)), '{}'::jsonb)
    from public.cms_content
  returning id into hid;
  return jsonb_build_object('changed', n, 'history_id', hid);
end $$;
revoke all on function public.publish_cms(text) from public, anon;
grant execute on function public.publish_cms(text) to authenticated;

-- Loads an old version as drafts. Nothing changes on the website until you publish again.
create or replace function public.restore_cms(history_id bigint)
returns jsonb language plpgsql security definer set search_path = public as $$
declare snap jsonb; k text;
begin
  if not public.is_admin() then raise exception 'not_admin'; end if;
  select snapshot into snap from public.cms_history where id = history_id;
  if snap is null then raise exception 'not_found'; end if;
  -- sections in the snapshot get their old value; sections added later go back to the defaults
  update public.cms_content set draft = coalesce(snap->key, '{"_reset": true}'::jsonb), updated_at = now(), updated_by = auth.uid();
  for k in select jsonb_object_keys(snap) loop
    insert into public.cms_content (key, draft, updated_by) values (k, snap->k, auth.uid())
    on conflict (key) do nothing;
  end loop;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.restore_cms(bigint) from public, anon;
grant execute on function public.restore_cms(bigint) to authenticated;

-- ---------- storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('receipts', 'receipts', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf']),
  ('media',    'media',    true,  15728640, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do nothing;

drop policy if exists "visitors upload receipts" on storage.objects;
create policy "visitors upload receipts" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'receipts'
              and (storage.foldername(name))[1] in (select id::text from public.trips where published and trip_date >= current_date - 1)
              and array_length(storage.foldername(name), 1) = 1);
drop policy if exists "admins read receipts" on storage.objects;
create policy "admins read receipts" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and public.is_admin());
drop policy if exists "admins delete receipts" on storage.objects;
create policy "admins delete receipts" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and public.is_admin());
drop policy if exists "admins manage media" on storage.objects;
create policy "admins manage media" on storage.objects for all to authenticated
  using (bucket_id = 'media' and public.is_admin()) with check (bucket_id = 'media' and public.is_admin());
