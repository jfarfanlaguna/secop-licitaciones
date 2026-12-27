# SECOP Licitaciones (SECOP I y SECOP II)

Plataforma SaaS estática para búsqueda, perfiles personalizados y seguimiento CRM de licitaciones públicas en Colombia, conectada directamente a **Datos Abiertos de Colombia (SECOP I y SECOP II)** con autenticación segura mediante **Google Sign-In** y sincronización privada por usuario en **Cloud Firestore**.

## Fuentes oficiales de datos (Datos Abiertos Colombia)

- **SECOP II (`S2`)**: [`p6dx-8zbt`](https://www.datos.gov.co/Estad-sticas-Nacionales/SECOP-II-Procesos-de-Contrataci-n/p6dx-8zbt) (procesos) enriquecido bajo demanda con [`jbjy-vk9h`](https://www.datos.gov.co/Gastos-Gubernamentales/SECOP-II-Contratos-Electr-nicos/jbjy-vk9h) (contratos electrónicos) en `datos.gov.co`.
- **SECOP I (`S1`)**: [`f789-7hwg`](https://www.datos.gov.co/Estad-sticas-Nacionales/SECOP-I-Procesos-de-Compra-P-blica/f789-7hwg) en `datos.gov.co`.
- **Soporte opcional de Socrata App Token**: Puedes aumentar las cuotas de consulta configurando `window.__SECOP_APP_TOKEN` o `localStorage.setItem('secop_socrata_app_token', 'TU_TOKEN')` (nunca se incluyen tokens privados en el repositorio).

## Funcionalidades y arquitectura actual

- **Arquitectura modular en ES Modules nativos (0 build)**:
  - **Capa 0 (catálogos y estado)**: `js/catalogs.js`, `js/state.js`.
  - **Capa 1 (seguridad, datos y configuración)**: `js/security.js`, `js/secop-api.js`, `js/site-config.js`, `js/detail-modal.js`, `js/export-csv.js`.
  - **Capa 2 (renderizado UI y flujos desacoplados)**: `js/render-table.js`, `js/render-crm.js`, `js/wizard.js`, `js/backup.js`.
  - **Capa 3 (orquestador y puente cloud)**: `app.js`, `firebase-client.js`, `js/boot-hint.js`.
- **Portada comercial y modelo de suscripción**: Plan único mensual y anual (10 meses cobrados en lugar de 12), vista previa en vivo de procesos recientes, sección *Nosotros*, contacto (`lakendew@gmail.com`) y documentos legales (*Política de privacidad*, *Términos y condiciones* y *Política de cookies*) gestionados en vivo desde `/siteConfig/public`.
- **Acceso autenticado con Google, sesión única y sincronización en la nube**: Cada usuario almacena de forma privada y aislada sus seguimientos (`/tracked`), perfiles de búsqueda (`/profiles`) y papelera (`/trash`) en Cloud Firestore (`attachUserListeners` escucha únicamente esas tres colecciones activas; sin Carpetas ni Favoritos), con persistencia local multi-pestaña (`persistentLocalCache`) y control de **sesión única por dispositivo** (`activeSessionId`).
- **Estructura lista para suscripción pagada**: Soporte preparado en `firebase-client.js` (`REQUIRE_ACTIVE_SUB`) y `firestore.rules` mediante Custom Claim `activeSub == true` o documento `/subscriptions/{uid}` de solo lectura para el cliente (escritura exclusiva de webhook/backend Wompi o Mercado Pago).
- **Panel de administración sin contraseñas fijas**: Acceso mediante `Ctrl+Shift+A` o desde *Mi cuenta*, protegido del lado del servidor con Firebase Auth Custom Claim `admin == true` (ver [`scripts/set-admin-claim.mjs`](scripts/set-admin-claim.mjs)) y lista `/siteConfig/admins`.
- **Rendimiento y caché SWR**:
  - Límite fijo de 50 contratos por página con cursores exactos persistidos en **IndexedDB** y estrategia *Stale-While-Revalidate*, con selector de vista explícito **`Tabla`** o **`Tarjetas`** (sin modo `Automática`).
  - `$select` mínimo en listados, carga completa bajo demanda en el detalle (`#/contrato/{fuente}/{id}`), *prefetch* ligero al pasar el cursor, delegación de eventos en tabla y sprite SVG `<symbol>`/`<use>`.
  - `writeBatch` en operaciones masivas y `updateDoc` parcial para ediciones CRM.
- **Seguridad OWASP**:
  - Construcción 100 % DOM segura sin `innerHTML` no sanitizado, validación estricta de URLs hacia dominios oficiales (`secop.gov.co`, `contratos.gov.co`, `colombiacompra.gov.co`, `datos.gov.co`), sanitización SoQL, defensa contra CSV Injection y cabeceras HTTP de seguridad listas en [`_headers`](_headers) (Cloudflare Pages) y [`firebase.json`](firebase.json) (Firebase Hosting).

## Próximo salto de velocidad (arquitectura recomendada ~50–150 ms)

Las consultas directas a la API pública de Socrata (`datos.gov.co`) suelen tardar entre 1 y 4 segundos en filtros complejos. Para bajar los tiempos de búsqueda a **50–150 ms** en una fase posterior sin cambiar la experiencia del usuario:

1. **Ingesta programada (cada 1–4 horas)**: Un **GitHub Actions Cron** o **Cloudflare Worker Cron Trigger** consulta los registros recientes/modificados de `p6dx-8zbt` y `f789-7hwg` usando un **Socrata App Token** (almacenado como secreto en el servidor).
2. **Base de datos indexada**: Upsert en **Cloudflare D1** (SQLite con índice FTS5) o **Supabase Postgres** (índices GIN `pg_trgm` sobre `entidad`, `objeto`, `unspsc`, `departamento`, `fecha_publicacion`).
3. **API de búsqueda ultrarrápida**: Un endpoint ligero (Cloudflare Worker / Edge Function) sirve páginas de 50 resultados en ~50–150 ms con validación de token Firebase Auth y verificación de suscripción activa, dejando a `datos.gov.co` solo como respaldo para el detalle completo bajo demanda.

> **Nota sobre empaquetado (Vite):** El sitio se mantiene en ES Modules nativos sin paso de compilación obligatorio para preservar el despliegue directo e inmediato en GitHub Pages. Si más adelante migras a Cloudflare Pages o deseas minificación/tree-shaking automático de Firebase y hashes de caché en lugar de `?v=18`, conviene introducir Vite en un PR dedicado con flujo de GitHub Actions (`npm run build` → `dist/`). Tampoco se utiliza barra de filtro rápido local *"Filtrar en esta página (50)"* en Contratos ni Perfiles (los filtros viven centralizados en el buscador principal y el panel *Filtros avanzados*).

## SEO, PWA, tema alternativo y pruebas rápidas

- **SEO y PWA**: incluye `manifest.webmanifest`, `robots.txt`, `sitemap.xml`, `404.html` y metadatos Open Graph / Twitter Card. *Recordatorio:* al migrar a un dominio propio, actualiza `<link rel="canonical">`, `og:url` en `index.html`, `robots.txt` y `sitemap.xml`.
- **Tema corporativo opcional**: Verde Salvia es el tema por defecto; puedes evaluar la paleta corporativa (`#AB2917`, `#FF4310`, `#000000`, `#222222`, `#ACACAC`) aplicando `document.documentElement.dataset.theme = 'corporate'`.
- **Pruebas automáticas ligeras (0 dependencias)**:
  ```bash
  node scripts/smoke-tests.mjs
  ```

## Salida a producción (Go-Live)

Consulta la lista completa de pasos manuales (Cloudflare Pages / Firebase Hosting, despliegue de `firestore.rules`, Custom Claims, restricciones de API key, App Check y activación de suscripciones Wompi/Mercado Pago) en [`docs/PRODUCTION_CHECKLIST.md`](docs/PRODUCTION_CHECKLIST.md).

## Uso local

Sirve el repositorio con cualquier servidor estático local (por ejemplo `python3 -m http.server 8080`) y ábrelo en `http://localhost:8080` para que Google Sign-In funcione correctamente.