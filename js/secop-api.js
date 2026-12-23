/* ==========================================================================
   js/secop-api.js — Motor optimizado SECOP II + SECOP I (Datos Abiertos)
   - Límite fijo de 50 registros por página
   - $select mínimo en listados + carga completa bajo demanda + prefetch en hover
   - Paginación exacta con cursores persistidos en IndexedDB (cero duplicados)
   - Caché IndexedDB con Stale-While-Revalidate (SWR) y soporte $$app_token
   - AbortController por ámbito, timeout, HTTP 429 y fechas en America/Bogota
   ========================================================================== */

import {
  sanitizeSoqlValue,
  validateExternalUrl,
  secopIdbCache,
  parseSecopDate,
  getBogotaDateISO,
  normalizeDiacritics,
  shortDeterministicHash
} from './security.js?v=14';

export const API_SECOP_II = 'https://www.datos.gov.co/resource/p6dx-8zbt.json';
export const API_SECOP_II_CONTRATOS = 'https://www.datos.gov.co/resource/jbjy-vk9h.json';
export const API_SECOP_I  = 'https://www.datos.gov.co/resource/f789-7hwg.json';
export const PAGE_SIZE = 50;
export const CACHE_TTL_MS = 7 * 60 * 1000;        // 7 min fresco
export const STALE_TTL_MS = 45 * 60 * 1000;       // 45 min stale-while-revalidate

const FETCH_TIMEOUT_MS = 12000;
const TRACKED_BATCH_SIZE = 40;
const APP_TOKEN_STORAGE_KEY = 'secop_socrata_app_token';

/* Columnas estrictamente necesarias para la tabla y tarjetas de 50 filas */
const SELECT_SECOP_II_LIST = [
  'id_del_proceso',
  'referencia_del_proceso',
  'entidad',
  'departamento_entidad',
  'ciudad_entidad',
  'nombre_del_procedimiento',
  'descripci_n_del_procedimiento',
  'fase',
  'estado_resumen',
  'estado_de_apertura_del_proceso',
  'modalidad_de_contratacion',
  'tipo_de_contrato',
  'codigo_principal_de_categoria',
  'precio_base',
  'fecha_de_publicacion_del',
  'fecha_de_recepcion_de',
  'nombre_del_proveedor',
  'urlproceso'
].join(',');

/* Columnas ampliadas para actualización de seguimientos (preserva NIT, duración, adjudicación) */
const SELECT_SECOP_II_TRACKED = [
  SELECT_SECOP_II_LIST,
  'nit_entidad',
  'duracion',
  'unidad_de_duracion',
  'fecha_de_ultima_publicaci',
  'adjudicado',
  'valor_total_adjudicacion'
].join(',');

const SELECT_SECOP_I_LIST = [
  'uid',
  'numero_de_constancia',
  'numero_de_proceso',
  'nombre_entidad',
  'departamento_entidad',
  'municipio_entidad',
  'objeto_a_contratar',
  'detalle_del_objeto_a_contratar',
  'estado_del_proceso',
  'modalidad_de_contratacion',
  'tipo_de_contrato',
  'id_clase',
  'id_familia',
  'cuantia_proceso',
  'cuantia_contrato',
  'fecha_de_cargue_en_el_secop',
  'nom_razon_social_contratista',
  'ruta_proceso_en_secop_i'
].join(',');

const SELECT_SECOP_I_TRACKED = [
  SELECT_SECOP_I_LIST,
  'nit_de_la_entidad',
  'plazo_de_ejec_del_contrato',
  'rango_de_ejec_del_contrato',
  'ultima_actualizacion'
].join(',');

const controllersByScope = new Map();
const revalidateControllersByScope = new Map();
const memoryCache = new Map();
const dualCursorMap = new Map();
const prefetchInFlight = new Set();
const MAX_CONCURRENT_PREFETCHES = 2;
const PREFETCH_COOLDOWN_MS = 60 * 1000;
let activePrefetches = 0;
let prefetchCooldownUntil = 0;

/* ==========================================================================
   SOPORTE OPCIONAL DE SOCRATA APP TOKEN (sin quemar tokens en el repositorio)
   ========================================================================== */
