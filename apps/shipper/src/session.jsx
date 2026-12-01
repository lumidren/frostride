import { createContext, useCallback, useContext, useState } from 'react';
import { api } from '@frostride/data';
import { useQuery } from '@frostride/data/react';

const SessionContext = createContext(null);

/** Who is signed in. Re-reads the company whenever data changes. */
export function SessionProvider({ children }) {
  const [version, setVersion] = useState(0);
  const { data: me, loading } = useQuery(() => api.me('shipper'), [version]);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const signOut = useCallback(() => {
    api.signOut('shipper');
    refresh();
  }, [refresh]);
  return <SessionContext.Provider value={{ me, loading, refresh, signOut }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  return useContext(SessionContext);
}
