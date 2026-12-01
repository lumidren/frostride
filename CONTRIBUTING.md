# Contributing

How to work on Frostride without breaking it. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) first for the map of the code.

## Set up

You need Node.js 24 (the version is in `.nvmrc`). Node 22.13 is the oldest that works; npm refuses anything older.

```bash
npm ci          # installs exactly what package-lock.json says
npm run dev     # server on 8787; shipper 5301, driver 5302, admin 5303, site 5304
```

- **Sign-in codes:** in development they are printed in the server output instead of texted.
- **Team account for the admin panel:** `npm run admin:create -- --email you@example.com --name "You" --no-mfa` (`--no-mfa` only on your own computer).
- **Data:** the database and photos are in `data/`, which git ignores. Delete the folder to start again.

The server restarts by itself when a server or shared file changes, and the apps reload in the browser.

## Before you send a change

```bash
npm test         # every test: shared rules and the server, end to end
npm run build    # all four apps
```

CI runs both on Node 22.13 and 24, on a machine whose clock is in UTC. To see what CI sees: `TZ=UTC npm test`.

Coverage, to see which lines no test runs:

```bash
cd apps/server && node --test --experimental-test-coverage --test-coverage-include='src/**' test/*.test.js
```

## Rules for changes

- **A fix comes with a test that fails without it.** Write the test first, watch it fail for the right reason, then fix. Name it after the finding (`ENG-7: …`) when there is one.
- **A refactor changes no behaviour.** The tests pass before and after, unchanged.
- **One change per commit.** The message says what changed and why, in plain words.
- **No new dependencies without the owner's yes.** The server has no runtime dependencies on purpose ([decision 1](docs/decisions/0001-sqlite-in-node.md)). Node has most of what you need.
- **Anything users notice** goes in `CHANGELOG.md` under Unreleased.
- **Cairo time:** show times through `formatTime`, `formatDay` and friends in `packages/data/src/format.js`; they format in Cairo time on every device. Pay weeks use `weekStart` / `nextWeek` / `previousWeek`, never `± 7 × 24 hours`.
- **Money is whole pounds**, stored as integers. Round once, at the end.

## Common changes

**A new API route.** Add it in `apps/server/src/app.js` with the role check (`need(ctx, 'shipper')` and so on). Put the work in `service.js`. Then:

- add the route to [docs/API.md](docs/API.md);
- write a test that covers it, including someone who must not call it (admin routes are listed in the "every admin route needs an admin session" test).

**A database change.** Add a new entry at the end of `MIGRATIONS` in `apps/server/src/db.js`, with a comment saying why. Never edit an entry that has shipped: servers that already ran it will not run it again. Then:

- list it in [docs/DATABASE.md](docs/DATABASE.md) and in the changelog;
- check the upgrade test in `apps/server/test/db.test.js` still passes.

A busy query needs an index: SQLite blocks the server while it works.

**A diagram.** Edit the Mermaid block in `docs/*.md`, run `npm run figures`, open http://localhost:5310 and wait for "done". It writes the PNG and SVG copies in `docs/figures`.

**The Android apps.** See [android/README.md](android/README.md). Gradle and the Android emulator are both heavy, so stop Gradle (`./gradlew --stop`) before starting the emulator.

## What never goes in the repository

- `.env`
- anything in `data/`
- keystores (`*.jks`, `*.keystore`)
- real phone numbers or customer data in tests (use made-up numbers like the existing tests)

To report a security problem, see [docs/SECURITY.md](docs/SECURITY.md).

## Releases

See [docs/RELEASING.md](docs/RELEASING.md).
