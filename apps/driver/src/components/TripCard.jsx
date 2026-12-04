import { useState } from 'react';
import { Alert, Box, Button, Checkbox, FormControlLabel, IconButton, InputAdornment, TextField, Typography } from '@mui/material';
import CallOutlined from '@mui/icons-material/CallOutlined';
import NavigationOutlined from '@mui/icons-material/NavigationOutlined';
import { PhotoInput, colors } from '@frostride/ui';
import { cargoLabel, formatDuration, formatEGP, ltr, t, tempLabel, tempRange } from '@frostride/data';

/** The texts for each step of the trip, in the app's language. */
function stepFor(status) {
  if (status === 'accepted') return { stop: t('Pickup'), button: t('Arrived at pickup') };
  if (status === 'at_pickup') return { stop: t('Pickup'), button: t('Loaded'), photo: t('Loaded cargo'), confirm: t('Confirm loaded') };
  if (status === 'on_road') return { stop: t('Drop-off'), button: t('Delivered'), photo: t('Delivery'), confirm: t('Confirm delivered') };
  return null;
}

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
      label={t('Temperature on the cooling unit')}
      value={digits}
      onChange={(e) => emit(negative, e.target.value.replace(/[^\d.]/g, '').slice(0, 5))}
      // The keyboard's Done key closes the keyboard, so the Confirm button is in view.
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.querySelector('input')?.blur()}
      slotProps={{
        htmlInput: { inputMode: 'decimal', enterKeyHint: 'done', dir: 'ltr', 'aria-label': t('Temperature in degrees Celsius') },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <Button size="small" variant="outlined" onClick={() => (setNegative(!negative), emit(!negative, digits))} aria-label={negative ? t('Below zero. Tap for above zero') : t('Above zero. Tap for below zero')} sx={{ minWidth: 40, px: 0 }}>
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
  const step = stepFor(trip.status);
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
          {delivering ? t('Photograph the pallets at the drop-off or the signed delivery note.') : t('Photograph the pallets inside the truck before you close the doors.')}{' '}
          {t('Allowed {range}', { range: tempRange(T) })}.
        </Typography>
        <PhotoInput value={photo} onChange={setPhoto} label={t('Open camera')} name="trip-photo" />
        <ReadingField value={reading} onChange={setReading} negativeFirst={T.max < 0} />
        {delivering && cashTrip && (
          <FormControlLabel control={<Checkbox checked={cash} onChange={(e) => setCash(e.target.checked)} />} label={t('I collected {amount} in cash', { amount: formatEGP(trip.price.total) })} />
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
          {busy ? t('Saving…') : step.confirm}
        </Button>
        <Button variant="text" onClick={() => setPhotoStep(null)} disabled={busy}>
          {t('Back')}
        </Button>
      </Box>
    );
  }

  const eta =
    trip.status === 'accepted' && trip.remainingKm != null
      ? t('{km} km away · about {time}', { km: Math.max(1, Math.round(trip.remainingKm)), time: formatDuration(trip.etaMinutes) })
      : trip.status === 'on_road' && trip.remainingKm != null
        ? t('{km} km to go · about {time}', { km: Math.round(trip.remainingKm), time: formatDuration(trip.etaMinutes) })
        : trip.status === 'at_pickup'
          ? t('Load the cargo, then take a photo')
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
            {t('Navigate')}
          </Button>
        )}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600 }} noWrap>
            {trip.shipper?.name}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {tempLabel(T)} {tempRange(T)} · {t('{n} pallets', { n: trip.pallets })} · {cargoLabel(trip.cargo)}
          </Typography>
        </Box>
        {trip.shipper?.phone && (
          <IconButton component="a" href={`tel:${trip.shipper.phone}`} aria-label={t('Call {name}', { name: trip.shipper.name })} sx={{ width: 48, height: 48, bgcolor: colors.ice, color: 'primary.main' }}>
            <CallOutlined />
          </IconButton>
        )}
      </Box>

      {trip.notes && (
        <Box sx={{ px: 1.5, py: 1, borderRadius: '12px', bgcolor: colors.ice }}>
          <Typography variant="body2">
            <Box component="span" sx={{ fontWeight: 600 }}>
              {t('Note:')}{' '}
            </Box>
            {trip.notes}
          </Typography>
        </Box>
      )}

      {cashTrip && trip.status === 'on_road' && (
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {t('Collect {amount} in cash at delivery.', { amount: formatEGP(trip.price.total) })}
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
        {busy ? t('Saving…') : step.button}
      </Button>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('{ref} · You earn {pay}', { ref: ltr(trip.ref), pay: formatEGP(trip.pay) })}
        </Typography>
        {trip.status !== 'on_road' && (
          <Button size="small" onClick={onAbandon} disabled={busy} sx={{ color: 'text.secondary' }}>
            {t("Can't do this trip")}
          </Button>
        )}
      </Box>
    </Box>
  );
}
