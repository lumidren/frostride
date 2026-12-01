import { useState } from 'react';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { Logo, PhoneSignIn, PhotoInput } from '@frostride/ui';
import { MAX_PALLETS, api, formatPhone } from '@frostride/data';
import { useSession } from '../session.jsx';

function SignUp({ phone, onDone }) {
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
      await api.signUpDriver({ phone, name, plate, capacity: Number(capacity), documents: { license, truck } });
      onDone();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const ready = name.trim().length >= 3 && plate.trim().length >= 5 && Number(capacity) > 0 && license && truck;

  return (
    <Box component="form" onSubmit={submit} noValidate sx={{ px: 3, pt: 'calc(env(safe-area-inset-top, 0px) + 40px)', pb: 4, display: 'flex', flexDirection: 'column', gap: 2.25 }}>
      <Logo size={36} sub="Driver" />
      <Box sx={{ mt: 2 }}>
        <Typography variant="h1" sx={{ mb: 1 }}>
          You and your truck
        </Typography>
        <Typography sx={{ color: 'text.secondary' }}>We check your documents before your first load.</Typography>
      </Box>
      <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} slotProps={{ htmlInput: { autoComplete: 'name', maxLength: 60 } }} />
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
        <TextField
          label="Truck plate"
          placeholder="CAI 1234"
          value={plate}
          onChange={(e) => setPlate(e.target.value.toUpperCase())}
          slotProps={{ htmlInput: { autoCapitalize: 'characters', maxLength: 9 } }}
        />
        <TextField
          label="Pallets it holds"
          value={capacity}
          onChange={(e) => setCapacity(e.target.value.replace(/\D/g, '').slice(0, 2))}
          helperText={`Up to ${MAX_PALLETS}`}
          slotProps={{ htmlInput: { inputMode: 'numeric' } }}
        />
      </Box>
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
          Driving license
        </Typography>
        <PhotoInput value={license} onChange={setLicense} label="Photo of your driving license" name="license-photo" />
      </Box>
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
          Truck license
        </Typography>
        <PhotoInput value={truck} onChange={setTruck} label="Photo of the truck license" name="truck-photo" />
      </Box>
      {error && <Alert severity="error">{error}</Alert>}
      <Button type="submit" variant="contained" size="large" disabled={busy || !ready}>
        {busy ? 'Sending…' : 'Send for review'}
      </Button>
    </Box>
  );
}

export function SignIn() {
  const { refresh } = useSession();
  const [newPhone, setNewPhone] = useState(null);

  if (newPhone) return <SignUp phone={newPhone} onDone={refresh} />;

  return (
    <PhoneSignIn
      appName="Driver"
      requestCode={(phone) => api.requestCode(phone)}
      formatPhone={formatPhone}
      verify={async (phone, code) => {
        const res = await api.verifyCode('driver', phone, code);
        if (res.isNew) setNewPhone(phone);
        else refresh();
      }}
      hint={
        api.demo
          ? (step) =>
              step === 'phone'
                ? 'Demo build: use 0100 555 0201 for an approved driver, or any other number to sign up.'
                : 'Demo build: any 4 digits work.'
          : undefined
      }
    />
  );
}
