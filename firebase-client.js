/* ==========================================================================
   firebase-client.js — Firebase Auth (Google) & Private Per-User Firestore Sync
   - Inicialización directa sin fetch bloqueante + persistencia local multi-tab
   - Sin correos admin quemados: Custom Claim `admin == true` + /siteConfig/admins
   - Estructura lista para suscripción pagada (Custom Claim `activeSub` o /subscriptions/{uid})
   - Subcolecciones normalizadas: /folders/{id} y /starred/{id} (con migración automática)
   - writeBatch en bloques de hasta 500 ops + updateDoc parcial para CRM
   - Logs sin PII (solo code, operationType y path)
   ========================================================================== */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {
  initializeFirestore,
  getFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  collection,
  query,
  limit,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  onSnapshot,
  serverTimestamp,
  getDoc
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

import {
  sanitizeOfficialUrl,
  shortDeterministicHash,
  getBogotaDateISO,
  EMAIL_REGEX
} from './js/security.js?v=16';

/* ==========================================================================
   CONFIGURACIÓN DIRECTA (sin fetch bloqueante al arranque)
   ========================================================================== */
const FIREBASE_CONFIG = Object.freeze({
  apiKey: 'AIzaSyAaK7zrtzAE1Dz7FwftIIGHQ4Yum8PjdOs',
  appId: '1:181539490922:web:2448b4e97fa135e5b20e13',
  authDomain: 'essential-castle-0m2sj.firebaseapp.com',
  messagingSenderId: '181539490922',
  projectId: 'essential-castle-0m2sj',
  projectNumber: '181539490922',
  storageBucket: 'essential-castle-0m2sj.firebasestorage.app',
  version: '2',
  firestoreDatabaseId: 'secop-licitaciones-db'
});

/**
 * Bandera de transición para pasarela de pagos (Wompi / Mercado Pago):
 * - `false`: cualquier usuario autenticado con Google accede a la plataforma.
 * - `true`: exige Custom Claim `activeSub === true` o documento `/subscriptions/{uid}`
 *   con `status === 'active'` (escrito exclusivamente por backend/webhook).
 * Los administradores verificados siempre conservan acceso.
 */
export const REQUIRE_ACTIVE_SUB = false;

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
});

const SITE_CONFIG_CACHE_KEY = 'secop_site_config_cache_v1';
const SITE_CONFIG_CACHE_TTL_MS = 15 * 60 * 1000; // 15 min
const SESSION_HINT_KEY = 'secop_session_hint';
const DEVICE_SESSION_KEY = 'secop_device_session_id';
const BATCH_CHUNK_SIZE = 450; // Margen seguro bajo el límite oficial de 500 ops/batch

const ALLOWED_STAGES = new Set([
  'Por revisar',
  'Estudiando pliegos',
  'Preparando oferta',
  'Presentada',
  'Adjudicada',
  'Descartada'
]);

const ALLOWED_CHECKLIST_KEYS = ['previos', 'pliego', 'rup', 'poliza', 'economica', 'cargue'];

function clampStr(val, maxLen, fallback = '') {
  const s = String(val == null ? fallback : val).trim();
  return s.slice(0, maxLen);
}

/**
 * Genera ID seguro de documento Firestore (<= 80 chars) con sufijo hash determinístico
 * para eliminar cualquier riesgo de colisión al truncar identificadores largos.
 */
export function safeDocId(raw) {
  const source = String(raw || 'doc');
  const cleaned = encodeURIComponent(source)
    .replace(/%/g, '_')
    .replace(/\./g, '_');
  const hash = shortDeterministicHash(source);
  const maxPrefix = 80 - hash.length - 1;
  const prefix = cleaned.slice(0, maxPrefix) || 'doc';
  return `${prefix}_${hash}`;
}

function resolveDocId(rawKey, docIdOverride = '') {
  if (typeof docIdOverride === 'string' && docIdOverride.trim()) {
    return docIdOverride.trim();
  }
  return safeDocId(rawKey);
}

const starredDocIdMap = new Map();
const folderDocIdMap = new Map();
const profileDocIdMap = new Map();

function sanitizeChecklist(chk) {
  const out = {};
  if (chk && typeof chk === 'object') {
    ALLOWED_CHECKLIST_KEYS.forEach(k => {
      if (typeof chk[k] === 'boolean') out[k] = chk[k];
    });
  }
  return out;
}

function setSessionHint(active) {
  try {
    if (active) window.localStorage.setItem(SESSION_HINT_KEY, '1');
    else window.localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // noop
  }
  document.documentElement.removeAttribute('data-auth-pending');
}

/* ==========================================================================
   INICIALIZACIÓN DE FIREBASE CON PERSISTENCIA MULTI-TAB EN INDEXEDDB
   ========================================================================== */
const app = initializeApp(FIREBASE_CONFIG);

let db;
try {
  db = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      })
    },
    FIREBASE_CONFIG.firestoreDatabaseId
  );
} catch {
  db = getFirestore(app, FIREBASE_CONFIG.firestoreDatabaseId);
}

const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let activeUnsubs = [];
let currentUser = null;
let pendingClaimSessionId = null;
let sessionDisplacedNotified = false;

function generateDeviceSessionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `sid_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `sid_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
}

function getStoredDeviceSessionId() {
  try {
    const sid = (window.localStorage.getItem(DEVICE_SESSION_KEY) || '').trim();
    return sid.length >= 8 && sid.length <= 128 ? sid : '';
  } catch {
    return '';
  }
}

