// Arabic for the driver app (see packages/data/src/ar.js for the words used).
//
// Drivers read these at a glance, often in the truck: short, polite Egyptian Arabic.
// عربية for the truck, نقلة for a trip, شحنة for the load, بالتة for a pallet, نمرة for a plate,
// كاش for cash, مكان التحميل / مكان التسليم for pickup / drop-off, متاح / مش متاح for online /
// offline, and فروست رايد for the brand inside a sentence (the logo stays "Frostride").

import { addStrings } from '@frostride/data/i18n';

addStrings('ar', {
  // ---------------------------------------------------------------- tabs and app shell
  // The app's name after the logo ("Frostride Driver"): the app for drivers.
  Driver: 'للسواقين',
  Drive: 'الشغل',
  Earnings: 'الأرباح',
  Account: 'حسابي',
  Loading: 'بيحمّل',

  // ---------------------------------------------------------------- GPS
  'Location is blocked. Allow it for Frostride Driver in the phone settings so shippers can follow you.':
    'الموقع ممنوع. اسمح بيه لـ Frostride Driver من إعدادات الموبايل عشان أصحاب الشحنات يتابعوك.',
  "Location is off. Turn it on in the phone's quick settings.": 'الموقع مقفول. افتحه من الإعدادات السريعة في الموبايل.',
  'Turn off the app that changes your location. Frostride needs the real GPS.': 'اقفل التطبيق اللي بيغيّر موقعك. فروست رايد محتاجة الـ GPS الحقيقي.',
  'Waiting for a GPS signal…': 'مستني إشارة الـ GPS…',
  'This phone cannot share its location.': 'الموبايل ده مش بيقدر يبعت موقعه.',
  'Location is blocked. Allow it for this site in your browser settings so shippers can follow you.':
    'الموقع ممنوع. اسمح للصفحة دي بالموقع من إعدادات المتصفح عشان أصحاب الشحنات يتابعوك.',

  // ---------------------------------------------------------------- sign up
  'You and your truck': 'إنت وعربيتك',
  'We check your documents before your first load.': 'بنراجع ورقك قبل أول نقلة.',
  'Full name': 'الاسم بالكامل',
  'First and last name': 'الاسم الأول واسم العيلة',
  'Truck plate': 'نمرة العربية',
  'Latin letters and numbers': 'حروف إنجليزي وأرقام',
  'Pallets it holds': 'بتشيل كام بالتة',
  'Up to {max}': 'لحد {max}',
  'Driving license': 'رخصة القيادة',
  'Photo of your driving license': 'صورة رخصة القيادة',
  'Truck license': 'رخصة العربية',
  'Photo of the truck license': 'صورة رخصة العربية',
  'Sending…': 'بنبعت…',
  'Send for review': 'ابعت للمراجعة',

  // ---------------------------------------------------------------- review notices
  'We are checking your documents': 'بنراجع ورقك',
  'You can go online as soon as they are approved. We text you when that happens.': 'أول ما نوافق على الورق تقدر تبدأ الشغل. هنبعت لك رسالة ساعتها.',
  'Your documents were not approved': 'ورقك ماتقبلش',
  '{note} Call Frostride to fix it.': '{note} كلّم فروست رايد عشان تظبطه.',
  'Call Frostride to find out what is missing.': 'كلّم فروست رايد تعرف إيه الناقص.',
  'Your account is on hold': 'حسابك متوقف مؤقتًا',
  'Call Frostride before you take more loads.': 'كلّم فروست رايد قبل ما تاخد نقلات تانية.',

  // ---------------------------------------------------------------- online switch
  Online: 'متاح',
  'You are online': 'إنت متاح',
  'You are offline': 'إنت مش متاح',
  'Looking for loads near you': 'بندوّر لك على نقلات قريبة',
  'Go online to get loads': 'ابدأ الشغل عشان توصلك نقلات',

  // ---------------------------------------------------------------- map and sheet
  You: 'إنت',
  Driving: 'الشغل',

  // ---------------------------------------------------------------- a new request
  'New load': 'طلب نقلة جديد',
  '{n} s': '{n} ث',
  '{n} seconds to answer': {
    zero: 'الوقت خلص',
    one: 'قدامك ثانية واحدة ترد',
    two: 'قدامك ثانيتين ترد',
    few: 'قدامك {n} ثواني ترد',
    many: 'قدامك {n} ثانية ترد',
    other: 'قدامك {n} ثانية ترد',
  },
  '{km} km trip': 'نقلة {km} كم',
  'About {km} km from you': 'على بعد حوالي {km} كم منك',
  Pickup: 'مكان التحميل',
  'Drop-off': 'مكان التسليم',
  '{n} pallets': { zero: '0 بالتة', one: 'بالتة واحدة', two: 'بالتتين', few: '{n} بالتات', many: '{n} بالتة', other: '{n} بالتة' },
  'Collect {amount} in cash at delivery': 'استلم {amount} كاش من العميل عند التسليم',
  Decline: 'ارفض',
  'Accepting…': 'بنقبل…',
  Accept: 'اقبل',

  // ---------------------------------------------------------------- the trip in progress
  'Arrived at pickup': 'وصلت مكان التحميل',
  Loaded: 'حمّلت',
  'Loaded cargo': 'الشحنة في العربية',
  'Confirm loaded': 'أكّد التحميل',
  // The driver's button and the summary after it: "I delivered" (the shared status is اتسلمت).
  Delivered: 'سلّمت',
  Delivery: 'التسليم',
  'Confirm delivered': 'أكّد التسليم',
  'Temperature on the cooling unit': 'الحرارة على شاشة التبريد',
  'Temperature in degrees Celsius': 'الحرارة بالدرجة المئوية',
  'Below zero. Tap for above zero': 'تحت الصفر. دوس عشان تخليها فوق الصفر',
  'Above zero. Tap for below zero': 'فوق الصفر. دوس عشان تخليها تحت الصفر',
  'Photograph the pallets at the drop-off or the signed delivery note.': 'صوّر البالتات في مكان التسليم، أو إذن الاستلام وهو ممضي.',
  'Photograph the pallets inside the truck before you close the doors.': 'صوّر البالتات جوه العربية قبل ما تقفل الأبواب.',
  'Open camera': 'افتح الكاميرا',
  'I collected {amount} in cash': 'استلمت {amount} كاش',
  'Saving…': 'بنحفظ…',
  '{km} km away · about {time}': 'على بعد {km} كم · حوالي {time}',
  '{km} km to go · about {time}': 'فاضل {km} كم · حوالي {time}',
  'Load the cargo, then take a photo': 'حمّل الشحنة وبعدين صوّر',
  Navigate: 'افتح الخريطة',
  'Call {name}': 'كلّم {name}',
  'Note:': 'ملاحظة:',
  'Collect {amount} in cash at delivery.': 'استلم {amount} كاش من العميل عند التسليم.',
  '{ref} · You earn {pay}': '{ref} · هتاخد {pay}',
  "Can't do this trip": 'اعتذر عن النقلة',
  '{pay} added to this week. {from} to {to}.': 'اتضاف {pay} لحسابك الأسبوع ده. من {from} إلى {to}.',
  'Back to driving': 'ارجع للشغل',
  'Drop this trip?': 'تعتذر عن النقلة دي؟',
  'Drop trip': 'اعتذر عنها',
  'Keep it': 'لا، هكمّلها',
  'The load goes back to other drivers and the shipper is told. Dropping trips often can put your account on hold.':
    'الشحنة هترجع لسواقين تانيين وصاحبها هيعرف. لو اعتذرت كتير، حسابك ممكن يتوقف.',

  // ---------------------------------------------------------------- earnings
  'This week, since {day}': 'الأسبوع ده، من {day}',
  '{n} trips · paid out after the week ends on Friday': {
    zero: 'مفيش نقلات · الحساب بعد ما الأسبوع يخلص يوم الجمعة',
    one: 'نقلة واحدة · الحساب بعد ما الأسبوع يخلص يوم الجمعة',
    two: 'نقلتين · الحساب بعد ما الأسبوع يخلص يوم الجمعة',
    few: '{n} نقلات · الحساب بعد ما الأسبوع يخلص يوم الجمعة',
    many: '{n} نقلة · الحساب بعد ما الأسبوع يخلص يوم الجمعة',
    other: '{n} نقلة · الحساب بعد ما الأسبوع يخلص يوم الجمعة',
  },
  'Cash you collected': 'الكاش اللي استلمته',
  'Frostride pays you': 'فروست رايد هتدفع لك',
  'You owe Frostride': 'عليك تدفع لفروست رايد',
  'Paid {date}': 'اتحاسبنا {date}',
  'Trips this week': 'نقلات الأسبوع ده',
  'No trips yet this week': 'مفيش نقلات لسه الأسبوع ده',
  'Go online on the Drive tab to get loads.': 'ادخل على «الشغل» وابدأ الشغل عشان توصلك نقلات.',
  '{from} to {to}': 'من {from} إلى {to}',
  '{km} km': '{km} كم',
  cash: 'كاش',

  // ---------------------------------------------------------------- account
  Name: 'الاسم',
  Phone: 'الموبايل',
  Documents: 'الورق',
  'Under review': 'بنراجعه',
  Approved: 'مقبول',
  'Not approved': 'مرفوض',
  'Your account is on hold. Call Frostride.': 'حسابك متوقف مؤقتًا. كلّم فروست رايد.',
  Language: 'اللغة',
  'Call Frostride: {phone}': 'كلّم فروست رايد: {phone}',
  'Sign out': 'تسجيل الخروج',
});

// English forms that depend on the number.
addStrings('en', {
  '{n} pallets': { one: '{n} pallet', other: '{n} pallets' },
  '{n} seconds to answer': { one: '{n} second to answer', other: '{n} seconds to answer' },
  '{n} trips · paid out after the week ends on Friday': {
    one: '{n} trip · paid out after the week ends on Friday',
    other: '{n} trips · paid out after the week ends on Friday',
  },
});
