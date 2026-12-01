# Engineering review before launch

Done on 2 December 2026, after the [pre-launch security review](SECURITY-PRELAUNCH.md). The question: can a new developer clone this, run it, change it safely and release it, and is the code correct where it counts (money, time, trip states, retries)?

Every finding below was proven first: by a test that failed, a measurement or a run. It was then fixed, and the same test passes. Findings are numbered ENG-1 to ENG-14, and the tests carry the same names.

## Summary

The code was in good shape. It has no runtime dependencies, and coverage was already 90%. But three things would have hurt in the first weeks of real use:

- **Pay weeks broke around daylight saving (ENG-4, ENG-5).** For three weeks after each clock change, the team could not mark a driver's week as settled, and a trip near midnight fell in no week or in two.
- **Dispatch slowed with use (ENG-2).** One check, added in the security review, read a whole day of audit rows for every online driver on every dispatch pass. With 150 drivers and a busy day of audit rows, that was 298 ms per pass, with the server blocked meanwhile. With an index it is 0.21 ms.
- **`npm run dev` restarted in a loop (ENG-1)** on a fresh clone, so a new developer could not run the project.

All fourteen findings are fixed. The project also has the following now:
- CI (not run yet: it starts on the next push);
- a release process with one version number;
- a changelog;
- decision records;
- a contributor guide.

## Fresh clone test

The same steps both times on this PC: clone, install, test, build, start everything.

| Step | Before | After |
| --- | --- | --- |
| Clone | 1 s | 1 s |
| Install | 39 s (`npm install`) | 64 s (`npm ci`, exactly the lock file) |
| Tests | 11 s, 92 tests | 30 s, 124 tests |
| Build | 10 s | 10 s |
| `npm run dev` | **Never steady**: the server restarted about twice a second and the apps got 502s | All five parts answer in 2 s, 0 restarts in 5 s of watching |
| **Clone to running** | **Did not get there** | **116 s** |

Install is slower because `npm ci` deletes and reinstalls everything, which is what CI does too. The tests take longer because there are 32 more, and one starts the dev server on purpose for 3 seconds (ENG-1).

## Module map

| Part | Size | What it does |
| --- | --- | --- |
| `apps/server/src/service.js` | 1,241 lines | Booking, quotes, dispatch, trip steps, sensors, drivers, money, payouts, the admin views |
| `apps/server/src/auth.js` | 387 | Text-code sign-in, sessions, team sign-in with authenticator codes, sign-in limits |
| `apps/server/src/app.js` | 343 | Routes, role checks, upload slots, errors, serving the built apps |
| `apps/server/src/db.js` | 302 | Schema and the 6 migrations, query helpers, transactions |
| `apps/server/src/http.js` | 229 | Router, body limits, cookies, security headers, static files |
| `apps/server/src/geo.js` | 159 | Address search and road routes with a fair queue and a cache |
| `apps/server/src/config.js` | 120 | Settings and what production refuses |
| `apps/server/src/` (rest) | 307 | `files.js` photos, `events.js` live updates, `sms.js` Twilio, `limits.js`, `main.js` |
| `apps/server/bin/` | 117 | `create-admin`, `backup`, `clear-sign-in-limits` |
| `packages/data/src` | 845 | Shared by server and apps: prices, statuses, formatting, geometry, places, API client, React hooks |
| `packages/ui/src` | 1,080 | Theme, map, shared components |
| `apps/shipper/src` | 1,420 | Shipper app |
| `apps/admin/src` | 1,129 | Admin panel |
| `apps/driver/src` | 901 | Driver app |
| `apps/site/src` | 413 | Brand site, pre-rendered |
| `android/` (Kotlin) | 1,165 | Two WebView shells: background GPS, ringing requests, photos |
| Tests | 2,479 | 104 server tests (end to end through HTTP) and 20 shared tests |

The structure is sound: one direction of imports, and shared rules in one package used by the server and the apps. The one heavy file is `service.js`; splitting it is planned after launch (REVIEW E3). Dead code and copies found in this review were removed or moved into the shared package (see "Smaller changes").

## Findings

