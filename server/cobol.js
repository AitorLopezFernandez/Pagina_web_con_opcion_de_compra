'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const config = require('./config');

const PROGRAMS = ['REGISTRO', 'USUARIO', 'COTIZAR', 'CONFIRMAR', 'PEDIDOS'];
const MAX_OUTPUT = 1024 * 1024;
const TIMEOUT_MS = 20000;

let queue = Promise.resolve();

function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`;
}

function missingBinaries() {
  return PROGRAMS.filter((p) => !fs.existsSync(path.join(config.ROOT, 'cobol', 'bin', p)));
}

class CobolError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'CobolError';
    this.code = code;
  }
}

function parseOutput(stdout) {
  const lines = String(stdout || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+$/, ''))
    .filter((line) => line.trim().length > 0);

  const items = [];
  const orders = [];
  let okLine = null;
  let errorLine = null;
  let sawEnd = false;

  for (const line of lines) {
    const parts = line.split('|').map((part) => part.trim());
    const tag = parts[0];
    if (tag === 'ERROR') {
      errorLine = parts;
    } else if (tag === 'OK') {
      okLine = parts;
    } else if (tag === 'ITEM') {
      items.push({ code: parts[1], name: parts[2], unitCents: Number(parts[3]), qty: Number(parts[4]) });
    } else if (tag === 'PEDIDO') {
      orders.push({
        id: parts[1],
        fecha: parts[2],
        resumen: parts[3],
        total: Number(parts[4]),
        estado: parts[5]
      });
    } else if (tag === 'END') {
      sawEnd = true;
    }
  }

  if (errorLine) {
    return { ok: false, code: errorLine[1] || 'ERROR_COBOL', message: errorLine.slice(2).join('|') || 'Error en COBOL', lines, items, orders };
  }
  if (okLine) {
    return { ok: true, fields: okLine.slice(1), items, orders, lines };
  }
  if (sawEnd) {
    return { ok: true, fields: [], items, orders, lines };
  }
  return { ok: false, code: 'SIN_RESPUESTA', message: 'COBOL no devolvio una respuesta valida', lines };
}

function execute(program, lines) {
  return new Promise((resolve, reject) => {
    if (!PROGRAMS.includes(program)) {
      reject(new CobolError('PROGRAMA_INVALIDO', 'Programa COBOL no permitido'));
      return;
    }

    const command = `cd ${shellQuote(config.WSL_PROJECT_DIR)} && exec ./cobol/bin/${program}`;
    const args = ['-d', config.WSL_DISTRO, '--', 'bash', '-lc', command];

    let child;
    try {
      if (process.platform === 'win32') {
        const command = `cd ${shellQuote(config.WSL_PROJECT_DIR)} && exec ./cobol/bin/${program}`;
        const args = ['-d', config.WSL_DISTRO, '--', 'bash', '-lc', command];
        child = spawn('wsl.exe', args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
      } else {
        const binPath = path.join(config.ROOT, 'cobol', 'bin', program);
        child = spawn(binPath, [], { stdio: ['pipe', 'pipe', 'pipe'] });
      }
    } catch (err) {
      reject(new CobolError('COBOL_NO_DISPONIBLE', 'No se pudo iniciar el proceso para ejecutar COBOL'));
      return;
    }

    let stdout = '';
    let stderr = '';
    let finished = false;

    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      try { child.kill(); } catch (err) { /* ignore */ }
      reject(new CobolError('TIEMPO_AGOTADO', 'COBOL tardo demasiado en responder'));
    }, TIMEOUT_MS);

    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      if (stdout.length < MAX_OUTPUT) stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      if (stderr.length < MAX_OUTPUT) stderr += chunk;
    });
    child.on('error', (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      reject(new CobolError('WSL_NO_DISPONIBLE', `No se pudo ejecutar WSL: ${err.message}`));
    });
    child.on('close', (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      const parsed = parseOutput(stdout);
      if (parsed.ok || (parsed.code && parsed.code !== 'SIN_RESPUESTA')) {
        resolve(parsed);
        return;
      }
      const detail = stderr.trim() || `codigo de salida ${code}`;
      reject(new CobolError('ERROR_EJECUCION', `Error al ejecutar COBOL (${program}): ${detail}`));
    });

    child.stdin.on('error', () => { /* el proceso puede cerrar stdin antes de tiempo */ });
    child.stdin.write(lines.join('\n') + '\n');
    child.stdin.end();
  });
}

function runCobol(program, lines) {
  const task = queue.then(() => execute(program, lines));
  queue = task.catch(() => {});
  return task;
}

module.exports = {
  PROGRAMS,
  CobolError,
  missingBinaries,
  parseOutput,
  runCobol
};
