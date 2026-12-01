import { Box, ButtonBase, Typography } from '@mui/material';
import { LiveDot, colors } from '@frostride/ui';

/** The big Online / Offline switch. */
export function OnlineSwitch({ online, onChange, area }) {
  return (
    <ButtonBase
      role="switch"
      aria-checked={online}
      aria-label="Online"
      onClick={() => onChange(!online)}
      sx={{ width: '100%', display: 'flex', alignItems: 'center', gap: 2, textAlign: 'left', borderRadius: '16px', py: 0.5 }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {online && <LiveDot />}
          <Typography variant="h3" component="p">
            {online ? 'You are online' : 'You are offline'}
          </Typography>
        </Box>
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
          {online ? `Looking for loads near ${area}` : 'Go online to get loads'}
        </Typography>
      </Box>
      <Box
        aria-hidden
        sx={{
          width: 76,
          height: 44,
          borderRadius: 22,
          p: '4px',
          bgcolor: online ? colors.primary : '#C9D5E3',
          transition: 'background-color 200ms',
          flexShrink: 0,
        }}
      >
        <Box
          sx={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            bgcolor: '#fff',
            boxShadow: '0 2px 6px rgba(11,31,51,.25)',
            transform: online ? 'translateX(32px)' : 'translateX(0)',
            transition: 'transform 200ms',
          }}
        />
      </Box>
    </ButtonBase>
  );
}
