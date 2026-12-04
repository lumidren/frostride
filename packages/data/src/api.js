// HTTP client for the Frostride server. Each app calls api.setApp() once with
// its role ('shipper', 'driver' or 'admin'); requests then go to /api/<role>/.
// Sessions live in HttpOnly cookies set by the server, never in JavaScript.
// Each request says the app's language (Accept-Language: ar or en), so the server answers
// errors in it and sends the person's texts in it.

import { getLang, t } from './i18n.js';

export class ApiError extends Error {
  constructor(code, message, status = 0, fields = null) {
    super(message);
    this.code = code;
    this.status = status;
    this.fields = fields;
  }
}

let app = null;
const listeners = new Set();
let stream = null;

function emit(event) {
  for (const fn of listeners) {
    try {
      fn(event);
    } catch {
      // a broken listener must not stop the others
    }
  }
}

async function send(method, url, body, extraHeaders = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: { 'Accept-Language': getLang(), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...extraHeaders },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('offline', t('No connection. Check your internet and try again.'));
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    // not JSON
  }
  if (!res.ok) {
    const err = new ApiError(
      data?.error?.code ?? `http_${res.status}`,
      data?.error?.message ?? t('Something went wrong. Try again.'),
      res.status,
      data?.error?.fields ?? null,
    );
    if (res.status === 401) emit({ type: 'signed_out' });
    throw err;
  }
  return data;
}

const call = (method, path, body, headers) => {
  if (!app) throw new Error('api.setApp() was not called');
  return send(method, `/api/${app}${path}`, body, headers);
};

// The browser retries a dropped stream by itself, but gives up for good after an
// error reply (a 502 while the server restarts, a 401). Then we open a new one,
// waiting 1, 2, 4... up to 30 seconds between tries, until signed out.
// A connection can also die without any error (a proxy or a mobile network
// dropping it quietly). The server sends a 'ping' event every 25 seconds; a
// stream that has been silent for 70 seconds is replaced.
let wanted = false;
let retryTimer = null;
let retryWait = 1000;
let watchTimer = null;
let lastBeat = 0;
const SILENT_MS = 70_000;

function watch(es) {
  clearTimeout(watchTimer);
  watchTimer = setTimeout(() => {
    watchTimer = null;
    if (stream !== es) return;
    if (Date.now() - lastBeat > SILENT_MS) {
      es.close();
      stream = null;
      if (wanted) connect();
    } else {
      watch(es);
    }
  }, 15_000);
}

function connect() {
  wanted = true;
  if (stream || typeof EventSource === 'undefined' || !app) return;
  const es = new EventSource(`/api/${app}/events`);
  stream = es;
  lastBeat = Date.now();
  const beat = () => {
    lastBeat = Date.now();
  };
  es.addEventListener?.('ping', beat);
  es.onmessage = (ev) => {
    beat();
    try {
      emit(JSON.parse(ev.data));
    } catch {
      // ignore
    }
  };
  // After a dropped connection, reload everything once it is back.
  es.onopen = () => {
    beat();
    retryWait = 1000;
    emit({ type: 'refresh' });
  };
  watch(es);
  es.onerror = () => {
    if (es.readyState !== 2 || stream !== es) return; // still retrying by itself
    stream = null;
    if (!wanted || retryTimer) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (wanted) connect();
    }, retryWait);
    retryWait = Math.min(retryWait * 2, 30_000);
  };
}

function disconnect() {
  wanted = false;
  clearTimeout(retryTimer);
  clearTimeout(watchTimer);
  retryTimer = null;
  watchTimer = null;
  retryWait = 1000;
  stream?.close();
  stream = null;
}

/**
 * Calls `reload` after live events, for screens. Only the event types in
 * `types` count (all when null); 'refresh' (stream back, app visible again)
 * always does. A burst of events gives one reload now and at most one more per
 * `gapMs`, so a moving truck does not reload a screen dozens of times.
 */
function onLive(types, reload, { gapMs = 1000 } = {}) {
  let timer = null;
  let last = -Infinity;
  const run = () => {
    timer = null;
    last = Date.now();
    reload();
  };
  const stop = subscribeTo((e) => {
    if (e.type === 'signed_out') return;
    if (types && e.type !== 'refresh' && !types.includes(e.type)) return;
    if (timer) return;
    timer = setTimeout(run, Math.max(0, last + gapMs - Date.now()));
  });
  return () => {
    clearTimeout(timer);
    stop();
  };
}

function subscribeTo(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') emit({ type: 'refresh' });
  });
}

const id = (v) => encodeURIComponent(v);

