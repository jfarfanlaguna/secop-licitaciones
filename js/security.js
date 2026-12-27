/* ==========================================================================
   js/security.js — Seguridad OWASP, IndexedDB Cache (SWR), SVG Sprite y Formato
   ========================================================================== */

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'secop.gov.co',
  'www.secop.gov.co',
  'community.secop.gov.co',
  'contratos.gov.co',
  'www.contratos.gov.co',
  'colombiacompra.gov.co',
  'www.colombiacompra.gov.co',
  'datos.gov.co',
  'www.datos.gov.co',
  'sic.gov.co',
  'www.sic.gov.co'
]);

const ALLOWED_EXTERNAL_SUFFIXES = [
  '.secop.gov.co',
  '.contratos.gov.co',
  '.colombiacompra.gov.co',
  '.datos.gov.co',
  '.sic.gov.co'
];

export const POLICY_VERSION = '2026-12-27';

export const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

/**
 * Escapa texto para uso seguro en atributos o texto plano.
 */
export function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, '&#96;');
}

/**
 * Normaliza tildes/diacríticos para comparaciones y consultas tolerantes.
 */
export function normalizeDiacritics(raw) {
  return String(raw == null ? '' : raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Hash determinístico corto (FNV-1a 32-bit en base36) para evitar colisiones de IDs.
 */
export function shortDeterministicHash(raw) {
  const str = String(raw == null ? '' : raw);
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).padStart(7, '0');
}

/**
 * Sanitiza valores para consultas SoQL en Datos Abiertos.
 * - Escapa barras invertidas `\` y comillas simples `'`.
 * - Neutraliza comodines `%` y `_` salvo que se indiquen como intencionales (`allowWildcards: true`).
 */
export function sanitizeSoqlValue(raw, maxLen = 160, { allowWildcards = false } = {}) {
  let clean = String(raw == null ? '' : raw)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "''");

  if (!allowWildcards) {
    clean = clean.replace(/[%_]/g, ' ');
  }
  return clean;
}

/**
 * Valida que una URL externa use HTTPS (actualiza HTTP oficial a HTTPS) y
 * pertenezca estrictamente a dominios oficiales de contratación pública en Colombia.
 */
export function validateExternalUrl(rawUrl, fallbackUrl = '') {
  if (!rawUrl || typeof rawUrl !== 'string') return fallbackUrl;
  const trimmed = rawUrl.trim();
  if (!trimmed || /^(\s)*(javascript|data|vbscript|file|blob):/i.test(trimmed)) {
    return fallbackUrl;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isAllowedHost =
      ALLOWED_EXTERNAL_HOSTS.has(host) ||
      ALLOWED_EXTERNAL_SUFFIXES.some(suffix => host.endsWith(suffix));

    if (!isAllowedHost) return fallbackUrl;

    if (parsed.protocol === 'http:') {
      parsed.protocol = 'https:';
    }
    if (parsed.protocol !== 'https:') return fallbackUrl;

    return parsed.toString();
  } catch {
    return fallbackUrl;
  }
}

/**
 * Valida una URL oficial para persistencia en Firestore: primero normaliza/valida
 * esquema HTTPS y dominio oficial y LUEGO verifica el tope de longitud (<= maxLen)
 * tras percent-encoding de `new URL().toString()`. Si excede, devuelve `''`.
 */
export function sanitizeOfficialUrl(rawUrl, maxLen = 1000) {
  if (rawUrl == null) return '';
  const trimmed = String(rawUrl).trim();
  if (!trimmed) return '';
  const validated = validateExternalUrl(trimmed, '');
  if (!validated || validated.length > maxLen) return '';
  return validated;
}

/**
 * Valida un enlace para atributos `href`: permite rutas relativas/hash,
 * URLs del mismo origen (`window.location.origin`), `mailto:` válidos o URLs oficiales externas.
 */
