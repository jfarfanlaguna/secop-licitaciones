/* ==========================================================================
   js/secop-api.js — Motor optimizado SECOP II + SECOP I (Datos Abiertos)
   - Límite fijo de 50 registros por página
   - $select mínimo en listados + carga completa bajo demanda en detalle
   - Paginación exacta con cursores por fuente (cero pérdidas / cero duplicados)
   - AbortController por ámbito, timeout, manejo HTTP 429 y caché TTL (7 min)
   ========================================================================== */

import {
  sanitizeSoqlValue,
  validateExternalUrl,
  safeSessionCache,
  parseSecopDate
} from './security.js?v=6';

export const API_SECOP_II = 'https://www.datos.gov.co/resource/p6dx-8zbt.json';
export const API_SECOP_I  = 'https://www.datos.gov.co/resource/f789-7hwg.json';
export const PAGE_SIZE = 50;
export const CACHE_TTL_MS = 7 * 60 * 1000; // 7 minutos

const FETCH_TIMEOUT_MS = 12000;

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

const controllersByScope = new Map();
const memoryCache = new Map();
const dualCursorMap = new Map();

function isMemoryValid(entry) {
  return Boolean(entry && typeof entry.expiresAt === 'number' && entry.expiresAt > Date.now());
}

function getCache(key, validator) {
  const mem = memoryCache.get(key);
  if (isMemoryValid(mem)) return mem.data;
  if (mem) memoryCache.delete(key);

  const stored = safeSessionCache.get(key, validator);
  if (stored != null) {
    memoryCache.set(key, { data: stored, expiresAt: Date.now() + CACHE_TTL_MS });
    return stored;
  }
  return null;
}

function setCache(key, data) {
  memoryCache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
  safeSessionCache.set(key, data, CACHE_TTL_MS);
}

export function clearApiCache() {
  memoryCache.clear();
  dualCursorMap.clear();
  safeSessionCache.clearAll();
}

export function abortScope(scope) {
  const prev = controllersByScope.get(scope);
  if (prev) {
    prev.abort('superseded');
    controllersByScope.delete(scope);
  }
}

/* ==========================================================================
   NORMALIZACIÓN, ENLACES SEGUROS Y CLASIFICACIÓN
   ========================================================================== */
export function obtenerClaveUnica(item) {
  const portal = item._portal || 'S2';
  const base =
    item.id_del_proceso ||
    item.referencia_del_proceso ||
    item.nombre_del_procedimiento ||
    'sin-id';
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

  // Evitar el enlace genérico de login que a veces retorna SECOP II cuando existe noticeUID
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

export function calcularEtiquetaFrescura(fechaISO) {
  const pub = parseSecopDate(fechaISO);
  if (!pub) return '';
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const pubDay = new Date(pub);
  pubDay.setHours(0, 0, 0, 0);
  const diffDias = Math.round((hoy - pubDay) / 86400000);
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
    adjudicado: r.adjudicado || 'No',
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
    adjudicado: prov ? 'Si' : 'No',
    contratista: prov,
    valor_adjudicado: parseFloat(r.cuantia_contrato) || 0,
    url_oficial: safeUrl
  };
}

/* ==========================================================================
   CONSTRUCTORES DE CONSULTA SoQL
   ========================================================================== */
function buildDateCutoffISO(diasVentana) {
  const days = Math.max(1, Math.min(730, parseInt(diasVentana, 10) || 30));
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().split('T')[0] + 'T00:00:00.000';
}

