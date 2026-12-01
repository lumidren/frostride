#!/usr/bin/env node
// Lets a customer sign in again after someone used up their sign-in codes or
// wrong-code tries for today. Run it when a shipper or driver calls and you have
// checked it is really them.
//   npm run sign-in:clear -- --phone 0100 123 4567
// Clears today's code count and wrong-code count for that number and writes an
// audit entry. The 45-second and hourly limits end by themselves within an hour.

import { parseArgs } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { isValidPhone, normalizePhone } from '@frostride/data/format';
import { dataDirFrom } from '../src/config.js';

const { values } = parseArgs({ options: { phone: { type: 'string' } } });
if (!values.phone || !isValidPhone(values.phone)) {
  console.error('Usage: npm run sign-in:clear -- --phone 0100 123 4567 (an Egyptian mobile number)');
  process.exit(1);
}
const phone = normalizePhone(values.phone);
const db = new DatabaseSync(path.join(dataDirFrom(process.env), 'frostride.db'));
db.exec('PRAGMA busy_timeout = 5000');
const since = Date.now() - 24 * 3_600_000;
const cleared = db.prepare("DELETE FROM sms_log WHERE phone = ? AND at > ? AND kind IN ('code', 'code:new', 'code:wrong')").run(phone, since).changes;
db.prepare('DELETE FROM otp_codes WHERE phone = ?').run(phone);
db.prepare('INSERT INTO audit_log (at, actor_id, action, target, data) VALUES (?, ?, ?, ?, ?)').run(Date.now(), 'command line', 'signin.limits_cleared', phone, JSON.stringify({ cleared }));
db.close();
console.log(`Cleared ${cleared} entries for ${phone}. They can ask for a new code now (within an hour if they asked many times in the last hour).`);
