/* ==========================================================================
   js/backup.js — Exportación e importación validada de respaldos JSON
   (Capa 2 · sin dependencia de app.js ni acceso directo a FirebaseBridge)
   ========================================================================== */

import { getBogotaDateISO } from './security.js?v=16';
import { state } from './state.js?v=16';

function stripInternalDocIdMap(map) {
  const clean = {};
  Object.entries(map || {}).forEach(([k, v]) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const { _docId, ...rest } = v;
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
    version: 5,
    fecha: new Date().toISOString(),
    guardados: stripInternalDocIdMap(state.guardadosMap),
    favoritos: state.starredMap,
    papelera: stripInternalDocIdMap(state.trashMap),
    carpetas: state.carpetasList,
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
  showToast?.('Respaldo JSON descargado.');
}

export async function importarRespaldoJSON(
  event,
  { ensureSignedIn, onCommitImport, onRefreshAll, showToast } = {}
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
    const prevStarred = { ...state.starredMap };
    const prevTrash = { ...state.trashMap };
    const prevCarpetas = [...state.carpetasList];
    const prevPresets = [...state.presetsList];

    try {
      const data = JSON.parse(String(e.target.result || ''));
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Estructura JSON inválida.');
      }

      const trackedEntries = [];
      if (data.guardados && typeof data.guardados === 'object' && !Array.isArray(data.guardados)) {
        Object.entries(data.guardados).forEach(([k, v]) => {
          if (typeof k === 'string' && k.trim() && v && typeof v === 'object' && !Array.isArray(v)) {
            trackedEntries.push([k.trim().slice(0, 200), v]);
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
            trashEntries.push([k.trim().slice(0, 200), v]);
          }
        });
      }
      if (trashEntries.length > 300) {
        throw new Error('El respaldo supera el límite de 300 procesos en papelera.');
      }

      const folderSet = new Set(state.carpetasList);
      if (Array.isArray(data.carpetas)) {
        data.carpetas.forEach(c => {
          if (typeof c === 'string' && c.trim()) folderSet.add(c.trim().slice(0, 100));
        });
      }
      const nextFolders = Array.from(folderSet);
      if (nextFolders.length > 100) {
        throw new Error('El respaldo supera el límite de 100 carpetas.');
      }

      const starredSet = new Set(Object.keys(state.starredMap));
      if (data.favoritos && typeof data.favoritos === 'object' && !Array.isArray(data.favoritos)) {
        Object.entries(data.favoritos).forEach(([k, v]) => {
          if (v && typeof k === 'string' && k.trim()) starredSet.add(k.trim().slice(0, 200));
        });
      }
      const nextStarredKeys = Array.from(starredSet);
      if (nextStarredKeys.length > 500) {
        throw new Error('El respaldo supera el límite de 500 favoritos.');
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

      // Aplicar optimistamente en memoria antes del batch
      trackedEntries.forEach(([k, v]) => { state.guardadosMap[k] = v; });
      trashEntries.forEach(([k, v]) => { state.trashMap[k] = v; });
      state.carpetasList = nextFolders;
      nextStarredKeys.forEach(k => { state.starredMap[k] = true; });
      if (nextProfiles.length > 0) state.presetsList = nextProfiles;

      await onCommitImport?.(uid, {
        trackedEntries,
        trashEntries,
        folderNames: nextFolders,
        starredKeys: nextStarredKeys,
        profiles: nextProfiles,
        obsoleteProfileIds
      });

      onRefreshAll?.();
      showToast?.('Respaldo validado y restaurado en tu cuenta.');
    } catch (err) {
      state.guardadosMap = prevGuardados;
      state.starredMap = prevStarred;
      state.trashMap = prevTrash;
      state.carpetasList = prevCarpetas;
      state.presetsList = prevPresets;
      onRefreshAll?.();
      showToast?.(err?.message || 'El archivo seleccionado no es un respaldo JSON válido.', 'error');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}
