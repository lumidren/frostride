# 4. OpenStreetMap for maps, search and road routes

Accepted, 2026-12-01.

## Context

The apps need map tiles, address search and road routes in Egypt. Google Maps costs money per request and needs an account and a card. The client asked to keep OpenStreetMap.

## Decision

The apps use OpenStreetMap tiles (Leaflet), Nominatim for search and OSRM for routes. All three URLs are settings.

- The server spaces its requests to the public services as their rules ask. Every user gets a fair turn, and results are cached.
- Address search runs when the shipper presses Enter, not while typing. Nominatim bans search-as-you-type.

## Consequences

- No map bill, but the public servers have usage rules. The public OSRM server is for non-commercial use only. The client must run their own OSRM with the Egypt map before launch (DEPLOYMENT.md, "Maps"). The server prints a warning at start until they do.
- When a public service is down, quotes fail with a clear "Maps are not answering" message, and cached answers still work.
