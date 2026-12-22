'use strict';

/* =========================================================
   Aitor López Fernández — Gestor i18n Local
   ========================================================= */

function applyTranslations(lang) {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.es;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (dict[key]) {
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        el.placeholder = dict[key];
      } else {
        el.textContent = dict[key];
      }
    }
  });
  document.documentElement.setAttribute('lang', lang);
}

function initLocalI18n() {
  const select = document.getElementById('cyber-lang-select');
  if (!select) return;

  const savedLang = localStorage.getItem('selected_language') || 'es';
  select.value = TRANSLATIONS[savedLang] ? savedLang : 'es';
  applyTranslations(select.value);

  select.addEventListener('change', (e) => {
    const langCode = e.target.value;
    localStorage.setItem('selected_language', langCode);
    applyTranslations(langCode);
  });
}

document.addEventListener('DOMContentLoaded', initLocalI18n);
