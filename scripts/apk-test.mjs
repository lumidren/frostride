// End-to-end test of the two Android apps, on the Android emulator, against a real
// Frostride server that this script starts with a fresh, temporary database.
//
//   npm run apk-test                 the APKs at the top of the repository
//   npm run apk-test -- --built      the APKs just built in android/*/build/outputs
//
// Needs: `npm run build` done, the Android SDK (adb), and the emulator running
// (Android Studio's Device Manager, or `emulator -avd <name>`). It reinstalls both apps,
// which wipes their data. Every step is checked on the screen the way a person would
// see it, and a screenshot of each step is saved (the folder is printed at the end).
//
// What it covers, in order:
//   1. a shipper app with no server shows "Can't reach the test server", not a white page;
//   2. typing the address there connects;
//   3. a new shipper signs in with a texted code and creates the company;
//   4. books a load, with the phone keyboard open when tapping Book truck;
//   5. a new driver signs up with two camera photos and waits for review;
//   6. the team approves the driver; the driver goes online and allows location;
//   7. the load rings in; accept, arrived, loaded (camera photo, temperature typed with
//      the keyboard open), drive, delivered (photo, temperature, cash);
//   8. the shipper sees the delivery and a receipt with both photos and the readings;
//   9. with the phone locked and the screen off, a new load wakes it and shows over the
//      lock screen.

import { execFileSync, spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const args = process.argv.slice(2);
const SHIPPER = 'com.lumidren.frostride.shipper';
const DRIVER = 'com.lumidren.frostride.driver';
const PORT = 8787;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ setup checks

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(process.env.LOCALAPPDATA ?? path.join(process.env.HOME ?? '', 'Android'), 'Android', 'Sdk');
const adbPath = [path.join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb'), 'adb'].find((p) => p === 'adb' || existsSync(p));
const apks = args.includes('--built')
  ? { shipper: path.join(root, 'android/shipper/build/outputs/apk/release/shipper-release.apk'), driver: path.join(root, 'android/driver/build/outputs/apk/release/driver-release.apk') }
  : { shipper: path.join(root, 'Frostride-1.0.0.apk'), driver: path.join(root, 'Frostride-Driver-1.0.0.apk') };
for (const f of Object.values(apks)) if (!existsSync(f)) fail(`Missing ${path.relative(root, f)}.`);
for (const app of ['shipper', 'driver']) if (!existsSync(path.join(root, 'apps', app, 'dist', 'index.html'))) fail('Run "npm run build" first.');

function adb(...a) {
  return execFileSync(adbPath, a, { encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] });
}
function adbRaw(...a) {
  return execFileSync(adbPath, a, { timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
}
let devices;
try {
  devices = adb('devices').split('\n').slice(1).filter((l) => /\tdevice$/.test(l.trim()) || /\tdevice\b/.test(l));
} catch {
  fail('adb not found. Install the Android SDK platform-tools, or set ANDROID_HOME.');
}
if (devices.length !== 1) fail(`Connect exactly one device; adb sees ${devices.length}. Start the emulator first.`);
if (adb('shell', 'getprop', 'ro.kernel.qemu').trim() !== '1' && adb('shell', 'getprop', 'ro.boot.qemu').trim() !== '1') {
  fail('This test moves the phone\'s GPS, so it runs on the Android emulator only.');
}

function lanAddress() {
  const found = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const i of list ?? []) {
      if (i.family !== 'IPv4' || i.internal || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)) continue;
      found.push({ address: i.address, wifi: /wi-?fi|wlan|wireless/i.test(name) });
    }
  }
  return (found.find((f) => f.wifi) ?? found[0])?.address;
}
const lan = lanAddress() ?? fail('No private network address found on this PC. Connect to Wi-Fi.');
const ADDRESS = `${lan}:${PORT}`;

