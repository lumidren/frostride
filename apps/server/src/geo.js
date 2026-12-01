// Address search (Nominatim API) and road routes (OSRM API). Both URLs are
// settings, so the team can move to their own servers or a paid provider.
// Results are cached in the database; geocoder calls are spaced one second
// apart, as the public OpenStreetMap service requires.

import { HttpError, bad } from './http.js';
import { cumulative, simplifyPath } from '@frostride/data/geo';

const DAY = 86_400_000;

export function createGeo({ db, config, log = console }) {
  const { geocoderUrl, geocoderEmail, routerUrl, countries } = config.geo;
  const userAgent = `Frostride/1.0${geocoderEmail ? ` (${geocoderEmail})` : ''}`;
  let queue = Promise.resolve();
  let lastCall = 0;

  function cached(key, maxAge) {
    const row = db.one('SELECT value, created_at FROM geo_cache WHERE key = ?', key);
    return row && Date.now() - row.created_at < maxAge ? JSON.parse(row.value) : null;
  }

  function store(key, value) {
    db.run('INSERT OR REPLACE INTO geo_cache (key, value, created_at) VALUES (?, ?, ?)', key, JSON.stringify(value), Date.now());
  }

  // One geocoder request at a time, at least a second apart.
  function throttled(fn) {
    const run = queue.then(async () => {
      const wait = lastCall + 1100 - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastCall = Date.now();
      return fn();
    });
    queue = run.catch(() => {});
    return run;
  }

  async function getJson(url) {
    let res;
    try {
      res = await fetch(url, { headers: { 'User-Agent': userAgent, Accept: 'application/json', 'Accept-Language': 'en' }, signal: AbortSignal.timeout(12_000) });
    } catch (err) {
      log.warn?.(`geo request failed: ${url} ${err.message}`);
      throw new HttpError(503, 'geo_unavailable', 'Maps are not answering right now. Try again in a minute.');
    }
    if (!res.ok) {
      log.warn?.(`geo request ${res.status}: ${url}`);
      throw new HttpError(503, 'geo_unavailable', 'Maps are not answering right now. Try again in a minute.');
    }
    return res.json();
  }

  function toPlace(r) {
    const a = r.address ?? {};
    const name = r.name || a.road || a.suburb || a.neighbourhood || a.city || a.town || r.display_name?.split(',')[0] || 'Pinned spot';
    const area = [a.suburb || a.neighbourhood || a.quarter, a.city || a.town || a.village || a.county, a.state].filter((x) => x && x !== name);
    return {
      name: String(name).slice(0, 120),
      detail: [...new Set(area)].join(', ').slice(0, 200),
      lat: Math.round(Number(r.lat) * 1e6) / 1e6,
      lng: Math.round(Number(r.lon) * 1e6) / 1e6,
    };
  }

  async function search(query) {
    const q = String(query ?? '').trim().replace(/\s+/g, ' ');
    if (q.length < 3) return [];
    if (q.length > 120) throw bad('too_long', 'Shorten the search.');
    const key = `s|${q.toLowerCase()}`;
    const hit = cached(key, 7 * DAY);
    if (hit) return hit;
    const url = `${geocoderUrl}/search?${new URLSearchParams({ q, format: 'jsonv2', addressdetails: '1', limit: '6', countrycodes: countries })}`;
    const out = (await throttled(() => getJson(url))).map(toPlace);
    store(key, out);
    return out;
  }

  async function reverse(lat, lng) {
    checkPoint(lat, lng);
    const key = `r|${lat.toFixed(4)}|${lng.toFixed(4)}`;
    const hit = cached(key, 30 * DAY);
    if (hit) return { ...hit, lat, lng };
    const url = `${geocoderUrl}/reverse?${new URLSearchParams({ lat: String(lat), lon: String(lng), format: 'jsonv2', addressdetails: '1', zoom: '17' })}`;
    const r = await throttled(() => getJson(url));
    if (r.error) throw bad('no_address', 'No address here. Move the pin onto a road or building.');
    const place = toPlace(r);
    store(key, place);
    return { ...place, lat, lng };
  }

  /** Road route between two points: { points, km, minutes }. */
  async function route(from, to) {
    checkPoint(from.lat, from.lng);
    checkPoint(to.lat, to.lng);
    const key = `t|${from.lat.toFixed(4)},${from.lng.toFixed(4)}|${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
    const hit = cached(key, 7 * DAY);
    if (hit) return hit;
    const url = `${routerUrl}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const body = await getJson(url);
    const r = body.routes?.[0];
    if (body.code !== 'Ok' || !r) throw bad('no_route', 'There is no road route between these two places.');
    const raw = r.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
    const points = simplifyPath(raw, 0.00015).map(([lat, lng]) => [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5]);
    const out = { points, km: Math.round((r.distance / 1000) * 10) / 10, minutes: Math.round(r.duration / 60) };
    store(key, out);
    return out;
  }

  return { search, reverse, route, cumulative };
}

export function checkPoint(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw bad('bad_point', 'That location is not valid.');
  }
  // Frostride operates in Egypt.
  if (lat < 21.5 || lat > 32 || lng < 24.5 || lng > 37.5) throw bad('outside_area', 'Frostride works inside Egypt only.');
}
