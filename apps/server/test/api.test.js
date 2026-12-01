import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import { weekStart, nextWeek } from '../src/service.js';
import { haversineKm } from '@frostride/data/geo';

// A tiny JPEG-shaped payload: the server checks type, magic bytes and size.
const PHOTO = `data:image/jpeg;base64,${Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.alloc(300), Buffer.from('ffd9', 'hex')]).toString('base64')}`;

const OBOUR = { name: 'Obour Market', detail: 'Obour City', lat: 30.2236, lng: 31.4627 };
const TANTA = { name: 'Tanta', detail: 'Gharbia', lat: 30.7865, lng: 31.0004 };

// Straight-line routes so the tests do not depend on outside map services.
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
const silent = { info() {}, warn() {}, error() {}, log() {} };

before(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'frostride-test-'));
  const config = loadConfig({ NODE_ENV: 'test', DATA_DIR: dir, APP_SECRET: 'x'.repeat(40), SMS_PROVIDER: 'console', PUBLIC_URL: 'http://localhost:9999' });
  config.dispatch.offerSeconds = 2;
  app = createApp({ config, log: silent, geo: fakeGeo });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});

after(() => {
  app.close();
  rmSync(dir, { recursive: true, force: true });
});

function client() {
  const jar = new Map();
  return async function call(method, url, body, headers = {}) {
    const res = await fetch(base + url, {
      method,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers },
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
}

const lastCode = (phone) => {
  const msg = [...app.sms.outbox].reverse().find((m) => m.to === phone && /is your Frostride code/.test(m.body));
  return msg?.body.slice(0, 6);
};

async function signUpShipper(call, phone, name) {
  assert.equal((await call('POST', '/api/shipper/code', { phone })).status, 200);
  const v = await call('POST', '/api/shipper/verify', { phone, code: lastCode(phone) });
  assert.equal(v.data.isNew, true);
  const s = await call('POST', '/api/shipper/signup', { signupToken: v.data.signupToken, name });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  return s.data.me;
}

async function signUpDriver(call, phone, plate, capacity = 12) {
  await call('POST', '/api/driver/code', { phone });
  const v = await call('POST', '/api/driver/verify', { phone, code: lastCode(phone) });
  const s = await call('POST', '/api/driver/signup', {
    signupToken: v.data.signupToken,
    name: 'Hany Saber',
    plate,
    capacity,
    documents: { license: PHOTO, truck: PHOTO },
  });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  return s.data.me;
}

async function adminClient() {
  app.db.run(
    "INSERT OR IGNORE INTO users (id, role, email, name, password_hash, disabled, created_at) VALUES ('admin-1', 'admin', 'ops@example.com', 'Ops', ?, 0, ?)",
    hashPassword('a-long-test-password'),
    Date.now(),
  );
  const call = client();
  const r = await call('POST', '/api/admin/signin', { email: 'ops@example.com', password: 'a-long-test-password' });
  assert.equal(r.status, 200);
  return call;
}

test('health answers', async () => {
  const r = await client()('GET', '/api/health');
  assert.deepEqual(r.data, { ok: true, version: '1.0.0' });
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
});

test('sign-in codes: wrong codes count, then lock', async () => {
  const call = client();
  const phone = '01009990001';
  await call('POST', '/api/shipper/code', { phone });
  for (let i = 0; i < 5; i++) {
    const r = await call('POST', '/api/shipper/verify', { phone, code: '000000' === lastCode(phone) ? '111111' : '000000' });
    assert.equal(r.data.error.code, 'wrong_code');
  }
  const locked = await call('POST', '/api/shipper/verify', { phone, code: lastCode(phone) });
  assert.equal(locked.data.error.code, 'code_locked');
  const again = await call('POST', '/api/shipper/code', { phone });
  assert.equal(again.status, 429, 'second code within 45 s is refused');
});

test('bad phone numbers are refused', async () => {
  const r = await client()('POST', '/api/shipper/code', { phone: '12345' });
  assert.equal(r.data.error.code, 'bad_phone');
});

test('signed-out requests get 401, cross-site writes get 403', async () => {
  const call = client();
  assert.equal((await call('GET', '/api/shipper/trips')).status, 401);
  const evil = await call('POST', '/api/shipper/code', { phone: '01009990002' }, { origin: 'https://evil.example' });
  assert.equal(evil.status, 403);
  const form = await fetch(`${base}/api/shipper/code`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'phone=01009990002' });
  assert.equal(form.status, 415);
});

test('the whole trip: book, dispatch, accept, steps, cash, earnings, receipt link', async () => {
  const admin = await adminClient();
  const shipper = client();
  const me = await signUpShipper(shipper, '01001112233', 'Nilebrook Dairy');
  assert.equal(me.name, 'Nilebrook Dairy');

  const driver = client();
  const d = await signUpDriver(driver, '01005550201', 'cai1234');
  assert.equal(d.status, 'pending');
  assert.equal(d.plate, 'CAI 1234');
  assert.equal((await driver('POST', '/api/driver/online', { online: true })).status, 403, 'pending drivers cannot go online');

  const list = await admin('GET', '/api/admin/drivers');
  assert.ok(list.data.drivers.some((x) => x.id === d.id && x.status === 'pending'));
  const detail = await admin('GET', `/api/admin/drivers/${d.id}`);
  assert.equal(detail.data.driver.documents.length, 2);
  const img = await fetch(base + detail.data.driver.documents[0].image);
  assert.equal(img.status, 200, 'signed document link works');
  assert.equal(img.headers.get('content-type'), 'image/jpeg');
  const tampered = await fetch(base + detail.data.driver.documents[0].image.replace(/sig=./, 'sig=A'));
  assert.equal(tampered.status, 403);
  await admin('POST', `/api/admin/drivers/${d.id}/review`, { decision: 'approve' });

  // Driver goes online near Obour.
  assert.equal((await driver('POST', '/api/driver/online', { online: true })).status, 200);
  await driver('POST', '/api/driver/location', { lat: 30.2, lng: 31.45, heading: 90, speed: 10 });

  const quote = await shipper('POST', '/api/shipper/quote', { pickup: OBOUR, dropoff: TANTA, temp: 'chilled' });
  assert.equal(quote.status, 200);
  assert.ok(quote.data.price.total >= 1500);

  const booked = await shipper('POST', '/api/shipper/trips', { pickup: OBOUR, dropoff: TANTA, temp: 'chilled', cargo: 'dairy', pallets: 6, paymentMethod: 'cash' });
  assert.equal(booked.status, 200, JSON.stringify(booked.data));
  const trip = booked.data.trip;
  assert.equal(trip.status, 'searching');
  assert.equal(trip.price.total, quote.data.price.total);

  app.service.dispatch();
  const offer = await driver('GET', '/api/driver/offer');
  assert.equal(offer.data.offer.id, trip.id);
  assert.equal(offer.data.offer.shipper.phone, undefined, 'no shipper phone before accepting');

  // Another company cannot see this trip.
  const other = client();
  await signUpShipper(other, '01001112244', 'Other Co');
  assert.equal((await other('GET', `/api/shipper/trips/${trip.id}`)).status, 404);

  const accepted = await driver('POST', `/api/driver/trips/${trip.id}/accept`);
  assert.equal(accepted.data.trip.status, 'accepted');
  assert.ok(app.sms.outbox.some((m) => m.to === '01001112233' && /on the way/.test(m.body)), 'shipper got a text');

  // Too far from the pickup to arrive.
  await driver('POST', '/api/driver/location', { lat: 30.6, lng: 31.2 });
  const far = await driver('POST', `/api/driver/trips/${trip.id}/arrived`);
  assert.equal(far.data.error.code, 'too_far');
  await driver('POST', '/api/driver/location', { lat: OBOUR.lat, lng: OBOUR.lng });
  assert.equal((await driver('POST', `/api/driver/trips/${trip.id}/arrived`)).data.trip.status, 'at_pickup');

  const noPhoto = await driver('POST', `/api/driver/trips/${trip.id}/loaded`, { temperature: 4 });
  assert.equal(noPhoto.data.error.code, 'bad_image');
  const loaded = await driver('POST', `/api/driver/trips/${trip.id}/loaded`, { temperature: 4.2, photo: PHOTO });
  assert.equal(loaded.data.trip.status, 'on_road');

  // Halfway: the shipper sees the truck, ETA and remaining route.
  await driver('POST', '/api/driver/location', { lat: 30.5, lng: 31.23, heading: 320 });
  const mid = await shipper('GET', `/api/shipper/trips/${trip.id}`);
  assert.ok(mid.data.trip.position);
  assert.ok(mid.data.trip.etaMinutes > 0);
  assert.ok(mid.data.trip.lines.done.length > 1);
  assert.equal(mid.data.trip.driver.phone, '01005550201');

  const shipperCannot = await shipper('POST', `/api/shipper/trips/${trip.id}/cancel`);
  assert.equal(shipperCannot.data.error.code, 'too_late');

  // Public tracking link hides phones and prices.
  const token = mid.data.trip.shareUrl.split('/t/')[1];
  const pub = await client()('GET', `/api/public/track/${token}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.data.driver.phone, null);
  assert.equal(pub.data.price, undefined);
  assert.equal(pub.data.shipper, undefined);

  await driver('POST', '/api/driver/location', { lat: TANTA.lat, lng: TANTA.lng });
  const noCash = await driver('POST', `/api/driver/trips/${trip.id}/delivered`, { temperature: 5, photo: PHOTO });
  assert.equal(noCash.data.error.code, 'cash_needed');
  const done = await driver('POST', `/api/driver/trips/${trip.id}/delivered`, { temperature: 5, photo: PHOTO, cashCollected: true });
  assert.equal(done.data.trip.status, 'delivered');

  const receipt = await shipper('GET', `/api/shipper/trips/${trip.id}`);
  assert.equal(receipt.data.trip.status, 'delivered');
  assert.ok(receipt.data.trip.photos.delivery.startsWith('/api/files/'));
  assert.deepEqual([receipt.data.trip.tempSummary.min, receipt.data.trip.tempSummary.max], [4.2, 5]);

  const earn = await driver('GET', '/api/driver/earnings');
  assert.equal(earn.data.trips.length, 1);
  assert.equal(earn.data.total, trip.pay ?? receipt.data.trip.pay);
  assert.equal(earn.data.owed, earn.data.total - receipt.data.trip.price.total, 'cash collected is netted off');
});

test('sensor readings attach to the live trip and alert when out of range', async () => {
  const admin = await adminClient();
  const shipper = client();
  await signUpShipper(shipper, '01001112255', 'Wahat Frozen');
  const driver = client();
  const d = await signUpDriver(driver, '01005550202', 'SHR 2210', 18);
  await admin('POST', `/api/admin/drivers/${d.id}/review`, { decision: 'approve' });
  const { data } = await admin('POST', `/api/admin/drivers/${d.id}/sensor-key`);
  assert.match(data.key, /^frs_/);

  await driver('POST', '/api/driver/online', { online: true });
  await driver('POST', '/api/driver/location', { lat: 30.22, lng: 31.46 });
  const booked = await shipper('POST', '/api/shipper/trips', { pickup: OBOUR, dropoff: TANTA, temp: 'frozen', cargo: 'frozen', pallets: 10, paymentMethod: 'cash' });
  app.service.dispatch();
  await driver('POST', `/api/driver/trips/${booked.data.trip.id}/accept`);

  const send = (body, key = data.key) => fetch(`${base}/api/telemetry`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify(body) });
  assert.equal((await send({ temperature: -18.4 }, 'frs_wrongwrongwrongwrongwrong')).status, 401);
  const ok = await (await send({ temperature: -18.4 })).json();
  assert.equal(ok.stored, true);
  const t = await shipper('GET', `/api/shipper/trips/${booked.data.trip.id}`);
  assert.equal(t.data.trip.temperature, -18.4);
  assert.equal(t.data.trip.temperatureSource, 'sensor');

  await send({ temperature: -9 });
  assert.ok(app.sms.outbox.some((m) => m.to === '01001112255' && /temperature alert/.test(m.body)));
});

test('loads expire when nobody takes them, and shippers can cancel before pickup', async () => {
  const shipper = client();
  await signUpShipper(shipper, '01001112266', 'Corniche Ice Cream');
  const booked = await shipper('POST', '/api/shipper/trips', { pickup: TANTA, dropoff: OBOUR, temp: 'cool', cargo: 'produce', pallets: 24, paymentMethod: 'cash' });
  const id = booked.data.trip.id;
  app.db.run('UPDATE trips SET search_started_at = ? WHERE id = ?', Date.now() - 11 * 60_000, id);
  app.service.dispatch();
  assert.equal((await shipper('GET', `/api/shipper/trips/${id}`)).data.trip.status, 'expired');

  const again = await shipper('POST', '/api/shipper/trips', { pickup: TANTA, dropoff: OBOUR, temp: 'cool', cargo: 'produce', pallets: 3, paymentMethod: 'cash' });
  const cancelled = await shipper('POST', `/api/shipper/trips/${again.data.trip.id}/cancel`);
  assert.equal(cancelled.data.trip.status, 'cancelled');

  const invoice = await shipper('POST', '/api/shipper/trips', { pickup: TANTA, dropoff: OBOUR, temp: 'cool', cargo: 'produce', pallets: 3, paymentMethod: 'invoice' });
  assert.equal(invoice.data.error.code, 'no_invoice');
});

test('pricing: only admins change it, and values are checked', async () => {
  const admin = await adminClient();
  const bad = await admin('POST', '/api/admin/pricing', { pricing: { ratePerKm: 0, minimumFare: 1500, driverShare: 85, extras: { frozen: 35, chilled: 20, cool: 10 } } });
  assert.equal(bad.status, 400);
  assert.ok(bad.data.error.fields.ratePerKm);
  const ok = await admin('POST', '/api/admin/pricing', { pricing: { ratePerKm: 25, minimumFare: 1500, driverShare: 80, extras: { frozen: 35, chilled: 20, cool: 10 } } });
  assert.equal(ok.data.pricing.ratePerKm, 25);
  const shipper = client();
  await signUpShipper(shipper, '01001112277', 'Price Check Co');
  assert.equal((await shipper('POST', '/api/admin/pricing', { pricing: {} })).status, 401);
});

test('admin sign-in: wrong passwords are refused and rate limited', async () => {
  await adminClient();
  const call = client();
  for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/admin/signin', { email: 'ops@example.com', password: 'wrong' })).status, 401);
  assert.equal((await call('POST', '/api/admin/signin', { email: 'ops@example.com', password: 'a-long-test-password' })).status, 429);
});

test('pay weeks start on Saturday in Cairo', () => {
  const tue = Date.UTC(2026, 11, 1, 12); // Tuesday 1 Dec 2026
  const ws = weekStart(tue);
  assert.equal(new Date(ws + 2 * 3_600_000).getUTCDay(), 6);
  assert.equal(nextWeek(ws) - ws, 7 * 86_400_000);
});
