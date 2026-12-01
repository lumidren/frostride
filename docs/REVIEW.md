# Frostride review, 1 December 2026

A second full review of Frostride before launch: security, system design, engineering and functionality. The first security review (docs/SECURITY.md) was not trusted. Everything was checked again.

## How it was checked

- Read README.md, every file in docs/, all server code, and the apps where they call the server.
- Ran `npm test`, `npm run build` and `npm audit`.
- Attacked a real server on a throwaway database with production settings (HTTPS cookies, one proxy hop, authenticator required). Every probe sent real requests.
- Took a backup of the dev data, restored it into a fresh folder and started a server on it.
- Loaded 1,000 trips into a test database to see what breaks first at 10 times today's load.
- Clicked through every flow in the browser: the shipper and driver apps at 390 × 844, the admin panel and the site at 1440 × 900.
- Two independent reviewers read the code without seeing my notes. I checked each of their claims myself before it went in here.

Starting point: 36 tests passed, but one failed once in seven runs (see E7). The build passed with no warnings, because the size warning had been raised to 1,200 kB (E4). `npm audit --omit=dev` found nothing; the dev-only diagram tool has 2 low issues (E5).

Severity: **Critical** = exploitable now with serious harm. **High** = breaks money, data or a core flow, or will break at launch. **Medium** = real risk or failure under plausible conditions. **Low** = minor, or defence in depth.

"Proof" says how each finding was confirmed. "A test" means a test written before the fix, which failed on the old code.

## 1. Security

| ID | Severity | What's wrong, and where | Proof | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| S1 | Medium | Each admin sign-in attempt hashes the password on the main thread (`scryptSync`, auth.js:46). It blocks every other request, live update and the dispatch loop for about 160 ms. Many addresses sending wrong passwords can stall the whole server. | 4 parallel wrong sign-ins delayed a 5 ms timer by 157 ms. A test measured the server blocked for 627 ms at a time. The same blocking made one test fail with ECONNRESET. | Hash in the thread pool (`crypto.scrypt`), at most 2 at once. | Fixed |
| S2 | Medium | Driver sign-up accepts an 8 MB body and reads all of it before checking the sign-up token or the rate limit (app.js:121-131). No session is needed, so many slow uploads can use up the memory. | A test: a request without a valid token is only refused after its whole body arrives. | Send the token in a header and check it, and the rate limit, before reading the body. Cap large uploads in flight. | Fixed |
| S3 | Medium | The platform-wide limit on sign-in texts protects the Twilio bill, but anyone with about 30 addresses can use it up. Then nobody can sign in for the rest of the hour or day (auth.js:125-137). | A test: once the ceiling is reached, a registered driver cannot get a code. | Count only new numbers against the platform limit. Registered users keep their own per-number limits. | Fixed |
| S4 | Medium | One shipper may make 60 address searches and 60 quotes a minute (app.js:92-108). The shared OpenStreetMap queue only handles about 55 a minute, so one account can make search fail for everyone. | A test: one shipper's 21st search in a minute is still accepted. | 20 a minute per shipper for search and for quotes, and at most 2 of their lookups waiting at once. | Fixed |
| S5 | Medium | The proof of delivery rests on what the driver's phone reports. The server accepts a position 500 km away a few seconds after the last one (service.js:615). "Loaded" has no 3 km check (service.js:750). A driver could "deliver" an invoice trip from home. | A test: a jump from Obour to Aswan in 5 seconds is accepted, and Loaded works 40 km from the pickup. | Refuse positions that imply more than 200 km/h. Add the pickup check to Loaded. A delivery code for the receiver would close this fully. | Fixed: speed check and 3 km check at Loaded. Delivery code: not now (see "Decisions") |
| S6 | Low | A suspended driver can sign in again by SMS and read their old trips, including shippers' phone numbers (auth.js:180 checks only `users.disabled`). | Read in code; probe showed sign-in works after suspension. | Refuse sign-in, or show only the profile, while suspended. | Could fix later |
| S7 | Low | Authenticator-code guesses are counted only in memory. A restart resets the count. The authenticator secrets are stored in plain text, including in backups. | Read in code. | Count failures per account in the database. Encrypt the secret with a key from `APP_SECRET`. | Could fix later |
| S8 | Low | `ADMIN_MFA=optional` is accepted in production, which lets team accounts skip the authenticator (config.js:79). | Read in code. | Refuse `optional` when `NODE_ENV=production`. | Fixed |
| S9 | Low | On Linux the database and photos are created readable by other users (no `UMask` in deploy/frostride.service). | Read in code. | `UMask=0077` and the remaining systemd hardening options. | Fixed |
| S10 | Low | Every expected 503 (`sms_paused`, `geo_busy`) writes a full stack trace to the log (app.js:250). Twilio failures log Twilio's whole answer, which can include the phone number (service.js:103). | Read in code. | Log one line for expected errors, and only Twilio's error code. | Fixed |
| S11 | Low | A payout for an unknown driver id gives a 500 error. A second payout for the same week answers 200 and adds a second audit entry. "Invoices paid" for an unknown shipper answers 200. | Probe: `500 ERR_SQLITE_ERROR` and `200 {}`. | Check the driver and shipper exist (404), and answer 409 when the week is already settled. | Fixed |
| S12 | Low | Driver names go into texts to shippers unchanged. A name like "Call 0100 000 0000" would be sent from Frostride's number (service.js:679). | Read in code. | Allow letters, spaces, dots, apostrophes and hyphens only, in Arabic or Latin script. | Fixed |
| S13 | Low | A booking with `temp: "constructor"` gets past the temperature check and fails with a 500 (service.js:322, 342). | Read in code. | Check with `Object.hasOwn`. | Fixed |
| S14 | Low | No `X-Frame-Options` header. The CSP `frame-ancestors 'none'` covers current browsers, but older ones need the header. | Probe: header missing. | Add `X-Frame-Options: DENY`. | Fixed |

