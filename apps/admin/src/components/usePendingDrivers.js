import { api } from '@frostride/data';
import { useQuery } from '@frostride/data/react';

/** Number of drivers waiting for a document check. */
export function usePendingDrivers() {
  const { data } = useQuery(() => api.drivers(), [], { events: ['drivers'], liveGapMs: 3000 });
  return (data ?? []).filter((d) => d.status === 'pending').length;
}
