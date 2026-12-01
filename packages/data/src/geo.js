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
