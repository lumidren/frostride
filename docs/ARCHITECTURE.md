# Architecture

Frostride is one Node.js server and four web apps. The server holds all data and rules; the apps are static files it serves from the same domain, so sessions use same-site cookies and no cross-origin setup is needed.

## System overview

```mermaid
flowchart LR
  C["People and devices<br/>shipper app, driver app with GPS,<br/>admin panel, tracking link,<br/>brand site, truck sensor"]
  P["HTTPS proxy<br/>Caddy or load balancer"]
  N["Frostride server<br/>Node.js: API, live events,<br/>dispatch, the four apps"]
  DB[("SQLite database<br/>DATA_DIR")]
  F[("Uploaded photos<br/>DATA_DIR/uploads")]
  TW["Twilio<br/>SMS"]
  NOM["Nominatim<br/>address search"]
  OSRM["OSRM<br/>road routes"]
  TILES["Map tile server"]

  C -->|HTTPS| P --> N
  N --> DB
  N --> F
  N -->|codes, trip texts| TW
  N -->|search| NOM
  N -->|routes, times| OSRM
  C -.->|map images| TILES
```

| Part | Path | What it does |
| --- | --- | --- |
| Server | `apps/server` | REST API, sign-in, sessions, dispatch loop, live events (SSE), file storage, static hosting. No third-party runtime packages. |
| Shipper app | `apps/shipper` | Book a truck, follow it live, receipts, tracking links. Installable PWA. |
| Driver app | `apps/driver` | Sign up with documents, go online, take loads, trip steps with photos and readings, earnings. Installable PWA. |
| Admin panel | `apps/admin` | Trips with live map, driver review, payouts, shippers and invoices, pricing. |
| Brand site | `apps/site` | Public one-page site, pre-rendered to HTML at build time. |
| Shared UI | `packages/ui` | MUI theme, glass surfaces, map layers, shared components. |
| Shared data | `packages/data` | Browser API client, React hooks, and rules shared with the server: pricing, formatting (in Cairo time), geometry, popular places (`places.js`), trip statuses (`status.js`) and the bridge to the Android apps (`shell.js`). |

## Server modules

```mermaid
flowchart TB
  main[main.js] --> config[config.js<br/>settings, production checks]
  main --> app[app.js<br/>routes, role checks, same-origin guard]
  app --> http[http.js<br/>router, JSON, cookies, headers, static]
  app --> auth[auth.js<br/>SMS codes, sessions, admin passwords,<br/>authenticator codes]
  app --> service[service.js<br/>booking, dispatch, trips, money]
  app --> events[events.js<br/>live update hub]
  app --> files[files.js<br/>uploads, signed links]
  app --> limits[limits.js<br/>rate limits]
  auth --> sms[sms.js<br/>Twilio, console for development]
  service --> geo[geo.js<br/>Nominatim, OSRM, cache]
  service --> db[db.js<br/>SQLite, migrations]
  auth --> db
  files --> db
  geo --> db
  service --> events
  service --> sms
```

## Live updates

Each signed-in app keeps one server-sent events stream open (`GET /api/<role>/events`). The server pushes small notices only, never data:

| Event | Sent to | Meaning |
| --- | --- | --- |
| `trip` | the trip's shipper and driver, all admins | Status or details changed |
| `location` | same | The truck moved (at most every 4 s per trip) |
| `offer` | one driver | A load is waiting for this driver |
| `me` | one user | Their account changed (approved, suspended, invoice enabled, week settled) |
| `drivers`, `shippers` | admins | Lists changed |
| `pricing` | everyone | Prices changed |