function setStoredDeviceSessionId(sid) {
  try {
    if (sid) window.localStorage.setItem(DEVICE_SESSION_KEY, sid);
    else window.localStorage.removeItem(DEVICE_SESSION_KEY);
  } catch {
    // noop
  }
}

function clearListeners() {
  activeUnsubs.forEach(u => {
    try { u(); } catch { /* noop */ }
  });
  activeUnsubs = [];
  starredDocIdMap.clear();
  folderDocIdMap.clear();
  profileDocIdMap.clear();
}

/**
 * Registra únicamente código, operación y ruta — NUNCA PII (sin email, uid ni providerInfo).
 */
function handleFirestoreError(error, operationType, path) {
  const code = error && error.code ? String(error.code) : 'firestore/unknown';
  const errInfo = { code, operationType, path };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  const outErr = new Error(`Firestore ${operationType} error (${code}) at ${path}`);
  outErr.code = code;
  outErr.operationType = operationType;
  outErr.path = path;
  throw outErr;
}

/**
 * Variante segura para callbacks de error de `onSnapshot`: registra sin PII y
 * nunca lanza excepción no capturada dentro del SDK de Firestore.
 */
function logFirestoreListenerError(error, path, onListenerError) {
  const code = error && error.code ? String(error.code) : 'firestore/unknown';
  console.error('Firestore Listener Error:', JSON.stringify({ code, operationType: OperationType.LIST, path }));
  if (code === 'permission-denied' && typeof onListenerError === 'function') {
    onListenerError(code, path);
  }
}

/* ==========================================================================
   EJECUTOR DE WRITEBATCH EN BLOQUES DE HASTA 500 OPERACIONES
   ========================================================================== */
