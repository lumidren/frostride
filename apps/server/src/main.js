// Starts the Frostride server.

import { loadConfig } from './config.js';
import { VERSION, createApp } from './app.js';

const config = loadConfig();
const app = createApp({ config });

app.server.listen(config.port, config.host, () => {
  console.log(`Frostride ${VERSION} listening on http://${config.host}:${config.port} (${config.production ? 'production' : 'development'})`);
  console.log(`Data in ${config.dataDir}. SMS via ${config.sms.provider}.${config.serveStatic ? ' Serving the built apps.' : ''}`);
  // The public OSRM server allows "reasonable, non-commercial use" only.
  if (config.production && config.geo.routerUrl.includes('router.project-osrm.org')) {
    console.warn('ROUTER_URL is the public OSRM demo server, which is for non-commercial use only. Run your own OSRM with the Egypt map (docs/DEPLOYMENT.md, "Maps").');
  }
});

function shutdown(signal) {
  console.log(`${signal} received, closing.`);
  app.close();
  setTimeout(() => process.exit(0), 500).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
