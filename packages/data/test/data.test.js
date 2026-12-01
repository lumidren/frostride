import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PLACES } from '../src/places.js';
import { routeBetween } from '../src/routes.js';
import { haversineKm } from '../src/geo.js';
import { DEFAULT_PRICING, TEMPS, TEMP_IDS, priceFor, validatePricing } from '../src/pricing.js';
import { buildSeed, seedKey, weekStart } from '../src/seed.js';
import { SIM, liveState, simPlan, statusOf, tempAt } from '../src/sim.js';
import { reduce } from '../src/reducer.js';
import { formatEGP, formatTemp, isValidPhone, normalizePlate } from '../src/format.js';

const NOW = new Date(2026, 11, 1, 14, 30).getTime();

test('every pair of places has a road route', () => {
  for (const a of PLACES) {
    for (const b of PLACES) {
      if (a.id === b.id) continue;
      const r = routeBetween(a.id, b.id);
      assert.ok(r, `${a.id} -> ${b.id}`);
      assert.ok(r.km > 0);
      assert.ok(haversineKm(r.points[0], [a.lat, a.lng]) < 3, `${a.id} start`);
      assert.ok(haversineKm(r.points.at(-1), [b.lat, b.lng]) < 3, `${b.id} end`);
    }
  }
});

test('Cairo to Alexandria is a realistic distance', () => {
  const r = routeBetween('obour', 'alexport');
  assert.ok(r.km > 180 && r.km < 280, `${r.km} km`);
});

test('fares add the temperature extra and respect the minimum', () => {
  const p = priceFor(100, 'chilled', DEFAULT_PRICING);
  assert.equal(p.base, 2200);
  assert.equal(p.extra, 440);
  assert.equal(p.total, 2640);
  const short = priceFor(10, 'cool', DEFAULT_PRICING);
  assert.equal(short.total, DEFAULT_PRICING.minimumFare);
  assert.equal(short.minimumApplied, true);
});

test('pricing validation rejects bad values', () => {
  assert.deepEqual(validatePricing(DEFAULT_PRICING), {});
  const errors = validatePricing({ ratePerKm: 0, minimumFare: -1, extras: { frozen: 10, chilled: 'x', cool: 5 } });
  assert.ok(errors.ratePerKm && errors.minimumFare && errors.chilled);
});

test('the seed is the same every time for the same moment', () => {
  const a = buildSeed(NOW);
  const b = buildSeed(NOW);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.equal(seedKey(NOW), seedKey(NOW + 1000));
});

test('seeded trips are consistent', () => {
  const s = buildSeed(NOW);
  const refs = new Set(s.trips.map((t) => t.ref));
  assert.equal(refs.size, s.trips.length, 'refs are unique');
  for (const t of s.trips) {
    if (t.deliveredAt) assert.ok(t.deliveredAt < NOW, `${t.id} delivered in the past`);
    assert.ok(s.shippers.some((x) => x.id === t.shipperId));
    if (t.driverId) assert.ok(s.drivers.some((x) => x.id === t.driverId));
  }
  assert.ok(s.trips.some((t) => t.shipperId === 's1' && statusOf(t, NOW) === 'delivered'));
  assert.ok(s.trips.some((t) => t.driverId === 'd1'));
  assert.ok(s.drivers.some((d) => d.status === 'pending'));
});

test('weeks start on Saturday', () => {
  const ws = new Date(weekStart(NOW)); // 1 Dec 2026 is a Tuesday
  assert.equal(ws.getDay(), 6);
  assert.equal(ws.getDate(), 28);
});

test('temperature stays inside the allowed range', () => {
  for (const temp of TEMP_IDS) {
    const trip = { id: `x-${temp}`, temp };
    for (let i = 0; i < 2000; i++) {
      const v = tempAt(trip, NOW + i * 7919);
      assert.ok(v >= TEMPS[temp].min && v <= TEMPS[temp].max, `${temp} ${v}`);
    }
  }
});

