# Portfolio profesional · Aitor López Fernández

Web personal y de servicios en español, con estética oscura de estilo tecnológico/cyber, backend de lógica de negocio en **COBOL (GnuCOBOL)** y **pagos reales con Stripe Checkout + 3D Secure**.

- Portfolio: inicio, perfil, formación, experiencia con Google Maps, proyectos, conocimientos, servicios, contacto.
- Área de cliente: registro, inicio de sesión, carrito persistente y **Mis pedidos**.
- Compra real: el carrito se cotiza en COBOL, se paga en Stripe Checkout (3D Secure) y el pedido se confirma y registra en COBOL.
- CV público imprimible (`cv.html`) **sin teléfono ni dirección personal** y página legal (`legal.html`).

> **Importante (PCI DSS):** COBOL nunca recibe, procesa ni guarda datos de tarjeta. Los datos de pago se introducen únicamente en Stripe Checkout. COBOL calcula precios/IVA, valida usuarios, crea cotizaciones y registra pedidos pagados.

---

## Arquitectura

```
Navegador (HTML + CSS + JavaScript, sin frameworks)
        │  API JSON / cookies HttpOnly
        ▼
Node.js (servidor HTTP con módulos nativos, sin dependencias npm)
        │  stdin/stdout (una línea por campo)
        ▼
WSL2 Ubuntu · GnuCOBOL  ──►  data/usuarios.dat, cotizaciones.dat, pedidos.dat
        ▲
        │  API REST de Stripe + webhook firmado
Stripe Checkout (tarjeta + 3D Secure)
```

### Seguridad en 3 capas + 3D Secure

| Capa | Medidas |
| --- | --- |
| 1. Cuenta | Contraseñas con hash **scrypt** y sal aleatoria, sesión firmada con HMAC-SHA256, cookie `HttpOnly; SameSite=Lax` (y `Secure` en HTTPS), límite de intentos en login/registro/checkout, validación de origen. |
| 2. Pago | **Stripe Checkout** con tarjeta y 3D Secure (`request_three_d_secure: any`), webhook con verificación de firma y tolerancia temporal, **idempotencia** por ID de sesión de Stripe, COBOL recalcula y comprueba el importe exacto antes de crear el pedido. |
| 3. Aplicación | CSP estricta, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, validación de entrada en Node, sin `innerHTML` con datos dinámicos, cotizaciones generadas en COBOL (el navegador nunca fija precios), registro de auditoría. |

El titular del sitio no publica teléfono ni dirección personal. Para más detalle, consulta `legal.html`.

---

## Requisitos

- **Windows 10/11** con **WSL2** y una distribución **Ubuntu** (probado con Ubuntu 24.04 y GnuCOBOL 3.1.2).
- **Node.js 18 o superior** en Windows (probado con Node 24). No requiere `npm install`: solo se usan módulos nativos de Node y `fetch` global.
- Una cuenta de **Stripe** (modo de prueba para desarrollo; modo real para cobrar).

---

## Puesta en marcha

### Opción A: doble clic

1. Edita `.env` y rellena tus claves de Stripe (si no existe `.env`, se crea a partir de `.env.example`).
2. Haz doble clic en `iniciar.bat`.
3. Abre `http://localhost:3000`.

La primera vez, `iniciar.bat` compila los programas COBOL automáticamente (o instala GnuCOBOL si falta).

### Opción B: PowerShell

```powershell
powershell -ExecutionPolicy Bypass -File scripts/setup.ps1   # comprueba WSL/GnuCOBOL y compila COBOL
powershell -ExecutionPolicy Bypass -File scripts/start.ps1   # arranca el servidor en http://localhost:3000
```

### Opción C: manual

```powershell
wsl -d Ubuntu -- bash -lc "cd '/mnt/c/.../Pagina_web_con_opcion_de_compra' && ./cobol/build.sh"
node server/server.js
```

---

## Configurar Stripe (pagos reales)

