// Supabase connection. Fill both values to switch bookings, leads and the CMS from preview to live.
// Find them in Supabase → Project Settings → API ("Project URL" and the "anon public" key).
// The anon key is safe to publish. Never put the service_role key here.
// On Replit you can leave these empty and set SUPABASE_URL and SUPABASE_ANON_KEY in Secrets instead.
// Until both are filled, the website shows no booking dates and the admin cannot be signed in to.
window.MBM_CONFIG = {
  supabaseUrl: "",
  supabaseAnonKey: ""
};
