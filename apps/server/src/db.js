// SQLite storage using Node's built-in driver. One file in DATA_DIR.

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';

export const MIGRATIONS = [
  `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    role TEXT NOT NULL CHECK (role IN ('shipper', 'driver', 'admin')),
    phone TEXT,
    email TEXT,
    name TEXT NOT NULL,
    password_hash TEXT,
    disabled INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE UNIQUE INDEX users_role_phone ON users (role, phone) WHERE phone IS NOT NULL;
  CREATE UNIQUE INDEX users_email ON users (email) WHERE email IS NOT NULL;

  CREATE TABLE shippers (
    user_id TEXT PRIMARY KEY REFERENCES users (id),
    address_label TEXT,
    address_detail TEXT,
    address_lat REAL,
    address_lng REAL,
    invoice_enabled INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE drivers (
    user_id TEXT PRIMARY KEY REFERENCES users (id),
    plate TEXT NOT NULL UNIQUE,
    capacity INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'suspended')),
    review_note TEXT,
    reviewed_at INTEGER,
    reviewed_by TEXT,
    online INTEGER NOT NULL DEFAULT 0,
    last_lat REAL,
    last_lng REAL,
    last_heading REAL,
    last_speed REAL,
    last_accuracy REAL,
    last_seen INTEGER,
    sensor_key_hash TEXT UNIQUE
  );

  CREATE TABLE files (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    path TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE driver_documents (
    driver_id TEXT NOT NULL REFERENCES users (id),
    kind TEXT NOT NULL,
    file_id TEXT NOT NULL REFERENCES files (id),
    created_at INTEGER NOT NULL,
    PRIMARY KEY (driver_id, kind)
  );

  CREATE TABLE otp_codes (
    role TEXT NOT NULL,
    phone TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (role, phone)
  );

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users (id),
    role TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    last_used_at INTEGER NOT NULL,
    user_agent TEXT
  );
  CREATE INDEX sessions_user ON sessions (user_id);

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    updated_by TEXT
  );

  CREATE TABLE trips (
    id TEXT PRIMARY KEY,
    ref TEXT NOT NULL UNIQUE,
    shipper_id TEXT NOT NULL REFERENCES users (id),
    driver_id TEXT REFERENCES users (id),
    status TEXT NOT NULL,
    pickup_label TEXT NOT NULL,
    pickup_detail TEXT,
    pickup_lat REAL NOT NULL,
    pickup_lng REAL NOT NULL,
    dropoff_label TEXT NOT NULL,
    dropoff_detail TEXT,
    dropoff_lat REAL NOT NULL,
    dropoff_lng REAL NOT NULL,
    cargo TEXT NOT NULL,
    pallets INTEGER NOT NULL,
    temp TEXT NOT NULL,
    notes TEXT,
    route_json TEXT NOT NULL,
    distance_km REAL NOT NULL,
    duration_min REAL NOT NULL,
    approach_json TEXT,
    price_base INTEGER NOT NULL,
    price_extra INTEGER NOT NULL,
    price_total INTEGER NOT NULL,
    minimum_applied INTEGER NOT NULL DEFAULT 0,
    driver_pay INTEGER NOT NULL,
    payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'invoice')),
    scheduled INTEGER NOT NULL DEFAULT 0,
    pickup_at INTEGER NOT NULL,
    search_started_at INTEGER,
    created_at INTEGER NOT NULL,
    accepted_at INTEGER,
    arrived_at INTEGER,
    loaded_at INTEGER,
    delivered_at INTEGER,
    cancelled_at INTEGER,
    cancelled_by TEXT,
    expired_at INTEGER,
    pickup_photo TEXT,
    delivery_photo TEXT,
    pickup_temp REAL,
    delivery_temp REAL,
    cash_collected INTEGER NOT NULL DEFAULT 0,
    invoice_paid_at INTEGER,
    share_token TEXT NOT NULL UNIQUE,
    last_alert_at INTEGER
  );
  CREATE INDEX trips_shipper ON trips (shipper_id, created_at);
  CREATE INDEX trips_driver ON trips (driver_id, created_at);
  CREATE INDEX trips_status ON trips (status);

  CREATE TABLE trip_offers (
    trip_id TEXT NOT NULL REFERENCES trips (id),
    driver_id TEXT NOT NULL REFERENCES users (id),
    offered_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    response TEXT,
    PRIMARY KEY (trip_id, driver_id)
  );
  CREATE INDEX trip_offers_driver ON trip_offers (driver_id, expires_at);

  CREATE TABLE temp_readings (
    trip_id TEXT NOT NULL REFERENCES trips (id),
    at INTEGER NOT NULL,
    value REAL NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('sensor', 'driver'))
  );
  CREATE INDEX temp_readings_trip ON temp_readings (trip_id, at);

  CREATE TABLE trip_track (
    trip_id TEXT NOT NULL REFERENCES trips (id),
    at INTEGER NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL
  );
  CREATE INDEX trip_track_trip ON trip_track (trip_id, at);

  CREATE TABLE payouts (
    driver_id TEXT NOT NULL REFERENCES users (id),
    week_start INTEGER NOT NULL,
    amount INTEGER NOT NULL,
    paid_at INTEGER NOT NULL,
    paid_by TEXT NOT NULL,
    PRIMARY KEY (driver_id, week_start)
  );

  CREATE TABLE audit_log (
    at INTEGER NOT NULL,
    actor_id TEXT,
    action TEXT NOT NULL,
    target TEXT,
    data TEXT
  );

  CREATE TABLE geo_cache (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  `,
  // 2: security hardening. Sign-in texts are logged so their limits survive a
  // restart; team accounts get two-step sign-in; indexes for clean-up jobs.
  `
  CREATE TABLE sms_log (
    at INTEGER NOT NULL,
    kind TEXT NOT NULL,
    phone TEXT NOT NULL
  );
  CREATE INDEX sms_log_at ON sms_log (at);
  CREATE INDEX sms_log_phone ON sms_log (phone, at);

  ALTER TABLE users ADD COLUMN totp_secret TEXT;
  ALTER TABLE users ADD COLUMN totp_last_step INTEGER;

  CREATE INDEX trip_track_at ON trip_track (at);
  CREATE INDEX audit_log_at ON audit_log (at);
  CREATE INDEX geo_cache_created ON geo_cache (created_at);
  `,
  // 3: indexes for the busiest queries: the admin trip list, the "is this driver
  // busy" check run on every location ping and in dispatch, and shipper totals.
  `
  CREATE INDEX trips_created ON trips (created_at);
  CREATE INDEX trips_driver_status ON trips (driver_id, status);
  CREATE INDEX trips_shipper_status ON trips (shipper_id, status);
  `,
  // 4: an anchor point per driver, up to 10 minutes old, so the speed check
  // cannot be beaten by many small jumps.
  `
  ALTER TABLE drivers ADD COLUMN anchor_lat REAL;
  ALTER TABLE drivers ADD COLUMN anchor_lng REAL;
  ALTER TABLE drivers ADD COLUMN anchor_at INTEGER;
  `,
  // 5: the daily drop count runs for every online driver on every dispatch pass.
  // Without this it read every audit row of the last 24 hours for each driver.
  `
  CREATE INDEX audit_log_actor ON audit_log (actor_id, action, at);
  `,
  // 6: the shipper app sends a random id with each booking, so a booking sent
  // again after a lost answer finds the first trip instead of making a second.
  `
  ALTER TABLE trips ADD COLUMN request_key TEXT;
  CREATE UNIQUE INDEX trips_request ON trips (shipper_id, request_key) WHERE request_key IS NOT NULL;
  `,
  // 7: the language each person uses the app in, so their texts come in it. People
  // from before had English texts; their app sets it again on its next request.
  `
  ALTER TABLE users ADD COLUMN lang TEXT NOT NULL DEFAULT 'en';
  `,
];

