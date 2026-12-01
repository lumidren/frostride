# Database

SQLite, one file at `DATA_DIR/frostride.db`, opened with Node's built-in driver in WAL mode with foreign keys on. The schema is created and upgraded by numbered migrations in `apps/server/src/db.js` when the server starts. All times are milliseconds since 1970 (UTC). Money is whole Egyptian pounds.

## Entity relationships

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
    text kind "code or code:new"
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
| `sessions` | Signed-in devices | Only a SHA-256 of the cookie token is stored. 60 days for phones (sliding), 12 hours for the team. |
| `settings` | Pricing (`pricing` key) | Changed from the admin panel; every change is audited. |
| `trips` | Every booking and its whole life | Route geometry, distance, price and driver pay are fixed at booking. Step times, readings, photos, cash and invoice state. |
| `trip_offers` | Which drivers saw a load and what they did | One row per trip and driver; drives the 20-second offers. |
| `temp_readings` | Temperature readings per trip | From the driver (loading, delivery) or a sensor. |
| `trip_track` | Truck positions during a trip | One point every 20 seconds at most. |
| `payouts` | Settled driver weeks | Amount is earnings minus cash the driver kept. |
| `audit_log` | Team actions and driver drops | Approvals, rejections, suspensions, sensor keys, payouts, invoice changes, pricing, cancellations. |
| `geo_cache` | Address and route lookups | 7 to 30 days; keeps the map services' load and cost down. |
| `sms_log` | Sign-in codes texted, and wrong codes entered, per number | `code` = a text to a number with an account, `code:new` = a text to a new number (written before sending, removed if the send fails), `code:wrong` = a wrong code entered. Only `code:new` counts toward the platform-wide limit; every number has its own daily caps for texts and wrong codes. Kept 30 days. |
| `schema_version` | The number of the last migration run | Migrations run in order at start, each in a transaction. |

## Indexes

Besides the primary keys and unique columns: trips by shipper and by driver (each with creation time, and each with status), by status, and by creation time; offers by driver; readings and track points by trip; sessions by token hash; texts by time and by phone; and the time columns the clean-up deletes by.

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