export function getSocrataAppToken() {
  if (typeof window !== 'undefined' && typeof window.__SECOP_APP_TOKEN === 'string' && window.__SECOP_APP_TOKEN.trim()) {
    return window.__SECOP_APP_TOKEN.trim();
  }
  try {
    return (window.localStorage.getItem(APP_TOKEN_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setSocrataAppToken(token) {
  const clean = String(token || '').trim().slice(0, 120);
  try {
    if (clean) window.localStorage.setItem(APP_TOKEN_STORAGE_KEY, clean);
    else window.localStorage.removeItem(APP_TOKEN_STORAGE_KEY);
  } catch {
    // noop
  }
}

function appendAppToken(params) {
  const token = getSocrataAppToken();
  if (token) params.append('$$app_token', token);
}

/* ==========================================================================
   CACHÉ L1 (MEMORIA) + L2 (INDEXEDDB) CON STALE-WHILE-REVALIDATE
   ========================================================================== */
async function getCacheEntry(key, validator) {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem) {
    if (mem.staleUntil > now) {
      return { data: mem.data, isStale: mem.freshUntil <= now };
    }
    memoryCache.delete(key);
  }

  const stored = await secopIdbCache.get(key, validator);
  if (stored && stored.data != null) {
    memoryCache.set(key, {
      data: stored.data,
      freshUntil: stored.isStale ? now - 1 : now + CACHE_TTL_MS,
      staleUntil: now + STALE_TTL_MS
    });
    return stored;
  }
  return null;
}

function setCacheEntry(key, data) {
  const now = Date.now();
  memoryCache.set(key, {
    data,
    freshUntil: now + CACHE_TTL_MS,
    staleUntil: now + STALE_TTL_MS
  });
  secopIdbCache.set(key, data, CACHE_TTL_MS, STALE_TTL_MS);
}

async function getPersistedCursorMap(querySig) {
  const inMem = dualCursorMap.get(querySig);
  if (inMem) return inMem;

  const stored = await secopIdbCache.get(`cursor:${querySig}`, d => Boolean(d && typeof d === 'object'));
  if (stored && stored.data) {
    dualCursorMap.set(querySig, stored.data);
    return stored.data;
  }
  return null;
}

function savePersistedCursorMap(querySig, curMap) {
  dualCursorMap.set(querySig, curMap);
  secopIdbCache.set(`cursor:${querySig}`, curMap, STALE_TTL_MS, STALE_TTL_MS * 2);
}

export function clearApiCache() {
  memoryCache.clear();
  dualCursorMap.clear();
  secopIdbCache.clearAll();
}

export function abortScope(scope) {
  const prev = controllersByScope.get(scope);
  if (prev) {
    prev.abort('superseded');
    controllersByScope.delete(scope);
  }
  const prevBg = revalidateControllersByScope.get(scope);
  if (prevBg) {
    prevBg.abort('superseded');
    revalidateControllersByScope.delete(scope);
  }
}

/* ==========================================================================
   NORMALIZACIÓN, ENLACES SEGUROS Y CLASIFICACIÓN
   ========================================================================== */
export function obtenerClaveUnica(item) {
  const portal = item._portal || 'S2';
  const primaryId = item.id_del_proceso || item.referencia_del_proceso;
  let base;
  if (primaryId) {
    base = String(primaryId).trim();
  } else if (item.nombre_del_procedimiento) {
    base = `h_${shortDeterministicHash(`${item.entidad || ''}|${item.nombre_del_procedimiento}`)}`;
  } else {
    base = 'sin-id';
  }
  return portal === 'S1' ? `S1::${base}` : base;
}

export function obtenerIdDetalle(item) {
  if (item._portal === 'S1') {
    return item.id_del_proceso || item.numero_de_constancia || item.referencia_del_proceso || '';
  }
  return item.id_del_proceso || item.referencia_del_proceso || '';
}

export function extraerEnlace(item) {
  const fallbackS2 = 'https://community.secop.gov.co/Public/Tendering/ContractNoticeManagement/Index';
  const fallbackS1 = 'https://www.contratos.gov.co/consultas/inicioConsulta.do';

  const rawCandidate =
    item.url_oficial ||
    (item.urlproceso && item.urlproceso.url) ||
    (item.ruta_proceso_en_secop_i && item.ruta_proceso_en_secop_i.url) ||
    '';

  const isGenericLogin = /\/STS\/Users\/Login\/Index/i.test(rawCandidate);

  if (rawCandidate && !isGenericLogin) {
    const valid = validateExternalUrl(rawCandidate, '');
    if (valid) return valid;
  }

  if (item._portal === 'S1') {
    const c = item.numero_de_constancia || item.id_del_proceso || '';
    if (c) {
      return `https://www.contratos.gov.co/consultas/detalleProceso.do?numConstancia=${encodeURIComponent(c)}`;
    }
    return fallbackS1;
  }

  if (item.id_del_proceso) {
    return `https://community.secop.gov.co/Public/Tendering/OpportunityDetail/Index?noticeUID=${encodeURIComponent(item.id_del_proceso)}&isFromPublicArea=True&isModal=False`;
  }
  if (item.referencia_del_proceso) {
    return `https://community.secop.gov.co/Public/Tendering/ContractNoticeManagement/Index?ProcessCode=${encodeURIComponent(item.referencia_del_proceso)}`;
  }
  return fallbackS2;
}

export function clasificarEstado(item) {
  const txt = `${item.fase || ''} ${item.estado_de_apertura_del_proceso || ''}`.toLowerCase();
  if (
    txt.includes('adjudic') ||
    txt.includes('celebrado') ||
    txt.includes('terminado') ||
    txt.includes('liquidado') ||
    txt.includes('desierto') ||
    txt.includes('cancelad') ||
    txt.includes('cerrad')
  ) {
    return { cls: 'closed', icon: '●', label: item.fase || item.estado_de_apertura_del_proceso || 'Cerrado' };
  }
  if (
    txt.includes('evaluaci') ||
    txt.includes('observaci') ||
    txt.includes('selecci') ||
    txt.includes('manifestaci')
  ) {
    return { cls: 'eval', icon: '◐', label: item.fase || 'En evaluación' };
  }
  if (
    txt.includes('convoca') ||
    txt.includes('oferta') ||
    txt.includes('abierto') ||
    txt.includes('borrador') ||
    txt.includes('publicad')
  ) {
    return { cls: 'open', icon: '◉', label: item.fase || item.estado_de_apertura_del_proceso || 'Convocatoria' };
  }
  return { cls: 'closed', icon: '○', label: item.fase || item.estado_de_apertura_del_proceso || 'En curso' };
}

/**
 * Calcula etiqueta de frescura usando exclusivamente fecha calendario America/Bogota (-05:00).
 */
export function calcularEtiquetaFrescura(fechaISO) {
  const pub = parseSecopDate(fechaISO);
  if (!pub) return '';
  const hoyBogota = getBogotaDateISO(new Date());
  const pubBogota = getBogotaDateISO(pub);
  const tHoy = Date.parse(`${hoyBogota}T12:00:00-05:00`);
  const tPub = Date.parse(`${pubBogota}T12:00:00-05:00`);
  const diffDias = Math.round((tHoy - tPub) / 86400000);
  if (diffDias <= 0) return 'Hoy';
  if (diffDias === 1) return 'Ayer';
  if (diffDias <= 3) return `Hace ${diffDias}d`;
  return '';
}

export function calcularDiasHastaCierre(cierreISO) {
  const cierre = parseSecopDate(cierreISO);
  if (!cierre) return null;
  return Math.ceil((cierre.getTime() - Date.now()) / 86400000);
}

export function normalizarSecopII(r) {
  const prov =
    r.nombre_del_proveedor && !/^no\s+definid/i.test(r.nombre_del_proveedor)
      ? r.nombre_del_proveedor
      : '';
  const dur =
    r.duracion && r.duracion !== '0'
      ? `${r.duracion} ${r.unidad_de_duracion || ''}`.trim()
      : 'No especificada';
  const rawUrl = r.urlproceso && r.urlproceso.url ? r.urlproceso.url : '';
  const isLogin = /\/STS\/Users\/Login\/Index/i.test(rawUrl);
  const fallbackDirect = r.id_del_proceso
    ? `https://community.secop.gov.co/Public/Tendering/OpportunityDetail/Index?noticeUID=${encodeURIComponent(r.id_del_proceso)}&isFromPublicArea=True&isModal=False`
    : '';
  const safeUrl = validateExternalUrl(isLogin ? fallbackDirect : rawUrl, fallbackDirect);

  const faseVal =
    (r.estado_resumen && !/^no\s+definid/i.test(r.estado_resumen) ? r.estado_resumen : '') ||
    r.fase ||
    r.estado_del_procedimiento ||
    r.estado_de_apertura_del_proceso ||
    'En curso';

  return {
    _portal: 'S2',
    id_del_proceso: r.id_del_proceso || '',
    referencia_del_proceso: r.referencia_del_proceso || r.id_del_proceso || '',
    entidad: r.entidad || 'Entidad no informada',
    nit_entidad: r.nit_entidad || '',
    departamento_entidad: r.departamento_entidad || 'Colombia',
    ciudad_entidad: r.ciudad_entidad || '',
    nombre_del_procedimiento:
      r.nombre_del_procedimiento || r.descripci_n_del_procedimiento || 'Sin objeto registrado',
    descripci_n_del_procedimiento:
      r.descripci_n_del_procedimiento || r.nombre_del_procedimiento || '',
    fase: faseVal,
    estado_de_apertura_del_proceso: r.estado_de_apertura_del_proceso || '',
    modalidad_de_contratacion: r.modalidad_de_contratacion || 'Sin modalidad',
    tipo_de_contrato: r.tipo_de_contrato || '',
    codigo_principal_de_categoria: (r.codigo_principal_de_categoria || '').replace(/^V1\./i, ''),
    precio_base: parseFloat(r.precio_base) || 0,
    duracion_texto: dur,
    fecha_de_publicacion_del: r.fecha_de_publicacion_del || '',
    fecha_de_ultima_publicaci: r.fecha_de_ultima_publicaci || '',
    fecha_de_recepcion_de: r.fecha_de_recepcion_de || '',
    adjudicado: r.adjudicado || (prov ? 'Si' : ''),
    contratista: prov,
    valor_adjudicado: parseFloat(r.valor_total_adjudicacion) || 0,
    url_oficial: safeUrl
  };
}

export function normalizarSecopI(r) {
  const prov =
    r.nom_razon_social_contratista && !/^no\s+definid/i.test(r.nom_razon_social_contratista)
      ? r.nom_razon_social_contratista
      : '';
  const rangoMap = { D: 'día(s)', M: 'mes(es)', A: 'año(s)' };
  const dur =
    r.plazo_de_ejec_del_contrato && r.plazo_de_ejec_del_contrato !== '0'
      ? `${r.plazo_de_ejec_del_contrato} ${rangoMap[r.rango_de_ejec_del_contrato] || ''}`.trim()
      : 'No especificada';
  const unspsc = r.id_clase || r.id_familia || (r.id_objeto_a_contratar ? String(r.id_objeto_a_contratar) : '');
  const rawUrl = r.ruta_proceso_en_secop_i && r.ruta_proceso_en_secop_i.url ? r.ruta_proceso_en_secop_i.url : '';
  const fallbackDirect = r.numero_de_constancia
    ? `https://www.contratos.gov.co/consultas/detalleProceso.do?numConstancia=${encodeURIComponent(r.numero_de_constancia)}`
    : '';
  const safeUrl = validateExternalUrl(rawUrl, fallbackDirect);

  return {
    _portal: 'S1',
    id_del_proceso: r.uid || r.numero_de_constancia || '',
    numero_de_constancia: r.numero_de_constancia || '',
    referencia_del_proceso: r.numero_de_proceso || r.numero_de_constancia || '',
    entidad: r.nombre_entidad || 'Entidad no informada',
    nit_entidad: r.nit_de_la_entidad || '',
    departamento_entidad: r.departamento_entidad || 'Colombia',
    ciudad_entidad: r.municipio_entidad || '',
    nombre_del_procedimiento:
      r.detalle_del_objeto_a_contratar || r.objeto_a_contratar || 'Sin objeto registrado',
    descripci_n_del_procedimiento:
      r.detalle_del_objeto_a_contratar || r.objeto_a_contratar || '',
    fase: r.estado_del_proceso || 'Convocado',
    estado_de_apertura_del_proceso: r.estado_del_proceso || '',
    modalidad_de_contratacion: r.modalidad_de_contratacion || 'Sin modalidad',
    tipo_de_contrato: r.tipo_de_contrato || '',
    codigo_principal_de_categoria: unspsc,
    precio_base: parseFloat(r.cuantia_proceso) || parseFloat(r.cuantia_contrato) || 0,
    duracion_texto: dur,
    fecha_de_publicacion_del: r.fecha_de_cargue_en_el_secop || '',
    fecha_de_ultima_publicaci: r.ultima_actualizacion || '',
    fecha_de_recepcion_de: '',
    adjudicado: prov ? 'Si' : '',
    contratista: prov,
    valor_adjudicado: parseFloat(r.cuantia_contrato) || 0,
    url_oficial: safeUrl
  };
}

/**
 * Mezcla segura de actualización SECOP sobre un seguimiento existente:
 * solo sobrescribe con valores realmente recibidos y nunca borra campos poblados
 * con strings vacíos, placeholders ("No especificada") o ceros espurios.
 */
export function mergeTrackedRecord(prev, fresh) {
  const merged = { ...prev };
  const isEmptyPlaceholder = (key, val) => {
    if (val == null || val === '') return true;
    if (key === 'duracion_texto' && val === 'No especificada') return true;
    if (key === 'entidad' && val === 'Entidad no informada') return true;
    if (key === 'nombre_del_procedimiento' && val === 'Sin objeto registrado') return true;
    if ((key === 'precio_base' || key === 'valor_adjudicado') && Number(val) <= 0) return true;
    return false;
  };

  Object.entries(fresh || {}).forEach(([k, v]) => {
    if (k.startsWith('_')) return;
    if (isEmptyPlaceholder(k, v) && !isEmptyPlaceholder(k, prev[k])) {
      return;
    }
    merged[k] = v;
  });

  // Preservar campos CRM privados del usuario
  merged._portal = prev._portal || fresh._portal || 'S2';
  merged._estadoSeguimiento = prev._estadoSeguimiento;
  merged._notaSeguimiento = prev._notaSeguimiento;
  merged._carpeta = prev._carpeta;
  merged._fechaRecordatorio = prev._fechaRecordatorio;
  merged._checklist = prev._checklist;
  merged._fechaGuardado = prev._fechaGuardado;
  return merged;
}

/* ==========================================================================
   CONSTRUCTORES DE CONSULTA SoQL OPTIMIZADOS (America/Bogota + sin tildes)
   ========================================================================== */
function buildDateCutoffISO(diasVentana) {
  const days = Math.max(1, Math.min(730, parseInt(diasVentana, 10) || 30));
  const todayBogota = getBogotaDateISO(new Date());
  const cutoffDate = new Date(Date.parse(`${todayBogota}T12:00:00-05:00`) - days * 86400000);
  return `${getBogotaDateISO(cutoffDate)}T00:00:00.000`;
}

/**
 * Genera condición SoQL tolerante a tildes (ej. "Bolívar" coincide con "BOLÍVAR" y "BOLIVAR").
 */
function buildAccentInsensitiveLike(column, rawValue, { prefixOnly = false } = {}) {
  const clean = sanitizeSoqlValue(rawValue, 120);
  if (!clean) return '';
  const noAccents = sanitizeSoqlValue(normalizeDiacritics(rawValue), 120);
  const pattern = val => (prefixOnly ? `${val}%` : `%${val}%`);
  if (noAccents && noAccents.toUpperCase() !== clean.toUpperCase()) {
    return `(upper(${column}) like upper('${pattern(clean)}') OR upper(${column}) like upper('${pattern(noAccents)}'))`;
  }
  return `upper(${column}) like upper('${pattern(clean)}')`;
}

function buildSecopIIEstadoClause(estado) {
  const est = String(estado || '').trim().toLowerCase();
  if (!est) return '';
  if (est === 'abierto') {
    return "(upper(fase) like '%PRESENTACION%' OR upper(fase) like '%OFERTA%' OR upper(fase) like '%PUBLICAD%' OR upper(estado_resumen) like '%ABIERTO%' OR upper(estado_de_apertura_del_proceso) like '%ABIERTO%')";
  }
  if (est === 'evaluacion') {
    return "(upper(fase) like '%EVALUAC%' OR upper(fase) like '%CALIFICAC%' OR upper(estado_resumen) like '%EVALUAC%')";
  }
  if (est === 'adjudicado') {
    return "(upper(adjudicado) like 'SI%' OR upper(fase) like '%ADJUDIC%' OR upper(fase) like '%CELEBRAD%' OR upper(estado_resumen) like '%ADJUDIC%')";
  }
  if (est === 'cerrado') {
    return "(upper(fase) like '%CERRAD%' OR upper(fase) like '%TERMINAD%' OR upper(fase) like '%LIQUID%' OR upper(estado_resumen) like '%CERRAD%' OR upper(estado_de_apertura_del_proceso) like '%CERRAD%')";
  }
  if (est === 'desierto') {
    return "(upper(fase) like '%DESIERT%' OR upper(fase) like '%CANCEL%' OR upper(fase) like '%REVOC%' OR upper(fase) like '%ANULAD%' OR upper(estado_resumen) like '%DESIERT%')";
  }
  return '';
}

function buildSecopIEstadoClause(estado) {
  const est = String(estado || '').trim().toLowerCase();
  if (!est) return '';
  if (est === 'abierto') {
    return "(upper(estado_del_proceso) like '%CONVOCAD%' OR upper(estado_del_proceso) like '%BORRADOR%' OR upper(estado_del_proceso) like '%ABIERTO%' OR upper(estado_del_proceso) like '%PUBLICAD%')";
  }
  if (est === 'evaluacion') {
    return "(upper(estado_del_proceso) like '%EVALUAC%' OR upper(estado_del_proceso) like '%CALIFICAC%')";
  }
  if (est === 'adjudicado') {
    return "(upper(estado_del_proceso) like '%ADJUDIC%' OR upper(estado_del_proceso) like '%CELEBRAD%' OR upper(estado_del_proceso) like '%EJECUC%')";
  }
  if (est === 'cerrado') {
    return "(upper(estado_del_proceso) like '%CERRAD%' OR upper(estado_del_proceso) like '%TERMINAD%' OR upper(estado_del_proceso) like '%LIQUID%' OR upper(estado_del_proceso) like '%FINALIZ%')";
  }
  if (est === 'desierto') {
    return "(upper(estado_del_proceso) like '%DESIERT%' OR upper(estado_del_proceso) like '%CANCEL%' OR upper(estado_del_proceso) like '%REVOC%' OR upper(estado_del_proceso) like '%ANULAD%' OR upper(estado_del_proceso) like '%DESCART%')";
  }
  return '';
}

export function buildSecopIIListUrl(filtros, limit, offset) {
  const params = new URLSearchParams();
  params.append('$select', SELECT_SECOP_II_LIST);
  params.append('$order', 'fecha_de_publicacion_del DESC, id_del_proceso DESC');
  params.append('$limit', String(limit));
  params.append('$offset', String(offset));
  appendAppToken(params);
  if (filtros.q) params.append('$q', filtros.q.slice(0, 140));

  const cond = [`fecha_de_publicacion_del >= '${buildDateCutoffISO(filtros.diasVentana)}'`];
  const esc = sanitizeSoqlValue;

  if (filtros.modalidad === 'SOLO_OFERTABLES') {
    cond.push('modalidad_de_contratacion is not null');
    cond.push("upper(modalidad_de_contratacion) not like '%DIRECTA%'");
    cond.push("upper(modalidad_de_contratacion) not like '%ESPECIAL%'");
  } else if (filtros.modalidad === 'Regimen Especial') {
    cond.push("upper(modalidad_de_contratacion) like '%ESPECIAL%'");
  } else if (filtros.modalidad === 'Contratacion Directa') {
    cond.push("upper(modalidad_de_contratacion) like '%DIRECTA%'");
  } else if (filtros.modalidad && filtros.modalidad !== 'TODAS') {
    cond.push(buildAccentInsensitiveLike('modalidad_de_contratacion', filtros.modalidad));
  }

  if (filtros.depto) {
    if (filtros.depto === 'Bogotá D.C.') {
      cond.push("(upper(departamento_entidad) like '%BOGOT%' or upper(ciudad_entidad) like '%BOGOT%')");
    } else {
      cond.push(buildAccentInsensitiveLike('departamento_entidad', filtros.depto));
    }
  }
  if (filtros.ciudad) cond.push(buildAccentInsensitiveLike('ciudad_entidad', filtros.ciudad));
  if (filtros.entidad) cond.push(buildAccentInsensitiveLike('entidad', filtros.entidad));
  if (filtros.tipoContrato) cond.push(buildAccentInsensitiveLike('tipo_de_contrato', filtros.tipoContrato));
  if (filtros.contratista) cond.push(buildAccentInsensitiveLike('nombre_del_proveedor', filtros.contratista));
  const estadoClause = buildSecopIIEstadoClause(filtros.estado);
  if (estadoClause) cond.push(estadoClause);

  // Optimización SoQL: evitar comodín `%` inicial en códigos UNSPSC numéricos
  if (Array.isArray(filtros.unspscCodes) && filtros.unspscCodes.length > 0) {
    const clauses = filtros.unspscCodes
      .map(c => {
        const digits = String(c).replace(/\D/g, '').slice(0, 10);
        if (digits) {
          return `(codigo_principal_de_categoria like 'V1.${digits}%' OR codigo_principal_de_categoria like '${digits}%')`;
        }
        const clean = esc(c, 30);
        return clean ? `upper(codigo_principal_de_categoria) like upper('${clean}%')` : null;
      })
      .filter(Boolean);
    if (clauses.length === 1) cond.push(clauses[0]);
    else if (clauses.length > 1) cond.push(`(${clauses.join(' OR ')})`);
  }

  const minP = Number(filtros.minPrice);
  const maxP = Number(filtros.maxPrice);
  if (filtros.minPrice !== '' && Number.isFinite(minP) && minP >= 0) cond.push(`precio_base >= ${minP}`);
  if (filtros.maxPrice !== '' && Number.isFinite(maxP) && maxP > 0) cond.push(`precio_base <= ${maxP}`);

  params.append('$where', cond.filter(Boolean).join(' AND '));
  return `${API_SECOP_II}?${params.toString()}`;
}

export function buildSecopIListUrl(filtros, limit, offset) {
  const params = new URLSearchParams();
  params.append('$select', SELECT_SECOP_I_LIST);
  params.append('$order', 'fecha_de_cargue_en_el_secop DESC, uid DESC');
  params.append('$limit', String(limit));
  params.append('$offset', String(offset));
  appendAppToken(params);
  if (filtros.q) params.append('$q', filtros.q.slice(0, 140));

  const cond = [`fecha_de_cargue_en_el_secop >= '${buildDateCutoffISO(filtros.diasVentana)}'`];

  if (filtros.modalidad === 'SOLO_OFERTABLES') {
    cond.push('modalidad_de_contratacion is not null');
    cond.push("upper(modalidad_de_contratacion) not like '%DIRECTA%'");
    cond.push("upper(modalidad_de_contratacion) not like '%ESPECIAL%'");
  } else if (filtros.modalidad === 'Regimen Especial') {
    cond.push("upper(modalidad_de_contratacion) like '%ESPECIAL%'");
  } else if (filtros.modalidad === 'Contratacion Directa') {
    cond.push("upper(modalidad_de_contratacion) like '%DIRECTA%'");
  } else if (filtros.modalidad && filtros.modalidad !== 'TODAS') {
    const modS1 = filtros.modalidad === 'Mínima cuantía' ? 'MÍNIMA CUANTÍA' : filtros.modalidad;
    cond.push(buildAccentInsensitiveLike('modalidad_de_contratacion', modS1));
  }

  if (filtros.depto) {
    if (filtros.depto === 'Bogotá D.C.') {
      cond.push("(upper(departamento_entidad) like '%BOGOT%' or upper(municipio_entidad) like '%BOGOT%')");
    } else {
      cond.push(buildAccentInsensitiveLike('departamento_entidad', filtros.depto));
    }
  }
  if (filtros.ciudad) cond.push(buildAccentInsensitiveLike('municipio_entidad', filtros.ciudad));
  if (filtros.entidad) cond.push(buildAccentInsensitiveLike('nombre_entidad', filtros.entidad));
  if (filtros.tipoContrato) cond.push(buildAccentInsensitiveLike('tipo_de_contrato', filtros.tipoContrato));
  if (filtros.contratista) cond.push(buildAccentInsensitiveLike('nom_razon_social_contratista', filtros.contratista));
  const estadoClause = buildSecopIEstadoClause(filtros.estado);
  if (estadoClause) cond.push(estadoClause);

  // Fix FASE 1.2: si UNSPSC tiene > 4 dígitos, filtrar estrictamente por id_clase (no abrir a toda la familia)
  if (Array.isArray(filtros.unspscCodes) && filtros.unspscCodes.length > 0) {
    const clauses = filtros.unspscCodes
      .map(c => {
        const clean = String(c).replace(/\D/g, '').slice(0, 10);
        if (!clean) return null;
        if (clean.length > 4) {
          return `id_clase like '${clean}%'`;
        }
        return `(id_familia like '${clean}%' OR id_clase like '${clean}%')`;
      })
      .filter(Boolean);
    if (clauses.length === 1) cond.push(clauses[0]);
    else if (clauses.length > 1) cond.push(`(${clauses.join(' OR ')})`);
  }

  const minP = Number(filtros.minPrice);
  const maxP = Number(filtros.maxPrice);
  if (filtros.minPrice !== '' && Number.isFinite(minP) && minP >= 0) cond.push(`cuantia_proceso >= ${minP}`);
  if (filtros.maxPrice !== '' && Number.isFinite(maxP) && maxP > 0) cond.push(`cuantia_proceso <= ${maxP}`);

  params.append('$where', cond.filter(Boolean).join(' AND '));
  return `${API_SECOP_I}?${params.toString()}`;
}

/* ==========================================================================
   FETCH ROBUSTO CON ABORT, TIMEOUT Y DETECCIÓN DE HTTP 429
   ========================================================================== */
export async function fetchJsonWithAbort(url, externalSignal, timeoutMs = FETCH_TIMEOUT_MS) {
  const localController = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => localController.abort(externalSignal.reason || 'aborted');
  if (externalSignal) {
    if (externalSignal.aborted) {
      const err = new Error('Consulta cancelada.');
      err.isUserAbort = true;
      throw err;
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timer = setTimeout(() => {
    timedOut = true;
    localController.abort('timeout');
  }, timeoutMs);

  try {
    const resp = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: localController.signal
    });

    if (!resp.ok) {
      if (resp.status === 429) {
        prefetchCooldownUntil = Date.now() + PREFETCH_COOLDOWN_MS;
      }
      const err = new Error(
        resp.status === 429
          ? 'Datos Abiertos limitó temporalmente las consultas (HTTP 429). Espera unos segundos e intenta de nuevo.'
          : resp.status >= 500
            ? `El servidor de Datos Abiertos no respondió correctamente (HTTP ${resp.status}).`
            : `Error al consultar Datos Abiertos (HTTP ${resp.status}).`
      );
      err.status = resp.status;
      throw err;
    }

    const data = await resp.json();
    if (!Array.isArray(data)) {
      throw new Error('La respuesta de Datos Abiertos no tiene el formato esperado.');
    }
    return data;
  } catch (err) {
    if (timedOut) {
      const timeoutErr = new Error(
        'Tiempo de espera agotado al consultar Datos Abiertos. Prueba acotar la fecha o seleccionar un departamento.'
      );
      timeoutErr.isTimeout = true;
      throw timeoutErr;
    }
    if (externalSignal && externalSignal.aborted) {
      const abortErr = new Error('Consulta cancelada.');
      abortErr.isUserAbort = true;
      throw abortErr;
    }
    if (err && err.name === 'AbortError') {
      const abortErr = new Error('Consulta cancelada.');
      abortErr.isUserAbort = true;
      throw abortErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

/* ==========================================================================
   PAGINACIÓN EXACTA DE 50 CONTRATOS (SIN PÉRDIDA NI DUPLICADOS + SWR)
   ========================================================================== */
function makeQuerySignature(filtros, portals) {
  return JSON.stringify({
    s2: Boolean(portals.s2),
    s1: Boolean(portals.s1),
    q: (filtros.q || '').trim().toLowerCase(),
    depto: filtros.depto || '',
    ciudad: (filtros.ciudad || '').trim().toLowerCase(),
    entidad: (filtros.entidad || '').trim().toLowerCase(),
    modalidad: filtros.modalidad || 'TODAS',
    tipoContrato: filtros.tipoContrato || '',
    estado: (filtros.estado || '').trim().toLowerCase(),
    contratista: (filtros.contratista || '').trim().toLowerCase(),
    unspsc: Array.isArray(filtros.unspscCodes) ? [...filtros.unspscCodes].sort() : [],
    minPrice: String(filtros.minPrice || ''),
    maxPrice: String(filtros.maxPrice || ''),
    diasVentana: String(filtros.diasVentana || '30')
  });
}

function compareDesc(a, b) {
  const dateDiff = (b.fecha_de_publicacion_del || '').localeCompare(a.fecha_de_publicacion_del || '');
  if (dateDiff !== 0) return dateDiff;
  return obtenerClaveUnica(b).localeCompare(obtenerClaveUnica(a));
}

function mergeTwoSortedPages(s2Rows, s1Rows, limit) {
  let i = 0;
  let j = 0;
  const merged = [];
  const seen = new Set();

  while (merged.length < limit && (i < s2Rows.length || j < s1Rows.length)) {
    let pickS2;
    if (i >= s2Rows.length) {
      pickS2 = false;
    } else if (j >= s1Rows.length) {
      pickS2 = true;
    } else {
      pickS2 = compareDesc(s2Rows[i], s1Rows[j]) <= 0;
    }

    const candidate = pickS2 ? s2Rows[i++] : s1Rows[j++];
    const key = obtenerClaveUnica(candidate);
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(candidate);
    }
  }

  return {
    items: merged,
    usedS2: i,
    usedS1: j,
    hasNext: i < s2Rows.length || j < s1Rows.length
  };
}

function isValidPageCache(data) {
  return Boolean(
    data &&
    typeof data === 'object' &&
    Array.isArray(data.items) &&
    typeof data.hasNext === 'boolean'
  );
}

async function fetchContractsPageNetwork({
  filtros,
  portals,
  safePage,
  querySig,
  cacheKey,
  signal
}) {
  const fetchLimit = PAGE_SIZE + 1;

  if (portals.s2 && !portals.s1) {
    const offset = safePage * PAGE_SIZE;
    const raw = await fetchJsonWithAbort(buildSecopIIListUrl(filtros, fetchLimit, offset), signal);
    const hasNext = raw.length > PAGE_SIZE;
    const items = raw.slice(0, PAGE_SIZE).map(normalizarSecopII);
    const result = {
      items,
      page: safePage,
      pageSize: PAGE_SIZE,
      hasNext,
      partialError: null,
      cursorResetWarning: false,
      fetchedAt: Date.now()
    };
    setCacheEntry(cacheKey, result);
    return { ...result, fromCache: false };
  }

  if (portals.s1 && !portals.s2) {
    const offset = safePage * PAGE_SIZE;
    const raw = await fetchJsonWithAbort(buildSecopIListUrl(filtros, fetchLimit, offset), signal);
    const hasNext = raw.length > PAGE_SIZE;
    const items = raw.slice(0, PAGE_SIZE).map(normalizarSecopI);
    const result = {
      items,
      page: safePage,
      pageSize: PAGE_SIZE,
      hasNext,
      partialError: null,
      cursorResetWarning: false,
      fetchedAt: Date.now()
    };
    setCacheEntry(cacheKey, result);
    return { ...result, fromCache: false };
  }

  // Ambas fuentes combinadas con cursor exacto persistido en IndexedDB
  const curMap = (await getPersistedCursorMap(querySig)) || { 0: { s2Offset: 0, s1Offset: 0 } };
  let effectivePage = safePage;
  let cursor = curMap[safePage];
  let cursorResetWarning = false;

  // Fix FASE 1.2: si no existe cursor previo para page > 0, reiniciar a pág. 1 con aviso claro
  if (!cursor && safePage > 0) {
    effectivePage = 0;
    cursor = { s2Offset: 0, s1Offset: 0 };
    cursorResetWarning = true;
  } else if (!cursor) {
    cursor = { s2Offset: 0, s1Offset: 0 };
  }

  const [resS2, resS1] = await Promise.allSettled([
    fetchJsonWithAbort(buildSecopIIListUrl(filtros, fetchLimit, cursor.s2Offset), signal)
      .then(rows => rows.map(normalizarSecopII)),
    fetchJsonWithAbort(buildSecopIListUrl(filtros, fetchLimit, cursor.s1Offset), signal)
      .then(rows => rows.map(normalizarSecopI))
  ]);

  if (signal && signal.aborted) {
    const abortErr = new Error('Consulta cancelada.');
    abortErr.isUserAbort = true;
    throw abortErr;
  }

  const s2Rows = resS2.status === 'fulfilled' ? resS2.value : [];
  const s1Rows = resS1.status === 'fulfilled' ? resS1.value : [];
  const errors = [];
  if (resS2.status === 'rejected') {
    if (resS2.reason && resS2.reason.isUserAbort) throw resS2.reason;
    errors.push(`SECOP II: ${resS2.reason ? resS2.reason.message : 'Error de red'}`);
  }
  if (resS1.status === 'rejected') {
    if (resS1.reason && resS1.reason.isUserAbort) throw resS1.reason;
    errors.push(`SECOP I: ${resS1.reason ? resS1.reason.message : 'Error de red'}`);
  }

  if (s2Rows.length === 0 && s1Rows.length === 0 && errors.length > 0) {
    const firstErr = resS2.status === 'rejected' ? resS2.reason : resS1.reason;
    throw firstErr || new Error(errors.join(' | '));
  }

  const merged = mergeTwoSortedPages(s2Rows, s1Rows, PAGE_SIZE);
  const partialError = errors.length > 0 ? errors.join(' · ') : null;
  let nextCursor = null;

  // Fix FASE 1.2: NO guardar nextCursor cuando partialError no sea null
  if (partialError === null) {
    nextCursor = {
      s2Offset: cursor.s2Offset + merged.usedS2,
      s1Offset: cursor.s1Offset + merged.usedS1
    };
    curMap[effectivePage] = cursor;
    curMap[effectivePage + 1] = nextCursor;
    savePersistedCursorMap(querySig, curMap);
  }

  const effectiveCacheKey = `page:${querySig}:p${effectivePage}`;
  const result = {
    items: merged.items,
    page: effectivePage,
    pageSize: PAGE_SIZE,
    hasNext: merged.hasNext,
    nextCursor,
    partialError,
    cursorResetWarning,
    fetchedAt: Date.now()
  };

  if (partialError === null) {
    setCacheEntry(effectiveCacheKey, result);
  }
  return { ...result, fromCache: false };
}

export async function fetchContractsPage({
  scope = 'todos',
  filtros,
  portals = { s2: true, s1: true },
  page = 0,
  forceRefresh = false,
  onRevalidated = null
}) {
  abortScope(scope);
  const controller = new AbortController();
  controllersByScope.set(scope, controller);

  const safePage = Math.max(0, Number(page) || 0);
  const querySig = makeQuerySignature(filtros, portals);
  const cacheKey = `page:${querySig}:p${safePage}`;

  try {
    if (!forceRefresh) {
      const cached = await getCacheEntry(cacheKey, isValidPageCache);
      if (cached && cached.data) {
        if (cached.data.nextCursor && !cached.data.partialError) {
          const curMap = (await getPersistedCursorMap(querySig)) || { 0: { s2Offset: 0, s1Offset: 0 } };
          curMap[safePage + 1] = cached.data.nextCursor;
          savePersistedCursorMap(querySig, curMap);
        }

        // Stale-While-Revalidate: entregar caché vencido al instante y revalidar en segundo plano
        if (cached.isStale) {
          const bgController = new AbortController();
          revalidateControllersByScope.set(scope, bgController);
          fetchContractsPageNetwork({
            filtros,
            portals,
            safePage,
            querySig,
            cacheKey,
            signal: bgController.signal
          })
            .then(fresh => {
              if (!bgController.signal.aborted && typeof onRevalidated === 'function') {
                onRevalidated({ ...fresh, querySig });
              }
            })
            .catch(() => { /* fallo silencioso en revalidación SWR */ })
            .finally(() => {
              if (revalidateControllersByScope.get(scope) === bgController) {
                revalidateControllersByScope.delete(scope);
              }
            });
        }

        return { ...cached.data, fromCache: true, isStale: cached.isStale, querySig };
      }
    }

    const netRes = await fetchContractsPageNetwork({
      filtros,
      portals,
      safePage,
      querySig,
      cacheKey,
      signal: controller.signal
    });
    return { ...netRes, querySig };
  } finally {
    if (controllersByScope.get(scope) === controller) {
      controllersByScope.delete(scope);
    }
  }
}

/* ==========================================================================
   CARGA COMPLETA BAJO DEMANDA PARA DETALLE (SIN $select RESTRICTIVO) + PREFETCH
   ========================================================================== */
function isValidDetailCache(data) {
  return Boolean(data && typeof data === 'object' && data.raw && typeof data.raw === 'object');
}

function isRawValuePresent(val) {
  if (val == null) return false;
  if (typeof val === 'object') return Boolean(val.url && String(val.url).trim()) || Object.keys(val).length > 0;
  const s = String(val).trim();
  return Boolean(s) && !/^(no\s+definid[oa]|no\s+aplica|n\/a|null|undefined)$/i.test(s);
}

async function enrichSecopIIContract(raw, signal) {
  const procId = sanitizeSoqlValue(raw.id_del_proceso || '', 180, { allowWildcards: true });
  if (!procId) return raw;

  const estadoTexto = `${raw.adjudicado || ''} ${raw.fase || ''} ${raw.estado_resumen || ''} ${raw.estado_del_procedimiento || ''}`;
  const mayHaveContract = /^s[ií]$/i.test(String(raw.adjudicado || '').trim())
    || isRawValuePresent(raw.id_adjudicacion)
    || /adjudic|celebr|contrat|ejecuc|liquid/i.test(estadoTexto);

  if (!mayHaveContract) return raw;

  try {
    const p = new URLSearchParams({
      $where: `proceso_de_compra='${procId}'`,
      $limit: '1'
    });
    appendAppToken(p);
    const rows = await fetchJsonWithAbort(`${API_SECOP_II_CONTRATOS}?${p.toString()}`, signal, 6000);
    const contractRow = rows && rows[0];
    if (!contractRow || typeof contractRow !== 'object') return raw;

    const merged = { ...raw };
    Object.entries(contractRow).forEach(([k, v]) => {
      if (!isRawValuePresent(merged[k]) && isRawValuePresent(v)) {
        merged[k] = v;
      }
    });
    return merged;
  } catch {
    // Enriquecimiento opcional: si jbjy-vk9h no responde o no tiene contrato aún, devolver el proceso base
    return raw;
  }
}

async function fetchDetailFromNetwork(safePortal, cleanId, originalId, signal) {
  let raw = null;
  if (safePortal === 'S2') {
    const p1 = new URLSearchParams({
      $where: `id_del_proceso='${cleanId}'`,
      $order: 'fecha_de_ultima_publicaci DESC, fecha_de_publicacion_del DESC',
      $limit: '1'
    });
    appendAppToken(p1);
    const rows = await fetchJsonWithAbort(`${API_SECOP_II}?${p1.toString()}`, signal, 14000);
    raw = rows[0] || null;

    if (!raw) {
      const p2 = new URLSearchParams({
        $where: `referencia_del_proceso='${cleanId}'`,
        $order: 'fecha_de_ultima_publicaci DESC, fecha_de_publicacion_del DESC',
        $limit: '1'
      });
      appendAppToken(p2);
      const rows2 = await fetchJsonWithAbort(`${API_SECOP_II}?${p2.toString()}`, signal, 14000);
      raw = rows2[0] || null;
    }

    if (raw) {
      raw = await enrichSecopIIContract(raw, signal);
    }
  } else {
    const p1 = new URLSearchParams({
      $where: `uid='${cleanId}' OR numero_de_constancia='${cleanId}'`,
      $order: 'ultima_actualizacion DESC, fecha_de_cargue_en_el_secop DESC',
      $limit: '1'
    });
    appendAppToken(p1);
    const rows = await fetchJsonWithAbort(`${API_SECOP_I}?${p1.toString()}`, signal, 14000);
    raw = rows[0] || null;

    if (!raw) {
      const p2 = new URLSearchParams({
        $where: `numero_de_proceso='${cleanId}'`,
        $order: 'ultima_actualizacion DESC, fecha_de_cargue_en_el_secop DESC',
        $limit: '1'
      });
      appendAppToken(p2);
      const rows2 = await fetchJsonWithAbort(`${API_SECOP_I}?${p2.toString()}`, signal, 14000);
      raw = rows2[0] || null;
    }
  }

  if (!raw) {
    const notFound = new Error(
      `No se encontró el proceso "${originalId}" en Datos Abiertos (${safePortal === 'S1' ? 'SECOP 1' : 'SECOP 2'}).`
    );
    notFound.status = 404;
    throw notFound;
  }

  const normalized = safePortal === 'S1' ? normalizarSecopI(raw) : normalizarSecopII(raw);
  return {
    portal: safePortal,
    raw,
    normalized,
    fetchedAt: Date.now()
  };
}

export async function fetchContractDetail(portal, id, { forceRefresh = false, onRevalidated = null } = {}) {
  const safePortal = portal === 'S1' ? 'S1' : 'S2';
  const cleanId = sanitizeSoqlValue(id, 180, { allowWildcards: true });
  if (!cleanId) {
    throw new Error('Identificador de proceso inválido.');
  }

  const cacheKey = `detail:${safePortal}:${cleanId}`;
  if (!forceRefresh) {
    const cached = await getCacheEntry(cacheKey, isValidDetailCache);
    if (cached && cached.data) {
      if (cached.isStale) {
        fetchDetailFromNetwork(safePortal, cleanId, id, null)
          .then(fresh => {
            setCacheEntry(cacheKey, fresh);
            if (typeof onRevalidated === 'function') onRevalidated({ ...fresh, fromCache: false });
          })
          .catch(() => { /* noop */ });
      }
      return { ...cached.data, fromCache: true, isStale: cached.isStale };
    }
  }

  abortScope('detail');
  const controller = new AbortController();
  controllersByScope.set('detail', controller);

  try {
    const result = await fetchDetailFromNetwork(safePortal, cleanId, id, controller.signal);
    setCacheEntry(cacheKey, result);
    return { ...result, fromCache: false };
  } finally {
    if (controllersByScope.get('detail') === controller) {
      controllersByScope.delete('detail');
    }
  }
}

/**
 * Prefetch ligero del detalle al pasar el cursor / enfocar una fila (sin abortar el modal).
 * Protegido con concurrencia máxima de 2 solicitudes y enfriamiento temporal ante HTTP 429.
 */
export function prefetchContractDetail(portal, id) {
  if (Date.now() < prefetchCooldownUntil) return;
  if (activePrefetches >= MAX_CONCURRENT_PREFETCHES) return;

  const safePortal = portal === 'S1' ? 'S1' : 'S2';
  const cleanId = sanitizeSoqlValue(id, 180, { allowWildcards: true });
  if (!cleanId) return;

  const cacheKey = `detail:${safePortal}:${cleanId}`;
  if (memoryCache.has(cacheKey) || prefetchInFlight.has(cacheKey)) return;

  prefetchInFlight.add(cacheKey);
  activePrefetches++;
  secopIdbCache.get(cacheKey, isValidDetailCache)
    .then(hit => {
      if (hit && !hit.isStale) return null;
      if (Date.now() < prefetchCooldownUntil) return null;
      return fetchDetailFromNetwork(safePortal, cleanId, id, null)
        .then(result => setCacheEntry(cacheKey, result));
    })
    .catch(() => { /* prefetch silencioso */ })
    .finally(() => {
      prefetchInFlight.delete(cacheKey);
      activePrefetches = Math.max(0, activePrefetches - 1);
    });
}

/* ==========================================================================
   VERIFICACIÓN DE CAMBIOS PARA PROCESOS EN SEGUIMIENTO (LOTES DE 40 + ERRORES REALES)
   ========================================================================== */
function chunkArray(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

export async function fetchTrackedUpdates(entries) {
  const s2Ids = Array.from(new Set(
    entries
      .filter(([, v]) => (v._portal || 'S2') === 'S2' && v.id_del_proceso)
      .map(([, v]) => String(v.id_del_proceso).trim())
      .filter(Boolean)
  ));
  const s1Ids = Array.from(new Set(
    entries
      .filter(([, v]) => v._portal === 'S1' && v.id_del_proceso)
      .map(([, v]) => String(v.id_del_proceso).trim())
      .filter(Boolean)
  ));

  const tasks = [];

  for (const batch of chunkArray(s2Ids, TRACKED_BATCH_SIZE)) {
    const inClause = batch.map(id => `'${sanitizeSoqlValue(id, 180, { allowWildcards: true })}'`).join(',');
    const params = new URLSearchParams({
      $select: SELECT_SECOP_II_TRACKED,
      $where: `id_del_proceso in(${inClause})`,
      $order: 'fecha_de_ultima_publicaci DESC',
      $limit: String(batch.length * 2)
    });
    appendAppToken(params);
    tasks.push({
      portal: 'SECOP II',
      promise: fetchJsonWithAbort(`${API_SECOP_II}?${params.toString()}`, null, 14000)
        .then(rows => rows.map(normalizarSecopII))
    });
  }

  for (const batch of chunkArray(s1Ids, TRACKED_BATCH_SIZE)) {
    const inClause = batch.map(id => `'${sanitizeSoqlValue(id, 180, { allowWildcards: true })}'`).join(',');
    const params = new URLSearchParams({
      $select: SELECT_SECOP_I_TRACKED,
      $where: `uid in(${inClause})`,
      $order: 'ultima_actualizacion DESC',
      $limit: String(batch.length * 2)
    });
    appendAppToken(params);
    tasks.push({
      portal: 'SECOP I',
      promise: fetchJsonWithAbort(`${API_SECOP_I}?${params.toString()}`, null, 14000)
        .then(rows => rows.map(normalizarSecopI))
    });
  }

  if (tasks.length === 0) {
    return { items: [], errors: [] };
  }

  const settled = await Promise.allSettled(tasks.map(t => t.promise));
  const dedupMap = new Map();
  const errors = [];
  let firstErrorObj = null;

  settled.forEach((res, idx) => {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      res.value.forEach(item => {
        const key = obtenerClaveUnica(item);
        // Al venir ordenado DESC por última actualización, conservar el primero
        if (!dedupMap.has(key)) dedupMap.set(key, item);
      });
    } else if (res.status === 'rejected') {
      if (!firstErrorObj) firstErrorObj = res.reason;
      const msg = res.reason && res.reason.message ? res.reason.message : 'Error de red';
      errors.push(`${tasks[idx].portal}: ${msg}`);
    }
  });

  // Si todos los lotes fallaron, propagar el error real (ej. HTTP 429 o timeout)
  if (dedupMap.size === 0 && errors.length === tasks.length) {
    throw firstErrorObj || new Error(errors.join(' · '));
  }

  return {
    items: Array.from(dedupMap.values()),
    errors
  };
}

/* ==========================================================================
   VISTA PREVIA EN VIVO PARA PORTADA (5 CONTRATOS RECIENTES SECOP 1 + SECOP 2)
   ========================================================================== */
function isValidPreviewCache(data) {
  return Boolean(data && typeof data === 'object' && Array.isArray(data.items) && data.items.length > 0);
}

export async function fetchLandingLivePreview({ limit = 5, forceRefresh = false, onRevalidated = null } = {}) {
  const safeLimit = Math.max(3, Math.min(8, Number(limit) || 5));
  const cacheKey = `landing-preview:v1:${safeLimit}`;

  const fetchNetwork = async () => {
    const cutoff = buildDateCutoffISO(15);
    const s2Params = new URLSearchParams({
      $select: 'id_del_proceso,referencia_del_proceso,entidad,departamento_entidad,ciudad_entidad,nombre_del_procedimiento,descripci_n_del_procedimiento,fase,estado_resumen,estado_de_apertura_del_proceso,precio_base,fecha_de_publicacion_del',
      $where: `fecha_de_publicacion_del >= '${cutoff}'`,
      $order: 'fecha_de_publicacion_del DESC',
      $limit: String(safeLimit)
    });
    const s1Params = new URLSearchParams({
      $select: 'uid,numero_de_constancia,numero_de_proceso,nombre_entidad,departamento_entidad,municipio_entidad,objeto_a_contratar,detalle_del_objeto_a_contratar,estado_del_proceso,cuantia_proceso,cuantia_contrato,fecha_de_cargue_en_el_secop',
      $where: `fecha_de_cargue_en_el_secop >= '${cutoff}'`,
      $order: 'fecha_de_cargue_en_el_secop DESC',
      $limit: String(safeLimit)
    });
    appendAppToken(s2Params);
    appendAppToken(s1Params);

    const [resS2, resS1] = await Promise.allSettled([
      fetchJsonWithAbort(`${API_SECOP_II}?${s2Params.toString()}`, null, 9000).then(rows => rows.map(normalizarSecopII)),
      fetchJsonWithAbort(`${API_SECOP_I}?${s1Params.toString()}`, null, 9000).then(rows => rows.map(normalizarSecopI))
    ]);

    const s2Rows = resS2.status === 'fulfilled' ? resS2.value : [];
    const s1Rows = resS1.status === 'fulfilled' ? resS1.value : [];
    const merged = mergeTwoSortedPages(s2Rows, s1Rows, safeLimit);

    if (merged.items.length === 0) {
      throw new Error('No se pudieron cargar procesos recientes de SECOP.');
    }

    const payload = { items: merged.items, fetchedAt: Date.now() };
    setCacheEntry(cacheKey, payload);
    return payload;
  };

  if (!forceRefresh) {
    const cached = await getCacheEntry(cacheKey, isValidPreviewCache);
    if (cached && cached.data) {
      if (cached.isStale) {
        fetchNetwork()
          .then(fresh => {
            if (typeof onRevalidated === 'function') onRevalidated(fresh);
          })
          .catch(() => { /* revalidación silenciosa */ });
      }
      return { ...cached.data, fromCache: true };
    }
  }

  return { ...(await fetchNetwork()), fromCache: false };
}

