// Live updates in the browser client: the stream comes back after it closes
// (REVIEW D5), and screens reload only for the events they need, batched (D7).

import { test, mock, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

const streams = [];
class FakeEventSource {
  constructor(url) {
    this.url = url;
    this.readyState = 0;
    this.listeners = {};
    streams.push(this);
  }
  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }
  fire(type) {
    for (const fn of this.listeners[type] ?? []) fn({ data: '{}' });
  }
  close() {
    this.readyState = 2;
  }
}
globalThis.EventSource = FakeEventSource;
const { api } = await import('../src/api.js');

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
});
afterEach(() => {
  api.disconnect();
  mock.timers.reset();
  streams.length = 0;
});

test('D5: a stream the browser closed is opened again, with growing waits', () => {
  api.setApp('shipper');
  api.connect();
  assert.equal(streams.length, 1);
  const first = streams[0];
  first.readyState = 2; // the browser gave up, for example after a 502 during a restart
  first.onerror?.();
  mock.timers.tick(999);
  assert.equal(streams.length, 1, 'waits a moment');
  mock.timers.tick(1);
  assert.equal(streams.length, 2, 'opened again after 1 s');
  streams[1].readyState = 2;
  streams[1].onerror?.();
  mock.timers.tick(1999);
  assert.equal(streams.length, 2);
  mock.timers.tick(1);
  assert.equal(streams.length, 3, 'then after 2 s');
});

test('D5: a stream that is only reconnecting by itself is left alone, and signing out stops it', () => {
  api.setApp('driver');
  api.connect();
  streams[0].readyState = 0; // the browser is retrying on its own
  streams[0].onerror?.();
  mock.timers.tick(60_000);
  assert.equal(streams.length, 1);
  streams[0].readyState = 2;
  streams[0].onerror?.();
  api.disconnect();
  mock.timers.tick(60_000);
  assert.equal(streams.length, 1, 'no reconnect after sign-out');
});

test('D5: a stream that goes silent without an error is replaced; one with heartbeats is kept', () => {
  api.setApp('shipper');
  api.connect();
  for (let i = 0; i < 4; i++) {
    mock.timers.tick(25_000);
    streams[0].fire('ping'); // the server's heartbeat every 25 s
  }
  assert.equal(streams.length, 1, 'heartbeats keep it');
  mock.timers.tick(90_000); // no heartbeat: the connection died quietly (proxy, mobile network)
  assert.equal(streams.length, 2, 'a silent stream is replaced');
  assert.equal(streams[0].readyState, 2, 'the old one is closed');
});

test('D7: a screen reloads once for a burst of events, and only for its own kinds', () => {
  api.setApp('admin');
  api.connect();
  let reloads = 0;
  const stop = api.onLive(['trip'], () => reloads++, { gapMs: 1000 });
  const event = (type) => streams[0].onmessage({ data: JSON.stringify({ type, id: 't1' }) });
  for (let i = 0; i < 10; i++) event('trip');
  mock.timers.tick(0);
  assert.equal(reloads, 1, 'a burst before the reload runs is covered by that one reload');
  for (let i = 0; i < 10; i++) event('trip');
  mock.timers.tick(999);
  assert.equal(reloads, 1, 'events after it wait for the gap');
  mock.timers.tick(1);
  assert.equal(reloads, 2, 'then one reload covers them all');
  for (let i = 0; i < 10; i++) event('location');
  mock.timers.tick(5000);
  assert.equal(reloads, 2, 'location events are ignored by this screen');
  stop();
});
