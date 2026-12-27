/* ==========================================================================
   js/backup.js — Exportación e importación validada de respaldos JSON
   (Capa 2 · sin dependencia de app.js ni acceso directo a FirebaseBridge)
   ========================================================================== */

import { getBogotaDateISO, LAST_BACKUP_AT_KEY } from './security.js?v=19';
import { state } from './state.js?v=19';

function stripInternalFieldsMap(map) {
  const clean = {};
  Object.entries(map || {}).forEach(([k, v]) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const { _docId, _carpeta, carpeta, ...rest } = v;
      clean[k] = rest;
    }
  });
  return clean;
}

function stripInternalDocIdList(list) {
  return (Array.isArray(list) ? list : []).map(item => {
    if (!item || typeof item !== 'object') return item;
    const { _docId, ...rest } = item;
    return rest;
  });
}

export function exportarRespaldoJSON({ showToast } = {}) {
  const payload = {
    version: 6,
    fecha: new Date().toISOString(),
    guardados: stripInternalFieldsMap(state.guardadosMap),
    papelera: stripInternalFieldsMap(state.trashMap),
    perfiles: stripInternalDocIdList(state.presetsList)
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Respaldo_SECOP_Licitaciones_${getBogotaDateISO()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  try {
    window.localStorage.setItem(LAST_BACKUP_AT_KEY, new Date().toISOString());
  } catch { /* noop */ }
  showToast?.('Respaldo JSON descargado.');
}

export async function importarRespaldoJSON(
  event,
  { ensureSignedIn, onCommitImport, onRefreshAll, confirmAction, showToast } = {}
) {
  const file = event.target.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    showToast?.('El archivo excede el límite permitido de 5 MB.', 'error');
    event.target.value = '';
    return;
  }
  const uid = await ensureSignedIn?.();
  if (!uid) {
    event.target.value = '';
    return;
  }

  const reader = new FileReader();
  reader.onload = async e => {
    const prevGuardados = { ...state.guardadosMap };
    const prevTrash = { ...state.trashMap };
    const prevPresets = [...state.presetsList];

    try {
      const data = JSON.parse(String(e.target.result || ''));
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Estructura JSON inválida.');
      }

      // Compatibilidad retroactiva: campos legados (data.carpetas, data.favoritos, _carpeta) se descartan silenciosamente.
      const trackedEntries = [];
      if (data.guardados && typeof data.guardados === 'object' && !Array.isArray(data.guardados)) {
        Object.entries(data.guardados).forEach(([k, v]) => {
          if (typeof k === 'string' && k.trim() && v && typeof v === 'object' && !Array.isArray(v)) {
            const { _carpeta, carpeta, _docId, ...cleanTracked } = v;
            trackedEntries.push([k.trim().slice(0, 200), cleanTracked]);
          }
        });
      }
      if (trackedEntries.length > 500) {
        throw new Error('El respaldo supera el límite de 500 seguimientos.');
      }

      const trashEntries = [];
      if (data.papelera && typeof data.papelera === 'object' && !Array.isArray(data.papelera)) {
        Object.entries(data.papelera).forEach(([k, v]) => {
          if (typeof k === 'string' && k.trim() && v && typeof v === 'object' && !Array.isArray(v)) {
            const { _docId, ...cleanTrash } = v;
            trashEntries.push([k.trim().slice(0, 200), cleanTrash]);
          }
        });
      }
      if (trashEntries.length > 300) {
        throw new Error('El respaldo supera el límite de 300 procesos en papelera.');
      }

      let nextProfiles = [];
      let obsoleteProfileIds = [];
      if (Array.isArray(data.perfiles)) {
        nextProfiles = data.perfiles
          .filter(p => p && typeof p === 'object' && typeof p.nombre === 'string' && p.nombre.trim())
          .map((p, idx) => ({
            ...p,
            id: typeof p.id === 'string' && p.id.trim() ? p.id.trim().slice(0, 80) : `imp_${Date.now()}_${idx}`,
            nombre: p.nombre.trim().slice(0, 120)
          }));
        if (nextProfiles.length > 100) {
          throw new Error('El respaldo supera el límite de 100 perfiles.');
        }
        if (nextProfiles.length > 0) {
          const importedIds = new Set(nextProfiles.map(p => p.id));
          obsoleteProfileIds = prevPresets
            .filter(existing => existing && existing.id && !importedIds.has(existing.id))
            .map(existing => existing.id);
        }
      }

      if (typeof confirmAction === 'function') {
        const summary = `${trackedEntries.length} seguimiento(s), ${nextProfiles.length} perfil(es) y ${trashEntries.length} proceso(s) en papelera`;
        const detail = obsoleteProfileIds.length > 0
          ? `Esta acción sobrescribirá los registros coincidentes y eliminará ${obsoleteProfileIds.length} perfil(es) que no aparecen en el archivo.`
          : 'Los registros coincidentes en tu cuenta se actualizarán con el contenido del archivo.';
        const confirmed = await confirmAction({
          title: 'Importar respaldo JSON',
          message: `¿Deseas importar ${summary}?`,
          detail,
          confirmText: 'Importar respaldo',
          danger: true
        });
        if (!confirmed) {
          showToast?.('Importación cancelada.');
          return;
        }
      }

      // Aplicar optimistamente en memoria antes del batch
      trackedEntries.forEach(([k, v]) => { state.guardadosMap[k] = v; });
      trashEntries.forEach(([k, v]) => { state.trashMap[k] = v; });
      if (nextProfiles.length > 0) state.presetsList = nextProfiles;

      await onCommitImport?.(uid, {
        trackedEntries,
        trashEntries,
        profiles: nextProfiles,
        obsoleteProfileIds
      });

      onRefreshAll?.();
      showToast?.('Respaldo validado y restaurado en tu cuenta.');
    } catch (err) {
      state.guardadosMap = prevGuardados;
      state.trashMap = prevTrash;
      state.presetsList = prevPresets;
      onRefreshAll?.();
      showToast?.(err?.message || 'El archivo seleccionado no es un respaldo JSON válido.', 'error');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}
