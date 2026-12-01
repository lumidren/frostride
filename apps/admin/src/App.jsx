import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { Box, Button, CircularProgress, List, ListItemButton, ListItemIcon, ListItemText, Typography } from '@mui/material';
import LocalShippingOutlined from '@mui/icons-material/LocalShippingOutlined';
import BadgeOutlined from '@mui/icons-material/BadgeOutlined';
import StorefrontOutlined from '@mui/icons-material/StorefrontOutlined';
import SellOutlined from '@mui/icons-material/SellOutlined';
import { APP_VERSION } from '@frostride/data';
import { Logo, colors } from '@frostride/ui';
import { SessionProvider, useSession } from './session.jsx';
import { SignIn } from './screens/SignIn.jsx';
import { Trips } from './screens/Trips.jsx';
import { Drivers } from './screens/Drivers.jsx';
import { Shippers } from './screens/Shippers.jsx';
import { Pricing } from './screens/Pricing.jsx';
import { usePendingDrivers } from './components/usePendingDrivers.js';

const MENU = [
  { to: '/trips', label: 'Trips', icon: <LocalShippingOutlined /> },
  { to: '/drivers', label: 'Drivers', icon: <BadgeOutlined /> },
  { to: '/shippers', label: 'Shippers', icon: <StorefrontOutlined /> },
  { to: '/pricing', label: 'Pricing', icon: <SellOutlined /> },
];

function Menu() {
  const { me, signOut } = useSession();
  const pending = usePendingDrivers();
  return (
    <Box
      component="nav"
      aria-label="Main"
      sx={{ width: 232, flexShrink: 0, borderRight: `1px solid ${colors.line}`, display: 'flex', flexDirection: 'column', p: 2, gap: 2, position: 'sticky', top: 0, height: '100vh' }}
    >
      <Box sx={{ px: 1, py: 1 }}>
        <Logo size={30} />
      </Box>
      <List sx={{ display: 'grid', gap: 0.5, p: 0 }}>
        {MENU.map((m) => (
          <ListItemButton key={m.to} component={NavLink} to={m.to} sx={{ '&.active': { bgcolor: colors.ice, color: colors.primaryDark, '& .MuiListItemIcon-root': { color: colors.primary } } }}>
            <ListItemIcon sx={{ minWidth: 36, color: 'text.secondary' }}>{m.icon}</ListItemIcon>
            <ListItemText primary={m.label} slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
            {m.to === '/drivers' && pending > 0 && (
              <Box component="span" aria-label={`${pending} waiting for review`} sx={{ minWidth: 22, height: 22, px: 0.75, borderRadius: 11, bgcolor: colors.primary, color: '#fff', fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center' }}>
                {pending}
              </Box>
            )}
          </ListItemButton>
        ))}
      </List>
      <Box sx={{ mt: 'auto', px: 1 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1, overflowWrap: 'anywhere' }}>
          {me.email}
        </Typography>
        <Button variant="outlined" size="small" onClick={signOut}>
          Sign out
        </Button>
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 1 }}>
          Frostride {APP_VERSION}
        </Typography>
      </Box>
    </Box>
  );
}

function Shell() {
  const { me, loading } = useSession();
  if (loading && me === undefined) {
    return (
      <Box sx={{ display: 'grid', placeItems: 'center', height: '100vh' }}>
        <CircularProgress aria-label="Loading" />
      </Box>
    );
  }
  if (!me) return <SignIn />;
  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <Menu />
      <Box component="main" sx={{ flex: 1, minWidth: 0 }}>
        <Routes>
          <Route path="/trips" element={<Trips />} />
          <Route path="/trips/:id" element={<Trips />} />
          <Route path="/drivers" element={<Drivers />} />
          <Route path="/drivers/:id" element={<Drivers />} />
          <Route path="/shippers" element={<Shippers />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="*" element={<Navigate to="/trips" replace />} />
        </Routes>
      </Box>
    </Box>
  );
}

export function App() {
  return (
    <SessionProvider>
      <Shell />
    </SessionProvider>
  );
}
