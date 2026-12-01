import { appConfig } from '../../vite.shared.js';

export default appConfig({
  pwa: true,
  pwaFiles: ['index.html', 'manifest.webmanifest', 'favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'],
});
