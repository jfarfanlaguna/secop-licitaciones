/* ==========================================================================
   js/render-table.js — Renderizado tabular, paginación, chips y delegación
   (Capa 2 · sin dependencia de app.js ni acceso directo a FirebaseBridge)
   ========================================================================== */

import {
  el,
  svgUse,
  formatDateShort,
  formatCop,
  formatCopCompact
} from './security.js?v=14';

import {
  PAGE_SIZE,
  prefetchContractDetail,
  obtenerClaveUnica,
  obtenerIdDetalle,
  extraerEnlace,
  clasificarEstado,
  calcularEtiquetaFrescura,
  calcularDiasHastaCierre
} from './secop-api.js?v=14';

import { portalLabel } from './catalogs.js?v=14';
import { state } from './state.js?v=14';

export function syncScopeLayoutContainers(scope, resolveLayout) {
  const isTodos = scope === 'todos';
  const layout = resolveLayout(scope);
  const tableCont = document.getElementById(isTodos ? 'tableContainer' : 'perfilTableContainer');
  const cardsCont = document.getElementById(isTodos ? 'cardsContainer' : 'perfilCardsContainer');
  if (tableCont) tableCont.hidden = layout !== 'table';
  if (cardsCont) cardsCont.hidden = layout === 'table';
  return layout;
}

export function renderSkeletonState(scope, resolveLayout) {
  const isTodos = scope === 'todos';
  syncScopeLayoutContainers(scope, resolveLayout);
  const tbody = document.getElementById(isTodos ? 'tableBody' : 'perfilTableBody');
  const cards = document.getElementById(isTodos ? 'cardsContainer' : 'perfilCardsContainer');
  const colCount = isTodos ? 10 : 9;

  if (tbody) {
    tbody.textContent = '';
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 8; i++) {
      const tr = el('tr', { className: 'skeleton-row' });
      for (let c = 0; c < colCount; c++) {
        tr.appendChild(
          el('td', null, el('div', { className: `skel-line ${c === (isTodos ? 3 : 2) ? 'skel-full' : 'skel-md'}` }))
        );
      }
      frag.appendChild(tr);
    }
    tbody.appendChild(frag);
  }

  if (cards && !cards.hidden) {
    cards.textContent = '';
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 5; i++) {
      frag.appendChild(
        el('div', { className: 'skeleton-card' },
          el('div', { className: 'skel-line skel-sm' }),
          el('div', { className: 'skel-line skel-full' }),
          el('div', { className: 'skel-line skel-md' })
        )
      );
    }
    cards.appendChild(frag);
  }
}

export function renderErrorState(scope, message, onRetry, resolveLayout) {
  const isTodos = scope === 'todos';
  syncScopeLayoutContainers(scope, resolveLayout);
  const tbody = document.getElementById(isTodos ? 'tableBody' : 'perfilTableBody');
  const cards = document.getElementById(isTodos ? 'cardsContainer' : 'perfilCardsContainer');
  const colCount = isTodos ? 10 : 9;

  if (tbody) {
    tbody.textContent = '';
    tbody.appendChild(
      el('tr', null,
        el('td', { colSpan: colCount, className: 'table-error-cell', role: 'alert' },
          el('strong', { text: 'No se pudo completar la consulta: ' }),
          document.createTextNode(message + ' '),
          el('button', {
            type: 'button',
            className: 'btn btn-sm btn-primary btn-retry-inline',
            text: 'Reintentar',
            onClick: onRetry
          })
        )
      )
    );
  }

  if (cards && !cards.hidden) {
    cards.textContent = '';
    cards.appendChild(
      el('div', { className: 'empty-state', role: 'alert' },
        el('h3', { text: 'Error al consultar Datos Abiertos' }),
        el('p', { text: message }),
        el('button', { type: 'button', className: 'btn btn-primary', text: 'Reintentar', onClick: onRetry })
      )
    );
  }
}

