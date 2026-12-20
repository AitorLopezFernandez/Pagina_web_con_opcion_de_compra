'use strict';

(function () {
  const formatoEuro = new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR'
  });

  function formatEuro(cents) {
    const value = Number(cents);
    return formatoEuro.format((Number.isFinite(value) ? value : 0) / 100);
  }

  function toast(message, type) {
    const container = document.getElementById('toasts');
    if (!container) return;
    while (container.children.length >= 4) {
      container.removeChild(container.firstElementChild);
    }
    const el = document.createElement('div');
    el.className = 'toast toast--' + (type || 'info');
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.textContent = String(message || '');
    container.appendChild(el);
    window.setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 5400);
  }

  function setBusy(button, busy, busyLabel) {
    if (!button) return;
    if (busy) {
      if (!button.dataset.label) button.dataset.label = button.textContent;
      button.disabled = true;
      button.classList.add('is-loading');
      if (busyLabel) button.textContent = busyLabel;
    } else {
      button.disabled = false;
      button.classList.remove('is-loading');
      if (button.dataset.label) button.textContent = button.dataset.label;
    }
  }

  function icon(id, className) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon' + (className ? ' ' + className : ''));
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#' + id);
    svg.appendChild(use);
    return svg;
  }

  function makeError(message, code, status) {
    const err = new Error(message);
    err.code = code || 'ERROR';
    err.status = status || 0;
    return err;
  }

  async function request(method, url, body) {
    const options = {
      method: method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json' }
    };
    if (body !== undefined) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    let response;
    try {
      response = await fetch(url, options);
    } catch (err) {
      throw makeError('No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.', 'RED', 0);
    }
    let data = null;
    try {
      data = await response.json();
    } catch (err) {
      data = null;
    }
    if (!response.ok || !data || data.ok === false) {
      const message = data && data.error
        ? data.error
        : 'Ha ocurrido un error inesperado (' + response.status + ').';
      const code = data && data.code ? data.code : 'ERROR';
      throw makeError(message, code, response.status);
    }
    return data;
  }

  window.UI = {
    formatEuro: formatEuro,
    toast: toast,
    setBusy: setBusy,
    icon: icon
  };

  window.Api = {
    get: function (url) { return request('GET', url); },
    post: function (url, body) { return request('POST', url, body === undefined ? {} : body); }
  };
})();
