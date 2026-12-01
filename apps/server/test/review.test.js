// Tests for the findings in docs/REVIEW.md. Each one failed on the code
// before its fix. Finding ids (S2, D2, F1...) match the report.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { request } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../src/config.js';
import { openDatabase } from '../src/db.js';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import { haversineKm } from '@frostride/data/geo';

const seg = (marker, payload) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
};
const JPEG = Buffer.concat([Buffer.from('ffd8', 'hex'), seg(0xe0, Buffer.from('4a46494600010100000100010000', 'hex')), seg(0xdb, Buffer.alloc(65)), Buffer.from('ffda000c03010002110311003f00', 'hex'), Buffer.alloc(300, 0x55), Buffer.from('ffd9', 'hex')]);
const PHOTO = `data:image/jpeg;base64,${JPEG.toString('base64')}`;

const serverDir = fileURLToPath(new URL('..', import.meta.url));
const OBOUR = { name: 'Obour Market', detail: 'Obour City', lat: 30.2236, lng: 31.4627 };
const TANTA = { name: 'Tanta', detail: 'Gharbia', lat: 30.7865, lng: 31.0004 };

const fakeGeo = {
  async route(a, b) {
    const points = Array.from({ length: 21 }, (_, i) => [a.lat + ((b.lat - a.lat) * i) / 20, a.lng + ((b.lng - a.lng) * i) / 20]);
    const km = Math.round(haversineKm([a.lat, a.lng], [b.lat, b.lng]) * 1.25 * 10) / 10;
    return { points, km, minutes: Math.round(km) };
  },
  async search() {
    return [OBOUR];
  },
  async reverse(lat, lng) {
    return { name: 'Pinned spot', detail: '', lat, lng };
  },
};

let app;
let base;
let dir;
const logs = [];
const log = { info: (m) => logs.push(String(m)), warn: (m) => logs.push(String(m)), error: (m) => logs.push(String(m)), log: (m) => logs.push(String(m)) };

before(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'frostride-review-'));
  const config = loadConfig({ NODE_ENV: 'test', DATA_DIR: dir, APP_SECRET: 'r'.repeat(40), SMS_PROVIDER: 'console', PUBLIC_URL: 'http://localhost:9999', TRUST_PROXY: '1' });
  config.dispatch.offerSeconds = 2;
  app = createApp({ config, log, geo: fakeGeo });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});

after(() => {
  app.close();
  rmSync(dir, { recursive: true, force: true });
});

let nextIp = 1;
function client(ip = `198.18.0.${nextIp++}`) {
  const jar = new Map();
  const call = async (method, url, body, headers = {}) => {
    const res = await fetch(base + url, {
      method,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), 'x-forwarded-for': ip, ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(';');
      const [k, v] = pair.split('=');
      if (v) jar.set(k, v);
      else jar.delete(k);
    }
    const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  };
  call.ip = ip;
  return call;
}

const lastCode = (phone) => [...app.sms.outbox].reverse().find((m) => m.to === phone && /is your Frostride code/.test(m.body))?.body.slice(0, 6);

async function signUpShipper(phone, name = 'Review Co') {
  const call = client();
  await call('POST', '/api/shipper/code', { phone });
  const v = await call('POST', '/api/shipper/verify', { phone, code: lastCode(phone) });
  const s = await call('POST', '/api/shipper/signup', { signupToken: v.data.signupToken, name });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  return { call, me: s.data.me };
}

async function signUpDriver(phone, plate, at, capacity = 24) {
  const call = client();
  await call('POST', '/api/driver/code', { phone });
  const v = await call('POST', '/api/driver/verify', { phone, code: lastCode(phone) });
  const s = await call(
    'POST',
    '/api/driver/signup',
    { signupToken: v.data.signupToken, name: 'Review Driver', plate, capacity, documents: { license: PHOTO, truck: PHOTO } },
    { 'x-signup-token': v.data.signupToken },
  );
  assert.equal(s.status, 200, JSON.stringify(s.data));
  return { call, me: s.data.me };
}

