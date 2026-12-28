/* ==========================================================================
   app.js — Orquestador principal modular (Capa 3 · ES Module · 0 inline handlers)
   - Puente Firebase Auth/Firestore, navegación, filtros, consultas y CRUD con rollback
   - Renderizado tabular, CRM, asistente de perfiles y respaldos delegados a js/*
   - Construcción DOM segura (sin innerHTML no sanitizado)
   ========================================================================== */

import {
  el,
  svgUse,
  formatDateShort,
  formatDateBogota,
  formatCop,
  formatCopCompact,
  getBogotaDateISO,
  validatePriceRange,
  POLICY_VERSION,
  hasAcceptedPolicyVersion,
  recordPolicyConsent,
  LAST_BACKUP_AT_KEY,
  BACKUP_FIRST_DATA_KEY,
  BACKUP_DISMISS_AT_KEY,
  shouldShowBackupReminder
} from './js/security.js?v=20';

import {
  fetchContractsPage,
  fetchLandingLivePreview,
  fetchTrackedUpdates,
  mergeTrackedRecord,
  clearApiCache,
  obtenerClaveUnica,
  obtenerIdDetalle,
  extraerEnlace,
  clasificarEstado
} from './js/secop-api.js?v=20';

import {
  applySiteConfigToDOM,
  mergeSiteConfig,
  setCurrentAdminEmails,
  setBillingPeriod,
  openLegalModal,
  populateAdminForm,
  updateAdminAnnualPreview,
  readAdminFormPayload,
  renderAdminFormErrors,
  clearAdminFormErrors,
  isAdminFormDirty,
  resetAdminDirtyState,
  initLandingInteractions,
  getSiteConfig
} from './js/site-config.js?v=20';

import {
  MUNICIPIOS_POR_DEPTO,
  DEFAULT_PRESETS,
  VIEW_TITLES,
  portalLabel
} from './js/catalogs.js?v=20';

import { state, resetStateOnSignOut } from './js/state.js?v=20';

import {
  syncScopeLayoutContainers,
  renderSkeletonState,
  renderErrorState,
  updatePaginationUI,
  renderActiveFiltersChips,
  getFilteredAndSorted,
  renderTableDOM,
  bindTableDelegation
} from './js/render-table.js?v=20';

import {
  renderCardsDOM,
  renderKanbanSeguimientos,
  renderPapelera,
  abrirAnalisisEntidad,
  abrirAnalisisUbicacion,
  obtenerAlertasActivas,
  abrirModalNotificaciones
} from './js/render-crm.js?v=20';

import {
  construirActividadesWizard,
  filtrarActividadesWizard,
  iniciarNuevoPerfilWizard,
  editarPerfilWizard,
  cerrarWizardPerfil,
  irPasoWizard,
  readWizardProfileDraft
} from './js/wizard.js?v=20';

import {
  exportarRespaldoJSON,
  importarRespaldoJSON
} from './js/backup.js?v=20';

/* ==========================================================================
   ESTADO INTERNO DEL ORQUESTADOR
   ========================================================================== */
let firebaseSubscribed = false;
let pendingAdminOpen = false;
let detailModuleRef = null;
let landingPreviewLoaded = false;
let listenerPermDeniedNotified = false;
const scopeRequestTokens = { todos: 0, perfiles: 0 };
const scopeActiveQuerySig = { todos: '', perfiles: '' };

function summarizeFirestorePath(path) {
  const clean = String(path || '').replace(/^\/+|\/+$/g, '');
  if (!clean) return 'firestore';
  const parts = clean.split('/');
  if (parts[0] === 'users') {
    return parts[2] || 'users';
  }
  if (parts[0] === 'siteConfig') {
    return parts[1] ? `siteConfig/${parts[1]}` : 'siteConfig';
  }
  return parts[0] || 'firestore';
}

function formatFirestoreActionError(err, fallbackMsg) {
  if (err && err.code === 'permission-denied') {
    const op = err.operationType ? String(err.operationType) : 'write';
    const col = summarizeFirestorePath(err.path);
    return `Permiso denegado en Firestore [${op} · ${col}]. Verifica que firestore.rules esté publicado en secop-licitaciones-db.`;
  }
  return fallbackMsg;
}

/* ==========================================================================
   UTILIDADES GENERALES (DEBOUNCE, TOASTS, ANUNCIOS ACCESIBLES)
   ========================================================================== */
function debounce(fn, waitMs = 350) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), waitMs);
  };
}

function announceSR(msg) {
  const live = document.getElementById('srStatus');
  if (!live) return;
  live.textContent = '';
  requestAnimationFrame(() => {
    live.textContent = msg;
  });
}

function showToast(msg, type = 'ok') {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const toast = el('div', {
    className: `toast${type === 'warn' ? ' warn' : type === 'error' ? ' error' : ''}`,
    text: msg
  });
  stack.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 220);
  }, 3400);
}

/* ==========================================================================
   ADAPTADORES DE CALLBACKS PARA MÓDULOS UI (CAPA 2)
   ========================================================================== */
function getChipActions() {
  return {
    getTodosFiltros,
    onDepartamentoChange,
    onClearMunicipio: limpiarMunicipioUI,
    onRequery: scope => ejecutarConsultaScope(scope),
    onClearAll: scope => (scope === 'todos' ? limpiarFiltrosTodos() : limpiarRefinamientosPerfil())
  };
}

function getCardActions() {
  return {
    onOpenDetail: abrirDetalleContrato,
    onToggleTrack: toggleSeguimiento,
    onShare: compartirProceso,
    onSwitchView: switchView,
    onUpdateCRM: actualizarCRM,
    onToggleChecklist: toggleChecklistItem
  };
}

function getAnalysisActions() {
  return {
    onApplyEntityFilter: (entidad, scope) => {
      if (scope === 'perfiles') {
        document.getElementById('perfilRefEntidad').value = entidad;
        state.perfilState.page = 0;
        ejecutarConsultaScope('perfiles');
      } else {
        document.getElementById('filtroEntidad').value = entidad;
        state.todosState.page = 0;
        ejecutarConsultaScope('todos');
      }
    },
    onApplyLocationFilter: (depto, ciudad, scope) => {
      if (scope === 'perfiles') {
        document.getElementById('perfilRefCiudad').value = ciudad || '';
        state.perfilState.page = 0;
        ejecutarConsultaScope('perfiles');
      } else {
        const sel = document.getElementById('selDepto');
        const match = Array.from(sel.options).find(o => o.value.toUpperCase() === (depto || '').toUpperCase());
        if (match) {
          sel.value = match.value;
          onDepartamentoChange();
          state.todosState.page = 0;
          ejecutarConsultaScope('todos');
        } else {
          document.getElementById('filtroUniversal').value = depto || '';
          state.todosState.page = 0;
          ejecutarConsultaScope('todos');
        }
      }
    }
  };
}

function getTableActions() {
  const analysisActions = getAnalysisActions();
  return {
    onOpenDetail: abrirDetalleContrato,
    onToggleTrack: toggleSeguimiento,
    onShare: compartirProceso,
    onTrash: moverAPapelera,
    onAnalysisEntity: (entidad, scope) => abrirAnalisisEntidad(entidad, scope, analysisActions),
    onAnalysisLoc: (depto, ciudad, scope) => abrirAnalisisUbicacion(depto, ciudad, scope, analysisActions),
    onToggleRowSelection: toggleRowSelection
  };
}

function renderPapeleraUI() {
  renderPapelera({
    onRestoreTrash: restaurarDePapelera
  });
}

/* ==========================================================================
   CONTROL DE PORTADA COMERCIAL VS PLATAFORMA PRIVADA + SUSCRIPCIÓN + ADMIN
   ========================================================================== */
function setAuthGateVisibility(isSignedIn) {
  const requireSub = Boolean(window.FirebaseBridge && window.FirebaseBridge.REQUIRE_ACTIVE_SUB);
  if (isSignedIn && requireSub && !state.authState.accessResolved) {
    // Mantener #authBootLoader visible hasta resolver permisos/suscripción (evita parpadeo de #subGateBanner)
    document.documentElement.setAttribute('data-auth-pending', 'true');
    return;
  }

  document.documentElement.removeAttribute('data-auth-pending');
  const landing = document.getElementById('landingView');
  const shell = document.getElementById('appShell');
  const skip = document.querySelector('.skip-link');
  const subBanner = document.getElementById('subGateBanner');
  const subLink = document.getElementById('subGateContactLink');

  if (landing) landing.hidden = isSignedIn;
  if (shell) shell.hidden = !isSignedIn;
  if (skip) skip.setAttribute('href', isSignedIn ? '#mainContent' : '#mainSkipTarget');
  if (!isSignedIn) cargarPreviewPortada(false);

  const blockedBySub = isSignedIn && requireSub && !state.authState.hasActiveSub && !state.authState.isAdmin;

  if (subBanner) {
    subBanner.hidden = !blockedBySub;
    if (blockedBySub && subLink) {
      const cfg = getSiteConfig();
      subLink.setAttribute('href', `mailto:${cfg.contactEmail || 'lakendew@gmail.com'}?subject=${encodeURIComponent(`Activación de suscripción — ${cfg.brandName}`)}`);
    }
  }

  document.querySelectorAll('.view-section').forEach(sec => {
    if (blockedBySub) {
      sec.classList.remove('active');
    } else if (isSignedIn && sec.id === `view-${state.vistaActual}`) {
      sec.classList.add('active');
    }
  });

  if (!isSignedIn) {
    const cfg = getSiteConfig();
    document.title = `${cfg.brandName || 'LiciDesk'} — Licitaciones de Colombia, bajo control`;
  } else {
    document.title = VIEW_TITLES[state.vistaActual] || 'LiciDesk';
  }
}

function pulseElement(node) {
  if (!node || !node.classList) return;
  node.classList.remove('is-pulsing');
  void node.offsetWidth;
  node.classList.add('is-pulsing');
  setTimeout(() => node.classList.remove('is-pulsing'), 240);
}

function abrirAdminModal() {
  const secCard = document.getElementById('admSecondaryAdminsCard');
  if (secCard) secCard.hidden = !state.authState.isPrimaryAdmin;
  populateAdminForm(getSiteConfig());
  document.getElementById('adminModal')?.showModal();
}

function confirmAction({
  title = 'Confirmar acción',
  message = '¿Deseas continuar?',
  detail = '',
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  danger = true
} = {}) {
  const modal = document.getElementById('confirmModal');
  const titleEl = document.getElementById('confirmModalTitle');
  const msgEl = document.getElementById('confirmModalMsg');
  const detailEl = document.getElementById('confirmModalDetail');
  const btnCancel = document.getElementById('btnCancelConfirmModal');
  const btnClose = document.getElementById('btnCloseConfirmModal');
  const btnAccept = document.getElementById('btnAcceptConfirmModal');

  if (!modal || !titleEl || !msgEl || !btnCancel || !btnAccept) {
    return Promise.resolve(false);
  }
  if (modal.open) modal.close();

  titleEl.textContent = title;
  msgEl.textContent = message;
  if (detailEl) {
    detailEl.textContent = detail || '';
    detailEl.hidden = !detail;
  }
  btnCancel.textContent = cancelText;
  btnAccept.textContent = confirmText;
  btnAccept.classList.toggle('btn-danger', Boolean(danger));
  btnAccept.classList.toggle('btn-primary', !danger);

  return new Promise(resolve => {
    let settled = false;
    const finish = result => {
      if (settled) return;
      settled = true;
      btnAccept.removeEventListener('click', onAccept);
      btnCancel.removeEventListener('click', onCancel);
      btnClose?.removeEventListener('click', onCancel);
      modal.removeEventListener('cancel', onNativeCancel);
      modal.removeEventListener('close', onClose);
      if (modal.open) modal.close();
      resolve(result);
    };
    const onAccept = () => finish(true);
    const onCancel = () => finish(false);
    const onNativeCancel = e => {
      e.preventDefault();
      finish(false);
    };
    const onClose = () => finish(false);

    btnAccept.addEventListener('click', onAccept);
    btnCancel.addEventListener('click', onCancel);
    btnClose?.addEventListener('click', onCancel);
    modal.addEventListener('cancel', onNativeCancel);
    modal.addEventListener('close', onClose);
    modal.showModal();
    btnCancel.focus();
  });
}

