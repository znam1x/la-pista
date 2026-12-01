'use strict';
const crypto = require('crypto');
const { db, tx } = require('./db');
const C = require('./catalog');
const { sendMail } = require('./mailer');

// ---------------------------------------------------------------- helpers
const SESSION_DAYS = 30;
const COOKIE = 'lp_session';
const MAX_BODY = 20 * 1024;
const MAX_UPCOMING = 10; // upcoming confirmed bookings per account (slot hoarding)
const PLANS = ['Essential', 'Club', 'Performance'];
const TOPICS = ['general', 'booking', 'coaching', 'membership', 'events', 'other'];

class HttpError extends Error {
  constructor(status, code, message) { super(message || code); this.status = status; this.code = code; }
}
const bad = (code, msg) => new HttpError(400, code, msg);

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const cents = (euros) => Math.round(euros * 100);
const euros = (c) => c / 100;

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}
function verifyPassword(pw, stored) {
  const [alg, saltB64, hashB64] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = crypto.scryptSync(pw, Buffer.from(saltB64, 'base64'), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(actual, expected);
}
// A fixed hash so unknown-email logins cost the same as wrong-password logins.
const DUMMY_HASH = hashPassword('dummy-password-for-timing');

const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return null; } };
function parseCookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) { const v = safeDecode(p.slice(i + 1).trim()); if (v !== null) out[p.slice(0, i).trim()] = v; }
  });
  return out;
}
// Client address for rate limiting. Behind a reverse proxy set TRUST_PROXY=1: the LAST X-Forwarded-For entry is the one
// the proxy itself appended (earlier entries are client-supplied and can be forged).
function clientIp(req) {
  if (process.env.TRUST_PROXY === '1') {
    const xff = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
    if (xff.length) return xff[xff.length - 1];
  }
  return req.socket.remoteAddress || 'unknown';
}
function isSecure(req) {
  return process.env.COOKIE_SECURE === '1' || /^https:/i.test(process.env.PUBLIC_URL || '') ||
    (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-proto'] === 'https');
}
function setSessionCookie(req, res, token, maxAgeSec) {
  const parts = [`${COOKIE}=${token}`, 'HttpOnly', 'SameSite=Lax', 'Path=/', `Max-Age=${maxAgeSec}`];
  if (isSecure(req)) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

const MAX_SESSIONS = 10;
function createSession(req, res, userId) {
  // a new login replaces the session the browser presented (no fixation), and one account keeps at most MAX_SESSIONS
  const old = parseCookies(req)[COOKIE];
  if (old) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(old));
  db.prepare(`DELETE FROM sessions WHERE user_id = ? AND token_hash NOT IN
              (SELECT token_hash FROM sessions WHERE user_id = ? ORDER BY expires_at DESC LIMIT ?)`).run(userId, userId, MAX_SESSIONS - 1);
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = Date.now() + SESSION_DAYS * 864e5;
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)').run(sha256(token), userId, expires);
  setSessionCookie(req, res, token, SESSION_DAYS * 86400);
}

function currentUser(req) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  const row = db.prepare(`SELECT u.id, u.email, u.name, u.phone, u.email_verified_at, u.role, u.membership, s.expires_at
                          FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?`).get(sha256(token));
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
    return null;
  }
  return row;
}
function requireUser(req) {
  const u = currentUser(req);
  if (!u) throw new HttpError(401, 'auth_required', 'Authentication required');
  return u;
}
function requireAdmin(req) {
  const u = requireUser(req);
  if (u.role !== 'admin') throw new HttpError(403, 'forbidden', 'Admin access only');
  return u;
}