export function buildSecopIIListUrl(filtros, limit, offset) {
  const params = new URLSearchParams();
  params.append('$select', SELECT_SECOP_II_LIST);
  params.append('$order', 'fecha_de_publicacion_del DESC, id_del_proceso DESC');
  params.append('$limit', String(limit));
  params.append('$offset', String(offset));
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
    cond.push(`upper(modalidad_de_contratacion) like upper('%${esc(filtros.modalidad)}%')`);
  }

  if (filtros.depto) {
    if (filtros.depto === 'Bogotá D.C.') {
      cond.push("(upper(departamento_entidad) like '%BOGOT%' or upper(ciudad_entidad) like '%BOGOT%')");
    } else {
      cond.push(`upper(departamento_entidad) like upper('%${esc(filtros.depto)}%')`);
    }
  }
  if (filtros.ciudad) cond.push(`upper(ciudad_entidad) like upper('%${esc(filtros.ciudad)}%')`);
  if (filtros.entidad) cond.push(`upper(entidad) like upper('%${esc(filtros.entidad)}%')`);
  if (filtros.tipoContrato) cond.push(`upper(tipo_de_contrato) like upper('%${esc(filtros.tipoContrato)}%')`);

  if (Array.isArray(filtros.unspscCodes) && filtros.unspscCodes.length === 1) {
    cond.push(`upper(codigo_principal_de_categoria) like upper('%${esc(filtros.unspscCodes[0])}%')`);
  } else if (Array.isArray(filtros.unspscCodes) && filtros.unspscCodes.length > 1) {
    cond.push(
      `(${filtros.unspscCodes.map(c => `upper(codigo_principal_de_categoria) like upper('%${esc(c)}%')`).join(' OR ')})`
    );
  }

  const minP = Number(filtros.minPrice);
  const maxP = Number(filtros.maxPrice);
  if (filtros.minPrice !== '' && Number.isFinite(minP) && minP >= 0) cond.push(`precio_base >= ${minP}`);
  if (filtros.maxPrice !== '' && Number.isFinite(maxP) && maxP > 0) cond.push(`precio_base <= ${maxP}`);

  params.append('$where', cond.join(' AND '));
  return `${API_SECOP_II}?${params.toString()}`;
}