export function updatePaginationUI(scope, totalFetched, visibleCount, hasNext) {
  const isTodos = scope === 'todos';
  const scopeState = isTodos ? state.todosState : state.perfilState;
  const start = totalFetched === 0 ? 0 : scopeState.page * PAGE_SIZE + 1;
  const end = scopeState.page * PAGE_SIZE + totalFetched;
  const filteredDown = totalFetched > 0 && visibleCount < totalFetched;

  const rangeText = totalFetched === 0
    ? `Pág. ${scopeState.page + 1}`
    : filteredDown
      ? `Pág. ${scopeState.page + 1} (${visibleCount}/${totalFetched})`
      : `Pág. ${scopeState.page + 1} (${start}–${end})`;

  const footerMeta = totalFetched === 0
    ? 'Sin resultados en esta página'
    : filteredDown
      ? `Mostrando ${visibleCount} de ${totalFetched} en esta página (filtros locales o papelera aplicados)`
      : `Mostrando ${start}–${end} · 50 contratos por página`;

  const ids = isTodos
    ? {
        lblTop: 'lblPagina',
        lblBot: 'lblPaginaBottom',
        meta: 'lblPaginaFooter',
        prevTop: 'btnPrevPage',
        nextTop: 'btnNextPage',
        prevBot: 'btnPrevPageBottom',
        nextBot: 'btnNextPageBottom'
      }
    : {
        lblTop: 'lblPerfilPagina',
        lblBot: 'lblPerfilPaginaBottom',
        meta: 'lblPerfilPaginaFooter',
        prevTop: 'btnPerfilPrevPage',
        nextTop: 'btnPerfilNextPage',
        prevBot: 'btnPerfilPrevPageBottom',
        nextBot: 'btnPerfilNextPageBottom'
      };

  const setTxt = (id, t) => { const n = document.getElementById(id); if (n) n.textContent = t; };
  const setDis = (id, d) => { const n = document.getElementById(id); if (n) n.disabled = d; };

  setTxt(ids.lblTop, rangeText);
  setTxt(ids.lblBot, rangeText);
  setTxt(ids.meta, footerMeta);
  setDis(ids.prevTop, scopeState.page === 0);
  setDis(ids.prevBot, scopeState.page === 0);
  setDis(ids.nextTop, !hasNext);
  setDis(ids.nextBot, !hasNext);
}

