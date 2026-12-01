// Every setting comes from the environment. See .env.example for the list.

import { fileURLToPath } from 'node:url';
import path from 'node:path';

const repoRoot = fileURLToPath(new URL('../../../', import.meta.url));

function bool(v, fallback = false) {
  if (v == null || v === '') return fallback;
  return ['1', 'true', 'on', 'yes'].includes(String(v).toLowerCase());
}

function num(v, fallback) {
  const n = Number(v);
  return v == null || v === '' || !Number.isFinite(n) ? fallback : n;
}

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const publicUrl = (env.PUBLIC_URL || (production ? '' : 'http://localhost:5301')).replace(/\/+$/, '');
  const config = {
    production,
    port: num(env.PORT, 8787),
    host: env.HOST || (production ? '0.0.0.0' : '127.0.0.1'),
    publicUrl,
    dataDir: path.resolve(env.DATA_DIR || path.join(repoRoot, 'data')),
    secret: env.APP_SECRET || '',
    trustProxy: bool(env.TRUST_PROXY, production),
    secureCookies: bool(env.SECURE_COOKIES, publicUrl.startsWith('https://')),
    serveStatic: bool(env.SERVE_STATIC, production),
    appsDir: path.resolve(env.APPS_DIR || path.join(repoRoot, 'apps')),
    sms: {
      provider: env.SMS_PROVIDER || (production ? '' : 'console'),
      twilioSid: env.TWILIO_ACCOUNT_SID || '',
      twilioToken: env.TWILIO_AUTH_TOKEN || '',
      twilioFrom: env.TWILIO_FROM || '',
      twilioService: env.TWILIO_MESSAGING_SERVICE_SID || '',
      notify: bool(env.SMS_NOTIFICATIONS, true),
    },
    geo: {
      geocoderUrl: (env.GEOCODER_URL || 'https://nominatim.openstreetmap.org').replace(/\/+$/, ''),
      geocoderEmail: env.GEOCODER_EMAIL || '',
      routerUrl: (env.ROUTER_URL || 'https://router.project-osrm.org').replace(/\/+$/, ''),
      countries: env.GEOCODER_COUNTRIES || 'eg',
    },
    dispatch: {
      radiusKm: num(env.DISPATCH_RADIUS_KM, 80),
      offerSeconds: num(env.OFFER_SECONDS, 20),
      batch: num(env.OFFER_BATCH, 5),
      timeoutMin: num(env.REQUEST_TIMEOUT_MIN, 10),
      scheduleLeadMin: num(env.SCHEDULE_LEAD_MIN, 90),
      geofenceKm: num(env.GEOFENCE_KM, 3),
    },
    imgHosts: env.CSP_IMG_HOSTS || 'https://tile.openstreetmap.org https://*.tile.openstreetmap.org',
  };

  if (!config.secret) {
    if (production) throw new Error('APP_SECRET is required in production (at least 32 random characters).');
    config.secret = 'development-only-secret-change-me-0123456789';
  }
  if (config.secret.length < 32) throw new Error('APP_SECRET must be at least 32 characters.');
  if (production && !config.publicUrl) throw new Error('PUBLIC_URL is required in production, for example https://frostride.com');
  if (production && config.sms.provider !== 'twilio') {
    throw new Error('Set SMS_PROVIDER=twilio with TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM or TWILIO_MESSAGING_SERVICE_SID. Sign-in codes cannot be sent otherwise.');
  }
  if (config.sms.provider === 'twilio' && (!config.sms.twilioSid || !config.sms.twilioToken || !(config.sms.twilioFrom || config.sms.twilioService))) {
    throw new Error('Twilio needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM or TWILIO_MESSAGING_SERVICE_SID.');
  }
  if (production && !config.geo.geocoderEmail && config.geo.geocoderUrl.includes('openstreetmap.org')) {
    throw new Error('GEOCODER_EMAIL is required when using the public OpenStreetMap geocoder (their usage policy asks for a contact address).');
  }
  return config;
}
