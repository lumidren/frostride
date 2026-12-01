# Frostride for Android

Two apps, built from one Gradle project:

| App | Module | Package | Opens |
| --- | --- | --- | --- |
| Frostride | `shipper` | `com.lumidren.frostride.shipper` | `<server>/shipper/` |
| Frostride Driver | `driver` | `com.lumidren.frostride.driver` | `<server>/driver/` |

The ready-to-install APKs are at the top of the repository: `Frostride-1.0.0.apk` and `Frostride-Driver-1.0.0.apk`. The ones there now open `http://10.106.68.177:8787`, a development PC on its Wi-Fi. Build them again for your own server (below).

| Request rings | Over the lock screen | Camera photo | No connection |
| --- | --- | --- | --- |
| ![](../docs/android/ring-heads-up.png) | ![](../docs/android/request-over-lock-screen.png) | ![](../docs/android/camera-photo.png) | ![](../docs/android/no-connection.png) |

## How they work

Each app is a small Kotlin shell around a WebView that loads the live pages from the server. A change to the screens reaches every phone at the next launch, with no new APK. The shell adds what a browser tab cannot do:

- **Sign-in kept** between launches (the session cookie is saved when the app goes to the background).
- **Links:** other sites open in the browser, phone numbers in the dialer, nothing else leaves the app.
- **Back button:** closes an open sheet or dialog first, then goes back in the app. It quits only from the home tab.
- **No connection:** a plain screen with "Try again", never a browser error page.
- **Photos:** the pickup and delivery photos open the camera app directly. It writes into a private file of the app, so no storage permission is needed.
- **Location from the phone itself:** "My location" in the shipper app, and the driver's GPS. A WebView only shares the location with https pages, and the apps must also work on a plain-http test server.
- **White status bar** with dark icons, as in the web apps.

The driver app also has a **foreground service**. It runs while the driver is online or on a trip, with a quiet "You're online" or "On a trip" notification:

- It sends GPS positions every 10 s, or after 100 m, also with the screen off or the app in the background. A browser stops at both.
- It keeps the live connection to the server. A new request rings until it is opened or runs out, as a heads-up notification, or full screen over the lock screen.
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

`-PfrostrideUrl` is the server's origin, with no path. Without it, the build uses `PUBLIC_URL` from the repository's `.env`, which is the production address. There is no built-in default on purpose: an app pointing at a domain Frostride does not own would hand that domain the drivers' sessions. Plain `http://` is allowed only for the one address given, for test builds.

For a new version, raise `versionCode` and `versionName` in both `build.gradle.kts` files.

## Try them on a phone or the emulator

```sh
npm run build
npm run phone                # a phone on the same Wi-Fi as this PC
npm run phone -- --emulator  # the Android emulator (the PC is 10.0.2.2 there)
```

`npm run phone` runs the server with the built apps on it, as in production. It prints the address to build the APKs with. Sign-in codes appear in its output; development servers do not send texts.

## Release key (not made yet)

The APKs are signed with this PC's debug key so they install straight away. Before the apps go to Google Play, or to many phones that will need updates, make a release key. Android only lets an app be updated by one signed with the same key, so keep the key and its password safe and backed up. Losing them means drivers must uninstall and reinstall.

```sh
keytool -genkeypair -v -keystore frostride-release.jks -alias frostride -keyalg RSA -keysize 4096 -validity 10000
```

Then add a `signingConfigs` entry to both `build.gradle.kts` files that reads the keystore path and password from environment variables, never from git, and use it for `release`. Google Play can also hold the key for you (Play App Signing).

## Tested

On the emulator (`Medium_Phone_API_37.0`) against the local server, on 1 December 2026:

- Sign-in with a code from the server log, for both apps. The sign-in survives closing the app.
- Shipper: My location (permission asked once), address search, quote, booking, back button on a sheet and on a trip page.
- Driver: going online asks for the location and the notifications; the service starts and positions reach the server.
- A request rang as a heads-up notification while the shipper app was in front. Accept, the pickup approach, Arrived, Loaded with a camera photo and a reading, Delivered with a photo, a reading and the cash box. The service notification switched between "You're online" and "On a trip" by itself.
- With the screen locked: positions kept arriving (the trip track grew), and a new request woke the phone and showed over the lock screen with its 20 s countdown.
- Going offline stopped the service and removed its notification.
- With the server down: the No connection screen, then Try again.

Not tested: a real phone, Android 10 to 13 (the emulator runs Android 17), battery use over a full day, and phone makers that close background apps harder than Android does.
