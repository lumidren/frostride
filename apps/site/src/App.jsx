import { useEffect, useRef, useState } from 'react';
import { Box, Button, Container, Link, Typography } from '@mui/material';
import CallOutlined from '@mui/icons-material/CallOutlined';
import MailOutlineRounded from '@mui/icons-material/MailOutlineRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import { Glass, LiveDot, Logo, colors, glassBar } from '@frostride/ui';
import { CONTACT, DRIVER_URL, SHIPPER_URL } from './config.js';
import { MAP } from './heroMap.js';

const NAV = [
  ['How it works', '#how'],
  ['Shippers and drivers', '#who'],
  ['Cities', '#cities'],
  ['Contact', '#contact'],
];

const STEPS = [
  ['Post your load', 'Pickup, drop-off, pallets and temperature. You see the price in EGP before you book.'],
  ['A nearby truck accepts', 'A checked reefer truck close to your pickup takes the load, usually within minutes.'],
  ['Follow it to the door', 'Watch the truck on the map and the cargo temperature until delivery, then get the receipt.'],
];

const CITIES = [
  ['Cairo', 'Obour, Nasr City, 6th of October, 10th of Ramadan'],
  ['Alexandria', 'Alexandria Port, Borg El Arab'],
  ['Delta', 'Tanta, Mansoura, Zagazig, Damietta, Sadat City'],
  ['Canal', 'Ismailia, Port Said, Suez, Ain Sokhna'],
  ['Upper Egypt', 'Beni Suef, Minya, Assiut, Sohag, Luxor, Aswan'],
];

/** Fades a section in once as it scrolls into view. */
function FadeIn({ children, sx, ...rest }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShown(true);
      return undefined;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Box
      ref={ref}
      sx={{
        opacity: shown ? 1 : 0,
        transition: 'opacity 600ms ease',
        '@media (prefers-reduced-motion: reduce)': { opacity: 1, transition: 'none' },
        ...sx,
      }}
      {...rest}
    >
      {children}
    </Box>
  );
}

function NavBar() {
  return (
    <Box component="header" sx={{ ...glassBar, position: 'sticky', top: 0, zIndex: 10, borderBottom: '1px solid rgba(220, 228, 238, 0.8)' }}>
      <Container maxWidth="lg" sx={{ height: 64, display: 'flex', alignItems: 'center', gap: 3 }}>
        <Box component="a" href="#top" aria-label="Frostride home" sx={{ textDecoration: 'none' }}>
          <Logo size={30} />
        </Box>
        <Box component="nav" aria-label="Sections" sx={{ display: { xs: 'none', md: 'flex' }, gap: 3, ml: 2 }}>
          {NAV.map(([label, href]) => (
            <Link key={href} href={href} underline="none" sx={{ color: 'text.primary', fontWeight: 500, fontSize: '0.9375rem', '&:hover': { color: 'primary.main' } }}>
              {label}
            </Link>
          ))}
        </Box>
        <Button href={SHIPPER_URL} variant="contained" sx={{ ml: 'auto' }}>
          Book a truck
        </Button>
      </Container>
    </Box>
  );
}

