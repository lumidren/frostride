import { useEffect, useState } from 'react';
import { Alert, Box, Button, InputAdornment, Snackbar, TextField, Typography } from '@mui/material';
import { colors } from '@frostride/ui';
import { TEMPS, TEMP_IDS, api, driverPay, formatEGP, priceFor } from '@frostride/data';
import { useAction, useQuery } from '@frostride/data/react';
import { Header } from '../components/Header.jsx';

// Fares for a sample distance, to see the effect of a change before saving.
const SAMPLE_KM = 220;

function toForm(p) {
  return {
    ratePerKm: String(p.ratePerKm),
    minimumFare: String(p.minimumFare),
    driverShare: String(p.driverShare),
    frozen: String(p.extras.frozen),
    chilled: String(p.extras.chilled),
    cool: String(p.extras.cool),
  };
}

function fromForm(f) {
  const n = (v) => (v.trim() === '' ? NaN : Number(v));
  return {
    ratePerKm: n(f.ratePerKm),
    minimumFare: n(f.minimumFare),
    driverShare: n(f.driverShare),
    extras: { frozen: n(f.frozen), chilled: n(f.chilled), cool: n(f.cool) },
  };
}

// Fares and percentages are whole numbers; only the rate per km takes decimals.
function Field({ label, value, onChange, unit, error, help, decimals = false }) {
  return (
    <TextField
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(decimals ? /[^\d.]/g : /\D/g, ''))}
      error={Boolean(error)}
      helperText={error || help || ' '}
      slotProps={{
        htmlInput: { inputMode: decimals ? 'decimal' : 'numeric' },
        input: unit === 'EGP' ? { startAdornment: <InputAdornment position="start">EGP</InputAdornment> } : { endAdornment: <InputAdornment position="end">%</InputAdornment> },
      }}
    />
  );
}

export function Pricing() {
  const { data: pricing } = useQuery(() => api.pricing(), [], { events: ['pricing'] });
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(false);
  const save = useAction((p) => api.updatePricing(p));

  useEffect(() => {
    if (pricing && !form) setForm(toForm(pricing));
  }, [pricing, form]);

  if (!form) return <Header title="Pricing" />;

  const set = (key) => (v) => setForm((f) => ({ ...f, [key]: v }));
  const next = fromForm(form);
  const dirty = JSON.stringify(toForm(pricing)) !== JSON.stringify(form);
  const fields = save.error?.fields ?? {};
  const km = SAMPLE_KM;
  const valid = Number.isFinite(next.ratePerKm) && Number.isFinite(next.minimumFare) && Number.isFinite(next.driverShare) && TEMP_IDS.every((t) => Number.isFinite(next.extras[t]));

  async function submit(e) {
    e.preventDefault();
    try {
      const p = await save.run(next);
      setForm(toForm(p));
      setSaved(true);
    } catch {
      // field errors shown inline
    }
  }

  return (
    <Box>
      <Header title="Pricing" />
      <Box component="form" onSubmit={submit} noValidate sx={{ px: 4, pb: 6, maxWidth: 760 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
          Fare = road distance × rate per km, plus the extra for the temperature, and never less than the minimum fare. New prices apply to the next booking; trips already booked keep their price and driver pay.
        </Typography>

        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2, mb: 1 }}>
          <Field label="Rate per km" unit="EGP" decimals value={form.ratePerKm} onChange={set('ratePerKm')} error={fields.ratePerKm} />
          <Field label="Minimum fare" unit="EGP" value={form.minimumFare} onChange={set('minimumFare')} error={fields.minimumFare} />
          <Field label="Driver's share of the fare" unit="%" value={form.driverShare} onChange={set('driverShare')} error={fields.driverShare} help="The rest is Frostride's commission." />
        </Box>

        <Typography component="h2" variant="h4" sx={{ mt: 2, mb: 1.5 }}>
          Extra for each temperature
        </Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2 }}>
          {TEMP_IDS.map((t) => (
            <Field key={t} label={`${TEMPS[t].label} ${TEMPS[t].range}`} unit="%" value={form[t]} onChange={set(t)} error={fields[t]} />
          ))}
        </Box>

        <Box sx={{ mt: 2, mb: 3, p: 2, borderRadius: '14px', bgcolor: colors.surface, border: `1px solid ${colors.line}` }}>
          <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
            A {km} km trip
          </Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2 }}>
            {TEMP_IDS.map((t) => (
              <Box key={t}>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {TEMPS[t].label}
                </Typography>
                <Typography sx={{ fontWeight: 700 }}>{valid ? formatEGP(priceFor(km, t, next).total) : '–'}</Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  Driver gets {valid ? formatEGP(driverPay(priceFor(km, t, next).total, next.driverShare)) : '–'}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>

        {save.error && !save.error.fields && <Alert severity="error" sx={{ mb: 2 }}>{save.error.message}</Alert>}

        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button type="submit" variant="contained" size="large" disabled={!dirty || save.pending}>
            {save.pending ? 'Saving…' : 'Save prices'}
          </Button>
          <Button size="large" disabled={!dirty || save.pending} onClick={() => setForm(toForm(pricing))}>
            Undo changes
          </Button>
        </Box>
      </Box>
      <Snackbar open={saved} autoHideDuration={3500} onClose={() => setSaved(false)} message="Prices saved. New bookings use them now." />
    </Box>
  );
}