const shots = mkdtempSync(path.join(tmpdir(), 'frostride-apk-test-'));
const passed = [];
function fail(message) {
  console.error(`\nFAILED: ${message}`);
  if (typeof shots !== 'undefined') console.error(`Screenshots: ${shots}`);
  process.exit(1);
}

// ------------------------------------------------------------------ the screen

/** Visible things on screen with a text or description: { text, cls, x, y, top, bottom }. */
function screen() {
  // The dump waits for a still screen; a spinner can make it give up. Then: nothing yet.
  let xml;
  try {
    adb('shell', 'uiautomator', 'dump', '/sdcard/frostride-ui.xml');
    xml = adb('exec-out', 'cat', '/sdcard/frostride-ui.xml');
  } catch {
    return [];
  }
  const nodes = [];
  for (const m of xml.matchAll(/<node ([^>]*?)\/?>/g)) {
    const attr = (k) => (m[1].match(new RegExp(`\\b${k}="([^"]*)"`)) ?? [])[1] ?? '';
    const b = attr('bounds').match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (!b) continue;
    const [x1, y1, x2, y2] = b.slice(1).map(Number);
    if (x2 <= x1 || y2 <= y1) continue;
    const text = (attr('text') || attr('content-desc')).replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/​/g, '').trim();
    nodes.push({ text, cls: attr('class'), x: (x1 + x2) >> 1, y: (y1 + y2) >> 1, top: y1, bottom: y2, left: x1, right: x2 });
  }
  return nodes;
}
const screenHeight = Number(adb('shell', 'wm', 'size').match(/(\d+)x(\d+)/)?.[2] ?? 2400);
const matches = (n, want) => (want instanceof RegExp ? want.test(n.text) : n.text.toLowerCase() === want.toLowerCase());
const contains = (n, want) => (want instanceof RegExp ? want.test(n.text) : n.text.toLowerCase().includes(want.toLowerCase()));

/** Waits until something with this text is on screen; exact text first, then text containing it. */
async function waitFor(want, seconds = 20, { anywhere = false } = {}) {
  const until = Date.now() + seconds * 1000;
  for (;;) {
    const nodes = screen();
    const hit = nodes.find((n) => matches(n, want)) ?? nodes.find((n) => contains(n, want));
    // A page element below the visible part of the screen is reported squeezed onto the
    // bottom edge, on top of others: scroll it into view first.
    const squeezed = hit && nodes.some((n) => n !== hit && n.text && n.text !== hit.text && n.top === hit.top && n.bottom === hit.bottom && n.left === hit.left && n.right === hit.right);
    // Near the bottom edge a tap can land on the system's navigation area: scroll first.
    if (hit && !squeezed && (anywhere || hit.bottom < screenHeight - 60)) return hit;
    if (Date.now() > until) throw new Error(`"${want}" did not appear${hit ? ' where it can be tapped' : ''}`);
    if (hit) {
      adb('shell', 'input', 'swipe', '540', String(Math.round(screenHeight * 0.75)), '540', String(Math.round(screenHeight * 0.35)), '300');
      await sleep(600);
      continue;
    }
    if (Date.now() > until) throw new Error(`"${want}" did not appear`);
    await sleep(700);
  }
}
const visible = (want) => screen().some((n) => contains(n, want) && n.top < screenHeight);
/** Scrolls the page down by most of a screen. */
async function scrollDown() {
  adb('shell', 'input', 'swipe', '540', String(Math.round(screenHeight * 0.8)), '540', String(Math.round(screenHeight * 0.25)), '350');
  await sleep(900);
}
async function tap(want, seconds, opts) {
  const n = await waitFor(want, seconds, opts);
  adb('shell', 'input', 'tap', String(n.x), String(n.y));
  await sleep(700);
}
/** Types into the text field under (or holding) the given label. */
async function fill(label, value) {
  const l = await waitFor(label);
  // A field's label sits inside its box, or on its top edge once it has a value.
  const fields = screen().filter((n) => /EditText/.test(n.cls));
  const own = fields.filter((n) => n.left <= l.x && l.x <= n.right && n.top - 70 <= l.y && l.y <= n.bottom);
  const below = fields.filter((n) => n.top >= l.y - 70 && n.left <= l.x && l.x <= n.right).sort((a, b) => a.top - b.top);
  const field = own.sort((a, b) => Math.abs(a.y - l.y) - Math.abs(b.y - l.y))[0] ?? below[0] ?? l;
  adb('shell', 'input', 'tap', String(field.x), String(field.y));
  await sleep(900);
  adb('shell', 'input', 'text', String(value).replace(/ /g, '%s'));
  await sleep(700);
}
function shot(name) {
  writeFileSync(path.join(shots, `${String(passed.length + 1).padStart(2, '0')}-${name}.png`), adbRaw('exec-out', 'screencap', '-p'));
}
async function step(name, fn) {
  process.stdout.write(`${name} ... `);
  try {
    await fn();
    shot(name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50));
    passed.push(name);
    console.log('ok');
  } catch (err) {
    console.log('FAILED');
    shot('failed');
    fail(`${name}: ${err.message}`);
  }
}
async function launch(pkg) {
  adb('shell', 'monkey', '-p', pkg, '-c', 'android.intent.category.LAUNCHER', '1');
  await sleep(2500);
}
/**
 * Going online: Android asks for the location and then the notifications, a few seconds
 * after the tap. Answer each, until the server has a fresh position from this driver and
 * no question is left on screen.
 */
