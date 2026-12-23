/* ==========================================================================
   js/render-crm.js — Tarjetas, Kanban, carpetas, papelera, análisis y alertas
   (Capa 2 · sin dependencia de app.js ni acceso directo a FirebaseBridge)
   ========================================================================== */

import {
  el,
  svgUse,
  formatDateShort,
  formatDateBogota,
  formatCop,
  formatCopCompact
} from './security.js?v=12';

import {
  obtenerClaveUnica,
  extraerEnlace,
  clasificarEstado,
  calcularDiasHastaCierre
} from './secop-api.js?v=12';

import {
  DEFAULT_CHECKLIST,
  KANBAN_STAGES,
  portalLabel
} from './catalogs.js?v=12';

import { state } from './state.js?v=12';

export function renderCardsDOM(lista, contenedorId, esVistaSeguimientos = false, actions = {}) {
  const contenedor = document.getElementById(contenedorId);
  if (!contenedor) return;
  contenedor.textContent = '';

  if (!lista || lista.length === 0) {
    if (esVistaSeguimientos) {
      contenedor.appendChild(
        el('div', { className: 'empty-state' },
          el('h3', null, 'No has agregado procesos para realizar ', el('span', { text: 'seguimientos' })),
          el('p', { text: 'Agrega procesos desde el botón Seguir para llevar control de etapas, notas y requisitos.' }),
          el('button', {
            type: 'button',
            className: 'btn btn-primary',
            text: 'Explorar licitaciones disponibles',
            onClick: () => actions.onSwitchView?.('todos')
          })
        )
      );
    } else {
      contenedor.appendChild(
        el('div', { className: 'empty-state' },
          el('h3', { text: 'Sin resultados para esta búsqueda' }),
          el('p', { text: 'Prueba ajustar los filtros o ampliar el rango de fechas.' })
        )
      );
    }
    return;
  }

  const frag = document.createDocumentFragment();

  lista.forEach(item => {
    const clave = obtenerClaveUnica(item);
    const reg = state.guardadosMap[clave];
    const estaSeguido = Boolean(reg);
    const portal = item._portal || 'S2';
    const directUrl = extraerEnlace(item);
    const estadoInfo = clasificarEstado(item);

    const card = el('article', { className: `card-item${estaSeguido ? ' is-tracked' : ''}` });

    if (reg && reg._novedad) {
      card.appendChild(
        el('div', { className: 'novedad-banner' },
          svgUse('bell', { width: 14, height: 14 }),
          document.createTextNode(` Novedad detectada en SECOP: ${reg._novedad}`)
        )
      );
    }

    const tagsRow = el('div', { className: 'card-tags-row' },
      el('span', { className: `portal-badge ${portal === 'S1' ? 's1' : 's2'}`, text: portalLabel(portal) }),
      el('span', { className: 'tag tag-green', text: item.modalidad_de_contratacion }),
      item.tipo_de_contrato ? el('span', { className: 'tag', text: item.tipo_de_contrato }) : null,
      el('span', { className: `status-badge ${estadoInfo.cls}`, text: estadoInfo.label }),
      item.codigo_principal_de_categoria ? el('span', { className: 'tag', text: `UNSPSC: ${item.codigo_principal_de_categoria}` }) : null
    );

    card.appendChild(
      el('div', { className: 'card-head-row' },
        tagsRow,
        el('span', { className: 'code-cell', text: item.referencia_del_proceso || '' })
      )
    );

    card.appendChild(
      el('button', {
        type: 'button',
        className: 'card-title-btn',
        text: item.descripci_n_del_procedimiento || item.nombre_del_procedimiento || 'Sin objeto registrado',
        onClick: () => actions.onOpenDetail?.(item)
      })
    );

    const locStr = `${item.ciudad_entidad ? `${item.ciudad_entidad}, ` : ''}${item.departamento_entidad || 'Colombia'}`;
    const metaLine = el('div', { className: 'card-meta-line' },
      el('strong', { text: item.entidad }),
      document.createTextNode(' · '),
      svgUse('loc', { width: 12, height: 12 }),
      document.createTextNode(` ${locStr} · `),
      svgUse('calendar', { width: 12, height: 12 }),
      document.createTextNode(` Pub: ${formatDateShort(item.fecha_de_publicacion_del)}`),
      item.fecha_de_recepcion_de
        ? [document.createTextNode(' · '), svgUse('clock', { width: 12, height: 12 }), document.createTextNode(` Cierre: ${formatDateBogota(item.fecha_de_recepcion_de, { includeTime: true })}`)]
        : null
    );
    card.appendChild(metaLine);

    if (estaSeguido) {
      const stageSel = el('select', {
        'aria-label': 'Etapa de seguimiento',
        onChange: e => actions.onUpdateCRM?.(clave, '_estadoSeguimiento', e.target.value)
      }, KANBAN_STAGES.map(st => el('option', { value: st, selected: (reg._estadoSeguimiento || 'Por revisar') === st, text: st })));

      const folderSel = el('select', {
        'aria-label': 'Carpeta',
        onChange: e => actions.onUpdateCRM?.(clave, '_carpeta', e.target.value)
      },
      el('option', { value: '', text: 'Sin carpeta' }),
      ...state.carpetasList.map(c => el('option', { value: c, selected: reg._carpeta === c, text: c }))
      );

      const recInput = el('input', {
        type: 'date',
        'aria-label': 'Fecha de recordatorio',
        value: reg._fechaRecordatorio || '',
        onChange: e => actions.onUpdateCRM?.(clave, '_fechaRecordatorio', e.target.value)
      });

      const noteInput = el('input', {
        type: 'text',
        'aria-label': 'Notas de seguimiento',
        value: reg._notaSeguimiento || '',
        placeholder: 'Observaciones, póliza, visita técnica...',
        onInput: e => actions.onUpdateCRM?.(clave, '_notaSeguimiento', e.target.value)
      });

      card.appendChild(
        el('div', { className: 'crm-bar' },
          el('div', null, el('label', { text: 'Etapa' }), stageSel),
          el('div', null, el('label', { text: 'Carpeta' }), folderSel),
          el('div', null, el('label', { text: 'Recordatorio' }), recInput),
          el('div', null, el('label', { text: 'Notas' }), noteInput)
        )
      );

      const chkState = reg._checklist || {};
      card.appendChild(
        el('div', { className: 'checklist-strip', 'aria-label': 'Lista de chequeo de requisitos' },
          ...DEFAULT_CHECKLIST.map(chk =>
            el('label', { className: 'check-pill' },
              el('input', {
                type: 'checkbox',
                checked: Boolean(chkState[chk.id]),
                onChange: e => actions.onToggleChecklist?.(clave, chk.id, e.target.checked)
              }),
              document.createTextNode(chk.label)
            )
          )
        )
      );
    }

    card.appendChild(
      el('div', { className: 'card-footer-row' },
        el('strong', { className: 'card-price', text: formatCop(item.precio_base) }),
        el('div', { className: 'btn-row' },
          el('button', { type: 'button', className: 'btn btn-sm btn-outline-green', onClick: () => actions.onOpenDetail?.(item) }, svgUse('doc', { width: 14, height: 14 }), ' Detalle'),
          el('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.onOpenFolder?.(item) }, svgUse('folder', { width: 14, height: 14 }), ' Carpeta'),
          el('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.onToggleTrack?.(item) }, svgUse('track', { width: 14, height: 14 }), estaSeguido ? ' Dejar de seguir' : ' Seguir'),
          el('button', { type: 'button', className: 'btn btn-sm', onClick: () => actions.onShare?.(item) }, svgUse('copy', { width: 14, height: 14 }), ' Copiar'),
          el('a', {
            href: directUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'btn btn-sm btn-primary'
          }, svgUse('external', { width: 13, height: 13 }), ` ${portal === 'S1' ? 'SECOP I' : 'SECOP II'}`)
        )
      )
    );

    frag.appendChild(card);
  });

  contenedor.appendChild(frag);
}

export function renderKanbanSeguimientos(lista, actions = {}) {
  const cont = document.getElementById('contenedorSeguimientos');
  if (!cont) return;
  cont.textContent = '';

  const board = el('div', { className: 'kanban-board' });
  KANBAN_STAGES.forEach(stage => {
    const items = lista.filter(i => (i._estadoSeguimiento || 'Por revisar') === stage);
    const col = el('div', { className: 'kanban-col' },
      el('div', { className: 'kanban-col-head' },
        el('span', { text: stage }),
        el('span', { className: 'tag tag-green', text: String(items.length) })
      )
    );

    if (items.length === 0) {
      col.appendChild(el('p', { className: 'box-card-desc', style: { textAlign: 'center', padding: '12px 0' }, text: 'Sin procesos en esta etapa' }));
    } else {
      items.forEach(it => {
        const clave = obtenerClaveUnica(it);
        const portal = it._portal || 'S2';
        const titleTxt = (it.nombre_del_procedimiento || '').slice(0, 90) + ((it.nombre_del_procedimiento || '').length > 90 ? '…' : '');
        const selStage = el('select', {
          className: 'ctrl-select',
          'aria-label': `Cambiar etapa de ${it.referencia_del_proceso || 'proceso'}`,
          onChange: e => actions.onUpdateCRM?.(clave, '_estadoSeguimiento', e.target.value)
        }, ...KANBAN_STAGES.map(s => el('option', { value: s, selected: s === stage, text: s })));

        col.appendChild(
          el('div', { className: 'kanban-card' },
            el('div', { className: 'card-head-row' },
              el('span', { className: `portal-badge ${portal === 'S1' ? 's1' : 's2'} badge-xs`, text: portalLabel(portal) }),
              el('strong', { style: { fontSize: '0.8rem', color: 'var(--sage-800)' }, text: formatCopCompact(it.precio_base) })
            ),
            el('button', {
              type: 'button',
              className: 'card-title-btn',
              style: { fontSize: '0.8rem' },
              text: titleTxt,
              onClick: () => actions.onOpenDetail?.(it)
            }),
            el('div', { className: 'date-sub', text: it.entidad || '' }),
            it._carpeta
              ? el('span', { className: 'tag tag-green', style: { width: 'fit-content' } }, svgUse('folder', { width: 12, height: 12 }), ` ${it._carpeta}`)
              : null,
            selStage
          )
        );
      });
    }
    board.appendChild(col);
  });

  cont.appendChild(board);
}

export function renderizarCarpetas(actions = {}) {
  const grid = document.getElementById('gridCarpetas');
  if (!grid) return;
  grid.textContent = '';

  const guardados = Object.values(state.guardadosMap);
  if (state.carpetasList.length === 0) {
    grid.appendChild(
      el('div', { className: 'empty-state' },
        el('h3', null, 'Aún no tienes ', el('span', { text: 'carpetas creadas' })),
        el('p', { text: 'Añade tu primera carpeta para agrupar licitaciones por entidad, región o línea de negocio.' }),
        el('button', { type: 'button', className: 'btn btn-primary', text: '+ Crear primera carpeta', onClick: () => actions.onOpenNewFolder?.() })
      )
    );
    return;
  }

  const wrap = el('div', { className: 'cards-grid' });
  state.carpetasList.forEach(c => {
    const items = guardados.filter(g => g._carpeta === c);
    const suma = items.reduce((acc, it) => acc + (parseFloat(it.precio_base) || 0), 0);
    wrap.appendChild(
      el('div', { className: 'box-card' },
        el('div', null,
          el('h3', { className: 'box-card-title' }, svgUse('folder', { width: 16, height: 16 }), ` ${c}`),
          el('p', { className: 'box-card-desc' },
            document.createTextNode(`${items.length} proceso(s) · `),
            el('strong', { text: formatCopCompact(suma) })
          )
        ),
        el('div', { className: 'box-card-actions' },
          el('button', { type: 'button', className: 'btn btn-primary btn-sm', text: 'Ver procesos', onClick: () => actions.onOpenFolderInTracked?.(c) }),
          el('button', { type: 'button', className: 'btn btn-danger btn-sm', text: 'Eliminar', onClick: () => actions.onDeleteFolder?.(c) })
        )
      )
    );
  });
  grid.appendChild(wrap);
}

export function renderizarFlyoutCarpetas(actions = {}) {
  const body = document.getElementById('flyoutCarpetasBody');
  if (!body) return;
  body.textContent = '';

  const guardados = Object.values(state.guardadosMap);
  if (state.carpetasList.length === 0) {
    body.appendChild(el('p', { className: 'box-card-desc', style: { padding: '12px' }, text: 'Sin carpetas todavía.' }));
    return;
  }

  const frag = document.createDocumentFragment();
  state.carpetasList.forEach(c => {
    const cnt = guardados.filter(g => g._carpeta === c).length;
    frag.appendChild(
      el('button', {
        type: 'button',
        className: 'flyout-item',
        onClick: () => {
          actions.onOpenFolderInTracked?.(c);
          actions.onCloseFlyouts?.();
        }
      },
      el('div', null,
        el('div', { className: 'flyout-item-title' }, svgUse('folder', { width: 14, height: 14 }), ` ${c}`),
        el('div', { className: 'flyout-item-sub', text: `${cnt} proceso(s)` })
      ),
      el('span', { style: { color: 'var(--brand-accent)', fontWeight: '700' }, text: '›' })
      )
    );
  });
  body.appendChild(frag);
}

export function renderPapelera(actions = {}) {
  const cont = document.getElementById('contenedorPapelera');
  if (!cont) return;
  cont.textContent = '';

  const items = Object.entries(state.trashMap);
  if (items.length === 0) {
    cont.appendChild(
      el('div', { className: 'empty-state' },
        el('h3', null, 'Papelera ', el('span', { text: 'vacía' })),
        el('p', { text: 'Los procesos que descartes aparecerán aquí y podrás restaurarlos cuando quieras.' })
      )
    );
    return;
  }

  const list = el('div', { className: 'cards-list' });
  items.forEach(([clave, it]) => {
    const portal = it._portal || 'S2';
    list.appendChild(
      el('div', { className: 'card-item' },
        el('div', { className: 'card-head-row' },
          el('div', null,
            el('span', { className: `portal-badge ${portal === 'S1' ? 's1' : 's2'}`, style: { marginRight: '6px' }, text: portalLabel(portal) }),
            el('strong', { text: it.entidad || 'N/D' }),
            document.createTextNode(' · '),
            el('span', { className: 'code-cell', text: it.referencia_del_proceso || '' }),
            el('div', { className: 'card-meta-line', style: { marginTop: '4px' }, text: it.nombre_del_procedimiento || '' })
          ),
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            text: 'Restaurar',
            onClick: () => actions.onRestoreTrash?.(clave)
          })
        )
      )
    );
  });
  cont.appendChild(list);
}

