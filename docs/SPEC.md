# SPEC.md — SECOP Licitaciones (jfarfanlaguna/secop-licitaciones)

## 1. Propósito y alcance real
Plataforma web SaaS estática para búsqueda, perfiles personalizados y seguimiento CRM de contratación pública en Colombia:
- **Fuentes oficiales:** Datos Abiertos Colombia — SECOP II Procesos (`p6dx-8zbt`), SECOP II Contratos (`jbjy-vk9h`) y SECOP I (`f789-7hwg`). `col.licitaciones.info` es únicamente referencia de flujo tabular (cero scraping, cero credenciales externas).
- **Autenticación y persistencia:** Google Sign-In + Cloud Firestore (`secop-licitaciones-db`) aislado por `uid` (`attachUserListeners` escucha únicamente las colecciones activas: `/users/{uid}/tracked`, `profiles` y `trash`), con persistencia offline multi-tab y control de sesión única por dispositivo (`activeSessionId`).
- **Hospedaje objetivo de producción:** Cloudflare Pages (`_headers`) o Firebase Hosting (`firebase.json`) para aplicar cabeceras HTTP de seguridad. Debe seguir funcionando sin build obligatorio en GitHub Pages.
- **Monetización preparada:** Bandera `REQUIRE_ACTIVE_SUB` en `firebase-client.js` + validación en `firestore.rules` mediante Custom Claim `activeSub == true` o `/subscriptions/{uid}` (escritura exclusiva de backend/webhook Wompi o Mercado Pago). No activar cobro en producción hasta conectar webhook backend y habilitar `hasActiveSubscription()` en `firestore.rules`.

## 2. Reglas fijas e invariantes (NO ROMPER)
1. **Cero `innerHTML` no sanitizado y cero handlers inline:** Todo nodo DOM dinámico se crea con `el()` / `svgUse()` de `js/security.js`. Mantener CSP `script-src 'self' https://www.gstatic.com https://apis.google.com`.
2. **Cero secretos o correos admin quemados en el repo:** Ninguna API key privada, service account, Socrata secret ni correo superadmin fijo puede vivir en el código cliente ni en `firestore.rules`. Los administradores primarios usan Custom Claim `admin == true` (asignado localmente vía `scripts/set-admin-claim.mjs`, sin necesidad de plan pago para ese script) y son los únicos autorizados a modificar `/siteConfig/admins`. Los administradores secundarios listados en `adminEmails` (minúsculas) solo pueden leer `/siteConfig/admins` y editar `/siteConfig/public` (mecanismo operativo en Firebase Starter Tier). En Fase 2 se evaluará consultar `/siteConfig/admins` únicamente bajo demanda (p. ej. al abrir el panel con `Ctrl+Shift+A`) para evitar lecturas `PERMISSION_DENIED` en usuarios normales.
3. **Validación estricta de enlaces externos y CSV:** Todo enlace externo pasa por `validateExternalUrl()` (solo HTTPS hacia dominios oficiales `.secop.gov.co`, `.contratos.gov.co`, `.colombiacompra.gov.co`, `.datos.gov.co`). Toda celda CSV pasa por `neutralizeCsvCell()` con BOM UTF-8.
4. **Fechas en `America/Bogota` (`-05:00`):** Toda comparación de vigencia, frescura, alertas y nombres de archivo usa `getBogotaDateISO()` / `parseSecopDate()`.
5. **Integridad de datos de usuario:** Cualquier refactor debe conservar compatibilidad con los esquemas de `firebase-blueprint.json` y `firestore.rules` (sin perder seguimientos, perfiles ni papelera ya guardados).
6. **Límite fijo y 4 estados explícitos:** Listados de 50 contratos por página con los 4 estados visibles: cargando (skeleton), éxito, vacío y error/HTTP 429 con reintento.
7. **Funcionalidades protegidas:** Portada con vista previa en vivo, vista Contratos (búsqueda rápida, selector `Ver:`, selector `Vista:` únicamente con `Tabla` o `Tarjetas` — sin opción `Automática` —, panel flotante de filtros avanzados — sin fila inline `tr.header-filters` duplicada en el encabezado de tabla y **sin** barra adicional de filtro rápido local *"Filtrar en esta página (50)"* en Contratos ni Perfiles; conservar la clase `.col-filter` que utiliza el buscador técnico de `js/detail-modal.js` — y acciones masivas), Perfiles autónomos + Wizard 5 pasos, Seguimientos (Tarjetas + Kanban + actualización por lotes; sin Carpetas ni Favoritos), Papelera, Detalle completo bajo demanda (`#/contrato/{S1|S2}/{id}`), Exportación CSV, Respaldo JSON y Panel Admin.

## 3. Reglas de diseño y tokens CSS
- Todos los colores y medidas viven centralizados en `:root` dentro de `styles.css`.
- Paleta activa por defecto: **Verde Salvia Neutro** (`--sage-*`, `--brand-btn-bg: #4b6e5a`), reservando verde/ámbar/rojo semánticos para estados de proceso y alertas.
- Evaluación opcional de paleta corporativa (`#AB2917`, `#FF4310`, `#000000`, `#222222`, `#ACACAC`): si se habilita en Fase 3, hacerlo exclusivamente mediante un bloque `[data-theme="corporate"]` en `:root` (nunca hardcodeando hex en componentes) cuidando que los acentos de marca no se confundan con alertas de cierre urgente o botones destructivos.

## 4. Disciplina de trabajo para agentes (Antigravity)
- Antes de editar cualquier archivo, presentar plan corto + lista exacta de archivos a crear/modificar/eliminar y esperar confirmación.
- No hacer reescrituras masivas ni mezclar cambios de fases distintas en un mismo commit/PR.
- Actualizar la versión de cache-busting (`?v=N`) de forma consistente en todos los imports y en `index.html` cuando cambien módulos JS/CSS, y mantener sincronizados `README.md`, `firebase-blueprint.json` y `firestore.rules`.
- Antes de desplegar cambios en `firestore.rules`, ejecutar una auditoría de seguridad (matriz de acceso, validadores y puntuación >= 4/5) y mantener sincronizado `firebase-blueprint.json`.
- Referenciar cambios futuros por nombre de función/selector además del número de línea.
