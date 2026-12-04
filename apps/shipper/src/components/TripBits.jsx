import { Box, IconButton, Typography } from '@mui/material';
import CallOutlined from '@mui/icons-material/CallOutlined';
import { colors } from '@frostride/ui';
import { cargoLabel, formatPlate, t, tempLabel, tempRange } from '@frostride/data';

export function initials(name) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

/** Driver name, truck plate and a call button. */
export function DriverRow({ driver, callLabel }) {
  if (!driver) return null;
  const call = callLabel ?? t('Call driver');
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
            {formatPlate(driver.plate)}
          </Box>
          {' · '}
          {t('Reefer, {n} pallets', { n: driver.capacity })}
        </Typography>
      </Box>
      {/* The number is hidden once a trip is over. */}
      {driver.phone && (
        <IconButton component="a" href={`tel:${driver.phone}`} aria-label={t('{a}, {b}', { a: call, b: driver.name })} sx={{ width: 48, height: 48, bgcolor: colors.ice, color: 'primary.main', '&:hover': { bgcolor: '#D3E8FB' } }}>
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
        {t('{from} to {to}', { from: trip.pickup.name, to: trip.dropoff.name })}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {tempLabel(trip.temp)} {tempRange(trip.temp)} · {t('{n} pallets', { n: trip.pallets })} · {cargoLabel(trip.cargo)} · {t('{km} km', { km: Math.round(trip.distanceKm) })}
      </Typography>
    </Box>
  );
}
