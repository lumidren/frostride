import { Box, Chip, Typography } from '@mui/material';
import { SearchField } from '@frostride/ui';

/** Page title with search and filter chips underneath. */
export function Header({ title, search, onSearch, placeholder, filters, filter, onFilter, children }) {
  return (
    <Box sx={{ px: 4, pt: 4, pb: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: onSearch || filters ? 2 : 0 }}>
        <Typography variant="h1" component="h1">
          {title}
        </Typography>
        {children}
      </Box>
      {(onSearch || filters) && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          {onSearch && <SearchField value={search} onChange={onSearch} placeholder={placeholder} sx={{ width: filters ? 240 : 320, mr: 1 }} />}
          {filters?.map((f) => (
            <Chip
              key={f.value}
              label={f.count != null ? `${f.label} ${f.count}` : f.label}
              onClick={() => onFilter(f.value)}
              variant={filter === f.value ? 'filled' : 'outlined'}
              color={filter === f.value ? 'primary' : 'default'}
              aria-pressed={filter === f.value}
              sx={{ fontWeight: filter === f.value ? 650 : 500 }}
            />
          ))}
        </Box>
      )}
    </Box>
  );
}

export function matches(term, ...fields) {
  const q = term.trim().toLowerCase();
  if (!q) return true;
  return fields.some((f) => String(f ?? '').toLowerCase().includes(q));
}