test('a simulated trip moves through every step and arrives', () => {
  const trip = {
    id: 't1', temp: 'chilled', pickupId: 'obour', dropoffId: 'tanta', distanceKm: 100,
    driverId: 'd2', acceptedAt: NOW, approachKm: 6, approachPick: 0,
  };
  trip.plan = simPlan(trip, NOW);
  assert.equal(statusOf(trip, NOW + 1000), 'accepted');
  assert.equal(statusOf(trip, trip.plan.arriveAt + 1), 'at_pickup');
  assert.equal(statusOf(trip, trip.plan.loadAt + 1), 'on_road');
  assert.equal(statusOf(trip, trip.plan.deliverAt + 1), 'delivered');

  const mid = liveState(trip, (trip.plan.loadAt + trip.plan.deliverAt) / 2);
  assert.ok(mid.remainingKm > 10 && mid.etaMinutes > 0);
  const end = liveState(trip, trip.plan.deliverAt + 1);
  const tanta = PLACES.find((p) => p.id === 'tanta');
  assert.ok(haversineKm([end.position.lat, end.position.lng], [tanta.lat, tanta.lng]) < 3);
});

test('events drive a trip from request to delivery', () => {
  const seed = { pricing: DEFAULT_PRICING, shippers: [], drivers: [], trips: [] };
  const trip = {
    id: 't9', shipperId: 's1', pickupId: 'obour', dropoffId: 'tanta', temp: 'frozen', pallets: 4,
    distanceKm: 100, declinedBy: [], photos: {}, scheduled: false,
  };
  const ev = (type, data, at) => ({ id: `${type}-${at}`, type, data, at, epoch: 0 });
  const log = [
    ev('trip.requested', { trip }, NOW),
    ev('trip.accepted', { tripId: 't9', driverId: 'd1' }, NOW + 1000),
    ev('trip.accepted', { tripId: 't9', driverId: 'd9' }, NOW + 1500),
    ev('trip.arrived', { tripId: 't9', driverId: 'd1' }, NOW + 5000),
    ev('trip.loaded', { tripId: 't9', driverId: 'd1', photo: 'data:x' }, NOW + 9000),
    ev('trip.cancelled', { tripId: 't9' }, NOW + 9500),
    ev('trip.delivered', { tripId: 't9', driverId: 'd1', photo: 'data:y' }, NOW + 20000),
  ];
  const s = reduce(seed, log);
  const t = s.trips[0];
  assert.equal(t.driverId, 'd1', 'first accept wins');
  assert.equal(t.cancelledAt, undefined, 'cannot cancel once loaded');
  assert.equal(statusOf(t, NOW + 30000), 'delivered');
  assert.equal(t.photos.delivery, 'data:y');
});

test('driver reviews follow the allowed steps', () => {
  const seed = { pricing: DEFAULT_PRICING, shippers: [], drivers: [{ id: 'd1', status: 'pending' }], trips: [] };
  const ev = (decision, at) => ({ id: `r${at}`, type: 'driver.reviewed', data: { driverId: 'd1', decision }, at, epoch: 0 });
  assert.equal(reduce(seed, [ev('suspend', 1)]).drivers[0].status, 'pending');
  assert.equal(reduce(seed, [ev('approve', 1)]).drivers[0].status, 'approved');
  assert.equal(reduce(seed, [ev('approve', 1), ev('suspend', 2)]).drivers[0].status, 'suspended');
  assert.equal(reduce(seed, [ev('approve', 1), ev('suspend', 2), ev('reinstate', 3)]).drivers[0].status, 'approved');
});

test('formatting', () => {
  assert.equal(formatEGP(5810), 'EGP 5,810');
  assert.equal(formatTemp(-18.04), '−18.0°C');
  assert.ok(isValidPhone('0100 555 0101'));
  assert.ok(!isValidPhone('0200 555 0101'));
  assert.equal(normalizePlate('cai1234'), 'CAI 1234');
  assert.equal(normalizePlate('12'), null);
});

test('simulation constants keep the demo short', () => {
  assert.ok(SIM.roadMaxMs <= 5 * 60_000);
});
