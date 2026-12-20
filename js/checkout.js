'use strict';

window.Checkout = (function () {
  let busy = false;
  let confirming = false;
  let lastSessionId = null;

  function getEl(id) {
    return document.getElementById(id);
  }

  function setHint(text, warning) {
    const hint = getEl('checkout-hint');
    if (!hint) return;
    hint.textContent = text;
    hint.classList.toggle('is-warning', Boolean(warning));
  }

  function cleanUrl() {
    if (window.history && typeof window.history.replaceState === 'function') {
      window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
    }
  }

  function setSuccessState(mode) {
    const title = getEl('exito-title');
    const text = getEl('exito-texto');
    const details = getEl('exito-detalles');
    const btnOrders = getEl('btn-ver-pedidos');
    const btnRetry = getEl('btn-reintentar-pago');

    if (mode === 'loading') {
      if (title) title.textContent = 'Confirmando tu pago...';
      if (text) text.textContent = 'Estamos verificando el pago con Stripe y registrando tu pedido. No cierres esta ventana.';
      if (details) {
        details.hidden = true;
        details.textContent = '';
      }
      if (btnOrders) btnOrders.hidden = true;
      if (btnRetry) btnRetry.hidden = true;
    } else if (mode === 'success') {
      if (title) title.textContent = '¡Gracias por tu compra!';
      if (text) text.textContent = 'Tu pago se ha verificado con 3D Secure y el pedido se ha registrado correctamente.';
      if (btnOrders) btnOrders.hidden = false;
      if (btnRetry) btnRetry.hidden = true;
    } else if (mode === 'pending') {
      if (title) title.textContent = 'Pago pendiente de confirmación';
      if (text) text.textContent = 'Stripe todavía no ha confirmado el pago. Si ya has pagado, espera unos segundos y pulsa «Reintentar confirmación».';
      if (details) details.hidden = true;
      if (btnOrders) btnOrders.hidden = true;
      if (btnRetry) btnRetry.hidden = false;
    } else if (mode === 'error') {
      if (title) title.textContent = 'No se pudo confirmar el pedido';
      if (btnOrders) btnOrders.hidden = true;
      if (btnRetry) btnRetry.hidden = false;
    }
  }

  function renderDetails(pedido) {
    const details = getEl('exito-detalles');
    if (!details) return;
    details.textContent = '';
    const totalNum = Number(pedido.total);
    const rows = [
      ['Pedido', pedido.orderId || '—'],
      ['Estado', !pedido.status || pedido.status === 'PAGADO' ? 'Pagado' : String(pedido.status)],
      ['Total', UI.formatEuro(Math.round((Number.isFinite(totalNum) ? totalNum : 0) * 100))],
      ['Seguridad', 'Stripe · 3D Secure']
    ];
    rows.forEach(function (row) {
      const div = document.createElement('div');
      const label = document.createElement('span');
      label.textContent = row[0];
      const value = document.createElement('span');
      value.textContent = row[1];
      div.appendChild(label);
      div.appendChild(value);
      details.appendChild(div);
    });
    details.hidden = false;
  }

  async function confirmPayment(sessionId) {
    if (!sessionId || confirming) return;
    confirming = true;
    lastSessionId = sessionId;
    const modal = getEl('modal-exito');
    setSuccessState('loading');
    if (modal && !modal.open) {
      try {
        modal.showModal();
      } catch (err) {
        /* si no se puede abrir el modal, el resultado se muestra con toasts */
      }
    }
    try {
      const data = await Api.get('/api/checkout/confirm?session_id=' + encodeURIComponent(sessionId));
      const pedido = data.pedido || {};
      Cart.clear();
      cleanUrl();
      lastSessionId = null;
      renderDetails(pedido);
      setSuccessState('success');
      UI.toast('Pago confirmado. Pedido ' + (pedido.orderId || '') + '.', 'success');
    } catch (err) {
      cleanUrl();
      if (err.status === 401) {
        if (modal && modal.open) modal.close();
        Auth.invalidate();
        Auth.openModal('login', function () { confirmPayment(sessionId); });
        UI.toast('Inicia sesión para confirmar tu pedido.', 'info');
        return;
      }
      if (err.code === 'PAGO_NO_COMPLETADO') {
        setSuccessState('pending');
        return;
      }
      setSuccessState('error');
      const text = getEl('exito-texto');
      if (text) text.textContent = err.message || 'Ha ocurrido un error al confirmar el pago.';
      UI.toast(err.message || 'No se pudo confirmar el pago.', 'error');
    } finally {
      confirming = false;
    }
  }

  async function start() {
    if (busy) return;
    if (!Cart.count()) {
      UI.toast('Tu carrito está vacío.', 'info');
      return;
    }
    if (!Auth.isLoggedIn()) {
      Auth.openModal('login', function () { start(); });
      UI.toast('Inicia sesión o crea una cuenta para completar el pago.', 'info');
      return;
    }
    const button = getEl('btn-checkout');
    busy = true;
    UI.setBusy(button, true, 'Preparando pago...');
    try {
      const data = await Api.post('/api/checkout', { items: Cart.getItems() });
      if (!data.url || !/^https:\/\/checkout\.stripe\.com\//.test(data.url)) {
        throw new Error('Stripe no devolvió una dirección de pago válida.');
      }
      setHint('Redirigiendo a Stripe Checkout...', false);
      window.location.assign(data.url);
    } catch (err) {
      busy = false;
      UI.setBusy(button, false);
      if (err.status === 401) {
        Auth.invalidate();
        Auth.openModal('login', function () { start(); });
        UI.toast('Tu sesión ha caducado. Vuelve a iniciar sesión.', 'info');
        return;
      }
      if (err.code === 'STRIPE_NO_CONFIG') {
        setHint(err.message, true);
      }
      UI.toast(err.message, 'error');
    }
  }

  function resetBusy() {
    if (!busy) return;
    busy = false;
    UI.setBusy(getEl('btn-checkout'), false);
    setHint('Se abrirá la pasarela segura de Stripe con 3D Secure. Podrás pagar con tarjeta.', false);
  }

  async function loadConfig() {
    try {
      const data = await Api.get('/api/config');
      if (data.stripeConfigured) {
        setHint('Se abrirá la pasarela segura de Stripe con 3D Secure. Podrás pagar con tarjeta.', false);
      } else {
        setHint('El pago real aún no está activado: falta configurar las claves de Stripe en el servidor (.env).', true);
      }
    } catch (err) {
      /* sin conexión: se mantiene el aviso por defecto */
    }
  }

  async function handleReturn() {
    const params = new URLSearchParams(window.location.search);
    const pago = params.get('pago');
    if (pago === 'cancelado') {
      cleanUrl();
      UI.toast('Pago cancelado. No se ha realizado ningún cargo.', 'info');
      return;
    }
    if (pago === 'ok') {
      const sessionId = params.get('session_id');
      if (sessionId) {
        await confirmPayment(sessionId);
      } else {
        cleanUrl();
        UI.toast('No se recibió el identificador del pago. Revisa «Mis pedidos».', 'error');
      }
    }
  }

  function init() {
    const btnCheckout = getEl('btn-checkout');
    if (btnCheckout) btnCheckout.addEventListener('click', start);
    const btnOrders = getEl('btn-ver-pedidos');
    if (btnOrders) {
      btnOrders.addEventListener('click', function () {
        const modal = getEl('modal-exito');
        if (modal && modal.open) modal.close();
        Auth.openOrders();
      });
    }
    const btnRetry = getEl('btn-reintentar-pago');
    if (btnRetry) {
      btnRetry.addEventListener('click', function () {
        if (lastSessionId) confirmPayment(lastSessionId);
      });
    }
    window.addEventListener('pageshow', function (event) {
      if (event.persisted) resetBusy();
    });
    loadConfig();
    handleReturn();
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    start: start,
    confirmPayment: confirmPayment
  };
})();
