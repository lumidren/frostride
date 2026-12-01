// Stands in for the backend's matching service. While no real driver is
// online, a simulated truck nearby accepts each new load after a few seconds.
// When a driver app is online, that driver gets the first chance (20 seconds).
// Runs in the shipper app.

import { placeById } from './places.js';
import { haversineKm } from './geo.js';
import { hashString, isLive, statusOf } from './sim.js';
import { commit, getState, onlineDriverIds } from './store.js';

const SOLO_WAIT_MS = 6_000;
const DRIVER_WAIT_MS = 22_000;
const SCHEDULED_WAIT_MS = 3_000;

function pickSimDriver(s, trip, now) {
  const pickup = placeById(trip.pickupId);
  const busy = new Set(s.trips.filter((t) => t.driverId && isLive(statusOf(t, now))).map((t) => t.driverId));
  const candidates = s.drivers
    .filter((d) => d.sim && d.status === 'approved' && d.capacity >= trip.pallets && !busy.has(d.id))
    .map((d) => {
      const base = placeById(d.baseId);
      return { d, km: haversineKm([base.lat, base.lng], [pickup.lat, pickup.lng]) };
    })
    .sort((a, b) => a.km - b.km || (a.d.id < b.d.id ? -1 : 1));
  return candidates[0]?.d ?? null;
}

function eligibleHuman(s, driverId, trip, now) {
  const d = s.drivers.find((x) => x.id === driverId);
  if (!d || d.status !== 'approved' || d.capacity < trip.pallets) return false;
  if (trip.declinedBy.includes(driverId)) return false;
  return !s.trips.some((t) => t.driverId === driverId && isLive(statusOf(t, now)));
}

function tick() {
  const now = Date.now();
  const s = getState(now);
  const online = onlineDriverIds(now);
  for (const trip of s.trips) {
    if (trip.driverId || trip.cancelledAt || trip.demoFor) continue;
    const age = now - trip.createdAt;
    let due;
    if (trip.scheduled) due = age >= SCHEDULED_WAIT_MS;
    else {
      const waitingOn = online.filter((id) => eligibleHuman(s, id, trip, now));
      due = age >= (waitingOn.length ? DRIVER_WAIT_MS : SOLO_WAIT_MS);
    }
    if (!due) continue;
    const driver = pickSimDriver(s, trip, now);
    if (!driver) continue;
    // A fixed id means two shipper tabs never assign the same load twice.
    commit('trip.accepted', { tripId: trip.id, driverId: driver.id, sim: true }, { id: `${trip.id}:sim-accept:${hashString(driver.id)}` });
  }
}

export function startDispatcher() {
  tick();
  const timer = setInterval(tick, 1000);
  return () => clearInterval(timer);
}