| ID | Area | Severity | What was wrong | Proof | Fix |
| --- | --- | --- | --- | --- | --- |
| ENG-1 | Running locally | High | `npm run dev` restarted the server about twice a second. With `--env-file-if-exists`, Node's watch mode also watched the repo root, where the server writes its database. | 28 restarts in 15 s; the test saw 6 in 3 s | Plain `--watch`, which follows the imports (shared package included). Test: 0 restarts while the server writes; editing a shared file still restarts it. |
| ENG-2 | Speed | High | The daily drop count (security review) read every audit row of the last 24 h for each online driver, on every dispatch pass. | Query plan used only the `at` index; 298 ms per dispatch query with 150 drivers and 6,000 audit rows | Migration 5: index on `audit_log (actor_id, action, at)`. 0.21 ms. Test checks the plan. |
| ENG-3 | Database | Medium | Going back to an older release after a migration ran the old code on a schema it did not know. | Test: a database at a newer version opened without complaint | The server refuses it and points to the backup taken before the upgrade. Also a test that a database from before the security review upgrades with its rows. |
| ENG-4 | Money, time | High | `weekStart` took Cairo's offset at the given moment, not at the Saturday. | 48 hours of 2026 in the wrong week (24 Apr and 30 Oct and the day before each) | Offset taken at the Saturday. Test checks every hour of 2026. |
| ENG-5 | Money, time | High | The team's driver page stepped back 7 × 24 hours. After a clock change that lands on Saturday 01:00, so "Mark settled" answered `bad_week` for three weeks. | Test with the clock at 1 Nov 2026: weeks started at 01:00, settling failed | `previousWeek()`. Test: four Saturday-00:00 weeks, each can be settled. |
| ENG-6 | Money | Medium | "Invoices paid" showed one total but marked every unpaid invoice trip at click time, including one delivered while the dialog was open. | Test: a second delivery during the dialog was marked paid too | The admin app sends the amount it showed; if it changed, nothing is marked (409 `amount_changed`). |
| ENG-7 | Retries | Medium | A booking sent again after a lost answer booked a second truck. | Test: two identical bookings made two trips | Migration 6: the app sends a random id per booking; the server answers a repeat with the first trip, also when both arrive at once. |
| ENG-8 | Temperature | Medium | A sensor reading from an empty truck on its way to pickup texted the shipper an alert and muted the real alert for 30 minutes. A dropped trip kept the first truck's reading and alert timer. | Tests: alert sent before loading, none after; old reading shown for the new truck | Alerts start when the cargo is on board; abandon clears the timer; the live reading counts only the current truck's readings. |
| ENG-9 | Money | Medium | Base, extra and total were each rounded to 10, so the receipt lines did not add up, and a fare could round below the minimum. | 6,548 of 26,973 fares from 1 to 900 km | The total is rounded once; the extra is the total minus the base; the minimum is checked after rounding. |
| ENG-10 | Money | Low | Decimal driver shares and minimum fares were accepted: 64.1% paid 9,610 instead of 9,620, and a 1499.5 minimum was stored in a whole-pound column. | Tests on `validatePricing` | Fares and percentages must be whole numbers; the rate per km may have decimals. The admin form takes digits only there. |
| ENG-11 | Time | Low | Times and days were formatted in the device's zone, so a laptop set to another zone showed wrong times and "Fri" for pay weeks. | Test fails with `TZ=UTC` (as on CI), passes on this Cairo PC | All formatters use `Africa/Cairo`. Tests pass in four zones. |
| ENG-12 | Retries | Low | A driver step sent again after a lost answer got 404 or "This trip has moved on"; a repeated photo step read the whole photo again. | Test: retried accept answered 404 | A step that already happened answers 200 with the trip and changes nothing; the repeated photo is not read. |
| ENG-13 | Support | Medium | A server fault answered "Something went wrong" with nothing linking it to the log. | Test: no reference in the answer or the log | Each request gets a short reference: `X-Request-Id`, at the start of the fault's log line, and "give Ref 3fa9c2d1" in the message. |
| ENG-14 | Releases | Medium | The version was typed in five places that disagreed: the server said 1.0.0, the apps 0.1.0, and the APKs had versionCode 1. | Test: the shipper's package.json differed from the root | One version in the root package.json. The server, the apps (shown under Sign out) and both APKs read it; versionCode is 10000 for 1.0.0. The test fails on drift. |

### Smaller changes

- **`npm run dev` printed Node's DEP0190 warning** (a shell with an argument list). It now starts npm through Node, with no shell.
- **Tests for code that talked to outside services**: map search and routes (`geo.js`, 69% → 100% of lines), Twilio (`sms.js`, 44% → 98%), and serving the built apps (path escapes, caching). Calls to outside services are stubbed: nothing is sent.
- **The ENG-1 test failed about one run in five** when Windows kept the database locked a moment after the server stopped. The cleanup is now best effort.
- **Libraries in their own file.** Each app was one 700 KB file (215 KB gzipped). Now the libraries keep the same file name between releases, so a release costs a phone 17 to 21 KB instead of about 215 KB.
- **Removed or shared:**
  - unused `formatKm` and `files.saveImage` removed;
  - `when(t)` (copied in two apps) and the "Out of range" sentence moved into the shared package;
  - the alert text uses the shared formatters;
  - `service.js` builds its SQL from the shared status lists instead of typing them nine times.
- **Node pinned**: `.nvmrc` (24), and npm refuses a Node older than `engines`.
- **Docs**: API, DATABASE, ARCHITECTURE, DEPLOYMENT, `.env.example` and README now match the code (a separate pass checked each claim), and the figures were regenerated.

