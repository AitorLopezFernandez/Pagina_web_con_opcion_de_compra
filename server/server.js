'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const auth = require('./auth');
const { runCobol, missingBinaries } = require('./cobol');
const stripe = require('./stripe');
const telefono = require('./telefono');

const HOST = process.env.HOST || '0.0.0.0';
const MAX_JSON = 64 * 1024;
const MAX_WEBHOOK = 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2'
};

const loginLimiter = auth.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });
const registerLimiter = auth.createRateLimiter({ windowMs: 60 * 60 * 1000, max: 5 });
const checkoutLimiter = auth.createRateLimiter({ windowMs: 10 * 60 * 1000, max: 30 });

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code || 'ERROR';
  }
}

function isoNow() {
  return new Date().toISOString();
}

function logAudit(event, details) {
  try {
    const line = `${isoNow()} ${event} ${JSON.stringify(details || {})}\n`;
    fs.appendFileSync(path.join(config.DATA_DIR, 'auditoria.log'), line, 'utf8');
  } catch (err) {
    /* el log de auditoria nunca debe tumbar la peticion */
  }
}

function securityHeaders(extra, pathname) {
  const micPolicy = pathname && pathname.endsWith('telefono.html') ? 'microphone=(self)' : 'microphone=()';
  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': `camera=(), ${micPolicy}, geolocation=()`,
    'Content-Security-Policy': [
      "default-src 'self'",
      "script-src 'self' https://translate.google.com https://translate.googleapis.com",
      "style-src 'self' 'unsafe-inline' https://translate.googleapis.com",
      "img-src 'self' data: https://www.google.com https://translate.google.com https://www.gstatic.com",
      "connect-src 'self' https://translate.googleapis.com",
      "frame-src https://www.google.com https://maps.google.com https://translate.google.com",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "object-src 'none'"
    ].join('; '),
    ...extra
  };
  return headers;
}

function sendJson(res, status, body, extraHeaders) {
  const payload = JSON.stringify(body);
  res.writeHead(status, securityHeaders({
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    ...(extraHeaders || {})
  }));
  res.end(payload);
}

function sendError(res, status, message, code) {
  sendJson(res, status, { ok: false, error: message, code: code || 'ERROR' });
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) {
        done = true;
        reject(new HttpError(413, 'La peticion es demasiado grande', 'DEMASIADO_GRANDE'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      resolve(Buffer.concat(chunks));
    });
    req.on('error', (err) => {
      if (done) return;
      done = true;
      reject(err);
    });
  });
}

async function readJson(req) {
  const type = String(req.headers['content-type'] || '').toLowerCase();
  if (!type.startsWith('application/json')) {
    throw new HttpError(415, 'El contenido debe ser JSON', 'CONTENT_TYPE');
  }
  const raw = await readBody(req, MAX_JSON);
  if (!raw.length) return {};
  let parsed;
  try {
    parsed = JSON.parse(raw.toString('utf8'));
  } catch (err) {
    throw new HttpError(400, 'JSON no valido', 'JSON_INVALIDO');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new HttpError(400, 'JSON no valido', 'JSON_INVALIDO');
  }
  return parsed;
}

function getClientIp(req) {
  if (config.TRUST_PROXY) {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (forwarded) return forwarded;
  }
  return req.socket.remoteAddress || 'desconocida';
}

function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  const host = req.headers.host || '';
  const allowed = new Set([
    config.baseUrl,
    `http://localhost:${config.PORT}`,
    `http://127.0.0.1:${config.PORT}`,
    `http://${host}`,
    `https://${host}`
  ]);
  return allowed.has(origin);
}

function ensureCobolReady() {
  const missing = missingBinaries();
  if (missing.length) {
    throw new HttpError(503, `COBOL no esta compilado (${missing.join(', ')}). Ejecuta scripts/setup.ps1.`, 'COBOL_NO_COMPILADO');
  }
}

function mapCobolFailure(result) {
  const code = result.code || 'COBOL_ERROR';
  const message = result.message || 'Error en la operacion';
  if (code === 'EMAIL_EXISTE') return new HttpError(409, message, code);
  if (code === 'USUARIO_NO_ENCONTRADO' || code === 'NO_ENCONTRADO') return new HttpError(404, message, code);
  if (code === 'IMPORTE_INVALIDO' || code === 'COTIZACION_INVALIDA' || code === 'COTIZACION_EXPIRADA' || code === 'COTIZACION_USADA') {
    return new HttpError(409, message, code);
  }
  return new HttpError(400, message, code);
}

