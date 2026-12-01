// Sign in: SMS codes for shippers and drivers, email and password for the team.
// Sessions are random tokens in HttpOnly cookies; only their hashes are stored.

import { createHash, createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual, randomUUID } from 'node:crypto';
import { isValidPhone, normalizePhone } from '@frostride/data/format';
import { HttpError, bad, cookie, parseCookies } from './http.js';

const CODE_TTL = 5 * 60_000;
const CODE_ATTEMPTS = 5;
const SIGNUP_TTL = 30 * 60_000;
const SESSION_TTL = { shipper: 60 * 86_400_000, driver: 60 * 86_400_000, admin: 12 * 3_600_000 };
const COOKIE = { shipper: 'fr_shipper', driver: 'fr_driver', admin: 'fr_admin' };

const sha256 = (s) => createHash('sha256').update(s).digest('hex');

export function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password, stored) {
  if (!stored?.startsWith('scrypt$')) return false;
  const [, n, salt, hash] = stored.split('$');
  const expected = Buffer.from(hash, 'base64');
  const actual = scryptSync(password, Buffer.from(salt, 'base64'), expected.length, { N: Number(n), r: 8, p: 1 });
  return timingSafeEqual(actual, expected);
}

export function createAuth({ db, config, sms, limiter }) {
  const hmac = (s) => createHmac('sha256', config.secret).update(s).digest('base64url');

  function sign(payload) {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return `${body}.${hmac(body)}`;
  }

  function unsign(token) {
    const [body, mac] = String(token ?? '').split('.');
    if (!body || !mac) return null;
    const expected = hmac(body);
    if (mac.length !== expected.length || !timingSafeEqual(Buffer.from(mac), Buffer.from(expected))) return null;
    try {
      return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    } catch {
      return null;
    }
  }

  function cleanPhone(input) {
    if (!isValidPhone(input)) throw bad('bad_phone', 'Enter an Egyptian mobile number, like 010 1234 5678.');
    return normalizePhone(input);
  }

  async function requestCode(role, phoneInput, ip) {
    const phone = cleanPhone(phoneInput);
    limiter.check(`otp:ip:${ip}`, 20, 3_600_000);
    limiter.check(`otp:phone:${phone}:min`, 1, 45_000, 'We just sent a code. Wait a moment before asking for another.');
    limiter.check(`otp:phone:${phone}:hour`, 6, 3_600_000);
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const now = Date.now();
    db.run(
      `INSERT INTO otp_codes (role, phone, code_hash, attempts, expires_at, created_at) VALUES (?, ?, ?, 0, ?, ?)
       ON CONFLICT (role, phone) DO UPDATE SET code_hash = excluded.code_hash, attempts = 0, expires_at = excluded.expires_at, created_at = excluded.created_at`,
      role,
      phone,
      hmac(`${role}|${phone}|${code}`),
      now + CODE_TTL,
      now,
    );
    try {
      await sms.send(phone, `${code} is your Frostride code. It expires in 5 minutes.`);
    } catch (err) {
      db.run('DELETE FROM otp_codes WHERE role = ? AND phone = ?', role, phone);
      throw new HttpError(502, 'sms_failed', 'We could not send the text. Check the number and try again.', { cause: err });
    }
    return { phone };
  }

  /** Returns { user } for a known number or { isNew, signupToken } for a new one. */
  function verifyCode(role, phoneInput, code) {
    const phone = cleanPhone(phoneInput);
    if (!/^\d{6}$/.test(String(code ?? ''))) throw bad('bad_code', 'Enter the 6-digit code.');
    const row = db.one('SELECT * FROM otp_codes WHERE role = ? AND phone = ?', role, phone);
    if (!row || row.expires_at < Date.now()) throw bad('code_expired', 'That code has expired. Ask for a new one.');
    if (row.attempts >= CODE_ATTEMPTS) throw bad('code_locked', 'Too many wrong codes. Ask for a new one.');
    const expected = Buffer.from(row.code_hash);
    const actual = Buffer.from(hmac(`${role}|${phone}|${code}`));
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      db.run('UPDATE otp_codes SET attempts = attempts + 1 WHERE role = ? AND phone = ?', role, phone);
      throw bad('wrong_code', 'That code is not right. Check the text and try again.');
    }
    db.run('DELETE FROM otp_codes WHERE role = ? AND phone = ?', role, phone);
    const user = db.one('SELECT * FROM users WHERE role = ? AND phone = ?', role, phone);
    if (user) {
      if (user.disabled) throw new HttpError(403, 'disabled', 'This account is closed. Call Frostride support.');
      return { user };
    }
    return { isNew: true, signupToken: sign({ role, phone, exp: Date.now() + SIGNUP_TTL }) };
  }

  function phoneFromSignup(role, token) {
    const p = unsign(token);
    if (!p || p.role !== role || p.exp < Date.now()) throw bad('signup_expired', 'Your sign-up took too long. Start again with your number.');
    return p.phone;
  }

  function adminLogin(emailInput, password, ip) {
    const email = String(emailInput ?? '').trim().toLowerCase();
    limiter.check(`login:ip:${ip}`, 10, 15 * 60_000);
    limiter.check(`login:email:${email}`, 5, 15 * 60_000);
    const user = db.one("SELECT * FROM users WHERE role = 'admin' AND email = ?", email);
    const ok = user && !user.disabled && verifyPassword(String(password ?? ''), user.password_hash);
    if (!ok) throw new HttpError(401, 'bad_login', 'That email and password do not match.');
    limiter.reset(`login:email:${email}`);
    return user;
  }

  function startSession(res, user, role, req) {
    const token = randomBytes(32).toString('base64url');
    const now = Date.now();
    db.run(
      'INSERT INTO sessions (token_hash, user_id, role, created_at, expires_at, last_used_at, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)',
      sha256(token),
      user.id,
      role,
      now,
      now + SESSION_TTL[role],
      now,
      String(req.headers['user-agent'] ?? '').slice(0, 200),
    );
    res.setHeader('Set-Cookie', cookie(COOKIE[role], token, { path: `/api/${role}`, maxAge: SESSION_TTL[role] / 1000, secure: config.secureCookies }));
  }

  function sessionUser(req, role) {
    const token = parseCookies(req.headers.cookie)[COOKIE[role]];
    if (!token) return null;
    const hash = sha256(token);
    const row = db.one(
      'SELECT s.expires_at, s.last_used_at, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.role = ?',
      hash,
      role,
    );
    if (!row || row.expires_at < Date.now() || row.disabled) return null;
    const now = Date.now();
    // Sliding expiry for the phone apps, refreshed at most hourly.
    if (role !== 'admin' && now - row.last_used_at > 3_600_000) {
      db.run('UPDATE sessions SET last_used_at = ?, expires_at = ? WHERE token_hash = ?', now, now + SESSION_TTL[role], hash);
    }
    const { expires_at, last_used_at, password_hash, ...user } = row;
    return user;
  }

  function endSession(req, res, role) {
    const token = parseCookies(req.headers.cookie)[COOKIE[role]];
    if (token) db.run('DELETE FROM sessions WHERE token_hash = ?', sha256(token));
    res.setHeader('Set-Cookie', cookie(COOKIE[role], '', { path: `/api/${role}`, maxAge: 0, secure: config.secureCookies }));
  }

  function endAllSessions(userId) {
    db.run('DELETE FROM sessions WHERE user_id = ?', userId);
  }

  function createUser({ role, phone = null, email = null, name, passwordHash = null }) {
    const id = randomUUID();
    db.run(
      'INSERT INTO users (id, role, phone, email, name, password_hash, disabled, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)',
      id,
      role,
      phone,
      email,
      name,
      passwordHash,
      Date.now(),
    );
    return db.one('SELECT * FROM users WHERE id = ?', id);
  }

  setInterval(() => {
    const now = Date.now();
    db.run('DELETE FROM sessions WHERE expires_at < ?', now);
    db.run('DELETE FROM otp_codes WHERE expires_at < ?', now - 3_600_000);
  }, 3_600_000).unref();

  return { requestCode, verifyCode, phoneFromSignup, adminLogin, startSession, sessionUser, endSession, endAllSessions, createUser, sign, unsign, hmac };
}
