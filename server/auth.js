'use strict';

const crypto = require('crypto');
const config = require('./config');

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

function scrypt(password, salt) {
  return crypto.scryptSync(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: 64 * 1024 * 1024
  });
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('base64');
  const derived = scrypt(password, salt);
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived.toString('base64')}`;
}

function verifyPassword(password, stored) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const n = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (n !== SCRYPT_N || r !== SCRYPT_R || p !== SCRYPT_P) return false;
  const salt = parts[4];
  const expected = Buffer.from(parts[5], 'base64');
  if (!salt || expected.length !== SCRYPT_KEYLEN) return false;
  const actual = scrypt(password, salt);
  return crypto.timingSafeEqual(actual, expected);
}

let dummyHash = null;
function dummyVerify(password) {
  if (!dummyHash) dummyHash = hashPassword('dummy-password-for-timing');
  verifyPassword(password, dummyHash);
}

function base64url(input) {
  return Buffer.from(input).toString('base64url');
}

function signSession(user) {
  const payload = {
    uid: Number(user.id),
    email: user.email,
    nombre: user.nombre,
    exp: Date.now() + config.SESSION_DAYS * 24 * 60 * 60 * 1000
  };
  const payloadB64 = base64url(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', config.SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${signature}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return null;
  const payloadB64 = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  const expected = crypto
    .createHmac('sha256', config.SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!payload || !payload.uid || !payload.exp || payload.exp < Date.now()) return null;
    return { id: Number(payload.uid), email: String(payload.email), nombre: String(payload.nombre) };
  } catch (err) {
    return null;
  }
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(value);
  }
  return cookies;
}

function getRequestUser(req) {
  const cookies = parseCookies(req);
  return verifySessionToken(cookies.sesion);
}

function isSecureRequest(req) {
  if (config.COOKIE_SECURE) return true;
  if (config.TRUST_PROXY && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https') {
    return true;
  }
  return false;
}

function sessionCookie(user, req) {
  const value = signSession(user);
  const parts = [
    `sesion=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${config.SESSION_DAYS * 24 * 60 * 60}`
  ];
  if (isSecureRequest(req)) parts.push('Secure');
  return parts.join('; ');
}

function clearSessionCookie(req) {
  const parts = ['sesion=', 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (isSecureRequest(req)) parts.push('Secure');
  return parts.join('; ');
}

function validateEmail(email) {
  const value = String(email || '').trim().toLowerCase();
  if (value.length < 5 || value.length > 120) return null;
  if (!/^[^\s@|]+@[^\s@|]+\.[^\s@|]+$/.test(value)) return null;
  return value;
}

function validateName(name) {
  const value = String(name || '').trim().replace(/\s+/g, ' ');
  if (value.length < 2 || value.length > 80) return null;
  if (/[|\r\n]/.test(value)) return null;
  return value;
}

function validatePassword(password) {
  const value = String(password || '');
  if (value.length < 8 || value.length > 128) return false;
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) return false;
  return true;
}

function createRateLimiter({ windowMs, max }) {
  const hits = new Map();
  return function check(key) {
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || now - entry.start > windowMs) {
      hits.set(key, { start: now, count: 1 });
      return { allowed: true, retryAfter: 0 };
    }
    entry.count += 1;
    if (entry.count > max) {
      return { allowed: false, retryAfter: Math.ceil((entry.start + windowMs - now) / 1000) };
    }
    return { allowed: true, retryAfter: 0 };
  };
}

module.exports = {
  hashPassword,
  verifyPassword,
  dummyVerify,
  signSession,
  verifySessionToken,
  parseCookies,
  getRequestUser,
  sessionCookie,
  clearSessionCookie,
  validateEmail,
  validateName,
  validatePassword,
  createRateLimiter
};
