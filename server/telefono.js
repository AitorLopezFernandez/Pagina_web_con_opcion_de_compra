'use strict';

const auth = require('./auth');

// Mapa en memoria para almacenar las conexiones activas: email (string) -> objeto { res, user, keepAliveInterval }
const connections = new Map();

function cleanUserConnection(email) {
  const conn = connections.get(email);
  if (conn) {
    if (conn.keepAliveInterval) clearInterval(conn.keepAliveInterval);
    connections.delete(email);
    broadcastPresence();
  }
}

function broadcastPresence() {
  const onlineUsers = [];
  for (const conn of connections.values()) {
    onlineUsers.push({
      id: conn.user.id,
      nombre: conn.user.nombre,
      email: conn.user.email
    });
  }

  const payload = JSON.stringify({ online: onlineUsers });
  for (const conn of connections.values()) {
    try {
      conn.res.write(`event: presence\ndata: ${payload}\n\n`);
    } catch (err) {
      // ignore
    }
  }
}

function handlePresencia(req, res) {
  const user = auth.getRequestUser(req);
  if (!user) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Inicia sesion para usar el telefono.', code: 'NO_AUTENTICADO' }));
    return;
  }

  // Si ya existia conexion, cerrarla
  cleanUserConnection(user.email);

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive'
  });
  res.write('\n'); // Enviar byte inicial

  // Enviar mensaje inicial de conexion exitosa
  res.write(`event: registered\ndata: ${JSON.stringify({ user })}\n\n`);

  const keepAliveInterval = setInterval(() => {
    try {
      res.write(': keepalive\n\n');
    } catch (e) {
      cleanUserConnection(user.email);
    }
  }, 15000);

  connections.set(user.email, { res, user, keepAliveInterval });

  broadcastPresence();

  req.on('close', () => {
    cleanUserConnection(user.email);
  });
}

function handleSignal(req, res, body) {
  const user = auth.getRequestUser(req);
  if (!user) {
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'No autenticado.', code: 'NO_AUTENTICADO' }));
    return;
  }

  const toEmail = String(body.to || '').trim().toLowerCase();
  const type = String(body.type || '');

  if (!toEmail) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Destinatario no especificado.', code: 'DATOS_INVALIDOS' }));
    return;
  }

  const targetConn = connections.get(toEmail);
  if (!targetConn) {
    // Si enviamos una llamada y no esta disponible, devolver 404
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Usuario no conectado o fuera de linea.', code: 'FUERA_DE_LINEA' }));
    return;
  }

  try {
    targetConn.res.write(`event: signal\ndata: ${JSON.stringify({
      from: user.email,
      fromName: user.nombre,
      type,
      offer: body.offer,
      answer: body.answer,
      candidate: body.candidate
    })}\n\n`);
  } catch (err) {
    // ignore
  }

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ ok: true }));
}

module.exports = {
  handlePresencia,
  handleSignal,
  connections
};
