import { useState } from 'react';
import { Alert, Box, Button, Divider, IconButton, Typography } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { ConfirmDialog, Glass, InfoRow, SectionLabel, StatusChip, TempReading, colors } from '@frostride/ui';
import { api, cargoLabel, formatDate, formatDayTime, formatEGP, formatPhone, formatRange, formatTemp, readingSourceLabel } from '@frostride/data';
import { useAction } from '@frostride/data/react';

export function tone(status) {
  if (status === 'accepted' || status === 'at_pickup' || status === 'on_road') return 'live';
  if (status === 'searching' || status === 'scheduled') return 'info';
  return 'neutral';
}

/** How long a truck on a trip has sent no position, e.g. "14 min" or "3 h". */
export function silentFor(since) {
  const min = Math.max(10, Math.round((Date.now() - since) / 60_000));
  return min < 120 ? `${min} min` : `${Math.round(min / 60)} h`;
}

function Step({ label, at }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, py: 0.5 }}>
      <Box aria-hidden sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: at ? colors.primary : colors.line, flexShrink: 0 }} />
      <Typography variant="body2" sx={{ flex: 1, color: at ? 'text.primary' : 'text.secondary', fontWeight: at ? 600 : 400 }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {at ? formatDayTime(at) : '–'}
      </Typography>
    </Box>
  );
}

