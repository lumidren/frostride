import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress } from '@mui/material';
import MapOutlined from '@mui/icons-material/MapOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import PersonOutlineRounded from '@mui/icons-material/PersonOutlineRounded';
import { MobileShell, TabBar } from '@frostride/ui';
import { SessionProvider, useSession } from './session.jsx';
import { SignIn } from './screens/SignIn.jsx';
import { Book } from './screens/Book.jsx';
import { LiveTrip } from './screens/LiveTrip.jsx';
import { Trips } from './screens/Trips.jsx';
import { TripDetails } from './screens/TripDetails.jsx';
import { Account } from './screens/Account.jsx';
import { Track } from './screens/Track.jsx';

const TABS = [
  { value: '/', label: 'Book', icon: <MapOutlined /> },
  { value: '/trips', label: 'Trips', icon: <ReceiptLongOutlined /> },
  { value: '/account', label: 'Account', icon: <PersonOutlineRounded /> },
];

function tabFor(pathname) {
  if (pathname.startsWith('/trips')) return '/trips';
  if (pathname.startsWith('/account')) return '/account';
  return '/';
}

function Shell() {
  const { me, loading, error, refresh } = useSession();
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

  if (error && me === undefined) {
    return (
      <MobileShell>
        <Box sx={{ p: 3, display: 'grid', gap: 2 }}>
          <Alert severity="error">{error.message}</Alert>
          <Button variant="contained" onClick={refresh}>
            Try again
          </Button>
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

  return (
    <MobileShell tabs={<TabBar items={TABS} value={tabFor(location.pathname)} onChange={(v) => navigate(v)} />}>
      <Routes>
        <Route path="/" element={<Book />} />
        <Route path="/trip/:id" element={<LiveTrip />} />
        <Route path="/trips" element={<Trips />} />
        <Route path="/trips/:id" element={<TripDetails />} />
        <Route path="/account" element={<Account />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </MobileShell>
  );
}

export function App() {
  const location = useLocation();
  // Tracking links work without signing in.
  if (location.pathname.startsWith('/t/')) {
    return (
      <MobileShell>
        <Routes>
          <Route path="/t/:token" element={<Track />} />
        </Routes>
      </MobileShell>
    );
  }
  return (
    <SessionProvider>
      <Shell />
    </SessionProvider>
  );
}
