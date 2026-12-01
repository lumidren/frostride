// Puts the server-rendered page and its critical CSS into dist/index.html,
// so the site shows its content before any JavaScript runs.

import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const { render } = await import(pathToFileURL(here('./dist-ssr/entry-server.js')).href);

const { html, styles } = render();
const file = here('./dist/index.html');
const page = readFileSync(file, 'utf8');
if (!page.includes('<div id="root"></div>')) throw new Error('dist/index.html has no empty #root to fill');

writeFileSync(file, page.replace('</head>', `${styles}\n  </head>`).replace('<div id="root"></div>', `<div id="root">${html}</div>`));
rmSync(here('./dist-ssr'), { recursive: true, force: true });
console.log(`prerendered dist/index.html (${Math.round(html.length / 1024)} KB of HTML)`);