function publicUser(user) {
  return { id: Number(user.id), nombre: user.nombre, email: user.email };
}

async function handleRegister(req, res) {
  ensureCobolReady();
  const ip = getClientIp(req);
  const limit = registerLimiter(`reg:${ip}`);
  if (!limit.allowed) {
    return sendJson(res, 429, { ok: false, error: 'Demasiados registros. Intentalo mas tarde.', code: 'RATE_LIMIT' }, { 'Retry-After': String(limit.retryAfter) });
  }
  const body = await readJson(req);
  const nombre = auth.validateName(body.nombre);
  const email = auth.validateEmail(body.email);
  const password = String(body.password || '');
  if (!nombre) throw new HttpError(400, 'El nombre debe tener entre 2 y 80 caracteres y no contener | ni saltos de linea.', 'NOMBRE_INVALIDO');
  if (!email) throw new HttpError(400, 'El email no es valido.', 'EMAIL_INVALIDO');
  if (!auth.validatePassword(password)) throw new HttpError(400, 'La contrasena debe tener al menos 8 caracteres, una letra y un numero.', 'PASSWORD_INVALIDA');

  const hash = auth.hashPassword(password);
  const result = await runCobol('REGISTRO', [nombre, email, hash]);
  if (!result.ok) throw mapCobolFailure(result);

  const user = { id: Number(result.fields[0]), nombre: result.fields[1], email: result.fields[2] };
  logAudit('registro', { uid: user.id, ip });
  sendJson(res, 201, { ok: true, usuario: publicUser(user) }, { 'Set-Cookie': auth.sessionCookie(user, req) });
}

async function handleLogin(req, res) {
  ensureCobolReady();
  const body = await readJson(req);
  const email = auth.validateEmail(body.email);
  const password = String(body.password || '');
  if (!email || !password) throw new HttpError(400, 'Introduce email y contrasena.', 'DATOS_INCOMPLETOS');

  const ip = getClientIp(req);
  const limit = loginLimiter(`login:${ip}:${email}`);
  if (!limit.allowed) {
    return sendJson(res, 429, { ok: false, error: 'Demasiados intentos. Espera unos minutos.', code: 'RATE_LIMIT' }, { 'Retry-After': String(limit.retryAfter) });
  }

  const result = await runCobol('USUARIO', [email]);
  if (!result.ok) {
    auth.dummyVerify(password);
    logAudit('login_fallido', { ip, motivo: 'no_encontrado' });
    throw new HttpError(401, 'Email o contrasena incorrectos.', 'CREDENCIALES');
  }
  const [id, nombre, userEmail, hash] = result.fields;
  if (!auth.verifyPassword(password, hash)) {
    auth.dummyVerify(password);
    logAudit('login_fallido', { ip, motivo: 'password' });
    throw new HttpError(401, 'Email o contrasena incorrectos.', 'CREDENCIALES');
  }
  const user = { id: Number(id), nombre, email: userEmail };
  logAudit('login_ok', { uid: user.id, ip });
  sendJson(res, 200, { ok: true, usuario: publicUser(user) }, { 'Set-Cookie': auth.sessionCookie(user, req) });
}

function handleLogout(req, res) {
  logAudit('logout', { ip: getClientIp(req) });
  sendJson(res, 200, { ok: true }, { 'Set-Cookie': auth.clearSessionCookie(req) });
}

function handleSession(req, res) {
  const user = auth.getRequestUser(req);
  sendJson(res, 200, { ok: true, usuario: user ? publicUser(user) : null });
}

function handleConfig(req, res) {
  sendJson(res, 200, {
    ok: true,
    stripeConfigured: stripe.isConfigured(),
    webhookConfigured: config.webhookConfigured
  });
}

function handleHealth(req, res) {
  const missing = missingBinaries();
  sendJson(res, 200, {
    ok: missing.length === 0,
    cobol: missing.length === 0,
    missing,
    stripe: stripe.isConfigured(),
    webhook: config.webhookConfigured
  });
}

