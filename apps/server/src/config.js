// Every setting comes from the environment. See .env.example for the list.

import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

/** Number of proxies in front of the server. "on" means one. */
function hops(v, fallback) {
  if (v == null || v === '') return fallback;
  if (/^\d+$/.test(String(v))) return Math.min(5, Number(v));
  return bool(v) ? 1 : 0;
}

/** Development only: a random secret kept in the data folder, so no secret lives in the source. */
function devSecret(dataDir) {
  const file = path.join(dataDir, 'dev-secret.txt');
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  const secret = randomBytes(32).toString('base64url');
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(file, `${secret}\n`, { mode: 0o600 });
  return secret;
}

/** The data folder alone, for tools such as the backup that need nothing else. */
export function dataDirFrom(env = process.env) {
  return path.resolve(env.DATA_DIR || path.join(repoRoot, 'data'));
}

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const publicUrl = (env.PUBLIC_URL || (production ? '' : 'http://localhost:5301')).replace(/\/+$/, '');
  const config = {
    production,
    port: num(env.PORT, 8787),
    // Listen on this machine only unless told otherwise; the HTTPS proxy runs alongside.
    host: env.HOST || '127.0.0.1',
    publicUrl,
    dataDir: dataDirFrom(env),
    secret: env.APP_SECRET || '',
    trustProxy: hops(env.TRUST_PROXY, production ? 1 : 0),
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
      // Ceiling on sign-in texts for the whole platform, against SMS pumping.
      codesPerHour: num(env.SMS_CODES_PER_HOUR, 300),
      codesPerDay: num(env.SMS_CODES_PER_DAY, 2000),
    },
    geo: {
      geocoderUrl: (env.GEOCODER_URL || 'https://nominatim.openstreetmap.org').replace(/\/+$/, ''),
      geocoderEmail: env.GEOCODER_EMAIL || '',
      routerUrl: (env.ROUTER_URL || 'https://router.project-osrm.org').replace(/\/+$/, ''),
      countries: env.GEOCODER_COUNTRIES || 'eg',
      // The public OpenStreetMap services ask for about one request a second; your own
      // servers need no gap.
      geocoderGapMs: num(env.GEOCODER_GAP_MS, (env.GEOCODER_URL || 'openstreetmap.org').includes('openstreetmap.org') ? 1100 : 0),
      routerGapMs: num(env.ROUTER_GAP_MS, (env.ROUTER_URL || 'router.project-osrm.org').includes('router.project-osrm.org') ? 1000 : 0),
    },
    dispatch: {
      radiusKm: num(env.DISPATCH_RADIUS_KM, 80),
      offerSeconds: num(env.OFFER_SECONDS, 20),
      batch: num(env.OFFER_BATCH, 5),
      timeoutMin: num(env.REQUEST_TIMEOUT_MIN, 10),
      scheduleLeadMin: num(env.SCHEDULE_LEAD_MIN, 90),
      geofenceKm: num(env.GEOFENCE_KM, 3),
      maxOpenTrips: num(env.MAX_OPEN_TRIPS, 5),
    },
    // Two-step sign-in for the team: required in production unless switched off.
    adminMfa: env.ADMIN_MFA || (production ? 'required' : 'optional'),
    retention: {
      trackDays: num(env.KEEP_TRACKS_DAYS, 180),
      logDays: num(env.KEEP_LOGS_DAYS, 365),
    },
    imgHosts: env.CSP_IMG_HOSTS || 'https://tile.openstreetmap.org https://*.tile.openstreetmap.org',
  };

  if (!production && config.publicUrl.startsWith('https://')) {
    throw new Error('PUBLIC_URL is a live https address but NODE_ENV is not "production". Set NODE_ENV=production.');
  }
  if (!config.secret) {
    if (production) throw new Error('APP_SECRET is required in production (at least 32 random characters).');
    config.secret = devSecret(config.dataDir);
  }
  if (config.secret.length < 32) throw new Error('APP_SECRET must be at least 32 characters.');
  if (production && !config.publicUrl) throw new Error('PUBLIC_URL is required in production, for example https://frostride.com');
  // Without https the session cookies travel in the clear and HSTS is off.
  if (production && !config.publicUrl.startsWith('https://')) throw new Error('PUBLIC_URL must be an https address in production.');
  if (production && !config.secureCookies) throw new Error('SECURE_COOKIES cannot be switched off in production: session cookies need the Secure flag.');
  if (production && config.sms.provider !== 'twilio') {
    throw new Error('Set SMS_PROVIDER=twilio with TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM or TWILIO_MESSAGING_SERVICE_SID. Sign-in codes cannot be sent otherwise.');
  }
  if (config.sms.provider === 'twilio' && (!config.sms.twilioSid || !config.sms.twilioToken || !(config.sms.twilioFrom || config.sms.twilioService))) {
    throw new Error('Twilio needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM or TWILIO_MESSAGING_SERVICE_SID.');
  }
  if (production && !config.geo.geocoderEmail && config.geo.geocoderUrl.includes('openstreetmap.org')) {
    throw new Error('GEOCODER_EMAIL is required when using the public OpenStreetMap geocoder (their usage policy asks for a contact address).');
  }
  if (!['required', 'optional'].includes(config.adminMfa)) throw new Error('ADMIN_MFA must be "required" or "optional".');
  if (production && config.adminMfa !== 'required') throw new Error('ADMIN_MFA cannot be switched off in production: team accounts need an authenticator app.');
  return config;
}
