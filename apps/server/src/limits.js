// In-memory rate limits. Fine for a single server process.
// Keys are bounded in length, each key is pruned by its own window, and the
// table has a hard size cap, so hostile input cannot grow memory without limit.

import { createHash } from 'node:crypto';
import { HttpError } from './http.js';

const MAX_KEYS = 200_000;

const shortKey = (key) => (key.length <= 120 ? key : `h:${createHash('sha256').update(key).digest('base64url')}`);

export function createLimiter() {
  const hits = new Map(); // key -> { window, times: number[] }

  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) {
      const fresh = entry.times.filter((t) => now - t < entry.window);
      if (fresh.length) entry.times = fresh;
      else hits.delete(key);
    }
  }, 60_000);
  timer.unref();

  return {
    /** Throws 429 when `key` was used `max` times within `windowMs`, else counts this use. */
    check(rawKey, max, windowMs, message = 'Too many tries. Wait a little and try again.') {
      const key = shortKey(String(rawKey));
      const now = Date.now();
      const entry = hits.get(key) ?? { window: windowMs, times: [] };
      entry.window = Math.max(entry.window, windowMs);
      entry.times = entry.times.filter((t) => now - t < windowMs);
      if (entry.times.length >= max) {
        const retry = Math.ceil((windowMs - (now - entry.times[0])) / 1000);
        throw new HttpError(429, 'rate_limited', message, { retryAfter: retry });
      }
      entry.times.push(now);
      if (!hits.has(key) && hits.size >= MAX_KEYS) hits.delete(hits.keys().next().value);
      hits.set(key, entry);
    },
    reset(rawKey) {
      hits.delete(shortKey(String(rawKey)));
    },
    size: () => hits.size,
  };
}
