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
import { loadConfig } from '../src/config.js';

const { values } = parseArgs({ options: { to: { type: 'string' } } });
if (!values.to) {
  console.error('Usage: npm run backup -- --to /path/to/backups');
  process.exit(1);
}
const config = loadConfig({ ...process.env, SMS_PROVIDER: process.env.SMS_PROVIDER || 'console', NODE_ENV: 'backup' });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const target = path.resolve(values.to, `frostride-${stamp}`);
mkdirSync(target, { recursive: true });

const db = new DatabaseSync(path.join(config.dataDir, 'frostride.db'));
db.prepare('VACUUM INTO ?').run(path.join(target, 'frostride.db'));
db.close();
cpSync(path.join(config.dataDir, 'uploads'), path.join(target, 'uploads'), { recursive: true });
console.log(`Backup written to ${target}`);
