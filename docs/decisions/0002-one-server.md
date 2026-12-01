# 2. One server for the API and all four apps

Accepted, 2026-12-01.

## Context

The shipper and driver apps, the admin panel and the brand site are static files once built. They need the API on the same origin for the sign-in cookies to stay strict (`SameSite=Strict`, no cross-site requests).

## Decision

The Node server serves the API and the built apps: `/shipper/`, `/driver/`, `/admin/`, and the site at `/`. Caddy sits in front for HTTPS. In development, Vite proxies `/api` to the server, so the apps still call their own origin.

## Consequences

- One domain, one certificate, one process to watch. The cookies never cross sites.
- Hashed files are cached for a year; `index.html` and the service worker are always checked again. Libraries are in their own file, so a release costs a phone about 20 KB.
- If traffic ever needs a CDN, the static folders can move to one without changing the apps.