async function allowPermissionsUntilTracked(driverId, since) {
  const until = Date.now() + 45_000;
  while (Date.now() < until) {
    const nodes = screen();
    const button = nodes.find((n) => /^(While using the app|Allow)$/.test(n.text));
    if (button) {
      adb('shell', 'input', 'tap', String(button.x), String(button.y));
      await sleep(1500);
      continue;
    }
    const seen = db.one('SELECT last_seen FROM drivers WHERE user_id = ?', driverId)?.last_seen ?? 0;
    if (seen > since && nodes.length && !nodes.some((n) => /Allow Frostride Driver/.test(n.text))) return;
    await sleep(1000);
  }
  throw new Error('no position from the phone reached the server');
}
// The camera app's own buttons sit at the very bottom, and swiping there changes its mode.
// Takes a photo through the app's photo button and the phone's camera app. The
// emulator's camera sometimes ignores the shutter; then back out, restart it and try
// again, as a person would.
async function photo(button) {
  for (let attempt = 1; ; attempt++) {
    await tap(button);
    try {
      await waitFor('Shutter', 15, { anywhere: true });
      await sleep(2000);
      await tap('Shutter', 10, { anywhere: true });
      await tap('Done', 8, { anywhere: true });
      await sleep(2500);
      return;
    } catch (err) {
      if (attempt === 3) throw err;
      adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
      await sleep(1500);
      adb('shell', 'am', 'force-stop', 'com.android.camera2');
      await sleep(1500);
    }
  }
}
const gps = (lat, lng) => adb('emu', 'geo', 'fix', String(lng), String(lat));
/** On the "Can't reach the test server" screen: replace the address and connect. */
async function connectTo(address) {
  await waitFor("Can't reach the test server", 25);
  const field = screen().find((n) => /EditText/.test(n.cls)) ?? (await waitFor('http://'));
  adb('shell', 'input', 'tap', String(field.x), String(field.y));
  await sleep(600);
  adb('shell', 'input', 'keyevent', 'KEYCODE_MOVE_END');
  for (let i = 0; i < 40; i++) adb('shell', 'input', 'keyevent', 'KEYCODE_DEL');
  adb('shell', 'input', 'text', address);
  await sleep(500);
  await tap('Connect');
}

// ------------------------------------------------------------------ the server