let adminCall;
async function admin() {
  if (adminCall) return adminCall;
  app.db.run(
    "INSERT OR IGNORE INTO users (id, role, email, name, password_hash, disabled, created_at) VALUES ('review-admin', 'admin', 'review@example.com', 'Review', ?, 0, ?)",
    hashPassword('a-long-review-password'),
    Date.now(),
  );
  adminCall = client();
  const r = await adminCall('POST', '/api/admin/signin', { email: 'review@example.com', password: 'a-long-review-password' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return adminCall;
}

/** An approved driver, online at a place. */
async function onlineDriver(phone, plate, at) {
  const a = await admin();
  const d = await signUpDriver(phone, plate, at);
  await a('POST', `/api/admin/drivers/${d.me.id}/review`, { decision: 'approve' });
  await d.call('POST', '/api/driver/online', { online: true });
  await d.call('POST', '/api/driver/location', at);
  return d;
}

const book = (s, extra = {}) => s.call('POST', '/api/shipper/trips', { pickup: OBOUR, dropoff: TANTA, temp: 'chilled', cargo: 'dairy', pallets: 4, paymentMethod: 'cash', ...extra });

// ---------------------------------------------------------------- security

test('S1: checking admin passwords does not block other requests', async () => {
  await admin();
  const delay = monitorEventLoopDelay({ resolution: 5 });
  delay.enable();
  const answers = await Promise.all([1, 2, 3, 4].map(() => client()('POST', '/api/admin/signin', { email: 'review@example.com', password: 'wrong password' })));
  delay.disable();
  assert.ok(answers.every((r) => r.status === 401));
  const worst = delay.max / 1e6;
  assert.ok(worst < 80, `the server was blocked for ${worst.toFixed(0)} ms at a time`);
});

test('S2: driver sign-up refuses a bad sign-up token before reading the upload', async () => {
  const answer = await new Promise((resolve) => {
    const req = request(`${base}/api/driver/signup`, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': 4 * 1024 * 1024, 'x-signup-token': 'forged.token', 'x-forwarded-for': '198.18.9.9' } }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', () => {});
    req.write(`{"pad":"${'x'.repeat(1024)}`); // the rest of the 4 MB never comes
    setTimeout(() => {
      req.destroy();
      resolve({ status: 'still reading after 1.5 s' });
    }, 1500);
  });
  assert.equal(answer.status, 400);
  assert.match(answer.body, /signup_expired/);
});

test('S3: a full platform text limit still lets registered people sign in', async () => {
  const phone = '01005554301';
  app.db.run("INSERT INTO users (id, role, phone, name, disabled, created_at) VALUES ('s3-driver', 'driver', ?, 'Known Driver', 0, ?)", phone, Date.now());
  app.db.run("INSERT INTO drivers (user_id, plate, capacity, status) VALUES ('s3-driver', 'RVW 4301', 12, 'approved')");
  const saved = app.config.sms.codesPerHour;
  app.config.sms.codesPerHour = 0; // as if strangers had used up the hour
  try {
    assert.equal((await client()('POST', '/api/driver/code', { phone })).status, 200, 'registered number still gets a code');
    const stranger = await client()('POST', '/api/driver/code', { phone: '01005554302' });
    assert.equal(stranger.status, 200, 'the answer does not tell who has an account (PRELAUNCH A1)');
    assert.ok(!app.sms.outbox.some((m) => m.to === '01005554302'), 'new numbers get no text while paused');
  } finally {
    app.config.sms.codesPerHour = saved;
  }
});

test('S4: one shipper cannot use up the shared map lookups', async () => {
  const s = await signUpShipper('01001114401');
  const searches = [];
  for (let i = 0; i < 21; i++) searches.push((await s.call('GET', `/api/shipper/places/search?q=place${i}`)).status);
  assert.deepEqual([searches.slice(0, 20).every((x) => x === 200), searches[20]], [true, 429]);
  const quotes = [];
  for (let i = 0; i < 21; i++) quotes.push((await s.call('POST', '/api/shipper/quote', { pickup: OBOUR, dropoff: { ...TANTA, lat: TANTA.lat + i / 1000 }, temp: 'chilled' })).status);
  assert.deepEqual([quotes.slice(0, 20).every((x) => x === 200), quotes[20]], [true, 429]);
});

test('S5: impossible location jumps are refused, and Loaded needs the truck at the pickup', async () => {
  const s = await signUpShipper('01001114501');
  const d = await onlineDriver('01005554501', 'RVW 4501', { lat: OBOUR.lat, lng: OBOUR.lng });
  const jump = await d.call('POST', '/api/driver/location', { lat: 24.09, lng: 32.9 });
  assert.equal(jump.status, 400, 'Obour to Aswan in a moment');
  assert.equal(jump.data.error.code, 'bad_jump');

  const { data } = await book(s);
  app.service.dispatch();
  assert.equal((await d.call('POST', `/api/driver/trips/${data.trip.id}/accept`)).status, 200);
  assert.equal((await d.call('POST', `/api/driver/trips/${data.trip.id}/arrived`)).status, 200);
  // An hour later the truck is 40 km away, a believable drive, but not at the pickup.
  app.db.run('UPDATE drivers SET last_seen = ?, anchor_at = NULL WHERE user_id = ?', Date.now() - 3_600_000, d.me.id);
  assert.equal((await d.call('POST', '/api/driver/location', { lat: 30.55, lng: 31.2 })).status, 200);
  const loaded = await d.call('POST', `/api/driver/trips/${data.trip.id}/loaded`, { temperature: 4, photo: PHOTO });
  assert.equal(loaded.data.error?.code, 'too_far');
  await (await admin())('POST', `/api/admin/trips/${data.trip.id}/cancel`);
});

test('F6: going online somewhere new does not make the first position look like a jump', async () => {
  const d = await onlineDriver('01005555401', 'RVW 5401', { lat: 30.0626, lng: 31.346 });
  // Two hours later, 25 km away, the driver opens the app and goes online again.
  app.db.run('UPDATE drivers SET last_seen = ?, anchor_at = NULL WHERE user_id = ?', Date.now() - 2 * 3_600_000, d.me.id);
  await d.call('POST', '/api/driver/online', { online: false });
  await d.call('POST', '/api/driver/online', { online: true });
  const seen = app.db.one('SELECT last_seen FROM drivers WHERE user_id = ?', d.me.id).last_seen;
  assert.ok(Date.now() - seen > 3_600_000, 'going online is not a position: the old one stays old');
  const r = await d.call('POST', '/api/driver/location', { lat: OBOUR.lat, lng: OBOUR.lng });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  await d.call('POST', '/api/driver/online', { online: false });
});

test('S10: expected 5xx answers log one line, not a stack trace', async () => {
  // A text the provider refused is an expected 502 (sms_paused, the old example, no longer answers 503).
  const send = app.sms.send;
  app.sms.send = async () => {
    throw new Error('Twilio is down');
  };
  logs.length = 0;
  try {
    assert.equal((await client()('POST', '/api/shipper/code', { phone: '01001114100' })).status, 502);
  } finally {
    app.sms.send = send;
  }
  assert.ok(logs.some((l) => /answered 502 sms_failed/.test(l)), 'the refusal is logged');
  assert.equal(logs.filter((l) => /\n\s+at /.test(l)).length, 0, 'without a stack trace');
});

test('S11: payouts and paid invoices check who they are for, and a week is settled once', async () => {
  const a = await admin();
  const lastWeek = Date.UTC(2026, 10, 20, 22); // Saturday 21 Nov 2026, 00:00 Cairo
  assert.equal((await a('POST', '/api/admin/drivers/no-such-driver/payouts', { weekStart: lastWeek })).status, 404);
  assert.equal((await a('POST', '/api/admin/shippers/no-such-shipper/invoices-paid')).status, 404);
  const d = await signUpDriver('01005554111', 'RVW 4111');
  assert.equal((await a('POST', `/api/admin/drivers/${d.me.id}/payouts`, { weekStart: lastWeek })).status, 200);
  const again = await a('POST', `/api/admin/drivers/${d.me.id}/payouts`, { weekStart: lastWeek });
  assert.equal(again.status, 409);
  assert.equal(app.db.one("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'driver.payout' AND target = ?", d.me.id).n, 1, 'one audit entry');
});

test('S12: a driver name cannot carry a phone number or other text into SMS', async () => {
  const call = client();
  const phone = '01005554121';
  await call('POST', '/api/driver/code', { phone });
  const v = await call('POST', '/api/driver/verify', { phone, code: lastCode(phone) });
  const token = { 'x-signup-token': v.data.signupToken };
  const body = (name) => ({ name, plate: 'RVW 4121', capacity: 8, documents: { license: PHOTO, truck: PHOTO } });
  const bad = await call('POST', '/api/driver/signup', body('Call 0100 000 0000'), token);
  assert.equal(bad.data.error?.code, 'bad_name');
  const arabic = await call('POST', '/api/driver/signup', body('محمود عادل'), token);
  assert.equal(arabic.status, 200, 'Arabic names are fine');
});

test('S13: an odd temperature name is refused, not a server error', async () => {
  const s = await signUpShipper('01001114131');
  const r = await book(s, { temp: 'constructor' });
  assert.equal(r.status, 400);
  assert.equal(r.data.error.code, 'bad_temp');
});

test('S14: pages cannot be framed, also in older browsers', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.headers.get('x-frame-options'), 'DENY');
});

