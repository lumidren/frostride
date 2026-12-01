# Pricing message for shippers

Draft. This matches how the server prices a trip (`packages/data/src/pricing.js`, used by `apps/server`). The numbers below are the **starting values on a new install**. The team changes them in the admin panel (Pricing). Before you use this message, replace them with the real ones: `[client to fill: rate per km, the three extras, minimum fare]`.

## How a price is made

1. **Road distance × rate per km.** The distance is the road route the app draws, not a straight line.
2. **Plus an extra for the temperature**, as a share of that:
   - cool (12 to 18°C): +10%
   - chilled (2 to 8°C): +20%
   - frozen (−18°C): +35%
3. **Rounded to the nearest 10 EGP**, once, on the total.
4. **Never less than the minimum fare** (1,500 EGP).

The app shows the price before you book. The server books only at the price on your screen. If the price changed while you looked (say the team updated prices), it asks you to check the new price first.

The number of pallets does not change the price, so one pallet and a full truck cost the same on the same route. Say this plainly: it matters to a shipper with a small load. `[client to fill: keep this, or change pricing before launch]`

## Worked examples (starting values: 22 EGP per km)

| Trip | Distance price | Temperature extra | You pay |
| --- | --- | --- | --- |
| 100 km, cool | 2,200 | 220 | **2,420 EGP** |
| 100 km, chilled | 2,200 | 440 | **2,640 EGP** |
| 100 km, frozen | 2,200 | 770 | **2,970 EGP** |
| 220 km, chilled | 4,840 | 970 | **5,810 EGP** |
| 50 km, chilled | 1,100 | 220 | **1,500 EGP** (minimum fare) |

## Short message (for WhatsApp, the sales sheet, the site)

> One clear price before you book: road distance × [rate] EGP per km, plus [10 / 20 / 35]% for cool, chilled or frozen, and never under [1,500] EGP. You pay that price, in cash to the driver or by invoice once your company is set up.

## Arabic

> سعر واحد واضح قبل ما تحجز: المسافة على الطريق × [السعر] جنيه للكيلو، وزيادة [١٠ / ٢٠ / ٣٥]٪ حسب الحرارة (بارد، مبرد، مجمد)، ومايقلش عن [١٥٠٠] جنيه. بتدفع نفس السعر ده، كاش للسواق أو بفاتورة لما نفعّلها لشركتك.

## For drivers

A driver earns a share of each fare (85% on a new install; the rest is Frostride's commission). On the 220 km chilled trip above, that is 4,940 EGP of the 5,810. The app shows the driver's pay on every request before they accept. `[client to fill: the real share]`
