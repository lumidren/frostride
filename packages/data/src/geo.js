// Small geometry helpers. Points are [lat, lng] arrays, distances in km.

const R = 6371;
const rad = (d) => (d * Math.PI) / 180;

export function haversineKm(a, b) {
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearing(a, b) {
  const y = Math.sin(rad(b[1] - a[1])) * Math.cos(rad(b[0]));
  const x =
    Math.cos(rad(a[0])) * Math.sin(rad(b[0])) -
    Math.sin(rad(a[0])) * Math.cos(rad(b[0])) * Math.cos(rad(b[1] - a[1]));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

// Cumulative distance at every vertex.
export function cumulative(points) {
  const out = new Array(points.length);
  out[0] = 0;
  for (let i = 1; i < points.length; i++) out[i] = out[i - 1] + haversineKm(points[i - 1], points[i]);
  return out;
}

// Point and heading at `km` along a path. `cum` comes from cumulative().
export function pointAlong(points, cum, km) {
  const total = cum[cum.length - 1];
  if (points.length === 1 || km <= 0) {
    return { lat: points[0][0], lng: points[0][1], bearing: points.length > 1 ? bearing(points[0], points[1]) : 0 };
  }
  if (km >= total) {
    const n = points.length;
    return { lat: points[n - 1][0], lng: points[n - 1][1], bearing: bearing(points[n - 2], points[n - 1]) };
  }
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= km) lo = mid;
    else hi = mid;
  }
  const seg = cum[hi] - cum[lo] || 1;
  const t = (km - cum[lo]) / seg;
  const a = points[lo];
  const b = points[hi];
  return { lat: a[0] + (b[0] - a[0]) * t, lng: a[1] + (b[1] - a[1]) * t, bearing: bearing(a, b) };
}

// The part of a path from its start up to `km`.
export function slicePath(points, cum, km) {
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    if (cum[i] >= km) {
      const p = pointAlong(points, cum, km);
      out.push([p.lat, p.lng]);
      return out;
    }
    out.push(points[i]);
  }
  return out;
}

// The part of a path from `km` to its end.
export function restOfPath(points, cum, km) {
  const p = pointAlong(points, cum, km);
  const out = [[p.lat, p.lng]];
  for (let i = 0; i < points.length; i++) if (cum[i] > km) out.push(points[i]);
  return out;
}

/**
 * Where a point sits along a path: the distance along it (km) of the closest
 * spot on the path, and how far the point is from the path (km).
 */
export function locateOnPath(points, cum, p) {
  if (!points.length) return { km: 0, offKm: Infinity };
  const kx = Math.cos(rad(p[0]));
  let best = { km: 0, offKm: Infinity };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const ax = a[1] * kx;
    const ay = a[0];
    const dx = b[1] * kx - ax;
    const dy = b[0] - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((p[1] * kx - ax) * dx + (p[0] - ay) * dy) / len2)) : 0;
    const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const off = haversineKm(p, q);
    if (off < best.offKm) best = { km: cum[i - 1] + (cum[i] - cum[i - 1]) * t, offKm: off };
  }
  return best;
}

/** Drops points that sit within `tol` degrees of the line (Douglas-Peucker). */
export function simplifyPath(points, tol = 0.0002) {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  const dist = (p, a, b) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    if (!dx && !dy) return Math.hypot(p[0] - a[0], p[1] - a[1]);
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  };
  while (stack.length) {
    const [s, e] = stack.pop();
    let max = 0;
    let idx = -1;
    for (let i = s + 1; i < e; i++) {
      const d = dist(points[i], points[s], points[e]);
      if (d > max) {
        max = d;
        idx = i;
      }
    }
    if (max > tol && idx > 0) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  return points.filter((_, i) => keep[i]);
}
