/* ==========================================================================
   js/detail-modal.js — Vista de detalle completo bajo demanda (SECOP I y II)
   - Modal amplio accesible (<dialog>) + apertura en nueva pestaña (#/contrato/{fuente}/{id})
   - Control de carreras por token de solicitud, restauración de document.title
   - Sincronización en vivo del badge de seguimiento + precalculo y debounce en Sección 8
   - Construcción 100% DOM segura (sin innerHTML no sanitizado) con sprite SVG
   ========================================================================== */

import {
  el,
  svgUse,
  validateExternalUrl,
  formatDateBogota,
  formatCop
} from './security.js?v=7';
import {
  fetchContractDetail,
  extraerEnlace,
  clasificarEstado,
  obtenerClaveUnica,
  obtenerIdDetalle,
  abortScope
} from './secop-api.js?v=7';

const EMPTY_VALUE = 'No registrado en SECOP';

const FIELD_LABELS = {
  id_del_proceso: 'ID del proceso',
  referencia_del_proceso: 'Referencia del proceso',
  id_del_portafolio: 'ID del portafolio',
  id_contrato: 'ID de contrato',
  ppi: 'PPI / Código de entidad',
  codigo_entidad: 'Código de entidad',
  entidad: 'Entidad contratante',
  nombre_entidad: 'Entidad contratante',
  nit_entidad: 'NIT de la entidad',
  nit_de_la_entidad: 'NIT de la entidad',
  c_digo_de_la_entidad: 'Código de entidad',
  departamento_entidad: 'Departamento',
  ciudad_entidad: 'Municipio / Ciudad',
  municipio_entidad: 'Municipio',
  ordenentidad: 'Orden de la entidad',
  orden_entidad: 'Orden de la entidad',
  nivel_entidad: 'Nivel de la entidad',
  entidad_centralizada: 'Centralización',
  nombre_de_la_unidad_de: 'Unidad de contratación',
  ciudad_de_la_unidad_de: 'Ciudad de la unidad',
  nombre_sub_unidad_ejecutora: 'Subunidad ejecutora',
  id_sub_unidad_ejecutora: 'ID subunidad ejecutora',
  nombre_del_procedimiento: 'Nombre del procedimiento',
  descripci_n_del_procedimiento: 'Descripción / Objeto',
  objeto_a_contratar: 'Objeto a contratar',
  detalle_del_objeto_a_contratar: 'Detalle del objeto a contratar',
  objeto_del_contrato_a_la: 'Objeto del contrato a la firma',
  modalidad_de_contratacion: 'Modalidad de contratación',
  justificaci_n_modalidad_de: 'Justificación de modalidad',
  causal_de_otras_formas_de: 'Causal de modalidad',
  nombre_regimen_de_contratacion: 'Régimen de contratación',
  tipo_de_contrato: 'Tipo de contrato',
  subtipo_de_contrato: 'Subtipo de contrato',
  fase: 'Fase del proceso',
  estado_resumen: 'Estado resumen',
  estado_del_procedimiento: 'Estado del procedimiento',
  estado_de_apertura_del_proceso: 'Estado de apertura',
  estado_del_proceso: 'Estado del proceso',
  precio_base: 'Presupuesto oficial (precio base)',
  cuantia_proceso: 'Cuantía del proceso',
  cuantia_contrato: 'Cuantía del contrato',
  valor_total_adjudicacion: 'Valor total adjudicado',
  valor_total_de_adiciones: 'Valor total de adiciones',
  valor_contrato_con_adiciones: 'Valor contrato con adiciones',
  valor_rubro: 'Valor del rubro',
  moneda: 'Moneda',
  compromiso_presupuestal: 'Compromiso presupuestal',
  destino_gasto: 'Destino del gasto',
  codigo_bpin: 'Código BPIN',
  fecha_de_publicacion_del: 'Fecha de publicación',
  fecha_de_ultima_publicaci: 'Última publicación',
  fecha_de_publicacion_fase: 'Publicación fase planeación',
  fecha_de_publicacion_fase_1: 'Publicación fase selección',
  fecha_de_publicacion_fase_2: 'Publicación fase evaluación',
  fecha_de_publicacion_fase_3: 'Publicación fase adjudicación',
  fecha_de_recepcion_de: 'Cierre / Recepción de ofertas',
  fecha_de_apertura_de_respuesta: 'Apertura de respuestas',
  fecha_de_apertura_efectiva: 'Apertura efectiva',
  fecha_adjudicacion: 'Fecha de adjudicación',
  fecha_de_cargue_en_el_secop: 'Fecha de cargue en SECOP',
  fecha_de_firma_del_contrato: 'Fecha de firma del contrato',
  fecha_ini_ejec_contrato: 'Inicio de ejecución',
  fecha_fin_ejec_contrato: 'Fin de ejecución',
  ultima_actualizacion: 'Última actualización',
  duracion: 'Duración',
  unidad_de_duracion: 'Unidad de duración',
  plazo_de_ejec_del_contrato: 'Plazo de ejecución',
  rango_de_ejec_del_contrato: 'Unidad de plazo',
  tiempo_adiciones_en_dias: 'Adiciones en días',
  tiempo_adiciones_en_meses: 'Adiciones en meses',
  codigo_principal_de_categoria: 'Código UNSPSC principal',
  categorias_adicionales: 'Categorías UNSPSC adicionales',
  id_grupo: 'ID grupo UNSPSC',
  nombre_grupo: 'Grupo UNSPSC',
  id_familia: 'ID familia UNSPSC',
  nombre_familia: 'Familia UNSPSC',
  id_clase: 'ID clase UNSPSC',
  nombre_clase: 'Clase UNSPSC',
  municipio_de_obtencion: 'Municipio de obtención',
  municipio_de_entrega: 'Municipio de entrega',
  municipios_ejecucion: 'Municipios de ejecución',
  adjudicado: 'Adjudicado',
  id_adjudicacion: 'ID de adjudicación',
  nombre_del_adjudicador: 'Adjudicador',
  nombre_del_proveedor: 'Proveedor adjudicado',
  nom_razon_social_contratista: 'Contratista',
  nit_del_proveedor_adjudicado: 'NIT / Documento proveedor',
  tipo_identifi_del_contratista: 'Tipo documento contratista',
  identificacion_del_contratista: 'Documento contratista',
  codigoproveedor: 'Código proveedor',
  departamento_proveedor: 'Departamento proveedor',
  ciudad_proveedor: 'Ciudad proveedor',
  dpto_y_muni_contratista: 'Ubicación contratista',
  nombre_del_represen_legal: 'Representante legal',
  tipo_doc_representante_legal: 'Tipo doc. representante legal',
  identific_representante_legal: 'Doc. representante legal',
  proveedores_invitados: 'Proveedores invitados',
  proveedores_con_invitacion: 'Proveedores con invitación directa',
  visualizaciones_del: 'Visualizaciones del proceso',
  proveedores_que_manifestaron: 'Manifestaciones de interés',
  respuestas_al_procedimiento: 'Respuestas al procedimiento',
  respuestas_externas: 'Respuestas externas',
  conteo_de_respuestas_a_ofertas: 'Respuestas a ofertas',
  proveedores_unicos_con: 'Proveedores únicos con respuestas',
  numero_de_lotes: 'Número de lotes',
  proponentes_seleccionados: 'Proponentes seleccionados',
  calificacion_definitiva: 'Calificación definitiva',
  numero_de_constancia: 'Número de constancia',
  numero_de_proceso: 'Número de proceso',
  numero_de_contrato: 'Número de contrato',
  anno_cargue_secop: 'Año cargue SECOP',
  anno_firma_contrato: 'Año firma contrato',
  es_mipyme: 'Es MiPyme',
  tama_o_mipyme: 'Tamaño MiPyme',
  pliegos_tipo: 'Pliegos tipo',
  sector_pliegos_tipo: 'Sector pliegos tipo',
  urlproceso: 'Enlace SECOP II',
  ruta_proceso_en_secop_i: 'Enlace SECOP I'
};

