import { Box, Button, Container, Link, Typography } from '@mui/material';
import CallOutlined from '@mui/icons-material/CallOutlined';
import MailOutlineRounded from '@mui/icons-material/MailOutlineRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import { Glass, LiveDot, Logo, colors, glassBar } from '@frostride/ui';
import { getLang, ltr, t } from '@frostride/data/i18n';
import { ANDROID, COMPANY, CONTACT, DRIVER_URL, SHIPPER_URL } from './config.js';
import { QUESTIONS } from './content.js';
import { MAP } from './heroMap.js';
import './ar.js';

// Every text is written in English and looked up with t() on the Arabic page (ar.js).
const isAr = () => getLang() === 'ar';
// Arabic letters join up: no negative letter spacing, and more room between lines.
const spacing = (en) => (isAr() ? 0 : en);
const leading = (en, ar) => (isAr() ? ar : en);
// A value from the build settings (company name, address) may be Latin or Arabic: on the
// Arabic page it goes in a first-strong isolate, so it keeps its own direction either way.
const isolate = (s) => (isAr() && s ? `⁨${s}⁩` : s);
// "العربية" on the English page in the phone's own Arabic font, so the English page never
// downloads the Arabic web font for one word.
const SYSTEM_FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Arabic", Tahoma, Arial, sans-serif';

const NAV = [
  ['How it works', '#how'],
  ['Shippers and drivers', '#who'],
  ['Questions', '#questions'],
  ['Contact', '#contact'],
];

const STEPS = [
  ['Post your load', 'Pickup, drop-off, pallets and temperature. You see the price in EGP before you book.'],
  ['A nearby truck accepts', 'Checked reefer trucks near your pickup get the load on their phone. When one accepts, you see the driver, the plate and the truck on its way.'],
  ['Follow it to the door', 'Watch the truck on the map until delivery. The cargo temperature is recorded at loading and delivery, and live from trucks with a sensor. It is all on your receipt.'],
];

const CITIES = [
  ['Cairo', 'Obour, Nasr City, 6th of October, 10th of Ramadan'],
  ['Alexandria', 'Alexandria Port, Borg El Arab'],
  ['Delta', 'Tanta, Mansoura, Zagazig, Damietta, Sadat City'],
  ['Canal', 'Ismailia, Port Said, Suez, Ain Sokhna'],
  ['Upper Egypt', 'Beni Suef, Minya, Assiut, Sohag, Luxor, Aswan'],
];

/** A subtle fade when the page opens. Pure CSS, so it works before JavaScript loads. */
function FadeIn({ children, sx, ...rest }) {
  return (
    <Box
      sx={{
        '@keyframes frFade': { from: { opacity: 0 }, to: { opacity: 1 } },
        animation: 'frFade 600ms ease both',
        '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        ...sx,
      }}
      {...rest}
    >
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
      sx={{ color: 'text.primary', fontWeight: 500, fontSize: '0.9375rem', minHeight: 44, display: 'inline-flex', alignItems: 'center', flexShrink: 0, ...(!ar && { fontFamily: SYSTEM_FONT }) }}
    >
      {ar ? 'English' : 'العربية'}
    </Link>
  );
}

function NavBar() {
  return (
    <Box component="header" sx={{ ...glassBar, position: 'sticky', top: 0, zIndex: 10, borderBottom: '1px solid rgba(220, 228, 238, 0.8)' }}>
      <Container maxWidth="lg" sx={{ height: 64, display: 'flex', alignItems: 'center', gap: { xs: 1.5, sm: 3 } }}>
        <Box component="a" href="#top" aria-label={t('Frostride home')} sx={{ textDecoration: 'none' }}>
          <Logo size={30} />
        </Box>
        <Box component="nav" aria-label={t('Sections')} sx={{ display: { xs: 'none', md: 'flex' }, gap: 3, ml: 2 }}>
          {NAV.map(([label, href]) => (
            <Link key={href} href={href} underline="none" sx={{ color: 'text.primary', fontWeight: 500, fontSize: '0.9375rem', '&:hover': { color: 'primary.main' } }}>
              {t(label)}
            </Link>
          ))}
        </Box>
        <Button href={SHIPPER_URL} variant="contained" sx={{ ml: 'auto' }}>
          {t('Book a truck')}
        </Button>
        <LanguageLink />
      </Container>
    </Box>
  );
}

