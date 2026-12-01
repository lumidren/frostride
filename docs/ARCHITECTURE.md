# Architecture

Frostride is one Node.js server and four web apps. The server holds all data and rules; the apps are static files it serves from the same domain, so sessions use same-site cookies and no cross-origin setup is needed.

## System overview

```mermaid
flowchart LR
  subgraph People
    S[Shipper phone<br/>shipper app, PWA]
    D[Driver phone<br/>driver app, PWA]
    A[Frostride team<br/>admin panel]
    R[Cargo receiver<br/>tracking link]
    V[Visitors<br/>brand site]
  end
  SENSOR[Reefer temperature sensor<br/>optional]

  subgraph Host[Server or container]
    P[Caddy / load balancer<br/>HTTPS]
    N[Node.js server<br/>API, live events, static apps]
    DB[(SQLite database<br/>DATA_DIR/frostride.db)]
    F[(Uploaded photos<br/>DATA_DIR/uploads)]
  end

  TW[Twilio<br/>SMS]
  NOM[Nominatim API<br/>address search]
  OSRM[OSRM API<br/>road routes]
  TILES[Map tile server]

  S & D & A & R & V -->|HTTPS| P --> N
  SENSOR -->|POST /api/telemetry| P
  N --> DB
  N --> F
  N -->|sign-in codes, trip texts| TW
  N -->|search, reverse| NOM
  N -->|routes, distance, time| OSRM
  S & D & A & R -.->|map images| TILES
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

On a notice the app reloads what it shows through the normal, permission-checked API. A dropped stream reconnects by itself and triggers a full reload, and screens also poll slowly as a fallback.

## Location and temperature

- **Truck position** comes from the driver's phone (`navigator.geolocation`), sent every 10 s or every 100 m while the driver is online or on a trip. Browsers only share location while the app is open on screen, so the driver app holds a screen wake lock. The last position is on the driver row; positions during a trip are kept in `trip_track`.
- **ETA** is the remaining distance along the road route at the route's average speed (OSRM), or along the drive-to-pickup route before loading.
- **Temperature** comes from two sources: the driver types the cooling unit's reading at loading and at delivery (always), and an optional sensor posts readings with its own key. Only sensor readings are shown as live. Readings outside the range text the shipper (at most every 30 minutes per trip).

## Dispatch

Every 3 seconds the server:

1. Moves scheduled trips into search 90 minutes before pickup.
2. Ends searches older than 10 minutes as *expired* and texts the shipper.
3. For each searching trip with no open offer, offers it to the nearest 5 eligible drivers (approved, online with a position in the last 2 minutes, free, truck big enough, within 80 km, not declined). Each offer lasts 20 seconds.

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