function sanitizeHref(rawHref) {
  const s = String(rawHref || '').trim();
  if (!s || /^(\s)*(javascript|data|vbscript|file|blob):/i.test(s)) return '';
  if (s.startsWith('#') || s.startsWith('./') || s.startsWith('?')) {
    return s;
  }
  if (/^mailto:/i.test(s)) {
    const [addrPart] = s.slice(7).split('?');
    if (EMAIL_REGEX.test(addrPart.trim())) return s;
    return '';
  }
  try {
    const parsed = new URL(s, window.location.origin);
    if (parsed.origin === window.location.origin && (parsed.protocol === 'https:' || parsed.protocol === 'http:')) {
      return parsed.toString();
    }
  } catch {
    // fallback to external validator
  }
  return validateExternalUrl(s, '');
}

/**
 * Constructor DOM seguro que nunca inyecta HTML sin escapar.
 * Siempre utiliza textContent y propiedades DOM explícitas.
 */
export function el(tag, attrs = null, ...children) {
  const node = document.createElement(tag);
  if (attrs && typeof attrs === 'object') {
    for (const [key, val] of Object.entries(attrs)) {
      if (val == null || val === false) continue;
      if (key === 'className') {
        node.className = String(val);
      } else if (key === 'text') {
        node.textContent = String(val);
      } else if (key === 'dataset' && typeof val === 'object') {
        for (const [dk, dv] of Object.entries(val)) {
          if (dv != null) node.dataset[dk] = String(dv);
        }
      } else if (key === 'style' && typeof val === 'object') {
        for (const [sk, sv] of Object.entries(val)) {
          if (sv != null) node.style[sk] = String(sv);
        }
      } else if (key.startsWith('on') && typeof val === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), val);
      } else if (key === 'href') {
        const safe = sanitizeHref(val);
        if (safe) node.setAttribute('href', safe);
      } else if (
        key === 'disabled' ||
        key === 'checked' ||
        key === 'selected' ||
        key === 'open' ||
        key === 'hidden' ||
        key === 'readOnly'
      ) {
        node[key] = Boolean(val);
      } else if (key === 'value') {
        node.value = String(val);
      } else if (key === 'colSpan') {
        node.colSpan = Number(val);
      } else if (key === 'tabIndex') {
        node.tabIndex = Number(val);
      } else {
        node.setAttribute(key, String(val));
      }
    }
  }

  for (const child of children.flat(Infinity)) {
    if (child == null || child === false || child === true) continue;
    if (child instanceof Node) {
      node.appendChild(child);
    } else {
      node.appendChild(document.createTextNode(String(child)));
    }
  }
  return node;
}

/**
 * Crea un ícono SVG ligero usando el sprite `<symbol>` definido en index.html.
 */
export function svgUse(symbolId, { width = 15, height = 15, className = 'ui-icon' } = {}) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (className) svg.setAttribute('class', className);
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', `#icon-${symbolId}`);
  svg.appendChild(use);
  return svg;
}

/**
 * Crea un elemento SVG seguro sin innerHTML (compatibilidad para íconos puntuales).
 */
export function svgIcon(paths, { width = 16, height = 16, viewBox = '0 0 24 24', className = '' } = {}) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  if (className) svg.setAttribute('class', className);

  for (const spec of paths) {
    const shape = document.createElementNS(ns, spec.tag);
    for (const [k, v] of Object.entries(spec)) {
      if (k !== 'tag') shape.setAttribute(k, String(v));
    }
    svg.appendChild(shape);
  }
  return svg;
}

/**
 * Protección contra CSV Injection (OWASP) para Excel / LibreOffice / Sheets.
 */
