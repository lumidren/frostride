import { useMemo, useState } from 'react';
import { Box, Dialog, IconButton, InputAdornment, List, ListItemButton, ListItemText, ListSubheader, TextField, Typography } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { PLACES, REGIONS } from '@frostride/data';
import { colors } from '@frostride/ui';

/** Full-screen list of places to pick a pickup or drop-off from. */
export function PlacePicker({ open, title, exclude, onClose, onSelect }) {
  const [q, setQ] = useState('');
  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const hits = PLACES.filter((p) => !term || `${p.name} ${p.area} ${p.region}`.toLowerCase().includes(term));
    return REGIONS.map((r) => ({ region: r, places: hits.filter((p) => p.region === r) })).filter((g) => g.places.length);
  }, [q]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen
      aria-labelledby="place-picker-title"
      slotProps={{
        paper: { sx: { borderRadius: 0, maxWidth: 480, mx: 'auto', bgcolor: 'rgba(255,255,255,0.94)' } },
        transition: { onExited: () => setQ('') },
      }}
    >
      <Box sx={{ pt: 'env(safe-area-inset-top, 0px)', px: 2, pb: 1, borderBottom: `1px solid ${colors.line}` }}>
        <Box sx={{ height: 56, display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography id="place-picker-title" component="h2" variant="h3" sx={{ flex: 1 }}>
            {title}
          </Typography>
          <IconButton aria-label="Close" onClick={onClose} edge="end">
            <CloseRounded />
          </IconButton>
        </Box>
        <TextField
          autoFocus
          placeholder="Search city or area"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          size="small"
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRounded fontSize="small" sx={{ color: 'text.secondary' }} />
                </InputAdornment>
              ),
            },
            htmlInput: { 'aria-label': 'Search places', type: 'search' },
          }}
        />
      </Box>
      <List sx={{ overflowY: 'auto', px: 1, pb: 4 }} subheader={<li />}>
        {groups.length === 0 && (
          <Typography sx={{ color: 'text.secondary', p: 2 }}>No place matches “{q}”. Frostride covers Cairo, Alexandria, the Delta, the Canal and Upper Egypt.</Typography>
        )}
        {groups.map((g) => (
          <li key={g.region}>
            <ul style={{ padding: 0 }}>
              <ListSubheader sx={{ bgcolor: 'transparent', color: 'text.secondary', fontWeight: 600, lineHeight: '36px', position: 'static' }}>{g.region}</ListSubheader>
              {g.places.map((p) => (
                <ListItemButton key={p.id} disabled={p.id === exclude} onClick={() => onSelect(p.id)} sx={{ py: 1 }}>
                  <ListItemText primary={p.name} secondary={p.area === p.name ? p.region : p.area} slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
                </ListItemButton>
              ))}
            </ul>
          </li>
        ))}
      </List>
    </Dialog>
  );
}
