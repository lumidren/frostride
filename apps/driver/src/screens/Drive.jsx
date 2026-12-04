import { useEffect, useState } from 'react';
import { Alert, Box, Button, Typography } from '@mui/material';
import { BottomSheet, ConfirmDialog, TAB_BAR_HEIGHT } from '@frostride/ui';
import { FitBounds, MapView, TripLayers, TruckMarker } from '@frostride/ui/map';
import { api, formatEGP, t } from '@frostride/data';
import { useAction, useNow, useQuery } from '@frostride/data/react';
import { useGps, useOnline, useSession } from '../session.jsx';
import { OnlineSwitch } from '../components/OnlineSwitch.jsx';
import { RequestCard } from '../components/RequestCard.jsx';
import { TripCard } from '../components/TripCard.jsx';

const CAIRO = [30.05, 31.3];

function Notice({ status, note }) {
  const text = {
    pending: [t('We are checking your documents'), t('You can go online as soon as they are approved. We text you when that happens.')],
    rejected: [t('Your documents were not approved'), note ? t('{note} Call Frostride to fix it.', { note }) : t('Call Frostride to find out what is missing.')],
    suspended: [t('Your account is on hold'), t('Call Frostride before you take more loads.')],
  }[status];
  return (
    <Box role="status">
      <Typography variant="h3" component="h2" sx={{ mb: 0.5 }}>
        {text[0]}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {text[1]}
      </Typography>
    </Box>
  );
}

function Delivered({ trip, onDone }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }} role="status">
      <Box>
        <Typography variant="h3" component="h2">
          {t('Delivered')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('{pay} added to this week. {from} to {to}.', { pay: formatEGP(trip.pay), from: trip.pickup.name, to: trip.dropoff.name })}
        </Typography>
      </Box>
      <Button variant="contained" size="large" onClick={onDone}>
        {t('Back to driving')}
      </Button>
    </Box>
  );
}

export function Drive() {
  const { me } = useSession();
  const approved = me.status === 'approved';
  const [online, setOnline, onlineError] = useOnline();
  const [sheetH, setSheetH] = useState(220);
  const [delivered, setDelivered] = useState(null);
  const [abandoning, setAbandoning] = useState(false);

  const { data: active, reload: reloadActive } = useQuery(() => api.activeTrip(), [], { refreshMs: 20_000 });
  const gps = useGps(approved && (online || Boolean(active)));
  // Requests keep coming while the "Delivered" summary is still on screen.
  const looking = approved && online && !active;
  const { data: offer, reload: reloadOffer } = useQuery(() => (looking ? api.openRequest() : Promise.resolve(null)), [looking], { refreshMs: looking ? 4000 : 0 });
  const [declinedId, setDeclinedId] = useState(null);
  const now = useNow(500);

  // Each action shows its result at once, not after the next live event or poll.
  const after = (fn, ...reloads) => async (...args) => {
    try {
      return await fn(...args);
    } finally {
      for (const r of reloads) r();
    }
  };
  const accept = useAction(after((tripId) => api.acceptRequest(tripId), reloadActive, reloadOffer));
  const decline = useAction(after((tripId) => api.declineRequest(tripId), reloadOffer));
  const abandon = useAction(after((tripId) => api.abandonTrip(tripId), reloadActive));
  const step = useAction(
    after(async (kind, input) => {
      if (kind === 'arrived') return api.arrivedAtPickup(active.id);
      if (kind === 'loaded') return api.confirmLoaded(active.id, input);
      return api.confirmDelivered(active.id, input);
    }, reloadActive),
  );

  const secondsLeft = offer ? Math.max(0, Math.ceil((offer.expiresAt - now) / 1000)) : 0;
  // A declined load disappears at once (REVIEW F3), not at the next poll.
  const request = offer && secondsLeft > 0 && !decline.pending && offer.id !== declinedId ? offer : null;

  // A new request replaces the summary of the last delivery, which the driver may not have
  // closed yet; otherwise a request that rang the phone would open onto nothing.
  useEffect(() => {
    if (request) setDelivered(null);
  }, [request?.id]);

  const here = gps.fix ? [gps.fix.lat, gps.fix.lng] : me.position ? [me.position.lat, me.position.lng] : null;
  const padding = { top: 48, bottom: sheetH + 24, left: 40, right: 40 };

  let card;
  if (!approved) card = <Notice status={me.status} note={me.reviewNote} />;
  else if (delivered) card = <Delivered trip={delivered} onDone={() => setDelivered(null)} />;
  else if (active)
    card = (
      <TripCard
        trip={active}
        busy={step.pending}
        error={step.error}
        onArrived={() => step.run('arrived').catch(() => {})}
        onLoaded={(input) => step.run('loaded', input).then(() => true, () => false)}
        onDelivered={(input) =>
          step.run('delivered', input).then(
            (trip) => {
              setDelivered(trip);
              return true;
            },
            () => false,
          )
        }
        onAbandon={() => setAbandoning(true)}
      />
    );
  else if (request)
    card = (
      <RequestCard
        request={request}
        secondsLeft={secondsLeft}
        total={Math.max(1, Math.round((request.expiresAt - request.offeredAt) / 1000))}
        busy={accept.pending}
        error={accept.error}
        onAccept={() => accept.run(request.id).catch(() => {})}
        onDecline={() => {
          setDeclinedId(request.id);
          decline.run(request.id).catch(() => {});
        }}
      />
    );
  else
    card = (
      <Box sx={{ display: 'grid', gap: 1.5 }}>
        <OnlineSwitch online={online} onChange={setOnline} />
        {online && gps.error && <Alert severity="warning">{gps.error}</Alert>}
        {onlineError && <Alert severity="error">{onlineError.message}</Alert>}
      </Box>
    );

  return (
    <Box sx={{ position: 'absolute', inset: 0 }}>
      <MapView label={t('Map')}>
        {active ? (
          <TripLayers trip={active} padding={padding} />
        ) : delivered ? (
          <TripLayers trip={delivered} padding={padding} />
        ) : request ? (
          <>
            <TripLayers trip={request} padding={padding} showTruck={false} fit={false} />
            {here && <TruckMarker position={here} title={t('You')} />}
            <FitBounds points={[...(here ? [here] : []), ...request.route.points]} fitKey={`req|${request.id}|${Math.round(sheetH / 60)}`} padding={padding} />
          </>
        ) : (
          <>
            {here && <TruckMarker position={here} bearing={0} title={t('You')} />}
            <FitBounds points={[here ?? CAIRO]} fitKey={`home|${here ? 'gps' : 'none'}|${Math.round(sheetH / 60)}`} padding={padding} maxZoom={here ? 13 : 10} />
          </>
        )}
      </MapView>
      <BottomSheet label={t('Driving')} bottom={TAB_BAR_HEIGHT} onHeight={setSheetH} foldable={false} maxHeight={`calc(var(--fr-vh) - ${TAB_BAR_HEIGHT + 100}px)`}>
        {card}
      </BottomSheet>
      <ConfirmDialog
        open={abandoning}
        title={t('Drop this trip?')}
        confirmLabel={t('Drop trip')}
        cancelLabel={t('Keep it')}
        busy={abandon.pending}
        onConfirm={() =>
          abandon
            .run(active.id)
            .catch(() => {})
            .finally(() => setAbandoning(false))
        }
        onClose={() => setAbandoning(false)}
      >
        {t('The load goes back to other drivers and the shipper is told. Dropping trips often can put your account on hold.')}
      </ConfirmDialog>
    </Box>
  );
}
