import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, Dialog, IconButton, Snackbar, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { ConfirmDialog, EmptyState, InfoRow, SectionLabel, StatusChip, colors } from '@frostride/ui';
import { api, formatDate, formatPhone, placeById } from '@frostride/data';
import { useAction, useQuery } from '@frostride/data/react';
import { Header, matches } from '../components/Header.jsx';

const STATUS = {
  pending: { label: 'Waiting for review', tone: 'info' },
  approved: { label: 'Approved', tone: 'live' },
  suspended: { label: 'Suspended', tone: 'neutral' },
  rejected: { label: 'Not approved', tone: 'neutral' },
};

const DONE = {
  approve: 'approved. They can go online now.',
  reject: 'not approved.',
  suspend: 'suspended. They cannot take loads until you lift it.',
  reinstate: 'can take loads again.',
};

function DriverDialog({ driver, onClose, onDone }) {
  const [confirm, setConfirm] = useState(null);
  const review = useAction((decision) => api.reviewDriver(driver.id, decision));
  const base = placeById(driver.baseId);

  async function decide(decision) {
    try {
      await review.run(decision);
      setConfirm(null);
      onDone(`${driver.name} ${DONE[decision]}`);
    } catch {
      setConfirm(null);
    }
  }

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth aria-labelledby="driver-title">
      <Box sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
          <Typography id="driver-title" variant="h2" component="h2" sx={{ flex: 1 }}>
            {driver.name}
          </Typography>
          <StatusChip label={STATUS[driver.status].label} tone={STATUS[driver.status].tone} />
          <IconButton aria-label="Close" onClick={onClose} edge="end">
            <CloseRounded />
          </IconButton>
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 3 }}>
          <Box>
            <SectionLabel>Driver and truck</SectionLabel>
            <InfoRow label="Phone" value={formatPhone(driver.phone)} />
            <InfoRow label="Plate" value={driver.plate} />
            <InfoRow label="Pallets" value={driver.capacity} />
            <InfoRow label="Base" value={base ? base.name : '–'} />
            <InfoRow label="Joined" value={formatDate(driver.joinedAt)} />
            <InfoRow label="Trips done" value={driver.tripCount} />
          </Box>
          <Box>
            <SectionLabel>Documents</SectionLabel>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              {(driver.documents ?? []).map((d) => (
                <Box component="figure" key={d.kind} sx={{ m: 0 }}>
                  <Box component="a" href={d.image} target="_blank" rel="noreferrer" aria-label={`Open ${d.label} full size`} sx={{ display: 'block' }}>
                    <Box component="img" src={d.image} alt={`${d.label} of ${driver.name}`} sx={{ width: '100%', aspectRatio: '8 / 5', objectFit: 'cover', borderRadius: '12px', border: `1px solid ${colors.line}`, bgcolor: colors.surface }} />
                  </Box>
                  <Typography component="figcaption" variant="body2" sx={{ mt: 0.5, fontWeight: 600 }}>
                    {d.label}
                  </Typography>
                  {(d.number || d.expires) && (
                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                      {d.number} · valid until {d.expires}
                    </Typography>
                  )}
                </Box>
              ))}
            </Box>
          </Box>
        </Box>

        {review.error && (
          <Alert severity="error" sx={{ mt: 2 }}>
            {review.error.message}
          </Alert>
        )}

        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 3 }}>
          {driver.status === 'pending' && (
            <>
              <Button variant="outlined" onClick={() => setConfirm('reject')} disabled={review.pending}>
                Reject
              </Button>
              <Button variant="contained" onClick={() => decide('approve')} disabled={review.pending}>
                Approve
              </Button>
            </>
          )}
          {driver.status === 'approved' && (
            <Button variant="outlined" onClick={() => setConfirm('suspend')} disabled={review.pending || driver.busy}>
              {driver.busy ? 'On a trip now' : 'Suspend'}
            </Button>
          )}
          {driver.status === 'suspended' && (
            <Button variant="contained" onClick={() => decide('reinstate')} disabled={review.pending}>
              Lift suspension
            </Button>
          )}
        </Box>
      </Box>

      <ConfirmDialog
        open={confirm === 'reject'}
        title={`Reject ${driver.name}?`}
        confirmLabel="Reject"
        busy={review.pending}
        onConfirm={() => decide('reject')}
        onClose={() => setConfirm(null)}
      >
        They will not be able to take loads. Call them to say which document needs fixing.
      </ConfirmDialog>
      <ConfirmDialog
        open={confirm === 'suspend'}
        title={`Suspend ${driver.name}?`}
        confirmLabel="Suspend"
        busy={review.pending}
        onConfirm={() => decide('suspend')}
        onClose={() => setConfirm(null)}
      >
        They go offline and get no new loads until you lift the suspension.
      </ConfirmDialog>
    </Dialog>
  );
}

