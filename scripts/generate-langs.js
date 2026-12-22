'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const templatePath = path.join(ROOT, 'index.html');

if (!fs.existsSync(templatePath)) {
  console.error('No se encuentra index.html');
  process.exit(1);
}

const templateHtml = fs.readFileSync(templatePath, 'utf8');

const languages = [
  { code: 'es', name: '🇪🇸 Español' },
  { code: 'en', name: '🇬🇧 English' },
  { code: 'ru', name: '🇷🇺 Русский' },
  { code: 'zh-CN', name: '🇨🇳 中文 (Simplificado)' },
  { code: 'zh-TW', name: '🇨🇳 繁體中文 (Tradicional)' },
  { code: 'ja', name: '🇯🇵 日本語' },
  { code: 'ar', name: '🇸🇦 العربية' },
  { code: 'el', name: '🇬🇷 Ελληνικά' },
  { code: 'ko', name: '🇰🇷 한국어' },
  { code: 'he', name: '🇮🇱 עברית' },
  { code: 'hi', name: '🇮🇳 हिन्दी' },
  { code: 'bn', name: '🇧🇩 বাংলা' },
  { code: 'ta', name: '🇮🇳 தமிழ்' },
  { code: 'th', name: '🇹🇭 ไทย' },
  { code: 'uk', name: '🇺🇦 Українська' },
  { code: 'bg', name: '🇧🇬 Български' },
  { code: 'sr', name: '🇷🇸 Српски' },
  { code: 'mk', name: '🇲🇰 Македонски' },
  { code: 'kk', name: '🇰🇿 Қазақша' },
  { code: 'ky', name: '🇰🇬 Кыргызча' },
  { code: 'mn', name: '🇲🇳 Монгол' },
  { code: 'fa', name: '🇮🇷 فارسی' },
  { code: 'ur', name: '🇵🇰 اردو' },
  { code: 'yi', name: '✡️ ייִדיש' },
  { code: 'ne', name: '🇳🇵 नेपाली' },
  { code: 'mr', name: '🇮🇳 मराठी' },
  { code: 'te', name: '🇮🇳 తెలుగు' },
  { code: 'gu', name: '🇮🇳 ગુજરાતી' },
  { code: 'pa', name: '🇮🇳 ਪੰਜਾਬੀ' },
  { code: 'ml', name: '🇮🇳 മലയാളം' },
  { code: 'kn', name: '🇮🇳 ಕನ್ನಡ' },
  { code: 'km', name: '🇰🇭 ខ្មែរ' },
  { code: 'lo', name: '🇱🇦 ລາວ' },
  { code: 'my', name: '🇲🇲 မြန်မာ' },
  { code: 'si', name: '🇱🇰 සිංහල' },
  { code: 'ka', name: '🇬🇪 ქართული' },
  { code: 'hy', name: '🇦🇲 Հայերեն' },
  { code: 'am', name: '🇪🇹 አማርኛ' },
  { code: 'ti', name: '🇪🇷 ትግርኛ' },
  { code: 'fr', name: '🇫🇷 Français' },
  { code: 'de', name: '🇩🇪 Deutsch' },
  { code: 'it', name: '🇮🇹 Italiano' },
  { code: 'pt', name: '🇵🇹 Português' },
  { code: 'ca', name: '🏴󠁥󠁳󠁣󠁴󠁿 Català' },
  { code: 'eu', name: '🏴‍☠️ Euskera' },
  { code: 'gl', name: '🏴󠁥󠁳󠁧󠁡 Galego' },
  { code: 'pl', name: '🇵🇱 Polski' },
  { code: 'ro', name: '🇷🇴 Română' },
  { code: 'nl', name: '🇳🇱 Nederlands' },
  { code: 'sv', name: '🇸🇻 Svenska' },
  { code: 'no', name: '🇳🇴 Norsk' },
  { code: 'da', name: '🇩🇰 Dansk' },
  { code: 'fi', name: '🇫🇮 Suomi' },
  { code: 'cs', name: '🇨🇿 Čeština' },
  { code: 'sk', name: '🇸🇰 Slovenčina' },
  { code: 'hu', name: '🇭🇺 Magyar' },
  { code: 'tr', name: '🇹🇷 Türkçe' },
  { code: 'vi', name: '🇻🇳 Tiếng Việt' },
  { code: 'id', name: '🇮🇩 Bahasa Indonesia' },
  { code: 'ms', name: '🇲🇾 Bahasa Melayu' },
  { code: 'tl', name: '🇵🇭 Tagalog' },
  { code: 'sw', name: '🇹🇿 Kiswahili' },
  { code: 'eo', name: '🟢 Esperanto' },
  { code: 'la', name: '🏛️ Latina' }
];

console.log(`Generando ${languages.length} archivos HTML de idiomas...`);

languages.forEach(lang => {
  const fileName = lang.code === 'es' ? 'index.html' : `index_${lang.code.replace('-', '_')}.html`;
  const filePath = path.join(ROOT, fileName);

  let html = templateHtml
    .replace('<html lang="es">', `<html lang="${lang.code}">`)
    .replace('<html lang="en">', `<html lang="${lang.code}">`)
    .replace('<html lang="ru">', `<html lang="${lang.code}">`);

  // Ajustar el select para que seleccione el idioma actual y redirija al archivo correcto al cambiar
  const selectRegex = /<select id="cyber-lang-select"[^>]*>([\s\S]*?)<\/select>/;
  const newSelectHtml = `<select id="cyber-lang-select" class="cyber-select" aria-label="Seleccionar idioma" onchange="if(this.value==='es')window.location.href='index.html';else window.location.href='index_' + this.value.replace('-', '_') + '.html';">
        ${languages.map(l => `<option value="${l.code}" ${l.code === lang.code ? 'selected' : ''}>${l.name}</option>`).join('\n        ')}
      </select>`;

  html = html.replace(selectRegex, newSelectHtml);

  // Inyectar script de Google Translate para traducir los textos de la página al cargar ese archivo específico
  const translateInitScript = `<script>
    document.addEventListener("DOMContentLoaded", function() {
      const lang = "${lang.code}";
      if (lang !== "es") {
        document.cookie = "googtrans=/es/" + lang + "; path=/;";
        document.cookie = "googtrans=/es/" + lang + "; path=/; domain=" + window.location.hostname;
      }
    });
  </script>`;

  html = html.replace('</body>', `${translateInitScript}\n</body>`);

  fs.writeFileSync(filePath, html, 'utf8');
});

console.log('¡Los 63 archivos HTML de idiomas se han generado con éxito!');