let savedScrollY = 0;
let previousFocusEl = null;
let previousDocumentTitle = '';
let currentStandaloneMode = false;
let currentContext = null;
let activeRequestSeq = 0;
let openDetailTrackingSync = null;

function isMeaningful(val) {
  if (val == null) return false;
  if (typeof val === 'object') {
    if (val.url) return Boolean(String(val.url).trim());
    return Object.keys(val).length > 0;
  }
  const s = String(val).trim();
  if (!s) return false;
  if (/^(no\s+definid[oa]|n\/a|null|undefined|sin\s+descripci[oó]n)$/i.test(s)) return false;
  return true;
}

function cleanText(val) {
  if (!isMeaningful(val)) return EMPTY_VALUE;
  if (typeof val === 'object' && val.url) return String(val.url).trim();
  return String(val).trim();
}

function humanizeKey(key) {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  return String(key)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, ch => ch.toUpperCase());
}

function formatRawValueForTable(key, val) {
  if (!isMeaningful(val)) return { type: 'empty', text: EMPTY_VALUE };

  if (typeof val === 'object' && val.url) {
    const safeUrl = validateExternalUrl(val.url, '');
    return safeUrl
      ? { type: 'link', url: safeUrl, text: safeUrl }
      : { type: 'text', text: EMPTY_VALUE };
  }

  const str = String(val).trim();
  if (/^https?:\/\//i.test(str)) {
    const safeUrl = validateExternalUrl(str, '');
    return safeUrl
      ? { type: 'link', url: safeUrl, text: safeUrl }
      : { type: 'text', text: EMPTY_VALUE };
  }

  if (/fecha|ultima_actualizacion/i.test(key) && /^\d{4}-\d{2}-\d{2}/.test(str)) {
    return { type: 'text', text: formatDateBogota(str, { includeTime: true, empty: EMPTY_VALUE }) };
  }

  if (/(precio|cuantia|valor_)/i.test(key) && /^-?\d+(\.\d+)?$/.test(str)) {
    const num = Number(str);
    return { type: 'text', text: num > 0 ? formatCop(num, EMPTY_VALUE) : '$ 0' };
  }

  return { type: 'text', text: str };
}

function buildRelativeHashHref(portal, id) {
  return `#/contrato/${encodeURIComponent(portal)}/${encodeURIComponent(id)}`;
}

function buildDirectHashUrl(portal, id) {
  const base = window.location.href.split('#')[0];
  return `${base}${buildRelativeHashHref(portal, id)}`;
}

