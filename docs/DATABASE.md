# Database

SQLite, one file at `DATA_DIR/frostride.db`, opened with Node's built-in driver in WAL mode with foreign keys on. The schema is created and upgraded by numbered migrations in `apps/server/src/db.js` when the server starts. All times are milliseconds since 1970 (UTC). Money is whole Egyptian pounds.

## Entity relationships

Key columns only; `apps/server/src/db.js` has every column.

```mermaid
erDiagram
  users ||--o| shippers : "is a"
  users ||--o| drivers : "is a"
  users ||--o{ sessions : "signs in with"
  users ||--o{ driver_documents : "uploads (drivers)"
  driver_documents }o--|| files : "stored as"
  users ||--o{ trips : "books (shipper)"
  users ||--o{ trips : "drives (driver)"
  trips ||--o{ trip_offers : "offered as"
  users ||--o{ trip_offers : receives
  trips ||--o{ temp_readings : records
  trips ||--o{ trip_track : records
  trips }o..o| files : "photos (by id, no foreign key)"
  users ||--o{ payouts : "is settled in"
  users ||..o{ audit_log : "acts in (by id, no foreign key)"

  users {
    text id PK
    text role "shipper | driver | admin"
    text phone "unique per role"
    text email "admins, unique"
    text name
    text password_hash "admins, scrypt"
    text totp_secret "admins, authenticator key"
    int totp_last_step "blocks code reuse"
    int disabled
    int created_at
  }
  shippers {
    text user_id PK, FK
    text address_label
    real address_lat
    real address_lng
    int invoice_enabled
  }
  drivers {
    text user_id PK, FK
    text plate UK
    int capacity "pallets"
    text status "pending | approved | rejected | suspended"
    text review_note
    int online
    real last_lat
    real last_lng
    int last_seen
    real anchor_lat "speed check, up to 10 min old"
    real anchor_lng
    int anchor_at
    text sensor_key_hash UK
  }
  driver_documents {
    text driver_id PK, FK
    text kind PK "license | truck"
    text file_id FK
  }
  files {
    text id PK
    text owner_id
    text kind
    text mime
    int size
    text path
  }
  otp_codes {
    text role PK
    text phone PK
    text code_hash "HMAC"
    int attempts
    int expires_at
  }
  sessions {
    text token_hash PK "SHA-256"
    text user_id FK
    text role
    int created_at "ends 90 days after (team 12 h)"
    int expires_at
  }
  trips {
    text id PK
    text ref UK "FR-123456"
    text shipper_id FK
    text driver_id FK
    text status
    text pickup_label
    real pickup_lat
    text dropoff_label
    real dropoff_lat
    text cargo
    int pallets
    text temp "frozen | chilled | cool"
    text route_json
    real distance_km
    int price_total
    int driver_pay
    text payment_method "cash | invoice"
    int pickup_at
    text share_token UK
    text request_key "booking id, unique per shipper"
  }
  trip_offers {
    text trip_id PK, FK
    text driver_id PK, FK
    int expires_at
    text response
  }
  temp_readings {
    text trip_id FK
    int at
    real value
    text source "sensor | driver"
  }
  trip_track {
    text trip_id FK
    int at
    real lat
    real lng
  }
  payouts {
    text driver_id PK, FK
    int week_start PK
    int amount
    int paid_at
  }
  settings {
    text key PK
    text value "JSON"
  }
  audit_log {
    int at
    text actor_id
    text action
    text target
  }
  geo_cache {
    text key PK
    text value
    int created_at
  }
  sms_log {
    int at
    text kind "code | code:new | code:wrong"
    text phone
  }
```

## Tables

