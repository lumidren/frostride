import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Box, Button, Divider, GlobalStyles, Typography } from '@mui/material';
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined';
import { EmptyState, InfoRow, Logo, Page, SectionLabel, colors } from '@frostride/ui';
import { FitBounds, MapView, PlaceMarker, RouteLine } from '@frostride/ui/map';
import { api, cargoLabel, formatDate, formatDayTime, formatEGP, formatPlate, formatRange, formatTemp, outOfRangeLabel, readingSourceLabel, t, tempLabel, tempRange } from '@frostride/data';
import { useQuery } from '@frostride/data/react';
import { useSession } from '../session.jsx';

// On paper or "Save as PDF", show only the receipt.
const PRINT = (
  <GlobalStyles
    styles={{
      '@media print': {
        'nav, header, .no-print, .leaflet-control-container': { display: 'none !important' },
        '#main': { position: 'static !important', overflow: 'visible !important', paddingBottom: '0 !important' },
        body: { background: '#fff !important' },
      },
    }}
  />
);

function TempLine({ trip }) {
  const s = trip.tempSummary;
  const T = trip.tempPreset;
  if (!s) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('No temperature readings were recorded for this trip.')}
      </Typography>
    );
  }
  const ok = s.inRange;
  return (
    <Box sx={{ px: 1.5, py: 1.25, borderRadius: '12px', bgcolor: ok ? colors.ice : colors.dangerSoft }}>
      <Typography variant="body2" sx={{ fontWeight: 600, color: ok ? colors.primaryDark : colors.danger }}>
        {ok ? t('Temperature stayed in range') : outOfRangeLabel(s.outMinutes)}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('{n} readings between {min} and {max}. Allowed {range}.', { n: s.readings, min: formatTemp(s.min), max: formatTemp(s.max), range: formatRange(T.min, T.max) })}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {readingSourceLabel(s.source)}
      </Typography>
    </Box>
  );
}

function Photo({ src, label }) {
  if (!src) return null;
  return (
    <Box component="figure" sx={{ m: 0, breakInside: 'avoid' }}>
      <Box component="img" src={src} alt={label} sx={{ width: '100%', borderRadius: '12px', border: `1px solid ${colors.line}`, display: 'block', maxHeight: 260, objectFit: 'cover' }} />
      <Typography component="figcaption" variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
    </Box>
  );
}

