'use strict';

window.Cart = (function () {
  const STORAGE_KEY = 'al_carrito_v1';
  const MAX_QTY = 24;
  const MAX_DISTINCT = 10;
  let items = [];
  let panelOpen = false;
  let lastFocus = null;

  function sanitize(raw) {
    if (!Array.isArray(raw)) return [];
    const result = [];
    raw.forEach(function (entry) {
      if (!entry) return;
      const codigo = String(entry.codigo || '').toUpperCase();
      const cantidad = Number(entry.cantidad);
      if (!Catalogo.exists(codigo) || !Number.isInteger(cantidad) || cantidad < 1) return;
      const existing = result.find(function (it) { return it.codigo === codigo; });
      if (existing) {
        existing.cantidad = Math.min(MAX_QTY, existing.cantidad + cantidad);
      } else if (result.length < MAX_DISTINCT) {
        result.push({ codigo: codigo, cantidad: Math.min(MAX_QTY, cantidad) });
      }
    });
    return result;
  }

  function load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      items = sanitize(raw ? JSON.parse(raw) : []);
    } catch (err) {
      items = [];
    }
  }

  function save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (err) {
      /* el carrito sigue funcionando en memoria */
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function findItem(codigo) {
    return items.find(function (it) { return it.codigo === codigo; }) || null;
  }

  function count() {
    return items.reduce(function (sum, it) { return sum + it.cantidad; }, 0);
  }

  function totalCents() {
    return items.reduce(function (sum, it) {
      return sum + Catalogo.precioCents(it.codigo) * it.cantidad;
    }, 0);
  }

  function getItems() {
    return items.map(function (it) {
      return { codigo: it.codigo, cantidad: it.cantidad };
    });
  }

  function summary() {
    const total = totalCents();
    const base = Math.round(total / 1.21);
    return { total: total, base: base, iva: total - base };
  }

  function notifyChange() {
    document.dispatchEvent(new CustomEvent('cart:change', {
      detail: { count: count(), items: getItems() }
    }));
  }

  function render() {
    const badge = document.getElementById('cart-count');
    const container = document.getElementById('cart-items');
    const empty = document.getElementById('cart-empty');
    const foot = document.getElementById('cart-foot');
    if (!container || !empty || !foot) return;

    const totalQty = count();
    if (badge) {
      badge.textContent = String(totalQty);
      badge.hidden = totalQty === 0;
    }
    container.textContent = '';
    if (items.length === 0) {
      container.hidden = true;
      empty.hidden = false;
      foot.hidden = true;
      return;
    }
    container.hidden = false;
    empty.hidden = true;
    foot.hidden = false;

    items.forEach(function (item) {
      const info = Catalogo.get(item.codigo);
      if (!info) return;
      const priceCents = Catalogo.precioCents(item.codigo);
      const card = el('div', 'cart-item');
      card.dataset.codigo = item.codigo;

      const top = el('div', 'cart-item__top');
      const infoWrap = el('div');
      infoWrap.appendChild(el('p', 'cart-item__name', info.nombre));
      infoWrap.appendChild(el('p', 'cart-item__unit', UI.formatEuro(priceCents) + ' / ' + info.unidad));
      const removeBtn = el('button', 'cart-item__remove');
      removeBtn.type = 'button';
      removeBtn.dataset.action = 'remove';
      removeBtn.setAttribute('aria-label', 'Quitar ' + info.nombre);
      removeBtn.appendChild(UI.icon('i-trash'));
      top.appendChild(infoWrap);
      top.appendChild(removeBtn);
      card.appendChild(top);

      const bottom = el('div', 'cart-item__bottom');
      const qty = el('div', 'qty');
      qty.setAttribute('role', 'group');
      qty.setAttribute('aria-label', 'Cantidad de ' + info.nombre);
      const less = el('button', '', '−');
      less.type = 'button';
      less.dataset.action = 'menos';
      less.setAttribute('aria-label', 'Reducir cantidad de ' + info.nombre);
      const num = el('span', '', String(item.cantidad));
      num.setAttribute('aria-live', 'polite');
      const more = el('button', '', '+');
      more.type = 'button';
      more.dataset.action = 'mas';
      more.setAttribute('aria-label', 'Aumentar cantidad de ' + info.nombre);
      qty.appendChild(less);
      qty.appendChild(num);
      qty.appendChild(more);
      bottom.appendChild(qty);
      bottom.appendChild(el('span', 'cart-item__price', UI.formatEuro(priceCents * item.cantidad)));
      card.appendChild(bottom);
      container.appendChild(card);
    });

    const totals = summary();
    const baseEl = document.getElementById('cart-base');
    const ivaEl = document.getElementById('cart-iva');
    const totalEl = document.getElementById('cart-total');
    if (baseEl) baseEl.textContent = UI.formatEuro(totals.base);
    if (ivaEl) ivaEl.textContent = UI.formatEuro(totals.iva);
    if (totalEl) totalEl.textContent = UI.formatEuro(totals.total);
  }

  function add(codigo, cantidad) {
    const code = String(codigo || '').toUpperCase();
    const info = Catalogo.get(code);
    if (!info) return false;
    const qty = Number(cantidad) || 1;
    const existing = findItem(code);
    if (!existing && items.length >= MAX_DISTINCT) {
      UI.toast('Puedes añadir hasta ' + MAX_DISTINCT + ' servicios distintos.', 'error');
      return false;
    }
    const current = existing ? existing.cantidad : 0;
    const next = current + qty;
    if (next > MAX_QTY) {
      UI.toast('Máximo ' + MAX_QTY + ' unidades por servicio.', 'info');
      if (existing) existing.cantidad = MAX_QTY;
      else items.push({ codigo: code, cantidad: MAX_QTY });
    } else if (existing) {
      existing.cantidad = next;
    } else {
      items.push({ codigo: code, cantidad: next });
    }
    save();
    render();
    notifyChange();
    return true;
  }

  function setQty(codigo, cantidad) {
    const existing = findItem(codigo);
    if (!existing) return;
    let qty = Number(cantidad);
    if (!Number.isInteger(qty) || qty < 1) {
      remove(codigo);
      return;
    }
    if (qty > MAX_QTY) {
      qty = MAX_QTY;
      UI.toast('Máximo ' + MAX_QTY + ' unidades por servicio.', 'info');
    }
    existing.cantidad = qty;
    save();
    render();
    notifyChange();
  }

  function remove(codigo) {
    const before = items.length;
    items = items.filter(function (it) { return it.codigo !== codigo; });
    if (items.length === before) return;
    save();
    render();
    notifyChange();
  }

  function clear() {
    items = [];
    save();
    render();
    notifyChange();
  }

  function open() {
    const panel = document.getElementById('cart-panel');
    const backdrop = document.getElementById('cart-backdrop');
    if (!panel || !backdrop || panelOpen) return;
    panelOpen = true;
    lastFocus = document.activeElement;
    render();
    backdrop.hidden = false;
    panel.hidden = false;
    void panel.offsetWidth;
    panel.classList.add('is-open');
    document.body.classList.add('no-scroll');
    const closeBtn = document.getElementById('btn-cerrar-carrito');
    if (closeBtn) window.setTimeout(function () { closeBtn.focus(); }, 60);
  }

  function close() {
    const panel = document.getElementById('cart-panel');
    const backdrop = document.getElementById('cart-backdrop');
    if (!panel || !backdrop || !panelOpen) return;
    panelOpen = false;
    panel.classList.remove('is-open');
    document.body.classList.remove('no-scroll');
    window.setTimeout(function () {
      if (panelOpen) return;
      panel.hidden = true;
      backdrop.hidden = true;
    }, 300);
    if (lastFocus && document.contains(lastFocus) && typeof lastFocus.focus === 'function') {
      lastFocus.focus();
    }
    lastFocus = null;
  }

  function isOpen() {
    return panelOpen;
  }

  function focusAction(codigo, action) {
    const selector = '#cart-items .cart-item[data-codigo="' + codigo +
      '"] button[data-action="' + action + '"]';
    const target = document.querySelector(selector);
    if (target) target.focus();
  }

  function init() {
    load();
    render();
    document.querySelectorAll('.js-add-cart').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const codigo = btn.getAttribute('data-codigo');
        if (add(codigo, 1)) {
          const info = Catalogo.get(codigo);
          if (info) UI.toast('Añadido al carrito: ' + info.nombre + '.', 'success');
        }
      });
    });
    const btnCart = document.getElementById('btn-cart');
    if (btnCart) btnCart.addEventListener('click', open);
    const btnClose = document.getElementById('btn-cerrar-carrito');
    if (btnClose) btnClose.addEventListener('click', close);
    const backdrop = document.getElementById('cart-backdrop');
    if (backdrop) backdrop.addEventListener('click', close);
    const btnServices = document.getElementById('btn-ir-servicios');
    if (btnServices) btnServices.addEventListener('click', function () { close(); });
    const container = document.getElementById('cart-items');
    if (container) {
      container.addEventListener('click', function (event) {
        const btn = event.target.closest('button[data-action]');
        if (!btn) return;
        const card = btn.closest('.cart-item');
        if (!card) return;
        const codigo = card.dataset.codigo;
        const item = findItem(codigo);
        if (!item) return;
        const action = btn.dataset.action;
        const closeBtn = document.getElementById('btn-cerrar-carrito');
        if (action === 'mas') {
          setQty(codigo, item.cantidad + 1);
          focusAction(codigo, 'mas');
        } else if (action === 'menos') {
          const remaining = item.cantidad - 1;
          setQty(codigo, remaining);
          if (remaining >= 1) focusAction(codigo, 'menos');
          else if (closeBtn) closeBtn.focus();
        } else if (action === 'remove') {
          remove(codigo);
          UI.toast('Servicio eliminado del carrito.', 'info');
          if (closeBtn) closeBtn.focus();
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    add: add,
    setQty: setQty,
    remove: remove,
    clear: clear,
    open: open,
    close: close,
    isOpen: isOpen,
    getItems: getItems,
    count: count,
    totalCents: totalCents,
    summary: summary
  };
})();
