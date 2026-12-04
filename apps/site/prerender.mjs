// Finishes the built site in dist/, in two languages: English at / (dist/index.html) and
// Arabic, right to left, at /ar/ (dist/ar/index.html), linked both ways (hreflang):
// - puts the server-rendered page and its critical CSS into the page, so the page is
//   complete before anything else loads (the Arabic CSS is mirrored by the RTL cache);
// - drops the JavaScript: the page has no state and every button is a link, so
//   it works the same without React (about 110 KB gzipped saved per visit);
// - adds the search data (Organization, FAQPage, and LocalBusiness when the
//   company address is set) in the page's language, robots.txt and, when the site's
//   address is known, the canonical link, the hreflang links, share image tags and sitemap.xml.
// The site's address comes from VITE_SITE_URL or PUBLIC_URL (the repository's
// .env, or the environment). Without it those tags are left out, never guessed.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
if (existsSync(here('../../.env'))) process.loadEnvFile(here('../../.env'));
const siteUrl = (process.env.VITE_SITE_URL || process.env.PUBLIC_URL || '').trim().replace(/\/+$/, '');
// A host, and optionally a folder on it (GitHub Pages serves the site at /frostride).
const site = /^https?:\/\/[^/\s]+(\/[^\s?#]*)?$/.test(siteUrl) ? siteUrl : '';

const { render, CONTACT, COMPANY, PAGE } = await import(pathToFileURL(here('./dist-ssr/entry-server.js')).href);

const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// JSON inside <script>: keep "</script>" and friends from closing the tag.
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

const PAGES = [
  { lang: 'en', path: '/', file: './dist/index.html', locale: 'en_EG', html: '<html lang="en">' },
  { lang: 'ar', path: '/ar/', file: './dist/ar/index.html', locale: 'ar_EG', html: '<html lang="ar-EG" dir="rtl">' },
];
// Each page names every language version, and English as the default for everyone else.
// Only with the site's address: search engines (and Lighthouse) want absolute links here.
// Without it the pages still link each other through the language link in the header.
const alternates = site ? [...PAGES.map((p) => [p.lang, p.path]), ['x-default', '/']].map(([lang, path]) => `<link rel="alternate" hreflang="${lang}" href="${attr(site)}${path}" />`) : [];
// The Arabic page uses an Arabic share image once there is one (scripts/make-og-image.mjs draws the English one).
const shareImage = (lang) => (lang === 'ar' && existsSync(here('./public/og-image-ar.png')) ? 'og-image-ar.png' : 'og-image.png');

const template = readFileSync(here('./dist/index.html'), 'utf8');
if (!template.includes('<div id="root"></div>')) throw new Error('dist/index.html has no empty #root to fill');

/** Replaces every `from` in the page, and fails the build if there is none (index.html and content.js out of step). */
function swap(page, from, to) {
  if (!page.includes(from)) throw new Error(`dist/index.html has no "${from}" to replace`);
  return page.split(from).join(to);
}

for (const p of PAGES) {
  const { html, styles, page: text, questions, egypt } = render(p.lang);
  const url = site && `${site}${p.path}`;
  const others = PAGES.filter((o) => o !== p);

  const organization = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: COMPANY.name || 'Frostride',
    alternateName: p.lang === 'ar' ? ['Frostride', 'فروست رايد'] : 'Frostride',
    description: text.description,
    areaServed: { '@type': 'Country', name: egypt },
    ...(site && { url, logo: `${site}/apple-touch-icon.png` }),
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
      description: text.description,
      address: COMPANY.address,
      areaServed: { '@type': 'Country', name: egypt },
      ...(site && { url, image: `${site}/${shareImage(p.lang)}` }),
      ...(CONTACT.phone && { telephone: CONTACT.phone }),
      ...(CONTACT.email && { email: CONTACT.email }),
    });
  }
  data.push({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: questions.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  });

  const head = [
    ...(site
      ? [
          `<link rel="canonical" href="${attr(url)}" />`,
          `<meta property="og:url" content="${attr(url)}" />`,
          `<meta property="og:image" content="${attr(site)}/${shareImage(p.lang)}" />`,
          '<meta property="og:image:width" content="1200" />',
          '<meta property="og:image:height" content="630" />',
          `<meta property="og:image:alt" content="${attr(text.title)}" />`,
          `<meta name="twitter:image" content="${attr(site)}/${shareImage(p.lang)}" />`,
        ]
      : []),
    ...alternates,
    ...others.map((o) => `<meta property="og:locale:alternate" content="${o.locale}" />`),
    ...data.map((d) => `<script type="application/ld+json">${json(d)}</script>`),
  ].join('\n    ');

  let page = template;
  if (p.lang !== 'en') {
    // index.html is written in English: put this language's texts in its place.
    page = swap(page, '<html lang="en">', p.html);
    for (const key of ['title', 'description', 'share', 'noscript']) page = swap(page, attr(PAGE[key]), attr(text[key]));
    page = swap(page, '<meta property="og:locale" content="en_EG" />', `<meta property="og:locale" content="${p.locale}" />`);
    // One folder down: the icons and the built CSS and fonts are in the folder above.
    page = page.replace(/(href|src)="\.\//g, '$1="../');
  }
  page = page
    .replace('</head>', `    ${head}\n${styles}\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root">${html}</div>`)
    // No JavaScript in the finished page (see the top of this file).
    .replace(/\s*<script type="module"[^>]*><\/script>/g, '')
    .replace(/\s*<link rel="modulepreload"[^>]*>/g, '');
  if (/<script(?![^>]*application\/ld\+json)/.test(page)) throw new Error(`a script is still in ${p.file}`);
  mkdirSync(here(p.file.replace(/[^/]+$/, '')), { recursive: true });
  writeFileSync(here(p.file), page);
  console.log(`prerendered ${p.file.slice(2)} (${p.lang}, ${Math.round(html.length / 1024)} KB of HTML, no JavaScript)`);
}
for (const f of readdirSync(here('./dist/assets'))) if (f.endsWith('.js')) rmSync(here(`./dist/assets/${f}`));

writeFileSync(
  here('./dist/robots.txt'),
  ['User-agent: *', 'Disallow: /api/', 'Disallow: /admin/', ...(site ? [`Sitemap: ${site}/sitemap.xml`] : []), ''].join('\n'),
);
if (site) {
  writeFileSync(
    here('./dist/sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PAGES.map((p) => `  <url><loc>${attr(site)}${p.path}</loc></url>\n`).join('')}</urlset>\n`,
  );
}
rmSync(here('./dist-ssr'), { recursive: true, force: true });
console.log(site ? `sitemap for ${site}` : 'no site address: canonical, hreflang, share image tags and sitemap left out');
