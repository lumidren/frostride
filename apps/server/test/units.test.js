// Unit tests for the parts that talk to outside services (map search, road
// routes, Twilio) and for serving the built apps. `fetch` is replaced by a stub
// here, so no test sends anything to OpenStreetMap, OSRM or Twilio.

import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { openDatabase } from '../src/db.js';
import { createGeo, checkPoint } from '../src/geo.js';
import { createSms, toE164 } from '../src/sms.js';
import { serveStatic } from '../src/http.js';

const realFetch = globalThis.fetch;
let calls;
/** Replaces fetch with one that records each call and answers with `reply(url, init)`. */
function stubFetch(reply) {
  calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    const r = await reply(String(url), init);
    if (r instanceof Error) throw r;
    const { status = 200, body = {} } = r;
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  };
}
afterEach(() => {
  globalThis.fetch = realFetch;
});

// ------------------------------------------------------------------ maps

const GEO = { geocoderUrl: 'https://geocoder.test', geocoderEmail: 'ops@frostride.test', routerUrl: 'https://router.test', countries: 'eg', geocoderGapMs: 0, routerGapMs: 0 };
let geo;
let db;
let logged;
beforeEach(() => {
  db = openDatabase(':memory:');
  logged = [];
  geo = createGeo({ db, config: { geo: GEO }, log: { warn: (m) => logged.push(m) } });
});

const NOMINATIM = [
  { lat: '30.2236123', lon: '31.4627456', name: 'Obour Market', display_name: 'Obour Market, Obour, Qalyubia, Egypt', address: { suburb: 'Obour', city: 'Obour City', state: 'Qalyubia' } },
  { lat: '30.0444', lon: '31.2357', name: '', display_name: 'Tahrir Square, Cairo', address: { road: 'Tahrir Square', city: 'Cairo', state: 'Cairo' } },
];

test('map search turns geocoder results into places and asks politely', async () => {
  stubFetch(() => ({ body: NOMINATIM }));
  const out = await geo.search('  obour   market ');
  assert.deepEqual(out, [
    { name: 'Obour Market', detail: 'Obour, Obour City, Qalyubia', lat: 30.223612, lng: 31.462746 },
    { name: 'Tahrir Square', detail: 'Cairo', lat: 30.0444, lng: 31.2357 },
  ]);
  const url = new URL(calls[0].url);
  assert.equal(url.origin + url.pathname, 'https://geocoder.test/search');
  assert.equal(url.searchParams.get('q'), 'obour market');
  assert.equal(url.searchParams.get('countrycodes'), 'eg');
  assert.match(calls[0].init.headers['User-Agent'], /^Frostride\/1\.0 \(ops@frostride\.test\)$/);
});

test('map search answers repeats from the cache and skips short or long queries', async () => {
  stubFetch(() => ({ body: NOMINATIM }));
  await geo.search('Obour Market');
  await geo.search('obour market');
  assert.equal(calls.length, 1, 'the second search came from the cache');
  assert.deepEqual(await geo.search('ab'), []);
  await assert.rejects(geo.search('x'.repeat(121)), { status: 400, code: 'too_long' });
  assert.equal(calls.length, 1);
});

test('a geocoder outage is a 503 and the log names only the host, not the address', async () => {
  stubFetch(() => ({ status: 502 }));
  await assert.rejects(geo.search('Obour Market'), { status: 503, code: 'geo_unavailable' });
  stubFetch(() => new TypeError('fetch failed'));
  await assert.rejects(geo.search('Tanta station'), { status: 503, code: 'geo_unavailable' });
  assert.equal(logged.length, 2);
  for (const line of logged) {
    assert.match(line, /geocoder\.test/);
    assert.doesNotMatch(line, /Obour|Tanta|search\?/);
  }
});

test('reverse lookup keeps the pin position and refuses a spot with no address', async () => {
  stubFetch(() => ({ body: { lat: '30.1', lon: '31.3', name: 'Ring Road', address: { city: 'Cairo' } } }));
  assert.deepEqual(await geo.reverse(30.123456, 31.345678), { name: 'Ring Road', detail: 'Cairo', lat: 30.123456, lng: 31.345678 });
  // A pin a few metres away is answered from the cache, still at its own position.
  assert.deepEqual(await geo.reverse(30.12346, 31.34568), { name: 'Ring Road', detail: 'Cairo', lat: 30.12346, lng: 31.34568 });
  assert.equal(calls.length, 1);
  stubFetch(() => ({ body: { error: 'Unable to geocode' } }));
  await assert.rejects(geo.reverse(29.5, 31.0), { status: 400, code: 'no_address' });
});

