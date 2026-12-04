import { useState } from 'react';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { LanguageSwitch, Logo, PhoneSignIn, PhotoInput } from '@frostride/ui';
import { MAX_PALLETS, api, formatPhone, t } from '@frostride/data';
import { useSession } from '../session.jsx';

// An example plate, in the Latin letters the field takes: the same in both languages.
const PLATE_EXAMPLE = 'CAI 1234';

function SignUp({ signupToken, onDone, onRestart }) {
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [capacity, setCapacity] = useState('');
  const [license, setLicense] = useState(null);
  const [truck, setTruck] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.signUpDriver({ signupToken, name, plate, capacity: Number(capacity), documents: { license, truck } });
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
      if (err.code === 'signup_expired') onRestart();
    }
  }

  const ready = name.trim().split(/\s+/).length >= 2 && plate.trim().length >= 5 && Number(capacity) > 0 && license && truck;

  return (
    <Box component="form" onSubmit={submit} noValidate sx={{ px: 3, pt: 'calc(env(safe-area-inset-top, 0px) + 40px)', pb: 4, display: 'flex', flexDirection: 'column', gap: 2.25 }}>
      <Logo size={36} sub={t('Driver')} />
      <Box sx={{ mt: 2 }}>
        <Typography variant="h1" sx={{ mb: 1 }}>
          {t('You and your truck')}
        </Typography>
        <Typography sx={{ color: 'text.secondary' }}>{t('We check your documents before your first load.')}</Typography>
      </Box>
      <TextField label={t('Full name')} value={name} onChange={(e) => setName(e.target.value)} helperText={t('First and last name')} slotProps={{ htmlInput: { autoComplete: 'name', maxLength: 80 } }} />
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
        <TextField
          label={t('Truck plate')}
          placeholder={PLATE_EXAMPLE}
          value={plate}
          onChange={(e) => setPlate(e.target.value.toUpperCase())}
          helperText={t('Latin letters and numbers')}
          slotProps={{ htmlInput: { autoCapitalize: 'characters', maxLength: 9, dir: 'ltr' } }}
        />
        <TextField
          label={t('Pallets it holds')}
          value={capacity}
          onChange={(e) => setCapacity(e.target.value.replace(/\D/g, '').slice(0, 2))}
          helperText={t('Up to {max}', { max: MAX_PALLETS })}
          slotProps={{ htmlInput: { inputMode: 'numeric' } }}
        />
      </Box>
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
          {t('Driving license')}
        </Typography>
        <PhotoInput value={license} onChange={setLicense} label={t('Photo of your driving license')} name="license-photo" />
      </Box>
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
          {t('Truck license')}
        </Typography>
        <PhotoInput value={truck} onChange={setTruck} label={t('Photo of the truck license')} name="truck-photo" />
      </Box>
      {error && <Alert severity="error">{error}</Alert>}
      <Button type="submit" variant="contained" size="large" disabled={busy || !ready}>
        {busy ? t('Sending…') : t('Send for review')}
      </Button>
    </Box>
  );
}

export function SignIn() {
  const { refresh } = useSession();
  const [signupToken, setSignupToken] = useState(null);

  if (signupToken) return <SignUp signupToken={signupToken} onDone={refresh} onRestart={() => setSignupToken(null)} />;

  return (
    <PhoneSignIn
      appName={t('Driver')}
      langSwitch={<LanguageSwitch app="driver" />}
      requestCode={(phone) => api.requestCode(phone)}
      formatPhone={formatPhone}
      verify={async (phone, code) => {
        const res = await api.verifyCode(phone, code);
        if (res.isNew) setSignupToken(res.signupToken);
        else refresh();
      }}
    />
  );
}
