import { Box, Typography } from '@mui/material';
import { EmptyState, Page, SectionLabel, colors } from '@frostride/ui';
import { api, formatDay, formatDayTime, formatEGP } from '@frostride/data';
import { useQuery } from '@frostride/data/react';
import { useSession } from '../session.jsx';

export function Earnings() {
  const { me } = useSession();
  const { data } = useQuery(() => api.earnings(me.id), [me.id]);
  if (!data) return <Page title="Earnings" />;
  const { total, trips, weekStart } = data;

  return (
    <Page title="Earnings">
      <Box sx={{ bgcolor: colors.ice, borderRadius: '16px', p: 2.5, mb: 3 }}>
        <Typography variant="body2" sx={{ color: colors.primaryDark, fontWeight: 600 }}>
          This week, since {formatDay(weekStart)}
        </Typography>
        <Typography sx={{ fontSize: '2.25rem', fontWeight: 700, letterSpacing: '-0.02em', color: colors.text, lineHeight: 1.2, mt: 0.5 }}>
          {formatEGP(total)}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {trips.length} {trips.length === 1 ? 'trip' : 'trips'} · paid every Saturday
        </Typography>
      </Box>

      <SectionLabel>Trips this week</SectionLabel>
      {trips.length === 0 && <EmptyState title="No trips yet this week">Go online on the Drive tab to get loads.</EmptyState>}
      {trips.map((t) => (
        <Box key={t.id} sx={{ py: 1.5, borderBottom: `1px solid ${colors.line}` }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
            <Typography sx={{ fontWeight: 600, minWidth: 0 }} noWrap>
              {t.pickup.name} to {t.dropoff.name}
            </Typography>
            <Typography sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{formatEGP(t.pay)}</Typography>
          </Box>
          <Typography variant="body2" sx={{ color: 'text.secondary' }} noWrap>
            {formatDayTime(t.times.deliveredAt)} · {t.distanceKm} km · {t.shipper.name}
          </Typography>
        </Box>
      ))}
    </Page>
  );
}