function parseCart(body) {
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 10) {
    throw new HttpError(400, 'El carrito debe tener entre 1 y 10 servicios.', 'CARRITO_INVALIDO');
  }
  const map = new Map();
  for (const raw of body.items) {
    const code = String(raw && raw.codigo || '').trim().toUpperCase();
    const qty = Number(raw && raw.cantidad);
    if (!/^[A-Z]{2,10}$/.test(code)) throw new HttpError(400, 'Servicio no valido.', 'SERVICIO_INVALIDO');
    if (!Number.isInteger(qty) || qty < 1 || qty > 24) throw new HttpError(400, 'Cantidad no valida.', 'CANTIDAD_INVALIDA');
    map.set(code, (map.get(code) || 0) + qty);
  }
  const items = Array.from(map.entries()).map(([codigo, cantidad]) => ({ codigo, cantidad }));
  if (items.length > 10) throw new HttpError(400, 'Demasiados servicios distintos.', 'CARRITO_INVALIDO');
  return items;
}

async function handleCheckout(req, res) {
  ensureCobolReady();
  const user = auth.getRequestUser(req);
  if (!user) throw new HttpError(401, 'Inicia sesion para comprar.', 'NO_AUTENTICADO');
  if (!originAllowed(req)) throw new HttpError(403, 'Origen no permitido.', 'ORIGEN');

  const limit = checkoutLimiter(`checkout:${user.id}`);
  if (!limit.allowed) {
    return sendJson(res, 429, { ok: false, error: 'Demasiados intentos de pago. Espera unos minutos.', code: 'RATE_LIMIT' }, { 'Retry-After': String(limit.retryAfter) });
  }
  if (!stripe.isConfigured()) {
    throw new HttpError(503, 'El pago real no esta configurado. Anade STRIPE_SECRET_KEY en el archivo .env y reinicia el servidor.', 'STRIPE_NO_CONFIG');
  }

  const body = await readJson(req);
  const items = parseCart(body);
  const itemsParam = items.map((item) => `${item.codigo}:${item.cantidad}`).join(',');

  const quoteResult = await runCobol('COTIZAR', [String(user.id), itemsParam]);
  if (!quoteResult.ok) throw mapCobolFailure(quoteResult);

  const [quoteId, baseStr, ivaStr, totalStr] = quoteResult.fields;
  if (!quoteId || !/^COT-\d{8}-\d{5}$/.test(quoteId) || quoteResult.items.length === 0) {
    throw new HttpError(502, 'COBOL devolvio una cotizacion no valida.', 'COTIZACION_INVALIDA');
  }
  const quote = {
    id: quoteId,
    base: Number(baseStr),
    iva: Number(ivaStr),
    total: Number(totalStr)
  };
  if (!Number.isFinite(quote.total) || quote.total <= 0) {
    throw new HttpError(502, 'COBOL devolvio un total no valido.', 'TOTAL_INVALIDO');
  }

  try {
    const session = await stripe.createCheckoutSession({
      user,
      quote,
      items: quoteResult.items,
      baseUrl: config.baseUrl
    });
    logAudit('checkout_creado', { uid: user.id, quoteId, sessionId: session.id, total: quote.total });
    sendJson(res, 200, { ok: true, url: session.url, quoteId, total: quote.total, base: quote.base, iva: quote.iva, expiresAt: session.expiresAt });
  } catch (err) {
    logAudit('checkout_error', {
      uid: user.id,
      quoteId,
      code: err.code || 'ERROR',
      detail: err.detail || undefined,
      stripeStatus: err.stripeStatus || undefined
    });
    if (err instanceof stripe.StripeError) throw new HttpError(err.status || 502, err.message, err.code);
    throw err;
  }
}

async function handleCheckoutConfirm(req, res) {
  ensureCobolReady();
  const user = auth.getRequestUser(req);
  if (!user) throw new HttpError(401, 'Inicia sesion para confirmar el pedido.', 'NO_AUTENTICADO');
  if (!stripe.isConfigured()) {
    throw new HttpError(503, 'El pago real no esta configurado.', 'STRIPE_NO_CONFIG');
  }
  const sessionId = String(req.url ? new URL(req.url, 'http://localhost').searchParams.get('session_id') || '' : '').trim();
  if (!sessionId) throw new HttpError(400, 'Falta el identificador de la sesion de pago.', 'SESION_INVALIDA');
  try {
    const session = await stripe.retrieveCheckoutSession(sessionId);
    const uid = String((session.metadata || {}).uid || '').trim();
    if (uid !== String(user.id)) throw new HttpError(403, 'Esta sesion de pago no te pertenece.', 'SESION_AJENA');
    const order = await stripe.confirmPaidSession(session);
    logAudit('pedido_confirmado', { uid: user.id, orderId: order.orderId, duplicate: order.duplicate });
    sendJson(res, 200, { ok: true, pedido: order });
  } catch (err) {
    if (err instanceof stripe.StripeError) {
      if (err.code === 'STRIPE_API') logAudit('confirm_error', { uid: user.id, detail: err.detail || undefined, stripeStatus: err.stripeStatus || undefined });
      throw new HttpError(err.status || 502, err.message, err.code);
    }
    throw err;
  }
}

