/* ==========================================================================
   js/wizard.js — Asistente de 5 pasos para creación y edición de perfiles
   (Capa 2 · sin dependencia de app.js ni acceso directo a FirebaseBridge)
   ========================================================================== */

import { el, formatCop } from './security.js?v=12';
import { ECONOMIC_CATEGORIES } from './catalogs.js?v=12';
import { state } from './state.js?v=12';

export function construirActividadesWizard() {
  const grid = document.getElementById('wizardActivityGrid');
  if (!grid) return;
  grid.textContent = '';

  const frag = document.createDocumentFragment();
  ECONOMIC_CATEGORIES.forEach(cat => {
    const catDiv = el('div', {
      className: 'activity-cat',
      id: `actCat-${cat.id}`,
      dataset: { catName: cat.name.toLowerCase() }
    });

    const headChk = el('input', {
      type: 'checkbox',
      id: `chkCat-${cat.id}`,
      'aria-label': `Seleccionar categoría ${cat.name}`,
      onChange: e => toggleCategoriaWizard(cat.id, e.target.checked)
    });

    const toggleBtn = el('button', {
      type: 'button',
      className: 'activity-pill-btn',
      onClick: () => catDiv.classList.toggle('open')
    }, el('span', { text: cat.name }), el('span', { 'aria-hidden': 'true', text: '⌄' }));

    const subList = el('div', { className: 'activity-sublist' },
      ...cat.items.map(it =>
        el('label', {
          className: 'activity-sub-item',
          dataset: { search: `${it.label} ${it.unspsc}`.toLowerCase() }
        },
        el('span', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
          el('input', {
            type: 'checkbox',
            className: 'wiz-unspsc-chk',
            value: it.unspsc,
            dataset: { cat: cat.id },
            onChange: syncUnspscDesdeWizard
          }),
          el('span', { text: it.label })
        ),
        el('code', { text: it.unspsc })
        )
      )
    );

    catDiv.appendChild(el('div', { className: 'activity-cat-head' }, headChk, toggleBtn));
    catDiv.appendChild(subList);
    frag.appendChild(catDiv);
  });

  grid.appendChild(frag);
}

export function filtrarActividadesWizard() {
  const q = (document.getElementById('wizSearchAct').value || '').trim().toLowerCase();
  document.querySelectorAll('.activity-cat').forEach(catEl => {
    const items = catEl.querySelectorAll('.activity-sub-item');
    let anyMatch = !q || (catEl.dataset.catName || '').includes(q);
    items.forEach(itemEl => {
      const match = !q || (itemEl.dataset.search || '').includes(q);
      itemEl.style.display = match ? 'flex' : 'none';
      if (match) anyMatch = true;
    });
    catEl.style.display = anyMatch ? 'block' : 'none';
    if (q && anyMatch) catEl.classList.add('open');
  });
}

export function toggleCategoriaWizard(catId, checked) {
  document.querySelectorAll(`.wiz-unspsc-chk[data-cat="${catId}"]`).forEach(chk => { chk.checked = checked; });
  syncUnspscDesdeWizard();
}

export function syncUnspscDesdeWizard() {
  state.wizardSelectedUnspsc.clear();
  document.querySelectorAll('.wiz-unspsc-chk:checked').forEach(chk => state.wizardSelectedUnspsc.add(chk.value));
  ECONOMIC_CATEGORIES.forEach(cat => {
    const all = Array.from(document.querySelectorAll(`.wiz-unspsc-chk[data-cat="${cat.id}"]`));
    const checked = all.filter(c => c.checked).length;
    const head = document.getElementById(`chkCat-${cat.id}`);
    if (head) {
      head.checked = checked > 0 && checked === all.length;
      head.indeterminate = checked > 0 && checked < all.length;
    }
  });
  actualizarResumenWizard();
}

export function iniciarNuevoPerfilWizard({ onSwitchView } = {}) {
  if (state.vistaActual !== 'perfiles') onSwitchView?.('perfiles');
  state.editingPresetId = null;
  document.getElementById('wizardTitle').textContent = 'Crear perfil de negocio';
  limpiarFormularioPreset();
  document.getElementById('perfilWizardCard').hidden = false;
  irPasoWizard(1);
}