// Its own process, as `npm run phone` runs it: this script waits on adb a lot, and a
// server inside it would stall meanwhile.
const { hashPassword } = await import(pathToFileURL(path.join(root, 'apps/server/src/auth.js')).href);
const dataDir = mkdtempSync(path.join(tmpdir(), 'frostride-apk-data-'));
const serverEnv = {
  ...process.env,
  NODE_ENV: 'development',
  DATA_DIR: dataDir,
  APP_SECRET: `apk-test-${Date.now()}-`.padEnd(40, 'x'),
  SMS_PROVIDER: 'console',
  PUBLIC_URL: `http://${ADDRESS}`,
  SERVE_STATIC: '1',
  HOST: '0.0.0.0',
  PORT: String(PORT),
  APPS_DIR: path.join(root, 'apps'),
  // A person answers a ringing load in seconds; reading the screen over adb takes a few
  // seconds a time, so the test gives offers a minute instead of 20 s.
  OFFER_SECONDS: '60',
};
let server = null;
let serverOut = '';
async function startServer() {
  server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'apps/server/src/main.js'], { cwd: root, env: serverEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  server.stdout.on('data', (d) => (serverOut += d));
  server.stderr.on('data', (d) => (serverOut += d));
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) return;
    } catch {}
    await sleep(500);
  }
  fail(`The server did not start:
${serverOut}`);
}
process.on('exit', () => server?.kill());
/** The server's database, opened alongside it, for the team's side of the test. */
let sqlite = null;
const db = {
  open() {
    sqlite ??= new DatabaseSync(path.join(dataDir, 'frostride.db'));
    sqlite.exec('PRAGMA busy_timeout = 5000');
    return sqlite;
  },
  one: (sql, ...a) => db.open().prepare(sql).get(...a) ?? null,
  run: (sql, ...a) => db.open().prepare(sql).run(...a),
};
/** The newest sign-in code the server printed for a phone. */
const code = (phone) => [...serverOut.matchAll(new RegExp(String.raw`\[sms to ${phone}\] (\d{6})`, 'g'))].at(-1)?.[1];
/** A signed-in API client, for bookings the test makes without a phone. */
async function apiClient(role, phone, signup) {
  const jar = new Map();
  const call = async (method, p, body, headers = {}) => {
    const res = await fetch(`http://127.0.0.1:${PORT}/api/${role}${p}`, { method, headers: { 'content-type': 'application/json', cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers }, body: body && JSON.stringify(body) });
    for (const c of res.headers.getSetCookie()) {
      const [k, v] = c.split(';')[0].split('=');
      if (v) jar.set(k, v);
    }
    const data = await res.json();
    if (!res.ok) throw new Error(`${p}: ${res.status} ${JSON.stringify(data)}`);
    return data;
  };
  await call('POST', '/code', { phone });
  await sleep(500);
  const v = await call('POST', '/verify', { phone, code: code(phone) });
  if (v.signupToken) await call('POST', '/signup', { signupToken: v.signupToken, ...signup }, { 'x-signup-token': v.signupToken });
  return call;
}
const place = { obour: { lat: 30.2236, lng: 31.4627 }, tanta: { lat: 30.7865, lng: 31.0004 } };
const SHIPPER_PHONE = '01009991001';
const DRIVER_PHONE = '01109991002';

// ------------------------------------------------------------------ the test

console.log(`Testing ${path.relative(root, apks.shipper)} and ${path.relative(root, apks.driver)} on the emulator, server at http://${ADDRESS}\n`);

await step('Install both apps fresh', async () => {
  for (const [pkg, apk] of [[SHIPPER, apks.shipper], [DRIVER, apks.driver]]) {
    adb('install', '-r', apk);
    adb('shell', 'pm', 'clear', pkg);
  }
  adb('shell', 'settings', 'put', 'secure', 'stylus_handwriting_enabled', '0');
  // A camera left open by an earlier, interrupted run can refuse to take pictures.
  adb('shell', 'am', 'force-stop', 'com.android.camera2');
  adb('shell', 'locksettings', 'set-disabled', 'false');
  adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
  adb('shell', 'wm', 'dismiss-keyguard');
  gps(place.obour.lat + 0.004, place.obour.lng - 0.003);
});