export function abrirAnalisisEntidad(entidad, scope, actions = {}) {
  const source = scope === 'perfiles' ? state.perfilState.items : state.todosState.items;
  const delMismo = source.filter(d => (d.entidad || '').toUpperCase() === (entidad || '').toUpperCase());
  const suma = delMismo.reduce((acc, d) => acc + (parseFloat(d.precio_base) || 0), 0);
  const s2 = delMismo.filter(d => (d._portal || 'S2') === 'S2').length;
  const s1 = delMismo.filter(d => d._portal === 'S1').length;

  document.getElementById('analysisTitle').textContent = 'Análisis de Entidad';
  const body = document.getElementById('analysisBody');
  body.textContent = '';

  body.appendChild(
    el('p', { style: { margin: '0 0 10px' } },
      el('strong', { text: 'Entidad: ' }),
      document.createTextNode(entidad)
    )
  );
  body.appendChild(
    el('div', { className: 'detail-kpi-grid', style: { marginBottom: '14px' } },
      el('div', { className: 'detail-kpi-box' },
        el('span', { className: 'detail-field-label', text: 'Procesos en página' }),
        el('strong', { className: 'detail-kpi-num', text: String(delMismo.length) }),
        el('span', { className: 'date-sub', text: `SECOP II: ${s2} · SECOP I: ${s1}` })
      ),
      el('div', { className: 'detail-kpi-box' },
        el('span', { className: 'detail-field-label', text: 'Cuantía acumulada' }),
        el('strong', { className: 'detail-kpi-num', text: formatCopCompact(suma) }),
        el('span', { className: 'date-sub', text: formatCop(suma) })
      )
    )
  );
  body.appendChild(
    el('button', {
      type: 'button',
      className: 'btn btn-primary',
      text: 'Filtrar procesos de esta entidad',
      onClick: () => {
        document.getElementById('analysisModal').close();
        actions.onApplyEntityFilter?.(entidad, scope);
      }
    })
  );
  document.getElementById('analysisModal').showModal();
}

