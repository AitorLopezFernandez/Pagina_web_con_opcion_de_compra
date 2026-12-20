'use strict';

document.addEventListener('DOMContentLoaded', function () {
  const frame = document.getElementById('mapa-frame');
  const loadBtn = document.getElementById('btn-cargar-mapa');
  const note = document.getElementById('mapa-nota');
  const link = document.getElementById('mapa-enlace');
  const tabs = Array.prototype.slice.call(document.querySelectorAll('.map-tab'));
  if (!frame || !loadBtn) return;
  let loaded = false;

  function activeTab() {
    return tabs.find(function (tab) { return tab.classList.contains('is-active'); }) || null;
  }

  function currentQuery() {
    const tab = activeTab();
    return tab && tab.dataset.mapa ? tab.dataset.mapa : frame.dataset.mapaActivo;
  }

  function loadMap() {
    const query = currentQuery();
    if (!query) return;
    loaded = true;
    frame.textContent = '';
    const tab = activeTab();
    const iframe = document.createElement('iframe');
    iframe.className = 'map-iframe';
    iframe.src = 'https://www.google.com/maps?q=' + encodeURIComponent(query) + '&output=embed&hl=es&z=15';
    iframe.title = 'Mapa de ' + ((tab && tab.dataset.mapaNota) || query);
    iframe.loading = 'lazy';
    iframe.referrerPolicy = 'no-referrer-when-downgrade';
    iframe.setAttribute('allowfullscreen', '');
    frame.appendChild(iframe);
  }

  function activate(tab) {
    tabs.forEach(function (item) {
      const on = item === tab;
      item.classList.toggle('is-active', on);
      item.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (tab.dataset.mapa) frame.dataset.mapaActivo = tab.dataset.mapa;
    if (note && tab.dataset.mapaNota) note.textContent = tab.dataset.mapaNota;
    if (link && tab.dataset.mapaUrl) link.href = tab.dataset.mapaUrl;
    if (loaded) loadMap();
  }

  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () { activate(tab); });
    tab.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      const next = tabs[(index + delta + tabs.length) % tabs.length];
      activate(next);
      next.focus();
    });
  });

  loadBtn.addEventListener('click', loadMap);
});
