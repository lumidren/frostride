# 8. One version number for everything

Accepted, 2026-12-02 (engineering review, ENG-14).

## Context

The version was typed in five places and they disagreed: the server said 1.0.0, the apps 0.1.0, and each APK had its own number. When a customer reports a problem, support needs to know which version they have.

## Decision

The root `package.json` holds the version. The server, the web apps (shown under Sign out) and both Android builds read it from there. The Android `versionCode` is worked out from it. A test fails if any `package.json` disagrees. The release steps are in [RELEASING.md](../RELEASING.md).

## Consequences

- One `npm version` command sets it everywhere.
- The server and the web apps always ship together, from the same tag.
