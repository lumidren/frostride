// Arabic on the server: every message the apps can show and every text message has an
// Arabic version, errors answer in the app's language, and texts go in the person's language.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { strings } from '@frostride/data/i18n';
import { haversineKm } from '@frostride/data/geo';
import { loadConfig } from '../src/config.js';
import { createApp } from '../src/app.js';
import { hashPassword } from '../src/auth.js';
import '../src/ar.js';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');

/**
 * The sentences in the server's code that reach a person: single-quoted, starting with a
 * capital letter, with a space, ending in . ? ! or holding a {placeholder}. Log lines,
 * start-up errors for whoever runs the server and SQL are left out.
 */
export function serverSentences() {
  const found = new Map();
  // db.js only speaks to whoever runs the server, at start-up.
  for (const name of readdirSync(src).filter((f) => f.endsWith('.js') && !['ar.js', 'db.js'].includes(f))) {
    const lines = readFileSync(path.join(src, name), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (/^\s*(\/\/|\*)|\blog\.|console\.|throw new Error\(|\.exec\(|db\.(run|one|all)\(/.test(line)) return;
      for (const m of line.matchAll(/'((?:\\.|[^'\\])*)'/g)) {
        const s = m[1].replace(/\\'/g, "'");
        const translated = /\b(t|tr)\(\s*$/.test(line.slice(0, m.index));
        if (translated || (/^[A-Z][a-z]/.test(s) && / /.test(s) && /([.?!]|\{\w+\})$/.test(s.trim()))) found.set(s, `${name}:${i + 1}`);
      }
    });
  }
  return found;
}

test('Arabic: every server message and text has a translation', () => {
  const AR = strings('ar');
  const missing = [...serverSentences()].filter(([s]) => !(s in AR)).map(([s, where]) => `${where}  ${s}`);
  assert.deepEqual(missing, []);
});

test('Arabic: translations keep every {placeholder}', () => {
  const AR = strings('ar');
  const holes = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  const wrong = [...serverSentences().keys()].filter((s) => s in AR && holes(typeof AR[s] === 'string' ? AR[s] : AR[s].other) !== holes(s));
  assert.deepEqual(wrong, []);
});

// ---------------------------------------------------------------- the server speaking Arabic

const JPEG = Buffer.concat([Buffer.from('ffd8ffe000104a46494600010100000100010000ffdb0043', 'hex'), Buffer.alloc(65), Buffer.from('ffda000c03010002110311003f00', 'hex'), Buffer.alloc(300, 0x55), Buffer.from('ffd9', 'hex')]);
const PHOTO = `data:image/jpeg;base64,${JPEG.toString('base64')}`;
const OBOUR = { name: 'سوق العبور', detail: 'مدينة العبور', lat: 30.2236, lng: 31.4627 };
const TANTA = { name: 'طنطا', detail: 'الغربية', lat: 30.7865, lng: 31.0004 };
const fakeGeo = {
  async route(a, b) {
    const points = Array.from({ length: 11 }, (_, i) => [a.lat + ((b.lat - a.lat) * i) / 10, a.lng + ((b.lng - a.lng) * i) / 10]);
    const km = Math.round(haversineKm([a.lat, a.lng], [b.lat, b.lng]) * 12.5) / 10;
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
before(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'frostride-i18n-'));
  const config = loadConfig({ NODE_ENV: 'test', DATA_DIR: dir, APP_SECRET: 'i'.repeat(40), SMS_PROVIDER: 'console', PUBLIC_URL: 'http://localhost:9999', TRUST_PROXY: '1' });
  app = createApp({ config, log: { info() {}, warn() {}, error() {}, log() {} }, geo: fakeGeo });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
});
after(() => {
  app.close();
  rmSync(dir, { recursive: true, force: true });
});

let nextIp = 1;
/** A phone app in `lang`: every request says it, as packages/data/src/api.js does. */
function client(lang) {
  const jar = new Map();
  const ip = `198.19.0.${nextIp++}`;
  const call = async (method, url, body, headers = {}) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'accept-language': call.lang, ...(body ? { 'content-type': 'application/json' } : {}), cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), 'x-forwarded-for': ip, ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const c of res.headers.getSetCookie()) {
      const [k, v] = c.split(';')[0].split('=');
      if (v) jar.set(k, v);
      else jar.delete(k);
    }
    return { status: res.status, data: await res.json() };
  };
  call.lang = lang;
  return call;
}
const texts = (phone) => app.sms.outbox.filter((m) => m.to === phone).map((m) => m.body);
const lastCode = (phone) => texts(phone).at(-1)?.slice(0, 6);
const langOf = (id) => app.db.one('SELECT lang FROM users WHERE id = ?', id).lang;

