# API reference

All endpoints are under `/api`, take and return JSON, and are served from the same domain as the apps. Errors look like `{ "error": { "code": "too_far", "message": "…", "fields": { … } } }` with a matching HTTP status (400 input, 401 signed out, 403 not allowed, 404 not found or not yours, 409/410 state, 413 too large, 415 not JSON, 429 rate limited with `Retry-After`, 502/503 outside service down).

**Sessions** are HttpOnly cookies scoped to each app's path (`/api/shipper`, `/api/driver`, `/api/admin`), `SameSite=Strict`, `Secure` over HTTPS. **Writes** are refused when the browser says the request is cross-site (`Origin` / `Sec-Fetch-Site`), and JSON bodies must be sent as `application/json`.

## Public

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | none | `{ ok, version }` for monitoring |
| GET | `/public/track/:token` | link token | Live trip for the cargo receiver: status, route, truck position, ETA, temperature, driver first name and plate. No phones or prices. Expires 24 h after the trip ends. |
| GET | `/files/:id?exp&sig` | HMAC-signed link (2 h) | A photo or document image |
| POST | `/telemetry` | `Authorization: Bearer frs_…` sensor key | `{ temperature, at? }` from a truck sensor. Attached to the truck's live trip. |

## Shipper app (`/api/shipper`)

| Method | Path | Body / query | Returns |
| --- | --- | --- | --- |
| POST | `/code` | `{ phone }` | Texts a 6-digit code |
| POST | `/verify` | `{ phone, code }` | `{ me }` and a session, or `{ isNew, signupToken }` |
| POST | `/signup` | `{ signupToken, name, address? }` | `{ me }` and a session |
| POST | `/signout` |  | Ends the session |
| GET | `/me` |  | Company, phone, usual pickup, invoice allowed |
| POST | `/me/address` | `{ address: place }` | Saves the usual pickup |
| GET | `/events` |  | Live update stream |
| GET | `/places/search` | `?q=` | Up to 6 addresses in Egypt |
| GET | `/places/reverse` | `?lat=&lng=` | Address at a map pin |
| GET | `/places/suggestions` |  | Recent and popular places |
| GET | `/pricing` |  | Current rates |
| POST | `/quote` | `{ pickup, dropoff, temp }` | Distance, time, route, price |
| POST | `/trips` | `{ pickup, dropoff, cargo, pallets, temp, pickupAt?, paymentMethod, notes? }` | The new trip |
| GET | `/trips` |  | This company's trips |
| GET | `/trips/:id` |  | One trip with live position, ETA, readings, photos, tracking link |
| POST | `/trips/:id/cancel` |  | Allowed until the cargo is loaded |

A *place* is `{ name, detail, lat, lng }`; points outside Egypt are refused.

## Driver app (`/api/driver`)

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| POST | `/code`, `/verify`, `/signout` |  | As for shippers |
| POST | `/signup` | `{ signupToken, name, plate, capacity, documents: { license, truck } }` | Images as `data:image/jpeg;base64,…` (max 3 MB each). Account starts *pending*. |
| GET | `/me` |  | Profile, review status and note, document links |
| GET | `/events` |  | Live update stream |
| POST | `/online` | `{ online }` | Approved drivers only |
| POST | `/location` | `{ lat, lng, heading?, speed?, accuracy? }` | Up to 60 per minute |
| GET | `/offer` |  | The load currently offered to this driver, with `offeredAt` and `expiresAt` |
| POST | `/trips/:id/accept` |  | Only with an open offer; first accept wins |
| POST | `/trips/:id/decline` |  |  |
| GET | `/trip` |  | The driver's trip in progress |
| GET | `/trips/:id` |  | The driver's own trip, or a load while its offer is open (then without phone numbers or photos) |
| POST | `/trips/:id/arrived` |  | Within 3 km of the pickup |
| POST | `/trips/:id/loaded` | `{ photo, temperature }` |  |
| POST | `/trips/:id/delivered` | `{ photo, temperature, cashCollected }` | Within 3 km of the drop-off; cash trips need `cashCollected: true` |
| POST | `/trips/:id/abandon` |  | Before loading only; the load goes back to other drivers |
| GET | `/earnings` |  | This pay week: total, cash kept, net, trips |

## Admin panel (`/api/admin`)

| Method | Path | Body | Purpose |
| --- | --- | --- | --- |
| POST | `/signin` | `{ email, password, code }` | `code` is the authenticator app code; `mfa_required` asks for it. 10 tries per 15 min per address, 5 per email and address, 30 per email per hour |
| POST | `/signout` |  |  |
| GET | `/me`, `/events` |  |  |
| GET | `/trips` |  | Latest 1,000 trips |
| GET | `/trips/:id` |  | One trip with its GPS track |
| POST | `/trips/:id/cancel` |  | Any open trip |
| GET | `/drivers` |  | All drivers with status, online, trips |
| GET | `/drivers/:id` |  | Profile, documents, last 4 pay weeks |
| POST | `/drivers/:id/review` | `{ decision: approve \| reject \| suspend \| reinstate, note? }` | Suspend and reject also sign the driver out |
| POST | `/drivers/:id/sensor-key` |  | Returns a new key once; replaces the old one |
| POST | `/drivers/:id/payouts` | `{ weekStart }` | Marks a finished week settled |
| GET | `/shippers` |  | Companies with trips, spend, unpaid invoices |
| POST | `/shippers/:id/invoice` | `{ enabled }` | Allow or stop invoice payment |
| POST | `/shippers/:id/invoices-paid` |  | Marks all delivered invoice trips paid |
| POST | `/shippers/:id/block` | `{ blocked }` | Blocks or unblocks a company: signs them out, cancels loads still waiting for a truck |
| GET | `/pricing` |  |  |
| POST | `/pricing` | `{ pricing: { ratePerKm, minimumFare, driverShare, extras: { frozen, chilled, cool } } }` | Validated; audited |

## Live events

`GET /api/<role>/events` is a `text/event-stream`. Messages are `data: {"type": "...", "id": "..."}` notices; see [ARCHITECTURE.md](ARCHITECTURE.md#live-updates). A comment ping is sent every 25 seconds.
