import { useState } from 'react';
import { Alert, Box, Button, Checkbox, FormControlLabel, IconButton, InputAdornment, TextField, Typography } from '@mui/material';
import CallOutlined from '@mui/icons-material/CallOutlined';
import NavigationOutlined from '@mui/icons-material/NavigationOutlined';
import { PhotoInput, colors } from '@frostride/ui';
import { cargoLabel, formatDuration, formatEGP } from '@frostride/data';

const STEP = {
  accepted: { stop: 'Pickup', button: 'Arrived at pickup' },
  at_pickup: { stop: 'Pickup', button: 'Loaded', photo: 'Loaded cargo', confirm: 'Confirm loaded' },
  on_road: { stop: 'Drop-off', button: 'Delivered', photo: 'Delivery', confirm: 'Confirm delivered' },
};

function navUrl(p) {
  return `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}&travelmode=driving`;
}

/** Temperature from the cooling unit's display. The sign button helps on phones without a minus key. */
function ReadingField({ value, onChange, negativeFirst }) {
  const [negative, setNegative] = useState(negativeFirst);
  const digits = value.replace('-', '');
  const emit = (neg, d) => onChange(d ? `${neg ? '-' : ''}${d}` : '');
  return (
    <TextField
      label="Temperature on the cooling unit"
      value={digits}
      onChange={(e) => emit(negative, e.target.value.replace(/[^\d.]/g, '').slice(0, 5))}
      // The keyboard's Done key closes the keyboard, so the Confirm button is in view.
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.querySelector('input')?.blur()}
      slotProps={{
        htmlInput: { inputMode: 'decimal', enterKeyHint: 'done', 'aria-label': 'Temperature in degrees Celsius' },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <Button size="small" variant="outlined" onClick={() => (setNegative(!negative), emit(!negative, digits))} aria-label={negative ? 'Below zero. Tap for above zero' : 'Above zero. Tap for below zero'} sx={{ minWidth: 40, px: 0 }}>
                {negative ? '−' : '+'}
              </Button>
            </InputAdornment>
          ),
          endAdornment: <InputAdornment position="end">°C</InputAdornment>,
        },
      }}
    />
  );
}

/**
 * The trip in progress. One large button moves it on:
 * Arrived at pickup, then Loaded (photo and temperature), then Delivered.
 */
export function TripCard({ trip, onArrived, onLoaded, onDelivered, onAbandon, busy, error }) {
  const [photoStep, setPhotoStep] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [reading, setReading] = useState('');
  const [cash, setCash] = useState(false);
  const step = STEP[trip.status];
  if (!step) return null;
  const place = trip.status === 'on_road' ? trip.dropoff : trip.pickup;
  const T = trip.tempPreset;
  const cashTrip = trip.paymentMethod === 'cash';

  if (photoStep === trip.status) {
    const delivering = trip.status === 'on_road';
    const ready = photo && reading !== '' && (!delivering || !cashTrip || cash);
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <Typography variant="h3" component="h2">
          {step.photo}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {delivering ? 'Photograph the pallets at the drop-off or the signed delivery note.' : 'Photograph the pallets inside the truck before you close the doors.'} Allowed {T.range}.
        </Typography>
        <PhotoInput value={photo} onChange={setPhoto} label="Open camera" name="trip-photo" />
        <ReadingField value={reading} onChange={setReading} negativeFirst={T.max < 0} />
        {delivering && cashTrip && (
          <FormControlLabel control={<Checkbox checked={cash} onChange={(e) => setCash(e.target.checked)} />} label={`I collected ${formatEGP(trip.price.total)} in cash`} />
        )}
        {error && <Alert severity="error">{error.message}</Alert>}
        <Button
          variant="contained"
          size="large"
          disabled={!ready || busy}
          onClick={async () => {
            const input = { photo, temperature: Number(reading), ...(delivering ? { cashCollected: cash } : {}) };
            const ok = await (delivering ? onDelivered(input) : onLoaded(input));
            if (ok) {
              setPhotoStep(null);
              setPhoto(null);
              setReading('');
              setCash(false);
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
    trip.status === 'accepted' && trip.remainingKm != null
      ? `${Math.max(1, Math.round(trip.remainingKm))} km away · about ${formatDuration(trip.etaMinutes)}`
      : trip.status === 'on_road' && trip.remainingKm != null
        ? `${Math.round(trip.remainingKm)} km to go · about ${formatDuration(trip.etaMinutes)}`
        : trip.status === 'at_pickup'
          ? 'Load the cargo, then take a photo'
          : place.detail || '';

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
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
        {trip.status !== 'at_pickup' && (
          <Button component="a" href={navUrl(place)} target="_blank" rel="noopener" variant="outlined" startIcon={<NavigationOutlined />} sx={{ flexShrink: 0 }}>
            Navigate
          </Button>
        )}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600 }} noWrap>
            {trip.shipper?.name}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {T.label} {T.range} · {trip.pallets} pallets · {cargoLabel(trip.cargo)}
          </Typography>
        </Box>
        {trip.shipper?.phone && (
          <IconButton component="a" href={`tel:${trip.shipper.phone}`} aria-label={`Call ${trip.shipper.name}`} sx={{ width: 48, height: 48, bgcolor: colors.ice, color: 'primary.main' }}>
            <CallOutlined />
          </IconButton>
        )}
      </Box>

      {trip.notes && (
        <Box sx={{ px: 1.5, py: 1, borderRadius: '12px', bgcolor: colors.ice }}>
          <Typography variant="body2">
            <Box component="span" sx={{ fontWeight: 600 }}>
              Note:{' '}
            </Box>
            {trip.notes}
          </Typography>
        </Box>
      )}

      {cashTrip && trip.status === 'on_road' && (
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          Collect {formatEGP(trip.price.total)} in cash at delivery.
        </Typography>
      )}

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
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {trip.ref} · You earn {formatEGP(trip.pay)}
        </Typography>
        {trip.status !== 'on_road' && (
          <Button size="small" onClick={onAbandon} disabled={busy} sx={{ color: 'text.secondary' }}>
            Can't do this trip
          </Button>
        )}
      </Box>
    </Box>
  );
}
