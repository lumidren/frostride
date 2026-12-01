import { useCallback, useEffect, useState } from 'react';
import { api } from '@frostride/data';
import { createSession } from '@frostride/data/react';

export const { SessionProvider, useSession } = createSession('driver');

const key = (id) => `frostride:online:${id}`;

/**
 * Online / offline, remembered across reloads. While online the app tells the
 * dispatcher every few seconds that this driver can take loads.
 */
export function useOnline(driverId) {
  const [online, setOnlineState] = useState(() => {
    try {
      return window.localStorage.getItem(key(driverId)) === '1';
    } catch {
      return false;
    }
  });

  const setOnline = useCallback(
    (value) => {
      setOnlineState(value);
      try {
        window.localStorage.setItem(key(driverId), value ? '1' : '0');
      } catch {
        // ignore
      }
      api.setOnline(driverId, value);
    },
    [driverId],
  );

  useEffect(() => {
    if (!online) return undefined;
    api.setOnline(driverId, true);
    const id = setInterval(() => api.setOnline(driverId, true), 3000);
    const bye = () => api.setOnline(driverId, false);
    window.addEventListener('pagehide', bye);
    return () => {
      clearInterval(id);
      window.removeEventListener('pagehide', bye);
    };
  }, [online, driverId]);

  return [online, setOnline];
}
