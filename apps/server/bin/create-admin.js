#!/usr/bin/env node
// Creates a team account for the admin panel, or resets its password.
//   npm run admin:create -- --email ops@example.com --name "Operations"
// Prints a new random password unless --password is given (12 characters or more).

import { randomBytes } from 'node:crypto';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { loadConfig } from '../src/config.js';
import { openDatabase } from '../src/db.js';
import { hashPassword } from '../src/auth.js';

const { values } = parseArgs({ options: { email: { type: 'string' }, name: { type: 'string' }, password: { type: 'string' } } });
const email = String(values.email ?? '').trim().toLowerCase();
if (!/^\S+@\S+\.\S+$/.test(email)) {
  console.error('Usage: npm run admin:create -- --email you@example.com --name "Your Name" [--password ...]');
  process.exit(1);
}
const password = values.password ?? randomBytes(12).toString('base64url');
if (password.length < 12) {
  console.error('Use a password of at least 12 characters.');
  process.exit(1);
}

const config = loadConfig({ ...process.env, NODE_ENV: process.env.NODE_ENV === 'production' ? 'production' : 'development', SMS_PROVIDER: process.env.SMS_PROVIDER || 'console' });
const db = openDatabase(config.dataDir);
const existing = db.one("SELECT id FROM users WHERE role = 'admin' AND email = ?", email);
if (existing) {
  db.run('UPDATE users SET password_hash = ?, disabled = 0 WHERE id = ?', hashPassword(password), existing.id);
  db.run('DELETE FROM sessions WHERE user_id = ?', existing.id);
  console.log(`Password reset for ${email}.`);
} else {
  db.run(
    "INSERT INTO users (id, role, email, name, password_hash, disabled, created_at) VALUES (?, 'admin', ?, ?, ?, 0, ?)",
    randomUUID(),
    email,
    String(values.name ?? email.split('@')[0]).slice(0, 80),
    hashPassword(password),
    Date.now(),
  );
  console.log(`Admin account created for ${email}.`);
}
if (!values.password) console.log(`Password: ${password}\nStore it in a password manager now; it is not shown again.`);
db.close();