// ---------------------------------------------------------------- functionality

test('F1: a booking is refused when the price shown is not the price charged', async () => {
  const s = await signUpShipper('01001114101');
  const q = await s.call('POST', '/api/shipper/quote', { pickup: OBOUR, dropoff: TANTA, temp: 'chilled' });
  const stale = await book(s, { expectedTotal: q.data.price.total + 1320 });
  assert.equal(stale.status, 409);
  assert.equal(stale.data.error.code, 'price_changed');
  assert.match(stale.data.error.message, /EGP/);
  const ok = await book(s, { expectedTotal: q.data.price.total });
  assert.equal(ok.status, 200);
  await s.call('POST', `/api/shipper/trips/${ok.data.trip.id}/cancel`);
});

// ---------------------------------------------------------------- system design

test('D4: a load booked for later keeps looking for a truck until its pickup time', async () => {
  const s = await signUpShipper('01001114601');
  const { data } = await book(s, { pickupAt: Date.now() + 60 * 60_000 });
  assert.equal(data.trip.status, 'searching', 'within 90 minutes of pickup it searches at once');
  app.db.run('UPDATE trips SET search_started_at = ? WHERE id = ?', Date.now() - 15 * 60_000, data.trip.id);
  app.service.dispatch();
  assert.equal((await s.call('GET', `/api/shipper/trips/${data.trip.id}`)).data.trip.status, 'searching', 'still 45 minutes before pickup');
  app.db.run('UPDATE trips SET pickup_at = ? WHERE id = ?', Date.now() - 60_000, data.trip.id);
  app.service.dispatch();
  assert.equal((await s.call('GET', `/api/shipper/trips/${data.trip.id}`)).data.trip.status, 'expired', 'expired once the pickup time passed');
});