export function neutralizeCsvCell(value) {
  const str = String(value == null ? '' : value)
    .replace(/\r\n/g, ' ')
    .replace(/[\r\n]/g, ' ');
  const trimmedStart = str.replace(/^[\t\s]+/, '');
  const needsPrefix =
    /^[=+\-@\t\r]/.test(str) ||
    /^[=+\-@]/.test(trimmedStart);
  const safe = needsPrefix ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

/* ==========================================================================
   CACHÉ ASÍNCRONA EN INDEXEDDB CON ESTRATEGIA STALE-WHILE-REVALIDATE (SWR)
   Solo para datos públicos de Datos Abiertos (nunca credenciales/tokens).
   ========================================================================== */
const IDB_NAME = 'secop_public_cache_v2';
const IDB_STORE = 'entries';
const IDB_MAX_ENTRIES = 120;

let idbOpenPromise = null;

function openCacheDb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (idbOpenPromise) return idbOpenPromise;

  idbOpenPromise = new Promise(resolve => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          const store = db.createObjectStore(IDB_STORE, { keyPath: 'key' });
          store.createIndex('savedAt', 'savedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return idbOpenPromise;
}

async function pruneIdbIfNeeded(db) {
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const countReq = store.count();
    await new Promise(resolve => {
      countReq.onsuccess = () => {
        const total = countReq.result || 0;
        if (total <= IDB_MAX_ENTRIES) {
          resolve();
          return;
        }
        const toDelete = total - IDB_MAX_ENTRIES + 15;
        let deleted = 0;
        const idx = store.index('savedAt');
        const curReq = idx.openCursor();
        curReq.onsuccess = () => {
          const cursor = curReq.result;
          if (!cursor || deleted >= toDelete) {
            resolve();
            return;
          }
          cursor.delete();
          deleted++;
          cursor.continue();
        };
        curReq.onerror = () => resolve();
      };
      countReq.onerror = () => resolve();
    });
  } catch {
    // noop
  }
}

export const secopIdbCache = {
  /**
   * Devuelve `{ data, isStale }` si existe y no ha superado `staleUntil`, o `null`.
   */
  async get(key, validator) {
    const db = await openCacheDb();
    if (!db) return null;
    try {
      const entry = await new Promise(resolve => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
      if (!entry || typeof entry !== 'object') return null;
      const now = Date.now();
      const staleUntil = Number(entry.staleUntil) || Number(entry.freshUntil) || 0;
      if (staleUntil <= now) {
        this.remove(key);
        return null;
      }
      if (typeof validator === 'function' && !validator(entry.data)) {
        this.remove(key);
        return null;
      }
      return {
        data: entry.data,
        isStale: (Number(entry.freshUntil) || 0) <= now
      };
    } catch {
      return null;
    }
  },

  async set(key, data, freshTtlMs, staleTtlMs = freshTtlMs * 6) {
    const db = await openCacheDb();
    if (!db) return;
    const now = Date.now();
    const record = {
      key,
      data,
      savedAt: now,
      freshUntil: now + freshTtlMs,
      staleUntil: now + Math.max(freshTtlMs, staleTtlMs)
    };
    try {
      await new Promise(resolve => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      pruneIdbIfNeeded(db);
    } catch {
      // noop
    }
  },

  async remove(key) {
    const db = await openCacheDb();
    if (!db) return;
    try {
      await new Promise(resolve => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // noop
    }
  },

  async clearAll() {
    const db = await openCacheDb();
    if (!db) return;
    try {
      await new Promise(resolve => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // noop
    }
  }
};

/* ==========================================================================
   FORMATEO DE FECHAS (America/Bogota) Y MONEDA COP (es-CO)
   ========================================================================== */
const BOGOTA_DATE_FMT = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  day: '2-digit',
  month: 'short',
  year: 'numeric'
});

const BOGOTA_DATETIME_FMT = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true
});

const BOGOTA_ISO_DAY_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});

const COP_FMT = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0
});

const COP_COMPACT_FMT = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  notation: 'compact',
  maximumFractionDigits: 1
});

/**
 * Retorna la fecha calendario YYYY-MM-DD en zona horaria America/Bogota (-05:00).
 */
export function getBogotaDateISO(dateInput = new Date()) {
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return BOGOTA_ISO_DAY_FMT.format(new Date());
  return BOGOTA_ISO_DAY_FMT.format(dt);
}

/**
 * Parsea fechas de Datos Abiertos / SECOP en zona horaria America/Bogota (-05:00).
 * Normaliza espacio entre fecha y hora a `T` para compatibilidad completa con Safari.
 */