export const api = {
  setApp(name) {
    app = name;
  },
  /** Opens the live update stream (call once signed in). */
  connect,
  disconnect,
  /** Called on every live event. Returns an unsubscribe function. */
  subscribe: subscribeTo,
  onLive,

  // ---- sign in
  requestCode: (phone) => call('POST', '/code', { phone }),
  /** { me } for a known number, { isNew, signupToken } for a new one. */
  verifyCode: (phone, code) => call('POST', '/verify', { phone, code }),
  signUpShipper: (input) => call('POST', '/signup', input).then((r) => r.me),
  // The token travels in a header so the server can check it before reading the photos.
  signUpDriver: (input) => call('POST', '/signup', input, { 'X-Signup-Token': input.signupToken }).then((r) => r.me),
  signInAdmin: (input) => call('POST', '/signin', input).then((r) => r.me),
  signOut: async () => {
    disconnect();
    await call('POST', '/signout').catch(() => {});
  },
  async me() {
    try {
      return (await call('GET', '/me')).me;
    } catch (err) {
      if (err.status === 401) return null;
      throw err;
    }
  },

  // ---- shipper
  setAddress: (address) => call('POST', '/me/address', { address }).then((r) => r.me),
  searchPlaces: (q) => call('GET', `/places/search?q=${id(q)}`).then((r) => r.results),
  reversePlace: (lat, lng) => call('GET', `/places/reverse?lat=${lat}&lng=${lng}`).then((r) => r.place),
  suggestions: () => call('GET', '/places/suggestions'),
  quote: (input) => call('POST', '/quote', input),
  bookLoad: (input) => call('POST', '/trips', input).then((r) => r.trip),

  // ---- shared by shipper, driver and admin
  trips: () => call('GET', '/trips').then((r) => r.trips),
  trip: (tripId) => call('GET', `/trips/${id(tripId)}`).then((r) => r.trip),
  cancelTrip: (tripId) => call('POST', `/trips/${id(tripId)}/cancel`).then((r) => r.trip),
  pricing: () => call('GET', '/pricing').then((r) => r.pricing ?? r),

  // ---- driver
  setOnline: (online) => call('POST', '/online', { online }),
  sendLocation: (pos) => call('POST', '/location', pos),
  openRequest: () => call('GET', '/offer').then((r) => r.offer),
  acceptRequest: (tripId) => call('POST', `/trips/${id(tripId)}/accept`).then((r) => r.trip),
  declineRequest: (tripId) => call('POST', `/trips/${id(tripId)}/decline`),
  activeTrip: () => call('GET', '/trip').then((r) => r.trip),
  arrivedAtPickup: (tripId) => call('POST', `/trips/${id(tripId)}/arrived`).then((r) => r.trip),
  confirmLoaded: (tripId, input) => call('POST', `/trips/${id(tripId)}/loaded`, input).then((r) => r.trip),
  confirmDelivered: (tripId, input) => call('POST', `/trips/${id(tripId)}/delivered`, input).then((r) => r.trip),
  abandonTrip: (tripId) => call('POST', `/trips/${id(tripId)}/abandon`),
  earnings: () => call('GET', '/earnings'),

  // ---- admin
  drivers: () => call('GET', '/drivers').then((r) => r.drivers),
  driver: (driverId) => call('GET', `/drivers/${id(driverId)}`).then((r) => r.driver),
  reviewDriver: (driverId, decision, note) => call('POST', `/drivers/${id(driverId)}/review`, { decision, note }).then((r) => r.driver),
  newSensorKey: (driverId) => call('POST', `/drivers/${id(driverId)}/sensor-key`),
  markPayout: (driverId, weekStart) => call('POST', `/drivers/${id(driverId)}/payouts`, { weekStart }).then((r) => r.driver),
  shippers: () => call('GET', '/shippers').then((r) => r.shippers),
  setInvoice: (shipperId, enabled) => call('POST', `/shippers/${id(shipperId)}/invoice`, { enabled }).then((r) => r.shipper),
  invoicesPaid: (shipperId, amount) => call('POST', `/shippers/${id(shipperId)}/invoices-paid`, { amount }).then((r) => r.shipper),
  blockShipper: (shipperId, blocked) => call('POST', `/shippers/${id(shipperId)}/block`, { blocked }).then((r) => r.shipper),
  updatePricing: (pricing) => call('POST', '/pricing', { pricing }).then((r) => r.pricing),

  // ---- public tracking link (no sign-in)
  track: (token) => send('GET', `/api/public/track/${id(token)}`),
};
