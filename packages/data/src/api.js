// The fake API every app calls. Each function returns a promise, like a
// network call would, so a real backend can replace this file without
// touching the screens.

import { PLACES, placeById } from './places.js';
import { routeBetween } from './routes.js';
import { MAX_PALLETS, TEMPS, driverPay, priceFor, validatePricing } from './pricing.js';
import { makeTrip, weekStart } from './seed.js';
import { STATUS_LABELS, isLive, liveState, statusOf, tempSummary } from './sim.js';
import { announcePresence, commit, getState, onlineDriverIds, resetAll, subscribe, uid } from './store.js';
import { isValidPhone, normalizePhone, normalizePlate } from './format.js';

const SEARCH_LIMIT_MS = 20_000;
const SEEDED_SHIPPER = /^s\d+$/;

// Demo loads nobody took are noise: leave them out of every list.
const visible = (t) => !(t.demoFor && !t.driverId);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class ApiError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// ---------------------------------------------------------------- helpers

function view(trip, s, now) {
  const live = liveState(trip, now);
  const shipper = s.shippers.find((x) => x.id === trip.shipperId) ?? null;
  const driver = trip.driverId ? s.drivers.find((x) => x.id === trip.driverId) ?? null : null;
  return {
    ...trip,
    ...live,
    statusLabel: STATUS_LABELS[live.status],
    live: isLive(live.status),
    pickup: placeById(trip.pickupId),
    dropoff: placeById(trip.dropoffId),
    tempPreset: TEMPS[trip.temp],
    shipper: shipper && { id: shipper.id, name: shipper.name, phone: shipper.phone },
    driver: driver && { id: driver.id, name: driver.name, phone: driver.phone, plate: driver.plate, capacity: driver.capacity },
    tempSummary: live.status === 'on_road' || live.status === 'delivered' ? tempSummary(trip, now) : null,
  };
}

const RANK = { searching: 0, accepted: 1, at_pickup: 1, on_road: 1, scheduled: 2, delivered: 3, cancelled: 3 };

function sortTrips(list) {
  return list.sort((a, b) => {
    const r = RANK[a.status] - RANK[b.status];
    if (r) return r;
    if (a.status === 'scheduled') return a.pickupAt - b.pickupAt;
    const ta = a.times?.deliveredAt ?? a.cancelledAt ?? a.createdAt;
    const tb = b.times?.deliveredAt ?? b.cancelledAt ?? b.createdAt;
    return tb - ta;
  });
}

function findTrip(s, id) {
  const t = s.trips.find((x) => x.id === id);
  if (!t) throw new ApiError('not_found', 'This trip no longer exists.');
  return t;
}

// Where a driver is now: the last drop-off if they delivered in the last
// few hours, otherwise their home base.
function driverPlace(s, driver, now) {
  let last = null;
  for (const t of s.trips) {
    if (t.driverId !== driver.id || statusOf(t, now) !== 'delivered') continue;
    const at = t.plan ? t.plan.deliverAt : t.deliveredAt;
    if (now - at < 6 * 3_600_000 && (!last || at > last.at)) last = { at, placeId: t.dropoffId };
  }
  return last?.placeId ?? driver.baseId;
}

function driverBusy(s, driverId, now) {
  return s.trips.some((t) => t.driverId === driverId && isLive(statusOf(t, now)));
}

// ---------------------------------------------------------------- sessions

const SESSION_KEY = (app) => `frostride:session:${app}`;

function readSession(app) {
  try {
    return JSON.parse(window.localStorage.getItem(SESSION_KEY(app)) ?? 'null');
  } catch {
    return null;
  }
}

