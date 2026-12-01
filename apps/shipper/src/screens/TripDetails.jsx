import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { Box, Button, Divider, GlobalStyles, Typography } from '@mui/material';
import PictureAsPdfOutlined from '@mui/icons-material/PictureAsPdfOutlined';
import { EmptyState, InfoRow, Logo, Page, SectionLabel, colors } from '@frostride/ui';
import { FitBounds, MapView, PlaceMarker, RouteLine } from '@frostride/ui/map';
import { api, cargoLabel, formatDate, formatDayTime, formatEGP, formatRange, formatTemp, readingSourceLabel } from '@frostride/data';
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
        No temperature readings were recorded for this trip.
      </Typography>
    );
  }
  const ok = s.inRange;
  return (
    <Box sx={{ px: 1.5, py: 1.25, borderRadius: '12px', bgcolor: ok ? colors.ice : colors.dangerSoft }}>
      <Typography variant="body2" sx={{ fontWeight: 600, color: ok ? colors.primaryDark : colors.danger }}>
        {ok ? 'Temperature stayed in range' : s.outMinutes < 1 ? 'Out of range for less than a minute' : `Out of range for about ${s.outMinutes} min`}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {s.readings} {s.readings === 1 ? 'reading' : 'readings'} between {formatTemp(s.min)} and {formatTemp(s.max)}. Allowed {formatRange(T.min, T.max)}.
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
      <Page title="Receipt" onBack={() => navigate('/trips')}>
        <EmptyState title="Trip not found" />
      </Page>
    );
  }
  if (!trip) return <Page title="Receipt" onBack={() => navigate('/trips')} />;
  if (!['delivered', 'cancelled', 'expired'].includes(trip.status)) return <Navigate to={`/trip/${trip.id}`} replace />;

  const delivered = trip.status === 'delivered';
  const { price } = trip;
  const paid = trip.paymentMethod === 'cash' ? 'Paid in cash to the driver' : trip.invoicePaidAt ? `Invoice paid ${formatDate(trip.invoicePaidAt)}` : 'On your company invoice';

  return (
    <Page
      title={delivered ? 'Receipt' : trip.status === 'expired' ? 'No truck found' : 'Cancelled booking'}
      onBack={() => navigate('/trips')}
      action={
        delivered ? (
          <Button size="small" className="no-print" startIcon={<PictureAsPdfOutlined />} onClick={() => window.print()}>
            Save PDF
          </Button>
        ) : null
      }
    >
      {PRINT}
      <Box sx={{ display: 'none', '@media print': { display: 'block', mb: 2 } }}>
        <Logo size={28} />
      </Box>

      <Box sx={{ position: 'relative', height: 168, borderRadius: '14px', overflow: 'hidden', border: `1px solid ${colors.line}`, mb: 2 }}>
        <MapView interactive={false} label="Route map">
          <RouteLine points={trip.route.points} />
          <PlaceMarker position={trip.route.points[0]} kind="pickup" />
          <PlaceMarker position={trip.route.points.at(-1)} kind="dropoff" />
          <FitBounds points={trip.route.points} fitKey={trip.id} padding={{ top: 24, bottom: 24, left: 24, right: 24 }} />
        </MapView>
      </Box>

      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 0.5 }}>
        <Typography variant="h2" component="p">
          {delivered ? formatEGP(price.total) : 'No charge'}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 600 }}>
          {trip.ref}
        </Typography>
      </Box>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
        {delivered ? `Delivered ${formatDayTime(trip.times.deliveredAt)}` : trip.status === 'expired' ? `No truck took it, ${formatDayTime(trip.expiredAt)}` : `Cancelled ${formatDayTime(trip.cancelledAt)}`} · {me.name}
      </Typography>

      <Box component="section" sx={{ mb: 2.5 }}>
        <SectionLabel>Route</SectionLabel>
        <InfoRow label="Pickup" value={trip.pickup.name} />
        {delivered && <InfoRow label="Picked up" value={formatDayTime(trip.times.loadedAt)} />}
        <InfoRow label="Drop-off" value={trip.dropoff.name} />
        {delivered && <InfoRow label="Delivered" value={formatDayTime(trip.times.deliveredAt)} />}
        <InfoRow label="Distance" value={`${Math.round(trip.distanceKm)} km`} />
      </Box>

      <Box component="section" sx={{ mb: 2.5 }}>
        <SectionLabel>Load</SectionLabel>
        <InfoRow label="Cargo" value={cargoLabel(trip.cargo)} />
        <InfoRow label="Pallets" value={trip.pallets} />
        <InfoRow label="Temperature" value={`${trip.tempPreset.label}, ${trip.tempPreset.range}`} />
        {trip.driver && <InfoRow label="Driver" value={`${trip.driver.name} · ${trip.driver.plate}`} />}
        {trip.notes && <InfoRow label="Note" value={trip.notes} />}
      </Box>

      {delivered && (
        <>
          <Box component="section" sx={{ mb: 2.5 }}>
            <SectionLabel>Temperature</SectionLabel>
            {trip.readings.pickup != null && <InfoRow label="At loading" value={formatTemp(trip.readings.pickup)} />}
            {trip.readings.delivery != null && <InfoRow label="At delivery" value={formatTemp(trip.readings.delivery)} />}
            <Box sx={{ mt: 1 }}>
              <TempLine trip={trip} />
            </Box>
          </Box>

          <Box component="section" sx={{ mb: 2.5 }}>
            <SectionLabel>Charges</SectionLabel>
            <InfoRow label={`Distance, ${Math.round(trip.distanceKm)} km`} value={formatEGP(price.base)} />
            <InfoRow label={`${trip.tempPreset.label} extra`} value={formatEGP(price.extra)} />
            {price.minimumApplied && <InfoRow label="Minimum fare applied" value="" />}
            <Divider sx={{ my: 0.5 }} />
            <InfoRow label="Total" value={formatEGP(price.total)} strong />
            <InfoRow label="Payment" value={paid} />
          </Box>

          {(trip.photos?.pickup || trip.photos?.delivery) && (
            <Box component="section" sx={{ display: 'grid', gap: 1.5 }}>
              <SectionLabel>Photos</SectionLabel>
              <Photo src={trip.photos.delivery} label="At delivery" />
              <Photo src={trip.photos.pickup} label="Loaded at pickup" />
            </Box>
          )}
        </>
      )}

      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 3 }}>
        Booked {formatDate(trip.createdAt)}.
      </Typography>
    </Page>
  );
}
