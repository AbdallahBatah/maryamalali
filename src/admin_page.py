"""admin.html: bookings, leads and the website CMS (English interface)."""
from render import FONTS, SUPA

NAV = [
    ('Business', [('overview', 'Overview', ''), ('leads', 'Leads', 'leadsBadge'), ('bookings', 'Bookings', 'pendingBadge'), ('calendar', 'Calendar &amp; trips', '')]),
    ('Website', [('text', 'Pages &amp; text', ''), ('layout', 'Menu &amp; layout', ''), ('media', 'Images', ''), ('gallery', 'Gallery', ''),
                 ('projects', 'Projects', ''), ('faq', 'FAQ', ''), ('business', 'Contact &amp; payment', '')]),
    ('Search &amp; AI', [('seo', 'SEO', ''), ('geo', 'GEO &amp; llms.txt', ''), ('sitemap', 'Sitemap &amp; robots', ''), ('tracking', 'Tracking', '')]),
    ('Publishing', [('publish', 'Publish &amp; history', 'pubBadge')]),
]
OPS = {'overview', 'leads', 'bookings', 'calendar'}


def nav():
    out = []
    for sep, items in NAV:
        out.append(f'<span class="sep">{sep}</span>')
        for v, label, badge in items:
            cms = '' if v in OPS else ' data-cms'
            b = f' <span class="badge" id="{badge}"></span>' if badge else ''
            out.append(f'<a href="#{v}"{cms}>{label}{b}</a>')
    return '\n      '.join(out)


def fmt_buttons(id_, label):
    return (f'<div class="xbtn" id="{id_}" role="group" aria-label="{label}"><span>{label}</span>'
            f'<button type="button" class="btn" data-fmt="xlsx">Excel</button><button type="button" class="btn" data-fmt="csv">CSV</button></div>')


