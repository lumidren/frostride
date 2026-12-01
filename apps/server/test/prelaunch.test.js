// Tests for the findings in docs/SECURITY-PRELAUNCH.md. Each one failed on the
// code before its fix. Finding ids (A1, X1...) match the report.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { haversineKm } from '@frostride/data/geo';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';

const fakeGeo = {
  async route(a, b) {
    const points = Array.from({ length: 11 }, (_, i) => [a.lat + ((b.lat - a.lat) * i) / 10, a.lng + ((b.lng - a.lng) * i) / 10]);
    const km = Math.round(haversineKm([a.lat, a.lng], [b.lat, b.lng]) * 1.25 * 10) / 10;
    return { points, km, minutes: Math.round(km) };
  },
  async search() {
    return [];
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
  dir = mkdtempSync(path.join(tmpdir(), 'frostride-prelaunch-'));
  const config = loadConfig({ NODE_ENV: 'test', DATA_DIR: dir, APP_SECRET: 'q'.repeat(40), SMS_PROVIDER: 'console', PUBLIC_URL: 'http://localhost:9999', TRUST_PROXY: '1' });
  app = createApp({ config, log, geo: fakeGeo });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});

after(() => {
  app.close();
  rmSync(dir, { recursive: true, force: true });
});

let nextIp = 1;
function client(ip = `198.51.100.${nextIp++}`) {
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
    return { status: res.status, data };
  };
  call.cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  call.ip = ip;
  return call;
}

const seg = (marker, payload) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([head, payload]);
};
const JPEG = Buffer.concat([Buffer.from('ffd8', 'hex'), seg(0xe0, Buffer.from('4a46494600010100000100010000', 'hex')), seg(0xdb, Buffer.alloc(65)), Buffer.from('ffda000c03010002110311003f00', 'hex'), Buffer.alloc(300, 0x55), Buffer.from('ffd9', 'hex')]);
const PHOTO = `data:image/jpeg;base64,${JPEG.toString('base64')}`;
const OBOUR = { name: 'Obour Market', detail: 'Obour City', lat: 30.2236, lng: 31.4627 };
const TANTA = { name: 'Tanta', detail: 'Gharbia', lat: 30.7865, lng: 31.0004 };

const lastCode = (phone) => [...app.sms.outbox].reverse().find((m) => m.to === phone && /is your Frostride code/.test(m.body))?.body.slice(0, 6);

async function signUp(role, phone, details = {}) {
  const call = client();
  await call('POST', `/api/${role}/code`, { phone });
  const v = await call('POST', `/api/${role}/verify`, { phone, code: lastCode(phone) });
  const body = role === 'shipper' ? { name: 'Prelaunch Co', ...details } : { name: 'Prelaunch Driver', plate: details.plate, capacity: 24, documents: { license: PHOTO, truck: PHOTO } };
  const s = await call('POST', `/api/${role}/signup`, { signupToken: v.data.signupToken, ...body }, { 'x-signup-token': v.data.signupToken });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  return { call, me: s.data.me };
}

