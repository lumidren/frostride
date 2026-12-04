import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, Divider, IconButton, LinearProgress, Snackbar, Typography } from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import IosShareRounded from '@mui/icons-material/IosShareRounded';
import { BottomSheet, ConfirmDialog, EmptyState, Glass, InfoRow, Page, StatusSteps, TAB_BAR_HEIGHT, TempReading } from '@frostride/ui';
import { MapView, TripLayers } from '@frostride/ui/map';
import { api, formatDayTime, formatDuration, formatEGP, formatRange, formatTemp, formatTime, statusLabel, stepsLabelled, t, tempLabel } from '@frostride/data';
import { useAction, useNow, useQuery } from '@frostride/data/react';
import { DriverRow, LoadSummary } from '../components/TripBits.jsx';

export function etaText(trip) {
  switch (trip.status) {
    case 'accepted':
      return trip.etaMinutes != null ? t('At pickup in about {time}', { time: formatDuration(trip.etaMinutes) }) : t('Driving to the pickup');
    case 'at_pickup':
      return t('Loading at {place}', { place: trip.pickup.name });
    case 'on_road':
      return trip.etaMinutes != null ? t('Arrives in about {time}, around {clock}', { time: formatDuration(trip.etaMinutes), clock: formatTime(trip.etaAt) }) : t('On the way to the drop-off');
    default:
      return statusLabel(trip.status);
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
        label={trip.status === 'on_road' ? t('Cargo temperature') : t('Truck box temperature')}
      />
    );
  }
  const r = trip.lastReading;
  return (
    <Box sx={{ px: 1.5, py: 1.25, borderRadius: '12px', bgcolor: 'action.selected' }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>
        {r
          ? r.source === 'driver'
            ? t('{temp} when the driver loaded', { temp: formatTemp(r.value) })
            : t('{temp} when last reported', { temp: formatTemp(r.value) })
          : t('Kept {temp}, {range}', { temp: tempLabel(trip.temp).toLowerCase(), range: formatRange(T.min, T.max) })}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {r ? t('Read at {time}. This truck has no live sensor.', { time: formatTime(r.at) }) : t('The driver records the temperature when loading and at delivery.')}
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
          {t('Finding a truck…')}
        </Typography>
        <LinearProgress sx={{ mt: 1.5 }} aria-label={t('Finding a truck')} />
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 1 }}>
          {slow ? t('Still looking. Trucks near your pickup are busy right now.') : t('Reefer trucks near your pickup can see your load now.')}
        </Typography>
      </Box>
      <Divider />
      <LoadSummary trip={trip} />
      <InfoRow label={t('Price')} value={formatEGP(trip.price.total)} strong />
      <Button variant="outlined" onClick={onCancel} disabled={cancelling}>
        {t('Cancel booking')}
      </Button>
    </Box>
  );
}

function Scheduled({ trip, onCancel, cancelling }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box>
        <Typography variant="h3" component="h2">
          {t('Pickup {time}', { time: formatDayTime(trip.pickupAt) })}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('We start finding your truck 90 minutes before pickup and text you when one accepts.')}
        </Typography>
      </Box>
      <Divider />
      <LoadSummary trip={trip} />
      <InfoRow label={t('Price')} value={formatEGP(trip.price.total)} strong />
      <Button variant="outlined" onClick={onCancel} disabled={cancelling}>
        {t('Cancel booking')}
      </Button>
    </Box>
  );
}

function OnTrip({ trip, onCancel, cancelling, onShare }) {
  const canCancel = trip.status === 'accepted' || trip.status === 'at_pickup';
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <DriverRow driver={trip.driver} />
      <StatusSteps steps={stepsLabelled()} current={trip.status} />
      <Typography sx={{ fontWeight: 600 }} role="status">
        {etaText(trip)}
      </Typography>
      {!trip.position && <Typography variant="body2" sx={{ color: 'text.secondary', mt: -1 }}>{t("Waiting for the truck's location…")}</Typography>}
      <TripTemperature trip={trip} />
      <Divider />
      <LoadSummary trip={trip} />
      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
        <Button variant="text" startIcon={<IosShareRounded />} onClick={onShare} sx={{ px: 1 }}>
          {t('Share tracking link')}
        </Button>
        {canCancel && (
          <Button variant="text" onClick={onCancel} disabled={cancelling} sx={{ color: 'text.secondary', px: 1 }}>
            {t('Cancel trip')}
          </Button>
        )}
      </Box>
    </Box>
  );
}