export function abrirAnalisisUbicacion(depto, ciudad, scope, actions = {}) {
  const source = scope === 'perfiles' ? state.perfilState.items : state.todosState.items;
  const mismos = source.filter(d => (d.departamento_entidad || '').toUpperCase() === (depto || '').toUpperCase());
  const suma = mismos.reduce((acc, d) => acc + (parseFloat(d.precio_base) || 0), 0);

  document.getElementById('analysisTitle').textContent = 'Análisis de Ubicación';
  const body = document.getElementById('analysisBody');
  body.textContent = '';

  body.appendChild(
    el('p', { style: { margin: '0 0 8px', display: 'flex', alignItems: 'center', gap: '6px' } },
      svgUse('loc', { width: 15, height: 15 }),
      el('strong', { text: 'Ubicación:' }),
      document.createTextNode(`${depto || 'Colombia'}${ciudad ? ` · ${ciudad}` : ''}`)
    )
  );
  body.appendChild(
    el('p', { style: { margin: '0 0 6px' } },
      document.createTextNode('• Procesos visibles en este departamento: '),
      el('strong', { text: String(mismos.length) })
    )
  );
  body.appendChild(
    el('p', { style: { margin: '0 0 14px' } },
      document.createTextNode('• Cuantía total visible: '),
      el('strong', { text: formatCop(suma) })
    )
  );
  body.appendChild(
    el('button', {
      type: 'button',
      className: 'btn btn-primary',
      text: scope === 'perfiles'
        ? `Refinar por ${ciudad || depto || 'esta ubicación'}`
        : `Consultar solo en ${depto || 'este departamento'}`,
      onClick: () => {
        document.getElementById('analysisModal').close();
        actions.onApplyLocationFilter?.(depto, ciudad, scope);
      }
    })
  );
  document.getElementById('analysisModal').showModal();
}

