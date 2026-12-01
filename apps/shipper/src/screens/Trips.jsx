import { useNavigate } from 'react-router-dom';
import { Box, ButtonBase, Typography } from '@mui/material';
import { EmptyState, LiveDot, Page, SectionLabel, colors } from '@frostride/ui';
import { api, formatDayTime, formatEGP } from '@frostride/data';
import { useQuery } from '@frostride/data/react';

function when(t) {
  if (t.status === 'scheduled') return t.pickupAt;
  return t.times?.deliveredAt ?? t.cancelledAt ?? t.expiredAt ?? t.createdAt;
}

function details(t) {
  const load = `${t.tempPreset.label} · ${t.pallets} ${t.pallets === 1 ? 'pallet' : 'pallets'}`;
  if (t.status === 'cancelled') return `${formatDayTime(when(t))} · Cancelled`;
  if (t.status === 'expired') return `${formatDayTime(when(t))} · No truck found`;
  if (t.live || t.status === 'searching') return `${t.statusLabel} · ${load}`;
  return `${formatDayTime(when(t))} · ${load}`;
}

const closedUnpaid = (t) => t.status === 'cancelled' || t.status === 'expired';

export function TripRow({ trip, onClick }) {
  const active = trip.live || trip.status === 'searching';
  return (
    <ButtonBase onClick={onClick} sx={{ display: 'block', width: '100%', textAlign: 'left', py: 1.5, px: 0.5, borderBottom: `1px solid ${colors.line}`, borderRadius: 0 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
        <Typography sx={{ fontWeight: 600, minWidth: 0 }} noWrap>
          {trip.pickup.name} to {trip.dropoff.name}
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
  if (!trips) return <Page title="Trips" />;

  const now = trips.filter((t) => t.live || t.status === 'searching');
  const upcoming = trips.filter((t) => t.status === 'scheduled');
  const past = trips.filter((t) => ['delivered', 'cancelled', 'expired'].includes(t.status));
  const open = (t) => navigate(t.status === 'delivered' || t.status === 'cancelled' || t.status === 'expired' ? `/trips/${t.id}` : `/trip/${t.id}`);

  return (
    <Page title="Trips">
      {trips.length === 0 && <EmptyState title="No trips yet">Your bookings will show here.</EmptyState>}
      {[
        ['Now', now],
        ['Upcoming', upcoming],
        ['Past', past],
      ].map(([label, list]) =>
        list.length ? (
          <Box component="section" key={label} sx={{ mb: 3 }}>
            <SectionLabel>{label}</SectionLabel>
            {list.map((t) => (
              <TripRow key={t.id} trip={t} onClick={() => open(t)} />
            ))}
          </Box>
        ) : null,
      )}
    </Page>
  );
}
