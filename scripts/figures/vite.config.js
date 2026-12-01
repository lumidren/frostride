// Renders the Mermaid diagrams in docs/*.md to docs/figures/*.svg and *.png.
//   npm run figures   then open http://localhost:5310 and wait for "done".
// A small dev-only endpoint writes the files the page sends back.

import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const docs = path.join(root, 'docs');
const out = path.join(docs, 'figures');

function diagrams() {
  const list = [];
  for (const file of readdirSync(docs).filter((f) => f.endsWith('.md'))) {
    const text = readFileSync(path.join(docs, file), 'utf8');
    const re = /```mermaid\n([\s\S]*?)```/g;
    let m;
    let i = 0;
    while ((m = re.exec(text))) list.push({ name: `${file.replace(/\.md$/, '').toLowerCase()}-${++i}`, code: m[1] });
  }
  return list;
}

export default {
  root: fileURLToPath(new URL('.', import.meta.url)),
  server: { port: 5310, strictPort: true, fs: { allow: [root] } },
  plugins: [
    {
      name: 'figures',
      configureServer(server) {
        server.middlewares.use('/diagrams.json', (_req, res) => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(diagrams()));
        });
        server.middlewares.use('/save', (req, res) => {
          let body = '';
          req.on('data', (c) => (body += c));
          req.on('end', () => {
            const { name, svg, png } = JSON.parse(body);
            if (!/^[a-z0-9-]+$/.test(name)) return res.writeHead(400).end();
            mkdirSync(out, { recursive: true });
            writeFileSync(path.join(out, `${name}.svg`), svg);
            writeFileSync(path.join(out, `${name}.png`), Buffer.from(png.split(',')[1], 'base64'));
            res.writeHead(204).end();
          });
        });
      },
    },
  ],
};
