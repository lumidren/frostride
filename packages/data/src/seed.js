// Demo data. All names are made up. The seed is a pure function of the
// current day (and of the background trip cycles), so every tab builds the
// same data without talking to the others.

import { placeById } from './places.js';
import { DEFAULT_PRICING, driverPay, priceFor } from './pricing.js';
import { driveMinutes, routeBetween } from './routes.js';
import { SIM, hashString, roadMs, simPlan } from './sim.js';
import { DOCUMENT_KINDS, documentImage } from './documents.js';

export const DEMO_SHIPPER_ID = 's1';
export const DEMO_DRIVER_ID = 'd1';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const SHIPPERS = [
  ['s1', 'Nilebrook Dairy', '01005550101', 'obour', 140, 'dairy', 'chilled'],
  ['s2', 'Wahat Frozen Foods', '01225550144', 'ramadan', 210, 'frozen', 'frozen'],
  ['s3', 'Mariout Seafood', '01115550172', 'alexport', 96, 'fish', 'chilled'],
  ['s4', 'Sohag Orchard Co.', '01065550118', 'sohag', 75, 'produce', 'cool'],
  ['s5', 'Corniche Ice Cream', '01285550133', 'borg', 160, 'frozen', 'frozen'],
  ['s6', 'Saqqara Medical Supply', '01555550190', 'october', 58, 'medicine', 'chilled'],
  ['s7', 'Ramla Poultry', '01015550127', 'sadat', 120, 'meat', 'chilled'],
  ['s8', 'Gharbia Greenhouse Farms', '01145550165', 'tanta', 44, 'produce', 'cool'],
  ['s9', 'Bitter Lakes Fisheries', '01205550158', 'ismailia', 31, 'fish', 'chilled'],
  ['s10', 'Mansoura Cheese House', '01095550149', 'mansoura', 88, 'dairy', 'chilled'],
  ['s11', 'Aswan Date Traders', '01505550176', 'aswan', 19, 'produce', 'cool'],
  ['s12', 'Canal Flower Growers', '01275550112', 'portsaid', 9, 'flowers', 'cool'],
];

// id, name, phone, plate, pallets, base, status, joined days ago, simulated
const DRIVERS = [
  ['d1', 'Hany Saber', '01005550201', 'CAI 4821', 12, 'obour', 'approved', 120, false],
  ['d2', 'Karim Fathy', '01115550202', 'SHR 2210', 18, 'ramadan', 'approved', 200, true],
  ['d3', 'Mahmoud Adel', '01225550203', 'ALX 7314', 14, 'alexport', 'approved', 180, true],
  ['d4', 'Tarek Mansour', '01005550204', 'GIZ 5096', 10, 'october', 'approved', 150, true],
  ['d5', 'Sayed Ragab', '01065550205', 'ASY 3382', 16, 'assiut', 'approved', 130, true],
  ['d6', 'Mostafa Hamdy', '01145550206', 'DAK 6610', 12, 'mansoura', 'approved', 110, true],
  ['d7', 'Walid Shaker', '01275550207', 'ISM 1475', 8, 'ismailia', 'approved', 95, true],
  ['d8', 'Islam Farag', '01555550208', 'GHR 9032', 12, 'tanta', 'approved', 90, true],
  ['d9', 'Ramy Ezzat', '01095550209', 'SUZ 2268', 18, 'suez', 'approved', 70, true],
  ['d10', 'Yasser Naguib', '01205550210', 'LXR 4417', 14, 'luxor', 'approved', 64, true],
  ['d11', 'Nabil Hassan', '01015550211', 'CAI 6158', 14, 'nasr', 'approved', 52, true],
  ['d12', 'Sherif Kamal', '01125550217', 'QAL 3390', 16, 'obour', 'approved', 40, true],
  ['d13', 'Amr Sobhy', '01285550212', 'CAI 7720', 6, 'nasr', 'pending', 1, false],
  ['d14', 'Khaled Lotfy', '01125550213', 'ALX 3051', 12, 'borg', 'pending', 2, false],
  ['d15', 'Fady Girgis', '01505550214', 'BNS 8814', 10, 'benisuef', 'pending', 0, false],
  ['d16', 'Osama Helmy', '01025550215', 'QAL 6093', 8, 'obour', 'suspended', 300, false],
  ['d17', 'Ahmed Rashwan', '01235550216', 'PSD 2740', 14, 'portsaid', 'rejected', 12, false],
];

// Trips that keep running in the background so the admin map always has
// trucks on it. Each lane repeats on a cycle.
const LANES = [
  { key: 'bg1', shipperId: 's2', driverId: 'd2', pickupId: 'ramadan', dropoffId: 'portsaid', cargo: 'frozen', temp: 'frozen', pallets: 16, offset: 0, rest: 70_000 },
  { key: 'bg2', shipperId: 's3', driverId: 'd3', pickupId: 'alexport', dropoffId: 'nasr', cargo: 'fish', temp: 'chilled', pallets: 10, offset: 95_000, rest: 60_000 },
  { key: 'bg3', shipperId: 's4', driverId: 'd5', pickupId: 'sohag', dropoffId: 'october', cargo: 'produce', temp: 'cool', pallets: 14, offset: 170_000, rest: 80_000 },
];