export function renderActiveFiltersChips(scope, actions = {}) {
  const isTodos = scope === 'todos';
  const bar = document.getElementById(isTodos ? 'activeFiltersBar' : 'perfilActiveFiltersBar');
  if (!bar) return;
  bar.textContent = '';

  const chips = [];

  if (isTodos) {
    const f = actions.getTodosFiltros ? actions.getTodosFiltros() : null;
    if (!f) return;
    if (f.q) chips.push({ label: `Búsqueda: "${f.q}"`, clear: () => { document.getElementById('filtroUniversal').value = ''; } });
    if (f.depto) chips.push({ label: `Depto: ${f.depto}`, clear: () => { document.getElementById('selDepto').value = ''; actions.onDepartamentoChange?.(); } });
    if (f.ciudad) chips.push({ label: `Municipio: ${f.ciudad}`, clear: () => actions.onClearMunicipio?.() });
    if (f.entidad) chips.push({ label: `Entidad: ${f.entidad}`, clear: () => { document.getElementById('filtroEntidad').value = ''; } });
    if (f.modalidad !== 'TODAS') chips.push({ label: `Modalidad: ${f.modalidad}`, clear: () => { document.getElementById('filtroModalidad').value = 'TODAS'; } });
    if (f.tipoContrato) chips.push({ label: `Tipo: ${f.tipoContrato}`, clear: () => { document.getElementById('filtroTipo').value = ''; } });
    if (f.unspscCodes.length) chips.push({ label: `UNSPSC: ${f.unspscCodes.join(', ')}`, clear: () => { document.getElementById('filtroUnspsc').value = ''; } });
    if (f.minPrice) chips.push({ label: `Desde: ${formatCopCompact(f.minPrice)}`, clear: () => { document.getElementById('filtroMinPrice').value = ''; } });
    if (f.maxPrice) chips.push({ label: `Hasta: ${formatCopCompact(f.maxPrice)}`, clear: () => { document.getElementById('filtroMaxPrice').value = ''; } });
    if (f.diasVentana !== '30') chips.push({ label: `Últimos ${f.diasVentana} días`, clear: () => { document.getElementById('filtroFecha').value = '30'; } });
    if (f.fuente && f.fuente !== 'ALL') chips.push({ label: `Fuente: ${f.fuente === 'S1' ? 'SECOP 1' : 'SECOP 2'}`, clear: () => { document.getElementById('filtroFuente').value = 'ALL'; } });
    if (f.estado) chips.push({ label: `Estado: ${f.estado}`, clear: () => { document.getElementById('filtroEstado').value = ''; } });
    if (f.contratista) chips.push({ label: `Contratista: ${f.contratista}`, clear: () => { document.getElementById('filtroContratista').value = ''; } });
  } else {
    const q = document.getElementById('perfilSearchInput').value.trim();
    const ent = document.getElementById('perfilRefEntidad').value.trim();
    const ciu = document.getElementById('perfilRefCiudad').value.trim();
    const mod = document.getElementById('perfilRefModalidad').value;
    const fec = document.getElementById('perfilRefFecha').value;
    const minP = document.getElementById('perfilRefMinPrice').value.trim();
    const maxP = document.getElementById('perfilRefMaxPrice').value.trim();
    const est = document.getElementById('perfilRefEstado')?.value || '';
    const con = document.getElementById('perfilRefContratista')?.value.trim() || '';

    if (q) chips.push({ label: `Búsqueda: "${q}"`, clear: () => { document.getElementById('perfilSearchInput').value = ''; } });
    if (ent) chips.push({ label: `Entidad: ${ent}`, clear: () => { document.getElementById('perfilRefEntidad').value = ''; } });
    if (ciu) chips.push({ label: `Municipio: ${ciu}`, clear: () => { document.getElementById('perfilRefCiudad').value = ''; } });
    if (mod) chips.push({ label: `Modalidad: ${mod}`, clear: () => { document.getElementById('perfilRefModalidad').value = ''; } });
    if (fec) chips.push({ label: `Últimos ${fec} días`, clear: () => { document.getElementById('perfilRefFecha').value = ''; } });
    if (minP) chips.push({ label: `Desde: ${formatCopCompact(minP)}`, clear: () => { document.getElementById('perfilRefMinPrice').value = ''; } });
    if (maxP) chips.push({ label: `Hasta: ${formatCopCompact(maxP)}`, clear: () => { document.getElementById('perfilRefMaxPrice').value = ''; } });
    if (est) chips.push({ label: `Estado: ${est}`, clear: () => { document.getElementById('perfilRefEstado').value = ''; } });
    if (con) chips.push({ label: `Contratista: ${con}`, clear: () => { document.getElementById('perfilRefContratista').value = ''; } });
  }

  if (chips.length === 0) {
    bar.hidden = true;
    return;
  }

  bar.hidden = false;
  const frag = document.createDocumentFragment();
  frag.appendChild(el('span', { className: 'strip-label', text: 'Filtros activos:' }));

  chips.forEach(ch => {
    frag.appendChild(
      el('span', { className: 'filter-chip' },
        document.createTextNode(ch.label),
        el('button', {
          type: 'button',
          className: 'filter-chip-remove',
          'aria-label': `Quitar filtro ${ch.label}`,
          text: '×',
          onClick: () => {
            ch.clear();
            const st = isTodos ? state.todosState : state.perfilState;
            st.page = 0;
            actions.onRequery?.(scope);
          }
        })
      )
    );
  });

  frag.appendChild(
    el('button', {
      type: 'button',
      className: 'filter-chip-clear-all',
      text: 'Limpiar todo',
      onClick: () => actions.onClearAll?.(scope)
    })
  );

  bar.appendChild(frag);
}

