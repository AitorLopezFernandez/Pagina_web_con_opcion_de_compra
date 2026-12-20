'use strict';

(function () {
  const SERVICIOS = {
    PC: {
      codigo: 'PC',
      nombre: 'Reparación y puesta a punto de PC',
      unidad: 'servicio',
      precio: 40,
      icono: 'i-tools'
    },
    SOPORTE: {
      codigo: 'SOPORTE',
      nombre: 'Soporte informático',
      unidad: 'hora',
      precio: 25,
      icono: 'i-user'
    },
    WEB: {
      codigo: 'WEB',
      nombre: 'Desarrollo web y aplicaciones',
      unidad: 'proyecto',
      precio: 300,
      icono: 'i-code'
    },
    AUDITORIA: {
      codigo: 'AUDITORIA',
      nombre: 'Auditoría básica de ciberseguridad',
      unidad: 'servicio',
      precio: 120,
      icono: 'i-shield'
    },
    CLASES: {
      codigo: 'CLASES',
      nombre: 'Clases de programación',
      unidad: 'hora',
      precio: 20,
      icono: 'i-code'
    }
  };

  const ACENTOS = [
    [/\bReparacion\b/g, 'Reparación'],
    [/\binformatico\b/gi, 'informático'],
    [/\bAuditoria\b/g, 'Auditoría'],
    [/\bbasica\b/gi, 'básica'],
    [/\bprogramacion\b/gi, 'programación']
  ];

  function get(codigo) {
    const key = String(codigo || '').toUpperCase();
    return Object.prototype.hasOwnProperty.call(SERVICIOS, key) ? SERVICIOS[key] : null;
  }

  function exists(codigo) {
    return Boolean(get(codigo));
  }

  function list() {
    return Object.keys(SERVICIOS).map(function (key) { return SERVICIOS[key]; });
  }

  function precioCents(codigo) {
    const info = get(codigo);
    return info ? Math.round(info.precio * 100) : 0;
  }

  function mejorarTexto(texto) {
    let out = String(texto || '');
    ACENTOS.forEach(function (pair) {
      out = out.replace(pair[0], pair[1]);
    });
    return out;
  }

  window.Catalogo = {
    get: get,
    exists: exists,
    list: list,
    precioCents: precioCents,
    mejorarTexto: mejorarTexto
  };
})();
