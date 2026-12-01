import { useState } from 'react';
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { Logo, colors } from '@frostride/ui';
import { api } from '@frostride/data';
import { useSession } from '../session.jsx';

export function SignIn() {
  const { refresh } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [askCode, setAskCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.signInAdmin({ email, password, ...(askCode ? { code } : {}) });
      refresh();
    } catch (err) {
      // The password was right; the account also needs a code from the authenticator app.
      if (err.code === 'mfa_required') setAskCode(true);
      else setError(err.message);
      if (err.code === 'wrong_code') setCode('');
      setBusy(false);
    }
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', bgcolor: colors.surface, p: 2 }}>
      <Box component="form" onSubmit={submit} noValidate sx={{ width: '100%', maxWidth: 400, bgcolor: 'background.paper', border: `1px solid ${colors.line}`, borderRadius: '20px', p: 4, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <Logo size={32} />
        <Box>
          <Typography variant="h2" component="h1" sx={{ mb: 0.5 }}>
            Sign in
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {askCode ? 'Enter the 6-digit code from your authenticator app.' : 'For the Frostride operations team.'}
          </Typography>
        </Box>
        {askCode ? (
          <TextField
            label="Code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            autoFocus
            slotProps={{ htmlInput: { inputMode: 'numeric', autoComplete: 'one-time-code', 'aria-describedby': undefined } }}
          />
        ) : (
          <>
            <TextField label="Work email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus slotProps={{ htmlInput: { autoComplete: 'username' } }} />
            <TextField label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} slotProps={{ htmlInput: { autoComplete: 'current-password' } }} />
          </>
        )}
        {error && <Alert severity="error">{error}</Alert>}
        <Button type="submit" variant="contained" size="large" disabled={busy || (askCode && code.length !== 6)}>
          {busy ? 'Signing in…' : askCode ? 'Confirm' : 'Sign in'}
        </Button>
        {askCode && (
          <Button
            variant="text"
            onClick={() => {
              setAskCode(false);
              setCode('');
              setError('');
            }}
          >
            Back
          </Button>
        )}
      </Box>
    </Box>
  );
}
