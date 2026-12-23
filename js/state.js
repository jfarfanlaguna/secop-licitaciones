/* ==========================================================================
   js/state.js — Estado mutable compartido (Capa 0 · depende solo de catalogs.js)
   ========================================================================== */

import { DEFAULT_PRESETS } from './catalogs.js?v=15';

export const state = {
  guardadosMap: {},
  starredMap: {},
  trashMap: {},
  presetsList: DEFAULT_PRESETS.map(p => ({ ...p })),
  carpetasList: [],
  authState: {
    uid: null,
    displayName: '',
    isAdmin: false,
    isPrimaryAdmin: false,
    hasActiveSub: true,
    accessResolved: false
  },
  vistaActual: 'todos',
  itemPendienteCarpeta: null,
  bulkCarpetaMode: false,
  folderModalInitialSnapshot: '',
  selectedKeys: new Set(),
  renderedItemsByScope: {
    todos: new Map(),
    perfiles: new Map()
  },
  todosState: {
    items: [],
    page: 0,
    hasNext: false,
    hasSearched: false,
    sort: { field: 'fecha_de_publicacion_del', dir: 'desc' },
    loading: false
  },
  perfilState: {
    activeId: null,
    items: [],
    page: 0,
    hasNext: false,
    sort: { field: 'fecha_de_publicacion_del', dir: 'desc' },
    loading: false
  },
  wizardStep: 1,
  editingPresetId: null,
  wizardSelectedUnspsc: new Set(),
  crmSaveTimers: {}
};

export function resetStateOnSignOut() {
  state.authState = {
    uid: null,
    displayName: '',
    isAdmin: false,
    isPrimaryAdmin: false,
    hasActiveSub: true,
    accessResolved: false
  };
  state.guardadosMap = {};
  state.starredMap = {};
  state.trashMap = {};
  state.carpetasList = [];
  state.presetsList = DEFAULT_PRESETS.map(p => ({ ...p }));
  state.perfilState.activeId = null;
  state.perfilState.items = [];
  state.perfilState.page = 0;
  state.perfilState.hasNext = false;
  state.todosState.items = [];
  state.todosState.page = 0;
  state.todosState.hasNext = false;
  state.todosState.hasSearched = false;
  state.selectedKeys.clear();
  state.renderedItemsByScope.todos.clear();
  state.renderedItemsByScope.perfiles.clear();
  state.itemPendienteCarpeta = null;
  state.bulkCarpetaMode = false;
  state.folderModalInitialSnapshot = '';
  state.wizardStep = 1;
  state.editingPresetId = null;
  state.wizardSelectedUnspsc.clear();
  Object.keys(state.crmSaveTimers).forEach(k => {
    clearTimeout(state.crmSaveTimers[k]);
    delete state.crmSaveTimers[k];
  });
}
