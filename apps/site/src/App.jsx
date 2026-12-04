import { Box, Button, Link } from '@mui/material';
import { Logo, colors } from '@frostride/ui';
import { getLang, ltr, t } from '@frostride/data/i18n';
import { ANDROID, COMPANY, CONTACT, DRIVER_URL, PRELAUNCH, SHIPPER_URL } from './config.js';
import { QUESTIONS } from './content.js';
import { MAP } from './heroMap.js';
import './fonts/site-fonts.css';
import './ar.js';

// The brand site. Every text is written in English and looked up with t() on the Arabic page
// (ar.js). The look is deliberately plain: type, thin rules and space, one blue, no chips,
// badges, glass or icon tiles. Readex Pro sets the Latin text; Arabic comes from IBM Plex
// Sans Arabic (the font stack in main.jsx and entry-server.jsx).

export const SITE_FONT = '"Readex Pro", "IBM Plex Sans Arabic", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
// "العربية" on the English page in the phone's own Arabic font, so the English page never
// downloads the Arabic web font for one word.
const SYSTEM_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Arabic", Tahoma, Arial, sans-serif';

const INK = colors.text;
const MUTED = colors.muted;
const LINE = colors.line;
const BLUE = colors.primary;

// Marks a text in a list below for translation; t() looks it up where it is shown. The test
// (packages/data/test/i18n.test.js) reads msg('…') as it reads t('…').
const msg = (text) => text;

const isAr = () => getLang() === 'ar';
// Arabic letters join up: no negative letter spacing, and more room between lines.
const sp = (en) => (isAr() ? 0 : en);
const lh = (en, ar) => (isAr() ? ar : en);
// A value from the build settings (company name, address) may be Latin or Arabic: on the
// Arabic page it goes in a first-strong isolate, so it keeps its own direction either way.
const isolate = (s) => (isAr() && s ? `⁨${s}⁩` : s);

const NAV = [
  [msg('How it works'), '#how'],
  [msg('Shippers'), '#shippers'],
  [msg('Drivers'), '#drivers'],
  [msg('Temperature'), '#temperature'],
  [msg('Launch'), '#launch'],
  [msg('Questions'), '#questions'],
];

const STEPS = [
  [msg('Post your load'), msg('Pickup, drop-off, pallets and temperature. You see the price in EGP before you book.')],
  [msg('A nearby truck accepts'), msg('Checked reefer trucks near your pickup get the load on their phone. When one accepts, you see the driver, the plate and the truck on its way.')],
  [msg('Follow it to the door'), msg('Watch the truck on the map until delivery. The cargo temperature is recorded at loading and delivery, and live from trucks with a sensor. It is all on your receipt.')],
];

const SHIPPERS = [
  [msg('Temperatures'), msg('Frozen (−18°C), chilled (2 to 8°C) or cool (12 to 18°C), from one pallet to 24.')],
  [msg('Price'), msg('The price in EGP before you book. You pay that price.')],
  [msg('Booking'), msg('Now, or at a set time from 30 minutes to 30 days ahead. If no truck takes the load within 10 minutes, the booking ends and you pay nothing.')],
  [msg('Tracking'), msg('The truck on the map from the moment a driver accepts until delivery, with a link you can send to the person receiving the cargo.')],
  [msg('Receipt'), msg('Photos at loading and at delivery, every temperature reading and where it came from, the route and the times.')],
  [msg('Payment'), msg('Pay the driver in cash, or by invoice once your company is set up.')],
  [msg('Language'), msg('The app is in Arabic and English, on any phone, in the browser.')],
];
const SHIPPERS_SOON = [msg('Payment by InstaPay and mobile wallets'), msg('Official e-invoices through the Egyptian Tax Authority'), msg('Trip updates on WhatsApp'), msg('An iPhone app. Until then the web app works on iPhone.')];

const DRIVERS = [
  [msg('Joining'), msg('No fee. Send your driving licence and truck licence; the Frostride team checks them before your first load.')],
  [msg('Trucks'), msg('Any reefer truck, from a quarter truck to a jumbo, carrying 1 to 24 pallets.')],
  [msg('Loads'), msg('Loads near you, with your pay shown before you accept. Each load gives you 20 seconds to accept or pass.')],
  [msg('The app'), msg('The Android app rings for a new load, even with the screen off or the phone locked, and guides each step of the trip.')],
  [msg('Your week'), msg('Your week runs Saturday to Friday. On cash trips you keep the cash and settle Frostride’s share.')],
];
const DRIVERS_SOON = [msg('Settling Frostride’s share inside the app'), msg('Weekly payouts to your bank account or wallet')];

