import { Alert, Box, Button, LinearProgress, Typography } from '@mui/material';
import { colors } from '@frostride/ui';
import { cargoLabel, formatDayTime, formatEGP } from '@frostride/data';

function Stop({ kind, title, detail }) {
  return (
    <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'flex-start' }}>
      {kind === 'pickup' ? (
        <Box aria-hidden sx={{ mt: '5px', width: 12, height: 12, borderRadius: '50%', border: `3.5px solid ${colors.primary}`, flexShrink: 0 }} />
      ) : (
        <Box aria-hidden sx={{ mt: '5px', width: 12, height: 12, borderRadius: '3px', bgcolor: colors.primaryDark, flexShrink: 0 }} />
      )}
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontWeight: 600 }} noWrap>
          {title}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {detail}
        </Typography>
      </Box>
    </Box>
  );
}

/** A new load with a countdown. Accept or decline. */
export function RequestCard({ request, secondsLeft, total, onAccept, onDecline, busy, error }) {
  const pct = Math.max(0, Math.min(100, (secondsLeft / total) * 100));
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }} role="alertdialog" aria-labelledby="request-title" aria-describedby="request-pay">
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Typography id="request-title" variant="h3" component="h2">
          New load
        </Typography>
        <Typography variant="body2" sx={{ fontWeight: 600, color: secondsLeft <= 5 ? 'text.primary' : 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
          {secondsLeft} s
        </Typography>
      </Box>
      <LinearProgress variant="determinate" value={pct} aria-label={`${secondsLeft} seconds to answer`} />

      <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 2 }}>
        <Typography id="request-pay" sx={{ fontSize: '2rem', fontWeight: 700, letterSpacing: '-0.02em' }}>
          {formatEGP(request.pay)}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {Math.round(request.distanceKm)} km trip
        </Typography>
      </Box>

      <Box sx={{ display: 'grid', gap: 1 }}>
        <Stop
          kind="pickup"
          title={request.pickup.name}
          detail={[request.pickupKm != null ? `About ${request.pickupKm} km from you` : 'Pickup', request.scheduled ? formatDayTime(request.pickupAt) : null].filter(Boolean).join(' · ')}
        />
        <Stop kind="dropoff" title={request.dropoff.name} detail={request.dropoff.detail || 'Drop-off'} />
      </Box>

      <Box sx={{ px: 1.5, py: 1, borderRadius: '12px', bgcolor: colors.ice }}>
        <Typography variant="body2" sx={{ fontWeight: 600, color: colors.primaryDark }}>
          {request.tempPreset.label} {request.tempPreset.range} · {request.pallets} pallets · {cargoLabel(request.cargo)}
        </Typography>
        {request.paymentMethod === 'cash' && (
          <Typography variant="body2" sx={{ color: colors.primaryDark }}>
            Collect {formatEGP(request.price.total)} in cash at delivery
          </Typography>
        )}
      </Box>

      {error && <Alert severity="error">{error.message}</Alert>}

      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 1 }}>
        <Button variant="outlined" size="large" onClick={onDecline} disabled={busy}>
          Decline
        </Button>
        <Button variant="contained" size="large" onClick={onAccept} disabled={busy}>
          {busy ? 'Accepting…' : 'Accept'}
        </Button>
      </Box>
    </Box>
  );
}
