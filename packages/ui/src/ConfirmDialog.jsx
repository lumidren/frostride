import { Box, Button, Dialog, Typography } from '@mui/material';
import { t } from '@frostride/data/i18n';

/** Asks before something that cannot be undone. */
export function ConfirmDialog({ open, title, children, confirmLabel, cancelLabel = t('Go back'), onConfirm, onClose, busy = false }) {
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} aria-labelledby="confirm-title" maxWidth="xs" fullWidth slotProps={{ paper: { sx: { m: 2 } } }}>
      <Box sx={{ p: 3 }}>
        <Typography id="confirm-title" variant="h3" component="h2" sx={{ mb: 1 }}>
          {title}
        </Typography>
        {children && (
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
            {children}
          </Typography>
        )}
        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
          <Button onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant="contained" onClick={onConfirm} disabled={busy}>
            {confirmLabel}
          </Button>
        </Box>
      </Box>
    </Dialog>
  );
}
