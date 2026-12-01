<p align="center">
  <img src="docs/banner.svg" alt="Frostride: refrigerated trucks, on demand" width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-19-1565C0?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/MUI-9-0D47A1?logo=mui&logoColor=white" alt="MUI 9" />
  <img src="https://img.shields.io/badge/Vite-8-42A5F5?logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/Leaflet-OpenStreetMap-1565C0?logo=leaflet&logoColor=white" alt="Leaflet and OpenStreetMap" />
  <img src="https://img.shields.io/badge/PWA-installable-0D47A1" alt="Installable PWA" />
  <img src="https://img.shields.io/badge/prices-EGP-42A5F5" alt="Prices in EGP" />
</p>

Frostride books refrigerated trucks on demand in Egypt. A business posts a load, a nearby reefer truck accepts it, and the business follows the truck and the cargo temperature live until delivery.

## What is in here

| Part | For | Runs as | Command | Opens on |
| --- | --- | --- | --- | --- |
| [`apps/shipper`](apps/shipper) | Businesses sending cold cargo | Installable mobile web app | `npm run dev:shipper` | http://localhost:5301 |
| [`apps/driver`](apps/driver) | Truck owners and drivers | Installable mobile web app | `npm run dev:driver` | http://localhost:5302 |
| [`apps/admin`](apps/admin) | The Frostride team | Desktop web app | `npm run dev:admin` | http://localhost:5303 |
| [`apps/site`](apps/site) | Everyone | Static website | `npm run dev:site` | http://localhost:5304 |
| [`packages/ui`](packages/ui) | All apps | Theme, glass surfaces, map, shared components | `npm run dev:kit` | http://localhost:5300 |
| [`packages/data`](packages/data) | All apps | Demo data, live simulation, the fake API | `npm test` | |

## Run it

You need Node 20 or newer.

```bash
npm install
npm run dev:shipper     # and dev:driver, dev:admin, dev:site in other terminals
```

**Try the whole loop.** Open the shipper and driver apps side by side. Go online in the driver app, then book a load in the shipper app. The request shows up on the driver's screen with a 20-second countdown. Accept it, tap *Arrived at pickup*, *Loaded* and *Delivered* (each asks for a photo), and watch the shipper's map, status and temperature follow along. The admin panel sees the same trip live.

| App | Demo sign-in |
| --- | --- |
| Shipper | `0100 555 0101` (a company with trip history), or any Egyptian mobile number to sign up a new company. Any 4-digit code. |
| Driver | `0100 555 0201` (an approved driver), or any other number to sign up and wait for approval in the admin panel. Any 4-digit code. |
| Admin | Any email and a password of 6 or more characters. |

On its own, the shipper app is served by simulated trucks nearby, and an online driver gets an occasional demo load, so each app also works alone. Add `?reset` to any app's address to clear all demo activity.

```bash
npm test          # route, fare, seed, simulation and event tests
npm run build     # production builds in apps/*/dist
```

## Screenshots

**Shipper app:** book, follow live, receipt

<p>
  <img src="docs/screenshots/shipper-book.jpg" alt="Booking a truck with the price shown" width="32%" />
  <img src="docs/screenshots/shipper-live.jpg" alt="Live trip with the truck on the road and the cargo temperature" width="32%" />
  <img src="docs/screenshots/shipper-receipt.jpg" alt="Delivery receipt" width="32%" />
</p>

**Driver app:** new load, trip in progress, weekly earnings

<p>
  <img src="docs/screenshots/driver-request.jpg" alt="New load with a 20-second countdown" width="32%" />
  <img src="docs/screenshots/driver-trip.jpg" alt="Trip in progress with one large button" width="32%" />
  <img src="docs/screenshots/driver-earnings.jpg" alt="This week's earnings" width="32%" />
</p>

**Admin panel:** live trips, driver review, pricing

<p>
  <img src="docs/screenshots/admin-trips.jpg" alt="Live trips with the map and trip detail" width="100%" />
</p>
<p>
  <img src="docs/screenshots/admin-drivers.jpg" alt="Reviewing a new driver's documents" width="49%" />
  <img src="docs/screenshots/admin-pricing.jpg" alt="Pricing settings" width="49%" />
</p>

**Brand site and UI kit**

<p>
  <img src="docs/screenshots/site.jpg" alt="Brand website" width="49%" />
  <img src="docs/screenshots/ui-kit.jpg" alt="Shared UI kit" width="49%" />
</p>

## How it fits together

- **One fake API.** Every screen calls `api.*` in [`packages/data/src/api.js`](packages/data/src/api.js) (`api.bookLoad()`, `api.trips()`, `api.acceptRequest()` and so on). Each call returns a promise, so a real backend can replace this one file without touching the screens.
- **Events, not shared state.** Every change is an event (`trip.requested`, `trip.accepted`, `driver.reviewed`…). Tabs share events through `BroadcastChannel`; in development a small relay ([`vite-relay.js`](packages/data/vite-relay.js)) carries them between apps on different ports, since those count as separate sites.
- **Real roads.** Routes join 25 highway links between 21 places across Cairo, Alexandria, the Delta, the Canal and Upper Egypt, fetched once from OpenStreetMap routing ([`fetch-roads.mjs`](packages/data/scripts/fetch-roads.mjs)).
- **Live part.** Truck position, step and temperature are a pure function of the trip and the clock, so every tab agrees. Demo time is compressed: a 200 km drive plays out in about a minute and a half.
- **Pricing.** Distance × rate per km, plus the temperature extra, never below the minimum fare. Defaults: EGP 22/km, Frozen +35%, Chilled +20%, Cool +10%, minimum EGP 1,500. Drivers get 85% of the fare.
- **Look.** One MUI theme in white and blues ([`tokens.js`](packages/ui/src/tokens.js)). Glass only where something floats over the map. All text meets WCAG AA contrast, including on glass; the muted grey is a touch darker than the brief (`#536377`) to make that hold.

## Before going live

- Replace `packages/data/src/api.js` (and the event store behind it) with the real backend. Sign-in is a stub: any code, any admin password.
- Use a tile provider with a commercial plan. The public OpenStreetMap tiles are fine for demos but not for production traffic.
- Put the real email and phone in [`apps/site/src/config.js`](apps/site/src/config.js), and set `VITE_SHIPPER_URL` and `VITE_DRIVER_URL` if the apps do not live at `/shipper/` and `/driver/` on the site's domain.
- Every app builds to plain static files with relative paths and hash routing, so `apps/*/dist` can go on any static host as is.

## Could add later

Address search with a map pin instead of the place list · route options and tolls · sharing a live trip link with the receiver · PDF receipts and invoices · card and wallet payments · driver payouts · in-app chat · push notifications · temperature alerts by SMS · Arabic interface.
