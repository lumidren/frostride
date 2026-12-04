import 'leaflet/dist/leaflet.css';
import { t } from '@frostride/data/i18n';
import './map.css';
import { useEffect, useMemo } from 'react';
import L from 'leaflet';
import { AttributionControl, MapContainer, Marker, Polyline, TileLayer, ZoomControl, useMap } from 'react-leaflet';
import { Box } from '@mui/material';
import { colors } from '../tokens.js';

// Set VITE_TILE_URL (and VITE_TILE_ATTRIBUTION) at build time to use a paid
// tile provider in production; the public OpenStreetMap tiles are for light use.
const TILES = import.meta.env?.VITE_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = import.meta.env?.VITE_TILE_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const CAIRO = [30.05, 31.3];

/** Full-bleed OpenStreetMap map. Children are layers (routes, markers). */
export function MapView({ center = CAIRO, zoom = 10, children, zoomControl = false, interactive = true, sx, label = t('Map') }) {
  const still = interactive
    ? {}
    : { dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false };
  return (
    <Box className="fr-map" dir="ltr" role="region" aria-label={label} sx={{ position: 'absolute', inset: 0, zIndex: 0, ...sx }}>
      <MapContainer
        center={center}
        zoom={zoom}
        zoomControl={false}
        attributionControl={false}
        fadeAnimation={false}
        style={{ width: '100%', height: '100%' }}
        {...still}
      >
        <TileLayer url={TILES} attribution={ATTRIBUTION} className="fr-tiles" maxZoom={19} />
        <AttributionControl position="topright" prefix={false} />
        {zoomControl && <ZoomControl position="bottomright" />}
        <KeepSized />
        {children}
      </MapContainer>
    </Box>
  );
}

/** Tells Leaflet when its box changes size, so tiles always fill it. */
function KeepSized() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
}

/**
 * Fits the map to the given points once per `fitKey`. Padding keeps the
 * points clear of sheets and cards floating over the map.
 */
