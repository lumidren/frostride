import { useCallback, useEffect, useRef, useState } from 'react';
import { api, onShellFix, shell, t } from '@frostride/data';
import { createSession } from '@frostride/data/react';

export const { SessionProvider, useSession } = createSession('driver');

/** What the Android app reported about the GPS, in the app's language. */
function gpsProblem(problem) {
  if (problem === 'denied') return t('Location is blocked. Allow it for Frostride Driver in the phone settings so shippers can follow you.');
  if (problem === 'off') return t("Location is off. Turn it on in the phone's quick settings.");
  if (problem === 'mock') return t('Turn off the app that changes your location. Frostride needs the real GPS.');
  return t('Waiting for a GPS signal…');
}

/**
 * Follows the phone's GPS while `active` and sends the position to the server
 * every 10 seconds, or sooner after moving 100 m. Browsers only share the
 * location while the app is open on screen, so a screen wake lock is held too.
 * In the Android app the phone sends the position itself, also with the screen
 * off, and this only shows it.
 */
export function useGps(active) {
  const [state, setState] = useState({ error: null, fix: null });
  const last = useRef({ at: 0, lat: 0, lng: 0 });
  const prev = useRef(null);

  useEffect(() => {
    if (!active) return undefined;
    const app = shell();
    if (app) {
      const stop = onShellFix(
        (fix) => setState({ error: null, fix }),
        (problem) => setState({ error: gpsProblem(problem), fix: null }),
      );
      app.check();
      return stop;
    }
    if (!navigator.geolocation) {
      setState({ error: t('This phone cannot share its location.'), fix: null });
      return undefined;
    }
    let lock = null;
    const keepAwake = async () => {
      try {
        lock = await navigator.wakeLock?.request('screen');
      } catch {
        // not available or refused; tracking still works while the screen is on
      }
    };
    keepAwake();
    const onVisible = () => document.visibilityState === 'visible' && keepAwake();
    document.addEventListener('visibilitychange', onVisible);

    const id = navigator.geolocation.watchPosition(
      (p) => {
        const { latitude: lat, longitude: lng, heading, speed, accuracy } = p.coords;
        let bearing = Number.isFinite(heading) ? heading : null;
        if (bearing == null && prev.current) {
          const dy = lat - prev.current.lat;
          const dx = (lng - prev.current.lng) * Math.cos((lat * Math.PI) / 180);
          if (Math.hypot(dx, dy) > 0.0002) bearing = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
        }
        prev.current = { lat, lng };
        setState({ error: null, fix: { lat, lng, accuracy } });
        const now = Date.now();
        const moved = Math.hypot(lat - last.current.lat, (lng - last.current.lng) * Math.cos((lat * Math.PI) / 180)) * 111;
        if (now - last.current.at > 10_000 || moved > 0.1) {
          last.current = { at: now, lat, lng };
          api.sendLocation({ lat, lng, heading: bearing, speed, accuracy }).catch(() => {});
        }
      },
      (err) => {
        setState({
          error: err.code === 1 ? t('Location is blocked. Allow it for this site in your browser settings so shippers can follow you.') : t('Waiting for a GPS signal…'),
          fix: null,
        });
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30_000 },
    );
    return () => {
      navigator.geolocation.clearWatch(id);
      document.removeEventListener('visibilitychange', onVisible);
      lock?.release?.().catch?.(() => {});
    };
  }, [active]);

  return state;
}

/** Online / offline, stored on the server. */
export function useOnline() {
  const { me, refresh } = useSession();
  const [error, setError] = useState(null);
  const setOnline = useCallback(
    async (online) => {
      setError(null);
      try {
        await api.setOnline(online);
      } catch (err) {
        setError(err);
      }
      refresh();
    },
    [refresh],
  );
  return [Boolean(me?.online), setOnline, error];
}