function HeroMap() {
  // The map is a picture of Egypt, so it is never mirrored: north stays up, Alexandria
  // stays on the left. The trip card stays over the empty lower left on both pages, so the
  // Arabic page names the sides the other way round and the RTL style cache swaps them back.
  const card = { left: { xs: 12, sm: 20 }, right: { xs: 12, sm: 'auto' } };
  const cardSides = isAr() ? { left: card.right, right: card.left } : card;
  return (
    <Box sx={{ position: 'relative', borderRadius: '28px', overflow: 'hidden', bgcolor: colors.surface, border: `1px solid ${colors.line}`, aspectRatio: `${MAP.width} / ${MAP.height}` }}>
      <Box component="svg" viewBox={`0 0 ${MAP.width} ${MAP.height}`} role="img" aria-label={t('Map of a trip from Obour Market to Alexandria Port')} sx={{ display: 'block', width: '100%', height: '100%' }}>
        <rect width={MAP.width} height={MAP.height} fill={colors.surface} />
        <g fill="none" stroke="#C9D6E5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {MAP.roads.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        <path d={MAP.route} fill="none" stroke="#FFFFFF" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        <path d={MAP.route} fill="none" stroke={colors.accent} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        {MAP.towns.map((t) => (
          <circle key={t.id} cx={t.x} cy={t.y} r="3" fill="#AFC1D6" />
        ))}
        <circle cx={MAP.start[0]} cy={MAP.start[1]} r="8" fill="#FFFFFF" stroke={colors.primary} strokeWidth="5" />
        <rect x={MAP.end[0] - 9} y={MAP.end[1] - 9} width="18" height="18" rx="5" fill={colors.primaryDark} />
        <rect x={MAP.end[0] - 3} y={MAP.end[1] - 3} width="6" height="6" rx="1.5" fill="#FFFFFF" />
        <g transform={`translate(${MAP.truck[0]} ${MAP.truck[1]}) rotate(-62)`}>
          <rect x="-8" y="-11" width="16" height="26" rx="3.5" fill="#FFFFFF" stroke={colors.primaryDark} strokeWidth="2" />
          <rect x="-7" y="-20" width="14" height="10" rx="3.5" fill={colors.primary} stroke={colors.primaryDark} strokeWidth="1.5" />
        </g>
      </Box>
      <Glass
        radius={18}
        sx={{ position: 'absolute', ...cardSides, bottom: { xs: 12, sm: 20 }, width: { sm: 300 }, p: 2 }}
        aria-hidden
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
          <LiveDot />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {t('On the road')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', ml: 'auto' }}>
            {t('Arrives 16:40')}
          </Typography>
        </Box>
        <Typography sx={{ fontWeight: 700 }}>{t('Obour Market to Alexandria Port')}</Typography>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mt: 1, px: 1.25, py: 1, borderRadius: '10px', bgcolor: colors.ice }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('Cargo, allowed 2 to 8°C')}
          </Typography>
          <Typography sx={{ fontWeight: 700, color: colors.primaryDark }}>{t('4.6°C')}</Typography>
        </Box>
      </Glass>
    </Box>
  );
}

function Hero() {
  return (
    <Box component="section" id="top" aria-labelledby="hero-title" sx={{ pt: { xs: 6, md: 10 }, pb: { xs: 8, md: 12 } }}>
      <Container maxWidth="lg" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1.05fr' }, gap: { xs: 5, md: 8 }, alignItems: 'center' }}>
        <FadeIn>
          <Typography id="hero-title" component="h1" sx={{ fontSize: { xs: '2.5rem', sm: '3.25rem', md: '3.75rem' }, fontWeight: 750, letterSpacing: spacing('-0.035em'), lineHeight: leading(1.05, 1.3), mb: 2.5 }}>
            {t('Refrigerated trucks, on demand.')}
          </Typography>
          <Typography sx={{ fontSize: { xs: '1.125rem', md: '1.25rem' }, color: 'text.secondary', maxWidth: 480, mb: 4 }}>
            {t('For businesses moving chilled and frozen cargo in Egypt. See the price first, follow the truck, and get the temperature on the receipt.')}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            <Button href={SHIPPER_URL} variant="contained" size="large">
              {t('Book a truck')}
            </Button>
            <Button href={DRIVER_URL} variant="outlined" size="large">
              {t('Drive with us')}
            </Button>
          </Box>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 2, maxWidth: 480 }}>
            {t('Own a reefer truck? Get loads near you and see the pay before you accept.')}
          </Typography>
        </FadeIn>
        <FadeIn>
          <HeroMap />
        </FadeIn>
      </Container>
    </Box>
  );
}

