# API reference

All endpoints are under `/api`, take and return JSON, and are served from the same domain as the apps. Errors look like `{ "error": { "code": "too_far", "message": "…", "fields": { … } } }` with a matching HTTP status (400 input or a step that is not allowed now, 401 signed out or wrong sign-in, 403 not allowed, 404 not found or not yours, 409 `price_changed` or `already_paid`, 410 expired tracking link, 413 too large, 415 not JSON, 429 rate limited with `Retry-After` or `call_us` (a daily limit only the team can lift), 502/503 outside service down or busy).

**Limits** (per address unless said): sign-in codes 10 an hour, and per phone 1 per 45 s, 6 an hour and 10 a day; code checks 30 per 15 min; sign-ups 10 an hour; tracking 120 a minute; sensor readings 240 a minute. Per shipper: address searches 20 a minute, map pins 30 a minute, quotes 20 a minute, at most 2 lookups at once, bookings 20 an hour and 5 open trips. Per driver: 60 positions a minute. New numbers share a platform-wide hourly and daily text limit (`SMS_CODES_PER_HOUR`, `SMS_CODES_PER_DAY`); numbers that already have an account do not.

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
| POST | `/code` | `{ phone }` | Texts a 6-digit code. 10 per number a day. When the platform limit for new numbers is reached, a new number gets the same answer but no text, so the answer never tells who has an account. |
| POST | `/verify` | `{ phone, code }` | `{ me }` and a session, or `{ isNew, signupToken }`. 5 tries per code, 10 wrong codes per number a day. Sessions: 60 days from last use, 90 days at most. |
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
| POST | `/trips` | `{ pickup, dropoff, cargo, pallets, temp, pickupAt?, paymentMethod, notes?, expectedTotal }` | The new trip. `expectedTotal` is the price the app showed; if the price is now different the answer is 409 `price_changed` with the new price. |
| GET | `/trips` |  | This company's trips |
| GET | `/trips/:id` |  | One trip with live position, ETA, readings, photos, tracking link |
| POST | `/trips/:id/cancel` |  | Allowed until the cargo is loaded. After a driver took the load: 3 a day, then 429 `call_us`. Once a trip is over, the driver's phone is no longer shown. |

A *place* is `{ name, detail, lat, lng }`; points outside Egypt are refused.

## Driver app (`/api/driver`)

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| POST | `/code`, `/verify`, `/signout` |  | As for shippers |
| POST | `/signup` | `{ name, plate, capacity, documents: { license, truck } }` and header `X-Signup-Token` | The token is checked before the photos are read. Name in letters only. Images as `data:image/jpeg;base64,…` (max 3 MB each, metadata removed). Account starts *pending*. |
| GET | `/me` |  | Profile, review status and note, document links |
| GET | `/events` |  | Live update stream |
| POST | `/online` | `{ online }` | Approved drivers only. Going online is not a position: loads are offered after the first `/location`. After 3 dropped trips in a day: 429 `call_us`, and no offers. |
| POST | `/location` | `{ lat, lng, heading?, speed?, accuracy? }` | Up to 60 per minute. A jump faster than 200 km/h from the last position answers 400 `bad_jump`. |
| GET | `/offer` |  | The load currently offered to this driver, with `offeredAt` and `expiresAt` |
| POST | `/trips/:id/accept` |  | Only with an open offer (3 seconds of grace after it runs out); first accept wins, others get `taken`. Never offered a load booked from the driver's own number. |
| POST | `/trips/:id/decline` |  |  |
| GET | `/trip` |  | The driver's trip in progress |
| GET | `/trips/:id` |  | The driver's own trip, or a load while its offer is open (then without phone numbers or photos) |
| POST | `/trips/:id/arrived` |  | Within 3 km of the pickup |
| POST | `/trips/:id/loaded` | `{ photo, temperature }` | Within 3 km of the pickup. Photo routes check the trip, its driver and its step before reading the body, one upload per driver at a time. |
| POST | `/trips/:id/delivered` | `{ photo, temperature, cashCollected }` | Within 3 km of the drop-off; cash trips need `cashCollected: true` |
| POST | `/trips/:id/abandon` |  | Before loading only; the load is offered again, also to drivers who saw it first |
| GET | `/earnings` |  | This pay week: total, cash kept, net, trips |

## Admin panel (`/api/admin`)

| Method | Path | Body | Purpose |
| --- | --- | --- | --- |
| POST | `/signin` | `{ email, password, code }` | `code` is the authenticator app code; `mfa_required` asks for it. 10 tries per 15 min per address, 5 per email and address, 30 per email per hour |
| POST | `/signout` |  |  |
| GET | `/me`, `/events` |  |  |
| GET | `/trips` |  | Latest 1,000 trips. A live trip whose truck sent no position for 10 minutes has `silentSince` (time of its last position). |
| GET | `/trips/:id` |  | One trip with its GPS track |
| POST | `/trips/:id/cancel` |  | Any open trip |
| GET | `/drivers` |  | All drivers with status, online, trips |
| GET | `/drivers/:id` |  | Profile, documents, last 4 pay weeks |
| POST | `/drivers/:id/review` | `{ decision: approve \| reject \| suspend \| reinstate, note? }` | Suspend and reject also sign the driver out |
| POST | `/drivers/:id/sensor-key` |  | Returns a new key once; replaces the old one |
| POST | `/drivers/:id/payouts` | `{ weekStart }` | Marks a finished week settled; 409 `already_paid` if it was |
| GET | `/shippers` |  | Companies with trips, spend, unpaid invoices |
| POST | `/shippers/:id/invoice` | `{ enabled }` | Allow or stop invoice payment |
| POST | `/shippers/:id/invoices-paid` |  | Marks all delivered invoice trips paid |
| POST | `/shippers/:id/block` | `{ blocked }` | Blocks or unblocks a company: signs them out, cancels loads still waiting for a truck |
| GET | `/pricing` |  |  |
| POST | `/pricing` | `{ pricing: { ratePerKm, minimumFare, driverShare, extras: { frozen, chilled, cool } } }` | Validated; audited |

## Live events

`GET /api/<role>/events` is a `text/event-stream`. Messages are `data: {"type": "...", "id": "..."}` notices; see [ARCHITECTURE.md](ARCHITECTURE.md#live-updates). An `event: ping` is sent every 25 seconds so the app can tell a quietly dropped connection. The stream closes when its session ends.
