# 1. SQLite inside Node, no runtime dependencies

Accepted, 2026-12-01.

## Context

Frostride starts with one client in Egypt: tens of trucks, not thousands. The team that runs it is small. Every package the server depends on is something to update and a way in for an attacker.

## Decision

The server uses only Node.js itself. Data is one SQLite file, through `node:sqlite`, which is built into Node 22.13 and newer. The server has no runtime npm packages; only the web apps and the build tools have dependencies.

## Consequences

- Install is `npm ci`, and a backup is one file plus the photo folder (`npm run backup`, made with `VACUUM INTO`).
- One server process holds the database. To grow beyond one machine, the data has to move to a database server. That would be a large change, so it should be planned once the number of live trucks reaches the hundreds.
- SQLite calls block Node while they run, so slow queries stall every user. Busy queries need an index. Engineering finding ENG-2 was such a query.
- `node:sqlite` is still marked experimental in Node 24. The warning is switched off in the npm scripts. Check Node's release notes before moving to a new major Node version.
