import { Box, Button, Typography } from '@mui/material';
import { InfoRow, LanguageSwitch, Page, SectionLabel, StatusChip, colors } from '@frostride/ui';
import { APP_VERSION, SUPPORT_PHONE, formatPhone, formatPlate, ltr, t } from '@frostride/data';
import { useSession } from '../session.jsx';

/** How far the review of the documents is, in the app's language. */
function docStatus(status) {
  if (status === 'approved' || status === 'suspended') return { label: t('Approved'), tone: 'live' };
  if (status === 'rejected') return { label: t('Not approved'), tone: 'neutral' };
  return { label: t('Under review'), tone: 'info' };
}

/** The server names each document in English; name it here by its kind instead. */
function docLabel(d) {
  if (d.kind === 'license') return t('Driving license');
  if (d.kind === 'truck') return t('Truck license');
  return d.label;
}

export function Account() {
  const { me, signOut } = useSession();
  const doc = docStatus(me.status);
  return (
    <Page title={t('Account')}>
      <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: '14px', px: 2, py: 1, mb: 3 }}>
        <InfoRow label={t('Name')} value={me.name} />
        <InfoRow label={t('Truck plate')} value={formatPlate(me.plate)} />
        <InfoRow label={t('Phone')} value={formatPhone(me.phone)} />
      </Box>

      <SectionLabel>{t('Documents')}</SectionLabel>
      <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: '14px', px: 2, py: 0.5, mb: me.status === 'suspended' || me.reviewNote ? 1.5 : 3 }}>
        {(me.documents ?? []).map((d, i) => (
          <Box key={d.kind} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 1.25, borderTop: i ? `1px solid ${colors.line}` : 'none' }}>
            <Typography variant="body2">{docLabel(d)}</Typography>
            <StatusChip label={doc.label} tone={doc.tone} />
          </Box>
        ))}
      </Box>
      {me.reviewNote && (
        <Typography variant="body2" sx={{ mb: 3 }}>
          {me.reviewNote}
        </Typography>
      )}
      {me.status === 'suspended' && (
        <Typography variant="body2" sx={{ fontWeight: 600, mb: 3 }}>
          {t('Your account is on hold. Call Frostride.')}
        </Typography>
      )}

      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, border: `1px solid ${colors.line}`, borderRadius: '14px', px: 2, py: 1.25, mb: 3 }}>
        <Typography variant="body2">{t('Language')}</Typography>
        <LanguageSwitch app="driver" />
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
    </Page>
  );
}
