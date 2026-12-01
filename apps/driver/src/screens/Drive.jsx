import { useEffect, useRef, useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { BottomSheet, TAB_BAR_HEIGHT } from '@frostride/ui';
import { FitBounds, MapView, TripLayers, TruckMarker } from '@frostride/ui/map';
import { api, formatEGP, placeById } from '@frostride/data';
import { useAction, useNow, useQuery } from '@frostride/data/react';
import { useOnline, useSession } from '../session.jsx';
import { OnlineSwitch } from '../components/OnlineSwitch.jsx';
import { RequestCard } from '../components/RequestCard.jsx';
import { TripCard } from '../components/TripCard.jsx';

const DEMO_LOAD_AFTER_MS = 9000;

function Notice({ status }) {
  const text = {
    pending: ['We are checking your documents', 'You can go online as soon as they are approved. This usually takes one working day.'],
    rejected: ['Your documents were not approved', 'Call Frostride support to find out what is missing.'],
    suspended: ['Your account is on hold', 'Call Frostride support before you take more loads.'],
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
          Delivered
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {formatEGP(trip.pay)} added to this week. {trip.pickup.name} to {trip.dropoff.name}.
        </Typography>
      </Box>
      <Button variant="contained" size="large" onClick={onDone}>
        Back to driving
      </Button>
    </Box>
  );
}

export function Drive() {
  const { me } = useSession();
  const approved = me.status === 'approved';
  const [online, setOnline] = useOnline(me.id);
  const now = useNow(1000);
  const [sheetH, setSheetH] = useState(220);
  const [delivered, setDelivered] = useState(null);

  const { data: active } = useQuery(() => api.activeTrip(me.id), [me.id, now]);
  const lookForLoads = approved && online && !active && !delivered;
  const { data: request } = useQuery(() => (lookForLoads ? api.openRequest(me.id) : Promise.resolve(null)), [me.id, lookForLoads, now]);

  const accept = useAction((tripId) => api.acceptRequest(tripId, me.id));
  const step = useAction(async (kind, photo) => {
    if (kind === 'arrived') return api.arrivedAtPickup(active.id, me.id);
    if (kind === 'loaded') return api.confirmLoaded(active.id, me.id, photo);
    return api.confirmDelivered(active.id, me.id, photo);
  });

  // Let the request go when its time runs out.
  const expired = useRef(new Set());
  const secondsLeft = request ? Math.max(0, Math.ceil((request.expiresAt - now) / 1000)) : 0;
  useEffect(() => {
    if (request && secondsLeft <= 0 && !expired.current.has(request.id)) {
      expired.current.add(request.id);
      api.declineRequest(request.id, me.id);
    }
  }, [request, secondsLeft, me.id]);

  // Demo build: with no shipper app open, a nearby business sends a load now and then.
  const idle = lookForLoads && !request;
  useEffect(() => {
    if (!api.demo || !idle) return undefined;
    const t = setTimeout(() => api.sendDemoLoad(me.id), DEMO_LOAD_AFTER_MS);
    return () => clearTimeout(t);
  }, [idle, me.id]);

  // Going offline mid-request declines it.
  useEffect(() => {
    if (!online && request) api.declineRequest(request.id, me.id);
  }, [online, request, me.id]);

  const base = placeById(me.placeId) ?? placeById('nasr');
  const home = [base.lat, base.lng];
  const padding = { top: 48, bottom: sheetH + 24, left: 40, right: 40 };

  let card;
  if (!approved) card = <Notice status={me.status} />;
  else if (delivered) card = <Delivered trip={delivered} onDone={() => setDelivered(null)} />;
  else if (active)
    card = (
      <TripCard
        trip={active}
        busy={step.pending}
        error={step.error}
        onArrived={() => step.run('arrived').catch(() => {})}
        onLoaded={(photo) => step.run('loaded', photo).then(() => true, () => false)}
        onDelivered={(photo) =>
          step.run('delivered', photo).then(
            (trip) => {
              setDelivered(trip);
              return true;
            },
            () => false,
          )
        }
      />
    );
  else if (request)
    card = (
      <RequestCard
        request={request}
        secondsLeft={secondsLeft}
        busy={accept.pending}
        error={accept.error}
        onAccept={() => accept.run(request.id).catch(() => {})}
        onDecline={() => {
          expired.current.add(request.id);
          api.declineRequest(request.id, me.id);
        }}
      />
    );
  else card = <OnlineSwitch online={online} onChange={setOnline} area={base.area} />;

  return (
    <Box sx={{ position: 'absolute', inset: 0 }}>
      <MapView label="Map">
        {active ? (
          <TripLayers trip={active} padding={padding} />
        ) : delivered ? (
          <TripLayers trip={delivered} padding={padding} />
        ) : request ? (
          <>
            <TripLayers trip={request} padding={padding} showTruck={false} fit={false} />
            <FitBounds points={[...request.approach.points, ...request.route.points]} fitKey={`req|${request.id}|${Math.round(sheetH / 60)}`} padding={padding} />
          </>
        ) : (
          <>
            <TruckMarker position={home} title="You" />
            <FitBounds points={[home]} fitKey={`home|${Math.round(sheetH / 60)}`} padding={padding} maxZoom={12} />
          </>
        )}
      </MapView>
      <BottomSheet label="Driving" bottom={TAB_BAR_HEIGHT} onHeight={setSheetH} foldable={false} maxHeight={`calc(100dvh - ${TAB_BAR_HEIGHT + 100}px)`}>
        {card}
      </BottomSheet>
    </Box>
  );
}
