import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, ButtonBase, MenuItem, TextField, Typography } from '@mui/material';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { BottomSheet, ChoiceChips, CountStepper, Glass, LiveDot, TAB_BAR_HEIGHT, colors } from '@frostride/ui';
import { FitBounds, MapView, PlaceMarker, RouteLine } from '@frostride/ui/map';
import { CARGO_TYPES, MAX_PALLETS, TEMP_IDS, api, cargoLabel, formatDuration, formatEGP, statusLabel, t, tempLabel, tempRange } from '@frostride/data';
import { useAction, useQuery } from '@frostride/data/react';
import { useSession } from '../session.jsx';
import { PlacePicker } from '../components/PlacePicker.jsx';
import { RouteFields } from '../components/RouteFields.jsx';

// Built at render, once the language is known.
const tempOptions = () => TEMP_IDS.map((id) => ({ value: id, label: tempLabel(id), hint: tempRange(id) }));

function toLocalInput(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// A random id for one booking. Sent again with a retry, it lets the server answer
// with the trip it already made instead of booking a second truck. Built from
// getRandomValues because randomUUID is missing on plain-http test servers.
function newRequestId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

function tomorrowAt7() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(7, 0, 0, 0);
  return d.getTime();
}

function ActiveTripBanner({ active }) {
  const navigate = useNavigate();
  if (!active.length) return null;
  const trip = active[0];
  return (
    <Glass
      component={ButtonBase}
      onClick={() => navigate(`/trip/${trip.id}`)}
      sx={{ position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 26px)', left: 12, right: 12, zIndex: 16, px: 2, py: 1.25, display: 'flex', alignItems: 'center', gap: 1.25, justifyContent: 'flex-start', textAlign: 'start' }}
    >
      <LiveDot />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontWeight: 600 }}>
          {t('Trip to {place}', { place: trip.dropoff.name })}
        </Typography>
        <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>
          {statusLabel(trip.status)}
          {active.length > 1 ? ` · ${t('{n} more in Trips', { n: active.length - 1 })}` : ''}
        </Typography>
      </Box>
      <ChevronRightRounded className="fr-flip" sx={{ color: 'text.secondary' }} />
    </Glass>
  );
}