export function TripDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { me } = useSession();
  const { data: trip, error } = useQuery(() => api.trip(id), [id]);

  if (error && !trip) {
    return (
      <Page title={t('Receipt')} onBack={() => navigate('/trips')}>
        <EmptyState title={t('Trip not found')} />
      </Page>
    );
  }
  if (!trip) return <Page title={t('Receipt')} onBack={() => navigate('/trips')} />;
  if (!['delivered', 'cancelled', 'expired'].includes(trip.status)) return <Navigate to={`/trip/${trip.id}`} replace />;

  const delivered = trip.status === 'delivered';
  const { price } = trip;
  const paid = trip.paymentMethod === 'cash' ? t('Paid in cash to the driver') : trip.invoicePaidAt ? t('Invoice paid {date}', { date: formatDate(trip.invoicePaidAt) }) : t('On your company invoice');

  return (
    <Page
      title={delivered ? t('Receipt') : trip.status === 'expired' ? t('No truck found') : t('Cancelled booking')}
      onBack={() => navigate('/trips')}
      action={
        delivered ? (
          <Button size="small" className="no-print" startIcon={<PictureAsPdfOutlined />} onClick={() => window.print()}>
            {t('Save PDF')}
          </Button>
        ) : null
      }
    >
      {PRINT}
      <Box sx={{ display: 'none', '@media print': { display: 'block', mb: 2 } }}>
        <Logo size={28} />
      </Box>

      <Box sx={{ position: 'relative', height: 168, borderRadius: '14px', overflow: 'hidden', border: `1px solid ${colors.line}`, mb: 2 }}>
        <MapView interactive={false} label={t('Route map')}>
          <RouteLine points={trip.route.points} />
          <PlaceMarker position={trip.route.points[0]} kind="pickup" />
          <PlaceMarker position={trip.route.points.at(-1)} kind="dropoff" />
          <FitBounds points={trip.route.points} fitKey={trip.id} padding={{ top: 24, bottom: 24, left: 24, right: 24 }} />
        </MapView>
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 0.5 }}>
        <Typography variant="h2" component="p">
          {delivered ? formatEGP(price.total) : t('No charge')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 600 }}>
          {trip.ref}
        </Typography>
      </Box>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
        {delivered
          ? t('Delivered {time}', { time: formatDayTime(trip.times.deliveredAt) })
          : trip.status === 'expired'
            ? t('No truck took it, {time}', { time: formatDayTime(trip.expiredAt) })
            : t('Cancelled {time}', { time: formatDayTime(trip.cancelledAt) })}{' '}
        · {me.name}
      </Typography>

      <Box component="section" sx={{ mb: 2.5 }}>
        <SectionLabel>{t('Route')}</SectionLabel>
        <InfoRow label={t('Pickup')} value={trip.pickup.name} />
        {delivered && <InfoRow label={t('Picked up')} value={formatDayTime(trip.times.loadedAt)} />}
        <InfoRow label={t('Drop-off')} value={trip.dropoff.name} />
        {delivered && <InfoRow label={t('Delivered')} value={formatDayTime(trip.times.deliveredAt)} />}
        <InfoRow label={t('Distance')} value={t('{km} km', { km: Math.round(trip.distanceKm) })} />
      </Box>

      <Box component="section" sx={{ mb: 2.5 }}>
        <SectionLabel>{t('Load')}</SectionLabel>
        <InfoRow label={t('Cargo')} value={cargoLabel(trip.cargo)} />
        <InfoRow label={t('Pallets')} value={trip.pallets} />
        <InfoRow label={t('Temperature')} value={t('{a}, {b}', { a: tempLabel(trip.temp), b: tempRange(trip.temp) })} />
        {trip.driver && <InfoRow label={t('Driver')} value={`${trip.driver.name} · ${formatPlate(trip.driver.plate)}`} />}
        {trip.notes && <InfoRow label={t('Note')} value={trip.notes} />}
      </Box>

      {delivered && (
        <>
          <Box component="section" sx={{ mb: 2.5 }}>
            <SectionLabel>{t('Temperature')}</SectionLabel>
            {trip.readings.pickup != null && <InfoRow label={t('At loading')} value={formatTemp(trip.readings.pickup)} />}
            {trip.readings.delivery != null && <InfoRow label={t('At delivery')} value={formatTemp(trip.readings.delivery)} />}
            <Box sx={{ mt: 1 }}>
              <TempLine trip={trip} />
            </Box>
          </Box>

          <Box component="section" sx={{ mb: 2.5 }}>
            <SectionLabel>{t('Charges')}</SectionLabel>
            <InfoRow label={t('Distance, {km} km', { km: Math.round(trip.distanceKm) })} value={formatEGP(price.base)} />
            <InfoRow label={t('{temp} extra', { temp: tempLabel(trip.temp) })} value={formatEGP(price.extra)} />
            {price.minimumApplied && <InfoRow label={t('Minimum fare applied')} value="" />}
            <Divider sx={{ my: 0.5 }} />
            <InfoRow label={t('Total')} value={formatEGP(price.total)} strong />
            <InfoRow label={t('Payment')} value={paid} />
          </Box>

          {(trip.photos?.pickup || trip.photos?.delivery) && (
            <Box component="section" sx={{ display: 'grid', gap: 1.5 }}>
              <SectionLabel>{t('Photos')}</SectionLabel>
              <Photo src={trip.photos.delivery} label={t('At delivery')} />
              <Photo src={trip.photos.pickup} label={t('Loaded at pickup')} />
            </Box>
          )}
        </>
      )}

      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 3 }}>
        {t('Booked {date}.', { date: formatDate(trip.createdAt) })}
      </Typography>
    </Page>
  );
}
