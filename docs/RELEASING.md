# Releasing

How a new version of Frostride goes out, and how to go back. One version number covers the server, the four web apps and the two Android apps.

## The version number

The version lives in one place: `"version"` in the root `package.json`. Everything reads it from there:

- The server reports it at `/api/health` and in its first log line.
- Each web app shows it under Sign out ("Frostride 1.2.0").
- The Android builds use it as `versionName`. `versionCode` follows from it: 1.2.3 becomes 10203. So keep minor and patch below 100.

A test fails if any `package.json` in the repository disagrees with the root.

Pick the next number like this:

- **Patch** (1.0.1): fixes only.
- **Minor** (1.1.0): new things people can use. Nothing old stops working.
- **Major** (2.0.0): something stops working the old way. For example, an API change that older Android apps cannot handle.

## Before you start

1. CI is green on `main` (GitHub, Actions tab).
2. `CHANGELOG.md` lists everything since the last release under **Unreleased**.
3. You know whether the release has a **migration** (a new entry in `apps/server/src/db.js`). If it does, say so in the changelog. You cannot go back from a migration without the backup taken before it.

## 1. Make the release commit

On your computer, on an up-to-date `main`:

```bash
npm version 1.1.0 --workspaces --include-workspace-root --no-git-tag-version
```

This sets every `package.json` and `package-lock.json` to the new version. Then:

1. In `CHANGELOG.md`, rename **Unreleased** to `[1.1.0] - YYYY-MM-DD`, and add a new empty **Unreleased** above it.
2. `npm test` must pass, including the version check.
3. Commit as "Release 1.1.0", then tag it: `git tag -a v1.1.0 -m "Frostride 1.1.0"`.
4. Push the commit and the tag: `git push && git push origin v1.1.0`. Wait for CI to pass.

## 2. Update the server

Follow **Updating** in [DEPLOYMENT.md](DEPLOYMENT.md). In short:

1. **Take a backup first**, every time, as described under **Backups** in DEPLOYMENT.md. Write down its file name. For a release with a migration, this backup is the only way back.
2. Get the tagged code: `git fetch --tags && git checkout v1.1.0`.
3. Run `npm ci && npm run build`.
4. Restart the service: `systemctl restart frostride`. With Docker, build a new image tagged with the version and replace the container.
5. Migrations run by themselves when the server starts.

Then check:

- `/api/health` shows the new version.
- The admin panel shows it under Sign out.
- A booking gets a price.
- The log has no lines starting with a reference like `[3fa9c2d1]` (an unexpected fault).

Installed phone apps pick up the new web apps by themselves the next time they open. Only the app code is fetched again (about 20 KB); the libraries file keeps its name while their versions stay the same.

## 3. Android apps (only when `android/` changed, or once a year)

The Android apps open the web apps from the server, so most releases do not need new APKs. Build new ones when `android/` changed:

1. Build both with the release key, as in [android/README.md](../android/README.md):

   ```bash
   FROSTRIDE_KEYSTORE=… FROSTRIDE_KEYSTORE_PASSWORD=… FROSTRIDE_KEY_ALIAS=frostride FROSTRIDE_KEY_PASSWORD=… \
     JAVA_HOME=~/.jdks/jbr-21.0.11 ./gradlew assembleRelease --offline -PfrostrideUrl=https://your-domain
   ```

2. Check the version inside each APK: `aapt2 dump badging android/shipper/build/outputs/apk/release/shipper-release.apk | head -1`. The `aapt2` tool is in the Android SDK's build-tools folder.
3. Run `npm run apk-test -- --built` with the Android emulator open. It goes through both apps on screen: sign-up, booking, the load ringing in, every trip step with camera photos, the receipt and the lock-screen ring. Do not hand out an APK that has not passed it.
4. Install it over the current version on a real phone too. Then sign in, accept a load and check that the lock-screen ring works.
5. Give the APKs to drivers and shippers: [client to fill: Play Store listing or direct download page].

The release key never goes into the repository or CI. Losing it means every phone must uninstall the app and install it again.

The APKs at the top of the repository are **test builds** for a development PC. They are not releases.

## Going back

**A release without a migration:**

1. `git checkout v1.0.0` (the previous tag).
2. Run `npm ci && npm run build`, then restart the service.

The database is untouched.

**A release with a migration:** the older code refuses to start on the upgraded database, and its log says why. To go back:

1. Stop the service.
2. Restore the backup taken just before the upgrade (the "Restore" steps under **Backups** in DEPLOYMENT.md).
3. Check out the previous tag, then build and start as above.

Bookings, positions and photos made since the upgrade are lost. So prefer a quick fix release (a patch) over going back whenever you can.

## After the release

- Tell drivers and shippers about anything they will notice. The changelog's first sections are written for them.
- Keep the backup from before the release for at least 30 days.