function SectionTitle({ id, children, sub }) {
  return (
    <Box sx={{ mb: { xs: 4, md: 6 }, maxWidth: 640 }}>
      <Typography id={id} component="h2" sx={{ fontSize: { xs: '1.875rem', md: '2.25rem' }, fontWeight: 700, letterSpacing: spacing('-0.025em'), lineHeight: leading(1.15, 1.35) }}>
        {t(children)}
      </Typography>
      {sub && (
        <Typography sx={{ color: 'text.secondary', mt: 1.5, fontSize: '1.0625rem' }}>
          {t(sub)}
        </Typography>
      )}
    </Box>
  );
}

function HowItWorks() {
  return (
    <Box component="section" id="how" aria-labelledby="how-title" sx={{ py: { xs: 8, md: 12 }, bgcolor: colors.surface, scrollMarginTop: 64 }}>
      <Container maxWidth="lg">
        <FadeIn>
          <SectionTitle id="how-title">How it works</SectionTitle>
          <Box component="ol" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: 3 }}>
            {STEPS.map(([title, text], i) => (
              <Box component="li" key={title} sx={{ bgcolor: 'background.paper', border: `1px solid ${colors.line}`, borderRadius: '20px', p: 3 }}>
                <Box sx={{ width: 36, height: 36, borderRadius: '50%', bgcolor: colors.ice, color: colors.primaryDark, display: 'grid', placeItems: 'center', fontWeight: 700, mb: 2 }} aria-hidden>
                  {i + 1}
                </Box>
                <Typography component="h3" variant="h3" sx={{ mb: 1 }}>
                  {t(title)}
                </Typography>
                <Typography sx={{ color: 'text.secondary' }}>{t(text)}</Typography>
              </Box>
            ))}
          </Box>
        </FadeIn>
      </Container>
    </Box>
  );
}

function Column({ title, points, cta, href, variant }) {
  return (
    <Box sx={{ border: `1px solid ${colors.line}`, borderRadius: '24px', p: { xs: 3, md: 4 }, display: 'flex', flexDirection: 'column' }}>
      <Typography component="h3" sx={{ fontSize: '1.5rem', fontWeight: 700, letterSpacing: spacing('-0.015em'), mb: 2.5 }}>
        {t(title)}
      </Typography>
      <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 1.5, mb: 4 }}>
        {points.map((p) => (
          <Box component="li" key={p} sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
            <CheckRounded sx={{ color: 'primary.main', mt: '2px' }} fontSize="small" aria-hidden />
            <Typography>{t(p)}</Typography>
          </Box>
        ))}
      </Box>
      <Button href={href} variant={variant} size="large" sx={{ mt: 'auto', alignSelf: 'flex-start' }}>
        {t(cta)}
      </Button>
    </Box>
  );
}

function ForWho() {
  return (
    <Box component="section" id="who" aria-labelledby="who-title" sx={{ py: { xs: 8, md: 12 }, scrollMarginTop: 64 }}>
      <Container maxWidth="lg">
        <FadeIn>
          <SectionTitle id="who-title">For shippers and for drivers</SectionTitle>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 3 }}>
            <Column
              title="For shippers"
              href={SHIPPER_URL}
              cta="Book a truck"
              variant="contained"
              points={[
                'Frozen (−18°C), chilled (2 to 8°C) or cool (12 to 18°C), from one pallet to 24.',
                'The price in EGP before you book. You pay that price.',
                'A temperature record and a receipt with photos for every delivery.',
                'Pay the driver in cash, or by invoice once your company is set up.',
              ]}
            />
            <Column
              title="For drivers"
              href={DRIVER_URL}
              cta="Drive with us"
              variant="outlined"
              points={[
                'Loads near you, with your pay shown before you accept.',
                'Go online when it suits you. Each load gives you 20 seconds to accept or pass.',
                'The Android app rings for a new load, even with the screen off.',
                'Your week runs Saturday to Friday. On cash trips you keep the cash and settle Frostride’s share.',
              ]}
            />
          </Box>
        </FadeIn>
      </Container>
    </Box>
  );
}

function Cities() {
  return (
    <Box component="section" id="cities" aria-labelledby="cities-title" sx={{ py: { xs: 8, md: 12 }, bgcolor: colors.surface, scrollMarginTop: 64 }}>
      <Container maxWidth="lg">
        <FadeIn>
          <SectionTitle id="cities-title" sub="Book between any two places in Egypt you can reach by road. Common pickups and drop-offs:">
            Cities
          </SectionTitle>
          <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(5, 1fr)' }, gap: 2 }}>
            {CITIES.map(([name, towns]) => (
              <Box component="li" key={name} sx={{ bgcolor: 'background.paper', border: `1px solid ${colors.line}`, borderRadius: '18px', p: 2.5 }}>
                <Typography component="h3" variant="h4" sx={{ mb: 0.75 }}>
                  {t(name)}
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {t(towns)}
                </Typography>
              </Box>
            ))}
          </Box>
        </FadeIn>
      </Container>
    </Box>
  );
}