await step('No server: the shipper app says so instead of a white page', async () => {
  await launch(SHIPPER);
  await waitFor("Can't reach the test server", 25);
});

await startServer();

await step('Typing the address connects', async () => {
  await connectTo(ADDRESS);
  await waitFor('Sign in', 30);
});

await step('Shipper signs in with a texted code and creates the company', async () => {
  await fill('Mobile number', SHIPPER_PHONE);
  await tap('Send code');
  await waitFor('Enter the code');
  await fill('Code', code(SHIPPER_PHONE));
  await tap('Continue');
  await waitFor('Your company');
  await fill('Company name', 'Test Cold Foods');
  await tap('Create account');
  await waitFor(/^Pickup: /, 30);
});

await step('Shipper books a load, tapping Book truck with the keyboard open', async () => {
  await tap(/^Pickup: /);
  adb('shell', 'input', 'text', 'Obour');
  await tap(/^Obour Market/);
  await tap(/^Drop-off: /);
  adb('shell', 'input', 'text', 'Tanta');
  await tap(/^Tanta Gharbia/);
  await waitFor(/^EGP [\d,]+$/, 40);
  await fill('Note for the driver (optional)', 'Gate 3');
  if (visible(/^Trips$/)) throw new Error('the tab bar is showing over the keyboard');
  await tap('Book truck');
  await waitFor(/Finding a truck/, 20);
});

await step('Driver app connects and a new driver signs up with two camera photos', async () => {
  await launch(DRIVER);
  await sleep(3000);
  if (visible("Can't reach the test server")) await connectTo(ADDRESS);
  await fill('Mobile number', DRIVER_PHONE);
  await tap('Send code');
  await waitFor('Enter the code');
  await fill('Code', code(DRIVER_PHONE));
  await tap('Continue');
  await waitFor('You and your truck', 20);
  await fill('Full name', 'Test Driver');
  await fill('Truck plate', 'TST 1234');
  await fill('Pallets it holds', '12');
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK');
  await sleep(800);
  await tap('You and your truck');
  const typed = screen().filter((n) => /EditText/.test(n.cls)).map((n) => n.text);
  if (!typed.includes('Test Driver') || !typed.includes('TST 1234') || !typed.includes('12')) throw new Error(`the form holds ${JSON.stringify(typed)}`);
  await photo('Photo of your driving license');
  await photo('Photo of the truck license');
  // The button is below the second photo; Android does not report it until it is on screen.
  for (let i = 0; i < 3 && !visible('Send for review'); i++) await scrollDown();
  await tap('Send for review');
  await waitFor('We are checking your documents', 30);
});

await step('The team approves the driver; the driver goes online', async () => {
  db.run("INSERT INTO users (id, role, email, name, password_hash, disabled, created_at) VALUES ('apk-admin', 'admin', 'apk@test.local', 'APK test', ?, 0, ?)", hashPassword('apk-test-only-password'), Date.now());
  const jar = [];
  const res = await fetch(`http://127.0.0.1:${PORT}/api/admin/signin`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'apk@test.local', password: 'apk-test-only-password' }) });
  jar.push(...res.headers.getSetCookie().map((c) => c.split(';')[0]));
  const driverId = db.one("SELECT id FROM users WHERE phone = ? AND role = 'driver'", DRIVER_PHONE).id;
  const r = await fetch(`http://127.0.0.1:${PORT}/api/admin/drivers/${driverId}/review`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: jar.join('; ') }, body: JSON.stringify({ decision: 'approve' }) });
  if (!r.ok) throw new Error(`approval refused: ${r.status}`);
  await waitFor(/^Online$|You are offline/, 30);
  const since = Date.now();
  await tap(/^Online$/);
  await allowPermissionsUntilTracked(driverId, since);
  await waitFor(/You are online|New load/, 20);
});

