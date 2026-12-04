import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { shell, t } from '@frostride/data';
import { Box, CircularProgress } from '@mui/material';
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined';
import PaymentsOutlined from '@mui/icons-material/PaymentsOutlined';
import PersonOutlineRounded from '@mui/icons-material/PersonOutlineRounded';
import { MobileShell, TabBar } from '@frostride/ui';
import { SessionProvider, useSession } from './session.jsx';
import { SignIn } from './screens/SignIn.jsx';
import { Drive } from './screens/Drive.jsx';
import { Earnings } from './screens/Earnings.jsx';
import { Account } from './screens/Account.jsx';

function Shell() {
  const { me, loading } = useSession();
  const location = useLocation();
  const navigate = useNavigate();

  // The Android app runs its background service while the driver is online or on a trip;
  // it asks the server again when the driver signs in or out or goes online or offline.
  useEffect(() => {
    shell()?.check();
  }, [me?.id, me?.online]);

  if (loading && me === undefined) {
    return (
      <MobileShell>
        <Box sx={{ display: 'grid', placeItems: 'center', height: '100%' }}>
          <CircularProgress aria-label={t('Loading')} />
        </Box>
      </MobileShell>
    );
  }

  if (!me) {
    return (
      <MobileShell>
        <SignIn />
      </MobileShell>
    );
  }

  const tabs = [
    { value: '/', label: t('Drive'), icon: <LocalShippingOutlined /> },
    { value: '/earnings', label: t('Earnings'), icon: <PaymentsOutlined /> },
    { value: '/account', label: t('Account'), icon: <PersonOutlineRounded /> },
  ];
  const tab = tabs.find((x) => x.value !== '/' && location.pathname.startsWith(x.value))?.value ?? '/';
  return (
    <MobileShell tabs={<TabBar items={tabs} value={tab} onChange={(v) => navigate(v)} />}>
      <Routes>
        <Route path="/" element={<Drive />} />
        <Route path="/earnings" element={<Earnings />} />
        <Route path="/account" element={<Account />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </MobileShell>
  );
}

export function App() {
  return (
    <SessionProvider>
      <Shell />
    </SessionProvider>
  );
}
