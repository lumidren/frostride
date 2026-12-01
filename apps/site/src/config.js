// Links and contact details for the site. Set the app addresses at build time
// with VITE_SHIPPER_URL and VITE_DRIVER_URL; in development they point at the
// local dev servers.

const dev = import.meta.env.DEV;

export const SHIPPER_URL = import.meta.env.VITE_SHIPPER_URL || (dev ? 'http://localhost:5301/' : '/shipper/');
export const DRIVER_URL = import.meta.env.VITE_DRIVER_URL || (dev ? 'http://localhost:5302/' : '/driver/');

// Replace with the real inbox and phone line before launch.
export const CONTACT = {
  email: 'hello@frostride.com',
  phone: '+20 2 2735 0000',
  phoneHref: 'tel:+20227350000',
};