const D1_LANES = [
  ['obour', 'alexport'],
  ['obour', 'tanta'],
  ['nasr', 'ismailia'],
  ['ramadan', 'portsaid'],
  ['obour', 'mansoura'],
  ['nasr', 'suez'],
  ['october', 'borg'],
  ['obour', 'zagazig'],
  ['tanta', 'alexport'],
  ['zagazig', 'damietta'],
];

const S1_DROPS = ['alexport', 'tanta', 'mansoura', 'ismailia', 'portsaid', 'suez', 'october', 'benisuef', 'borg', 'zagazig', 'damietta', 'nasr'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function startOfDay(ms) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

// Weeks start on Saturday.
export function weekStart(ms) {
  const d = new Date(ms);
  const back = (d.getDay() + 1) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime();
}

function laneCycle(lane, now) {
  const km = routeBetween(lane.pickupId, lane.dropoffId).km;
  const period = SIM.approachMs + SIM.loadMs + roadMs(km) + lane.rest;
  return { period, cycle: Math.floor((now - lane.offset) / period) };
}

/** Changes whenever buildSeed(now) would return different data. */
export function seedKey(now) {
  return [startOfDay(now), ...LANES.map((l) => laneCycle(l, now).cycle)].join('|');
}

export function makeTrip(fields, pricing = DEFAULT_PRICING) {
  const route = routeBetween(fields.pickupId, fields.dropoffId);
  const price = priceFor(route.km, fields.temp, pricing);
  return {
    driverId: null,
    scheduled: false,
    declinedBy: [],
    photos: {},
    approachKm: SIM.approachKm,
    approachPick: hashString(fields.id) % 7,
    ...fields,
    pickupAt: fields.pickupAt ?? fields.createdAt,
    distanceKm: route.km,
    price,
    pay: driverPay(price.total),
  };
}

function finishedTrip(fields, rand) {
  const trip = makeTrip(fields);
  const acceptedAt = trip.createdAt + (1 + rand() * 3) * MIN;
  const arrivedAt = acceptedAt + (25 + rand() * 30) * MIN;
  const loadedAt = arrivedAt + (20 + rand() * 25) * MIN;
  const deliveredAt = loadedAt + driveMinutes(trip.distanceKm) * (0.95 + rand() * 0.2) * MIN;
  return { ...trip, acceptedAt, arrivedAt, loadedAt, deliveredAt };
}

function documentsFor(d, rand) {
  return DOCUMENT_KINDS.map(({ kind, label }) => {
    const number = `${kind === 'license' ? 'DL' : 'TL'}-${Math.floor(1e6 + rand() * 8.9e6)}`;
    const expires = `${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}/${2027 + Math.floor(rand() * 3)}`;
    return {
      kind,
      label,
      number,
      expires,
      image: documentImage({ title: label, name: kind === 'license' ? d.name : d.plate, number, expires }),
    };
  });
}

export function buildSeed(now) {
  const rand = mulberry32(20261201);
  const today = startOfDay(now);
  const pick = (list) => list[Math.floor(rand() * list.length)];

  const shippers = SHIPPERS.map(([id, name, phone, placeId, days, cargo, temp]) => ({
    id,
    name,
    phone,
    placeId,
    region: placeById(placeId).region,
    cargo,
    temp,
    joinedAt: today - days * DAY + 10 * HOUR,
  }));

  const drivers = DRIVERS.map(([id, name, phone, plate, capacity, baseId, status, days, sim]) => {
    const d = { id, name, phone, plate, capacity, baseId, status, sim, joinedAt: today - days * DAY + 9 * HOUR };
    d.documents = documentsFor(d, rand);
    if (status !== 'pending') d.reviewedAt = d.joinedAt + DAY;
    return d;
  });

  const simDrivers = drivers.filter((d) => d.sim);
  const trips = [];
  let seq = 0;
  const nextId = (prefix) => `${prefix}${++seq}`;

  // The demo shipper's history.
  for (let i = 0; i < 12; i++) {
    const daysAgo = 1 + Math.floor(i * 2.2 + rand() * 2);
    const createdAt = today - daysAgo * DAY + (5 + rand() * 6) * HOUR;
    const dropoffId = S1_DROPS[i % S1_DROPS.length];
    const fields = {
      id: nextId('h'),
      shipperId: 's1',
      driverId: pick(simDrivers).id,
      pickupId: dropoffId === 'nasr' ? 'obour' : rand() < 0.8 ? 'obour' : 'nasr',
      dropoffId,
      cargo: 'dairy',
      temp: rand() < 0.8 ? 'chilled' : 'cool',
      pallets: 4 + Math.floor(rand() * 9),
      createdAt,
    };
    const trip = finishedTrip(fields, rand);
    if (i === 3 && trip.temp === 'chilled') {
      trip.excursion = { at: trip.loadedAt + (trip.deliveredAt - trip.loadedAt) * 0.4, minutes: 9, peak: 9.4 };
    }
    if (i === 5) {
      trips.push({ ...makeTrip({ ...fields, driverId: null }), cancelledAt: createdAt + 3 * MIN });
      continue;
    }
    trips.push(trip);
  }

  // The demo driver's history: one trip a day, some of them this week.
  const week = weekStart(now);
  const days = [];
  for (let d = today - DAY; d >= today - 27 * DAY; d -= DAY) if (rand() < 0.72) days.push(d);
  if (now - today > 11 * HOUR) days.unshift(today);
  for (const day of days.slice(0, 18)) {
    const [pickupId, dropoffId] = pick(D1_LANES);
    const shipper = pick(shippers);
    const trip = finishedTrip(
      {
        id: nextId('h'),
        shipperId: shipper.id,
        driverId: 'd1',
        pickupId,
        dropoffId,
        cargo: shipper.cargo,
        temp: shipper.temp,
        pallets: 3 + Math.floor(rand() * 9),
        createdAt: day + (4.5 + rand() * 2) * HOUR,
      },
      rand,
    );
    if (trip.deliveredAt < now - 30 * MIN) trips.push(trip);
  }

  // Everyone else's history.
  const places = Object.freeze(['obour', 'nasr', 'october', 'ramadan', 'borg', 'alexport', 'sadat', 'tanta', 'mansoura', 'zagazig', 'damietta', 'ismailia', 'portsaid', 'suez', 'sokhna', 'benisuef', 'minya', 'assiut', 'sohag', 'luxor', 'aswan']);
  for (let i = 0; i < 70; i++) {
    const shipper = shippers[1 + Math.floor(rand() * (shippers.length - 1))];
    const pickupId = rand() < 0.7 ? shipper.placeId : pick(places);
    let dropoffId = pick(places);
    if (dropoffId === pickupId) dropoffId = pickupId === 'nasr' ? 'alexport' : 'nasr';
    const createdAt = today - (1 + Math.floor(rand() * 27)) * DAY + (4 + rand() * 12) * HOUR;
    const fields = {
      id: nextId('h'),
      shipperId: shipper.id,
      driverId: pick(simDrivers).id,
      pickupId,
      dropoffId,
      cargo: shipper.cargo,
      temp: shipper.temp,
      pallets: 2 + Math.floor(rand() * 15),
      createdAt,
    };
    if (i % 23 === 7) {
      trips.push({ ...makeTrip({ ...fields, driverId: null }), cancelledAt: createdAt + 4 * MIN });
      continue;
    }
    const trip = finishedTrip(fields, rand);
    if (trip.deliveredAt < now) trips.push(trip);
  }

  // Booked ahead.
  const upcoming = [
    { shipperId: 's1', driverId: 'd11', pickupId: 'obour', dropoffId: 'alexport', cargo: 'dairy', temp: 'chilled', pallets: 10, at: today + DAY + 7 * HOUR },
    { shipperId: 's6', driverId: 'd4', pickupId: 'october', dropoffId: 'assiut', cargo: 'medicine', temp: 'chilled', pallets: 6, at: today + DAY + 9.5 * HOUR },
    { shipperId: 's10', driverId: 'd6', pickupId: 'mansoura', dropoffId: 'nasr', cargo: 'dairy', temp: 'chilled', pallets: 8, at: today + 2 * DAY + 6 * HOUR },
  ];
  for (const u of upcoming) {
    const createdAt = today - 3 * HOUR;
    const trip = makeTrip({ ...u, id: nextId('u'), createdAt, pickupAt: u.at, scheduled: true });
    delete trip.at;
    trip.acceptedAt = createdAt + 2 * MIN;
    trip.plan = simPlan(trip, trip.acceptedAt);
    trips.push(trip);
  }

  trips.sort((a, b) => a.createdAt - b.createdAt);
  trips.forEach((t, i) => {
    t.ref = `FR-${31000 + i}`;
  });

  // Background trips: the current cycle of each lane plus the two before it.
  LANES.forEach((lane, li) => {
    const { period, cycle } = laneCycle(lane, now);
    for (let c = cycle - 2; c <= cycle; c++) {
      const acceptedAt = lane.offset + c * period;
      const { key, offset, rest, ...fields } = lane;
      const trip = makeTrip({ ...fields, id: `${key}-${c}`, createdAt: acceptedAt - 8000 });
      trip.ref = `FR-${50000 + ((c * 3 + li) % 49999)}`;
      trip.acceptedAt = acceptedAt;
      trip.plan = simPlan(trip, acceptedAt);
      trips.push(trip);
    }
  });

  return { pricing: DEFAULT_PRICING, shippers, drivers, trips };
}