function HeroMap() {
  return (
    <Box sx={{ position: 'relative', borderRadius: '28px', overflow: 'hidden', bgcolor: colors.surface, border: `1px solid ${colors.line}`, aspectRatio: `${MAP.width} / ${MAP.height}` }}>
      <Box component="svg" viewBox={`0 0 ${MAP.width} ${MAP.height}`} role="img" aria-label="Map of a trip from Obour Market to Alexandria Port" sx={{ display: 'block', width: '100%', height: '100%' }}>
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
        sx={{ position: 'absolute', left: { xs: 12, sm: 20 }, right: { xs: 12, sm: 'auto' }, bottom: { xs: 12, sm: 20 }, width: { sm: 300 }, p: 2 }}
        aria-hidden
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
          <LiveDot />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            On the road
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', ml: 'auto' }}>
            Arrives 16:40
          </Typography>
        </Box>
        <Typography sx={{ fontWeight: 700 }}>Obour Market to Alexandria Port</Typography>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mt: 1, px: 1.25, py: 1, borderRadius: '10px', bgcolor: colors.ice }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Cargo, allowed 2 to 8°C
          </Typography>
          <Typography sx={{ fontWeight: 700, color: colors.primaryDark }}>4.6°C</Typography>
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
          <Typography id="hero-title" component="h1" sx={{ fontSize: { xs: '2.5rem', sm: '3.25rem', md: '3.75rem' }, fontWeight: 750, letterSpacing: '-0.035em', lineHeight: 1.05, mb: 2.5 }}>
            Refrigerated trucks, on demand.
          </Typography>
          <Typography sx={{ fontSize: { xs: '1.125rem', md: '1.25rem' }, color: 'text.secondary', maxWidth: 480, mb: 4 }}>
            Book a reefer truck in minutes and see your cargo's temperature until it is delivered.
          </Typography>
          <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
            <Button href={SHIPPER_URL} variant="contained" size="large">
              Book a truck
            </Button>
            <Button href={DRIVER_URL} variant="outlined" size="large">
              Drive with us
            </Button>
          </Box>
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
      <Typography id={id} component="h2" sx={{ fontSize: { xs: '1.875rem', md: '2.25rem' }, fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.15 }}>
        {children}
      </Typography>
      {sub && (
        <Typography sx={{ color: 'text.secondary', mt: 1.5, fontSize: '1.0625rem' }}>
          {sub}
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
                  {title}
                </Typography>
                <Typography sx={{ color: 'text.secondary' }}>{text}</Typography>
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
      <Typography component="h3" sx={{ fontSize: '1.5rem', fontWeight: 700, letterSpacing: '-0.015em', mb: 2.5 }}>
        {title}
      </Typography>
      <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gap: 1.5, mb: 4 }}>
        {points.map((p) => (
          <Box component="li" key={p} sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
            <CheckRounded sx={{ color: 'primary.main', mt: '2px' }} fontSize="small" aria-hidden />
            <Typography>{p}</Typography>
          </Box>
        ))}
      </Box>
      <Button href={href} variant={variant} size="large" sx={{ mt: 'auto', alignSelf: 'flex-start' }}>
        {cta}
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
                'Frozen, chilled or cool, from one pallet to a full truck.',
                'A clear price in EGP before you book.',
                'Live temperature and a receipt with every delivery.',
              ]}
            />
            <Column
              title="For drivers"
              href={DRIVER_URL}
              cta="Drive with us"
              variant="outlined"
              points={[
                'Loads near you, with your pay shown up front.',
                'Go online when it suits you. Accept or decline in 20 seconds.',
                'Paid every Saturday for the week’s trips.',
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
          <SectionTitle id="cities-title" sub="Pickups and drop-offs across five regions.">
            Cities
          </SectionTitle>
          <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(5, 1fr)' }, gap: 2 }}>
            {CITIES.map(([name, towns]) => (
              <Box component="li" key={name} sx={{ bgcolor: 'background.paper', border: `1px solid ${colors.line}`, borderRadius: '18px', p: 2.5 }}>
                <Typography component="h3" variant="h4" sx={{ mb: 0.75 }}>
                  {name}
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {towns}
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
    <Box component="section" id="contact" aria-labelledby="contact-title" sx={{ py: { xs: 8, md: 12 }, scrollMarginTop: 64 }}>
      <Container maxWidth="lg">
        <FadeIn sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: { xs: 4, md: 6 } }}>
          <Box>
            <SectionTitle id="contact-title" sub="Questions about a load, a truck or a partnership.">
              Contact
            </SectionTitle>
            <Box sx={{ display: 'grid', gap: 1.5 }}>
              <Link href={`mailto:${CONTACT.email}`} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25, fontSize: '1.125rem' }}>
                <MailOutlineRounded aria-hidden />
                {CONTACT.email}
              </Link>
              <Link href={CONTACT.phoneHref} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25, fontSize: '1.125rem' }}>
                <CallOutlined aria-hidden />
                {CONTACT.phone}
              </Link>
            </Box>
          </Box>
          <Box sx={{ bgcolor: colors.ice, borderRadius: '24px', p: { xs: 3, md: 4 } }}>
            <Typography component="h3" sx={{ fontSize: '1.5rem', fontWeight: 700, mb: 1 }}>
              Get the app
            </Typography>
            <Typography sx={{ color: 'text.secondary', mb: 3 }}>
              Open it on your phone, then choose Add to Home Screen in your browser. No store download needed.
            </Typography>
            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
              <Button href={SHIPPER_URL} variant="contained" size="large">
                Shipper app
              </Button>
              <Button href={DRIVER_URL} variant="outlined" size="large" sx={{ bgcolor: 'background.paper' }}>
                Driver app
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
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          © {new Date().getFullYear()} Frostride. Refrigerated trucks on demand in Egypt.
        </Typography>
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
        <Contact />
      </Box>
      <Footer />
    </>
  );
}