export function parseSecopDate(iso) {
  if (!iso) return null;
  const raw = String(iso).trim();
  if (!raw || /^no\s+definid/i.test(raw)) return null;

  // Normalizar "YYYY-MM-DD HH:MM:SS" -> "YYYY-MM-DDTHH:MM:SS" para Safari
  const str = raw.replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/, '$1T$2');

  const dateOnlyMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.000)?)?$/);
  if (dateOnlyMatch) {
    const dt = new Date(`${dateOnlyMatch[1]}-${dateOnlyMatch[2]}-${dateOnlyMatch[3]}T12:00:00-05:00`);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  const hasTz = /[zZ]|[+-]\d{2}:\d{2}$/.test(str);
  const dt = new Date(hasTz ? str : `${str}-05:00`);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function formatDateBogota(iso, { includeTime = false, empty = 'No registrado en SECOP' } = {}) {
  const dt = parseSecopDate(iso);
  if (!dt) return empty;
  const normalized = String(iso).trim().replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/, '$1T$2');
  const hasClock = includeTime && /T(\d{2}):(\d{2})/.test(normalized) && !/T00:00:00/.test(normalized);
  return hasClock ? BOGOTA_DATETIME_FMT.format(dt) : BOGOTA_DATE_FMT.format(dt);
}

export function formatDateShort(iso) {
  return formatDateBogota(iso, { includeTime: false, empty: 'N/D' });
}

export function formatCop(valor, empty = '$ 0') {
  const n = Number(valor);
  if (!Number.isFinite(n) || n <= 0) return empty;
  return COP_FMT.format(n);
}

export function formatCopCompact(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n) || n <= 0) return '$ 0';
  return COP_COMPACT_FMT.format(n);
}

/* ==========================================================================
   VALIDADORES PUROS DE FORMULARIOS Y FILTROS (Alineados con firestore.rules)
   ========================================================================== */
export const PROFILE_FIELD_LIMITS = Object.freeze({
  nombre: 120,
  descripcion: 400,
  unspsc: 500,
  query: 200,
  depto: 80,
  ciudad: 80,
  modalidad: 120,
  tipo: 80,
  minPrice: 30,
  maxPrice: 30,
  fecha: 10
});

/**
 * Valida un rango de cuantías (COP): no negativas y minPrice <= maxPrice.
 */
export function validatePriceRange(minRaw, maxRaw) {
  const minStr = minRaw == null ? '' : String(minRaw).trim();
  const maxStr = maxRaw == null ? '' : String(maxRaw).trim();

  let minNum = null;
  let maxNum = null;

  if (minStr !== '') {
    minNum = Number(minStr);
    if (!Number.isFinite(minNum) || minNum < 0) {
      return {
        valid: false,
        field: 'minPrice',
        error: 'La cuantía mínima debe ser un número válido mayor o igual a 0.'
      };
    }
  }

  if (maxStr !== '') {
    maxNum = Number(maxStr);
    if (!Number.isFinite(maxNum) || maxNum < 0) {
      return {
        valid: false,
        field: 'maxPrice',
        error: 'La cuantía máxima debe ser un número válido mayor o igual a 0.'
      };
    }
  }

  if (minNum !== null && maxNum !== null && minNum > maxNum) {
    return {
      valid: false,
      field: 'minPrice',
      error: 'La cuantía mínima no puede ser mayor que la cuantía máxima.'
    };
  }

  return { valid: true };
}

/**
 * Valida el borrador de un perfil contra las longitudes y reglas de isValidSearchProfile.
 */
