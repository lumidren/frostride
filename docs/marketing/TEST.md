# Marketing test before launch

Done on 2 December 2026. The question: would the way Frostride presents itself win shippers and drivers in Egypt, and what stops them? This is a test and a set of fixes, not a rebrand. The name, the white and blue look and the minimal style stay.

Each test below has a result (**pass**, **weak** or **fail**) and its evidence, before and after the fixes. Every number on the site and in the launch kit comes from the code (`apps/server`, `packages/data`) or is marked `[client to fill]`. Nothing here is a testimonial, a client name, a statistic about Frostride, or a "trusted by" claim.

## Summary

The site was fast and well built, but it did not say who it was for or where. It promised four things the product does not do in every case, and it answered none of the questions a cautious buyer asks before trying a new carrier. It also told drivers they needed no store download, when the Android app is what makes the driver side work.

Fixed in the repository:
- The site copy and a short Questions section.
- Search and share tags, search data, `robots.txt` and a sitemap.
- The site now ships no JavaScript.
- Three small wording fixes in the apps, plus a way for the apps to show Frostride's number.

Not fixable from here: real company details, a phone number, a Google Play account, an Arabic version, and liability terms for warm cargo. The client must provide these (see the end of this file). Until then, trust stays the weakest score.

| Score out of 10 | Before | After | Why |
| --- | --- | --- | --- |
| Clarity | 6 | 8 | Says who (businesses with chilled and frozen cargo), where (Egypt) and what each side gets |
| Trust | 3 | 5 | Every claim is now true, and ten questions are answered; still no company name, phone or address until the client sets them |
| Calls to action | 5 | 7 | Both buttons work on a phone with no app; drivers are told they need the Android app; the download link appears once there is one |
| Arabic readiness | 1 | 3 | Drafts for the hero, answers, flyer, messages, Play listings and texts (ARABIC.md); nothing live in Arabic yet |
| Discoverability | 4 | 7 | Title, description, share tags and image, search data (Organization, FAQPage), robots.txt; canonical and sitemap appear once the domain is set; no Arabic text to rank for |
| Speed | 9 | 10 | Lighthouse performance 98 to 100 on a phone; page weight 185 KB to 65 KB |
| First-run experience | 6 | 7 | Sign-in says it also signs you up; driver sign-up says what it needs; the code screen shows how to resend |

## How this was measured

- **The site** was served the way production serves it: the real Frostride server with the built apps, behind a small gzip proxy standing in for Caddy. That's 8790/8791 on this PC, set up with scripts in the session scratchpad.
- **Lighthouse 13.6.0** ran with this PC's Chrome 158, headless, at phone and desktop settings. Nothing was installed: the Lighthouse copy already sat in another project's `node_modules` on this PC.
- **Screenshots** were taken with the same Chrome over the DevTools protocol, at 390 × 844 (phone, 2×) and 1440 × 900.
- **The apps** were walked through in a browser at phone size, against the same server, with test numbers. The Android-only steps were read from `android/`.

## The two people

Built from the sources at the end. Where a source is missing, it says so.

### The shipper

**Who:** the logistics, supply-chain or operations manager at a food or pharma business, or the owner at a small one. They book cold transport for poultry, dairy, frozen food, produce or medicine. At a large company, a finance or purchasing manager approves spending, and invoices are the norm. In Egypt, formal terms of 30 to 60 days often run to 60 to 90 days in practice (Allianz Trade). A small trader pays cash.

**Today:**
- They use their own trucks, a few drivers they know by phone, or a transport office. Trucking in Egypt is about 90 to 95% individually owned (EnterpriseAM interviews), and freight still moves "as a photo on WhatsApp" (EnterpriseAM).
- The digital freight marketplace Trella connects shippers and trucks in general, but no source found mentions refrigerated trucks on it.

**What goes wrong:**
- Much of the local reefer fleet is old, without telematics or real-time monitoring, and some drivers switch the cooling off mid-journey (EnterpriseAM, Jan 2026; Sullex interview).
- Losses after harvest make up to 55% of Egypt's food loss and waste, partly for lack of cold chains (RVO study for the Netherlands, 2023).
- There is no proof of temperature to show a customer or an auditor. Pharma and vaccines fall under the Egyptian Drug Authority's good storage and distribution practice, with 2 to 8°C storage, recorded monitoring and vehicles checked before loading.

