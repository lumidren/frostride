// Photos and documents. Stored on disk under DATA_DIR/uploads; served only
// through short-lived signed links, since <img> tags cannot send cookies.
// Only JPEG is accepted (the apps always send JPEG), and metadata segments
// such as EXIF (which can hold GPS position and device details) are removed.

import { createReadStream, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { bad, HttpError, sendFile } from './http.js';

const MAX_BYTES = 3 * 1024 * 1024;
const LINK_TTL = 2 * 3_600_000;

// Segments kept: APP0 (JFIF), APP2 (colour profile), APP14 (Adobe colour transform) and image data.
const DROP = (m) => m === 0xe1 || (m >= 0xe3 && m <= 0xed) || m === 0xef || m === 0xfe;

/** Returns the JPEG without metadata segments, or null when it is not a well-formed JPEG. */
export function stripJpeg(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  const out = [buf.subarray(0, 2)];
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) return null;
    let j = i;
    while (j < buf.length && buf[j] === 0xff) j++;
    const marker = buf[j];
    if (marker === undefined) return null;
    if (marker === 0xd9) return null; // end of image before any image data
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(buf.subarray(i, j + 1));
      i = j + 1;
      continue;
    }
    if (j + 2 >= buf.length) return null;
    const len = buf.readUInt16BE(j + 1);
    const end = j + 1 + len;
    if (len < 2 || end > buf.length) return null;
    if (marker === 0xda) {
      // Start of scan: the rest is image data up to the end marker.
      out.push(buf.subarray(i));
      return Buffer.concat(out);
    }
    if (!DROP(marker)) out.push(buf.subarray(i, end));
    i = end;
  }
  return null;
}

export function createFiles({ db, config, hmac }) {
  const dir = path.join(config.dataDir, 'uploads');
  const onDisk = config.dataDir !== ':memory:';
  if (onDisk) mkdirSync(dir, { recursive: true });

  /** Checks a data: URL photo without storing anything. */
  function check(dataUrl) {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl ?? ''));
    if (!m) throw bad('bad_image', 'Add a photo (JPEG).');
    const raw = Buffer.from(m[1], 'base64');
    if (raw.length < 100) throw bad('bad_image', 'That photo is empty.');
    if (raw.length > MAX_BYTES) throw bad('too_large', 'That photo is too large.');
    const bytes = stripJpeg(raw);
    if (!bytes) throw bad('bad_image', 'That file is not a photo.');
    return { bytes, mime: 'image/jpeg' };
  }

  /** Writes a checked photo and records it. Returns the file id. */
  function store(img, { ownerId, kind }) {
    const id = randomUUID();
    const name = `${id}.jpg`;
    if (onDisk) writeFileSync(path.join(dir, name), img.bytes);
    db.run('INSERT INTO files (id, owner_id, kind, mime, size, path, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', id, ownerId, kind, img.mime, img.bytes.length, name, Date.now());
    return id;
  }

  const saveImage = (dataUrl, meta) => store(check(dataUrl), meta);

  /** Removes photos whose database work was rolled back. */
  function discard(ids) {
    for (const id of ids) {
      db.run('DELETE FROM files WHERE id = ?', id);
      if (onDisk) rmSync(path.join(dir, `${id}.jpg`), { force: true });
    }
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
    if (!stat.isFile()) throw new HttpError(404, 'not_found', 'File not found.');
    res.writeHead(200, {
      'Content-Type': row.mime,
      'Content-Length': stat.size,
      'Cache-Control': 'private, max-age=3600',
      'Content-Disposition': 'inline',
    });
    sendFile(file, res);
  }

  return { check, store, saveImage, discard, link, serve };
}