test('D9: the busiest queries use indexes', () => {
  const plan = (sql) => app.db.raw.prepare(`EXPLAIN QUERY PLAN ${sql}`).all().map((r) => r.detail).join(' | ');
  const list = plan('SELECT * FROM trips ORDER BY created_at DESC LIMIT 1000');
  assert.doesNotMatch(list, /TEMP B-TREE/, `admin trip list sorts in memory: ${list}`);
  const busy = plan("SELECT * FROM trips WHERE driver_id = 'x' AND status IN ('accepted', 'at_pickup', 'on_road')");
  assert.match(busy, /trips_driver_status/, `busy-driver check: ${busy}`);
  const shipper = plan("SELECT COUNT(*) FROM trips WHERE shipper_id = 'x' AND status = 'delivered'");
  assert.match(shipper, /trips_shipper_status/, `shipper totals: ${shipper}`);
});

test('D10: an unreadable photo file gives 404 and the server keeps running', async () => {
  mkdirSync(path.join(dir, 'uploads', 'not-a-photo.jpg'));
  app.db.run("INSERT INTO files (id, owner_id, kind, mime, size, path, created_at) VALUES ('broken-file', 'x', 'trip:pickup', 'image/jpeg', 10, 'not-a-photo.jpg', ?)", Date.now());
  const exp = Date.now() + 60_000;
  const res = await fetch(`${base}/api/files/broken-file?exp=${exp}&sig=${app.auth.hmac(`file|broken-file|${exp}`)}`);
  assert.equal(res.status, 404);
  assert.equal((await fetch(`${base}/api/health`)).status, 200, 'still running');
});

test('D6: trip lists leave out route lines; one trip still has them', async () => {
  const s = await signUpShipper('01001114701');
  const { data } = await book(s);
  const a = await admin();
  for (const [who, list] of [['admin', (await a('GET', '/api/admin/trips')).data.trips], ['shipper', (await s.call('GET', '/api/shipper/trips')).data.trips]]) {
    const item = list.find((t) => t.id === data.trip.id);
    assert.ok(item, `${who} list has the trip`);
    assert.equal(item.route, undefined, `${who} list carries no route`);
    assert.equal(item.lines, undefined, `${who} list carries no lines`);
  }
  assert.ok((await a('GET', `/api/admin/trips/${data.trip.id}`)).data.trip.route.points.length > 1, 'the trip itself has its route');
  await s.call('POST', `/api/shipper/trips/${data.trip.id}/cancel`);
});

test('D11: accepting does not wait for the approach route, which arrives afterwards', async () => {
  const s = await signUpShipper('01001114901');
  const d = await onlineDriver('01005554901', 'RVW 4901', { lat: 30.2, lng: 31.45 });
  const { data } = await book(s);
  app.service.dispatch();
  const route = fakeGeo.route;
  fakeGeo.route = async (a, b) => {
    await new Promise((r) => setTimeout(r, 2000));
    return route(a, b);
  };
  try {
    const t0 = performance.now();
    const r = await d.call('POST', `/api/driver/trips/${data.trip.id}/accept`);
    assert.equal(r.status, 200);
    assert.ok(performance.now() - t0 < 500, `accept took ${Math.round(performance.now() - t0)} ms`);
    await new Promise((r) => setTimeout(r, 2300));
    assert.ok(app.db.one('SELECT approach_json FROM trips WHERE id = ?', data.trip.id).approach_json, 'the route was saved when it came');
  } finally {
    fakeGeo.route = route;
    await (await admin())('POST', `/api/admin/trips/${data.trip.id}/cancel`);
  }
});

test('D8: a text that fails to send does not count against the limits', async () => {
  const send = app.sms.send;
  app.sms.send = async () => {
    throw new Error('Twilio is down');
  };
  try {
    const phones = ['01005554801', '01005554802', '01005554803'];
    for (const phone of phones) assert.equal((await client()('POST', '/api/driver/code', { phone })).data.error.code, 'sms_failed');
    const counted = app.db.one(`SELECT COUNT(*) AS n FROM sms_log WHERE phone IN (${phones.map(() => '?').join(',')})`, ...phones).n;
    assert.equal(counted, 0);
  } finally {
    app.sms.send = send;
  }
});

test('D1: the backup command works with production settings', () => {
  const data = mkdtempSync(path.join(tmpdir(), 'frostride-bk-data-'));
  const out = mkdtempSync(path.join(tmpdir(), 'frostride-bk-out-'));
  try {
    openDatabase(data).close();
    mkdirSync(path.join(data, 'uploads'));
    const env = { ...process.env, NODE_ENV: 'production', PUBLIC_URL: 'https://frostride.example', APP_SECRET: 's'.repeat(40), DATA_DIR: data };
    execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'bin/backup.js', '--to', out], { cwd: serverDir, env, stdio: 'pipe' });
    const [folder] = readdirSync(out);
    assert.ok(existsSync(path.join(out, folder, 'frostride.db')), 'database copied');
  } finally {
    rmSync(data, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});