export function FitBounds({ points, fitKey, padding = {}, maxZoom = 13 }) {
  const map = useMap();
  const { top = 48, right = 32, bottom = 48, left = 32 } = padding;
  useEffect(() => {
    if (!points?.length) return;
    // One point: frame a small area around it so padding still applies.
    const box =
      points.length === 1
        ? [
            [points[0][0] - 0.02, points[0][1] - 0.02],
            [points[0][0] + 0.02, points[0][1] + 0.02],
          ]
        : points;
    // Never let padding eat the whole map: keep at least 140 px to show the points in.
    const height = map.getSize().y;
    const safeBottom = Math.max(0, Math.min(bottom, height - top - 140));
    map.fitBounds(L.latLngBounds(box), {
      paddingTopLeft: [left, top],
      paddingBottomRight: [right, safeBottom],
      maxZoom,
      // Snap instead of animating. Re-framing happens only when a trip moves to
      // a new step, and an animated move can stall on background tabs and
      // slow phones, leaving the map half drawn.
      animate: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey]);
  return null;
}

/** Route line. `done` draws the part already driven in a quieter colour. */
export function RouteLine({ points, variant = 'route' }) {
  if (!points || points.length < 2) return null;
  if (variant === 'approach') {
    return <Polyline positions={points} pathOptions={{ color: colors.primary, weight: 4, opacity: 0.85, dashArray: '1 9', lineCap: 'round' }} />;
  }
  if (variant === 'done') {
    return <Polyline positions={points} pathOptions={{ color: '#9FB4CC', weight: 5, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }} />;
  }
  return (
    <>
      <Polyline positions={points} pathOptions={{ color: '#FFFFFF', weight: 9, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }} />
      <Polyline positions={points} pathOptions={{ color: colors.accent, weight: 5, opacity: 1, lineCap: 'round', lineJoin: 'round' }} />
    </>
  );
}

const pickupIcon = L.divIcon({
  className: 'fr-marker',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  html: `<div style="width:22px;height:22px;border-radius:50%;background:#fff;border:6px solid ${colors.primary};box-sizing:border-box;box-shadow:0 2px 6px rgba(11,31,51,.25)"></div>`,
});

const dropoffIcon = L.divIcon({
  className: 'fr-marker',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  html: `<div style="width:22px;height:22px;border-radius:6px;background:${colors.primaryDark};display:grid;place-items:center;box-shadow:0 2px 6px rgba(11,31,51,.25)"><div style="width:8px;height:8px;border-radius:2px;background:#fff"></div></div>`,
});

export function PlaceMarker({ position, kind = 'pickup', title }) {
  if (!position) return null;
  return <Marker position={position} icon={kind === 'pickup' ? pickupIcon : dropoffIcon} title={title} alt={title} keyboard={false} />;
}

function truckHtml(bearing) {
  return `<div style="width:44px;height:44px;display:grid;place-items:center;transform:rotate(${Math.round(bearing)}deg);filter:drop-shadow(0 3px 5px rgba(11,31,51,.35))">
<svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true">
<rect x="14" y="13" width="16" height="26" rx="3.5" fill="#fff" stroke="${colors.primaryDark}" stroke-width="2"/>
<rect x="15" y="4" width="14" height="10" rx="3.5" fill="${colors.primary}" stroke="${colors.primaryDark}" stroke-width="1.5"/>
<rect x="17" y="18" width="10" height="16" rx="2" fill="${colors.ice}"/>
</svg></div>`;
}

/**
 * Everything a trip needs on the map: route, drive to the pickup, pickup and
 * drop-off pins and the truck. Fits the view when the trip moves to a new step.
 * `trip` is a trip view from the API (status, lines, route, approach, position).
 */
export function TripLayers({ trip, padding, fit = true, showTruck = true }) {
  const { status, lines, route, position } = trip;
  const live = status === 'accepted' || status === 'at_pickup' || status === 'on_road';
  const fitPoints = useMemo(() => {
    if (status === 'accepted' && lines.approach?.length > 1) return lines.approach;
    if (status === 'accepted' || status === 'at_pickup') return route.points.slice(0, 10);
    if (status === 'on_road' && lines.remaining?.length > 1) return lines.remaining;
    return route.points;
    // Refit only when the step changes, not on every position update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, trip.id]);

  return (
    <>
      {lines.done && <RouteLine points={lines.done} variant="done" />}
      <RouteLine points={lines.remaining} />
      {lines.approach && <RouteLine points={lines.approach} variant="approach" />}
      <PlaceMarker position={route.points[0]} kind="pickup" title={`Pickup: ${trip.pickup.name}`} />
      <PlaceMarker position={route.points.at(-1)} kind="dropoff" title={`Drop-off: ${trip.dropoff.name}`} />
      {showTruck && live && position && (
        <TruckMarker position={[position.lat, position.lng]} bearing={position.bearing} title={trip.driver ? `${trip.driver.name}, ${trip.driver.plate}` : t('Truck')} />
      )}
      {fit && <FitBounds points={fitPoints} fitKey={`${trip.id}|${status}|${Math.round((padding?.bottom ?? 0) / 60)}`} padding={padding} maxZoom={14} />}
    </>
  );
}

/** The truck seen from above, turned to face where it is going. */
export function TruckMarker({ position, bearing = 0, title = t('Truck'), onClick }) {
  const icon = useMemo(
    () => L.divIcon({ className: 'fr-marker fr-truck', iconSize: [44, 44], iconAnchor: [22, 22], html: truckHtml(bearing) }),
    // Round so tiny heading changes do not rebuild the icon every second.
    [Math.round(bearing / 5)],
  );
  const handlers = useMemo(() => (onClick ? { click: onClick, keypress: (e) => e.originalEvent?.key === 'Enter' && onClick() } : undefined), [onClick]);
  if (!position) return null;
  return (
    <Marker
      position={position}
      icon={icon}
      title={title}
      alt={title}
      keyboard={Boolean(onClick)}
      interactive={Boolean(onClick)}
      eventHandlers={handlers}
      zIndexOffset={1000}
    />
  );
}