Sin `STRIPE_SECRET_KEY`, la web funciona como portfolio y área de cliente, pero `/api/checkout` responde **503 Pago no configurado**. **No hay formulario de tarjeta de demostración ni cobro simulado.**

### ¿Dónde se guardan los datos y quién recibe el dinero?

| Elemento | Dónde vive |
| --- | --- |
| Usuarios | `data/usuarios.dat` (nombre, email y hash scrypt de la contraseña). |
| Cotizaciones | `data/cotizaciones.dat` (base imponible, IVA 21 %, total y fecha). |
| Pedidos pagados | `data/pedidos.dat` (ID, fecha, resumen, total, estado e ID de sesión de Stripe). |
| Datos de tarjeta | **Nunca se guardan en esta web.** Los introduce y procesa Stripe Checkout. |
| Dinero cobrado | Va a la **cuenta de Stripe del titular** (tú, cuando pongas tus claves) y Stripe lo transfiere al IBAN que conectes allí. |

No existe una base de datos SQL ni un banco propio dentro del proyecto: la persistencia son los ficheros secuenciales que maneja COBOL y Stripe es la fuente de verdad de los pagos.

### Guía rápida para activar cobros reales

1. **Crea una cuenta en Stripe** y completa la verificación de identidad.
2. **Conecta tu cuenta bancaria (IBAN)** en Stripe para recibir las transferencias (*payouts*).
3. **Resuelve la parte fiscal** en España (NIF y alta como autónomo o empresa si vas a facturar de forma habitual; consúltalo con un gestor).
4. **Prueba primero en modo test** con claves `sk_test_...` y las tarjetas de prueba de abajo (no mueven dinero real).
5. **Configura el webhook** apuntando a `https://TU_DOMINIO/api/stripe/webhook` con los eventos indicados.
6. **Pasa a producción** con un dominio HTTPS público, claves `sk_live_...`, `COOKIE_SECURE=1` y `TRUST_PROXY=1`.

### 1. Claves de API

En el panel de Stripe: **Desarrolladores → Claves API**.

- Desarrollo: usa `sk_test_...` (modo de prueba).
- Producción: activa la cuenta, usa `sk_live_...` (cobros reales).

Copia `.env.example` a `.env` y rellena:

```env
PORT=3000
PUBLIC_BASE_URL=http://localhost:3000
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

### 2. Webhook

El webhook es la confirmación fiable de Stripe (especialmente con métodos de pago asíncronos). Se debe escuchar al menos:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`

