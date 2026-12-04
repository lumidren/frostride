// Only used by the dev server: the built site ships no JavaScript (prerender.mjs).
// The Arabic page is /ar/ when built; in development open /?lang=ar.

import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { CacheProvider } from '@emotion/react';
import { FrostrideProvider } from '@frostride/ui';
import { setLang } from '@frostride/data/i18n';
import { App, SITE_FONT } from './App.jsx';
import { createEmotionCache } from './emotion.js';

const lang = /^\/ar(\/|$)/.test(location.pathname) || new URLSearchParams(location.search).get('lang') === 'ar' ? 'ar' : 'en';
setLang(lang);
if (lang === 'ar') {
  document.documentElement.lang = 'ar-EG';
  document.documentElement.dir = 'rtl';
}

const tree = (
  <StrictMode>
    <CacheProvider value={createEmotionCache(lang)}>
      <FrostrideProvider lang={lang} ownCache font={SITE_FONT}>
        <App />
      </FrostrideProvider>
    </CacheProvider>
  </StrictMode>
);

const root = document.getElementById('root');
// The production build ships the page already rendered; take it over in place.
if (root.hasChildNodes()) hydrateRoot(root, tree);
else createRoot(root).render(tree);
