// Development page showing the shared theme and components side by side.

import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Box, Button, Chip, Divider, IconButton, Typography } from '@mui/material';
import CallOutlined from '@mui/icons-material/CallOutlined';
import MapOutlined from '@mui/icons-material/MapOutlined';
import ReceiptLongOutlined from '@mui/icons-material/ReceiptLongOutlined';
import PersonOutlineRounded from '@mui/icons-material/PersonOutlineRounded';
import { routeBetween } from '@frostride/data';
import {
  BottomSheet,
  ChoiceChips,
  CountStepper,
  FrostrideProvider,
  Glass,
  InfoRow,
  LiveDot,
  Logo,
  SectionLabel,
  StatusSteps,
  TabBar,
  TempReading,
  TopBar,
  colors,
} from '../src/index.js';
import { FitBounds, MapView, PlaceMarker, RouteLine, TruckMarker } from '../src/map/index.jsx';

const STEPS = [
  { key: 'accepted', label: 'Accepted' },
  { key: 'at_pickup', label: 'At pickup' },
  { key: 'on_road', label: 'On the road' },
  { key: 'delivered', label: 'Delivered' },
];

const route = routeBetween('obour', 'tanta');
const mid = route.points[Math.floor(route.points.length * 0.45)];
const next = route.points[Math.floor(route.points.length * 0.45) + 1];

function Phone({ children, title }) {
  return (
    <Box>
      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 1 }}>
        {title}
      </Typography>
      <Box sx={{ position: 'relative', width: 390, height: 844, borderRadius: '36px', overflow: 'hidden', border: `1px solid ${colors.line}`, boxShadow: '0 20px 60px rgba(11,31,51,.12)' }}>
        {children}
      </Box>
    </Box>
  );
}

function Kit() {
  const [temp, setTemp] = useState('chilled');
  const [pallets, setPallets] = useState(6);
  const [tab, setTab] = useState('book');
  const tabs = (
    <TabBar
      value={tab}
      onChange={setTab}
      items={[
        { value: 'book', label: 'Book', icon: <MapOutlined /> },
        { value: 'trips', label: 'Trips', icon: <ReceiptLongOutlined /> },
        { value: 'account', label: 'Account', icon: <PersonOutlineRounded /> },
      ]}
    />
  );

  return (
    <Box sx={{ p: 4, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'flex-start', bgcolor: colors.surface, minHeight: '100vh' }}>
      <Box sx={{ width: 380, display: 'flex', flexDirection: 'column', gap: 3 }}>
        <Logo size={36} />
        <Box>
          <SectionLabel>Colours</SectionLabel>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 1 }}>
            {Object.entries(colors)
              .filter(([k]) => k !== 'dangerSoft')
              .map(([k, v]) => (
                <Box key={k}>
                  <Box sx={{ height: 44, borderRadius: '10px', bgcolor: v, border: `1px solid ${colors.line}` }} />
                  <Typography variant="caption" sx={{ display: 'block', mt: 0.5, fontSize: 11 }}>
                    {k}
                  </Typography>
                </Box>
              ))}
          </Box>
        </Box>
        <Box>
          <SectionLabel>Type</SectionLabel>
          <Typography variant="h1">Refrigerated trucks</Typography>
          <Typography variant="h3">Trip to Alexandria</Typography>
          <Typography variant="body1">Body text reads like this.</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Secondary text for details.
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <SectionLabel>Buttons</SectionLabel>
          <Button variant="contained" size="large" fullWidth>
            Book truck · EGP 5,810
          </Button>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button variant="outlined">Cancel</Button>
            <Button variant="text">Details</Button>
            <Button variant="contained" disabled>
              Disabled
            </Button>
          </Box>
        </Box>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <SectionLabel>Controls</SectionLabel>
          <ChoiceChips
            label="Temperature"
            value={temp}
            onChange={setTemp}
            options={[
              { value: 'frozen', label: 'Frozen', hint: '−18°C' },
              { value: 'chilled', label: 'Chilled', hint: '2–8°C' },
              { value: 'cool', label: 'Cool', hint: '12–18°C' },
            ]}
          />
          <CountStepper label="Pallets" unit="pallets" value={pallets} onChange={setPallets} max={24} />
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <Chip size="small" label="On the road" color="primary" />
            <Chip size="small" label="Delivered" variant="outlined" />
            <LiveDot />
            <Typography variant="body2">Live</Typography>
          </Box>
          <TempReading value="4.8°C" rangeLabel="2 to 8°C" />
          <TempReading value="9.4°C" rangeLabel="2 to 8°C" ok={false} />
        </Box>
      </Box>

      <Phone title="Glass over the map">
        <MapView>
          <RouteLine points={route.points.slice(0, Math.floor(route.points.length * 0.45) + 1)} variant="done" />
          <RouteLine points={route.points.slice(Math.floor(route.points.length * 0.45))} />
          <PlaceMarker position={route.points[0]} kind="pickup" />
          <PlaceMarker position={route.points.at(-1)} kind="dropoff" />
          <TruckMarker position={mid} bearing={Math.atan2(next[1] - mid[1], next[0] - mid[0]) * (180 / Math.PI)} />
          <FitBounds points={route.points} fitKey="kit" padding={{ top: 80, bottom: 420 }} />
        </MapView>
        <Glass sx={{ position: 'absolute', top: 12, left: 12, right: 12, px: 2, py: 1.25, display: 'flex', alignItems: 'center', gap: 1 }}>
          <LiveDot />
          <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>
            Trip to Tanta
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            FR-60412
          </Typography>
        </Glass>
        <BottomSheet bottom={64} peek={<Typography sx={{ fontWeight: 600 }}>On the road · 1 h 10 min</Typography>}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
            <Box sx={{ flex: 1 }}>
              <Typography variant="h4">Hany Saber</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                CAI 4821 · 12 pallets
              </Typography>
            </Box>
            <IconButton aria-label="Call driver" sx={{ bgcolor: colors.ice, color: 'primary.main', width: 48, height: 48 }}>
              <CallOutlined />
            </IconButton>
          </Box>
          <StatusSteps steps={STEPS} current="on_road" />
          <Divider sx={{ my: 1.5 }} />
          <InfoRow label="Arrives" value="in 1 h 10 min · 16:40" strong />
          <Box sx={{ mt: 1 }}>
            <TempReading value="4.6°C" rangeLabel="2 to 8°C" />
          </Box>
        </BottomSheet>
        {tabs}
      </Phone>

      <Phone title="Scrolling page">
        <Box sx={{ position: 'absolute', inset: 0, overflowY: 'auto', bgcolor: 'background.default' }}>
          <TopBar title="Trips" />
          <Box sx={{ p: 2 }}>
            <SectionLabel>Upcoming</SectionLabel>
            {['Alexandria Port', 'Tanta', 'Mansoura'].map((p, i) => (
              <Box key={p} sx={{ py: 1.5, borderBottom: `1px solid ${colors.line}` }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <Typography sx={{ fontWeight: 600 }}>Obour Market to {p}</Typography>
                  <Typography sx={{ fontWeight: 600 }}>EGP {(5810 - i * 1300).toLocaleString('en')}</Typography>
                </Box>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  Tomorrow, 07:00 · Chilled · 10 pallets
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
        {tabs}
      </Phone>
    </Box>
  );
}

createRoot(document.getElementById('root')).render(
  <FrostrideProvider>
    <Kit />
  </FrostrideProvider>,
);