test('D2: a dropped load is offered again to the drivers who saw it first', async () => {
  const s = await signUpShipper('01001114001');
  const a = await onlineDriver('01005554001', 'RVW 4001', { lat: 30.2, lng: 31.45 });
  const b = await onlineDriver('01005554002', 'RVW 4002', { lat: 30.21, lng: 31.46 });
  const { data } = await book(s);
  app.service.dispatch();
  assert.equal((await b.call('GET', '/api/driver/offer')).data.offer?.id, data.trip.id, 'b saw the load');
  assert.equal((await a.call('POST', `/api/driver/trips/${data.trip.id}/accept`)).status, 200);
  assert.equal((await a.call('POST', `/api/driver/trips/${data.trip.id}/abandon`)).status, 200);
  app.service.dispatch();
  assert.equal((await b.call('GET', '/api/driver/offer')).data.offer?.id, data.trip.id, 'b is offered the dropped load');
  await (await admin())('POST', `/api/admin/trips/${data.trip.id}/cancel`);
});

// ---------------------------------------------------------------- E1: paths that had no test

/** Moves a driver as if an hour had passed since the last position. */
async function moveDriver(d, at) {
  app.db.run('UPDATE drivers SET last_seen = ?, anchor_at = NULL WHERE user_id = ?', Date.now() - 3_600_000, d.me.id);
  const r = await d.call('POST', '/api/driver/location', at);
  assert.equal(r.status, 200, JSON.stringify(r.data));
}

test('E1: a declined load stays with the other drivers, and is not offered back', async () => {
  // Tanta, away from the drivers other tests leave near Obour (offers go to the nearest 5).
  const s = await signUpShipper('01001115001');
  const a = await onlineDriver('01005555001', 'RVW 5001', { lat: 30.79, lng: 31.0 });
  const b = await onlineDriver('01005555002', 'RVW 5002', { lat: 30.78, lng: 31.01 });
  const { data } = await book(s, { pickup: TANTA, dropoff: OBOUR });
  app.service.dispatch();
  await a.call('POST', `/api/driver/trips/${data.trip.id}/decline`);
  assert.equal((await a.call('GET', '/api/driver/offer')).data.offer, null, 'gone for the driver who declined');
  assert.equal((await b.call('GET', '/api/driver/offer')).data.offer?.id, data.trip.id, 'still open for the other driver');
  // Every offer runs out without an answer; the next batch skips the one who declined.
  app.db.run('UPDATE trip_offers SET offered_at = 0, expires_at = 0 WHERE trip_id = ? AND response IS NULL', data.trip.id);
  app.service.dispatch();
  assert.equal((await a.call('GET', '/api/driver/offer')).data.offer, null, 'not offered back');
  assert.equal((await b.call('GET', '/api/driver/offer')).data.offer?.id, data.trip.id, 'offered again to the other driver');
  await s.call('POST', `/api/shipper/trips/${data.trip.id}/cancel`);
});

test('E1: invoice trips need the team to allow them, and can be marked paid', async () => {
  const a = await admin();
  const s = await signUpShipper('01001115101');
  assert.equal((await book(s, { paymentMethod: 'invoice' })).data.error.code, 'no_invoice');
  await a('POST', `/api/admin/shippers/${s.me.id}/invoice`, { enabled: true });
  const d = await onlineDriver('01005555101', 'RVW 5101', { lat: OBOUR.lat, lng: OBOUR.lng });
  const { data } = await book(s, { paymentMethod: 'invoice' });
  assert.equal(data.trip.paymentMethod, 'invoice');
  app.service.dispatch();
  await d.call('POST', `/api/driver/trips/${data.trip.id}/accept`);
  await d.call('POST', `/api/driver/trips/${data.trip.id}/arrived`);
  await d.call('POST', `/api/driver/trips/${data.trip.id}/loaded`, { temperature: 4, photo: PHOTO });
  assert.equal((await s.call('POST', `/api/shipper/trips/${data.trip.id}/cancel`)).data.error.code, 'too_late', 'the shipper cannot cancel once loaded');
  await moveDriver(d, { lat: TANTA.lat, lng: TANTA.lng });
  const done = await d.call('POST', `/api/driver/trips/${data.trip.id}/delivered`, { temperature: 5, photo: PHOTO });
  assert.equal(done.data.trip.status, 'delivered', 'no cash needed on an invoice trip');
  const before = (await a('GET', '/api/admin/shippers')).data.shippers.find((x) => x.id === s.me.id);
  assert.equal(before.unpaid, data.trip.price.total);
  await a('POST', `/api/admin/shippers/${s.me.id}/invoices-paid`, { amount: before.unpaid });
  assert.equal((await a('GET', '/api/admin/shippers')).data.shippers.find((x) => x.id === s.me.id).unpaid, 0);
});

