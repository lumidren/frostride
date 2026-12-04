// Links, contact and company details, set at build time (in the repository's .env
// or as Docker build arguments). Anything not set is left off the page: the site
// never shows a placeholder.
//   VITE_SITE_URL                            the site's public address (https://…); also PUBLIC_URL works
//   VITE_CONTACT_EMAIL, VITE_CONTACT_PHONE   shown in Contact and in the search data
//   VITE_COMPANY_NAME                        the registered company name, in the footer
//   VITE_COMPANY_ADDRESS                     the company address, in the footer and the search data
//   VITE_COMPANY_REGISTRATION                commercial register number, in the footer
//   VITE_ANDROID_DRIVER_URL                  where drivers get the Android app (Google Play link)
//   VITE_ANDROID_SHIPPER_URL                 where shippers get the Android app (Google Play link)
//   VITE_SHIPPER_URL, VITE_DRIVER_URL        where the buttons go (default: /shipper/ and /driver/ on this site)
//   VITE_PRELAUNCH                           1 (the default) before launch: the page says the apps open soon
//                                            instead of sending people to them; set 0 on launch day

const env = import.meta.env;
const dev = env.DEV;
const value = (v) => (v || '').trim();

export const SHIPPER_URL = env.VITE_SHIPPER_URL || (dev ? 'http://localhost:5301/' : '/shipper/');
export const DRIVER_URL = env.VITE_DRIVER_URL || (dev ? 'http://localhost:5302/' : '/driver/');

/** Before launch: no app buttons, "opening soon" instead, and the launch status section says what is left. */
export const PRELAUNCH = value(env.VITE_PRELAUNCH) !== '0';

const phone = value(env.VITE_CONTACT_PHONE);

export const CONTACT = {
  email: value(env.VITE_CONTACT_EMAIL),
  phone,
  phoneHref: phone ? `tel:${phone.replace(/[^\d+]/g, '')}` : '',
};

export const COMPANY = {
  name: value(env.VITE_COMPANY_NAME),
  address: value(env.VITE_COMPANY_ADDRESS),
  registration: value(env.VITE_COMPANY_REGISTRATION),
};

export const ANDROID = {
  driver: value(env.VITE_ANDROID_DRIVER_URL),
  shipper: value(env.VITE_ANDROID_SHIPPER_URL),
};