**Checked and found correct:**
- **Sign-in codes:** random, stored only as an HMAC, 5 minutes, locked after 5 wrong tries, single use.
- **Limits:** 10 codes per hour per address and 1 per 45 s per number, all confirmed with requests.
- **Session cookies:** HttpOnly, Secure, SameSite=Strict and scoped by path. Sign-out and expiry revoke the session.
- **Authenticator:** codes cannot be reused, and guesses hit the limit after 5.
- **Access between users:** another shipper's trip gives 404 for reading and for cancelling. A driver who was never offered a load gets 404 for reading and for accepting. The losing driver loses access. A suspended driver's old session gives 401.
- **Admin routes:** all 16 answer 401 without an admin session.
- **Prices and steps:**
  - Prices sent by the client are ignored, and two drivers accepting at once gives one winner.
  - Steps cannot be skipped (`wrong_step`).
  - When a cancel and Loaded race, the result is consistent and no stray photo is left.
- **Input:** no SQL is built from strings. Hostile search text is encoded before it goes to Nominatim, and coordinates must be numbers inside Egypt. Path traversal fails on every variant tried.
- **Photos:** served as `image/jpeg` with `nosniff`.
- **Headers:** CSP and HSTS are present. There are no CORS headers, and a cross-site preflight is refused.
- **What each user receives:**
  - Live events carry only a type and an id, and unrelated drivers get nothing about other trips.
  - Offers carry no phone numbers or photos.
  - The public tracking link carries no phones, prices or company name.
- **Repository and setup:** no secrets in git or its history; `data/` and `.env` were never committed. The Dockerfile runs as the `node` user.

## 2. System design

