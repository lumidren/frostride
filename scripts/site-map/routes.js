// Road routes between known places, built by joining highway links.

import { PLACES, placeById } from '../../packages/data/src/places.js';
import { ROADS } from './roads.generated.js';
import { cumulative, haversineKm, slicePath } from '../../packages/data/src/geo.js';

const AVERAGE_KMH = 55;
const HANDLING_MIN = 20;

const graph = new Map(PLACES.map((p) => [p.id, []]));
for (const [key, road] of Object.entries(ROADS)) {
  const [a, b] = key.split('|');
  graph.get(a)?.push({ to: b, km: road.km, points: road.points });
  graph.get(b)?.push({ to: a, km: road.km, points: [...road.points].reverse() });
}

const cache = new Map();

/**
 * Shortest road route between two places.
 * @returns {{ points: number[][], cum: number[], km: number, minutes: number } | null}
 */
export function routeBetween(fromId, toId) {
  if (!fromId || !toId || fromId === toId) return null;
  const key = `${fromId}>${toId}`;
  if (cache.has(key)) return cache.get(key);

  const dist = new Map([[fromId, 0]]);
  const prev = new Map();
  const open = new Set(graph.keys());
  while (open.size) {
    let current = null;
    for (const id of open) {
      if (dist.has(id) && (current === null || dist.get(id) < dist.get(current))) current = id;
    }
    if (current === null || current === toId) break;
    open.delete(current);
    for (const edge of graph.get(current)) {
      const d = dist.get(current) + edge.km;
      if (!dist.has(edge.to) || d < dist.get(edge.to)) {
        dist.set(edge.to, d);
        prev.set(edge.to, { from: current, edge });
      }
    }
  }
  if (!prev.has(toId)) return null;

  const legs = [];
  for (let at = toId; at !== fromId; at = prev.get(at).from) legs.unshift(prev.get(at).edge);
  const points = [];
  for (const leg of legs) points.push(...(points.length ? leg.points.slice(1) : leg.points));
  const km = Math.round(legs.reduce((s, l) => s + l.km, 0));
  const route = { points, cum: cumulative(points), km, minutes: estimateMinutes(km) };
  cache.set(key, route);
  return route;
}

export function estimateMinutes(km) {
  return Math.round((km / AVERAGE_KMH) * 60 + HANDLING_MIN);
}

export function driveMinutes(km) {
  return Math.round((km / AVERAGE_KMH) * 60);
}

/**
 * A short stretch of road that ends at the pickup, used for the truck's
 * drive to the pickup. `pick` chooses which road it comes in on.
 */
export function approachPath(placeId, km, pick = 0) {
  const edges = graph.get(placeId) ?? [];
  const place = placeById(placeId);
  if (!edges.length) return { points: [[place.lat, place.lng]], cum: [0], km: 0 };
  const edge = edges[Math.abs(pick) % edges.length];
  const out = slicePath(edge.points, cumulative(edge.points), km).reverse();
  return { points: out, cum: cumulative(out), km };
}

// Places closest to a point, for suggestions.
export function nearestPlaces(lat, lng, n = 3) {
  return [...PLACES]
    .map((p) => ({ place: p, km: haversineKm([lat, lng], [p.lat, p.lng]) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, n);
}
