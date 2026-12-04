// Arabic (Egypt) for the shared texts: formats, trip statuses, temperatures, cargo types,
// regions and the API client's own errors. Words follow docs/marketing/ARABIC.md: short,
// polite Egyptian Arabic; عربية ثلاجة for a truck, نقلة for a trip, شحنة for the cargo,
// بالتة for a pallet, نمرة for a plate, كاش for cash.
//
// A value can be { zero, one, two, few, many, other }: t() picks the form for {n}.

export const AR = {
  // ---------------------------------------------------------------- durations and days
  '{n} min': { zero: '0 دقيقة', one: 'دقيقة', two: 'دقيقتين', few: '{n} دقايق', many: '{n} دقيقة', other: '{n} دقيقة' },
  '{h} h {m} min': '{h} س {m} د',
  '{h} h': { one: 'ساعة', two: 'ساعتين', few: '{h} ساعات', many: '{h} ساعة', other: '{h} ساعة' },
  Today: 'النهارده',
  Yesterday: 'امبارح',
  Tomorrow: 'بكرة',

  // ---------------------------------------------------------------- temperature readings
  'Out of range for less than a minute': 'برّه الحدود أقل من دقيقة',
  'Out of range for about {n} min': {
    one: 'برّه الحدود حوالي دقيقة',
    two: 'برّه الحدود حوالي دقيقتين',
    few: 'برّه الحدود حوالي {n} دقايق',
    many: 'برّه الحدود حوالي {n} دقيقة',
    other: 'برّه الحدود حوالي {n} دقيقة',
  },
  "From the truck's sensor.": 'من حساس العربية.',
  "From the truck's sensor, plus the driver's readings at loading and delivery.": 'من حساس العربية، ومعاها قراءات السواق عند التحميل والتسليم.',
  'Typed by the driver at loading and delivery. This truck has no sensor.': 'السواق كتبها عند التحميل والتسليم. العربية دي مفيهاش حساس.',

  // ---------------------------------------------------------------- trip statuses and steps
  Scheduled: 'محجوزة لميعاد',
  'Finding a truck': 'بندوّر على عربية',
  'Truck on the way': 'العربية جاية',
  'At pickup': 'في مكان التحميل',
  'On the road': 'في الطريق',
  Delivered: 'اتسلمت',
  Cancelled: 'اتلغت',
  'No truck found': 'مفيش عربية فاضية',
  Accepted: 'اتقبلت',

  // ---------------------------------------------------------------- temperatures and cargo
  Frozen: 'مجمّد',
  Chilled: 'مبرّد',
  Cool: 'بارد',
  Dairy: 'ألبان',
  'Meat and poultry': 'لحوم ودواجن',
  'Fish and seafood': 'أسماك ومأكولات بحرية',
  'Fruit and vegetables': 'خضار وفاكهة',
  'Frozen food': 'أكل مجمّد',
  Medicine: 'أدوية',
  Flowers: 'ورد',
  Other: 'أخرى',

  // ---------------------------------------------------------------- regions (quick picks)
  Cairo: 'القاهرة',
  Alexandria: 'الإسكندرية',
  Delta: 'الدلتا',
  Canal: 'القناة',
  'Upper Egypt': 'الصعيد',

  // ---------------------------------------------------------------- the API client
  'No connection. Check your internet and try again.': 'مفيش اتصال. اتأكد من النت وجرّب تاني.',
  'Something went wrong. Try again.': 'حصلت مشكلة. جرّب تاني.',
};
