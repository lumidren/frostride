import { Box, ButtonBase, Typography } from '@mui/material';
import { colors } from '@frostride/ui';
import { t } from '@frostride/data';

function Dot({ kind }) {
  return kind === 'pickup' ? (
    <Box aria-hidden sx={{ width: 12, height: 12, borderRadius: '50%', border: `3.5px solid ${colors.primary}`, flexShrink: 0 }} />
  ) : (
    <Box aria-hidden sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: colors.primaryDark, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
      <Box sx={{ width: 4, height: 4, borderRadius: '1px', bgcolor: '#fff' }} />
    </Box>
  );
}

function Cell({ kind, label, place, placeholder, onClick }) {
  return (
    <ButtonBase
      onClick={onClick}
      aria-label={t('{label}: {place}. Change', { label, place: place ? place.name : t('not chosen') })}
      sx={{ flex: 1, minWidth: 0, display: 'block', textAlign: 'start', px: 1.5, py: 1.25, borderRadius: '12px' }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 0.25 }}>
        <Dot kind={kind} />
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {label}
        </Typography>
      </Box>
      <Typography
        sx={{
          fontWeight: place ? 600 : 500,
          color: place ? 'text.primary' : 'primary.main',
          lineHeight: 1.3,
          // Two lines at most.
          display: '-webkit-box',
          WebkitLineClamp: 2,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
        }}
      >
        {place ? place.name : placeholder}
      </Typography>
    </ButtonBase>
  );
}

/** Pickup and drop-off side by side. Tap either to change it. */
export function RouteFields({ pickup, dropoff, onPickup, onDropoff }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'stretch', border: `1px solid ${colors.line}`, borderRadius: '14px', bgcolor: 'background.paper' }}>
      <Cell kind="pickup" label={t('Pickup')} place={pickup} placeholder={t('Choose pickup')} onClick={onPickup} />
      <Box aria-hidden sx={{ width: '1px', bgcolor: colors.line, my: 1 }} />
      <Cell kind="dropoff" label={t('Drop-off')} place={dropoff} placeholder={t('Where to?')} onClick={onDropoff} />
    </Box>
  );
}