function Finished({ trip }) {
  const navigate = useNavigate();
  const text = {
    delivered: [t('Delivered'), trip.times.deliveredAt ? t('{a}, {b}', { a: trip.dropoff.name, b: formatDayTime(trip.times.deliveredAt) }) : trip.dropoff.name],
    cancelled: [t('Booking cancelled'), t('You were not charged.')],
    expired: [t('No truck was free'), t('No driver near your pickup took this load in time. Booking again a little later often works.')],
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
          {t('View receipt')}
        </Button>
      ) : (
        <Button variant="contained" size="large" onClick={() => navigate('/')}>
          {t('Book a truck')}
        </Button>
      )}
    </Box>
  );
}

export async function shareLink(trip) {
  const data = { title: `Frostride ${trip.ref}`, text: t('Follow the truck to {place}', { place: trip.dropoff.name }), url: trip.shareUrl };
  if (navigator.share) {
    try {
      await navigator.share(data);
      return null;
    } catch (err) {
      if (err?.name === 'AbortError') return null;
    }
  }
  await navigator.clipboard?.writeText(trip.shareUrl);
  return t('Tracking link copied. Send it to whoever receives the cargo.');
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
      <Page title={t('Trip')} onBack={() => navigate('/trips')}>
        <EmptyState title={t('Trip not found')}>{t('It may have been removed.')}</EmptyState>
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
      {trip.live ? etaText(trip) : statusLabel(trip.status)}
      {trip.live && trip.temperature != null ? ` · ${formatTemp(trip.temperature)}` : ''}
    </Typography>
  );

  return (
    <Box sx={{ position: 'absolute', inset: 0 }}>
      <MapView label={t('Live map of your trip')}>
        <TripLayers trip={trip} padding={{ top: 90, bottom: sheetH + 24, left: 40, right: 40 }} />
      </MapView>
      <Glass radius={999} sx={{ position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 26px)', left: 12, zIndex: 16 }}>
        <IconButton aria-label={t('Back')} onClick={goBack} sx={{ width: 44, height: 44 }}>
          <ArrowBackRounded className="fr-flip" />
        </IconButton>
      </Glass>
      <Glass radius={999} sx={{ position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 30px)', left: 66, zIndex: 16, px: 1.5, py: 0.5 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {trip.ref}
        </Typography>
      </Glass>
      <BottomSheet label={t('Trip status')} bottom={TAB_BAR_HEIGHT} onHeight={setSheetH} peek={peek} maxHeight={`calc(var(--fr-vh) - ${TAB_BAR_HEIGHT + 110}px)`}>
        {cancel.error && (
          <Alert severity="error" sx={{ mb: 1.5 }}>
            {cancel.error.message}
          </Alert>
        )}
        {body}
      </BottomSheet>
      <ConfirmDialog
        open={asking}
        title={trip.driver ? t('Cancel this trip?') : t('Cancel this booking?')}
        confirmLabel={trip.driver ? t('Cancel trip') : t('Cancel booking')}
        cancelLabel={t('Keep it')}
        busy={cancel.pending}
        onConfirm={confirmCancel}
        onClose={() => setAsking(false)}
      >
        {trip.driver ? t('{name} will be told straight away.', { name: trip.driver.name }) : t('Drivers will stop seeing this load.')}
      </ConfirmDialog>
      <Snackbar open={Boolean(toast)} autoHideDuration={4000} onClose={() => setToast('')} message={toast} />
    </Box>
  );
}