function buildSkeletonView() {
  const wrap = el('div', { className: 'detail-skeleton', 'aria-busy': 'true', 'aria-label': 'Cargando información completa de SECOP' });
  wrap.appendChild(el('div', { className: 'skel-line skel-lg' }));
  wrap.appendChild(el('div', { className: 'skel-line skel-md' }));
  const grid = el('div', { className: 'detail-kpi-grid' });
  for (let i = 0; i < 4; i++) {
    grid.appendChild(
      el('div', { className: 'detail-kpi-box' },
        el('div', { className: 'skel-line skel-sm' }),
        el('div', { className: 'skel-line skel-md' })
      )
    );
  }
  wrap.appendChild(grid);
  for (let i = 0; i < 3; i++) {
    wrap.appendChild(
      el('div', { className: 'detail-section-card' },
        el('div', { className: 'skel-line skel-sm' }),
        el('div', { className: 'skel-line skel-full' }),
        el('div', { className: 'skel-line skel-md' })
      )
    );
  }
  return wrap;
}

function buildInfoField(label, value, { mono = false, highlight = false, full = false } = {}) {
  const isEmpty = value === EMPTY_VALUE;
  return el(
    'div',
    { className: `detail-field${full ? ' detail-field-full' : ''}` },
    el('span', { className: 'detail-field-label', text: label }),
    el('span', {
      className: `detail-field-value${mono ? ' is-mono' : ''}${highlight ? ' is-highlight' : ''}${isEmpty ? ' is-empty' : ''}`,
      text: value
    })
  );
}

function buildSectionCard(id, num, title, bodyNode) {
  return el(
    'section',
    { className: 'detail-section-card', id, 'aria-labelledby': `${id}-title` },
    el(
      'header',
      { className: 'detail-section-head' },
      el('span', { className: 'detail-section-num', text: String(num) }),
      el('h2', { id: `${id}-title`, text: title })
    ),
    bodyNode
  );
}

function pickFirst(raw, keys) {
  for (const k of keys) {
    if (isMeaningful(raw[k])) return raw[k];
  }
  return null;
}

function setBtnIconLabel(btn, iconName, labelText) {
  btn.textContent = '';
  btn.appendChild(svgUse(iconName, { width: 15, height: 15 }));
  btn.appendChild(document.createTextNode(` ${labelText}`));
}