| Table | Holds | Notes |
| --- | --- | --- |
| `users` | Every account: shippers (company name), drivers, team members | Phone unique per role; email unique for admins. `disabled` closes or blocks an account. Team accounts hold a scrypt password hash and an authenticator key. |
| `shippers` | Company details | Usual pickup address, whether invoice payment is allowed. |
| `drivers` | Truck and review state, last known position | `status` drives what the driver may do. Sensor key stored only as a SHA-256 hash. |
| `driver_documents` | The two document photos per driver | Points to `files`. |
| `files` | Every uploaded image | Files live in `DATA_DIR/uploads` under random names; served only through signed links. |
| `otp_codes` | The current sign-in code per phone and app | Only an HMAC of the code is stored; 5 minutes, 5 tries. |
| `sessions` | Signed-in devices | Only a SHA-256 of the cookie token is stored. Phones: 60 days from last use (sliding), and at most 90 days after sign-in. Team: 12 hours from sign-in, not sliding. |
| `settings` | Pricing (`pricing` key) | Changed from the admin panel; every change is audited. |
| `trips` | Every booking and its whole life | Route geometry, distance, price and driver pay are fixed at booking. Step times, readings, photos, cash and invoice state. `request_key` is the id the shipper app sends with a booking, so a booking sent again finds the first trip. |
| `trip_offers` | Which drivers saw a load and what they did | One row per trip and driver; drives the 20-second offers. |
| `temp_readings` | Temperature readings per trip | From the driver (loading, delivery) or a sensor. |
| `trip_track` | Truck positions during a trip | One point every 20 seconds at most. |
| `payouts` | Settled driver weeks | Amount is earnings minus cash the driver kept. |
| `audit_log` | Team actions and driver drops | Driver approve, reject, suspend and reinstate; sensor keys; payouts; invoice payment on or off; invoices marked paid (`shipper.invoices_paid`, with the amount); shipper block and unblock; pricing; team cancellations; driver drops (`trip.abandon`, also counted for the daily drop limit). From the command line: team account resets (`admin.credentials`) and cleared sign-in limits (`signin.limits_cleared`). |
| `geo_cache` | Address and route lookups | 7 to 30 days; keeps the map services' load and cost down. |
| `sms_log` | Sign-in codes texted, and wrong codes entered, per number | `code` = a text to a number with an account, `code:new` = a text to a new number (written before sending, removed if the send fails), `code:wrong` = a wrong code entered. Only `code:new` counts toward the platform-wide limit; every number has its own daily caps for texts and wrong codes. Kept 30 days. |
| `schema_version` | The number of the last migration run | Migrations run in order at start, each in a transaction. |

## Indexes

Besides the primary keys and unique columns: trips by shipper and by driver (each with creation time, and each with status), by status, and by creation time; one booking id per shipper (`shipper_id, request_key`, unique); offers by driver; readings and track points by trip; sessions by user (`sessions_user`); texts by time and by phone; audit entries by actor, action and time (for the daily drop count); and the time columns the clean-up deletes by.

## Migrations

Each migration in `apps/server/src/db.js` runs once, in order, in its own transaction, and `schema_version` records the last one run:

1. The first schema: every table above except `sms_log` and `schema_version` (made before the migrations run), with their first indexes.
2. Security hardening: `sms_log` with indexes by time and by phone; `users.totp_secret` and `users.totp_last_step` for the team's authenticator codes; time indexes on `trip_track`, `audit_log` and `geo_cache` for the clean-up.
3. Indexes for the busiest queries: trips by creation time, by driver and status, and by shipper and status.
4. `drivers.anchor_lat`, `anchor_lng` and `anchor_at`: a point up to 10 minutes old for the speed check.
5. Index on `audit_log (actor_id, action, at)`, for the daily drop count that dispatch runs for every online driver.
6. `trips.request_key`, with a unique index on `(shipper_id, request_key)`, so a booking sent again finds the first trip.

The server refuses to start on a database made by a newer release (a schema version higher than it knows). Run the newer release, or restore the backup taken before that upgrade (see [RELEASING.md](RELEASING.md)).

## Trip status values

`scheduled` → `searching` → `accepted` → `at_pickup` → `on_road` → `delivered`, with `cancelled` and `expired` as other ends. See [FLOWS.md](FLOWS.md).

## Retention

The server cleans up by itself:

| Data | Kept | Setting |
| --- | --- | --- |
| Truck GPS points (`trip_track`) | 180 days | `KEEP_TRACKS_DAYS` |
| Team action log (`audit_log`) | 365 days | `KEEP_LOGS_DAYS` |
| Sign-in text log (`sms_log`) | 30 days | fixed |
| Map lookups (`geo_cache`) | 30 days | fixed |
| Sessions, sign-in codes | until they expire | fixed |

Trips, receipts, readings and photos are kept, because they are the shipper's proof of delivery and the company's tax record. Decide with the client's accountant how long these must stay, and whether people who close their account should have their name and phone removed from old trips (see `SECURITY.md`, privacy).
