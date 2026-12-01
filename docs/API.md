# API reference

All endpoints are under `/api`, take and return JSON, and are served from the same domain as the apps. Errors look like `{ "error": { "code": "too_far", "message": "…", "fields": { … } } }` with a matching HTTP status (400 input or a step that is not allowed now, 401 signed out or wrong sign-in, 403 not allowed, or `link_expired` for a photo link that ran out or was changed, 404 not found or not yours, 405 `method` (wrong method for this path), 409 `price_changed`, `amount_changed` or `already_paid`, 410 `link_expired` for a tracking link a day after the trip ended, 413 too large, 415 not JSON, 429 rate limited with `Retry-After` or `call_us` (a daily limit only the team can lift), 500 `server_error` (an unexpected fault), 502/503 outside service down or busy).

**Request reference.** Every response has an `X-Request-Id` header, a short random reference. Answers of 500 and above also carry it as `error.ref`. For an unexpected fault (500 `server_error`) the message asks the user to give that Ref to Frostride; the server log line for every 5xx answer starts with `[ref]`, so support can find it.

**Limits** (per address unless said): sign-in codes 10 an hour, and per phone 1 per 45 s, 6 an hour and 10 a day; code checks 30 per 15 min; sign-ups 10 an hour; tracking 120 a minute; sensor readings 240 a minute. Per shipper: address searches 20 a minute, map pins 30 a minute, quotes 20 a minute, at most 2 lookups at once, bookings 20 an hour and 5 open trips. Per driver: 60 positions a minute. New numbers share a platform-wide hourly and daily text limit (`SMS_CODES_PER_HOUR`, `SMS_CODES_PER_DAY`); numbers that already have an account do not. For the whole server: at most 6 trip photos and 2 driver sign-ups are read at once, then 503 `busy`, and one at a time per driver or sign-up number, then 429. At most 50 team password checks wait in line, then 503 `busy`. Each user has at most 5 live streams per app; a new one closes the oldest.

**Sessions** are HttpOnly cookies scoped to each app's path (`/api/shipper`, `/api/driver`, `/api/admin`), `SameSite=Strict`, `Secure` over HTTPS. Phone app sessions last 60 days from last use and 90 days at most. Team sessions last 12 hours from sign-in and do not slide. **Writes** are refused when the browser says the request is cross-site (`Origin` / `Sec-Fetch-Site`), except `POST /telemetry`, which comes from devices with their own key. JSON bodies must be sent as `application/json`.

## Public

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | none | `{ ok, version }` for monitoring |
| GET | `/public/track/:token` | link token | Live trip for the cargo receiver: status, route, truck position, ETA, temperature, driver first name and plate. No phones or prices. Expires 24 h after the trip ends (410 `link_expired`). |
| GET | `/files/:id?exp&sig` | HMAC-signed link (2 h) | A photo or document image. 403 `link_expired` after 2 h or with a wrong signature. |
| POST | `/telemetry` | `Authorization: Bearer frs_…` sensor key | `{ temperature, at? }` from a truck sensor. Attached to the truck's live trip. Answers `{ stored: true, trip }` (the trip ref) or `{ stored: false, reason }` (no live trip, or not newer than the last reading). Readings before loading are stored but send no alert. |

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
| POST | `/quote` | `{ pickup, dropoff, temp? }` | Distance, time, route, price. `temp` defaults to `chilled`. |
| POST | `/trips` | `{ pickup, dropoff, cargo, pallets, temp, pickupAt?, paymentMethod, notes?, expectedTotal?, requestId? }` | The new trip. `expectedTotal` is the price the app showed; if the price is now different the answer is 409 `price_changed`, and its message says the new price. Left out, the price is not checked. `requestId` is 16 to 64 of `A-Z a-z 0-9 _ -` (else 400 `bad_request_id`): the same id from the same shipper answers with the trip already made, so a booking sent again after a lost answer does not book a second truck. The shipper app sends one per booking form and makes a new one when the form changes. |
| GET | `/trips` |  | This company's latest 300 trips |
| GET | `/trips/:id` |  | One trip with live position, ETA, readings, photos, tracking link |
| POST | `/trips/:id/cancel` |  | Allowed until the cargo is loaded. After a driver took the load: 3 a day, then 429 `call_us`. Once a trip is over, the driver's phone is no longer shown. |

A *place* is `{ name, detail, lat, lng }`; points outside Egypt are refused.