export function matchesEstadoFilter(item, selectedEstado) {
  if (!selectedEstado) return true;
  const info = clasificarEstado(item);
  const rawTxt = `${info.label} ${item.fase || ''} ${item.estado_de_apertura_del_proceso || ''}`.toLowerCase();
  if (selectedEstado === 'abierto') return info.cls === 'open';
  if (selectedEstado === 'evaluacion') return info.cls === 'eval' || /evaluaci[oó]n|calificaci[oó]n/.test(rawTxt);
  if (selectedEstado === 'adjudicado') return /adjudic|celebrad|ejecuci[oó]n/.test(rawTxt);
  if (selectedEstado === 'cerrado') return /cerrad|terminad|liquid|finaliz/.test(rawTxt);
  if (selectedEstado === 'desierto') return /desiert|cancel|revoc|anulad/.test(rawTxt);
  return rawTxt.includes(selectedEstado);
}

export function getFilteredAndSorted(scope) {
  const isTodos = scope === 'todos';
  const scopeState = isTodos ? state.todosState : state.perfilState;
  const viewMode = document.getElementById(isTodos ? 'viewFilterMode' : 'perfilViewFilterMode')?.value || 'all';
  const estadoSel = (document.getElementById(isTodos ? 'filtroEstado' : 'perfilRefEstado')?.value || '').toLowerCase();
  const contratistaQ = (document.getElementById(isTodos ? 'filtroContratista' : 'perfilRefContratista')?.value || '').trim().toLowerCase();
  const localQ = (document.getElementById(isTodos ? 'localQuickFilterTodos' : 'localQuickFilterPerfil')?.value || '').trim().toLowerCase();

  const lista = scopeState.items.filter(item => {
    const clave = obtenerClaveUnica(item);
    if (state.trashMap[clave]) return false;

    const reg = state.guardadosMap[clave];
    if (viewMode === 'tracked' && !reg) return false;
    if (viewMode === 'starred' && !state.starredMap[clave]) return false;
    if (viewMode === 'with_notes' && !(reg && reg._notaSeguimiento)) return false;
    if (viewMode === 'open' && clasificarEstado(item).cls !== 'open') return false;

    if (estadoSel && !matchesEstadoFilter(item, estadoSel)) return false;
    if (contratistaQ && !(item.contratista || '').toLowerCase().includes(contratistaQ)) return false;
    if (localQ) {
      const haystack = [
        item.entidad,
        item.nombre_del_procedimiento,
        item.descripci_n_del_procedimiento,
        item.referencia_del_proceso,
        item.departamento_entidad,
        item.ciudad_entidad,
        item.modalidad_de_contratacion,
        item.tipo_de_contrato,
        item.contratista,
        item.codigo_principal_de_categoria
      ].filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(localQ)) return false;
    }
    return true;
  });

  const { field, dir } = scopeState.sort;
  const mult = dir === 'desc' ? -1 : 1;
  lista.sort((a, b) => {
    if (field === 'precio_base') return ((a.precio_base || 0) - (b.precio_base || 0)) * mult;
    return String(a[field] || '').localeCompare(String(b[field] || ''), 'es') * mult;
  });

  return lista;
}

/**
 * Renderiza la tabla empresarial compacta (1 única <tr> por contrato) con sprite SVG
 * y delegación de eventos (cero listeners individuales por fila).
 */
