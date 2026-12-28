# Checklist de Producción (Go-Live) — SECOP Licitaciones

Guía de pasos manuales para llevar la plataforma a producción con cabeceras HTTP de seguridad reales, reglas de Firestore auditadas, protección de cuotas y activación futura de suscripciones pagadas.

---

## 1. Hospedaje con cabeceras HTTP de seguridad
GitHub Pages no permite enviar cabeceras HTTP personalizadas (`frame-ancestors`, `X-Frame-Options`, `HSTS`, `X-Content-Type-Options`, `Permissions-Policy`). Antes de abrir a clientes pagos, publica el repositorio en uno de estos destinos (ambos con plan gratuito inicial):

- **Opción A — Cloudflare Pages (recomendada, $0/mes):**
  1. Conecta el repositorio `jfarfanlaguna/secop-licitaciones` (rama `main`, sin comando de build, directorio de salida `/`).
  2. Cloudflare Pages aplicará automáticamente el archivo [`_headers`](../_headers) con la CSP completa, `frame-ancestors 'none'`, `HSTS` y `Cache-Control: public, max-age=300, must-revalidate` sobre JS/CSS.
  3. Configura tu dominio propio en Cloudflare DNS con SSL en modo **Full (strict)**.
- **Opción B — Firebase Hosting:**
  1. Usa [`firebase.json`](../firebase.json) (ya excluye `firebase-applet-config.json`, `docs/**`, `_headers`, `scripts/**` y aplica las mismas cabeceras HTTP y `Cache-Control`).
  2. Ejecuta `npx firebase-tools@latest deploy --only hosting`.

---

## 2. Reglas de Firestore (`secop-licitaciones-db`)
Siempre que modifiques `firestore.rules`:
1. Verifica que las reglas hayan pasado auditoría de seguridad (>= 4/5) y que `firebase-blueprint.json` esté sincronizado.
2. Despliega específicamente sobre la base nombrada `secop-licitaciones-db`:
   ```bash
   npx firebase-tools@latest deploy --only firestore:rules --project essential-castle-0m2sj
   ```
3. Confirma en **Firebase Console → Firestore Database (`secop-licitaciones-db`) → Rules** que la versión activa corresponda al despliegue reciente.

---

## 3. Administrador primario (`admin == true`) y secundarios
- **Administrador primario (Custom Claim):**
  - Ejecuta el script local [`scripts/set-admin-claim.mjs`](../scripts/set-admin-claim.mjs) (no requiere plan pago de Firebase; usa una credencial de cuenta de servicio o ADC con permisos de Firebase Auth Admin en un proyecto propio/upgraded):
    ```bash
    GOOGLE_APPLICATION_CREDENTIALS=./service-account.json node scripts/set-admin-claim.mjs tu-correo@gmail.com
    ```
  - Cierra sesión y vuelve a entrar en la app para refrescar el JWT con `admin: true`.
  - Nunca subas archivos `*service-account*.json` al repositorio (ya están bloqueados en `.gitignore`).
- **Administradores secundarios (compatible con Starter Tier / Free Tier):**
  - El administrador primario (o desde Firebase Console en `/siteConfig/admins`) puede listar correos en minúsculas dentro del arreglo `adminEmails`.
  - Los secundarios acceden al panel mediante **`Ctrl+Shift+A`** (validación bajo demanda con `verifySecondaryAdminAccess()`, sin lecturas `PERMISSION_DENIED` en el login de usuarios normales) y solo pueden editar `/siteConfig/public`.

---

## 4. Dominios autorizados en Firebase Authentication
En **Firebase Console → Authentication → Settings → Authorized domains**, agrega cada dominio desde el que se iniciará sesión con Google:
- `jfarfanlaguna.github.io`
- Tu dominio de Cloudflare Pages (`*.pages.dev`) o Firebase Hosting (`*.web.app`)
- Tu dominio personalizado de producción (ej. `app.tudominio.co`)
- `localhost` (solo si pruebas en entorno local)

---

## 5. Restricción de API Key en Google Cloud Console
1. Ve a **Google Cloud Console → APIs & Services → Credentials** en el proyecto `essential-castle-0m2sj`.
2. Abre la **Browser API key** usada en `firebase-client.js`.
3. En **Application restrictions**, selecciona **Websites (HTTP referrers)** y restringe únicamente a tus dominios autorizados:
   - `https://jfarfanlaguna.github.io/*`
   - `https://<tu-dominio-produccion>/*`
   - `http://localhost:*/*` (retirar si no usas entorno local)
4. En **API restrictions**, limita la llave únicamente a las APIs que consume el cliente (Identity Toolkit API, Token Service API, Cloud Firestore API, Firebase Installations API).

---

## 6. Firebase App Check y alertas de presupuesto
- **Firebase App Check (recomendado antes de campañas públicas):**
  1. Registra la app web en **Firebase Console → App Check** con **reCAPTCHA Enterprise** o **reCAPTCHA v3**.
  2. Inicializa `initializeAppCheck` en `firebase-client.js` y monitorea métricas en modo *Unenforced* antes de activar *Enforce* sobre Firestore.
