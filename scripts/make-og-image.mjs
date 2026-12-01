// Draws the site's 1200 x 630 share image (apps/site/public/og-image.png) with
// Google Chrome over the DevTools protocol. No packages needed.
//   node scripts/make-og-image.mjs [path to chrome.exe or chrome]
// Run it again after changing the headline or the line under it.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = fileURLToPath(new URL('..', import.meta.url));
const out = path.join(repo, 'apps/site/public/og-image.png');
const chromePath = process.argv[2] || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
const { MAP } = await import(pathToFileURL(path.join(repo, 'apps/site/src/heroMap.js')).href);
const font = pathToFileURL(path.join(repo, 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2')).href;
const logo = `<svg viewBox="0 0 100 100" width="64" height="64"><rect width="100" height="100" rx="24" fill="#1565c0"/><g transform="translate(50 50) scale(0.82) translate(-50 -50)"><path d="M50 50L50 17M50 30L57.07 22.93M50 30L42.93 22.93M50 50L21.42 33.5M32.68 40L30.09 30.34M32.68 40L23.02 42.59M50 50L21.42 66.5M32.68 60L23.02 57.41M32.68 60L30.09 69.66M50 50L50 83M50 70L42.93 77.07M50 70L57.07 77.07M50 50L78.58 66.5M67.32 60L69.91 69.66M67.32 60L76.98 57.41M50 50L78.58 33.5M67.32 40L76.98 42.59M67.32 40L69.91 30.34" stroke="#fff" stroke-width="7.5" stroke-linecap="round" fill="none"/></g></svg>`;
const map = `<svg viewBox="0 0 ${MAP.width} ${MAP.height}" width="520" height="${Math.round((520 * MAP.height) / MAP.width)}">
  <g fill="none" stroke="#C9D6E5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${MAP.roads.map((d) => `<path d="${d}"/>`).join('')}</g>
  <path d="${MAP.route}" fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="${MAP.route}" fill="none" stroke="#42A5F5" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="${MAP.start[0]}" cy="${MAP.start[1]}" r="8" fill="#FFFFFF" stroke="#1565C0" stroke-width="5"/>
  <rect x="${MAP.end[0] - 9}" y="${MAP.end[1] - 9}" width="18" height="18" rx="5" fill="#0D47A1"/>
</svg>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Inter; src: url('${font}') format('woff2'); font-weight: 100 900; }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; font-family: Inter, sans-serif; color: #0B1F33; background: #FFFFFF; overflow: hidden; }
.wrap { display: grid; grid-template-columns: 600px 1fr; height: 100%; }
.left { padding: 72px 0 72px 80px; display: flex; flex-direction: column; }
.brand { display: flex; align-items: center; gap: 18px; font-weight: 700; font-size: 40px; letter-spacing: -0.02em; }
h1 { margin-top: auto; font-size: 68px; line-height: 1.04; font-weight: 750; letter-spacing: -0.035em; }
p { margin-top: 24px; font-size: 27px; line-height: 1.35; color: #536377; max-width: 500px; }
.right { background: #F5F8FC; border-left: 1px solid #DCE4EE; display: grid; place-items: center; }
.card { position: absolute; right: 64px; bottom: 64px; background: rgba(255,255,255,0.92); border: 1px solid #DCE4EE; border-radius: 18px; padding: 18px 22px; width: 400px; box-shadow: 0 8px 28px rgba(13,71,161,0.10); }
.row { display: flex; justify-content: space-between; align-items: baseline; margin-top: 10px; padding: 10px 14px; border-radius: 10px; background: #E3F2FD; font-size: 19px; color: #536377; }
.row b { color: #0D47A1; font-size: 22px; }
.title { font-weight: 700; font-size: 21px; }
</style></head><body><div class="wrap">
<div class="left"><div class="brand">${logo}Frostride</div><h1>Refrigerated trucks, on demand.</h1><p>Chilled and frozen cargo across Egypt, with the temperature on every receipt.</p></div>
<div class="right">${map}</div></div>
<div class="card"><div class="title">Obour Market to Alexandria Port</div><div class="row">Cargo, allowed 2 to 8°C <b>4.6°C</b></div></div>
</body></html>`;
const dir = mkdtempSync(path.join(tmpdir(), 'og-'));
const page = path.join(dir, 'og.html');
writeFileSync(page, html);

const port = 9800 + Math.floor(Math.random() * 100);
const chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}/profile`, '--no-first-run', '--allow-file-access-from-files', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
let target;
for (let i = 0; i < 50 && !target; i++) {
  await new Promise((r) => setTimeout(r, 200));
  try {
    target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0;
const pending = new Map();
const events = [];
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) (pending.get(m.id)(m), pending.delete(m.id));
  else events.forEach((f) => f(m));
});
const send = (method, params = {}) => new Promise((resolve) => (pending.set(++id, (m) => resolve(m.result)), ws.send(JSON.stringify({ id, method, params }))));
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
const loaded = new Promise((r) => events.push((m) => m.method === 'Page.loadEventFired' && r()));
await send('Page.navigate', { url: pathToFileURL(page).href });
await loaded;
await new Promise((r) => setTimeout(r, 600));
const shot = await send('Page.captureScreenshot', { format: 'png' });
writeFileSync(out, Buffer.from(shot.data, 'base64'));
ws.close();
chrome.kill();
console.log('wrote', out);