test('ENG-7: a booking sent again after a lost answer books one truck, not two', async () => {
  const s = await signUpShipper('01001116201');
  const count = () => app.db.one('SELECT COUNT(*) AS n FROM trips WHERE shipper_id = ?', s.me.id).n;
  const first = await book(s, { requestId: 'req-eng7-aaaaaaaa' });
  assert.equal(first.status, 200);
  const again = await book(s, { requestId: 'req-eng7-aaaaaaaa' });
  assert.equal(again.status, 200);
  assert.equal(again.data.trip.id, first.data.trip.id, 'the retry answers with the same trip');
  assert.equal(count(), 1);
  // Two copies at once: one waits on the route lookup while the other books.
  const [a, b] = await Promise.all([book(s, { requestId: 'req-eng7-bbbbbbbb' }), book(s, { requestId: 'req-eng7-bbbbbbbb' })]);
  assert.equal(a.data.trip.id, b.data.trip.id);
  assert.equal(count(), 2);
  // A new booking (a new id) is a new trip; no id at all keeps the old behaviour.
  assert.notEqual((await book(s, { requestId: 'req-eng7-cccccccc' })).data.trip.id, first.data.trip.id);
  assert.equal(count(), 3);
  assert.equal((await book(s, { requestId: 'x' })).data.error.code, 'bad_request_id');
  assert.equal((await book(s, { requestId: 'has spaces and is fine?' })).data.error.code, 'bad_request_id');
  for (const t of app.db.all("SELECT id FROM trips WHERE shipper_id = ? AND status = 'searching'", s.me.id)) await s.call('POST', `/api/shipper/trips/${t.id}/cancel`);
});

test('ENG-8: a warm empty truck on its way to pickup sends no alert and does not mute the real one', async () => {
  const a = await admin();
  const s = await signUpShipper('01001116301');
  const d = await onlineDriver('01005556301', 'ENG 6301', { lat: OBOUR.lat, lng: OBOUR.lng });
  const { data: key } = await a('POST', `/api/admin/drivers/${d.me.id}/sensor-key`);
  const send = (temperature) =>
    fetch(`${base}/api/telemetry`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key.key}` }, body: JSON.stringify({ temperature }) }).then((r) => r.json());
  const alerts = () => app.sms.outbox.filter((m) => m.to === '01001116301' && /temperature alert/.test(m.body)).length;
  const { data } = await book(s); // chilled: 2 to 8 °C
  app.service.dispatch();
  assert.equal((await d.call('POST', `/api/driver/trips/${data.trip.id}/accept`)).status, 200);
  assert.equal((await send(14)).stored, true, 'the reading is kept');
  assert.equal(alerts(), 0, 'no cargo on board yet, so no alert');
  await d.call('POST', `/api/driver/trips/${data.trip.id}/arrived`);
  await d.call('POST', `/api/driver/trips/${data.trip.id}/loaded`, { temperature: 5, photo: PHOTO });
  await new Promise((r) => setTimeout(r, 5)); // readings only move forward in time
  await send(13);
  assert.equal(alerts(), 1, 'the first warm reading with cargo on board alerts at once');
  const alert = app.sms.outbox.findLast((m) => m.to === '01001116301').body;
  assert.equal(alert, `Frostride temperature alert on ${data.trip.ref}: 13.0°C. Allowed 2 to 8°C.`);
});

test('ENG-8: after a driver drops a trip, the next truck starts with no old reading or alert timer', async () => {
  const a = await admin();
  const s = await signUpShipper('01001116401');
  const first = await onlineDriver('01005556401', 'ENG 6401', { lat: OBOUR.lat, lng: OBOUR.lng });
  const { data: key } = await a('POST', `/api/admin/drivers/${first.me.id}/sensor-key`);
  const { data } = await book(s);
  app.service.dispatch();
  assert.equal((await first.call('POST', `/api/driver/trips/${data.trip.id}/accept`)).status, 200);
  await fetch(`${base}/api/telemetry`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key.key}` }, body: JSON.stringify({ temperature: 3 }) });
  app.db.run('UPDATE trips SET last_alert_at = ? WHERE id = ?', Date.now(), data.trip.id);
  assert.equal((await s.call('GET', `/api/shipper/trips/${data.trip.id}`)).data.trip.temperature, 3);
  assert.equal((await first.call('POST', `/api/driver/trips/${data.trip.id}/abandon`)).status, 200);
  assert.equal(app.db.one('SELECT last_alert_at FROM trips WHERE id = ?', data.trip.id).last_alert_at, null);
  const second = await onlineDriver('01005556402', 'ENG 6402', { lat: OBOUR.lat, lng: OBOUR.lng });
  // Earlier tests leave drivers online and loads open: make this the only match.
  app.db.run('UPDATE drivers SET online = 0 WHERE user_id <> ?', second.me.id);
  app.db.run("UPDATE trips SET status = 'cancelled', cancelled_at = ?, cancelled_by = 'admin' WHERE status = 'searching' AND id <> ?", Date.now(), data.trip.id);
  app.db.run("UPDATE trip_offers SET response = 'closed' WHERE response IS NULL");
  app.service.dispatch();
  assert.equal((await second.call('POST', `/api/driver/trips/${data.trip.id}/accept`)).status, 200);
  assert.equal((await s.call('GET', `/api/shipper/trips/${data.trip.id}`)).data.trip.temperature, null, "the first truck's reading is not shown as this truck's");
  await s.call('POST', `/api/shipper/trips/${data.trip.id}/cancel`);
});