export function obtenerAlertasActivas() {
  const alertas = [];
  Object.values(state.guardadosMap).forEach(g => {
    if (g._novedad) {
      alertas.push({
        icon: 'bell',
        titulo: `Novedad en ${g.referencia_del_proceso || g.entidad}`,
        detalle: g._novedad
      });
    }
    const dias = calcularDiasHastaCierre(g.fecha_de_recepcion_de);
    if (dias !== null && dias >= 0 && dias <= 7) {
      alertas.push({
        icon: 'clock',
        titulo: `Cierre próximo (${dias === 0 ? 'hoy' : `en ${dias} día(s)`}): ${g.referencia_del_proceso}`,
        detalle: `${g.entidad} — Cierre: ${formatDateBogota(g.fecha_de_recepcion_de, { includeTime: true })}`
      });
    }
    if (g._fechaRecordatorio) {
      const diff = calcularDiasHastaCierre(`${g._fechaRecordatorio}T23:59:59-05:00`);
      if (diff !== null && diff >= 0 && diff <= 5) {
        alertas.push({
          icon: 'pin',
          titulo: `Recordatorio interno (${g._fechaRecordatorio}): ${g.referencia_del_proceso}`,
          detalle: g._notaSeguimiento || g.entidad
        });
      }
    }
  });
  return alertas;
}

export function abrirModalNotificaciones() {
  const alertas = obtenerAlertasActivas();
  const body = document.getElementById('notifModalBody');
  body.textContent = '';

  if (alertas.length === 0) {
    body.appendChild(el('p', { className: 'box-card-desc', text: 'Sin alertas pendientes.' }));
  } else {
    alertas.forEach(a => {
      body.appendChild(
        el('div', { className: 'box-card', style: { padding: '12px', marginBottom: '10px', gap: '4px' } },
          el('div', { style: { fontWeight: '700', color: 'var(--sage-900)', display: 'flex', alignItems: 'center', gap: '6px' } },
            svgUse(a.icon || 'bell', { width: 15, height: 15 }),
            document.createTextNode(a.titulo)
          ),
          el('div', { className: 'box-card-desc', text: a.detalle })
        )
      );
    });
  }
  document.getElementById('notifModal').showModal();
}
