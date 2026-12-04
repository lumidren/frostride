# Changelog

Every release of Frostride: the server, the four web apps and the two Android apps share one version number, set in the root `package.json` ([docs/RELEASING.md](docs/RELEASING.md)).

Each entry says what changed for shippers, drivers and the Frostride team, then what changed for whoever runs the server. Migrations run by themselves when the server starts; the entry names them because a release with a migration cannot be rolled back without the backup taken before it.

## [Unreleased]

### For shippers and drivers
- **Arabic.** Both apps open in Arabic, laid out from right to left, in short Egyptian Arabic. A button on the sign-in screen and in Account switches to English (and back); the phone remembers it.
- Text messages (sign-in codes, truck on the way, delivered, temperature alerts, documents approved) come in the language of your app. Error messages too.
- Place search shows Arabic names when the app is in Arabic.
- The Android apps' own screens (Connecting, no connection) and the driver's ringing and online notifications follow the app's language.

### For the website
- An Arabic page at `/ar/`, linked both ways with the English page.

### For whoever runs the server
- `npm run apk-test` runs in Arabic by default (`--lang en` for English); both passed all 13 steps on the emulator. The APKs at the top of the repository are rebuilt with the Arabic Android screens.
- `/ar` without the slash redirects to `/ar/`.
- Migration 7: `users.lang`, the language of each person's app (English for everyone from before, until their app next sends a request).
- The admin panel stays in English.

## [1.0.0] - not released yet

The first release. Everything below is in it.

### For shippers
- Sign in with a code by text message. Book a refrigerated truck with a live price from the road distance, the temperature and the pallets. Pay cash to the driver, or by invoice once the team allows it.
- Follow the truck on the map until delivery, with the cargo temperature from the truck's sensor or the driver's readings. A tracking link to share. A receipt with photos, temperatures and where the readings came from.
- A booking sent twice (a lost answer, a second tap) books one truck, not two.

### For drivers
- Sign up with licence photos; the team approves. Go online, get offers that ring even with the screen off (Android app), accept, and step through arrived, loaded and delivered with a photo and a temperature at each end.
- Weekly earnings from Saturday to Saturday, Cairo time, with cash kept and what is owed.
- A step sent again after a lost answer succeeds without being done twice.

### For the Frostride team
- Admin panel: live and past trips with the GPS track, driver review and suspension, sensor keys, shippers, invoices, weekly payouts and prices. Sign-in with an authenticator code.
- "Invoices paid" marks only the amount the dialog showed.
- Times and days show in Cairo time on every device.

### For whoever runs the server
- One Node.js server with SQLite (built into Node 24), no runtime dependencies. Hosts the API and all four apps. Docker or Linux with Caddy (docs/DEPLOYMENT.md).
- Two security reviews and a pre-launch security review: every High and Medium finding fixed with a test (docs/SECURITY.md, docs/SECURITY-PRELAUNCH.md). Production refuses to start without https, secure cookies, an app secret and authenticator sign-in for the team.
- An engineering review (docs/ENGINEERING.md): CI, a release process, pay weeks correct across daylight-saving changes, an index that keeps dispatch fast, a reference on every server fault, and one version everywhere.
- Migrations 1 to 6. The server refuses a database made by a newer release.
- Android: two Kotlin apps around the web apps, built offline with Gradle 8.10.2. The APKs at the top of the repository are test builds for a development PC; build launch APKs with the release key (android/README.md).
- The apps never show a blank page: a Connecting screen while loading, a clear message when the server does not answer within 12 seconds, and an "Update Android System WebView" screen on phones whose WebView is too old. Test builds take the PC's address on that screen, so a new Wi-Fi needs no rebuild.
- With the phone keyboard open, the tab bar steps aside, so the Book truck and Confirm buttons stay in view and a tap on them lands.
- `npm run apk-test` goes through both APKs on the Android emulator, from sign-up to the receipt and the lock-screen ring, with a screenshot of every step.
