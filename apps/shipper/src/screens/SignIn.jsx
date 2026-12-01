import { useState } from 'react';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { Logo, PhoneSignIn } from '@frostride/ui';
import { api, formatPhone } from '@frostride/data';
import { useSession } from '../session.jsx';

export function SignIn() {
  const { refresh } = useSession();
  const [newPhone, setNewPhone] = useState(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (newPhone) {
    async function create(e) {
      e.preventDefault();
      setBusy(true);
      setError('');
      try {
        await api.signUpShipper({ phone: newPhone, name });
        refresh();
      } catch (err) {
        setError(err.message);
        setBusy(false);
      }
    }
    return (
      <Box component="form" onSubmit={create} noValidate sx={{ px: 3, pt: 'calc(env(safe-area-inset-top, 0px) + 48px)', pb: 4, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <Logo size={36} />
        <Box sx={{ mt: 3 }}>
          <Typography variant="h1" sx={{ mb: 1 }}>
            Your company
          </Typography>
          <Typography sx={{ color: 'text.secondary' }}>This name shows on bookings and receipts.</Typography>
        </Box>
        <TextField label="Company name" value={name} onChange={(e) => setName(e.target.value)} autoFocus slotProps={{ htmlInput: { autoComplete: 'organization', maxLength: 60 } }} />
        {error && <Alert severity="error">{error}</Alert>}
        <Button type="submit" variant="contained" size="large" disabled={busy || name.trim().length < 2}>
          {busy ? 'Please wait…' : 'Create account'}
        </Button>
      </Box>
    );
  }

  return (
    <PhoneSignIn
      requestCode={(phone) => api.requestCode(phone)}
      formatPhone={formatPhone}
      verify={async (phone, code) => {
        const res = await api.verifyCode('shipper', phone, code);
        if (res.isNew) setNewPhone(phone);
        else refresh();
      }}
      hint={
        api.demo
          ? (step) =>
              step === 'phone'
                ? 'Demo build: use 0100 555 0101 for a company with trips, or any other number to start fresh.'
                : 'Demo build: any 4 digits work.'
          : undefined
      }
    />
  );
}
