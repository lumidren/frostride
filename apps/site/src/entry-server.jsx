// Renders the site to HTML at build time (see prerender.mjs).

import { renderToString } from 'react-dom/server';
import { CacheProvider } from '@emotion/react';
import createEmotionServer from '@emotion/server/create-instance';
import { FrostrideProvider } from '@frostride/ui';
import { App } from './App.jsx';
import { createEmotionCache } from './emotion.js';

// For the search data and the share tags that prerender.mjs adds to the page.
export { QUESTIONS } from './content.js';
export { COMPANY, CONTACT } from './config.js';

export function render() {
  const cache = createEmotionCache();
  const { extractCriticalToChunks, constructStyleTagsFromChunks } = createEmotionServer(cache);
  const html = renderToString(
    <CacheProvider value={cache}>
      <FrostrideProvider>
        <App />
      </FrostrideProvider>
    </CacheProvider>,
  );
  const styles = constructStyleTagsFromChunks(extractCriticalToChunks(html));
  return { html, styles };
}