- **Alertas de presupuesto (cuando migres a proyecto con facturación / Blaze):**
  1. Configura alertas de presupuesto en **Google Cloud Billing → Budgets & alerts** (ej. umbrales al 50 %, 80 % y 100 % de tu tope mensual).
  2. Opcional: configura un **Socrata App Token** gratuito de `datos.gov.co` (o proxy backend) para evitar límites HTTP 429 en picos de tráfico.

---

## 7. Secuencia para activar suscripciones pagadas (Wompi / Mercado Pago)
Actualmente `REQUIRE_ACTIVE_SUB = false` en `firebase-client.js` para permitir pruebas abiertas. Cuando conectes la pasarela de pago, ejecuta estos pasos **en este orden exacto**:

1. **Backend / Webhook seguro (Cloudflare Worker, Cloud Run o Cloud Function):**
   - Recibe la confirmación firmada de **Wompi** o **Mercado Pago** (verificando firma criptográfica del webhook).
   - Escribe el estado del suscriptor en `/subscriptions/{uid}` (`status: "active"`, `plan: "monthly" | "annual"`, `currentPeriodEnd: Timestamp`, `updatedAt: serverTimestamp()`) y/o asigna el Custom Claim `activeSub: true` vía Firebase Admin SDK.
   - El cliente **nunca** puede escribir en `/subscriptions/{uid}` (solo lectura para el dueño en `firestore.rules`).
2. **Habilitar validación en `firestore.rules`:**
   - Activa `hasActiveSubscription()` en las reglas de lectura/escritura de las colecciones protegidas de usuario y despliega `firestore.rules` tras pasar auditoría (>= 4/5).
3. **Activar la bandera en cliente:**
   - Cambia `export const REQUIRE_ACTIVE_SUB = true;` en `firebase-client.js`, incrementa el cache-busting (`?v=...`) y publica.
   - Con `accessResolved` activo, el loader `#authBootLoader` se mantiene hasta confirmar el estado de suscripción, evitando cualquier parpadeo de `#subGateBanner`.

---

## 8. Cambio a dominio propio (SEO, vistas previas y `security.txt`)
Cuando conectes un dominio personalizado en lugar de `https://jfarfanlaguna.github.io/secop-licitaciones/`, actualiza las URLs absolutas en:
- `index.html`: `<link rel="canonical">`, `og:url`, `og:image` (`https://<tu-dominio>/assets/og-image.png`) y `twitter:image`.
- `robots.txt` (`Sitemap:`) y `sitemap.xml` (`<loc>`).
- `.well-known/security.txt`: cambia `Canonical:` al dominio propio y `Contact:` a `mailto:security@<tu-dominio>`.

---

## 9. Lista consolidada de pasos manuales (al regresar al computador)
1. **Reglas de Firestore (`4eb5329`):** publicar `firestore.rules` vigente en `secop-licitaciones-db` (`firebase deploy --only firestore:rules` o consola Firebase).
2. **Seguridad de cuentas (2FA):** activar verificación en 2 pasos (2FA) en GitHub, Google Cloud / Firebase, Cloudflare y el correo comercial.
3. **Panel Admin (`Ctrl + Shift + A`) — Plantilla de datos del negocio y textos legales:**
   - Si ya existe `/siteConfig/public` en Firestore, actualiza desde el Panel Admin:
     - **Nombre de marca (`brandName`):** cambiar a **`LiciDesk`** (y ajustar `heroTitle` a `Licitaciones de Colombia, *bajo control*` si sigue el texto anterior).
     - **Sobre nosotros (`aboutText`):** añade tu razón social o nombre del titular del servicio, NIT (o identificación comercial), ciudad/domicilio en Colombia y canal de atención PQRS.
     - **Política de privacidad, Términos y condiciones y Política de cookies:** pega los textos actualizados de `LiciDesk` `v2026-12-27` (disponibles en `js/site-config.js`) para que reemplacen cualquier versión anterior almacenada en Firestore.
4. **Revisión legal Colombia:** valida con asesoría jurídica local antes de activar cobros (Ley 1581 de 2012, Ley 1480 de 2011, Decreto 587 de 2016, RUT/facturación electrónica DIAN).
5. **Prueba con 2 cuentas Google distintas:** verifica aislamiento de datos por `uid`, sesión única por dispositivo (`activeSessionId`), modal de consentimiento previo y flujos de Seguimientos/Perfiles/Papelera.
6. **Hosting de producción + seguridad:** conectar Cloudflare Pages (con `_headers` y HSTS activo) o Firebase Hosting (`firebase.json`), restringir API key por HTTP referrer y activar **Firebase App Check**.
7. **Respaldos en GCP:** programar exportación periódica de Firestore en Google Cloud Storage cuando pases a plan Blaze.
8. **Persistencia de consentimiento en servidor (próxima edición de `firestore.rules`):** añadir campos opcionales `consentVersion` y `consentAcceptedAt` en `isValidUserProfile` (`/users/{uid}`) y sincronizar `firebase-blueprint.json`.
