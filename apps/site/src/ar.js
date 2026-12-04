// Arabic (Egypt) for the brand site's page at /ar/. The English text is the key (see
// packages/data/src/i18n.js). The first screen, the steps and most answers are the approved
// copy in docs/marketing/ARABIC.md; the rest is written in the same voice: short Egyptian
// Arabic, عربية ثلاجة for a truck, نقلة for a trip, شحنة for the cargo, بالتة for a pallet,
// نمرة for a plate, كاش for cash. The brand is فروست رايد in Arabic text; the logo stays Latin.
// Digits are Western. Temperatures sit in left-to-right isolates (L), so "−18°C" keeps its order.

import { addStrings, LRI, PDI } from '@frostride/data/i18n';

const L = (s) => `${LRI}${s}${PDI}`;

addStrings('ar', {
  // ---------------------------------------------------------------- page, share and search
  'Frostride · Refrigerated trucks on demand in Egypt': 'عربيات ثلاجة للايجار في مصر · فروست رايد',
  'Book a refrigerated truck in Egypt for chilled or frozen cargo. See the price before you book, follow the truck live, and get the temperature on the receipt.':
    'احجز عربية ثلاجة في مصر لبضاعة مبردة أو مجمدة. اعرف السعر قبل ما تحجز، تابع العربية على الخريطة، ودرجة الحرارة مكتوبة في الإيصال.',
  'Book a reefer truck for chilled or frozen cargo. See the price first, follow the truck, and get the temperature on the receipt.':
    'عربيات ثلاجة للايجار للبضاعة المبردة والمجمدة. السعر قبل الحجز، العربية على الخريطة، والحرارة في الإيصال.',
  'Frostride books refrigerated trucks on demand in Egypt.': 'فروست رايد: عربيات ثلاجة للايجار في مصر وقت ما تحتاجها.',
  Egypt: 'مصر',

  // ---------------------------------------------------------------- header
  'Frostride home': 'فروست رايد، أول الصفحة',
  Sections: 'أقسام الصفحة',
  'How it works': 'بتشتغل إزاي',
  'Shippers and drivers': 'أصحاب البضاعة والسواقين',
  Questions: 'أسئلة',
  Contact: 'كلمنا',
  'Book a truck': 'احجز عربية',
  'Drive with us': 'اشتغل معانا',

  // ---------------------------------------------------------------- first screen
  'Refrigerated trucks, on demand.': 'عربيات ثلاجة وقت ما تحتاجها.',
  'For businesses moving chilled and frozen cargo in Egypt. See the price first, follow the truck, and get the temperature on the receipt.':
    'لشركات الأغذية والأدوية اللي بتنقل بضاعة مبردة أو مجمدة في مصر. اعرف السعر قبل ما تحجز، تابع العربية على الخريطة، ودرجة الحرارة مكتوبة في الإيصال.',
  'Own a reefer truck? Get loads near you and see the pay before you accept.': 'عندك عربية ثلاجة؟ نقلات قريبة منك، وتعرف هتاخد كام قبل ما توافق.',
  'Map of a trip from Obour Market to Alexandria Port': 'خريطة نقلة من سوق العبور لميناء الإسكندرية',
  'On the road': 'في الطريق',
  'Arrives 16:40': `توصل الساعة ${L('16:40')}`,
  'Obour Market to Alexandria Port': 'من سوق العبور لميناء الإسكندرية',
  'Cargo, allowed 2 to 8°C': `الشحنة، المسموح ${L('2°C')} إلى ${L('8°C')}`,
  '4.6°C': L('4.6°C'),

  // ---------------------------------------------------------------- how it works
  'Post your load': 'اكتب تفاصيل الشحنة',
  'Pickup, drop-off, pallets and temperature. You see the price in EGP before you book.': 'منين لفين، عدد البالتات ودرجة الحرارة. السعر بالجنيه بيظهر قبل الحجز.',
  'A nearby truck accepts': 'أقرب عربية تبريد بتقبل',
  'Checked reefer trucks near your pickup get the load on their phone. When one accepts, you see the driver, the plate and the truck on its way.':
    'العربيات القريبة من مكان التحميل بيوصلها الطلب. أول ما سواق يقبل، بتشوف اسمه ونمرة العربية وهي جاية لك.',
  'Follow it to the door': 'تابع لحد الباب',
  'Watch the truck on the map until delivery. The cargo temperature is recorded at loading and delivery, and live from trucks with a sensor. It is all on your receipt.':
    'العربية على الخريطة لحد التسليم. الحرارة بتتسجل عند التحميل والتسليم، ولحظة بلحظة من العربيات اللي فيها حساس. وكله في الإيصال.',

  // ---------------------------------------------------------------- for shippers and drivers
  'For shippers and for drivers': 'لأصحاب البضاعة وللسواقين',
  'For shippers': 'لأصحاب البضاعة',
  'For drivers': 'للسواقين',
  'Frozen (−18°C), chilled (2 to 8°C) or cool (12 to 18°C), from one pallet to 24.': `مجمّد (${L('−18°C')})، مبرّد (${L('2°C')} إلى ${L('8°C')}) أو بارد (${L('12°C')} إلى ${L('18°C')})، من بالتة واحدة لحد 24 بالتة.`,
  'The price in EGP before you book. You pay that price.': 'السعر بالجنيه قبل ما تحجز، وده اللي بتدفعه.',
  'A temperature record and a receipt with photos for every delivery.': 'سجل للحرارة وإيصال بالصور لكل نقلة.',
  'Pay the driver in cash, or by invoice once your company is set up.': 'ادفع للسواق كاش، أو بفاتورة بعد ما نفعّل حساب شركتك.',
  'Loads near you, with your pay shown before you accept.': 'نقلات قريبة منك، وهتاخد كام مكتوب قبل ما توافق.',
  'Go online when it suits you. Each load gives you 20 seconds to accept or pass.': 'ابدأ الشغل وقت ما يناسبك. كل طلب قدامك 20 ثانية تقبله أو تعدّيه.',
  'The Android app rings for a new load, even with the screen off.': 'تطبيق أندرويد بيرن لما ييجي طلب جديد، حتى لو الشاشة مقفولة.',
  'Your week runs Saturday to Friday. On cash trips you keep the cash and settle Frostride’s share.':
    'الأسبوع من السبت للجمعة. في النقلات الكاش الفلوس معاك وبتسدد نسبة فروست رايد.',

  // ---------------------------------------------------------------- cities
  Cities: 'المدن',
  'Book between any two places in Egypt you can reach by road. Common pickups and drop-offs:': 'احجز بين أي مكانين في مصر توصلهم العربية بالطريق. أشهر أماكن التحميل والتسليم:',
  Cairo: 'القاهرة',
  'Obour, Nasr City, 6th of October, 10th of Ramadan': 'العبور، مدينة نصر، 6 أكتوبر، العاشر من رمضان',
  Alexandria: 'الإسكندرية',
  'Alexandria Port, Borg El Arab': 'ميناء الإسكندرية، برج العرب',
  Delta: 'الدلتا',
  'Tanta, Mansoura, Zagazig, Damietta, Sadat City': 'طنطا، المنصورة، الزقازيق، دمياط، مدينة السادات',
  Canal: 'القناة',
  'Ismailia, Port Said, Suez, Ain Sokhna': 'الإسماعيلية، بورسعيد، السويس، العين السخنة',
  'Upper Egypt': 'الصعيد',
  'Beni Suef, Minya, Assiut, Sohag, Luxor, Aswan': 'بني سويف، المنيا، أسيوط، سوهاج، الأقصر، أسوان',

  // ---------------------------------------------------------------- questions (content.js)
  'How is the price worked out?': 'السعر بيتحسب إزاي؟',
  'Road distance times a rate per km, plus an extra for the temperature (frozen costs more than cool), and never less than a minimum fare. The app shows the exact price before you book, and that is the price you pay.':
    'المسافة على الطريق × سعر الكيلو، وزيادة حسب درجة الحرارة (المجمّد أغلى من البارد)، ومايقلش عن حد أدنى. التطبيق بيوريك السعر قبل الحجز، وده اللي بتدفعه.',
  'How do I pay?': 'بدفع إزاي؟',
  'In cash to the driver at delivery. Companies can pay by invoice instead, once Frostride sets it up for them.': 'كاش للسواق عند التسليم، أو بفاتورة للشركات بعد ما فروست رايد تفعّلها لهم.',
  'Who are the drivers?': 'مين السواقين؟',
  'Owners and drivers of reefer trucks. Each one sends their driving licence and truck licence, and the Frostride team checks them before the first load. When a driver accepts, you see their name, their plate and the truck on the map.':
    'أصحاب وسواقين عربيات تبريد. كل واحد بيبعت رخصة القيادة ورخصة العربية، وفريق فروست رايد بيراجعها قبل أول نقلة. أول ما سواق يقبل، بتشوف اسمه ونمرة العربية والعربية على الخريطة.',
  'How do I know the cargo stayed cold?': 'أعرف منين إن البضاعة فضلت ساقعة؟',
  'The driver records the temperature at loading and at delivery, with a photo each time. Trucks with a sensor also send readings on the way, and you get a text if the cargo leaves its range. Your receipt shows every reading and where it came from.':
    'السواق بيسجل الحرارة عند التحميل والتسليم بصورة. والعربيات اللي فيها حساس بتبعت الحرارة طول الطريق، ولو خرجت عن الحدود بيوصلك رسالة. والإيصال فيه كل قراءة وجت منين.',
  'What if no truck is free, or the truck is late?': 'لو مفيش عربية فاضية أو العربية اتأخرت؟',
  'Your load goes to free trucks near the pickup. If none takes it within 10 minutes, the booking ends, you pay nothing and you get a text. You can see the truck on the map at any time, and if a driver has to drop the trip before loading, it goes back to other trucks and we text you.':
    'الطلب بيروح للعربيات الفاضية القريبة من مكان التحميل. لو محدش قبل خلال 10 دقايق، الحجز بيتلغي من غير ما تدفع حاجة وبيوصلك رسالة. وتقدر تشوف العربية على الخريطة في أي وقت، ولو السواق اعتذر عن النقلة قبل التحميل، الطلب بيرجع للعربيات التانية وبنبعت لك رسالة.',
  'Can I book ahead?': 'ينفع أحجز لميعاد بعدين؟',
  'Yes. Pick a time from 30 minutes to 30 days ahead. Trucks near the pickup see the load 90 minutes before it.':
    'أيوه. اختار ميعاد من بعد 30 دقيقة لحد 30 يوم. العربيات القريبة من مكان التحميل بتشوف الطلب قبل ميعاده بـ 90 دقيقة.',
  'Where do you work?': 'بتشتغلوا فين؟',
  'Anywhere in Egypt by road. Your load goes to trucks near the pickup.': 'في أي حتة في مصر توصلها العربية بالطريق. الطلب بيروح للعربيات القريبة من مكان التحميل.',
  'I own a reefer truck. What does it cost to join?': 'عندي عربية ثلاجة. الاشتراك بكام؟',
  'Nothing. Frostride keeps a share of each fare, and every load shows your pay before you accept it.': 'مفيش اشتراك. فروست رايد بتاخد نسبة من كل نقلة، وكل طلب بيوريك هتاخد كام قبل ما توافق.',
  'How do drivers get paid?': 'السواقين بياخدوا فلوسهم إزاي؟',
  "Your week runs Saturday to Friday. On cash trips you keep the cash and settle Frostride's share. On invoice trips Frostride pays you. The app shows what you earned and what is owed each week.":
    'الأسبوع من السبت للجمعة. في النقلات الكاش الفلوس معاك وبتسدد نسبة فروست رايد. في نقلات الفواتير فروست رايد بتدفع لك. والتطبيق بيوريك كسبت كام وعليك كام كل أسبوع.',
  'What does a driver need?': 'السواق محتاج إيه؟',
  'A reefer truck, your driving licence and truck licence, and an Android phone (Android 10 or newer) for the driver app.':
    'عربية ثلاجة بأي مقاس، ربع نقل أو نص نقل أو جامبو، ورخصة القيادة ورخصة العربية، وموبايل أندرويد (أندرويد 10 أو أحدث) عشان تطبيق السواق.',

  // ---------------------------------------------------------------- contact and footer
  'Questions about a load, a truck or a partnership.': 'عندك سؤال عن شحنة أو عربية أو شراكة؟',
  'Book or sign up as a driver in the apps.': 'احجز أو سجّل كسواق من التطبيقات.',
  'Get the app': 'نزّل التطبيق',
  "Shippers: open the app in your phone's browser and add it to your home screen.": 'لأصحاب البضاعة: افتح التطبيق من متصفح الموبايل وضيفه على الشاشة الرئيسية.',
  'Drivers: use the Android app, so new loads ring even when the screen is off and the shipper can follow your truck.':
    'للسواقين: استخدم تطبيق أندرويد، عشان الطلبات الجديدة ترن حتى لو الشاشة مقفولة، وصاحب البضاعة يقدر يتابع عربيتك.',
  'Shipper app': 'تطبيق أصحاب البضاعة',
  'Driver app': 'تطبيق السواق',
  'Driver app for Android': 'تطبيق السواق لأندرويد',
  '© {year} {name}. Refrigerated trucks on demand in Egypt.': '© {year} {name}. عربيات ثلاجة للايجار في مصر، وقت ما تحتاجها.',
  'Commercial register {number}': 'سجل تجاري {number}',
});