export function buildSecopIListUrl(filtros, limit, offset) {
  const params = new URLSearchParams();
  params.append('$select', SELECT_SECOP_I_LIST);
  params.append('$order', 'fecha_de_cargue_en_el_secop DESC, uid DESC');
  params.append('$limit', String(limit));
  params.append('$offset', String(offset));
  if (filtros.q) params.append('$q', filtros.q.slice(0, 140));

  const cond = [`fecha_de_cargue_en_el_secop >= '${buildDateCutoffISO(filtros.diasVentana)}'`];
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
    const modS1 = filtros.modalidad === 'Mínima cuantía' ? 'MÍNIMA CUANTÍA' : filtros.modalidad;
    cond.push(`upper(modalidad_de_contratacion) like upper('%${esc(modS1)}%')`);
  }

  if (filtros.depto) {
    if (filtros.depto === 'Bogotá D.C.') {
      cond.push("(upper(departamento_entidad) like '%BOGOT%' or upper(municipio_entidad) like '%BOGOT%')");
    } else {
      cond.push(`upper(departamento_entidad) like upper('%${esc(filtros.depto)}%')`);
    }
  }
  if (filtros.ciudad) cond.push(`upper(municipio_entidad) like upper('%${esc(filtros.ciudad)}%')`);
  if (filtros.entidad) cond.push(`upper(nombre_entidad) like upper('%${esc(filtros.entidad)}%')`);
  if (filtros.tipoContrato) cond.push(`upper(tipo_de_contrato) like upper('%${esc(filtros.tipoContrato)}%')`);

  if (Array.isArray(filtros.unspscCodes) && filtros.unspscCodes.length > 0) {
    const clauses = filtros.unspscCodes
      .map(c => {
        const clean = esc(String(c).replace(/\D/g, ''));
        if (!clean) return null;
        return `(id_familia like '${clean.slice(0, 4)}%' OR id_clase like '${clean}%')`;
      })
      .filter(Boolean);
    if (clauses.length === 1) cond.push(clauses[0]);
    else if (clauses.length > 1) cond.push(`(${clauses.join(' OR ')})`);
  }

  const minP = Number(filtros.minPrice);
  const maxP = Number(filtros.maxPrice);
  if (filtros.minPrice !== '' && Number.isFinite(minP) && minP >= 0) cond.push(`cuantia_proceso >= ${minP}`);
  if (filtros.maxPrice !== '' && Number.isFinite(maxP) && maxP > 0) cond.push(`cuantia_proceso <= ${maxP}`);

  params.append('$where', cond.join(' AND '));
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
    if (err.name === 'AbortError') {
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
   PAGINACIÓN EXACTA DE 50 CONTRATOS (SIN PÉRDIDA NI DUPLICADOS)
   ========================================================================== */
function makeQuerySignature(filtros, portals) {
  return JSON.stringify({
    s2: Boolean(portals.s2),
    s1: Boolean(portals.s1),
    q: (filtros.q || '').trim().toLowerCase(),
    depto: filtros.depto || '',
    ciudad: (filtros.ciudad || '').trim().toLowerCase(),
    entidad: (filtros.entidad || '').trim().toLowerCase(),
    modalidad: filtros.modalidad || 'SOLO_OFERTABLES',
    tipoContrato: filtros.tipoContrato || '',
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

export async function fetchContractsPage({
  scope = 'todos',
  filtros,
  portals = { s2: true, s1: true },
  page = 0,
  forceRefresh = false
}) {
  abortScope(scope);
  const controller = new AbortController();
  controllersByScope.set(scope, controller);

  const safePage = Math.max(0, Number(page) || 0);
  const querySig = makeQuerySignature(filtros, portals);
  const cacheKey = `page:${querySig}:p${safePage}`;

  if (!forceRefresh) {
    const cached = getCache(cacheKey, isValidPageCache);
    if (cached) {
      if (cached.nextCursor) {
        const curMap = dualCursorMap.get(querySig) || { 0: { s2Offset: 0, s1Offset: 0 } };
        curMap[safePage + 1] = cached.nextCursor;
        dualCursorMap.set(querySig, curMap);
      }
      return { ...cached, fromCache: true };
    }
  }

  const fetchLimit = PAGE_SIZE + 1; // +1 para saber con certeza si hay página siguiente

  try {
    if (portals.s2 && !portals.s1) {
      const offset = safePage * PAGE_SIZE;
      const raw = await fetchJsonWithAbort(
        buildSecopIIListUrl(filtros, fetchLimit, offset),
        controller.signal
      );
      const hasNext = raw.length > PAGE_SIZE;
      const items = raw.slice(0, PAGE_SIZE).map(normalizarSecopII);
      const result = {
        items,
        page: safePage,
        pageSize: PAGE_SIZE,
        hasNext,
        partialError: null,
        fetchedAt: Date.now()
      };
      setCache(cacheKey, result);
      return { ...result, fromCache: false };
    }

    if (portals.s1 && !portals.s2) {
      const offset = safePage * PAGE_SIZE;
      const raw = await fetchJsonWithAbort(
        buildSecopIListUrl(filtros, fetchLimit, offset),
        controller.signal
      );
      const hasNext = raw.length > PAGE_SIZE;
      const items = raw.slice(0, PAGE_SIZE).map(normalizarSecopI);
      const result = {
        items,
        page: safePage,
        pageSize: PAGE_SIZE,
        hasNext,
        partialError: null,
        fetchedAt: Date.now()
      };
      setCache(cacheKey, result);
      return { ...result, fromCache: false };
    }

    // Ambas fuentes combinadas con cursor exacto por página
    const curMap = dualCursorMap.get(querySig) || { 0: { s2Offset: 0, s1Offset: 0 } };
    const cursor = curMap[safePage] || {
      s2Offset: safePage * Math.floor(PAGE_SIZE / 2),
      s1Offset: safePage * Math.floor(PAGE_SIZE / 2)
    };

    const [resS2, resS1] = await Promise.allSettled([
      fetchJsonWithAbort(buildSecopIIListUrl(filtros, fetchLimit, cursor.s2Offset), controller.signal)
        .then(rows => rows.map(normalizarSecopII)),
      fetchJsonWithAbort(buildSecopIListUrl(filtros, fetchLimit, cursor.s1Offset), controller.signal)
        .then(rows => rows.map(normalizarSecopI))
    ]);

    if (controller.signal.aborted) {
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
      const firstErr =
        resS2.status === 'rejected' ? resS2.reason : resS1.reason;
      throw firstErr || new Error(errors.join(' | '));
    }

    const merged = mergeTwoSortedPages(s2Rows, s1Rows, PAGE_SIZE);
    const nextCursor = {
      s2Offset: cursor.s2Offset + merged.usedS2,
      s1Offset: cursor.s1Offset + merged.usedS1
    };
    curMap[safePage] = cursor;
    curMap[safePage + 1] = nextCursor;
    dualCursorMap.set(querySig, curMap);

    const result = {
      items: merged.items,
      page: safePage,
      pageSize: PAGE_SIZE,
      hasNext: merged.hasNext,
      nextCursor,
      partialError: errors.length > 0 ? errors.join(' · ') : null,
      fetchedAt: Date.now()
    };
    if (errors.length === 0) {
      setCache(cacheKey, result);
    }
    return { ...result, fromCache: false };
  } finally {
    if (controllersByScope.get(scope) === controller) {
      controllersByScope.delete(scope);
    }
  }
}

/* ==========================================================================
   CARGA COMPLETA BAJO DEMANDA PARA DETALLE (SIN $select RESTRICTIVO)
   ========================================================================== */
function isValidDetailCache(data) {
  return Boolean(data && typeof data === 'object' && data.raw && typeof data.raw === 'object');
}

export async function fetchContractDetail(portal, id, { forceRefresh = false } = {}) {
  const safePortal = portal === 'S1' ? 'S1' : 'S2';
  const cleanId = sanitizeSoqlValue(id, 180);
  if (!cleanId) {
    throw new Error('Identificador de proceso inválido.');
  }

  const cacheKey = `detail:${safePortal}:${cleanId}`;
  if (!forceRefresh) {
    const cached = getCache(cacheKey, isValidDetailCache);
    if (cached) return { ...cached, fromCache: true };
  }

  abortScope('detail');
  const controller = new AbortController();
  controllersByScope.set('detail', controller);

  try {
    let raw = null;
    if (safePortal === 'S2') {
      const p1 = new URLSearchParams({
        $where: `id_del_proceso='${cleanId}'`,
        $limit: '1'
      });
      const rows = await fetchJsonWithAbort(`${API_SECOP_II}?${p1.toString()}`, controller.signal, 14000);
      raw = rows[0] || null;

      if (!raw) {
        const p2 = new URLSearchParams({
          $where: `referencia_del_proceso='${cleanId}'`,
          $limit: '1'
        });
        const rows2 = await fetchJsonWithAbort(`${API_SECOP_II}?${p2.toString()}`, controller.signal, 14000);
        raw = rows2[0] || null;
      }
    } else {
      const p1 = new URLSearchParams({
        $where: `uid='${cleanId}' OR numero_de_constancia='${cleanId}'`,
        $limit: '1'
      });
      const rows = await fetchJsonWithAbort(`${API_SECOP_I}?${p1.toString()}`, controller.signal, 14000);
      raw = rows[0] || null;

      if (!raw) {
        const p2 = new URLSearchParams({
          $where: `numero_de_proceso='${cleanId}'`,
          $limit: '1'
        });
        const rows2 = await fetchJsonWithAbort(`${API_SECOP_I}?${p2.toString()}`, controller.signal, 14000);
        raw = rows2[0] || null;
      }
    }

    if (!raw) {
      const notFound = new Error(
        `No se encontró el proceso "${id}" en Datos Abiertos (${safePortal === 'S1' ? 'SECOP I' : 'SECOP II'}).`
      );
      notFound.status = 404;
      throw notFound;
    }

    const normalized = safePortal === 'S1' ? normalizarSecopI(raw) : normalizarSecopII(raw);
    const result = {
      portal: safePortal,
      raw,
      normalized,
      fetchedAt: Date.now()
    };
    setCache(cacheKey, result);
    return { ...result, fromCache: false };
  } finally {
    if (controllersByScope.get('detail') === controller) {
      controllersByScope.delete(scopeKeyOrDefault('detail'));
    }
  }
}

function scopeKeyOrDefault(k) {
  return k;
}

/* ==========================================================================
   VERIFICACIÓN DE CAMBIOS PARA PROCESOS EN SEGUIMIENTO
   ========================================================================== */
export async function fetchTrackedUpdates(entries) {
  const s2Ids = entries
    .filter(([, v]) => (v._portal || 'S2') === 'S2' && v.id_del_proceso)
    .map(([, v]) => v.id_del_proceso);
  const s1Ids = entries
    .filter(([, v]) => v._portal === 'S1' && v.id_del_proceso)
    .map(([, v]) => v.id_del_proceso);

  const tasks = [];
  if (s2Ids.length > 0) {
    const inClause = s2Ids.slice(0, 40).map(id => `'${sanitizeSoqlValue(id)}'`).join(',');
    const params = new URLSearchParams({
      $select: SELECT_SECOP_II_LIST,
      $where: `id_del_proceso in(${inClause})`,
      $limit: '50'
    });
    tasks.push(
      fetchJsonWithAbort(`${API_SECOP_II}?${params.toString()}`, null, 12000)
        .then(rows => rows.map(normalizarSecopII))
    );
  }
  if (s1Ids.length > 0) {
    const inClause = s1Ids.slice(0, 40).map(id => `'${sanitizeSoqlValue(id)}'`).join(',');
    const params = new URLSearchParams({
      $select: SELECT_SECOP_I_LIST,
      $where: `uid in(${inClause})`,
      $limit: '50'
    });
    tasks.push(
      fetchJsonWithAbort(`${API_SECOP_I}?${params.toString()}`, null, 12000)
        .then(rows => rows.map(normalizarSecopI))
    );
  }

  const results = await Promise.allSettled(tasks);
  const freshItems = [];
  results.forEach(res => {
    if (res.status === 'fulfilled' && Array.isArray(res.value)) {
      freshItems.push(...res.value);
    }
  });
  return freshItems;
}