test('road routes come back as lat/lng points with km and minutes, and are cached', async () => {
  const coordinates = [[31.2357, 30.0444], [31.3, 30.1], [31.4627, 30.2236]];
  stubFetch(() => ({ body: { code: 'Ok', routes: [{ distance: 31_449, duration: 2_430, geometry: { coordinates } }] } }));
  const from = { lat: 30.0444, lng: 31.2357 };
  const to = { lat: 30.2236, lng: 31.4627 };
  const out = await geo.route(from, to);
  assert.equal(out.km, 31.4);
  assert.equal(out.minutes, 41);
  assert.deepEqual(out.points[0], [30.0444, 31.2357]);
  assert.deepEqual(out.points.at(-1), [30.2236, 31.4627]);
  assert.match(calls[0].url, /^https:\/\/router\.test\/route\/v1\/driving\/31\.2357,30\.0444;31\.4627,30\.2236\?/);
  await geo.route(from, to);
  assert.equal(calls.length, 1, 'the second route came from the cache');
});

test('no road route is a clear 400, and points outside Egypt are refused before any call', async () => {
  stubFetch(() => ({ body: { code: 'NoRoute', routes: [] } }));
  await assert.rejects(geo.route({ lat: 30, lng: 31 }, { lat: 31, lng: 32 }), { status: 400, code: 'no_route' });
  const before = calls.length;
  await assert.rejects(geo.route({ lat: 51.5, lng: -0.12 }, { lat: 30, lng: 31 }), { status: 400, code: 'outside_area' });
  assert.throws(() => checkPoint(Number.NaN, 31), { code: 'bad_point' });
  assert.throws(() => checkPoint(30, 200), { code: 'bad_point' });
  assert.equal(calls.length, before);
});

test('one user cannot queue more than two map requests at a time', async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  stubFetch(async () => {
    await gate;
    return { body: NOMINATIM };
  });
  const first = geo.search('first place', 'user:1');
  const second = geo.search('second place', 'user:1');
  const third = geo.search('third place', 'user:1');
  // The first is running; the second and third wait, and a fourth is refused.
  await assert.rejects(geo.search('fourth place', 'user:1'), { status: 503, code: 'geo_busy' });
  const other = geo.search('other user', 'user:2');
  release();
  await Promise.all([first, second, third, other]);
});

test('prune drops cached map answers older than 30 days', async () => {
  stubFetch(() => ({ body: NOMINATIM }));
  await geo.search('Obour Market');
  db.run('UPDATE geo_cache SET created_at = ?', Date.now() - 31 * 86_400_000);
  geo.prune();
  assert.equal(db.one('SELECT COUNT(*) AS n FROM geo_cache').n, 0);
});

// ------------------------------------------------------------------- SMS

test('Egyptian numbers are sent to Twilio in international form', () => {
  assert.equal(toE164('01012345678'), '+201012345678');
  assert.equal(toE164('+20 101 234 5678'), '+201012345678');
  assert.equal(toE164('201012345678'), '+201012345678');
});

test('the Twilio sender posts the right form with basic auth', async () => {
  stubFetch(() => ({ status: 201, body: { sid: 'SM1' } }));
  const sms = createSms({ sms: { provider: 'twilio', twilioSid: 'AC123', twilioToken: 'tok', twilioFrom: '+15550001111' } });
  await sms.send('01012345678', 'Your Frostride code is 123456');
  const { url, init } = calls[0];
  assert.equal(url, 'https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json');
  assert.equal(init.method, 'POST');
  assert.equal(init.headers.Authorization, `Basic ${Buffer.from('AC123:tok').toString('base64')}`);
  const form = new URLSearchParams(String(init.body));
  assert.equal(form.get('To'), '+201012345678');
  assert.equal(form.get('From'), '+15550001111');
  assert.equal(form.get('Body'), 'Your Frostride code is 123456');
  assert.ok(init.signal, 'the request has a timeout');
});

