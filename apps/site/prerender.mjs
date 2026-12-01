// Finishes the built site in dist/:
// - puts the server-rendered page and its critical CSS into index.html, so the
//   page is complete before anything else loads;
// - drops the JavaScript: the page has no state and every button is a link, so
//   it works the same without React (about 110 KB gzipped saved per visit);
// - adds the search data (Organization, FAQPage, and LocalBusiness when the
//   company address is set), robots.txt and, when the site's address is known,
//   the canonical link, share image tags and sitemap.xml.
// The site's address comes from VITE_SITE_URL or PUBLIC_URL (the repository's
// .env, or the environment). Without it those tags are left out, never guessed.

import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
if (existsSync(here('../../.env'))) process.loadEnvFile(here('../../.env'));
const siteUrl = (process.env.VITE_SITE_URL || process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
const site = /^https?:\/\/[^/\s]+$/.test(siteUrl) ? siteUrl : '';

const { render, QUESTIONS, CONTACT, COMPANY } = await import(pathToFileURL(here('./dist-ssr/entry-server.js')).href);
const { html, styles } = render();

const TITLE = 'Frostride · Refrigerated trucks on demand in Egypt';
const DESCRIPTION = 'Book a refrigerated truck in Egypt for chilled or frozen cargo. See the price before you book, follow the truck live, and get the temperature on the receipt.';
const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// JSON inside <script>: keep "</script>" and friends from closing the tag.
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

const organization = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: COMPANY.name || 'Frostride',
  alternateName: 'Frostride',
  description: DESCRIPTION,
  areaServed: { '@type': 'Country', name: 'Egypt' },
  ...(site && { url: `${site}/`, logo: `${site}/apple-touch-icon.png` }),
  ...((CONTACT.email || CONTACT.phone) && {
    contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', areaServed: 'EG', availableLanguage: ['ar', 'en'], ...(CONTACT.email && { email: CONTACT.email }), ...(CONTACT.phone && { telephone: CONTACT.phone }) },
  }),
};
const data = [organization];
// LocalBusiness only with a real address: a business listing without one would be invented.
if (COMPANY.address) {
  data.push({
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: COMPANY.name || 'Frostride',
    description: DESCRIPTION,
    address: COMPANY.address,
    areaServed: { '@type': 'Country', name: 'Egypt' },
    ...(site && { url: `${site}/`, image: `${site}/og-image.png` }),
    ...(CONTACT.phone && { telephone: CONTACT.phone }),
    ...(CONTACT.email && { email: CONTACT.email }),
  });
}
data.push({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: QUESTIONS.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});

const head = [
  ...(site
    ? [
        `<link rel="canonical" href="${attr(site)}/" />`,
        `<meta property="og:url" content="${attr(site)}/" />`,
        `<meta property="og:image" content="${attr(site)}/og-image.png" />`,
        '<meta property="og:image:width" content="1200" />',
        '<meta property="og:image:height" content="630" />',
        `<meta property="og:image:alt" content="${attr(TITLE)}" />`,
        `<meta name="twitter:image" content="${attr(site)}/og-image.png" />`,
      ]
    : []),
  ...data.map((d) => `<script type="application/ld+json">${json(d)}</script>`),
].join('\n    ');

const file = here('./dist/index.html');
let page = readFileSync(file, 'utf8');
if (!page.includes('<div id="root"></div>')) throw new Error('dist/index.html has no empty #root to fill');
page = page
  .replace('</head>', `    ${head}\n${styles}\n  </head>`)
  .replace('<div id="root"></div>', `<div id="root">${html}</div>`)
  // No JavaScript in the finished page (see the top of this file).
  .replace(/\s*<script type="module"[^>]*><\/script>/g, '')
  .replace(/\s*<link rel="modulepreload"[^>]*>/g, '');
if (/<script(?![^>]*application\/ld\+json)/.test(page)) throw new Error('a script is still in dist/index.html');
writeFileSync(file, page);
for (const f of readdirSync(here('./dist/assets'))) if (f.endsWith('.js')) rmSync(here(`./dist/assets/${f}`));

writeFileSync(
  here('./dist/robots.txt'),
  ['User-agent: *', 'Disallow: /api/', 'Disallow: /admin/', ...(site ? [`Sitemap: ${site}/sitemap.xml`] : []), ''].join('\n'),
);
if (site) {
  writeFileSync(
    here('./dist/sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${attr(site)}/</loc></url>\n</urlset>\n`,
  );
}
rmSync(here('./dist-ssr'), { recursive: true, force: true });
console.log(`prerendered dist/index.html (${Math.round(html.length / 1024)} KB of HTML, no JavaScript)${site ? `, sitemap for ${site}` : ', no site address: canonical, share image tags and sitemap left out'}`);
