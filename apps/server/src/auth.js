// Sign in: SMS codes for shippers and drivers, email, password and an
// authenticator code for the team. Sessions are random tokens in HttpOnly
// cookies; only their hashes are stored.

import { createHash, createHmac, randomBytes, randomInt, scrypt, scryptSync, timingSafeEqual, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { isValidPhone, normalizePhone } from '@frostride/data/format';
import { t, withLang } from '@frostride/data/i18n';
import { HttpError, bad, cookie, ipKey, parseCookies, requestLang } from './http.js';

const CODE_TTL = 5 * 60_000;
const CODE_ATTEMPTS = 5;
const CODES_PER_PHONE_DAY = 10;
// Wrong codes per number per day, across codes: guessing does not grow with the
// number of codes asked for.
const WRONG_CODES_PER_PHONE_DAY = 10;
const SIGNUP_TTL = 30 * 60_000;
const SESSION_TTL = { shipper: 60 * 86_400_000, driver: 60 * 86_400_000, admin: 12 * 3_600_000 };
// However often it is used, a session ends this long after sign-in, so a copied
// token does not live for ever.
const SESSION_MAX_AGE = { shipper: 90 * 86_400_000, driver: 90 * 86_400_000, admin: 12 * 3_600_000 };
const COOKIE = { shipper: 'fr_shipper', driver: 'fr_driver', admin: 'fr_admin' };
const HOUR = 3_600_000;

const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const equal = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

// ------------------------------------------------------------------ passwords
// scrypt with N=2^14, r=8, p=5: one of the OWASP-recommended settings, 16 MiB per hash.

const SCRYPT = { N: 16384, r: 8, p: 5 };

export function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64, { ...SCRYPT, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function parseHash(stored) {
  const parts = String(stored ?? '').split('$');
  if (parts[0] !== 'scrypt') return null;
  // Older format: scrypt$N$salt$hash with r=8, p=1.
  const [N, r, p, salt, hash] = parts.length === 4 ? [parts[1], 8, 1, parts[2], parts[3]] : parts.slice(1);
  return { N: Number(N), r: Number(r), p: Number(p), salt: Buffer.from(salt, 'base64'), hash: Buffer.from(hash, 'base64') };
}

// Password checks run in Node's thread pool, at most two at a time, so a burst
// of sign-in attempts never stops the server from answering everyone else.
const scryptAsync = promisify(scrypt);
const HASH_SLOTS = 2;
const HASH_QUEUE = 50;
let hashing = 0;
const hashQueue = [];

async function inHashSlot(fn) {
  if (hashing >= HASH_SLOTS) {
    if (hashQueue.length >= HASH_QUEUE) throw new HttpError(503, 'busy', 'Too many sign-ins right now. Try again in a minute.');
    await new Promise((resolve) => hashQueue.push(resolve));
  }
  hashing++;
  try {
    return await fn();
  } finally {
    hashing--;
    hashQueue.shift()?.();
  }
}

export async function verifyPassword(password, stored) {
  const h = parseHash(stored);
  if (!h || !h.hash.length) return false;
  const actual = await inHashSlot(() => scryptAsync(password, h.salt, h.hash.length, { N: h.N, r: h.r, p: h.p, maxmem: 64 * 1024 * 1024 }));
  return timingSafeEqual(actual, h.hash);
}

async function hashPasswordAsync(password) {
  const salt = randomBytes(16);
  const hash = await inHashSlot(() => scryptAsync(password, salt, 64, { ...SCRYPT, maxmem: 64 * 1024 * 1024 }));
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function needsRehash(stored) {
  const h = parseHash(stored);
  return !h || h.N !== SCRYPT.N || h.r !== SCRYPT.r || h.p !== SCRYPT.p;
}

// Checked against when the email is unknown, so timing does not reveal which emails exist.
const DUMMY_HASH = hashPassword(randomBytes(16).toString('hex'));

// ------------------------------------------------------------------ authenticator codes (RFC 6238)

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function newTotpSecret() {
  const bytes = randomBytes(20);
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  return bits.match(/.{5}/g).map((c) => B32[parseInt(c, 2)]).join('');
}

function base32Bytes(secret) {
  let bits = '';
  for (const c of String(secret).replace(/[\s=]/g, '').toUpperCase()) {
    const v = B32.indexOf(c);
    if (v < 0) throw new Error('bad base32');
    bits += v.toString(2).padStart(5, '0');
  }
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
}

export function totpCode(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', base32Bytes(secret)).update(counter).digest();
  const o = mac[mac.length - 1] & 0xf;
  const n = ((mac[o] & 0x7f) << 24) | (mac[o + 1] << 16) | (mac[o + 2] << 8) | mac[o + 3];
  return String(n % 1_000_000).padStart(6, '0');
}

export const totpStep = (ms = Date.now()) => Math.floor(ms / 30_000);

export function totpUri(secret, email) {
  return `otpauth://totp/Frostride:${encodeURIComponent(email)}?secret=${secret}&issuer=Frostride&digits=6&period=30`;
}

// ------------------------------------------------------------------ sign-in and sessions

export function createAuth({ db, config, sms, limiter, log = console }) {
  const hmac = (s) => createHmac('sha256', config.secret).update(s).digest('base64url');

  function sign(payload) {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    return `${body}.${hmac(body)}`;
  }

  function unsign(token) {
    const [body, mac] = String(token ?? '').split('.');
    if (!body || !mac || !equal(mac, hmac(body))) return null;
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

  // sms_log kinds: 'code' for a number that has an account, 'code:new' for one that does not.
  const smsCount = (since, phone) =>
    phone
      ? db.one("SELECT COUNT(*) AS n FROM sms_log WHERE kind IN ('code', 'code:new') AND phone = ? AND at > ?", phone, since).n
      : db.one("SELECT COUNT(*) AS n FROM sms_log WHERE kind = 'code:new' AND at > ?", since).n;

  let pausedWarned = 0;
  let knownWarned = 0;
  /**
   * The platform-wide ceiling only counts numbers without an account, so strangers
   * using it up cannot stop existing shippers and drivers from signing in. Every
   * number, known or not, keeps its own daily cap. A new number over the ceiling
   * gets the usual answer but no text (see requestCode).
   */
  function smsBudget(phone, known) {
    const now = Date.now();
    if (smsCount(now - 24 * HOUR, phone) >= CODES_PER_PHONE_DAY) {
      throw new HttpError(429, 'rate_limited', 'Too many codes for this number today. Try again tomorrow or call Frostride.');
    }
    if (!known && (smsCount(now - HOUR) >= config.sms.codesPerHour || smsCount(now - 24 * HOUR) >= config.sms.codesPerDay)) {
      if (now - pausedWarned > 10 * 60_000) {
        pausedWarned = now;
        log.error?.('Sign-in texts paused for new numbers: the hourly or daily limit (SMS_CODES_PER_HOUR / SMS_CODES_PER_DAY) was reached. Check for abuse before raising it.');
      }
      return 'paused';
    }
    // Texts to existing accounts are never paused (that would lock customers out),
    // but a spike is reported so the team can look for abuse.
    if (known && db.one("SELECT COUNT(*) AS n FROM sms_log WHERE kind = 'code' AND at > ?", now - HOUR).n >= config.sms.codesPerHour && now - knownWarned > 10 * 60_000) {
      knownWarned = now;
      log.error?.('Many sign-in texts to existing accounts this hour (more than SMS_CODES_PER_HOUR). Check for abuse: someone may be guessing codes or running up the SMS bill.');
    }
    return 'send';
  }

  // How long handing a text to the SMS provider usually takes, so a paused request
  // answers in about the same time as a real one.
  let sendMs = 400;

  /** Texts a sign-in code, in the app's language (`lang`): the person may have no account yet. */
  async function requestCode(role, phoneInput, ip, lang = 'en') {
    const phone = cleanPhone(phoneInput);
    limiter.check(`otp:ip:${ipKey(ip)}`, 10, HOUR);
    // The stored daily budgets come first, so a refused request does not use up the
    // number's short limits or add keys to the in-memory table.
    const known = Boolean(db.one('SELECT 1 FROM users WHERE role = ? AND phone = ?', role, phone));
    const budget = smsBudget(phone, known);
    limiter.check(`otp:phone:${phone}:min`, 1, 45_000, 'We just sent a code. Wait a moment before asking for another.');
    limiter.check(`otp:phone:${phone}:hour`, 6, HOUR);
    // New numbers while texts are paused: the same answer as a real code, after about
    // the same time, but no text and no code. Otherwise the difference would tell
    // anyone which numbers have an account.
    if (budget === 'paused') {
      await new Promise((r) => setTimeout(r, sendMs * (0.75 + Math.random() * 0.5)));
      return { phone };
    }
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
    // Counted before sending, so a burst of requests cannot pass the limits together;
    // taken back if the text fails, so an SMS outage does not use up anyone's limit.
    const counted = db.run('INSERT INTO sms_log (at, kind, phone) VALUES (?, ?, ?)', now, known ? 'code' : 'code:new', phone).lastInsertRowid;
    try {
      const started = Date.now();
      // The code comes first, so the phone's notification shows it.
      await sms.send(phone, withLang(lang, () => t('{code} is your Frostride code. It expires in 5 minutes.', { code })));
      sendMs = sendMs * 0.8 + (Date.now() - started) * 0.2;
    } catch (err) {
      db.run('DELETE FROM sms_log WHERE rowid = ?', counted);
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
    const wrongToday = db.one("SELECT COUNT(*) AS n FROM sms_log WHERE kind = 'code:wrong' AND phone = ? AND at > ?", phone, Date.now() - 24 * HOUR).n;
    if (wrongToday >= WRONG_CODES_PER_PHONE_DAY) {
      throw new HttpError(429, 'rate_limited', 'Too many wrong codes for this number today. Try again tomorrow or call Frostride.');
    }
    if (row.attempts >= CODE_ATTEMPTS) throw bad('code_locked', 'Too many wrong codes. Ask for a new one.');
    if (!equal(row.code_hash, hmac(`${role}|${phone}|${code}`))) {
      db.run('UPDATE otp_codes SET attempts = attempts + 1 WHERE role = ? AND phone = ?', role, phone);
      db.run("INSERT INTO sms_log (at, kind, phone) VALUES (?, 'code:wrong', ?)", Date.now(), phone);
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
    // A token only creates one account: once the number is registered it is spent.
    if (db.one('SELECT 1 FROM users WHERE role = ? AND phone = ?', role, p.phone)) {
      throw bad('already_registered', 'This number already has an account. Sign in again with your number.');
    }
    return p.phone;
  }

  function checkTotp(user, code) {
    if (!user.totp_secret) {
      if (config.adminMfa === 'required') {
        throw new HttpError(403, 'mfa_setup', 'Two-step sign-in is not set up for this account. Ask whoever runs the server to set it up (npm run admin:create).');
      }
      return;
    }
    const c = String(code ?? '').replace(/\s/g, '');
    if (!c) throw new HttpError(401, 'mfa_required', 'Enter the 6-digit code from your authenticator app.');
    const now = totpStep();
    const step = [now, now - 1, now + 1].find((s) => equal(totpCode(user.totp_secret, s), c));
    // Marking the step used is one conditional update, so two sign-ins racing with
    // the same code cannot both pass.
    const used = step != null && db.run('UPDATE users SET totp_last_step = ? WHERE id = ? AND (totp_last_step IS NULL OR totp_last_step < ?)', step, user.id, step).changes;
    if (!used) throw new HttpError(401, 'wrong_code', 'That code is not right. Use the newest code in your authenticator app.');
  }

  async function adminLogin(emailInput, password, ip, code) {
    const email = String(emailInput ?? '').trim().toLowerCase().slice(0, 254);
    const pass = String(password ?? '').slice(0, 256);
    const ipk = ipKey(ip);
    limiter.check(`login:ip:${ipk}`, 10, 15 * 60_000);
    // Per email and address, so one attacker cannot lock a team member out from elsewhere.
    limiter.check(`login:pair:${email}|${ipk}`, 5, 15 * 60_000);
    const user = db.one("SELECT * FROM users WHERE role = 'admin' AND email = ?", email);
    const passwordOk = await verifyPassword(pass, user?.password_hash ?? DUMMY_HASH);
    if (!user || user.disabled || !passwordOk) throw new HttpError(401, 'bad_login', 'That email and password do not match.');
    // Authenticator guesses are limited per account, counted only after the right
    // password. Team passwords are 120-bit random, so wrong passwords from strangers
    // cannot be used to lock a team member out.
    limiter.check(`login:mfa:${email}`, 10, HOUR);
    checkTotp(user, code);
    limiter.reset(`login:mfa:${email}`);
    if (needsRehash(user.password_hash)) db.run('UPDATE users SET password_hash = ? WHERE id = ?', await hashPasswordAsync(pass), user.id);
    limiter.reset(`login:pair:${email}|${ipk}`);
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
    keepLang(user, role, req);
    res.setHeader('Set-Cookie', cookie(COOKIE[role], token, { path: `/api/${role}`, maxAge: SESSION_TTL[role] / 1000, secure: config.secureCookies }));
  }

  const tokenHash = (req, role) => {
    const token = parseCookies(req.headers.cookie)[COOKIE[role]];
    return token ? sha256(token) : null;
  };

  function sessionUser(req, role) {
    const hash = tokenHash(req, role);
    if (!hash) return null;
    const row = db.one(
      'SELECT s.expires_at, s.last_used_at, s.created_at AS session_created_at, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.role = ?',
      hash,
      role,
    );
    const now = Date.now();
    if (!row || row.expires_at < now || row.disabled || now - row.session_created_at > SESSION_MAX_AGE[role]) return null;
    // Sliding expiry for the phone apps, refreshed at most hourly.
    if (role !== 'admin' && now - row.last_used_at > HOUR) {
      db.run('UPDATE sessions SET last_used_at = ?, expires_at = ? WHERE token_hash = ?', now, now + SESSION_TTL[role], hash);
    }
    const { expires_at, last_used_at, session_created_at, password_hash, totp_secret, totp_last_step, ...user } = row;
    keepLang(user, role, req);
    return user;
  }

  // The language of a shipper's or driver's app, kept for the texts sent to them later
  // (a truck on the way, a temperature alert). Their app says it with each request.
  function keepLang(user, role, req) {
    const lang = role === 'admin' ? null : requestLang(req);
    if (!lang || lang === user.lang) return;
    db.run('UPDATE users SET lang = ? WHERE id = ?', lang, user.id);
    user.lang = lang;
  }

  /** True while the session behind a live-update stream is still valid. */
  function sessionAlive(hash) {
    const row = db.one('SELECT s.expires_at, s.created_at, s.role, u.disabled FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?', hash);
    return Boolean(row && row.expires_at > Date.now() && !row.disabled && Date.now() - row.created_at <= SESSION_MAX_AGE[row.role]);
  }

  function endSession(req, res, role) {
    const hash = tokenHash(req, role);
    if (hash) db.run('DELETE FROM sessions WHERE token_hash = ?', hash);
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

  const sweep = setInterval(() => {
    const now = Date.now();
    db.run('DELETE FROM sessions WHERE expires_at < ?', now);
    db.run('DELETE FROM otp_codes WHERE expires_at < ?', now - HOUR);
    db.run('DELETE FROM sms_log WHERE at < ?', now - 30 * 24 * HOUR);
  }, HOUR);
  sweep.unref();

  return { requestCode, verifyCode, phoneFromSignup, adminLogin, startSession, sessionUser, tokenHash, sessionAlive, endSession, endAllSessions, createUser, sign, unsign, hmac };
}
