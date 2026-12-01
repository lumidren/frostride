import { Box, IconButton, Typography } from '@mui/material';
import CallOutlined from '@mui/icons-material/CallOutlined';
import { colors } from '@frostride/ui';
import { cargoLabel } from '@frostride/data';

export function initials(name) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

/** Driver name, truck plate and a call button. */
export function DriverRow({ driver, callLabel = 'Call driver' }) {
  if (!driver) return null;
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
      <Box aria-hidden sx={{ width: 44, height: 44, borderRadius: '50%', bgcolor: colors.ice, color: colors.primaryDark, display: 'grid', placeItems: 'center', fontWeight: 700, flexShrink: 0 }}>
        {initials(driver.name)}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="h4" noWrap>
          {driver.name}
        </Typography>
        <Typography variant="body2" noWrap sx={{ color: 'text.secondary' }}>
          <Box component="span" sx={{ fontWeight: 600, color: 'text.primary', letterSpacing: '0.02em' }}>
            {driver.plate}
          </Box>{' '}
          · Reefer, {driver.capacity} pallets
        </Typography>
      </Box>
      {/* The number is hidden once a trip is over. */}
      {driver.phone && (
        <IconButton component="a" href={`tel:${driver.phone}`} aria-label={`${callLabel}, ${driver.name}`} sx={{ width: 48, height: 48, bgcolor: colors.ice, color: 'primary.main', '&:hover': { bgcolor: '#D3E8FB' } }}>
          <CallOutlined />
        </IconButton>
      )}
    </Box>
  );
}

/** Pickup to drop-off with the load details underneath. */
export function LoadSummary({ trip }) {
  return (
    <Box>
      <Typography sx={{ fontWeight: 600 }}>
        {trip.pickup.name} to {trip.dropoff.name}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {trip.tempPreset.label} {trip.tempPreset.range} · {trip.pallets} {trip.pallets === 1 ? 'pallet' : 'pallets'} · {cargoLabel(trip.cargo)} · {Math.round(trip.distanceKm)} km
      </Typography>
    </Box>
  );
}