function renderFullDetailContent(container, detail, actions) {
  container.textContent = '';
  const { portal, raw, normalized, fromCache } = detail;
  const isS1 = portal === 'S1';
  const estadoInfo = clasificarEstado(normalized);
  const officialUrl = extraerEnlace({ ...normalized, ...raw });
  const detailId = obtenerIdDetalle(normalized);
  const relativeHashHref = buildRelativeHashHref(portal, detailId);
  const directHashUrl = buildDirectHashUrl(portal, detailId);
  const clave = obtenerClaveUnica(normalized);
  const trackedReg = actions.getTracked(clave);
  const isTracked = Boolean(trackedReg);
  const isStarred = Boolean(actions.isStarred(clave));

  const shownKeys = new Set();
  const useVal = (...keys) => {
    keys.forEach(k => shownKeys.add(k));
    return pickFirst(raw, keys);
  };

  // Barra de navegación rápida entre secciones
  const navTabs = el('nav', { className: 'detail-jump-nav', 'aria-label': 'Secciones del contrato' });
  const jumpItems = [
    ['sec-resumen', '1. Resumen'],
    ['sec-entidad', '2. Entidad'],
    ['sec-valores', '3. Valores'],
    ['sec-fechas', '4. Cronograma'],
    ['sec-clasificacion', '5. Clasificación'],
    ['sec-adjudicacion', '6. Proveedor'],
    ['sec-acciones', '7. Enlaces'],
    ['sec-tecnicos', '8. Datos SECOP']
  ];
  jumpItems.forEach(([targetId, label]) => {
    navTabs.appendChild(
      el('button', {
        type: 'button',
        className: 'detail-jump-pill',
        text: label,
        onClick: () => {
          const target = container.querySelector(`#${targetId}`);
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      })
    );
  });
  container.appendChild(navTabs);

  const precioOficialRaw = useVal('precio_base', 'cuantia_proceso');
  const valorAdjRaw = useVal('valor_total_adjudicacion', 'cuantia_contrato');
  const fechaPubRaw = useVal('fecha_de_publicacion_del', 'fecha_de_cargue_en_el_secop');
  const fechaCierreRaw = useVal('fecha_de_recepcion_de');

  const trackedBadge = el('span', {
    className: 'fresh-pill is-stage',
    hidden: !isTracked,
    text: isTracked
      ? `En seguimiento · ${trackedReg._estadoSeguimiento || 'Por revisar'}${trackedReg._carpeta ? ` · ${trackedReg._carpeta}` : ''}`
      : ''
  });

  const topBar = el(
    'div',
    { className: 'detail-hero-strip' },
    el(
      'div',
      { className: 'detail-badges-row' },
      el('span', {
        className: `portal-badge ${isS1 ? 's1' : 's2'}`,
        text: isS1 ? 'S1' : 'S2',
        title: isS1 ? 'SECOP I' : 'SECOP II'
      }),
      el('span', { className: 'tag tag-green', text: isS1 ? 'SECOP I' : 'SECOP II' }),
      el('span', { className: `status-badge ${estadoInfo.cls}`, text: `${estadoInfo.icon} ${estadoInfo.label}` }),
      trackedBadge,
      fromCache
        ? el('span', { className: 'tag', text: 'Caché reciente' })
        : null
    ),
    el(
      'div',
      { className: 'detail-kpi-grid' },
      el('div', { className: 'detail-kpi-box' },
        el('span', { className: 'detail-field-label', text: 'Presupuesto oficial' }),
        el('strong', {
          className: 'detail-kpi-num',
          text: precioOficialRaw != null ? formatCop(precioOficialRaw, EMPTY_VALUE) : EMPTY_VALUE
        })
      ),
      el('div', { className: 'detail-kpi-box' },
        el('span', { className: 'detail-field-label', text: 'Valor adjudicado / contrato' }),
        el('strong', {
          className: 'detail-kpi-num',
          text: Number(valorAdjRaw) > 0 ? formatCop(valorAdjRaw, EMPTY_VALUE) : EMPTY_VALUE
        })
      ),
      el('div', { className: 'detail-kpi-box' },
        el('span', { className: 'detail-field-label', text: 'Publicación (Bogotá)' }),
        el('strong', {
          className: 'detail-kpi-val',
          text: formatDateBogota(fechaPubRaw, { includeTime: true, empty: EMPTY_VALUE })
        })
      ),
      el('div', { className: 'detail-kpi-box' },
        el('span', { className: 'detail-field-label', text: 'Cierre / Recepción' }),
        el('strong', {
          className: 'detail-kpi-val',
          text: formatDateBogota(fechaCierreRaw, { includeTime: true, empty: EMPTY_VALUE })
        })
      )
    )
  );
  container.appendChild(topBar);

  // SECCIÓN 1: Resumen y objeto del contrato
  const titulo = cleanText(useVal('nombre_del_procedimiento', 'objeto_a_contratar'));
  const objetoCompleto = cleanText(
    useVal('descripci_n_del_procedimiento', 'detalle_del_objeto_a_contratar', 'objeto_del_contrato_a_la')
  );
  const modalidad = cleanText(useVal('modalidad_de_contratacion'));
  const justificacion = cleanText(useVal('justificaci_n_modalidad_de', 'causal_de_otras_formas_de'));
  const estadoApertura = cleanText(useVal('estado_de_apertura_del_proceso', 'estado_del_procedimiento', 'estado_del_proceso', 'estado_resumen', 'fase'));
  const referencia = cleanText(useVal('referencia_del_proceso', 'numero_de_proceso', 'numero_de_constancia'));
  const idUnico = cleanText(useVal('id_del_proceso', 'uid'));
  const numContrato = cleanText(useVal('id_contrato', 'numero_de_contrato'));

  const sec1Body = el(
    'div',
    { className: 'detail-section-content' },
    el('div', { className: 'detail-object-box' },
      el('span', { className: 'detail-field-label', text: 'Objeto y descripción completa' }),
      el('p', { className: 'detail-object-title', text: titulo }),
      objetoCompleto !== EMPTY_VALUE && objetoCompleto !== titulo
        ? el('p', { className: 'detail-object-desc', text: objetoCompleto })
        : null
    ),
    el('div', { className: 'detail-fields-grid' },
      buildInfoField('Fuente oficial', isS1 ? 'SECOP I (Datos Abiertos)' : 'SECOP II (Datos Abiertos)'),
      buildInfoField('Estado / Fase', estadoApertura),
      buildInfoField('Modalidad', modalidad),
      buildInfoField('Justificación / Causal', justificacion),
      buildInfoField('Número / Referencia', referencia, { mono: true }),
      buildInfoField('ID único en SECOP', idUnico, { mono: true }),
      buildInfoField('Número de contrato', numContrato, { mono: true })
    )
  );
  container.appendChild(buildSectionCard('sec-resumen', 1, 'Resumen y objeto del contrato', sec1Body));

  // SECCIÓN 2: Entidad contratante
  const entNombre = cleanText(useVal('entidad', 'nombre_entidad'));
  const entNit = cleanText(useVal('nit_entidad', 'nit_de_la_entidad'));
  const entCodigo = cleanText(useVal('codigo_entidad', 'c_digo_de_la_entidad', 'ppi'));
  const entDepto = cleanText(useVal('departamento_entidad'));
  const entMuni = cleanText(useVal('ciudad_entidad', 'municipio_entidad'));
  const entOrden = cleanText(useVal('ordenentidad', 'orden_entidad', 'nivel_entidad'));
  const entCentral = cleanText(useVal('entidad_centralizada'));
  const entUnidad = cleanText(useVal('nombre_de_la_unidad_de', 'nombre_sub_unidad_ejecutora'));

  const sec2Body = el('div', { className: 'detail-fields-grid' },
    buildInfoField('Entidad contratante', entNombre, { full: true, highlight: true }),
    buildInfoField('NIT', entNit, { mono: true }),
    buildInfoField('Código de entidad', entCodigo, { mono: true }),
    buildInfoField('Departamento', entDepto),
    buildInfoField('Municipio / Ciudad', entMuni),
    buildInfoField('Orden / Nivel', entOrden),
    buildInfoField('Centralización', entCentral),
    buildInfoField('Unidad / Subunidad ejecutora', entUnidad)
  );
  container.appendChild(buildSectionCard('sec-entidad', 2, 'Entidad contratante', sec2Body));

  // SECCIÓN 3: Valores y presupuesto
  const adicionesRaw = useVal('valor_total_de_adiciones');
  const totalConAdicionesRaw = useVal('valor_contrato_con_adiciones');
  const moneda = cleanText(useVal('moneda')) === EMPTY_VALUE ? 'Peso Colombiano (COP)' : cleanText(raw.moneda);
  const compromiso = cleanText(useVal('compromiso_presupuestal'));
  const destinoGasto = cleanText(useVal('destino_gasto'));
  const bpin = cleanText(useVal('codigo_bpin'));

  const sec3Body = el('div', { className: 'detail-fields-grid' },
    buildInfoField('Presupuesto oficial', precioOficialRaw != null ? formatCop(precioOficialRaw, EMPTY_VALUE) : EMPTY_VALUE, { highlight: true }),
    buildInfoField('Valor adjudicado / contrato', Number(valorAdjRaw) > 0 ? formatCop(valorAdjRaw, EMPTY_VALUE) : EMPTY_VALUE, { highlight: true }),
    buildInfoField('Valor de adiciones', Number(adicionesRaw) > 0 ? formatCop(adicionesRaw, EMPTY_VALUE) : EMPTY_VALUE),
    buildInfoField('Valor total con adiciones', Number(totalConAdicionesRaw) > 0 ? formatCop(totalConAdicionesRaw, EMPTY_VALUE) : EMPTY_VALUE),
    buildInfoField('Moneda', moneda),
    buildInfoField('Compromiso presupuestal', compromiso),
    buildInfoField('Destino del gasto', destinoGasto),
    buildInfoField('Código BPIN', bpin, { mono: true })
  );
  container.appendChild(buildSectionCard('sec-valores', 3, 'Valores y presupuesto', sec3Body));

  // SECCIÓN 4: Fechas y cronograma (America/Bogota)
  const fechaUltPub = useVal('fecha_de_ultima_publicaci', 'ultima_actualizacion');
  const fechaApertura = useVal('fecha_de_apertura_efectiva', 'fecha_de_apertura_de_respuesta');
  const fechaFirmaAdj = useVal('fecha_adjudicacion', 'fecha_de_firma_del_contrato');
  const fechaInicio = useVal('fecha_ini_ejec_contrato');
  const fechaFin = useVal('fecha_fin_ejec_contrato');
  const durRaw = useVal('duracion', 'plazo_de_ejec_del_contrato');
  const unitRaw = useVal('unidad_de_duracion', 'rango_de_ejec_del_contrato');
  const rangoMap = { D: 'día(s)', M: 'mes(es)', A: 'año(s)' };
  const durTexto = isMeaningful(durRaw) && String(durRaw) !== '0'
    ? `${durRaw} ${rangoMap[unitRaw] || unitRaw || ''}`.trim()
    : EMPTY_VALUE;

  const sec4Body = el('div', { className: 'detail-fields-grid' },
    buildInfoField('Fecha de publicación', formatDateBogota(fechaPubRaw, { includeTime: true, empty: EMPTY_VALUE })),
    buildInfoField('Última actualización / publicación', formatDateBogota(fechaUltPub, { includeTime: true, empty: EMPTY_VALUE })),
    buildInfoField('Cierre / Recepción de ofertas', formatDateBogota(fechaCierreRaw, { includeTime: true, empty: EMPTY_VALUE })),
    buildInfoField('Apertura de ofertas', formatDateBogota(fechaApertura, { includeTime: true, empty: EMPTY_VALUE })),
    buildInfoField('Firma / Adjudicación', formatDateBogota(fechaFirmaAdj, { includeTime: true, empty: EMPTY_VALUE })),
    buildInfoField('Inicio de ejecución', formatDateBogota(fechaInicio, { includeTime: false, empty: EMPTY_VALUE })),
    buildInfoField('Terminación estimada', formatDateBogota(fechaFin, { includeTime: false, empty: EMPTY_VALUE })),
    buildInfoField('Plazo / Duración', durTexto)
  );
  container.appendChild(buildSectionCard('sec-fechas', 4, 'Fechas y cronograma (America/Bogota)', sec4Body));

  // SECCIÓN 5: Clasificación y ubicación
  const unspscPrincipal = cleanText(useVal('codigo_principal_de_categoria', 'id_clase', 'id_familia')).replace(/^V1\./i, '');
  const unspscAdicional = cleanText(useVal('categorias_adicionales'));
  const unspscDesc = [
    useVal('nombre_grupo'),
    useVal('nombre_familia'),
    useVal('nombre_clase')
  ].filter(isMeaningful).join(' › ') || EMPTY_VALUE;
  const tipoContrato = cleanText(useVal('tipo_de_contrato'));
  const subtipoContrato = cleanText(useVal('subtipo_de_contrato'));
  const lugarEjec = cleanText(useVal('municipios_ejecucion', 'municipio_de_entrega', 'ciudad_de_la_unidad_de', 'ciudad_entidad', 'municipio_entidad'));
  const pliegosTipo = cleanText(useVal('pliegos_tipo'));

  const sec5Body = el('div', { className: 'detail-fields-grid' },
    buildInfoField('Código UNSPSC principal', unspscPrincipal, { mono: true }),
    buildInfoField('Descripción UNSPSC', unspscDesc),
    buildInfoField('Categorías adicionales', unspscAdicional, { mono: true }),
    buildInfoField('Tipo de contrato', tipoContrato),
    buildInfoField('Subtipo de contrato', subtipoContrato),
    buildInfoField('Lugar de ejecución / entrega', lugarEjec),
    buildInfoField('Pliegos tipo', pliegosTipo)
  );
  container.appendChild(buildSectionCard('sec-clasificacion', 5, 'Clasificación y ubicación', sec5Body));

  // SECCIÓN 6: Adjudicación y proveedor
  const adjudicado = cleanText(useVal('adjudicado'));
  const proveedor = cleanText(useVal('nombre_del_proveedor', 'nom_razon_social_contratista'));
  const docProveedor = cleanText(useVal('nit_del_proveedor_adjudicado', 'identificacion_del_contratista'));
  const tipoDocProv = cleanText(useVal('tipo_identifi_del_contratista'));
  const repLegal = cleanText(useVal('nombre_del_represen_legal'));
  const ubicProv = [
    useVal('ciudad_proveedor'),
    useVal('departamento_proveedor'),
    useVal('dpto_y_muni_contratista')
  ].filter(isMeaningful).join(', ') || EMPTY_VALUE;
  const adjudicador = cleanText(useVal('nombre_del_adjudicador'));
  const invitados = useVal('proveedores_invitados');
  const manifestaron = useVal('proveedores_que_manifestaron');
  const respuestas = useVal('respuestas_al_procedimiento');
  const participacion = (isMeaningful(invitados) || isMeaningful(manifestaron) || isMeaningful(respuestas))
    ? `Invitados: ${invitados || 0} · Interesados: ${manifestaron || 0} · Ofertas: ${respuestas || 0}`
    : EMPTY_VALUE;

  const sec6Body = el('div', { className: 'detail-fields-grid' },
    buildInfoField('Estado de adjudicación', adjudicado !== EMPTY_VALUE ? adjudicado : (proveedor !== EMPTY_VALUE ? 'Adjudicado / Celebrado' : EMPTY_VALUE)),
    buildInfoField('Proveedor / Contratista', proveedor, { highlight: proveedor !== EMPTY_VALUE }),
    buildInfoField('NIT / Documento', tipoDocProv !== EMPTY_VALUE && docProveedor !== EMPTY_VALUE ? `${tipoDocProv}: ${docProveedor}` : docProveedor, { mono: true }),
    buildInfoField('Ubicación del proveedor', ubicProv),
    buildInfoField('Representante legal', repLegal),
    buildInfoField('Adjudicador', adjudicador),
    buildInfoField('Participación en el proceso', participacion, { full: true })
  );
  container.appendChild(buildSectionCard('sec-adjudicacion', 6, 'Adjudicación y proveedor', sec6Body));

  // SECCIÓN 7: Enlaces oficiales y acciones
  const trackBtn = el('button', {
    type: 'button',
    className: `btn ${isTracked ? 'btn-outline-green' : 'btn-primary'}`
  });
  setBtnIconLabel(trackBtn, 'track', isTracked ? 'En seguimiento (quitar)' : 'Guardar en seguimientos');

  const syncTrackedUI = reg => {
    const nowTracked = Boolean(reg);
    setBtnIconLabel(trackBtn, 'track', nowTracked ? 'En seguimiento (quitar)' : 'Guardar en seguimientos');
    trackBtn.className = `btn ${nowTracked ? 'btn-outline-green' : 'btn-primary'}`;
    trackedBadge.hidden = !nowTracked;
    if (nowTracked) {
      trackedBadge.textContent = `En seguimiento · ${reg._estadoSeguimiento || 'Por revisar'}${reg._carpeta ? ` · ${reg._carpeta}` : ''}`;
    }
  };

  openDetailTrackingSync = (targetKey, reg) => {
    if (targetKey === clave) syncTrackedUI(reg);
  };

  trackBtn.addEventListener('click', async () => {
    await actions.onToggleTrack(normalized);
    syncTrackedUI(actions.getTracked(clave));
  });

  const starBtn = el('button', {
    type: 'button',
    className: 'btn'
  });
  setBtnIconLabel(starBtn, 'star', isStarred ? 'Quitar favorito' : 'Marcar favorito');
  starBtn.addEventListener('click', async () => {
    await actions.onToggleStar(normalized);
    const nowStarred = Boolean(actions.isStarred(clave));
    setBtnIconLabel(starBtn, 'star', nowStarred ? 'Quitar favorito' : 'Marcar favorito');
  });

  const folderBtn = el('button', {
    type: 'button',
    className: 'btn',
    onClick: () => actions.onOpenFolder(normalized)
  });
  setBtnIconLabel(folderBtn, 'folder', 'Asignar carpeta y nota');

  const copyLinkBtn = el('button', {
    type: 'button',
    className: 'btn',
    onClick: () => copyText(directHashUrl, 'Enlace directo al detalle copiado.', actions.onToast)
  });
  setBtnIconLabel(copyLinkBtn, 'copy', 'Copiar enlace directo');

  const copyNumBtn = el('button', {
    type: 'button',
    className: 'btn',
    onClick: () => copyText(
      referencia !== EMPTY_VALUE ? referencia : idUnico,
      'Número de proceso copiado.',
      actions.onToast
    )
  });
  setBtnIconLabel(copyNumBtn, 'doc', 'Copiar número de proceso');

  const sec7Body = el(
    'div',
    { className: 'detail-actions-panel' },
    el(
      'div',
      { className: 'detail-actions-row' },
      el('a', {
        href: officialUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'btn btn-primary'
      }, svgUse('external', { width: 14, height: 14 }), ` Abrir proceso oficial en ${isS1 ? 'SECOP I' : 'SECOP II'}`),
      el('a', {
        href: relativeHashHref,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'btn btn-outline-green'
      }, svgUse('external', { width: 14, height: 14 }), ' Abrir detalle en nueva pestaña'),
      trackBtn,
      starBtn,
      folderBtn,
      copyLinkBtn,
      copyNumBtn
    )
  );
  container.appendChild(buildSectionCard('sec-acciones', 7, 'Enlaces oficiales y acciones', sec7Body));

  // SECCIÓN 8: Todos los campos técnicos restantes (precalculado + debounce 100 ms)
  const precomputedAll = Object.entries(raw)
    .sort(([a], [b]) => a.localeCompare(b, 'es'))
    .map(([k, v]) => {
      const label = humanizeKey(k);
      const formatted = formatRawValueForTable(k, v);
      return {
        key: k,
        label,
        formatted,
        searchText: `${k} ${label} ${formatted.text}`.toLowerCase(),
        isRemaining: !shownKeys.has(k)
      };
    });
  const precomputedRemaining = precomputedAll.filter(item => item.isRemaining);

  let showAllMode = false;
  let searchQuery = '';
  let searchTimer = null;

  const techFilterInput = el('input', {
    type: 'search',
    className: 'col-filter detail-tech-search',
    placeholder: 'Filtrar campo técnico o valor...',
    'aria-label': 'Filtrar campos técnicos de SECOP'
  });

  const toggleAllBtn = el('button', {
    type: 'button',
    className: 'btn btn-sm',
    text: `Ver todos (${precomputedAll.length})`
  });

  const techCountLabel = el('span', { className: 'detail-tech-count' });
  const techTbody = el('tbody');

  const renderTechRows = () => {
    techTbody.textContent = '';
    const source = showAllMode ? precomputedAll : precomputedRemaining;
    const q = searchQuery.trim().toLowerCase();
    const filtered = q ? source.filter(entry => entry.searchText.includes(q)) : source;

    techCountLabel.textContent = `Mostrando ${filtered.length} de ${source.length} campo(s)`;
    const frag = document.createDocumentFragment();

    if (filtered.length === 0) {
      frag.appendChild(
        el('tr', null,
          el('td', { colSpan: 2, className: 'detail-tech-empty', text: 'No hay campos que coincidan con ese filtro.' })
        )
      );
    } else {
      filtered.forEach(entry => {
        const { key, label, formatted } = entry;
        let valueCell;
        if (formatted.type === 'link') {
          valueCell = el('td', null,
            el('a', {
              href: formatted.url,
              target: '_blank',
              rel: 'noopener noreferrer',
              className: 'inline-link',
              text: `${formatted.text} ↗`
            })
          );
        } else {
          valueCell = el('td', {
            className: formatted.type === 'empty' ? 'is-empty' : '',
            text: formatted.text
          });
        }

        frag.appendChild(
          el('tr', null,
            el('th', { scope: 'row' },
              el('div', { className: 'detail-tech-key-label', text: label }),
              el('code', { className: 'detail-tech-key-code', text: key })
            ),
            valueCell
          )
        );
      });
    }
    techTbody.appendChild(frag);
  };

  techFilterInput.addEventListener('input', e => {
    searchQuery = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderTechRows, 100);
  });

  toggleAllBtn.addEventListener('click', () => {
    showAllMode = !showAllMode;
    toggleAllBtn.textContent = showAllMode
      ? `Solo restantes (${precomputedRemaining.length})`
      : `Ver todos (${precomputedAll.length})`;
    renderTechRows();
  });

  renderTechRows();

  const techDetails = el(
    'details',
    { className: 'detail-tech-details' },
    el('summary', {
      className: 'detail-tech-summary',
      text: `Datos completos de SECOP · ${precomputedRemaining.length} campos técnicos adicionales (${precomputedAll.length} en total)`
    }),
    el('div', { className: 'detail-tech-controls' }, techFilterInput, toggleAllBtn, techCountLabel),
    el('div', { className: 'detail-tech-table-wrap' },
      el('table', { className: 'detail-tech-table' },
        el('caption', { className: 'sr-only', text: 'Campos completos devueltos por Datos Abiertos SECOP' }),
        el('thead', null,
          el('tr', null,
            el('th', { scope: 'col', text: 'Campo SECOP' }),
            el('th', { scope: 'col', text: 'Valor registrado' })
          )
        ),
        techTbody
      )
    )
  );

  container.appendChild(buildSectionCard('sec-tecnicos', 8, 'Datos completos de SECOP', techDetails));
}

