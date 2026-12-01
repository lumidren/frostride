import { useState } from 'react';
import { Box, Button, Switch, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';
import { ConfirmDialog, EmptyState } from '@frostride/ui';
import { api, formatDate, formatDay, formatEGP, formatPhone } from '@frostride/data';
import { useAction, useQuery } from '@frostride/data/react';
import { Header, matches } from '../components/Header.jsx';

export function Shippers() {
  const { data: shippers } = useQuery(() => api.shippers(), [], { refreshMs: 60_000 });
  const [search, setSearch] = useState('');
  const [settle, setSettle] = useState(null);
  const invoice = useAction((s) => api.setInvoice(s.id, !s.invoiceEnabled));
  const paid = useAction((s) => api.invoicesPaid(s.id));
  const list = (shippers ?? []).filter((s) => matches(search, s.name, s.phone, formatPhone(s.phone), s.area));

  return (
    <Box>
      <Header title="Shippers" search={search} onSearch={setSearch} placeholder="Search shippers" />
      <Box sx={{ px: 2, pb: 4 }}>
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
              </TableRow>
            </TableHead>
            <TableBody>
              {list.map((s) => (
                <TableRow key={s.id} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{s.name}</TableCell>
                  <TableCell>{formatPhone(s.phone)}</TableCell>
                  <TableCell align="right">{s.tripCount}</TableCell>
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
    </Box>
  );
}
