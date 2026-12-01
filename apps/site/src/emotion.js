import createCache from '@emotion/cache';

// Same cache key on the server and in the browser, so pre-rendered styles match.
export function createEmotionCache() {
  return createCache({ key: 'fr' });
}
