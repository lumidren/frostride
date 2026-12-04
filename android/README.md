# Frostride for Android

Two apps, built from one Gradle project:

| App | Module | Package | Opens |
| --- | --- | --- | --- |
| Frostride | `shipper` | `com.lumidren.frostride.shipper` | `<server>/shipper/` |
| Frostride Driver | `driver` | `com.lumidren.frostride.driver` | `<server>/driver/` |

The APKs at the top of the repository, `Frostride-1.0.0.apk` and `Frostride-Driver-1.0.0.apk`, are **test builds**. They need a Frostride server running on a PC on the same Wi-Fi (`npm run phone`, below): there is no public server yet, so on their own they have nothing to open. They start with `http://192.168.1.107:8787`, the address of the PC they were built on. On any other network they show **Can't reach the test server** with the address in a box: type the address `npm run phone` prints and tap Connect, once. They use no encryption and are signed with that PC's debug key, so never give them to real drivers or shippers: on a shared network anyone could read their sign-in. For launch, build them for your https server with the release key (below).

| Request rings | Over the lock screen | Camera photo | No connection |
| --- | --- | --- | --- |
| ![](../docs/android/ring-heads-up.png) | ![](../docs/android/request-over-lock-screen.png) | ![](../docs/android/camera-photo.png) | ![](../docs/android/no-connection.png) |

## How they work

Each app is a small Kotlin shell around a WebView that loads the live pages from the server. A change to the screens reaches every phone at the next launch, with no new APK. The shell adds what a browser tab cannot do:

- **Sign-in kept** between launches (the session cookie is saved when the app goes to the background).
- **Links:** other sites open in the browser, phone numbers in the dialer, nothing else leaves the app. Links to other apps' own schemes do nothing.
- **Back button:** closes an open sheet or dialog first, then goes back in the app. It quits only from the home tab.
- **No connection:** a plain screen with "Try again", never a browser error page.
- **Photos:** the pickup and delivery photos open the camera app directly. It writes into a private file of the app, so no storage permission is needed.
- **Location from the phone itself:** "My location" in the shipper app, and the driver's GPS. A WebView only shares the location with https pages, and the apps must also work on a plain-http test server.
- **White status bar** with dark icons, as in the web apps.

The driver app also has a **foreground service**. It runs while the driver is online or on a trip, with a quiet "You're online" or "On a trip" notification:

- It sends GPS positions every 10 s, or after 100 m, also with the screen off or the app in the background. A browser stops at both.
- It keeps the live connection to the server. A new request rings until it is opened or runs out, as a heads-up notification, or full screen over the lock screen. Over the lock screen only the request works: any other screen asks for the phone to be unlocked, and the lock screen itself shows "New load request" without the route or pay. Only Frostride's own notification can open the app over the lock screen.
- It stops itself when the server says the driver is offline with no trip, or signed out.
- It does not send positions from apps that fake the location. The page then tells the driver to turn that app off.
- It starts only from the app on screen, after the driver allowed the location "while using the app". So it never asks for "Allow all the time", which Android's policy would require an explanation for.

Nothing uses Firebase, Google Play services or any other outside service. There are no libraries beyond Kotlin's own.

## Build

This PC has everything already: JDK `~/.jdks/jbr-21.0.11`, the Android SDK in `%LOCALAPPDATA%\Android\Sdk`, and Gradle 8.10.2 in its cache. The build runs offline in under a minute.

```sh
cd android
JAVA_HOME=~/.jdks/jbr-21.0.11 ./gradlew assembleRelease --offline -PfrostrideUrl=https://your-domain
```

The APKs land in `shipper/build/outputs/apk/release/` and `driver/build/outputs/apk/release/`. Copy them to the repository root as `Frostride-<version>.apk` and `Frostride-Driver-<version>.apk`.

`-PfrostrideUrl` is the server's origin, with no path. Without it, the build uses `PUBLIC_URL` from the repository's `.env`, which is the production address. There is no built-in default on purpose: an app pointing at a domain Frostride does not own would hand that domain the drivers' sessions.

The build refuses two mistakes:

- **Plain `http://`** only works for a test server on a private address (10.x, 172.16-31.x, 192.168.x; the emulator reaches this PC at 10.0.2.2). A public address, `localhost` or `127.x` fails the build.
- **An `https://` release build without the release key** fails. Test builds on a private address may use this PC's debug key.

For a new version, raise `versionCode` and `versionName` in both `build.gradle.kts` files.

## Try them on a phone or the emulator

```sh
npm run build
npm run phone                # a phone on the same Wi-Fi as this PC
npm run phone -- --emulator  # the Android emulator (the PC is 10.0.2.2 there)
```

`npm run phone` runs the server with the built apps on it, as in production. It prints the address to type in the apps (or to build them with). Sign-in codes appear in its output; development servers do not send texts. Windows asks once whether Node may use private networks: allow it, or phones cannot connect.

**What the apps show while connecting.** If the phone's Android System WebView is older than version 109 (2023), an *Update Android System WebView* screen with a button to Google Play, instead of a page it cannot run. Otherwise a *Connecting…* screen until the page loads. If the server does not answer within 12 seconds, or refuses, a release build says *No connection* with *Try again*. A test build says *Can't reach the test server*, shows the address it tried, and lets you type another one (only private Wi-Fi addresses like 192.168.x.x or 10.x.x.x). The app remembers it.

