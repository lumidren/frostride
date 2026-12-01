// React hooks over the API: data reloads on every change, from any tab.

import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/**
 * Session for one app ('shipper', 'driver' or 'admin'): who is signed in.
 * Re-reads the user whenever data changes, so admin decisions show at once.
 */
export function createSession(app) {
  const Ctx = createContext(null);

  function SessionProvider({ children }) {
    const [version, setVersion] = useState(0);
    const { data: me, loading } = useQuery(() => api.me(app), [version]);
    const refresh = useCallback(() => setVersion((v) => v + 1), []);
    const signOut = useCallback(() => {
      api.signOut(app);
      refresh();
    }, [refresh]);
    return createElement(Ctx.Provider, { value: { me, loading, refresh, signOut } }, children);
  }

  const useSession = () => useContext(Ctx);
  return { SessionProvider, useSession };
}

/**
 * Runs `load` and keeps the result fresh. Re-runs when `deps` change or the
 * data changes anywhere. Keeps showing the last result while reloading.
 */
export function useQuery(load, deps = []) {
  const [state, setState] = useState({ data: undefined, error: null, loading: true });
  const [version, setVersion] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => api.subscribe(() => setVersion((v) => v + 1)), []);

  useEffect(() => {
    let alive = true;
    Promise.resolve()
      .then(() => loadRef.current())
      .then(
        (data) => alive && setState({ data, error: null, loading: false }),
        (error) => alive && setState((s) => ({ ...s, error, loading: false })),
      );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version]);

  return state;
}

/** The current time, updated every `ms` milliseconds. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** Wraps an async action with pending and error state. */
export function useAction(fn) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const run = useCallback(async (...args) => {
    setPending(true);
    setError(null);
    try {
      return await fnRef.current(...args);
    } catch (e) {
      setError(e);
      throw e;
    } finally {
      setPending(false);
    }
  }, []);
  return { run, pending, error, setError };
}
