/* ==========================================================================
   js/security.js — Seguridad OWASP (XSS, URLs, Storage, CSV Injection, Formato)
   ========================================================================== */

const ALLOWED_EXTERNAL_HOSTS = new Set([
  'community.secop.gov.co',
  'www.contratos.gov.co',
  'contratos.gov.co',
  'www.datos.gov.co',
  'datos.gov.co',
  'www.colombiacompra.gov.co',
  'colombiacompra.gov.co',
  'www.secop.gov.co',
  'secop.gov.co'
]);

const CACHE_PREFIX = 'secop_cache_v1:';
const MAX_CACHE_ENTRIES = 40;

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
 * Sanitiza valores para consultas SoQL en Datos Abiertos.
 */
export function sanitizeSoqlValue(raw, maxLen = 160) {
  return String(raw == null ? '' : raw)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen)
    .replace(/'/g, "''");
}

/**
 * Valida que una URL externa use HTTPS (o actualiza HTTP oficial .gov.co a HTTPS)
 * y pertenezca a dominios gubernamentales permitidos. Bloquea javascript:, data:, etc.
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
      host.endsWith('.secop.gov.co') ||
      host.endsWith('.gov.co');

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
        const s = String(val);
        if (s.startsWith('#') || s.startsWith('./') || s.startsWith('?')) {
          node.setAttribute('href', s);
        } else {
          const safe = validateExternalUrl(s, '');
          if (safe) node.setAttribute('href', safe);
        }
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
 * Crea un elemento SVG seguro sin innerHTML (solo para íconos internos estáticos).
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

/**
 * Envoltura segura para sessionStorage con try/catch, validación estructural y TTL.
 * Uso exclusivo para caché de respuestas públicas (nunca credenciales/tokens).
 */
export const safeSessionCache = {
  get(key, validator) {
    try {
      const raw = window.sessionStorage.getItem(CACHE_PREFIX + key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.expiresAt !== 'number' ||
        parsed.expiresAt <= Date.now()
      ) {
        window.sessionStorage.removeItem(CACHE_PREFIX + key);
        return null;
      }
      if (typeof validator === 'function' && !validator(parsed.data)) {
        window.sessionStorage.removeItem(CACHE_PREFIX + key);
        return null;
      }
      return parsed.data;
    } catch {
      return null;
    }
  },

  set(key, data, ttlMs) {
    const payload = JSON.stringify({
      savedAt: Date.now(),
      expiresAt: Date.now() + ttlMs,
      data
    });
    const fullKey = CACHE_PREFIX + key;
    try {
      this._pruneIfNeeded();
      window.sessionStorage.setItem(fullKey, payload);
    } catch {
      // Si se llena la cuota, purgar caché antigua e intentar una vez
      try {
        this.clearAll();
        window.sessionStorage.setItem(fullKey, payload);
      } catch {
        // Ignorar si el navegador bloquea storage (modo privado estricto)
      }
    }
  },

  remove(key) {
    try {
      window.sessionStorage.removeItem(CACHE_PREFIX + key);
    } catch {
      // noop
    }
  },

  clearAll() {
    try {
      const toRemove = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i);
        if (k && k.startsWith(CACHE_PREFIX)) toRemove.push(k);
      }
      toRemove.forEach(k => window.sessionStorage.removeItem(k));
    } catch {
      // noop
    }
  },

  _pruneIfNeeded() {
    try {
      const entries = [];
      for (let i = 0; i < window.sessionStorage.length; i++) {
        const k = window.sessionStorage.key(i);
        if (!k || !k.startsWith(CACHE_PREFIX)) continue;
        let savedAt = 0;
        try {
          const obj = JSON.parse(window.sessionStorage.getItem(k) || '{}');
          if (!obj.expiresAt || obj.expiresAt <= Date.now()) {
            window.sessionStorage.removeItem(k);
            continue;
          }
          savedAt = Number(obj.savedAt) || 0;
        } catch {
          window.sessionStorage.removeItem(k);
          continue;
        }
        entries.push({ k, savedAt });
      }
      if (entries.length >= MAX_CACHE_ENTRIES) {
        entries.sort((a, b) => a.savedAt - b.savedAt);
        const dropCount = entries.length - MAX_CACHE_ENTRIES + 5;
        entries.slice(0, dropCount).forEach(e => window.sessionStorage.removeItem(e.k));
      }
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

export function parseSecopDate(iso) {
  if (!iso) return null;
  const str = String(iso).trim();
  if (!str || /^no\s+definid/i.test(str)) return null;
  // Socrata devuelve timestamps locales de Colombia sin zona (ej. 2026-12-20T00:00:00.000)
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
  const str = String(iso).trim();
  const hasClock = includeTime && /T(\d{2}):(\d{2})/.test(str) && !/T00:00:00/.test(str);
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