const TEMPERATURE = [
  [msg('On every trip'), msg('The driver types the reading on the cooling unit at loading and at delivery, each with a photo of the cargo.')],
  [msg('Trucks with a sensor'), msg('The sensor sends a reading every few minutes on the way, and the shipper sees it live.')],
  [msg('Out of range'), msg('If the cargo leaves its range, the shipper gets a text with the reading and the allowed range.')],
  [msg('On the receipt'), msg('Every reading, how long the cargo was out of range, and whether each reading came from a sensor or the driver.')],
];
const TEMPERATURE_SOON = [msg('Temperature sensors fitted in the first partner trucks, for a live record on every trip')];

const PLACES = [
  [msg('Cairo'), msg('Obour, Nasr City, 6th of October, 10th of Ramadan')],
  [msg('Alexandria'), msg('Alexandria Port, Borg El Arab')],
  [msg('Delta'), msg('Tanta, Mansoura, Zagazig, Damietta, Sadat City')],
  [msg('Canal'), msg('Ismailia, Port Said, Suez, Ain Sokhna')],
  [msg('Upper Egypt'), msg('Beni Suef, Minya, Assiut, Sohag, Luxor, Aswan')],
];

// What is built and what is still to come before and after launch (docs/marketing/LAUNCH-PLAN.md).
const STATUS = [
  [msg('Shipper app, in the browser on any phone'), true],
  [msg('Driver app for Android'), true],
  [msg('Arabic and English'), true],
  [msg('Live tracking, temperature records and receipts'), true],
  [msg('Opening route: Greater Cairo to Alexandria'), false],
  [msg('Temperature sensors in partner trucks'), false],
  [msg('InstaPay and mobile wallets'), false],
  [msg('E-invoices'), false],
  [msg('WhatsApp updates'), false],
  [msg('iPhone app'), false],
];

/** The page's width and side margins. */
function Wrap({ children, sx, ...rest }) {
  return (
    <Box sx={{ maxWidth: 1120, mx: 'auto', px: { xs: 3, md: 5 }, ...sx }} {...rest}>
      {children}
    </Box>
  );
}

/** The page in the other language, as a plain link: "العربية" on English, "English" on Arabic. */
function LanguageLink() {
  const ar = isAr();
  return (
    <Link
      href={ar ? '../' : 'ar/'}
      hrefLang={ar ? 'en' : 'ar'}
      lang={ar ? 'en' : 'ar'}
      underline="hover"
      sx={{ color: INK, fontWeight: 500, fontSize: 15, minHeight: 44, display: 'inline-flex', alignItems: 'center', flexShrink: 0, ...(!ar && { fontFamily: SYSTEM_FONT }) }}
    >
      {ar ? 'English' : 'العربية'}
    </Link>
  );
}

const button = { borderRadius: '10px', minHeight: 48, px: 2.75, fontSize: 16, fontWeight: 500, boxShadow: 'none', letterSpacing: 0 };

function Header() {
  return (
    <Box component="header" sx={{ position: 'sticky', top: 0, zIndex: 10, bgcolor: '#FFFFFF', borderBottom: `1px solid ${LINE}` }}>
      <Wrap sx={{ height: 68, display: 'flex', alignItems: 'center', gap: { xs: 2, md: 4 } }}>
        <Box component="a" href="#top" aria-label={t('Frostride home')} sx={{ textDecoration: 'none', flexShrink: 0 }}>
          <Logo size={28} />
        </Box>
        <Box component="nav" aria-label={t('Sections')} sx={{ display: { xs: 'none', lg: 'flex' }, gap: 3.5 }}>
          {NAV.map(([label, href]) => (
            <Link key={href} href={href} underline="none" sx={{ color: MUTED, fontWeight: 400, fontSize: 15, '&:hover': { color: INK } }}>
              {t(label)}
            </Link>
          ))}
        </Box>
        <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: { xs: 2, md: 3 } }}>
          <LanguageLink />
          {PRELAUNCH ? (
            <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' }, fontSize: 15, color: MUTED }}>
              {t('Opening soon')}
            </Box>
          ) : (
            <Button href={SHIPPER_URL} variant="contained" sx={{ ...button, minHeight: 40 }}>
              {t('Book a truck')}
            </Button>
          )}
        </Box>
      </Wrap>
    </Box>
  );
}