| ID | Severity | What's wrong, and where | Proof | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| D1 | High | `npm run backup` fails on a production server: it forces `NODE_ENV=backup` (bin/backup.js:19), and the config then refuses the real https `PUBLIC_URL`. No backup would ever be written. This came from a fix in the first review. | Ran it with a production-style `.env`: "PUBLIC_URL is a live https address but NODE_ENV is not production". | The backup reads only the data folder and needs no other settings. | Fixed |
| D2 | High | When a driver drops a load, every driver who was offered it the first time is shut out. Their offers were marked `closed` when the first driver accepted, and dispatch skips any driver with an answered offer (service.js:477, 675). Usually that is everyone nearby, so the load expires. | A test: after a drop, the second nearby driver never gets the offer. | When a trip goes back to searching, reopen the offers that were only closed. | Fixed |
| D3 | High | The public OpenStreetMap services have rules Frostride breaks today:<br>1. Nominatim bans search-as-you-type ("will get you banned"), and the place picker searches 600 ms after each key (PlacePicker.jsx:118).<br>2. The public OSRM routing server is for "reasonable, non-commercial use" only. | Read in the policy pages on 1 Dec 2026 and in the code. | 1. Search when the shipper presses Enter or the search row. Typing filters the recent and popular places already in the app.<br>2. Run OSRM with the Egypt map on your own server, or use a paid OpenStreetMap-based router. The server now warns at start if production uses the public one. | 1. Fixed. Browser: typing "Nasr City" with two pauses sent 3 searches before, and none after; Enter sends one, and a second Enter on the same text sends none.<br>2. Your step before launch: start-up warning and OSRM guide in DEPLOYMENT.md. |
| D4 | Medium | A load booked for later starts searching 90 minutes before pickup but expires 10 minutes later, 80 minutes before its pickup time (service.js:501). | A test: a scheduled load with no driver yet is expired 75 minutes before pickup. | Scheduled loads keep searching until their pickup time. | Fixed |
| D5 | Medium | Live updates stop for good after the server restarts or a session expires. The browser closes the stream for good on an error reply, and a stream can also die with no error at all (seen behind the dev proxy after a restart). The app never noticed either (api.js:64-76). Screens then rely on slow polling, and some never poll. | Browser: after a server restart, no new stream was opened and no events arrived. Instrumented, the stream got no error event at all. Tests for both cases failed before the fix. | The server sends a real `ping` event every 25 s. The app reopens a stream that closed, or that has been silent for 70 s, with back-off, and disconnects on sign-out. In the browser, events flowed again 69 s after a restart. | Fixed |
| D6 | Medium | List answers carry every trip's full route line. 1,000 trips make 7.5 MB for the admin Trips list. A shipper's 300 trips make 2.2 MB, and a busy week of driver earnings 7.4 MB. | Measured with 1,000 trips in a test database. | Lists leave out route lines; the trip itself still has them. | Fixed: admin list 7.5 MB to 1.3 MB, shipper 2.2 MB to 380 KB, earnings 7.4 MB to 1.15 MB |
| D7 | Medium | Every live screen reloads on every live event, whatever its type or trip, with no batching (react.js:19). At 10 times today's load this breaks first: each truck movement reloads every admin list. | Browser: one change caused 5 and then 8 identical trip requests in a row. | Screens subscribe only to the events they need. Reloads are batched, at most one per second. | Fixed |
| D8 | Medium | A failed text still counts against the sign-in limits, because the log row is written before sending (auth.js:156). During a Twilio outage, people who retry use up their daily limit and stay locked out after Twilio recovers. | A test: 3 failed sends count as 3. | Count a code only after Twilio accepts it. | Fixed |
| D9 | Medium | Indexes are missing for the most frequent queries:<br>- the admin trip list sorts by `created_at`;<br>- "is this driver busy" runs on every location ping and inside the 3-second dispatch loop;<br>- the shipper subqueries. | Query plans show a full scan and sort. | Add indexes on `trips(created_at)`, `trips(driver_id, status)` and `trips(shipper_id, status)`. | Fixed |
| D10 | Medium | A photo file that is missing or unreadable after its check crashes the whole server. The file stream has no error handler (files.js:113, http.js:219). | A test: for a photo record pointing at a folder, the request never finished (an unhandled stream error; on Linux the same error stops the process). | Handle stream errors and answer 404. | Fixed |
| D11 | Low | Two writes are unguarded:<br>- Accept writes the approach route after waiting for OSRM, with no check that the trip still belongs to that driver (service.js:684).<br>- Drop changes status without checking it (service.js:797).<br>The driver also waits up to 12 s on "Accepting…" for the route. | Read in code. | Guard both writes, and fetch the route without making the driver wait. | Fixed |
| D12 | Low | Nothing notices a driver who goes silent during a trip, for example when their phone dies. With cold cargo, the team should know within minutes. | Read in code. | Flag live trips with no position for 10 minutes in the admin list. | Fixed: a red "No signal 14 min" label, those trips first in the list, and the trip card says since when, with the driver's phone. A test, and checked in the browser. |
| D13 | Low | The first clean-up runs 6 hours after start, so frequent restarts skip it. Two small in-memory maps gain one entry per trip and are never emptied. | Read in code. | Run the clean-up once at start. | Fixed |
| D14 | Low | A driver who goes offline while an offer is open counts as having declined it, and never sees that load again. | Read in code. | Close such offers without marking them declined. | Could fix later |

