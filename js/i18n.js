'use strict';

/* =========================================================
   Aitor López Fernández — Módulo Multiidioma Directo
   ========================================================= */

function initI18n() {
  const select = document.getElementById('cyber-lang-select');
  if (!select) return;

  const savedLang = localStorage.getItem('selected_language') || 'es';
  select.value = savedLang;

  select.addEventListener('change', (e) => {
    const langCode = e.target.value;
    localStorage.setItem('selected_language', langCode);
    
    if (langCode === 'es') {
      document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
      document.cookie = 'googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=' + window.location.hostname;
      window.location.reload();
      return;
    }

    const cookieValue = `/es/${langCode}`;
    document.cookie = `googtrans=${cookieValue}; path=/;`;
    document.cookie = `googtrans=${cookieValue}; path=/; domain=` + window.location.hostname;
    window.location.reload();
  });

  // Cargar motor de Google Translate en segundo plano para aplicar la cookie
  if (!document.getElementById('google-translate-script')) {
    window.googleTranslateElementInit = function() {
      try {
        new google.translate.TranslateElement({ pageLanguage: 'es', autoDisplay: false }, 'google_translate_element');
      } catch (err) {}
    };
    const script = document.createElement('script');
    script.id = 'google-translate-script';
    script.src = '//translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    document.head.appendChild(script);
  }
}

document.addEventListener('DOMContentLoaded', initI18n);