function RouteDrawing() {
  // A drawing of Egypt, so it is never mirrored: north stays up, Alexandria on the left.
  return (
    <Box component="figure" sx={{ m: 0 }}>
      <Box sx={{ borderRadius: '20px', overflow: 'hidden', bgcolor: colors.surface, aspectRatio: `${MAP.width} / ${MAP.height}` }}>
        <Box component="svg" viewBox={`0 0 ${MAP.width} ${MAP.height}`} role="img" aria-label={t('Map of a trip from Obour Market to Alexandria Port')} sx={{ display: 'block', width: '100%', height: '100%' }}>
          <g fill="none" stroke="#CFDAE7" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            {MAP.roads.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
          <path d={MAP.route} fill="none" stroke={BLUE} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          {MAP.towns.map((town) => (
            <circle key={town.id} cx={town.x} cy={town.y} r="2.6" fill="#AFC1D6" />
          ))}
          <circle cx={MAP.start[0]} cy={MAP.start[1]} r="7" fill="#FFFFFF" stroke={BLUE} strokeWidth="4" />
          <rect x={MAP.end[0] - 8} y={MAP.end[1] - 8} width="16" height="16" rx="4" fill={colors.primaryDark} />
          <g transform={`translate(${MAP.truck[0]} ${MAP.truck[1]}) rotate(-62)`}>
            <rect x="-8" y="-11" width="16" height="26" rx="3.5" fill="#FFFFFF" stroke={colors.primaryDark} strokeWidth="2" />
            <rect x="-7" y="-20" width="14" height="10" rx="3.5" fill={BLUE} stroke={colors.primaryDark} strokeWidth="1.5" />
          </g>
        </Box>
      </Box>
      <Box component="figcaption" sx={{ mt: 1.75, fontSize: 14, lineHeight: 1.6, color: MUTED }}>
        <Box sx={{ color: INK }}>{t('Obour Market to Alexandria Port')}</Box>
        <div>{t('Cargo at 4.6°C, allowed 2 to 8°C')}</div>
      </Box>
    </Box>
  );
}

function Hero() {
  return (
    <Box component="section" id="top" aria-labelledby="hero-title">
      <Wrap sx={{ pt: { xs: 6, md: 11 }, pb: { xs: 4, md: 6 }, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1.2fr 1fr' }, gap: { xs: 6, md: 8 }, alignItems: 'center' }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 3.5, fontSize: 15, color: MUTED }}>
            <Box aria-hidden sx={{ width: 28, height: '1px', bgcolor: BLUE }} />
            {PRELAUNCH ? t('Launching soon in Egypt') : t('Refrigerated trucks in Egypt')}
          </Box>
          <Box component="h1" id="hero-title" sx={{ m: 0, mb: 3, fontSize: { xs: 44, sm: 56, md: 66 }, fontWeight: 500, letterSpacing: sp('-0.035em'), lineHeight: lh(1.02, 1.3), color: INK }}>
            {t('Refrigerated trucks, on demand.')}
          </Box>
          <Box component="p" sx={{ m: 0, mb: 4.5, fontSize: { xs: 18, md: 20 }, lineHeight: 1.6, color: MUTED, maxWidth: 520 }}>
            {t('For businesses moving chilled and frozen cargo in Egypt. See the price first, follow the truck, and get the temperature on the receipt.')}
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 3, flexWrap: 'wrap' }}>
            {PRELAUNCH ? (
              <>
                <Button href="#how" variant="contained" sx={button}>
                  {t('See how it works')}
                </Button>
                <Link href="#drivers" underline="always" sx={{ color: INK, fontSize: 16, fontWeight: 500, textUnderlineOffset: '5px', textDecorationColor: LINE, '&:hover': { textDecorationColor: INK } }}>
                  {t('Own a reefer truck?')}
                </Link>
              </>
            ) : (
              <>
                <Button href={SHIPPER_URL} variant="contained" sx={button}>
                  {t('Book a truck')}
                </Button>
                <Link href={DRIVER_URL} underline="always" sx={{ color: INK, fontSize: 16, fontWeight: 500, textUnderlineOffset: '5px', textDecorationColor: LINE, '&:hover': { textDecorationColor: INK } }}>
                  {t('Drive with us')}
                </Link>
              </>
            )}
          </Box>
          {PRELAUNCH && (
            <Box component="p" sx={{ m: 0, mt: 4, fontSize: 15, lineHeight: 1.6, color: MUTED, maxWidth: 520 }}>
              {t('The apps are built and tested. We open to shippers and drivers soon, starting with one route: Greater Cairo to Alexandria.')}
            </Box>
          )}
        </Box>
        <RouteDrawing />
      </Wrap>
    </Box>
  );
}

/** A section: its number and title on one side, its content on the other, under a thin rule. */
function Section({ id, index, title, intro, dark = false, children }) {
  return (
    <Box component="section" id={id} aria-labelledby={`${id}-title`} sx={{ scrollMarginTop: 68, bgcolor: dark ? INK : 'transparent', color: dark ? '#FFFFFF' : INK }}>
      <Wrap sx={{ py: dark ? { xs: 8, md: 11 } : { xs: 6, md: 9 } }}>
        <Box sx={{ borderTop: dark ? 0 : `1px solid ${LINE}`, pt: dark ? 0 : { xs: 5, md: 7 }, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '300px 1fr' }, gap: { xs: 3, md: 8 } }}>
          {/* The title stays in view while a long section scrolls past it. */}
          <Box sx={{ position: { md: 'sticky' }, top: { md: 108 }, alignSelf: 'start' }}>
            <Box aria-hidden sx={{ fontSize: 15, color: dark ? '#90B4DE' : BLUE, mb: 1.5, fontVariantNumeric: 'tabular-nums' }}>
              {index}
            </Box>
            <Box component="h2" id={`${id}-title`} sx={{ m: 0, fontSize: { xs: 30, md: 36 }, fontWeight: 500, letterSpacing: sp('-0.025em'), lineHeight: lh(1.12, 1.4) }}>
              {title}
            </Box>
          </Box>
          <Box sx={{ minWidth: 0 }}>
            {intro && (
              <Box component="p" sx={{ m: 0, mb: 5, fontSize: { xs: 18, md: 20 }, lineHeight: 1.6, color: dark ? 'rgba(255,255,255,0.72)' : MUTED, maxWidth: 640 }}>
                {intro}
              </Box>
            )}
            {children}
          </Box>
        </Box>
      </Wrap>
    </Box>
  );
}

