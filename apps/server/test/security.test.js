// Unit tests for the security helpers: caller address, IPv6 grouping, photo
// metadata stripping, authenticator codes, password hashing, limits, settings.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { clientIp, ipKey } from '../src/http.js';
import { stripJpeg } from '../src/files.js';
import { hashPassword, needsRehash, totpCode, verifyPassword } from '../src/auth.js';
import { createLimiter } from '../src/limits.js';
import { loadConfig } from '../src/config.js';

const req = (peer, fwd) => ({ socket: { remoteAddress: peer }, headers: fwd ? { 'x-forwarded-for': fwd } : {} });

test('caller address: forwarded header only from a private peer, right-most hop wins', () => {
  assert.equal(clientIp(req('203.0.113.5', '1.1.1.1'), 0), '203.0.113.5', 'no proxy configured: header ignored');
  assert.equal(clientIp(req('203.0.113.5', '1.1.1.1'), 1), '203.0.113.5', 'public peer: header ignored');
  assert.equal(clientIp(req('127.0.0.1', 'spoofed, 198.51.100.7'), 1), '198.51.100.7');
  assert.equal(clientIp(req('::ffff:172.17.0.1', '198.51.100.8'), 1), '198.51.100.8', 'docker bridge peer');
  assert.equal(clientIp(req('10.0.0.2', 'spoofed, 198.51.100.9, 10.0.0.1'), 2), '198.51.100.9', 'two proxies');
  assert.equal(clientIp(req('127.0.0.1', 'not an address'), 1), '127.0.0.1', 'junk falls back to the peer');
});

test('IPv6 callers are grouped by their /64 network', () => {
  assert.equal(ipKey('2001:db8:1:2:aaaa::1'), '2001:db8:1:2::/64');
  assert.equal(ipKey('2001:db8:1:2:bbbb:cccc:dddd:eeee'), '2001:db8:1:2::/64');
  assert.equal(ipKey('2001:db8::1'), '2001:db8:0:0::/64');
  assert.equal(ipKey('::ffff:198.51.100.1'), '198.51.100.1');
  assert.equal(ipKey('198.51.100.1'), '198.51.100.1');
});

test('photos: EXIF and comments are removed, image data kept, broken files refused', () => {
  const seg = (m, p) => Buffer.concat([Buffer.from([0xff, m, (p.length + 2) >> 8, (p.length + 2) & 255]), p]);
  const jpeg = Buffer.concat([
    Buffer.from('ffd8', 'hex'),
    seg(0xe0, Buffer.from('JFIF')),
    seg(0xe1, Buffer.from('Exif GPS 30.04 31.23')),
    seg(0xfe, Buffer.from('a comment')),
    seg(0xdb, Buffer.alloc(10)),
    Buffer.from('ffda0008010100003f00', 'hex'),
    Buffer.alloc(50, 7),
    Buffer.from('ffd9', 'hex'),
  ]);
  const out = stripJpeg(jpeg);
  assert.ok(out);
  assert.equal(out.includes('GPS'), false);
  assert.equal(out.includes('a comment'), false);
  assert.equal(out.includes('JFIF'), true);
  assert.equal(out.subarray(-2).toString('hex'), 'ffd9');
  assert.equal(stripJpeg(Buffer.from('89504e470d0a1a0a', 'hex')), null, 'PNG is refused');
  assert.equal(stripJpeg(Buffer.concat([Buffer.from('ffd8ffe0ffff', 'hex'), Buffer.alloc(20)])), null, 'bad length');
  assert.equal(stripJpeg(Buffer.from('ffd8ffd9', 'hex')), null, 'no image data');
});

test('authenticator codes match the RFC 6238 test vector', () => {
  // Secret "12345678901234567890" in base32; at T = 59 s the 8-digit code is 94287082.
  assert.equal(totpCode('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 1), '287082');
  // T = 1111111109 s: 07081804.
  assert.equal(totpCode('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', Math.floor(1111111109 / 30)), '081804');
});

test('passwords: new hashes use the stronger setting, old ones still verify and get upgraded', async () => {
  const h = hashPassword('correct horse battery');
  assert.match(h, /^scrypt\$16384\$8\$5\$/);
  assert.equal(await verifyPassword('correct horse battery', h), true);
  assert.equal(await verifyPassword('wrong', h), false);
  assert.equal(needsRehash(h), false);
  // The first release stored scrypt$N$salt$hash with p=1.
  const old = 'scrypt$16384$c2FsdHNhbHRzYWx0c2FsdA==$' + 'A'.repeat(88);
  assert.equal(needsRehash(old), true);
  assert.equal(await verifyPassword('anything', old), false);
});

test('rate limits: long keys are hashed, and windows are per key', () => {
  const l = createLimiter();
  const long = `login:email:${'x'.repeat(5000)}`;
  l.check(long, 1, 60_000);
  assert.throws(() => l.check(long, 1, 60_000), { status: 429 });
  assert.equal(l.size(), 1);
});

test('settings: production needs real secrets, a live https address needs production mode', () => {
  assert.throws(() => loadConfig({ NODE_ENV: 'production' }), /APP_SECRET/);
  const prod = { NODE_ENV: 'production', APP_SECRET: 's'.repeat(40), PUBLIC_URL: 'https://f.example', SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_FROM: '+1', GEOCODER_EMAIL: 'a@b.c', DATA_DIR: ':memory:' };
  assert.throws(() => loadConfig({ ...prod, ADMIN_MFA: 'optional' }), /ADMIN_MFA/, 'REVIEW S8: no switching the authenticator off in production');
  assert.throws(() => loadConfig({ NODE_ENV: 'development', PUBLIC_URL: 'https://frostride.example', DATA_DIR: ':memory:' }), /NODE_ENV/);
  const dir = mkdtempSync(path.join(tmpdir(), 'frostride-cfg-'));
  try {
    const a = loadConfig({ DATA_DIR: dir });
    const b = loadConfig({ DATA_DIR: dir });
    assert.equal(a.secret, b.secret, 'development secret is kept in the data folder');
    assert.equal(a.secret, readFileSync(path.join(dir, 'dev-secret.txt'), 'utf8').trim());
    assert.equal(a.host, '127.0.0.1');
    assert.equal(a.trustProxy, 0);
    assert.equal(loadConfig({ DATA_DIR: dir, TRUST_PROXY: 'on' }).trustProxy, 1);
    assert.equal(loadConfig({ DATA_DIR: dir, NODE_ENV: 'production', APP_SECRET: 's'.repeat(40), PUBLIC_URL: 'https://f.example', SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_FROM: '+1', GEOCODER_EMAIL: 'a@b.c' }).adminMfa, 'required');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