## Test them end to end before giving them to anyone

```sh
npm run build
npm run apk-test               # the APKs at the top of the repository
npm run apk-test -- --built    # the APKs just built in android/*/build
npm run apk-test -- --lang en  # in English (Arabic by default, as the apps open)
```

It needs the Android emulator running. It starts its own server with an empty database, reinstalls both apps (wiping their data) and goes through them on the screen like a person would:
- the "can't reach" screen with no server, then typing the address;
- a new shipper signing up and booking with the keyboard open;
- a new driver signing up with two camera photos and being approved;
- the load ringing in, accept, arrived, loaded and delivered with photos and temperatures;
- the shipper's receipt;
- a new load waking a locked phone.

It saves a screenshot of every step and prints the folder. Run it for every APK you hand out.

## Release key (not made yet)

Android only installs an update signed with the same key as the app already on the phone. So the key decides who can ship Frostride updates for as long as the apps exist.

Make it once, on a trusted computer, before the first APK goes to a real driver:

1. `keytool -genkeypair -v -keystore frostride-release.jks -alias frostride -keyalg RSA -keysize 4096 -validity 10000` (keytool comes with the JDK: `~/.jdks/jbr-21.0.11/bin/keytool`). Use a long random password.
2. Keep `frostride-release.jks` and its password in two safe places (a password manager and an offline copy). Never commit it: git ignores `*.jks` and `*.keystore`, but keep it outside the repository anyway.
3. Build with it:

   ```sh
   cd android
   FROSTRIDE_KEYSTORE=/path/to/frostride-release.jks FROSTRIDE_KEYSTORE_PASSWORD='…' \n   JAVA_HOME=~/.jdks/jbr-21.0.11 ./gradlew assembleRelease --offline -PfrostrideUrl=https://your-domain
   ```

   `FROSTRIDE_KEY_ALIAS` (default `frostride`) and `FROSTRIDE_KEY_PASSWORD` (default: the keystore password) are optional.
4. Check it: `apksigner verify --print-certs <apk>` must not say `CN=Android Debug`. Write the certificate's SHA-256 in `docs/RELEASING.md` and check every later release against it.

What happens to phones when the key changes:

- **From the debug key to the release key** (the first real release): Android refuses the update because the signature differs. Anyone who installed a test build must uninstall it first; they then sign in again with a text code. Give real drivers only release builds and this happens to nobody.
- **If the release key is lost or leaked later:** a lost key means no update can ever reach installed phones; everyone must uninstall and install a new app. A leaked key lets whoever has it ship an "update" that takes over the app's sign-in. Google Play App Signing (Google keeps the signing key; you keep an upload key that can be reset) removes both risks once the apps are on Play.

## Tested

On 4 December 2026, after the Arabic version (roadmap item 3), the root APKs (built for `http://192.168.1.107:8787`) passed all 13 steps of `npm run apk-test` in Arabic, then all 13 again in English (`--lang en`), on the same emulator. In Arabic every label the test looks for comes from the apps' own dictionaries. The run included the Arabic *can't reach the test server* screen, the Arabic sign-in code, the ring over the lock screen, and the receipt.

<p align="center"><img src="../docs/screenshots/apk-test-run-ar.jpg" alt="The 13 steps of npm run apk-test in Arabic on the emulator" width="100%" /></p>

**The apps' own screens and notifications in Arabic.** The *Connecting*, *No connection*, *Can't reach the test server* and *Update Android System WebView* screens, and the driver's *You're online* and ringing *New load request* notifications, follow the language the pages chose (`FrostrideShell.setLanguage`, `Lang.kt`). A fresh install shows them in Arabic, like the pages.

On 2 December 2026, the root APKs on the emulator (`Medium_Phone_API_37.0`, Android System WebView 157) with `npm run apk-test`: all 13 steps passed, twice in a row. Before that, a manual run of the same trip found two problems, both fixed:
- the apps showed a blank white page for minutes when the server was not reachable;
- with the keyboard open, the tab bar covered the step's Confirm button.

The "Update Android System WebView" screen was checked with a build whose minimum was set above the emulator's version; its button opens Google Play.

<p align="center"><img src="../docs/screenshots/apk-test-run.jpg" alt="The 13 steps of npm run apk-test on the emulator" width="100%" /></p>

Earlier, on 1 December 2026, by hand:

- Sign-in with a code from the server log, for both apps. The sign-in survives closing the app.
- Shipper: My location (permission asked once), address search, quote, booking, back button on a sheet and on a trip page.
- Driver: going online asks for the location and the notifications; the service starts and positions reach the server.
- A request rang as a heads-up notification while the shipper app was in front. Accept, the pickup approach, Arrived, Loaded with a camera photo and a reading, Delivered with a photo, a reading and the cash box. The service notification switched between "You're online" and "On a trip" by itself.
- With the screen locked: positions kept arriving (the trip track grew), and a new request woke the phone and showed over the lock screen with its 20 s countdown.
- Going offline stopped the service and removed its notification.
- With the server down: the No connection screen, then Try again.

Not tested: a real phone, Android 10 to 13 (the emulator runs Android 17), battery use over a full day, and phone makers that close background apps harder than Android does.