async function commitBatchOperations(operations, pathLabel = 'batch') {
  if (!Array.isArray(operations) || operations.length === 0) return;
  try {
    for (let i = 0; i < operations.length; i += BATCH_CHUNK_SIZE) {
      const slice = operations.slice(i, i + BATCH_CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of slice) {
        if (op.type === 'set') {
          batch.set(op.ref, op.data, op.options || undefined);
        } else if (op.type === 'update') {
          batch.update(op.ref, op.data);
        } else if (op.type === 'delete') {
          batch.delete(op.ref);
        }
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, pathLabel);
  }
}

/* ==========================================================================
   AUTENTICACIÓN GOOGLE + VERIFICACIÓN DE ADMIN (CUSTOM CLAIM) Y SUSCRIPCIÓN
   ========================================================================== */
function buildStandaloneUrl() {
  const u = new URL(window.location.href);
  if (u.hostname === '127.0.0.1') u.hostname = 'localhost';
  return u.toString();
}

async function signInWithGoogle() {
  if (window.location.hostname === '127.0.0.1') {
    window.location.replace(buildStandaloneUrl());
    return null;
  }

  // Nuevo inicio de sesión explícito: reclama la sesión única para este dispositivo
  const nextSid = generateDeviceSessionId();
  pendingClaimSessionId = nextSid;
  sessionDisplacedNotified = false;

  try {
    const res = await signInWithPopup(auth, googleProvider);
    setStoredDeviceSessionId(nextSid);
    return res.user;
  } catch (err) {
    pendingClaimSessionId = null;
    const code = err && err.code ? err.code : '';
    if (
      window.self !== window.top ||
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/unauthorized-domain'
    ) {
      if (typeof window.__onFirebaseAuthFallback === 'function') {
        window.__onFirebaseAuthFallback(buildStandaloneUrl(), code);
      }
    }
    throw err;
  }
}

async function signOutGoogle() {
  pendingClaimSessionId = null;
  clearListeners();
  setSessionHint(false);
  await signOut(auth);
}

/**
 * Reclama o valida la sesión única por dispositivo en `/users/{uid}`.
 * - En un login explícito (`claimSid`), sobrescribe `activeSessionId` para desplazar otros dispositivos.
 * - En recargas pasivas, si otro dispositivo ya reclamó la sesión, devuelve `{ displaced: true }` sin sobrescribir.
 */
async function syncDeviceSession(user, explicitClaimSid = '') {
  const displayName = clampStr(user.displayName || 'Usuario', 100) || 'Usuario';
  const ref = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;

  if (explicitClaimSid) {
    setStoredDeviceSessionId(explicitClaimSid);
    try {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        activeSessionId: explicitClaimSid,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    }
    return { displaced: false, sessionId: explicitClaimSid, displayName };
  }

  let localSid = getStoredDeviceSessionId();
  try {
    const snap = await getDoc(ref);
    const data = snap.exists() ? snap.data() : null;
    const remoteSid = data && typeof data.activeSessionId === 'string'
      ? data.activeSessionId.trim()
      : '';
    const remoteName = data && typeof data.displayName === 'string'
      ? data.displayName
      : '';

    if (remoteSid && localSid && remoteSid !== localSid) {
      return { displaced: true, sessionId: localSid, displayName };
    }
    if (remoteSid && !localSid) {
      // Dispositivo distinto sin ID local pero ya existe sesión activa remota -> exigir nuevo login
      return { displaced: true, sessionId: '', displayName };
    }
    if (remoteSid && localSid && remoteSid === localSid && remoteName === displayName) {
      // Sin cambios: evitar escritura redundante en cada recarga (F5)
      return { displaced: false, sessionId: localSid, displayName };
    }

    if (!localSid) {
      localSid = generateDeviceSessionId();
      setStoredDeviceSessionId(localSid);
    }

    await setDoc(ref, {
      uid: user.uid,
      displayName,
      activeSessionId: localSid,
      updatedAt: serverTimestamp()
    });
    return { displaced: false, sessionId: localSid, displayName };
  } catch (err) {
    const code = err && typeof err.code === 'string' ? err.code : '';
    const msg = err && typeof err.message === 'string' ? err.message : '';
    if (code === 'unavailable' || code === 'failed-precondition' || /offline|network/i.test(msg)) {
      return { displaced: false, sessionId: localSid, displayName, offline: true };
    }
    handleFirestoreError(err, OperationType.WRITE, path);
    return { displaced: false, sessionId: localSid, displayName };
  }
}

function attachSingleDeviceWatcher(uid, localSessionId, callbacks) {
  if (!localSessionId) return;
  const ref = doc(db, 'users', uid);
  activeUnsubs.push(
    onSnapshot(
      ref,
      snap => {
        if (snap.metadata && snap.metadata.hasPendingWrites) return;
        if (!snap.exists()) return;
        const remoteSid = typeof snap.data()?.activeSessionId === 'string'
          ? snap.data().activeSessionId.trim()
          : '';
        if (remoteSid && remoteSid !== localSessionId && !sessionDisplacedNotified) {
          sessionDisplacedNotified = true;
          pendingClaimSessionId = null;
          clearListeners();
          setSessionHint(false);
          signOut(auth).catch(() => { /* noop */ });
          if (typeof callbacks.onSessionDisplaced === 'function') {
            callbacks.onSessionDisplaced();
          }
        }
      },
      () => { /* noop en error transitorio de red */ }
    )
  );
}

/**
 * Verifica permisos administrativos y estado de suscripción sin correos quemados:
 * 1) Lee Custom Claims del token ID (`admin === true`, `activeSub === true`).
 * 2) Consulta `/siteConfig/admins` automáticamente SOLO si `hasClaimAdmin === true`
 *    (evita lecturas PERMISSION_DENIED en cada login de usuarios normales).
 * 3) Los administradores secundarios se validan bajo demanda con `verifySecondaryAdminAccess()`.
 * 4) Evalúa suscripción activa vía claim `activeSub` o documento `/subscriptions/{uid}`.
 */
async function checkAdminStatus(user) {
  if (!user || !user.emailVerified || !user.email) {
    return { isAdmin: false, isPrimaryAdmin: false, adminEmails: [], hasActiveSub: !REQUIRE_ACTIVE_SUB };
  }

  let hasClaimAdmin = false;
  let hasClaimSub = false;

  try {
    const tokenRes = await user.getIdTokenResult();
    const claims = tokenRes && tokenRes.claims ? tokenRes.claims : {};
    hasClaimAdmin = claims.admin === true;
    hasClaimSub = claims.activeSub === true;
  } catch {
    // fallback silencioso
  }

  const isAdmin = hasClaimAdmin;
  let adminEmails = [];

  if (hasClaimAdmin) {
    try {
      const snap = await getDoc(doc(db, 'siteConfig', 'admins'));
      if (snap.exists()) {
        const data = snap.data();
        adminEmails = Array.isArray(data.adminEmails)
          ? data.adminEmails.map(e => String(e || '').trim().toLowerCase()).filter(Boolean)
          : [];
      }
    } catch {
      adminEmails = [];
    }
  }

  let hasActiveSub = !REQUIRE_ACTIVE_SUB || isAdmin || hasClaimSub;
  if (!hasActiveSub) {
    try {
      const subSnap = await getDoc(doc(db, 'subscriptions', user.uid));
      if (subSnap.exists()) {
        const subData = subSnap.data();
        const notExpired =
          !subData.currentPeriodEnd ||
          (typeof subData.currentPeriodEnd.toMillis === 'function' && subData.currentPeriodEnd.toMillis() > Date.now());
        hasActiveSub = subData.status === 'active' && notExpired;
      }
    } catch {
      hasActiveSub = false;
    }
  }

  return { isAdmin, isPrimaryAdmin: hasClaimAdmin, adminEmails, hasActiveSub };
}

/**
 * Validación bajo demanda para administradores secundarios listados en `/siteConfig/admins`.
 * Solo se invoca cuando un usuario sin Custom Claim intenta abrir el panel admin (Ctrl+Shift+A).
 */
async function verifySecondaryAdminAccess() {
  if (!currentUser || !currentUser.emailVerified || !currentUser.email) {
    return { isAdmin: false, adminEmails: [] };
  }
  const email = String(currentUser.email).trim().toLowerCase();
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'admins'));
    if (!snap.exists()) return { isAdmin: false, adminEmails: [] };
    const data = snap.data();
    const list = Array.isArray(data.adminEmails)
      ? data.adminEmails.map(e => String(e || '').trim().toLowerCase()).filter(Boolean)
      : [];
    if (list.includes(email)) {
      return { isAdmin: true, adminEmails: list };
    }
    return { isAdmin: false, adminEmails: [] };
  } catch {
    // permission-denied o fallo de red: nunca lanzar error ni exponer PII
    return { isAdmin: false, adminEmails: [] };
  }
}

/* ==========================================================================
   BUILDERS DE PAYLOADS VALIDADOS (ALINEADOS 100% CON firestore.rules)
   ========================================================================== */
