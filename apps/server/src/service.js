// Business rules: booking, dispatch, trip steps, money, drivers and shippers.

import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { DEFAULT_PRICING, MAX_PALLETS, TEMPS, CARGO_TYPES, driverPay, priceFor, validatePricing } from '@frostride/data/pricing';
import { LIVE_STATUSES, OPEN_STATUSES, STATUS_LABELS, isLive } from '@frostride/data/status';
import { cumulative, haversineKm, locateOnPath, restOfPath, slicePath } from '@frostride/data/geo';
import { formatEGP, formatPlate, formatRange, formatTemp, formatTime, normalizePlate } from '@frostride/data/format';
import { t as tr, withLang } from '@frostride/data/i18n';
import { PLACES } from '@frostride/data/places';
import { HttpError, bad } from './http.js';
import { checkPoint } from './geo.js';

// The shared status groups written out for SQL, as in `status IN (${LIVE_IN})`.
// Fixed words from the code, never user input.
const sqlList = (words) => words.map((w) => `'${w}'`).join(', ');
const LIVE_IN = sqlList(LIVE_STATUSES);
const OPEN_IN = sqlList(OPEN_STATUSES);

const MIN = 60_000;
const HOUR = 60 * MIN;
const POSITION_FRESH = 10 * MIN;
const SENSOR_FRESH = 15 * MIN;
const MAX_KMH = 200;
// Cancels after a driver took the load (shippers) and dropped trips (drivers), per day.
const LATE_CANCELS_PER_DAY = 3;
const DROPS_PER_DAY = 3;

/** Only the real presets: 'constructor' and friends are not temperatures. */
const isTemp = (v) => typeof v === 'string' && Object.hasOwn(TEMPS, v);

const notFound = () => new HttpError(404, 'not_found', 'Not found.');
const forbidden = (msg = 'You cannot do that.') => new HttpError(403, 'forbidden', msg);

// ---------------------------------------------------------------- time

const cairoFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  hourCycle: 'h23',
  weekday: 'short',
});

function cairoParts(ms) {
  const p = Object.fromEntries(cairoFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, min: +p.minute, wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}

/** Cairo's offset from UTC at `ms`, in milliseconds. */
function cairoOffset(ms) {
  const p = cairoParts(ms);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.min) - Math.floor(ms / MIN) * MIN;
}

/** Start of the pay week (Saturday 00:00, Cairo time) containing `ms`. */
export function weekStart(ms) {
  const p = cairoParts(ms);
  const saturday = Date.UTC(p.y, p.m - 1, p.d - ((p.wd + 1) % 7));
  // The clocks may have moved between that Saturday and `ms`: take the offset
  // at the Saturday itself (a first guess with today's offset, then corrected).
  const guess = saturday - cairoOffset(ms);
  return saturday - cairoOffset(guess);
}

/** Start of the following pay week. Safe across daylight-saving changes. */
export function nextWeek(start) {
  return weekStart(start + 8 * 86_400_000);
}

/** Start of the pay week before. Safe across daylight-saving changes. */
export function previousWeek(start) {
  return weekStart(start - 1);
}


// ---------------------------------------------------------------- input checks

function str(v, max, field, required = true) {
  const s = String(v ?? '').trim();
  if (required && !s) throw bad(`missing_${field}`, `Fill in the ${field}.`);
  if (s.length > max) throw bad(`long_${field}`, `The ${field} is too long.`);
  return s;
}

function place(v, field) {
  if (!v || typeof v !== 'object') throw bad(`missing_${field}`, `Choose the ${field}.`);
  const lat = Number(v.lat);
  const lng = Number(v.lng);
  checkPoint(lat, lng);
  return { name: str(v.name, 120, field), detail: str(v.detail, 200, field, false), lat, lng };
}

/** A quick pick's second line: its area and region, without repeating the name or each other. */
function placeDetail(name, area, region, comma) {
  return [area !== name ? area : null, region !== area ? region : null].filter(Boolean).join(comma) || region;
}

