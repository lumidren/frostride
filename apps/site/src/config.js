// Links and contact details, set at build time:
//   VITE_CONTACT_EMAIL, VITE_CONTACT_PHONE   shown in the Contact section (hidden when not set)
//   VITE_SHIPPER_URL, VITE_DRIVER_URL       where the buttons go (default: /shipper/ and /driver/ on this site)

const env = import.meta.env;
const dev = env.DEV;

export const SHIPPER_URL = env.VITE_SHIPPER_URL || (dev ? 'http://localhost:5301/' : '/shipper/');
export const DRIVER_URL = env.VITE_DRIVER_URL || (dev ? 'http://localhost:5302/' : '/driver/');

const phone = (env.VITE_CONTACT_PHONE || '').trim();

export const CONTACT = {
  email: (env.VITE_CONTACT_EMAIL || '').trim(),
  phone,
  phoneHref: phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : '',
};
