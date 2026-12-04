import { useState } from 'react';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { t } from '@frostride/data/i18n';
import { Logo } from './bits.jsx';

/**
 * Two-step sign in: phone number, then the code sent by SMS.
 * `requestCode(phone)` and `verify(phone, code)` are async and throw on error.
 */
/**
 * `langSwitch` is shown next to the logo: the LanguageSwitch, so the first screen can be read in either language.
 */
export function PhoneSignIn({ appName, requestCode, verify, hint, formatPhone = (p) => p, langSwitch = null }) {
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
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Logo size={36} sub={appName} />
        {langSwitch}
      </Box>
      <Box sx={{ mt: 3 }}>
        <Typography variant="h1" sx={{ mb: 1 }}>
          {step === 'phone' ? t('Sign in') : t('Enter the code')}
        </Typography>
        <Typography variant="body1" sx={{ color: 'text.secondary' }}>
          {step === 'phone' ? t('We will text a code to your mobile number. New here? The same code creates your account.') : t('We sent a 6-digit code to {phone}. It can take a minute.', { phone: formatPhone(phone) })}
        </Typography>
      </Box>

      {step === 'phone' ? (
        <TextField
          key="phone"
          label={t('Mobile number')}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="010 1234 5678"
          autoFocus
          slotProps={{ htmlInput: { inputMode: 'tel', autoComplete: 'tel', maxLength: 16, dir: 'ltr' } }}
        />
      ) : (
        <TextField
          key="code"
          label={t('Code')}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          autoFocus
          slotProps={{ htmlInput: { inputMode: 'numeric', autoComplete: 'one-time-code', maxLength: 6, dir: 'ltr', style: { letterSpacing: '0.3em', fontSize: '1.25rem', fontWeight: 600 } } }}
        />
      )}

      {error && <Alert severity="error">{error}</Alert>}

      <Button type="submit" variant="contained" size="large" disabled={busy || (step === 'phone' ? phone.trim().length < 6 : code.length !== 6)}>
        {busy ? t('Please wait…') : step === 'phone' ? t('Send code') : t('Continue')}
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
          {t('Change the number or send the code again')}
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
