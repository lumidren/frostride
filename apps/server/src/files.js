// Photos and documents. Stored on disk under DATA_DIR/uploads; served only
// through short-lived signed links, since <img> tags cannot send cookies.

import { createReadStream, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { bad, HttpError } from './http.js';

const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_BYTES = 3 * 1024 * 1024;
const LINK_TTL = 2 * 3_600_000;

export function createFiles({ db, config, hmac }) {
  const dir = path.join(config.dataDir, 'uploads');
  if (config.dataDir !== ':memory:') mkdirSync(dir, { recursive: true });

  /** Saves a data: URL image. Returns the file id. */
  function saveImage(dataUrl, { ownerId, kind }) {
    const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl ?? ''));
    if (!m) throw bad('bad_image', 'Add a photo (JPEG, PNG or WebP).');
    const bytes = Buffer.from(m[2], 'base64');
    if (bytes.length < 100) throw bad('bad_image', 'That photo is empty.');
    if (bytes.length > MAX_BYTES) throw bad('too_large', 'That photo is too large.');
    const magic = bytes.subarray(0, 4).toString('hex');
    const looksRight = magic.startsWith('ffd8ff') || magic === '89504e47' || bytes.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!looksRight) throw bad('bad_image', 'That file is not a photo.');
    const id = randomUUID();
    const name = `${id}.${TYPES[m[1]]}`;
    if (config.dataDir !== ':memory:') writeFileSync(path.join(dir, name), bytes);
    db.run('INSERT INTO files (id, owner_id, kind, mime, size, path, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', id, ownerId, kind, m[1], bytes.length, name, Date.now());
    return id;
  }

  function link(fileId) {
    if (!fileId) return null;
    const exp = Date.now() + LINK_TTL;
    return `/api/files/${fileId}?exp=${exp}&sig=${hmac(`file|${fileId}|${exp}`)}`;
  }

  function serve(res, fileId, query) {
    const exp = Number(query.get('exp'));
    const sig = String(query.get('sig') ?? '');
    const expected = hmac(`file|${fileId}|${exp}`);
    if (!exp || exp < Date.now() || sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      throw new HttpError(403, 'link_expired', 'This link has expired.');
    }
    const row = db.one('SELECT * FROM files WHERE id = ?', fileId);
    if (!row) throw new HttpError(404, 'not_found', 'File not found.');
    const file = path.join(dir, row.path);
    let stat;
    try {
      stat = statSync(file);
    } catch {
      throw new HttpError(404, 'not_found', 'File not found.');
    }
    res.writeHead(200, {
      'Content-Type': row.mime,
      'Content-Length': stat.size,
      'Cache-Control': 'private, max-age=3600',
      'Content-Disposition': 'inline',
    });
    createReadStream(file).pipe(res);
  }

  return { saveImage, link, serve };
}