test('ENG-12: a driver step sent again after a lost answer succeeds without doing it twice', async () => {
  const s = await signUpShipper('01001116501');
  const d = await onlineDriver('01005556501', 'ENG 6501', { lat: OBOUR.lat, lng: OBOUR.lng });
  app.db.run('UPDATE drivers SET online = 0 WHERE user_id <> ?', d.me.id);
  app.db.run("UPDATE trips SET status = 'cancelled', cancelled_at = ?, cancelled_by = 'admin' WHERE status = 'searching'", Date.now());
  app.db.run("UPDATE trip_offers SET response = 'closed' WHERE response IS NULL");
  const { data } = await book(s);
  const id = data.trip.id;
  app.service.dispatch();
  const twice = async (step, body) => {
    const first = await d.call('POST', `/api/driver/trips/${id}/${step}`, body);
    assert.equal(first.status, 200, `${step}: ${JSON.stringify(first.data)}`);
    const again = await d.call('POST', `/api/driver/trips/${id}/${step}`, body);
    assert.equal(again.status, 200, `${step} again: ${JSON.stringify(again.data)}`);
    assert.equal(again.data.trip.status, first.data.trip.status);
    return first.data.trip;
  };
  await twice('accept');
  assert.equal((await d.call('POST', `/api/driver/trips/${id}/delivered`, { temperature: 5, photo: PHOTO, cashCollected: true })).data.error.code, 'wrong_step', 'a step out of order is still refused');
  await twice('arrived');
  await twice('loaded', { temperature: 4, photo: PHOTO });
  const photo = app.db.one('SELECT pickup_photo FROM trips WHERE id = ?', id).pickup_photo;
  assert.equal(app.db.one("SELECT COUNT(*) AS n FROM files WHERE owner_id = ? AND kind = 'trip:pickup'", d.me.id).n, 1, 'one loading photo stored');
  await moveDriver(d, { lat: TANTA.lat, lng: TANTA.lng });
  await twice('delivered', { temperature: 5, photo: PHOTO, cashCollected: true });
  assert.equal(app.db.one('SELECT pickup_photo FROM trips WHERE id = ?', id).pickup_photo, photo);
  assert.equal(app.sms.outbox.filter((m) => m.to === '01001116501' && /delivered to/.test(m.body)).length, 1, 'one delivery text');
  assert.equal(app.db.one("SELECT COUNT(*) AS n FROM temp_readings WHERE trip_id = ? AND source = 'driver'", id).n, 2, 'one reading per step');
});

test('ENG-6: marking invoices paid covers only the amount the team saw', async () => {
  const a = await admin();
  const s = await signUpShipper('01001116101');
  await a('POST', `/api/admin/shippers/${s.me.id}/invoice`, { enabled: true });
  const d = await onlineDriver('01005556101', 'ENG 6101', { lat: OBOUR.lat, lng: OBOUR.lng });
  const deliverOne = async () => {
    await moveDriver(d, { lat: OBOUR.lat, lng: OBOUR.lng });
    const { data } = await book(s, { paymentMethod: 'invoice' });
    app.service.dispatch();
    assert.equal((await d.call('POST', `/api/driver/trips/${data.trip.id}/accept`)).status, 200);
    await d.call('POST', `/api/driver/trips/${data.trip.id}/arrived`);
    await d.call('POST', `/api/driver/trips/${data.trip.id}/loaded`, { temperature: 4, photo: PHOTO });
    await moveDriver(d, { lat: TANTA.lat, lng: TANTA.lng });
    assert.equal((await d.call('POST', `/api/driver/trips/${data.trip.id}/delivered`, { temperature: 5, photo: PHOTO })).data.trip.status, 'delivered');
    return data.trip.price.total;
  };
  const unpaid = async () => (await a('GET', '/api/admin/shippers')).data.shippers.find((x) => x.id === s.me.id).unpaid;
  const first = await deliverOne();
  const seen = await unpaid();
  assert.equal(seen, first);
  // Another invoice trip is delivered while the confirm dialog is open.
  const second = await deliverOne();
  const late = await a('POST', `/api/admin/shippers/${s.me.id}/invoices-paid`, { amount: seen });
  assert.equal(late.status, 409);
  assert.equal(late.data.error.code, 'amount_changed');
  assert.equal(await unpaid(), first + second, 'nothing was marked paid');
  assert.equal((await a('POST', `/api/admin/shippers/${s.me.id}/invoices-paid`)).status, 400, 'the amount is required');
  const ok = await a('POST', `/api/admin/shippers/${s.me.id}/invoices-paid`, { amount: first + second });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.shipper.unpaid, 0);
});

