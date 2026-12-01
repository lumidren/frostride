import { useState } from 'react';
import { Box, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';
import { EmptyState } from '@frostride/ui';
import { api, formatDate, formatDay, formatEGP, formatPhone } from '@frostride/data';
import { useQuery } from '@frostride/data/react';
import { Header, matches } from '../components/Header.jsx';

export function Shippers() {
  const { data: shippers } = useQuery(() => api.shippers(), []);
  const [search, setSearch] = useState('');
  const list = (shippers ?? []).filter((s) => matches(search, s.name, s.phone, formatPhone(s.phone), s.region));

  return (
    <Box>
      <Header title="Shippers" search={search} onSearch={setSearch} placeholder="Search shippers" />
      <Box sx={{ px: 2, pb: 4 }}>
        {shippers && list.length === 0 ? (
          <EmptyState title="No shippers match your search" />
        ) : (
          <Table aria-label="Shippers">
            <TableHead>
              <TableRow>
                <TableCell>Company</TableCell>
                <TableCell>Phone</TableCell>
                <TableCell>Region</TableCell>
                <TableCell align="right">Trips</TableCell>
                <TableCell align="right">Spent</TableCell>
                <TableCell>Last booking</TableCell>
                <TableCell>Joined</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {list.map((s) => (
                <TableRow key={s.id} hover>
                  <TableCell sx={{ fontWeight: 600 }}>{s.name}</TableCell>
                  <TableCell>{formatPhone(s.phone)}</TableCell>
                  <TableCell>{s.region}</TableCell>
                  <TableCell align="right">{s.tripCount}</TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {formatEGP(s.spent)}
                  </TableCell>
                  <TableCell>{s.lastTripAt ? formatDay(s.lastTripAt) : '–'}</TableCell>
                  <TableCell>{formatDate(s.joinedAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Box>
    </Box>
  );
}
