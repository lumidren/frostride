import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { CacheProvider } from '@emotion/react';
import { FrostrideProvider } from '@frostride/ui';
import { App } from './App.jsx';
import { createEmotionCache } from './emotion.js';

const tree = (
  <StrictMode>
    <CacheProvider value={createEmotionCache()}>
      <FrostrideProvider>
        <App />
      </FrostrideProvider>
    </CacheProvider>
  </StrictMode>
);

const root = document.getElementById('root');
// The production build ships the page already rendered; take it over in place.
if (root.hasChildNodes()) hydrateRoot(root, tree);
else createRoot(root).render(tree);