export function createService({ db, config, hub, files, geo, sms, log = console }) {
  const D = config.dispatch;

  // -------------------------------------------------------------- settings

  function pricing() {
    const row = db.one("SELECT value FROM settings WHERE key = 'pricing'");
    return row ? { ...DEFAULT_PRICING, ...JSON.parse(row.value) } : DEFAULT_PRICING;
  }

  function updatePricing(input, admin) {
    const next = {
      ratePerKm: Number(input?.ratePerKm),
      minimumFare: Number(input?.minimumFare),
      driverShare: Number(input?.driverShare),
      extras: { frozen: Number(input?.extras?.frozen), chilled: Number(input?.extras?.chilled), cool: Number(input?.extras?.cool) },
    };
    const errors = validatePricing(next);
    if (Object.keys(errors).length) throw bad('invalid', 'Check the highlighted fields.', { fields: errors });
    db.run("INSERT OR REPLACE INTO settings (key, value, updated_at, updated_by) VALUES ('pricing', ?, ?, ?)", JSON.stringify(next), Date.now(), admin.id);
    audit(admin.id, 'pricing.update', null, next);
    hub.toAll({ type: 'pricing' });
    return next;
  }

  function audit(actorId, action, target, data) {
    db.run('INSERT INTO audit_log (at, actor_id, action, target, data) VALUES (?, ?, ?, ?, ?)', Date.now(), actorId, action, target, data ? JSON.stringify(data) : null);
  }

  // -------------------------------------------------------------- notifications

  /**
   * Texts a shipper or driver in the language of their app (users.lang). `message` is the
   * English text and its translation key (ar.js); `vars` fill its {names}, and a function
   * there is called in that language (a time, a temperature).
   */
  function text(user, message, vars) {
    if (!config.sms.notify || !user?.phone) return;
    const body = withLang(user.lang ?? 'en', () => tr(message, vars && Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, typeof v === 'function' ? v() : v]))));
    sms.send(user.phone, body).catch((err) => log.warn?.(`sms failed: ${err.message}`));
  }

  function tripChanged(t) {
    const event = { type: 'trip', id: t.id };
    hub.toUsers([t.shipper_id, t.driver_id], event);
    hub.toRole('admin', event);
  }

  const lastLocationEvent = new Map();
  function tripMoved(t) {
    const now = Date.now();
    if (now - (lastLocationEvent.get(t.id) ?? 0) < 4000) return;
    lastLocationEvent.set(t.id, now);
    const event = { type: 'location', id: t.id };
    hub.toUsers([t.shipper_id, t.driver_id], event);
    hub.toRole('admin', event);
  }

  // -------------------------------------------------------------- reading trips

  const getTrip = (id) => db.one('SELECT * FROM trips WHERE id = ?', id);
  const getUser = (id) => (id ? db.one('SELECT id, role, phone, email, name, created_at, disabled, lang FROM users WHERE id = ?', id) : null);
  const getDriver = (id) => (id ? db.one('SELECT u.id, u.name, u.phone, d.* FROM users u JOIN drivers d ON d.user_id = u.id WHERE u.id = ?', id) : null);

  function shareUrl(t) {
    return `${config.publicUrl}/shipper/#/t/${t.share_token}`;
  }

  function tempSummary(t) {
    if (!t.loaded_at) return null;
    const end = t.delivered_at ?? Date.now();
    const rows = db.all('SELECT at, value, source FROM temp_readings WHERE trip_id = ? AND at >= ? AND at <= ? ORDER BY at', t.id, t.loaded_at, end);
    if (!rows.length) return null;
    const T = TEMPS[t.temp];
    let outMs = 0;
    rows.forEach((r, i) => {
      if (r.value < T.min || r.value > T.max) {
        const next = rows[i + 1]?.at ?? Math.min(end, r.at + SENSOR_FRESH);
        outMs += Math.min(next - r.at, SENSOR_FRESH);
      }
    });
    const values = rows.map((r) => r.value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    // Where the readings came from: a reading the driver typed proves much less than the truck's sensor.
    const fromSensor = rows.some((r) => r.source === 'sensor');
    const typed = rows.some((r) => r.source !== 'sensor');
    const source = fromSensor && typed ? 'both' : fromSensor ? 'sensor' : 'driver';
    return { min, max, readings: rows.length, outMinutes: Math.round(outMs / MIN), inRange: min >= T.min && max <= T.max, source };
  }

  function currentTemp(t) {
    // Only this truck's readings: a trip dropped by another driver may hold theirs.
    if (t.accepted_at == null) return null;
    const r = db.one('SELECT at, value, source FROM temp_readings WHERE trip_id = ? AND at >= ? ORDER BY at DESC LIMIT 1', t.id, t.accepted_at);
    if (!r) return null;
    // Only a sensor gives a live reading; a driver's reading is shown as a past reading.
    const fresh = r.source === 'sensor' && Date.now() - r.at < SENSOR_FRESH;
    return { ...r, fresh };
  }

  /**
   * What one viewer may see of a trip. `role` is shipper, driver, admin or public.
   * `list` is for long lists: no route lines (a trip's own page has them), and
   * closed trips skip the route maths and temperature look-ups.
   */
  function view(t, role, { list = false } = {}) {
    const now = Date.now();
    const T = TEMPS[t.temp];
    const live = isLive(t.status);
    // Once a trip is over, the shipper and the driver no longer see each other's number.
    const over = t.status === 'delivered' || t.status === 'cancelled' || t.status === 'expired';
    const route = list && !live ? [] : JSON.parse(t.route_json);
    const cum = cumulative(route);
    const routeKm = cum[cum.length - 1] || t.distance_km;
    const driver = getDriver(t.driver_id);
    const fresh = driver && live && driver.last_seen && now - driver.last_seen < POSITION_FRESH;
    const position = fresh ? { lat: driver.last_lat, lng: driver.last_lng, bearing: driver.last_heading ?? 0, at: driver.last_seen } : null;

    const lines = { done: null, remaining: route, approach: null };
    let remainingKm = null;
    let etaMinutes = null;
    if (t.status === 'on_road' && position) {
      const at = locateOnPath(route, cum, [position.lat, position.lng]);
      lines.done = slicePath(route, cum, at.km);
      lines.remaining = restOfPath(route, cum, at.km);
      remainingKm = Math.max(0, routeKm - at.km) + at.offKm;
      const kmPerMin = t.distance_km / Math.max(1, t.duration_min);
      etaMinutes = Math.max(1, Math.round(remainingKm / kmPerMin));
    } else if (t.status === 'accepted' && position) {
      const approach = t.approach_json ? JSON.parse(t.approach_json) : null;
      if (approach?.points?.length > 1) {
        const acum = cumulative(approach.points);
        const at = locateOnPath(approach.points, acum, [position.lat, position.lng]);
        lines.approach = [[position.lat, position.lng], ...restOfPath(approach.points, acum, at.km).slice(1)];
        remainingKm = Math.max(0, acum[acum.length - 1] - at.km) + at.offKm;
        const kmPerMin = approach.km / Math.max(1, approach.minutes);
        etaMinutes = Math.max(1, Math.round(remainingKm / kmPerMin));
      } else {
        lines.approach = [[position.lat, position.lng], [t.pickup_lat, t.pickup_lng]];
        remainingKm = haversineKm([position.lat, position.lng], [t.pickup_lat, t.pickup_lng]) * 1.3;
        etaMinutes = Math.max(1, Math.round((remainingKm / 35) * 60));
      }
    }

    const temp = live || (!list && t.status === 'delivered') ? currentTemp(t) : null;
    const temperature = live && temp?.fresh ? temp.value : null;
    const out = {
      id: t.id,
      ref: t.ref,
      status: t.status,
      statusLabel: STATUS_LABELS[t.status],
      live,
      pickup: { name: t.pickup_label, detail: t.pickup_detail, lat: t.pickup_lat, lng: t.pickup_lng },
      dropoff: { name: t.dropoff_label, detail: t.dropoff_detail, lat: t.dropoff_lat, lng: t.dropoff_lng },
      cargo: t.cargo,
      pallets: t.pallets,
      temp: t.temp,
      tempPreset: T,
      notes: role === 'public' ? null : t.notes,
      distanceKm: t.distance_km,
      durationMin: t.duration_min,
      route: { points: route },
      lines,
      position,
      remainingKm,
      etaMinutes,
      etaAt: etaMinutes != null ? now + etaMinutes * MIN : null,
      temperature,
      temperatureSource: temperature != null ? temp.source : null,
      lastReading: temp ? { value: temp.value, at: temp.at, source: temp.source } : null,
      tempOk: temperature == null || (temperature >= T.min && temperature <= T.max),
      tempSummary: !list && (t.status === 'on_road' || t.status === 'delivered') ? tempSummary(t) : null,
      scheduled: Boolean(t.scheduled),
      pickupAt: t.pickup_at,
      createdAt: t.created_at,
      cancelledAt: t.cancelled_at,
      cancelledBy: t.cancelled_by,
      expiredAt: t.expired_at,
      times: { acceptedAt: t.accepted_at, arrivedAt: t.arrived_at, loadedAt: t.loaded_at, deliveredAt: t.delivered_at },
      driver: driver
        ? role === 'public'
          ? { name: driver.name.split(' ')[0], plate: driver.plate, capacity: driver.capacity, phone: null }
          : { id: driver.id, name: driver.name, plate: driver.plate, capacity: driver.capacity, phone: role === 'shipper' && over ? null : driver.phone }
        : null,
    };
    if (role === 'public') return out;

    const shipper = getUser(t.shipper_id);
    Object.assign(out, {
      shipper: shipper ? { id: shipper.id, name: shipper.name, phone: role === 'driver' && over ? null : shipper.phone } : null,
      price: { base: t.price_base, extra: t.price_extra, total: t.price_total, minimumApplied: Boolean(t.minimum_applied) },
      // The driver's share is for the driver and the team, not the shipper.
      pay: role === 'shipper' ? null : t.driver_pay,
      paymentMethod: t.payment_method,
      cashCollected: Boolean(t.cash_collected),
      invoicePaidAt: t.invoice_paid_at,
      readings: { pickup: t.pickup_temp, delivery: t.delivery_temp },
      photos: { pickup: files.link(t.pickup_photo), delivery: files.link(t.delivery_photo) },
    });
    if (role === 'shipper' || role === 'admin') out.shareUrl = shareUrl(t);
    // The team needs to know when a truck on a trip goes quiet (phone off, app
    // closed): with cold cargo, someone should call the driver.
    if (role === 'admin') out.silentSince = driver && live && !fresh ? (driver.last_seen ?? t.accepted_at) : null;
    if (role === 'driver') out.price = { total: t.price_total };
    if (list) {
      delete out.route;
      delete out.lines;
    }
    return out;
  }

  // -------------------------------------------------------------- shippers

  function shipperProfile(user) {
    const s = db.one('SELECT * FROM shippers WHERE user_id = ?', user.id);
    return {
      id: user.id,
      name: user.name,
      phone: user.phone,
      address: s?.address_lat != null ? { name: s.address_label, detail: s.address_detail, lat: s.address_lat, lng: s.address_lng } : null,
      invoiceEnabled: Boolean(s?.invoice_enabled),
    };
  }

  function createShipper(auth, phone, input) {
    const name = str(input?.name, 80, 'company name');
    if (name.length < 2) throw bad('short_name', 'Enter your company name.');
    const address = input?.address ? place(input.address, 'address') : null;
    const user = db.tx(() => {
      const u = auth.createUser({ role: 'shipper', phone, name });
      db.run('INSERT INTO shippers (user_id) VALUES (?)', u.id);
      if (address) db.run('UPDATE shippers SET address_label = ?, address_detail = ?, address_lat = ?, address_lng = ? WHERE user_id = ?', address.name, address.detail, address.lat, address.lng, u.id);
      return u;
    });
    hub.toRole('admin', { type: 'shippers' });
    return user;
  }

  function setShipperAddress(user, input) {
    const p = place(input, 'address');
    db.run('UPDATE shippers SET address_label = ?, address_detail = ?, address_lat = ?, address_lng = ? WHERE user_id = ?', p.name, p.detail, p.lat, p.lng, user.id);
    return shipperProfile(user);
  }

  /** Popular places plus the shipper's own recent addresses. */
  function suggestions(user) {
    const recent = db.all(
      `SELECT label, detail, lat, lng FROM (
         SELECT pickup_label AS label, pickup_detail AS detail, pickup_lat AS lat, pickup_lng AS lng, created_at FROM trips WHERE shipper_id = ?
         UNION ALL
         SELECT dropoff_label, dropoff_detail, dropoff_lat, dropoff_lng, created_at FROM trips WHERE shipper_id = ?
       ) ORDER BY created_at DESC LIMIT 40`,
      user.id,
      user.id,
    );
    const seen = new Set();
    const mine = [];
    for (const r of recent) {
      const k = `${r.lat.toFixed(4)},${r.lng.toFixed(4)}`;
      if (seen.has(k)) continue;
      seen.add(k);
      mine.push({ name: r.label, detail: r.detail, lat: r.lat, lng: r.lng });
      if (mine.length >= 6) break;
    }
    return {
      recent: mine,
      popular: PLACES.map((p) => ({
        name: p.name,
        detail: placeDetail(p.name, p.area, p.region, ', '),
        lat: p.lat,
        lng: p.lng,
        region: p.region,
        // The Arabic app shows these instead (localPlace in packages/data/src/places.js).
        nameAr: p.nameAr,
        detailAr: placeDetail(p.nameAr, p.areaAr, p.regionAr, '، '),
      })),
    };
  }

  // -------------------------------------------------------------- booking

  async function quote(input, who) {
    const pickup = place(input?.pickup, 'pickup');
    const dropoff = place(input?.dropoff, 'drop-off');
    if (haversineKm([pickup.lat, pickup.lng], [dropoff.lat, dropoff.lng]) < 0.3) throw bad('same_place', 'Pickup and drop-off are the same place.');
    const temp = isTemp(input?.temp) ? input.temp : 'chilled';
    const route = await geo.route(pickup, dropoff, who);
    const p = pricing();
    return { pickup, dropoff, temp, route, distanceKm: route.km, minutes: route.minutes, price: priceFor(route.km, temp, p), pricing: p };
  }

  function newRef() {
    for (let i = 0; i < 20; i++) {
      const ref = `FR-${randomInt(100000, 1000000)}`;
      if (!db.one('SELECT 1 FROM trips WHERE ref = ?', ref)) return ref;
    }
    throw new Error('could not make a trip reference');
  }

  async function book(user, input) {
    // A phone that lost the answer sends the same booking again with the same id:
    // answer with the trip already made. Checked again after the route lookup,
    // the one wait in here, so two copies sent at once also make one trip.
    const requestKey = input?.requestId == null ? null : String(input.requestId);
    if (requestKey !== null && !/^[A-Za-z0-9_-]{16,64}$/.test(requestKey)) throw bad('bad_request_id', 'Booking id not valid. Reload the app.');
    const already = () => (requestKey ? db.one('SELECT * FROM trips WHERE shipper_id = ? AND request_key = ?', user.id, requestKey) : null);
    if (already()) return view(already(), 'shipper');
    const q = await quote(input, user.id);
    if (already()) return view(already(), 'shipper');
    // The route lookup can take a second; the team may have blocked the shipper meanwhile.
    if (getUser(user.id)?.disabled) throw new HttpError(403, 'disabled', 'This account is closed. Call Frostride support.');
    // The app sends the total it showed. If the price moved since (route or pricing changed), ask again.
    if (input?.expectedTotal != null && Number(input.expectedTotal) !== q.price.total) {
      throw new HttpError(409, 'price_changed', 'The price is now {price}. Check it and book again.', { price: q.price, vars: { price: () => formatEGP(q.price.total) } });
    }
    const pallets = Number(input?.pallets);
    if (!Number.isInteger(pallets) || pallets < 1 || pallets > MAX_PALLETS) throw bad('bad_pallets', 'Choose 1 to {max} pallets.', { vars: { max: MAX_PALLETS } });
    const cargo = CARGO_TYPES.some((c) => c.id === input?.cargo) ? input.cargo : null;
    if (!cargo) throw bad('bad_cargo', 'Choose the cargo type.');
    if (!isTemp(input?.temp)) throw bad('bad_temp', 'Choose a temperature.');
    const notes = str(input?.notes, 300, 'note', false) || null;
    const profile = shipperProfile(user);
    const method = input?.paymentMethod === 'invoice' ? 'invoice' : 'cash';
    if (method === 'invoice' && !profile.invoiceEnabled) throw bad('no_invoice', 'Paying by invoice is not set up for your company yet. Call Frostride to set it up.');
    const open = db.one(`SELECT COUNT(*) AS n FROM trips WHERE shipper_id = ? AND status IN (${OPEN_IN})`, user.id).n;
    if (open >= D.maxOpenTrips) throw bad('too_many_open', 'You have {n} trips open. Call Frostride if you need more trucks at once.', { vars: { n: open } });

    const now = Date.now();
    let pickupAt = now;
    let scheduled = 0;
    if (input?.pickupAt != null) {
      pickupAt = Number(input.pickupAt);
      if (!Number.isFinite(pickupAt) || pickupAt < now + 30 * MIN) throw bad('too_soon', 'Pick a time at least 30 minutes from now.');
      if (pickupAt > now + 30 * 86_400_000) throw bad('too_far', 'You can book up to 30 days ahead.');
      scheduled = 1;
    }
    const startSearch = scheduled ? pickupAt - D.scheduleLeadMin * MIN : now;
    const status = startSearch <= now ? 'searching' : 'scheduled';
    const p = q.pricing;
    const id = randomUUID();
    db.run(
      `INSERT INTO trips (id, ref, shipper_id, status, pickup_label, pickup_detail, pickup_lat, pickup_lng, dropoff_label, dropoff_detail, dropoff_lat, dropoff_lng,
        cargo, pallets, temp, notes, route_json, distance_km, duration_min, price_base, price_extra, price_total, minimum_applied, driver_pay, payment_method,
        scheduled, pickup_at, search_started_at, created_at, share_token, request_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      newRef(),
      user.id,
      status,
      q.pickup.name,
      q.pickup.detail,
      q.pickup.lat,
      q.pickup.lng,
      q.dropoff.name,
      q.dropoff.detail,
      q.dropoff.lat,
      q.dropoff.lng,
      cargo,
      pallets,
      input.temp,
      notes,
      JSON.stringify(q.route.points),
      q.route.km,
      q.route.minutes,
      q.price.base,
      q.price.extra,
      q.price.total,
      q.price.minimumApplied ? 1 : 0,
      driverPay(q.price.total, p.driverShare),
      method,
      scheduled,
      pickupAt,
      status === 'searching' ? now : null,
      now,
      randomBytes(16).toString('base64url'),
      requestKey,
    );
    const t = getTrip(id);
    tripChanged(t);
    dispatchSoon();
    return view(t, 'shipper');
  }

  function shipperTrips(user) {
    return db.all('SELECT * FROM trips WHERE shipper_id = ? ORDER BY created_at DESC LIMIT 300', user.id).map((t) => view(t, 'shipper', { list: true }));
  }

  function tripFor(user, role, id) {
    const t = getTrip(id);
    if (!t) throw notFound();
    if (role === 'shipper' && t.shipper_id !== user.id) throw notFound();
    if (role === 'driver' && t.driver_id !== user.id) throw notFound();
    return t;
  }

  /** An offer this driver can still answer right now, if any. */
  const openOffer = (driverId, tripId, now = Date.now()) =>
    db.one(
      `SELECT o.* FROM trip_offers o JOIN trips t ON t.id = o.trip_id
       WHERE o.trip_id = ? AND o.driver_id = ? AND o.response IS NULL AND o.expires_at > ? AND t.status = 'searching'`,
      tripId,
      driverId,
      now,
    );

  /** What a driver sees of a load before accepting: no phone numbers or photos. */
  function offerView(t, user, o) {
    const d = getDriver(user.id);
    const v = view(t, 'driver');
    const pickupKm = d?.last_lat != null ? Math.round(haversineKm([d.last_lat, d.last_lng], [t.pickup_lat, t.pickup_lng]) * 1.3) : null;
    return { ...v, shipper: { name: v.shipper?.name ?? '' }, driver: null, photos: { pickup: null, delivery: null }, offeredAt: o.offered_at, expiresAt: o.expires_at, pickupKm };
  }

  /** A driver may read their own trips, and a load only while its offer is open. */
  function driverTrip(user, id) {
    const t = getTrip(id);
    if (t && t.driver_id === user.id) return view(t, 'driver');
    const o = t && openOffer(user.id, id);
    if (o) return offerView(t, user, o);
    throw notFound();
  }

  function cancel(user, role, id) {
    const t = tripFor(user, role, id);
    const allowed = role === 'admin' ? OPEN_STATUSES : ['scheduled', 'searching', 'accepted', 'at_pickup'];
    if (!allowed.includes(t.status)) {
      throw bad('too_late', t.status === 'on_road' ? 'The cargo is already on board, so this trip can no longer be cancelled. Call Frostride.' : 'This trip is already closed.');
    }
    // Cancelling after a driver took the load wastes the driver's drive and shows the
    // shipper who the driver is, so it is limited.
    if (role === 'shipper' && (t.status === 'accepted' || t.status === 'at_pickup')) {
      const late = db.one("SELECT COUNT(*) AS n FROM trips WHERE shipper_id = ? AND status = 'cancelled' AND cancelled_by = 'shipper' AND accepted_at IS NOT NULL AND cancelled_at > ?", user.id, Date.now() - 24 * HOUR).n;
      if (late >= LATE_CANCELS_PER_DAY) throw new HttpError(429, 'call_us', 'You have cancelled 3 trips today after a driver took them. Call Frostride to cancel this one.');
    }
    const r = db.run(`UPDATE trips SET status = 'cancelled', cancelled_at = ?, cancelled_by = ? WHERE id = ? AND status = ?`, Date.now(), role, id, t.status);
    if (!r.changes) throw bad('changed', 'This trip just changed. Look again.');
    db.run("UPDATE trip_offers SET response = 'closed' WHERE trip_id = ? AND response IS NULL", id);
    if (role === 'admin') audit(user.id, 'trip.cancel', id);
    const after = getTrip(id);
    tripChanged(after);
    if (role !== 'shipper') text(getUser(after.shipper_id), 'Frostride: your trip {ref} to {place} was cancelled. You will not be charged.', { ref: after.ref, place: after.dropoff_label });
    return view(after, role);
  }

  // -------------------------------------------------------------- dispatch

  let dispatchTimer = null;
  function dispatchSoon() {
    if (dispatchTimer) return;
    dispatchTimer = setTimeout(() => {
      dispatchTimer = null;
      dispatch();
    }, 50);
  }

  function eligibleDrivers(t, now) {
    return db
      .all(
        `SELECT u.id, u.name, d.capacity, d.last_lat, d.last_lng FROM users u JOIN drivers d ON d.user_id = u.id
         WHERE u.disabled = 0 AND d.status = 'approved' AND d.online = 1 AND d.last_seen > ? AND d.capacity >= ?
           AND NOT EXISTS (SELECT 1 FROM trips x WHERE x.driver_id = u.id AND x.status IN (${LIVE_IN}))
           AND NOT EXISTS (SELECT 1 FROM trip_offers o WHERE o.trip_id = ? AND o.driver_id = u.id
                           AND (o.response IS NOT NULL OR o.expires_at > ? OR o.offered_at > ?))
           AND NOT EXISTS (SELECT 1 FROM trip_offers o WHERE o.driver_id = u.id AND o.response IS NULL AND o.expires_at > ?)
           -- Never the shipper's own number: one person must not book and carry the same load.
           AND u.phone IS NOT (SELECT phone FROM users WHERE id = ?)
           AND (SELECT COUNT(*) FROM audit_log a WHERE a.actor_id = u.id AND a.action = 'trip.abandon' AND a.at > ?) < ?`,
        now - 2 * MIN,
        t.pallets,
        t.id,
        now,
        now - 60_000,
        now,
        t.shipper_id,
        now - 24 * HOUR,
        DROPS_PER_DAY,
      )
      .map((d) => ({ ...d, km: haversineKm([d.last_lat, d.last_lng], [t.pickup_lat, t.pickup_lng]) }))
      .filter((d) => d.km <= D.radiusKm)
      .sort((a, b) => a.km - b.km);
  }

  /** One pass: start scheduled searches, expire old ones, offer loads to drivers. */
  function dispatch() {
    const now = Date.now();
    try {
      for (const t of db.all("SELECT * FROM trips WHERE status = 'scheduled' AND pickup_at - ? <= ?", D.scheduleLeadMin * MIN, now)) {
        db.run("UPDATE trips SET status = 'searching', search_started_at = ? WHERE id = ? AND status = 'scheduled'", now, t.id);
        tripChanged(t);
      }
      for (const t of db.all("SELECT * FROM trips WHERE status = 'searching'")) {
        // A load for now gives up after the timeout. A load booked for later keeps
        // looking until its pickup time (or the timeout, if dropped close to it).
        const giveUp = t.search_started_at + D.timeoutMin * MIN;
        if (now > (t.scheduled ? Math.max(t.pickup_at, giveUp) : giveUp)) {
          db.run("UPDATE trips SET status = 'expired', expired_at = ? WHERE id = ? AND status = 'searching'", now, t.id);
          db.run("UPDATE trip_offers SET response = 'closed' WHERE trip_id = ? AND response IS NULL", t.id);
          tripChanged(t);
          text(getUser(t.shipper_id), 'Frostride: no truck was free for your load to {place}. Open the app to book again.', { place: t.dropoff_label });
          continue;
        }
        const waiting = db.one('SELECT COUNT(*) AS n FROM trip_offers WHERE trip_id = ? AND response IS NULL AND expires_at > ?', t.id, now).n;
        if (waiting) continue;
        const batch = eligibleDrivers(t, now).slice(0, D.batch);
        for (const d of batch) {
          db.run(
            `INSERT INTO trip_offers (trip_id, driver_id, offered_at, expires_at, response) VALUES (?, ?, ?, ?, NULL)
             ON CONFLICT (trip_id, driver_id) DO UPDATE SET offered_at = excluded.offered_at, expires_at = excluded.expires_at, response = NULL`,
            t.id,
            d.id,
            now,
            now + D.offerSeconds * 1000,
          );
          hub.toUsers([d.id], { type: 'offer', id: t.id });
        }
      }
    } catch (err) {
      log.error?.(`dispatch failed: ${err.stack ?? err}`);
    }
  }

  const loop = setInterval(dispatch, 3000);
  loop.unref();

  // -------------------------------------------------------------- retention

  /** Deletes GPS tracks and audit entries past their keep period, and stale map cache. */
  function cleanUp() {
    const now = Date.now();
    try {
      db.run('DELETE FROM trip_track WHERE at < ?', now - config.retention.trackDays * 86_400_000);
      db.run('DELETE FROM audit_log WHERE at < ?', now - config.retention.logDays * 86_400_000);
      geo.prune?.();
      // Per-trip throttles are only needed while a trip is live.
      for (const map of [lastTrack, lastLocationEvent]) for (const id of map.keys()) if (!isLive(getTrip(id)?.status)) map.delete(id);
    } catch (err) {
      log.error?.(`clean-up failed: ${err.stack ?? err}`);
    }
  }
  const cleaner = setInterval(cleanUp, 6 * HOUR);
  cleaner.unref();
  // Also once shortly after start, so frequent restarts do not skip it.
  const firstClean = setTimeout(cleanUp, 5000);
  firstClean.unref();

  // -------------------------------------------------------------- drivers

  function driverProfile(user) {
    const d = db.one('SELECT * FROM drivers WHERE user_id = ?', user.id);
    if (!d) return null;
    const docs = db.all('SELECT kind, file_id FROM driver_documents WHERE driver_id = ?', user.id);
    return {
      id: user.id,
      name: user.name,
      phone: user.phone,
      plate: d.plate,
      capacity: d.capacity,
      status: d.status,
      reviewNote: d.status === 'rejected' ? d.review_note : null,
      online: Boolean(d.online),
      hasSensor: Boolean(d.sensor_key_hash),
      documents: docs.map((x) => ({ kind: x.kind, label: x.kind === 'license' ? 'Driving license' : 'Truck license', image: files.link(x.file_id) })),
      position: d.last_lat != null ? { lat: d.last_lat, lng: d.last_lng, at: d.last_seen } : null,
    };
  }

  function createDriver(auth, phone, input) {
    const name = str(input?.name, 80, 'name');
    if (name.split(/\s+/).length < 2) throw bad('short_name', 'Enter your full name.');
    // The name goes into texts to shippers, so letters only (Arabic or Latin), no numbers or links.
    if (!/^\p{L}[\p{L}\p{M} .'-]*$/u.test(name)) throw bad('bad_name', 'Use letters only in your name.');
    const plate = normalizePlate(input?.plate);
    if (!plate) throw bad('bad_plate', 'Enter the plate like CAI 1234.');
    if (db.one('SELECT 1 FROM drivers WHERE plate = ?', plate)) throw bad('plate_taken', 'A driver with this plate is already registered. Call Frostride if this is your truck.');
    const capacity = Number(input?.capacity);
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > MAX_PALLETS) throw bad('bad_capacity', 'Enter between 1 and {max} pallets.', { vars: { max: MAX_PALLETS } });
    if (!input?.documents?.license || !input?.documents?.truck) throw bad('missing_documents', 'Add a photo of both documents.');
    // Check both photos before anything is written, and remove them if the account is not created.
    const docs = ['license', 'truck'].map((kind) => [kind, files.check(input.documents[kind])]);
    const written = [];
    let user;
    try {
      user = db.tx(() => {
        const u = auth.createUser({ role: 'driver', phone, name });
        db.run("INSERT INTO drivers (user_id, plate, capacity, status) VALUES (?, ?, ?, 'pending')", u.id, plate, capacity);
        for (const [kind, img] of docs) {
          const fileId = files.store(img, { ownerId: u.id, kind: `document:${kind}` });
          written.push(fileId);
          db.run('INSERT INTO driver_documents (driver_id, kind, file_id, created_at) VALUES (?, ?, ?, ?)', u.id, kind, fileId, Date.now());
        }
        return u;
      });
    } catch (err) {
      files.discard(written);
      throw err;
    }
    hub.toRole('admin', { type: 'drivers' });
    return user;
  }

  function requireApproved(user) {
    const d = db.one('SELECT status FROM drivers WHERE user_id = ?', user.id);
    if (d?.status !== 'approved') throw forbidden(d?.status === 'pending' ? 'Your documents are still being checked.' : 'Your account cannot take loads right now. Call Frostride.');
  }

  /** Trips this driver dropped in the last day. A driver who drops loads shows shippers' details for nothing. */
  function dropsToday(driverId) {
    return db.one("SELECT COUNT(*) AS n FROM audit_log WHERE actor_id = ? AND action = 'trip.abandon' AND at > ?", driverId, Date.now() - 24 * HOUR).n;
  }
  function checkDrops(driverId) {
    if (dropsToday(driverId) >= DROPS_PER_DAY) throw new HttpError(429, 'call_us', 'You dropped 3 trips today. Call Frostride before taking more loads.');
  }

  function setOnline(user, online) {
    if (online) requireApproved(user);
    if (online) checkDrops(user.id);
    // last_seen is the time of the last GPS position, so going online leaves it
    // alone. Dispatch waits for a real position, and the speed check measures
    // from the last one.
    db.run('UPDATE drivers SET online = ? WHERE user_id = ?', online ? 1 : 0, user.id);
    if (!online) db.run("UPDATE trip_offers SET response = 'declined' WHERE driver_id = ? AND response IS NULL", user.id);
    hub.toRole('admin', { type: 'drivers' });
    if (online) dispatchSoon();
    return { online: Boolean(online) };
  }

  const lastTrack = new Map();
  function reportLocation(user, input) {
    const lat = Number(input?.lat);
    const lng = Number(input?.lng);
    checkPoint(lat, lng);
    const num = (v, lo, hi) => (Number.isFinite(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : null);
    const heading = num(input?.heading, 0, 360);
    const speed = num(input?.speed, 0, 80);
    const accuracy = num(input?.accuracy, 0, 100_000);
    const now = Date.now();
    // A truck cannot cover more than 200 km/h, plus 5 km for GPS noise. Without this,
    // a phone could report the drop-off from anywhere and pass the 3 km check. The
    // speed is checked against the last point and against an anchor up to 10 minutes
    // old, where the 5 km counts once, so many small jumps cannot add up.
    const prev = db.one('SELECT last_lat, last_lng, last_seen, anchor_lat, anchor_lng, anchor_at FROM drivers WHERE user_id = ?', user.id);
    const tooFast = (fromLat, fromLng, at) =>
      fromLat != null && at && now - at < 6 * HOUR && haversineKm([fromLat, fromLng], [lat, lng]) > MAX_KMH * ((now - at) / HOUR) + 5;
    if (tooFast(prev?.last_lat, prev?.last_lng, prev?.last_seen) || tooFast(prev?.anchor_lat, prev?.anchor_lng, prev?.anchor_at)) {
      throw bad('bad_jump', 'Your location jumped too far to be right. Check that GPS is on and try again.');
    }
    const newAnchor = !prev?.anchor_at || now - prev.anchor_at >= 10 * MIN;
    db.run(
      `UPDATE drivers SET last_lat = ?, last_lng = ?, last_heading = COALESCE(?, last_heading), last_speed = ?, last_accuracy = ?, last_seen = ?,
         anchor_lat = CASE WHEN ? THEN ? ELSE anchor_lat END, anchor_lng = CASE WHEN ? THEN ? ELSE anchor_lng END, anchor_at = CASE WHEN ? THEN ? ELSE anchor_at END
       WHERE user_id = ?`,
      lat,
      lng,
      heading,
      speed,
      accuracy,
      now,
      newAnchor ? 1 : 0,
      lat,
      newAnchor ? 1 : 0,
      lng,
      newAnchor ? 1 : 0,
      now,
      user.id,
    );
    const t = db.one(`SELECT * FROM trips WHERE driver_id = ? AND status IN (${LIVE_IN})`, user.id);
    if (t) {
      if (now - (lastTrack.get(t.id) ?? 0) > 20_000) {
        lastTrack.set(t.id, now);
        db.run('INSERT INTO trip_track (trip_id, at, lat, lng) VALUES (?, ?, ?, ?)', t.id, now, lat, lng);
      }
      tripMoved(t);
    }
    return { ok: true };
  }

  function currentOffer(user) {
    const now = Date.now();
    const o = db.one(
      `SELECT o.*, t.status FROM trip_offers o JOIN trips t ON t.id = o.trip_id
       WHERE o.driver_id = ? AND o.response IS NULL AND o.expires_at > ? AND t.status = 'searching' ORDER BY o.offered_at DESC LIMIT 1`,
      user.id,
      now,
    );
    if (!o) return null;
    return offerView(getTrip(o.trip_id), user, o);
  }

  async function accept(user, id) {
    const offer = db.one('SELECT * FROM trip_offers WHERE trip_id = ? AND driver_id = ?', id, user.id);
    // Sent again after a lost answer: the load is already theirs.
    const mine = offer?.response === 'accepted' ? getTrip(id) : null;
    if (mine?.driver_id === user.id) return view(mine, 'driver');
    requireApproved(user);
    checkDrops(user.id);
    const now = Date.now();
    if (!offer || offer.response) throw notFound();
    if (offer.expires_at + 3000 < now) throw bad('offer_expired', 'This load timed out.');
    const busy = db.one(`SELECT 1 FROM trips WHERE driver_id = ? AND status IN (${LIVE_IN})`, user.id);
    if (busy) throw bad('busy', 'Finish your current trip first.');
    const t0 = getTrip(id);
    const d = getDriver(user.id);
    if (d.capacity < t0.pallets) throw bad('too_small', 'This load is larger than your truck.');
    const r = db.run(
      "UPDATE trips SET driver_id = ?, status = 'accepted', accepted_at = ? WHERE id = ? AND status = 'searching' AND driver_id IS NULL",
      user.id,
      now,
      id,
    );
    if (!r.changes) throw bad('taken', t0.status === 'cancelled' ? 'The shipper cancelled this load.' : 'Another truck took this load.');
    db.run("UPDATE trip_offers SET response = CASE WHEN driver_id = ? THEN 'accepted' ELSE 'closed' END WHERE trip_id = ? AND response IS NULL", user.id, id);
    let t = getTrip(id);
    tripChanged(t);
    const shipper = getUser(t.shipper_id);
    text(shipper, 'Frostride: {driver} ({plate}) is on the way to {place}. Follow the truck: {link}', { driver: d.name, plate: () => formatPlate(d.plate), place: t.pickup_label, link: shareUrl(t) });
    // Road route from the truck to the pickup, for the map and the ETA. The driver
    // does not wait for it; it is saved when it comes, if the trip is still theirs.
    if (d.last_lat != null) {
      geo
        .route({ lat: d.last_lat, lng: d.last_lng }, { lat: t.pickup_lat, lng: t.pickup_lng })
        .then((approach) => {
          const r = db.run("UPDATE trips SET approach_json = ? WHERE id = ? AND driver_id = ? AND status = 'accepted'", JSON.stringify(approach), id, user.id);
          if (r.changes) tripChanged(getTrip(id));
        })
        .catch((err) => log.warn?.(`approach route failed: ${err.message}`));
    }
    return view(t, 'driver');
  }

  function decline(user, id) {
    db.run("UPDATE trip_offers SET response = 'declined' WHERE trip_id = ? AND driver_id = ? AND response IS NULL", id, user.id);
    dispatchSoon();
    return { ok: true };
  }

  function activeTrip(user) {
    const t = db.one(`SELECT * FROM trips WHERE driver_id = ? AND status IN (${LIVE_IN}) ORDER BY accepted_at DESC LIMIT 1`, user.id);
    return t ? view(t, 'driver') : null;
  }

  // Each driver step: the status it starts from, and the statuses that mean it already happened.
  const STEPS = {
    arrived: { from: 'accepted', done: ['at_pickup', 'on_road', 'delivered'] },
    loaded: { from: 'at_pickup', done: ['on_road', 'delivered'] },
    delivered: { from: 'on_road', done: ['delivered'] },
  };

  /**
   * Before a photo is read: only this trip's driver, at the step that takes it.
   * Returns 'repeat' when the step already happened (a retry after a lost
   * answer), so the photo is not read at all.
   */
  function checkUpload(user, id, step) {
    const t = db.one('SELECT status FROM trips WHERE id = ? AND driver_id = ?', String(id ?? ''), user.id);
    if (!t) throw notFound();
    const s = STEPS[step];
    if (s?.done.includes(t.status)) return 'repeat';
    if (t.status !== s?.from) throw bad('wrong_step', 'This trip has moved on. Pull down to refresh.');
    return null;
  }

  /** The trip, if it is this driver's and at this step. `repeat` when the step already happened. */
  function ownLiveTrip(user, id, step) {
    const t = getTrip(id);
    if (!t || t.driver_id !== user.id) throw notFound();
    if (STEPS[step].done.includes(t.status)) return { t, repeat: true };
    if (t.status !== STEPS[step].from) throw bad('wrong_step', 'This trip has moved on. Pull down to refresh.');
    return { t, repeat: false };
  }

  function nearEnough(user, lat, lng, what) {
    const d = getDriver(user.id);
    if (d?.last_lat == null || !d.last_seen || Date.now() - d.last_seen > 5 * MIN) {
      throw bad('no_location', 'Your location is not coming through. Turn on location for the driver app, keep it open, and tap again.');
    }
    const km = haversineKm([d.last_lat, d.last_lng], [lat, lng]);
    if (km > D.geofenceKm) {
      const vars = { km: Math.round(km) };
      throw what === 'pickup'
        ? bad('too_far', 'You are {km} km from the pickup. Tap again when you get there.', { vars })
        : bad('too_far', 'You are {km} km from the drop-off. Tap again when you get there.', { vars });
    }
  }

  function reading(v) {
    const n = Number(v);
    if (v === '' || v == null || !Number.isFinite(n) || n < -40 || n > 40) throw bad('bad_reading', 'Enter the temperature shown on the cooling unit, in °C.');
    return Math.round(n * 10) / 10;
  }

  /** Saves a checked photo and runs the trip update in one transaction; the photo is removed if the update fails. */
  function stepWithPhoto(img, user, kind, update) {
    let photo = null;
    try {
      db.tx(() => {
        photo = files.store(img, { ownerId: user.id, kind });
        update(photo);
      });
    } catch (err) {
      if (photo) files.discard([photo]);
      throw err;
    }
  }

  function arrived(user, id) {
    const { t, repeat } = ownLiveTrip(user, id, 'arrived');
    if (repeat) return view(t, 'driver');
    nearEnough(user, t.pickup_lat, t.pickup_lng, 'pickup');
    db.run("UPDATE trips SET status = 'at_pickup', arrived_at = ? WHERE id = ? AND status = 'accepted'", Date.now(), id);
    const after = getTrip(id);
    tripChanged(after);
    return view(after, 'driver');
  }

  function loaded(user, id, input) {
    const { t, repeat } = ownLiveTrip(user, id, 'loaded');
    if (repeat) return view(t, 'driver');
    nearEnough(user, t.pickup_lat, t.pickup_lng, 'pickup');
    const temp = reading(input?.temperature);
    const img = files.check(input?.photo);
    const now = Date.now();
    stepWithPhoto(img, user, 'trip:pickup', (photo) => {
      const r = db.run("UPDATE trips SET status = 'on_road', loaded_at = ?, pickup_photo = ?, pickup_temp = ? WHERE id = ? AND status = 'at_pickup'", now, photo, temp, id);
      if (!r.changes) throw bad('wrong_step', 'This trip has moved on. Pull down to refresh.');
      db.run("INSERT INTO temp_readings (trip_id, at, value, source) VALUES (?, ?, ?, 'driver')", id, now, temp);
    });
    checkTemp(getTrip(id), temp);
    const after = getTrip(id);
    tripChanged(after);
    return view(after, 'driver');
  }

  function delivered(user, id, input) {
    const { t, repeat } = ownLiveTrip(user, id, 'delivered');
    if (repeat) return view(t, 'driver');
    nearEnough(user, t.dropoff_lat, t.dropoff_lng, 'drop-off');
    const temp = reading(input?.temperature);
    if (t.payment_method === 'cash' && input?.cashCollected !== true) throw bad('cash_needed', 'Collect {amount} in cash before you finish.', { vars: { amount: () => formatEGP(t.price_total) } });
    const img = files.check(input?.photo);
    const now = Date.now();
    stepWithPhoto(img, user, 'trip:delivery', (photo) => {
      const r = db.run(
        "UPDATE trips SET status = 'delivered', delivered_at = ?, delivery_photo = ?, delivery_temp = ?, cash_collected = ? WHERE id = ? AND status = 'on_road'",
        now,
        photo,
        temp,
        t.payment_method === 'cash' ? 1 : 0,
        id,
      );
      if (!r.changes) throw bad('wrong_step', 'This trip has moved on. Pull down to refresh.');
      db.run("INSERT INTO temp_readings (trip_id, at, value, source) VALUES (?, ?, ?, 'driver')", id, now, temp);
    });
    const after = getTrip(id);
    tripChanged(after);
    text(getUser(after.shipper_id), 'Frostride: delivered to {place} at {time}. Receipt: {link}', { place: after.dropoff_label, time: () => formatTime(now), link: `${config.publicUrl}/shipper/#/trips/${after.id}` });
    return view(after, 'driver');
  }

  /** The driver cannot do the trip after all. It goes back to other drivers. */
  function abandon(user, id) {
    const t = getTrip(id);
    if (!t || t.driver_id !== user.id) throw notFound();
    if (!['accepted', 'at_pickup'].includes(t.status)) throw bad('too_late', 'The cargo is on board. Call Frostride if you cannot finish.');
    const now = Date.now();
    db.run(
      "UPDATE trips SET status = 'searching', driver_id = NULL, accepted_at = NULL, arrived_at = NULL, approach_json = NULL, last_alert_at = NULL, search_started_at = ? WHERE id = ? AND driver_id = ? AND status IN ('accepted', 'at_pickup')",
      now,
      id,
      user.id,
    );
    db.run("UPDATE trip_offers SET response = 'abandoned' WHERE trip_id = ? AND driver_id = ?", id, user.id);
    // Offers closed only because this driver accepted first: those drivers may see the load again.
    db.run("DELETE FROM trip_offers WHERE trip_id = ? AND response = 'closed'", id);
    audit(user.id, 'trip.abandon', id);
    const after = getTrip(id);
    tripChanged(after);
    text(getUser(after.shipper_id), 'Frostride: the driver for {ref} had to drop the trip. We are finding you another truck now.', { ref: after.ref });
    dispatchSoon();
    return { ok: true };
  }

  function weekSummary(driverId, from, to) {
    const trips = db
      .all("SELECT * FROM trips WHERE driver_id = ? AND status = 'delivered' AND delivered_at >= ? AND delivered_at < ? ORDER BY delivered_at DESC", driverId, from, to)
      .map((t) => view(t, 'driver', { list: true }));
    const pay = trips.reduce((s, t) => s + t.pay, 0);
    const cash = trips.filter((t) => t.cashCollected).reduce((s, t) => s + t.price.total, 0);
    const payout = db.one('SELECT amount, paid_at FROM payouts WHERE driver_id = ? AND week_start = ?', driverId, from);
    return { weekStart: from, total: pay, cashCollected: cash, owed: pay - cash, paidAt: payout?.paid_at ?? null, paidAmount: payout?.amount ?? null, trips };
  }

  function earnings(user) {
    const from = weekStart(Date.now());
    return weekSummary(user.id, from, nextWeek(from));
  }

  // -------------------------------------------------------------- sensors

  const sha = (s) => createHash('sha256').update(s).digest('hex');

  function newSensorKey(admin, driverId) {
    if (!db.one('SELECT 1 FROM drivers WHERE user_id = ?', driverId)) throw notFound();
    const key = `frs_${randomBytes(24).toString('base64url')}`;
    db.run('UPDATE drivers SET sensor_key_hash = ? WHERE user_id = ?', sha(key), driverId);
    audit(admin.id, 'driver.sensor_key', driverId);
    return { key };
  }

  function telemetry(authHeader, input) {
    const key = /^Bearer\s+(frs_[A-Za-z0-9_-]{20,})$/.exec(String(authHeader ?? ''))?.[1];
    if (!key) throw new HttpError(401, 'no_key', 'Missing sensor key.');
    const d = db.one('SELECT user_id FROM drivers WHERE sensor_key_hash = ?', sha(key));
    if (!d) throw new HttpError(401, 'bad_key', 'Unknown sensor key.');
    const value = Number(input?.temperature);
    if (!Number.isFinite(value) || value < -60 || value > 60) throw bad('bad_reading', 'temperature must be a number in °C.');
    const now = Date.now();
    const at = Number.isFinite(Number(input?.at)) ? Math.min(now, Math.max(now - HOUR, Number(input.at))) : now;
    const t = db.one(`SELECT * FROM trips WHERE driver_id = ? AND status IN (${LIVE_IN})`, d.user_id);
    if (!t) return { stored: false, reason: 'no active trip' };
    // Readings only move forward in time, so nobody can back-fill good values over a warm spell.
    const last = db.one("SELECT MAX(at) AS at FROM temp_readings WHERE trip_id = ? AND source = 'sensor'", t.id).at;
    if (at < (t.accepted_at ?? 0) || (last != null && at <= last)) return { stored: false, reason: 'older than the last reading' };
    db.run("INSERT INTO temp_readings (trip_id, at, value, source) VALUES (?, ?, ?, 'sensor')", t.id, at, Math.round(value * 10) / 10);
    // Alerts start once the cargo is on board: an empty truck still cooling down on
    // its way to pickup is not a problem, and an alert then would mute the next one.
    if (t.status === 'on_road') checkTemp(t, value);
    tripMoved(t);
    return { stored: true, trip: t.ref };
  }

  function checkTemp(t, value) {
    const T = TEMPS[t.temp];
    if (value >= T.min && value <= T.max) return;
    const now = Date.now();
    if (t.last_alert_at && now - t.last_alert_at < 30 * MIN) return;
    db.run('UPDATE trips SET last_alert_at = ? WHERE id = ?', now, t.id);
    text(getUser(t.shipper_id), 'Frostride temperature alert on {ref}: {value}. Allowed {range}.', { ref: t.ref, value: () => formatTemp(value), range: () => formatRange(T.min, T.max) });
    tripChanged(t);
  }

  // -------------------------------------------------------------- admin

  function adminTrips() {
    return db.all('SELECT * FROM trips ORDER BY created_at DESC LIMIT 1000').map((t) => view(t, 'admin', { list: true }));
  }

  function adminTrip(id) {
    const t = getTrip(id);
    if (!t) throw notFound();
    return { ...view(t, 'admin'), track: db.all('SELECT at, lat, lng FROM trip_track WHERE trip_id = ? ORDER BY at', id).map((r) => [r.lat, r.lng]) };
  }

  function adminDrivers() {
    const now = Date.now();
    return db
      .all(
        `SELECT u.id, u.name, u.phone, u.created_at, d.*,
           (SELECT COUNT(*) FROM trips t WHERE t.driver_id = u.id AND t.status = 'delivered') AS trip_count,
           (SELECT COUNT(*) FROM trips t WHERE t.driver_id = u.id AND t.status IN (${LIVE_IN})) AS busy
         FROM users u JOIN drivers d ON d.user_id = u.id WHERE u.role = 'driver' ORDER BY (d.status = 'pending') DESC, u.created_at DESC`,
      )
      .map((d) => ({
        id: d.id,
        name: d.name,
        phone: d.phone,
        plate: d.plate,
        capacity: d.capacity,
        status: d.status,
        joinedAt: d.created_at,
        tripCount: d.trip_count,
        busy: Boolean(d.busy),
        online: Boolean(d.online) && d.last_seen > now - 2 * MIN,
        position: d.last_lat != null && d.last_seen > now - POSITION_FRESH ? { lat: d.last_lat, lng: d.last_lng, bearing: d.last_heading ?? 0 } : null,
      }));
  }

  function adminDriver(id) {
    const user = getUser(id);
    if (!user || user.role !== 'driver') throw notFound();
    const p = driverProfile(user);
    const list = adminDrivers().find((d) => d.id === id);
    // Step back a week at a time: a week is not 7 × 24 hours when the clocks change.
    const starts = [weekStart(Date.now())];
    while (starts.length < 4) starts.push(previousWeek(starts.at(-1)));
    const weeks = starts.map((from, i) => {
      const w = weekSummary(id, from, nextWeek(from));
      return { weekStart: from, total: w.total, cashCollected: w.cashCollected, owed: w.owed, tripCount: w.trips.length, paidAt: w.paidAt, current: i === 0 };
    });
    const d = db.one('SELECT review_note, reviewed_at FROM drivers WHERE user_id = ?', id);
    return { ...p, ...list, joinedAt: user.created_at, reviewNote: d.review_note, reviewedAt: d.reviewed_at, weeks };
  }

  function review(admin, driverId, decision, note, auth) {
    const rules = {
      approve: { from: ['pending', 'rejected'], to: 'approved' },
      reject: { from: ['pending'], to: 'rejected' },
      suspend: { from: ['approved'], to: 'suspended' },
      reinstate: { from: ['suspended'], to: 'approved' },
    };
    const rule = Object.hasOwn(rules, decision) ? rules[decision] : null;
    if (!rule) throw bad('bad_decision', 'Unknown decision.');
    const d = db.one('SELECT status FROM drivers WHERE user_id = ?', driverId);
    if (!d) throw notFound();
    if (!rule.from.includes(d.status)) throw bad('wrong_state', 'This driver has changed. Look again.');
    if (decision === 'suspend' && db.one(`SELECT 1 FROM trips WHERE driver_id = ? AND status IN (${LIVE_IN})`, driverId)) {
      throw bad('on_trip', 'This driver is on a trip. Suspend them after it ends.');
    }
    const cleanNote = str(note, 300, 'note', false) || null;
    db.run('UPDATE drivers SET status = ?, review_note = ?, reviewed_at = ?, reviewed_by = ?, online = CASE WHEN ? THEN 0 ELSE online END WHERE user_id = ?', rule.to, cleanNote, Date.now(), admin.id, rule.to !== 'approved' ? 1 : 0, driverId);
    if (rule.to !== 'approved') db.run("UPDATE trip_offers SET response = 'closed' WHERE driver_id = ? AND response IS NULL", driverId);
    audit(admin.id, `driver.${decision}`, driverId, cleanNote ? { note: cleanNote } : null);
    hub.toUsers([driverId], { type: 'me' });
    hub.toRole('admin', { type: 'drivers' });
    const driver = getUser(driverId);
    if (decision === 'approve') text(driver, 'Frostride: your documents are approved. Open the driver app and go online to get loads.');
    if (decision === 'reject') {
      if (cleanNote) text(driver, 'Frostride: your documents were not approved. {note} Call us to fix it.', { note: cleanNote });
      else text(driver, 'Frostride: your documents were not approved. Call us to fix it.');
    }
    return adminDriver(driverId);
  }

  function markPaid(admin, driverId, from) {
    const start = Number(from);
    if (!Number.isFinite(start) || weekStart(start) !== start) throw bad('bad_week', 'Unknown week.');
    if (start >= weekStart(Date.now())) throw bad('week_open', 'This week is not over yet.');
    if (!db.one('SELECT 1 FROM drivers WHERE user_id = ?', driverId)) throw notFound();
    const w = weekSummary(driverId, start, nextWeek(start));
    const r = db.run('INSERT INTO payouts (driver_id, week_start, amount, paid_at, paid_by) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', driverId, start, w.owed, Date.now(), admin.id);
    if (!r.changes) throw new HttpError(409, 'already_paid', 'This week is already settled.');
    audit(admin.id, 'driver.payout', driverId, { weekStart: start, amount: w.owed });
    hub.toUsers([driverId], { type: 'me' });
    return adminDriver(driverId);
  }

  function adminShippers() {
    return db
      .all(
        `SELECT u.id, u.name, u.phone, u.created_at, u.disabled, s.invoice_enabled, s.address_label,
           (SELECT COUNT(*) FROM trips t WHERE t.shipper_id = u.id AND t.status = 'delivered') AS trip_count,
           (SELECT COUNT(*) FROM trips t WHERE t.shipper_id = u.id AND t.status = 'cancelled' AND t.cancelled_by = 'shipper' AND t.accepted_at IS NOT NULL) AS late_cancels,
           (SELECT COALESCE(SUM(price_total), 0) FROM trips t WHERE t.shipper_id = u.id AND t.status = 'delivered') AS spent,
           (SELECT COALESCE(SUM(price_total), 0) FROM trips t WHERE t.shipper_id = u.id AND t.status = 'delivered' AND t.payment_method = 'invoice' AND t.invoice_paid_at IS NULL) AS unpaid,
           (SELECT MAX(created_at) FROM trips t WHERE t.shipper_id = u.id) AS last_trip_at
         FROM users u JOIN shippers s ON s.user_id = u.id ORDER BY last_trip_at DESC NULLS LAST, u.created_at DESC`,
      )
      .map((s) => ({
        id: s.id,
        name: s.name,
        phone: s.phone,
        area: s.address_label,
        joinedAt: s.created_at,
        invoiceEnabled: Boolean(s.invoice_enabled),
        blocked: Boolean(s.disabled),
        lateCancels: s.late_cancels,
        tripCount: s.trip_count,
        spent: s.spent,
        unpaid: s.unpaid,
        lastTripAt: s.last_trip_at,
      }));
  }

  function setInvoice(admin, shipperId, enabled) {
    const r = db.run('UPDATE shippers SET invoice_enabled = ? WHERE user_id = ?', enabled ? 1 : 0, shipperId);
    if (!r.changes) throw notFound();
    audit(admin.id, enabled ? 'shipper.invoice_on' : 'shipper.invoice_off', shipperId);
    hub.toUsers([shipperId], { type: 'me' });
    return adminShippers().find((s) => s.id === shipperId);
  }

  /** Blocks a shipper: no sign-in, no new bookings, waiting loads cancelled. Trips with a truck already assigned go on. */
  function setShipperBlocked(admin, shipperId, blocked) {
    const r = db.run("UPDATE users SET disabled = ? WHERE id = ? AND role = 'shipper'", blocked ? 1 : 0, shipperId);
    if (!r.changes) throw notFound();
    if (blocked) {
      const now = Date.now();
      for (const t of db.all("SELECT * FROM trips WHERE shipper_id = ? AND status IN ('scheduled', 'searching')", shipperId)) {
        db.run("UPDATE trips SET status = 'cancelled', cancelled_at = ?, cancelled_by = 'admin' WHERE id = ? AND status = ?", now, t.id, t.status);
        db.run("UPDATE trip_offers SET response = 'closed' WHERE trip_id = ? AND response IS NULL", t.id);
        tripChanged(t);
      }
    }
    audit(admin.id, blocked ? 'shipper.block' : 'shipper.unblock', shipperId);
    hub.toRole('admin', { type: 'shippers' });
    return adminShippers().find((s) => s.id === shipperId);
  }

  /**
   * Marks a company's unpaid invoice trips as paid. `amount` is the total the
   * team was shown: if another invoice trip was delivered since, the total no
   * longer matches and nothing is marked, so no one confirms a sum they never saw.
   */
  function invoicesPaid(admin, shipperId, amount) {
    if (!db.one('SELECT 1 FROM shippers WHERE user_id = ?', shipperId)) throw notFound();
    const shown = Number(amount);
    if (amount === undefined || amount === null || !Number.isFinite(shown)) throw bad('bad_amount', 'Send the amount that was shown.');
    const unpaid = "shipper_id = ? AND status = 'delivered' AND payment_method = 'invoice' AND invoice_paid_at IS NULL";
    const result = db.tx(() => {
      const now = db.one(`SELECT COALESCE(SUM(price_total), 0) AS total FROM trips WHERE ${unpaid}`, shipperId).total;
      if (now !== shown) throw new HttpError(409, 'amount_changed', 'The unpaid amount is now {amount}. Check it and confirm again.', { vars: { amount: () => formatEGP(now) } });
      return db.run(`UPDATE trips SET invoice_paid_at = ? WHERE ${unpaid}`, Date.now(), shipperId);
    });
    audit(admin.id, 'shipper.invoices_paid', shipperId, { trips: result.changes, amount: shown });
    return adminShippers().find((s) => s.id === shipperId);
  }

  // -------------------------------------------------------------- public

  function publicTrack(token) {
    if (!/^[A-Za-z0-9_-]{16,40}$/.test(String(token))) throw notFound();
    const t = db.one('SELECT * FROM trips WHERE share_token = ?', token);
    if (!t) throw notFound();
    const closedAt = t.delivered_at ?? t.cancelled_at ?? t.expired_at;
    if (closedAt && Date.now() - closedAt > 24 * HOUR) throw new HttpError(410, 'link_expired', 'This tracking link has expired.');
    return view(t, 'public');
  }

  return {
    pricing,
    updatePricing,
    shipperProfile,
    createShipper,
    setShipperAddress,
    suggestions,
    quote: async (input, who) => {
      const q = await quote(input, who);
      return { distanceKm: q.distanceKm, minutes: q.minutes, price: q.price, route: { points: q.route.points } };
    },
    book,
    shipperTrips,
    trip: (user, role, id) => (role === 'driver' ? driverTrip(user, id) : view(tripFor(user, role, id), role)),
    cancel,
    driverProfile,
    createDriver,
    setOnline,
    reportLocation,
    currentOffer,
    accept,
    decline,
    activeTrip,
    checkUpload,
    arrived,
    loaded,
    delivered,
    abandon,
    earnings,
    newSensorKey,
    telemetry,
    adminTrips,
    adminTrip,
    adminDrivers,
    adminDriver,
    review,
    markPaid,
    adminShippers,
    setInvoice,
    invoicesPaid,
    setShipperBlocked,
    publicTrack,
    dispatch,
    cleanUp,
    stop: () => {
      clearInterval(loop);
      clearInterval(cleaner);
      clearTimeout(firstClean);
    },
  };
}
