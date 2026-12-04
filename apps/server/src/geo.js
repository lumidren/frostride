// Address search (Nominatim API) and road routes (OSRM API). Both URLs are
// settings, so the team can move to their own servers or a paid provider.
// Results are cached in the database; geocoder calls are spaced one second
// apart, as the public OpenStreetMap service requires.

import { t, withLang } from '@frostride/data/i18n';
import { HttpError, bad } from './http.js';
import { cumulative, simplifyPath } from '@frostride/data/geo';

const DAY = 86_400_000;

export function createGeo({ db, config, log = console }) {
  const { geocoderUrl, geocoderEmail, routerUrl, countries, geocoderGapMs = 1100, routerGapMs = 1000 } = config.geo;
  const userAgent = `Frostride/1.0${geocoderEmail ? ` (${geocoderEmail})` : ''}`;
  const MAX_WAITING = 200;
  const MAX_PER_USER = 2;

  function cached(key, maxAge) {
    const row = db.one('SELECT value, created_at FROM geo_cache WHERE key = ?', key);
    return row && Date.now() - row.created_at < maxAge ? JSON.parse(row.value) : null;
  }

  function store(key, value) {
    db.run('INSERT OR REPLACE INTO geo_cache (key, value, created_at) VALUES (?, ?, ?)', key, JSON.stringify(value), Date.now());
  }

  // One request at a time per service, spaced out as the public services ask.
  // Users take turns: each waiting user gets one request in before anyone gets a
  // second, and nobody may have more than two waiting. A few busy accounts then
  // make others wait a few seconds, but cannot shut them out.
  function busy() {
    return new HttpError(503, 'geo_busy', 'Maps are busy. Try again in a few seconds.');
  }
  function throttle(gapMs) {
    const queues = new Map();
    let waiting = 0;
    let lastCall = 0;
    let running = false;
    async function pump() {
      if (running) return;
      running = true;
      while (queues.size) {
        const [who, jobs] = queues.entries().next().value;
        queues.delete(who);
        const job = jobs.shift();
        if (jobs.length) queues.set(who, jobs);
        waiting--;
        const wait = lastCall + gapMs - Date.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        lastCall = Date.now();
        try {
          job.resolve(await job.fn());
        } catch (err) {
          job.reject(err);
        }
      }
      running = false;
    }
    return (fn, who = 'frostride') => {
      const jobs = queues.get(who) ?? [];
      if (waiting >= MAX_WAITING || jobs.length >= MAX_PER_USER) return Promise.reject(busy());
      return new Promise((resolve, reject) => {
        jobs.push({ fn, resolve, reject });
        if (!queues.has(who)) queues.set(who, jobs);
        waiting++;
        pump();
      });
    };
  }
  const geocoderSlot = throttle(geocoderGapMs);
  const routerSlot = throttle(routerGapMs);

  // Place names come back in the shipper's language: Arabic names where the map has them.
  async function getJson(url, lang = 'en') {
    // Only the host is logged: searched addresses are personal data.
    const host = new URL(url).host;
    let res;
    try {
      res = await fetch(url, { headers: { 'User-Agent': userAgent, Accept: 'application/json', 'Accept-Language': lang === 'ar' ? 'ar,en;q=0.5' : 'en' }, signal: AbortSignal.timeout(12_000) });
    } catch (err) {
      log.warn?.(`geo request to ${host} failed: ${err.message}`);
      throw new HttpError(503, 'geo_unavailable', 'Maps are not answering right now. Try again in a minute.');
    }
    if (!res.ok) {
      log.warn?.(`geo request to ${host} answered ${res.status}`);
      throw new HttpError(503, 'geo_unavailable', 'Maps are not answering right now. Try again in a minute.');
    }
    return res.json();
  }

  function toPlace(r, lang = 'en') {
    const a = r.address ?? {};
    const name = r.name || a.road || a.suburb || a.neighbourhood || a.city || a.town || r.display_name?.split(',')[0] || withLang(lang, () => t('Pinned spot'));
    const area = [a.suburb || a.neighbourhood || a.quarter, a.city || a.town || a.village || a.county, a.state].filter((x) => x && x !== name);
    return {
      name: String(name).slice(0, 120),
      detail: [...new Set(area)].join(', ').slice(0, 200),
      lat: Math.round(Number(r.lat) * 1e6) / 1e6,
      lng: Math.round(Number(r.lon) * 1e6) / 1e6,
    };
  }

  async function search(query, who, lang = 'en') {
    const q = String(query ?? '').trim().replace(/\s+/g, ' ');
    if (q.length < 3) return [];
    if (q.length > 120) throw bad('too_long', 'Shorten the search.');
    const key = `s|${lang}|${q.toLowerCase()}`;
    const hit = cached(key, 7 * DAY);
    if (hit) return hit;
    const url = `${geocoderUrl}/search?${new URLSearchParams({ q, format: 'jsonv2', addressdetails: '1', limit: '6', countrycodes: countries })}`;
    const out = (await geocoderSlot(() => getJson(url, lang), who)).map((r) => toPlace(r, lang));
    store(key, out);
    return out;
  }

  async function reverse(lat, lng, who, lang = 'en') {
    checkPoint(lat, lng);
    const key = `r|${lang}|${lat.toFixed(4)}|${lng.toFixed(4)}`;
    const hit = cached(key, 30 * DAY);
    if (hit) return { ...hit, lat, lng };
    const url = `${geocoderUrl}/reverse?${new URLSearchParams({ lat: String(lat), lon: String(lng), format: 'jsonv2', addressdetails: '1', zoom: '17' })}`;
    const r = await geocoderSlot(() => getJson(url, lang), who);
    if (r.error) throw bad('no_address', 'No address here. Move the pin onto a road or building.');
    const place = toPlace(r, lang);
    store(key, place);
    return { ...place, lat, lng };
  }

  /** Road route between two points: { points, km, minutes }. */
  async function route(from, to, who) {
    checkPoint(from.lat, from.lng);
    checkPoint(to.lat, to.lng);
    const key = `t|${from.lat.toFixed(4)},${from.lng.toFixed(4)}|${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
    const hit = cached(key, 7 * DAY);
    if (hit) return hit;
    const url = `${routerUrl}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const body = await routerSlot(() => getJson(url), who);
    const r = body.routes?.[0];
    if (body.code !== 'Ok' || !r) throw bad('no_route', 'There is no road route between these two places.');
    const raw = r.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
    const points = simplifyPath(raw, 0.00015).map(([lat, lng]) => [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5]);
    const out = { points, km: Math.round((r.distance / 1000) * 10) / 10, minutes: Math.round(r.duration / 60) };
    store(key, out);
    return out;
  }

  /** Drops cached results older than 30 days. */
  function prune() {
    db.run('DELETE FROM geo_cache WHERE created_at < ?', Date.now() - 30 * DAY);
  }

  return { search, reverse, route, cumulative, prune };
}

export function checkPoint(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw bad('bad_point', 'That location is not valid.');
  }
  // Frostride operates in Egypt.
  if (lat < 21.5 || lat > 32 || lng < 24.5 || lng > 37.5) throw bad('outside_area', 'Frostride works inside Egypt only.');
}