function buildTrackedPayload(uid, processKey, item) {
  const portal = item._portal === 'S1' ? 'S1' : 'S2';
  const stage = ALLOWED_STAGES.has(item._estadoSeguimiento) ? item._estadoSeguimiento : 'Por revisar';
  const priceNum = Number(item.precio_base);
  const safePrice = Number.isFinite(priceNum) && priceNum >= 0 ? Math.min(priceNum, 1e15) : 0;
  const adjNum = Number(item.valor_adjudicado);
  const safeAdj = Number.isFinite(adjNum) && adjNum >= 0 ? Math.min(adjNum, 1e15) : 0;

  return {
    ownerId: uid,
    processKey: clampStr(processKey, 200) || 'sin-id',
    portal,
    id_del_proceso: clampStr(item.id_del_proceso, 150),
    referencia_del_proceso: clampStr(item.referencia_del_proceso, 200),
    entidad: clampStr(item.entidad || 'Entidad no informada', 300) || 'Entidad no informada',
    nit_entidad: clampStr(item.nit_entidad, 50),
    departamento_entidad: clampStr(item.departamento_entidad, 100),
    ciudad_entidad: clampStr(item.ciudad_entidad, 100),
    nombre_del_procedimiento: clampStr(item.nombre_del_procedimiento || 'Sin objeto registrado', 1000) || 'Sin objeto registrado',
    descripci_n_del_procedimiento: clampStr(item.descripci_n_del_procedimiento, 2500),
    fase: clampStr(item.fase, 150),
    modalidad_de_contratacion: clampStr(item.modalidad_de_contratacion, 200),
    tipo_de_contrato: clampStr(item.tipo_de_contrato, 150),
    codigo_principal_de_categoria: clampStr(item.codigo_principal_de_categoria, 80),
    precio_base: safePrice,
    duracion_texto: clampStr(item.duracion_texto, 100),
    fecha_de_publicacion_del: clampStr(item.fecha_de_publicacion_del, 40),
    fecha_de_ultima_publicaci: clampStr(item.fecha_de_ultima_publicaci, 40),
    fecha_de_recepcion_de: clampStr(item.fecha_de_recepcion_de, 40),
    adjudicado: clampStr(item.adjudicado, 40),
    valor_adjudicado: safeAdj,
    contratista: clampStr(item.contratista, 300),
    url_oficial: sanitizeOfficialUrl(item.url_oficial || (item.urlproceso && item.urlproceso.url) || ''),
    estadoSeguimiento: stage,
    notaSeguimiento: clampStr(item._notaSeguimiento, 2000),
    carpeta: clampStr(item._carpeta, 100),
    fechaRecordatorio: clampStr(item._fechaRecordatorio, 20),
    checklist: sanitizeChecklist(item._checklist),
    novedad: clampStr(item._novedad, 500),
    fechaGuardado: clampStr(item._fechaGuardado || getBogotaDateISO(), 20),
    updatedAt: serverTimestamp()
  };
}

function buildProfilePayload(uid, profile) {
  const rawId = profile && profile.id ? String(profile.id).trim() : '';
  const existingDocId = (profile && profile._docId) || (rawId && profileDocIdMap.get(rawId)) || '';
  const pid = resolveDocId(rawId || `preset_${Date.now()}`, existingDocId).slice(0, 80);
  const rawPortals = Array.isArray(profile.portals)
    ? profile.portals.filter(p => p === 'S1' || p === 'S2')
    : ['S2', 'S1'];
  const portals = rawPortals.length ? Array.from(new Set(rawPortals)) : ['S2', 'S1'];

  return {
    pid,
    payload: {
      ownerId: uid,
      id: pid,
      nombre: clampStr(profile.nombre || 'Perfil', 120) || 'Perfil',
      descripcion: clampStr(profile.descripcion, 400),
      unspsc: clampStr(profile.unspsc, 500),
      query: clampStr(profile.query, 200),
      portals,
      depto: clampStr(profile.depto, 80),
      ciudad: clampStr(profile.ciudad, 80),
      modalidad: clampStr(profile.modalidad || 'TODAS', 120),
      tipo: clampStr(profile.tipo, 80),
      minPrice: clampStr(profile.minPrice, 30),
      maxPrice: clampStr(profile.maxPrice, 30),
      fecha: clampStr(profile.fecha || '30', 10),
      fija: Boolean(profile.fija),
      updatedAt: serverTimestamp()
    }
  };
}

function buildTrashPayload(uid, processKey, item) {
  return {
    ownerId: uid,
    processKey: clampStr(processKey, 200) || 'sin-id',
    portal: item._portal === 'S1' ? 'S1' : 'S2',
    entidad: clampStr(item.entidad || 'Entidad', 300) || 'Entidad',
    referencia_del_proceso: clampStr(item.referencia_del_proceso, 200),
    nombre_del_procedimiento: clampStr(item.nombre_del_procedimiento, 500),
    fechaPapelera: clampStr(item._fechaPapelera || getBogotaDateISO(), 20),
    updatedAt: serverTimestamp()
  };
}

/* ==========================================================================
   OPERACIONES CRUD INDIVIDUALES Y POR LOTES (writeBatch / updateDoc)
   ========================================================================== */
