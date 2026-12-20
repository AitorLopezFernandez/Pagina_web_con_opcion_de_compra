'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');

function loadDotEnv(file) {
  try {
    const content = fs.readFileSync(file, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

loadDotEnv(path.join(ROOT, '.env'));

function toWslPath(winPath) {
  if (!winPath) return '';
  if (/^\//.test(winPath)) return winPath;
  const normalized = winPath.replace(/\\/g, '/');
  const match = normalized.match(/^([A-Za-z]):\/(.*)$/);
  if (!match) return normalized;
  return `/mnt/${match[1].toLowerCase()}/${match[2]}`;
}

const DATA_DIR = path.join(ROOT, 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

function ensureDataFile(name) {
  const file = path.join(DATA_DIR, name);
  if (!fs.existsSync(file)) fs.writeFileSync(file, '', 'utf8');
  return file;
}

['usuarios.dat', 'cotizaciones.dat', 'pedidos.dat'].forEach(ensureDataFile);

function getSessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const secretFile = path.join(DATA_DIR, '.secret');
  try {
    const existing = fs.readFileSync(secretFile, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
  return generated;
}

const config = {
  ROOT,
  DATA_DIR,
  PORT: Number(process.env.PORT) || 3000,
  PUBLIC_BASE_URL: (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, ''),
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY || '',
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET || '',
  SESSION_SECRET: getSessionSecret(),
  WSL_DISTRO: process.env.WSL_DISTRO || 'Ubuntu',
  WSL_PROJECT_DIR: toWslPath(ROOT),
  COOKIE_SECURE: process.env.COOKIE_SECURE === '1',
  TRUST_PROXY: process.env.TRUST_PROXY === '1',
  SESSION_DAYS: 7
};

config.baseUrl = config.PUBLIC_BASE_URL || `http://localhost:${config.PORT}`;
config.stripeConfigured = Boolean(config.STRIPE_SECRET_KEY);
config.webhookConfigured = Boolean(config.STRIPE_WEBHOOK_SECRET);

module.exports = config;