function Questions() {
  return (
    <Box component="section" id="questions" aria-labelledby="questions-title" sx={{ py: { xs: 8, md: 12 }, scrollMarginTop: 64 }}>
      <Container maxWidth="lg">
        <FadeIn>
          <SectionTitle id="questions-title">Questions</SectionTitle>
          <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, columnGap: 6, rowGap: { xs: 3, md: 4 } }}>
            {QUESTIONS.map(([q, a]) => (
              <Box key={q}>
                <Typography component="dt" sx={{ fontWeight: 650, fontSize: '1.0625rem', mb: 0.75 }}>
                  {t(q)}
                </Typography>
                <Typography component="dd" sx={{ m: 0, color: 'text.secondary' }}>
                  {t(a)}
                </Typography>
              </Box>
            ))}
          </Box>
        </FadeIn>
      </Container>
    </Box>
  );
}

function Contact() {
  return (
    <Box component="section" id="contact" aria-labelledby="contact-title" sx={{ py: { xs: 8, md: 12 }, bgcolor: colors.surface, scrollMarginTop: 64 }}>
      <Container maxWidth="lg">
        <FadeIn sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: { xs: 4, md: 6 } }}>
          <Box>
            <SectionTitle id="contact-title" sub="Questions about a load, a truck or a partnership.">
              Contact
            </SectionTitle>
            <Box sx={{ display: 'grid', gap: 1.5 }}>
              {CONTACT.email && (
                <Link href={`mailto:${CONTACT.email}`} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25, fontSize: '1.125rem' }}>
                  <MailOutlineRounded aria-hidden />
                  {ltr(CONTACT.email)}
                </Link>
              )}
              {CONTACT.phone && (
                <Link href={CONTACT.phoneHref} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25, fontSize: '1.125rem' }}>
                  <CallOutlined aria-hidden />
                  {ltr(CONTACT.phone)}
                </Link>
              )}
              {!CONTACT.email && !CONTACT.phone && <Typography sx={{ color: 'text.secondary' }}>{t('Book or sign up as a driver in the apps.')}</Typography>}
            </Box>
          </Box>
          <Box sx={{ bgcolor: 'background.paper', border: `1px solid ${colors.line}`, borderRadius: '24px', p: { xs: 3, md: 4 } }}>
            <Typography component="h3" sx={{ fontSize: '1.5rem', fontWeight: 700, mb: 1 }}>
              {t('Get the app')}
            </Typography>
            <Typography sx={{ color: 'text.secondary', mb: 1.5 }}>
              {t("Shippers: open the app in your phone's browser and add it to your home screen.")}
            </Typography>
            <Typography sx={{ color: 'text.secondary', mb: 3 }}>
              {t('Drivers: use the Android app, so new loads ring even when the screen is off and the shipper can follow your truck.')}
            </Typography>
            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
              <Button href={ANDROID.shipper || SHIPPER_URL} variant="contained" size="large">
                {t('Shipper app')}
              </Button>
              <Button href={ANDROID.driver || DRIVER_URL} variant="outlined" size="large">
                {ANDROID.driver ? t('Driver app for Android') : t('Driver app')}
              </Button>
            </Box>
          </Box>
        </FadeIn>
      </Container>
    </Box>
  );
}

function Footer() {
  return (
    <Box component="footer" sx={{ borderTop: `1px solid ${colors.line}`, py: 4 }}>
      <Container maxWidth="lg" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Logo size={24} />
        <Box sx={{ textAlign: { sm: 'right' } }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {isAr() ? (
              t('© {year} {name}. Refrigerated trucks on demand in Egypt.', { year: new Date().getFullYear(), name: isolate(COMPANY.name || 'Frostride') })
            ) : (
              <>
                © {new Date().getFullYear()} {COMPANY.name || 'Frostride'}. Refrigerated trucks on demand in Egypt.
              </>
            )}
          </Typography>
          {(COMPANY.address || COMPANY.registration) && (
            <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
              {[isolate(COMPANY.address), COMPANY.registration && t('Commercial register {number}', { number: ltr(COMPANY.registration) })].filter(Boolean).join(' · ')}
            </Typography>
          )}
        </Box>
      </Container>
    </Box>
  );
}

export function App() {
  return (
    <>
      <NavBar />
      <Box component="main">
        <Hero />
        <HowItWorks />
        <ForWho />
        <Cities />
        <Questions />
        <Contact />
      </Box>
      <Footer />
    </>
  );
}
