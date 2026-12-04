import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Dialog, IconButton, InputAdornment, List, ListItemButton, ListItemText, ListSubheader, TextField, Typography } from '@mui/material';
import CloseRounded from '@mui/icons-material/CloseRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import MyLocationRounded from '@mui/icons-material/MyLocationRounded';
import PlaceOutlined from '@mui/icons-material/PlaceOutlined';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import { useMapEvents } from 'react-leaflet';
import { REGIONS, api, localPlace, matchPlaces, shell, shellPosition, t } from '@frostride/data';
import { useQuery } from '@frostride/data/react';
import { Glass, colors } from '@frostride/ui';
import { MapView } from '@frostride/ui/map';

const CAIRO = { lat: 30.05, lng: 31.3 };

function CenterWatcher({ onMove }) {
  const map = useMapEvents({
    moveend: () => {
      const c = map.getCenter();
      onMove({ lat: Math.round(c.lat * 1e6) / 1e6, lng: Math.round(c.lng * 1e6) / 1e6 });
    },
  });
  return null;
}

function noPosition(code) {
  if (code === 'denied') return t('Location is off for Frostride. Allow it in the phone settings, or search instead.');
  if (code === 'off') return t('Location is off. Turn it on in the phone settings, or search instead.');
  return t('Could not find where you are. Try again, or search instead.');
}

function currentPosition() {
  // The Android app asks the phone itself: its page cannot always use the browser's location.
  if (shell()) {
    return shellPosition().then(
      (p) => ({ lat: p.lat, lng: p.lng }),
      (err) => {
        throw new Error(noPosition(err.code));
      },
    );
  }
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error(t('This phone cannot share its location.')));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => reject(new Error(t('Location is off. Allow it in your browser settings, or search instead.'))),
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    );
  });
}

/** Choose a spot on the map: the pin stays in the middle while the map moves. */
function PinMode({ start, onBack, onPick }) {
  const [center, setCenter] = useState(start);
  const [place, setPlace] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    setPlace(null);
    setError('');
    const timer = setTimeout(async () => {
      setBusy(true);
      try {
        const p = await api.reversePlace(center.lat, center.lng);
        if (alive) setPlace(p);
      } catch (err) {
        if (alive) setError(err.message);
      } finally {
        if (alive) setBusy(false);
      }
    }, 700);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [center.lat, center.lng]);

  return (
    <Box sx={{ position: 'relative', flex: 1 }}>
      <MapView center={[start.lat, start.lng]} zoom={16} label={t('Move the map to place the pin')}>
        <CenterWatcher onMove={setCenter} />
      </MapView>
      <Box aria-hidden sx={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -100%)', zIndex: 10, pointerEvents: 'none' }}>
        <PlaceOutlined sx={{ fontSize: 44, color: colors.primaryDark, filter: 'drop-shadow(0 2px 4px rgba(11,31,51,.3))' }} />
      </Box>
      <Glass sx={{ position: 'absolute', top: 12, left: 12, zIndex: 11 }} radius={999}>
        <IconButton aria-label={t('Back to search')} onClick={onBack}>
          <ArrowBackRounded className="fr-flip" />
        </IconButton>
      </Glass>
      <Glass radius={20} sx={{ position: 'absolute', left: 8, right: 8, bottom: 'calc(env(safe-area-inset-bottom, 0px) + 8px)', zIndex: 11, p: 2, display: 'grid', gap: 1.5 }}>
        <Box sx={{ minHeight: 44 }} aria-live="polite">
          {place ? (
            <>
              <Typography sx={{ fontWeight: 600 }}>{place.name}</Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {place.detail || t('Pinned spot')}
              </Typography>
            </>
          ) : (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {error || (busy ? t('Finding the address…') : t('Move the map so the pin sits on the gate or loading bay.'))}
            </Typography>
          )}
        </Box>
        <Button variant="contained" size="large" disabled={!place} onClick={() => onPick(place)}>
          {t('Use this spot')}
        </Button>
      </Glass>
    </Box>
  );
}

