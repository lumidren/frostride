import { useState } from 'react';
import { Alert, Box, Button, IconButton, Typography } from '@mui/material';
import CallOutlined from '@mui/icons-material/CallOutlined';
import { PhotoInput, TempReading, colors } from '@frostride/ui';
import { cargoLabel, formatDuration, formatEGP, formatRange, formatTemp } from '@frostride/data';

const STEP = {
  accepted: { stop: 'Pickup', button: 'Arrived at pickup' },
  at_pickup: { stop: 'Pickup', button: 'Loaded', photo: 'Take a photo of the loaded cargo', confirm: 'Confirm loaded' },
  on_road: { stop: 'Drop-off', button: 'Delivered', photo: 'Take a photo at delivery', confirm: 'Confirm delivered' },
};

/**
 * The trip in progress. One large button moves it on:
 * Arrived at pickup, then Loaded (with a photo), then Delivered (with a photo).
 */
export function TripCard({ trip, onArrived, onLoaded, onDelivered, busy, error }) {
  const [photoStep, setPhotoStep] = useState(null);
  const [photo, setPhoto] = useState(null);
  const step = STEP[trip.status];
  if (!step) return null;
  const place = trip.status === 'on_road' ? trip.dropoff : trip.pickup;
  const T = trip.tempPreset;

  if (photoStep === trip.status) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Typography variant="h3" component="h2">
          {step.photo}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {trip.status === 'at_pickup' ? 'Show the pallets inside the truck before you close the doors.' : 'Show the pallets at the drop-off, or the signed delivery note.'}
        </Typography>
        <PhotoInput value={photo} onChange={setPhoto} label="Open camera" name="trip-photo" />
        {error && <Alert severity="error">{error.message}</Alert>}
        <Button
          variant="contained"
          size="large"
          disabled={!photo || busy}
          onClick={async () => {
            const ok = await (trip.status === 'at_pickup' ? onLoaded(photo) : onDelivered(photo));
            if (ok) {
              setPhotoStep(null);
              setPhoto(null);
            }
          }}
        >
          {busy ? 'Saving…' : step.confirm}
        </Button>
        <Button variant="text" onClick={() => setPhotoStep(null)} disabled={busy}>
          Back
        </Button>
      </Box>
    );
  }

  const eta =
    trip.status === 'accepted'
      ? `${Math.max(1, Math.round(trip.remainingKm))} km away · about ${formatDuration(trip.etaMinutes)}`
      : trip.status === 'on_road'
        ? `${Math.round(trip.remainingKm)} km to go · about ${formatDuration(trip.etaMinutes)}`
        : 'Load the cargo, then take a photo';

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {step.stop}
        </Typography>
        <Typography variant="h3" component="h2">
          {place.name}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {eta}
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600 }} noWrap>
            {trip.shipper.name}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }} noWrap>
            {T.label} {T.range} · {trip.pallets} pallets · {cargoLabel(trip.cargo)}
          </Typography>
        </Box>
        <IconButton component="a" href={`tel:${trip.shipper.phone}`} aria-label={`Call ${trip.shipper.name}`} sx={{ width: 48, height: 48, bgcolor: colors.ice, color: 'primary.main' }}>
          <CallOutlined />
        </IconButton>
      </Box>

      <TempReading value={formatTemp(trip.temperature)} rangeLabel={formatRange(T.min, T.max)} ok={trip.tempOk} label={trip.status === 'on_road' ? 'Cargo temperature' : 'Box temperature'} />

      {error && <Alert severity="error">{error.message}</Alert>}

      <Button
        variant="contained"
        size="large"
        disabled={busy}
        onClick={() => (trip.status === 'accepted' ? onArrived() : setPhotoStep(trip.status))}
        sx={{ minHeight: 60, fontSize: '1.125rem' }}
      >
        {busy ? 'Saving…' : step.button}
      </Button>
      <Typography variant="caption" sx={{ color: 'text.secondary', textAlign: 'center' }}>
        {trip.ref} · You earn {formatEGP(trip.pay)}
      </Typography>
    </Box>
  );
}
