import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, ButtonBase, MenuItem, TextField, Typography } from '@mui/material';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { BottomSheet, ChoiceChips, CountStepper, Glass, LiveDot, TAB_BAR_HEIGHT, colors } from '@frostride/ui';
import { FitBounds, MapView, PlaceMarker, RouteLine } from '@frostride/ui/map';
import { CARGO_TYPES, MAX_PALLETS, TEMPS, TEMP_IDS, api, formatDuration, formatEGP } from '@frostride/data';
import { useAction, useQuery } from '@frostride/data/react';
import { useSession } from '../session.jsx';
import { PlacePicker } from '../components/PlacePicker.jsx';
import { RouteFields } from '../components/RouteFields.jsx';

const TEMP_OPTIONS = TEMP_IDS.map((id) => ({ value: id, label: TEMPS[id].label, hint: TEMPS[id].range }));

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
  const t = active[0];
  return (
    <Glass
      component={ButtonBase}
      onClick={() => navigate(`/trip/${t.id}`)}
      sx={{ position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 26px)', left: 12, right: 12, zIndex: 16, px: 2, py: 1.25, display: 'flex', alignItems: 'center', gap: 1.25, justifyContent: 'flex-start', textAlign: 'left' }}
    >
      <LiveDot />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontWeight: 600 }}>
          Trip to {t.dropoff.name}
        </Typography>
        <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>
          {t.statusLabel}
          {active.length > 1 ? ` · ${active.length - 1} more in Trips` : ''}
        </Typography>
      </Box>
      <ChevronRightRounded sx={{ color: 'text.secondary' }} />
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
      <MapView label="Map of your route">
        {route && <RouteLine points={route.points} />}
        {pickup && <PlaceMarker position={[pickup.lat, pickup.lng]} kind="pickup" title={`Pickup: ${pickup.name}`} />}
        {dropoff && <PlaceMarker position={[dropoff.lat, dropoff.lng]} kind="dropoff" title={`Drop-off: ${dropoff.name}`} />}
        <FitBounds
          points={points}
          fitKey={`${key(pickup)}|${key(dropoff)}|${route ? route.points.length : 0}|${Math.round(sheetH / 60)}|${active.length > 0}`}
          padding={{ top: active.length ? 104 : 44, bottom: sheetH + 16, left: 36, right: 36 }}
          maxZoom={dropoff ? 13 : 11}
        />
      </MapView>

      <ActiveTripBanner active={active} />

      <BottomSheet
        label="Book a truck"
        bottom={TAB_BAR_HEIGHT}
        maxHeight={`calc(var(--fr-vh) - ${TAB_BAR_HEIGHT + 120}px)`}
        onHeight={setSheetH}
        peek={
          <Typography sx={{ fontWeight: 600, pb: 0.5 }}>
            {ready ? `${pickup.name} to ${dropoff.name}` : 'Book a truck'}
          </Typography>
        }
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <RouteFields pickup={pickup} dropoff={dropoff} onPickup={() => setPicking('pickup')} onDropoff={() => setPicking('dropoff')} />

          {!ready ? (
            <Typography variant="body2" sx={{ color: 'text.secondary', px: 0.5, pb: 0.5 }}>
              {pickup ? 'Choose where the load goes to see the price.' : 'Choose where the truck picks up the load.'}
            </Typography>
          ) : (
            <>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 1.5, alignItems: 'center' }}>
                <TextField select label="Cargo" value={cargo} onChange={(e) => setCargo(e.target.value)} size="small">
                  {CARGO_TYPES.map((c) => (
                    <MenuItem key={c.id} value={c.id}>
                      {c.label}
                    </MenuItem>
                  ))}
                </TextField>
                <CountStepper label="Pallets" unit="pallets" value={pallets} onChange={setPallets} max={MAX_PALLETS} />
              </Box>

              <ChoiceChips label="Temperature" options={TEMP_OPTIONS} value={temp} onChange={setTemp} />

              <Box>
                <ChoiceChips
                  label="When"
                  value={when}
                  onChange={setWhen}
                  options={[
                    { value: 'now', label: 'Pick up now' },
                    { value: 'later', label: 'Schedule' },
                  ]}
                />
                {when === 'later' && (
                  <TextField
                    type="datetime-local"
                    label="Pickup time"
                    value={laterAt}
                    onChange={(e) => setLaterAt(e.target.value)}
                    size="small"
                    sx={{ mt: 1.5 }}
                    slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: minLater, step: 900 } }}
                  />
                )}
              </Box>

              <ChoiceChips
                label="Payment"
                value={payment}
                onChange={setPayment}
                options={[{ value: 'cash', label: 'Cash to driver' }, ...(me.invoiceEnabled ? [{ value: 'invoice', label: 'Company invoice' }] : [])]}
              />

              <TextField
                label="Note for the driver (optional)"
                placeholder="Gate number, contact at pickup…"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                size="small"
                slotProps={{ htmlInput: { maxLength: 300 } }}
              />

              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, pt: 1.5, borderTop: `1px solid ${colors.line}`, minHeight: 48 }}>
                {quote.data ? (
                  <>
                    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                      {Math.round(quote.data.distanceKm)} km · about {formatDuration(quote.data.minutes)}
                    </Typography>
                    <Typography aria-label={`Price ${formatEGP(quote.data.price.total)}`} sx={{ fontSize: '1.5rem', fontWeight: 700, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>
                      {formatEGP(quote.data.price.total)}
                    </Typography>
                  </>
                ) : (
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    {quote.error ? quote.error.message : 'Working out the route and price…'}
                  </Typography>
                )}
              </Box>

              {book.error && <Alert severity="error">{book.error.message}</Alert>}

              <Button variant="contained" size="large" onClick={confirm} disabled={book.pending || !quote.data || quote.loading}>
                {book.pending ? 'Booking…' : when === 'later' ? 'Schedule truck' : 'Book truck'}
              </Button>
            </>
          )}
        </Box>
      </BottomSheet>

      <PlacePicker
        open={picking != null}
        title={picking === 'pickup' ? 'Pickup' : 'Drop-off'}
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