def admin_html(gsc=''):
    verify = f'<meta name="google-site-verification" content="{gsc}">\n' if gsc else ''
    return f"""<!doctype html>
<html lang="en" dir="ltr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Admin · macro by maryam</title>
{verify}<meta name="robots" content="noindex, nofollow">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="icon" type="image/png" href="favicon.png">
<link rel="stylesheet" href="{FONTS}">
<link rel="stylesheet" href="assets/site.css">
<link rel="stylesheet" href="assets/admin.css">
</head>
<body class="admin">
<div class="a-login" id="login">
  <div class="card">
    <span class="mark" aria-hidden="true"></span>
    <div><p class="eyebrow">macro by maryam</p><h1>Admin</h1></div>
    <div id="loginLive">
      <form id="loginForm" class="aform" novalidate>
        <div class="field"><label for="l-email">Email</label><input id="l-email" name="email" type="email" autocomplete="username" required></div>
        <div class="field"><label for="l-pass">Password</label><input id="l-pass" name="password" type="password" autocomplete="current-password" required></div>
        <p class="err" id="lErr" hidden role="alert"></p>
        <button class="btn solid" type="submit">Sign in</button>
      </form>
    </div>
    <div id="loginDemo" hidden style="display:grid;gap:1rem">
      <p class="muted">The database is not connected yet, so the admin opens in preview mode with example trips, bookings and leads. Changes stay in this browser.</p>
      <button class="btn solid" type="button" id="enterDemo">Open the admin preview</button>
    </div>
    <a class="tlink" href="index.html" style="justify-self:start">Back to the website</a>
  </div>
</div>

<div id="app" hidden>
  <header class="a-top"><div class="wrap a-top-in">
    <a class="brand" href="#overview"><span class="mark" aria-hidden="true"></span><span class="word">macro by maryam · admin</span></a>
    <span class="pill" id="modeBadge"></span>
    <button type="button" class="pub-top" id="pubTop">All changes published</button>
    <a class="vs" href="index.html" target="_blank" rel="noopener">View website</a>
    <button class="lang" type="button" id="signOut">Sign out</button>
  </div></header>
  <div class="demo-bar" id="demoBar" hidden><span>Preview mode: everything works, but changes are saved in this browser only. Connect Supabase to take real bookings and publish content.</span><button type="button" id="resetDemo">Reset preview data</button></div>
  <div class="a-shell">
    <nav class="a-nav" aria-label="Admin sections">
      {nav()}
    </nav>
    <main class="a-main">
      <section class="a-sec" data-view="overview">
        <div class="a-head"><div><h1>Overview</h1><p>New enquiries, bookings waiting for payment checks, how full the next trips are, and unpublished website changes.</p></div></div>
        <div class="tiles" id="ovTiles"></div>
        <div class="two-col">
          <div><h2>Next trips</h2><div id="ovTrips"></div></div>
          <div><h2>Where leads came from · 30 days</h2><div id="ovChannels" class="hbars"></div></div>
        </div>
        <div><div class="a-head"><h2>Latest leads</h2><a class="tlink small" href="#leads">All leads</a></div><div class="tbl-wrap" id="ovLeads"></div></div>
      </section>

      <section class="a-sec" data-view="leads" hidden>
        <div class="a-head"><div><h1>Leads</h1><p>Every enquiry from the contact form and every booking, with the campaign or website that brought it. Open a lead to reply, change its status or add notes.</p></div>
          <div class="a-actions"><button class="btn solid" type="button" id="ldNew">Add lead</button>{fmt_buttons('ldExport','Export')}</div></div>
        <div class="toolbar">
          <div class="seg" id="ldStatus" role="group" aria-label="Status"><button type="button" data-s="all">All</button><button type="button" data-s="new">New</button><button type="button" data-s="contacted">Contacted</button><button type="button" data-s="qualified">Qualified</button><button type="button" data-s="won">Won</button><button type="button" data-s="lost">Lost</button></div>
          <select id="ldSource" aria-label="Source"><option value="all">All sources</option><option value="contact_form">Contact form</option><option value="booking">Bookings</option><option value="manual">Added manually</option></select>
          <select id="ldRange" aria-label="Date range"><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last 12 months</option><option value="all">All time</option></select>
          <input type="search" id="ldSearch" placeholder="Search name, email, phone, campaign" aria-label="Search leads">
        </div>
        <p class="summary" id="ldSummary"></p>
        <div class="tbl-wrap" id="ldTable"></div>
      </section>

      <section class="a-sec" data-view="calendar" hidden>
        <div class="a-head"><div><h1>Calendar &amp; trips</h1><p>Add, edit, hide or duplicate trips. Visible trips appear on the booking calendar straight away.</p></div><button class="btn solid" type="button" id="acNew">New trip</button></div>
        <div class="ac-head"><h2 id="acTitle"></h2><div class="cal-nav"><button type="button" id="acPrev" aria-label="Previous month"><span>←</span></button><button type="button" id="acNext" aria-label="Next month"><span>→</span></button></div></div>
        <div class="ac-grid" id="acGrid"></div>
        <h2>Trips this month</h2>
        <div class="tbl-wrap" id="acList"></div>
      </section>

      <section class="a-sec" data-view="bookings" hidden>
        <div class="a-head"><div><h1>Bookings</h1><p>Open a booking to check the receipt, confirm payment, or cancel. Cancelled bookings free their seats.</p></div>
          <div class="a-actions">{fmt_buttons('bkExport','Bookings')}{fmt_buttons('bkRosterExport','Participant list')}</div></div>
        <div class="toolbar">
          <select id="bkTrip" aria-label="Trip"></select>
          <div class="seg" id="bkStatus" role="group" aria-label="Status"><button type="button" data-s="all">All</button><button type="button" data-s="pending">Pending</button><button type="button" data-s="confirmed">Confirmed</button><button type="button" data-s="cancelled">Cancelled</button></div>
          <input type="search" id="bkSearch" placeholder="Search name, mobile or ref" aria-label="Search bookings">
        </div>
        <p class="roster" id="bkRoster" hidden></p>
        <div class="tbl-wrap" id="bkTable"></div>
      </section>

      <section class="a-sec" data-view="cms" hidden><div id="cmsView"></div></section>
    </main>
  </div>
</div>
<div class="drawer" id="drawer" hidden><div class="drawer-in" role="dialog" aria-modal="true" aria-label="Editor"><button id="drawerClose" type="button">Close ✕</button><div id="drawerBody"></div></div></div>
<p class="toast" id="toast" hidden role="status"></p>
<script src="assets/config.js"></script>
<script src="{SUPA}"></script>
<script src="assets/data.js"></script>
<script src="assets/admin.js"></script>
<script src="assets/cms.js"></script>
</body>
</html>
"""
