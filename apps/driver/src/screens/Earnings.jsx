import { Box, Typography } from '@mui/material';
import { EmptyState, InfoRow, Page, SectionLabel, colors } from '@frostride/ui';
import { api, formatDate, formatDay, formatDayTime, formatEGP } from '@frostride/data';
import { useQuery } from '@frostride/data/react';

export function Earnings() {
  const { data } = useQuery(() => api.earnings(), [], { events: ['trip', 'me'] });
  if (!data) return <Page title="Earnings" />;
  const { total, cashCollected, owed, paidAt, trips, weekStart } = data;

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
          {trips.length} {trips.length === 1 ? 'trip' : 'trips'} · paid out after the week ends on Friday
        </Typography>
        {cashCollected > 0 && (
          <Box sx={{ mt: 1.5, pt: 1.5, borderTop: `1px solid ${colors.line}` }}>
            <InfoRow label="Cash you collected" value={formatEGP(cashCollected)} />
            <InfoRow
              label={owed >= 0 ? 'Frostride pays you' : 'You owe Frostride'}
              value={formatEGP(Math.abs(owed))}
              strong
            />
          </Box>
        )}
        {paidAt && (
          <Typography variant="body2" sx={{ mt: 1, fontWeight: 600 }}>
            Paid {formatDate(paidAt)}
          </Typography>
        )}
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
            {formatDayTime(t.times.deliveredAt)} · {Math.round(t.distanceKm)} km{t.cashCollected ? ' · cash' : ''}
          </Typography>
        </Box>
      ))}
    </Page>
  );
}
