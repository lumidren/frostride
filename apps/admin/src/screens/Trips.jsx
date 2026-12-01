import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Box, ButtonBase, Typography } from '@mui/material';
import { EmptyState, StatusChip, colors } from '@frostride/ui';
import { FitBounds, MapView, RouteLine, TripLayers, TruckMarker } from '@frostride/ui/map';
import { PLACES, api, formatDayTime, formatEGP } from '@frostride/data';
import { useQuery } from '@frostride/data/react';
import { Header, matches } from '../components/Header.jsx';
import { TripDetail, silentFor, tone } from '../components/TripDetail.jsx';

const EGYPT = PLACES.map((p) => [p.lat, p.lng]);

function group(t) {
  if (t.live || t.status === 'searching') return 'live';
  if (t.status === 'scheduled') return 'upcoming';
  return 'past';
}

function when(t) {
  if (t.status === 'scheduled') return t.pickupAt;
  return t.times?.deliveredAt ?? t.cancelledAt ?? t.expiredAt ?? t.createdAt;
}

export function Trips() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: trips } = useQuery(() => api.trips(), [], { refreshMs: 30_000, events: ['trip', 'location'], liveGapMs: 5000 });
  const { data: detail } = useQuery(() => (id ? api.trip(id) : Promise.resolve(null)), [id], { refreshMs: 15_000 });
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('live');

  const all = trips ?? [];
  const counts = useMemo(() => {
    const c = { live: 0, upcoming: 0, past: 0 };
    for (const t of all) c[group(t)]++;
    return c;
  }, [all]);
  const list = all
    .filter((t) => group(t) === filter)
    .filter((t) => matches(search, t.ref, t.pickup.name, t.dropoff.name, t.shipper?.name, t.driver?.name, t.driver?.plate))
    // Trucks that went silent mid-trip come first: someone should call them.
    .sort((a, b) => (b.silentSince != null) - (a.silentSince != null));
  // The list has no route lines; the map waits for the trip's own data.
  const selected = id && detail?.id === id ? detail : null;
  const live = all.filter((t) => t.live && t.position);

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(540px, 48%) 1fr', height: '100vh' }}>
      <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, borderRight: `1px solid ${colors.line}` }}>
        <Header
          title="Trips"
          search={search}
          onSearch={setSearch}
          placeholder="Search trips"
          filter={filter}
          onFilter={setFilter}
          filters={[
            { value: 'live', label: 'Live', count: counts.live },
            { value: 'upcoming', label: 'Upcoming', count: counts.upcoming },
            { value: 'past', label: 'Past', count: counts.past },
          ]}
        />
        <Box component="ul" aria-label="Trips" sx={{ overflowY: 'auto', flex: 1, m: 0, px: 2, pb: 4, listStyle: 'none' }}>
          {trips && list.length === 0 && <EmptyState title={search ? 'No trips match your search' : 'Nothing here right now'} />}
          {list.map((t) => (
            <Box component="li" key={t.id}>
              <ButtonBase
                onClick={() => navigate(`/trips/${t.id}`)}
                aria-current={t.id === id ? 'true' : undefined}
                sx={{
                  width: '100%',
                  display: 'block',
                  textAlign: 'left',
                  px: 2,
                  py: 1.5,
                  borderRadius: '12px',
                  bgcolor: t.id === id ? colors.ice : 'transparent',
                  '&:hover': { bgcolor: t.id === id ? colors.ice : colors.surface },
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700, flexShrink: 0 }}>
                    {t.ref}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600, flex: 1, minWidth: 0 }} noWrap>
                    {t.pickup.name} to {t.dropoff.name}
                  </Typography>
                  {t.silentSince != null && <StatusChip label={`No signal ${silentFor(t.silentSince)}`} tone="danger" />}
                  <StatusChip label={t.statusLabel} tone={tone(t.status)} />
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 0.25 }}>
                  <Typography variant="body2" sx={{ color: 'text.secondary', flex: 1, minWidth: 0 }} noWrap>
                    {t.shipper?.name} · {t.driver ? `${t.driver.name}, ${t.driver.plate}` : 'No driver yet'} · {formatDayTime(when(t))}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                    {formatEGP(t.price.total)}
                  </Typography>
                </Box>
              </ButtonBase>
            </Box>
          ))}
        </Box>
      </Box>

      <Box sx={{ position: 'relative', minHeight: 0 }}>
        <MapView label="Map of live trucks" zoomControl>
          {live
            .filter((t) => t.id !== selected?.id)
            .map((t) => (
              <TruckMarker
                key={t.id}
                position={[t.position.lat, t.position.lng]}
                bearing={t.position.bearing}
                title={`${t.ref}, ${t.driver?.name ?? ''}: open trip`}
                onClick={() => navigate(`/trips/${t.id}`)}
              />
            ))}
          {selected?.track?.length > 1 && <RouteLine points={selected.track} variant="approach" />}
          {selected ? (
            <TripLayers trip={selected} padding={{ top: 48, right: 470, bottom: 48, left: 48 }} />
          ) : (
            <FitBounds points={EGYPT} fitKey="egypt" padding={{ top: 40, right: 40, bottom: 40, left: 40 }} />
          )}
        </MapView>
        {selected && <TripDetail trip={selected} onClose={() => navigate('/trips')} />}
        {!selected && live.length > 0 && (
          <Box sx={{ position: 'absolute', left: 16, top: 16, zIndex: 500, px: 1.5, py: 0.75, borderRadius: 999, bgcolor: 'rgba(255,255,255,0.86)', backdropFilter: 'blur(16px)', border: '1px solid rgba(255,255,255,0.7)', boxShadow: '0 4px 14px rgba(11,31,51,.12)' }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {live.length} {live.length === 1 ? 'truck' : 'trucks'} on a trip
            </Typography>
          </Box>
        )}
      </Box>
    </Box>
  );
}