async function handleStripeWebhook(req, res) {
  if (!config.STRIPE_WEBHOOK_SECRET) {
    throw new HttpError(503, 'Webhook de Stripe no configurado.', 'WEBHOOK_NO_CONFIG');
  }
  const raw = await readBody(req, MAX_WEBHOOK);
  try {
    stripe.verifyWebhookSignature(raw, req.headers['stripe-signature']);
  } catch (err) {
    logAudit('webhook_invalido', { code: err.code || 'ERROR' });
    if (err instanceof stripe.StripeError) throw new HttpError(err.status || 400, err.message, err.code);
    throw err;
  }
  let event;
  try {
    event = JSON.parse(raw.toString('utf8'));
  } catch (err) {
    throw new HttpError(400, 'Webhook no valido.', 'WEBHOOK_INVALIDO');
  }
  const type = event && event.type;
  const permanentErrors = new Set([
    'COTIZACION_USADA',
    'COTIZACION_INVALIDA',
    'COTIZACION_EXPIRADA',
    'COTIZACION_NO_ENCONTRADA',
    'IMPORTE_INVALIDO',
    'METADATOS_INVALIDOS',
    'MONEDA_INVALIDA',
    'SESION_INVALIDA'
  ]);
  if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') {
    const session = event.data && event.data.object;
    if (session && session.payment_status === 'paid') {
      try {
        const order = await stripe.confirmPaidSession(session);
        logAudit('webhook_pedido', { orderId: order.orderId, duplicate: order.duplicate });
      } catch (err) {
        if (err.code === 'PAGO_NO_COMPLETADO') {
          logAudit('webhook_pendiente', { sessionId: session.id });
        } else if (permanentErrors.has(err.code)) {
          logAudit('webhook_rechazado', { sessionId: session.id, code: err.code, detail: err.message });
        } else {
          logAudit('webhook_error', { sessionId: session.id, code: err.code || 'ERROR' });
          throw new HttpError(500, 'No se pudo registrar el pedido.', 'WEBHOOK_ERROR');
        }
      }
    } else if (type === 'checkout.session.completed') {
      logAudit('webhook_no_pagado', { sessionId: session && session.id });
    }
  }
  sendJson(res, 200, { received: true });
}

async function handlePedidos(req, res) {
  ensureCobolReady();
  const user = auth.getRequestUser(req);
  if (!user) throw new HttpError(401, 'Inicia sesion para ver tus pedidos.', 'NO_AUTENTICADO');
  const result = await runCobol('PEDIDOS', [String(user.id)]);
  if (!result.ok) throw mapCobolFailure(result);
  sendJson(res, 200, { ok: true, pedidos: result.orders });
}

