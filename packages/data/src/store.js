// Local event store for the demo. It keeps the event log in localStorage and
// shares new events with other open tabs through BroadcastChannel. During
// development a small relay (see vite-relay.js) also carries them between apps
// running on different ports, since those are separate origins.
//
// A real backend replaces this file; screens only talk to api.js.

import { buildSeed, seedKey } from './seed.js';
import { reduce } from './reducer.js';

const LOG_KEY = 'frostride:log:v1';
const CHANNEL = 'frostride-demo';
const RELAY_URL = 'http://127.0.0.1:5399';
const PRESENCE_TTL = 9000;

const hasWindow = typeof window !== 'undefined';
const isDev = Boolean(import.meta.env?.DEV);
const tabId = Math.random().toString(36).slice(2, 10);

let epoch = 0;
let events = [];
const seen = new Set();
let cache = { key: null, seed: null };
let state = null;
const listeners = new Set();
const presence = new Map();

let channel = null;
let relay = null;
let relayOpen = false;
let started = false;

export function uid(prefix = '') {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function load() {
  if (!hasWindow) return;
  try {
    const raw = window.localStorage.getItem(LOG_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    epoch = parsed.epoch ?? 0;
    events = Array.isArray(parsed.events) ? parsed.events : [];
    events.forEach((e) => seen.add(e.id));
  } catch {
    events = [];
  }
}

function persist() {
  if (!hasWindow) return;
  try {
    window.localStorage.setItem(LOG_KEY, JSON.stringify({ epoch, events }));
  } catch {
    // Storage full or blocked: keep working from memory.
  }
}

function notify() {
  for (const fn of listeners) fn();
}

function invalidate() {
  state = null;
  notify();
}

export function getState(now = Date.now()) {
  start();
  const key = seedKey(now);
  if (key !== cache.key) {
    cache = { key, seed: buildSeed(now) };
    state = null;
  }
  if (!state) state = reduce(cache.seed, events);
  return state;
}

export function subscribe(fn) {
  start();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const order = (a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function merge(incoming) {
  let added = false;
  for (const e of incoming) {
    if (!e || seen.has(e.id) || e.epoch !== epoch) continue;
    seen.add(e.id);
    events.push(e);
    added = true;
  }
  if (added) {
    events.sort(order);
    persist();
    invalidate();
  }
  return added;
}

function adopt(nextEpoch) {
  epoch = nextEpoch;
  events = [];
  seen.clear();
  persist();
  invalidate();
}

/** Record an event here and send it to the other tabs. */
export function commit(type, data, { id, at } = {}) {
  start();
  const e = { id: id ?? uid('e'), type, at: at ?? Date.now(), data, epoch };
  if (merge([e])) send({ kind: 'events', epoch, events: [e] });
  return e;
}

/** Wipe all demo activity in every connected tab. */
export function resetAll() {
  start();
  adopt(Date.now());
  send({ kind: 'reset', epoch });
}

function send(msg) {
  const out = { ...msg, from: tabId };
  try {
    channel?.postMessage(out);
  } catch {
    // ignore
  }
  if (relayOpen) {
    fetch(`${RELAY_URL}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: JSON.stringify(out),
    }).catch(() => {});
  }
}

function receive(msg) {
  if (!msg || msg.from === tabId) return;
  switch (msg.kind) {
    case 'hello':
      if (msg.epoch > epoch) adopt(msg.epoch);
      if (events.length || epoch > msg.epoch) send({ kind: 'events', epoch, events });
      break;
    case 'events':
      if (msg.epoch > epoch) adopt(msg.epoch);
      if (msg.epoch === epoch) merge(msg.events ?? []);
      break;
    case 'reset':
      if (msg.epoch > epoch) adopt(msg.epoch);
      break;
    case 'presence':
      presence.set(msg.driverId, { online: msg.online, at: Date.now() });
      notify();
      break;
    default:
      break;
  }
}

function connectRelay() {
  if (typeof EventSource === 'undefined') return;
  relay = new EventSource(`${RELAY_URL}/events`);
  relay.onopen = () => {
    relayOpen = true;
    send({ kind: 'hello', epoch });
  };
  relay.onerror = () => {
    relayOpen = false;
  };
  relay.onmessage = (ev) => {
    try {
      receive(JSON.parse(ev.data));
    } catch {
      // ignore malformed messages
    }
  };
}

function start() {
  if (started) return;
  started = true;
  load();
  if (!hasWindow) return;
  if ('BroadcastChannel' in window) {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (ev) => receive(ev.data);
  }
  if (isDev) connectRelay();
  send({ kind: 'hello', epoch });
}

/** Tell other tabs a driver is online. Call every few seconds while online. */
export function announcePresence(driverId, online) {
  start();
  send({ kind: 'presence', driverId, online });
}

/** Drivers seen online in another tab within the last few seconds. */
export function onlineDriverIds(now = Date.now()) {
  const out = [];
  for (const [id, p] of presence) if (p.online && now - p.at < PRESENCE_TTL) out.push(id);
  return out;
}
