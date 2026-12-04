<p align="center">
  <img src="docs/banner.svg" alt="Frostride: refrigerated trucks, on demand" width="100%" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js-24-0D47A1?logo=nodedotjs&logoColor=white" alt="Node.js 24" />
  <img src="https://img.shields.io/badge/React-19-1565C0?logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/MUI-9-0D47A1?logo=mui&logoColor=white" alt="MUI 9" />
  <img src="https://img.shields.io/badge/SQLite-built%20in-1565C0?logo=sqlite&logoColor=white" alt="SQLite" />
  <img src="https://img.shields.io/badge/Leaflet-OpenStreetMap-42A5F5?logo=leaflet&logoColor=white" alt="Leaflet and OpenStreetMap" />
  <img src="https://img.shields.io/badge/Android-Kotlin-0D47A1?logo=android&logoColor=white" alt="Android, Kotlin" />
  <img src="https://img.shields.io/badge/tests-139%20end%20to%20end-42A5F5" alt="139 tests" />
  <img src="https://img.shields.io/badge/%D8%A7%D9%84%D8%B9%D8%B1%D8%A8%D9%8A%D8%A9-Arabic%20first-0D47A1" alt="Arabic first, right to left" />
  <img src="https://img.shields.io/badge/runtime%20dependencies-0-1565C0" alt="No runtime dependencies on the server" />
</p>

**Frostride books refrigerated trucks on demand in Egypt.** A business posts a load of chilled or frozen cargo. The nearest free reefer truck gets it on the driver's phone and accepts it. The business then follows the truck on a map, sees the cargo temperature, and gets a receipt with temperatures and photos at the end.

There are three things people use, and this README has one part for each:

| | Who uses it | What it does | Where it runs |
| --- | --- | --- | --- |
| **[Part 1: the shipper app](#part-1-the-shipper-app)** | Businesses sending cold cargo | Price, book, follow the truck, receipt | Web app at `/shipper/`, plus an Android app |
| **[Part 2: the driver app](#part-2-the-driver-app)** | Owners and drivers of reefer trucks | Sign up, get loads nearby, trip steps, weekly earnings | Web app at `/driver/`, plus an Android app that rings with the screen off |
| **[Part 3: the website](#part-3-the-website)** | Anyone who hears about Frostride | Explains the service and sends people to the right app | One page at `/`, in Arabic at `/ar/` |

Behind them sit an **[admin panel](#the-admin-panel)** for the Frostride team and **[one server](#the-server)** that runs everything. Nothing is faked: sign-in codes go out by text, addresses and road routes come from OpenStreetMap, trucks are matched by their real GPS, and photos and temperatures are stored with each trip.

> The screenshots in this README come from the real apps running on demo data: demo companies, demo drivers, demo licence cards and drawn cargo photos. The maps and routes are real.

## Contents

- [How it fits together](#how-it-fits-together)
- [Arabic and English](#arabic-and-english)
- [Part 1: the shipper app](#part-1-the-shipper-app)
- [Part 2: the driver app](#part-2-the-driver-app)
- [Part 3: the website](#part-3-the-website)
- [Behind the scenes: the admin panel and the server](#behind-the-scenes-the-admin-panel-and-the-server)
- [Run it on your computer](#run-it-on-your-computer)
- [Put it online](#put-it-online)
- [The Android apps](#the-android-apps)
- [Quality: tests, reviews, CI](#quality-tests-reviews-ci)
- [Project layout](#project-layout)
- [Documentation](#documentation)

---

## How it fits together

<p align="center"><img src="docs/figures/architecture-1.png" alt="System overview: the apps, the server, SQLite, Twilio and the map services" width="100%" /></p>

One Node.js server does everything. It hosts the API, the three web apps and the website, keeps all data in one SQLite file, sends texts through Twilio, and asks OpenStreetMap services for addresses and road routes. Phones talk to it over HTTPS and get live updates the moment something changes.

### A trip from start to finish

<p align="center"><img src="docs/figures/flows-1.png" alt="Trip lifecycle: scheduled, searching, accepted, at pickup, on the road, delivered; or cancelled or expired" width="55%" /></p>

1. **The shipper books.** They pick a pickup and a drop-off, say what the load is, and see the price. A load for now starts searching at once. A load for later waits until 90 minutes before its pickup time.
2. **The server finds a truck.** Every 3 seconds it offers searching loads to the nearest free trucks: approved, online, close enough, and big enough. Each offer lasts 20 seconds. The first driver to accept gets the load.
3. **The driver drives.** They tap *Arrived* at the pickup, *Loaded* with a photo and the temperature, and *Delivered* at the drop-off with another photo and temperature. Each step only works when the phone's GPS is near the right place.
4. **The shipper watches.** Their app shows the truck moving, the arrival time and, for trucks with a sensor, the live cargo temperature. Texts go out when a truck accepts, when the load is delivered, and if the temperature leaves its range.
5. **Everyone gets the record.** The shipper gets a receipt. The driver's earnings for the week go up. The team sees the whole trip with its GPS track.

<p align="center"><img src="docs/figures/flows-2.png" alt="Sequence from booking to delivery between shipper, server, driver and the map service" width="100%" /></p>

## Arabic and English

<p align="center"><img src="docs/screenshots/arabic-phones.jpg" alt="The Arabic apps on an Android phone: sign-in with the English switch, a booking finding a truck, a load ringing in for the driver, delivered, and the receipt" width="100%" /></p>

**Both apps open in Arabic, laid out from right to left.** Most truck owners in Egypt, and many people at small food businesses, read Arabic far more easily than English. The button at the top of the sign-in screen, and the *Language* row in Account, switches to English and back. It is written in the other language (العربية / English), so someone who cannot read the current one still finds it. The phone remembers the choice. The screenshots in the parts below are from the English version; the screens are the same, mirrored.

| | In Arabic |
| --- | --- |
| **Words** | Short, polite Egyptian Arabic, in the words people use: عربية ثلاجة for a reefer truck, نقلة for a trip, بالتة for a pallet, نمرة for a plate, كاش for cash ([docs/marketing/ARABIC.md](docs/marketing/ARABIC.md)). Plurals follow Arabic's six forms (بالتة واحدة، بالتتين، 3 بالتات، 11 بالتة). |
| **Numbers** | Western digits, as on Egyptian plates and phone keyboards. Phone numbers, plates, codes and temperatures keep their own order inside Arabic text. |
| **Texts** | Sign-in codes and trip texts go in the language of each person's app. The server keeps it per person, so the text that says the truck is on the way arrives in Arabic for an Arabic shipper. |
| **Errors** | The server answers in the language of the app that asked. |
| **Places** | Quick picks show Arabic names (سوق العبور، ميناء الإسكندرية). Address search asks OpenStreetMap for Arabic names. |
| **Android** | The apps' own screens (*Connecting*, *No connection*) and the driver's ringing notification follow the app's language. |
| **Website** | An Arabic page at [`/ar/`](#part-3-the-website), linked both ways with the English one. |
| **Team panel** | Stays in English. |

### Screen by screen, in Arabic

<table>
<tr>
<td width="25%" align="center"><img src="docs/screenshots/shipper-signin-ar.jpg" alt="Arabic sign-in screen of the shipper app, with the English switch" /><br /><sub>Sign-in, with the English switch</sub></td>
<td width="25%" align="center"><img src="docs/screenshots/shipper-book-ar.jpg" alt="Booking in Arabic: Obour Market to Tanta, chilled, the price shown before booking" /><br /><sub>Booking: the price before you book</sub></td>
<td width="25%" align="center"><img src="docs/screenshots/shipper-live-ar.jpg" alt="A live trip in Arabic: the truck on the map, the driver, the steps and the live cargo temperature" /><br /><sub>Live trip with the cargo temperature</sub></td>
<td width="25%" align="center"><img src="docs/screenshots/shipper-receipt-ar.jpg" alt="The Arabic receipt: route, times, distance and price" /><br /><sub>The receipt</sub></td>
</tr>
<tr>
<td width="25%" align="center"><img src="docs/screenshots/shipper-searching-ar.jpg" alt="Finding a truck, in Arabic" /><br /><sub>Finding a truck</sub></td>
<td width="25%" align="center"><img src="docs/screenshots/driver-offer-ar.jpg" alt="A new load offered to the driver in Arabic: the pay, pickup, drop-off, cargo and the cash to collect" /><br /><sub>Driver: a new load rings in</sub></td>
<td width="25%" align="center"><img src="docs/screenshots/driver-trip-ar.jpg" alt="The driver's trip screen in Arabic, on the way to the drop-off with the Delivered button" /><br /><sub>Driver: on the way to the drop-off</sub></td>
<td width="25%" align="center"><img src="docs/screenshots/driver-earnings-ar.jpg" alt="The driver's weekly earnings in Arabic: total, cash kept and what is owed" /><br /><sub>Driver: this week's earnings</sub></td>
</tr>
</table>

How it is built, in one line each:

- **Text:** the code is written in English, `t('Book truck')`, and looked up in an Arabic dictionary next to each app. A missing line shows in English instead of breaking.
- **Layout:** MUI's styles are mirrored by a small plugin written for this project ([`packages/ui/src/rtl.js`](packages/ui/src/rtl.js)). No new dependency was added.
- **Font:** IBM Plex Sans Arabic, which downloads only for pages with Arabic letters.
- **Tests** fail when any text has no Arabic, a placeholder is lost, or English is left in a screen.
- **On the phone:** `npm run apk-test` drives both APKs through the whole trip in Arabic, by default, or in English with `--lang en`.

The decision and its trade-offs are in [decision 9](docs/decisions/0009-arabic.md).

---

## Part 1: the shipper app

**For:** the person who books cold transport at a dairy, poultry, frozen food, produce, pharmacy or vaccine business. Usually a logistics or operations manager who today calls drivers they know or a broker, and has no proof of how cold the cargo stayed.

**What they get:** a price before they book, a checked truck near their pickup, the truck on a map until delivery, and a receipt that shows the temperatures and photos.

It is a web app at `/shipper/` that installs on the phone's home screen (a PWA), and an Android app around the same screens.

<p align="center"><img src="docs/figures/flows-7.png" alt="Shipper app screens: sign in, book, live trip, tracking page, receipt, trips, account" width="100%" /></p>

### 1. Sign in with a text message

<table>
<tr>
<td width="34%"><img src="docs/screenshots/shipper-signin.jpg" alt="Shipper sign-in with a mobile number" /></td>
<td>

There is no password. The shipper types their mobile number and gets a 6-digit code by text. The code works for 5 minutes.

- **First time:** they give their company name and, if they like, their usual pickup address. Then they can book.
- **After that:** they stay signed in for 60 days from the last time they used the app (90 days at most).
- **Abuse limits:** a number can only ask for a few codes a day, and only a few wrong codes count before it is locked for the day. If someone tries many new numbers to run up the text bill, new numbers stop getting texts but see the same screen, so the attacker learns nothing.

Support can unlock a real customer with one command (`npm run sign-in:clear`).

</td>
</tr>
</table>

### 2. Book a truck and see the price first

<table>
<tr>
<td width="34%"><img src="docs/screenshots/shipper-book.jpg" alt="Booking: pickup, drop-off, cargo, pallets, temperature and the price" /></td>
<td width="34%"><img src="docs/screenshots/android-shipper-book.jpg" alt="The same booking screen in the Android app" /></td>
<td>

**Pickup and drop-off.** For each one the shipper can:
- search an address (the search runs when they press Enter);
- use their current location;
- move a pin onto the exact gate;
- tap a common place, such as Obour Market or Alexandria Port.

**The load:**
- cargo type, such as dairy, meat and poultry, fish, produce, frozen food, medicine or flowers;
- 1 to 24 pallets;
- the temperature;
- a note for the driver, such as "Gate 3, ask for Mr. Hany".

**When:** now, or a time between 30 minutes and 30 days ahead.

**How to pay:** cash to the driver at delivery, or by invoice once the Frostride team turns invoices on for that company.

The road route appears on the map and the price at the bottom. *Book truck* books at that price and no other.

</td>
</tr>
</table>

**The temperatures**

| Setting | Allowed range | Typical cargo |
| --- | --- | --- |
| Frozen | −22 to −15°C (−18°C target) | Frozen food, ice cream, frozen meat |
| Chilled | 2 to 8°C | Dairy, fresh meat and poultry, vaccines and many medicines |
| Cool | 12 to 18°C | Fruit, vegetables, flowers, chocolate |

**How the price is worked out.** The server uses the road distance, not a straight line:

```
fare  = road km × rate per km
      + the temperature extra (a percentage of that, higher for frozen than for cool)
total = fare rounded to the nearest 10 EGP, and never less than the minimum fare
```

With the starting settings (EGP 22 per km, frozen +35%, chilled +20%, cool +10%, minimum EGP 1,500), 100 km of chilled cargo costs 2,200 + 440 = **EGP 2,640**. The team can change every number in the admin panel. A change applies to the next booking; trips already booked keep their price.

**Safe to tap twice.** If the phone loses the answer and the shipper taps *Book truck* again, the server recognises the same booking and answers with the trip it already made. One tap, one truck.

### 3. Finding a truck

<table>
<tr>
<td width="34%"><img src="docs/screenshots/shipper-searching.jpg" alt="Finding a truck for a frozen load to Mansoura" /></td>
<td>

The load goes out to the nearest free trucks at once. Each gets 20 seconds to accept or decline, and the first to accept takes it. If they all pass, it goes to the next trucks.

A truck is only offered the load if:
- the driver is approved and online, and their GPS is recent;
- the truck holds the pallets and is within 80 km of the pickup;
- the driver has no trip or offer already;
- the driver is not the shipper's own number;
- the driver has not dropped 3 trips today.

If no truck accepts within 10 minutes, the booking ends, the shipper gets a text, and nothing is paid. The shipper can also cancel while it searches.

</td>
</tr>
</table>

<details>
<summary><b>The dispatch decision, step by step</b></summary>
<p align="center"><img src="docs/figures/flows-5.png" alt="Dispatch decision for one load" width="70%" /></p>
</details>

### 4. Follow the truck to the door

<table>
<tr>
<td width="34%"><img src="docs/screenshots/shipper-live.jpg" alt="Live trip: the truck on the road, the arrival time and the cargo temperature" /></td>
<td width="34%"><img src="docs/screenshots/shipper-track-link.jpg" alt="The tracking page a receiver opens from a link" /></td>
<td>

**Once a driver accepts**, the shipper sees:
- the driver's name, the truck plate and a button to call them;
- the four steps: accepted, at pickup, on the road, delivered;
- the truck moving on the map, with "Arrives in about 8 min, around 01:18";
- the cargo temperature, for trucks with a sensor, with the range it must stay in.

**Share tracking link** (right) opens a page for the person receiving the load. It needs no app and no sign-in. It shows the driver's first name, never their phone number, and the link stops working a day after the trip ends.

**Cancelling:** the shipper can cancel until the cargo is loaded. After a driver has accepted, 3 such cancels a day are allowed; after that they call Frostride, so drivers are not sent out for nothing.

**If the driver drops the trip** before loading, it goes straight back to other trucks and the shipper gets a text.

</td>
</tr>
</table>

### 5. The receipt: proof of temperature

<table>
<tr>
<td width="34%"><img src="docs/screenshots/shipper-receipt.jpg" alt="Receipt: route, times, load" /></td>
<td width="34%"><img src="docs/screenshots/shipper-receipt-2.jpg" alt="Receipt: temperature record, charges and photos" /></td>
<td>

Every delivered trip has a receipt with:

- the route on a map, and the pickup and delivery times;
- the load and the driver;
- **the temperature record:** how many readings, the lowest and highest, and how long the cargo was out of range. It also says where the readings came from: the truck's sensor, the driver at loading and delivery, or both;
- the charges line by line, and how it was paid;
- the photos taken at loading and delivery.

*Save PDF* prints it as a clean page for the shipper's own customer or auditor. Once the trip is over, neither side can see the other's phone number any more.

</td>
</tr>
</table>

### 6. Trips and account

<table>
<tr>
<td width="34%"><img src="docs/screenshots/shipper-trips.jpg" alt="Trips list: now and past" /></td>
<td width="34%"><img src="docs/screenshots/shipper-account.jpg" alt="Account: company, phone, payment and usual pickup" /></td>
<td>

**Trips** lists what is happening now, what is booked for later, and the past trips with their price. Tapping a trip opens it live, or its receipt when it is over.

**Account** shows the company, the phone number, how the company pays, and the usual pickup (it fills in the pickup on every new booking). The version under *Sign out* tells support which release the phone has.

</td>
</tr>
</table>

### Texts the shipper gets

In the language of the shipper's app, Arabic or English.

| When | Text |
| --- | --- |
| A truck accepts | The driver's name and plate, and the tracking link |
| The cargo leaves its temperature range (once loaded) | The reading and the allowed range; at most one every 30 minutes |
| The driver drops the trip | That Frostride is finding another truck |
| No truck was found | That the booking ended |
| Delivered | The delivery time and a link to the receipt |

---

## Part 2: the driver app

**For:** the owner or driver of one to three refrigerated trucks. Today they find loads through brokers and phone calls, drive back empty, and get blamed when cargo arrives warm with no record to show what happened.

**What they get:** loads near them with the pay shown before they accept, a record of the temperature that protects them, and a clear weekly account of what they earned and what they owe.

The Android app is the main way to drive. It keeps sending GPS and rings for new loads with the screen off and the phone locked, which a browser cannot do. The same screens also work as a web app at `/driver/`.

<p align="center"><img src="docs/figures/flows-8.png" alt="Driver app screens: sign in, sign up, review, drive, new load, trip, earnings, account" width="100%" /></p>

### 1. Sign up and get approved

<table>
<tr>
<td width="34%"><img src="docs/screenshots/driver-signin.jpg" alt="Driver sign-in with a mobile number" /></td>
<td>

The driver signs in with their phone number and a texted code, like shippers. The first time, they give:
- their full name;
- the truck plate;
- how many pallets the truck holds;
- a photo of their driving licence;
- a photo of the truck licence.

Location data hidden inside photos (EXIF GPS) is removed before they are stored.

The app then says *We are checking your documents*. Someone at Frostride looks at the photos in the admin panel ([see below](#the-admin-panel)) and approves or rejects them, with a note saying what to fix. The driver gets a text either way. Only approved drivers can go online.

</td>
</tr>
</table>

<details>
<summary><b>The onboarding flow</b></summary>
<p align="center"><img src="docs/figures/flows-4.png" alt="Driver onboarding flow" width="90%" /></p>
</details>

### 2. A new load rings

<table>
<tr>
<td width="34%"><img src="docs/screenshots/android-driver-offer.jpg" alt="Android: a new load with the pay, the route and 20 seconds to accept" /></td>
<td>

When the driver is online, the phone shares its position every 5 seconds. A load near them rings like a phone call. With the screen off, it shows over the lock screen; only the request can be opened from there, not the rest of the app.

The offer shows everything needed to decide in 20 seconds:
- **the pay** for this trip, in large type;
- how far the pickup is, and where the load goes;
- the temperature, pallets and cargo;
- the cash to collect at delivery, if the shipper pays cash.

*Decline* passes it to the next truck. *Accept* makes it theirs.

</td>
</tr>
</table>

### 3. The trip, step by step

<table>
<tr>
<td width="34%"><img src="docs/screenshots/driver-trip.jpg" alt="On the road: the route to Nasr City, the shipper, the load, and the Delivered button" /></td>
<td width="34%"><img src="docs/screenshots/android-driver-delivered.jpg" alt="Android: delivered, with the pay added to this week" /></td>
<td>

The screen always shows the next place on the map and one big button for the next step:

| Step | What the driver does | What the app checks |
| --- | --- | --- |
| **Arrived** | Taps it at the pickup | The phone is within 3 km of the pickup |
| **Loaded** | Takes a photo, types the temperature on the cooling unit | Near the pickup; a real photo; a temperature that makes sense |
| **Delivered** | Photo and temperature again; confirms the cash for a cash trip | Within 3 km of the drop-off |

*Navigate* opens the phone's maps app, and the call button rings the shipper.

The server refuses GPS jumps faster than a truck can drive, so a phone cannot pretend to be at the drop-off.

The driver can drop a trip before loading, and it goes back to other trucks. Three drops within 24 hours pause new loads until the oldest is a day old, so shippers are not let down twice.

A step sent twice on a weak signal is safe: the second one is answered as already done.

</td>
</tr>
</table>

### 4. Earnings and weekly settlement

<table>
<tr>
<td width="34%"><img src="docs/screenshots/driver-earnings.jpg" alt="Earnings: this week EGP 5,600, cash collected EGP 6,590, owes Frostride EGP 990" /></td>
<td>

The pay week runs from Saturday to Friday, Cairo time. The Earnings screen shows:
- what the driver earned this week (their share of each fare, 85% with the starting settings);
- the cash they collected from shippers;
- the difference, which settles the week.

In the screenshot the driver earned EGP 5,600 on a EGP 6,590 trip that the shipper paid in cash. The driver kept the cash, so they owe Frostride EGP 990. On invoice trips it works the other way: Frostride owes the driver.

After the week ends, the team settles it with the driver and marks it in the admin panel.

</td>
</tr>
</table>

<details>
<summary><b>Money for one driver week</b></summary>
<p align="center"><img src="docs/figures/flows-6.png" alt="Money for one driver week" width="90%" /></p>
</details>

### 5. Account

<table>
<tr>
<td width="34%"><img src="docs/screenshots/driver-account.jpg" alt="Driver account: name, plate, phone and approved documents" /></td>
<td>

The driver's name, plate and phone, whether each document is approved, and any note from the team. A suspended driver sees that their account is on hold and to call Frostride.

**Trucks with a temperature sensor** get a key from the team. The sensor then sends readings straight to the server, with no phone needed. Those readings become the live temperature the shipper sees. Every truck, sensor or not, records the temperature at loading and at delivery.

</td>
</tr>
</table>

---

## Part 3: the website

**Live (before launch):** [lumidren.github.io/frostride](https://lumidren.github.io/frostride/), in Arabic at [/ar/](https://lumidren.github.io/frostride/ar/), published from this repository by GitHub Pages.

**For:** a shipper or a driver who has just heard of Frostride, from a flyer, a WhatsApp message or a search. In a few seconds it has to say what Frostride does, who it is for, and what is ready. Before launch it says plainly what is built and what is coming soon, and it sends nobody to an app that is not open yet.

<table>
<tr>
<td width="22%"><img src="docs/screenshots/site-phone.jpg" alt="The website on a phone, in English" /></td>
<td><img src="docs/screenshots/site-desktop.jpg" alt="The website on a computer, in English" /></td>
</tr>
<tr>
<td width="22%"><img src="docs/screenshots/site-phone-ar.jpg" alt="The website on a phone, in Arabic, right to left" /></td>
<td><img src="docs/screenshots/site-desktop-ar.jpg" alt="The website on a computer, in Arabic, right to left" /></td>
</tr>
</table>

The Arabic page at `/ar/` is the same page, right to left, with the copy from [ARABIC.md](docs/marketing/ARABIC.md): its title says عربيات ثلاجة للايجار, the words Egyptians search for. A plain link in the header goes between the two, and search engines are told they are one page in two languages (`hreflang`).

**The look.** Type, thin rules and white space, one blue. No chips, badges, glass cards or icon tiles. The type is [Readex Pro](https://github.com/ThomasJockin/readexpro) for Latin letters and IBM Plex Sans Arabic for Arabic, both under the SIL Open Font License and served with the site. Each section has its number and title on one side, which stays in view while the section scrolls, and its details on the other.

### What is on the page

| # | Section | What it says |
| --- | --- | --- |
| | **Top** | Refrigerated trucks on demand, for businesses moving cold cargo in Egypt, beside a drawing of a trip from Obour Market to Alexandria Port. Before launch: *Launching soon in Egypt*, and the first route. |
| 01 | **How it works** | Three steps: post the load and see the price, a nearby truck accepts, follow it to the door and get the receipt. |
| 02 | **For shippers** | Temperatures, price, booking now or ahead, tracking and the share link, the receipt, payment, language. Coming soon: InstaPay and wallets, e-invoices, WhatsApp updates, an iPhone app. |
| 03 | **For drivers** | Joining, which trucks, loads and pay, the Android app, the pay week. Coming soon: settling Frostride's share in the app, weekly payouts. |
| 04 | **Proof the cargo stayed cold** | Readings on every trip, sensor trucks, out-of-range texts, the receipt. Coming soon: sensors in the first partner trucks. |
| 05 | **Where** | The regions people book between, and the route trucks start on at launch. |
| 06 | **Where Frostride stands** | Each part, *Built and tested* or *Coming soon*. |
| 07 | **Questions** | Short answers to what people ask first: the price, paying, who the drivers are, proof the cargo stayed cold, a missing or late truck, booking ahead, joining as a driver, getting paid. |
| 08 | **Contact** | Email and phone from the build settings; before they are set, that they come at launch. Where each app will be. |

### How it is built

<p align="center"><img src="docs/figures/architecture-3.png" alt="The website is rendered to HTML at build time and served at / by the same server" width="100%" /></p>

- **Plain HTML, no JavaScript.** The page is written with the same React components as the apps. At build time it is rendered to plain HTML and CSS, and the JavaScript is removed, so it shows at once on a slow phone.
- **Search engines and link previews** get:
  - a title and description;
  - Open Graph and Twitter tags with a share image;
  - search data: the organisation, and the questions and answers;
  - a sitemap and `robots.txt`.
- **Speed**, measured with Lighthouse on 2 December 2026: 98 for performance and 100 for accessibility, best practices and SEO on a phone; 100 for all four on a computer. That was before the JavaScript was removed. The marketing test in [`docs/marketing/`](docs/marketing) has the latest numbers.
- **Settings at build time**, from `.env`, are what make it the client's own site:
  - `VITE_SITE_URL`;
  - `VITE_CONTACT_EMAIL` and `VITE_CONTACT_PHONE`;
  - `VITE_COMPANY_NAME`, `VITE_COMPANY_ADDRESS` and `VITE_COMPANY_REGISTRATION`;
  - `VITE_ANDROID_DRIVER_URL` and `VITE_ANDROID_SHIPPER_URL` (the Google Play links);
  - `VITE_PRELAUNCH`: `1` (the default) says the apps open soon instead of linking to them; set `0` on launch day.

  Anything not set is simply left out.
- **GitHub Pages.** Every push to `main` that changes the site builds it and publishes it to [lumidren.github.io/frostride](https://lumidren.github.io/frostride/) (`.github/workflows/pages.yml`).

---

## Behind the scenes: the admin panel and the server

### The admin panel

A desktop web app at `/admin/` for the Frostride team. Team members sign in with an email, a password and an authenticator code, and their session lasts 12 hours.

<p align="center"><img src="docs/screenshots/admin-live-trip.jpg" alt="Admin: a live trip with its GPS track, sensor temperature, people and load" width="100%" /></p>

**Trips:**
- every trip, live, upcoming or past, with the GPS track, the step times, the temperature record, both people and the load;
- a truck that has sent no position for 10 minutes is flagged and moved to the top;
- the team can cancel any open trip.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/admin-driver-review.jpg" alt="Admin: reviewing a new driver's licence photos" /></td>
<td width="50%"><img src="docs/screenshots/admin-driver-payouts.jpg" alt="Admin: a driver's weekly payouts" /></td>
</tr>
<tr>
<td><b>Driver review.</b> The licence and truck licence photos side by side. The team can approve, reject with a note, suspend and reinstate.</td>
<td><b>Weekly payouts.</b> For the last four weeks: earned, cash kept, and who owes whom. The team marks each week settled. They can also issue the truck's sensor key here.</td>
</tr>
<tr>
<td><img src="docs/screenshots/admin-shippers.jpg" alt="Admin: shippers with trips, spend, invoices and access" /></td>
<td><img src="docs/screenshots/admin-pricing.jpg" alt="Admin: pricing settings with a worked example" /></td>
</tr>
<tr>
<td><b>Shippers.</b> Trips, spend and late cancels for each company. The team turns invoices on or off, marks unpaid invoices paid (only the amount shown), and can block an account.</td>
<td><b>Pricing.</b> Rate per km, minimum fare, the driver's share and the extra for each temperature. A worked example for a 220 km trip updates as the numbers change.</td>
</tr>
</table>

<p align="center"><img src="docs/screenshots/admin-delivered-trip.jpg" alt="Admin: a delivered trip with its temperature record" width="100%" /></p>

### The server

<p align="center"><img src="docs/figures/architecture-2.png" alt="Server modules" width="100%" /></p>

| What | How |
| --- | --- |
| **Code** | Node.js 24 with **no runtime npm packages**: its own router, sessions, rate limits and photo checks. That means less to update and less for an attacker to use. |
| **Data** | One SQLite file through Node's built-in `node:sqlite`, with 6 migrations that run at start. A backup is one command (`npm run backup`). |
| **Live updates** | Server-sent events. Every app gets a nudge when a trip, a position or an offer changes, and reloads just that. |
| **Dispatch** | A loop every 3 seconds that offers searching loads to the nearest eligible trucks ([how it decides](docs/FLOWS.md#dispatch-decision-for-one-load)). |
| **Maps** | Nominatim for addresses and OSRM for road routes. Requests are spaced as the public services ask, each user gets a fair turn, and answers are cached. The URLs are settings, so the client can run their own. |
| **Texts** | Twilio in production. In development the codes are printed in the server output. |
| **Photos** | Checked to be real JPEGs, stripped of hidden location data, and served only through signed links that expire. |
| **Times** | Everything is in Cairo time, including pay weeks across daylight-saving changes. |
| **Support** | Every response carries a short reference. An error tells the user "give Ref 3fa9c2d1", and the same reference starts the line in the server log. |

<details>
<summary><b>The database</b></summary>
<p align="center"><img src="docs/figures/database-1.png" alt="Database entity relationships" width="100%" /></p>
</details>

<details>
<summary><b>Security: trust boundaries</b></summary>
<p align="center"><img src="docs/figures/security-1.png" alt="Trust boundaries" width="100%" /></p>
</details>

---

## Run it on your computer

You need Node.js 24 (`.nvmrc`). Node 22.13 is the oldest that works.

```bash
npm ci          # install exactly what package-lock.json says
npm run dev     # the server and all four apps
```

| What | Address |
| --- | --- |
| Server and API | http://localhost:8787 |
| Shipper app | http://localhost:5301 |
| Driver app | http://localhost:5302 |
| Admin panel | http://localhost:5303 |
| Website | http://localhost:5304 |

Sign in to the shipper or driver app with any Egyptian mobile number; the code appears in the server output. For the admin panel, create a team account first (`--no-mfa` skips the authenticator app, on your own computer only):

```bash
npm run admin:create -- --email you@example.com --name "Your Name" --no-mfa
```

To try the Android apps against your computer, run `npm run phone` and install the APKs below.

From a fresh clone to everything running takes about two minutes ([fresh clone test](docs/ENGINEERING.md#fresh-clone-test)). [CONTRIBUTING.md](CONTRIBUTING.md) has the rules for changes.

## Put it online

One server hosts everything. [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) is the full guide. It covers:
- Linux with Caddy, or Docker;
- the accounts the client needs (a domain, a server, Twilio);
- running their own OSRM for routes;
- encrypted backups and restoring them;
- monitoring.

In short:

```bash
cp .env.example .env    # fill PUBLIC_URL, APP_SECRET, TWILIO_*, GEOCODER_EMAIL, the VITE_* site details
npm ci && npm run build
npm run admin:create -- --email ops@your-domain --name "Operations"
npm start               # behind HTTPS
```

The server refuses to start in production without HTTPS, secure cookies, a long app secret, and authenticator sign-in for the team. Releases and going back are in [docs/RELEASING.md](docs/RELEASING.md).

## The Android apps

[`Frostride-1.0.0.apk`](Frostride-1.0.0.apk) (shippers) and [`Frostride-Driver-1.0.0.apk`](Frostride-Driver-1.0.0.apk) (drivers) install on Android 10 and newer. They are small Kotlin apps that open the web apps, plus what a browser cannot do:

- **Driver:**
  - GPS keeps going in the background while the driver is online;
  - a new load rings like a call, even over the lock screen;
  - a notification shows while they share their location.
- **Both:**
  - the camera and gallery for photos;
  - phone links that open the dialler.

**To try them:** run `npm run build` and then `npm run phone` on a PC, with the phone on the same Wi-Fi. There is no public Frostride server yet, so the apps need that PC to open anything. The APKs start with the address of the PC they were built on. On another network they say **Can't reach the test server** and let you type the address `npm run phone` prints, once.

They are **test builds**: plain http and a debug key. Never give them to real drivers or shippers. For launch, build them for your https server with the release key, as described in [android/README.md](android/README.md). Most releases need no new APK, because the phones load the new web app from the server.

**Before handing out any APK**, run `npm run apk-test` with the Android emulator open. It installs both apps and goes through everything on screen:
- sign-up for both apps;
- booking;
- the load ringing in;
- every trip step, with camera photos;
- the receipt;
- the lock-screen ring.

It saves a screenshot of every step.

## Quality: tests, reviews, CI

- **139 tests**, run with `npm test`:
  - most go end to end through HTTP: sign-in, booking, dispatch, trip steps, money, permissions, retries;
  - each finding from every review has its own test;
  - every text has its Arabic, the server answers and texts in each person's language, and the right-to-left plugin mirrors styles correctly;
  - 96% of the server's lines are covered.
- **Three security reviews.** Every High and Medium finding was fixed with a test: [SECURITY.md](docs/SECURITY.md), [REVIEW.md](docs/REVIEW.md) and [SECURITY-PRELAUNCH.md](docs/SECURITY-PRELAUNCH.md).
- **An engineering review:** a fresh clone test, every query checked against its plan, pay weeks across daylight saving, and retries ([ENGINEERING.md](docs/ENGINEERING.md)).
- **CI** on every push to `main` and every pull request runs the tests on Node 22.13 and 24, the builds, a dependency audit and both APKs. Every action is pinned to a commit.
- **One version number** for the server, the apps and the APKs, a [changelog](CHANGELOG.md), and [decision records](docs/decisions/README.md) for why it is built this way.

## Project layout

```
apps/server        Node.js API, dispatch, live updates; hosts everything
apps/shipper       Part 1: shipper web app
apps/driver        Part 2: driver web app
apps/site          Part 3: website, rendered to HTML at build time
apps/admin         Admin panel for the Frostride team
android/           Kotlin apps around the shipper and driver web apps
packages/data      Shared by server and apps: prices, statuses, formats, API client
packages/ui        Shared theme, map and components
deploy/            systemd unit and Caddyfile
docs/              Everything below, figures and screenshots
scripts/           Dev runner, phone server, icons, figures
```

## Documentation

| Document | What it covers |
| --- | --- |
| [Architecture](docs/ARCHITECTURE.md) | System diagram, server modules, live updates, location and temperature, dispatch, money, the website |
| [Flows](docs/FLOWS.md) | Trip lifecycle, booking to delivery, sign-in, driver onboarding, dispatch, payouts, the app screens |
| [API](docs/API.md) | Every endpoint by app, with its rules and errors |
| [Database](docs/DATABASE.md) | Entity diagram, every table, the migrations |
| [Deployment](docs/DEPLOYMENT.md) | Accounts, install, settings, backups, monitoring, limits |
| [Releasing](docs/RELEASING.md) | The version number, releasing, Android release builds, going back |
| [Security](docs/SECURITY.md) | Controls, review findings and fixes, what remains |
| [Review](docs/REVIEW.md) | Second full review: every finding, how it was proven, the fix |
| [Pre-launch security review](docs/SECURITY-PRELAUNCH.md) | Threat model, findings and fixes, go/no-go list |
| [Engineering](docs/ENGINEERING.md) | Fresh clone test, module map, findings and scores |
| [Decisions](docs/decisions/README.md) | Why it is built this way, one short record per decision |
| [Changelog](CHANGELOG.md) | What each release changed |
| [Contributing](CONTRIBUTING.md) | Setting up, the rules for changes, adding a route or a migration |

Every diagram is in [`docs/figures`](docs/figures) as PNG and SVG, for slides and printed documents. After changing one, run `npm run figures` and open http://localhost:5310.

<p align="center"><sub>Built by <a href="https://github.com/lumidren">lumidren</a>.</sub></p>