export function editarPerfilWizard(id, { onSwitchView } = {}) {
  const p = state.presetsList.find(x => x.id === id);
  if (!p) return;
  if (state.vistaActual !== 'perfiles') onSwitchView?.('perfiles');
  state.editingPresetId = p.id;
  document.getElementById('wizardTitle').textContent = `Editar perfil: ${p.nombre}`;
  limpiarFormularioPreset();

  const codes = (p.unspsc || '').split(',').map(c => c.trim()).filter(Boolean);
  const manualCodes = [];
  codes.forEach(code => {
    const chk = Array.from(document.querySelectorAll('.wiz-unspsc-chk')).find(elChk => elChk.value === code);
    if (chk) chk.checked = true;
    else manualCodes.push(code);
  });
  syncUnspscDesdeWizard();

  document.getElementById('cfgUnspsc').value = manualCodes.join(', ');
  document.getElementById('cfgQuery').value = p.query || '';
  document.getElementById('cfgModalidad').value = p.modalidad || 'TODAS';
  document.getElementById('cfgTipo').value = p.tipo || '';
  document.getElementById('cfgDepto').value = p.depto || '';
  document.getElementById('cfgCiudad').value = p.ciudad || '';
  document.getElementById('cfgMinPrice').value = p.minPrice || '';
  document.getElementById('cfgMaxPrice').value = p.maxPrice || '';
  document.getElementById('cfgNombre').value = p.nombre || '';
  document.getElementById('cfgDescripcion').value = p.descripcion || '';
  document.getElementById('cfgFecha').value = p.fecha || '30';
  document.getElementById('cfgFija').checked = Boolean(p.fija);

  const wiz = document.getElementById('perfilWizardCard');
  wiz.hidden = false;
  irPasoWizard(1);
  wiz.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function cerrarWizardPerfil() {
  document.getElementById('perfilWizardCard').hidden = true;
  state.editingPresetId = null;
}

export function irPasoWizard(step) {
  state.wizardStep = Math.max(1, Math.min(5, step));
  for (let i = 1; i <= 5; i++) {
    const pane = document.getElementById(`wizardStep-${i}`);
    const node = document.getElementById(`stepNode-${i}`);
    if (pane) pane.classList.toggle('active', i === state.wizardStep);
    if (node) {
      node.classList.toggle('active', i === state.wizardStep);
      node.classList.toggle('done', i < state.wizardStep);
    }
  }
  document.getElementById('btnWizPrev').hidden = state.wizardStep <= 1;
  document.getElementById('btnWizNext').hidden = state.wizardStep >= 5;
  document.getElementById('btnWizSave').hidden = state.wizardStep !== 5;
  if (state.wizardStep === 5) actualizarResumenWizard();
}

export function obtenerUnspscCombinadoWizard() {
  const manual = (document.getElementById('cfgUnspsc').value || '')
    .split(',').map(c => c.trim()).filter(Boolean);
  return Array.from(new Set([...state.wizardSelectedUnspsc, ...manual])).join(', ');
}

export function actualizarResumenWizard() {
  const box = document.getElementById('wizardSummaryPreview');
  if (!box) return;
  box.textContent = '';

  const unspsc = obtenerUnspscCombinadoWizard();
  const depto = document.getElementById('cfgDepto').value || 'Toda Colombia';
  const ciudad = document.getElementById('cfgCiudad').value.trim();
  const minP = document.getElementById('cfgMinPrice').value;
  const maxP = document.getElementById('cfgMaxPrice').value;

  const lines = [
    `Modalidad: ${document.getElementById('cfgModalidad').value}`,
    `Ubicación: ${ciudad ? `${ciudad}, ${depto}` : depto}`,
    `Actividades / UNSPSC: ${unspsc || 'Todas las actividades'}`,
    `Rango cuantía: ${minP ? formatCop(minP) : '$0'} — ${maxP ? formatCop(maxP) : 'Sin límite superior'}`
  ];

  box.appendChild(el('strong', { text: 'Resumen del perfil:' }));
  const ul = el('ul', { style: { margin: '6px 0 0', paddingLeft: '18px' } },
    ...lines.map(line => el('li', { text: line }))
  );
  box.appendChild(ul);
}

export function limpiarFormularioPreset() {
  document.querySelectorAll('.wiz-unspsc-chk').forEach(c => { c.checked = false; });
  syncUnspscDesdeWizard();
  document.getElementById('wizSearchAct').value = '';
  filtrarActividadesWizard();
  document.getElementById('cfgNombre').value = '';
  document.getElementById('cfgDescripcion').value = '';
  document.getElementById('cfgUnspsc').value = '';
  document.getElementById('cfgQuery').value = '';
  document.getElementById('cfgDepto').value = '';
  document.getElementById('cfgCiudad').value = '';
  document.getElementById('cfgModalidad').value = 'TODAS';
  document.getElementById('cfgTipo').value = '';
  document.getElementById('cfgMinPrice').value = '';
  document.getElementById('cfgMaxPrice').value = '';
  document.getElementById('cfgFecha').value = '30';
  document.getElementById('cfgFija').checked = false;
}

/**
 * Lee y valida el borrador del perfil desde el formulario del asistente.
 * No escribe en Firestore; devuelve el objeto listo para que app.js lo persista.
 */
export function readWizardProfileDraft() {
  const nombre = document.getElementById('cfgNombre').value.trim();
  if (!nombre) {
    return {
      valid: false,
      error: 'Ingresa un nombre para tu perfil en el paso 5.',
      focusStep: 5,
      focusId: 'cfgNombre'
    };
  }

  const editingId = state.editingPresetId;
  return {
    valid: true,
    editingId,
    draft: {
      id: editingId || `preset_${Date.now()}`,
      nombre,
      descripcion: document.getElementById('cfgDescripcion').value.trim(),
      unspsc: obtenerUnspscCombinadoWizard(),
      query: document.getElementById('cfgQuery').value.trim(),
      portals: ['S2', 'S1'],
      depto: document.getElementById('cfgDepto').value,
      ciudad: document.getElementById('cfgCiudad').value.trim(),
      modalidad: document.getElementById('cfgModalidad').value,
      tipo: document.getElementById('cfgTipo').value,
      minPrice: document.getElementById('cfgMinPrice').value.trim(),
      maxPrice: document.getElementById('cfgMaxPrice').value.trim(),
      fecha: document.getElementById('cfgFecha').value,
      fija: document.getElementById('cfgFija').checked
    }
  };
}