await step('The load rings in and the driver accepts it', async () => {
  // A missed offer comes back to the same driver a minute later.
  await waitFor('New load', 100);
  await tap('Accept', 15);
  await waitFor('Arrived at pickup', 20);
});

await step('Arrived at the pickup', async () => {
  await tap('Arrived at pickup');
  await waitFor(/^Loaded$/, 20);
});

await step('Loaded: camera photo, temperature typed, Confirm with the keyboard open', async () => {
  await tap(/^Loaded$/);
  await photo('Open camera');
  await fill('Temperature on the cooling unit', '4');
  if (visible(/^Earnings$/)) throw new Error('the tab bar is showing over the keyboard');
  await tap('Confirm loaded');
  await waitFor(/km to go/, 20);
});

await step('Delivered: photo, temperature (keyboard Done key), cash', async () => {
  const driverId = db.one("SELECT id FROM users WHERE phone = ? AND role = 'driver'", DRIVER_PHONE).id;
  // The drive itself: the server refuses a 100 km jump of GPS, so the truck is placed at
  // the drop-off, then the phone reports from there.
  db.run('UPDATE drivers SET last_lat = ?, last_lng = ?, last_seen = ?, anchor_lat = NULL, anchor_lng = NULL, anchor_at = NULL WHERE user_id = ?', place.tanta.lat - 0.001, place.tanta.lng + 0.001, Date.now(), driverId);
  gps(place.tanta.lat - 0.001, place.tanta.lng + 0.001);
  await sleep(7000);
  await tap(/^Delivered$/);
  await photo('Open camera');
  await fill('Temperature on the cooling unit', '5');
  adb('shell', 'input', 'keyevent', 'KEYCODE_ENTER');
  await sleep(800);
  await tap(/^I collected EGP/);
  await tap('Confirm delivered');
  await waitFor(/added to this week/, 20);
});

await step('Shipper sees the delivery and a receipt with photos and readings', async () => {
  await launch(SHIPPER);
  await tap('View receipt', 30);
  await waitFor('Receipt', 20);
  // The receipt is long: read down it.
  for (const want of [/Temperature stayed in range/, 'Paid in cash to the driver', 'At delivery']) {
    for (let i = 0; i < 6 && !visible(want); i++) await scrollDown();
    await waitFor(want, 10);
  }
  const t = db.one("SELECT pickup_photo, delivery_photo, status FROM trips WHERE shipper_id = (SELECT id FROM users WHERE phone = ? AND role = 'shipper')", SHIPPER_PHONE);
  if (t.status !== 'delivered' || !t.pickup_photo || !t.delivery_photo) throw new Error(`trip is ${t.status}, photos ${Boolean(t.pickup_photo)}/${Boolean(t.delivery_photo)}`);
});

await step('Phone locked, screen off: a new load wakes it over the lock screen', async () => {
  await launch(DRIVER);
  if (visible('Back to driving')) await tap('Back to driving');
  adb('shell', 'input', 'keyevent', 'KEYCODE_SLEEP');
  await sleep(3000);
  const other = await apiClient('shipper', '01009991003', { name: 'Second Test Co' });
  await other('POST', '/trips', { pickup: { ...place.tanta, name: 'Tanta', detail: '' }, dropoff: { lat: 31.0409, lng: 31.3785, name: 'Mansoura', detail: '' }, temp: 'frozen', cargo: 'frozen', pallets: 4, paymentMethod: 'cash' });
  await waitFor('New load', 60);
  if (!/mWakefulness=Awake/.test(adb('shell', 'dumpsys', 'power'))) throw new Error('the screen did not wake');
  if (!/showing=true/.test(adb('shell', 'dumpsys', 'window'))) throw new Error('the phone was unlocked, so this proves nothing');
  shot('new-load-over-the-lock-screen');
  await tap('Decline');
  adb('shell', 'wm', 'dismiss-keyguard');
});

server.kill();
console.log(`\nAll ${passed.length} steps passed. Screenshots: ${shots}`);
process.exit(0);