function writeSession(app, value) {
  try {
    if (value) window.localStorage.setItem(SESSION_KEY(app), JSON.stringify(value));
    else window.localStorage.removeItem(SESSION_KEY(app));
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------- api

export const api = {
  /** True while this fake API is in use. Screens show demo hints only then. */
  demo: true,

  /** Called on every change, from this tab or another. Returns an unsubscribe function. */
  subscribe,

  /** Opening any app with ?reset in the address clears the demo. */
  handleResetLink() {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has('reset')) return;
    resetAll();
    url.searchParams.delete('reset');
    window.history.replaceState(null, '', url.toString());
  },

  /** Clears all demo activity in every open tab. */
  resetDemo() {
    resetAll();
  },

  // ---- sign in (shipper and driver use a phone number and a code)

  session(app) {
    return readSession(app);
  },

  async requestCode(phone) {
    await wait(500);
    if (!isValidPhone(phone)) throw new ApiError('bad_phone', 'Enter an Egyptian mobile number, like 010 1234 5678.');
    return { phone: normalizePhone(phone) };
  },

  /**
   * Demo build: any 4-digit code is accepted.
   * Returns { user } for a known number, or { isNew: true } when the person still has to sign up.
   */
  async verifyCode(app, phone, code) {
    await wait(500);
    if (!/^\d{4}$/.test(String(code))) throw new ApiError('bad_code', 'Enter the 4-digit code.');
    const s = getState();
    const p = normalizePhone(phone);
    const list = app === 'driver' ? s.drivers : s.shippers;
    const found = list.find((x) => x.phone === p);
    if (!found) return { isNew: true };
    const user = { id: found.id, phone: p };
    writeSession(app, user);
    return { user };
  },

  async signUpShipper({ phone, name }) {
    await wait(400);
    const clean = String(name ?? '').trim();
    if (clean.length < 2) throw new ApiError('bad_name', 'Enter your company name.');
    const id = uid('s');
    commit('shipper.joined', { id, name: clean, phone: normalizePhone(phone), placeId: 'nasr', region: 'Cairo' });
    const user = { id, phone: normalizePhone(phone) };
    writeSession('shipper', user);
    return { user };
  },

  async signUpDriver({ phone, name, plate, capacity, documents }) {
    await wait(400);
    const cleanName = String(name ?? '').trim();
    const cleanPlate = normalizePlate(plate);
    const cap = Number(capacity);
    if (cleanName.length < 3) throw new ApiError('bad_name', 'Enter your full name.');
    if (!cleanPlate) throw new ApiError('bad_plate', 'Enter the plate like CAI 1234.');
    if (!Number.isInteger(cap) || cap < 1 || cap > MAX_PALLETS) throw new ApiError('bad_capacity', `Enter between 1 and ${MAX_PALLETS} pallets.`);
    if (!documents?.license || !documents?.truck) throw new ApiError('missing_documents', 'Add a photo of both documents.');
    const id = uid('d');
    commit('driver.joined', {
      id,
      name: cleanName,
      phone: normalizePhone(phone),
      plate: cleanPlate,
      capacity: cap,
      baseId: 'nasr',
      documents: [
        { kind: 'license', label: 'Driving license', image: documents.license },
        { kind: 'truck', label: 'Truck license', image: documents.truck },
      ],
    });
    const user = { id, phone: normalizePhone(phone) };
    writeSession('driver', user);
    return { user };
  },

  async signInAdmin({ email, password }) {
    await wait(500);
    if (!/^\S+@\S+\.\S+$/.test(String(email ?? ''))) throw new ApiError('bad_email', 'Enter your work email.');
    if (String(password ?? '').length < 6) throw new ApiError('bad_password', 'Your password has at least 6 characters.');
    const user = { id: 'admin', email: String(email).trim().toLowerCase() };
    writeSession('admin', user);
    return { user };
  },

  signOut(app) {
    writeSession(app, null);
  },

  async me(app) {
    const session = readSession(app);
    if (!session) return null;
    const s = getState();
    if (app === 'admin') return session;
    if (app === 'shipper') return s.shippers.find((x) => x.id === session.id) ?? null;
    const driver = s.drivers.find((x) => x.id === session.id);
    return driver ? { ...driver, placeId: driverPlace(s, driver, Date.now()) } : null;
  },

  // ---- booking (shipper)

  places() {
    return PLACES;
  },

  /** Price and route for a load, before booking. */
  async quote({ pickupId, dropoffId, temp }) {
    const route = routeBetween(pickupId, dropoffId);
    if (!route) return null;
    const { pricing } = getState();
    return { distanceKm: route.km, minutes: route.minutes, route, price: priceFor(route.km, temp, pricing) };
  },

  async bookLoad({ shipperId, pickupId, dropoffId, cargo, pallets, temp, pickupAt }) {
    await wait(600);
    if (!placeById(pickupId) || !placeById(dropoffId)) throw new ApiError('bad_place', 'Choose a pickup and a drop-off.');
    if (pickupId === dropoffId) throw new ApiError('same_place', 'Pickup and drop-off must be different.');
    if (!TEMPS[temp]) throw new ApiError('bad_temp', 'Choose a temperature.');
    const n = Number(pallets);
    if (!Number.isInteger(n) || n < 1 || n > MAX_PALLETS) throw new ApiError('bad_pallets', `Choose 1 to ${MAX_PALLETS} pallets.`);
    const scheduled = pickupAt != null;
    if (scheduled && pickupAt < Date.now() + 30 * 60_000) throw new ApiError('too_soon', 'Pick a time at least 30 minutes from now.');
    const { pricing } = getState();
    const id = uid('t');
    const trip = makeTrip(
      { id, shipperId, pickupId, dropoffId, cargo, temp, pallets: n, createdAt: Date.now(), pickupAt: scheduled ? pickupAt : undefined, scheduled },
      pricing,
    );
    trip.ref = `FR-${60000 + Math.floor(Math.random() * 39999)}`;
    commit('trip.requested', { trip });
    return api.trip(id);
  },

  async cancelTrip(tripId) {
    await wait(300);
    const s = getState();
    const t = findTrip(s, tripId);
    const status = statusOf(t, Date.now());
    if (!['searching', 'scheduled', 'accepted', 'at_pickup'].includes(status)) {
      throw new ApiError('too_late', 'The cargo is already on board, so this trip can no longer be cancelled.');
    }
    commit('trip.cancelled', { tripId });
  },

  async trips({ shipperId, driverId } = {}) {
    const now = Date.now();
    const s = getState(now);
    const list = s.trips
      .filter(visible)
      .filter((t) => (shipperId ? t.shipperId === shipperId : true) && (driverId ? t.driverId === driverId : true))
      .map((t) => view(t, s, now));
    return sortTrips(list);
  },

  async trip(id) {
    const now = Date.now();
    const s = getState(now);
    return view(findTrip(s, id), s, now);
  },

  // ---- driving

  /** Keep calling while the driver is online (every few seconds). */
  setOnline(driverId, online) {
    announcePresence(driverId, online);
  },

  /** The load waiting for this driver, if any. Real bookings come before demo loads. */
  async openRequest(driverId) {
    const now = Date.now();
    const s = getState(now);
    const driver = s.drivers.find((d) => d.id === driverId);
    if (!driver || driver.status !== 'approved' || driverBusy(s, driverId, now)) return null;
    const waiting = s.trips.filter(
      (x) =>
        !x.driverId &&
        !x.cancelledAt &&
        !x.scheduled &&
        (!x.demoFor || x.demoFor === driverId) &&
        !x.declinedBy.includes(driverId) &&
        x.pallets <= driver.capacity &&
        now - x.createdAt < SEARCH_LIMIT_MS,
    );
    const t = waiting.find((x) => !x.demoFor) ?? waiting[0];
    if (!t) return null;
    const v = view(t, s, now);
    return { ...v, expiresAt: t.createdAt + SEARCH_LIMIT_MS, pickupKm: Math.round(v.approach.cum.at(-1)) };
  },

  async acceptRequest(tripId, driverId) {
    await wait(300);
    const s = getState();
    const t = findTrip(s, tripId);
    if (t.cancelledAt) throw new ApiError('cancelled', 'The shipper cancelled this load.');
    if (t.driverId) throw new ApiError('taken', 'Another truck took this load.');
    commit('trip.accepted', { tripId, driverId });
    const after = getState();
    if (findTrip(after, tripId).driverId !== driverId) throw new ApiError('taken', 'Another truck took this load.');
    return api.trip(tripId);
  },

  async declineRequest(tripId, driverId) {
    const t = getState().trips.find((x) => x.id === tripId);
    commit('trip.declined', { tripId, driverId });
    // A demo load only ever goes to one driver, so it ends here.
    if (t?.demoFor) commit('trip.cancelled', { tripId });
  },

  /**
   * Demo build only: sends this driver a made-up load from a nearby business,
   * so the driver app can be tried without the shipper app open.
   */
  async sendDemoLoad(driverId) {
    const s = getState();
    const driver = s.drivers.find((d) => d.id === driverId);
    if (!driver) return null;
    const base = placeById(driverPlace(s, driver, Date.now())) ?? placeById('nasr');
    const shippers = s.shippers.filter((x) => x.id !== 's1' && SEEDED_SHIPPER.test(x.id));
    const shipper = shippers[Math.floor(Math.random() * shippers.length)];
    const drops = PLACES.filter((p) => p.id !== base.id && (routeBetween(base.id, p.id)?.km ?? 999) < 260);
    const dropoff = drops[Math.floor(Math.random() * drops.length)];
    const id = uid('t');
    const trip = makeTrip(
      {
        id,
        shipperId: shipper.id,
        pickupId: base.id,
        dropoffId: dropoff.id,
        cargo: shipper.cargo,
        temp: shipper.temp,
        pallets: Math.max(1, Math.min(driver.capacity, 2 + Math.floor(Math.random() * driver.capacity))),
        createdAt: Date.now(),
        demoFor: driverId,
      },
      s.pricing,
    );
    trip.ref = `FR-${60000 + Math.floor(Math.random() * 39999)}`;
    commit('trip.requested', { trip });
    return id;
  },

  /** The trip this driver is on right now, if any. */
  async activeTrip(driverId) {
    const now = Date.now();
    const s = getState(now);
    const t = s.trips.find((x) => x.driverId === driverId && isLive(statusOf(x, now)));
    return t ? view(t, s, now) : null;
  },

  async arrivedAtPickup(tripId, driverId) {
    await wait(250);
    commit('trip.arrived', { tripId, driverId });
    return api.trip(tripId);
  },

  async confirmLoaded(tripId, driverId, photo) {
    if (!photo) throw new ApiError('photo_needed', 'Take a photo of the loaded cargo first.');
    await wait(400);
    commit('trip.loaded', { tripId, driverId, photo });
    return api.trip(tripId);
  },

  async confirmDelivered(tripId, driverId, photo) {
    if (!photo) throw new ApiError('photo_needed', 'Take a photo at delivery first.');
    await wait(400);
    commit('trip.delivered', { tripId, driverId, photo });
    return api.trip(tripId);
  },

  async earnings(driverId) {
    const now = Date.now();
    const s = getState(now);
    const from = weekStart(now);
    const trips = s.trips
      .filter((t) => t.driverId === driverId && statusOf(t, now) === 'delivered')
      .map((t) => view(t, s, now))
      .filter((t) => t.times.deliveredAt >= from)
      .sort((a, b) => b.times.deliveredAt - a.times.deliveredAt);
    return { weekStart: from, total: trips.reduce((sum, t) => sum + t.pay, 0), trips };
  },

  // ---- admin

  async drivers() {
    const s = getState();
    const now = Date.now();
    return s.drivers
      .map((d) => {
        const done = s.trips.filter((t) => t.driverId === d.id && statusOf(t, now) === 'delivered');
        return { ...d, tripCount: done.length, busy: driverBusy(s, d.id, now) };
      })
      .sort((a, b) => (b.status === 'pending') - (a.status === 'pending') || b.joinedAt - a.joinedAt);
  },

  async reviewDriver(driverId, decision) {
    await wait(300);
    commit('driver.reviewed', { driverId, decision });
    return getState().drivers.find((d) => d.id === driverId);
  },

  async shippers() {
    const now = Date.now();
    const s = getState(now);
    return s.shippers
      .map((sh) => {
        const mine = s.trips.filter((t) => t.shipperId === sh.id && visible(t));
        const done = mine.filter((t) => statusOf(t, now) === 'delivered');
        const last = mine.reduce((m, t) => Math.max(m, t.createdAt), 0);
        return { ...sh, tripCount: done.length, spent: done.reduce((sum, t) => sum + t.price.total, 0), lastTripAt: last || null };
      })
      .sort((a, b) => (b.lastTripAt ?? 0) - (a.lastTripAt ?? 0));
  },

  async pricing() {
    return getState().pricing;
  },

  async updatePricing(next) {
    await wait(300);
    const errors = validatePricing(next);
    if (Object.keys(errors).length) {
      const err = new ApiError('invalid', 'Check the highlighted fields.');
      err.fields = errors;
      throw err;
    }
    commit('pricing.updated', { pricing: next });
    return getState().pricing;
  },

  driverPayFor(total) {
    return driverPay(total);
  },
};

// Drivers this tab can see online, for the dispatcher.
export function onlineDrivers() {
  return onlineDriverIds();
}
