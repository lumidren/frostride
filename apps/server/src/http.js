// Minimal HTTP toolkit: routing, JSON bodies, cookies, errors, static files.

import { createReadStream, statSync } from 'node:fs';
import path from 'node:path';

import { t } from '@frostride/data/i18n';

/**
 * An answer other than 200. `message` is English and is the key of its translation
 * (apps/server/src/ar.js): the error handler sends it in the language of the request.
 * Values go in as {name} with `vars` ({ price: () => formatEGP(n) }: a function is
 * called in the language of the answer).
 */
export class HttpError extends Error {
  constructor(status, code, message, extra = {}) {
    const { vars, ...rest } = extra;
    super(fill(message, vars));
    this.status = status;
    this.code = code;
    this.template = message;
    this.vars = vars;
    Object.assign(this, rest);
  }

  /** The message in the current language (withLang). */
  localMessage() {
    return t(this.template, values(this.vars));
  }
}

function values(vars) {
  if (!vars) return undefined;
  return Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, typeof v === 'function' ? v() : v]));
}

function fill(message, vars) {
  const v = values(vars);
  return v ? message.replace(/\{(\w+)\}/g, (all, k) => (k in v ? String(v[k]) : all)) : message;
}

/** The language the app asked for: its requests say exactly 'ar' or 'en'. Anything else is null. */
export function requestLang(req) {
  const v = req.headers['accept-language'];
  return v === 'ar' || v === 'en' ? v : null;
}

export const bad = (code, message, extra) => new HttpError(400, code, message, extra);

/** decodeURIComponent that answers 400 instead of throwing on bad input. */
export function decode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    throw bad('bad_url', 'The address could not be read.');
  }
}

export function createRouter() {
  const routes = [];
  const add = (method, pattern, handler, opts = {}) => {
    const keys = [];
    const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => (keys.push(k), '([^/]+)'))}$`);
    routes.push({ method, re, keys, handler, opts });
  };
  return {
    get: (p, h, o) => add('GET', p, h, o),
    post: (p, h, o) => add('POST', p, h, o),
    match(method, pathname) {
      let pathMatched = false;
      for (const r of routes) {
        const m = r.re.exec(pathname);
        if (!m) continue;
        pathMatched = true;
        if (r.method !== method) continue;
        const params = {};
        r.keys.forEach((k, i) => (params[k] = decode(m[i + 1])));
        return { handler: r.handler, params, opts: r.opts };
      }
      return pathMatched ? { methodNotAllowed: true } : null;
    },
  };
}

export const SMALL_BODY = 64 * 1024;
export const UPLOAD_BODY = 8 * 1024 * 1024;

export async function readJson(req, limit = SMALL_BODY) {
  const hasBody = Number(req.headers['content-length'] || 0) > 0 || Boolean(req.headers['transfer-encoding']);
  if (!hasBody) return {};
  const type = req.headers['content-type'] || '';
  if (!type.startsWith('application/json')) throw new HttpError(415, 'json_only', 'Send JSON.');
  if (Number(req.headers['content-length'] || 0) > limit) throw new HttpError(413, 'too_large', 'That upload is too large.');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'too_large', 'That upload is too large.');
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('not an object');
    return value;
  } catch {
    throw bad('bad_json', 'The request could not be read.');
  }
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    try {
      out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      // A broken cookie is ignored, not an error.
    }
  }
  return out;
}

export function cookie(name, value, { path: p = '/', maxAge, secure, httpOnly = true, sameSite = 'Strict' } = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${p}`, `SameSite=${sameSite}`];
  if (maxAge != null) parts.push(`Max-Age=${Math.floor(maxAge)}`);
  if (httpOnly) parts.push('HttpOnly');
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function sendJson(res, status, body, headers = {}) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(data);
}

const PRIVATE_PEER = /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd][0-9a-f]{2}:|fe80:)/i;

function plainIp(ip) {
  return String(ip ?? '').trim().replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, '');
}

/**
 * The caller's address. X-Forwarded-For is used only when `trustedHops` proxies
 * are configured AND the connection itself comes from a private address (the
 * proxy). Each proxy appends the address it saw, so the client is the entry
 * `trustedHops` places from the right; anything a client wrote further left is ignored.
 */
export function clientIp(req, trustedHops) {
  const peer = plainIp(req.socket.remoteAddress) || 'unknown';
  if (!trustedHops || !PRIVATE_PEER.test(peer)) return peer;
  const fwd = String(req.headers['x-forwarded-for'] ?? '')
    .split(',')
    .map(plainIp)
    .filter(Boolean);
  const ip = fwd[fwd.length - trustedHops];
  return ip && /^[0-9a-f:.]{2,45}$/i.test(ip) ? ip : peer;
}

/** Rate-limit key for an address: IPv4 as is, IPv6 grouped by its /64 network. */
export function ipKey(ip) {
  const s = plainIp(ip);
  if (!s.includes(':')) return s.slice(0, 45);
  const [head, tail = ''] = s.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const full = s.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
  return `${full.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

export function securityHeaders(res, { imgHosts, https }) {
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' data: blob: ${imgHosts}`,
      "font-src 'self'",
      "connect-src 'self'",
      "manifest-src 'self'",
      "worker-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join('; '),
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY'); // for browsers older than CSP frame-ancestors
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self), camera=(self), microphone=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  if (https) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

/**
 * Serves built apps. `mounts` maps a URL prefix ('/shipper/') to a folder.
 * Hashed files under assets/ are cached for a year; everything else revalidates.
 */
export function serveStatic(req, res, pathname, mounts) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false;
  const mount = mounts.find((m) => pathname === m.prefix.slice(0, -1) || pathname.startsWith(m.prefix));
  if (!mount) return false;
  if (pathname === mount.prefix.slice(0, -1) && mount.prefix !== '/') {
    res.writeHead(301, { Location: mount.prefix });
    res.end();
    return true;
  }
  let rel;
  try {
    rel = decodeURIComponent(pathname.slice(mount.prefix.length));
  } catch {
    return false;
  }
  if (!rel || rel.endsWith('/')) rel += 'index.html';
  const file = path.resolve(mount.dir, rel);
  if (!file.startsWith(path.resolve(mount.dir) + path.sep)) return false;
  let stat;
  try {
    stat = statSync(file);
  } catch {
    return false;
  }
  // A folder with a page of its own (the site's /ar): send the browser to /ar/, where
  // the page's relative links work. Only for a path on this site, never //another.host.
  if (stat.isDirectory() && !pathname.startsWith('//') && !pathname.endsWith('/')) {
    try {
      if (statSync(path.join(file, 'index.html')).isFile()) {
        res.writeHead(301, { Location: `${pathname}/` });
        res.end();
        return true;
      }
    } catch {
      return false;
    }
  }
  if (!stat.isFile()) return false;
  const ext = path.extname(file).toLowerCase();
  const immutable = rel.startsWith('assets/');
  res.writeHead(200, {
    'Content-Type': TYPES[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    'Last-Modified': stat.mtime.toUTCString(),
  });
  if (req.method === 'HEAD') res.end();
  else sendFile(file, res);
  return true;
}

/** Streams a file whose headers were already written. A read error ends the reply instead of the process. */
export function sendFile(file, res) {
  const stream = createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}