export function Book() {
  const { me, refresh } = useSession();
  const navigate = useNavigate();
  const [pickup, setPickup] = useState(() => me.address ?? null);
  const [dropoff, setDropoff] = useState(null);
  const [cargo, setCargo] = useState('dairy');
  const [pallets, setPallets] = useState(6);
  const [temp, setTemp] = useState('chilled');
  const [when, setWhen] = useState('now');
  const [laterAt, setLaterAt] = useState(() => toLocalInput(tomorrowAt7()));
  const [payment, setPayment] = useState(me.invoiceEnabled ? 'invoice' : 'cash');
  const [notes, setNotes] = useState('');
  const [picking, setPicking] = useState(null);
  const [sheetH, setSheetH] = useState(420);

  const key = (p) => (p ? `${p.lat},${p.lng}` : '');
  // keepData false: when the route changes, the old price disappears until the new one arrives.
  const quote = useQuery(() => (pickup && dropoff ? api.quote({ pickup, dropoff, temp }) : Promise.resolve(null)), [key(pickup), key(dropoff), temp], { live: false, keepData: false });
  const { data: trips } = useQuery(() => api.trips(), [], { events: ['trip'] });
  const active = (trips ?? []).filter((t) => t.live || t.status === 'searching');
  const book = useAction((input) => api.bookLoad(input));
  // Same booking, same id: a tap after a lost answer is a retry. Any change makes a new booking.
  const requestId = useMemo(newRequestId, [key(pickup), key(dropoff), cargo, pallets, temp, when, laterAt, payment, notes]);

  const route = dropoff && pickup ? quote.data?.route : null;
  const points = useMemo(() => (route ? route.points : pickup ? [[pickup.lat, pickup.lng]] : [[30.05, 31.3]]), [route, pickup]);
  const minLater = toLocalInput(Date.now() + 35 * 60_000);

  async function confirm() {
    try {
      const trip = await book.run({
        pickup,
        dropoff,
        cargo,
        pallets,
        temp,
        pickupAt: when === 'later' ? new Date(laterAt).getTime() : null,
        paymentMethod: payment,
        notes: notes.trim() || null,
        // The server books only at the price on screen.
        expectedTotal: quote.data.price.total,
        requestId,
      });
      if (!me.address) {
        await api.setAddress(pickup).catch(() => {});
        refresh();
      }
      navigate(`/trip/${trip.id}`);
    } catch (err) {
      // The message is shown below the button. A changed price is fetched again.
      if (err.code === 'price_changed') quote.reload();
    }
  }

  const ready = pickup && dropoff;
  return (
    <Box sx={{ position: 'absolute', inset: 0 }}>
      <MapView label={t('Map of your route')}>
        {route && <RouteLine points={route.points} />}
        {pickup && <PlaceMarker position={[pickup.lat, pickup.lng]} kind="pickup" title={t('Pickup: {place}', { place: pickup.name })} />}
        {dropoff && <PlaceMarker position={[dropoff.lat, dropoff.lng]} kind="dropoff" title={t('Drop-off: {place}', { place: dropoff.name })} />}
        <FitBounds
          points={points}
          fitKey={`${key(pickup)}|${key(dropoff)}|${route ? route.points.length : 0}|${Math.round(sheetH / 60)}|${active.length > 0}`}
          padding={{ top: active.length ? 104 : 44, bottom: sheetH + 16, left: 36, right: 36 }}
          maxZoom={dropoff ? 13 : 11}
        />
      </MapView>

      <ActiveTripBanner active={active} />

      <BottomSheet
        label={t('Book a truck')}
        bottom={TAB_BAR_HEIGHT}
        maxHeight={`calc(var(--fr-vh) - ${TAB_BAR_HEIGHT + 120}px)`}
        onHeight={setSheetH}
        peek={
          <Typography sx={{ fontWeight: 600, pb: 0.5 }}>
            {ready ? t('{from} to {to}', { from: pickup.name, to: dropoff.name }) : t('Book a truck')}
          </Typography>
        }
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <RouteFields pickup={pickup} dropoff={dropoff} onPickup={() => setPicking('pickup')} onDropoff={() => setPicking('dropoff')} />

          {!ready ? (
            <Typography variant="body2" sx={{ color: 'text.secondary', px: 0.5, pb: 0.5 }}>
              {pickup ? t('Choose where the load goes to see the price.') : t('Choose where the truck picks up the load.')}
            </Typography>
          ) : (
            <>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 1.5, alignItems: 'center' }}>
                <TextField select label={t('Cargo')} value={cargo} onChange={(e) => setCargo(e.target.value)} size="small">
                  {CARGO_TYPES.map((c) => (
                    <MenuItem key={c.id} value={c.id}>
                      {cargoLabel(c.id)}
                    </MenuItem>
                  ))}
                </TextField>
                <CountStepper label={t('Pallets')} unit={t('pallets')} value={pallets} onChange={setPallets} max={MAX_PALLETS} />
              </Box>

              <ChoiceChips label={t('Temperature')} options={tempOptions()} value={temp} onChange={setTemp} />

              <Box>
                <ChoiceChips
                  label={t('When')}
                  value={when}
                  onChange={setWhen}
                  options={[
                    { value: 'now', label: t('Pick up now') },
                    { value: 'later', label: t('Schedule') },
                  ]}
                />
                {when === 'later' && (
                  <TextField
                    type="datetime-local"
                    label={t('Pickup time')}
                    value={laterAt}
                    onChange={(e) => setLaterAt(e.target.value)}
                    size="small"
                    sx={{ mt: 1.5 }}
                    slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: minLater, step: 900, dir: 'ltr' } }}
                  />
                )}
              </Box>

              <ChoiceChips
                label={t('Payment')}
                value={payment}
                onChange={setPayment}
                options={[{ value: 'cash', label: t('Cash to driver') }, ...(me.invoiceEnabled ? [{ value: 'invoice', label: t('Company invoice') }] : [])]}
              />

              <TextField
                label={t('Note for the driver (optional)')}
                placeholder={t('Gate number, contact at pickup…')}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                size="small"
                slotProps={{ htmlInput: { maxLength: 300 } }}
              />

              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, pt: 1.5, borderTop: `1px solid ${colors.line}`, minHeight: 48 }}>
                {quote.data ? (
                  <>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      {t('{km} km · about {time}', { km: Math.round(quote.data.distanceKm), time: formatDuration(quote.data.minutes) })}
                    </Typography>
                    <Typography aria-label={t('Price {price}', { price: formatEGP(quote.data.price.total) })} sx={{ fontSize: '1.5rem', fontWeight: 700, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>
                      {formatEGP(quote.data.price.total)}
                    </Typography>
                  </>
                ) : (
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    {quote.error ? quote.error.message : t('Working out the route and price…')}
                  </Typography>
                )}
              </Box>

              {book.error && <Alert severity="error">{book.error.message}</Alert>}

              <Button variant="contained" size="large" onClick={confirm} disabled={book.pending || !quote.data || quote.loading}>
                {book.pending ? t('Booking…') : when === 'later' ? t('Schedule truck') : t('Book truck')}
              </Button>
            </>
          )}
        </Box>
      </BottomSheet>

      <PlacePicker
        open={picking != null}
        title={picking === 'pickup' ? t('Pickup') : t('Drop-off')}
        near={picking === 'pickup' ? pickup : dropoff ?? pickup}
        onClose={() => setPicking(null)}
        onSelect={(p) => {
          if (picking === 'pickup') setPickup(p);
          else setDropoff(p);
          setPicking(null);
        }}
      />
    </Box>
  );
}
