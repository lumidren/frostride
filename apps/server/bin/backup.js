#!/usr/bin/env node
// Consistent backup of the database (and a list of uploaded files) while the
// server keeps running.
//   npm run backup -- --to /backups/frostride
// Copies the database with VACUUM INTO, then the uploads folder. Keep backups
// off the server and test restoring them.

import { cpSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { dataDirFrom } from '../src/config.js';

const { values } = parseArgs({ options: { to: { type: 'string' } } });
if (!values.to) {
  console.error('Usage: npm run backup -- --to /path/to/backups');
  process.exit(1);
}
// Only the data folder is needed, so the backup runs with any settings file.
const dataDir = dataDirFrom(process.env);
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = path.resolve(values.to, `frostride-${stamp}`);
mkdirSync(target, { recursive: true, mode: 0o700 });

const db = new DatabaseSync(path.join(dataDir, 'frostride.db'), { readOnly: true });
db.prepare('VACUUM INTO ?').run(path.join(target, 'frostride.db'));
db.close();
cpSync(path.join(dataDir, 'uploads'), path.join(target, 'uploads'), { recursive: true });
console.log(`Backup written to ${target}`);
