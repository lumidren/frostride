// The database file: upgrades from an older release, refusing a newer one, and
// the indexes behind the queries that run on every dispatch pass.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { MIGRATIONS, openDatabase } from '../src/db.js';

/** A database file as an older release left it: the first `version` migrations, plus some rows. */
function olderDatabase(t, version) {
  const dir = mkdtempSync(path.join(tmpdir(), 'frostride-db-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }));
  const raw = new DatabaseSync(path.join(dir, 'frostride.db'));
  raw.exec('CREATE TABLE schema_version (version INTEGER NOT NULL)');
  for (const sql of MIGRATIONS.slice(0, version)) raw.exec(sql);
  raw.prepare('INSERT INTO schema_version (version) VALUES (?)').run(version);
  raw.prepare("INSERT INTO users (id, role, name, phone, created_at) VALUES ('d1', 'driver', 'Hany Adel', '01011112222', 1)").run();
  raw.prepare("INSERT INTO drivers (user_id, plate, capacity, status, online) VALUES ('d1', 'ABC123', 12, 'approved', 0)").run();
  raw.prepare("INSERT INTO audit_log (at, actor_id, action, target) VALUES (1, 'd1', 'trip.abandon', 't1')").run();
  raw.close();
  return dir;
}

test('ENG-3: a database from the release before the security review upgrades and keeps its rows', (t) => {
  const dir = olderDatabase(t, 3);
  const db = openDatabase(dir);
  try {
    assert.equal(db.one('SELECT version FROM schema_version').version, MIGRATIONS.length);
    assert.equal(db.one("SELECT name FROM users WHERE id = 'd1'").name, 'Hany Adel');
    assert.equal(db.one("SELECT plate, anchor_at FROM drivers WHERE user_id = 'd1'").plate, 'ABC123');
    assert.equal(db.one('SELECT COUNT(*) AS n FROM audit_log').n, 1);
  } finally {
    db.close();
  }
  // Opening it again changes nothing.
  const again = openDatabase(dir);
  assert.equal(again.one('SELECT version FROM schema_version').version, MIGRATIONS.length);
  again.close();
});

test('ENG-3: a database made by a newer release is refused, not used half-understood', (t) => {
  const dir = olderDatabase(t, MIGRATIONS.length);
  const raw = new DatabaseSync(path.join(dir, 'frostride.db'));
  raw.prepare('UPDATE schema_version SET version = ?').run(MIGRATIONS.length + 1);
  raw.close();
  assert.throws(() => openDatabase(dir), /newer version of Frostride/);
});

test('ENG-2: the daily drop count reads one driver\'s rows through an index, not the whole day', () => {
  const db = openDatabase(':memory:');
  // The same filter as the dispatch query and the accept/online checks in service.js.
  const plan = db
    .all("EXPLAIN QUERY PLAN SELECT COUNT(*) AS n FROM audit_log a WHERE a.actor_id = ? AND a.action = 'trip.abandon' AND a.at > ?", 'd1', 0)
    .map((r) => r.detail)
    .join(' | ');
  assert.match(plan, /INDEX \w+ \(actor_id=\? AND action=\? AND at>\?\)/, plan);
  db.close();
});