/** Everything about one trip, as a glass card over the map. */
export function TripDetail({ trip, onClose }) {
  const [asking, setAsking] = useState(false);
  const cancel = useAction(() => api.cancelTrip(trip.id));
  const T = trip.tempPreset;
  const s = trip.tempSummary;
  const t = trip.times;
  const share = trip.price.total - trip.pay;
  const open = ['scheduled', 'searching', 'accepted', 'at_pickup', 'on_road'].includes(trip.status);
  const closedText = {
    cancelled: `Cancelled ${formatDayTime(trip.cancelledAt)} by the ${trip.cancelledBy === 'admin' ? 'Frostride team' : 'shipper'}. No charge.`,
    expired: `No driver took it. Search ended ${formatDayTime(trip.expiredAt)}.`,
  }[trip.status];

  return (
    <Glass
      component="aside"
      aria-label={`Trip ${trip.ref}`}
      radius={20}
      sx={{ position: 'absolute', top: 16, right: 16, bottom: 16, width: 420, zIndex: 500, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2.5, pt: 2, pb: 1.5 }}>
        <Typography variant="h3" component="h2" sx={{ flex: 1 }}>
          {trip.ref}
        </Typography>
        <StatusChip label={trip.statusLabel} tone={tone(trip.status)} />
        <IconButton aria-label="Close trip" onClick={onClose} edge="end">
          <CloseRounded />
        </IconButton>
      </Box>
      <Divider />
      <Box sx={{ overflowY: 'auto', px: 2.5, py: 2, display: 'grid', gap: 2.5 }}>
        <Box>
          <Typography sx={{ fontWeight: 700, fontSize: '1.0625rem' }}>
            {trip.pickup.name} to {trip.dropoff.name}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {Math.round(trip.distanceKm)} km · booked {formatDayTime(trip.createdAt)}
            {trip.scheduled ? ` · pickup ${formatDayTime(trip.pickupAt)}` : ''}
          </Typography>
          {trip.notes && (
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              Note: {trip.notes}
            </Typography>
          )}
        </Box>

        {closedText ? (
          <Typography variant="body2">{closedText}</Typography>
        ) : (
          <Box>
            <SectionLabel>Progress</SectionLabel>
            <Step label="Accepted" at={t.acceptedAt} />
            <Step label="At pickup" at={t.arrivedAt} />
            <Step label="Loaded, on the road" at={t.loadedAt} />
            <Step label="Delivered" at={t.deliveredAt} />
            {trip.silentSince != null && (
              <Alert severity="error" sx={{ mt: 1 }}>
                No location from the truck since {formatDayTime(trip.silentSince)}. Call the driver
                {trip.driver ? ` on ${formatPhone(trip.driver.phone)}` : ''}.
              </Alert>
            )}
          </Box>
        )}

        {trip.live && trip.temperature != null && (
          <TempReading value={formatTemp(trip.temperature)} rangeLabel={formatRange(T.min, T.max)} ok={trip.tempOk} label="Sensor temperature" />
        )}
        {(s || trip.readings?.pickup != null) && (
          <Box sx={{ px: 1.5, py: 1.25, borderRadius: '12px', bgcolor: !s || s.inRange ? colors.ice : colors.dangerSoft }}>
            <Typography variant="body2" sx={{ fontWeight: 600, color: !s || s.inRange ? colors.primaryDark : colors.danger }}>
              {!s || s.inRange ? 'Temperature in range' : s.outMinutes < 1 ? 'Out of range for less than a minute' : `Out of range for about ${s.outMinutes} min`}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {s ? `${s.readings} readings, ${formatTemp(s.min)} to ${formatTemp(s.max)}. ` : ''}
              Loading {formatTemp(trip.readings?.pickup)}
              {trip.readings?.delivery != null ? `, delivery ${formatTemp(trip.readings.delivery)}` : ''}. Allowed {formatRange(T.min, T.max)}.
            </Typography>
            {s && (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {readingSourceLabel(s.source)}
              </Typography>
            )}
          </Box>
        )}

        <Box>
          <SectionLabel>People</SectionLabel>
          <InfoRow label="Shipper" value={trip.shipper?.name ?? '–'} />
          <InfoRow label="Shipper phone" value={trip.shipper ? formatPhone(trip.shipper.phone) : '–'} />
          <InfoRow label="Driver" value={trip.driver ? `${trip.driver.name} · ${trip.driver.plate}` : 'Not assigned'} />
          {trip.driver && <InfoRow label="Driver phone" value={formatPhone(trip.driver.phone)} />}
        </Box>

        <Box>
          <SectionLabel>Load</SectionLabel>
          <InfoRow label="Cargo" value={cargoLabel(trip.cargo)} />
          <InfoRow label="Pallets" value={trip.pallets} />
          <InfoRow label="Temperature" value={`${T.label}, ${T.range}`} />
        </Box>

        <Box>
          <SectionLabel>Money</SectionLabel>
          <InfoRow label="Fare" value={formatEGP(trip.price.total)} strong />
          <InfoRow label="Driver pay" value={formatEGP(trip.pay)} />
          <InfoRow label="Frostride" value={formatEGP(share)} />
          <InfoRow
            label="Payment"
            value={
              trip.paymentMethod === 'cash'
                ? trip.cashCollected
                  ? 'Cash, collected by driver'
                  : 'Cash on delivery'
                : trip.invoicePaidAt
                  ? `Invoice, paid ${formatDate(trip.invoicePaidAt)}`
                  : 'Invoice, unpaid'
            }
          />
        </Box>

        {(trip.photos?.pickup || trip.photos?.delivery) && (
          <Box>
            <SectionLabel>Photos</SectionLabel>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
              {[
                ['Loaded at pickup', trip.photos.pickup],
                ['At delivery', trip.photos.delivery],
              ].map(([label, src]) =>
                src ? (
                  <Box component="figure" key={label} sx={{ m: 0 }}>
                    <Box component="a" href={src} target="_blank" rel="noreferrer" sx={{ display: 'block' }}>
                      <Box component="img" src={src} alt={label} sx={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: '10px', border: `1px solid ${colors.line}` }} />
                    </Box>
                    <Typography component="figcaption" variant="caption" sx={{ color: 'text.secondary' }}>
                      {label}
                    </Typography>
                  </Box>
                ) : null,
              )}
            </Box>
          </Box>
        )}

        {cancel.error && <Alert severity="error">{cancel.error.message}</Alert>}
        {open && (
          <Button variant="outlined" onClick={() => setAsking(true)} disabled={cancel.pending}>
            Cancel this trip
          </Button>
        )}
      </Box>
      <ConfirmDialog
        open={asking}
        title={`Cancel ${trip.ref}?`}
        confirmLabel="Cancel trip"
        cancelLabel="Keep it"
        busy={cancel.pending}
        onConfirm={() =>
          cancel
            .run()
            .catch(() => {})
            .finally(() => setAsking(false))
        }
        onClose={() => setAsking(false)}
      >
        The shipper gets a text and is not charged. {trip.status === 'on_road' ? 'The cargo is already on board: agree with the driver where it goes first.' : ''}
      </ConfirmDialog>
    </Glass>
  );
}
