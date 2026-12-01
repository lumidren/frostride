// Turns the seed plus the event log into the current state. Events are the
// only way state changes, which keeps every tab in step: same events, same state.

import { simPlan, statusOf } from './sim.js';

const REVIEW = {
  approve: { from: ['pending'], to: 'approved' },
  reject: { from: ['pending'], to: 'rejected' },
  suspend: { from: ['approved'], to: 'suspended' },
  reinstate: { from: ['suspended'], to: 'approved' },
};

export function reduce(seed, events) {
  const s = {
    pricing: { ...seed.pricing, extras: { ...seed.pricing.extras } },
    shippers: seed.shippers.map((x) => ({ ...x })),
    drivers: seed.drivers.map((x) => ({ ...x })),
    trips: seed.trips.map((x) => ({ ...x })),
  };
  const trips = new Map(s.trips.map((t) => [t.id, t]));
  const drivers = new Map(s.drivers.map((d) => [d.id, d]));
  for (const e of events) apply(s, e, trips, drivers);
  return s;
}

function apply(s, e, trips, drivers) {
  const d = e.data ?? {};
  const t = d.tripId ? trips.get(d.tripId) : null;
  switch (e.type) {
    case 'shipper.joined':
      if (!s.shippers.some((x) => x.id === d.id || x.phone === d.phone)) s.shippers.push({ ...d, joinedAt: e.at });
      break;

    case 'driver.joined':
      if (!drivers.has(d.id) && !s.drivers.some((x) => x.phone === d.phone)) {
        const driver = { ...d, status: 'pending', sim: false, joinedAt: e.at };
        s.drivers.push(driver);
        drivers.set(driver.id, driver);
      }
      break;

    case 'driver.reviewed': {
      const driver = drivers.get(d.driverId);
      const rule = REVIEW[d.decision];
      if (driver && rule && rule.from.includes(driver.status)) {
        driver.status = rule.to;
        driver.reviewedAt = e.at;
      }
      break;
    }

    case 'pricing.updated':
      s.pricing = { ...d.pricing, extras: { ...d.pricing.extras } };
      break;

    case 'trip.requested':
      if (!trips.has(d.trip.id)) {
        const trip = { ...d.trip, createdAt: e.at, pickupAt: d.trip.scheduled ? d.trip.pickupAt : e.at };
        s.trips.push(trip);
        trips.set(trip.id, trip);
      }
      break;

    case 'trip.cancelled':
      if (t && !t.cancelledAt && ['searching', 'scheduled', 'accepted', 'at_pickup'].includes(statusOf(t, e.at))) {
        t.cancelledAt = e.at;
      }
      break;

    case 'trip.declined':
      if (t && !t.declinedBy.includes(d.driverId)) t.declinedBy = [...t.declinedBy, d.driverId];
      break;

    case 'trip.accepted':
      if (t && !t.driverId && !t.cancelledAt) {
        t.driverId = d.driverId;
        t.acceptedAt = e.at;
        if (d.sim) t.plan = simPlan(t, e.at);
      }
      break;

    case 'trip.arrived':
      if (t && !t.plan && t.driverId === d.driverId && !t.cancelledAt && !t.arrivedAt) t.arrivedAt = e.at;
      break;

    case 'trip.loaded':
      if (t && !t.plan && t.driverId === d.driverId && !t.cancelledAt && t.arrivedAt && !t.loadedAt) {
        t.loadedAt = e.at;
        t.photos = { ...t.photos, pickup: d.photo ?? null };
      }
      break;

    case 'trip.delivered':
      if (t && !t.plan && t.driverId === d.driverId && t.loadedAt && !t.deliveredAt) {
        t.deliveredAt = e.at;
        t.photos = { ...t.photos, delivery: d.photo ?? null };
      }
      break;

    default:
      break;
  }
}