export function renderTableDOM(lista, scope) {
  const isTodos = scope === 'todos';
  const tbody = document.getElementById(isTodos ? 'tableBody' : 'perfilTableBody');
  if (!tbody) return;
  tbody.textContent = '';

  const itemMap = state.renderedItemsByScope[scope];
  itemMap.clear();
  const colCount = isTodos ? 10 : 9;

  if (!lista || lista.length === 0) {
    tbody.appendChild(
      el('tr', null,
        el('td', {
          colSpan: colCount,
          className: 'table-empty-cell',
          text: 'Sin resultados para esta búsqueda. Prueba ampliar las fechas o limpiar los filtros.'
        })
      )
    );
    return;
  }

  const frag = document.createDocumentFragment();

  lista.forEach(item => {
    const clave = obtenerClaveUnica(item);
    itemMap.set(clave, item);

    const reg = state.guardadosMap[clave];
    const estaSeguido = Boolean(reg);
    const esFavorito = Boolean(state.starredMap[clave]);
    const isChecked = state.selectedKeys.has(clave);
    const portal = item._portal || 'S2';
    const directUrl = extraerEnlace(item);
    const frescura = calcularEtiquetaFrescura(item.fecha_de_publicacion_del);
    const diasCierre = calcularDiasHastaCierre(item.fecha_de_recepcion_de);
    const estadoInfo = clasificarEstado(item);

    const titulo = item.nombre_del_procedimiento || 'Sin objeto registrado';
    const descLarga =
      item.descripci_n_del_procedimiento && item.descripci_n_del_procedimiento !== titulo
        ? `${titulo} — ${item.descripci_n_del_procedimiento}`
        : titulo;
    const ubicacion = item.ciudad_entidad
      ? `${item.departamento_entidad} · ${item.ciudad_entidad}`
      : (item.departamento_entidad || 'Colombia');
    const contratistaTxt = item.contratista
      ? item.contratista
      : (estadoInfo.cls === 'closed' ? 'No publicado' : 'Sin adjudicar');
    const detailHashHref = `#/contrato/${encodeURIComponent(portal)}/${encodeURIComponent(obtenerIdDetalle(item))}`;

    const tr = el('tr', {
      className: `data-row is-clickable${estaSeguido ? ' is-tracked' : ''}${esFavorito ? ' is-favorite' : ''}`,
      dataset: { key: clave, scope }
    });

    if (isTodos) {
      tr.appendChild(
        el('td', { className: 'cell-center' },
          el('input', {
            type: 'checkbox',
            checked: isChecked,
            dataset: { action: 'select-row', key: clave },
            'aria-label': `Seleccionar proceso ${item.referencia_del_proceso || ''}`
          })
        )
      );
    }

    tr.appendChild(
      el('td', { className: 'cell-center' },
        el('span', {
          className: `portal-badge ${portal === 'S1' ? 's1' : 's2'}`,
          title: portalLabel(portal),
          text: portalLabel(portal)
        })
      )
    );

    // Entidad + Ubicación fusionada
    tr.appendChild(
      el('td', null,
        el('div', { className: 'entity-name', title: item.entidad, text: item.entidad }),
        el('div', { className: 'entity-sub-row', title: ubicacion },
          svgUse('loc', { width: 12, height: 12 }),
          el('span', { text: ubicacion })
        ),
        el('div', { className: 'entity-links-row' },
          el('button', {
            type: 'button',
            className: 'inline-link',
            dataset: { action: 'analysis-entity', key: clave },
            text: 'Entidad ›'
          }),
          el('button', {
            type: 'button',
            className: 'inline-link',
            dataset: { action: 'analysis-loc', key: clave },
            text: 'Zona ›'
          })
        )
      )
    );

    // Objeto + barra compacta de acciones inline (1 fila por contrato)
    const objCell = el('td', null);
    if (frescura || (estaSeguido && reg._estadoSeguimiento)) {
      const pillsWrap = el('div');
      if (frescura) pillsWrap.appendChild(el('span', { className: 'fresh-pill', text: frescura }));
      if (estaSeguido && reg._estadoSeguimiento) {
        pillsWrap.appendChild(el('span', { className: 'fresh-pill is-stage', text: reg._estadoSeguimiento }));
      }
      objCell.appendChild(pillsWrap);
    }
    objCell.appendChild(
      el('button', {
        type: 'button',
        className: 'object-trigger',
        title: descLarga,
        dataset: { action: 'detail', key: clave },
        text: descLarga
      })
    );

    const actionsInline = el('div', { className: 'row-inline-actions' },
      el('button', {
        type: 'button',
        className: 'btn-docs',
        dataset: { action: 'detail', key: clave }
      }, svgUse('doc', { width: 13, height: 13 }), el('span', { text: 'Detalle' })),

      el('a', {
        href: detailHashHref,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'icon-action',
        title: 'Abrir detalle en nueva pestaña',
        'aria-label': `Abrir detalle de ${item.referencia_del_proceso || 'proceso'} en nueva pestaña`
      }, svgUse('external', { width: 13, height: 13 })),

      el('button', {
        type: 'button',
        className: `icon-action${esFavorito ? ' is-starred' : ''}`,
        title: esFavorito ? 'Quitar de favoritos' : 'Marcar como favorito',
        'aria-label': esFavorito ? 'Quitar de favoritos' : 'Marcar como favorito',
        dataset: { action: 'star', key: clave }
      }, svgUse('star', { width: 14, height: 14 })),

      el('button', {
        type: 'button',
        className: `icon-action${estaSeguido ? ' is-tracked' : ''}`,
        title: estaSeguido ? 'Quitar de seguimientos' : 'Agregar a seguimientos',
        dataset: { action: 'track', key: clave }
      }, svgUse('track', { width: 14, height: 14 }), el('span', { text: estaSeguido ? 'Siguiendo' : 'Seguir' })),

      el('button', {
        type: 'button',
        className: `icon-action${estaSeguido && (reg._carpeta || reg._notaSeguimiento) ? ' has-data' : ''}`,
        title: 'Carpeta y nota',
        'aria-label': 'Asignar carpeta y nota',
        dataset: { action: 'folder', key: clave }
      },
      svgUse('folder', { width: 14, height: 14 }),
      estaSeguido && reg._carpeta ? el('span', { text: reg._carpeta }) : null),

      el('button', {
        type: 'button',
        className: 'icon-action',
        title: 'Copiar resumen y enlace',
        'aria-label': 'Copiar resumen y enlace oficial',
        dataset: { action: 'copy', key: clave }
      }, svgUse('copy', { width: 14, height: 14 })),

      el('button', {
        type: 'button',
        className: 'icon-action is-trash',
        title: 'Enviar a papelera',
        'aria-label': `Enviar ${item.referencia_del_proceso || 'proceso'} a papelera`,
        dataset: { action: 'trash', key: clave }
      }, svgUse('trash', { width: 14, height: 14 })),

      el('a', {
        href: directUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
        className: 'icon-action',
        title: `Abrir proceso oficial en ${portalLabel(portal)}`
      }, svgUse('external', { width: 13, height: 13 }), el('span', { text: portalLabel(portal) }))
    );
    objCell.appendChild(actionsInline);
    tr.appendChild(objCell);

    // Cuantía + alerta de cierre próximo
    const budgetCell = el('td', { className: 'cell-right' },
      el('div', { className: 'budget-text', text: formatCop(item.precio_base) })
    );
    if (diasCierre !== null && diasCierre >= 0 && diasCierre <= 10) {
      budgetCell.appendChild(
        el('div', { className: `closing-pill${diasCierre <= 2 ? ' urgent' : ''}` },
          svgUse('clock', { width: 11, height: 11 }),
          el('span', { text: ` Cierra ${diasCierre === 0 ? 'hoy' : `en ${diasCierre}d`}` })
        )
      );
    }
    tr.appendChild(budgetCell);

    // Modalidad + Tipo
    tr.appendChild(
      el('td', null,
        el('div', { className: 'modality-title', text: item.modalidad_de_contratacion }),
        item.tipo_de_contrato ? el('div', { className: 'modality-sub', text: item.tipo_de_contrato }) : null
      )
    );

    // Número + UNSPSC fusionado
    tr.appendChild(
      el('td', { className: 'code-cell' },
        el('div', { text: item.referencia_del_proceso || 'N/D' }),
        item.codigo_principal_de_categoria
          ? el('span', { className: 'unspsc-sub-badge', title: 'Código UNSPSC', text: item.codigo_principal_de_categoria })
          : null
      )
    );

    // Estado
    tr.appendChild(
      el('td', { className: 'cell-center' },
        el('span', { className: `status-badge ${estadoInfo.cls}` },
          el('span', { 'aria-hidden': 'true', text: estadoInfo.icon }),
          el('span', { text: estadoInfo.label })
        )
      )
    );

    // Fechas
    tr.appendChild(
      el('td', null,
        el('div', { className: 'date-main', text: formatDateShort(item.fecha_de_publicacion_del) }),
        item.fecha_de_recepcion_de
          ? el('div', { className: 'date-sub', text: `Cierre: ${formatDateShort(item.fecha_de_recepcion_de)}` })
          : null
      )
    );

    // Contratista
    tr.appendChild(
      el('td', {
        className: `contractor-cell${item.contratista ? ' awarded' : ''}`,
        title: contratistaTxt,
        text: contratistaTxt
      })
    );

    frag.appendChild(tr);
  });

  tbody.appendChild(frag);
}