async function saveTrackedProcess(uid, processKey, item, docIdOverride = '') {
  const docId = resolveDocId(processKey, docIdOverride || item?._docId);
  const path = `users/${uid}/tracked/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'tracked', docId), buildTrackedPayload(uid, processKey, item));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/**
 * Actualización parcial con updateDoc para CRM (evita reenviar ~30 campos por tecla).
 */
async function updateTrackedFields(uid, processKey, partial, docIdOverride = '') {
  const docId = resolveDocId(processKey, docIdOverride);
  const path = `users/${uid}/tracked/${docId}`;
  const patch = { updatedAt: serverTimestamp() };

  if ('_estadoSeguimiento' in partial) {
    patch.estadoSeguimiento = ALLOWED_STAGES.has(partial._estadoSeguimiento)
      ? partial._estadoSeguimiento
      : 'Por revisar';
  }
  if ('_notaSeguimiento' in partial) {
    patch.notaSeguimiento = clampStr(partial._notaSeguimiento, 2000);
  }
  if ('_carpeta' in partial) {
    patch.carpeta = clampStr(partial._carpeta, 100);
  }
  if ('_fechaRecordatorio' in partial) {
    patch.fechaRecordatorio = clampStr(partial._fechaRecordatorio, 20);
  }
  if ('_checklist' in partial) {
    patch.checklist = sanitizeChecklist(partial._checklist);
  }
  if ('_novedad' in partial) {
    patch.novedad = clampStr(partial._novedad, 500);
  }

  try {
    await updateDoc(doc(db, 'users', uid, 'tracked', docId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

async function deleteTrackedProcess(uid, processKey, docIdOverride = '') {
  const docId = resolveDocId(processKey, docIdOverride);
  const path = `users/${uid}/tracked/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tracked', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function batchSaveTracked(uid, entries) {
  const ops = entries.map(([processKey, item]) => ({
    type: 'set',
    ref: doc(db, 'users', uid, 'tracked', resolveDocId(processKey, item?._docId)),
    data: buildTrackedPayload(uid, processKey, item)
  }));
  await commitBatchOperations(ops, `users/${uid}/tracked`);
}

