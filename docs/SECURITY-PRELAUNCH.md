# Frostride: security review before launch, 1 December 2026

The third review, done just before going live with a real client. The first two ([SECURITY.md](SECURITY.md), [REVIEW.md](REVIEW.md)) were read but not trusted. Every fix they list was checked again where an attacker could reach it.

## Threat model

| Who | Wants | First door they try |
| --- | --- | --- |
| **A rival company** | Frostride's customer list (which businesses ship cold cargo), its prices, and its drivers. Or to make Frostride look unreliable. | The sign-in page: does it tell which numbers have accounts? The public GitHub repository: code, known weaknesses, APKs. Floods that stop sign-in or booking. |
| **A dishonest driver** | Paid for loads they did not carry, cash they keep, loads taken from other drivers. | Fake GPS and typed temperatures; the trip steps out of order; another trip's id in the URL; accepting a load meant for someone else. |
| **A dishonest shipper** | Free or cheaper trips, a driver's phone number to deal off the platform, cancelling without cost. | The price in the booking request; cancelling after loading; reading trips and drivers that are not theirs. |
| **An SMS fraud ring** | Texts sent at Frostride's cost (SMS pumping), or other people's accounts. | The "send code" endpoint from many addresses; code guessing. |
| **A curious employee** | Personal data (phones, home addresses, photos), or to change money records without trace. | The admin panel and its audit log; the server, its logs and backups. |
| **Someone who stole a phone** | Into the driver's or shipper's account: money, trips, the shipper's customers. | The app on the locked phone; the saved session. |

Out of scope: attacks on OpenStreetMap, Twilio, Google Play or the hosting company themselves.

## How it was checked

- Read the README, every doc, the whole server, the Android code and every place the apps call the server or the Android bridge.
- Three reviewers read the code independently, without these notes. Every claim they made was checked again before it went in here.
- Attacked a real server on a throwaway database with production-like settings. Every outgoing map call was answered locally, so no traffic went to OpenStreetMap, Nominatim, OSRM or Twilio.
- `npm test` (73 tests) and `npm run build` passed at the start.
- On the Android emulator: the lock screen, and other apps starting the driver app, before and after the fixes.
- `npm audit --omit=dev` (read only), the lockfile, the Gradle wrapper checksum and every commit on every branch for secrets.

Severity: **Critical** = exploitable now with serious harm. **High** = money, data or a core flow at real risk, cheaply. **Medium** = real risk under plausible conditions. **Low** = minor, needs unusual access, or defence in depth.

"A test" means a test in `apps/server/test/prelaunch.test.js` that failed on the old code. "Emulator" means checked on the Android emulator before and after.

No Critical findings. 3 High and 15 Medium, all fixed. The Lows are fixed where the fix was small, or listed for later.

## Findings

### Accounts and sign-in