/** Full-screen picker: search, current location, a pin on the map, or a saved place. */
export function PlacePicker({ open, title, near, onClose, onSelect }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [pin, setPin] = useState(null);
  const [locating, setLocating] = useState(false);
  const run = useRef(0);
  const { data: suggestions } = useQuery(() => (open ? api.suggestions() : Promise.resolve(null)), [open], { live: false });

  const term = q.trim();
  // Map search results belong to the text they were searched for.
  const results = found && found.term === term ? found.places : null;
  const known = useMemo(() => matchPlaces(term, [...(suggestions?.recent ?? []), ...(suggestions?.popular ?? [])]), [term, suggestions]);

  // OpenStreetMap's search does not allow search-as-you-type, so the map
  // search runs on Enter or the search row only. Typing filters the places
  // already on the phone.
  async function search(e) {
    e?.preventDefault();
    if (term.length < 3 || results) return;
    const n = ++run.current;
    setSearching(true);
    setError('');
    try {
      const places = await api.searchPlaces(term);
      if (n === run.current) setFound({ term, places });
    } catch (err) {
      if (n === run.current) setError(err.message);
    } finally {
      if (n === run.current) setSearching(false);
    }
  }

  const popular = useMemo(() => {
    const list = suggestions?.popular ?? [];
    return REGIONS.map((r) => ({ region: r, places: list.filter((p) => p.region === r) })).filter((g) => g.places.length);
  }, [suggestions]);

  function reset() {
    run.current++;
    setQ('');
    setFound(null);
    setSearching(false);
    setError('');
    setPin(null);
  }

  async function useMyLocation() {
    setLocating(true);
    setError('');
    try {
      const pos = await currentPosition();
      onSelect(await api.reversePlace(pos.lat, pos.lng));
    } catch (err) {
      setError(err.message);
    } finally {
      setLocating(false);
    }
  }

  // A quick pick shows (and is booked with) its Arabic name when the app is in Arabic;
  // recent places have no Arabic copy and show as they were picked.
  const Row = ({ p }) => {
    const place = localPlace(p);
    return (
      <ListItemButton onClick={() => onSelect(place)} sx={{ py: 1 }}>
        <ListItemText primary={place.name} secondary={place.detail || null} slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
      </ListItemButton>
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen
      aria-labelledby="place-picker-title"
      slotProps={{
        paper: { sx: { borderRadius: 0, maxWidth: 480, mx: 'auto', bgcolor: '#FFFFFF', backdropFilter: 'none', boxShadow: 'none', border: 'none', display: 'flex', flexDirection: 'column' } },
        transition: { onExited: reset },
      }}
    >
      {pin ? (
        <PinMode start={pin} onBack={() => setPin(null)} onPick={onSelect} />
      ) : (
        <>
          <Box sx={{ pt: 'env(safe-area-inset-top, 0px)', px: 2, pb: 1.5, borderBottom: `1px solid ${colors.line}` }}>
            <Box sx={{ height: 56, display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography id="place-picker-title" component="h2" variant="h3" sx={{ flex: 1 }}>
                {title}
              </Typography>
              <IconButton aria-label={t('Close')} onClick={onClose} edge="end">
                <CloseRounded />
              </IconButton>
            </Box>
            <Box component="form" role="search" onSubmit={search}>
              <TextField
                autoFocus
                fullWidth
                placeholder={t('Search address, area or company')}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setError('');
                }}
                size="small"
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchRounded fontSize="small" sx={{ color: 'text.secondary' }} />
                      </InputAdornment>
                    ),
                  },
                  htmlInput: { 'aria-label': t('Search places'), type: 'search', enterKeyHint: 'search', maxLength: 120 },
                }}
              />
            </Box>
            <Box sx={{ display: 'flex', gap: 1, mt: 1.5 }}>
              <Button size="small" variant="outlined" startIcon={<MyLocationRounded />} onClick={useMyLocation} disabled={locating}>
                {locating ? t('Locating…') : t('My location')}
              </Button>
              <Button size="small" variant="outlined" startIcon={<PlaceOutlined />} onClick={() => setPin(near ?? CAIRO)}>
                {t('Choose on map')}
              </Button>
            </Box>
          </Box>
          <List sx={{ overflowY: 'auto', px: 1, pb: 4, flex: 1 }} subheader={<li />}>
            {error && (
              <Alert severity="error" sx={{ m: 1 }}>
                {error}
              </Alert>
            )}
            {results ? (
              <>
                {results.length === 0 && (
                  <Typography sx={{ color: 'text.secondary', p: 2 }}>{t('No match for “{term}”. Try another spelling, or choose the spot on the map.', { term })}</Typography>
                )}
                {results.map((p) => (
                  <Row key={`${p.lat},${p.lng}`} p={p} />
                ))}
              </>
            ) : term ? (
              <>
                {term.length < 3 ? (
                  <Typography sx={{ color: 'text.secondary', p: 2 }}>{t('Type 3 letters or more, then search.')}</Typography>
                ) : (
                  <ListItemButton onClick={search} disabled={searching} sx={{ py: 1, gap: 1.5 }}>
                    <SearchRounded sx={{ color: colors.primaryDark }} />
                    <ListItemText
                      primary={searching ? t('Searching…') : t('Search for “{term}”', { term })}
                      slotProps={{ primary: { sx: { fontWeight: 600, color: colors.primaryDark }, noWrap: true } }}
                    />
                  </ListItemButton>
                )}
                {known.map((p) => (
                  <Row key={`k${p.lat},${p.lng}`} p={p} />
                ))}
              </>
            ) : (
              <>
                {suggestions?.recent?.length > 0 && (
                  <li>
                    <ul style={{ padding: 0 }}>
                      <ListSubheader sx={{ bgcolor: 'transparent', color: 'text.secondary', fontWeight: 600, lineHeight: '36px', position: 'static' }}>{t('Recent')}</ListSubheader>
                      {suggestions.recent.map((p) => (
                        <Row key={`r${p.lat},${p.lng}`} p={p} />
                      ))}
                    </ul>
                  </li>
                )}
                {popular.map((g) => (
                  <li key={g.region}>
                    <ul style={{ padding: 0 }}>
                      <ListSubheader sx={{ bgcolor: 'transparent', color: 'text.secondary', fontWeight: 600, lineHeight: '36px', position: 'static' }}>{t(g.region)}</ListSubheader>
                      {g.places.map((p) => (
                        <Row key={`${p.lat},${p.lng}`} p={p} />
                      ))}
                    </ul>
                  </li>
                ))}
              </>
            )}
          </List>
        </>
      )}
    </Dialog>
  );
}
