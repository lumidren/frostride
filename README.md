<p align="center">
  <img src="docs/banner.svg" alt="Frostride: refrigerated trucks, on demand" width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-24-0D47A1?logo=nodedotjs&logoColor=white" alt="Node.js 24" />
  <img src="https://img.shields.io/badge/React-19-1565C0?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/MUI-9-0D47A1?logo=mui&logoColor=white" alt="MUI 9" />
  <img src="https://img.shields.io/badge/SQLite-built%20in-1565C0?logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/Leaflet-OpenStreetMap-42A5F5?logo=leaflet&logoColor=white" alt="Leaflet and OpenStreetMap" />
  <img src="https://img.shields.io/badge/PWA-installable-0D47A1" alt="Installable PWA" />
  <img src="https://img.shields.io/badge/tests-end%20to%20end-42A5F5" alt="End-to-end tests" />
</p>

Frostride books refrigerated trucks on demand in Egypt. A business posts a load, the nearest free reefer truck accepts it, and the business follows the truck and the cargo temperature until delivery.

Everything is real: SMS sign-in, real addresses and road routes, dispatch to online drivers, GPS tracking from the driver's phone, photos and temperature readings at pickup and delivery, cash and invoice payments, weekly driver payouts, and PDF receipts.

## What is in here

| Part | For | Runs as |
| --- | --- | --- |
| [`apps/server`](apps/server) | Everyone | Node.js API with SQLite, live updates, dispatch, and hosting for the apps below |
| [`apps/shipper`](apps/shipper) | Businesses sending cold cargo | Installable mobile web app at `/shipper/` |
| [`apps/driver`](apps/driver) | Truck owners and drivers | Installable mobile web app at `/driver/` |
| [`apps/admin`](apps/admin) | The Frostride team | Desktop web app at `/admin/` |
| [`apps/site`](apps/site) | Visitors | Pre-rendered brand site at `/` |
| [`android`](android) | Shippers and drivers on Android | Two Kotlin apps around the mobile web apps, with driver GPS and ringing requests when the screen is off. APKs at the top of the repository |
| [`packages/ui`](packages/ui), [`packages/data`](packages/data) | All apps | Theme, map and components; API client and shared rules |

## Run it on your computer

Node.js 24 (`.nvmrc`; 22.13 is the oldest that works).

```bash
npm ci
npm run dev
```

That starts the server (port 8787) and the apps: shipper on http://localhost:5301, driver on 5302, admin on 5303, site on 5304. In development the sign-in codes are printed in the server output instead of being texted. Create a team account for the admin panel (it prints a password and a key for an authenticator app; add `--no-mfa` on your own computer to skip the app):

```bash
npm run admin:create -- --email you@example.com --name "Your Name"
```

Tests:

```bash
npm test      # 124 tests: shared rules, live updates, the Android bridge, and end-to-end API tests (sign-in, booking, dispatch, trip steps, money, permissions), one for every review finding
```

## Android apps

[`Frostride-1.0.0.apk`](Frostride-1.0.0.apk) (shippers) and [`Frostride-Driver-1.0.0.apk`](Frostride-Driver-1.0.0.apk) (drivers) install on Android 10 and newer. The driver app keeps sending GPS and rings for new requests with the screen off, which a browser cannot do. The APKs here are **test builds**: they open a development PC on its Wi-Fi over plain http (`npm run phone`) and are signed with a debug key, so never give them to real drivers or shippers. For launch, build them for your https server with the release key, as described in **[android/README.md](android/README.md)**.

## Put it online

One server hosts everything. See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** for the full guide (Linux with Caddy, or Docker), the accounts you need (domain, server, Twilio for SMS), backups and monitoring. In short:

```bash
cp .env.example .env    # fill PUBLIC_URL, APP_SECRET, TWILIO_*, GEOCODER_EMAIL
npm ci && npm run build
npm run admin:create -- --email ops@your-domain --name "Operations"
npm start               # behind HTTPS
```

## Screenshots

**Shipper app:** book with a live price, follow the truck, receipt

<p>
  <img src="docs/screenshots/shipper-book.jpg" alt="Booking a truck with the route and price" width="32%" />
  <img src="docs/screenshots/shipper-live.jpg" alt="Live trip with the truck on the road" width="32%" />
  <img src="docs/screenshots/shipper-receipt.jpg" alt="Delivery receipt" width="32%" />
</p>

**Driver app:** a new load, the loading step, weekly earnings

<p>
  <img src="docs/screenshots/driver-request.jpg" alt="New load with countdown and pay" width="32%" />
  <img src="docs/screenshots/driver-trip.jpg" alt="Loading step with photo and temperature" width="32%" />
  <img src="docs/screenshots/driver-earnings.jpg" alt="Earnings, cash and what is owed" width="32%" />
</p>

**Admin panel:** trips with GPS track, driver review, pricing

<p>
  <img src="docs/screenshots/admin-trips.jpg" alt="Trip detail with GPS track" width="100%" />
</p>
<p>
  <img src="docs/screenshots/admin-drivers.jpg" alt="Reviewing a new driver's documents" width="49%" />
  <img src="docs/screenshots/admin-pricing.jpg" alt="Pricing settings" width="49%" />
</p>

**Brand site**

<p>
  <img src="docs/screenshots/site.jpg" alt="Brand website" width="80%" />
</p>

## Documentation

| Document | What it covers |
| --- | --- |
| [Architecture](docs/ARCHITECTURE.md) | System diagram, server modules, live updates, location and temperature, dispatch, money |
| [Database](docs/DATABASE.md) | Entity diagram and every table |
| [Flows](docs/FLOWS.md) | Trip lifecycle, booking to delivery, sign-in, driver onboarding, dispatch, payouts |
| [API](docs/API.md) | Every endpoint by app, with rules |
| [Security](docs/SECURITY.md) | Controls, review findings and fixes, what remains |
| [Review](docs/REVIEW.md) | Second full review: every finding, how it was proven, the fix, and scores |
| [Pre-launch security review](docs/SECURITY-PRELAUNCH.md) | Third review, before going live: threat model, findings and fixes |
| [Deployment](docs/DEPLOYMENT.md) | Accounts, install, settings, backups, monitoring, limits |
| [Engineering](docs/ENGINEERING.md) | Engineering review before launch: fresh clone test, module map, findings and scores |
| [Releasing](docs/RELEASING.md) | The version number, releasing, Android release builds, going back |
| [Changelog](CHANGELOG.md) | What each release changed |
| [Decisions](docs/decisions/README.md) | Why it is built this way, one short record per decision |
| [Contributing](CONTRIBUTING.md) | Setting up, the rules for changes, adding a route or a migration |

Every diagram is also in [`docs/figures`](docs/figures) as PNG and SVG, for slides and printed documents. After changing a diagram, run `npm run figures` and open http://localhost:5310.
