import { useNavigate } from 'react-router-dom';
import { Box, ButtonBase, Typography } from '@mui/material';
import { EmptyState, LiveDot, Page, SectionLabel, colors } from '@frostride/ui';
import { api, formatDayTime, formatEGP, statusLabel, t, tempLabel, tripTime } from '@frostride/data';
import { useQuery } from '@frostride/data/react';

function details(trip) {
  const load = `${tempLabel(trip.temp)} · ${t('{n} pallets', { n: trip.pallets })}`;
  if (trip.status === 'cancelled') return `${formatDayTime(tripTime(trip))} · ${t('Cancelled')}`;
  if (trip.status === 'expired') return `${formatDayTime(tripTime(trip))} · ${t('No truck found')}`;
  if (trip.live || trip.status === 'searching') return `${statusLabel(trip.status)} · ${load}`;
  return `${formatDayTime(tripTime(trip))} · ${load}`;
}

const closedUnpaid = (trip) => trip.status === 'cancelled' || trip.status === 'expired';

export function TripRow({ trip, onClick }) {
  const active = trip.live || trip.status === 'searching';
  return (
    <ButtonBase onClick={onClick} sx={{ display: 'block', width: '100%', textAlign: 'start', py: 1.5, px: 0.5, borderBottom: `1px solid ${colors.line}`, borderRadius: 0 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
        <Typography sx={{ fontWeight: 600, minWidth: 0 }} noWrap>
          {t('{from} to {to}', { from: trip.pickup.name, to: trip.dropoff.name })}
        </Typography>
        <Typography sx={{ fontWeight: 600, whiteSpace: 'nowrap', color: closedUnpaid(trip) ? 'text.secondary' : 'text.primary', textDecoration: closedUnpaid(trip) ? 'line-through' : 'none' }}>
          {formatEGP(trip.price.total)}
        </Typography>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 0.25 }}>
        {active && <LiveDot />}
        <Typography variant="body2" sx={{ color: active ? 'text.primary' : 'text.secondary', fontWeight: active ? 600 : 400 }} noWrap>
          {details(trip)}
        </Typography>
      </Box>
    </ButtonBase>
  );
}

export function Trips() {
  const navigate = useNavigate();
  const { data: trips } = useQuery(() => api.trips(), [], { events: ['trip'] });
  if (!trips) return <Page title={t('Trips')} />;

  const now = trips.filter((x) => x.live || x.status === 'searching');
  const upcoming = trips.filter((x) => x.status === 'scheduled');
  const past = trips.filter((x) => ['delivered', 'cancelled', 'expired'].includes(x.status));
  const open = (x) => navigate(x.status === 'delivered' || x.status === 'cancelled' || x.status === 'expired' ? `/trips/${x.id}` : `/trip/${x.id}`);

  return (
    <Page title={t('Trips')}>
      {trips.length === 0 && <EmptyState title={t('No trips yet')}>{t('Your bookings will show here.')}</EmptyState>}
      {[
        [t('Now'), now],
        [t('Upcoming'), upcoming],
        [t('Past'), past],
      ].map(([label, list]) =>
        list.length ? (
          <Box component="section" key={label} sx={{ mb: 3 }}>
            <SectionLabel>{label}</SectionLabel>
            {list.map((x) => (
              <TripRow key={x.id} trip={x} onClick={() => open(x)} />
            ))}
          </Box>
        ) : null,
      )}
    </Page>
  );
}