**En local** (con [Stripe CLI](https://docs.stripe.com/stripe-cli)):

```powershell
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Copia el `whsec_...` que muestra Stripe CLI en `STRIPE_WEBHOOK_SECRET` y reinicia el servidor.

**En producción** (con dominio HTTPS público): en **Desarrolladores → Webhooks → Añadir extremo**, usa:

```
https://TU_DOMINIO/api/stripe/webhook
```

Selecciona los dos eventos anteriores y copia la clave de firma (`whsec_...`) a `.env`.

> Aunque el webhook no esté configurado, el flujo de vuelta a `/?pago=ok&session_id=...` verifica el pago contra la API de Stripe y registra el pedido. El webhook añade la confirmación redundante del lado de Stripe.

### 3. Probar con tarjetas de prueba (modo test)

En Stripe Checkout (con `sk_test_...`):

| Tarjeta | Comportamiento |
| --- | --- |
| `4242 4242 4242 4242` | Pago correcto básico. |
| `4000 0025 0000 3155` | Requiere autenticación **3D Secure** (se abre la pantalla del banco de pruebas). |
| `4000 0000 0000 3220` | 3D Secure 2 obligatorio. |

Usa cualquier fecha futura, CVC de 3 dígitos y cualquier código postal. Para simular un pago rechazado: `4000 0000 0000 0002`.

### 4. Flujo de compra

1. El usuario añade servicios al carrito (IVA incluido) y pulsa **Tramitar pedido**.
2. Si no ha iniciado sesión, se le pide entrar o crear cuenta y el pago continúa automáticamente.
3. `POST /api/checkout` → Node llama a `COTIZAR` (COBOL) → se crea una cotización con precios de catálogo, base imponible e IVA → Node crea una sesión de Stripe Checkout con esos importes.
4. El navegador se redirige a Stripe. El banco aplica 3D Secure si corresponde.
5. Stripe redirige a `/?pago=ok&session_id=...` y/o envía el webhook.
6. Node recupera la sesión de Stripe, comprueba que está pagada, en euros y con el importe exacto, y llama a `CONFIRMAR` (COBOL) para crear el pedido `PAGADO`. Si se repite, COBOL devuelve el pedido existente (idempotencia).
7. El carrito se vacía, se muestra el resumen y el pedido aparece en **Mis pedidos**.

---

## Variables de entorno (`.env`)

| Variable | Descripción |
| --- | --- |
| `PORT` | Puerto HTTP (por defecto `3000`). |
| `PUBLIC_BASE_URL` | URL pública usada en `success_url`/`cancel_url` de Stripe. En local `http://localhost:3000`; en producción `https://tudominio.com`. |
| `STRIPE_SECRET_KEY` | Clave secreta de Stripe (`sk_test_...` o `sk_live_...`). |
| `STRIPE_WEBHOOK_SECRET` | Secreto de firma del webhook (`whsec_...`). |
| `SESSION_SECRET` | Secreto para firmar sesiones. Si se deja vacío, se genera automáticamente en `data/.secret`. |
| `COOKIE_SECURE` | `1` para forzar cookies `Secure` (usar con HTTPS). |
| `TRUST_PROXY` | `1` si hay un proxy inverso delante (lee `X-Forwarded-Proto`/`X-Forwarded-For`). |
| `WSL_DISTRO` | Distribución WSL con GnuCOBOL (por defecto `Ubuntu`). |
| `HOST` | Interfaz de escucha de Node (por defecto `127.0.0.1`). En producción déjalo en localhost detrás del proxy. |

---

## API

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/health` | Estado de COBOL, Stripe y webhook. |
| `GET` | `/api/config` | Indica si Stripe está configurado. |
| `GET` | `/api/sesion` | Usuario de la sesión actual o `null`. |
| `POST` | `/api/registro` | Crea cuenta (`nombre`, `email`, `password`) y abre sesión. |
| `POST` | `/api/login` | Inicia sesión. |
| `POST` | `/api/logout` | Cierra sesión. |
| `POST` | `/api/checkout` | Requiere sesión. `{ items: [{ codigo, cantidad }] }` → cotización COBOL + sesión Stripe. Devuelve `{ url }`. |
| `GET` | `/api/checkout/confirm?session_id=...` | Requiere sesión. Verifica el pago en Stripe y registra el pedido en COBOL. |
| `POST` | `/api/stripe/webhook` | Webhook de Stripe (firma obligatoria). |
| `GET` | `/api/pedidos` | Requiere sesión. Lista los pedidos del usuario. |

---

## COBOL

Programas en `cobol/` (se compilan con `cobol/build.sh` en `cobol/bin/`):

| Programa | Responsabilidad |
| --- | --- |
| `REGISTRO.cbl` | Valida email único, asigna ID y guarda nombre, email, hash scrypt y fecha. |
| `USUARIO.cbl` | Busca un usuario por email y devuelve sus datos y hash. |
| `COTIZAR.cbl` | Comprueba el usuario y los ítems contra el catálogo, limita cantidades (1–24), calcula base = total / 1,21 redondeada e IVA, y guarda la cotización `PENDIENTE`. |
| `CONFIRMAR.cbl` | Idempotente por sesión de Stripe. Verifica usuario, cotización pendiente (caduca pasados 2 días naturales para cubrir cambios de medianoche), importe exacto y crea el pedido `PAGADO`. |
| `PEDIDOS.cbl` | Lista los pedidos de un usuario. |

Copybooks en `cobol/copy/`: `COMMON.cpy`, `UTILIDADES.cpy`, `CATALOGO.cpy` (catálogo de 5 servicios) y `CATALOGO-INIT.cpy`.

Datos en `data/` (archivos secuenciales de líneas, separados por `|`):

- `usuarios.dat` — usuarios (nunca contraseñas en claro, solo hash scrypt).
- `cotizaciones.dat` — cotizaciones generadas.
- `pedidos.dat` — pedidos pagados con ID de sesión de Stripe.
- `auditoria.log` — eventos de seguridad (registro, login, checkout, webhook, etc.).

Para vaciar todos los datos: `powershell -ExecutionPolicy Bypass -File scripts/reset-data.ps1` (pide confirmación) o `scripts/reset-data.ps1 -Force`.

---

## Estructura del proyecto

```
index.html            Página principal (portfolio, servicios, carrito, modales)
cv.html               CV público imprimible (sin teléfono ni dirección)
legal.html            Aviso legal, privacidad y cookies
css/styles.css        Tema oscuro cyber y responsive
css/print.css         Estilos de impresión A4 del CV
js/catalogo.js        Catálogo de servicios (códigos, nombres, precios)
js/api.js             Utilidades de red, toasts y formato
js/auth.js            Sesión, login, registro y Mis pedidos
js/cart.js            Carrito en localStorage y totales
js/checkout.js        Checkout Stripe, confirmación y modal de éxito
js/maps.js            Google Maps con carga diferida y pestañas
js/main.js            Menú, animaciones, contacto y diálogos
js/cv.js              Botón de impresión del CV
assets/favicon.svg    Favicon con monograma AL
server/config.js      Carga de .env y configuración
server/auth.js        scrypt, cookies firmadas, validaciones y rate limiting
server/cobol.js       Puente Node → WSL → GnuCOBOL
server/stripe.js      API de Stripe, 3D Secure y verificación de webhook
server/server.js      Servidor HTTP, API, estáticos y cabeceras de seguridad
cobol/                Programas y copybooks COBOL
scripts/              setup.ps1, start.ps1, reset-data.ps1
data/                 Datos generados en tiempo de ejecución (no versionar)
.env.example          Plantilla de configuración
iniciar.bat           Arranque rápido en Windows
```

---

## Producción y Despliegue en la Nube

Para desplegar la aplicación en un servidor público en la nube (lo cual activa instantáneamente la traducción multilingüe de los 63 idiomas con Google Translate al contar con una URL HTTPS pública):

1. Sube tu repositorio a GitHub.
2. Crea una cuenta gratuita en **[Render](https://render.com)** y conecta tu repositorio (detectará automáticamente el `Dockerfile` y `render.yaml` para compilar GnuCOBOL y Node.js).
3. Configura las variables de entorno en el panel de Render.
4. Render te asignará una URL pública (ej. `https://tu-portfolio.onrender.com`) con HTTPS activo.

Alternativamente, puedes usar un dominio propio sirviendo la web con **HTTPS** (por ejemplo, Nginx o Caddy como proxy inverso hacia `127.0.0.1:3000`).

---

## Notas

- Los precios mostrados incluyen IVA (21 %). COBOL calcula `base = ROUND(total / 1.21, 2)` e `iva = total - base`.
- El servicio «Consultoría IA y Big Data» es «a consultar» y se solicita por email; no se añade al carrito.
- Los mapas de Google se cargan solo al pulsar **Cargar mapa de Google**; así se evita enviar datos a Google sin consentimiento.
- **Revisa la dirección del pin de Worten Lisboa** en `index.html` (se asumió Centro Comercial Vasco da Gama, Av. Dom João II, Lisboa). El resto de ubicaciones proceden del CV.
- No hay dependencias npm; `package.json` solo define scripts de ayuda.
