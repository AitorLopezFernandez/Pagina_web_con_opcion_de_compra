'use strict';

/* =========================================================
   Aitor López Fernández — Módulo Multiidioma (63 Idiomas)
   Traducción 100% de toda la página integrada con Google Translate.
   ========================================================= */

window.googleTranslateElementInit = function() {
  if (!document.getElementById('google_translate_element')) {
    const div = document.createElement('div');
    div.id = 'google_translate_element';
    div.style.display = 'none';
    document.body.appendChild(div);
  }
  try {
    new google.translate.TranslateElement({
      pageLanguage: 'es',
      includedLanguages: 'ru,zh-CN,zh-TW,ja,ar,el,ko,he,hi,bn,ta,th,uk,bg,sr,mk,kk,ky,mn,fa,ur,yi,ne,mr,te,gu,pa,ml,kn,km,lo,my,si,ka,hy,am,ti,en,fr,de,it,pt,ca,eu,gl,pl,ro,nl,sv,no,da,fi,cs,sk,hu,tr,vi,id,ms,tl,sw,eo,la,es',
      autoDisplay: false
    }, 'google_translate_element');
  } catch (e) {}
};

function initMultiLanguage() {
  const select = document.getElementById('cyber-lang-select');
  if (!select) return;

  const savedLang = localStorage.getItem('selected_language') || 'es';
  select.value = savedLang;

  select.addEventListener('change', (e) => {
    const langCode = e.target.value;
    localStorage.setItem('selected_language', langCode);

    const cookieValue = langCode === 'es' ? '' : `/es/${langCode}`;
    document.cookie = `googtrans=${cookieValue}; path=/;`;
    document.cookie = `googtrans=${cookieValue}; path=/; domain=` + window.location.hostname;

    const gtCombo = document.querySelector('.goog-te-combo');
    if (gtCombo) {
      gtCombo.value = langCode;
      gtCombo.dispatchEvent(new Event('change'));
    } else {
      window.location.reload();
    }
  });

  if (!document.getElementById('google-translate-script')) {
    const script = document.createElement('script');
    script.id = 'google-translate-script';
    script.src = '//translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    document.head.appendChild(script);
  }

  if (savedLang && savedLang !== 'es') {
    const checkInterval = setInterval(() => {
      const gtCombo = document.querySelector('.goog-te-combo');
      if (gtCombo) {
        clearInterval(checkInterval);
        if (gtCombo.value !== savedLang) {
          gtCombo.value = savedLang;
          gtCombo.dispatchEvent(new Event('change'));
        }
      }
    }, 250);
    setTimeout(() => clearInterval(checkInterval), 6000);
  }
}

document.addEventListener('DOMContentLoaded', initMultiLanguage);