Only `trip`, `location` and `offer` carry an id (the trip's); the others carry only their type. On a notice the app reloads what it shows through the normal, permission-checked API. Each screen listens only to the notices it needs (a trip list ignores truck movements) and reloads at most once a second, so a burst of notices costs one reload. Every action (accept, arrive, approve...) also reloads its own screen at once.

The server sends a `ping` every 25 seconds. The app opens a new stream when the old one closes with an error, or when it has been silent for 70 seconds (a connection dropped quietly by a proxy or a mobile network), waiting 1, 2, 4... up to 30 seconds between tries. Each new stream triggers a full reload, so nothing missed while disconnected stays missing. Screens also poll slowly as a fallback.

## Location and temperature

- **Truck position** comes from the driver's phone (`navigator.geolocation`), sent every 10 s or every 100 m while the driver is online or on a trip. Browsers only share location while the app is open on screen, so the driver app holds a screen wake lock. The last position is on the driver row; positions during a trip are kept in `trip_track`. A position that implies more than 200 km/h (plus 5 km for GPS noise) is refused. It is measured from the last position and from an anchor up to 10 minutes old, where the 5 km counts once, so a phone cannot reach the drop-off in one jump or many small ones. In the Android driver app the app itself sends positions, also with the screen off, and drops those from apps that fake the location. Arrived, Loaded and Delivered need the truck within 3 km and a position from the last 5 minutes. `last_seen` is the time of the last position only; going online does not change it. When a truck on a trip sends nothing for 10 minutes, the admin Trips list flags it so the team can call the driver.
- **ETA** is the remaining distance along the road route at the route's average speed (OSRM), or along the drive-to-pickup route before loading.
- **Temperature** comes from two sources: the driver types the cooling unit's reading at loading and at delivery (always), and an optional sensor posts readings with its own key. Only sensor readings are shown as live, and only readings since the current driver accepted count. Readings outside the range text the shipper (at most every 30 minutes per trip). Alerts start when the cargo is loaded: sensor readings before that are stored but send no alert, since an empty truck may still be cooling down. When a driver drops a trip, the alert timer is cleared for the next truck.

## Dispatch

Every 3 seconds the server:

1. Moves scheduled trips into search 90 minutes before pickup.
2. Ends searches older than 10 minutes as *expired* and texts the shipper.
3. For each searching trip with no open offer, offers it to the nearest 5 eligible drivers. Eligible means: approved, online with a position in the last 2 minutes, not on a trip, no other open offer, truck big enough, within 80 km, has not answered this load, not offered it in the last minute, not the shipper's own phone number, and fewer than 3 dropped trips in the last 24 hours. Each offer lasts 20 seconds.

A load for now gives up after 10 minutes; a load booked for later keeps searching until its pickup time. When a driver drops a load, it is offered again, including to the drivers who saw it first.

The first driver to accept wins: acceptance is a single conditional database update, so two drivers can never both get the trip.

These numbers are settings (see `.env.example` and `apps/server/src/config.js`): the 90 minutes (`SCHEDULE_LEAD_MIN`), the 10-minute search (`REQUEST_TIMEOUT_MIN`), the 5 drivers (`OFFER_BATCH`), the 80 km (`DISPATCH_RADIUS_KM`), the 20-second offer (`OFFER_SECONDS`), the 3 km for trip steps (`GEOFENCE_KM`) and 5 open trips per shipper (`MAX_OPEN_TRIPS`). Fixed in the code: the 3-second loop, the 2-minute position window, the 1-minute gap before offering a load again, the 3 seconds of grace to accept, and 3 drops a day.

## Money

- Fare = road km × rate per km, plus the temperature extra (a percentage of that distance fare), never below the minimum fare. The fare is rounded to 10 EGP once, from the exact amount, not line by line. The base line is the distance fare rounded to 10, and the extra line is the fare minus the base, so the two lines add up. The driver earns the configured share, rounded to 10; the rest is Frostride's.
- Minimum fare, driver share and temperature extras are whole numbers; the rate per km may have decimals. Prices are fixed on the trip at booking.
- Payment is cash to the driver at delivery (the driver must confirm collection) or a company invoice (switched on per shipper by the team).
- Pay weeks run from Saturday 00:00 to the next Saturday 00:00, Cairo time, and stay correct across daylight-saving changes. For each week the team sees what the driver earned, the cash they kept, and the net to settle, and marks it settled.
- All times and days in the apps are shown in Cairo time (Africa/Cairo), whatever the device's time zone, so trips, receipts and pay weeks read the same everywhere.

## Website

The brand site is one page made with the same React components as the apps. It is turned into plain HTML and CSS when it is built and ships with no JavaScript, so it shows at once on a slow phone and search engines read it as text. The same server hosts it at `/`, next to the apps.

```mermaid
flowchart LR
  A[apps/site/src/App.jsx<br/>React and MUI] -->|npm run build:<br/>rendered to HTML| H[dist/index.html<br/>whole page and its CSS]
  H -->|served at / by the Node server,<br/>behind Caddy with HTTPS and gzip| V[Visitor's browser]
  V -->|Book a truck| SA["the shipper app at /shipper/"]
  V -->|Drive with us| DA["the driver app at /driver/,<br/>or the Android app"]
```

## Repository layout

```
apps/server        API and hosting          apps/shipper   shipper PWA
apps/driver        driver PWA               apps/admin     admin panel
apps/site          brand site               packages/ui    theme, map, components
packages/data      client, shared rules     deploy/        systemd unit, Caddyfile
docs/              these documents          scripts/       dev runner, icons, site map
```