test('D12: the team sees a live trip whose truck has sent nothing for 10 minutes', async () => {
  const a = await admin();
  const s = await signUpShipper('01001115901');
  const d = await onlineDriver('01005555901', 'RVW 5901', { lat: OBOUR.lat, lng: OBOUR.lng });
  const { data } = await book(s);
  app.service.dispatch();
  assert.equal((await d.call('POST', `/api/driver/trips/${data.trip.id}/accept`)).status, 200);
  const listed = async () => (await a('GET', '/api/admin/trips')).data.trips.find((t) => t.id === data.trip.id);
  assert.equal((await listed()).silentSince, null, 'a truck that sent a position just now is not silent');
  const lastFix = Date.now() - 11 * 60_000;
  app.db.run('UPDATE drivers SET last_seen = ?, anchor_at = NULL WHERE user_id = ?', lastFix, d.me.id);
  assert.equal((await listed()).silentSince, lastFix);
  assert.equal((await a('GET', `/api/admin/trips/${data.trip.id}`)).data.trip.silentSince, lastFix);
  assert.equal((await s.call('GET', `/api/shipper/trips/${data.trip.id}`)).data.trip.silentSince, undefined, 'only the team sees it');
});

test('E1: the team can cancel a trip on the road', async () => {
  const s = await signUpShipper('01001115201');
  const d = await onlineDriver('01005555201', 'RVW 5201', { lat: OBOUR.lat, lng: OBOUR.lng });
  const { data } = await book(s);
  app.service.dispatch();
  await d.call('POST', `/api/driver/trips/${data.trip.id}/accept`);
  await d.call('POST', `/api/driver/trips/${data.trip.id}/arrived`);
  await d.call('POST', `/api/driver/trips/${data.trip.id}/loaded`, { temperature: 4, photo: PHOTO });
  const r = await (await admin())('POST', `/api/admin/trips/${data.trip.id}/cancel`);
  assert.equal(r.data.trip.status, 'cancelled');
  assert.equal(r.data.trip.cancelledBy, 'admin');
});

test('E1: reject, approve after a fix, suspend and reinstate', async () => {
  const a = await admin();
  const d = await signUpDriver('01005555301', 'RVW 5301');
  const review = (decision, note) => a('POST', `/api/admin/drivers/${d.me.id}/review`, { decision, note });
  assert.equal((await review('reject', 'Licence photo is blurred')).data.driver.status, 'rejected');
  assert.ok(app.sms.outbox.some((m) => m.to === '01005555301' && /Licence photo is blurred/.test(m.body)), 'the driver gets the note');
  assert.equal((await review('approve')).data.driver.status, 'approved');
  assert.equal((await review('reinstate')).data.error.code, 'wrong_state', 'only a suspended driver is reinstated');
  assert.equal((await review('suspend')).data.driver.status, 'suspended');
  assert.equal((await review('reinstate')).data.driver.status, 'approved');
  assert.equal((await review('fire')).data.error.code, 'bad_decision');
});

test('E1: tracking links: unknown gives 404, and they expire a day after the trip ends', async () => {
  const s = await signUpShipper('01001115401');
  const { data } = await book(s);
  const token = data.trip.shareUrl.split('/t/')[1];
  assert.equal((await client()('GET', '/api/public/track/AAAAAAAAAAAAAAAAAAAAAA')).status, 404);
  assert.equal((await client()('GET', `/api/public/track/${token}`)).status, 200);
  await s.call('POST', `/api/shipper/trips/${data.trip.id}/cancel`);
  app.db.run('UPDATE trips SET cancelled_at = ? WHERE id = ?', Date.now() - 25 * 3_600_000, data.trip.id);
  assert.equal((await client()('GET', `/api/public/track/${token}`)).status, 410);
});

test('E1: a sign-up link from one app does not work in the other', async () => {
  const call = client();
  const phone = '01001115501';
  await call('POST', '/api/shipper/code', { phone });
  const v = await call('POST', '/api/shipper/verify', { phone, code: lastCode(phone) });
  const r = await call('POST', '/api/driver/signup', { name: 'Wrong App', plate: 'RVW 5501', capacity: 8, documents: { license: PHOTO, truck: PHOTO } }, { 'x-signup-token': v.data.signupToken });
  assert.equal(r.data.error.code, 'signup_expired');
});

test('E1: every admin route needs an admin session, whatever other cookie is sent', async () => {
  const s = await signUpShipper('01001115601');
  const routes = [
    ['GET', '/api/admin/me'], ['GET', '/api/admin/events'], ['GET', '/api/admin/trips'], ['GET', '/api/admin/trips/x'], ['POST', '/api/admin/trips/x/cancel'],
    ['GET', '/api/admin/drivers'], ['GET', '/api/admin/drivers/x'], ['POST', '/api/admin/drivers/x/review'], ['POST', '/api/admin/drivers/x/sensor-key'],
    ['POST', '/api/admin/drivers/x/payouts'], ['GET', '/api/admin/shippers'], ['POST', '/api/admin/shippers/x/invoice'], ['POST', '/api/admin/shippers/x/invoices-paid'],
    ['POST', '/api/admin/shippers/x/block'], ['GET', '/api/admin/pricing'], ['POST', '/api/admin/pricing'],
  ];
  for (const [method, url] of routes) {
    assert.equal((await client()(method, url, method === 'POST' ? {} : undefined)).status, 401, `${method} ${url} without a session`);
    assert.equal((await s.call(method, url, method === 'POST' ? {} : undefined)).status, 401, `${method} ${url} as a shipper`);
  }
});
