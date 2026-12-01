# 3. Android apps are thin shells around the web apps

Accepted, 2026-12-01.

## Context

Drivers must share their position and hear new loads with the screen off. A browser cannot do either. Writing the apps twice, once for the web and once for Android, would double the work for every change.

## Decision

Two small Kotlin apps open the shipper and driver web apps in a WebView. They add only what a browser cannot do:

- the driver app sends GPS in the background,
- it rings for a new load, over the lock screen,
- both handle photos and phone links.

They use no libraries and build offline with Gradle.

## Consequences

- Most releases need no new APK: the phones load the new web app from the server.
- The bridge between the page and Kotlin is an attack surface. It accepts calls only from the server's own origin, and a one-time token guards the lock screen (docs/SECURITY-PRELAUNCH.md).
- Each app is tied to one server address at build time. A test APK for a development PC is not a release.
