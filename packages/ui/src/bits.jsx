import { Box, Chip, IconButton, InputAdornment, TextField, Typography } from '@mui/material';
import { t } from '@frostride/data/i18n';
import AddRounded from '@mui/icons-material/AddRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { colors } from './tokens.js';
import { MARK_STROKE, markPath } from './logo-geometry.js';

const MARK = markPath();

/** The snowflake mark on a blue tile. */
export function LogoMark({ size = 32, tile = colors.primary }) {
  return (
    <Box component="svg" viewBox="0 0 100 100" width={size} height={size} aria-hidden sx={{ display: 'block', flexShrink: 0 }}>
      <rect width="100" height="100" rx="24" fill={tile} />
      <g transform="translate(50 50) scale(0.82) translate(-50 -50)">
        <path d={MARK} stroke="#FFFFFF" strokeWidth={MARK_STROKE} strokeLinecap="round" fill="none" />
      </g>
    </Box>
  );
}

export function Logo({ size = 28, label = 'Frostride', sub }) {
  // The brand stays in Latin letters, as on the trucks; the app's name after it follows the page.
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      <LogoMark size={size} />
      <Typography component="span" sx={{ fontWeight: 700, fontSize: size * 0.68, letterSpacing: '-0.02em', color: 'text.primary' }}>
        {label}
        {sub && (
          <Box component="span" sx={{ color: 'primary.main', fontWeight: 600, ml: 0.75, letterSpacing: 0 }}>
            {sub}
          </Box>
        )}
      </Typography>
    </Box>
  );
}

/** Small blue dot that marks something live. */
export function LiveDot({ size = 8 }) {
  return (
    <Box
      component="span"
      aria-hidden
      sx={{ display: 'inline-block', width: size, height: size, borderRadius: '50%', bgcolor: colors.accent, boxShadow: `0 0 0 3px ${colors.ice}`, flexShrink: 0 }}
    />
  );
}

/**
 * Trip progress: accepted, at pickup, on the road, delivered.
 * `steps` is [{ key, label }], `current` the key of the step reached.
 */
export function StatusSteps({ steps, current, dense = false }) {
  const index = steps.findIndex((s) => s.key === current);
  return (
    <Box component="ol" aria-label={t('Trip progress')} sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gridTemplateColumns: `repeat(${steps.length}, 1fr)`, gap: 0.5 }}>
      {steps.map((s, i) => {
        const done = i <= index;
        const now = i === index;
        return (
          <Box component="li" key={s.key} aria-current={now ? 'step' : undefined} sx={{ minWidth: 0 }}>
            <Box sx={{ height: 4, borderRadius: 2, bgcolor: done ? colors.primary : colors.line, mb: dense ? 0.5 : 0.75 }} />
            <Typography
              variant="caption"
              noWrap
              sx={{ display: 'block', fontWeight: now ? 650 : 500, color: done ? 'text.primary' : 'text.secondary', fontSize: dense ? '0.75rem' : undefined }}
            >
              {s.label}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
}

/** Current cargo temperature with its allowed range. Turns red when out of range. */
export function TempReading({ value, rangeLabel, ok = true, label = t('Cargo temperature'), size = 'medium' }) {
  const big = size === 'large';
  return (
    <Box
      role="status"
      aria-live="polite"
      sx={{
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 1,
        px: 1.5,
        py: 1.25,
        borderRadius: '12px',
        bgcolor: ok ? colors.ice : colors.dangerSoft,
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="caption" sx={{ display: 'block', color: ok ? 'text.secondary' : colors.danger, fontWeight: ok ? 500 : 650 }}>
          {ok ? label : t('{label} out of range', { label })}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('Allowed {range}', { range: rangeLabel })}
        </Typography>
      </Box>
      <Typography sx={{ fontSize: big ? '1.75rem' : '1.375rem', fontWeight: 700, letterSpacing: '-0.02em', color: ok ? colors.primaryDark : colors.danger, fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </Typography>
    </Box>
  );
}

/** − n + control. */
export function CountStepper({ value, onChange, min = 1, max = 99, label, unit }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }} id="count-label">
        {label}
      </Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, border: `1px solid ${colors.line}`, borderRadius: '12px', bgcolor: 'background.paper' }}>
        <IconButton aria-label={t('Fewer {unit}', { unit })} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} size="small" sx={{ width: 40, height: 40 }}>
          <RemoveRounded fontSize="small" />
        </IconButton>
        <Typography aria-live="polite" sx={{ minWidth: 28, textAlign: 'center', fontWeight: 650, fontVariantNumeric: 'tabular-nums' }}>
          {value}
        </Typography>
        <IconButton aria-label={t('More {unit}', { unit })} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} size="small" sx={{ width: 40, height: 40 }}>
          <AddRounded fontSize="small" />
        </IconButton>
      </Box>
    </Box>
  );
}

/** A row of chips where one can be chosen. */
export function ChoiceChips({ options, value, onChange, label }) {
  return (
    <Box role="radiogroup" aria-label={label} sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Chip
            key={o.value}
            role="radio"
            aria-checked={selected}
            label={
              o.hint ? (
                <span>
                  {o.label}{' '}
                  <Box component="span" sx={{ color: selected ? 'inherit' : 'text.secondary', fontWeight: 500 }}>
                    {o.hint}
                  </Box>
                </span>
              ) : (
                o.label
              )
            }
            onClick={() => onChange(o.value)}
            variant={selected ? 'filled' : 'outlined'}
            color={selected ? 'primary' : 'default'}
            sx={{ fontWeight: selected ? 650 : 500 }}
          />
        );
      })}
    </Box>
  );
}

const TONES = {
  live: { bgcolor: colors.primary, color: '#FFFFFF' },
  info: { bgcolor: colors.ice, color: colors.primaryDark },
  neutral: { bgcolor: colors.surface, color: colors.muted, border: `1px solid ${colors.line}` },
  danger: { bgcolor: colors.dangerSoft, color: colors.danger },
};

/** Small status label. */
export function StatusChip({ label, tone = 'neutral', sx }) {
  return <Chip size="small" label={label} sx={{ ...TONES[tone], fontWeight: 600, ...sx }} />;
}

/** Label at the start of the line, value at the end. */
export function InfoRow({ label, value, strong = false, sx }) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 2, py: 0.75, ...sx }}>
      <Typography variant="body2" sx={{ color: 'text.secondary', flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: strong ? 700 : 500, textAlign: 'end', minWidth: 0, overflowWrap: 'anywhere' }}>
        {value}
      </Typography>
    </Box>
  );
}

export function SectionLabel({ children, sx }) {
  return (
    <Typography component="h2" variant="overline" sx={{ display: 'block', color: 'text.secondary', mb: 1, ...sx }}>
      {children}
    </Typography>
  );
}

export function EmptyState({ title, children }) {
  return (
    <Box sx={{ textAlign: 'center', py: 6, px: 3 }}>
      <Typography variant="h4" sx={{ mb: 0.5 }}>
        {title}
      </Typography>
      {children && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {children}
        </Typography>
      )}
    </Box>
  );
}

export function SearchField({ value, onChange, placeholder = t('Search'), sx }) {
  return (
    <TextField
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      size="small"
      sx={{ maxWidth: 360, ...sx }}
      slotProps={{
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchRounded fontSize="small" sx={{ color: 'text.secondary' }} />
            </InputAdornment>
          ),
        },
        htmlInput: { 'aria-label': placeholder, type: 'search' },
      }}
    />
  );
}