## Driver app (`/api/driver`)

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| POST | `/code`, `/verify`, `/signout` |  | As for shippers |
| POST | `/signup` | `{ name, plate, capacity, documents: { license, truck } }` and header `X-Signup-Token` | `{ me }` and a session. The token is checked before the photos are read. Full name of at least two words, letters only. A plate already registered answers 400 `plate_taken`. Capacity 1 to 24 pallets. Images as `data:image/jpeg;base64,…` (max 3 MB each, metadata removed). Account starts *pending*. |
| GET | `/me` |  | Profile, review status and note, document links |
| GET | `/events` |  | Live update stream |
| POST | `/online` | `{ online }` | Approved drivers only. Going online is not a position: loads are offered after the first `/location`. After 3 dropped trips in a day: 429 `call_us`, and no offers. |
| POST | `/location` | `{ lat, lng, heading?, speed?, accuracy? }` | Up to 60 per minute. A jump faster than 200 km/h from the last position answers 400 `bad_jump`. |
| GET | `/offer` |  | The load currently offered to this driver, with `offeredAt` and `expiresAt` |
| POST | `/trips/:id/accept` |  | Approved drivers only (403 otherwise); after 3 dropped trips in a day, 429 `call_us`. Only with an open offer (3 seconds of grace after it runs out); first accept wins, others get `taken`. Never offered a load booked from the driver's own number. |
| POST | `/trips/:id/decline` |  |  |
| GET | `/trip` |  | The driver's trip in progress |
| GET | `/trips/:id` |  | The driver's own trip, or a load while its offer is open (then without phone numbers or photos) |
| POST | `/trips/:id/arrived` |  | Within 3 km of the pickup |
| POST | `/trips/:id/loaded` | `{ photo, temperature }` | Within 3 km of the pickup. Photo routes check the trip, its driver and its step before reading the body, one upload per driver at a time. |
| POST | `/trips/:id/delivered` | `{ photo, temperature, cashCollected }` | Within 3 km of the drop-off; cash trips need `cashCollected: true` |
| POST | `/trips/:id/abandon` |  | Before loading only; the load is offered again, also to drivers who saw it first |
| GET | `/earnings` |  | This pay week (Saturday 00:00 to Saturday 00:00, Cairo time): total, cash kept, net, trips |

A step (accept, arrived, loaded, delivered) sent again after it already happened answers 200 with the trip and changes nothing. The photo of a repeated photo step is not read.

## Admin panel (`/api/admin`)

| Method | Path | Body | Purpose |
| --- | --- | --- | --- |
| POST | `/signin` | `{ email, password, code }` | `code` is the authenticator app code; 401 `mfa_required` asks for it. 403 `mfa_setup` when the account has no authenticator and `ADMIN_MFA` is `required`. 10 tries per 15 min per address, 5 per email and address. 10 authenticator codes per email an hour, counted only after a correct password and reset on success. |
| POST | `/signout` |  |  |
| GET | `/me`, `/events` |  |  |
| GET | `/trips` |  | Latest 1,000 trips. A live trip whose truck sent no position for 10 minutes has `silentSince` (time of its last position). |
| GET | `/trips/:id` |  | One trip with its GPS track |
| POST | `/trips/:id/cancel` |  | Any open trip |
| GET | `/drivers` |  | All drivers with status, online, trips |
| GET | `/drivers/:id` |  | Profile, documents, last 4 pay weeks |
| POST | `/drivers/:id/review` | `{ decision: approve \| reject \| suspend \| reinstate, note? }` | Approve from pending or rejected, reject from pending, suspend from approved, reinstate from suspended; any other move is 400 `wrong_state`. Suspending a driver on a trip is 400 `on_trip`. Suspend and reject also sign the driver out. |
| POST | `/drivers/:id/sensor-key` |  | Returns a new key once; replaces the old one |
| POST | `/drivers/:id/payouts` | `{ weekStart }` | Marks a finished week settled. 400 `bad_week` if `weekStart` is not the start of a pay week, 400 `week_open` for the current week, 409 `already_paid` if it was settled. |
| GET | `/shippers` |  | Companies with trips, spend, unpaid invoices |
| POST | `/shippers/:id/invoice` | `{ enabled }` | Allow or stop invoice payment |
| POST | `/shippers/:id/invoices-paid` | `{ amount }` | Marks all delivered invoice trips paid. `amount` is the unpaid total the team was shown: 400 `bad_amount` if missing, 409 `amount_changed` (the message says the new total) if it changed, and then nothing is marked. |
| POST | `/shippers/:id/block` | `{ blocked }` | Blocks or unblocks a company: signs them out, cancels loads still waiting for a truck |
| GET | `/pricing` |  |  |
| POST | `/pricing` | `{ pricing: { ratePerKm, minimumFare, driverShare, extras: { frozen, chilled, cool } } }` | Validated: minimum fare, driver share (percent) and temperature extras (percent) must be whole numbers; the rate per km may have decimals. Audited. |

## Live events

`GET /api/<role>/events` is a `text/event-stream`. Messages are `data: {"type": "...", "id": "..."}` notices; see [ARCHITECTURE.md](ARCHITECTURE.md#live-updates). `trip`, `location` and `offer` carry the trip id; `me`, `drivers`, `shippers` and `pricing` carry only the type. An `event: ping` is sent every 25 seconds so the app can tell a quietly dropped connection. The stream closes when its session ends.
