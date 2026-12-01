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
| Shared data | `packages/data` | Browser API client, React hooks, pricing, formatting and geometry shared with the server. |

## Server modules

```mermaid
flowchart TB
  main[main.js] --> app[app.js<br/>routes, role checks, same-origin guard]
  app --> http[http.js<br/>router, JSON, cookies, headers, static]
  app --> auth[auth.js<br/>SMS codes, sessions, admin passwords]
  app --> service[service.js<br/>booking, dispatch, trips, money]
  app --> events[events.js<br/>live update hub]
  app --> files[files.js<br/>uploads, signed links]
  app --> limits[limits.js<br/>rate limits]
  auth --> sms[sms.js<br/>Twilio]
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
| `me` | one user | Their account changed (approved, suspended, invoice enabled) |
| `drivers`, `shippers` | admins | Lists changed |
| `pricing` | everyone | Prices changed |

On a notice the app reloads what it shows through the normal, permission-checked API. Each screen listens only to the notices it needs (a trip list ignores truck movements) and reloads at most once a second, so a burst of notices costs one reload. Every action (accept, arrive, approve...) also reloads its own screen at once.

The server sends a `ping` every 25 seconds. The app opens a new stream when the old one closes with an error, or when it has been silent for 70 seconds (a connection dropped quietly by a proxy or a mobile network), waiting 1, 2, 4... up to 30 seconds between tries. Each new stream triggers a full reload, so nothing missed while disconnected stays missing. Screens also poll slowly as a fallback.

## Location and temperature

- **Truck position** comes from the driver's phone (`navigator.geolocation`), sent every 10 s or every 100 m while the driver is online or on a trip. Browsers only share location while the app is open on screen, so the driver app holds a screen wake lock. The last position is on the driver row; positions during a trip are kept in `trip_track`. A position that implies more than 200 km/h (plus 5 km for GPS noise) is refused. It is measured from the last position and from an anchor up to 10 minutes old, where the 5 km counts once, so a phone cannot reach the drop-off in one jump or many small ones. In the Android driver app the app itself sends positions, also with the screen off, and drops those from apps that fake the location. Arrived, Loaded and Delivered need the truck within 3 km and a position from the last 5 minutes. `last_seen` is the time of the last position only; going online does not change it. When a truck on a trip sends nothing for 10 minutes, the admin Trips list flags it so the team can call the driver.
- **ETA** is the remaining distance along the road route at the route's average speed (OSRM), or along the drive-to-pickup route before loading.
- **Temperature** comes from two sources: the driver types the cooling unit's reading at loading and at delivery (always), and an optional sensor posts readings with its own key. Only sensor readings are shown as live. Readings outside the range text the shipper (at most every 30 minutes per trip).

## Dispatch

Every 3 seconds the server:

1. Moves scheduled trips into search 90 minutes before pickup.
2. Ends searches older than 10 minutes as *expired* and texts the shipper.
3. For each searching trip with no open offer, offers it to the nearest 5 eligible drivers (approved, online with a position in the last 2 minutes, free, truck big enough, within 80 km, has not answered this load, not offered it in the last minute). Each offer lasts 20 seconds.

A load for now gives up after 10 minutes; a load booked for later keeps searching until its pickup time. When a driver drops a load, it is offered again, including to the drivers who saw it first.

The first driver to accept wins: acceptance is a single conditional database update, so two drivers can never both get the trip. All these numbers are settings (see `.env.example`).

## Money

- Fare = road km × rate per km, plus the temperature extra, never below the minimum fare. The driver earns the configured share; the rest is Frostride's.
- Payment is cash to the driver at delivery (the driver must confirm collection) or a company invoice (switched on per shipper by the team).
- Pay weeks run Saturday to Friday, Cairo time. For each week the team sees what the driver earned, the cash they kept, and the net to settle, and marks it settled.

## Repository layout

```
apps/server        API and hosting          apps/shipper   shipper PWA
apps/driver        driver PWA               apps/admin     admin panel
apps/site          brand site               packages/ui    theme, map, components
packages/data      client, shared rules     deploy/        systemd unit, Caddyfile
docs/              these documents          scripts/       dev runner, icons, site map
```
