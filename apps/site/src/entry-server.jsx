// Renders the site to HTML at build time (see prerender.mjs), once per language:
// English at / and Arabic, right to left, at /ar/.

import { renderToString } from 'react-dom/server';
import { CacheProvider } from '@emotion/react';
import createEmotionServer from '@emotion/server/create-instance';
import { FrostrideProvider } from '@frostride/ui';
import { t, withLang } from '@frostride/data/i18n';
import { App, SITE_FONT } from './App.jsx';
import { createEmotionCache } from './emotion.js';
import { PAGE, QUESTIONS } from './content.js';

// For the search data and the share tags that prerender.mjs adds to the page.
export { PAGE, QUESTIONS } from './content.js';
export { COMPANY, CONTACT } from './config.js';

/** The page in `lang` ('en' or 'ar'): its HTML, its critical CSS, and its texts for the head. */
export function render(lang = 'en') {
  return withLang(lang, () => {
    const cache = createEmotionCache(lang);
    const { extractCriticalToChunks, constructStyleTagsFromChunks } = createEmotionServer(cache);
    const html = renderToString(
      <CacheProvider value={cache}>
        <FrostrideProvider lang={lang} ownCache font={SITE_FONT}>
          <App />
        </FrostrideProvider>
      </CacheProvider>,
    );
    const styles = constructStyleTagsFromChunks(extractCriticalToChunks(html));
    return {
      html,
      styles,
      page: Object.fromEntries(Object.entries(PAGE).map(([k, v]) => [k, t(v)])),
      questions: QUESTIONS.map(([q, a]) => [t(q), t(a)]),
      egypt: t('Egypt'),
    };
  });
}
