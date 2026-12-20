'use strict';

const crypto = require('crypto');
const config = require('./config');
const { runCobol } = require('./cobol');

class StripeError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = 'StripeError';
    this.code = code;
    this.status = status || 502;
    this.detail = '';
    this.stripeStatus = 0;
  }
}

function isConfigured() {
  return Boolean(config.STRIPE_SECRET_KEY);
}

async function stripeRequest(method, endpoint, params) {
  if (!isConfigured()) {
    throw new StripeError('STRIPE_NO_CONFIG', 'Stripe no esta configurado. Anade STRIPE_SECRET_KEY en el archivo .env.', 503);
  }
  const query = new URLSearchParams();
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null) continue;
      query.append(key, String(value));
    }
  }
  const url = `https://api.stripe.com/v1/${endpoint}${method === 'GET' && query.toString() ? `?${query}` : ''}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${config.STRIPE_SECRET_KEY}`,
        ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {})
      },
      body: method === 'POST' ? query.toString() : undefined,
      signal: controller.signal
    });
  } catch (err) {
    throw new StripeError('STRIPE_RED', 'No se pudo conectar con Stripe. Intentalo de nuevo.', 502);
  } finally {
    clearTimeout(timer);
  }

  let data = null;
  try {
    data = await response.json();
  } catch (err) {
    data = null;
  }
  if (!response.ok) {
    const detail = data && data.error && data.error.message ? data.error.message : 'Stripe devolvio un error';
    let message = 'No se pudo iniciar el pago en Stripe. Intentalo de nuevo.';
    let status = 502;
    if (response.status === 401 || response.status === 403) {
      message = 'La pasarela de pago no esta bien configurada. Revisa las claves de Stripe en el servidor.';
    } else if (response.status === 429) {
      message = 'Stripe ha recibido demasiadas solicitudes. Espera unos segundos e intentalo de nuevo.';
      status = 429;
    } else if (response.status >= 500) {
      message = 'Stripe no esta disponible en este momento. Intentalo de nuevo en unos minutos.';
    }
    const error = new StripeError('STRIPE_API', message, status);
    error.detail = detail;
    error.stripeStatus = response.status;
    throw error;
  }
  return data;
}

const NOMBRES = {
  PC: 'Reparación y puesta a punto de PC',
  SOPORTE: 'Soporte informático',
  WEB: 'Desarrollo web y aplicaciones',
  AUDITORIA: 'Auditoría básica de ciberseguridad',
  CLASES: 'Clases de programación'
};

function displayName(item) {
  return NOMBRES[String(item.code || '').toUpperCase()] || item.name || 'Servicio';
}

function buildLineItems(items) {
  const params = {};
  items.forEach((item, index) => {
    params[`line_items[${index}][price_data][currency]`] = 'eur';
    params[`line_items[${index}][price_data][product_data][name]`] = displayName(item);
    params[`line_items[${index}][price_data][unit_amount]`] = item.unitCents;
    params[`line_items[${index}][quantity]`] = item.qty;
  });
  return params;
}

async function createCheckoutSession({ user, quote, items, baseUrl }) {
  if (!isConfigured()) {
    throw new StripeError('STRIPE_NO_CONFIG', 'Stripe no esta configurado. Anade STRIPE_SECRET_KEY en el archivo .env.', 503);
  }
  const params = {
    mode: 'payment',
    locale: 'es',
    customer_email: user.email,
    client_reference_id: quote.id,
    success_url: `${baseUrl}/?pago=ok&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/?pago=cancelado`,
    'metadata[uid]': String(user.id),
    'metadata[quote_id]': quote.id,
    'payment_method_types[0]': 'card',
    'payment_method_options[card][request_three_d_secure]': 'any',
    expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
    ...buildLineItems(items)
  };
  const session = await stripeRequest('POST', 'checkout/sessions', params);
  if (!session || !session.url) {
    throw new StripeError('STRIPE_SESION', 'Stripe no devolvio una URL de pago valida');
  }
  return { id: session.id, url: session.url, expiresAt: session.expires_at };
}

