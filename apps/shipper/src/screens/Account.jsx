import { useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { InfoRow, LanguageSwitch, Page, SectionLabel, colors } from '@frostride/ui';
import { APP_VERSION, SUPPORT_PHONE, api, formatPhone, ltr, t } from '@frostride/data';
import { useSession } from '../session.jsx';
import { PlacePicker } from '../components/PlacePicker.jsx';

export function Account() {
  const { me, refresh, signOut } = useSession();
  const [picking, setPicking] = useState(false);
  return (
    <Page title={t('Account')}>
      <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: '14px', px: 2, py: 1, mb: 3 }}>
        <InfoRow label={t('Company')} value={me.name} />
        <InfoRow label={t('Phone')} value={formatPhone(me.phone)} />
        <InfoRow label={t('Payment')} value={me.invoiceEnabled ? t('Cash or company invoice') : t('Cash to the driver')} />
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, py: 0.75 }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('Language')}
          </Typography>
          <LanguageSwitch app="shipper" />
        </Box>
      </Box>

      <SectionLabel>{t('Usual pickup')}</SectionLabel>
      <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: '14px', px: 2, py: 1.5, mb: 3, display: 'flex', alignItems: 'center', gap: 2 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 600 }}>{me.address?.name ?? t('Not set')}</Typography>
          {me.address?.detail && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {me.address.detail}
            </Typography>
          )}
        </Box>
        <Button size="small" onClick={() => setPicking(true)}>
          {t('Change')}
        </Button>
      </Box>

      {SUPPORT_PHONE && (
        <Button component="a" href={`tel:${SUPPORT_PHONE.replace(/[^\d+]/g, '')}`} fullWidth size="large" sx={{ mb: 1.5 }}>
          {t('Call Frostride: {phone}', { phone: ltr(SUPPORT_PHONE) })}
        </Button>
      )}
      <Button variant="outlined" fullWidth size="large" onClick={signOut}>
        {t('Sign out')}
      </Button>
      <Typography variant="caption" component="p" sx={{ color: 'text.secondary', textAlign: 'center', mt: 1.5 }}>
        Frostride {APP_VERSION}
      </Typography>

      <PlacePicker
        open={picking}
        title={t('Usual pickup')}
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