/** Term and detail, one per line, between thin rules. */
function Facts({ rows }) {
  return (
    <Box component="dl" sx={{ m: 0, borderBottom: `1px solid ${LINE}` }}>
      {rows.map(([term, detail]) => (
        <Box key={term} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '180px 1fr' }, gap: { xs: 0.75, sm: 4 }, py: 2.75, borderTop: `1px solid ${LINE}` }}>
          <Box component="dt" sx={{ fontWeight: 500, fontSize: 16 }}>
            {t(term)}
          </Box>
          <Box component="dd" sx={{ m: 0, color: MUTED, fontSize: 16, lineHeight: 1.65 }}>
            {t(detail)}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

/** What is planned but not there yet, said plainly. */
function Soon({ items }) {
  return (
    <Box sx={{ mt: 5 }}>
      <Box component="h3" sx={{ m: 0, mb: 1.5, fontSize: 15, fontWeight: 500, color: BLUE }}>
        {t('Coming soon')}
      </Box>
      <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
        {items.map((item) => (
          <Box component="li" key={item} sx={{ py: 1.5, fontSize: 16, lineHeight: 1.6, color: MUTED, borderTop: `1px dashed ${LINE}` }}>
            {t(item)}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function HowItWorks() {
  return (
    <Section id="how" index="01" title={t('How it works')} intro={t('Three steps, the same for every load, whether it is two pallets of dairy or a full truck of frozen chicken.')}>
      <Box component="ol" sx={{ listStyle: 'none', p: 0, m: 0, borderBottom: `1px solid ${LINE}` }}>
        {STEPS.map(([title, text], i) => (
          <Box component="li" key={title} sx={{ display: 'grid', gridTemplateColumns: { xs: '48px 1fr', sm: '72px 1fr' }, gap: 2, py: 3.5, borderTop: `1px solid ${LINE}` }}>
            <Box aria-hidden sx={{ fontSize: { xs: 28, sm: 36 }, fontWeight: 300, color: BLUE, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
              {i + 1}
            </Box>
            <Box>
              <Box component="h3" sx={{ m: 0, mb: 1, fontSize: 20, fontWeight: 500 }}>
                {t(title)}
              </Box>
              <Box component="p" sx={{ m: 0, fontSize: 16, lineHeight: 1.65, color: MUTED, maxWidth: 620 }}>
                {t(text)}
              </Box>
            </Box>
          </Box>
        ))}
      </Box>
    </Section>
  );
}

function Shippers() {
  return (
    <Section id="shippers" index="02" title={t('For shippers')} intro={t('Food and medicine companies, wholesalers and exporters moving chilled or frozen cargo by road.')}>
      <Facts rows={SHIPPERS} />
      <Soon items={SHIPPERS_SOON} />
    </Section>
  );
}

function Drivers() {
  return (
    <Section id="drivers" index="03" title={t('For drivers')} intro={t('Owners and drivers of refrigerated trucks. Loads near you, at a price you see before you say yes.')}>
      <Facts rows={DRIVERS} />
      <Soon items={DRIVERS_SOON} />
    </Section>
  );
}

function Temperature() {
  return (
    <Section id="temperature" index="04" title={t('Proof the cargo stayed cold')} intro={t('Cold cargo is only as good as its record. Every Frostride trip keeps one.')}>
      <Facts rows={TEMPERATURE} />
      <Soon items={TEMPERATURE_SOON} />
    </Section>
  );
}

function Where() {
  return (
    <Section id="where" index="05" title={t('Where')} intro={t('Book between any two places in Egypt you can reach by road. Common pickups and drop-offs:')}>
      <Facts rows={PLACES} />
      {PRELAUNCH && (
        <Box component="p" sx={{ m: 0, mt: 4, fontSize: 16, lineHeight: 1.65, color: MUTED, maxWidth: 640 }}>
          {t('At launch, trucks start on one route, Greater Cairo (Obour and 10th of Ramadan) to Alexandria. More routes open as more trucks join.')}
        </Box>
      )}
    </Section>
  );
}

function Launch() {
  return (
    <Section id="launch" index="06" title={t('Where Frostride stands')} intro={t('What is built and tested today, and what comes next.')} dark>
      <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, borderBottom: '1px solid rgba(255,255,255,0.16)' }}>
        {STATUS.map(([item, built]) => (
          <Box component="li" key={item} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 3, py: 2.25, borderTop: '1px solid rgba(255,255,255,0.16)', fontSize: 16 }}>
            <span>{t(item)}</span>
            <Box component="span" sx={{ flexShrink: 0, fontSize: 15, color: built ? 'rgba(255,255,255,0.72)' : '#90B4DE' }}>
              {built ? t('Built and tested') : t('Coming soon')}
            </Box>
          </Box>
        ))}
      </Box>
    </Section>
  );
}

function Questions() {
  return (
    <Section id="questions" index="07" title={t('Questions')}>
      <Box component="dl" sx={{ m: 0, borderBottom: `1px solid ${LINE}` }}>
        {QUESTIONS.map(([q, a]) => (
          <Box key={q} sx={{ py: 3, borderTop: `1px solid ${LINE}` }}>
            <Box component="dt" sx={{ fontWeight: 500, fontSize: 18, mb: 1 }}>
              {t(q)}
            </Box>
            <Box component="dd" sx={{ m: 0, color: MUTED, fontSize: 16, lineHeight: 1.65, maxWidth: 680 }}>
              {t(a)}
            </Box>
          </Box>
        ))}
      </Box>
    </Section>
  );
}

function Contact() {
  const hasContact = Boolean(CONTACT.email || CONTACT.phone);
  return (
    <Section id="contact" index="08" title={t('Contact')} intro={hasContact ? t('Questions about a load, a truck or a partnership.') : undefined}>
      {hasContact ? (
        <Box sx={{ display: 'grid', gap: 1.5, fontSize: 20 }}>
          {CONTACT.email && (
            <Link href={`mailto:${CONTACT.email}`} underline="hover" sx={{ color: INK, width: 'fit-content' }}>
              {ltr(CONTACT.email)}
            </Link>
          )}
          {CONTACT.phone && (
            <Link href={CONTACT.phoneHref} underline="hover" sx={{ color: INK, width: 'fit-content' }}>
              {ltr(CONTACT.phone)}
            </Link>
          )}
        </Box>
      ) : (
        <Box component="p" sx={{ m: 0, fontSize: { xs: 18, md: 20 }, lineHeight: 1.6, color: MUTED, maxWidth: 640 }}>
          {t('A phone number and email for shippers and drivers will be here at launch.')}
        </Box>
      )}
      <Box sx={{ mt: 6, pt: 4, borderTop: `1px solid ${LINE}`, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 4 }}>
        <Box>
          <Box component="h3" sx={{ m: 0, mb: 1, fontSize: 18, fontWeight: 500 }}>
            {t('Shipper app')}
          </Box>
          <Box component="p" sx={{ m: 0, mb: 2, color: MUTED, fontSize: 16, lineHeight: 1.65 }}>
            {t("Shippers: open the app in your phone's browser and add it to your home screen.")}
          </Box>
          {PRELAUNCH ? (
            <Box component="span" sx={{ color: BLUE, fontSize: 15 }}>
              {t('Opens at launch')}
            </Box>
          ) : (
            <Link href={ANDROID.shipper || SHIPPER_URL} underline="always" sx={{ color: INK, fontWeight: 500, textUnderlineOffset: '5px' }}>
              {t('Open the shipper app')}
            </Link>
          )}
        </Box>
        <Box>
          <Box component="h3" sx={{ m: 0, mb: 1, fontSize: 18, fontWeight: 500 }}>
            {t('Driver app')}
          </Box>
          <Box component="p" sx={{ m: 0, mb: 2, color: MUTED, fontSize: 16, lineHeight: 1.65 }}>
            {t('Drivers: use the Android app, so new loads ring even when the screen is off and the shipper can follow your truck.')}
          </Box>
          {PRELAUNCH ? (
            <Box component="span" sx={{ color: BLUE, fontSize: 15 }}>
              {t('Opens at launch')}
            </Box>
          ) : (
            <Link href={ANDROID.driver || DRIVER_URL} underline="always" sx={{ color: INK, fontWeight: 500, textUnderlineOffset: '5px' }}>
              {ANDROID.driver ? t('Driver app for Android') : t('Open the driver app')}
            </Link>
          )}
        </Box>
      </Box>
    </Section>
  );
}

function Footer() {
  const year = new Date().getFullYear();
  return (
    <Box component="footer">
      <Wrap>
        <Box sx={{ py: 5, borderTop: `1px solid ${LINE}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Logo size={22} />
        <Box sx={{ fontSize: 14, color: MUTED, textAlign: { sm: 'end' } }}>
          <div>
            {isAr()
              ? t('© {year} {name}. Refrigerated trucks on demand in Egypt.', { year, name: isolate(COMPANY.name || 'Frostride') })
              : `© ${year} ${COMPANY.name || 'Frostride'}. Refrigerated trucks on demand in Egypt.`}
          </div>
          {(COMPANY.address || COMPANY.registration) && (
            <Box sx={{ mt: 0.5 }}>
              {[isolate(COMPANY.address), COMPANY.registration && t('Commercial register {number}', { number: ltr(COMPANY.registration) })].filter(Boolean).join(' · ')}
            </Box>
          )}
        </Box>
        </Box>
      </Wrap>
    </Box>
  );
}

export function App() {
  return (
    <Box sx={{ color: INK, bgcolor: '#FFFFFF' }}>
      <Header />
      <Box component="main">
        <Hero />
        <HowItWorks />
        <Shippers />
        <Drivers />
        <Temperature />
        <Where />
        <Launch />
        <Questions />
        <Contact />
      </Box>
      <Footer />
    </Box>
  );
}
