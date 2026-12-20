'use strict';

window.Auth = (function () {
  let currentUser = null;
  let pendingAction = null;

  function getUser() {
    return currentUser;
  }

  function isLoggedIn() {
    return Boolean(currentUser);
  }

  function initialsOf(name) {
    const parts = String(name || 'A').trim().split(/\s+/).filter(Boolean).slice(0, 2);
    const initials = parts.map(function (part) { return part.charAt(0).toUpperCase(); }).join('');
    return initials || 'A';
  }

  function setUser(user) {
    currentUser = user || null;
    renderHeader();
    document.dispatchEvent(new CustomEvent('auth:change', { detail: { user: currentUser } }));
  }

  function invalidate() {
    setUser(null);
  }

  function renderHeader() {
    const btnAuth = document.getElementById('btn-auth');
    const chip = document.getElementById('user-chip');
    const name = document.getElementById('user-name');
    const initials = document.getElementById('user-initials');
    const btnOrders = document.getElementById('btn-pedidos');
    const btnLogout = document.getElementById('btn-logout');
    if (!btnAuth || !chip || !name || !initials || !btnOrders || !btnLogout) return;

    if (currentUser) {
      btnAuth.hidden = true;
      chip.hidden = false;
      btnOrders.hidden = false;
      btnLogout.hidden = false;
      name.textContent = currentUser.nombre;
      initials.textContent = initialsOf(currentUser.nombre);
      chip.title = currentUser.email;
    } else {
      btnAuth.hidden = false;
      chip.hidden = true;
      btnOrders.hidden = true;
      btnLogout.hidden = true;
      name.textContent = 'Cuenta';
      initials.textContent = 'A';
      chip.removeAttribute('title');
    }
  }

  function getModal() {
    return document.getElementById('modal-auth');
  }

  function showError(el, message) {
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
  }

  function hideError(el) {
    if (!el) return;
    el.hidden = true;
    el.textContent = '';
  }

  function clearErrors() {
    hideError(document.getElementById('login-error'));
    hideError(document.getElementById('registro-error'));
  }

  function resetToggles() {
    document.querySelectorAll('.input-wrap').forEach(function (wrap) {
      const input = wrap.querySelector('input');
      const btn = wrap.querySelector('[data-toggle-password]');
      if (!input || !btn) return;
      input.type = 'password';
      btn.textContent = 'Mostrar';
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', 'Mostrar contraseña');
    });
  }

  function switchTab(tab) {
    const isRegistro = tab === 'registro';
    document.querySelectorAll('[data-auth-tab]').forEach(function (btn) {
      const active = btn.getAttribute('data-auth-tab') === (isRegistro ? 'registro' : 'login');
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    const loginForm = document.getElementById('form-login');
    const regForm = document.getElementById('form-registro');
    if (loginForm) loginForm.hidden = isRegistro;
    if (regForm) regForm.hidden = !isRegistro;
    const title = document.getElementById('auth-title');
    if (title) title.textContent = isRegistro ? 'Crear cuenta' : 'Iniciar sesión';
    clearErrors();
  }

  function openModal(mode, callback) {
    if (typeof mode === 'function') {
      callback = mode;
      mode = 'login';
    }
    pendingAction = typeof callback === 'function' ? callback : null;
    const modal = getModal();
    if (!modal) return;
    const tab = mode === 'registro' ? 'registro' : 'login';
    switchTab(tab);
    if (!modal.open) modal.showModal();
    const form = document.getElementById(tab === 'registro' ? 'form-registro' : 'form-login');
    const firstInput = form && form.querySelector('input');
    if (firstInput) window.setTimeout(function () { firstInput.focus(); }, 40);
  }

  function closeModal() {
    const modal = getModal();
    if (modal && modal.open) modal.close();
  }

  async function onLoginSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const errorEl = document.getElementById('login-error');
    hideError(errorEl);
    const email = String(form.elements.email.value || '').trim();
    const password = String(form.elements.password.value || '');
    if (!email || !password) {
      showError(errorEl, 'Introduce tu email y tu contraseña.');
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    UI.setBusy(submit, true, 'Entrando...');
    try {
      const data = await Api.post('/api/login', { email: email, password: password });
      const action = pendingAction;
      pendingAction = null;
      form.reset();
      resetToggles();
      setUser(data.usuario);
      closeModal();
      UI.toast('Sesión iniciada. Hola, ' + data.usuario.nombre + '.', 'success');
      if (action) action();
    } catch (err) {
      showError(errorEl, err.message);
    } finally {
      UI.setBusy(submit, false);
    }
  }

  async function onRegisterSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const errorEl = document.getElementById('registro-error');
    hideError(errorEl);
    const nombre = String(form.elements.nombre.value || '').trim().replace(/\s+/g, ' ');
    const email = String(form.elements.email.value || '').trim().toLowerCase();
    const password = String(form.elements.password.value || '');
    if (nombre.length < 2 || nombre.length > 80) {
      showError(errorEl, 'El nombre debe tener entre 2 y 80 caracteres.');
      return;
    }
    if (/[|\r\n]/.test(nombre)) {
      showError(errorEl, 'El nombre contiene caracteres no permitidos.');
      return;
    }
    if (!/^[^\s@|]+@[^\s@|]+\.[^\s@|]+$/.test(email)) {
      showError(errorEl, 'Escribe un email válido.');
      return;
    }
    if (password.length < 8 || password.length > 128 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      showError(errorEl, 'La contraseña debe tener entre 8 y 128 caracteres, con al menos una letra y un número.');
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    UI.setBusy(submit, true, 'Creando cuenta...');
    try {
      const data = await Api.post('/api/registro', { nombre: nombre, email: email, password: password });
      const action = pendingAction;
      pendingAction = null;
      form.reset();
      resetToggles();
      setUser(data.usuario);
      closeModal();
      UI.toast('Cuenta creada. Sesión iniciada como ' + data.usuario.nombre + '.', 'success');
      if (action) action();
    } catch (err) {
      showError(errorEl, err.message);
    } finally {
      UI.setBusy(submit, false);
    }
  }

  async function logout() {
    const btn = document.getElementById('btn-logout');
    if (btn) btn.disabled = true;
    try {
      await Api.post('/api/logout', {});
      setUser(null);
      closeOrders();
      UI.toast('Sesión cerrada.', 'info');
    } catch (err) {
      UI.toast(err.message, 'error');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function formatDate(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (!match) return String(value || '');
    return match[3] + '/' + match[2] + '/' + match[1] + ' ' + match[4] + ':' + match[5];
  }

  function renderOrders(list, pedidos) {
    list.textContent = '';
    if (!pedidos.length) {
      const empty = document.createElement('p');
      empty.className = 'orders-empty';
      empty.textContent = 'Todavía no tienes pedidos. Cuando completes un pago aparecerá aquí.';
      list.appendChild(empty);
      return;
    }
    pedidos.slice().reverse().forEach(function (pedido) {
      const card = document.createElement('article');
      card.className = 'order-card';

      const top = document.createElement('div');
      top.className = 'order-card__top';
      const id = document.createElement('span');
      id.className = 'order-card__id';
      id.textContent = pedido.id || 'Pedido';
      const date = document.createElement('span');
      date.className = 'order-card__date';
      date.textContent = formatDate(pedido.fecha);
      top.appendChild(id);
      top.appendChild(date);
      card.appendChild(top);

      const summary = document.createElement('p');
      summary.className = 'order-card__summary';
      summary.textContent = Catalogo.mejorarTexto(pedido.resumen || '');
      card.appendChild(summary);

      const bottom = document.createElement('div');
      bottom.className = 'order-card__bottom';
      const total = document.createElement('span');
      total.className = 'order-card__total';
      const totalNum = Number(pedido.total);
      total.textContent = UI.formatEuro(Math.round((Number.isFinite(totalNum) ? totalNum : 0) * 100));
      const badge = document.createElement('span');
      const estado = String(pedido.estado || 'PAGADO').trim();
      badge.className = 'badge' + (estado === 'PAGADO' ? ' badge--live' : '');
      badge.textContent = estado === 'PAGADO' ? 'Pagado' : estado;
      bottom.appendChild(total);
      bottom.appendChild(badge);
      card.appendChild(bottom);

      list.appendChild(card);
    });
  }

  function closeOrders() {
    const modal = document.getElementById('modal-pedidos');
    if (modal && modal.open) modal.close();
  }

  async function openOrders() {
    if (!currentUser) {
      openModal('login');
      UI.toast('Inicia sesión para ver tus pedidos.', 'info');
      return;
    }
    const modal = document.getElementById('modal-pedidos');
    const list = document.getElementById('pedidos-lista');
    if (!modal || !list) return;
    list.textContent = '';
    const loading = document.createElement('p');
    loading.className = 'orders-loading';
    loading.textContent = 'Cargando pedidos...';
    list.appendChild(loading);
    if (!modal.open) modal.showModal();
    try {
      const data = await Api.get('/api/pedidos');
      if (!currentUser) return;
      renderOrders(list, Array.isArray(data.pedidos) ? data.pedidos : []);
    } catch (err) {
      if (err.status === 401) {
        setUser(null);
        closeOrders();
        openModal('login');
        UI.toast('Tu sesión ha caducado. Vuelve a iniciar sesión.', 'info');
        return;
      }
      list.textContent = '';
      const empty = document.createElement('p');
      empty.className = 'orders-empty';
      empty.textContent = err.message;
      list.appendChild(empty);
    }
  }

  function bindToggle(btn) {
    btn.setAttribute('aria-label', 'Mostrar contraseña');
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', function () {
      const wrap = btn.closest('.input-wrap');
      const input = wrap && wrap.querySelector('input');
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      btn.textContent = show ? 'Ocultar' : 'Mostrar';
      btn.setAttribute('aria-pressed', show ? 'true' : 'false');
      btn.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
    });
  }

  async function init() {
    renderHeader();
    const modal = getModal();
    if (modal) {
      modal.addEventListener('close', function () {
        pendingAction = null;
        resetToggles();
      });
    }
    document.querySelectorAll('[data-auth-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-auth-tab'));
      });
    });
    document.querySelectorAll('[data-toggle-password]').forEach(bindToggle);
    const loginForm = document.getElementById('form-login');
    const regForm = document.getElementById('form-registro');
    if (loginForm) loginForm.addEventListener('submit', onLoginSubmit);
    if (regForm) regForm.addEventListener('submit', onRegisterSubmit);
    const btnAuth = document.getElementById('btn-auth');
    if (btnAuth) btnAuth.addEventListener('click', function () { openModal('login'); });
    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) btnLogout.addEventListener('click', logout);
    const btnOrders = document.getElementById('btn-pedidos');
    if (btnOrders) btnOrders.addEventListener('click', openOrders);
    try {
      const data = await Api.get('/api/sesion');
      setUser(data.usuario || null);
    } catch (err) {
      setUser(null);
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    getUser: getUser,
    isLoggedIn: isLoggedIn,
    setUser: setUser,
    invalidate: invalidate,
    openModal: openModal,
    closeModal: closeModal,
    openOrders: openOrders,
    logout: logout
  };
})();