| ID | Severity | Who, and what's wrong | Proof | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| A1 | High | **A rival.** Anyone can fill the hourly text limit for new numbers (about 300 requests from 30 addresses). After that, asking for a code answers "busy" for numbers without an account and sends a code to numbers with one. Any phone number can then be checked against Frostride's customer and driver lists (auth.js:162). | A test, and a live request: 503 for an unknown number, 200 for a customer. | Over the limit, a new number gets the usual answer after about the usual time, but no text. | Fixed |
| A2 | High | **An SMS fraud ring, or a rival.** Numbers with an account are outside the platform text limit (since the second review's S3). Each code allows 5 guesses, so with 1,000 known numbers the guesses add up to about a 5% chance a day of taking over some account. Texts to those numbers also cost Frostride with no ceiling (auth.js:149-162). | A test: wrong codes were not counted per number. Reviewer's in-memory probe. | Wrong codes capped at 10 per number per day, in the database. A spike of texts to existing accounts is logged as an alert. | Fixed |
| A3 | Medium | **A rival or a dishonest user.** Anyone can stop a known number signing in for a day by using up its 10 daily codes, or (since A2) its 10 wrong tries (auth.js:169). | A test: the number is refused after 10 codes. | The limits stay. `npm run sign-in:clear -- --phone …` lets the team clear one number, with an audit entry. Refused requests no longer use up a number's short limits. | Fixed |
| A4 | Medium | **A phone thief.** Phone sessions slid forward with every use, with no end, so a copied token lived as long as it was used once every 60 days, even after the owner got a new SIM (auth.js:297). | A test: a session signed in 100 days ago still worked. | Sessions end 90 days after sign-in, however often they are used. | Fixed |
| A5 | Medium | **A rival.** 30 wrong passwords an hour for a team email, from a few addresses, locked that person out of the admin panel, even with the right password and code (auth.js:255). | A test: the real admin got `rate_limited`. | Team passwords are 120-bit random. The per-account limit now counts only authenticator guesses after the right password. | Fixed |
| A7 | Low | Two sign-ins sent at the same moment with one authenticator code both passed. | A test. | Marking the code used is one conditional update. | Fixed |
| A12 | Low | A burst of requests could send more texts than the ceiling: the count was written after sending. | A test with a 200 ms send: room for 1, 6 sent. | Counted before sending, taken back if the send fails. | Fixed |
| A6 | Low | **Only if `APP_SECRET` leaks:** an attacker can sign up any number that has no account yet without a text, and sign photo links for any file. Sessions and team sign-in do not use the secret. | Read in code (auth.js:126-231). | Rotate the secret (cheap, documented). After a leak, look for accounts with no `code:new` entry in `sms_log`. | Documented |
| A8 | Low | Authenticator guesses and other short limits live in memory; a restart or a flood of new keys (200,000) resets them. IPv6 /48 ranges and mobile carriers sharing one address change what "per address" means. | Read in code; the reviewer flushed the table with 200,000 keys. | Store authenticator failures in the database. Watch the logs for floods. | Could fix later |
| A9 | Low | No record of team sign-ins, and no IP address is stored anywhere, so a curious employee is hard to trace. | Read in code. | Write admin sign-ins and failures to the audit log. | Could fix later |
| A11 | Low | A suspended driver can sign in again and read their past trips (REVIEW S6). Since X3 their old trips no longer show shippers' phones. | Read in code. | Refuse sign-in while suspended. | Could fix later |
| A13 | Low | A rival can check which truck plates are registered, and register a rival's plate first so they cannot sign up. | Read in code (service.js:602). | Check plates at review, not at sign-up; let the team free a plate. | Could fix later |
| A14 | Low | Shippers are not reviewed. 20 SIM cards give 100 open fake loads that waste real drivers' time. | Read in code. | Review a shipper's first booking, or ask for company details. | Could fix later |
| A15 | Low | The admin panel shares one web address with the site and the phone apps. Only the strict Content Security Policy keeps a script elsewhere on the site from using an admin's session. | Read in code. | Move the admin panel to its own subdomain. | Could fix later |
| A16 | Low | No command switches a team account off; a reset prints a working password to whoever runs it. | Read in code. | Add `--disable` to `admin:create`. | Could fix later |

### Access between users, money and trips

| ID | Severity | Who, and what's wrong | Proof | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| M1 | High | **A dishonest driver.** The speed check added its 5 km allowance on every position, so 16 jumps of 4.9 km crossed Obour to Tanta in under a second. That made the 3 km pickup and drop-off checks worthless: a load could be "delivered" from anywhere (service.js:658). | A test: all 16 jumps accepted, then Delivered 75 km away. | Positions are also checked against an anchor up to 10 minutes old, where the 5 km counts once (migration 4). | Fixed |
| X2 | Medium | **A rival with one SIM.** Any signed-in driver, even one not approved, could hold all 8 upload slots with slow uploads. Drivers on a trip then could not send Loaded or Delivered, and nobody could sign up (app.js:221). | A test: even a new driver's sign-up answered `busy`. | Only the trip's driver at a photo step may upload, one at a time; trip photos and sign-ups have separate slots. | Fixed |
| X3 | Medium | **A rival.** Book, wait for a driver to accept, read the driver's name, phone and plate, cancel for free, 20 times an hour. A rival driver can do the reverse to collect shippers' numbers. | Three tests. | 3 cancels after a driver took the load, and 3 dropped trips, a day; then the app says to call Frostride. Once a trip is over, neither side sees the other's number. | Fixed |
| X4 | Medium | **A rival with 8 SIMs.** Eight shipper accounts with two lookups each filled the shared queue of 15 for OpenStreetMap, and everyone else got `geo_busy`: no quotes, no bookings (geo.js:14). | A test with a stubbed network. | Users take turns in the queue. The 1-second gap applies only to the public OpenStreetMap servers and is a setting. | Fixed |
| M5 | Medium | **A shipper and driver acting together, or one person with both apps.** One number could book a load and carry it, and with M1 bill trips that never ran, on invoice. | A test: the person was offered their own load. | Dispatch never offers a load to the shipper's own number. | Fixed |
| M6 | Medium | **A dishonest driver.** Without a sensor, the receipt said "Temperature stayed in range" from two numbers the driver typed, which read like proof of the cold chain. | A test. | The receipt and the admin trip card say where readings came from. | Fixed |
| M10 | Low | A shipper blocked while a booking waited for its route still got a new trip. | A test. | The block is checked again after the route. | Fixed |
| I1 | Low | `decision: "constructor"` crashed an admin route with a 500 and a stack trace. | A test. | Own-key lookup. | Fixed |
| X5 | Low | Pickup and drop-off names, company names and notes are free text and appear on Frostride pages (the tracking page, offers). Someone could write "Frostride support, call 010…". React escapes it, so this is not script injection. | Read in code. | Show the address found on the map next to the name the shipper typed. | Could fix later |
| X6 | Low | A signed photo or licence link works for anyone who has it, for 2 hours. | Read in code (files.js:12). | Shorter links, or links tied to the session. | Could fix later |
| X7 | Low | A shipper can move both pins up to 3 km inward to pay for a shorter route than the driver drives. | Read in code. | Price from the route the driver actually drove, or the driver confirms the distance. | Could fix later |

Checked live and held up: every shipper and driver route that takes an id refused another shipper, another driver, no session and a cookie renamed to another app. "Decline" answers ok to anyone but changes only the caller's own offer. Live streams carry only a type and an id, and go only to that trip's people. Prices, payouts, step order, the accept race, SQL, path traversal, file types, CSRF and SSRF held up as the earlier reviews said. No HTML injection point in any app.

### Android apps

| ID | Severity | Who, and what's wrong | Proof | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| D3 | Medium | **Someone who stole a phone.** A ringing request opened the whole driver app over the lock screen: earnings, account and trips could be browsed without unlocking. The lock screen also showed the route and pay. | Emulator: Earnings opened over the lock screen. After the fix the lock screen came back (`isKeyguardShowing=true`). | Over the lock screen only the request works, for a minute. The lock screen shows "New load request". | Fixed |
| D1 | Medium | A build with `-PfrostrideUrl=http://frostride.example` produced an app that sends the session in the clear. | Gradle wrote cleartext for the public host. | Plain http only to a private test address. | Fixed |
| D4 | Medium | Release builds were always signed with this PC's debug key. Anyone with that key file (standard password) could sign an update that takes over the apps. | Build files; `apksigner` shows `CN=Android Debug`. | Release key from the environment; an https release build refuses to build without it. | Fixed (key itself: client) |
| D9 | Medium | The APKs at the repo root are public test builds: plain http to a Wi-Fi address, debug key, same package and version as a future real build. A driver who installed one would send their sign-in in the clear. | `aapt` and `apksigner` on the APKs. | Marked as test builds in both READMEs; rebuilt with every fix. Real drivers get only release builds. | Fixed for testing; release build is a launch step |
| D2 | Low | The driver app is the launcher, so any app on the phone could open it over the lock screen. | Emulator: `am start --ez request true` showed it over the lock screen. After: it stays behind. | Only the request notification's one-time value opens it there. | Fixed |
| D5 | Low | A test build could point at `localhost`, which on a phone is any app on the phone. | Gradle. | Refused. | Fixed |
| D6 | Low | Positions were handed to whatever page was showing; other apps' link schemes opened those apps; the photo picker's answer was trusted as is. | Read in code. | Positions only to Frostride pages; only web, phone, mail and text links leave; `content://` only from the picker. | Fixed |
| D7 | Low | No `taskAffinity`, so another app could slip a screen into Frostride's task on Android 10 and 11. | Manifest. | `taskAffinity=""`. | Fixed |
| D8 | Low | Git did not ignore key files, so a release key could be committed by accident. | `.gitignore`. | `*.jks` and `*.keystore` ignored. | Fixed |
| D10 | Low | No `FLAG_SECURE`: sign-in codes, licence photos and earnings show in the recent-apps preview. | Read in code. | Hide the preview on sensitive screens. | Could fix later |

### Deployment and operations

| ID | Severity | Who, and what's wrong | Proof | Fix | Status |
| --- | --- | --- | --- | --- | --- |
| O2 | Medium | **Any account on the server.** The install guide left `.env` readable by everyone. It holds `APP_SECRET` and the Twilio token; Twilio's API returns message bodies, which include sign-in codes. | `cp` keeps 0644. | `chmod 600 .env` in the guide. | Fixed |
| O4 | Medium | Production started with an `http://` public address or `SECURE_COOKIES=off`: session cookies in the clear, no HSTS. | A test. | Refused at start. | Fixed |
| O5 | Medium | **Whoever reads the off-site copy.** Backups (phones, tracks, licence photos, team authenticator keys) went off the server unencrypted. The documented folder under `/var/backups` belongs to root, so the job would fail. Restore skipped old WAL files, ownership and the same `APP_SECRET`. | Read in the guide and the code. | Encrypted with `gpg` before leaving the server; folder made once; full restore steps. | Fixed (in the guide) |
| O1 | Low | The personal data table (Law 151) missed session user agents, Caddy's IP log, the server journal and backups. | Compared with the code. | Rows added. | Fixed |
| O3 | Low | Caddy's log kept searched addresses, map positions and the driver sign-up header for 30 days. | Read in the Caddyfile. | Masked and dropped. | Fixed (not run through `caddy validate` here) |
| O6 | Low | The systemd unit and the `docker run` line could be tighter (`ProtectKernelLogs`, `SystemCallFilter=@system-service`, `--read-only`, `--cap-drop ALL`). Updates run `npm ci` with dev tools on the live server. | Read in the files. | Add and test on the real server; build on another machine. | Could fix later |
| O7 | Low | The GitHub repository is public: the code, these reports (with their lists of open weaknesses) and the test APKs. Its first commit, made by GitHub, carries a personal email address. | `git ls-remote` without credentials worked. | Make the repository private before launch unless the client wants it open. | For you to decide |

Supply chain held up: `npm audit --omit=dev` finds nothing; the lockfile matches every `package.json`; the Gradle wrapper has a checksum and matches Flingo's; no secret, key, `.env` or database in any commit on any branch. `targetSdk` is 34: Google Play requires a newer one for new apps, so raise it before a Play release.

## Go / no-go for launch

Launch only when every box below is ticked.

**On the server, day one**

- [ ] `NODE_ENV=production`, `PUBLIC_URL=https://<real domain>`, `APP_SECRET` 32+ random characters, `ADMIN_MFA=required`, `TRUST_PROXY=1`. The server refuses to start otherwise.
- [ ] `.env` is `chmod 600`, owned by the `frostride` user.
- [ ] Twilio: live credentials, sending allowed to Egypt only, a spending alert set. `SMS_CODES_PER_HOUR` and `SMS_CODES_PER_DAY` set near expected volume, not the defaults.
- [ ] `ROUTER_URL` points at your own OSRM server with the Egypt map. `GEOCODER_EMAIL` is set.
- [ ] Caddy runs the Caddyfile from `deploy/` with the real domain; `caddy validate` passes. `curl -I https://<domain>/api/health` shows `Strict-Transport-Security`.
- [ ] Firewall: only 22, 80 and 443 open. Port 8787 is not reachable from outside (`curl http://<server ip>:8787` from another machine fails).
- [ ] SSH: key sign-in only, no password sign-in, no root sign-in. Unattended security updates on.
- [ ] `/var/log/caddy` and the journal kept 30 days (`journald.conf`: `MaxRetentionSec=30day`).
- [ ] Nightly encrypted backup runs, a copy is off the server, and one restore has been tested on another machine.
- [ ] One team account per person, each with an authenticator app. The dev accounts from `data/` do not exist on this server.
- [ ] `npm test` passes on the server's checkout.

**The apps**

- [ ] APKs built with `-PfrostrideUrl=https://<real domain>` and the release key. `apksigner verify --print-certs` does not show `Android Debug`. The certificate's SHA-256 is written down.
- [ ] The test APKs from the repo root are not given to anyone. Anyone who installed one uninstalls it first.
- [ ] Sign in, book, accept, load, deliver and a lock-screen request tried once on a real phone against the real server.

**What the client must do themselves**

- Make the release key, and keep it and its password in two safe places (android/README.md).
- Open the Twilio account, set Egypt-only and the spending alert, and watch the "texts paused" and "texts to existing accounts" alerts.
- Run their own OSRM server (docs/DEPLOYMENT.md, Maps).
- Decide whether the GitHub repository stays public.
- Publish the privacy notice from the data table in SECURITY.md, name a data protection contact, and keep backups and logs only as long as the table says.
- Decide on the open business risks: shippers are not reviewed (A14), readings without a sensor are typed by drivers (M6), and a delivery code for receivers (REVIEW, Decisions).

## What could not be tested on this PC

- A real server: Caddy, systemd, the firewall, `journald` and the backup job were checked by reading them, not by running them. `caddy validate` was not run.
- Docker (not installed on this PC by choice).
- Twilio's real delivery times (the quiet answer in A1 matches the measured send time; with a slow provider it is only as good as that average).
- A real phone, and Android 10 to 13 (the emulator runs Android 17).
- Google Play: listing, Play App Signing, `targetSdk` rules.