let adminCall;
async function admin() {
  if (adminCall) return adminCall;
  const { hashPassword } = await import('../src/auth.js');
  app.db.run(
    "INSERT INTO users (id, role, email, name, password_hash, disabled, created_at) VALUES ('pre-admin', 'admin', 'pre@example.com', 'Pre', ?, 0, ?)",
    hashPassword('a-long-prelaunch-password'),
    Date.now(),
  );
  adminCall = client();
  const r = await adminCall('POST', '/api/admin/signin', { email: 'pre@example.com', password: 'a-long-prelaunch-password' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return adminCall;
}

/** An approved driver, online at a place. */
async function onlineDriver(phone, plate, at) {
  const d = await signUp('driver', phone, { plate });
  await (await admin())('POST', `/api/admin/drivers/${d.me.id}/review`, { decision: 'approve' });
  await d.call('POST', '/api/driver/online', { online: true });
  await d.call('POST', '/api/driver/location', { lat: at.lat, lng: at.lng });
  return d;
}

const book = (s, extra = {}) => s.call('POST', '/api/shipper/trips', { pickup: OBOUR, dropoff: TANTA, temp: 'chilled', cargo: 'dairy', pallets: 4, paymentMethod: 'cash', ...extra });

/** Points from a to b, `km` apart. */
function steps(a, b, km) {
  const total = haversineKm([a.lat, a.lng], [b.lat, b.lng]);
  const n = Math.ceil(total / km);
  return Array.from({ length: n }, (_, i) => ({ lat: a.lat + ((b.lat - a.lat) * (i + 1)) / n, lng: a.lng + ((b.lng - a.lng) * (i + 1)) / n }));
}

// --------------------------------------------------------------- accounts

test('A1: a full sign-in text ceiling does not reveal which numbers have an account', async () => {
  app.config.sms.codesPerHour = 2;
  try {
    app.db.run("INSERT INTO users (id, role, phone, name, created_at) VALUES ('a1-known', 'shipper', '01066660001', 'Known Co', ?)", Date.now());
    for (const phone of ['01066660101', '01066660102']) await client()('POST', '/api/shipper/code', { phone });
    const known = await client()('POST', '/api/shipper/code', { phone: '01066660001' });
    const unknown = await client()('POST', '/api/shipper/code', { phone: '01066660199' });
    assert.equal(unknown.status, known.status, `number with an account: ${known.status}, without: ${unknown.status}`);
    assert.deepEqual(Object.keys(unknown.data), Object.keys(known.data));
    assert.ok(!app.sms.outbox.some((m) => m.to === '01066660199'), 'a text went out over the ceiling');
  } finally {
    app.config.sms.codesPerHour = 300;
  }
});

// --------------------------------------------------------------- money and trip integrity

test('M1: a phone cannot cross 75 km in seconds by sending many small jumps', async () => {
  const s = await signUp('shipper', '01066661001');
  const d = await onlineDriver('01166661001', 'PRE 1001', OBOUR);
  const { data } = await book(s);
  app.service.dispatch();
  assert.equal((await d.call('POST', `/api/driver/trips/${data.trip.id}/accept`)).status, 200);
  await d.call('POST', `/api/driver/trips/${data.trip.id}/arrived`);
  assert.equal((await d.call('POST', `/api/driver/trips/${data.trip.id}/loaded`, { temperature: 4, photo: PHOTO })).status, 200);
  const answers = [];
  for (const p of steps(OBOUR, TANTA, 4.9)) answers.push((await d.call('POST', '/api/driver/location', p)).status);
  assert.ok(answers.includes(400), `every small jump was accepted: ${answers.join(',')}`);
  const done = await d.call('POST', `/api/driver/trips/${data.trip.id}/delivered`, { temperature: 4, photo: PHOTO, cashCollected: true });
  assert.notEqual(done.status, 200, 'delivered 75 km away a few seconds after loading');
});

test('X4: a few accounts cannot fill the map queue and shut everyone else out', async () => {
  const { createGeo } = await import('../src/geo.js');
  const fakeDb = { one: () => null, run: () => {} };
  const geo = createGeo({
    db: fakeDb,
    log,
    config: { geo: { geocoderUrl: 'https://nominatim.example', geocoderEmail: '', routerUrl: 'https://osrm.example', countries: 'eg', geocoderGapMs: 5, routerGapMs: 5 } },
  });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    await new Promise((r) => setTimeout(r, 15));
    return Response.json([]);
  };
  try {
    // Eight accounts, two lookups waiting each: more than the old shared queue of 15.
    const flood = [];
    for (let u = 0; u < 8; u++) for (let i = 0; i < 2; i++) flood.push(geo.search(`flood ${u} ${i}`, `user-${u}`).then(() => 'ok', (e) => e.code));
    const mine = await geo.search('nasr city', 'real-shipper').then(() => 'ok', (e) => e.code);
    assert.equal(mine, 'ok', 'a shipper outside the flood was refused');
    assert.ok((await Promise.all(flood)).every((r) => r === 'ok'));
  } finally {
    globalThis.fetch = realFetch;
  }
});

// --------------------------------------------------------------- deployment

test('O4: production refuses a plain http address and cookies without Secure', () => {
  const env = {
    NODE_ENV: 'production',
    DATA_DIR: dir,
    APP_SECRET: 'z'.repeat(40),
    PUBLIC_URL: 'https://frostride.example',
    SMS_PROVIDER: 'twilio',
    TWILIO_ACCOUNT_SID: 'AC0',
    TWILIO_AUTH_TOKEN: 't',
    TWILIO_FROM: '+20100',
    GEOCODER_EMAIL: 'ops@frostride.example',
    ADMIN_MFA: 'required',
  };
  assert.doesNotThrow(() => loadConfig(env), 'the good production settings must load');
  assert.throws(() => loadConfig({ ...env, PUBLIC_URL: 'http://frostride.example' }), /https/);
  assert.throws(() => loadConfig({ ...env, SECURE_COOKIES: 'off' }), /Secure/);
});

test('A5: wrong passwords from strangers cannot lock a team member out', async () => {
  const { hashPassword, newTotpSecret, totpCode, totpStep } = await import('../src/auth.js');
  const secret = newTotpSecret();
  app.db.run(
    "INSERT INTO users (id, role, email, name, password_hash, totp_secret, disabled, created_at) VALUES ('a5-ops', 'admin', 'a5@example.com', 'Ops', ?, ?, 0, ?)",
    hashPassword('the-real-long-password'),
    secret,
    Date.now(),
  );
  // 36 wrong passwords from 9 addresses, under each address's own limit.
  for (let ip = 0; ip < 9; ip++) {
    const c = client(`203.0.113.${100 + ip}`);
    for (let i = 0; i < 4; i++) await c('POST', '/api/admin/signin', { email: 'a5@example.com', password: `guess-${ip}-${i}` });
  }
  const owner = await client('203.0.113.200')('POST', '/api/admin/signin', { email: 'a5@example.com', password: 'the-real-long-password', code: totpCode(secret, totpStep()) });
  assert.equal(owner.status, 200, JSON.stringify(owner.data));
});

test('A7: one authenticator code signs in once, even when sent twice at the same moment', async () => {
  const { hashPassword, newTotpSecret, totpCode, totpStep } = await import('../src/auth.js');
  const secret = newTotpSecret();
  app.db.run(
    "INSERT INTO users (id, role, email, name, password_hash, totp_secret, disabled, created_at) VALUES ('a7-ops', 'admin', 'a7@example.com', 'Ops', ?, ?, 0, ?)",
    hashPassword('another-long-password'),
    secret,
    Date.now(),
  );
  const body = { email: 'a7@example.com', password: 'another-long-password', code: totpCode(secret, totpStep()) };
  const [a, b] = await Promise.all([client()('POST', '/api/admin/signin', body), client()('POST', '/api/admin/signin', body)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 401]);
});

/** Starts an upload that never finishes. Returns a function that drops it. */
function slowUpload(url, cookie, ip) {
  const req = request(`${base}${url}`, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': 8 * 1024 * 1024, cookie, 'x-forwarded-for': ip } });
  req.on('error', () => {});
  req.write(`{"pad":"${'x'.repeat(1024)}`);
  return () => req.destroy();
}

test('X2: one driver cannot hold every upload slot and stop other drivers loading', async () => {
  // Someone who only signed up: not approved, no trip.
  const sneaky = await signUp('driver', '01166662001', { plate: 'PRE 2001' });
  const drops = Array.from({ length: 8 }, (_, i) => slowUpload('/api/driver/trips/whatever/loaded', sneaky.call.cookie(), `198.51.100.${180 + i}`));
  try {
    await new Promise((r) => setTimeout(r, 150));
    const s = await signUp('shipper', '01066662001');
    const d = await onlineDriver('01166662002', 'PRE 2002', OBOUR);
    const { data } = await book(s);
    app.service.dispatch();
    await d.call('POST', `/api/driver/trips/${data.trip.id}/accept`);
    await d.call('POST', `/api/driver/trips/${data.trip.id}/arrived`);
    const loaded = await d.call('POST', `/api/driver/trips/${data.trip.id}/loaded`, { temperature: 4, photo: PHOTO });
    assert.equal(loaded.status, 200, JSON.stringify(loaded.data));
  } finally {
    for (const drop of drops) drop();
  }
});

test('M5: a driver is never offered a load booked from their own phone number', async () => {
  const s = await signUp('shipper', '01066663001');
  // The same number as an approved, online driver (made directly: the number's
  // 45-second code limit covers both apps).
  const { createHash } = await import('node:crypto');
  const now = Date.now();
  app.db.run("INSERT INTO users (id, role, phone, name, created_at) VALUES ('m5-driver', 'driver', '01066663001', 'Same Person', ?)", now);
  app.db.run("INSERT INTO drivers (user_id, plate, capacity, status, online, last_lat, last_lng, last_seen) VALUES ('m5-driver', 'PRE 3001', 24, 'approved', 1, ?, ?, ?)", OBOUR.lat, OBOUR.lng, now);
  app.db.run("INSERT INTO sessions (token_hash, user_id, role, created_at, expires_at, last_used_at) VALUES (?, 'm5-driver', 'driver', ?, ?, ?)", createHash('sha256').update('m5-token').digest('hex'), now, now + 3_600_000, now);
  const call = client();
  const d = { call: (m, u, b, h = {}) => call(m, u, b, { cookie: 'fr_driver=m5-token', ...h }) };
  const { data } = await book(s);
  app.service.dispatch();
  const offer = await d.call('GET', '/api/driver/offer');
  assert.equal(offer.data.offer, null, 'the same person was offered their own load');
  assert.equal((await d.call('POST', `/api/driver/trips/${data.trip.id}/accept`)).status, 404);
});

test('A4: a phone session ends 90 days after sign-in, however often it is used', async () => {
  const s = await signUp('shipper', '01066664001');
  assert.equal((await s.call('GET', '/api/shipper/me')).status, 200);
  // As if signed in 100 days ago and used every day since.
  const day = 86_400_000;
  app.db.run('UPDATE sessions SET created_at = ?, last_used_at = ?, expires_at = ? WHERE user_id = ?', Date.now() - 100 * day, Date.now() - 2 * 3_600_000, Date.now() + 58 * day, s.me.id);
  assert.equal((await s.call('GET', '/api/shipper/me')).status, 401);
});

test('A2: wrong codes are capped per number per day, across codes and restarts', async () => {
  const phone = '01066665001';
  await signUp('shipper', phone);
  // Five wrong guesses on a fresh code are counted in the database.
  app.db.run('DELETE FROM otp_codes WHERE phone = ?', phone);
  app.db.run("INSERT INTO otp_codes (role, phone, code_hash, attempts, expires_at, created_at) VALUES ('shipper', ?, 'x', 0, ?, ?)", phone, Date.now() + 60_000, Date.now());
  for (let i = 0; i < 5; i++) await client()('POST', '/api/shipper/verify', { phone, code: '000000' });
  const counted = app.db.one("SELECT COUNT(*) AS n FROM sms_log WHERE kind = 'code:wrong' AND phone = ?", phone).n;
  assert.equal(counted, 5, 'wrong codes are not counted per number');
  // Ten wrong codes today (two codes' worth): even the right code is refused until tomorrow.
  for (let i = 0; i < 5; i++) app.db.run("INSERT INTO sms_log (at, kind, phone) VALUES (?, 'code:wrong', ?)", Date.now(), phone);
  const { createHmac } = await import('node:crypto');
  const hash = createHmac('sha256', app.config.secret).update(`shipper|${phone}|123456`).digest('base64url');
  app.db.run('UPDATE otp_codes SET code_hash = ?, attempts = 0 WHERE phone = ?', hash, phone);
  const right = await client()('POST', '/api/shipper/verify', { phone, code: '123456' });
  assert.equal(right.status, 429, JSON.stringify(right.data));
});

test('A2: a spike of texts to existing accounts is reported to the team', async () => {
  app.config.sms.codesPerHour = 1;
  try {
    for (const [id, phone] of [['a2-k1', '01066665101'], ['a2-k2', '01066665102']]) {
      app.db.run("INSERT INTO users (id, role, phone, name, created_at) VALUES (?, 'shipper', ?, 'Known', ?)", id, phone, Date.now());
      assert.equal((await client()('POST', '/api/shipper/code', { phone })).status, 200, 'existing customers must still get codes');
    }
    assert.ok(logs.some((l) => /existing accounts/.test(l)), 'no alert in the log');
  } finally {
    app.config.sms.codesPerHour = 300;
  }
});

test('A3: the team can let a customer sign in again after someone used up their codes', async () => {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const phone = '01066666001';
  app.db.run("INSERT INTO users (id, role, phone, name, created_at) VALUES ('a3-k', 'driver', ?, 'Locked Out', ?)", phone, Date.now());
  // Someone asked for ten codes for this number today.
  for (let i = 0; i < 10; i++) app.db.run("INSERT INTO sms_log (at, kind, phone) VALUES (?, 'code', ?)", Date.now() - i * 60_000, phone);
  assert.equal((await client()('POST', '/api/driver/code', { phone })).status, 429);
  const serverDir = fileURLToPath(new URL('..', import.meta.url));
  execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', 'bin/clear-sign-in-limits.js', '--phone', phone], { cwd: serverDir, env: { ...process.env, DATA_DIR: dir }, stdio: 'pipe' });
  assert.equal((await client()('POST', '/api/driver/code', { phone })).status, 200);
  assert.ok(app.db.one("SELECT 1 FROM audit_log WHERE action = 'signin.limits_cleared'"), 'no audit entry');
});

// --------------------------------------------------------------- input and output

test('I1: an odd review decision is refused, not a server error', async () => {
  const d = await signUp('driver', '01166667001', { plate: 'PRE 7001' });
  const r = await (await admin())('POST', `/api/admin/drivers/${d.me.id}/review`, { decision: 'constructor' });
  assert.equal(r.status, 400, JSON.stringify(r.data));
});

test('M10: a shipper blocked while a booking waits for its route gets no trip', async () => {
  const s = await signUp('shipper', '01066668001');
  const realRoute = fakeGeo.route;
  let release;
  const gate = new Promise((r) => (release = r));
  fakeGeo.route = async (...args) => {
    await gate;
    return realRoute(...args);
  };
  try {
    const booking = book(s);
    await new Promise((r) => setTimeout(r, 50));
    await (await admin())('POST', `/api/admin/shippers/${s.me.id}/block`, { blocked: true });
    release();
    const r = await booking;
    assert.notEqual(r.status, 200, 'a blocked shipper got a new trip');
    assert.equal(app.db.one('SELECT COUNT(*) AS n FROM trips WHERE shipper_id = ?', s.me.id).n, 0);
  } finally {
    fakeGeo.route = realRoute;
  }
});

test('A12: a burst of requests cannot send more sign-in texts than the ceiling', async () => {
  const used = app.db.one("SELECT COUNT(*) AS n FROM sms_log WHERE kind = 'code:new' AND at > ?", Date.now() - 3_600_000).n;
  app.config.sms.codesPerHour = used + 1;
  // A real text takes a few hundred milliseconds to hand over.
  const realSend = app.sms.send;
  app.sms.send = async (...args) => {
    await new Promise((r) => setTimeout(r, 200));
    return realSend.apply(app.sms, args);
  };
  try {
    const phones = Array.from({ length: 6 }, (_, i) => `0106666900${i}`);
    const answers = await Promise.all(phones.map((phone) => client()('POST', '/api/shipper/code', { phone })));
    void answers;
    const sent = app.sms.outbox.filter((m) => phones.includes(m.to)).length;
    assert.equal(sent, 1, `room for 1 text, sent ${sent}`);
  } finally {
    app.config.sms.codesPerHour = 300;
    app.sms.send = realSend;
  }
});

// --------------------------------------------------------------- access between users

/** Books a load and has the driver accept it. Loads left searching by other tests are closed first, so their offers do not get in the way. */
async function acceptedTrip(s, d) {
  app.db.run("UPDATE trips SET status = 'cancelled', cancelled_at = ?, cancelled_by = 'admin' WHERE status IN ('searching', 'scheduled')", Date.now());
  app.db.run("UPDATE trip_offers SET response = 'closed' WHERE response IS NULL");
  const { data } = await book(s);
  app.service.dispatch();
  const a = await d.call('POST', `/api/driver/trips/${data.trip.id}/accept`);
  assert.equal(a.status, 200, JSON.stringify(a.data));
  return data.trip;
}

test('X3: a shipper may cancel 3 trips a day after a driver took them, then must call', async () => {
  const s = await signUp('shipper', '01066670001');
  const d = await onlineDriver('01166670001', 'PRE 7101', OBOUR);
  for (let i = 0; i < 3; i++) {
    const t = await acceptedTrip(s, d);
    assert.equal((await s.call('POST', `/api/shipper/trips/${t.id}/cancel`)).status, 200);
  }
  const t = await acceptedTrip(s, d);
  const fourth = await s.call('POST', `/api/shipper/trips/${t.id}/cancel`);
  assert.equal(fourth.status, 429, JSON.stringify(fourth.data));
  assert.match(fourth.data.error.message, /Call Frostride/);
});

test('X3: a driver who dropped 3 trips today must call before taking more loads', async () => {
  const s = await signUp('shipper', '01066670002');
  const d = await onlineDriver('01166670002', 'PRE 7102', OBOUR);
  for (let i = 0; i < 3; i++) {
    const t = await acceptedTrip(s, d);
    assert.equal((await d.call('POST', `/api/driver/trips/${t.id}/abandon`)).status, 200);
    await s.call('POST', `/api/shipper/trips/${t.id}/cancel`);
  }
  await d.call('POST', '/api/driver/online', { online: false });
  const online = await d.call('POST', '/api/driver/online', { online: true });
  assert.equal(online.status, 429, JSON.stringify(online.data));
  assert.match(online.data.error.message, /Call Frostride/);
});

test('X3: once a trip is over, neither side sees the other phone number', async () => {
  const s = await signUp('shipper', '01066670003');
  const d = await onlineDriver('01166670003', 'PRE 7103', OBOUR);
  const t = await acceptedTrip(s, d);
  assert.ok((await s.call('GET', `/api/shipper/trips/${t.id}`)).data.trip.driver.phone, 'during the trip the shipper can call the driver');
  await s.call('POST', `/api/shipper/trips/${t.id}/cancel`);
  assert.equal((await s.call('GET', `/api/shipper/trips/${t.id}`)).data.trip.driver.phone, null);
  assert.equal((await d.call('GET', `/api/driver/trips/${t.id}`)).data.trip.shipper.phone, null);
});

test('M6: the receipt says when the only temperature readings were typed by the driver', async () => {
  const s = await signUp('shipper', '01066671001');
  const d = await onlineDriver('01166671001', 'PRE 7201', OBOUR);
  const t = await acceptedTrip(s, d);
  await d.call('POST', `/api/driver/trips/${t.id}/arrived`);
  await d.call('POST', `/api/driver/trips/${t.id}/loaded`, { temperature: 4, photo: PHOTO });
  const receipt = (await s.call('GET', `/api/shipper/trips/${t.id}`)).data.trip;
  assert.equal(receipt.tempSummary?.source, 'driver', JSON.stringify(receipt.tempSummary));
});

test('ENG-13: an unexpected fault gives the user a reference that finds the log line', async () => {
  const s = await signUp('shipper', '01066672001');
  const real = app.service.suggestions;
  app.service.suggestions = () => {
    throw new Error('boom in suggestions');
  };
  try {
    const res = await fetch(`${base}/api/shipper/places/suggestions`, { headers: { cookie: s.call.cookie(), 'x-forwarded-for': s.call.ip } });
    const body = await res.json();
    assert.equal(res.status, 500);
    const ref = res.headers.get('x-request-id');
    assert.match(ref ?? '', /^[0-9a-f]{8}$/);
    assert.equal(body.error.code, 'server_error');
    assert.equal(body.error.ref, ref);
    assert.match(body.error.message, new RegExp(`Ref ${ref}`));
    assert.doesNotMatch(body.error.message, /boom/, 'no internals in the answer');
    const line = logs.find((l) => l.includes(ref));
    assert.ok(line, 'the log line carries the reference');
    assert.match(line, /boom in suggestions/);
  } finally {
    app.service.suggestions = real;
  }
});
