import { Box, Button, Typography } from '@mui/material';
import { InfoRow, Page, SectionLabel, StatusChip, colors } from '@frostride/ui';
import { useSession } from '../session.jsx';

const DOC_STATUS = {
  pending: { label: 'Under review', tone: 'info' },
  approved: { label: 'Approved', tone: 'live' },
  suspended: { label: 'Approved', tone: 'live' },
  rejected: { label: 'Not approved', tone: 'neutral' },
};

export function Account() {
  const { me, signOut } = useSession();
  const doc = DOC_STATUS[me.status] ?? DOC_STATUS.pending;
  return (
    <Page title="Account">
      <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: '14px', px: 2, py: 1, mb: 3 }}>
        <InfoRow label="Name" value={me.name} />
        <InfoRow label="Truck plate" value={me.plate} />
      </Box>

      <SectionLabel>Documents</SectionLabel>
      <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: '14px', px: 2, py: 0.5, mb: me.status === 'suspended' ? 1.5 : 3 }}>
        {(me.documents ?? []).map((d, i) => (
          <Box key={d.kind} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 1.25, borderTop: i ? `1px solid ${colors.line}` : 'none' }}>
            <Typography variant="body2">{d.label}</Typography>
            <StatusChip label={doc.label} tone={doc.tone} />
          </Box>
        ))}
      </Box>
      {me.status === 'suspended' && (
        <Typography variant="body2" sx={{ fontWeight: 600, mb: 3 }}>
          Your account is on hold. Call Frostride support.
        </Typography>
      )}

      <Button variant="outlined" fullWidth size="large" onClick={signOut}>
        Sign out
      </Button>
    </Page>
  );
}