async function intentarCerrarAdminModal() {
  const modal = document.getElementById('adminModal');
  if (!modal || !modal.open) return;
  if (isAdminFormDirty()) {
    const ok = await confirmAction({
      title: 'Cambios sin guardar',
      message: 'Tienes cambios sin guardar en el panel de administración. ¿Deseas cerrar y descartarlos?',
      confirmText: 'Descartar cambios',
      cancelText: 'Seguir editando',
      danger: true
    });
    if (!ok) return;
  }
  clearAdminFormErrors();
  modal.close();
}

async function verificarAdminSecundarioSiAplica() {
  if (state.authState.isAdmin) return true;
  if (!window.FirebaseBridge || typeof window.FirebaseBridge.verifySecondaryAdminAccess !== 'function') {
    return false;
  }
  const sec = await window.FirebaseBridge.verifySecondaryAdminAccess();
  if (sec && sec.isAdmin) {
    state.authState.isAdmin = true;
    // Mantener isPrimaryAdmin intacto (false) para que #admSecondaryAdminsCard siga oculto
    setCurrentAdminEmails(sec.adminEmails || []);
    aplicarDatosUsuarioUI();
    return true;
  }
  return false;
}

async function solicitarAccesoAdmin() {
  if (!state.authState.uid) {
    pendingAdminOpen = true;
    showToast('Inicia sesión con tu cuenta de Google administradora.');
    await iniciarSesionGoogle();
    return;
  }
  if (!state.authState.isAdmin) {
    const granted = await verificarAdminSecundarioSiAplica();
    if (!granted) {
      showToast('Acceso reservado únicamente para administradores autorizados.', 'warn');
      return;
    }
  }
  abrirAdminModal();
}

