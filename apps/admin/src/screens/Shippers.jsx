import { useState } from 'react';
import { Alert, Box, Button, Switch, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { ConfirmDialog, EmptyState } from '@frostride/ui';
import { api, formatDate, formatDay, formatEGP, formatPhone } from '@frostride/data';
import { useAction, useQuery } from '@frostride/data/react';
import { Header, matches } from '../components/Header.jsx';

export function Shippers() {
  const { data: shippers, reload } = useQuery(() => api.shippers(), [], { refreshMs: 60_000, events: ['shippers', 'trip'], liveGapMs: 3000 });
  const [search, setSearch] = useState('');
  const [settle, setSettle] = useState(null);
  const [blocking, setBlocking] = useState(null);
  // Each change reloads the list at once.
  const block = useAction((s) => api.blockShipper(s.id, !s.blocked).finally(reload));
  const invoice = useAction((s) => api.setInvoice(s.id, !s.invoiceEnabled).finally(reload));
  // Sends the amount shown, so the server refuses if another invoice trip came in since.
  const paid = useAction((s) => api.invoicesPaid(s.id, s.unpaid).finally(reload));
  const list = (shippers ?? []).filter((s) => matches(search, s.name, s.phone, formatPhone(s.phone), s.area));

  return (
    <Box>
      <Header title="Shippers" search={search} onSearch={setSearch} placeholder="Search shippers" />
      <Box sx={{ px: 2, pb: 4 }}>
        {paid.error && (
          <Alert severity="warning" onClose={() => paid.setError(null)} sx={{ mb: 2 }}>
            {paid.error.message}
          </Alert>
        )}
        {shippers && list.length === 0 ? (
          <EmptyState title={search ? 'No shippers match your search' : 'No shippers yet'} />
        ) : (
          <Table aria-label="Shippers">
            <TableHead>
              <TableRow>
                <TableCell>Company</TableCell>
                <TableCell>Phone</TableCell>
                <TableCell align="right">Trips</TableCell>
                <TableCell align="right">Spent</TableCell>
                <TableCell>Last booking</TableCell>
                <TableCell>Joined</TableCell>
                <TableCell>Invoice</TableCell>
                <TableCell align="right">Unpaid invoices</TableCell>
                <TableCell>Access</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {list.map((s) => (
                <TableRow key={s.id} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{s.name}</TableCell>
                  <TableCell>{formatPhone(s.phone)}</TableCell>
                  <TableCell align="right">
                    {s.tripCount}
                    {s.lateCancels > 0 && (
                      <Typography variant="caption" component="div" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                        {s.lateCancels} cancelled after a truck was sent
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {formatEGP(s.spent)}
                  </TableCell>
                  <TableCell>{s.lastTripAt ? formatDay(s.lastTripAt) : '–'}</TableCell>
                  <TableCell>{formatDate(s.joinedAt)}</TableCell>
                  <TableCell>
                    <Switch
                      checked={s.invoiceEnabled}
                      onChange={() => invoice.run(s).catch(() => {})}
                      disabled={invoice.pending}
                      slotProps={{ input: { 'aria-label': `Let ${s.name} pay by invoice` } }}
                    />
                  </TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {s.unpaid > 0 ? (
                      <Button size="small" variant="outlined" onClick={() => setSettle(s)}>
                        {formatEGP(s.unpaid)} · mark paid
                      </Button>
                    ) : (
                      '–'
                    )}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {s.blocked ? (
                      <Button size="small" onClick={() => block.run(s).catch(() => {})} disabled={block.pending} aria-label={`Unblock ${s.name}`}>
                        Blocked · undo
                      </Button>
                    ) : (
                      <Button size="small" variant="outlined" onClick={() => setBlocking(s)} aria-label={`Block ${s.name}`}>
                        Block
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Box>
      <ConfirmDialog
        open={Boolean(settle)}
        title={settle ? `${settle.name} paid ${formatEGP(settle.unpaid)}?` : ''}
        confirmLabel="Mark paid"
        busy={paid.pending}
        onConfirm={() =>
          paid
            .run(settle)
            .catch(() => {})
            .finally(() => setSettle(null))
        }
        onClose={() => setSettle(null)}
      >
        Every delivered invoice trip for this company is marked as paid today.
      </ConfirmDialog>
      <ConfirmDialog
        open={Boolean(blocking)}
        title={blocking ? `Block ${blocking.name}?` : ''}
        confirmLabel="Block"
        busy={block.pending}
        onConfirm={() =>
          block
            .run(blocking)
            .catch(() => {})
            .finally(() => setBlocking(null))
        }
        onClose={() => setBlocking(null)}
      >
        They are signed out at once and cannot book. Loads still waiting for a truck are cancelled; trips with a truck already on the way go on.
      </ConfirmDialog>
    </Box>
  );
}
