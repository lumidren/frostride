import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PRICING, TEMPS, driverPay, priceFor, validatePricing } from '../src/pricing.js';
import { formatEGP, formatTemp, isValidPhone, normalizePhone, normalizePlate } from '../src/format.js';
import { cumulative, locateOnPath, restOfPath, simplifyPath, slicePath } from '../src/geo.js';
import { matchPlaces } from '../src/places.js';

test('typing filters the places already on the phone, with no map search', () => {
  const places = [
    { name: 'Nasr City', detail: 'Cairo', lat: 1, lng: 1 },
    { name: 'Obour Market', detail: 'Obour City, Cairo', lat: 2, lng: 2 },
    { name: 'Tanta', detail: 'Gharbia, Delta', lat: 3, lng: 3 },
    { name: 'Nasr City', detail: 'Cairo', lat: 1, lng: 1 },
  ];
  assert.deepEqual(matchPlaces('nasr', places).map((p) => p.name), ['Nasr City']);
  assert.deepEqual(matchPlaces('City  CAIRO', places).map((p) => p.name), ['Nasr City', 'Obour Market']);
  assert.deepEqual(matchPlaces('  ', places), []);
  assert.deepEqual(matchPlaces('aswan', places), []);
});

test('fares add the temperature extra and respect the minimum', () => {
  const p = priceFor(100, 'chilled', DEFAULT_PRICING);
  assert.deepEqual([p.base, p.extra, p.total], [2200, 440, 2640]);
  const short = priceFor(10, 'cool', DEFAULT_PRICING);
  assert.equal(short.total, DEFAULT_PRICING.minimumFare);
  assert.equal(short.minimumApplied, true);
});

test('driver pay uses the configured share', () => {
  assert.equal(driverPay(1000, 85), 850);
  assert.equal(driverPay(1000, 80), 800);
});

test('pricing validation', () => {
  assert.deepEqual(validatePricing(DEFAULT_PRICING), {});
  const e = validatePricing({ ratePerKm: 0, minimumFare: -1, driverShare: 20, extras: { frozen: 1, chilled: 'x', cool: 1 } });
  assert.ok(e.ratePerKm && e.minimumFare && e.driverShare && e.chilled);
});

test('temperature presets', () => {
  assert.deepEqual([TEMPS.frozen.min, TEMPS.frozen.max], [-22, -15]);
  assert.deepEqual([TEMPS.chilled.min, TEMPS.chilled.max], [2, 8]);
});

test('formatting and input cleaning', () => {
  assert.equal(formatEGP(5810), 'EGP 5,810');
  assert.equal(formatTemp(-18.04), '−18.0°C');
  assert.ok(isValidPhone('0100 555 0101'));
  assert.ok(isValidPhone('+20 100 555 0101'));
  assert.equal(normalizePhone('+20 100 555 0101'), '01005550101');
  assert.ok(!isValidPhone('0200 555 0101'));
  assert.equal(normalizePlate('cai1234'), 'CAI 1234');
  assert.equal(normalizePlate('<script>'), null);
});

test('locating a point along a route', () => {
  const path = [
    [30, 31],
    [30, 31.1],
    [30, 31.2],
  ];
  const cum = cumulative(path);
  const at = locateOnPath(path, cum, [30.001, 31.15]);
  assert.ok(Math.abs(at.km - cum[2] * 0.75) < 0.5);
  assert.ok(at.offKm < 0.2);
  assert.equal(slicePath(path, cum, at.km).length, 3);
  assert.equal(restOfPath(path, cum, at.km).length, 2);
});

test('simplifying keeps the ends and the corners', () => {
  const line = Array.from({ length: 50 }, (_, i) => [30, 31 + i * 0.001]);
  const corner = [...line, [30.05, 31.049]];
  assert.equal(simplifyPath(line).length, 2);
  assert.equal(simplifyPath(corner).length, 3);
});
