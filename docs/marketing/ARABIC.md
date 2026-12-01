# Arabic first

Frostride sells in Egypt. Today the site, both apps and every text message are in English only. That works for some operations managers at large companies. It does not work for most truck owners, or for many owners and staff at small food businesses.

## What must be in Arabic first, in this order

1. **The text messages.** The sign-in code and the trip texts reach every driver and shipper, even before they open an app. They are English today (`apps/server/src/auth.js`, `apps/server/src/service.js`). Drafts are below.
2. **The driver app.** Drivers are owner-operators. Most will read Arabic far more easily than English. This is roadmap item 3 (Arabic, right to left).
3. **The flyer, the WhatsApp messages and the Play listings.** Arabic versions are in this folder.
4. **The brand site's first screen and the questions.** Give the site an Arabic page at `/ar/` with its own title and description, linked both ways with `hreflang`. The Arabic search terms below can only rank from Arabic text on the page.
5. **The shipper app.** Shippers at large companies may prefer English. Offer both, Arabic first.

The brand name in Arabic letters is the client's choice: `[client to fill: فروست رايد or another spelling]`. The drafts use فروست رايد.

## What people search for

These are the words Egyptians use for this, in listings and directories: عربية تبريد، عربية تلاجة، تريلا تلاجة، نقل مبرد، شحن مبرد، نقل مجمدات. In English: refrigerated truck Cairo, reefer truck Egypt, cold chain transport Egypt. Search volumes were not measured (no keyword tool without signing up). `[client to fill: check in Google Search Console after launch]`

## Site: first screen

Written the way an Egyptian business would say it, not translated word for word.

- **Headline:** عربيات تبريد وقت ما تحتاجها.
- **Under it:** لشركات الأغذية والأدوية اللي بتنقل بضاعة مبردة أو مجمدة في مصر. اعرف السعر قبل ما تحجز، تابع العربية على الخريطة، ودرجة الحرارة مكتوبة في الإيصال.
- **Buttons:** احجز عربية · اشتغل معانا
- **Line for drivers:** عندك عربية تلاجة؟ نقلات قريبة منك، وتعرف هتاخد كام قبل ما توافق.

## Site: how it works

1. **اكتب تفاصيل الشحنة.** منين لفين، عدد البالتات ودرجة الحرارة. السعر بيظهر قبل الحجز.
2. **أقرب عربية تبريد بتقبل.** العربيات القريبة من مكان التحميل بيوصلها الطلب. أول ما سواق يقبل، بتشوف اسمه ونمرة العربية وهي جاية لك.
3. **تابع لحد الباب.** العربية على الخريطة لحد التسليم. الحرارة بتتسجل عند التحميل والتسليم، ولحظة بلحظة من العربيات اللي فيها حساس. وكله في الإيصال.

## Site: key answers

- **السعر بيتحسب إزاي؟** المسافة على الطريق × سعر الكيلو، وزيادة حسب درجة الحرارة، ومايقلش عن حد أدنى. التطبيق بيوريك السعر قبل الحجز، وده اللي بتدفعه.
- **بدفع إزاي؟** كاش للسواق عند التسليم، أو بفاتورة للشركات بعد ما نفعّلها.
- **مين السواقين؟** أصحاب وسواقين عربيات تبريد. كل واحد بيبعت رخصة القيادة ورخصة العربية، وفريق فروست رايد بيراجعها قبل أول نقلة.
- **أعرف منين إن البضاعة فضلت ساقعة؟** السواق بيسجل الحرارة عند التحميل والتسليم بصورة. والعربيات اللي فيها حساس بتبعت الحرارة طول الطريق، ولو خرجت عن الحدود بيوصلك رسالة.
- **لو مفيش عربية فاضية أو العربية اتأخرت؟** الطلب بيروح للعربيات القريبة. لو محدش قبل خلال ١٠ دقايق، الحجز بيتلغي من غير ما تدفع حاجة وبيوصلك رسالة.
- **للسواقين: الاشتراك بكام؟** مفيش اشتراك. فروست رايد بتاخد نسبة من كل نقلة، وكل طلب بيوريك هتاخد كام قبل ما توافق.
- **الفلوس بتتحاسب إمتى؟** الأسبوع من السبت للجمعة. في النقلات الكاش الفلوس معاك وبتسدد نسبة فروست رايد. في نقلات الفواتير فروست رايد بتدفع لك.

## Text messages (drafts for the server)

| Today (English) | Arabic draft |
| --- | --- |
| 123456 is your Frostride code. It expires in 5 minutes. | كود فروست رايد: 123456. صالح ٥ دقايق. |
| Frostride: [driver] ([plate]) is on the way to [pickup]. Follow the truck: [link] | فروست رايد: [السواق] ([النمرة]) في الطريق لـ[مكان التحميل]. تابع العربية: [اللينك] |
| Frostride: delivered to [drop-off] at [time]. Receipt: [link] | فروست رايد: الشحنة اتسلمت في [مكان التسليم] الساعة [الوقت]. الإيصال: [اللينك] |
| Frostride: no truck was free for your load to [drop-off]. Open the app to book again. | فروست رايد: مفيش عربية فاضية لشحنتك لـ[مكان التسليم]. افتح التطبيق واحجز تاني. |
| Frostride: the driver for [ref] had to drop the trip. We are finding you another truck now. | فروست رايد: السواق اعتذر عن النقلة [الرقم]. بندور لك على عربية تانية دلوقتي. |
| Frostride temperature alert on [ref]: [value]. Allowed [range]. | تنبيه حرارة من فروست رايد على [الرقم]: [القراءة]. المسموح [الحدود]. |
| Frostride: your trip [ref] to [drop-off] was cancelled. You will not be charged. | فروست رايد: النقلة [الرقم] لـ[مكان التسليم] اتلغت. مش هتدفع حاجة. |

Keep the code first in the sign-in text, so it shows in the phone's notification, and keep each text in one SMS part (70 Arabic characters per part).

## Words to use and to avoid

- Say **عربية تبريد** or **عربية تلاجة**, not شاحنة مبردة (that reads like a translation).
- Say **نقلة** for a trip with a driver, **شحنة** for the cargo, **بالتة** for a pallet, **نمرة** for a plate.
- Say **كاش**, not نقدًا, in the apps and messages.
- Avoid formal MSA in the apps (يرجى، الرجاء). Short, polite Egyptian: من فضلك، لو سمحت.
