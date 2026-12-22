/* ==========================================================================
   Firebase Auth (Google Sign-In) & Private Per-User Firestore Sync
   Matches firebase-blueprint.json and firestore.rules 100%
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
  getFirestore,
  doc,
  collection,
  setDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  getDoc,
  getDocFromServer
} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const FALLBACK_CONFIG = {
  apiKey: 'AIzaSyAaK7zrtzAE1Dz7FwftIIGHQ4Yum8PjdOs',
  appId: '1:181539490922:web:2448b4e97fa135e5b20e13',
  authDomain: 'essential-castle-0m2sj.firebaseapp.com',
  messagingSenderId: '181539490922',
  projectId: 'essential-castle-0m2sj',
  projectNumber: '181539490922',
  storageBucket: 'essential-castle-0m2sj.firebasestorage.app',
  version: '2',
  firestoreDatabaseId: 'secop-licitaciones-db'
};

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
});

const ALLOWED_STAGES = new Set([
  'Por revisar',
  'Estudiando pliegos',
  'Preparando oferta',
  'Presentada',
  'Adjudicada',
  'Descartada'
]);

const ALLOWED_CHECKLIST_KEYS = ['previos', 'pliego', 'rup', 'poliza', 'economica', 'cargue'];
const URL_REGEX = /^https?:\/\/[a-zA-Z0-9][a-zA-Z0-9.-]*\.[a-zA-Z]{2,}(:[0-9]{1,5})?(\/.*)?$/;

async function loadFirebaseConfig() {
  try {
    const resp = await fetch('./firebase-applet-config.json', { cache: 'no-store' });
    if (resp.ok) {
      const cfg = await resp.json();
      if (cfg && cfg.projectId && cfg.apiKey) return cfg;
    }
  } catch (_) {
    // Fallback to bundled config when opened locally or offline
  }
  return FALLBACK_CONFIG;
}

function clampStr(val, maxLen, fallback = '') {
  const s = String(val == null ? fallback : val).trim();
  return s.slice(0, maxLen);
}

function safeDocId(raw) {
  const cleaned = encodeURIComponent(String(raw || 'doc'))
    .replace(/%/g, '_')
    .replace(/\./g, '_');
  return cleaned.slice(0, 80) || 'doc';
}

function sanitizeUrl(url) {
  const s = clampStr(url, 1000);
  if (!s) return '';
  return URL_REGEX.test(s) ? s : '';
}

function sanitizeChecklist(chk) {
  const out = {};
  if (chk && typeof chk === 'object') {
    ALLOWED_CHECKLIST_KEYS.forEach(k => {
      if (typeof chk[k] === 'boolean') out[k] = chk[k];
    });
  }
  return out;
}

const firebaseConfig = await loadFirebaseConfig();
const app = initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let activeUnsubs = [];
let currentUser = null;

function clearListeners() {
  activeUnsubs.forEach(u => {
    try { u(); } catch (_) {}
  });
  activeUnsubs = [];
}

function handleFirestoreError(error, operationType, path) {
  const u = auth.currentUser;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u ? u.uid : null,
      email: u ? u.email : null,
      emailVerified: u ? u.emailVerified : null,
      isAnonymous: u ? u.isAnonymous : null,
      tenantId: u ? u.tenantId : null,
      providerInfo: u && Array.isArray(u.providerData)
        ? u.providerData.map(p => ({ providerId: p.providerId, email: p.email }))
        : []
    }
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function buildStandaloneUrl() {
  const u = new URL(window.location.href);
  if (u.hostname === '127.0.0.1') u.hostname = 'localhost';
  return u.toString();
}

async function signInWithGoogle() {
  // Normalize 127.0.0.1 to localhost before signInWithPopup
  if (window.location.hostname === '127.0.0.1') {
    window.location.replace(buildStandaloneUrl());
    return null;
  }

  try {
    const res = await signInWithPopup(auth, googleProvider);
    return res.user;
  } catch (err) {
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
  clearListeners();
  await signOut(auth);
}

async function ensureUserProfileDoc(user) {
  const displayName = clampStr(user.displayName || 'Usuario', 100) || 'Usuario';
  const ref = doc(db, 'users', user.uid);
  const path = `users/${user.uid}`;
  try {
    await setDoc(ref, {
      uid: user.uid,
      displayName,
      updatedAt: serverTimestamp()
    }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
  return displayName;
}

async function saveTrackedProcess(uid, processKey, item) {
  const docId = safeDocId(processKey);
  const path = `users/${uid}/tracked/${docId}`;
  const portal = item._portal === 'S1' ? 'S1' : 'S2';
  const stage = ALLOWED_STAGES.has(item._estadoSeguimiento) ? item._estadoSeguimiento : 'Por revisar';
  const priceNum = Number(item.precio_base);
  const safePrice = Number.isFinite(priceNum) && priceNum >= 0 ? Math.min(priceNum, 1e15) : 0;

  const payload = {
    ownerId: uid,
    processKey: clampStr(processKey, 200),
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
    fecha_de_recepcion_de: clampStr(item.fecha_de_recepcion_de, 40),
    contratista: clampStr(item.contratista, 300),
    url_oficial: sanitizeUrl(item.url_oficial || (item.urlproceso && item.urlproceso.url) || ''),
    estadoSeguimiento: stage,
    notaSeguimiento: clampStr(item._notaSeguimiento, 2000),
    carpeta: clampStr(item._carpeta, 100),
    fechaRecordatorio: clampStr(item._fechaRecordatorio, 20),
    checklist: sanitizeChecklist(item._checklist),
    novedad: clampStr(item._novedad, 500),
    fechaGuardado: clampStr(item._fechaGuardado || new Date().toISOString().slice(0, 10), 20),
    updatedAt: serverTimestamp()
  };

  try {
    await setDoc(doc(db, 'users', uid, 'tracked', docId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function deleteTrackedProcess(uid, processKey) {
  const docId = safeDocId(processKey);
  const path = `users/${uid}/tracked/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tracked', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function saveSearchProfile(uid, profile) {
  const pid = safeDocId(profile.id || ('preset_' + Date.now()));
  const path = `users/${uid}/profiles/${pid}`;
  const rawPortals = Array.isArray(profile.portals) ? profile.portals.filter(p => p === 'S1' || p === 'S2') : ['S2', 'S1'];
  const portals = rawPortals.length ? Array.from(new Set(rawPortals)) : ['S2', 'S1'];

  const payload = {
    ownerId: uid,
    id: pid,
    nombre: clampStr(profile.nombre || 'Perfil', 120) || 'Perfil',
    descripcion: clampStr(profile.descripcion, 400),
    unspsc: clampStr(profile.unspsc, 500),
    query: clampStr(profile.query, 200),
    portals,
    depto: clampStr(profile.depto, 80),
    ciudad: clampStr(profile.ciudad, 80),
    modalidad: clampStr(profile.modalidad || 'SOLO_OFERTABLES', 120),
    tipo: clampStr(profile.tipo, 80),
    minPrice: clampStr(profile.minPrice, 30),
    maxPrice: clampStr(profile.maxPrice, 30),
    fecha: clampStr(profile.fecha || '30', 10),
    fija: Boolean(profile.fija),
    updatedAt: serverTimestamp()
  };

  try {
    await setDoc(doc(db, 'users', uid, 'profiles', pid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
  return pid;
}

async function deleteSearchProfile(uid, profileId) {
  const pid = safeDocId(profileId);
  const path = `users/${uid}/profiles/${pid}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'profiles', pid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function saveTrashedProcess(uid, processKey, item) {
  const docId = safeDocId(processKey);
  const path = `users/${uid}/trash/${docId}`;
  const payload = {
    ownerId: uid,
    processKey: clampStr(processKey, 200),
    portal: item._portal === 'S1' ? 'S1' : 'S2',
    entidad: clampStr(item.entidad || 'Entidad', 300) || 'Entidad',
    referencia_del_proceso: clampStr(item.referencia_del_proceso, 200),
    nombre_del_procedimiento: clampStr(item.nombre_del_procedimiento, 500),
    fechaPapelera: clampStr(item._fechaPapelera || new Date().toISOString().slice(0, 10), 20),
    updatedAt: serverTimestamp()
  };
  try {
    await setDoc(doc(db, 'users', uid, 'trash', docId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function deleteTrashedProcess(uid, processKey) {
  const docId = safeDocId(processKey);
  const path = `users/${uid}/trash/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'trash', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function saveMetaState(uid, folders, starredKeys) {
  const path = `users/${uid}/meta/state`;
  const cleanFolders = Array.from(new Set(
    (Array.isArray(folders) ? folders : [])
      .map(f => clampStr(f, 100))
      .filter(Boolean)
  )).slice(0, 100);
  const cleanStarred = Array.from(new Set(
    (Array.isArray(starredKeys) ? starredKeys : [])
      .map(k => clampStr(k, 200))
      .filter(Boolean)
  )).slice(0, 500);

  try {
    await setDoc(doc(db, 'users', uid, 'meta', 'state'), {
      ownerId: uid,
      folders: cleanFolders,
      starredKeys: cleanStarred,
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

function attachUserListeners(uid, callbacks) {
  clearListeners();

  // Connectivity check inside authenticated scope
  getDocFromServer(doc(db, 'users', uid)).catch(err => {
    if (err && String(err.message || '').includes('the client is offline')) {
      console.warn('Firestore offline: revisa la conexión de red.');
    }
  });

  // 1. Tracked processes
  activeUnsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'tracked'),
      snap => {
        const map = {};
        snap.forEach(d => {
          const data = d.data();
          const key = data.processKey || d.id;
          map[key] = {
            ...data,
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
      err => handleFirestoreError(err, OperationType.LIST, `users/${uid}/tracked`)
    )
  );

  // 2. Search profiles
  activeUnsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'profiles'),
      snap => {
        const list = [];
        snap.forEach(d => {
          const data = d.data();
          list.push({
            id: data.id || d.id,
            nombre: data.nombre || 'Perfil',
            descripcion: data.descripcion || '',
            unspsc: data.unspsc || '',
            query: data.query || '',
            portals: Array.isArray(data.portals) ? data.portals : ['S2', 'S1'],
            depto: data.depto || '',
            ciudad: data.ciudad || '',
            modalidad: data.modalidad || 'SOLO_OFERTABLES',
            tipo: data.tipo || '',
            minPrice: data.minPrice || '',
            maxPrice: data.maxPrice || '',
            fecha: data.fecha || '30',
            fija: Boolean(data.fija)
          });
        });
        callbacks.onProfiles(list);
      },
      err => handleFirestoreError(err, OperationType.LIST, `users/${uid}/profiles`)
    )
  );

  // 3. Trashed processes
  activeUnsubs.push(
    onSnapshot(
      collection(db, 'users', uid, 'trash'),
      snap => {
        const map = {};
        snap.forEach(d => {
          const data = d.data();
          const key = data.processKey || d.id;
          map[key] = {
            ...data,
            _portal: data.portal || 'S2',
            _fechaPapelera: data.fechaPapelera || ''
          };
        });
        callbacks.onTrash(map);
      },
      err => handleFirestoreError(err, OperationType.LIST, `users/${uid}/trash`)
    )
  );

  // 4. Meta state (folders + starredKeys)
  activeUnsubs.push(
    onSnapshot(
      doc(db, 'users', uid, 'meta', 'state'),
      snap => {
        if (snap.exists()) {
          const data = snap.data();
          callbacks.onMeta({
            folders: Array.isArray(data.folders) ? data.folders : [],
            starredKeys: Array.isArray(data.starredKeys) ? data.starredKeys : []
          });
        } else {
          callbacks.onMeta({ folders: [], starredKeys: [] });
        }
      },
      err => handleFirestoreError(err, OperationType.GET, `users/${uid}/meta/state`)
    )
  );
}

const BOOTSTRAP_ADMIN = 'jfarfanlaguna@gmail.com';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let siteConfigUnsub = null;

function subscribeSiteConfig(onConfig) {
  if (siteConfigUnsub) {
    try { siteConfigUnsub(); } catch (_) {}
    siteConfigUnsub = null;
  }
  siteConfigUnsub = onSnapshot(
    doc(db, 'siteConfig', 'public'),
    snap => {
      onConfig(snap.exists() ? snap.data() : null);
    },
    err => {
      console.warn('No se pudo leer siteConfig/public:', err && err.message ? err.message : err);
      onConfig(null);
    }
  );
  return siteConfigUnsub;
}

async function checkAdminStatus(user) {
  if (!user || !user.emailVerified || !user.email) {
    return { isAdmin: false, adminEmails: [] };
  }
  const email = String(user.email).trim().toLowerCase();
  const isBootstrap = email === BOOTSTRAP_ADMIN;
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'admins'));
    if (snap.exists()) {
      const data = snap.data();
      const list = Array.isArray(data.adminEmails) ? data.adminEmails : [];
      return { isAdmin: true, adminEmails: list };
    }
    return { isAdmin: isBootstrap, adminEmails: [] };
  } catch (_) {
    // Permission denied means user is not an authorized admin
    return { isAdmin: isBootstrap, adminEmails: [] };
  }
}

async function saveSiteConfig(uid, cfg) {
  const path = 'siteConfig/public';
  const monthlyNum = Number(cfg.monthlyPrice);
  const monthsNum = Number(cfg.annualMonthsCharged);
  const email = clampStr(cfg.contactEmail || 'lakendew@gmail.com', 120);
  const safeEmail = EMAIL_REGEX.test(email) ? email : 'lakendew@gmail.com';

  const payload = {
    brandName: clampStr(cfg.brandName || 'SECOP Licitaciones', 80) || 'SECOP Licitaciones',
    heroTitle: clampStr(cfg.heroTitle || 'SECOP Licitaciones', 180) || 'SECOP Licitaciones',
    heroSubtitle: clampStr(cfg.heroSubtitle || 'Monitor de licitaciones', 500) || 'Monitor de licitaciones',
    monthlyPrice: Number.isFinite(monthlyNum) && monthlyNum >= 0 ? Math.min(Math.round(monthlyNum), 10000000) : 9900,
    annualMonthsCharged: Number.isFinite(monthsNum) && monthsNum >= 1 && monthsNum <= 12 ? Math.round(monthsNum) : 10,
    contactEmail: safeEmail,
    aboutTitle: clampStr(cfg.aboutTitle || 'Sobre nosotros', 120) || 'Sobre nosotros',
    aboutText: clampStr(cfg.aboutText || 'Plataforma de consulta SECOP.', 3000) || 'Plataforma de consulta SECOP.',
    stat1Value: clampStr(cfg.stat1Value, 40),
    stat1Label: clampStr(cfg.stat1Label, 80),
    stat2Value: clampStr(cfg.stat2Value, 40),
    stat2Label: clampStr(cfg.stat2Label, 80),
    stat3Value: clampStr(cfg.stat3Value, 40),
    stat3Label: clampStr(cfg.stat3Label, 80),
    stat4Value: clampStr(cfg.stat4Value, 40),
    stat4Label: clampStr(cfg.stat4Label, 80),
    privacyPolicy: clampStr(cfg.privacyPolicy || 'Política de privacidad', 20000) || 'Política de privacidad',
    termsConditions: clampStr(cfg.termsConditions || 'Términos y condiciones', 20000) || 'Términos y condiciones',
    cookiesPolicy: clampStr(cfg.cookiesPolicy || 'Política de cookies', 20000) || 'Política de cookies',
    updatedAt: serverTimestamp(),
    updatedBy: uid
  };

  try {
    await setDoc(doc(db, 'siteConfig', 'public'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function saveAdminEmails(uid, emails) {
  const path = 'siteConfig/admins';
  const cleanEmails = Array.from(new Set(
    (Array.isArray(emails) ? emails : [])
      .map(e => clampStr(e, 120).toLowerCase())
      .filter(e => EMAIL_REGEX.test(e))
  )).slice(0, 10);

  try {
    await setDoc(doc(db, 'siteConfig', 'admins'), {
      adminEmails: cleanEmails,
      updatedAt: serverTimestamp(),
      updatedBy: uid
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

window.FirebaseBridge = {
  ready: true,
  getCurrentUser: () => currentUser,
  signInWithGoogle,
  signOutGoogle,
  saveTrackedProcess,
  deleteTrackedProcess,
  saveSearchProfile,
  deleteSearchProfile,
  saveTrashedProcess,
  deleteTrashedProcess,
  saveMetaState,
  subscribeSiteConfig,
  saveSiteConfig,
  saveAdminEmails,
  subscribeAuth(callbacks) {
    return onAuthStateChanged(auth, async user => {
      currentUser = user;
      if (user) {
        let displayName = clampStr(user.displayName || 'Usuario', 100) || 'Usuario';
        try {
          displayName = await ensureUserProfileDoc(user);
        } catch (err) {
          console.error(err);
        }
        const adminInfo = await checkAdminStatus(user);
        callbacks.onSignedIn({
          uid: user.uid,
          displayName,
          isAdmin: adminInfo.isAdmin,
          adminEmails: adminInfo.adminEmails
        });
        attachUserListeners(user.uid, callbacks);
      } else {
        clearListeners();
        callbacks.onSignedOut();
      }
    });
  }
};

window.dispatchEvent(new Event('firebase-bridge-ready'));
