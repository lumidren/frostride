// Wires everything together: routes, auth checks, live events, static apps.

import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { t, withLang } from '@frostride/data/i18n';
import { HttpError, UPLOAD_BODY, clientIp, createRouter, ipKey, readJson, requestLang, securityHeaders, sendJson, serveStatic } from './http.js';
import './ar.js';
import { openDatabase } from './db.js';
import { createAuth } from './auth.js';
import { createSms } from './sms.js';
import { createLimiter } from './limits.js';
import { createHub } from './events.js';
import { createFiles } from './files.js';
import { createGeo } from './geo.js';
import { createService } from './service.js';

// The release version lives in one place: the root package.json (docs/RELEASING.md).
export const VERSION = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')).version;

export function createApp({ config, log = console, geo: geoOverride, sms: smsOverride }) {
  const db = openDatabase(config.dataDir);
  const limiter = createLimiter();
  const sms = smsOverride ?? createSms(config, log);
  const auth = createAuth({ db, config, sms, limiter, log });
  const hub = createHub({ alive: (session) => auth.sessionAlive(session) });
  const files = createFiles({ db, config, hmac: auth.hmac });
  const geo = geoOverride ?? createGeo({ db, config, log });
  const service = createService({ db, config, hub, files, geo, sms, log });
  const router = createRouter();

  const need = (ctx, role) => {
    const user = auth.sessionUser(ctx.req, role);
    if (!user) throw new HttpError(401, 'signed_out', 'Please sign in again.');
    return user;
  };

  function signOut(ctx, role) {
    const user = auth.sessionUser(ctx.req, role);
    const session = auth.tokenHash(ctx.req, role);
    auth.endSession(ctx.req, ctx.res, role);
    if (user) hub.drop(user.id, session);
    return { ok: true };
  }

  /** Signs a user out everywhere and closes their live streams. */
  function endEverywhere(userId) {
    auth.endAllSessions(userId);
    hub.drop(userId);
  }

  // ------------------------------------------------------------ public
  router.get('/api/health', () => ({ ok: true, version: VERSION }));
  router.get('/api/files/:id', (ctx) => {
    files.serve(ctx.res, ctx.params.id, ctx.query);
  });
  router.get('/api/public/track/:token', (ctx) => {
    ctx.limiter('track', 120, 60_000);
    return service.publicTrack(ctx.params.token);
  });
  router.post('/api/telemetry', (ctx) => {
    ctx.limiter('telemetry', 240, 60_000);
    return service.telemetry(ctx.req.headers.authorization, ctx.body);
  });

  // ------------------------------------------------------------ phone sign-in (shipper and driver)
  for (const role of ['shipper', 'driver']) {
    router.post(`/api/${role}/code`, (ctx) => auth.requestCode(role, ctx.body.phone, ctx.ip, ctx.lang));
    router.post(`/api/${role}/verify`, (ctx) => {
      ctx.limiter(`verify:${role}`, 30, 15 * 60_000);
      const res = auth.verifyCode(role, ctx.body.phone, ctx.body.code);
      if (res.user) {
        auth.startSession(ctx.res, res.user, role, ctx.req);
        return { me: role === 'shipper' ? service.shipperProfile(res.user) : service.driverProfile(res.user) };
      }
      return res;
    });
    router.post(`/api/${role}/signout`, (ctx) => signOut(ctx, role));
    router.get(`/api/${role}/events`, (ctx) => {
      hub.attach(ctx.req, ctx.res, need(ctx, role), role, auth.tokenHash(ctx.req, role));
    });
  }

  // ------------------------------------------------------------ shipper
  router.post('/api/shipper/signup', (ctx) => {
    ctx.limiter('signup', 10, 60 * 60_000);
    const phone = auth.phoneFromSignup('shipper', ctx.body.signupToken);
    const user = service.createShipper(auth, phone, ctx.body);
    auth.startSession(ctx.res, user, 'shipper', ctx.req);
    return { me: service.shipperProfile(user) };
  });
  router.get('/api/shipper/me', (ctx) => ({ me: service.shipperProfile(need(ctx, 'shipper')) }));
  router.post('/api/shipper/me/address', (ctx) => ({ me: service.setShipperAddress(need(ctx, 'shipper'), ctx.body.address) }));
  // The map services are shared by everyone and answer about one request a second,
  // so each shipper gets a small share: 20 searches and 20 quotes a minute, and at
  // most two lookups waiting at once.
  const lookups = new Map();
  async function ownLookup(user, fn) {
    const n = lookups.get(user.id) ?? 0;
    if (n >= 2) throw new HttpError(429, 'rate_limited', 'Still looking up the last place. Try again in a moment.', { retryAfter: 2 });
    lookups.set(user.id, n + 1);
    try {
      return await fn();
    } finally {
      const left = (lookups.get(user.id) ?? 1) - 1;
      if (left > 0) lookups.set(user.id, left);
      else lookups.delete(user.id);
    }
  }
  router.get('/api/shipper/places/search', async (ctx) => {
    const user = need(ctx, 'shipper');
    ctx.limit(`geo:${user.id}`, 20, 60_000);
    return { results: await ownLookup(user, () => geo.search(ctx.query.get('q'), user.id, ctx.lang)) };
  });
  router.get('/api/shipper/places/reverse', async (ctx) => {
    const user = need(ctx, 'shipper');
    ctx.limit(`reverse:${user.id}`, 30, 60_000);
    return { place: await ownLookup(user, () => geo.reverse(Number(ctx.query.get('lat')), Number(ctx.query.get('lng')), user.id, ctx.lang)) };
  });
  router.get('/api/shipper/places/suggestions', (ctx) => service.suggestions(need(ctx, 'shipper')));
  router.get('/api/shipper/pricing', (ctx) => {
    need(ctx, 'shipper');
    const p = service.pricing();
    return { ratePerKm: p.ratePerKm, extras: p.extras, minimumFare: p.minimumFare };
  });
  router.post('/api/shipper/quote', async (ctx) => {
    const user = need(ctx, 'shipper');
    ctx.limit(`quote:${user.id}`, 20, 60_000);
    return ownLookup(user, () => service.quote(ctx.body, user.id));
  });
  router.post('/api/shipper/trips', async (ctx) => {
    const user = need(ctx, 'shipper');
    ctx.limit(`book:${user.id}`, 20, 60 * 60_000, 'Too many bookings in an hour. Call Frostride if you need more trucks.');
    return { trip: await service.book(user, ctx.body) };
  });
  router.get('/api/shipper/trips', (ctx) => ({ trips: service.shipperTrips(need(ctx, 'shipper')) }));
  router.get('/api/shipper/trips/:id', (ctx) => ({ trip: service.trip(need(ctx, 'shipper'), 'shipper', ctx.params.id) }));
  router.post('/api/shipper/trips/:id/cancel', (ctx) => ({ trip: service.cancel(need(ctx, 'shipper'), 'shipper', ctx.params.id) }));

  // ------------------------------------------------------------ driver
  router.post(
    '/api/driver/signup',
    (ctx) => {
      const user = service.createDriver(auth, ctx.signupPhone, ctx.body);
      auth.startSession(ctx.res, user, 'driver', ctx.req);
      return { me: service.driverProfile(user) };
    },
    { upload: 'signup:driver' },
  );
  router.get('/api/driver/me', (ctx) => ({ me: service.driverProfile(need(ctx, 'driver')) }));
  router.post('/api/driver/online', (ctx) => service.setOnline(need(ctx, 'driver'), ctx.body.online === true));
  router.post('/api/driver/location', (ctx) => {
    const user = need(ctx, 'driver');
    ctx.limit(`loc:${user.id}`, 60, 60_000);
    return service.reportLocation(user, ctx.body);
  });
  router.get('/api/driver/offer', (ctx) => ({ offer: service.currentOffer(need(ctx, 'driver')) }));
  router.get('/api/driver/trip', (ctx) => ({ trip: service.activeTrip(need(ctx, 'driver')) }));
  router.get('/api/driver/trips/:id', (ctx) => ({ trip: service.trip(need(ctx, 'driver'), 'driver', ctx.params.id) }));
  router.post('/api/driver/trips/:id/accept', async (ctx) => ({ trip: await service.accept(need(ctx, 'driver'), ctx.params.id) }));
  router.post('/api/driver/trips/:id/decline', (ctx) => service.decline(need(ctx, 'driver'), ctx.params.id));
  router.post('/api/driver/trips/:id/arrived', (ctx) => ({ trip: service.arrived(need(ctx, 'driver'), ctx.params.id) }));
  // Photo steps accept larger bodies, but only from a signed-in driver.
  router.post('/api/driver/trips/:id/loaded', (ctx) => ({ trip: service.loaded(need(ctx, 'driver'), ctx.params.id, ctx.body) }), { upload: 'driver' });
  router.post('/api/driver/trips/:id/delivered', (ctx) => ({ trip: service.delivered(need(ctx, 'driver'), ctx.params.id, ctx.body) }), { upload: 'driver' });
  router.post('/api/driver/trips/:id/abandon', (ctx) => service.abandon(need(ctx, 'driver'), ctx.params.id));
  router.get('/api/driver/earnings', (ctx) => service.earnings(need(ctx, 'driver')));

  // ------------------------------------------------------------ admin
  router.post('/api/admin/signin', async (ctx) => {
    const user = await auth.adminLogin(ctx.body.email, ctx.body.password, ctx.ip, ctx.body.code);
    auth.startSession(ctx.res, user, 'admin', ctx.req);
    return { me: { id: user.id, email: user.email, name: user.name } };
  });
  router.post('/api/admin/signout', (ctx) => signOut(ctx, 'admin'));
  router.get('/api/admin/me', (ctx) => {
    const u = need(ctx, 'admin');
    return { me: { id: u.id, email: u.email, name: u.name } };
  });
  router.get('/api/admin/events', (ctx) => {
    hub.attach(ctx.req, ctx.res, need(ctx, 'admin'), 'admin', auth.tokenHash(ctx.req, 'admin'));
  });
  router.get('/api/admin/trips', (ctx) => (need(ctx, 'admin'), { trips: service.adminTrips() }));
  router.get('/api/admin/trips/:id', (ctx) => (need(ctx, 'admin'), { trip: service.adminTrip(ctx.params.id) }));
  router.post('/api/admin/trips/:id/cancel', (ctx) => ({ trip: service.cancel(need(ctx, 'admin'), 'admin', ctx.params.id) }));
  router.get('/api/admin/drivers', (ctx) => (need(ctx, 'admin'), { drivers: service.adminDrivers() }));
  router.get('/api/admin/drivers/:id', (ctx) => (need(ctx, 'admin'), { driver: service.adminDriver(ctx.params.id) }));
  router.post('/api/admin/drivers/:id/review', (ctx) => {
    const admin = need(ctx, 'admin');
    const driver = service.review(admin, ctx.params.id, ctx.body.decision, ctx.body.note);
    if (ctx.body.decision === 'suspend' || ctx.body.decision === 'reject') endEverywhere(ctx.params.id);
    return { driver };
  });
  router.post('/api/admin/drivers/:id/sensor-key', (ctx) => service.newSensorKey(need(ctx, 'admin'), ctx.params.id));
  router.post('/api/admin/drivers/:id/payouts', (ctx) => ({ driver: service.markPaid(need(ctx, 'admin'), ctx.params.id, ctx.body.weekStart) }));
  router.get('/api/admin/shippers', (ctx) => (need(ctx, 'admin'), { shippers: service.adminShippers() }));
  router.post('/api/admin/shippers/:id/invoice', (ctx) => ({ shipper: service.setInvoice(need(ctx, 'admin'), ctx.params.id, ctx.body.enabled === true) }));
  router.post('/api/admin/shippers/:id/block', (ctx) => {
    const blocked = ctx.body.blocked === true;
    const shipper = service.setShipperBlocked(need(ctx, 'admin'), ctx.params.id, blocked);
    if (blocked) endEverywhere(ctx.params.id);
    return { shipper };
  });
  router.post('/api/admin/shippers/:id/invoices-paid', (ctx) => ({ shipper: service.invoicesPaid(need(ctx, 'admin'), ctx.params.id, ctx.body?.amount) }));
  router.get('/api/admin/pricing', (ctx) => (need(ctx, 'admin'), { pricing: service.pricing() }));
  router.post('/api/admin/pricing', (ctx) => ({ pricing: service.updatePricing(ctx.body.pricing, need(ctx, 'admin')) }));

  // ------------------------------------------------------------ request handling

  const allowedOrigins = new Set([config.publicUrl && new URL(config.publicUrl).origin].filter(Boolean));

  function sameOrigin(req) {
    const site = req.headers['sec-fetch-site'];
    if (site && site !== 'same-origin' && site !== 'none') return false;
    const origin = req.headers.origin;
    if (!origin) return true;
    if (allowedOrigins.has(origin)) return true;
    try {
      return new URL(origin).host === req.headers.host;
    } catch {
      return false;
    }
  }

  // Large bodies are read a few at a time: 6 trip photos and 2 driver sign-ups at
  // once, one per driver or sign-up number, so nobody can hold every slot and stop
  // drivers on a trip from sending their photos.
  const UPLOAD_SLOTS = { trip: 6, signup: 2 };
  const inFlight = new Map();
  const busy = (key) => inFlight.get(key) ?? 0;
  async function readBody(req, upload) {
    if (!upload) return readJson(req);
    const keys = [upload.pool, upload.key];
    for (const k of keys) inFlight.set(k, busy(k) + 1);
    try {
      return await readJson(req, UPLOAD_BODY);
    } finally {
      for (const k of keys) {
        if (busy(k) > 1) inFlight.set(k, busy(k) - 1);
        else inFlight.delete(k);
      }
    }
  }

  async function handleApi(req, res, url) {
    const match = router.match(req.method, url.pathname);
    if (!match) throw new HttpError(404, 'not_found', 'Not found.');
    if (match.methodNotAllowed) throw new HttpError(405, 'method', 'Method not allowed.');
    const ip = clientIp(req, config.trustProxy);
    // Cross-site requests may not change anything. Telemetry comes from devices with their own key.
    if (req.method !== 'GET' && url.pathname !== '/api/telemetry' && !sameOrigin(req)) throw new HttpError(403, 'cross_site', 'Request refused.');
    // Bodies are small, except photo uploads. Before reading one, the session or the
    // sign-up token (sent as a header) and the rate limit are checked, and only a few
    // uploads are read at once, so nobody can fill the memory without signing in.
    const kind = match.opts?.upload;
    let signupPhone = null;
    let upload = null;
    let repeat = false;
    if (kind?.startsWith?.('signup:')) {
      limiter.check(`signup:${ipKey(ip)}`, 10, 60 * 60_000);
      signupPhone = auth.phoneFromSignup(kind.slice(7), req.headers['x-signup-token']);
      upload = { pool: 'pool:signup', max: UPLOAD_SLOTS.signup, key: `signup:${signupPhone}` };
    } else if (kind) {
      const user = auth.sessionUser(req, kind);
      if (!user) throw new HttpError(401, 'signed_out', 'Please sign in again.');
      // Only the driver of this trip, at a step that takes a photo, may send one.
      // A retry of a step that already happened gets its answer without the photo being read.
      repeat = service.checkUpload(user, match.params.id, url.pathname.split('/').pop()) === 'repeat';
      if (!repeat) upload = { pool: 'pool:trip', max: UPLOAD_SLOTS.trip, key: `user:${user.id}` };
    }
    if (upload && busy(upload.key) >= 1) throw new HttpError(429, 'rate_limited', 'Your last photo is still being sent. Wait for it to finish.');
    if (upload && busy(upload.pool) >= upload.max) throw new HttpError(503, 'busy', 'Many photos are being sent right now. Try again in a moment.');
    const ctx = {
      req,
      res,
      url,
      ip,
      /** The app's language ('ar' or 'en'): errors answer in it. */
      lang: requestLang(req) ?? 'en',
      query: url.searchParams,
      params: match.params,
      body: repeat ? (req.resume(), {}) : req.method === 'POST' ? await readBody(req, upload) : {},
      signupPhone,
      /** Limit per caller address (IPv6 grouped by /64). */
      limiter: (name, max, windowMs, message) => limiter.check(`${name}:${ipKey(ip)}`, max, windowMs, message),
      /** Limit on an exact key, such as a user id. */
      limit: (key, max, windowMs, message) => limiter.check(key, max, windowMs, message),
    };
    const out = await match.handler(ctx);
    if (out !== undefined && !res.headersSent) sendJson(res, 200, out);
  }

  const mounts = [
    { prefix: '/shipper/', dir: path.join(config.appsDir, 'shipper', 'dist') },
    { prefix: '/driver/', dir: path.join(config.appsDir, 'driver', 'dist') },
    { prefix: '/admin/', dir: path.join(config.appsDir, 'admin', 'dist') },
    { prefix: '/', dir: path.join(config.appsDir, 'site', 'dist') },
  ];

  async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    // A short reference for this request: in the log line of a fault and in the
    // answer, so support can find what happened from what the user reads out.
    const ref = randomBytes(4).toString('hex');
    res.setHeader('X-Request-Id', ref);
    securityHeaders(res, { imgHosts: config.imgHosts, https: config.secureCookies });
    try {
      if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
      if (config.serveStatic && serveStatic(req, res, url.pathname, mounts)) return;
      throw new HttpError(404, 'not_found', 'Not found.');
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      // Expected refusals (sms_paused, geo_busy...) get one line; real faults get the stack.
      if (status >= 500) log.error?.(err instanceof HttpError ? `[${ref}] ${req.method} ${url.pathname} answered ${status} ${err.code}` : `[${ref}] ${req.method} ${url.pathname} failed: ${err.stack ?? err}`);
      if (res.headersSent) return res.end();
      const fault = status >= 500 && !(err instanceof HttpError);
      // In the app's language. The log above stays in English.
      const body = withLang(requestLang(req) ?? 'en', () => {
        const message = fault
          ? t('Something went wrong on our side. Try again. If it keeps happening, call Frostride and give Ref {ref}.', { ref })
          : err instanceof HttpError
            ? err.localMessage()
            : err.message;
        const out = { error: { code: err.code ?? 'server_error', message } };
        if (status >= 500) out.error.ref = ref;
        if (err.fields) out.error.fields = Object.fromEntries(Object.entries(err.fields).map(([k, v]) => [k, typeof v === 'string' ? t(v) : v]));
        return out;
      });
      const headers = err.retryAfter ? { 'Retry-After': String(err.retryAfter) } : {};
      sendJson(res, status, body, headers);
    }
  }

  const server = http.createServer(handle);
  server.requestTimeout = 60_000;
  server.headersTimeout = 20_000;

  return {
    server,
    config,
    db,
    auth,
    service,
    sms,
    hub,
    close() {
      service.stop();
      hub.close();
      server.close();
      server.closeAllConnections?.();
      db.close();
    },
  };
}