async function guardarConfigAdmin() {
  if (!state.authState.uid || !state.authState.isAdmin) {
    showToast('No tienes permisos de administrador.', 'error');
    return;
  }

  const parsed = readAdminFormPayload();
  if (!parsed.ok) {
    renderAdminFormErrors(parsed.errors);
    showToast('Corrige los errores señalados antes de guardar.', 'warn');
    return;
  }
  clearAdminFormErrors();

  const btn = document.getElementById('btnSaveAdminConfig');
  if (btn) btn.disabled = true;

  try {
    await window.FirebaseBridge.saveSiteConfig(state.authState.uid, parsed.siteConfig);
    if (state.authState.isPrimaryAdmin) {
      await window.FirebaseBridge.saveAdminEmails(state.authState.uid, parsed.adminEmails);
      setCurrentAdminEmails(parsed.adminEmails);
    }
    mergeSiteConfig(parsed.siteConfig);
    resetAdminDirtyState();
    document.getElementById('adminModal')?.close();
    showToast('Cambios publicados en tiempo real.');
  } catch (err) {
    console.error(err);
    renderAdminFormErrors([err && err.message ? err.message : 'No se pudieron guardar los cambios en Firestore.']);
    showToast('No se pudieron guardar los cambios en Firestore.', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ==========================================================================
   FIREBASE AUTH & FIRESTORE BRIDGE
   ========================================================================== */
window.__onFirebaseAuthFallback = (url, code) => {
  const modal = document.getElementById('authFallbackModal');
  const link = document.getElementById('authFallbackLink');
  const msg = document.getElementById('authFallbackMsg');
  if (link) link.href = url;
  if (msg) {
    msg.textContent = code === 'auth/unauthorized-domain'
      ? 'Si acabas de activar el inicio de sesión, espera unos segundos y vuelve a intentar o abre la página en una nueva pestaña.'
      : 'Abre la página directamente en el navegador para completar el acceso con tu cuenta de Google.';
  }
  if (modal && !modal.open) modal.showModal();
};

function conectarFirebaseBridge() {
  if (firebaseSubscribed || !window.FirebaseBridge) return;
  firebaseSubscribed = true;

  if (typeof window.FirebaseBridge.loadSiteConfig === 'function') {
    window.FirebaseBridge.loadSiteConfig(remote => mergeSiteConfig(remote));
  }

  window.FirebaseBridge.subscribeAuth({
    onSignedIn({ uid, displayName, isAdmin, isPrimaryAdmin, adminEmails, hasActiveSub }) {
      const wasSignedIn = Boolean(state.authState.uid);
      state.authState = {
        uid,
        displayName,
        isAdmin: Boolean(isAdmin),
        isPrimaryAdmin: Boolean(isPrimaryAdmin),
        hasActiveSub: hasActiveSub !== false,
        accessResolved: false
      };
      setCurrentAdminEmails(adminEmails || []);
      aplicarDatosUsuarioUI();
      setAuthGateVisibility(true);
      if (!wasSignedIn) showToast(`Bienvenido, ${displayName}`);
      handleHashRoute();
    },
    async onAccessResolved({ isAdmin, isPrimaryAdmin, adminEmails, hasActiveSub }) {
      state.authState.isAdmin = Boolean(isAdmin);
      state.authState.isPrimaryAdmin = Boolean(isPrimaryAdmin);
      state.authState.hasActiveSub = hasActiveSub !== false;
      state.authState.accessResolved = true;
      setCurrentAdminEmails(adminEmails || []);
      aplicarDatosUsuarioUI();
      setAuthGateVisibility(true);

      if (pendingAdminOpen) {
        pendingAdminOpen = false;
        if (!state.authState.isAdmin) {
          await verificarAdminSecundarioSiAplica();
        }
        if (state.authState.isAdmin) {
          abrirAdminModal();
        } else {
          showToast('Esta cuenta de Google no tiene permisos de administrador.', 'warn');
        }
      }
    },
    onSessionDisplaced() {
      showToast('Tu sesión se cerró porque se inició sesión en otro dispositivo. Solo se permite un dispositivo activo a la vez.', 'warn');
    },
    onListenerError(code, path) {
      if (code === 'permission-denied' && !listenerPermDeniedNotified) {
        listenerPermDeniedNotified = true;
        const col = summarizeFirestorePath(path);
        showToast(`Permiso denegado en Firestore [list · ${col}]. Verifica que firestore.rules esté publicado en secop-licitaciones-db.`, 'error');
      }
    },
    onSignedOut() {
      pendingAdminOpen = false;
      listenerPermDeniedNotified = false;
      resetStateOnSignOut();
      setCurrentAdminEmails([]);
      aplicarDatosUsuarioUI();
      setAuthGateVisibility(false);
      refrescarTodasLasVistas();
    },
    onTracked(map) {
      state.guardadosMap = map || {};
      refrescarTodasLasVistas();
      if (detailModuleRef && typeof detailModuleRef.getCurrentDetailContext === 'function') {
        const ctx = detailModuleRef.getCurrentDetailContext();
        if (ctx) {
          const clave = obtenerClaveUnica({ _portal: ctx.portal, id_del_proceso: ctx.id });
          detailModuleRef.syncOpenDetailTrackedState(clave, state.guardadosMap[clave] || null);
        }
      }
    },
    onProfiles(list) {
      state.presetsList = Array.isArray(list) && list.length > 0
        ? list
        : DEFAULT_PRESETS.map(p => ({ ...p }));
      renderizarPerfiles();
      if (state.authState.uid && state.vistaActual === 'perfiles') {
        const stillExists = state.presetsList.some(p => p.id === state.perfilState.activeId);
        if (!stillExists && state.presetsList.length > 0) {
          const def = state.presetsList.find(p => p.fija) || state.presetsList[0];
          seleccionarPerfilEnVista(def.id);
        }
      }
    },
    onTrash(map) {
      state.trashMap = map || {};
      actualizarContadores();
      if (state.vistaActual === 'todos' && state.todosState.hasSearched) renderScopeResults('todos');
      if (state.vistaActual === 'perfiles' && state.perfilState.activeId) renderScopeResults('perfiles');
      if (state.vistaActual === 'papelera') renderPapeleraUI();
    }
  });
}

function refrescarTodasLasVistas() {
  actualizarContadores();
  actualizarRecordatorioRespaldo();
  renderizarPerfiles();
  if (state.vistaActual === 'todos') renderScopeResults('todos');
  if (state.vistaActual === 'perfiles' && state.perfilState.activeId) renderScopeResults('perfiles');
  if (state.vistaActual === 'seguimientos') renderSeguimientos();
  if (state.vistaActual === 'papelera') renderPapeleraUI();
}

function ensurePolicyConsentBeforeLogin() {
  if (hasAcceptedPolicyVersion(window.localStorage, POLICY_VERSION)) {
    return Promise.resolve(true);
  }
  const modal = document.getElementById('consentModal');
  const chk = document.getElementById('chkConsentPolicy');
  const btnAccept = document.getElementById('btnAcceptConsentModal');
  const btnCancel = document.getElementById('btnCancelConsentModal');
  const btnClose = document.getElementById('btnCloseConsentModal');
  if (!modal || !chk || !btnAccept || !btnCancel) {
    return Promise.resolve(true);
  }

  chk.checked = false;
  btnAccept.disabled = true;

  return new Promise(resolve => {
    let settled = false;
    const finish = accepted => {
      if (settled) return;
      settled = true;
      chk.removeEventListener('change', onToggle);
      btnAccept.removeEventListener('click', onAccept);
      btnCancel.removeEventListener('click', onCancel);
      btnClose?.removeEventListener('click', onCancel);
      modal.removeEventListener('cancel', onNativeCancel);
      modal.removeEventListener('close', onClose);
      if (modal.open) modal.close();
      resolve(accepted);
    };
    const onToggle = () => {
      btnAccept.disabled = !chk.checked;
    };
    const onAccept = () => {
      if (!chk.checked) return;
      recordPolicyConsent(window.localStorage, POLICY_VERSION);
      finish(true);
    };
    const onCancel = () => finish(false);
    const onNativeCancel = e => {
      e.preventDefault();
      finish(false);
    };
    const onClose = () => finish(false);

    chk.addEventListener('change', onToggle);
    btnAccept.addEventListener('click', onAccept);
    btnCancel.addEventListener('click', onCancel);
    btnClose?.addEventListener('click', onCancel);
    modal.addEventListener('cancel', onNativeCancel);
    modal.addEventListener('close', onClose);
    modal.showModal();
    chk.focus();
  });
}

async function iniciarSesionGoogle() {
  if (!window.FirebaseBridge) {
    showToast('Cargando acceso con Google, intenta en un segundo...', 'warn');
    return null;
  }
  const consentOk = await ensurePolicyConsentBeforeLogin();
  if (!consentOk) return null;

  try {
    const user = await window.FirebaseBridge.signInWithGoogle();
    return user ? user.uid : null;
  } catch (err) {
    pendingAdminOpen = false;
    if (err && err.code !== 'auth/popup-closed-by-user') {
      showToast('No se pudo completar el inicio de sesión con Google.', 'warn');
    }
    return null;
  }
}

async function cerrarSesionGoogle() {
  if (!window.FirebaseBridge) return;
  try {
    await window.FirebaseBridge.signOutGoogle();
    showToast('Sesión cerrada.');
  } catch {
    showToast('Error al cerrar sesión.', 'error');
  }
}

async function ensureSignedIn() {
  if (state.authState.uid) return state.authState.uid;
  showToast('Ingresa con tu cuenta de Google para continuar.');
  const uid = await iniciarSesionGoogle();
  if (uid) {
    state.authState.uid = uid;
    return uid;
  }
  return null;
}

/* ==========================================================================
   NAVEGACIÓN Y ENRUTAMIENTO POR HASH (#/contrato/{fuente}/{id})
   ========================================================================== */
function switchView(vista) {
  const normalizedVista = vista === 'carpetas' ? 'seguimientos' : vista;
  state.vistaActual = normalizedVista;
  document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.side-item').forEach(b => {
    b.classList.remove('active');
    b.removeAttribute('aria-current');
  });

  const sec = document.getElementById(`view-${normalizedVista}`);
  const nav = document.getElementById(`nav-${normalizedVista}`);
  if (sec) sec.classList.add('active');
  if (nav) {
    nav.classList.add('active');
    nav.setAttribute('aria-current', 'page');
  }

  document.title = VIEW_TITLES[normalizedVista] || 'LiciDesk';

  if (normalizedVista === 'todos') {
    renderScopeResults('todos');
  } else if (normalizedVista === 'perfiles') {
    renderizarPerfiles();
    if (!state.perfilState.activeId && state.presetsList.length > 0) {
      const def = state.presetsList.find(p => p.fija) || state.presetsList[0];
      seleccionarPerfilEnVista(def.id);
    } else if (state.perfilState.activeId) {
      renderScopeResults('perfiles');
    }
  } else if (normalizedVista === 'seguimientos') {
    renderSeguimientos();
  } else if (normalizedVista === 'papelera') {
    renderPapeleraUI();
  } else if (normalizedVista === 'ajustes') {
    aplicarDatosUsuarioUI();
  }
}

/* Enrutamiento de detalle por hash: #/contrato/S2/{id} o #/contrato/S1/{id} */
function parseContractHash() {
  const m = window.location.hash.match(/^#\/contrato\/(S1|S2)\/(.+)$/i);
  if (!m) return null;
  try {
    return {
      portal: m[1].toUpperCase(),
      id: decodeURIComponent(m[2])
    };
  } catch {
    return null;
  }
}

async function abrirDetalleContrato(itemOrRef, { standalone = false } = {}) {
  const portal = itemOrRef._portal || itemOrRef.portal || 'S2';
  const id = itemOrRef.id || obtenerIdDetalle(itemOrRef);
  if (!id) {
    showToast('No se encontró un identificador válido para este proceso.', 'warn');
    return;
  }

  try {
    const mod = await import('./js/detail-modal.js?v=20');
    detailModuleRef = mod;
    await mod.openContractDetail({
      portal,
      id,
      previewItem: itemOrRef.entidad ? itemOrRef : null,
      standalone,
      actions: {
        getTracked: clave => state.guardadosMap[clave] || null,
        onToggleTrack: item => toggleSeguimiento(item),
        onToast: (msg, type) => showToast(msg, type)
      }
    });
  } catch (err) {
    console.error(err);
    showToast('No se pudo cargar la vista de detalle.', 'error');
  }
}

function handleHashRoute() {
  if (!state.authState.uid) return;
  if (/^#\/?carpetas\/?$/i.test(window.location.hash)) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    switchView('seguimientos');
    return;
  }
  const route = parseContractHash();
  if (route) {
    abrirDetalleContrato(route, { standalone: true });
  }
}

/* ==========================================================================
   CONSULTAS DE CONTRATOS (LÍMITE FIJO 50 · SCOPE 'todos' y 'perfiles' · SWR)
   ========================================================================== */
function getTodosFiltros() {
  const unspscRaw = document.getElementById('filtroUnspsc').value.trim();
  return {
    q: document.getElementById('filtroUniversal').value.trim(),
    depto: document.getElementById('selDepto').value.trim(),
    ciudad: obtenerMunicipioSeleccionado(),
    entidad: document.getElementById('filtroEntidad').value.trim(),
    modalidad: document.getElementById('filtroModalidad').value,
    tipoContrato: document.getElementById('filtroTipo').value,
    unspscCodes: unspscRaw ? unspscRaw.split(',').map(c => c.trim()).filter(Boolean) : [],
    minPrice: document.getElementById('filtroMinPrice').value.trim(),
    maxPrice: document.getElementById('filtroMaxPrice').value.trim(),
    diasVentana: document.getElementById('filtroFecha').value || '30',
    fuente: document.getElementById('filtroFuente')?.value || 'ALL',
    estado: document.getElementById('filtroEstado')?.value || '',
    contratista: document.getElementById('filtroContratista')?.value.trim() || ''
  };
}

function getPerfilActivo() {
  return state.presetsList.find(p => p.id === state.perfilState.activeId) || null;
}

function getPerfilFiltros() {
  const p = getPerfilActivo();
  if (!p) return null;

  const refQuery = document.getElementById('perfilSearchInput').value.trim();
  const refEntidad = document.getElementById('perfilRefEntidad').value.trim();
  const refCiudad = document.getElementById('perfilRefCiudad').value.trim();
  const refModalidad = document.getElementById('perfilRefModalidad').value;
  const refFecha = document.getElementById('perfilRefFecha').value;
  const refMin = document.getElementById('perfilRefMinPrice').value.trim();
  const refMax = document.getElementById('perfilRefMaxPrice').value.trim();
  const refEstado = document.getElementById('perfilRefEstado')?.value || '';
  const refContratista = document.getElementById('perfilRefContratista')?.value.trim() || '';

  const mergedQ = [p.query || '', refQuery].filter(Boolean).join(' ').trim();
  const unspscRaw = (p.unspsc || '').trim();

  return {
    q: mergedQ,
    depto: p.depto || '',
    ciudad: refCiudad || p.ciudad || '',
    entidad: refEntidad,
    modalidad: refModalidad || p.modalidad || 'TODAS',
    tipoContrato: p.tipo || '',
    unspscCodes: unspscRaw ? unspscRaw.split(',').map(c => c.trim()).filter(Boolean) : [],
    minPrice: refMin !== '' ? refMin : (p.minPrice || ''),
    maxPrice: refMax !== '' ? refMax : (p.maxPrice || ''),
    diasVentana: refFecha || p.fecha || '30',
    estado: refEstado,
    contratista: refContratista
  };
}

function safeUserApiError(err) {
  const raw = String(err && err.message ? err.message : '');
  if (/429|límite de consultas|demasiadas solicitudes/i.test(raw)) {
    return 'Datos Abiertos está recibiendo muchas consultas. Intenta de nuevo en unos segundos.';
  }
  if (/tardó demasiado|timeout|abort/i.test(raw)) {
    return 'Datos Abiertos tardó demasiado en responder. Intenta nuevamente.';
  }
  if (/http\s+5\d\d/i.test(raw)) {
    return 'El servicio oficial de Datos Abiertos presenta intermitencia temporal. Intenta más tarde.';
  }
  return 'No se pudo conectar con Datos Abiertos. Verifica tu conexión e intenta nuevamente.';
}

const scopeLastForceAt = { todos: 0, perfiles: 0 };

async function ejecutarConsultaScope(scope, { forceRefresh = false } = {}) {
  const isTodos = scope === 'todos';
  const scopeState = isTodos ? state.todosState : state.perfilState;
  const filtros = isTodos ? getTodosFiltros() : getPerfilFiltros();
  if (!filtros) return;

  if (forceRefresh) {
    const now = Date.now();
    if (now - scopeLastForceAt[scope] < 1200) return;
    scopeLastForceAt[scope] = now;
  }

  const priceCheck = validatePriceRange(filtros.minPrice, filtros.maxPrice);
  if (!priceCheck.valid) {
    showToast(priceCheck.error, 'error');
    return;
  }

  const portals = isTodos && filtros.fuente === 'S2'
    ? { s2: true, s1: false }
    : isTodos && filtros.fuente === 'S1'
      ? { s2: false, s1: true }
      : { s2: true, s1: true };
  scopeState.loading = true;
  if (isTodos) {
    state.todosState.hasSearched = true;
    const initEl = document.getElementById('todosInitialState');
    const footEl = document.getElementById('todosPaginationFooter');
    if (initEl) initEl.hidden = true;
    if (footEl) footEl.hidden = false;
  }

  if (isTodos) {
    const btn = document.getElementById('btnBuscar');
    const btnQuick = document.getElementById('btnQuickSearch');
    const btnRef = document.getElementById('btnRefreshTodos');
    const btnText = document.getElementById('btnText');
    if (btn) btn.disabled = true;
    if (btnQuick) btnQuick.disabled = true;
    if (btnRef) btnRef.disabled = true;
    if (btnText) {
      btnText.textContent = '';
      btnText.appendChild(el('span', { className: 'loader', 'aria-hidden': 'true' }));
    }
  } else {
    const btnRef = document.getElementById('btnRefreshPerfil');
    const btnQuickP = document.getElementById('btnPerfilQuickSearch');
    if (btnRef) btnRef.disabled = true;
    if (btnQuickP) btnQuickP.disabled = true;
  }

  renderActiveFiltersChips(scope, getChipActions());
  renderSkeletonState(scope, resolverLayoutScope);
  announceSR('Consultando licitaciones en Datos Abiertos...');

  const requestedPage = scopeState.page;
  const reqToken = ++scopeRequestTokens[scope];
  scopeActiveQuerySig[scope] = '';

  try {
    const res = await fetchContractsPage({
      scope,
      filtros,
      portals,
      page: requestedPage,
      forceRefresh,
      onRevalidated: fresh => {
        if (scopeRequestTokens[scope] !== reqToken) return;
        if (fresh.querySig && scopeActiveQuerySig[scope] && fresh.querySig !== scopeActiveQuerySig[scope]) return;
        if (scopeState.page !== fresh.page) return;
        scopeState.items = fresh.items;
        scopeState.hasNext = fresh.hasNext;
        renderScopeResults(scope);
      }
    });

    if (scopeRequestTokens[scope] !== reqToken) return;
    if (res.querySig) scopeActiveQuerySig[scope] = res.querySig;

    if (res.cursorResetWarning) {
      scopeState.page = 0;
      showToast('La sesión de paginación se reinició; mostrando desde la página 1.', 'warn');
    } else if (typeof res.page === 'number') {
      scopeState.page = res.page;
    }

    scopeState.items = res.items;
    scopeState.hasNext = res.hasNext;

    if (res.partialError) {
      showToast('Uno de los portales tardó en responder; mostrando resultados disponibles.', 'warn');
    }

    if (isTodos) {
      state.selectedKeys.clear();
      actualizarBulkBar();
    }

    renderScopeResults(scope);
    announceSR(`Página ${scopeState.page + 1}: ${res.items.length} procesos cargados.`);
  } catch (err) {
    if (err && err.isUserAbort) return;
    console.error('SECOP API error:', err && err.status ? `HTTP ${err.status}` : 'network');
    const msg = safeUserApiError(err);
    renderErrorState(scope, msg, () => ejecutarConsultaScope(scope, { forceRefresh: true }), resolverLayoutScope);
    announceSR(`Error al consultar: ${msg}`);
  } finally {
    scopeState.loading = false;
    if (isTodos) {
      const btn = document.getElementById('btnBuscar');
      const btnQuick = document.getElementById('btnQuickSearch');
      const btnRef = document.getElementById('btnRefreshTodos');
      const btnText = document.getElementById('btnText');
      if (btn) btn.disabled = false;
      if (btnQuick) btnQuick.disabled = false;
      if (btnRef) btnRef.disabled = false;
      if (btnText) btnText.textContent = 'Buscar';
    } else {
      const btnRef = document.getElementById('btnRefreshPerfil');
      const btnQuickP = document.getElementById('btnPerfilQuickSearch');
      if (btnRef) btnRef.disabled = false;
      if (btnQuickP) btnQuickP.disabled = false;
    }
  }
}

function cambiarPaginaScope(scope, delta) {
  const scopeState = scope === 'todos' ? state.todosState : state.perfilState;
  if (delta < 0 && scopeState.page === 0) return;
  if (delta > 0 && !scopeState.hasNext) return;
  scopeState.page = Math.max(0, scopeState.page + delta);
  ejecutarConsultaScope(scope);

  const layout = resolverLayoutScope(scope);
  const scrollTargetId = scope === 'todos'
    ? (layout === 'cards' ? 'cardsContainer' : 'tableContainer')
    : (layout === 'cards' ? 'perfilCardsContainer' : 'perfilTableContainer');
  const scrollTarget = document.getElementById(scrollTargetId);
  if (scrollTarget && typeof scrollTarget.scrollTo === 'function') {
    scrollTarget.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const anchor = scope === 'todos'
    ? document.getElementById('view-todos')
    : document.getElementById('perfilWorkspace');
  if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function ordenarScopePor(scope, campo) {
  const scopeState = scope === 'todos' ? state.todosState : state.perfilState;
  if (scopeState.sort.field === campo) {
    scopeState.sort.dir = scopeState.sort.dir === 'desc' ? 'asc' : 'desc';
  } else {
    scopeState.sort.field = campo;
    scopeState.sort.dir = campo === 'precio_base' || campo === 'fecha_de_publicacion_del' ? 'desc' : 'asc';
  }

  document.querySelectorAll(`[id^="sort-${scope}-"]`).forEach(ind => { ind.textContent = '↕'; });
  const ind = document.getElementById(`sort-${scope}-${campo}`);
  if (ind) ind.textContent = scopeState.sort.dir === 'desc' ? '↓' : '↑';
  renderScopeResults(scope);
}

const LAYOUT_STORAGE_KEYS = {
  todos: 'secop_layout_todos',
  perfiles: 'secop_layout_perfiles'
};

function getDefaultLayoutForViewport() {
  return window.innerWidth <= 900 ? 'cards' : 'table';
}

function normalizeLayoutValue(raw) {
  if (raw === 'table' || raw === 'cards') return raw;
  return getDefaultLayoutForViewport();
}

function readStoredLayoutScope(scope) {
  const key = LAYOUT_STORAGE_KEYS[scope];
  try {
    const raw = key ? window.localStorage.getItem(key) : '';
    const normalized = normalizeLayoutValue(raw);
    if (key && raw !== normalized) {
      window.localStorage.setItem(key, normalized);
    }
    return normalized;
  } catch {
    return getDefaultLayoutForViewport();
  }
}

function saveLayoutScope(scope, value) {
  const normalized = normalizeLayoutValue(value);
  const key = LAYOUT_STORAGE_KEYS[scope];
  try {
    if (key) window.localStorage.setItem(key, normalized);
  } catch {
    // noop
  }
  return normalized;
}

function initLayoutSelectors() {
  ['todos', 'perfiles'].forEach(scope => {
    const sel = document.getElementById(scope === 'todos' ? 'layoutMode' : 'perfilLayoutMode');
    if (!sel) return;
    sel.value = readStoredLayoutScope(scope);
  });
  // Salvaguarda: si algún selector de filtro 'Ver:' quedó en 'starred', volver a 'all'
  ['viewFilterMode', 'perfilViewFilterMode'].forEach(id => {
    const sel = document.getElementById(id);
    if (sel && (!sel.value || sel.value === 'starred')) sel.value = 'all';
  });
}

function resolverLayoutScope(scope) {
  const sel = document.getElementById(scope === 'todos' ? 'layoutMode' : 'perfilLayoutMode');
  const normalized = normalizeLayoutValue(sel ? sel.value : '');
  if (sel && sel.value !== normalized) sel.value = normalized;
  return normalized;
}

function renderScopeResults(scope) {
  const isTodos = scope === 'todos';
  const scopeState = isTodos ? state.todosState : state.perfilState;
  const tableCont = document.getElementById(isTodos ? 'tableContainer' : 'perfilTableContainer');
  const cardsCont = document.getElementById(isTodos ? 'cardsContainer' : 'perfilCardsContainer');

  if (isTodos && !state.todosState.hasSearched) {
    const initEl = document.getElementById('todosInitialState');
    const footEl = document.getElementById('todosPaginationFooter');
    if (initEl) initEl.hidden = false;
    if (footEl) footEl.hidden = true;
    if (tableCont) tableCont.hidden = true;
    if (cardsCont) cardsCont.hidden = true;
    updatePaginationUI('todos', 0, 0, false);
    return;
  }

  const filtrados = getFilteredAndSorted(scope);
  updatePaginationUI(scope, scopeState.items.length, filtrados.length, scopeState.hasNext);
  const layout = syncScopeLayoutContainers(scope, resolverLayoutScope);

  if (layout === 'table') {
    renderTableDOM(filtrados, scope);
  } else {
    renderCardsDOM(filtrados, isTodos ? 'cardsContainer' : 'perfilCardsContainer', false, getCardActions());
  }
}

/* ==========================================================================
   SECCIÓN PERFILES AUTÓNOMA (SIN REDIRECCIÓN A TODOS)
   ========================================================================== */
function seleccionarPerfilEnVista(profileId) {
  const p = state.presetsList.find(x => x.id === profileId);
  if (!p) return;

  state.perfilState.activeId = p.id;
  state.perfilState.page = 0;

  // Limpiar filtros previos al cambiar de perfil
  document.getElementById('perfilSearchInput').value = '';
  document.getElementById('perfilRefEntidad').value = '';
  document.getElementById('perfilRefCiudad').value = '';
  document.getElementById('perfilRefModalidad').value = '';
  document.getElementById('perfilRefFecha').value = '';
  document.getElementById('perfilRefMinPrice').value = '';
  document.getElementById('perfilRefMaxPrice').value = '';

  const ws = document.getElementById('perfilWorkspace');
  const titleEl = document.getElementById('perfilActivoTitulo');
  const tagsEl = document.getElementById('perfilActivoTags');

  if (ws) ws.hidden = false;
  if (titleEl) titleEl.textContent = p.nombre;
  if (tagsEl) {
    tagsEl.textContent = '';
    buildProfileTagLabels(p).forEach(t => {
      tagsEl.appendChild(el('span', { className: 'tag', text: t }));
    });
  }

  renderizarPerfiles();
  ejecutarConsultaScope('perfiles');
}

function buildProfileTagLabels(p) {
  const tags = [];
  tags.push(p.depto ? (p.ciudad ? `${p.ciudad}, ${p.depto}` : p.depto) : (p.ciudad || 'Colombia'));
  if (p.unspsc) tags.push(`UNSPSC: ${p.unspsc}`);
  if (p.query) tags.push(`"${p.query}"`);
  if (p.tipo) tags.push(p.tipo);
  if (p.modalidad && p.modalidad !== 'TODAS') tags.push(p.modalidad);
  if (p.minPrice || p.maxPrice) {
    tags.push(`${p.minPrice ? formatCopCompact(p.minPrice) : '$0'} – ${p.maxPrice ? formatCopCompact(p.maxPrice) : '∞'}`);
  }
  return tags;
}

function renderizarPerfiles() {
  const grid = document.getElementById('gridPerfiles');
  if (!grid) return;
  grid.textContent = '';

  if (state.presetsList.length === 0) {
    grid.appendChild(
      el('div', { className: 'empty-state field-span-all' },
        el('h3', { text: 'No tienes perfiles configurados' }),
        el('button', {
          type: 'button',
          className: 'btn btn-primary',
          text: '+ Crear mi primer perfil',
          onClick: () => iniciarNuevoPerfilWizard({ onSwitchView: switchView })
        })
      )
    );
    const ws = document.getElementById('perfilWorkspace');
    if (ws) ws.hidden = true;
    return;
  }

  const frag = document.createDocumentFragment();
  state.presetsList.forEach(p => {
    const isSelected = state.perfilState.activeId === p.id;
    const card = el('article', {
      className: `box-card${p.fija ? ' pinned' : ''}${isSelected ? ' is-selected' : ''}`
    },
    el('div', null,
      el('div', { className: 'card-head-row' },
        el('h3', { className: 'box-card-title', text: p.nombre }),
        p.fija ? el('span', { className: 'tag tag-green' }, svgUse('pin', { width: 12, height: 12 }), ' Fijo') : null
      ),
      p.descripcion ? el('p', { className: 'box-card-desc', text: p.descripcion }) : null,
      el('div', { className: 'tag-list' },
        ...buildProfileTagLabels(p).map(t => el('span', { className: 'tag', text: t }))
      )
    ),
    el('div', { className: 'box-card-actions' },
      el('button', {
        type: 'button',
        className: `btn btn-sm ${isSelected ? 'btn-outline-green' : 'btn-primary'}`,
        onClick: () => {
          seleccionarPerfilEnVista(p.id);
          const ws = document.getElementById('perfilWorkspace');
          if (ws) ws.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, isSelected ? svgUse('check', { width: 13, height: 13 }) : null, isSelected ? ' Consultando aquí' : 'Consultar aquí'),
      el('button', {
        type: 'button',
        className: 'btn btn-sm',
        onClick: () => editarPerfilWizard(p.id, { onSwitchView: switchView })
      }, svgUse('edit', { width: 13, height: 13 }), ' Editar'),
      el('button', { type: 'button', className: 'btn btn-sm', onClick: () => toggleFijarPreset(p.id) }, svgUse('pin', { width: 13, height: 13 }), p.fija ? ' Quitar fijo' : ' Fijar'),
      el('button', { type: 'button', className: 'btn btn-danger btn-sm', text: 'Eliminar', onClick: () => eliminarPreset(p.id) })
    )
    );
    frag.appendChild(card);
  });

  grid.appendChild(frag);
}

function limpiarRefinamientosPerfil() {
  document.getElementById('perfilSearchInput').value = '';
  document.getElementById('perfilRefEntidad').value = '';
  document.getElementById('perfilRefCiudad').value = '';
  document.getElementById('perfilRefModalidad').value = '';
  document.getElementById('perfilRefFecha').value = '';
  document.getElementById('perfilRefMinPrice').value = '';
  document.getElementById('perfilRefMaxPrice').value = '';
  if (document.getElementById('perfilRefEstado')) document.getElementById('perfilRefEstado').value = '';
  if (document.getElementById('perfilRefContratista')) document.getElementById('perfilRefContratista').value = '';
  document.getElementById('perfilViewFilterMode').value = 'all';
  state.perfilState.page = 0;
  ejecutarConsultaScope('perfiles');
}

async function guardarPresetPersonalizado() {
  const res = readWizardProfileDraft();
  if (!res.valid) {
    showToast(res.error, 'warn');
    if (res.focusStep) irPasoWizard(res.focusStep);
    if (res.focusId) document.getElementById(res.focusId)?.focus();
    return;
  }

  const uid = await ensureSignedIn();
  if (!uid) return;

  const { editingId, draft: nuevoObj } = res;
  const prevPresets = state.presetsList.map(p => ({ ...p }));
  const toSave = [];

  if (nuevoObj.fija) {
    state.presetsList = state.presetsList.map(p => {
      if (p.fija && p.id !== editingId) {
        const updated = { ...p, fija: false };
        toSave.push(updated);
        return updated;
      }
      return { ...p, fija: false };
    });
  }

  if (editingId) {
    const prevProfile = prevPresets.find(p => p.id === editingId);
    if (prevProfile && prevProfile._docId) {
      nuevoObj._docId = prevProfile._docId;
    }
    state.presetsList = state.presetsList.map(p => (p.id === editingId ? nuevoObj : p));
  } else {
    state.presetsList.push(nuevoObj);
  }
  toSave.push(nuevoObj);

  try {
    await window.FirebaseBridge.batchSaveProfiles(uid, toSave);
    showToast(editingId ? `Perfil "${nuevoObj.nombre}" actualizado.` : `Perfil "${nuevoObj.nombre}" creado.`);
    cerrarWizardPerfil();
    seleccionarPerfilEnVista(nuevoObj.id);
  } catch (err) {
    state.presetsList = prevPresets;
    renderizarPerfiles();
    showToast(formatFirestoreActionError(err, 'No se pudo guardar el perfil.'), 'error');
  }
}

async function toggleFijarPreset(id) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const prevPresets = state.presetsList.map(p => ({ ...p }));
  const nextPresets = state.presetsList.map(p => ({ ...p, fija: p.id === id ? !p.fija : false }));
  const changed = nextPresets.filter((p, idx) => p.fija !== prevPresets[idx].fija);
  state.presetsList = nextPresets;
  try {
    await window.FirebaseBridge.batchSaveProfiles(uid, changed);
    renderizarPerfiles();
  } catch (err) {
    state.presetsList = prevPresets;
    renderizarPerfiles();
    showToast(formatFirestoreActionError(err, 'No se pudo actualizar el perfil fijo.'), 'error');
  }
}

async function eliminarPreset(id) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const target = state.presetsList.find(p => p.id === id);
  const confirmed = await confirmAction({
    title: 'Eliminar perfil',
    message: `¿Deseas eliminar definitivamente el perfil "${target ? target.nombre : id}"?`,
    detail: 'Esta acción no se puede deshacer y el perfil desaparecerá de tu cuenta.',
    confirmText: 'Eliminar perfil',
    danger: true
  });
  if (!confirmed) return;

  const prevPresets = state.presetsList.map(p => ({ ...p }));
  const prevActiveId = state.perfilState.activeId;
  state.presetsList = state.presetsList.filter(p => p.id !== id);
  if (state.perfilState.activeId === id) {
    state.perfilState.activeId = null;
  }
  try {
    await window.FirebaseBridge.deleteSearchProfile(uid, id, target?._docId);
    renderizarPerfiles();
    if (state.presetsList.length > 0 && !state.perfilState.activeId) {
      seleccionarPerfilEnVista(state.presetsList[0].id);
    }
    showToast('Perfil eliminado.');
  } catch (err) {
    state.presetsList = prevPresets;
    state.perfilState.activeId = prevActiveId;
    renderizarPerfiles();
    showToast(formatFirestoreActionError(err, 'No se pudo eliminar el perfil.'), 'error');
  }
}

async function restaurarPresetsDefecto() {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const confirmed = await confirmAction({
    title: 'Restaurar perfiles de ejemplo',
    message: '¿Deseas restaurar los perfiles de ejemplo predeterminados?',
    detail: 'Esto reemplazará la lista visible con los perfiles de ejemplo y sobrescribirá los que tengan el mismo identificador.',
    confirmText: 'Restaurar ejemplos',
    danger: true
  });
  if (!confirmed) return;

  const prevPresets = state.presetsList.map(p => ({ ...p }));
  state.presetsList = DEFAULT_PRESETS.map(p => ({ ...p }));
  try {
    await window.FirebaseBridge.batchSaveProfiles(uid, state.presetsList);
    renderizarPerfiles();
    if (state.presetsList.length > 0) seleccionarPerfilEnVista(state.presetsList[0].id);
    showToast('Perfiles de ejemplo restaurados.');
  } catch (err) {
    state.presetsList = prevPresets;
    renderizarPerfiles();
    showToast(formatFirestoreActionError(err, 'No se pudieron restaurar los perfiles.'), 'error');
  }
}

/* ==========================================================================
   SEGUIMIENTOS, KANBAN Y PAPELERA (CON ROLLBACK Y BATCH)
   ========================================================================== */
async function toggleSeguimiento(item) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const clave = obtenerClaveUnica(item);
  const hadPrev = Boolean(state.guardadosMap[clave]);
  const prevReg = hadPrev ? { ...state.guardadosMap[clave] } : null;

  if (hadPrev) {
    const warnings = [];
    if (prevReg._estadoSeguimiento && prevReg._estadoSeguimiento !== 'Por revisar') {
      warnings.push(`etapa "${prevReg._estadoSeguimiento}"`);
    }
    if (prevReg._notaSeguimiento && String(prevReg._notaSeguimiento).trim()) {
      warnings.push('notas personales');
    }
    if (prevReg._fechaRecordatorio && String(prevReg._fechaRecordatorio).trim()) {
      warnings.push(`recordatorio (${prevReg._fechaRecordatorio})`);
    }
    const checkedCount = prevReg._checklist && typeof prevReg._checklist === 'object'
      ? Object.values(prevReg._checklist).filter(Boolean).length
      : 0;
    if (checkedCount > 0) {
      warnings.push(`${checkedCount} paso(s) del checklist marcados`);
    }
    const refLabel = prevReg.referencia_del_proceso || prevReg.entidad || 'este proceso';
    const confirmed = await confirmAction({
      title: 'Quitar de Mis seguimientos',
      message: `¿Deseas retirar "${refLabel}" de Mis seguimientos?`,
      detail: warnings.length > 0
        ? `Atención: se eliminarán definitivamente ${warnings.join(', ')}.`
        : 'El proceso dejará de aparecer en tu tablero de seguimiento.',
      confirmText: 'Dejar de seguir',
      danger: true
    });
    if (!confirmed) return;
  }

  try {
    if (hadPrev) {
      delete state.guardadosMap[clave];
      await window.FirebaseBridge.deleteTrackedProcess(uid, clave, prevReg?._docId);
      showToast('Proceso retirado de Mis seguimientos.');
    } else {
      const nuevo = {
        ...item,
        _estadoSeguimiento: 'Por revisar',
        _notaSeguimiento: '',
        _fechaRecordatorio: '',
        _checklist: {},
        _fechaGuardado: getBogotaDateISO()
      };
      state.guardadosMap[clave] = nuevo;
      await window.FirebaseBridge.saveTrackedProcess(uid, clave, nuevo);
      pulseElement(document.activeElement);
      showToast('Agregado a Mis seguimientos.');
    }
    // El listener onSnapshot de Firestore refresca la tabla/vistas automáticamente (sin doble render)
    if (detailModuleRef) {
      detailModuleRef.syncOpenDetailTrackedState(clave, state.guardadosMap[clave] || null);
    }
  } catch (err) {
    if (hadPrev) state.guardadosMap[clave] = prevReg;
    else delete state.guardadosMap[clave];
    refrescarTodasLasVistas();
    if (detailModuleRef) {
      detailModuleRef.syncOpenDetailTrackedState(clave, state.guardadosMap[clave] || null);
    }
    showToast(formatFirestoreActionError(err, 'No se pudo guardar el cambio.'), 'error');
  }
}

async function moverAPapelera(item) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const clave = obtenerClaveUnica(item);
  const prevTrash = state.trashMap[clave] ? { ...state.trashMap[clave] } : null;
  const wasSelected = state.selectedKeys.has(clave);

  const reg = { ...item, _fechaPapelera: getBogotaDateISO() };
  state.trashMap[clave] = reg;
  state.selectedKeys.delete(clave);
  actualizarBulkBar();
  actualizarContadores();

  try {
    await window.FirebaseBridge.saveTrashedProcess(uid, clave, reg, prevTrash?._docId);
    showToast('Proceso enviado a la papelera.');
  } catch (err) {
    if (prevTrash) state.trashMap[clave] = prevTrash;
    else delete state.trashMap[clave];
    if (wasSelected) state.selectedKeys.add(clave);
    actualizarBulkBar();
    actualizarContadores();
    if (state.vistaActual === 'todos' && state.todosState.hasSearched) renderScopeResults('todos');
    if (state.vistaActual === 'perfiles' && state.perfilState.activeId) renderScopeResults('perfiles');
    if (state.vistaActual === 'papelera') renderPapeleraUI();
    showToast(formatFirestoreActionError(err, 'No se pudo mover a la papelera.'), 'error');
  }
}

async function restaurarDePapelera(clave) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const prevTrash = state.trashMap[clave] ? { ...state.trashMap[clave] } : null;
  delete state.trashMap[clave];
  try {
    await window.FirebaseBridge.deleteTrashedProcess(uid, clave, prevTrash?._docId);
    showToast('Proceso restaurado.');
  } catch (err) {
    if (prevTrash) state.trashMap[clave] = prevTrash;
    actualizarContadores();
    renderPapeleraUI();
    showToast(formatFirestoreActionError(err, 'No se pudo restaurar el proceso.'), 'error');
  }
}

async function vaciarPapelera() {
  const entries = Object.entries(state.trashMap);
  if (entries.length === 0) {
    showToast('La papelera ya está vacía.');
    return;
  }
  const uid = await ensureSignedIn();
  if (!uid) return;
  const confirmed = await confirmAction({
    title: 'Vaciar papelera',
    message: `¿Deseas eliminar definitivamente los ${entries.length} proceso(s) de la papelera?`,
    detail: 'Esta acción es irreversible. Los procesos volverán a aparecer en búsquedas futuras si cumplen tus filtros.',
    confirmText: 'Vaciar papelera',
    danger: true
  });
  if (!confirmed) return;

  const prevMap = { ...state.trashMap };
  state.trashMap = {};
  try {
    await window.FirebaseBridge.batchDeleteTrashed(
      uid,
      entries.map(([key, v]) => ({ key, docId: v?._docId }))
    );
    showToast('Papelera vaciada.');
  } catch (err) {
    state.trashMap = prevMap;
    actualizarContadores();
    renderPapeleraUI();
    showToast(formatFirestoreActionError(err, 'No se pudo vaciar la papelera.'), 'error');
  }
}

function actualizarCRM(clave, campo, valor) {
  if (!state.guardadosMap[clave] || !state.authState.uid) return;
  const prevVal = state.guardadosMap[clave][campo];
  state.guardadosMap[clave][campo] = valor;
  actualizarContadores();
  if (campo === '_estadoSeguimiento') {
    if (state.vistaActual === 'seguimientos') renderSeguimientos();
  }
  const timerKey = `${clave}::${campo}`;
  clearTimeout(state.crmSaveTimers[timerKey]);
  const delay = campo === '_notaSeguimiento' ? 450 : 80;
  state.crmSaveTimers[timerKey] = setTimeout(() => {
    if (state.authState.uid && state.guardadosMap[clave]) {
      window.FirebaseBridge.updateTrackedFields(
        state.authState.uid,
        clave,
        { [campo]: valor },
        state.guardadosMap[clave]._docId
      ).catch(err => {
        if (state.guardadosMap[clave]) state.guardadosMap[clave][campo] = prevVal;
        showToast(formatFirestoreActionError(err, 'No se pudo guardar el cambio.'), 'error');
      });
    }
  }, delay);
}

function toggleChecklistItem(clave, checkId, checked) {
  if (!state.guardadosMap[clave] || !state.authState.uid) return;
  if (checked && document.activeElement) {
    pulseElement(document.activeElement.closest('label') || document.activeElement);
  }
  const prevChecklist = { ...(state.guardadosMap[clave]._checklist || {}) };
  const nextChecklist = { ...prevChecklist, [checkId]: checked };
  state.guardadosMap[clave]._checklist = nextChecklist;
  window.FirebaseBridge.updateTrackedFields(
    state.authState.uid,
    clave,
    { _checklist: nextChecklist },
    state.guardadosMap[clave]._docId
  ).catch(err => {
    if (state.guardadosMap[clave]) state.guardadosMap[clave]._checklist = prevChecklist;
    showToast(formatFirestoreActionError(err, 'No se pudo guardar el checklist.'), 'error');
  });
}

function actualizarRecordatorioRespaldo() {
  const banner = document.getElementById('backupReminderBanner');
  if (!banner) return;
  if (!state.authState.uid) {
    banner.hidden = true;
    return;
  }
  const hasTracked = Object.keys(state.guardadosMap || {}).length > 0;
  const hasCustomProfiles = (state.presetsList || []).some(p => p && !String(p.id || '').startsWith('preset_huila_'));
  const hasUserData = hasTracked || hasCustomProfiles;

  let lastBackupIso = '';
  let firstDataIso = '';
  let dismissedAtIso = '';
  try {
    lastBackupIso = window.localStorage.getItem(LAST_BACKUP_AT_KEY) || '';
    firstDataIso = window.localStorage.getItem(BACKUP_FIRST_DATA_KEY) || '';
    dismissedAtIso = window.localStorage.getItem(BACKUP_DISMISS_AT_KEY) || '';
    if (hasUserData && !firstDataIso) {
      firstDataIso = new Date().toISOString();
      window.localStorage.setItem(BACKUP_FIRST_DATA_KEY, firstDataIso);
    }
  } catch { /* noop */ }

  banner.hidden = !shouldShowBackupReminder({
    hasUserData,
    lastBackupIso,
    firstDataIso,
    dismissedAtIso
  });
}

function renderSeguimientos() {
  actualizarRecordatorioRespaldo();
  const todos = Object.values(state.guardadosMap);
  const filtroEstado = document.getElementById('filtroSegEstado')?.value || '';
  const layoutMode = document.getElementById('segLayoutMode')?.value || 'cards';

  const filtrados = todos.filter(item =>
    !filtroEstado || (item._estadoSeguimiento || 'Por revisar') === filtroEstado
  );

  const suma = filtrados.reduce((acc, d) => acc + (parseFloat(d.precio_base) || 0), 0);
  document.getElementById('segCount').textContent = String(filtrados.length);
  document.getElementById('segTotal').textContent = formatCopCompact(suma);

  if (layoutMode === 'kanban' && filtrados.length > 0) {
    renderKanbanSeguimientos(filtrados, {
      onOpenDetail: abrirDetalleContrato,
      onUpdateCRM: actualizarCRM
    });
  } else {
    renderCardsDOM(filtrados, 'contenedorSeguimientos', true, getCardActions());
  }
}

async function verificarActualizacionesSeguimientos() {
  const entries = Object.entries(state.guardadosMap);
  if (entries.length === 0) {
    showToast('No tienes procesos en seguimiento para verificar.', 'warn');
    return;
  }

  const btn = document.getElementById('btnVerificarCambios');
  const txt = document.getElementById('txtVerificarCambios');
  btn.disabled = true;
  txt.textContent = '';
  txt.appendChild(el('span', { className: 'loader', 'aria-hidden': 'true' }));
  txt.appendChild(document.createTextNode(' Actualizando...'));

  let cambios = 0;
  try {
    const { items: freshItems, errors } = await fetchTrackedUpdates(entries);
    const updatedEntries = [];

    freshItems.forEach(fresh => {
      const clave = obtenerClaveUnica(fresh);
      const prev = state.guardadosMap[clave];
      if (!prev) return;
      const diffs = [];
      if (fresh.fase && fresh.fase !== prev.fase) diffs.push(`Estado: "${prev.fase || 'N/D'}" → "${fresh.fase}"`);
      if (fresh.contratista && fresh.contratista !== prev.contratista) diffs.push(`Adjudicado a: ${fresh.contratista}`);
      if (fresh.fecha_de_recepcion_de && fresh.fecha_de_recepcion_de !== prev.fecha_de_recepcion_de) {
        diffs.push(`Nuevo cierre: ${formatDateBogota(fresh.fecha_de_recepcion_de, { includeTime: true })}`);
      }
      const merged = mergeTrackedRecord(prev, fresh);
      merged._novedad = diffs.length ? diffs.join(' · ') : (prev._novedad || '');
      state.guardadosMap[clave] = merged;
      updatedEntries.push([clave, merged]);
      if (diffs.length) cambios++;
    });

    if (state.authState.uid && updatedEntries.length > 0) {
      await window.FirebaseBridge.batchSaveTracked(state.authState.uid, updatedEntries);
    }

    actualizarContadores();
    renderSeguimientos();

    if (errors.length > 0) {
      showToast(
        `Actualización parcial (${cambios} novedad(es)). Falló algún lote: ${errors[0]}`,
        'warn'
      );
    } else {
      showToast(cambios > 0 ? `¡Se detectaron ${cambios} proceso(s) con novedades!` : 'Estados actualizados sin novedades.');
    }
  } catch (err) {
    showToast(`Error al verificar cambios: ${err && err.message ? err.message : 'Fallo de red'}`, 'error');
  } finally {
    btn.disabled = false;
    txt.textContent = 'Actualizar estados';
  }
}

/* ==========================================================================
   ACCIONES MASIVAS (EN VISTA CONTRATOS · writeBatch + ROLLBACK)
   ========================================================================== */
function toggleRowSelection(clave, checked) {
  if (checked) state.selectedKeys.add(clave);
  else state.selectedKeys.delete(clave);
  actualizarBulkBar();
}

function toggleSelectAll(checked) {
  const visibles = getFilteredAndSorted('todos');
  state.selectedKeys.clear();
  if (checked) visibles.forEach(item => state.selectedKeys.add(obtenerClaveUnica(item)));
  actualizarBulkBar();
  renderScopeResults('todos');
}

function limpiarSeleccionMasiva() {
  state.selectedKeys.clear();
  const chkAll = document.getElementById('chkSelectAll');
  if (chkAll) chkAll.checked = false;
  actualizarBulkBar();
  renderScopeResults('todos');
}

function actualizarBulkBar() {
  const bar = document.getElementById('bulkActionBar');
  const cnt = document.getElementById('bulkCount');
  if (!bar || !cnt) return;
  cnt.textContent = String(state.selectedKeys.size);
  bar.classList.toggle('open', state.selectedKeys.size > 0);
}

async function bulkSeguir() {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const entries = [];
  state.todosState.items.forEach(item => {
    const clave = obtenerClaveUnica(item);
    if (state.selectedKeys.has(clave) && !state.guardadosMap[clave]) {
      const reg = {
        ...item,
        _estadoSeguimiento: 'Por revisar',
        _notaSeguimiento: '',
        _fechaRecordatorio: '',
        _checklist: {},
        _fechaGuardado: getBogotaDateISO()
      };
      state.guardadosMap[clave] = reg;
      entries.push([clave, reg]);
    }
  });
  if (entries.length === 0) {
    limpiarSeleccionMasiva();
    return;
  }
  try {
    await window.FirebaseBridge.batchSaveTracked(uid, entries);
    limpiarSeleccionMasiva();
    showToast(`${entries.length} proceso(s) agregados a Mis seguimientos.`);
  } catch {
    entries.forEach(([k]) => delete state.guardadosMap[k]);
    actualizarContadores();
    renderScopeResults('todos');
    showToast('No se pudieron guardar todos los procesos.', 'error');
  }
}

async function bulkPapelera() {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const entries = [];
  const prevTrash = {};
  state.todosState.items.forEach(item => {
    const clave = obtenerClaveUnica(item);
    if (state.selectedKeys.has(clave)) {
      prevTrash[clave] = state.trashMap[clave] ? { ...state.trashMap[clave] } : null;
      const reg = { ...item, _fechaPapelera: getBogotaDateISO() };
      state.trashMap[clave] = reg;
      entries.push([clave, reg]);
    }
  });
  if (entries.length === 0) {
    limpiarSeleccionMasiva();
    return;
  }
  try {
    await window.FirebaseBridge.batchSaveTrashed(uid, entries);
    limpiarSeleccionMasiva();
    showToast(`${entries.length} proceso(s) enviados a la papelera.`);
  } catch {
    Object.entries(prevTrash).forEach(([k, v]) => {
      if (v) state.trashMap[k] = v;
      else delete state.trashMap[k];
    });
    actualizarContadores();
    renderScopeResults('todos');
    showToast('No se pudieron mover todos los procesos.', 'error');
  }
}

/* ==========================================================================
   SELECTORES GEOGRÁFICOS, CONTADORES Y EXPORTACIÓN LAZY CSV
   ========================================================================== */
function syncMunicipioLabelFor(targetId) {
  const lbl = document.getElementById('lblMunicipio');
  if (lbl && targetId) lbl.setAttribute('for', targetId);
}

function onDepartamentoChange() {
  const depto = document.getElementById('selDepto').value;
  const contenedor = document.getElementById('contenedorCiudad');
  if (!contenedor) return;
  contenedor.textContent = '';

  if (!depto) {
    contenedor.appendChild(
      el('input', { type: 'text', id: 'txtCiudadLibre', list: 'dlCiudadesPrincipales', placeholder: 'Cualquier municipio' })
    );
    syncMunicipioLabelFor('txtCiudadLibre');
  } else {
    const municipios = MUNICIPIOS_POR_DEPTO[depto] || ['Todos los municipios'];
    const sel = el('select', { id: 'selCiudadDepto', onChange: onCiudadSelectChange },
      ...municipios.map(m =>
        m.startsWith('Todos los')
          ? el('option', { value: '', selected: true, text: m })
          : el('option', { value: m, text: m })
      ),
      el('option', { value: '__MANUAL__', text: 'Escribir otro municipio...' })
    );
    contenedor.appendChild(sel);
    syncMunicipioLabelFor('selCiudadDepto');
  }
}

function onCiudadSelectChange() {
  const sel = document.getElementById('selCiudadDepto');
  if (sel && sel.value === '__MANUAL__') {
    const contenedor = document.getElementById('contenedorCiudad');
    contenedor.textContent = '';
    const manualInput = el('input', { type: 'text', id: 'txtCiudadManual', placeholder: 'Escribe el municipio...' });
    contenedor.appendChild(manualInput);
    syncMunicipioLabelFor('txtCiudadManual');
    manualInput.focus();
  }
}

function obtenerMunicipioSeleccionado() {
  const selCiudad = document.getElementById('selCiudadDepto');
  if (selCiudad && selCiudad.value !== '__MANUAL__') return selCiudad.value.trim();
  const txtManual = document.getElementById('txtCiudadManual');
  if (txtManual) return txtManual.value.trim();
  const txtLibre = document.getElementById('txtCiudadLibre');
  if (txtLibre) return txtLibre.value.trim();
  return '';
}

function limpiarMunicipioUI() {
  const sel = document.getElementById('selCiudadDepto');
  if (sel) sel.value = '';
  const man = document.getElementById('txtCiudadManual');
  if (man) man.value = '';
  const lib = document.getElementById('txtCiudadLibre');
  if (lib) lib.value = '';
}

function limpiarFiltrosTodos() {
  document.getElementById('filtroUniversal').value = '';
  document.getElementById('selDepto').value = '';
  onDepartamentoChange();
  document.getElementById('filtroEntidad').value = '';
  document.getElementById('filtroModalidad').value = 'TODAS';
  document.getElementById('filtroTipo').value = '';
  document.getElementById('filtroUnspsc').value = '';
  document.getElementById('filtroMinPrice').value = '';
  document.getElementById('filtroMaxPrice').value = '';
  document.getElementById('filtroFecha').value = '30';
  if (document.getElementById('filtroFuente')) document.getElementById('filtroFuente').value = 'ALL';
  if (document.getElementById('filtroEstado')) document.getElementById('filtroEstado').value = '';
  if (document.getElementById('filtroContratista')) document.getElementById('filtroContratista').value = '';
  document.getElementById('viewFilterMode').value = 'all';
  state.todosState.page = 0;
  state.todosState.items = [];
  state.todosState.hasNext = false;
  state.todosState.hasSearched = false;
  renderScopeResults('todos');
}

function actualizarContadores() {
  const bSeg = document.getElementById('badgeSeguimientos');
  const bPap = document.getElementById('badgePapelera');
  const accTrash = document.getElementById('accountTrashCount');
  const trashCount = Object.keys(state.trashMap).length;
  if (bSeg) bSeg.textContent = String(Object.keys(state.guardadosMap).length);
  if (bPap) bPap.textContent = String(trashCount);
  if (accTrash) accTrash.textContent = String(trashCount);

  const alertas = obtenerAlertasActivas();
  const badgeNotif = document.getElementById('badgeNotif');
  if (badgeNotif) {
    badgeNotif.textContent = String(alertas.length);
    badgeNotif.classList.toggle('visible', alertas.length > 0);
  }
}

function aplicarDatosUsuarioUI() {
  const signedIn = Boolean(state.authState.uid);
  const nombre = signedIn ? (state.authState.displayName || 'Usuario') : 'Ingresar con Google';
  const initials = signedIn
    ? (() => {
        const parts = nombre.split(/\s+/).filter(Boolean);
        return parts.length >= 2
          ? (parts[0][0] + parts[1][0]).toUpperCase()
          : nombre.slice(0, 2).toUpperCase();
      })()
    : 'G';

  const lbl = document.getElementById('lblUsuarioTopbar');
  const av = document.getElementById('userAvatarInitials');
  const btn = document.getElementById('btnCuentaTopbar');
  if (lbl) lbl.textContent = nombre;
  if (av) av.textContent = initials;
  if (btn) btn.title = signedIn ? nombre : 'Ingresar con Google';

  const cardIn = document.getElementById('accountCardSignedIn');
  const accName = document.getElementById('accountDisplayName');
  const accAv = document.getElementById('accountAvatarInitials');
  const adminCard = document.getElementById('adminAccountCard');
  if (cardIn) cardIn.hidden = !signedIn;
  if (accName) accName.textContent = nombre;
  if (accAv) accAv.textContent = initials;
  if (adminCard) adminCard.hidden = !(signedIn && state.authState.isAdmin);
}

function compartirProceso(item) {
  const trigger = document.activeElement;
  const url = extraerEnlace(item);
  const texto = `[${item._portal || 'S2'}] ${item.referencia_del_proceso} | ${item.entidad}\nObjeto: ${item.nombre_del_procedimiento}\nCuantía: ${formatCop(item.precio_base)}\nEnlace: ${url}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(texto)
      .then(() => {
        pulseElement(trigger);
        showToast(`Resumen y enlace copiados (${item.referencia_del_proceso}).`);
      })
      .catch(() => showToast('No se pudo copiar al portapapeles.', 'warn'));
  } else {
    showToast(`Referencia: ${item.referencia_del_proceso}`);
  }
}

async function exportarCSVSeguro(origen) {
  let fuente = [];
  if (origen === 'todos') fuente = getFilteredAndSorted('todos');
  else if (origen === 'perfiles') fuente = getFilteredAndSorted('perfiles');
  else fuente = Object.values(state.guardadosMap);

  if (fuente.length === 0) {
    showToast('No hay datos para exportar.', 'warn');
    return;
  }

  try {
    const { exportarRegistrosCSV } = await import('./js/export-csv.js?v=20');
    const count = exportarRegistrosCSV(fuente, origen);
    showToast(`Archivo CSV exportado (${count} registros).`);
  } catch (err) {
    console.error(err);
    showToast('No se pudo generar el archivo CSV.', 'error');
  }
}

/* ==========================================================================
   FALLBACK SAFARI <dialog closedby="any"> + FOCUS TRAP Y RETORNO DE FOCO
   ========================================================================== */
function initDialogClosedByFallback() {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  document.querySelectorAll('dialog[closedby="any"]').forEach(dialog => {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', e => { pressedOutside = outside(e, dialog); });
    dialog.addEventListener('pointerup', e => {
      if (pressedOutside && outside(e, dialog)) dialog.close();
    });
  });
}

function initDialogAccessibility() {
  const FOCUSABLE_SEL = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const returnFocusMap = new WeakMap();

  document.querySelectorAll('dialog').forEach(dialog => {
    const observer = new MutationObserver(() => {
      if (dialog.hasAttribute('open')) {
        const active = document.activeElement;
        if (active && active !== document.body && !dialog.contains(active)) {
          returnFocusMap.set(dialog, active);
        }
      }
    });
    observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });

    dialog.addEventListener('keydown', e => {
      if (e.key !== 'Tab' || !dialog.open) return;
      const focusables = Array.from(dialog.querySelectorAll(FOCUSABLE_SEL))
        .filter(node => !node.hidden && node.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    });

    dialog.addEventListener('close', () => {
      const trigger = returnFocusMap.get(dialog);
      returnFocusMap.delete(dialog);
      if (trigger && trigger.isConnected && typeof trigger.focus === 'function') {
        requestAnimationFrame(() => {
          try { trigger.focus(); } catch { /* noop */ }
        });
      }
    });
  });
}

function bindEvents() {
  // Portada comercial (Landing Page) y acceso con Google
  document.getElementById('btnLandingHeaderLogin')?.addEventListener('click', iniciarSesionGoogle);
  document.getElementById('btnLandingHeroLogin')?.addEventListener('click', iniciarSesionGoogle);
  document.getElementById('btnLandingVisualLogin')?.addEventListener('click', iniciarSesionGoogle);
  document.getElementById('btnLandingPreviewRefresh')?.addEventListener('click', () => cargarPreviewPortada(true));
  document.getElementById('btnLandingPricingLogin')?.addEventListener('click', iniciarSesionGoogle);
  document.getElementById('btnSubGateSignOut')?.addEventListener('click', cerrarSesionGoogle);

  document.getElementById('btnPlanMonthly')?.addEventListener('click', () => setBillingPeriod('monthly'));
  document.getElementById('btnPlanAnnual')?.addEventListener('click', () => setBillingPeriod('annual'));

  document.getElementById('btnCopyContactEmail')?.addEventListener('click', () => {
    const email = getSiteConfig().contactEmail || 'lakendew@gmail.com';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(email)
        .then(() => showToast(`Correo copiado: ${email}`))
        .catch(() => showToast(`Correo de contacto: ${email}`));
    } else {
      showToast(`Correo de contacto: ${email}`);
    }
  });

  // Documentos legales (Privacidad, Términos, Cookies)
  document.querySelectorAll('[data-legal]').forEach(btn => {
    btn.addEventListener('click', () => openLegalModal(btn.dataset.legal));
  });
  document.getElementById('btnCloseLegalModal')?.addEventListener('click', () => document.getElementById('legalModal').close());
  document.getElementById('btnCloseLegalFoot')?.addEventListener('click', () => document.getElementById('legalModal').close());

  // Acceso al panel de administración (Mi cuenta + atajo Ctrl+Shift+A) con guardia de cambios sin guardar
  document.getElementById('btnOpenAdminFromAccount')?.addEventListener('click', solicitarAccesoAdmin);
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      solicitarAccesoAdmin();
    }
  });
  const adminModal = document.getElementById('adminModal');
  document.getElementById('btnCloseAdminModal')?.addEventListener('click', () => intentarCerrarAdminModal());
  document.getElementById('btnCancelAdminModal')?.addEventListener('click', () => intentarCerrarAdminModal());
  adminModal?.addEventListener('cancel', e => {
    if (isAdminFormDirty()) {
      e.preventDefault();
      intentarCerrarAdminModal();
    }
  });
  document.getElementById('btnSaveAdminConfig')?.addEventListener('click', guardarConfigAdmin);
  document.getElementById('admMonthlyPrice')?.addEventListener('input', updateAdminAnnualPreview);
  document.getElementById('admAnnualMonths')?.addEventListener('input', updateAdminAnnualPreview);

  // Topbar y navegación principal
  document.getElementById('btnBrandHome')?.addEventListener('click', () => switchView('todos'));
  document.getElementById('btnNotificaciones')?.addEventListener('click', abrirModalNotificaciones);
  document.getElementById('btnCuentaTopbar')?.addEventListener('click', () => {
    if (state.authState.uid) switchView('ajustes');
    else iniciarSesionGoogle();
  });
  document.getElementById('btnOpenTrashFromAccount')?.addEventListener('click', () => switchView('papelera'));

  document.querySelectorAll('.side-item[data-view]').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Delegación de eventos de tabla (clic, selección y prefetch de detalle al hover/focus)
  const tableActions = getTableActions();
  bindTableDelegation('tableBody', 'todos', tableActions);
  bindTableDelegation('perfilTableBody', 'perfiles', tableActions);

  // Vista Todos los Contratos (sin carga masiva automática al entrar)
  const debouncedTodosSearch = debounce(() => {
    const q = document.getElementById('filtroUniversal')?.value.trim() || '';
    if (!q && !state.todosState.hasSearched) return;
    state.todosState.page = 0;
    ejecutarConsultaScope('todos');
  }, 350);

  const inputUniversal = document.getElementById('filtroUniversal');
  inputUniversal?.addEventListener('input', debouncedTodosSearch);
  inputUniversal?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      state.todosState.page = 0;
      ejecutarConsultaScope('todos');
    }
  });

  document.getElementById('btnQuickSearch')?.addEventListener('click', () => {
    state.todosState.page = 0;
    ejecutarConsultaScope('todos');
  });
  document.getElementById('btnBuscar')?.addEventListener('click', () => {
    state.todosState.page = 0;
    ejecutarConsultaScope('todos');
  });
  document.getElementById('btnExplorarRecientes')?.addEventListener('click', () => {
    state.todosState.page = 0;
    ejecutarConsultaScope('todos');
  });
  document.getElementById('btnIrAPerfilesDesdeInicio')?.addEventListener('click', () => {
    switchView('perfiles');
  });

  document.getElementById('viewFilterMode')?.addEventListener('change', () => renderScopeResults('todos'));
  document.getElementById('layoutMode')?.addEventListener('change', e => {
    saveLayoutScope('todos', e.target.value);
    renderScopeResults('todos');
  });

  const setTodosDrawerOpen = isOpen => {
    const drawer = document.getElementById('apiDrawer');
    const btn = document.getElementById('btnToggleDrawer');
    if (!drawer || !btn) return;
    drawer.classList.toggle('open', Boolean(isOpen));
    btn.setAttribute('aria-expanded', String(Boolean(isOpen)));
  };

  const setPerfilDrawerOpen = isOpen => {
    const drawer = document.getElementById('perfilRefineDrawer');
    const btn = document.getElementById('btnPerfilToggleDrawer');
    if (!drawer || !btn) return;
    drawer.classList.toggle('open', Boolean(isOpen));
    btn.setAttribute('aria-expanded', String(Boolean(isOpen)));
  };

  document.getElementById('btnToggleDrawer')?.addEventListener('click', e => {
    e.stopPropagation();
    const drawer = document.getElementById('apiDrawer');
    setTodosDrawerOpen(!drawer?.classList.contains('open'));
  });

  document.addEventListener('click', e => {
    const drawer = document.getElementById('apiDrawer');
    const btn = document.getElementById('btnToggleDrawer');
    if (drawer && drawer.classList.contains('open') && !drawer.contains(e.target) && e.target !== btn && !btn?.contains(e.target)) {
      setTodosDrawerOpen(false);
    }
    const pDrawer = document.getElementById('perfilRefineDrawer');
    const pBtn = document.getElementById('btnPerfilToggleDrawer');
    if (pDrawer && pDrawer.classList.contains('open') && !pDrawer.contains(e.target) && e.target !== pBtn && !pBtn?.contains(e.target)) {
      setPerfilDrawerOpen(false);
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const drawer = document.getElementById('apiDrawer');
      if (drawer && drawer.classList.contains('open')) {
        setTodosDrawerOpen(false);
      }
      const pDrawer = document.getElementById('perfilRefineDrawer');
      if (pDrawer && pDrawer.classList.contains('open')) {
        setPerfilDrawerOpen(false);
      }
    }
  });

  document.getElementById('btnRefreshTodos')?.addEventListener('click', () => {
    clearApiCache();
    ejecutarConsultaScope('todos', { forceRefresh: true });
    showToast('Actualizando contratos desde Datos Abiertos...');
  });
  document.getElementById('btnExportTodos')?.addEventListener('click', () => exportarCSVSeguro('todos'));

  document.getElementById('btnPrevPage')?.addEventListener('click', () => cambiarPaginaScope('todos', -1));
  document.getElementById('btnNextPage')?.addEventListener('click', () => cambiarPaginaScope('todos', 1));
  document.getElementById('btnPrevPageBottom')?.addEventListener('click', () => cambiarPaginaScope('todos', -1));
  document.getElementById('btnNextPageBottom')?.addEventListener('click', () => cambiarPaginaScope('todos', 1));

  document.getElementById('selDepto')?.addEventListener('change', onDepartamentoChange);
  document.getElementById('btnLimpiarFiltros')?.addEventListener('click', () => {
    limpiarFiltrosTodos();
    setTodosDrawerOpen(false);
  });
  document.getElementById('btnAplicarFiltros')?.addEventListener('click', () => {
    setTodosDrawerOpen(false);
    state.todosState.page = 0;
    ejecutarConsultaScope('todos');
  });

  document.getElementById('chkSelectAll')?.addEventListener('change', e => toggleSelectAll(e.target.checked));
  document.getElementById('btnBulkSeguir')?.addEventListener('click', bulkSeguir);
  document.getElementById('btnBulkPapelera')?.addEventListener('click', bulkPapelera);
  document.getElementById('btnBulkCancelar')?.addEventListener('click', limpiarSeleccionMasiva);

  // Ordenamiento de columnas (ambos ámbitos)
  document.querySelectorAll('.th-sort-btn[data-scope]').forEach(btn => {
    btn.addEventListener('click', () => ordenarScopePor(btn.dataset.scope, btn.dataset.sort));
  });

  // Vista Perfiles (autónoma)
  document.getElementById('btnNuevoPerfil')?.addEventListener('click', () => iniciarNuevoPerfilWizard({ onSwitchView: switchView }));
  document.getElementById('btnRestaurarPerfiles')?.addEventListener('click', restaurarPresetsDefecto);
  document.getElementById('btnEditarPerfilActivo')?.addEventListener('click', () => {
    if (state.perfilState.activeId) editarPerfilWizard(state.perfilState.activeId, { onSwitchView: switchView });
  });
  document.getElementById('btnRefreshPerfil')?.addEventListener('click', () => {
    clearApiCache();
    ejecutarConsultaScope('perfiles', { forceRefresh: true });
    showToast('Actualizando resultados del perfil...');
  });

  const debouncedPerfilSearch = debounce(() => {
    state.perfilState.page = 0;
    ejecutarConsultaScope('perfiles');
  }, 350);

  const perfilSearch = document.getElementById('perfilSearchInput');
  perfilSearch?.addEventListener('input', debouncedPerfilSearch);
  perfilSearch?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      state.perfilState.page = 0;
      ejecutarConsultaScope('perfiles');
    }
  });
  document.getElementById('btnPerfilQuickSearch')?.addEventListener('click', () => {
    state.perfilState.page = 0;
    ejecutarConsultaScope('perfiles');
  });

  document.getElementById('perfilViewFilterMode')?.addEventListener('change', () => renderScopeResults('perfiles'));
  document.getElementById('perfilLayoutMode')?.addEventListener('change', e => {
    saveLayoutScope('perfiles', e.target.value);
    renderScopeResults('perfiles');
  });

  document.getElementById('btnPerfilToggleDrawer')?.addEventListener('click', e => {
    e.stopPropagation();
    const drawer = document.getElementById('perfilRefineDrawer');
    setPerfilDrawerOpen(!drawer?.classList.contains('open'));
  });
  document.getElementById('btnPerfilLimpiarRef')?.addEventListener('click', () => {
    limpiarRefinamientosPerfil();
    setPerfilDrawerOpen(false);
  });
  document.getElementById('btnPerfilAplicarRef')?.addEventListener('click', () => {
    setPerfilDrawerOpen(false);
    state.perfilState.page = 0;
    ejecutarConsultaScope('perfiles');
  });

  document.getElementById('btnExportPerfil')?.addEventListener('click', () => exportarCSVSeguro('perfiles'));
  document.getElementById('btnPerfilPrevPage')?.addEventListener('click', () => cambiarPaginaScope('perfiles', -1));
  document.getElementById('btnPerfilNextPage')?.addEventListener('click', () => cambiarPaginaScope('perfiles', 1));
  document.getElementById('btnPerfilPrevPageBottom')?.addEventListener('click', () => cambiarPaginaScope('perfiles', -1));
  document.getElementById('btnPerfilNextPageBottom')?.addEventListener('click', () => cambiarPaginaScope('perfiles', 1));

  // Wizard de perfiles
  document.querySelectorAll('.step-node[data-step]').forEach(node => {
    node.addEventListener('click', () => irPasoWizard(Number(node.dataset.step)));
  });
  document.getElementById('wizSearchAct')?.addEventListener('input', filtrarActividadesWizard);
  document.getElementById('wizardQuickRanges')?.addEventListener('click', e => {
    const btn = e.target.closest('button[data-min]');
    if (!btn) return;
    document.getElementById('cfgMinPrice').value = btn.dataset.min;
    document.getElementById('cfgMaxPrice').value = btn.dataset.max;
  });
  document.getElementById('btnWizCancel')?.addEventListener('click', cerrarWizardPerfil);
  document.getElementById('btnWizPrev')?.addEventListener('click', () => irPasoWizard(state.wizardStep - 1));
  document.getElementById('btnWizNext')?.addEventListener('click', () => irPasoWizard(state.wizardStep + 1));
  document.getElementById('btnWizSave')?.addEventListener('click', guardarPresetPersonalizado);

  // Seguimientos, Papelera y Cuenta
  document.getElementById('btnVerificarCambios')?.addEventListener('click', verificarActualizacionesSeguimientos);
  document.getElementById('btnExportSeguimientos')?.addEventListener('click', () => exportarCSVSeguro('seguimientos'));
  document.getElementById('filtroSegEstado')?.addEventListener('change', renderSeguimientos);
  document.getElementById('segLayoutMode')?.addEventListener('change', renderSeguimientos);

  document.getElementById('btnVaciarPapelera')?.addEventListener('click', vaciarPapelera);

  document.getElementById('btnGoogleSignOut')?.addEventListener('click', cerrarSesionGoogle);
  document.getElementById('btnExportarJSON')?.addEventListener('click', () => {
    exportarRespaldoJSON({ showToast });
    actualizarRecordatorioRespaldo();
  });
  document.getElementById('btnBackupReminderExport')?.addEventListener('click', () => {
    exportarRespaldoJSON({ showToast });
    actualizarRecordatorioRespaldo();
  });
  document.getElementById('btnBackupReminderDismiss')?.addEventListener('click', () => {
    try {
      window.localStorage.setItem(BACKUP_DISMISS_AT_KEY, new Date().toISOString());
    } catch { /* noop */ }
    actualizarRecordatorioRespaldo();
  });
  document.getElementById('btnImportarJSON')?.addEventListener('click', () => document.getElementById('inputImportarJSON').click());
  document.getElementById('inputImportarJSON')?.addEventListener('change', event =>
    importarRespaldoJSON(event, {
      ensureSignedIn,
      onCommitImport: (uid, payload) => window.FirebaseBridge.batchImportBackup(uid, payload),
      onRefreshAll: refrescarTodasLasVistas,
      confirmAction,
      showToast
    })
  );

  // Modales secundarios
  document.getElementById('btnCloseAnalysisModal')?.addEventListener('click', () => document.getElementById('analysisModal').close());
  document.getElementById('btnCloseNotifModal')?.addEventListener('click', () => document.getElementById('notifModal').close());
  document.getElementById('btnNotifRefreshEstados')?.addEventListener('click', () => {
    document.getElementById('notifModal').close();
    switchView('seguimientos');
    verificarActualizacionesSeguimientos();
  });
  document.getElementById('btnCloseAuthFallback')?.addEventListener('click', () => document.getElementById('authFallbackModal').close());

  window.addEventListener('hashchange', handleHashRoute);
}

/* ==========================================================================
   VISTA PREVIA EN VIVO EN PORTADA (ABREBOCAS DE TODOS LOS CONTRATOS)
   ========================================================================== */
function renderLandingPreviewRows(items, fetchedAt) {
  const tbody = document.getElementById('landingPreviewBody');
  const metaEl = document.getElementById('landingPreviewMeta');
  if (!tbody) return;
  tbody.textContent = '';

  const frag = document.createDocumentFragment();
  items.slice(0, 5).forEach(item => {
    const portal = item._portal || 'S2';
    const estadoInfo = clasificarEstado(item);
    const objText = item.descripci_n_del_procedimiento || item.nombre_del_procedimiento || 'Proceso en SECOP';

    const tr = el('tr', {
      className: 'is-live-row',
      tabIndex: 0,
      role: 'button',
      'aria-label': `Ingresar con Google para ver el proceso de ${item.entidad || 'Entidad pública'}: ${objText.slice(0, 80)}`,
      title: 'Ingresa con Google para ver el detalle completo y filtrar',
      onClick: iniciarSesionGoogle,
      onKeydown: e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          iniciarSesionGoogle();
        }
      }
    },
    el('td', null,
      el('span', { className: `portal-badge ${portal === 'S1' ? 's1' : 's2'} badge-xs`, text: portalLabel(portal) })
    ),
    el('td', null,
      el('div', { className: 'hero-live-entity', text: item.entidad || 'Entidad pública' }),
      el('div', { className: 'hero-live-obj', text: objText })
    ),
    el('td', { className: 'col-num' },
      el('div', { className: 'hero-live-amount', text: formatCopCompact(item.precio_base) }),
      el('div', { className: 'hero-live-date', text: formatDateShort(item.fecha_de_publicacion_del) })
    ),
    el('td', { className: 'col-center' },
      el('span', { className: `status-badge ${estadoInfo.cls}`, text: estadoInfo.label })
    ));
    frag.appendChild(tr);
  });
  tbody.appendChild(frag);

  if (metaEl && fetchedAt) {
    try {
      const hora = new Intl.DateTimeFormat('es-CO', {
        timeZone: 'America/Bogota',
        hour: '2-digit',
        minute: '2-digit'
      }).format(new Date(fetchedAt));
      metaEl.textContent = `Actualizado ${hora}`;
    } catch {
      metaEl.textContent = 'En vivo';
    }
  }
}

async function cargarPreviewPortada(forceRefresh = false) {
  const tbody = document.getElementById('landingPreviewBody');
  const btn = document.getElementById('btnLandingPreviewRefresh');
  if (!tbody) return;
  if (landingPreviewLoaded && !forceRefresh) return;

  if (btn) btn.disabled = true;
  if (forceRefresh) {
    tbody.textContent = '';
    for (let i = 0; i < 5; i++) {
      tbody.appendChild(
        el('tr', { className: 'hero-live-skel-row' },
          el('td', { colSpan: 4 }, el('span', { className: 'skel-line skel-full' }))
        )
      );
    }
  }

  try {
    const res = await fetchLandingLivePreview({
      limit: 5,
      forceRefresh,
      onRevalidated: fresh => {
        if (fresh && Array.isArray(fresh.items) && fresh.items.length > 0) {
          renderLandingPreviewRows(fresh.items, fresh.fetchedAt);
        }
      }
    });
    if (res && Array.isArray(res.items) && res.items.length > 0) {
      landingPreviewLoaded = true;
      renderLandingPreviewRows(res.items, res.fetchedAt);
    }
  } catch {
    tbody.textContent = '';
    tbody.appendChild(
      el('tr', null,
        el('td', {
          colSpan: 4,
          className: 'hero-live-empty',
          text: 'Ingresa con Google para consultar en vivo los procesos recientes de SECOP 1 y SECOP 2.'
        })
      )
    );
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* ==========================================================================
   ARRANQUE DE LA APLICACIÓN
   ========================================================================== */
window.addEventListener('firebase-bridge-ready', conectarFirebaseBridge);
window.addEventListener('auth-boot-timeout', () => {
  if (!state.authState.uid) {
    setAuthGateVisibility(false);
    cargarPreviewPortada(false);
  }
});

document.addEventListener('DOMContentLoaded', () => {
  initDialogClosedByFallback();
  initDialogAccessibility();
  initLayoutSelectors();
  applySiteConfigToDOM();
  initLandingInteractions();
  // Si existe indicio de sesión activa (`data-auth-pending`), evita mostrar la portada hasta que Firebase confirme
  if (document.documentElement.getAttribute('data-auth-pending') !== 'true') {
    setAuthGateVisibility(false);
    cargarPreviewPortada(false);
  }
  bindEvents();
  aplicarDatosUsuarioUI();
  construirActividadesWizard();
  actualizarContadores();
  renderizarPerfiles();
  conectarFirebaseBridge();
  handleHashRoute();
});