async function saveSearchProfile(uid, profile) {
  const { pid, payload } = buildProfilePayload(uid, profile);
  const path = `users/${uid}/profiles/${pid}`;
  try {
    await setDoc(doc(db, 'users', uid, 'profiles', pid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
  return pid;
}

async function batchSaveProfiles(uid, profiles, deleteIds = []) {
  const ops = [];
  profiles.forEach(p => {
    const { pid, payload } = buildProfilePayload(uid, p);
    ops.push({ type: 'set', ref: doc(db, 'users', uid, 'profiles', pid), data: payload });
  });
  deleteIds.forEach(entry => {
    const pid = typeof entry === 'object' && entry
      ? resolveDocId(entry.id, entry.docId || profileDocIdMap.get(entry.id))
      : resolveDocId(entry, profileDocIdMap.get(entry));
    ops.push({ type: 'delete', ref: doc(db, 'users', uid, 'profiles', pid) });
  });
  await commitBatchOperations(ops, `users/${uid}/profiles`);
}

async function deleteSearchProfile(uid, profileId, docIdOverride = '') {
  const pid = resolveDocId(profileId, docIdOverride || profileDocIdMap.get(profileId));
  const path = `users/${uid}/profiles/${pid}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'profiles', pid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function saveTrashedProcess(uid, processKey, item, docIdOverride = '') {
  const docId = resolveDocId(processKey, docIdOverride || item?._docId);
  const path = `users/${uid}/trash/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'trash', docId), buildTrashPayload(uid, processKey, item));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function batchSaveTrashed(uid, entries) {
  const ops = entries.map(([processKey, item]) => ({
    type: 'set',
    ref: doc(db, 'users', uid, 'trash', resolveDocId(processKey, item?._docId)),
    data: buildTrashPayload(uid, processKey, item)
  }));
  await commitBatchOperations(ops, `users/${uid}/trash`);
}

async function deleteTrashedProcess(uid, processKey, docIdOverride = '') {
  const docId = resolveDocId(processKey, docIdOverride);
  const path = `users/${uid}/trash/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'trash', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function batchDeleteTrashed(uid, itemsOrKeys) {
  const ops = itemsOrKeys.map(entry => {
    const docId = typeof entry === 'object' && entry
      ? resolveDocId(entry.key, entry.docId)
      : safeDocId(entry);
    return {
      type: 'delete',
      ref: doc(db, 'users', uid, 'trash', docId)
    };
  });
  await commitBatchOperations(ops, `users/${uid}/trash`);
}

/* --- Subcolecciones normalizadas: /folders/{folderId} y /starred/{docId} --- */
async function saveFolder(uid, folderName) {
  const cleanName = clampStr(folderName, 100);
  if (!cleanName) throw new Error('Nombre de carpeta vacío.');
  const fid = resolveDocId(cleanName.toLowerCase(), folderDocIdMap.get(cleanName));
  const path = `users/${uid}/folders/${fid}`;
  try {
    await setDoc(doc(db, 'users', uid, 'folders', fid), {
      ownerId: uid,
      id: fid,
      name: cleanName,
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
  return fid;
}

async function deleteFolderAndUnassign(uid, folderName, affectedTracked = []) {
  const cleanName = String(folderName || '').trim();
  const fid = resolveDocId(cleanName.toLowerCase(), folderDocIdMap.get(cleanName));
  const ops = [
    { type: 'delete', ref: doc(db, 'users', uid, 'folders', fid) }
  ];
  affectedTracked.forEach(entry => {
    const docId = typeof entry === 'object' && entry
      ? resolveDocId(entry.key, entry.docId)
      : safeDocId(entry);
    ops.push({
      type: 'update',
      ref: doc(db, 'users', uid, 'tracked', docId),
      data: { carpeta: '', updatedAt: serverTimestamp() }
    });
  });
  await commitBatchOperations(ops, `users/${uid}/folders/${fid}`);
}

async function saveStarredProcess(uid, processKey) {
  const docId = resolveDocId(processKey, starredDocIdMap.get(processKey));
  const path = `users/${uid}/starred/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'starred', docId), {
      ownerId: uid,
      processKey: clampStr(processKey, 200) || 'sin-id',
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function deleteStarredProcess(uid, processKey, docIdOverride = '') {
  const docId = resolveDocId(processKey, docIdOverride || starredDocIdMap.get(processKey));
  const path = `users/${uid}/starred/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'starred', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function batchImportBackup(uid, {
  trackedEntries = [],
  trashEntries = [],
  folderNames = [],
  starredKeys = [],
  profiles = [],
  obsoleteProfileIds = []
}) {
  const ops = [];

  trackedEntries.forEach(([k, v]) => {
    ops.push({
      type: 'set',
      ref: doc(db, 'users', uid, 'tracked', safeDocId(k)),
      data: buildTrackedPayload(uid, k, v)
    });
  });

  trashEntries.forEach(([k, v]) => {
    ops.push({
      type: 'set',
      ref: doc(db, 'users', uid, 'trash', safeDocId(k)),
      data: buildTrashPayload(uid, k, v)
    });
  });

  folderNames.forEach(name => {
    const clean = clampStr(name, 100);
    if (!clean) return;
    const fid = safeDocId(clean.toLowerCase());
    ops.push({
      type: 'set',
      ref: doc(db, 'users', uid, 'folders', fid),
      data: { ownerId: uid, id: fid, name: clean, updatedAt: serverTimestamp() }
    });
  });

  starredKeys.forEach(k => {
    const cleanKey = clampStr(k, 200);
    if (!cleanKey) return;
    ops.push({
      type: 'set',
      ref: doc(db, 'users', uid, 'starred', safeDocId(cleanKey)),
      data: { ownerId: uid, processKey: cleanKey, updatedAt: serverTimestamp() }
    });
  });

  profiles.forEach(p => {
    const { pid, payload } = buildProfilePayload(uid, p);
    ops.push({ type: 'set', ref: doc(db, 'users', uid, 'profiles', pid), data: payload });
  });

  obsoleteProfileIds.forEach(id => {
    ops.push({ type: 'delete', ref: doc(db, 'users', uid, 'profiles', resolveDocId(id, profileDocIdMap.get(id))) });
  });

  await commitBatchOperations(ops, `users/${uid}/import`);
}

/**
 * Migración transparente y única desde el documento heredado `users/{uid}/meta/state`
 * hacia las subcolecciones normalizadas `/folders` y `/starred`.
 */
async function migrateLegacyMetaIfNeeded(uid) {
  const legacyRef = doc(db, 'users', uid, 'meta', 'state');
  try {
    const snap = await getDoc(legacyRef);
    if (!snap.exists()) return;
    const data = snap.data() || {};
    const folders = Array.isArray(data.folders) ? data.folders.slice(0, 100) : [];
    const starredKeys = Array.isArray(data.starredKeys) ? data.starredKeys.slice(0, 500) : [];

    const ops = [];
    folders.forEach(f => {
      const clean = clampStr(f, 100);
      if (!clean) return;
      const fid = safeDocId(clean.toLowerCase());
      ops.push({
        type: 'set',
        ref: doc(db, 'users', uid, 'folders', fid),
        data: { ownerId: uid, id: fid, name: clean, updatedAt: serverTimestamp() }
      });
    });
    starredKeys.forEach(k => {
      const clean = clampStr(k, 200);
      if (!clean) return;
      ops.push({
        type: 'set',
        ref: doc(db, 'users', uid, 'starred', safeDocId(clean)),
        data: { ownerId: uid, processKey: clean, updatedAt: serverTimestamp() }
      });
    });
    ops.push({ type: 'delete', ref: legacyRef });
    await commitBatchOperations(ops, `users/${uid}/meta/migration`);
  } catch {
    // Si no existe o no requiere migración, ignorar de forma segura
  }
}

/* ==========================================================================
   LISTENERS DE USUARIO CON LÍMITES RAZONABLES (SIN getDocFromServer REDUNDANTE)
   ========================================================================== */
function attachUserListeners(uid, callbacks) {
  clearListeners();

  // 1. Tracked processes (limit 500)
  activeUnsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'tracked'), limit(500)),
      snap => {
        const map = {};
        snap.forEach(d => {
          const data = d.data();
          const key = data.processKey || d.id;
          map[key] = {
            ...data,
            _docId: d.id,
            _portal: data.portal || 'S2',
            _estadoSeguimiento: data.estadoSeguimiento || 'Por revisar',
            _notaSeguimiento: data.notaSeguimiento || '',
            _carpeta: data.carpeta || '',
            _fechaRecordatorio: data.fechaRecordatorio || '',
            _checklist: data.checklist || {},
            _novedad: data.novedad || '',
            _fechaGuardado: data.fechaGuardado || ''
          };
        });
        callbacks.onTracked(map);
      },
      err => logFirestoreListenerError(err, `users/${uid}/tracked`, callbacks.onListenerError)
    )
  );

  // 2. Search profiles (limit 100)
  activeUnsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'profiles'), limit(100)),
      snap => {
        const list = [];
        profileDocIdMap.clear();
        snap.forEach(d => {
          const data = d.data();
          const pid = data.id || d.id;
          profileDocIdMap.set(pid, d.id);
          list.push({
            id: pid,
            _docId: d.id,
            nombre: data.nombre || 'Perfil',
            descripcion: data.descripcion || '',
            unspsc: data.unspsc || '',
            query: data.query || '',
            portals: Array.isArray(data.portals) ? data.portals : ['S2', 'S1'],
            depto: data.depto || '',
            ciudad: data.ciudad || '',
            modalidad: data.modalidad || 'TODAS',
            tipo: data.tipo || '',
            minPrice: data.minPrice || '',
            maxPrice: data.maxPrice || '',
            fecha: data.fecha || '30',
            fija: Boolean(data.fija)
          });
        });
        callbacks.onProfiles(list);
      },
      err => logFirestoreListenerError(err, `users/${uid}/profiles`, callbacks.onListenerError)
    )
  );

  // 3. Trashed processes (limit 300)
  activeUnsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'trash'), limit(300)),
      snap => {
        const map = {};
        snap.forEach(d => {
          const data = d.data();
          const key = data.processKey || d.id;
          map[key] = {
            ...data,
            _docId: d.id,
            _portal: data.portal || 'S2',
            _fechaPapelera: data.fechaPapelera || ''
          };
        });
        callbacks.onTrash(map);
      },
      err => logFirestoreListenerError(err, `users/${uid}/trash`, callbacks.onListenerError)
    )
  );

  // 4. Folders subcollection (limit 100)
  activeUnsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'folders'), limit(100)),
      snap => {
        const names = [];
        folderDocIdMap.clear();
        snap.forEach(d => {
          const data = d.data();
          if (data && typeof data.name === 'string' && data.name.trim()) {
            const clean = data.name.trim();
            names.push(clean);
            folderDocIdMap.set(clean, d.id);
          }
        });
        names.sort((a, b) => a.localeCompare(b, 'es'));
        callbacks.onFolders(names);
      },
      err => logFirestoreListenerError(err, `users/${uid}/folders`, callbacks.onListenerError)
    )
  );

  // 5. Starred subcollection (limit 500)
  activeUnsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'starred'), limit(500)),
      snap => {
        const map = {};
        starredDocIdMap.clear();
        snap.forEach(d => {
          const data = d.data();
          const key = data && data.processKey ? data.processKey : d.id;
          map[key] = true;
          starredDocIdMap.set(key, d.id);
        });
        callbacks.onStarred(map);
      },
      err => logFirestoreListenerError(err, `users/${uid}/starred`, callbacks.onListenerError)
    )
  );
}

/* ==========================================================================
   CONFIGURACIÓN PÚBLICA DEL SITIO: getDoc + CACHÉ localStorage CON TTL
   (Evita abrir un WebSocket onSnapshot a cada visitante anónimo)
   ========================================================================== */
function readCachedSiteConfig() {
  try {
    const raw = window.localStorage.getItem(SITE_CONFIG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.data) return null;
    return {
      data: parsed.data,
      expired: (Number(parsed.expiresAt) || 0) <= Date.now()
    };
  } catch {
    return null;
  }
}

function writeCachedSiteConfig(data) {
  try {
    window.localStorage.setItem(SITE_CONFIG_CACHE_KEY, JSON.stringify({
      savedAt: Date.now(),
      expiresAt: Date.now() + SITE_CONFIG_CACHE_TTL_MS,
      data
    }));
  } catch {
    // noop
  }
}

async function loadSiteConfig(onConfig, { forceRefresh = false } = {}) {
  const cached = readCachedSiteConfig();
  if (cached && cached.data) {
    onConfig(cached.data);
    if (!forceRefresh && !cached.expired) {
      return cached.data;
    }
  }

  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'public'));
    if (snap.exists()) {
      const data = snap.data();
      writeCachedSiteConfig(data);
      onConfig(data);
      return data;
    }
    if (!cached) onConfig(null);
    return null;
  } catch {
    if (!cached) onConfig(null);
    return null;
  }
}

/* ==========================================================================
   GUARDADO ESTRICTO DE CONFIGURACIÓN ADMIN (SIN CLAMPING NI DESCARTES SILENCIOSOS)
   ========================================================================== */
async function saveSiteConfig(uid, cfg) {
  const path = 'siteConfig/public';
  const monthlyNum = Number(cfg.monthlyPrice);
  const monthsNum = Number(cfg.annualMonthsCharged);
  const email = String(cfg.contactEmail || '').trim();

  if (!Number.isInteger(monthlyNum) || monthlyNum < 0 || monthlyNum > 10000000) {
    throw new Error('El precio mensual debe ser un entero entre 0 y 10.000.000 COP.');
  }
  if (!Number.isInteger(monthsNum) || monthsNum < 1 || monthsNum > 12) {
    throw new Error('Los meses del plan anual deben ser un entero entre 1 y 12.');
  }
  if (!EMAIL_REGEX.test(email) || email.length > 120) {
    throw new Error('El correo de contacto no tiene un formato válido.');
  }

  const requiredBounds = [
    ['brandName', 'Nombre de la plataforma', 80],
    ['heroTitle', 'Título principal', 180],
    ['heroSubtitle', 'Subtítulo', 500],
    ['aboutTitle', 'Título Nosotros', 120],
    ['aboutText', 'Texto Nosotros', 3000],
    ['privacyPolicy', 'Política de privacidad', 20000],
    ['termsConditions', 'Términos y condiciones', 20000],
    ['cookiesPolicy', 'Política de cookies', 20000]
  ];
  for (const [k, label, maxLen] of requiredBounds) {
    const v = String(cfg[k] || '').trim();
    if (!v || v.length > maxLen) {
      throw new Error(`El campo "${label}" es obligatorio y debe tener máximo ${maxLen} caracteres.`);
    }
  }

  const payload = {
    brandName: String(cfg.brandName).trim(),
    heroTitle: String(cfg.heroTitle).trim(),
    heroSubtitle: String(cfg.heroSubtitle).trim(),
    monthlyPrice: monthlyNum,
    annualMonthsCharged: monthsNum,
    contactEmail: email,
    aboutTitle: String(cfg.aboutTitle).trim(),
    aboutText: String(cfg.aboutText).trim(),
    stat1Value: String(cfg.stat1Value || '').trim(),
    stat1Label: String(cfg.stat1Label || '').trim(),
    stat2Value: String(cfg.stat2Value || '').trim(),
    stat2Label: String(cfg.stat2Label || '').trim(),
    stat3Value: String(cfg.stat3Value || '').trim(),
    stat3Label: String(cfg.stat3Label || '').trim(),
    stat4Value: String(cfg.stat4Value || '').trim(),
    stat4Label: String(cfg.stat4Label || '').trim(),
    privacyPolicy: String(cfg.privacyPolicy).trim(),
    termsConditions: String(cfg.termsConditions).trim(),
    cookiesPolicy: String(cfg.cookiesPolicy).trim(),
    updatedAt: serverTimestamp(),
    updatedBy: uid
  };

  try {
    await setDoc(doc(db, 'siteConfig', 'public'), payload);
    writeCachedSiteConfig({ ...payload, updatedAt: null });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function saveAdminEmails(uid, emails) {
  const path = 'siteConfig/admins';
  if (!Array.isArray(emails)) {
    throw new Error('La lista de correos administradores debe ser un arreglo.');
  }
  const normalized = [];
  const seen = new Set();
  for (const raw of emails) {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean) continue;
    if (clean.length > 120 || !EMAIL_REGEX.test(clean)) {
      throw new Error(`Correo administrador inválido: "${raw}"`);
    }
    if (!seen.has(clean)) {
      seen.add(clean);
      normalized.push(clean);
    }
  }
  if (normalized.length > 10) {
    throw new Error('Se permiten máximo 10 correos administradores adicionales.');
  }

  try {
    await setDoc(doc(db, 'siteConfig', 'admins'), {
      adminEmails: normalized,
      updatedAt: serverTimestamp(),
      updatedBy: uid
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/* ==========================================================================
   PUENTE GLOBAL EXPUESTO PARA app.js
   ========================================================================== */
window.FirebaseBridge = {
  ready: true,
  REQUIRE_ACTIVE_SUB,
  getCurrentUser: () => currentUser,
  signInWithGoogle,
  signOutGoogle,
  saveTrackedProcess,
  updateTrackedFields,
  deleteTrackedProcess,
  batchSaveTracked,
  saveSearchProfile,
  batchSaveProfiles,
  deleteSearchProfile,
  saveTrashedProcess,
  batchSaveTrashed,
  deleteTrashedProcess,
  batchDeleteTrashed,
  saveFolder,
  deleteFolderAndUnassign,
  saveStarredProcess,
  deleteStarredProcess,
  batchImportBackup,
  loadSiteConfig,
  saveSiteConfig,
  saveAdminEmails,
  verifySecondaryAdminAccess,
  subscribeAuth(callbacks) {
    return onAuthStateChanged(auth, user => {
      currentUser = user;
      if (user) {
        setSessionHint(true);
        const immediateName = clampStr(user.displayName || 'Usuario', 100) || 'Usuario';
        const claimSid = pendingClaimSessionId || '';
        const isExplicitClaim = Boolean(claimSid);
        pendingClaimSessionId = null;
        sessionDisplacedNotified = false;

        // 1. Disparar UI inmediatamente sin bloquear por llamadas a Firestore
        callbacks.onSignedIn({
          uid: user.uid,
          displayName: immediateName,
          isAdmin: false,
          isPrimaryAdmin: false,
          adminEmails: [],
          hasActiveSub: !REQUIRE_ACTIVE_SUB
        });

        // 2. En login explícito conectamos listeners al instante; en recarga pasiva esperamos
        //    confirmación de syncDeviceSession para no leer colecciones si el dispositivo fue desplazado.
        if (isExplicitClaim) {
          attachUserListeners(user.uid, callbacks);
          migrateLegacyMetaIfNeeded(user.uid);
        }

        // 3. Validar/reclamar sesión única y resolver permisos/suscripción en paralelo
        Promise.allSettled([
          syncDeviceSession(user, claimSid),
          checkAdminStatus(user)
        ]).then(([sessionRes, accessRes]) => {
          if (currentUser !== user) return;

          if (sessionRes.status === 'fulfilled' && sessionRes.value) {
            if (sessionRes.value.displaced) {
              sessionDisplacedNotified = true;
              clearListeners();
              setSessionHint(false);
              signOut(auth).catch(() => { /* noop */ });
              if (typeof callbacks.onSessionDisplaced === 'function') {
                callbacks.onSessionDisplaced();
              }
              return;
            }
            if (!isExplicitClaim) {
              attachUserListeners(user.uid, callbacks);
              migrateLegacyMetaIfNeeded(user.uid);
            }
            attachSingleDeviceWatcher(user.uid, sessionRes.value.sessionId, callbacks);
          } else if (!isExplicitClaim) {
            attachUserListeners(user.uid, callbacks);
            migrateLegacyMetaIfNeeded(user.uid);
          }

          if (accessRes.status === 'fulfilled' && typeof callbacks.onAccessResolved === 'function') {
            callbacks.onAccessResolved(accessRes.value);
          }
        });
      } else {
        clearListeners();
        setSessionHint(false);
        callbacks.onSignedOut();
      }
    });
  }
};

window.dispatchEvent(new Event('firebase-bridge-ready'));
