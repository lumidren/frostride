import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert, Box, Button, ButtonBase, MenuItem, TextField, Typography } from '@mui/material';
import ChevronRightRounded from '@mui/icons-material/ChevronRightRounded';
import { BottomSheet, ChoiceChips, CountStepper, Glass, LiveDot, TAB_BAR_HEIGHT, colors } from '@frostride/ui';
import { FitBounds, MapView, PlaceMarker, RouteLine } from '@frostride/ui/map';
import { CARGO_TYPES, MAX_PALLETS, TEMPS, TEMP_IDS, api, formatDuration, formatEGP, placeById } from '@frostride/data';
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
  const { me } = useSession();
  const navigate = useNavigate();
  const [pickupId, setPickupId] = useState(() => (placeById(me.placeId) ? me.placeId : 'nasr'));
  const [dropoffId, setDropoffId] = useState(null);
  const [cargo, setCargo] = useState(me.cargo ?? 'dairy');
  const [pallets, setPallets] = useState(6);
  const [temp, setTemp] = useState(me.temp ?? 'chilled');
  const [when, setWhen] = useState('now');
  const [laterAt, setLaterAt] = useState(() => toLocalInput(tomorrowAt7()));
  const [picking, setPicking] = useState(null);
  const [sheetH, setSheetH] = useState(420);

  const { data: quote } = useQuery(() => api.quote({ pickupId, dropoffId, temp }), [pickupId, dropoffId, temp]);
  const { data: trips } = useQuery(() => api.trips({ shipperId: me.id }), [me.id]);
  const active = (trips ?? []).filter((t) => t.live || t.status === 'searching');
  const book = useAction((input) => api.bookLoad(input));

  const pickup = placeById(pickupId);
  const dropoff = placeById(dropoffId);
  const route = dropoff ? quote?.route : null;
  const points = useMemo(() => (route ? route.points : pickup ? [[pickup.lat, pickup.lng]] : []), [route, pickup]);
  const minLater = toLocalInput(Date.now() + 35 * 60_000);

  async function confirm() {
    try {
      const trip = await book.run({
        shipperId: me.id,
        pickupId,
        dropoffId,
        cargo,
        pallets,
        temp,
        pickupAt: when === 'later' ? new Date(laterAt).getTime() : null,
      });
      navigate(`/trip/${trip.id}`);
    } catch {
      // error shown below the button
    }
  }

  return (
    <Box sx={{ position: 'absolute', inset: 0 }}>
      <MapView label="Map of your route">
        {route && <RouteLine points={route.points} />}
        {pickup && <PlaceMarker position={[pickup.lat, pickup.lng]} kind="pickup" title={`Pickup: ${pickup.name}`} />}
        {dropoff && <PlaceMarker position={[dropoff.lat, dropoff.lng]} kind="dropoff" title={`Drop-off: ${dropoff.name}`} />}
        <FitBounds points={points} fitKey={`${pickupId}|${dropoffId}|${route ? route.km : 0}|${Math.round(sheetH / 60)}|${active.length > 0}`} padding={{ top: active.length ? 104 : 44, bottom: sheetH + 16, left: 36, right: 36 }} maxZoom={dropoff ? 13 : 11} />
      </MapView>

      <ActiveTripBanner active={active} />

      <BottomSheet
        label="Book a truck"
        bottom={TAB_BAR_HEIGHT}
        maxHeight={`calc(100dvh - ${TAB_BAR_HEIGHT + 120}px)`}
        onHeight={setSheetH}
        peek={
          <Typography sx={{ fontWeight: 600, pb: 0.5 }}>
            {dropoff ? `${pickup.name} to ${dropoff.name}` : 'Book a truck'}
          </Typography>
        }
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <RouteFields pickup={pickup} dropoff={dropoff} onPickup={() => setPicking('pickup')} onDropoff={() => setPicking('dropoff')} />

          {!dropoff ? (
            <Typography variant="body2" sx={{ color: 'text.secondary', px: 0.5, pb: 0.5 }}>
              Choose where the load goes to see the price.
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

              {quote && (
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, pt: 1.5, borderTop: `1px solid ${colors.line}` }}>
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    {quote.distanceKm} km · about {formatDuration(quote.minutes)}
                  </Typography>
                  <Typography aria-label={`Price ${formatEGP(quote.price.total)}`} sx={{ fontSize: '1.5rem', fontWeight: 700, letterSpacing: '-0.02em', whiteSpace: 'nowrap' }}>
                    {formatEGP(quote.price.total)}
                  </Typography>
                </Box>
              )}

              {book.error && <Alert severity="error">{book.error.message}</Alert>}

              <Button variant="contained" size="large" onClick={confirm} disabled={book.pending || !quote}>
                {book.pending ? 'Booking…' : when === 'later' ? 'Schedule truck' : 'Book truck'}
              </Button>
            </>
          )}
        </Box>
      </BottomSheet>

      <PlacePicker
        open={picking != null}
        title={picking === 'pickup' ? 'Pickup' : 'Drop-off'}
        exclude={picking === 'pickup' ? dropoffId : pickupId}
        onClose={() => setPicking(null)}
        onSelect={(id) => {
          if (picking === 'pickup') setPickupId(id);
          else setDropoffId(id);
          setPicking(null);
        }}
      />
    </Box>
  );
}