export function Drivers() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: drivers } = useQuery(() => api.drivers(), []);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(null);
  const [toast, setToast] = useState('');

  const all = drivers ?? [];
  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, suspended: 0, rejected: 0 };
    for (const d of all) c[d.status]++;
    return c;
  }, [all]);

  // Start on the review queue when there is one.
  useEffect(() => {
    if (filter === null && drivers) setFilter(counts.pending ? 'pending' : 'approved');
  }, [filter, drivers, counts.pending]);

  const list = all.filter((d) => d.status === filter).filter((d) => matches(search, d.name, d.phone, d.plate, formatPhone(d.phone)));
  const selected = id ? all.find((d) => d.id === id) : null;

  return (
    <Box>
      <Header
        title="Drivers"
        search={search}
        onSearch={setSearch}
        placeholder="Search drivers"
        filter={filter}
        onFilter={setFilter}
        filters={[
          { value: 'pending', label: 'Waiting for review', count: counts.pending },
          { value: 'approved', label: 'Approved', count: counts.approved },
          { value: 'suspended', label: 'Suspended', count: counts.suspended },
          { value: 'rejected', label: 'Not approved', count: counts.rejected },
        ]}
      />
      <Box sx={{ px: 2, pb: 4 }}>
        {drivers && list.length === 0 ? (
          <EmptyState title={search ? 'No drivers match your search' : filter === 'pending' ? 'No one is waiting for review' : 'No drivers here'} />
        ) : (
          <Table aria-label="Drivers">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Phone</TableCell>
                <TableCell>Plate</TableCell>
                <TableCell align="right">Pallets</TableCell>
                <TableCell align="right">Trips</TableCell>
                <TableCell>Joined</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {list.map((d) => (
                <TableRow
                  key={d.id}
                  hover
                  tabIndex={0}
                  onClick={() => navigate(`/drivers/${d.id}`)}
                  onKeyDown={(e) => e.key === 'Enter' && navigate(`/drivers/${d.id}`)}
                  sx={{ cursor: 'pointer' }}
                >
                  <TableCell sx={{ fontWeight: 600 }}>{d.name}</TableCell>
                  <TableCell>{formatPhone(d.phone)}</TableCell>
                  <TableCell sx={{ fontWeight: 600, letterSpacing: '0.02em' }}>{d.plate}</TableCell>
                  <TableCell align="right">{d.capacity}</TableCell>
                  <TableCell align="right">{d.tripCount}</TableCell>
                  <TableCell>{formatDate(d.joinedAt)}</TableCell>
                  <TableCell>
                    <StatusChip label={STATUS[d.status].label} tone={STATUS[d.status].tone} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Box>
      {selected && <DriverDialog driver={selected} onClose={() => navigate('/drivers')} onDone={(msg) => setToast(msg)} />}
      <Snackbar open={Boolean(toast)} autoHideDuration={4000} onClose={() => setToast('')} message={toast} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </Box>
  );
}
