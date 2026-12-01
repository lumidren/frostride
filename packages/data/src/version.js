// The release version, put in by Vite at build time from the root package.json.
// Node (the server, tests) has no build step, so it reads 'dev' here; the
// server reports its own version from package.json.
/* global __FROSTRIDE_VERSION__ */
export const APP_VERSION = typeof __FROSTRIDE_VERSION__ === 'string' ? __FROSTRIDE_VERSION__ : 'dev';

// Frostride's support number, from VITE_CONTACT_PHONE at build time (the same
// setting the brand site uses). Empty when not set; the apps then show no number.
export const SUPPORT_PHONE = (import.meta.env?.VITE_CONTACT_PHONE ?? '').trim();