async function signUp(role, phone, lang, extra = {}) {
  const call = client(lang);
  await call('POST', `/api/${role}/code`, { phone });
  const v = await call('POST', `/api/${role}/verify`, { phone, code: lastCode(phone) });
  const s = await call('POST', `/api/${role}/signup`, { signupToken: v.data.signupToken, ...extra }, role === 'driver' ? { 'x-signup-token': v.data.signupToken } : {});
  assert.equal(s.status, 200, JSON.stringify(s.data));
  return { call, me: s.data.me };
}

test('Arabic: an app in Arabic gets its errors in Arabic, others in English', async () => {
  const ar = await client('ar')('POST', '/api/shipper/code', { phone: '123' });
  assert.equal(ar.status, 400);
  assert.equal(ar.data.error.message, 'اكتب رقم موبايل مصري، زي 010 1234 5678.');
  const en = await client('en')('POST', '/api/shipper/code', { phone: '123' });
  assert.equal(en.data.error.message, 'Enter an Egyptian mobile number, like 010 1234 5678.');
  const other = await client('fr-FR,fr;q=0.9')('POST', '/api/shipper/code', { phone: '123' });
  assert.equal(other.data.error.message, 'Enter an Egyptian mobile number, like 010 1234 5678.', 'a browser language that is not the app’s falls back to English');
});

test('Arabic: the sign-in code comes in the app’s language, code first', async () => {
  await client('ar')('POST', '/api/driver/code', { phone: '01007770001' });
  assert.match(texts('01007770001').at(-1), /^\d{6} هو كود فروست رايد\. صالح 5 دقايق\.$/);
  await client('en')('POST', '/api/driver/code', { phone: '01007770002' });
  assert.match(texts('01007770002').at(-1), /^\d{6} is your Frostride code/);
});

test('Arabic: a person’s language is kept, and follows their app when they switch', async () => {
  const s = await signUp('shipper', '01007770003', 'ar', { name: 'شركة الاختبار' });
  assert.equal(langOf(s.me.id), 'ar');
  s.call.lang = 'en';
  await s.call('GET', '/api/shipper/me');
  assert.equal(langOf(s.me.id), 'en');
  s.call.lang = 'ar';
  await s.call('GET', '/api/shipper/me');
  assert.equal(langOf(s.me.id), 'ar');
});

test('Arabic: trip texts and errors with values go in Arabic, values kept in one piece', async () => {
  const s = await signUp('shipper', '01007770004', 'ar', { name: 'ألبان الاختبار' });
  const d = await signUp('driver', '01007770005', 'en', { name: 'Test Driver', plate: 'TST 4321', capacity: 24, documents: { license: PHOTO, truck: PHOTO } });
  app.db.run(
    "INSERT OR IGNORE INTO users (id, role, email, name, password_hash, disabled, created_at) VALUES ('i18n-admin', 'admin', 'i18n@example.com', 'I18n', ?, 0, ?)",
    hashPassword('a-long-i18n-password'),
    Date.now(),
  );
  const a = client('en');
  assert.equal((await a('POST', '/api/admin/signin', { email: 'i18n@example.com', password: 'a-long-i18n-password' })).status, 200);
  assert.equal((await a('POST', `/api/admin/drivers/${d.me.id}/review`, { decision: 'approve' })).status, 200);
  assert.match(texts('01007770005').at(-1), /^Frostride: your documents are approved/, 'the driver’s app is in English');

  const tooMany = await s.call('POST', '/api/shipper/trips', { pickup: OBOUR, dropoff: TANTA, temp: 'chilled', cargo: 'dairy', pallets: 99, paymentMethod: 'cash' });
  assert.equal(tooMany.data.error.message, 'اختار من 1 لـ24 بالتة.');

  await d.call('POST', '/api/driver/online', { online: true });
  await d.call('POST', '/api/driver/location', { lat: OBOUR.lat, lng: OBOUR.lng });
  const { data } = await s.call('POST', '/api/shipper/trips', { pickup: OBOUR, dropoff: TANTA, temp: 'chilled', cargo: 'dairy', pallets: 4, paymentMethod: 'cash' });
  app.service.dispatch();
  assert.equal((await d.call('POST', `/api/driver/trips/${data.trip.id}/accept`)).status, 200);
  const onTheWay = texts('01007770004').at(-1);
  assert.ok(onTheWay.startsWith('فروست رايد: Test Driver (\u2066TST 4321\u2069) في الطريق لـسوق العبور. تابع العربية: http://localhost:9999/shipper/#/t/'), onTheWay);
});