**What they pay:** no published per-km reefer truck prices were found. A truck owners' association list puts a reefer container from Alexandria's ports to Borg El Arab at about 6,900 EGP (Al Mal News). Prices are agreed by phone or through brokers.

**What they want:** a truck in time, a price agreed before the trip, and a record of the temperature they can forward.

### The driver

**Who:**
- The owner of one to three reefer trucks, often driving one himself.
- Uses an Android phone: Android is about 88 to 91% of mobile traffic in Egypt (StatCounter, 2026).
- Uses WhatsApp every day, and reads Arabic far more easily than English.
- One listing for an employed truck driver offered 8,000 to 11,000 EGP a month (Forasna). An owner earns per trip.

**Today:**
- Finds loads through people he knows, transport offices and WhatsApp.
- Drives empty return legs (EnterpriseAM).
- Has no contract or safety net in a largely informal market (EnterpriseAM, Feb 2026).
- In July 2026, an industry speaker said more than 15,000 reefer trucks risked standing idle, with owners complaining about foreign trucks taking work (Al Bawaba).

**What he fears:**
- Not being paid, or being paid late.
- Being blamed for warm cargo he loaded warm.
- Waiting days without a load.

**Not found:** first-hand sources on how WhatsApp load groups work, or on how often owner-operators are paid late. Interview five drivers in week 0 to fill this in.

## Tests

### 1. Five-second test (first screen only)

Screenshots: [before, phone](screenshots/before-phone-first-screen.png) · [before, desktop](screenshots/before-desktop-first-screen.png) · [after, phone](screenshots/after-phone-first-screen.png) · [after, desktop](screenshots/after-desktop-first-screen.png)

| Who | Before: what they would say | Result | After: what they would say | Result |
| --- | --- | --- | --- | --- |
| Shipper, phone | "It books refrigerated trucks and shows the temperature. Is it for me? Where? No idea." | weak | "Refrigerated trucks for businesses like mine in Egypt. I see the price first. I tap Book a truck." | pass |
| Shipper, desktop | Same as on the phone. | weak | Same as on the phone, and the menu shows Questions. | pass |
| Driver, phone | "Something about trucks on demand. 'Drive with us', but for what?" | fail | "For people who own a reefer truck: loads near me, and I see the pay first. I tap Drive with us." | pass |
| Driver, desktop | Same as on the phone. | fail | Same as on the phone. | pass |

### 2. Objections

Ten questions each person asks before trying it. Before: answered by the site? After: answered now?

**Shipper**

| Question | Before | After |
| --- | --- | --- |
| How much will it cost? | weak ("a clear price"; no model) | pass (Questions: distance × rate, temperature extra, minimum) |
| Who pays if the cargo arrives warm? | fail | **fail**: needs the client's liability terms |
| How are drivers and trucks checked? | weak ("checked", no detail) | pass (licences checked before the first load) |
| Can I prove the temperature to my customer? | fail ("live temperature" promised for every trip, which is not true) | pass (readings at loading and delivery with photos; live with a sensor; alert text) |
| How do I pay? Invoices? | fail | pass |
| What if no truck comes, or it is late? | fail | pass (10 minutes, you pay nothing, a text; drops go back to other trucks) |
| Which cities? | pass | pass (anywhere in Egypt by road) |
| Can I book ahead? | fail | pass (30 minutes to 30 days) |
| Is this a real company? Who is behind it? | fail | **weak**: shown once the client sets the name, address and register number |
| Is the cargo insured? | fail | **fail**: needs the client's answer |

**Driver**

| Question | Before | After |
| --- | --- | --- |
| How much do I earn per trip? | pass (pay shown up front) | pass |
| When and how do I get paid? | fail ("paid every Saturday", which is not what the app does) | pass (week Saturday to Friday; cash trips settle the other way) |
| What does it cost to join? | fail | pass (nothing) |
| What do I need? | fail | pass (truck, two licences, Android 10+) |
| Do I need an app? | fail ("no store download needed": wrong) | pass (the Android app, and why) |
| Will I be blamed for warm cargo? | fail | weak (the loading record protects the driver; said in the flyer and listing, not on the site) |
| How far are the loads? | weak ("near you") | weak (same; the radius is a setting) |
| Can I say no to a load? | pass (20 seconds) | pass |
| What if the shipper does not pay? | fail | weak (cash is paid at delivery; invoice trips are paid by Frostride) |
| Who do I call? | fail | weak (the number shows once the client sets it) |

### 3. Trust

