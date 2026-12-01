// Development only. The shipper, driver and admin apps run on different ports,
// so the browser treats them as separate sites and BroadcastChannel cannot
// reach across them. This tiny relay forwards demo messages between them.
// It keeps no data: each tab still holds its own copy of the event log.
//
// Every app's dev server tries to host it on port 5399; the first one wins and
// the others retry in case that server stops.

import http from 'node:http';

const PORT = 5399;
const MAX_BODY = 2 * 1024 * 1024;
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

let server = null;
let retry = null;

function startRelay() {
  const clients = new Set();
  server = http.createServer((req, res) => {
    const origin = req.headers.origin;
    if (origin && !LOCAL_ORIGIN.test(origin)) {
      res.writeHead(403).end();
      return;
    }
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');

    if (req.method === 'GET' && req.url === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write('retry: 2000\n\n');
      clients.add(res);
      const ping = setInterval(() => res.write(': ping\n\n'), 20_000);
      req.on('close', () => {
        clearInterval(ping);
        clients.delete(res);
      });
      return;
    }

    if (req.method === 'POST' && req.url === '/publish') {
      let body = '';
      let size = 0;
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BODY) {
          res.writeHead(413).end();
          req.destroy();
          return;
        }
        body += chunk;
      });
      req.on('end', () => {
        if (res.writableEnded) return;
        try {
          JSON.parse(body);
        } catch {
          res.writeHead(400).end();
          return;
        }
        const line = `data: ${body.replace(/\n/g, ' ')}\n\n`;
        for (const c of clients) c.write(line);
        res.writeHead(204).end();
      });
      return;
    }

    res.writeHead(404).end();
  });

  server.on('error', (err) => {
    server = null;
    if (err.code === 'EADDRINUSE') {
      // Another app already hosts the relay. Try again later in case it stops.
      retry = setTimeout(startRelay, 4000);
      retry.unref?.();
    }
  });
  server.listen(PORT, '127.0.0.1');
}

export function frostrideRelay() {
  return {
    name: 'frostride-relay',
    apply: 'serve',
    configureServer(vite) {
      if (!server && !retry) startRelay();
      vite.httpServer?.on('close', () => {
        clearTimeout(retry);
        server?.close();
      });
    },
  };
}
