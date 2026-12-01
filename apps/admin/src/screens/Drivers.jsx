import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, CircularProgress, Dialog, IconButton, Snackbar, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { ConfirmDialog, EmptyState, InfoRow, LiveDot, SectionLabel, StatusChip, colors } from '@frostride/ui';
import { api, formatDate, formatDay, formatEGP, formatPhone } from '@frostride/data';
import { useAction, useQuery } from '@frostride/data/react';
import { Header, matches } from '../components/Header.jsx';

const STATUS = {
  pending: { label: 'Waiting for review', tone: 'info' },
  approved: { label: 'Approved', tone: 'live' },
  suspended: { label: 'Suspended', tone: 'neutral' },
  rejected: { label: 'Not approved', tone: 'neutral' },
};

const DONE = {
  approve: 'approved. They got a text and can go online now.',
  reject: 'not approved. They got a text with your note.',
  suspend: 'suspended. They are signed out and get no new loads.',
  reinstate: 'can take loads again.',
};

function Payouts({ driver, onPaid }) {
  const pay = useAction((weekStart) => api.markPayout(driver.id, weekStart));
  return (
    <Box>
      <SectionLabel>Weekly payouts</SectionLabel>
      <Table size="small" aria-label="Weekly payouts">
        <TableHead>
          <TableRow>
            <TableCell>Week from</TableCell>
            <TableCell align="right">Trips</TableCell>
            <TableCell align="right">Earned</TableCell>
            <TableCell align="right">Cash kept</TableCell>
            <TableCell align="right">To pay</TableCell>
            <TableCell />
          </TableRow>
        </TableHead>
        <TableBody>
          {driver.weeks.map((w) => (
            <TableRow key={w.weekStart}>
              <TableCell>{formatDay(w.weekStart)}</TableCell>
              <TableCell align="right">{w.tripCount}</TableCell>
              <TableCell align="right">{formatEGP(w.total)}</TableCell>
              <TableCell align="right">{formatEGP(w.cashCollected)}</TableCell>
              <TableCell align="right" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                {w.owed < 0 ? `Driver owes ${formatEGP(-w.owed)}` : formatEGP(w.owed)}
              </TableCell>
              <TableCell align="right">
                {w.paidAt ? (
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    Settled {formatDate(w.paidAt)}
                  </Typography>
                ) : w.current ? (
                  <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                    This week
                  </Typography>
                ) : w.tripCount ? (
                  <Button size="small" variant="outlined" disabled={pay.pending} onClick={() => pay.run(w.weekStart).then(onPaid, () => {})}>
                    Mark settled
                  </Button>
                ) : null}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {pay.error && <Alert severity="error">{pay.error.message}</Alert>}
    </Box>
  );
}

function DriverDialog({ driverId, onClose, onDone }) {
  const { data: driver, error, reload } = useQuery(() => api.driver(driverId), [driverId]);
  const [confirm, setConfirm] = useState(null);
  const [note, setNote] = useState('');
  const [key, setKey] = useState(null);
  const review = useAction((decision) => api.reviewDriver(driverId, decision, note.trim() || undefined));
  const sensor = useAction(() => api.newSensorKey(driverId));

  async function decide(decision) {
    try {
      await review.run(decision);
      reload(); // show the new status at once
      setConfirm(null);
      onDone(`${driver.name} ${DONE[decision]}`);
    } catch {
      setConfirm(null);
    }
  }

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth aria-labelledby="driver-title">
      {!driver ? (
        <Box sx={{ p: 4, display: 'grid', placeItems: 'center' }}>{error ? <Alert severity="error">{error.message}</Alert> : <CircularProgress aria-label="Loading" />}</Box>
      ) : (
        <Box sx={{ p: 3, display: 'grid', gap: 3, maxHeight: '85vh', overflowY: 'auto' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Typography id="driver-title" variant="h2" component="h2" sx={{ flex: 1 }}>
              {driver.name}
            </Typography>
            {driver.online && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <LiveDot />
                <Typography variant="body2">Online</Typography>
              </Box>
            )}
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
              <InfoRow label="Joined" value={formatDate(driver.joinedAt)} />
              <InfoRow label="Trips done" value={driver.tripCount} />
              <InfoRow label="Sensor" value={driver.hasSensor ? 'Connected key' : 'None'} />
              {driver.reviewNote && <InfoRow label="Review note" value={driver.reviewNote} />}
            </Box>
            <Box>
              <SectionLabel>Documents</SectionLabel>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
                {driver.documents.map((d) => (
                  <Box component="figure" key={d.kind} sx={{ m: 0 }}>
                    <Box component="a" href={d.image} target="_blank" rel="noreferrer" aria-label={`Open ${d.label} full size`} sx={{ display: 'block' }}>
                      <Box component="img" src={d.image} alt={`${d.label} of ${driver.name}`} sx={{ width: '100%', aspectRatio: '8 / 5', objectFit: 'cover', borderRadius: '12px', border: `1px solid ${colors.line}`, bgcolor: colors.surface }} />
                    </Box>
                    <Typography component="figcaption" variant="body2" sx={{ mt: 0.5, fontWeight: 600 }}>
                      {d.label}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>
          </Box>

          {driver.status !== 'pending' && <Payouts driver={driver} onPaid={() => onDone('Week marked as settled.')} />}

          {key && (
            <Alert severity="info" onClose={() => setKey(null)}>
              New sensor key for {driver.plate}. Put it in the truck's sensor settings now; it is not shown again:
              <Box component="code" sx={{ display: 'block', mt: 1, p: 1, bgcolor: '#fff', borderRadius: 1, wordBreak: 'break-all' }}>
                {key}
              </Box>
            </Alert>
          )}
          {(review.error || sensor.error) && <Alert severity="error">{(review.error || sensor.error).message}</Alert>}

          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, flexWrap: 'wrap' }}>
            {driver.status === 'approved' && (
              <Button onClick={() => sensor.run().then((r) => setKey(r.key), () => {})} disabled={sensor.pending}>
                {driver.hasSensor ? 'Replace sensor key' : 'Create sensor key'}
              </Button>
            )}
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
            {driver.status === 'rejected' && (
              <Button variant="contained" onClick={() => decide('approve')} disabled={review.pending}>
                Approve after all
              </Button>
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

          <ConfirmDialog open={confirm === 'reject'} title={`Reject ${driver.name}?`} confirmLabel="Reject" busy={review.pending} onConfirm={() => decide('reject')} onClose={() => setConfirm(null)}>
            <Box component="span" sx={{ display: 'block', mb: 2 }}>
              They get a text with this note, so say which document needs fixing.
            </Box>
            <TextField label="Note to the driver" value={note} onChange={(e) => setNote(e.target.value)} multiline minRows={2} slotProps={{ htmlInput: { maxLength: 300 } }} />
          </ConfirmDialog>
          <ConfirmDialog open={confirm === 'suspend'} title={`Suspend ${driver.name}?`} confirmLabel="Suspend" busy={review.pending} onConfirm={() => decide('suspend')} onClose={() => setConfirm(null)}>
            They are signed out and get no new loads until you lift the suspension.
          </ConfirmDialog>
        </Box>
      )}
    </Dialog>
  );
}

export function Drivers() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: drivers } = useQuery(() => api.drivers(), [], { refreshMs: 30_000, events: ['drivers', 'trip'], liveGapMs: 3000 });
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
          <EmptyState title={search ? 'No drivers match your search' : filter === 'pending' ? 'No one is waiting for review' : 'No drivers here yet'} />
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
                  <TableCell sx={{ fontWeight: 600 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      {d.online && <LiveDot />}
                      {d.name}
                    </Box>
                  </TableCell>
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
      {id && <DriverDialog driverId={id} onClose={() => navigate('/drivers')} onDone={(msg) => setToast(msg)} />}
      <Snackbar open={Boolean(toast)} autoHideDuration={4000} onClose={() => setToast('')} message={toast} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </Box>
  );
}