export function openDatabase(dataDir, file = 'frostride.db') {
  let location = ':memory:';
  if (dataDir !== ':memory:') {
    mkdirSync(dataDir, { recursive: true });
    location = path.join(dataDir, file);
  }
  const db = new DatabaseSync(location);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  if (location !== ':memory:') db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;');

  db.exec('CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL)');
  const row = db.prepare('SELECT version FROM schema_version').get();
  let version = row ? row.version : 0;
  if (!row) db.prepare('INSERT INTO schema_version (version) VALUES (0)').run();
  if (version > MIGRATIONS.length) {
    db.close();
    throw new Error(
      `The database in ${dataDir} was upgraded by a newer version of Frostride (schema ${version}; this version knows ${MIGRATIONS.length}). ` +
        'Run the newer version, or restore the backup taken before that upgrade (docs/RELEASING.md).',
    );
  }
  for (; version < MIGRATIONS.length; version++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[version]);
      db.prepare('UPDATE schema_version SET version = ?').run(version + 1);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  const cache = new Map();
  const stmt = (sql) => {
    let s = cache.get(sql);
    if (!s) {
      s = db.prepare(sql);
      cache.set(sql, s);
    }
    return s;
  };

  return {
    raw: db,
    one: (sql, ...args) => stmt(sql).get(...args) ?? null,
    all: (sql, ...args) => stmt(sql).all(...args),
    run: (sql, ...args) => stmt(sql).run(...args),
    tx(fn) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const out = fn();
        db.exec('COMMIT');
        return out;
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    close: () => db.close(),
  };
}