export function validateProfileDraft(draft) {
  if (!draft || typeof draft !== 'object') {
    return { valid: false, error: 'Datos de perfil inválidos.', focusStep: 5, focusId: 'cfgNombre' };
  }

  const str = v => (v == null ? '' : String(v).trim());
  const nombre = str(draft.nombre);
  if (!nombre) {
    return { valid: false, error: 'Ingresa un nombre para tu perfil en el paso 5.', focusStep: 5, focusId: 'cfgNombre' };
  }

  const lengthChecks = [
    ['nombre', 'Nombre del perfil', PROFILE_FIELD_LIMITS.nombre, 5, 'cfgNombre'],
    ['descripcion', 'Descripción', PROFILE_FIELD_LIMITS.descripcion, 5, 'cfgDescripcion'],
    ['unspsc', 'Códigos UNSPSC', PROFILE_FIELD_LIMITS.unspsc, 1, 'cfgUnspsc'],
    ['query', 'Palabras clave', PROFILE_FIELD_LIMITS.query, 1, 'cfgQuery'],
    ['depto', 'Departamento', PROFILE_FIELD_LIMITS.depto, 2, 'cfgDepto'],
    ['ciudad', 'Municipio', PROFILE_FIELD_LIMITS.ciudad, 2, 'cfgCiudad'],
    ['modalidad', 'Modalidad', PROFILE_FIELD_LIMITS.modalidad, 3, 'cfgModalidad'],
    ['tipo', 'Tipo de contrato', PROFILE_FIELD_LIMITS.tipo, 3, 'cfgTipo'],
    ['minPrice', 'Cuantía mínima', PROFILE_FIELD_LIMITS.minPrice, 4, 'cfgMinPrice'],
    ['maxPrice', 'Cuantía máxima', PROFILE_FIELD_LIMITS.maxPrice, 4, 'cfgMaxPrice'],
    ['fecha', 'Ventana de fechas', PROFILE_FIELD_LIMITS.fecha, 4, 'cfgFecha']
  ];

  for (const [key, label, maxLen, focusStep, focusId] of lengthChecks) {
    const value = str(draft[key]);
    if (value.length > maxLen) {
      return {
        valid: false,
        error: `"${label}" supera el máximo permitido (${value.length}/${maxLen} caracteres).`,
        focusStep,
        focusId
      };
    }
  }

  const rangeCheck = validatePriceRange(draft.minPrice, draft.maxPrice);
  if (!rangeCheck.valid) {
    return {
      valid: false,
      error: rangeCheck.error,
      focusStep: 4,
      focusId: rangeCheck.field === 'maxPrice' ? 'cfgMaxPrice' : 'cfgMinPrice'
    };
  }

  return { valid: true };
}

/* ==========================================================================
   CONSENTIMIENTO INFORMADO (LEY 1581 / LEY 527) Y RECORDATORIO DE RESPALDO
   ========================================================================== */
export const CONSENT_VERSION_KEY = 'secop_consent_version';
export const CONSENT_AT_KEY = 'secop_consent_at';
export const LAST_BACKUP_AT_KEY = 'secop_last_backup_at';
export const BACKUP_FIRST_DATA_KEY = 'secop_first_data_at';
export const BACKUP_DISMISS_AT_KEY = 'secop_backup_remind_dismissed_at';

/**
 * Verifica si el almacenamiento recibido registra la versión vigente de políticas.
 */
export function hasAcceptedPolicyVersion(storage, version = POLICY_VERSION) {
  try {
    return Boolean(storage && storage.getItem(CONSENT_VERSION_KEY) === version);
  } catch {
    return false;
  }
}

/**
 * Persiste la aceptación de políticas en localStorage (versión y timestamp ISO).
 */
export function recordPolicyConsent(storage, version = POLICY_VERSION, nowIso = new Date().toISOString()) {
  try {
    if (!storage) return false;
    storage.setItem(CONSENT_VERSION_KEY, String(version));
    storage.setItem(CONSENT_AT_KEY, String(nowIso));
    return true;
  } catch {
    return false;
  }
}

/**
 * Determina si debe mostrarse el aviso sutil de respaldo JSON:
 * - Solo si el usuario tiene >= 1 seguimiento o perfil propio.
 * - Si ya exportó antes: > 30 días desde el último respaldo.
 * - Si nunca exportó: > 7 días desde la primera vez que tuvo datos.
 * - Respeta descarte reciente (7 días).
 */
export function shouldShowBackupReminder({
  hasUserData = false,
  lastBackupIso = '',
  firstDataIso = '',
  dismissedAtIso = '',
  nowMs = Date.now()
} = {}) {
  if (!hasUserData) return false;
  const DAY_MS = 24 * 60 * 60 * 1000;

  if (dismissedAtIso) {
    const disMs = Date.parse(dismissedAtIso);
    if (Number.isFinite(disMs) && (nowMs - disMs) < 7 * DAY_MS) {
      return false;
    }
  }

  if (lastBackupIso) {
    const lastMs = Date.parse(lastBackupIso);
    if (Number.isFinite(lastMs)) {
      return (nowMs - lastMs) > 30 * DAY_MS;
    }
  }

  if (firstDataIso) {
    const firstMs = Date.parse(firstDataIso);
    if (Number.isFinite(firstMs)) {
      return (nowMs - firstMs) > 7 * DAY_MS;
    }
  }

  return false;
}