test('the Twilio sender uses a messaging service when one is set', async () => {
  stubFetch(() => ({ status: 201 }));
  const sms = createSms({ sms: { provider: 'twilio', twilioSid: 'AC123', twilioToken: 'tok', twilioFrom: '+15550001111', twilioService: 'MG9' } });
  await sms.send('01012345678', 'hi');
  const form = new URLSearchParams(String(calls[0].init.body));
  assert.equal(form.get('MessagingServiceSid'), 'MG9');
  assert.equal(form.get('From'), null);
});

test('a Twilio refusal becomes an error with the code but without the phone number', async () => {
  stubFetch(() => ({ status: 400, body: { code: 21211, message: "The 'To' number +201012345678 is not a valid phone number." } }));
  const sms = createSms({ sms: { provider: 'twilio', twilioSid: 'AC123', twilioToken: 'tok', twilioFrom: '+15550001111' } });
  await assert.rejects(sms.send('01012345678', 'hi'), (err) => {
    assert.equal(err.message, 'Twilio 400 error 21211');
    return true;
  });
});

test('an unknown SMS provider is refused at start', () => {
  assert.throws(() => createSms({ sms: { provider: 'pigeon' } }), /Unknown SMS_PROVIDER "pigeon"/);
});

// ------------------------------------------------------------ built apps

async function staticServer(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'frostride-static-'));
  const appDir = path.join(dir, 'shipper');
  mkdirSync(path.join(appDir, 'assets'), { recursive: true });
  writeFileSync(path.join(appDir, 'index.html'), '<!doctype html><title>Shipper</title>');
  writeFileSync(path.join(appDir, 'assets', 'app-1a2b.js'), 'console.log(1)');
  writeFileSync(path.join(appDir, 'sitemap.xml'), '<?xml version="1.0"?><urlset/>');
  writeFileSync(path.join(dir, 'secret.txt'), 'not public');
  mkdirSync(path.join(appDir, 'ar'));
  writeFileSync(path.join(appDir, 'ar', 'index.html'), '<!doctype html><title>عربي</title>');
  const mounts = [{ prefix: '/shipper/', dir: appDir }];
  const server = http.createServer((req, res) => {
    if (!serveStatic(req, res, new URL(req.url, 'http://x').pathname, mounts)) {
      res.writeHead(404);
      res.end('none');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => {
    server.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  return (p, init) => realFetch(base + p, { redirect: 'manual', ...init });
}

test('built apps: index revalidates, hashed assets are cached for a year', async (t) => {
  const get = await staticServer(t);
  const index = await get('/shipper/');
  assert.equal(index.status, 200);
  assert.equal(index.headers.get('cache-control'), 'no-cache');
  assert.match(index.headers.get('content-type'), /^text\/html/);
  assert.match(await index.text(), /Shipper/);
  const asset = await get('/shipper/assets/app-1a2b.js');
  assert.equal(asset.status, 200);
  assert.equal(asset.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  const redirect = await get('/shipper');
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.get('location'), '/shipper/');
  // Search engines read the sitemap only when it is served as XML.
  assert.match((await get('/shipper/sitemap.xml')).headers.get('content-type'), /^application\/xml/);
  // A folder with its own page (the site's Arabic page at /ar/): typed without the slash, sent there.
  assert.equal((await get('/shipper/ar/')).status, 200);
  const ar = await get('/shipper/ar');
  assert.equal(ar.status, 301);
  assert.equal(ar.headers.get('location'), '/shipper/ar/');
  const head = await get('/shipper/', { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});

test('built apps: no file outside the app folder, no writes, no broken escapes', async (t) => {
  const get = await staticServer(t);
  for (const p of ['/shipper/..%2fsecret.txt', '/shipper/%2e%2e%2fsecret.txt', '/shipper/..%5csecret.txt', '/shipper/%E0%A4%A', '/shipper/missing.js', '/shipper/assets']) {
    const res = await get(p);
    assert.equal(res.status, 404, p);
    assert.doesNotMatch(await res.text(), /not public/, p);
  }
  assert.equal((await get('/shipper/', { method: 'POST' })).status, 404);
});
