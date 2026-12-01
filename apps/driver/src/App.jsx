import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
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

const TABS = [
  { value: '/', label: 'Drive', icon: <LocalShippingOutlined /> },
  { value: '/earnings', label: 'Earnings', icon: <PaymentsOutlined /> },
  { value: '/account', label: 'Account', icon: <PersonOutlineRounded /> },
];

function Shell() {
  const { me, loading } = useSession();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading && me === undefined) {
    return (
      <MobileShell>
        <Box sx={{ display: 'grid', placeItems: 'center', height: '100%' }}>
          <CircularProgress aria-label="Loading" />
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

  const tab = TABS.find((t) => t.value !== '/' && location.pathname.startsWith(t.value))?.value ?? '/';
  return (
    <MobileShell tabs={<TabBar items={TABS} value={tab} onChange={(v) => navigate(v)} />}>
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