**Before: fail.**
- No company name, address, register number, phone or email (the contact block fell back to "Use the apps").
- Four claims the product does not back: "usually within minutes" (no data), "live temperature" for every delivery (only trucks with a sensor send live readings), "paid every Saturday" (weeks are settled; on cash trips the driver owes Frostride its share) and "no store download needed" (drivers need the Android app).

**After: weak.**
- Every claim on the site is now true, and the Questions section says how drivers are vetted and what the temperature record contains.
- The site and the apps show the company details and the phone number as soon as they are set at build time (`VITE_COMPANY_NAME`, `VITE_COMPANY_ADDRESS`, `VITE_COMPANY_REGISTRATION`, `VITE_CONTACT_PHONE`, `VITE_CONTACT_EMAIL`), and never a placeholder.
- A cautious operations manager will still look for a real company, a phone that answers, and the receipt itself. Show them a sample receipt from a test trip.

**Proof to collect in the first month** (with permission, never invented):
- Photos of the client's own trucks and team.
- Three real receipts from real trips, with the customer's name removed.
- Short quotes from the first shippers and drivers, with written permission.
- The number of trips done and the share delivered within range, once there are enough to mean something.

### 4. Calls to action

| Check | Before | After |
| --- | --- | --- |
| "Book a truck" on a phone with no app | pass: opens the shipper web app's sign-in; it works in the browser and can be added to the home screen | pass |
| "Drive with us" on a phone with no app | weak: opens the driver web app, which cannot ring or share GPS with the screen off | weak: same link, but the site now says drivers need the Android app and why |
| Android download easy to find | fail: not mentioned; the site said no download was needed | weak: "Driver app for Android" appears when `VITE_ANDROID_DRIVER_URL` is set; there is no Play listing yet |
| Sign-in on first open | weak: "Sign in" only | pass: says a new number creates the account |

### 5. Arabic

**Before and after: fail live, ready in drafts.** The site, both apps and every text message are English. What must be Arabic first, and the drafts, are in [ARABIC.md](ARABIC.md):
- the hero and the key answers;
- the seven text messages;
- the words to use and to avoid.

The order: text messages, the driver app, the flyer and messages, then the site at `/ar/`, then the shipper app. Roadmap item 3 (Arabic, right to left) covers the apps.

### 6. Copy quality

**Before: pass on style, fail on truth.**
- No filler or AI-sounding words ("seamless", "effortless", "unlock", "empower", "journey", "cutting-edge" and the like) in the site or either app. This was checked with a search of the source.
- No emoji.
- The problem was the four untrue claims above.

**After: pass.** Short, plain sentences that say what the product does.

### 7. Discoverability

| Item | Before | After |
| --- | --- | --- |
| Title | "Frostride · Refrigerated trucks, on demand" (no Egypt) | "Frostride · Refrigerated trucks on demand in Egypt" |
| Meta description | pass | pass (157 characters; names Egypt, chilled and frozen) |
| Open Graph | title, description, type | plus site name, locale, and the image and URL once the domain is set |
| Twitter card | none | summary_large_image with title and description; image with the domain |
| Share image | none | 1200 × 630 `og-image.png` (drawn by `scripts/make-og-image.mjs`) |
| Favicon | pass (SVG and Apple touch icon) | pass |
| robots.txt | none | yes: keeps out of `/api/` and `/admin/`; names the sitemap once the domain is set |
| Sitemap | none | `sitemap.xml` once the domain is set; the server now sends it as XML |
| Canonical link | none | once the domain is set |
| Structured data | none | Organization and FAQPage (ten questions); LocalBusiness once a real address is set |

**Search terms:**
- Arabic: عربية تبريد، عربية تلاجة، تريلا تلاجة، نقل مبرد، شحن مبرد، نقل مجمدات.
- English: refrigerated truck Cairo, reefer truck Egypt, cold chain transport Egypt.

The English page can rank for the English terms. Its title, description, headings and the Questions section now carry them. It cannot rank for the Arabic terms until there is Arabic text on a page. Search volumes were not measured: there is no keyword tool without signing up. Check Google Search Console after launch.

### 8. Speed

Lighthouse 13.6.0, served like production:

| | Performance | Accessibility | Best practices | SEO | First paint | Largest paint | Blocking time | Layout shift |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Phone, before | 98 | 100 | 100 | 100 | 0.8 s | 2.1 s | 70 ms | 0 |
| Phone, after | **100** | 100 | 100 | 100 | 0.9 s | **1.4 s** | **0 ms** | 0 |
| Desktop, before | 100 | 100 | 100 | 100 | 0.2 s | 0.5 s | 0 ms | 0 |
| Desktop, after | 100 | 100 | 100 | 100 | 0.3 s | 0.4 s | 10 ms | 0 |

