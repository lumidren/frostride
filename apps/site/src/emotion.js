import createCache from '@emotion/cache';
import { createRtlCache } from '@frostride/ui';

// Same cache key on the server and in the browser, so pre-rendered styles match.
// The Arabic page mirrors every style (left becomes right) through the RTL plugin.
export function createEmotionCache(lang = 'en') {
  return lang === 'ar' ? createRtlCache('fr') : createCache({ key: 'fr' });
}
