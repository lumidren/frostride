// Temperature presets, cargo types and fares.

import { ltr, t } from './i18n.js';

export const TEMPS = {
  frozen: { id: 'frozen', label: 'Frozen', range: '−18°C', min: -22, max: -15, target: -18 },
  chilled: { id: 'chilled', label: 'Chilled', range: '2–8°C', min: 2, max: 8, target: 4.6 },
  cool: { id: 'cool', label: 'Cool', range: '12–18°C', min: 12, max: 18, target: 15 },
};

export const TEMP_IDS = ['frozen', 'chilled', 'cool'];

export const CARGO_TYPES = [
  { id: 'dairy', label: 'Dairy' },
  { id: 'meat', label: 'Meat and poultry' },
  { id: 'fish', label: 'Fish and seafood' },
  { id: 'produce', label: 'Fruit and vegetables' },
  { id: 'frozen', label: 'Frozen food' },
  { id: 'medicine', label: 'Medicine' },
  { id: 'flowers', label: 'Flowers' },
  { id: 'other', label: 'Other' },
];

export const MAX_PALLETS = 24;

// Starting prices on a new install. The team changes them in the admin panel.
export const DEFAULT_PRICING = {
  ratePerKm: 22,
  extras: { frozen: 35, chilled: 20, cool: 10 },
  minimumFare: 1500,
  driverShare: 85,
};

const round10 = (n) => Math.round(n / 10) * 10;

/** The cargo type's name in the current language. */
export function cargoLabel(id) {
  return t(CARGO_TYPES.find((c) => c.id === id)?.label ?? 'Other');
}

/** A temperature preset's name in the current language: Frozen, Chilled, Cool. Takes the id or the preset. */
export function tempLabel(idOrPreset) {
  const T = typeof idOrPreset === 'string' ? TEMPS[idOrPreset] : idOrPreset;
  return T ? t(T.label) : '';
}

/** A temperature preset's range as shown in text (−18°C, 2–8°C), kept in one piece inside Arabic. */
export function tempRange(idOrPreset) {
  const T = typeof idOrPreset === 'string' ? TEMPS[idOrPreset] : idOrPreset;
  return T ? ltr(T.range) : '';
}

/**
 * Fare for a trip. Amounts are whole EGP, rounded to 10. Only the total is
 * rounded from the exact fare; the extra is what is left after the base, so
 * the two receipt lines always add up to the total.
 */
export function priceFor(km, temp, pricing = DEFAULT_PRICING) {
  const exactBase = km * pricing.ratePerKm;
  const rounded = round10(exactBase * (1 + (pricing.extras[temp] ?? 0) / 100));
  const minimumApplied = rounded < pricing.minimumFare;
  const base = round10(exactBase);
  return {
    base,
    extra: rounded - base,
    total: minimumApplied ? pricing.minimumFare : rounded,
    minimumApplied,
  };
}

/** What the driver earns from a fare. `share` is a percentage. */
export function driverPay(total, share = DEFAULT_PRICING.driverShare) {
  return round10((total * share) / 100);
}

export function validatePricing(p) {
  const errors = {};
  const num = (v) => typeof v === 'number' && Number.isFinite(v);
  // Fares and percentages are whole numbers: money is stored in whole EGP. The rate per km may have decimals.
  const whole = (v) => num(v) && Number.isInteger(v);
  if (!num(p.ratePerKm) || p.ratePerKm <= 0 || p.ratePerKm > 500) errors.ratePerKm = 'Enter a rate between 1 and 500.';
  if (!whole(p.minimumFare) || p.minimumFare < 0 || p.minimumFare > 100000) errors.minimumFare = 'Enter a whole number of pounds between 0 and 100,000.';
  if (!whole(p.driverShare) || p.driverShare < 50 || p.driverShare > 100) errors.driverShare = 'Enter a whole percentage between 50 and 100.';
  for (const t of TEMP_IDS) {
    const v = p.extras?.[t];
    if (!whole(v) || v < 0 || v > 300) errors[t] = 'Enter a whole percentage between 0 and 300.';
  }
  return errors;
}