/**
 * Delegación de eventos en <tbody> (click, change y prefetch en hover/focus).
 */
export function bindTableDelegation(tbodyId, scope, actions = {}) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;

  tbody.addEventListener('click', e => {
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.action;
      const key = actionBtn.dataset.key;
      const item = state.renderedItemsByScope[scope].get(key);
      if (!item) return;

      if (action === 'detail') actions.onOpenDetail?.(item);
      else if (action === 'star') actions.onToggleStar?.(item);
      else if (action === 'track') actions.onToggleTrack?.(item);
      else if (action === 'folder') actions.onOpenFolder?.(item);
      else if (action === 'copy') actions.onShare?.(item);
      else if (action === 'trash') actions.onTrash?.(item);
      else if (action === 'analysis-entity') actions.onAnalysisEntity?.(item.entidad, scope);
      else if (action === 'analysis-loc') actions.onAnalysisLoc?.(item.departamento_entidad, item.ciudad_entidad, scope);
      return;
    }

    if (e.target.closest('button, a, input, select, label')) return;
    const row = e.target.closest('tr.data-row[data-key]');
    if (!row) return;
    const item = state.renderedItemsByScope[scope].get(row.dataset.key);
    if (item) actions.onOpenDetail?.(item);
  });

  tbody.addEventListener('change', e => {
    const chk = e.target.closest('input[data-action="select-row"]');
    if (!chk) return;
    actions.onToggleRowSelection?.(chk.dataset.key, chk.checked);
  });

  const PREFETCH_INTENT_MS = 280;
  let pendingPrefetchTimer = null;
  let pendingPrefetchKey = '';

  const cancelPendingPrefetch = keyToCancel => {
    if (keyToCancel && pendingPrefetchKey !== keyToCancel) return;
    if (pendingPrefetchTimer) {
      clearTimeout(pendingPrefetchTimer);
      pendingPrefetchTimer = null;
    }
    pendingPrefetchKey = '';
  };

  const schedulePrefetchForRow = row => {
    const key = row?.dataset?.key || '';
    if (!key || key === pendingPrefetchKey) return;
    cancelPendingPrefetch();
    pendingPrefetchKey = key;
    pendingPrefetchTimer = setTimeout(() => {
      pendingPrefetchTimer = null;
      const item = state.renderedItemsByScope[scope].get(key);
      if (!item) return;
      const id = obtenerIdDetalle(item);
      if (id) prefetchContractDetail(item._portal || 'S2', id);
    }, PREFETCH_INTENT_MS);
  };

  tbody.addEventListener('pointerenter', e => {
    const row = e.target.closest?.('tr.data-row[data-key]');
    if (!row) return;
    if (e.relatedTarget && row.contains(e.relatedTarget)) return;
    schedulePrefetchForRow(row);
  }, true);

  tbody.addEventListener('pointerleave', e => {
    const row = e.target.closest?.('tr.data-row[data-key]');
    if (!row) return;
    if (e.relatedTarget && row.contains(e.relatedTarget)) return;
    cancelPendingPrefetch(row.dataset.key);
  }, true);

  tbody.addEventListener('focusin', e => {
    const row = e.target.closest?.('tr.data-row[data-key]');
    if (!row) return;
    if (e.relatedTarget && row.contains(e.relatedTarget)) return;
    schedulePrefetchForRow(row);
  });

  tbody.addEventListener('focusout', e => {
    const row = e.target.closest?.('tr.data-row[data-key]');
    if (!row) return;
    if (e.relatedTarget && row.contains(e.relatedTarget)) return;
    cancelPendingPrefetch(row.dataset.key);
  });
}