async function retrieveCheckoutSession(sessionId) {
  if (!/^cs_[A-Za-z0-9_]+$/.test(String(sessionId || ''))) {
    throw new StripeError('SESION_INVALIDA', 'Identificador de sesion de pago no valido', 400);
  }
  return stripeRequest('GET', `checkout/sessions/${encodeURIComponent(sessionId)}`);
}

function verifyWebhookSignature(rawBody, signatureHeader) {
  if (!config.STRIPE_WEBHOOK_SECRET) {
    throw new StripeError('WEBHOOK_NO_CONFIG', 'Webhook de Stripe no configurado', 503);
  }
  if (!signatureHeader) {
    throw new StripeError('FIRMA_INVALIDA', 'Falta la cabecera de firma de Stripe', 400);
  }
  let timestamp = null;
  const signatures = [];
  for (const part of String(signatureHeader).split(',')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key === 't') timestamp = Number(value);
    if (key === 'v1') signatures.push(value);
  }
  if (!timestamp || !Number.isFinite(timestamp) || signatures.length === 0) {
    throw new StripeError('FIRMA_INVALIDA', 'Cabecera de firma de Stripe no valida', 400);
  }
  const age = Math.abs(Math.floor(Date.now() / 1000) - timestamp);
  if (age > 300) {
    throw new StripeError('FIRMA_CADUCADA', 'La firma del webhook ha caducado', 400);
  }
  const signedPayload = Buffer.concat([
    Buffer.from(`${timestamp}.`, 'utf8'),
    Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(String(rawBody), 'utf8')
  ]);
  const expected = crypto
    .createHmac('sha256', config.STRIPE_WEBHOOK_SECRET)
    .update(signedPayload)
    .digest('hex');
  const expectedBuffer = Buffer.from(expected);
  const valid = signatures.some((signature) => {
    const candidate = Buffer.from(signature);
    return candidate.length === expectedBuffer.length && crypto.timingSafeEqual(candidate, expectedBuffer);
  });
  if (!valid) {
    throw new StripeError('FIRMA_INVALIDA', 'Firma del webhook no valida', 400);
  }
  return true;
}

async function confirmPaidSession(session) {
  if (!session || session.object !== 'checkout.session') {
    throw new StripeError('SESION_INVALIDA', 'La sesion de pago no es valida', 400);
  }
  if (session.status !== 'complete' || session.payment_status !== 'paid') {
    throw new StripeError('PAGO_NO_COMPLETADO', 'El pago aun no esta confirmado', 402);
  }
  if (session.currency !== 'eur') {
    throw new StripeError('MONEDA_INVALIDA', 'La moneda del pago no es valida', 400);
  }
  const amountTotal = Number(session.amount_total);
  if (!Number.isInteger(amountTotal) || amountTotal <= 0) {
    throw new StripeError('IMPORTE_INVALIDO', 'El importe del pago no es valido', 400);
  }
  const metadata = session.metadata || {};
  const uid = String(metadata.uid || '').trim();
  const quoteId = String(metadata.quote_id || '').trim();
  if (!/^\d{1,6}$/.test(uid) || !/^COT-\d{8}-\d{5}$/.test(quoteId)) {
    throw new StripeError('METADATOS_INVALIDOS', 'Los datos del pago no son validos', 400);
  }
  if (!/^cs_[A-Za-z0-9_]+$/.test(String(session.id || ''))) {
    throw new StripeError('SESION_INVALIDA', 'Identificador de sesion de pago no valido', 400);
  }

  const result = await runCobol('CONFIRMAR', [quoteId, uid, session.id, String(amountTotal)]);
  if (!result.ok) {
    throw new StripeError(result.code || 'COBOL_ERROR', result.message || 'No se pudo registrar el pedido', 409);
  }
  return {
    orderId: result.fields[0],
    total: Number(result.fields[1]),
    status: result.fields[2],
    duplicate: result.fields[3] === 'DUPLICADO'
  };
}

module.exports = {
  StripeError,
  isConfigured,
  createCheckoutSession,
  retrieveCheckoutSession,
  verifyWebhookSignature,
  confirmPaidSession
};
