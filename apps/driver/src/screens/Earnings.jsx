import { Box, Typography } from '@mui/material';
import { EmptyState, InfoRow, Page, SectionLabel, colors } from '@frostride/ui';
import { api, formatDate, formatDay, formatDayTime, formatEGP, t } from '@frostride/data';
import { useQuery } from '@frostride/data/react';

export function Earnings() {
  const { data } = useQuery(() => api.earnings(), [], { events: ['trip', 'me'] });
  if (!data) return <Page title={t('Earnings')} />;
  const { total, cashCollected, owed, paidAt, trips, weekStart } = data;

  return (
    <Page title={t('Earnings')}>
      <Box sx={{ bgcolor: colors.ice, borderRadius: '16px', p: 2.5, mb: 3 }}>
        <Typography variant="body2" sx={{ color: colors.primaryDark, fontWeight: 600 }}>
          {t('This week, since {day}', { day: formatDay(weekStart) })}
        </Typography>
        <Typography sx={{ fontSize: '2.25rem', fontWeight: 700, letterSpacing: '-0.02em', color: colors.text, lineHeight: 1.2, mt: 0.5 }}>
          {formatEGP(total)}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('{n} trips · paid out after the week ends on Friday', { n: trips.length })}
        </Typography>
        {cashCollected > 0 && (
          <Box sx={{ mt: 1.5, pt: 1.5, borderTop: `1px solid ${colors.line}` }}>
            <InfoRow label={t('Cash you collected')} value={formatEGP(cashCollected)} />
            <InfoRow
              label={owed >= 0 ? t('Frostride pays you') : t('You owe Frostride')}
              value={formatEGP(Math.abs(owed))}
              strong
            />
          </Box>
        )}
        {paidAt && (
          <Typography variant="body2" sx={{ mt: 1, fontWeight: 600 }}>
            {t('Paid {date}', { date: formatDate(paidAt) })}
          </Typography>
        )}
      </Box>

      <SectionLabel>{t('Trips this week')}</SectionLabel>
      {trips.length === 0 && <EmptyState title={t('No trips yet this week')}>{t('Go online on the Drive tab to get loads.')}</EmptyState>}
      {trips.map((trip) => (
        <Box key={trip.id} sx={{ py: 1.5, borderBottom: `1px solid ${colors.line}` }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
            <Typography sx={{ fontWeight: 600, minWidth: 0 }} noWrap>
              {t('{from} to {to}', { from: trip.pickup.name, to: trip.dropoff.name })}
            </Typography>
            <Typography sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{formatEGP(trip.pay)}</Typography>
          </Box>
          <Typography variant="body2" sx={{ color: 'text.secondary' }} noWrap>
            {formatDayTime(trip.times.deliveredAt)} · {t('{km} km', { km: Math.round(trip.distanceKm) })}
            {trip.cashCollected ? ` · ${t('cash')}` : ''}
          </Typography>
        </Box>
      ))}
    </Page>
  );
}
