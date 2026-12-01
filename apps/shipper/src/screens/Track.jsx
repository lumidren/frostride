// The page behind a shared tracking link. No sign-in; shows no prices or phone numbers.

import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { Box, Typography } from '@mui/material';
import { BottomSheet, EmptyState, Logo, StatusSteps } from '@frostride/ui';
import { MapView, TripLayers } from '@frostride/ui/map';
import { STEPS, api, formatDayTime } from '@frostride/data';
import { useQuery } from '@frostride/data/react';
import { TripTemperature, etaText } from './LiveTrip.jsx';

export function Track() {
  const { token } = useParams();
  const { data: trip, error } = useQuery(() => api.track(token), [token], { refreshMs: 15_000, live: false });
  const [sheetH, setSheetH] = useState(300);

  if (error && !trip) {
    return (
      <Box sx={{ p: 3 }}>
        <Logo size={30} />
        <EmptyState title={error.status === 410 ? 'This link has expired' : 'Trip not found'}>Ask the sender for a new tracking link.</EmptyState>
      </Box>
    );
  }
  if (!trip) return null;

  return (
    <Box sx={{ position: 'absolute', inset: 0 }}>
      <MapView label="Live map of the delivery">
        <TripLayers trip={trip} padding={{ top: 40, bottom: sheetH + 24, left: 40, right: 40 }} />
      </MapView>
      <BottomSheet label="Delivery status" onHeight={setSheetH} foldable={false}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Logo size={24} />
          <Box>
            <Typography variant="h3" component="h1">
              Delivery to {trip.dropoff.name}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {trip.ref}
              {trip.driver ? ` · ${trip.driver.name}, truck ${trip.driver.plate}` : ''}
            </Typography>
          </Box>
          {trip.live || trip.status === 'delivered' ? <StatusSteps steps={STEPS} current={trip.status} /> : null}
          <Typography sx={{ fontWeight: 600 }} role="status">
            {trip.status === 'delivered' && trip.times.deliveredAt ? `Delivered ${formatDayTime(trip.times.deliveredAt)}` : etaText(trip)}
          </Typography>
          {trip.live && <TripTemperature trip={trip} />}
        </Box>
      </BottomSheet>
    </Box>
  );
}
