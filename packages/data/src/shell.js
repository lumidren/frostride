// The Android apps (android/) show these pages in a WebView and add what a browser tab cannot
// do. They expose `window.FrostrideShell`; in a browser it is missing and nothing here runs.
//
// Positions come from the phone itself there: a WebView shares the location only with https
// pages, and the driver app keeps sending them with the screen off.

/** The Android app's bridge, or null in a browser. */
export function shell() {
  return typeof window !== 'undefined' ? (window.FrostrideShell ?? null) : null;
}

/** Positions ({ lat, lng, accuracy, at }) and GPS problems ('denied', 'off', 'mock', 'timeout') from the phone. Returns a function that stops listening. */
export function onShellFix(onFix, onProblem) {
  const fix = (e) => onFix(e.detail);
  const problem = (e) => onProblem(e.detail);
  window.addEventListener('frostride:fix', fix);
  window.addEventListener('frostride:fix-error', problem);
  return () => {
    window.removeEventListener('frostride:fix', fix);
    window.removeEventListener('frostride:fix-error', problem);
  };
}

/** One position from the phone. Rejects with an Error whose `code` says what went wrong. */
export function shellPosition(timeoutMs = 25_000) {
  return new Promise((resolve, reject) => {
    const fail = (code) => {
      done();
      reject(Object.assign(new Error(`No position: ${code}`), { code }));
    };
    const stop = onShellFix((fix) => {
      done();
      resolve(fix);
    }, fail);
    const timer = setTimeout(() => fail('timeout'), timeoutMs);
    function done() {
      stop();
      clearTimeout(timer);
    }
    shell().locate();
  });
}