## Checked, no problem found

- **Trip states.** Every action (book, offer, accept, decline, arrived, loaded, delivered, cancel, abandon, expire, team actions) allows only the moves in FLOWS.md. No trip can get stuck.
- **Races.** SQLite in Node runs one statement at a time, and every check-then-write happens without a wait in between (or is a conditional update). Two drivers accepting, accept against expiry, upload against step and the open-trips limit cannot interleave.
- **Transactions.** Accept, abandon, cancel and expiry write two or three rows without one transaction, so a crash between them could leave one row missing (an abandon without its audit row). This happens only on a crash, and was not reproduced. Noted under "Left to do".
- **Daily limits** count a rolling 24 hours, so they have no midnight problem.
- **Queries.** All 151 distinct statements the tests run were explained with `EXPLAIN QUERY PLAN`. Apart from ENG-2, the full table scans are a one-row table, admin lists that show every row anyway, test helpers and a support command.
- **Migrations.** Every test starts from an empty database (migrations 1 to 6). The upgrade from before the security review is tested.
- **Logs.** In production they hold no phone numbers, addresses or codes. The console text provider prints codes, but production refuses it, and Twilio errors keep only the error code.
- **Browser console.** The shipper, driver and admin apps were used in development mode (booking, live trip, trips, account, earnings, all admin pages): no React warnings, no errors.
- **Dependencies.** No known vulnerabilities in what ships. Two low ones in KaTeX, inside `mermaid`, which only draws the doc figures (see "Left to do").
- **Android.** Both APKs build offline and report version 1.0.0 / 10000. The Gradle wrapper, Android plugin and Kotlin versions are pinned in the build files. CI checks the wrapper.

## Scores

Out of 10, for launch readiness. "Before" is the state after the security review.

| Area | Before | After | Why |
| --- | --- | --- | --- |
| Clone and run | 3 | 9 | Ran in a loop; now 116 s from clone to running, with a guide |
| Code structure | 7 | 8 | Copies and dead code removed; `service.js` still large |
| Correctness: money and time | 5 | 9 | Pay weeks, receipt rounding, invoices and whole-number prices fixed, with tests |
| Correctness: retries and states | 6 | 9 | Bookings and driver steps are safe to send twice; trip states checked |
| Tests | 8 | 9 | 124 tests, 96% of server lines; outside services now tested |
| Database | 6 | 9 | Indexes checked for every query, upgrade tested, newer database refused |
| Errors and logs | 6 | 9 | A reference ties what the user sees to the log line |
| Settings | 7 | 9 | Every setting in `.env.example`, matching `config.js` |
| Front end | 7 | 8 | No console warnings; releases cost 20 KB, not 215 KB; Cairo time everywhere |
| Android build | 6 | 8 | Version from one place; CI builds both; release still by hand with the key |
| CI | 0 | 8 | Tests, builds, audit and APKs on two Node versions; pinned and read-only. Not run yet |
| Releases | 2 | 8 | One version, RELEASING.md, CHANGELOG, rollback steps |
| Docs | 6 | 9 | Docs checked against code, decision records, contributor guide |

## Left to do

- **First CI run.** The workflow runs on the next push. Node 22.13 has not been run on this PC; CI will be the first to check it.
- **Split `service.js`** into trips, dispatch, drivers and money modules, after launch (REVIEW E3). It is long but tested.
- **Crash-only partial writes.** Put accept, abandon, cancel and expiry each in one transaction. They are only at risk if the server crashes mid-step.
- **The scheduled pickup picker uses the phone's time zone.** That only matters for a shipper whose phone is set outside Egypt. Fixing it means parsing the picked time as Cairo time.
- **`mermaid` 11 → 12** for the two low KaTeX advisories. It is a dev tool for the doc figures only. The upgrade is a major version, so check the figures page after.
- **Gradle download checksum.** Add `distributionSha256Sum` to `gradle-wrapper.properties` from Gradle's published checksum for 8.10.2. It could not be computed here because the cached zip was unpacked and removed.
- **The test helpers** (client, sign-up, admin, online driver) are copied in three test files. Move them into one helper module when the tests are next touched.
- **Browser-only shared code** (`api.js`, `react.js`) has no unit tests. It is exercised by the apps and was checked by hand in the browser.
- **A 502 while the server restarts** shows "Something went wrong. Try again." A clearer message for a restart could come later.
- **A shipper's repeated cancel** gets "This trip is already closed." It is harmless, but could answer with the trip like the driver steps do.

## How to check this yourself

```bash
npm ci && npm test && npm run build && npm run dev     # the fresh clone test
TZ=UTC npm test                                        # as CI runs it
cd apps/server && node --test --experimental-test-coverage --test-coverage-include='src/**' test/*.test.js
```
