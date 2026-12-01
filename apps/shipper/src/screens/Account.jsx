import { Box, Button } from '@mui/material';
import { InfoRow, Page, colors } from '@frostride/ui';
import { formatPhone } from '@frostride/data';
import { useSession } from '../session.jsx';

export function Account() {
  const { me, signOut } = useSession();
  return (
    <Page title="Account">
      <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: '14px', px: 2, py: 1, mb: 3 }}>
        <InfoRow label="Company" value={me.name} />
        <InfoRow label="Phone" value={formatPhone(me.phone)} />
      </Box>
      <Button variant="outlined" fullWidth size="large" onClick={signOut}>
        Sign out
      </Button>
    </Page>
  );
}
