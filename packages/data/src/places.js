// Well-known pickup and drop-off places, offered as quick picks next to address search.
// Coordinates are real places in Egypt.

export const REGIONS = ['Cairo', 'Alexandria', 'Delta', 'Canal', 'Upper Egypt'];

export const PLACES = [
  { id: 'obour', name: 'Obour Market', area: 'Obour City', region: 'Cairo', lat: 30.2236, lng: 31.4627 },
  { id: 'nasr', name: 'Nasr City', area: 'Cairo', region: 'Cairo', lat: 30.0626, lng: 31.346 },
  { id: 'october', name: '6th of October Industrial Zone', area: 'Giza', region: 'Cairo', lat: 29.931, lng: 30.902 },
  { id: 'ramadan', name: '10th of Ramadan City', area: 'Sharqia', region: 'Cairo', lat: 30.2925, lng: 31.7417 },
  { id: 'borg', name: 'Borg El Arab Industrial Zone', area: 'Alexandria', region: 'Alexandria', lat: 30.855, lng: 29.61 },
  { id: 'alexport', name: 'Alexandria Port', area: 'Alexandria', region: 'Alexandria', lat: 31.184, lng: 29.873 },
  { id: 'sadat', name: 'Sadat City', area: 'Menoufia', region: 'Delta', lat: 30.37, lng: 30.51 },
  { id: 'tanta', name: 'Tanta', area: 'Gharbia', region: 'Delta', lat: 30.7865, lng: 31.0004 },
  { id: 'mansoura', name: 'Mansoura', area: 'Dakahlia', region: 'Delta', lat: 31.0409, lng: 31.3785 },
  { id: 'zagazig', name: 'Zagazig', area: 'Sharqia', region: 'Delta', lat: 30.5877, lng: 31.502 },
  { id: 'damietta', name: 'Damietta Port', area: 'Damietta', region: 'Delta', lat: 31.463, lng: 31.756 },
  { id: 'ismailia', name: 'Ismailia', area: 'Ismailia', region: 'Canal', lat: 30.5965, lng: 32.2715 },
  { id: 'portsaid', name: 'Port Said', area: 'Port Said', region: 'Canal', lat: 31.2653, lng: 32.3019 },
  { id: 'suez', name: 'Suez', area: 'Suez', region: 'Canal', lat: 29.9668, lng: 32.5498 },
  { id: 'sokhna', name: 'Ain Sokhna Port', area: 'Suez', region: 'Canal', lat: 29.63, lng: 32.35 },
  { id: 'benisuef', name: 'Beni Suef', area: 'Beni Suef', region: 'Upper Egypt', lat: 29.0661, lng: 31.0994 },
  { id: 'minya', name: 'Minya', area: 'Minya', region: 'Upper Egypt', lat: 28.1099, lng: 30.7503 },
  { id: 'assiut', name: 'Assiut', area: 'Assiut', region: 'Upper Egypt', lat: 27.1783, lng: 31.1859 },
  { id: 'sohag', name: 'Sohag', area: 'Sohag', region: 'Upper Egypt', lat: 26.5591, lng: 31.6957 },
  { id: 'luxor', name: 'Luxor', area: 'Luxor', region: 'Upper Egypt', lat: 25.6872, lng: 32.6396 },
  { id: 'aswan', name: 'Aswan', area: 'Aswan', region: 'Upper Egypt', lat: 24.0889, lng: 32.8998 },
];

// Highway links between places. Routes are built by joining these.
export const ROAD_LINKS = [
  ['nasr', 'obour'],
  ['obour', 'ramadan'],
  ['ramadan', 'ismailia'],
  ['ismailia', 'portsaid'],
  ['ismailia', 'suez'],
  ['nasr', 'suez'],
  ['suez', 'sokhna'],
  ['nasr', 'october'],
  ['october', 'sadat'],
  ['sadat', 'borg'],
  ['borg', 'alexport'],
  ['obour', 'tanta'],
  ['tanta', 'alexport'],
  ['tanta', 'mansoura'],
  ['mansoura', 'damietta'],
  ['obour', 'zagazig'],
  ['zagazig', 'mansoura'],
  ['zagazig', 'ismailia'],
  ['damietta', 'portsaid'],
  ['nasr', 'benisuef'],
  ['benisuef', 'minya'],
  ['minya', 'assiut'],
  ['assiut', 'sohag'],
  ['sohag', 'luxor'],
  ['luxor', 'aswan'],
];

const byId = new Map(PLACES.map((p) => [p.id, p]));

export function placeById(id) {
  return byId.get(id) ?? null;
}

/**
 * Places from a list already on the phone (recent and popular) that hold every
 * typed word. Used while typing, so the map search runs only on Enter:
 * OpenStreetMap's Nominatim does not allow search-as-you-type.
 */
export function matchPlaces(text, places, limit = 8) {
  const words = String(text ?? '').toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const seen = new Set();
  const out = [];
  for (const p of places ?? []) {
    const key = `${p.lat},${p.lng}`;
    if (seen.has(key)) continue;
    const hay = `${p.name} ${p.detail ?? ''} ${p.area ?? ''} ${p.region ?? ''}`.toLocaleLowerCase();
    if (!words.every((w) => hay.includes(w))) continue;
    seen.add(key);
    out.push(p);
    if (out.length === limit) break;
  }
  return out;
}
