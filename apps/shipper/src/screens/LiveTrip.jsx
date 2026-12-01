import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, Divider, IconButton, LinearProgress, Typography } from '@mui/material';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import { BottomSheet, ConfirmDialog, EmptyState, Glass, InfoRow, Page, StatusSteps, TAB_BAR_HEIGHT, TempReading } from '@frostride/ui';
import { FitBounds, MapView, PlaceMarker, RouteLine, TruckMarker } from '@frostride/ui/map';
import { STEPS, api, formatDayTime, formatDuration, formatEGP, formatRange, formatTemp, formatTime, restOfPath, slicePath } from '@frostride/data';
import { useAction, useNow, useQuery } from '@frostride/data/react';
import { DriverRow, LoadSummary } from '../components/TripBits.jsx';

function etaText(trip) {
  switch (trip.status) {
    case 'accepted':
      return `At pickup in about ${formatDuration(trip.etaMinutes)}`;
    case 'at_pickup':
      return `Loading at ${trip.pickup.name}`;
    case 'on_road':
      return `Arrives in ${formatDuration(trip.etaMinutes)}, around ${formatTime(trip.etaAt)}`;
    default:
      return trip.statusLabel;
  }
}

function MapLayers({ trip, sheetH }) {
  const { route, approach, status, legKm, leg, position } = trip;
  const onRoad = status === 'on_road';
  const fit = useMemo(() => {
    if (status === 'accepted') return approach.points;
    if (status === 'at_pickup') return approach.points.slice(-6).concat(route.points.slice(0, 6));
    if (onRoad && position) return [[position.lat, position.lng], ...route.points.filter((_, i) => route.cum[i] >= legKm)];
    return route.points;
    // Refit only when the step changes, not on every position update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, trip.id]);

  return (
    <MapView label="Live map of your trip">
      {onRoad ? (
        <>
          <RouteLine points={slicePath(route.points, route.cum, legKm)} variant="done" />
          <RouteLine points={restOfPath(route.points, route.cum, legKm)} />
        </>
      ) : (
        <RouteLine points={route.points} />
      )}
      {status === 'accepted' && leg === 'approach' && <RouteLine points={restOfPath(approach.points, approach.cum, legKm)} variant="approach" />}
      <PlaceMarker position={route.points[0]} kind="pickup" title={`Pickup: ${trip.pickup.name}`} />
      <PlaceMarker position={route.points.at(-1)} kind="dropoff" title={`Drop-off: ${trip.dropoff.name}`} />
      {position && trip.live && <TruckMarker position={[position.lat, position.lng]} bearing={position.bearing} title={trip.driver ? `${trip.driver.name}, ${trip.driver.plate}` : 'Truck'} />}
      <FitBounds points={fit} fitKey={`${trip.id}|${status}|${Math.round(sheetH / 60)}`} padding={{ top: 90, bottom: sheetH + 24, left: 40, right: 40 }} maxZoom={14} />
    </MapView>
  );
}

function Searching({ trip, now, onCancel, cancelling }) {
  const slow = now - trip.createdAt > 30_000;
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

function OnTrip({ trip, onCancel, cancelling }) {
  const canCancel = trip.status === 'accepted' || trip.status === 'at_pickup' || trip.status === 'scheduled';
  const T = trip.tempPreset;
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <DriverRow driver={trip.driver} />
      {trip.status === 'scheduled' ? (
        <Box>
          <Typography variant="h4" component="h2">
            Truck booked
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Pickup {formatDayTime(trip.pickupAt)} at {trip.pickup.name}
          </Typography>
        </Box>
      ) : (
        <>
          <StatusSteps steps={STEPS} current={trip.status} />
          <Typography sx={{ fontWeight: 600 }} role="status">
            {etaText(trip)}
          </Typography>
          <TempReading
            value={formatTemp(trip.temperature)}
            rangeLabel={formatRange(T.min, T.max)}
            ok={trip.tempOk}
            label={trip.status === 'on_road' ? 'Cargo temperature' : 'Truck box temperature'}
          />
        </>
      )}
      <Divider />
      <LoadSummary trip={trip} />
      {canCancel && (
        <Button variant="text" onClick={onCancel} disabled={cancelling} sx={{ alignSelf: 'flex-start', color: 'text.secondary', px: 1 }}>
          Cancel trip
        </Button>
      )}
    </Box>
  );
}

function Finished({ trip }) {
  const navigate = useNavigate();
  const delivered = trip.status === 'delivered';
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box>
        <Typography variant="h3" component="h2">
          {delivered ? 'Delivered' : 'Booking cancelled'}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {delivered ? `${trip.dropoff.name}, ${formatDayTime(trip.times.deliveredAt)}` : 'You were not charged.'}
        </Typography>
      </Box>
      <LoadSummary trip={trip} />
      {delivered ? (
        <Button variant="contained" size="large" onClick={() => navigate(`/trips/${trip.id}`)}>
          View receipt
        </Button>
      ) : (
        <Button variant="contained" size="large" onClick={() => navigate('/')}>
          Book another truck
        </Button>
      )}
    </Box>
  );
}

export function LiveTrip() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const now = useNow(1000);
  const { data: trip, error } = useQuery(() => api.trip(id), [id, now]);
  const cancel = useAction(() => api.cancelTrip(id));
  const [sheetH, setSheetH] = useState(360);
  const [asking, setAsking] = useState(false);
  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate('/'));

  if (error) {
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
  else if (trip.status === 'delivered' || trip.status === 'cancelled') body = <Finished trip={trip} />;
  else body = <OnTrip trip={trip} onCancel={onCancel} cancelling={cancel.pending} />;

  const peek = (
    <Typography sx={{ fontWeight: 600, pb: 0.5 }} noWrap>
      {trip.live ? etaText(trip) : trip.statusLabel}
      {trip.live && trip.temperature != null ? ` · ${formatTemp(trip.temperature)}` : ''}
    </Typography>
  );

  return (
    <Box sx={{ position: 'absolute', inset: 0 }}>
      <MapLayers trip={trip} sheetH={sheetH} />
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
      <BottomSheet label="Trip status" bottom={TAB_BAR_HEIGHT} onHeight={setSheetH} peek={peek} maxHeight={`calc(100dvh - ${TAB_BAR_HEIGHT + 110}px)`}>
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
    </Box>
  );
}
