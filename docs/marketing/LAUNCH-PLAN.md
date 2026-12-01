# First 30 days: one city, one route

Draft plan. A marketplace fails when shippers find no trucks or drivers find no loads. So start where both are dense, and grow only when both sides work there.

## Where

- **City:** Greater Cairo. Cairo and Alexandria are where most of Egypt's cold-chain activity sits (Ken Research), and Cairo has the producers.
- **Pickups:** Obour (the wholesale market and its industrial area) and 10th of Ramadan City. Both are in the app's quick-pick places.
- **Route:** Greater Cairo to Alexandria (the city, Borg El Arab and the ports). It links the Cairo producers to Egypt's second city and its ports.
- **Before day 1:** run your own route server (OSRM with the Egypt map; docs/DEPLOYMENT.md, "Maps"). The public one is for non-commercial use.

`[client to fill: change the city or route if your first customers are elsewhere; keep it to one]`

## Who to call, in order

**Drivers first (week 0 and week 1).** Shippers will try once. If no truck accepts, they will not come back.

1. Reefer truck owners the team already knows. Visit the truck stands at Obour Market in person and hand out the flyer (DRIVER-FLYER.md). Lead with what owners themselves asked for in 2025: a booking platform with the price shown up front instead of a broker's rate (Al Bawaba, June 2025). Many will want cash at first: cash trips give them that.
2. The companies that build reefer boxes for trucks. Directory listings show hundreds in Cairo and Giza. Ask them to pass on the flyer to new owners.
3. Approve drivers the same day they sign up. A driver waiting three days loses interest.

**Target before the first shipper:** `[client to fill, e.g. 15]` approved trucks that have gone online at least once.

**Shippers (from week 1).**

1. Mid-size dairy, frozen food and poultry producers in 10th of Ramadan and Obour that ship to Alexandria. Call the logistics, distribution or fleet manager, not sales. The biggest producers run their own fleets (Juhayna lists more than 1,000 vehicles), so offer them trucks for peaks and overflow rather than their daily runs.
2. Produce traders at Obour Market who sell to Alexandria.
3. Pharma and vaccine distributors later. The Egyptian Drug Authority's good storage and distribution practice expects temperatures to be monitored and recorded, so offer them only trucks with a sensor, not typed readings. Check the rules with them first.

Use WHATSAPP.md (1 and 2) after a phone call, not instead of one. Offer to book the first trip with them on the phone.

## What to measure each week

All of these come from the admin panel and the database. `[client to fill: the targets]`

| Measure | What it tells you | Working looks like (starting guess, adjust) |
| --- | --- | --- |
| Driver sign-ups, and approved drivers | Supply | Rising every week |
| Drivers online at least once this week | Real supply, not just accounts | At least half of the approved drivers |
| Shipper sign-ups | Demand | Rising every week |
| First bookings (shippers with one trip) | Whether the pitch works | Most shippers who sign up book once |
| Repeat bookings (shippers with two or more trips) | Whether the service works | The main measure: shippers come back |
| Acceptance rate (loads a truck accepted ÷ loads booked) | Whether supply meets demand | Most loads find a truck; expired loads are rare |
| Time to accept (booking to accept) | How it feels to a shipper | Minutes, not tens of minutes |
| Drops and late cancels | Reliability | Few, and from many people, not the same one |
| Temperature alerts per trip | Cargo quality | Rare, and explained |

Look at every expired load (no truck in 10 minutes). Find out where it was and at what time. That is where the next driver needs to come from.

## What counts as working

At the end of the 30 days, the route works if all three hold:

1. Shippers come back: a good share of the first shippers booked again without being called. `[client to fill: target]`
2. Loads find trucks: only a few loads expired.
3. Drivers stay: most approved drivers went online in the last week.

If shippers come back but loads expire, add drivers on that route before adding shippers. If loads find trucks but shippers do not come back, call them and ask why before spending on anything else.

Only then add a second route. Options:
- Cairo to the Delta.
- Alexandria to Cairo, for return loads, which also cuts empty trips back.
- Farms and packhouses to Ain Sokhna port in the citrus season. Sokhna handles about 60% of Egypt's citrus exports (FreshPlaza, April 2026), and European buyers want temperature logs, so use trucks with sensors there.