**Checked and found correct:**
- **Trip states:** every move is a conditional update, and the moves match docs/FLOWS.md.
- **Restart mid-trip:** a trip on the road was still on the road after a restart, with its driver and live position, and the ETA came back.
- **Database:** WAL mode, a 5 s busy timeout, and migrations that run in transactions.
- **Backups:** a backup restored into a fresh folder passed the integrity check. Every table count matched, all photos were there, and a server started on it served trips and photos.
- **Outside services down:** the apps show "Maps are not answering" and "We could not send the text".

**Scale at 10 times today's load.** The first thing to break is D7 together with D6. Each moving truck sends an event to every open admin panel, which then reloads several megabytes. The smallest change is the D6 and D7 fixes. After that, the next limit is the public map services (D3): about one lookup a second for the whole platform.

## 3. Software engineering

| ID | Severity | What's wrong, and where | Proof | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| E1 | Medium | The README says the tests cover every trip step. Many important paths have no test:<br>- drop and re-offer, scheduled loads, decline;<br>- admin cancel on the road;<br>- invoice trips;<br>- reject and reinstate;<br>- expired tracking links;<br>- a sign-up link used for the other app;<br>- each admin route without an admin session. | Read the tests. | Add tests for these paths. | Fixed: 69 tests now (36 before) |
| E2 | Low | The docs have drifted from the code:<br>- API.md lists a 409 status that no route returns, and leaves out most rate limits and the 3-second grace on accept.<br>- FLOWS.md says 20 codes an hour per address; the code allows 10.<br>- ARCHITECTURE.md says the live stream reconnects by itself (see D5).<br>- The DATABASE.md diagram draws two links that have no foreign key, and leaves out columns the code relies on. | Compared line by line. | Correct the docs. | Fixed |
| E3 | Low | service.js is 1,080 lines covering pricing, booking, dispatch, trip steps, drivers, money, admin and tracking. Trip status lists are retyped 9 times while the shared constants go unused, and there are a few unused exports. | Read the code. | Split into trips, dispatch, drivers and money modules after launch. | Could fix later |
| E4 | Low | Each phone app is one 720 kB file (225 kB compressed), which is slow on a weak mobile connection. The size warning was raised to 1,200 kB, so the build stays quiet (vite.shared.js:73). | Build output. | Load the map code separately. | Could fix later |
| E5 | Low | The dev-only diagram tool (mermaid) pulls in a katex version with 2 low-severity advisories. Production code is not affected. | `npm audit`. | Update mermaid when convenient; I asked not to change versions without you. | Could fix later |
| E6 | Low | The geocoder spacing and the Egypt bounding box are fixed in code, while the service addresses come from the environment. | Read in code. | Make them settings when you move to your own map servers. | Could fix later |
| E7 | Low | One server test fails now and then with ECONNRESET. | 1 in 7 runs. | Caused by S1; fixed with it. | Fixed with S1: three clean runs in a row |

**Checked and found correct:**
- Every API error uses the same `{ error: { code, message } }` shape.
- Every route in API.md exists in the code, and every table and column in DATABASE.md exists in the schema.
- No declared dependency is unused.
- The server has no third-party runtime packages.
- Settings that differ between development and production come from the environment.

## 4. Functionality

| ID | Severity | What's wrong, and where | Proof | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| F1 | High | After changing the drop-off, the Book screen keeps showing the old price while the new one loads, or if it fails, and "Book truck" stays enabled (Book.jsx:69). The server then books at the new price. | Browser: drop-off changed to Nasr City, and the screen still showed Tanta's "107 km, EGP 2,820" with Book enabled. The real price was EGP 1,500. | Clear the price and disable Book until the new quote arrives. The app sends the total it showed, and the server refuses the booking if the total differs (`price_changed`). | Fixed |
| F2 | Medium | After Arrived, Loaded, Delivered, Approve or Reject, the screen waits for a live event or a poll (up to 20 s) before showing the result. When live updates are down (D5), the step looks undone and can be tapped twice. | Browser: after "Confirm loaded" the driver still saw the pickup step. The trip was already on the road in the database. | Each action reloads its own screen when it succeeds. | Fixed |
| F3 | Low | After Decline, the request card comes back for up to 4 seconds (Drive.jsx:74). | Browser: card still showing "3 s" after Decline. The server had recorded it. | Hide the declined load straight away. | Fixed |
| F4 | Low | The receipt says "Out of range for about 0 min" when the temperature left the range for less than a minute (TripDetails.jsx:37). | Browser, receipt of FR-975074. | Say "less than a minute". | Fixed |
| F5 | Low | Admin Trips search looks only inside the selected group. Searching "Nasr" in Live said "No trips match" although two past trips matched. | Browser. | Search all groups while a search is typed. | Could fix later |
| F6 | High | Found after the fixes, while checking D12. Going online set the driver's "last seen" time to now but kept the old position (service.js:636). Since the speed check (S5), a driver who goes online somewhere new has their first real position refused as a jump for minutes. Meanwhile dispatch and the 3 km checks treat the old position as current. | Browser: the dev driver went online and their position 21 km from the last one was refused with `bad_jump`. A test: going online two hours later made the old position look fresh. | Going online no longer touches "last seen", which now always means the time of the last position. | Fixed |

