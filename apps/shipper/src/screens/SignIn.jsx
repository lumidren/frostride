import { useState } from 'react';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { LanguageSwitch, Logo, PhoneSignIn } from '@frostride/ui';
import { api, formatPhone, t } from '@frostride/data';
import { useSession } from '../session.jsx';

export function SignIn() {
  const { refresh } = useSession();
  const [signupToken, setSignupToken] = useState(null);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (signupToken) {
    async function create(e) {
      e.preventDefault();
      setBusy(true);
      setError('');
      try {
        await api.signUpShipper({ signupToken, name });
        refresh();
      } catch (err) {
        setError(err.message);
        setBusy(false);
        if (err.code === 'signup_expired') setSignupToken(null);
      }
    }
    return (
      <Box component="form" onSubmit={create} noValidate sx={{ px: 3, pt: 'calc(env(safe-area-inset-top, 0px) + 48px)', pb: 4, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <Logo size={36} />
        <Box sx={{ mt: 3 }}>
          <Typography variant="h1" sx={{ mb: 1 }}>
            {t('Your company')}
          </Typography>
          <Typography sx={{ color: 'text.secondary' }}>{t('This name shows on bookings and receipts.')}</Typography>
        </Box>
        <TextField label={t('Company name')} value={name} onChange={(e) => setName(e.target.value)} autoFocus slotProps={{ htmlInput: { autoComplete: 'organization', maxLength: 80 } }} />
        {error && <Alert severity="error">{error}</Alert>}
        <Button type="submit" variant="contained" size="large" disabled={busy || name.trim().length < 2}>
          {busy ? t('Please wait…') : t('Create account')}
        </Button>
      </Box>
    );
  }

  return (
    <PhoneSignIn
      requestCode={(phone) => api.requestCode(phone)}
      formatPhone={formatPhone}
      langSwitch={<LanguageSwitch app="shipper" />}
      verify={async (phone, code) => {
        const res = await api.verifyCode(phone, code);
        if (res.isNew) setSignupToken(res.signupToken);
        else refresh();
      }}
    />
  );
}
