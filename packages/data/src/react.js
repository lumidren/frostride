// React hooks over the API.

import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/**
 * Runs `load` and keeps the result fresh: it re-runs when `deps` change, when
 * the server sends a live update, and every `refreshMs` as a fallback.
 * Keeps showing the last result while reloading, unless `keepData` is false:
 * then a change of `deps` clears it, so an answer for old inputs (a price for
 * the previous route) is never shown as if it were current.
 * `events` lists the live event types that matter to this screen (all when
 * left out); reloads are batched to at most one per `liveGapMs`.
 */
export function useQuery(load, deps = [], { refreshMs = 0, live = true, keepData = true, events = null, liveGapMs = 1000 } = {}) {
  const [state, setState] = useState({ data: undefined, error: null, loading: true });
  const [version, setVersion] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    setState((s) => (keepData ? { ...s, loading: true } : { data: undefined, error: null, loading: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const eventKey = events ? events.join(',') : '';
  useEffect(() => {
    if (!live) return undefined;
    return api.onLive(eventKey ? eventKey.split(',') : null, reload, { gapMs: liveGapMs });
  }, [live, eventKey, liveGapMs, reload]);

  useEffect(() => {
    if (!refreshMs) return undefined;
    const t = setInterval(() => setVersion((v) => v + 1), refreshMs);
    return () => clearInterval(t);
  }, [refreshMs]);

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

  return { ...state, reload };
}

/** The current time, updated every `ms` milliseconds. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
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

/**
 * Who is signed in to this app. Opens the live update stream once signed in
 * and drops back to the sign-in screen if the server ends the session.
 */
export function createSession(app) {
  api.setApp(app);
  const Ctx = createContext(null);

  function SessionProvider({ children }) {
    const [version, setVersion] = useState(0);
    const { data: me, loading, error } = useQuery(() => api.me(), [version], { live: false });
    const refresh = useCallback(() => setVersion((v) => v + 1), []);
    const signOut = useCallback(async () => {
      await api.signOut();
      refresh();
    }, [refresh]);

    useEffect(() => {
      if (!me) {
        // Signed out (or the session ended): no live stream, no reconnecting.
        api.disconnect();
        return undefined;
      }
      api.connect();
      return api.subscribe((e) => {
        if (e.type === 'signed_out' || e.type === 'me') refresh();
      });
    }, [me?.id, refresh]); // eslint-disable-line react-hooks/exhaustive-deps

    return createElement(Ctx.Provider, { value: { me, loading, error, refresh, signOut } }, children);
  }

  const useSession = () => useContext(Ctx);
  return { SessionProvider, useSession };
}