**Checked and found working:**
- **Shipper:** sign-in with a code from the server log; booking with a real address and road route; price and distance shown.
- **Driver offers:** a request arrives with its countdown; Decline, letting it run out and Accept all work.
- **Trip steps:**
  - Arrived is refused 5 km away with a clear message.
  - Loaded and Delivered take a photo and a reading. Delivered also needs the cash confirmed.
  - Earnings add up: 3,680 earned, 4,320 cash collected, owes 640.
- **Shipper tracking:**
  - Live trip with ETA.
  - The call button is a `tel:` link with a label.
  - Out-of-range temperature shows in red with the allowed range, and the alert text goes out.
  - The trip list and the receipt work, with readings, charges and both photos.
- **Cancelling:** works while searching. After loading only the team can cancel.
- **Reloading mid-trip:** both apps come back to the right step.
- **Two tabs as one shipper:** both work.
- **Admin:**
  - Approve, reject with a note (the driver gets the text), suspend and lift the suspension; blocking a shipper signs them out at once.
  - A pricing change shows in the next quote (EGP 22 to 25 per km moved a quote from EGP 2,210 to 2,510 base).
  - Search works on Drivers and Shippers.
  - A trip shows its steps, people, load, money and route.
- **Site:** all sections, and links to both apps.

**Product rules:**
- The shipper and driver apps have 3 tabs each. The admin side menu has 4 entries, as the original brief asked.
- Colours are white, blues and blue-greys, with red only for errors and temperature alerts.
- Glass is used only on surfaces floating over the map.
- No AI-sounding words and no emoji were found in any app, package or doc.

## Scores

| Area | Before | After | Why |
| --- | --- | --- | --- |
| Security | 6/10 | 8/10 | Every Medium is fixed and tested: no cheap way left to stall the server, fill its memory or lock people out of sign-in, and delivery positions are checked. Still open: suspended drivers signing in, authenticator guesses counted only in memory, a CAPTCHA, and a delivery code if fake deliveries ever happen. |
| System design | 5/10 | 8/10 | Backups work in production, dropped and scheduled loads keep being offered, live updates come back by themselves, lists are six times smaller, address search follows OpenStreetMap's rules, and the team sees trucks that go quiet. Still open: running your own OSRM before launch. |
| Software engineering | 6/10 | 7/10 | 69 tests (36 before) covering every finding and the paths that had none, and the docs match the code again. Still open: one large service file and a 720 kB app bundle. |
| Functionality | 6/10 | 8/10 | You book only at the price shown, every action updates its screen at once, and drivers can go online anywhere. Checked again in the browser, end to end. Still open: admin Trips search looks inside the selected group only. |

## Decisions

Four changes waited for a decision because they change a screen or how the service runs. You asked me to do what is right, so:

1. **Address search on Enter (D3): done.** OpenStreetMap's search bans search-as-you-type and can block the server for it. Typing now filters the recent and popular places already in the app, and the map search runs when the shipper presses Enter (the Search key on a phone keyboard) or taps "Search for ...".
2. **Your own OSRM (D3): your step before launch.** It needs a server, so I could not do it here. The public routing server is for non-commercial use. DEPLOYMENT.md has the commands to run OSRM with the Egypt map; it needs a few GB of memory once to prepare the map. Then set `ROUTER_URL` to it.
3. **A delivery code (S5): not now.** It would mean a receiver phone number on every booking, a text on every trip, and a delivery stuck when the receiver can't be reached, so it also needs a team override. Faking a delivery now takes a GPS-faking app and a fake drive at a believable speed, and it still leaves a delivery photo. Worth adding if a fake delivery ever happens. The Android app (next on the roadmap) can also refuse positions from GPS-faking apps, which closes most of what is left.
4. **Silent-driver flag (D12): done.** The admin Trips list marks a live trip whose truck has sent no position for 10 minutes, and puts it first.