Page weight on a phone: **185 KB before, 65 KB after**. Requests went from 7 to 4, and scripts from 122 KB to none.

The site is rendered to HTML at build time and has no state; every button is a link. So it now ships without JavaScript. The page looks and works the same, but it no longer downloads and runs React and MUI to re-attach to finished HTML.

### 9. The apps: the first 60 seconds

**New shipper, from opening the app to a booked truck: 10 taps and 3 short typing steps.**

1. Sign in: the number (the field is already focused; typing), then Send code (1 tap).
2. The code arrives by text; Android can fill it in. Continue (1 tap).
3. The company name (typing), then Create account (1 tap).
4. The booking map: Choose pickup, pick a place, Where to?, pick a place (4 taps). The price appears. Book truck (1 tap).

Where a first-timer could stop:
- **Sign-in said only "Sign in"** to someone who has no account. Fixed: it now says the same code creates the account.
- **No way to resend a code** was visible. Fixed in the wording: "Change the number or send the code again" (going back resends).
- **The booking starts with defaults** (Dairy, 6 pallets, chilled, now, cash). They are visible, but someone in a hurry could book 6 pallets of dairy by mistake. The price does not change with pallets, but the truck size does. Left as is; worth watching in the first bookings.
- **Six digits do not submit by themselves**; Continue is one more tap. Small; left as is.

**New driver, from opening the app to the first request: about 17 taps, plus waiting for approval.**

1. Number (typing) and Send code (1 tap); code (typing or filled by Android) and Continue (1 tap).
2. Sign-up: full name, plate and pallets (3 taps and typing); two licence photos (about 3 taps each with the camera); Send for review (1 tap).
3. Stop: "We are checking your documents. You can go online as soon as they are approved. We text you when that happens." The wait is the client's own process: approve the same day.
4. After approval: Go online (1 tap); allow location while using the app (1 tap); allow notifications on Android 13 and later (1 tap). Then a request rings: Accept (1 tap).

Where a first-timer could stop:
- **The sign-up button stayed grey** for a one-word name; the server wants a first and last name, and nothing said so. Fixed: "First and last name".
- **The plate takes Latin letters and numbers only.** Egyptian plates also carry Arabic letters, and nothing said which to type. Fixed: "Latin letters and numbers".
- **Fourteen messages say "Call Frostride"** (rejected documents, too many cancels, a dropped trip), but neither app showed a number. Fixed: Account shows "Call Frostride: number" once `VITE_CONTACT_PHONE` is set.

**Words on sign-in, empty states and errors:** mostly clear to someone who isn't technical:
- "No connection. Check your internet and try again."
- "You are 4 km from the pickup. Tap again when you get there."
- "No trips yet this week. Go online on the Drive tab to get loads."

The weakest is the generic "Something went wrong. Try again." For a real fault, that now carries a Ref to give support (engineering review, ENG-13).

## What changed

| Commit | What |
| --- | --- |
| Serve .xml files as XML | The sitemap is read as a sitemap |
| Site copy says who it is for and only what the apps do | Hero, steps, both columns, Cities, Get the app, footer details, the Questions section |
| Site: search data, share image, robots.txt and sitemap | Head tags, JSON-LD, robots.txt, sitemap with the domain, share image |
| Site: ship no JavaScript | 185 KB to 65 KB; Lighthouse phone 98 to 100 |
| Sign-in and driver sign-up say what a first-timer needs to know | Shared sign-in wording, driver field hints |
| Apps show Frostride's number when it is set | Account: Call Frostride |

Launch kit (drafts, all in this folder):
- [PRICING.md](PRICING.md): the pricing message, with worked examples from the real code.
- [ARABIC.md](ARABIC.md): what must be in Arabic first, and the drafts.
- [PLAY-LISTINGS.md](PLAY-LISTINGS.md): both apps, in Arabic and English, with the screenshots to take.
- [SALES-SHEET.md](SALES-SHEET.md) and [DRIVER-FLYER.md](DRIVER-FLYER.md): one page each, plain text for a designer.
- [WHATSAPP.md](WHATSAPP.md): five messages.
- [LAUNCH-PLAN.md](LAUNCH-PLAN.md): the first 30 days, Greater Cairo to Alexandria.

