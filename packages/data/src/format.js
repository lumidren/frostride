// Formatting for money, distance, time, temperature and phone numbers.

const egp = new Intl.NumberFormat('en-EG', { maximumFractionDigits: 0 });

export function formatEGP(amount) {
  return `EGP ${egp.format(Math.round(amount ?? 0))}`;
}

export function formatDuration(minutes) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

export function formatTemp(value) {
  if (value == null || Number.isNaN(value)) return '–';
  const v = Math.round(value * 10) / 10;
  return `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}°C`;
}

export function formatRange(min, max) {
  const f = (n) => `${n < 0 ? '−' : ''}${Math.abs(n)}`;
  return `${f(min)} to ${f(max)}°C`;
}

// Frostride runs on Cairo time: trips, pay weeks and receipts read the same on
// every device, including a team laptop whose clock is set to another zone.
const timeZone = 'Africa/Cairo';
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const dayFmt = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short' });
const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short', year: 'numeric' });
const ymdFmt = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Days since 1970 of the Cairo calendar date at `ms`. */
function cairoDay(ms) {
  const [y, m, d] = ymdFmt.format(new Date(ms)).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

export function formatTime(ms) {
  return timeFmt.format(new Date(ms));
}

export function formatDay(ms, now = Date.now()) {
  const diff = cairoDay(ms) - cairoDay(now);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  return dayFmt.format(new Date(ms));
}

export function formatDayTime(ms, now = Date.now()) {
  return `${formatDay(ms, now)}, ${formatTime(ms)}`;
}

export function formatDate(ms) {
  return dateFmt.format(new Date(ms));
}

// 01005550101 -> 0100 555 0101
export function formatPhone(phone) {
  const d = String(phone ?? '').replace(/\D/g, '');
  if (d.length === 11) return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  return phone ?? '';
}

export function normalizePhone(input) {
  let d = String(input ?? '').replace(/\D/g, '');
  if (d.startsWith('20') && d.length === 12) d = `0${d.slice(2)}`;
  return d;
}

// Egyptian mobile numbers: 010, 011, 012 or 015 followed by 8 digits.
export function isValidPhone(input) {
  return /^01[0125]\d{8}$/.test(normalizePhone(input));
}

export function normalizePlate(input) {
  const s = String(input ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = s.match(/^([A-Z]{2,3})(\d{3,4})$/);
  return m ? `${m[1]} ${m[2]}` : null;
}

/** How long a trip's cargo was out of its temperature range, for receipts and the admin panel. */
export function outOfRangeLabel(minutes) {
  return minutes < 1 ? 'Out of range for less than a minute' : `Out of range for about ${minutes} min`;
}

/** Where a trip's temperature readings came from, for receipts and the admin panel. */
export function readingSourceLabel(source) {
  if (source === 'sensor') return "From the truck's sensor.";
  if (source === 'both') return "From the truck's sensor, plus the driver's readings at loading and delivery.";
  return 'Typed by the driver at loading and delivery. This truck has no sensor.';
}