function resolveStatic(pathname) {
  const aliases = {
    '/': 'index.html',
    '/index.html': 'index.html',
    '/cv': 'cv.html',
    '/cv.html': 'cv.html',
    '/legal': 'legal.html',
    '/legal.html': 'legal.html',
    '/telefono': 'telefono.html',
    '/telefono.html': 'telefono.html',
    '/sw.js': 'sw.js',
    '/manifest.webmanifest': 'manifest.webmanifest'
  };
  if (aliases[pathname]) return path.join(config.ROOT, aliases[pathname]);
  if (/^\/index_[a-zA-Z0-9_-]+\.html$/.test(pathname)) {
    return path.join(config.ROOT, pathname);
  }
  const allowedPrefixes = ['/css/', '/js/', '/assets/'];
  if (!allowedPrefixes.some((prefix) => pathname.startsWith(prefix))) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch (err) {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const rel = decoded.replace(/^\/+/, '');
  const normalized = path.normalize(rel);
  if (normalized.startsWith('..') || path.isAbsolute(normalized)) return null;
  const full = path.resolve(config.ROOT, normalized);
  const rootResolved = path.resolve(config.ROOT);
  if (!full.startsWith(rootResolved + path.sep)) return null;
  for (const prefix of allowedPrefixes) {
    const dir = path.resolve(config.ROOT, prefix.replace(/^\/+|\/+$/g, ''));
    if (full.startsWith(dir + path.sep)) return full;
  }
  return null;
}

function serveStatic(req, res, pathname) {
  const file = resolveStatic(pathname);
  if (!file) {
    res.writeHead(404, securityHeaders({ 'Content-Type': 'text/html; charset=utf-8' }, pathname));
    res.end('<!doctype html><html lang="es"><meta charset="utf-8"><title>404</title><body><h1>404 - No encontrado</h1><p><a href="/">Volver al inicio</a></p></body></html>');
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, securityHeaders({ 'Content-Type': 'text/plain; charset=utf-8' }));
      res.end('No encontrado');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const headers = securityHeaders({
      'Content-Type': type,
      'Content-Length': data.length,
      'Cache-Control': 'no-cache'
    }, pathname);
    if (isSecure(req)) headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}

function isSecure(req) {
  if (config.COOKIE_SECURE) return true;
  if (config.TRUST_PROXY && String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https') return true;
  return false;
}

async function handleApi(req, res, pathname) {
  if (!originAllowed(req)) throw new HttpError(403, 'Origen no permitido.', 'ORIGEN');
  if (req.method === 'GET' && pathname === '/api/health') return handleHealth(req, res);
  if (req.method === 'GET' && pathname === '/api/config') return handleConfig(req, res);
  if (req.method === 'GET' && pathname === '/api/sesion') return handleSession(req, res);
  if (req.method === 'POST' && pathname === '/api/registro') return handleRegister(req, res);
  if (req.method === 'POST' && pathname === '/api/login') return handleLogin(req, res);
  if (req.method === 'POST' && pathname === '/api/logout') return handleLogout(req, res);
  if (req.method === 'POST' && pathname === '/api/checkout') return handleCheckout(req, res);
  if (req.method === 'GET' && pathname === '/api/checkout/confirm') return handleCheckoutConfirm(req, res);
  if (req.method === 'POST' && pathname === '/api/stripe/webhook') return handleStripeWebhook(req, res);
  if (req.method === 'GET' && pathname === '/api/pedidos') return handlePedidos(req, res);
  if (req.method === 'GET' && pathname === '/api/telefono/presencia') return telefono.handlePresencia(req, res);
  if (req.method === 'POST' && pathname === '/api/telefono/signal') return telefono.handleSignal(req, res, await readJson(req));
  throw new HttpError(404, 'Ruta no encontrada.', 'NO_ENCONTRADA');
}

async function handler(req, res) {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  if (pathname.startsWith('/api/')) {
    try {
      await handleApi(req, res, pathname);
    } catch (err) {
      if (res.headersSent) {
        try { res.end(); } catch (e) { /* ignore */ }
        return;
      }
      if (err instanceof HttpError) {
        sendError(res, err.status, err.message, err.code);
      } else if (err && err.name === 'CobolError') {
        logAudit('cobol_error', { code: err.code, message: err.message });
        sendError(res, 503, 'No se pudo ejecutar la logica COBOL. Ejecuta scripts/setup.ps1 y comprueba WSL.', err.code || 'COBOL_ERROR');
      } else {
        logAudit('error_interno', { message: err && err.message ? err.message : 'desconocido' });
        sendError(res, 500, 'Error interno del servidor.', 'ERROR_INTERNO');
      }
    }
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendError(res, 405, 'Metodo no permitido.', 'METODO');
    return;
  }
  serveStatic(req, res, pathname);
}

const server = http.createServer((req, res) => {
  handler(req, res).catch((err) => {
    if (!res.headersSent) sendError(res, 500, 'Error interno del servidor.', 'ERROR_INTERNO');
    else {
      try { res.end(); } catch (e) { /* ignore */ }
    }
  });
});

server.listen(config.PORT, HOST, () => {
  const missing = missingBinaries();
  console.log(`Servidor web:      http://localhost:${config.PORT}`);
  console.log(`Directorio:        ${config.ROOT}`);
  console.log(`COBOL (WSL):       ${missing.length ? 'FALTAN ' + missing.join(', ') : 'OK'}`);
  console.log(`Stripe pagos:      ${stripe.isConfigured() ? 'configurado' : 'NO configurado (anade STRIPE_SECRET_KEY a .env)'}`);
  console.log(`Stripe webhook:    ${config.webhookConfigured ? 'configurado' : 'NO configurado (anade STRIPE_WEBHOOK_SECRET a .env)'}`);
  console.log(`URL publica:       ${config.baseUrl}`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
