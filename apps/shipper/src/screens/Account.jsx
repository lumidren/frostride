import { useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { InfoRow, Page, SectionLabel, colors } from '@frostride/ui';
import { APP_VERSION, SUPPORT_PHONE, api, formatPhone } from '@frostride/data';
import { useSession } from '../session.jsx';
import { PlacePicker } from '../components/PlacePicker.jsx';

export function Account() {
  const { me, refresh, signOut } = useSession();
  const [picking, setPicking] = useState(false);
  return (
    <Page title="Account">
      <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: '14px', px: 2, py: 1, mb: 3 }}>
        <InfoRow label="Company" value={me.name} />
        <InfoRow label="Phone" value={formatPhone(me.phone)} />
        <InfoRow label="Payment" value={me.invoiceEnabled ? 'Cash or company invoice' : 'Cash to the driver'} />
      </Box>

      <SectionLabel>Usual pickup</SectionLabel>
      <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: '14px', px: 2, py: 1.5, mb: 3, display: 'flex', alignItems: 'center', gap: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600 }}>{me.address?.name ?? 'Not set'}</Typography>
          {me.address?.detail && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {me.address.detail}
            </Typography>
          )}
        </Box>
        <Button size="small" onClick={() => setPicking(true)}>
          Change
        </Button>
      </Box>

      {SUPPORT_PHONE && (
        <Button component="a" href={`tel:${SUPPORT_PHONE.replace(/[^\d+]/g, '')}`} fullWidth size="large" sx={{ mb: 1.5 }}>
          Call Frostride: {SUPPORT_PHONE}
        </Button>
      )}
      <Button variant="outlined" fullWidth size="large" onClick={signOut}>
        Sign out
      </Button>
      <Typography variant="caption" component="p" sx={{ color: 'text.secondary', textAlign: 'center', mt: 1.5 }}>
        Frostride {APP_VERSION}
      </Typography>

      <PlacePicker
        open={picking}
        title="Usual pickup"
        near={me.address}
        onClose={() => setPicking(false)}
        onSelect={async (p) => {
          setPicking(false);
          await api.setAddress(p);
          refresh();
        }}
      />
    </Page>
  );
}
