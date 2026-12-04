// Arabic (Egypt) for what the server says to people: error answers to the apps (sent in the
// language of the request) and text messages (sent in the language of the person's app,
// users.lang). Words as in docs/marketing/ARABIC.md. Keep each text message short: an Arabic
// SMS part holds 70 characters.
//
// apps/server/test/i18n.test.js fails when a message in the server's code has no line here.

import { addStrings } from '@frostride/data/i18n';

addStrings('ar', {
  // ---------------------------------------------------------------- text messages
  '{code} is your Frostride code. It expires in 5 minutes.': '{code} هو كود فروست رايد. صالح 5 دقايق.',
  'Frostride: your trip {ref} to {place} was cancelled. You will not be charged.': 'فروست رايد: النقلة {ref} لـ{place} اتلغت. مش هتدفع حاجة.',
  'Frostride: no truck was free for your load to {place}. Open the app to book again.': 'فروست رايد: مفيش عربية فاضية لشحنتك لـ{place}. افتح التطبيق واحجز تاني.',
  'Frostride: {driver} ({plate}) is on the way to {place}. Follow the truck: {link}': 'فروست رايد: {driver} ({plate}) في الطريق لـ{place}. تابع العربية: {link}',
  'Frostride: delivered to {place} at {time}. Receipt: {link}': 'فروست رايد: الشحنة اتسلمت في {place} الساعة {time}. الإيصال: {link}',
  'Frostride: the driver for {ref} had to drop the trip. We are finding you another truck now.': 'فروست رايد: السواق اعتذر عن النقلة {ref}. بندوّر لك على عربية تانية دلوقتي.',
  'Frostride temperature alert on {ref}: {value}. Allowed {range}.': 'تنبيه حرارة من فروست رايد على {ref}: {value}. المسموح {range}.',
  'Frostride: your documents are approved. Open the driver app and go online to get loads.': 'فروست رايد: ورقك اتقبل. افتح تطبيق السواق وابدأ الشغل عشان توصلك نقلات.',
  'Frostride: your documents were not approved. {note} Call us to fix it.': 'فروست رايد: ورقك ماتقبلش. {note} كلمنا نظبطه.',
  'Frostride: your documents were not approved. Call us to fix it.': 'فروست رايد: ورقك ماتقبلش. كلمنا نظبطه.',

  // ---------------------------------------------------------------- sign-in
  'Please sign in again.': 'من فضلك سجّل دخول تاني.',
  'Too many sign-ins right now. Try again in a minute.': 'في ناس كتير بتسجل دخول دلوقتي. جرّب كمان دقيقة.',
  'Enter an Egyptian mobile number, like 010 1234 5678.': 'اكتب رقم موبايل مصري، زي 010 1234 5678.',
  'Too many codes for this number today. Try again tomorrow or call Frostride.': 'اتبعت أكواد كتير للرقم ده النهارده. جرّب بكرة أو كلم فروست رايد.',
  'We just sent a code. Wait a moment before asking for another.': 'لسه باعتين كود. استنى شوية قبل ما تطلب واحد تاني.',
  'We could not send the text. Check the number and try again.': 'ماقدرناش نبعت الرسالة. اتأكد من الرقم وجرّب تاني.',
  'Enter the 6-digit code.': 'اكتب الكود اللي من 6 أرقام.',
  'That code has expired. Ask for a new one.': 'الكود ده خلص وقته. اطلب كود جديد.',
  'Too many wrong codes for this number today. Try again tomorrow or call Frostride.': 'اتكتبت أكواد غلط كتير للرقم ده النهارده. جرّب بكرة أو كلم فروست رايد.',
  'Too many wrong codes. Ask for a new one.': 'أكواد غلط كتير. اطلب كود جديد.',
  'That code is not right. Check the text and try again.': 'الكود ده مش صح. بص على الرسالة وجرّب تاني.',
  'This account is closed. Call Frostride support.': 'الحساب ده مقفول. كلم خدمة عملاء فروست رايد.',
  'Your sign-up took too long. Start again with your number.': 'التسجيل خد وقت طويل. ابدأ تاني برقمك.',
  'This number already has an account. Sign in again with your number.': 'الرقم ده عليه حساب بالفعل. سجّل دخول تاني برقمك.',

  // ---------------------------------------------------------------- team sign-in (the admin panel is in English; kept for completeness)
  'Two-step sign-in is not set up for this account. Ask whoever runs the server to set it up (npm run admin:create).':
    'الدخول بخطوتين مش متفعّل للحساب ده. اطلب من المسؤول عن السيرفر يفعّله (npm run admin:create).',
  'Enter the 6-digit code from your authenticator app.': 'اكتب الكود اللي من 6 أرقام من تطبيق التحقق.',
  'That code is not right. Use the newest code in your authenticator app.': 'الكود ده مش صح. استخدم أحدث كود في تطبيق التحقق.',
  'That email and password do not match.': 'الإيميل وكلمة السر مش متطابقين.',
  'Unknown decision.': 'قرار مش معروف.',
  'This driver has changed. Look again.': 'بيانات السواق ده اتغيرت. بص تاني.',
  'This driver is on a trip. Suspend them after it ends.': 'السواق ده في نقلة دلوقتي. أوقفه بعد ما تخلص.',
  'Unknown week.': 'أسبوع مش معروف.',
  'This week is not over yet.': 'الأسبوع ده لسه ماخلصش.',
  'This week is already settled.': 'الأسبوع ده اتحاسب خلاص.',
  'Send the amount that was shown.': 'ابعت المبلغ اللي كان ظاهر.',
  'The unpaid amount is now {amount}. Check it and confirm again.': 'المبلغ اللي لسه ماتدفعش بقى {amount}. راجعه وأكّد تاني.',
  'Check the highlighted fields.': 'راجع الخانات المعلّمة.',
  'Missing sensor key.': 'مفتاح الحساس ناقص.',
  'Unknown sensor key.': 'مفتاح الحساس مش معروف.',

  // ---------------------------------------------------------------- general
  'Something went wrong on our side. Try again. If it keeps happening, call Frostride and give Ref {ref}.':
    'حصلت مشكلة عندنا. جرّب تاني. لو فضلت تحصل، كلم فروست رايد وقول الرقم المرجعي {ref}.',
  'Not found.': 'مش موجود.',
  'Method not allowed.': 'الطلب ده مش مسموح.',
  'Request refused.': 'الطلب اترفض.',
  'You cannot do that.': 'مش مسموح لك تعمل ده.',
  'Too many tries. Wait a little and try again.': 'محاولات كتير. استنى شوية وجرّب تاني.',
  'The address could not be read.': 'العنوان ماتقريش.',
  'Send JSON.': 'ابعت JSON.',
  'The request could not be read.': 'الطلب ماتقريش.',
  'That upload is too large.': 'الملف كبير أوي.',
  'This link has expired.': 'اللينك ده خلص وقته.',
  'File not found.': 'الملف مش موجود.',
  'This tracking link has expired.': 'لينك التتبع ده خلص وقته.',

  // ---------------------------------------------------------------- photos
  'Your last photo is still being sent. Wait for it to finish.': 'آخر صورة لسه بتتبعت. استنى لحد ما تخلص.',
  'Many photos are being sent right now. Try again in a moment.': 'في صور كتير بتتبعت دلوقتي. جرّب كمان شوية.',
  'Add a photo (JPEG).': 'ضيف صورة (JPEG).',
  'That photo is empty.': 'الصورة دي فاضية.',
  'That photo is too large.': 'الصورة دي كبيرة أوي.',
  'That file is not a photo.': 'الملف ده مش صورة.',

  // ---------------------------------------------------------------- maps
  'Still looking up the last place. Try again in a moment.': 'لسه بندوّر على آخر مكان. جرّب كمان شوية.',
  'Maps are busy. Try again in a few seconds.': 'الخرايط عليها ضغط. جرّب كمان ثواني.',
  'Maps are not answering right now. Try again in a minute.': 'الخرايط مش بترد دلوقتي. جرّب كمان دقيقة.',
  'Shorten the search.': 'قصّر كلام البحث.',
  'No address here. Move the pin onto a road or building.': 'مفيش عنوان هنا. حرّك الدبوس على شارع أو مبنى.',
  'There is no road route between these two places.': 'مفيش طريق بالعربية بين المكانين دول.',
  'That location is not valid.': 'المكان ده مش صحيح.',
  'Pinned spot': 'مكان على الخريطة',
  'Frostride works inside Egypt only.': 'فروست رايد شغالة جوه مصر بس.',

  // ---------------------------------------------------------------- booking (shipper)
  'Too many bookings in an hour. Call Frostride if you need more trucks.': 'حجوزات كتير في ساعة. كلم فروست رايد لو محتاج عربيات أكتر.',
  'Enter your company name.': 'اكتب اسم شركتك.',
  'Pickup and drop-off are the same place.': 'مكان التحميل ومكان التسليم نفس المكان.',
  'Booking id not valid. Reload the app.': 'رقم الحجز مش صحيح. حمّل التطبيق تاني.',
  'The price is now {price}. Check it and book again.': 'السعر بقى {price}. راجعه واحجز تاني.',
  'Choose 1 to {max} pallets.': 'اختار من 1 لـ{max} بالتة.',
  'Choose the cargo type.': 'اختار نوع الشحنة.',
  'Choose a temperature.': 'اختار درجة الحرارة.',
  'Paying by invoice is not set up for your company yet. Call Frostride to set it up.': 'الدفع بفاتورة لسه مش متفعّل لشركتك. كلم فروست رايد يفعّلوه.',
  'You have {n} trips open. Call Frostride if you need more trucks at once.': 'عندك {n} نقلات مفتوحة. كلم فروست رايد لو محتاج عربيات أكتر في نفس الوقت.',
  'Pick a time at least 30 minutes from now.': 'اختار ميعاد بعد 30 دقيقة على الأقل من دلوقتي.',
  'You can book up to 30 days ahead.': 'تقدر تحجز لحد 30 يوم قدام.',
  'The cargo is already on board, so this trip can no longer be cancelled. Call Frostride.': 'الشحنة اتحمّلت خلاص، فالنقلة دي مينفعش تتلغي. كلم فروست رايد.',
  'This trip is already closed.': 'النقلة دي اتقفلت خلاص.',
  'You have cancelled 3 trips today after a driver took them. Call Frostride to cancel this one.': 'لغيت 3 نقلات النهارده بعد ما سواق قبلها. كلم فروست رايد عشان تلغي دي.',
  'This trip just changed. Look again.': 'النقلة دي لسه متغيرة. بص تاني.',

  // ---------------------------------------------------------------- driving (driver)
  'Enter your full name.': 'اكتب اسمك بالكامل.',
  'Enter the plate like CAI 1234.': 'اكتب النمرة كده: CAI 1234.',
  'Enter between 1 and {max} pallets.': 'اكتب رقم من 1 لـ{max} بالتة.',
  'Add a photo of both documents.': 'ضيف صورة للرخصتين.',
  'Your documents are still being checked.': 'ورقك لسه بيتراجع.',
  'Your account cannot take loads right now. Call Frostride.': 'حسابك مش هيقدر ياخد نقلات دلوقتي. كلم فروست رايد.',
  'You dropped 3 trips today. Call Frostride before taking more loads.': 'سبت 3 نقلات النهارده. كلم فروست رايد قبل ما تاخد نقلات تانية.',
  'Your location jumped too far to be right. Check that GPS is on and try again.': 'مكانك اتنقل مسافة كبيرة أوي مش منطقية. اتأكد إن الـGPS شغال وجرّب تاني.',
  'This load timed out.': 'وقت الطلب ده خلص.',
  'Finish your current trip first.': 'خلّص النقلة اللي معاك الأول.',
  'This load is larger than your truck.': 'الشحنة دي أكبر من عربيتك.',
  'The shipper cancelled this load.': 'صاحب الشحنة لغاها.',
  'Another truck took this load.': 'عربية تانية أخدت الشحنة دي.',
  'This trip has moved on. Pull down to refresh.': 'النقلة دي اتحركت لمرحلة تانية. اسحب لتحت عشان تحدّث.',
  'Your location is not coming through. Turn on location for the driver app, keep it open, and tap again.':
    'مكانك مش واصل لنا. شغّل اللوكيشن لتطبيق السواق، وسيبه مفتوح، ودوس تاني.',
  'You are {km} km from the pickup. Tap again when you get there.': 'إنت على بعد {km} كم من مكان التحميل. دوس تاني لما توصل.',
  'You are {km} km from the drop-off. Tap again when you get there.': 'إنت على بعد {km} كم من مكان التسليم. دوس تاني لما توصل.',
  'Enter the temperature shown on the cooling unit, in °C.': 'اكتب الحرارة اللي ظاهرة على جهاز التبريد، بالدرجة المئوية.',
  'Collect {amount} in cash before you finish.': 'استلم {amount} كاش قبل ما تخلّص.',
  'The cargo is on board. Call Frostride if you cannot finish.': 'الشحنة متحمّلة. كلم فروست رايد لو مش هتقدر تكمّل.',
});
