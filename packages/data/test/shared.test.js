import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PRICING, TEMPS, TEMP_IDS, driverPay, priceFor, validatePricing } from '../src/pricing.js';
import { formatDate, formatDay, formatEGP, formatTemp, formatTime, isValidPhone, normalizePhone, normalizePlate, outOfRangeLabel } from '../src/format.js';
import { tripTime } from '../src/status.js';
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

test('ENG-9: receipt lines add up to the total, and no fare is below the minimum', () => {
  const wrong = [];
  for (const temp of TEMP_IDS) {
    for (let tenths = 10; tenths <= 9000; tenths++) {
      const p = priceFor(tenths / 10, temp, DEFAULT_PRICING);
      if (p.total < DEFAULT_PRICING.minimumFare || (!p.minimumApplied && p.base + p.extra !== p.total)) wrong.push(`${tenths / 10} km ${temp}`);
    }
  }
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} fares wrong`);
  // A minimum that is not a multiple of 10 still holds after rounding.
  const odd = { ratePerKm: 1, extras: { frozen: 0, chilled: 0, cool: 0 }, minimumFare: 1503, driverShare: 85 };
  assert.ok(priceFor(1504, 'cool', odd).total >= 1503);
});

test('ENG-10: pricing settings that are percentages or fares must be whole numbers', () => {
  assert.ok(validatePricing({ ...DEFAULT_PRICING, driverShare: 64.1 }).driverShare);
  assert.ok(validatePricing({ ...DEFAULT_PRICING, minimumFare: 1499.5 }).minimumFare);
  assert.ok(validatePricing({ ...DEFAULT_PRICING, extras: { ...DEFAULT_PRICING.extras, frozen: 35.5 } }).frozen);
  assert.deepEqual(validatePricing({ ...DEFAULT_PRICING, ratePerKm: 22.5 }), {}, 'a rate per km may have decimals');
});

test('ENG-11: times and days are shown in Cairo time, whatever the device clock zone', () => {
  assert.equal(formatTime(Date.UTC(2026, 0, 15, 10, 5)), '12:05', 'winter, UTC+2');
  assert.equal(formatTime(Date.UTC(2026, 6, 15, 10, 5)), '13:05', 'summer, UTC+3');
  // 00:30 on 16 January in Cairo is still 15 January in UTC.
  const justAfterMidnight = Date.UTC(2026, 0, 15, 22, 30);
  assert.equal(formatDate(justAfterMidnight), '16 Jan 2026');
  assert.equal(formatDay(justAfterMidnight, Date.UTC(2026, 0, 16, 8)), 'Today');
  assert.equal(formatDay(justAfterMidnight, Date.UTC(2026, 0, 17, 8)), 'Yesterday');
  assert.equal(formatDay(Date.UTC(2026, 9, 23, 22, 30), Date.UTC(2026, 10, 1, 8)), 'Sat 24 Oct', 'a pay week start');
});

test('the time a trip list shows, and the out-of-range line', () => {
  const base = { createdAt: 1, pickupAt: 2, cancelledAt: null, expiredAt: null, times: {} };
  assert.equal(tripTime({ ...base, status: 'scheduled' }), 2, 'a scheduled trip shows its pickup time');
  assert.equal(tripTime({ ...base, status: 'delivered', times: { deliveredAt: 5 } }), 5);
  assert.equal(tripTime({ ...base, status: 'cancelled', cancelledAt: 4 }), 4);
  assert.equal(tripTime({ ...base, status: 'expired', expiredAt: 3 }), 3);
  assert.equal(tripTime({ ...base, status: 'searching' }), 1);
  assert.equal(outOfRangeLabel(0), 'Out of range for less than a minute');
  assert.equal(outOfRangeLabel(12), 'Out of range for about 12 min');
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