function copyText(text, okMsg, onToast) {
  if (!text) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => onToast(okMsg))
      .catch(() => onToast('No se pudo copiar al portapapeles.', 'warn'));
  } else {
    onToast(text);
  }
}

function renderErrorView(container, message, onRetry) {
  container.textContent = '';
  container.appendChild(
    el('div', { className: 'empty-state', role: 'alert' },
      el('h3', { text: 'No se pudo cargar el detalle completo' }),
      el('p', { text: message }),
      el('button', {
        type: 'button',
        className: 'btn btn-primary',
        text: 'Reintentar',
        onClick: onRetry
      })
    )
  );
}

function restoreAfterClose() {
  activeRequestSeq++;
  abortScope('detail');
  openDetailTrackingSync = null;

  if (previousDocumentTitle) {
    document.title = previousDocumentTitle;
    previousDocumentTitle = '';
  }

  if (currentStandaloneMode) {
    currentStandaloneMode = false;
    if (window.location.hash.startsWith('#/contrato/')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }
  const scrollTarget = savedScrollY;
  requestAnimationFrame(() => {
    window.scrollTo({ top: scrollTarget, behavior: 'instant' });
    if (previousFocusEl && typeof previousFocusEl.focus === 'function' && document.contains(previousFocusEl)) {
      previousFocusEl.focus({ preventScroll: true });
    }
  });
}

let dialogBound = false;

function ensureDialogListeners(dialog) {
  if (dialogBound) return;
  dialogBound = true;
  dialog.addEventListener('close', () => {
    dialog.classList.remove('is-standalone');
    restoreAfterClose();
  });
}

export function syncOpenDetailTrackedState(clave, trackedReg) {
  if (typeof openDetailTrackingSync === 'function') {
    openDetailTrackingSync(clave, trackedReg);
  }
}

export async function openContractDetail({
  portal,
  id,
  previewItem = null,
  standalone = false,
  actions
}) {
  const dialog = document.getElementById('contractDetailDialog');
  const titleEl = document.getElementById('contractDetailTitle');
  const subEl = document.getElementById('contractDetailSub');
  const bodyEl = document.getElementById('contractDetailBody');
  const newTabLink = document.getElementById('btnDetailNewTab');
  const refreshBtn = document.getElementById('btnDetailRefresh');
  const closeBtn = document.getElementById('btnDetailClose');
  const closeFootBtn = document.getElementById('btnDetailCloseFoot');

  if (!dialog || !bodyEl) return;
  ensureDialogListeners(dialog);

  const reqToken = ++activeRequestSeq;
  if (!dialog.open) {
    savedScrollY = window.scrollY;
    previousFocusEl = document.activeElement;
    previousDocumentTitle = document.title;
  }

  currentStandaloneMode = Boolean(standalone);
  currentContext = { portal, id, previewItem, actions };
  openDetailTrackingSync = null;

  dialog.classList.toggle('is-standalone', currentStandaloneMode);

  const safePortal = portal === 'S1' ? 'S1' : 'S2';
  const relativeHashHref = buildRelativeHashHref(safePortal, id);

  if (titleEl) {
    titleEl.textContent = previewItem
      ? `Detalle · ${previewItem.referencia_del_proceso || id}`
      : `Detalle · ${id}`;
  }
  if (subEl) {
    subEl.textContent = previewItem
      ? `${safePortal === 'S1' ? 'SECOP I' : 'SECOP II'} · ${previewItem.entidad || ''}`
      : `${safePortal === 'S1' ? 'SECOP I' : 'SECOP II'} · Consultando Datos Abiertos...`;
  }
  if (newTabLink) {
    newTabLink.setAttribute('href', relativeHashHref);
    newTabLink.style.display = currentStandaloneMode ? 'none' : 'inline-flex';
  }
  if (closeFootBtn) {
    closeFootBtn.textContent = currentStandaloneMode ? '← Volver al listado' : 'Cerrar';
  }
  if (closeBtn) {
    closeBtn.onclick = () => dialog.close();
  }
  if (closeFootBtn) {
    closeFootBtn.onclick = () => dialog.close();
  }

  const applyDetailResult = (detail, token) => {
    if (token !== activeRequestSeq || !dialog.open) return;
    if (titleEl) {
      titleEl.textContent = `Detalle · ${detail.normalized.referencia_del_proceso || id}`;
    }
    if (subEl) {
      subEl.textContent = `${safePortal === 'S1' ? 'SECOP I' : 'SECOP II'} · ${detail.normalized.entidad}`;
    }
    renderFullDetailContent(bodyEl, detail, actions);
    document.title = `${detail.normalized.referencia_del_proceso || id} | SECOP Licitaciones`;
  };

  const loadData = async (forceRefresh = false) => {
    const localToken = forceRefresh ? ++activeRequestSeq : reqToken;
    bodyEl.textContent = '';
    bodyEl.appendChild(buildSkeletonView());
    if (refreshBtn) refreshBtn.disabled = true;

    try {
      const detail = await fetchContractDetail(safePortal, id, {
        forceRefresh,
        onRevalidated: fresh => applyDetailResult(fresh, localToken)
      });
      applyDetailResult(detail, localToken);
    } catch (err) {
      if (localToken !== activeRequestSeq || (err && err.isUserAbort)) return;
      renderErrorView(
        bodyEl,
        err && err.message ? err.message : 'Error de red al consultar Datos Abiertos.',
        () => loadData(true)
      );
    } finally {
      if (localToken === activeRequestSeq && refreshBtn) refreshBtn.disabled = false;
    }
  };

  if (refreshBtn) {
    refreshBtn.onclick = () => loadData(true);
  }

  if (!dialog.open) {
    dialog.showModal();
  }
  bodyEl.scrollTop = 0;

  await loadData(false);
}

export function getCurrentDetailContext() {
  return currentContext;
}