## What only the client can do

- **The company's real details:** the registered name, address and commercial register number. Set `VITE_COMPANY_NAME`, `VITE_COMPANY_ADDRESS` and `VITE_COMPANY_REGISTRATION` and rebuild.
- **A real phone number and email** that someone answers: `VITE_CONTACT_PHONE` and `VITE_CONTACT_EMAIL`. Also a WhatsApp Business number for the sales team.
- **The site's address:** `VITE_SITE_URL` or `PUBLIC_URL`. It turns on the canonical link, the share image URLs and the sitemap. After launch, add the site to Google Search Console and submit the sitemap.
- **A Google Play developer account,** release-signed apps (docs/RELEASING.md), a privacy policy page and the Data safety form. Then set `VITE_ANDROID_DRIVER_URL` and `VITE_ANDROID_SHIPPER_URL`.
- **Who pays for warm cargo, and whether cargo is insured.** These are the two questions the site cannot answer honestly today.
- **Invoice terms** for companies: how often, and how many days to pay.
- **The real prices** (rate per km, extras, minimum, driver share) in PRICING.md and the sales sheet.
- **Photos of their own trucks and team.**
- **The first customer quotes, with written permission.**
- **The Arabic brand spelling,** and a check of the Arabic drafts by a native Egyptian copywriter before they go live.

## Sources

Market and trucking:
- IMARC, Egypt cold chain logistics market: https://www.imarcgroup.com/egypt-cold-chain-logistics-market (USD 1,021.5 million in 2024).
- GlobalData, Egypt cold chain market: https://www.globaldata.com/store/report/egypt-cold-chain-market-analysis/ (USD 140.1 million in 2024; a narrower scope).
- Ken Research, Egypt cold chain and refrigerated transport: https://www.kenresearch.com/egypt-cold-chain-refrigerated-transport-market (Cairo and Alexandria dominate).
- EnterpriseAM, Egypt's fragmented cold chain (Jan 2026): https://enterpriseam.com/logistics/2026/01/15/fixing-egypts-fragmented-cold-chain-infrastructure-can-catapult-its-agricultural-output/
- EnterpriseAM, Egypt's trucking sector and the human factor (Feb 2026): https://enterpriseam.com/logistics/2026/02/26/egypts-trucking-sector-is-ready-to-boom-but-the-human-factor-may-be-missing/
- EnterpriseAM, overland freight into Nafeza (Sep 2026): https://enterpriseam.com/logistics/2026/09/14/egypts-govt-is-bringing-overland-freight-into-nafeza-for-the-first-time-closing-a-gap-in-trade-digitization/
- EnterpriseAM, Sullex cold chain developer: https://enterpriseam.com/egypt/goinggreens/meet-sullex-the-cold-chain-developer-that-seeks-to-transform-food-manufacturing-in-egypt/
- RVO, Cold chain investment opportunities in horticulture in Egypt (2023): https://www.rvo.nl/sites/default/files/2023-10/Cold-chain-investment-opportunities-in-horticulture-in-Egypt_0.pdf
- FreightWaves, Egyptian trucking marketplace (Trella): https://www.freightwaves.com/news/egyptian-trucking-marketplace-brings-efficiency-gains-in-chaotic-market
- KrASIA, Trella Series A: https://kr-asia.com/egypts-trella-raises-usd-42-million-in-series-a-round-led-by-maersk-and-raed-ventures

Prices, payment, drivers:
- Al Mal News, land transport prices from Alexandria and Dekheila ports: https://almalnews.com/1941118/
- Al Bawaba News on reefer truck owners (Jul 2026): https://www.albawabhnews.com/5215674
- Allianz Trade, collection complexity in Egypt: https://www.allianz-trade.com/en_global/economic-research/collection-complexity/egypt.html
- Forasna, truck driver jobs in Egypt: https://forasna.com/a/وظائف-سائقين-نقل-في-مصر
- Yellow Pages Egypt, vehicle cold rooms: https://yellowpages.com.eg/ar/search/vehicle-cold-rooms

Phones and pharma:
- StatCounter, mobile OS share in Egypt: https://gs.statcounter.com/os-market-share/mobile/egypt
- Egyptian Drug Authority, good storage and distribution practices guide: https://www.edaegypt.gov.eg/media/ziepfko3/regulatory-guide-for-good-storage-and-distribution-practices-gsdp-_en-vr5.pdf

Competitors are named here only to describe the market. None of their wording, screens or brand was used.
