import { useState } from 'react';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { Logo } from './bits.jsx';

/**
 * Two-step sign in: phone number, then the code sent by SMS.
 * `requestCode(phone)` and `verify(phone, code)` are async and throw on error.
 */
export function PhoneSignIn({ appName, requestCode, verify, hint, formatPhone = (p) => p }) {
  const [step, setStep] = useState('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (step === 'phone') {
        const res = await requestCode(phone);
        setPhone(res?.phone ?? phone);
        setStep('code');
      } else {
        await verify(phone, code);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box component="form" onSubmit={submit} noValidate sx={{ px: 3, pt: 'calc(env(safe-area-inset-top, 0px) + 48px)', pb: 4, display: 'flex', flexDirection: 'column', gap: 2.5, minHeight: '100%' }}>
      <Logo size={36} sub={appName} />
      <Box sx={{ mt: 3 }}>
        <Typography variant="h1" sx={{ mb: 1 }}>
          {step === 'phone' ? 'Sign in' : 'Enter the code'}
        </Typography>
        <Typography variant="body1" sx={{ color: 'text.secondary' }}>
          {step === 'phone' ? 'We will text a code to your mobile number.' : `We sent a 4-digit code to ${formatPhone(phone)}.`}
        </Typography>
      </Box>

      {step === 'phone' ? (
        <TextField
          key="phone"
          label="Mobile number"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="010 1234 5678"
          autoFocus
          slotProps={{ htmlInput: { inputMode: 'tel', autoComplete: 'tel', maxLength: 16 } }}
        />
      ) : (
        <TextField
          key="code"
          label="Code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
          autoFocus
          slotProps={{ htmlInput: { inputMode: 'numeric', autoComplete: 'one-time-code', maxLength: 4, style: { letterSpacing: '0.4em', fontSize: '1.25rem', fontWeight: 600 } } }}
        />
      )}

      {error && <Alert severity="error">{error}</Alert>}

      <Button type="submit" variant="contained" size="large" disabled={busy || (step === 'phone' ? phone.trim().length < 6 : code.length !== 4)}>
        {busy ? 'Please wait…' : step === 'phone' ? 'Send code' : 'Continue'}
      </Button>

      {step === 'code' && (
        <Button
          variant="text"
          onClick={() => {
            setStep('phone');
            setCode('');
            setError('');
          }}
        >
          Use a different number
        </Button>
      )}

      {hint && (
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 'auto', pt: 2 }}>
          {hint(step)}
        </Typography>
      )}
    </Box>
  );
}
