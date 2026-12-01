// Vite settings shared by every app in the repo.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';

// One .env at the repo root for everything. Only VITE_* values reach the browser.
const envDir = fileURLToPath(new URL('.', import.meta.url));

// The release version, from the root package.json, for the apps to show.
const VERSION = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;

const SHARED = ['react', 'react-dom', '@mui/material', '@emotion/react', '@emotion/styled', 'leaflet', 'react-leaflet'];

/**
 * Writes sw.js at build time with the list of built files, so the installed
 * app opens without a connection. Map tiles always come from the network.
 */
function serviceWorker(extra = []) {
  return {
    name: 'frostride-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      // Fonts for other scripts load on demand; only the Latin ones are kept offline.
      const keep = (f) => !f.endsWith('.map') && (!f.endsWith('.woff2') || /-latin-(ext-)?wght/.test(f));
      const files = ['./', ...extra, ...Object.keys(bundle).filter(keep)];
      const version = createHash('sha256').update(files.join('|')).digest('hex').slice(0, 10);
      const source = `// Generated at build time.
const CACHE = 'frostride-${version}';
const ASSETS = ${JSON.stringify(files)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('frostride-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match('./index.html')));
    return;
  }
  event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

// In development the apps call the API through Vite, so cookies stay same-origin.
const API = process.env.FROSTRIDE_API || 'http://127.0.0.1:8787';
const proxy = { '/api': { target: API, changeOrigin: false } };

/**
 * @param {{ pwa?: boolean, pwaFiles?: string[] }} options
 */
export function appConfig({ pwa = false, pwaFiles = [] } = {}) {
  return {
    base: './',
    envDir,
    plugins: [react(), pwa && serviceWorker(pwaFiles)].filter(Boolean),
    define: { __FROSTRIDE_VERSION__: JSON.stringify(VERSION) },
    server: { proxy },
    preview: { proxy },
    resolve: { dedupe: SHARED },
    build: {
      target: 'es2022',
      chunkSizeWarningLimit: 1200,
      // Libraries in their own file: it keeps its name between releases while
      // they stay the same version, so phones reuse it instead of fetching it again.
      rolldownOptions: { output: { advancedChunks: { groups: [{ name: 'vendor', test: /[\\/]node_modules[\\/]/ }] } } },
    },
  };
}
