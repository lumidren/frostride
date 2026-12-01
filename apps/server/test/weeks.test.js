// Pay weeks run Saturday 00:00 to Saturday 00:00, Cairo time. Egypt moves its
// clocks twice a year (2026: 24 April forward, 30 October back), so a week is
// not always 7 × 24 hours long.

import { test, before, after, mock } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import { weekStart, nextWeek } from '../src/service.js';

const cairo = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', weekday: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const isSaturdayMidnight = (ms) => cairo.format(ms) === 'Saturday 00:00';

test('ENG-4: every hour of 2026 falls in a pay week that starts Saturday 00:00 Cairo time', () => {
  const wrong = [];
  for (let t = Date.UTC(2026, 0, 3); t < Date.UTC(2026, 11, 26); t += 3_600_000) {
    const w = weekStart(t);
    if (!isSaturdayMidnight(w) || !(w <= t && t < nextWeek(w))) wrong.push(new Date(t).toISOString());
  }
  assert.deepEqual(wrong, []);
});

let app;
let base;
let dir;
before(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'frostride-weeks-'));
  const config = loadConfig({ NODE_ENV: 'test', DATA_DIR: dir, APP_SECRET: 'w'.repeat(40), SMS_PROVIDER: 'console', PUBLIC_URL: 'http://localhost:9999' });
  app = createApp({ config, log: { info() {}, warn() {}, error() {}, log() {} } });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => {
  app.close();
  rmSync(dir, { recursive: true, force: true });
});

test('ENG-5: three days after the October clock change, the team sees four whole weeks and can settle each past one', async () => {
  // Sunday 1 November 2026, 12:00 Cairo time.
  mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 10, 1, 10) });
  try {
    const now = Date.now();
    app.db.run("INSERT INTO users (id, role, email, name, password_hash, disabled, created_at) VALUES ('wk-admin', 'admin', 'weeks@example.com', 'Weeks', ?, 0, ?)", hashPassword('a-long-weeks-password'), now);
    app.db.run("INSERT INTO users (id, role, phone, name, created_at) VALUES ('wk-driver', 'driver', '01055554444', 'Week Driver', ?)", now);
    app.db.run("INSERT INTO drivers (user_id, plate, capacity, status) VALUES ('wk-driver', 'WK1234', 12, 'approved')");
    const signin = await fetch(`${base}/api/admin/signin`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'weeks@example.com', password: 'a-long-weeks-password' }) });
    assert.equal(signin.status, 200);
    const cookie = signin.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const call = async (method, url, body) => {
      const res = await fetch(base + url, { method, headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
      return { status: res.status, data: await res.json() };
    };

    const { data } = await call('GET', '/api/admin/drivers/wk-driver');
    const starts = data.driver.weeks.map((w) => w.weekStart);
    assert.deepEqual(starts.map((s) => cairo.format(s)), Array(4).fill('Saturday 00:00'));
    for (let i = 1; i < 4; i++) assert.equal(nextWeek(starts[i]), starts[i - 1], `week ${i} ends where week ${i - 1} starts`);

    for (const start of starts.slice(1)) {
      const r = await call('POST', '/api/admin/drivers/wk-driver/payouts', { weekStart: start });
      assert.equal(r.status, 200, `settling the week of ${new Date(start).toISOString()}: ${JSON.stringify(r.data)}`);
    }
  } finally {
    mock.timers.reset();
  }
});
