#!/usr/bin/env node
// Creates a team account for the admin panel, or resets its password.
//   npm run admin:create -- --email ops@example.com --name "Operations"
// Prints a new random password and a two-step sign-in key for an
// authenticator app (Google Authenticator, Microsoft Authenticator, 1Password...).
// Passwords are never taken on the command line, where shell history would keep them.
//   --keep-mfa   reset the password but keep the existing authenticator key
//   --no-mfa     no authenticator key (only allowed when ADMIN_MFA=optional)

import { randomBytes, randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { loadConfig } from '../src/config.js';
import { openDatabase } from '../src/db.js';
import { hashPassword, newTotpSecret, totpUri } from '../src/auth.js';

const { values } = parseArgs({
  options: { email: { type: 'string' }, name: { type: 'string' }, 'keep-mfa': { type: 'boolean' }, 'no-mfa': { type: 'boolean' } },
});
const email = String(values.email ?? '').trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
  console.error('Usage: npm run admin:create -- --email you@example.com --name "Your Name" [--keep-mfa] [--no-mfa]');
  process.exit(1);
}

const config = loadConfig({ ...process.env, NODE_ENV: process.env.NODE_ENV === 'production' ? 'production' : 'development', SMS_PROVIDER: process.env.SMS_PROVIDER || 'console' });
if (values['no-mfa'] && config.adminMfa === 'required') {
  console.error('Two-step sign-in is required (ADMIN_MFA=required). Leave out --no-mfa.');
  process.exit(1);
}

const password = randomBytes(15).toString('base64url');
const db = openDatabase(config.dataDir);
const existing = db.one("SELECT id, totp_secret FROM users WHERE role = 'admin' AND email = ?", email);
const secret = values['no-mfa'] ? null : values['keep-mfa'] && existing?.totp_secret ? existing.totp_secret : newTotpSecret();

if (existing) {
  db.run('UPDATE users SET password_hash = ?, totp_secret = ?, totp_last_step = NULL, disabled = 0 WHERE id = ?', hashPassword(password), secret, existing.id);
  db.run('DELETE FROM sessions WHERE user_id = ?', existing.id);
  console.log(`Password reset for ${email}. Their open sessions were signed out.`);
} else {
  db.run(
    "INSERT INTO users (id, role, email, name, password_hash, totp_secret, disabled, created_at) VALUES (?, 'admin', ?, ?, ?, ?, 0, ?)",
    randomUUID(),
    email,
    String(values.name ?? email.split('@')[0]).slice(0, 80),
    hashPassword(password),
    secret,
    Date.now(),
  );
  console.log(`Admin account created for ${email}.`);
}
db.run("INSERT INTO audit_log (at, actor_id, action, target, data) VALUES (?, NULL, 'admin.credentials', ?, NULL)", Date.now(), email);
console.log(`\nPassword: ${password}`);
if (secret && !(values['keep-mfa'] && existing?.totp_secret === secret)) {
  console.log(`\nTwo-step sign-in key: ${secret.match(/.{1,4}/g).join(' ')}`);
  console.log('Add it in an authenticator app ("enter a setup key", time based), or open this link on the phone:');
  console.log(totpUri(secret, email));
}
console.log('\nGive these to the person directly and store them in a password manager. They are not shown again.');
db.close();
