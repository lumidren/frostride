// In-memory rate limits. Fine for a single server process.

import { HttpError } from './http.js';

export function createLimiter() {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, list] of hits) {
      const fresh = list.filter((t) => now - t < 24 * 3_600_000);
      if (fresh.length) hits.set(key, fresh);
      else hits.delete(key);
    }
  }, 10 * 60_000);
  timer.unref();

  return {
    /** Throws 429 when `key` was used `max` times within `windowMs`. */
    check(key, max, windowMs, message = 'Too many tries. Wait a little and try again.') {
      const now = Date.now();
      const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (list.length >= max) {
        const retry = Math.ceil((windowMs - (now - list[0])) / 1000);
        throw new HttpError(429, 'rate_limited', message, { retryAfter: retry });
      }
      list.push(now);
      hits.set(key, list);
    },
    reset(key) {
      hits.delete(key);
    },
  };
}
