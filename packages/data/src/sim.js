// The live part of the demo: where a truck is, what step the trip is at and
// what the cargo temperature reads. Everything is a pure function of the trip
// and the current time, so every open tab shows the same thing.

import { pointAlong, restOfPath, slicePath } from './geo.js';
import { approachPath, routeBetween } from './routes.js';
import { TEMPS } from './pricing.js';

// Demo time is compressed: a 200 km drive plays out in about a minute and a half.
export const SIM = {
  approachMs: 30_000,
  loadMs: 15_000,
  roadMsPerKm: 400,
  roadMinMs: 60_000,
  roadMaxMs: 240_000,
  approachKm: 6,
  cityKmh: 30,
  roadKmh: 55,
};

export const STEPS = [
  { key: 'accepted', label: 'Accepted' },
  { key: 'at_pickup', label: 'At pickup' },
  { key: 'on_road', label: 'On the road' },
  { key: 'delivered', label: 'Delivered' },
];

export const STATUS_LABELS = {
  searching: 'Finding a truck',
  scheduled: 'Scheduled',
  accepted: 'Accepted',
  at_pickup: 'At pickup',
  on_road: 'On the road',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function roadMs(km) {
  return clamp(km * SIM.roadMsPerKm, SIM.roadMinMs, SIM.roadMaxMs);
}

/** Planned step times for a trip driven by a simulated driver. */
export function simPlan(trip, acceptedAt) {
  const start = Math.max(acceptedAt, (trip.pickupAt ?? acceptedAt) - SIM.approachMs);
  const arriveAt = start + SIM.approachMs;
  const loadAt = arriveAt + SIM.loadMs;
  return { start, arriveAt, loadAt, deliverAt: loadAt + roadMs(trip.distanceKm) };
}

/** Step times that have happened by `now`. */
export function stepTimes(trip, now) {
  if (trip.plan) {
    const p = trip.plan;
    return {
      acceptedAt: trip.acceptedAt,
      arrivedAt: p.arriveAt <= now ? p.arriveAt : null,
      loadedAt: p.loadAt <= now ? p.loadAt : null,
      deliveredAt: p.deliverAt <= now ? p.deliverAt : null,
    };
  }
  return {
    acceptedAt: trip.acceptedAt ?? null,
    arrivedAt: trip.arrivedAt ?? null,
    loadedAt: trip.loadedAt ?? null,
    deliveredAt: trip.deliveredAt ?? null,
  };
}

export function statusOf(trip, now) {
  if (trip.cancelledAt) return 'cancelled';
  if (!trip.driverId) return 'searching';
  const t = stepTimes(trip, now);
  if (t.deliveredAt) return 'delivered';
  if (t.loadedAt) return 'on_road';
  if (t.arrivedAt) return 'at_pickup';
  if (trip.plan && now < trip.plan.start) return 'scheduled';
  return 'accepted';
}

export function isLive(status) {
  return status === 'accepted' || status === 'at_pickup' || status === 'on_road';
}

/** Cargo box temperature at a moment. Drifts gently around the target. */
export function tempAt(trip, ms) {
  const T = TEMPS[trip.temp];
  const seed = (hashString(trip.id) % 1000) / 37;
  const s = ms / 1000;
  let v = T.target + 1.1 * Math.sin(s / 41 + seed) + 0.45 * Math.sin(s / 9.7 + seed * 1.7);
  v = clamp(v, T.min + 0.4, T.max - 0.4);
  const ex = trip.excursion;
  if (ex && ms >= ex.at && ms <= ex.at + ex.minutes * 60_000) v = ex.peak;
  return Math.round(v * 10) / 10;
}

/** Lowest and highest reading while the cargo was on board. */
export function tempSummary(trip, now) {
  const t = stepTimes(trip, now);
  if (!t.loadedAt) return null;
  const end = t.deliveredAt ?? now;
  let min = Infinity;
  let max = -Infinity;
  const n = 48;
  for (let i = 0; i <= n; i++) {
    const v = tempAt(trip, t.loadedAt + ((end - t.loadedAt) * i) / n);
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  const T = TEMPS[trip.temp];
  if (trip.excursion) max = Math.max(max, trip.excursion.peak);
  const outMinutes = trip.excursion ? trip.excursion.minutes : 0;
  return { min, max, outMinutes, inRange: min >= T.min && max <= T.max };
}

function legProgress(start, duration, now, capped) {
  return clamp((now - start) / duration, 0, capped ? 0.985 : 1);
}

/**
 * Everything the screens need to show a trip at `now`: status, truck position,
 * remaining distance, ETA and temperature.
 */
export function liveState(trip, now) {
  const status = statusOf(trip, now);
  const t = stepTimes(trip, now);
  const route = routeBetween(trip.pickupId, trip.dropoffId);
  const approach = approachPath(trip.pickupId, trip.approachKm ?? SIM.approachKm, trip.approachPick ?? 0);
  const routeKm = route.cum[route.cum.length - 1];
  const approachKm = approach.cum[approach.cum.length - 1];
  const human = !trip.plan;

  let position = null;
  let leg = null;
  let legKm = 0;
  let remainingKm = 0;
  let etaMinutes = null;

  if (status === 'accepted') {
    const start = trip.plan ? trip.plan.start : t.acceptedAt;
    const f = legProgress(start, SIM.approachMs, now, human);
    legKm = approachKm * f;
    position = pointAlong(approach.points, approach.cum, legKm);
    leg = 'approach';
    remainingKm = approachKm - legKm;
    etaMinutes = Math.max(1, Math.round((remainingKm / SIM.cityKmh) * 60));
  } else if (status === 'scheduled') {
    position = pointAlong(approach.points, approach.cum, 0);
    leg = 'approach';
    remainingKm = approachKm;
  } else if (status === 'at_pickup') {
    position = pointAlong(route.points, route.cum, 0);
    leg = 'road';
    remainingKm = routeKm;
  } else if (status === 'on_road') {
    const f = legProgress(t.loadedAt, roadMs(trip.distanceKm), now, human);
    legKm = routeKm * f;
    position = pointAlong(route.points, route.cum, legKm);
    leg = 'road';
    remainingKm = routeKm - legKm;
    etaMinutes = Math.max(1, Math.round((remainingKm / SIM.roadKmh) * 60));
  } else if (status === 'delivered') {
    position = pointAlong(route.points, route.cum, routeKm);
    leg = 'road';
  }

  // Line pieces for the map: what is driven, what is left, and the drive to the pickup.
  const lines = { done: null, remaining: route.points, approach: null };
  if (status === 'accepted') lines.approach = restOfPath(approach.points, approach.cum, legKm);
  if (status === 'on_road') {
    lines.done = slicePath(route.points, route.cum, legKm);
    lines.remaining = restOfPath(route.points, route.cum, legKm);
  }

  const T = TEMPS[trip.temp];
  const temperature = isLive(status) ? tempAt(trip, now) : null;
  return {
    lines,
    status,
    times: t,
    route,
    approach,
    position,
    leg,
    legKm,
    remainingKm,
    etaMinutes,
    etaAt: etaMinutes != null ? now + etaMinutes * 60_000 : null,
    temperature,
    tempOk: temperature == null || (temperature >= T.min && temperature <= T.max),
  };
}
