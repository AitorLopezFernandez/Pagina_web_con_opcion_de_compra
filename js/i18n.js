'use strict';

/* =========================================================
   Aitor López Fernández — Módulo Multiidioma Vinculado
   ========================================================= */

window.googleTranslateElementInit = function() {
  if (document.getElementById('google_translate_element')) {
    try {
      new google.translate.TranslateElement({
        pageLanguage: 'es',
        includedLanguages: 'ru,zh-CN,zh-TW,ja,ar,el,ko,he,hi,bn,ta,th,uk,bg,sr,mk,kk,ky,mn,fa,ur,yi,ne,mr,te,gu,pa,ml,kn,km,lo,my,si,ka,hy,am,ti,en,fr,de,it,pt,ca,eu,gl,pl,ro,nl,sv,no,da,fi,cs,sk,hu,tr,vi,id,ms,tl,sw,eo,la,es',
        autoDisplay: false
      }, 'google_translate_element');
    } catch (e) {}
  }
};

function initI18n() {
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
    setTimeout(() => {
      const gtCombo = document.querySelector('.goog-te-combo');
      if (gtCombo && gtCombo.value !== savedLang) {
        gtCombo.value = savedLang;
        gtCombo.dispatchEvent(new Event('change'));
      }
    }, 1500);
  }
}

document.addEventListener('DOMContentLoaded', initI18n);
