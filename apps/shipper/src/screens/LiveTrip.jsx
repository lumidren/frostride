import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, Divider, IconButton, LinearProgress, Snackbar, Typography } from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import IosShareRounded from '@mui/icons-material/IosShareRounded';
import { BottomSheet, ConfirmDialog, EmptyState, Glass, InfoRow, Page, StatusSteps, TAB_BAR_HEIGHT, TempReading } from '@frostride/ui';
import { MapView, TripLayers } from '@frostride/ui/map';
import { STEPS, api, formatDayTime, formatDuration, formatEGP, formatRange, formatTemp, formatTime } from '@frostride/data';
import { useAction, useNow, useQuery } from '@frostride/data/react';
import { DriverRow, LoadSummary } from '../components/TripBits.jsx';

export function etaText(trip) {
  switch (trip.status) {
    case 'accepted':
      return trip.etaMinutes != null ? `At pickup in about ${formatDuration(trip.etaMinutes)}` : 'Driving to the pickup';
    case 'at_pickup':
      return `Loading at ${trip.pickup.name}`;
    case 'on_road':
      return trip.etaMinutes != null ? `Arrives in about ${formatDuration(trip.etaMinutes)}, around ${formatTime(trip.etaAt)}` : 'On the way to the drop-off';
    default:
      return trip.statusLabel;
  }
}

/** Live reading when a sensor reports; otherwise the driver's last reading. */
export function TripTemperature({ trip }) {
  const T = trip.tempPreset;
  if (trip.temperature != null) {
    return (
      <TempReading
        value={formatTemp(trip.temperature)}
        rangeLabel={formatRange(T.min, T.max)}
        ok={trip.tempOk}
        label={trip.status === 'on_road' ? 'Cargo temperature' : 'Truck box temperature'}
      />
    );
  }
  const r = trip.lastReading;
  return (
    <Box sx={{ px: 1.5, py: 1.25, borderRadius: '12px', bgcolor: 'action.selected' }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {r ? `${formatTemp(r.value)} when ${r.source === 'driver' ? 'the driver loaded' : 'last reported'}` : `Kept ${T.label.toLowerCase()}, ${formatRange(T.min, T.max)}`}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {r ? `Read at ${formatTime(r.at)}. This truck has no live sensor.` : 'The driver records the temperature when loading and at delivery.'}
      </Typography>
    </Box>
  );
}

function Searching({ trip, now, onCancel, cancelling }) {
  const slow = now - (trip.createdAt ?? now) > 3 * 60_000;
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box>
        <Typography variant="h3" component="h2">
          Finding a truck…
        </Typography>
        <LinearProgress sx={{ mt: 1.5 }} aria-label="Finding a truck" />
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
          {slow ? 'Still looking. Trucks near your pickup are busy right now.' : 'Reefer trucks near your pickup can see your load now.'}
        </Typography>
      </Box>
      <Divider />
      <LoadSummary trip={trip} />
      <InfoRow label="Price" value={formatEGP(trip.price.total)} strong />
      <Button variant="outlined" onClick={onCancel} disabled={cancelling}>
        Cancel booking
      </Button>
    </Box>
  );
}

function Scheduled({ trip, onCancel, cancelling }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box>
        <Typography variant="h3" component="h2">
          Pickup {formatDayTime(trip.pickupAt)}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          We start finding your truck 90 minutes before pickup and text you when one accepts.
        </Typography>
      </Box>
      <Divider />
      <LoadSummary trip={trip} />
      <InfoRow label="Price" value={formatEGP(trip.price.total)} strong />
      <Button variant="outlined" onClick={onCancel} disabled={cancelling}>
        Cancel booking
      </Button>
    </Box>
  );
}

function OnTrip({ trip, onCancel, cancelling, onShare }) {
  const canCancel = trip.status === 'accepted' || trip.status === 'at_pickup';
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <DriverRow driver={trip.driver} />
      <StatusSteps steps={STEPS} current={trip.status} />
      <Typography sx={{ fontWeight: 600 }} role="status">
        {etaText(trip)}
      </Typography>
      {!trip.position && <Typography variant="body2" sx={{ color: 'text.secondary', mt: -1 }}>Waiting for the truck's location…</Typography>}
      <TripTemperature trip={trip} />
      <Divider />
      <LoadSummary trip={trip} />
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
        <Button variant="text" startIcon={<IosShareRounded />} onClick={onShare} sx={{ px: 1 }}>
          Share tracking link
        </Button>
        {canCancel && (
          <Button variant="text" onClick={onCancel} disabled={cancelling} sx={{ color: 'text.secondary', px: 1 }}>
            Cancel trip
          </Button>
        )}
      </Box>
    </Box>
  );
}

