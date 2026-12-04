// The questions shippers and drivers ask before trying Frostride, with short
// answers. Every answer matches what the apps and the server do; numbers that
// are settings (10 minutes, 90 minutes) are their defaults in apps/server/src/config.js.
// Used on the page and in the search data (FAQPage).
// In English here; the Arabic page at /ar/ looks each text up in ar.js.

/** The page's title, description and share text: as in index.html, which prerender.mjs checks. */
export const PAGE = {
  title: 'Frostride · Refrigerated trucks on demand in Egypt',
  description: 'Book a refrigerated truck in Egypt for chilled or frozen cargo. See the price before you book, follow the truck live, and get the temperature on the receipt.',
  share: 'Book a reefer truck for chilled or frozen cargo. See the price first, follow the truck, and get the temperature on the receipt.',
  noscript: 'Frostride books refrigerated trucks on demand in Egypt.',
};

export const QUESTIONS = [
  [
    'How is the price worked out?',
    'Road distance times a rate per km, plus an extra for the temperature (frozen costs more than cool), and never less than a minimum fare. The app shows the exact price before you book, and that is the price you pay.',
  ],
  ['How do I pay?', 'In cash to the driver at delivery. Companies can pay by invoice instead, once Frostride sets it up for them.'],
  [
    'Who are the drivers?',
    'Owners and drivers of reefer trucks. Each one sends their driving licence and truck licence, and the Frostride team checks them before the first load. When a driver accepts, you see their name, their plate and the truck on the map.',
  ],
  [
    'How do I know the cargo stayed cold?',
    'The driver records the temperature at loading and at delivery, with a photo each time. Trucks with a sensor also send readings on the way, and you get a text if the cargo leaves its range. Your receipt shows every reading and where it came from.',
  ],
  [
    'What if no truck is free, or the truck is late?',
    'Your load goes to free trucks near the pickup. If none takes it within 10 minutes, the booking ends, you pay nothing and you get a text. You can see the truck on the map at any time, and if a driver has to drop the trip before loading, it goes back to other trucks and we text you.',
  ],
  ['Can I book ahead?', 'Yes. Pick a time from 30 minutes to 30 days ahead. Trucks near the pickup see the load 90 minutes before it.'],
  ['Where do you work?', 'Anywhere in Egypt by road. Your load goes to trucks near the pickup.'],
  ['I own a reefer truck. What does it cost to join?', 'Nothing. Frostride keeps a share of each fare, and every load shows your pay before you accept it.'],
  [
    'How do drivers get paid?',
    "Your week runs Saturday to Friday. On cash trips you keep the cash and settle Frostride's share. On invoice trips Frostride pays you. The app shows what you earned and what is owed each week.",
  ],
  ['What does a driver need?', 'A reefer truck, your driving licence and truck licence, and an Android phone (Android 10 or newer) for the driver app.'],
];
