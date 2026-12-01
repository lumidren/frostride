import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { onShellFix, shell, shellPosition } from '../src/shell.js';

// A stand-in for the Android app: a window that answers locate() with an event.
function fakeApp(answer) {
  const win = new EventTarget();
  win.FrostrideShell = {
    locate() {
      queueMicrotask(() => win.dispatchEvent(new CustomEvent(answer.type, { detail: answer.detail })));
    },
  };
  globalThis.window = win;
  return win;
}

afterEach(() => {
  delete globalThis.window;
});

test('in a browser there is no Android bridge', () => {
  assert.equal(shell(), null);
});

test('one position from the phone', async () => {
  fakeApp({ type: 'frostride:fix', detail: { lat: 30.06, lng: 31.35, accuracy: 8 } });
  assert.deepEqual(await shellPosition(), { lat: 30.06, lng: 31.35, accuracy: 8 });
});

test('a refused location comes back with its reason, and nothing keeps listening', async () => {
  const win = fakeApp({ type: 'frostride:fix-error', detail: 'denied' });
  await assert.rejects(shellPosition(), (err) => err.code === 'denied');
  let heard = 0;
  const stop = onShellFix(() => heard++, () => heard++);
  win.dispatchEvent(new CustomEvent('frostride:fix', { detail: {} }));
  stop();
  win.dispatchEvent(new CustomEvent('frostride:fix', { detail: {} }));
  assert.equal(heard, 1);
});

test('no answer gives a timeout', async () => {
  const win = new EventTarget();
  win.FrostrideShell = { locate() {} };
  globalThis.window = win;
  await assert.rejects(shellPosition(20), (err) => err.code === 'timeout');
});