function Finished({ trip }) {
  const navigate = useNavigate();
  const text = {
    delivered: ['Delivered', `${trip.dropoff.name}, ${trip.times.deliveredAt ? formatDayTime(trip.times.deliveredAt) : ''}`],
    cancelled: ['Booking cancelled', 'You were not charged.'],
    expired: ['No truck was free', 'No driver near your pickup took this load in time. Booking again a little later often works.'],
  }[trip.status];
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box>
        <Typography variant="h3" component="h2">
          {text[0]}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {text[1]}
        </Typography>
      </Box>
      <LoadSummary trip={trip} />
      {trip.status === 'delivered' ? (
        <Button variant="contained" size="large" onClick={() => navigate(`/trips/${trip.id}`)}>
          View receipt
        </Button>
      ) : (
        <Button variant="contained" size="large" onClick={() => navigate('/')}>
          Book a truck
        </Button>
      )}
    </Box>
  );
}

export async function shareLink(trip) {
  const data = { title: `Frostride ${trip.ref}`, text: `Follow the truck to ${trip.dropoff.name}`, url: trip.shareUrl };
  if (navigator.share) {
    try {
      await navigator.share(data);
      return null;
    } catch (err) {
      if (err?.name === 'AbortError') return null;
    }
  }
  await navigator.clipboard?.writeText(trip.shareUrl);
  return 'Tracking link copied. Send it to whoever receives the cargo.';
}

export function LiveTrip() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const now = useNow(30_000);
  const { data: trip, error, reload } = useQuery(() => api.trip(id), [id], { refreshMs: 15_000 });
  const cancel = useAction(() => api.cancelTrip(id).finally(reload));
  const [sheetH, setSheetH] = useState(360);
  const [asking, setAsking] = useState(false);
  const [toast, setToast] = useState('');
  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate('/'));

  if (error && !trip) {
    return (
      <Page title="Trip" onBack={() => navigate('/trips')}>
        <EmptyState title="Trip not found">It may have been removed.</EmptyState>
      </Page>
    );
  }
  if (!trip) return null;

  const onCancel = () => {
    cancel.setError(null);
    setAsking(true);
  };
  const confirmCancel = () =>
    cancel
      .run()
      .catch(() => {})
      .finally(() => setAsking(false));

  let body;
  if (trip.status === 'searching') body = <Searching trip={trip} now={now} onCancel={onCancel} cancelling={cancel.pending} />;
  else if (trip.status === 'scheduled') body = <Scheduled trip={trip} onCancel={onCancel} cancelling={cancel.pending} />;
  else if (trip.live) body = <OnTrip trip={trip} onCancel={onCancel} cancelling={cancel.pending} onShare={async () => setToast((await shareLink(trip)) ?? '')} />;
  else body = <Finished trip={trip} />;

  const peek = (
    <Typography sx={{ fontWeight: 600, pb: 0.5 }} noWrap>
      {trip.live ? etaText(trip) : trip.statusLabel}
      {trip.live && trip.temperature != null ? ` · ${formatTemp(trip.temperature)}` : ''}
    </Typography>
  );

  return (
    <Box sx={{ position: 'absolute', inset: 0 }}>
      <MapView label="Live map of your trip">
        <TripLayers trip={trip} padding={{ top: 90, bottom: sheetH + 24, left: 40, right: 40 }} />
      </MapView>
      <Glass radius={999} sx={{ position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 26px)', left: 12, zIndex: 16 }}>
        <IconButton aria-label="Back" onClick={goBack} sx={{ width: 44, height: 44 }}>
          <ArrowBackRounded />
        </IconButton>
      </Glass>
      <Glass radius={999} sx={{ position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 30px)', left: 66, zIndex: 16, px: 1.5, py: 0.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {trip.ref}
        </Typography>
      </Glass>
      <BottomSheet label="Trip status" bottom={TAB_BAR_HEIGHT} onHeight={setSheetH} peek={peek} maxHeight={`calc(var(--fr-vh) - ${TAB_BAR_HEIGHT + 110}px)`}>
        {cancel.error && (
          <Alert severity="error" sx={{ mb: 1.5 }}>
            {cancel.error.message}
          </Alert>
        )}
        {body}
      </BottomSheet>
      <ConfirmDialog
        open={asking}
        title={trip.driver ? 'Cancel this trip?' : 'Cancel this booking?'}
        confirmLabel={trip.driver ? 'Cancel trip' : 'Cancel booking'}
        cancelLabel="Keep it"
        busy={cancel.pending}
        onConfirm={confirmCancel}
        onClose={() => setAsking(false)}
      >
        {trip.driver ? `${trip.driver.name} will be told straight away.` : 'Drivers will stop seeing this load.'}
      </ConfirmDialog>
      <Snackbar open={Boolean(toast)} autoHideDuration={4000} onClose={() => setToast('')} message={toast} />
    </Box>
  );
}