// Fixed-window rate limiter (in memory; fine for a single process).
const hits = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const e = hits.get(key);
  if (!e || e.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return; }
  if (++e.n > max) throw new HttpError(429, 'rate_limited', 'Too many requests, please try again later');
}
setInterval(() => { const n = Date.now(); for (const [k, v] of hits) if (v.reset < n) hits.delete(k); }, 60000).unref();
// housekeeping: expired sessions and one-time tokens must not pile up
setInterval(() => {
  try {
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
    db.prepare('DELETE FROM auth_tokens WHERE expires_at < ?').run(Date.now());
  } catch (e) { console.error('cleanup failed:', e.message); }
}, 3600e3).unref();

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
// Conservative ASCII address syntax: no quotes, commas, angle brackets or other characters that could redirect SMTP envelopes.
const EMAIL_RE = /^[a-z0-9](?:[a-z0-9._%+'-]{0,62}[a-z0-9])?@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
function validEmail(v) {
  const e = clean(v, 254).toLowerCase();
  if (!EMAIL_RE.test(e) || e.includes('..')) throw bad('invalid_email', 'Invalid email');
  return e;
}
// Password policy (NIST 800-63B style): length + block-list of very common passwords, no composition rules.
const COMMON_PW = new Set(['12345678','123456789','1234567890','password','password1','password123','qwertyui','qwerty123','qwertyuiop','iloveyou','11111111','00000000','abc12345','abcd1234','letmein1','welcome1','admin123','administrator','lapista123','lapista2024','lapista2025','lapista2026','tennis123','12341234','1q2w3e4r','1qaz2wsx','zaq12wsx','football','baseball','monkey123','dragon123','sunshine','princess','contrasena','contraseña','contrasena1','123123123','987654321','asdfghjkl','asdf1234','q1w2e3r4','passw0rd','p@ssw0rd','p@ssword','pa55word']);
function checkPassword(pw, email) {
  pw = String(pw ?? '');
  if (pw.length < 8 || pw.length > 200) throw bad('weak_password', 'Password must have at least 8 characters');
  const low = pw.toLowerCase();
  if (COMMON_PW.has(low) || /^(.)\1+$/.test(pw) || (email && (low === String(email).toLowerCase() || low === String(email).split('@')[0].toLowerCase()))) {
    throw bad('common_password', 'That password is too common or easy to guess');
  }
  return pw;
}

// ---------------------------------------------------------------- time rules
function pad(n) { return String(n).padStart(2, '0'); }
function isoDate(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function civilMinute(date, hours) {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 60000 + Math.round(hours * 60);
}
function startDate(date, time) {
  const [y, m, d] = date.split('-').map(Number);
  const h = C.timeToH(time);
  return new Date(y, m - 1, d, Math.floor(h + 1e-9), Math.round((h - Math.floor(h + 1e-9)) * 60));
}
function validDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return false;
  const [y, mo, d] = m.slice(1).map(Number);
  const parsed = new Date(y, mo - 1, d);
  if (parsed.getFullYear() !== y || parsed.getMonth() + 1 !== mo || parsed.getDate() !== d) return false;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const max = new Date(today); max.setDate(max.getDate() + 90);
  return parsed >= today && parsed <= max;
}
function validTime(t) { return /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(String(t || '')); }

// ---------------------------------------------------------------- serialisers
function publicUser(u) {
  if (!u) return null;
  const pending = db.prepare("SELECT plan FROM membership_requests WHERE user_id=? AND status='pending' ORDER BY id DESC LIMIT 1").get(u.id);
  return { id: u.id, name: u.name, email: u.email, phone: u.phone || '', emailVerified: !!u.email_verified_at, role: u.role, membership: u.membership || null, membershipRequest: pending ? pending.plan : null };
}
function fullBooking(r) {
  const coach = r.coach_idx != null ? C.coaches[r.coach_idx] : null;
  return {
    reference: r.reference, courtId: r.court_id, date: r.date, time: r.time, duration: r.duration,
    coachIdx: r.coach_idx, coach: coach ? coach.name : null, training: r.training || '',
    total: euros(r.total_cents), coachTotal: euros(r.coach_cents), status: r.status, createdAt: r.created_at,
    user: r.email || undefined, userName: r.user_name || undefined,
    payment: { mode: r.pay_mode, method: r.pay_method, last4: r.last4, paid: euros(r.paid_cents), due: euros(r.due_cents), state: r.pay_state, refund: euros(r.refund_cents) }
  };
}
function anonBooking(r) {
  const coach = r.coach_idx != null ? C.coaches[r.coach_idx] : null;
  return { courtId: r.court_id, date: r.date, time: r.time, duration: r.duration, coach: coach ? coach.name : null };
}

// ---------------------------------------------------------------- handlers
const routes = [];
const route = (method, pattern, handler) => {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:([a-z]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, handler });
};

route('GET', '/api/health', () => ({ ok: true }));

route('GET', '/api/me', (ctx) => ({ user: publicUser(currentUser(ctx.req)) }));

route('POST', '/api/register', (ctx) => {
  rateLimit('reg:' + ctx.ip, 10, 3600e3);
  rateLimit('regemail:' + clean(ctx.body.email, 254).toLowerCase(), 5, 3600e3);
  const b = ctx.body;
  const name = clean(b.name, 60);
  const email = validEmail(b.email);
  const password = String(b.password ?? '');
  if (!/^\p{L}[\p{L}\p{M}' .\-]{1,59}$/u.test(name)) throw bad('invalid_name', 'Name must contain letters only');
  if (b.consent !== true) throw bad('consent_required', 'You must accept the privacy policy and terms');
  checkPassword(password, email);
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) throw new HttpError(409, 'email_taken', 'This email is already registered');
  const info = db.prepare("INSERT INTO users (email, name, password_hash, consent_at) VALUES (?,?,?, strftime('%Y-%m-%dT%H:%M:%fZ','now'))").run(email, name, hashPassword(password));
  createSession(ctx.req, ctx.res, Number(info.lastInsertRowid));
  issueEmailToken(Number(info.lastInsertRowid), email, name, 'verify', ctx.req);
  return { user: publicUser(currentUserById(Number(info.lastInsertRowid))) };
});
function currentUserById(id) { return db.prepare('SELECT id,email,name,phone,email_verified_at,role,membership FROM users WHERE id=?').get(id); }

route('POST', '/api/login', (ctx) => {
  const email = clean(ctx.body.email, 254).toLowerCase();
  rateLimit('login:' + ctx.ip, 20, 900e3);
  rateLimit('login:' + ctx.ip + ':' + email, 8, 900e3);
  rateLimit('loginacct:' + email, 40, 3600e3); // distributed guessing against one account
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  const ok = verifyPassword(String(ctx.body.password ?? ''), u ? u.password_hash : DUMMY_HASH);
  if (!u || !ok) throw new HttpError(401, 'invalid_credentials', 'Incorrect email or password');
  createSession(ctx.req, ctx.res, u.id);
  return { user: publicUser(u) };
});

route('POST', '/api/logout', (ctx) => {
  const token = parseCookies(ctx.req)[COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  setSessionCookie(ctx.req, ctx.res, '', 0);
  return { ok: true };
});


// ---------------------------------------------------------------- account tokens + emails
// Links in e-mails must never be built from the client-controlled Host header (password-reset poisoning).
// Set PUBLIC_URL in production; without it only genuine local hosts are accepted and everything else falls back to localhost.
const LOCAL_HOST_RE = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/;
const PUBLIC_URL = (req) => {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  const h = String(req.headers.host || '');
  return 'http://' + (LOCAL_HOST_RE.test(h) ? h : 'localhost:' + (process.env.PORT || 8123));
};
const fmtDate = (iso) => iso.split('-').reverse().join('/');
function issueEmailToken(userId, email, name, kind, req) {
  const token = crypto.randomBytes(32).toString('base64url');
  const ttl = kind === 'reset' ? 3600e3 : 48 * 3600e3;
  db.prepare('DELETE FROM auth_tokens WHERE user_id=? AND kind=?').run(userId, kind);
  db.prepare('INSERT INTO auth_tokens (token_hash,user_id,kind,expires_at) VALUES (?,?,?,?)').run(sha256(token), userId, kind, Date.now() + ttl);
  const link = PUBLIC_URL(req) + '/#' + kind + '=' + token;
  const text = kind === 'reset'
    ? `Hola ${name},\n\nHas pedido restablecer tu contraseña de LA PISTA. Abre este enlace (válido 1 hora):\n${link}\n\nSi no has sido tú, ignora este mensaje.\n\n– Hello ${name}, use the link above to reset your LA PISTA password (valid for 1 hour). If it wasn't you, ignore this email.`
    : `Hola ${name},\n\nBienvenido a LA PISTA. Confirma tu correo con este enlace:\n${link}\n\n– Welcome to LA PISTA. Use the link above to confirm your email address.`;
  sendMail({ to: email, subject: kind === 'reset' ? 'Restablecer contraseña · Reset password – LA PISTA' : 'Confirma tu correo · Confirm your email – LA PISTA', text });
}
function takeToken(token, kind) {
  const row = db.prepare('SELECT * FROM auth_tokens WHERE token_hash=? AND kind=?').get(sha256(String(token || '')), kind);
  if (!row) throw new HttpError(400, 'invalid_token', 'This link is invalid or has expired');
  db.prepare('DELETE FROM auth_tokens WHERE token_hash=?').run(row.token_hash);
  if (row.expires_at < Date.now()) throw new HttpError(400, 'invalid_token', 'This link is invalid or has expired');
  return row;
}

route('POST', '/api/password/forgot', (ctx) => {
  rateLimit('forgot:' + ctx.ip, 5, 3600e3);
  const email = clean(ctx.body.email, 254).toLowerCase();
  rateLimit('forgot:' + email, 3, 3600e3);
  const u = db.prepare('SELECT id,email,name FROM users WHERE email=?').get(email);
  if (u) issueEmailToken(u.id, u.email, u.name, 'reset', ctx.req);
  return { ok: true }; // identical answer whether or not the account exists
});
route('POST', '/api/password/reset', (ctx) => {
  rateLimit('reset:' + ctx.ip, 10, 3600e3);
  const t = takeToken(ctx.body.token, 'reset');
  const pw = checkPassword(ctx.body.password, (db.prepare('SELECT email FROM users WHERE id=?').get(t.user_id) || {}).email);
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(pw), t.user_id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(t.user_id); // sign out everywhere
  createSession(ctx.req, ctx.res, t.user_id);
  return { user: publicUser(currentUserById(t.user_id)) };
});
route('POST', '/api/email/verify', (ctx) => {
  rateLimit('verify:' + ctx.ip, 20, 3600e3);
  const t = takeToken(ctx.body.token, 'verify');
  db.prepare("UPDATE users SET email_verified_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").run(t.user_id);
  return { ok: true };
});
route('POST', '/api/email/resend', (ctx) => {
  const user = requireUser(ctx.req);
  rateLimit('resend:' + user.id, 3, 3600e3);
  if (!user.email_verified_at) issueEmailToken(user.id, user.email, user.name, 'verify', ctx.req);
  return { ok: true };
});
route('POST', '/api/me/profile', (ctx) => {
  const user = requireUser(ctx.req);
  const name = clean(ctx.body.name, 60);
  const phone = clean(ctx.body.phone, 30);
  if (!/^\p{L}[\p{L}\p{M}' .\-]{1,59}$/u.test(name)) throw bad('invalid_name', 'Name must contain letters only');
  if (phone && !/^[\d+()\- ]{9,30}$/.test(phone)) throw bad('invalid_phone', 'Invalid phone number');
  db.prepare('UPDATE users SET name=?, phone=? WHERE id=?').run(name, phone || null, user.id);
  return { user: publicUser(currentUserById(user.id)) };
});
route('POST', '/api/me/password', (ctx) => {
  const user = requireUser(ctx.req);
  rateLimit('chpw:' + user.id, 8, 900e3);
  const full = db.prepare('SELECT password_hash FROM users WHERE id=?').get(user.id);
  if (!verifyPassword(String(ctx.body.current ?? ''), full.password_hash)) throw new HttpError(403, 'wrong_password', 'Current password is incorrect');
  const pw = checkPassword(ctx.body.password, user.email);
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(pw), user.id);
  const keep = parseCookies(ctx.req)[COOKIE];
  db.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').run(user.id, sha256(keep)); // other devices are signed out
  return { ok: true };
});
route('POST', '/api/me/delete', (ctx) => {
  const user = requireUser(ctx.req);
  rateLimit('delacct:' + user.id, 5, 900e3);
  if (user.role === 'admin') throw new HttpError(403, 'admin_protected', 'Administrator accounts cannot be deleted here');
  const full = db.prepare('SELECT password_hash FROM users WHERE id=?').get(user.id);
  if (!verifyPassword(String(ctx.body.password ?? ''), full.password_hash)) throw new HttpError(403, 'wrong_password', 'Password is incorrect');
  const upcoming = db.prepare("SELECT COUNT(*) n FROM bookings WHERE user_id=? AND status='confirmed' AND end_min > ?").get(user.id, civilMinute(isoDate(new Date()), 0)).n;
  if (upcoming > 0) throw new HttpError(409, 'has_bookings', 'Cancel your upcoming bookings first');
  tx(() => {
    db.prepare('DELETE FROM bookings WHERE user_id=?').run(user.id);
    db.prepare('DELETE FROM membership_requests WHERE user_id=?').run(user.id);
    db.prepare('DELETE FROM users WHERE id=?').run(user.id); // sessions and tokens cascade
  });
  setSessionCookie(ctx.req, ctx.res, '', 0);
  return { ok: true };
});

function notifyBooking(user, r, kind) {
  const court = C.courts.find((c) => c.id === r.court_id);
  const coach = r.coach_idx != null ? C.coaches[r.coach_idx] : null;
  const when = `${fmtDate(r.date)} ${r.time} · ${r.duration} min`;
  const where = court ? (court.name || ('#' + court.id)) : ('#' + r.court_id);
  const title = kind === 'cancelled' ? 'Reserva cancelada · Booking cancelled' : 'Reserva confirmada · Booking confirmed';
  sendMail({
    to: user.email, subject: `${title} ${r.reference} – LA PISTA`,
    text: `Hola ${user.name},\n\n${title}\nReferencia / Reference: ${r.reference}\n${when}\nPista / Court: ${where}${coach ? '\nEntrenador / Coach: ' + coach.name : ''}\nTotal: €${euros(r.total_cents).toFixed(2)}\n\nLA PISTA · Carrer Torres de Quart, 1, Godella`
  });
  if (coach && coach.email) {
    sendMail({
      to: coach.email, subject: `${kind === 'cancelled' ? 'Sesión cancelada' : 'Nueva sesión'} · ${r.reference}`,
      text: `Hola ${coach.name},\n\n${kind === 'cancelled' ? 'Se ha cancelado la sesión' : 'Tienes una nueva sesión reservada'}:\n${when}\nPista: ${where}\nAlumno/a: ${user.name}\nTipo: ${r.training || '-'}\nReferencia: ${r.reference}`
    });
  }
}

route('GET', '/api/bookings', (ctx) => {
  const user = currentUser(ctx.req);
  const since = civilMinute(isoDate(new Date(Date.now() - 2 * 864e5)), 0);
  const rows = db.prepare(`SELECT b.*, u.email FROM bookings b JOIN users u ON u.id = b.user_id
                           WHERE b.status = 'confirmed' AND b.end_min > ? ORDER BY b.start_min`).all(since);
  return {
    bookings: rows.map((r) => (user && r.user_id === user.id ? fullBooking(r) : anonBooking(r)))
  };
});

// Payment gateway placeholder: this is where a real provider (e.g. Stripe) would be called.
// It is intentionally a simulation: nothing is charged and no card data reaches the server.
function simulatedCharge(amountCents, method) {
  return { ok: true, id: 'sim_' + crypto.randomBytes(8).toString('hex'), amountCents, method };
}

function newReference() {
  for (let i = 0; i < 20; i++) {
    const ref = 'LAPISTA-' + (10000 + crypto.randomInt(90000));
    if (!db.prepare('SELECT 1 FROM bookings WHERE reference = ?').get(ref)) return ref;
  }
  throw new HttpError(500, 'ref_failed', 'Could not allocate a reference');
}

route('POST', '/api/bookings', (ctx) => {
  const user = requireUser(ctx.req);
  rateLimit('book:' + user.id, 30, 3600e3);
  const b = ctx.body;
  const courtId = Number(b.courtId);
  const court = C.courts.find((c) => c.id === courtId);
  if (!court) throw bad('invalid_court', 'Unknown court');
  const duration = Number(b.duration);
  if (!C.DURATIONS.includes(duration)) throw bad('invalid_duration', 'Invalid duration');
  const date = String(b.date || '');
  const time = String(b.time || '');
  if (!validDate(date) || !validTime(time)) throw bad('invalid_datetime', 'Invalid date or time');
  if (!C.fitsOpeningHours(time, duration)) throw bad('outside_hours', 'The session does not fit the opening hours');
  if (startDate(date, time) <= new Date()) throw bad('in_the_past', 'The start time has already passed');

  let coachIdx = null, coach = null, training = null;
  if (b.coachIdx !== undefined && b.coachIdx !== null && b.coachIdx !== '') {
    coachIdx = Number(b.coachIdx);
    coach = C.coaches[coachIdx];
    if (!coach) throw bad('invalid_coach', 'Unknown coach');
    if (!C.trainingValid(b.training, coach.cats)) throw bad('invalid_training', 'Invalid combination of session types for this coach');
    training = C.parseTraining(b.training).join(',');
  }

  const start = civilMinute(date, C.timeToH(time));
  const end = start + duration;

  // Coach working hours (same rules the client uses to show free slots).
  if (coach) {
    const sd = startDate(date, time);
    const dayNum = sd.getDay() === 0 ? 7 : sd.getDay();
    const { days, start: ws, end: we, breaks } = coach.schedule;
    const s = C.timeToH(time), e = s + duration / 60;
    const inBreak = breaks.some(([f, t]) => s < t - 1e-9 && e > f + 1e-9);
    if (!days.includes(dayNum) || s < ws - 1e-9 || e > we + 1e-9 || inBreak) throw new HttpError(409, 'coach_unavailable', 'The coach is not working at that time');
  }

  const upcoming = db.prepare("SELECT COUNT(*) n FROM bookings WHERE user_id=? AND status='confirmed' AND end_min > ?").get(user.id, civilMinute(isoDate(new Date()), 0)).n;
  if (upcoming >= MAX_UPCOMING) throw new HttpError(409, 'booking_limit', 'You have reached the maximum number of upcoming bookings');
  const priced = C.bookingPrice(court, coach, duration, user.membership);
  const courtTotal = priced.courtTotal, coachTotal = priced.coachTotal, total = priced.total;
  const pay = b.pay || {};
  const amounts = C.payAmounts(total, pay.mode);
  const method = amounts.payNow > 0 ? String(pay.method || 'card') : 'onsite';
  if (!['card', 'apple', 'google', 'onsite'].includes(method)) throw bad('invalid_method', 'Invalid payment method');
  const last4 = method === 'card' && /^\d{4}$/.test(String(pay.last4 || '')) ? String(pay.last4) : null;
  if (method === 'card' && !last4) throw bad('invalid_card', 'Card details are incomplete');

  const result = tx(() => {
    const clash = db.prepare("SELECT 1 FROM bookings WHERE court_id=? AND status='confirmed' AND start_min < ? AND end_min > ?").get(courtId, end, start);
    if (clash) throw new HttpError(409, 'court_taken', 'That court was just booked');
    if (coachIdx !== null) {
      const cc = db.prepare("SELECT 1 FROM bookings WHERE coach_idx=? AND status='confirmed' AND start_min < ? AND end_min > ?").get(coachIdx, end, start);
      if (cc) throw new HttpError(409, 'coach_taken', 'The coach was just booked');
    }
    if (amounts.payNow > 0) simulatedCharge(cents(amounts.payNow), method);
    const state = amounts.mode === 'full' ? 'paid' : amounts.mode === 'deposit' ? 'deposit' : 'onsite';
    const ref = newReference();
    db.prepare(`INSERT INTO bookings (reference,user_id,court_id,date,time,duration,start_min,end_min,coach_idx,training,
                  total_cents,coach_cents,paid_cents,due_cents,pay_mode,pay_method,last4,pay_state)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(ref, user.id, courtId, date, time, duration, start, end, coachIdx, training,
        cents(total), cents(coachTotal), cents(amounts.payNow), cents(amounts.due), amounts.mode, method, last4, state);
    return db.prepare('SELECT b.*, u.email FROM bookings b JOIN users u ON u.id=b.user_id WHERE reference=?').get(ref);
  });
  ctx.status = 201;
  notifyBooking(user, result, 'confirmed');
  return { booking: fullBooking(result) };
});

route('POST', '/api/bookings/:ref/cancel', (ctx) => {
  const user = requireUser(ctx.req);
  const row = db.prepare('SELECT b.*, u.email FROM bookings b JOIN users u ON u.id=b.user_id WHERE reference=?').get(ctx.params.ref);
  // Same response for "not found" and "not yours" so references cannot be probed.
  if (!row || (row.user_id !== user.id && user.role !== 'admin')) throw new HttpError(404, 'not_found', 'Booking not found');
  if (row.status === 'cancelled') throw new HttpError(409, 'already_cancelled', 'Booking already cancelled');
  const hours = (startDate(row.date, row.time) - new Date()) / 3600e3;
  const refund = user.role === 'admin' || hours >= 12 ? row.paid_cents : 0;
  db.prepare("UPDATE bookings SET status='cancelled', refund_cents=?, cancelled_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").run(refund, row.id);
  notifyBooking({ email: row.email, name: (db.prepare('SELECT name FROM users WHERE id=?').get(row.user_id) || {}).name || '' }, row, 'cancelled');
  return { reference: row.reference, paid: euros(row.paid_cents), refund: euros(refund), refundable: refund > 0 };
});

route('POST', '/api/contact', (ctx) => {
  rateLimit('contact:' + ctx.ip, 5, 3600e3);
  const b = ctx.body;
  if (b.website) { ctx.status = 201; return { ok: true }; } // honeypot: bots fill hidden fields; answer like a success, store nothing
  rateLimit('contactmail:' + clean(b.email, 254).toLowerCase(), 3, 3600e3);
  const name = clean(b.name, 80);
  const email = validEmail(b.email);
  const topic = TOPICS.includes(b.topic) ? b.topic : 'general';
  if (!/^\p{L}[\p{L}\p{M}' .\-]{1,59}$/u.test(name)) throw bad('invalid_name', 'Name must contain letters only');
  { const ph = clean(b.phone, 30); if (ph && !/^[\d+()\- ]{9,30}$/.test(ph)) throw bad('invalid_phone', 'Invalid phone number'); }
  const message = clean(b.message, 2000);
  if (message.length < 5) throw bad('invalid_message', 'Message is too short');
  db.prepare('INSERT INTO messages (name,email,phone,topic,message) VALUES (?,?,?,?,?)').run(name, email, clean(b.phone, 30) || null, topic, message);
  db.prepare('DELETE FROM messages WHERE id NOT IN (SELECT id FROM messages ORDER BY id DESC LIMIT 5000)').run(); // the inbox cannot be used to fill the disk
  ctx.status = 201;
  return { ok: true };
});

route('POST', '/api/membership', (ctx) => {
  const user = requireUser(ctx.req);
  rateLimit('member:' + user.id, 10, 3600e3);
  const plan = String(ctx.body.plan || '');
  if (!PLANS.includes(plan)) throw bad('invalid_plan', 'Unknown plan');
  if (user.membership === plan) throw new HttpError(409, 'already_member', 'You already have this plan');
  db.prepare("UPDATE membership_requests SET status='rejected' WHERE user_id=? AND status='pending'").run(user.id);
  db.prepare('INSERT INTO membership_requests (user_id, plan) VALUES (?,?)').run(user.id, plan);
  ctx.status = 201;
  return { user: publicUser(currentUserById(user.id)) };
});

// ---- admin
route('GET', '/api/admin/overview', (ctx) => {
  requireAdmin(ctx.req);
  const today = isoDate(new Date());
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  return {
    bookingsToday: one("SELECT COUNT(*) n FROM bookings WHERE status='confirmed' AND date=?", today).n,
    bookingsUpcoming: one("SELECT COUNT(*) n FROM bookings WHERE status='confirmed' AND date>=?", today).n,
    revenue: euros(one("SELECT COALESCE(SUM(paid_cents - refund_cents),0) n FROM bookings").n),
    dueAtClub: euros(one("SELECT COALESCE(SUM(due_cents),0) n FROM bookings WHERE status='confirmed' AND date>=?", today).n),
    users: one('SELECT COUNT(*) n FROM users').n,
    openRequests: one("SELECT COUNT(*) n FROM membership_requests WHERE status='pending'").n,
    messages: one('SELECT COUNT(*) n FROM messages').n
  };
});
route('GET', '/api/admin/bookings', (ctx) => {
  requireAdmin(ctx.req);
  const rows = db.prepare(`SELECT b.*, u.email, u.name AS user_name FROM bookings b JOIN users u ON u.id=b.user_id
                           ORDER BY b.start_min DESC LIMIT 500`).all();
  return { bookings: rows.map(fullBooking) };
});
route('GET', '/api/admin/users', (ctx) => {
  requireAdmin(ctx.req);
  const rows = db.prepare(`SELECT u.id,u.name,u.email,u.role,u.membership,u.created_at,
      (SELECT COUNT(*) FROM bookings b WHERE b.user_id=u.id AND b.status='confirmed') AS bookings,
      (SELECT plan FROM membership_requests m WHERE m.user_id=u.id AND m.status='pending' ORDER BY id DESC LIMIT 1) AS request
      FROM users u ORDER BY u.id DESC LIMIT 500`).all();
  return { users: rows };
});
route('GET', '/api/admin/messages', (ctx) => {
  requireAdmin(ctx.req);
  return { messages: db.prepare('SELECT * FROM messages ORDER BY id DESC LIMIT 200').all() };
});
route('POST', '/api/admin/users/:id/membership', (ctx) => {
  requireAdmin(ctx.req);
  const plan = ctx.body.plan === null ? null : String(ctx.body.plan);
  if (plan !== null && !PLANS.includes(plan)) throw bad('invalid_plan', 'Unknown plan');
  const id = Number(ctx.params.id);
  if (!db.prepare('SELECT 1 FROM users WHERE id=?').get(id)) throw new HttpError(404, 'not_found', 'User not found');
  db.prepare('UPDATE users SET membership=? WHERE id=?').run(plan, id);
  db.prepare("UPDATE membership_requests SET status=? WHERE user_id=? AND status='pending'").run(plan ? 'approved' : 'rejected', id);
  return { ok: true };
});

// ---------------------------------------------------------------- dispatcher
function readBody(req, res) {
  return new Promise((resolve, reject) => {
    let size = 0, dead = false; const chunks = [];
    req.on('data', (c) => {
      if (dead) return;
      size += c.length;
      if (size > MAX_BODY) { dead = true; chunks.length = 0; res.setHeader('Connection', 'close'); res.once('finish', () => req.destroy()); reject(new HttpError(413, 'too_large', 'Request body too large')); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new Error('not object');
        resolve(v);
      } catch { reject(bad('invalid_json', 'Invalid JSON body')); }
    });
    req.on('error', reject);
  });
}

function sameOrigin(req) {
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return false; // browser says the request comes from another site
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

async function handleApi(req, res, pathname) {
  const send = (status, obj) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...(res.getHeaders()['set-cookie'] ? { 'Set-Cookie': res.getHeaders()['set-cookie'] } : {}) });
    res.end(JSON.stringify(obj));
  };
  try {
    const candidates = routes.map((r) => ({ r, m: r.re.exec(pathname) })).filter((x) => x.m);
    if (!candidates.length) throw new HttpError(404, 'not_found', 'Unknown endpoint');
    const match = candidates.find((x) => x.r.method === req.method);
    if (!match) throw new HttpError(405, 'method_not_allowed', 'Method not allowed');
    let body = {};
    if (req.method !== 'GET') {
      if (!sameOrigin(req)) throw new HttpError(403, 'bad_origin', 'Cross-origin request blocked');
      if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) throw new HttpError(415, 'json_required', 'Content-Type must be application/json');
      body = await readBody(req, res);
    }
    const params = {};
    for (let i = 0; i < match.r.keys.length; i++) {
      const v = safeDecode(match.m[i + 1]);
      if (v === null) throw bad('invalid_request', 'Malformed request');
      params[match.r.keys[i]] = v;
    }
    const ip = clientIp(req);
    rateLimit('api:' + ip, 600, 600e3); // blanket ceiling per client address
    const ctx = { req, res, body, params, status: 200, ip };
    const out = await match.r.handler(ctx);
    send(ctx.status, out);
  } catch (e) {
    if (e instanceof HttpError) return send(e.status, { error: e.code, message: e.message });
    console.error('API error:', e);
    send(500, { error: 'server_error', message: 'Unexpected server error' });
  }
}

// ---------------------------------------------------------------- admin bootstrap
function ensureAdmin() {
  if (db.prepare("SELECT 1 FROM users WHERE role='admin'").get()) return;
  const email = (process.env.ADMIN_EMAIL || 'admin@lapista.es').toLowerCase();
  const generated = !process.env.ADMIN_PASSWORD;
  if (!generated && process.env.ADMIN_PASSWORD.length < 12) console.warn('  WARNING: ADMIN_PASSWORD is shorter than 12 characters – choose a longer one.');
  const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
  db.prepare(`INSERT INTO users (email,name,password_hash,role) VALUES (?,?,?, 'admin')
              ON CONFLICT(email) DO UPDATE SET role='admin', password_hash=excluded.password_hash`).run(email, 'Admin', hashPassword(password));
  console.log(`\n  Admin account created: ${email}${generated ? `  password: ${password}   (shown once – set ADMIN_PASSWORD to choose your own)` : ''}\n`);
}

// Set (or reset) the admin account without touching any other data. Used by reset-admin.js.
function resetAdmin(email, password) {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invalid e-mail');
  if (String(password || '').length < 8) throw new Error('Password must have at least 8 characters');
  const row = db.prepare(`INSERT INTO users (email,name,password_hash,role) VALUES (?,?,?, 'admin')
              ON CONFLICT(email) DO UPDATE SET role='admin', password_hash=excluded.password_hash RETURNING id`).get(email, 'Admin', hashPassword(password));
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.id);
  return email;
}

module.exports = { handleApi, ensureAdmin, resetAdmin, HttpError };
