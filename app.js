/* ==========================================================================
   app.js — Controlador principal modular (ES Module · 0 inline handlers)
   - Vista general limpia (sin KPIs superiores ni barra de perfiles)
   - Sección Perfiles 100% autónoma (gestión, búsqueda, filtros y tabla)
   - Límite fijo de 50 contratos con paginación real (SECOP I + SECOP II)
   - Detalle completo bajo demanda y exportación CSV con import() diferido
   - Construcción DOM segura (sin innerHTML no sanitizado)
   ========================================================================== */

import {
  el,
  svgIcon,
  formatDateShort,
  formatDateBogota,
  formatCop,
  formatCopCompact
} from './js/security.js?v=6';

import {
  PAGE_SIZE,
  fetchContractsPage,
  fetchTrackedUpdates,
  clearApiCache,
  obtenerClaveUnica,
  obtenerIdDetalle,
  extraerEnlace,
  clasificarEstado,
  calcularEtiquetaFrescura,
  calcularDiasHastaCierre
} from './js/secop-api.js?v=6';

import {
  applySiteConfigToDOM,
  mergeSiteConfig,
  setCurrentAdminEmails,
  setBillingPeriod,
  openLegalModal,
  populateAdminForm,
  updateAdminAnnualPreview,
  readAdminFormPayload,
  initLandingInteractions,
  getSiteConfig
} from './js/site-config.js?v=6';

/* ==========================================================================
   CATÁLOGOS ESTÁTICOS
   ========================================================================== */
const DEFAULT_CHECKLIST = [
  { id: 'previos',   label: 'Estudios previos' },
  { id: 'pliego',    label: 'Pliego / Invitación' },
  { id: 'rup',       label: 'RUP y experiencia' },
  { id: 'poliza',    label: 'Póliza seriedad' },
  { id: 'economica', label: 'Propuesta económica' },
  { id: 'cargue',    label: 'Cargue en SECOP' }
];

const KANBAN_STAGES = [
  'Por revisar',
  'Estudiando pliegos',
  'Preparando oferta',
  'Presentada',
  'Adjudicada',
  'Descartada'
];

const ECONOMIC_CATEGORIES = [
  {
    id: 'asesorias',
    name: 'Asesorías, consultorías e interventorías',
    items: [
      { label: 'Ingeniería civil, hidráulica y estructural', unspsc: '8110' },
      { label: 'Gestión ambiental y estudios de impacto', unspsc: '7710' },
      { label: 'Protección ambiental y manejo de residuos', unspsc: '7711' },
      { label: 'Asesoría de gestión y formulación de proyectos', unspsc: '8010' },
      { label: 'Interventoría y supervisión técnica', unspsc: '811015' },
      { label: 'Estudios de suelos, geotecnia y topografía', unspsc: '8115' }
    ]
  },
  {
    id: 'obras',
    name: 'Obras civiles y ambientales',
    items: [
      { label: 'Construcción y mantenimiento de edificaciones', unspsc: '7210' },
      { label: 'Construcción pesada, vías y puentes', unspsc: '7214' },
      { label: 'Acueducto, alcantarillado y recursos hídricos', unspsc: '7017' },
      { label: 'Sistemas de riego, drenaje y cuencas', unspsc: '701717' },
      { label: 'Mantenimiento de infraestructura y cubiertas', unspsc: '7215' },
      { label: 'Reforestación, silvicultura y paisajismo', unspsc: '7015' }
    ]
  },
  {
    id: 'electricos',
    name: 'Eléctricos y electromecánicos',
    items: [
      { label: 'Instalaciones y redes eléctricas / alumbrado', unspsc: '721515' },
      { label: 'Plantas eléctricas, generadores y energía solar', unspsc: '2611' },
      { label: 'Aire acondicionado, refrigeración y climatización', unspsc: '4010' },
      { label: 'Motobombas, electrobombas y sistemas hidráulicos', unspsc: '4015' },
      { label: 'Subestaciones, tableros y automatización', unspsc: '3912' }
    ]
  },
  {
    id: 'tecnologia',
    name: 'Computadores, redes y suministros TI',
    items: [
      { label: 'Equipos de cómputo, servidores y periféricos', unspsc: '4321' },
      { label: 'Software, licenciamiento y desarrollo', unspsc: '4323' },
      { label: 'Servicios informáticos, nube y soporte TI', unspsc: '8111' },
      { label: 'Redes, telecomunicaciones y conectividad', unspsc: '4322' },
      { label: 'Equipos de audio, video y seguridad electrónica', unspsc: '4617' }
    ]
  },
  {
    id: 'suministros',
    name: 'Suministros, equipos y dotación',
    items: [
      { label: 'Equipos de laboratorio, medición y ensayo', unspsc: '4111' },
      { label: 'Papelería, útiles y elementos de oficina', unspsc: '4412' },
      { label: 'Mobiliario institucional y escolar', unspsc: '5610' },
      { label: 'Dotación, vestuario y elementos de protección', unspsc: '5310' },
      { label: 'Materiales de ferretería y construcción', unspsc: '3011' }
    ]
  },
  {
    id: 'servicios',
    name: 'Servicios y otras actividades',
    items: [
      { label: 'Aseo, cafetería y servicios generales', unspsc: '7611' },
      { label: 'Vigilancia y seguridad privada', unspsc: '9212' },
      { label: 'Transporte, logística y alquiler de vehículos', unspsc: '7811' },
      { label: 'Capacitación, eventos y logística institucional', unspsc: '8014' },
      { label: 'Mantenimiento vehicular y maquinaria', unspsc: '7818' }
    ]
  },
  {
    id: 'salud',
    name: 'Salud e insumos médicos',
    items: [
      { label: 'Equipos y dispositivos médicos', unspsc: '4218' },
      { label: 'Medicamentos y productos farmacéuticos', unspsc: '5110' },
      { label: 'Servicios de salud y diagnóstico clínico', unspsc: '8512' }
    ]
  }
];

const MUNICIPIOS_POR_DEPTO = {
  Huila: ['Todos los municipios de Huila', 'Neiva', 'Acevedo', 'Agrado', 'Aipe', 'Algeciras', 'Altamira', 'Baraya', 'Campoalegre', 'Colombia', 'Elías', 'Garzón', 'Gigante', 'Guadalupe', 'Hobo', 'Íquira', 'Isnos', 'La Argentina', 'La Plata', 'Nátaga', 'Oporapa', 'Paicol', 'Palermo', 'Palestina', 'Pital', 'Pitalito', 'Rivera', 'Saladoblanco', 'San Agustín', 'Santa María', 'Suaza', 'Tarqui', 'Tello', 'Teruel', 'Tesalia', 'Timaná', 'Villavieja', 'Yaguará'],
  'Bogotá D.C.': ['Bogotá'],
  Antioquia: ['Todos los municipios de Antioquia', 'Medellín', 'Abejorral', 'Amagá', 'Andes', 'Apartadó', 'Bello', 'Caldas', 'Caucasia', 'Chigorodó', 'Copacabana', 'Envigado', 'Girardota', 'Itagüí', 'La Ceja', 'La Estrella', 'Marinilla', 'Rionegro', 'Sabaneta', 'Santa Fe de Antioquia', 'Turbo', 'Yarumal'],
  Cundinamarca: ['Todos los municipios de Cundinamarca', 'Agua de Dios', 'Anapoima', 'Arbeláez', 'Cajicá', 'Chía', 'Chocontá', 'Cota', 'Facatativá', 'Funza', 'Fusagasugá', 'Gachancipá', 'Girardot', 'Guaduas', 'La Calera', 'La Mesa', 'Madrid', 'Mosquera', 'Pacho', 'Ricaurte', 'Sibaté', 'Silvania', 'Soacha', 'Sopó', 'Subachoque', 'Tabio', 'Tenjo', 'Tocancipá', 'Ubaté', 'Villeta', 'Zipaquirá'],
  'Valle del Cauca': ['Todos los municipios de Valle del Cauca', 'Cali', 'Buenaventura', 'Buga', 'Caicedonia', 'Candelaria', 'Cartago', 'Dagua', 'El Cerrito', 'Florida', 'Ginebra', 'Guacarí', 'Jamundí', 'La Unión', 'Palmira', 'Pradera', 'Roldanillo', 'Sevilla', 'Tuluá', 'Yumbo', 'Zarzal'],
  Santander: ['Todos los municipios de Santander', 'Bucaramanga', 'Barbosa', 'Barrancabermeja', 'Charalá', 'Cimitarra', 'Floridablanca', 'Girón', 'Lebrija', 'Málaga', 'Piedecuesta', 'Puente Nacional', 'Rionegro', 'Sabana de Torres', 'San Gil', 'San Vicente de Chucurí', 'Socorro', 'Vélez'],
  Tolima: ['Todos los municipios de Tolima', 'Ibagué', 'Alpujarra', 'Armero Guayabal', 'Cajamarca', 'Chaparral', 'Espinal', 'Flandes', 'Fresno', 'Guamo', 'Honda', 'Lérida', 'Líbano', 'Mariquita', 'Melgar', 'Natagaima', 'Purificación', 'Saldaña'],
  Boyacá: ['Todos los municipios de Boyacá', 'Tunja', 'Chiquinquirá', 'Duitama', 'Moniquirá', 'Nobsa', 'Paipa', 'Puerto Boyacá', 'Samacá', 'Sogamoso', 'Tibasosa', 'Villa de Leyva'],
  Atlántico: ['Todos los municipios de Atlántico', 'Barranquilla', 'Baranoa', 'Galapa', 'Malambo', 'Palmar de Varela', 'Puerto Colombia', 'Sabanalarga', 'Sabanagrande', 'Soledad'],
  Bolívar: ['Todos los municipios de Bolívar', 'Cartagena', 'Arjona', 'Carmen de Bolívar', 'Magangué', 'Mompós', 'San Juan Nepomuceno', 'Turbaco', 'Turbaná'],
  Caldas: ['Todos los municipios de Caldas', 'Manizales', 'Anserma', 'Chinchiná', 'La Dorada', 'Riosucio', 'Salamina', 'Villamaría'],
  Risaralda: ['Todos los municipios de Risaralda', 'Pereira', 'Dosquebradas', 'La Virginia', 'Santa Rosa de Cabal'],
  Quindío: ['Todos los municipios de Quindío', 'Armenia', 'Calarcá', 'Circasia', 'La Tebaida', 'Montenegro', 'Quimbaya', 'Salento'],
  Cauca: ['Todos los municipios de Cauca', 'Popayán', 'El Tambo', 'Patía', 'Piendamó', 'Puerto Tejada', 'Santander de Quilichao', 'Silvia'],
  Nariño: ['Todos los municipios de Nariño', 'Pasto', 'Ipiales', 'La Unión', 'Samaniego', 'Tumaco', 'Túquerres'],
  Cesar: ['Todos los municipios de Cesar', 'Valledupar', 'Aguachica', 'Agustín Codazzi', 'Bosconia', 'Curumaní', 'La Jagua de Ibirico'],
  Córdoba: ['Todos los municipios de Córdoba', 'Montería', 'Cereté', 'Lorica', 'Montelíbano', 'Planeta Rica', 'Sahagún', 'Tierralta'],
  Meta: ['Todos los municipios de Meta', 'Villavicencio', 'Acacías', 'Granada', 'Guamal', 'Puerto Gaitán', 'Puerto López', 'Restrepo', 'San Martín'],
  Magdalena: ['Todos los municipios de Magdalena', 'Santa Marta', 'Aracataca', 'Ciénaga', 'El Banco', 'Fundación', 'Plato'],
  'Norte de Santander': ['Todos los municipios de Norte de Santander', 'Cúcuta', 'Los Patios', 'Ocaña', 'Pamplona', 'Tibú', 'Villa del Rosario'],
  'La Guajira': ['Todos los municipios de La Guajira', 'Riohacha', 'Fonseca', 'Maicao', 'Manaure', 'San Juan del Cesar', 'Uribia'],
  Casanare: ['Todos los municipios de Casanare', 'Yopal', 'Aguazul', 'Maní', 'Monterrey', 'Paz de Ariporo', 'Tauramena', 'Villanueva'],
  Caquetá: ['Todos los municipios de Caquetá', 'Florencia', 'Belén de los Andaquíes', 'Cartagena del Chairá', 'Curillo', 'El Doncello', 'Puerto Rico', 'San Vicente del Caguán'],
  Putumayo: ['Todos los municipios de Putumayo', 'Mocoa', 'Orito', 'Puerto Asís', 'Puerto Leguízamo', 'Sibundoy', 'Valle del Guamuez'],
  Chocó: ['Todos los municipios de Chocó', 'Quibdó', 'Bahía Solano', 'Condoto', 'Istmina', 'Nuquí', 'Tadó'],
  Arauca: ['Todos los municipios de Arauca', 'Arauca', 'Arauquita', 'Saravena', 'Tame'],
  Sucre: ['Todos los municipios de Sucre', 'Sincelejo', 'Corozal', 'San Marcos', 'San Onofre', 'Tolú', 'Sampués'],
  Amazonas: ['Leticia', 'Puerto Nariño'],
  Guainía: ['Inírida'],
  Guaviare: ['San José del Guaviare', 'Calamar', 'El Retorno'],
  Vaupés: ['Mitú'],
  Vichada: ['Puerto Carreño', 'Cumaribo', 'La Primavera', 'Santa Rosalía'],
  'San Andrés y Providencia': ['San Andrés', 'Providencia']
};

const DEFAULT_PRESETS = [
  { id: 'p1', nombre: 'Huila: Ingeniería y Consultoría', descripcion: 'Procesos ofertables de ingeniería en Huila (SECOP I y II)', depto: 'Huila', ciudad: '', query: '', unspsc: '8110', modalidad: 'SOLO_OFERTABLES', tipo: '', minPrice: '', maxPrice: '', fecha: '30', portals: ['S2', 'S1'], fija: false },
  { id: 'p2', nombre: 'Huila: Ambiental e Hídrico', descripcion: 'Gestión ambiental, protección y recursos hídricos', depto: 'Huila', ciudad: '', query: '', unspsc: '7710, 7711, 7017', modalidad: 'SOLO_OFERTABLES', tipo: '', minPrice: '', maxPrice: '', fecha: '30', portals: ['S2', 'S1'], fija: false },
  { id: 'p3', nombre: 'Huila: Obras Civiles', descripcion: 'Contratos de obra pública en Huila', depto: 'Huila', ciudad: '', query: '', unspsc: '', modalidad: 'SOLO_OFERTABLES', tipo: 'Obra', minPrice: '', maxPrice: '', fecha: '30', portals: ['S2', 'S1'], fija: false },
  { id: 'p4', nombre: 'Huila: Mínima Cuantía', descripcion: 'Oportunidades ágiles de mínima cuantía', depto: 'Huila', ciudad: '', query: '', unspsc: '', modalidad: 'Mínima cuantía', tipo: '', minPrice: '', maxPrice: '', fecha: '30', portals: ['S2', 'S1'], fija: false }
];

const VIEW_TITLES = {
  todos: 'Contratos | SECOP Licitaciones',
  perfiles: 'Perfiles | SECOP Licitaciones',
  seguimientos: 'Mis seguimientos | SECOP Licitaciones',
  carpetas: 'Carpetas | SECOP Licitaciones',
  papelera: 'Papelera | SECOP Licitaciones',
  ajustes: 'Mi cuenta | SECOP Licitaciones'
};

/* ==========================================================================
   ICONOS SVG SEGUROS (SOLO DEFINICIONES INTERNAS)
   ========================================================================== */
const ICONS = {
  star: [{ tag: 'polygon', points: '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2' }],
  track: [
    { tag: 'path', d: 'M4.9 19.1C1 15.2 1 8.8 4.9 4.9' },
    { tag: 'path', d: 'M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5' },
    { tag: 'circle', cx: '12', cy: '12', r: '2' },
    { tag: 'path', d: 'M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5' },
    { tag: 'path', d: 'M19.1 4.9C23 8.8 23 15.1 19.1 19' }
  ],
  trash: [
    { tag: 'polyline', points: '3 6 5 6 21 6' },
    { tag: 'path', d: 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6' },
    { tag: 'path', d: 'M10 11v6' },
    { tag: 'path', d: 'M14 11v6' }
  ],
  note: [
    { tag: 'path', d: 'M12 20h9' },
    { tag: 'path', d: 'M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z' }
  ],
  copy: [
    { tag: 'circle', cx: '18', cy: '5', r: '3' },
    { tag: 'circle', cx: '6', cy: '12', r: '3' },
    { tag: 'circle', cx: '18', cy: '19', r: '3' },
    { tag: 'line', x1: '8.59', y1: '13.51', x2: '15.42', y2: '17.49' },
    { tag: 'line', x1: '15.41', y1: '6.51', x2: '8.59', y2: '10.49' }
  ],
  folder: [{ tag: 'path', d: 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z' }],
  external: [
    { tag: 'path', d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' },
    { tag: 'polyline', points: '15 3 21 3 21 9' },
    { tag: 'line', x1: '10', y1: '14', x2: '21', y2: '3' }
  ]
};

/* ==========================================================================
   ESTADO GLOBAL INDEPENDIENTE POR VISTA
   ========================================================================== */
let guardadosMap = {};
let starredMap   = {};
let trashMap     = {};
let presetsList  = DEFAULT_PRESETS.map(p => ({ ...p }));
let carpetasList = [];
let authState    = { uid: null, displayName: '', isAdmin: false };
let firebaseSubscribed = false;
let pendingAdminOpen = false;

let vistaActual = 'todos';
let itemPendienteCarpeta = null;
let bulkCarpetaMode = false;
const selectedKeys = new Set();

const todosState = {
  items: [],
  page: 0,
  hasNext: false,
  hasSearched: false,
  sort: { field: 'fecha_de_publicacion_del', dir: 'desc' },
  loading: false
};

const perfilState = {
  activeId: null,
  items: [],
  page: 0,
  hasNext: false,
  sort: { field: 'fecha_de_publicacion_del', dir: 'desc' },
  loading: false
};

let wizardStep = 1;
let editingPresetId = null;
const wizardSelectedUnspsc = new Set();
const crmSaveTimers = {};
let lastIsMobileViewport = window.innerWidth <= 900;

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
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(6px)';
    toast.style.transition = 'opacity 0.2s, transform 0.2s';
    setTimeout(() => toast.remove(), 220);
  }, 3400);
}

/* ==========================================================================
   CONTROL DE PORTADA COMERCIAL VS PLATAFORMA PRIVADA + ADMIN
   ========================================================================== */
function setAuthGateVisibility(isSignedIn) {
  const landing = document.getElementById('landingView');
  const shell = document.getElementById('appShell');
  const skip = document.querySelector('.skip-link');
  if (landing) landing.hidden = isSignedIn;
  if (shell) shell.hidden = !isSignedIn;
  if (skip) skip.setAttribute('href', isSignedIn ? '#mainContent' : '#mainSkipTarget');

  if (!isSignedIn) {
    const cfg = getSiteConfig();
    document.title = `${cfg.brandName} — Monitor de Contratación Pública en Colombia`;
  } else {
    document.title = VIEW_TITLES[vistaActual] || 'SECOP Licitaciones';
  }
}

async function solicitarAccesoAdmin() {
  if (!authState.uid) {
    pendingAdminOpen = true;
    showToast('Inicia sesión con tu cuenta de Google administradora.');
    await iniciarSesionGoogle();
    return;
  }
  if (!authState.isAdmin) {
    showToast('Acceso reservado únicamente para administradores autorizados.', 'warn');
    return;
  }
  populateAdminForm(getSiteConfig());
  document.getElementById('adminModal')?.showModal();
}

async function guardarConfigAdmin() {
  if (!authState.uid || !authState.isAdmin) {
    showToast('No tienes permisos de administrador.', 'error');
    return;
  }
  const btn = document.getElementById('btnSaveAdminConfig');
  if (btn) btn.disabled = true;

  const { siteConfig, adminEmails } = readAdminFormPayload();
  try {
    await window.FirebaseBridge.saveSiteConfig(authState.uid, siteConfig);
    await window.FirebaseBridge.saveAdminEmails(authState.uid, adminEmails);
    mergeSiteConfig(siteConfig);
    setCurrentAdminEmails(adminEmails);
    document.getElementById('adminModal')?.close();
    showToast('Cambios publicados en tiempo real.');
  } catch (err) {
    console.error(err);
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

  if (typeof window.FirebaseBridge.subscribeSiteConfig === 'function') {
    window.FirebaseBridge.subscribeSiteConfig(remote => mergeSiteConfig(remote));
  }

  window.FirebaseBridge.subscribeAuth({
    onSignedIn({ uid, displayName, isAdmin, adminEmails }) {
      authState = { uid, displayName, isAdmin: Boolean(isAdmin) };
      setCurrentAdminEmails(adminEmails || []);
      aplicarDatosUsuarioUI();
      setAuthGateVisibility(true);
      showToast(`Bienvenido, ${displayName}`);
      handleHashRoute();

      if (pendingAdminOpen) {
        pendingAdminOpen = false;
        if (authState.isAdmin) {
          populateAdminForm(getSiteConfig());
          document.getElementById('adminModal')?.showModal();
        } else {
          showToast('Esta cuenta de Google no tiene permisos de administrador.', 'warn');
        }
      }
    },
    onSignedOut() {
      authState = { uid: null, displayName: '', isAdmin: false };
      pendingAdminOpen = false;
      guardadosMap = {};
      starredMap = {};
      trashMap = {};
      carpetasList = [];
      presetsList = DEFAULT_PRESETS.map(p => ({ ...p }));
      perfilState.activeId = null;
      perfilState.items = [];
      todosState.items = [];
      todosState.hasSearched = false;
      setCurrentAdminEmails([]);
      aplicarDatosUsuarioUI();
      setAuthGateVisibility(false);
      refrescarTodasLasVistas();
    },
    onTracked(map) {
      guardadosMap = map || {};
      refrescarTodasLasVistas();
    },
    onProfiles(list) {
      presetsList = Array.isArray(list) && list.length > 0
        ? list
        : DEFAULT_PRESETS.map(p => ({ ...p }));
      renderizarPerfiles();
      if (authState.uid && vistaActual === 'perfiles') {
        const stillExists = presetsList.some(p => p.id === perfilState.activeId);
        if (!stillExists && presetsList.length > 0) {
          const def = presetsList.find(p => p.fija) || presetsList[0];
          seleccionarPerfilEnVista(def.id);
        }
      }
    },
    onTrash(map) {
      trashMap = map || {};
      actualizarContadores();
      if (vistaActual === 'todos' && todosState.hasSearched) renderScopeResults('todos');
      if (vistaActual === 'perfiles' && perfilState.activeId) renderScopeResults('perfiles');
      if (vistaActual === 'papelera') renderPapelera();
    },
    onMeta({ folders, starredKeys }) {
      carpetasList = Array.isArray(folders) ? folders : [];
      starredMap = {};
      (Array.isArray(starredKeys) ? starredKeys : []).forEach(k => { starredMap[k] = true; });
      renderizarCarpetas();
      actualizarSelectorFiltroCarpetas();
      renderizarFlyoutCarpetas();
      if (vistaActual === 'todos' && todosState.hasSearched) renderScopeResults('todos');
      if (vistaActual === 'perfiles' && perfilState.activeId) renderScopeResults('perfiles');
    }
  });
}

function refrescarTodasLasVistas() {
  actualizarContadores();
  renderizarPerfiles();
  renderizarCarpetas();
  actualizarSelectorFiltroCarpetas();
  renderizarFlyoutCarpetas();
  if (vistaActual === 'todos') renderScopeResults('todos');
  if (vistaActual === 'perfiles' && perfilState.activeId) renderScopeResults('perfiles');
  if (vistaActual === 'seguimientos') renderSeguimientos();
  if (vistaActual === 'papelera') renderPapelera();
}

async function iniciarSesionGoogle() {
  if (!window.FirebaseBridge) {
    showToast('Cargando acceso con Google, intenta en un segundo...', 'warn');
    return null;
  }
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
  if (authState.uid) return authState.uid;
  showToast('Ingresa con tu cuenta de Google para continuar.');
  const uid = await iniciarSesionGoogle();
  if (uid) {
    authState.uid = uid;
    return uid;
  }
  return null;
}

/* ==========================================================================
   NAVEGACIÓN Y ENRUTAMIENTO POR HASH (#/contrato/{fuente}/{id})
   ========================================================================== */
function switchView(vista) {
  closeFlyouts();
  vistaActual = vista;
  document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.side-item').forEach(b => {
    b.classList.remove('active');
    b.removeAttribute('aria-current');
  });

  const sec = document.getElementById(`view-${vista}`);
  const nav = document.getElementById(`nav-${vista}`);
  if (sec) sec.classList.add('active');
  if (nav) {
    nav.classList.add('active');
    nav.setAttribute('aria-current', 'page');
  }

  document.title = VIEW_TITLES[vista] || 'SECOP Licitaciones';

  if (vista === 'todos') {
    renderScopeResults('todos');
  } else if (vista === 'perfiles') {
    renderizarPerfiles();
    if (!perfilState.activeId && presetsList.length > 0) {
      const def = presetsList.find(p => p.fija) || presetsList[0];
      seleccionarPerfilEnVista(def.id);
    } else if (perfilState.activeId) {
      renderScopeResults('perfiles');
    }
  } else if (vista === 'seguimientos') {
    actualizarSelectorFiltroCarpetas();
    renderSeguimientos();
  } else if (vista === 'carpetas') {
    renderizarCarpetas();
  } else if (vista === 'papelera') {
    renderPapelera();
  } else if (vista === 'ajustes') {
    aplicarDatosUsuarioUI();
  }
}

function closeFlyouts() {
  document.querySelectorAll('.flyout-drawer.open').forEach(d => d.classList.remove('open'));
}

function toggleFlyoutCarpetas() {
  const target = document.getElementById('flyoutCarpetas');
  if (!target) return;
  const wasOpen = target.classList.contains('open');
  closeFlyouts();
  if (!wasOpen) {
    renderizarFlyoutCarpetas();
    target.classList.add('open');
  }
}

function renderizarFlyoutCarpetas() {
  const body = document.getElementById('flyoutCarpetasBody');
  if (!body) return;
  body.textContent = '';

  const guardados = Object.values(guardadosMap);
  if (carpetasList.length === 0) {
    body.appendChild(el('p', { className: 'box-card-desc', style: { padding: '12px' }, text: 'Sin carpetas todavía.' }));
    return;
  }

  const frag = document.createDocumentFragment();
  carpetasList.forEach(c => {
    const cnt = guardados.filter(g => g._carpeta === c).length;
    frag.appendChild(
      el('button', {
        type: 'button',
        className: 'flyout-item',
        onClick: () => {
          abrirCarpetaEnSeguimientos(c);
          closeFlyouts();
        }
      },
      el('div', null,
        el('div', { className: 'flyout-item-title', text: `📁 ${c}` }),
        el('div', { className: 'flyout-item-sub', text: `${cnt} proceso(s)` })
      ),
      el('span', { style: { color: 'var(--brand-accent)', fontWeight: '700' }, text: '›' })
      )
    );
  });
  body.appendChild(frag);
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
    const { openContractDetail } = await import('./js/detail-modal.js?v=6');
    await openContractDetail({
      portal,
      id,
      previewItem: itemOrRef.entidad ? itemOrRef : null,
      standalone,
      actions: {
        getTracked: clave => guardadosMap[clave] || null,
        isStarred: clave => Boolean(starredMap[clave]),
        onToggleTrack: item => toggleSeguimiento(item),
        onToggleStar: item => toggleFavorito(item),
        onOpenFolder: item => abrirModalCarpeta(item),
        onToast: (msg, type) => showToast(msg, type)
      }
    });
  } catch (err) {
    console.error(err);
    showToast('No se pudo cargar la vista de detalle.', 'error');
  }
}

function handleHashRoute() {
  if (!authState.uid) return;
  const route = parseContractHash();
  if (route) {
    abrirDetalleContrato(route, { standalone: true });
  }
}

/* ==========================================================================
   CONSULTAS DE CONTRATOS (LÍMITE FIJO 50 · SCOPE 'todos' y 'perfiles')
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
    diasVentana: document.getElementById('filtroFecha').value || '30'
  };
}

function getPerfilActivo() {
  return presetsList.find(p => p.id === perfilState.activeId) || null;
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

  const mergedQ = [p.query || '', refQuery].filter(Boolean).join(' ').trim();
  const unspscRaw = (p.unspsc || '').trim();

  return {
    q: mergedQ,
    depto: p.depto || '',
    ciudad: refCiudad || p.ciudad || '',
    entidad: refEntidad,
    modalidad: refModalidad || p.modalidad || 'SOLO_OFERTABLES',
    tipoContrato: p.tipo || '',
    unspscCodes: unspscRaw ? unspscRaw.split(',').map(c => c.trim()).filter(Boolean) : [],
    minPrice: refMin !== '' ? refMin : (p.minPrice || ''),
    maxPrice: refMax !== '' ? refMax : (p.maxPrice || ''),
    diasVentana: refFecha || p.fecha || '30'
  };
}

function syncScopeLayoutContainers(scope) {
  const isTodos = scope === 'todos';
  const layout = resolverLayoutScope(scope);
  const tableCont = document.getElementById(isTodos ? 'tableContainer' : 'perfilTableContainer');
  const cardsCont = document.getElementById(isTodos ? 'cardsContainer' : 'perfilCardsContainer');
  if (tableCont) tableCont.hidden = layout !== 'table';
  if (cardsCont) cardsCont.hidden = layout === 'table';
  return layout;
}

function renderSkeletonState(scope) {
  const isTodos = scope === 'todos';
  syncScopeLayoutContainers(scope);
  const tbody = document.getElementById(isTodos ? 'tableBody' : 'perfilTableBody');
  const cards = document.getElementById(isTodos ? 'cardsContainer' : 'perfilCardsContainer');
  const colCount = isTodos ? 12 : 11;

  if (tbody) {
    tbody.textContent = '';
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 8; i++) {
      const tr = el('tr', { className: 'skeleton-row' });
      for (let c = 0; c < colCount; c++) {
        tr.appendChild(
          el('td', null, el('div', { className: `skel-line ${c === 3 ? 'skel-full' : 'skel-md'}` }))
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

function renderErrorState(scope, message, onRetry) {
  const isTodos = scope === 'todos';
  syncScopeLayoutContainers(scope);
  const tbody = document.getElementById(isTodos ? 'tableBody' : 'perfilTableBody');
  const cards = document.getElementById(isTodos ? 'cardsContainer' : 'perfilCardsContainer');
  const colCount = isTodos ? 12 : 11;

  if (tbody) {
    tbody.textContent = '';
    tbody.appendChild(
      el('tr', null,
        el('td', { colSpan: colCount, className: 'table-error-cell', role: 'alert' },
          el('strong', { text: 'No se pudo completar la consulta: ' }),
          document.createTextNode(message + ' '),
          el('button', {
            type: 'button',
            className: 'btn btn-sm btn-primary',
            style: { marginLeft: '8px' },
            text: '↻ Reintentar',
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
        el('button', { type: 'button', className: 'btn btn-primary', text: '↻ Reintentar', onClick: onRetry })
      )
    );
  }
}

async function ejecutarConsultaScope(scope, { forceRefresh = false } = {}) {
  const isTodos = scope === 'todos';
  const state = isTodos ? todosState : perfilState;
  const filtros = isTodos ? getTodosFiltros() : getPerfilFiltros();
  if (!filtros) return;

  const portals = { s2: true, s1: true };
  state.loading = true;
  if (isTodos) {
    todosState.hasSearched = true;
    const initEl = document.getElementById('todosInitialState');
    const footEl = document.getElementById('todosPaginationFooter');
    if (initEl) initEl.hidden = true;
    if (footEl) footEl.hidden = false;
  }

  if (isTodos) {
    const btn = document.getElementById('btnBuscar');
    const btnText = document.getElementById('btnText');
    if (btn) btn.disabled = true;
    if (btnText) {
      btnText.textContent = '';
      btnText.appendChild(el('span', { className: 'loader', 'aria-hidden': 'true' }));
    }
  } else {
    const btnRef = document.getElementById('btnRefreshPerfil');
    if (btnRef) btnRef.disabled = true;
  }

  renderActiveFiltersChips(scope);
  renderSkeletonState(scope);
  announceSR('Consultando licitaciones en Datos Abiertos...');

  try {
    const res = await fetchContractsPage({
      scope,
      filtros,
      portals,
      page: state.page,
      forceRefresh
    });

    state.items = res.items;
    state.hasNext = res.hasNext;

    if (res.partialError) {
      showToast('Uno de los portales tardó en responder; mostrando resultados disponibles.', 'warn');
    }

    if (isTodos) {
      selectedKeys.clear();
      actualizarBulkBar();
    }

    updatePaginationUI(scope, res.items.length, res.hasNext);
    renderScopeResults(scope);
    announceSR(`Página ${state.page + 1}: ${res.items.length} procesos cargados.`);
  } catch (err) {
    if (err && err.isUserAbort) return;
    console.error(err);
    const msg = err && err.message ? err.message : 'Error de conexión con Datos Abiertos.';
    renderErrorState(scope, msg, () => ejecutarConsultaScope(scope, { forceRefresh: true }));
    announceSR(`Error al consultar: ${msg}`);
  } finally {
    state.loading = false;
    if (isTodos) {
      const btn = document.getElementById('btnBuscar');
      const btnText = document.getElementById('btnText');
      if (btn) btn.disabled = false;
      if (btnText) btnText.textContent = 'Buscar';
    } else {
      const btnRef = document.getElementById('btnRefreshPerfil');
      if (btnRef) btnRef.disabled = false;
    }
  }
}

function updatePaginationUI(scope, count, hasNext) {
  const isTodos = scope === 'todos';
  const state = isTodos ? todosState : perfilState;
  const start = count === 0 ? 0 : state.page * PAGE_SIZE + 1;
  const end = state.page * PAGE_SIZE + count;
  const rangeText = count > 0 ? `Pág. ${state.page + 1} (${start}–${end})` : `Pág. ${state.page + 1}`;
  const footerMeta = count > 0
    ? `Mostrando ${start}–${end} · 50 contratos por página`
    : 'Sin resultados en esta página';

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
  setDis(ids.prevTop, state.page === 0);
  setDis(ids.prevBot, state.page === 0);
  setDis(ids.nextTop, !hasNext);
  setDis(ids.nextBot, !hasNext);
}

function cambiarPaginaScope(scope, delta) {
  const state = scope === 'todos' ? todosState : perfilState;
  if (delta < 0 && state.page === 0) return;
  if (delta > 0 && !state.hasNext) return;
  state.page = Math.max(0, state.page + delta);
  ejecutarConsultaScope(scope);
  const anchor = scope === 'todos'
    ? document.getElementById('view-todos')
    : document.getElementById('perfilWorkspace');
  if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ==========================================================================
   CHIPS DE FILTROS ACTIVOS (LIMPIEZA INDIVIDUAL Y EN 1 CLIC)
   ========================================================================== */
function renderActiveFiltersChips(scope) {
  const isTodos = scope === 'todos';
  const bar = document.getElementById(isTodos ? 'activeFiltersBar' : 'perfilActiveFiltersBar');
  if (!bar) return;
  bar.textContent = '';

  const chips = [];

  if (isTodos) {
    const f = getTodosFiltros();
    if (f.q) chips.push({ label: `Búsqueda: "${f.q}"`, clear: () => { document.getElementById('filtroUniversal').value = ''; } });
    if (f.depto) chips.push({ label: `Depto: ${f.depto}`, clear: () => { document.getElementById('selDepto').value = ''; onDepartamentoChange(); } });
    if (f.ciudad) chips.push({ label: `Municipio: ${f.ciudad}`, clear: () => limpiarMunicipioUI() });
    if (f.entidad) chips.push({ label: `Entidad: ${f.entidad}`, clear: () => { document.getElementById('filtroEntidad').value = ''; } });
    if (f.modalidad !== 'TODAS') chips.push({ label: `Modalidad: ${f.modalidad}`, clear: () => { document.getElementById('filtroModalidad').value = 'TODAS'; } });
    if (f.tipoContrato) chips.push({ label: `Tipo: ${f.tipoContrato}`, clear: () => { document.getElementById('filtroTipo').value = ''; } });
    if (f.unspscCodes.length) chips.push({ label: `UNSPSC: ${f.unspscCodes.join(', ')}`, clear: () => { document.getElementById('filtroUnspsc').value = ''; } });
    if (f.minPrice) chips.push({ label: `Desde: ${formatCopCompact(f.minPrice)}`, clear: () => { document.getElementById('filtroMinPrice').value = ''; } });
    if (f.maxPrice) chips.push({ label: `Hasta: ${formatCopCompact(f.maxPrice)}`, clear: () => { document.getElementById('filtroMaxPrice').value = ''; } });
    if (f.diasVentana !== '30') chips.push({ label: `Últimos ${f.diasVentana} días`, clear: () => { document.getElementById('filtroFecha').value = '30'; } });
  } else {
    const q = document.getElementById('perfilSearchInput').value.trim();
    const ent = document.getElementById('perfilRefEntidad').value.trim();
    const ciu = document.getElementById('perfilRefCiudad').value.trim();
    const mod = document.getElementById('perfilRefModalidad').value;
    const fec = document.getElementById('perfilRefFecha').value;
    const minP = document.getElementById('perfilRefMinPrice').value.trim();
    const maxP = document.getElementById('perfilRefMaxPrice').value.trim();

    if (q) chips.push({ label: `Búsqueda: "${q}"`, clear: () => { document.getElementById('perfilSearchInput').value = ''; } });
    if (ent) chips.push({ label: `Entidad: ${ent}`, clear: () => { document.getElementById('perfilRefEntidad').value = ''; } });
    if (ciu) chips.push({ label: `Municipio: ${ciu}`, clear: () => { document.getElementById('perfilRefCiudad').value = ''; } });
    if (mod) chips.push({ label: `Modalidad: ${mod}`, clear: () => { document.getElementById('perfilRefModalidad').value = ''; } });
    if (fec) chips.push({ label: `Últimos ${fec} días`, clear: () => { document.getElementById('perfilRefFecha').value = ''; } });
    if (minP) chips.push({ label: `Desde: ${formatCopCompact(minP)}`, clear: () => { document.getElementById('perfilRefMinPrice').value = ''; } });
    if (maxP) chips.push({ label: `Hasta: ${formatCopCompact(maxP)}`, clear: () => { document.getElementById('perfilRefMaxPrice').value = ''; } });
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
            const st = isTodos ? todosState : perfilState;
            st.page = 0;
            ejecutarConsultaScope(scope);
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
      onClick: () => (isTodos ? limpiarFiltrosTodos() : limpiarRefinamientosPerfil())
    })
  );

  bar.appendChild(frag);
}

/* ==========================================================================
   FILTRADO LOCAL POR COLUMNA, ORDENAMIENTO Y RENDERIZADO REUTILIZABLE
   ========================================================================== */
function getColFilterIds(scope) {
  return scope === 'todos'
    ? {
        viewMode: 'viewFilterMode',
        entidad: 'colEntidad',
        objeto: 'colObjeto',
        presupuesto: 'colPresupuesto',
        modalidad: 'colModalidad',
        codigo: 'colCodigo',
        estado: 'colEstado',
        fecha: 'colFecha',
        ubicacion: 'colUbicacion',
        contratista: 'colContratista',
        unspsc: 'colUnspsc'
      }
    : {
        viewMode: 'perfilViewFilterMode',
        entidad: 'pColEntidad',
        objeto: 'pColObjeto',
        presupuesto: 'pColPresupuesto',
        modalidad: 'pColModalidad',
        codigo: 'pColCodigo',
        estado: 'pColEstado',
        fecha: 'pColFecha',
        ubicacion: 'pColUbicacion',
        contratista: 'pColContratista',
        unspsc: 'pColUnspsc'
      };
}

function getFilteredAndSorted(scope) {
  const state = scope === 'todos' ? todosState : perfilState;
  const ids = getColFilterIds(scope);
  const val = id => (document.getElementById(id)?.value || '').toLowerCase();

  const viewMode = document.getElementById(ids.viewMode)?.value || 'all';
  const cEntidad = val(ids.entidad);
  const cObjeto = val(ids.objeto);
  const cPres = val(ids.presupuesto);
  const cMod = val(ids.modalidad);
  const cCod = val(ids.codigo);
  const cEst = val(ids.estado);
  const cFec = val(ids.fecha);
  const cUbi = val(ids.ubicacion);
  const cCon = val(ids.contratista);
  const cUns = val(ids.unspsc);

  const lista = state.items.filter(item => {
    const clave = obtenerClaveUnica(item);
    if (trashMap[clave]) return false;

    const reg = guardadosMap[clave];
    if (viewMode === 'tracked' && !reg) return false;
    if (viewMode === 'starred' && !starredMap[clave]) return false;
    if (viewMode === 'with_notes' && !(reg && reg._notaSeguimiento)) return false;
    if (viewMode === 'open' && clasificarEstado(item).cls !== 'open') return false;

    if (cEntidad && !(item.entidad || '').toLowerCase().includes(cEntidad)) return false;
    if (cObjeto && !`${item.nombre_del_procedimiento || ''} ${item.descripci_n_del_procedimiento || ''}`.toLowerCase().includes(cObjeto)) return false;
    if (cPres && !`${formatCop(item.precio_base)} ${item.precio_base || ''}`.toLowerCase().includes(cPres)) return false;
    if (cMod && !`${item.modalidad_de_contratacion || ''} ${item.tipo_de_contrato || ''}`.toLowerCase().includes(cMod)) return false;
    if (cCod && !(item.referencia_del_proceso || item.id_del_proceso || '').toLowerCase().includes(cCod)) return false;
    if (cEst && !`${item.fase || ''} ${item.estado_de_apertura_del_proceso || ''}`.toLowerCase().includes(cEst)) return false;
    if (cFec && !`${formatDateShort(item.fecha_de_publicacion_del)} ${item.fecha_de_publicacion_del || ''}`.toLowerCase().includes(cFec)) return false;
    if (cUbi && !`${item.departamento_entidad || ''} ${item.ciudad_entidad || ''}`.toLowerCase().includes(cUbi)) return false;
    if (cCon && !(item.contratista || 'sin adjudicar').toLowerCase().includes(cCon)) return false;
    if (cUns && !(item.codigo_principal_de_categoria || '').toLowerCase().includes(cUns)) return false;
    return true;
  });

  const { field, dir } = state.sort;
  const mult = dir === 'desc' ? -1 : 1;
  lista.sort((a, b) => {
    if (field === 'precio_base') return ((a.precio_base || 0) - (b.precio_base || 0)) * mult;
    return String(a[field] || '').localeCompare(String(b[field] || ''), 'es') * mult;
  });

  return lista;
}

function ordenarScopePor(scope, campo) {
  const state = scope === 'todos' ? todosState : perfilState;
  if (state.sort.field === campo) {
    state.sort.dir = state.sort.dir === 'desc' ? 'asc' : 'desc';
  } else {
    state.sort.field = campo;
    state.sort.dir = campo === 'precio_base' || campo === 'fecha_de_publicacion_del' ? 'desc' : 'asc';
  }

  document.querySelectorAll(`[id^="sort-${scope}-"]`).forEach(ind => { ind.textContent = '↕'; });
  const ind = document.getElementById(`sort-${scope}-${campo}`);
  if (ind) ind.textContent = state.sort.dir === 'desc' ? '↓' : '↑';
  renderScopeResults(scope);
}

function resolverLayoutScope(scope) {
  const sel = document.getElementById(scope === 'todos' ? 'layoutMode' : 'perfilLayoutMode');
  const mode = sel ? sel.value : 'auto';
  if (mode === 'auto') return window.innerWidth <= 900 ? 'cards' : 'table';
  return mode;
}

function renderScopeResults(scope) {
  const isTodos = scope === 'todos';
  const tableCont = document.getElementById(isTodos ? 'tableContainer' : 'perfilTableContainer');
  const cardsCont = document.getElementById(isTodos ? 'cardsContainer' : 'perfilCardsContainer');

  if (isTodos && !todosState.hasSearched) {
    const initEl = document.getElementById('todosInitialState');
    const footEl = document.getElementById('todosPaginationFooter');
    if (initEl) initEl.hidden = false;
    if (footEl) footEl.hidden = true;
    if (tableCont) tableCont.hidden = true;
    if (cardsCont) cardsCont.hidden = true;
    return;
  }

  const filtrados = getFilteredAndSorted(scope);
  const layout = syncScopeLayoutContainers(scope);

  if (layout === 'table') {
    renderTableDOM(filtrados, scope);
  } else {
    renderCardsDOM(filtrados, isTodos ? 'cardsContainer' : 'perfilCardsContainer', false);
  }
}

function renderTableDOM(lista, scope) {
  const isTodos = scope === 'todos';
  const tbody = document.getElementById(isTodos ? 'tableBody' : 'perfilTableBody');
  if (!tbody) return;
  tbody.textContent = '';

  const colCount = isTodos ? 12 : 11;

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
    const reg = guardadosMap[clave];
    const estaSeguido = Boolean(reg);
    const esFavorito = Boolean(starredMap[clave]);
    const isChecked = selectedKeys.has(clave);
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
      : (estadoInfo.cls === 'closed' ? 'No publicado por la entidad' : 'Sin adjudicar');

    const trData = el('tr', {
      className: `data-row is-clickable${estaSeguido ? ' is-tracked' : ''}${esFavorito ? ' is-favorite' : ''}`,
      onClick: e => {
        if (e.target.closest('button, a, input, select, label')) return;
        abrirDetalleContrato(item);
      }
    });

    if (isTodos) {
      trData.appendChild(
        el('td', { className: 'cell-center' },
          el('input', {
            type: 'checkbox',
            checked: isChecked,
            'aria-label': `Seleccionar proceso ${item.referencia_del_proceso || ''}`,
            onChange: e => toggleRowSelection(clave, e.target.checked)
          })
        )
      );
    }

    trData.appendChild(
      el('td', { className: 'cell-center' },
        el('span', {
          className: `portal-badge ${portal === 'S1' ? 's1' : 's2'}`,
          title: portal === 'S1' ? 'SECOP I' : 'SECOP II',
          text: portal
        })
      )
    );

    trData.appendChild(
      el('td', null,
        el('div', { className: 'entity-name', title: item.entidad, text: item.entidad }),
        el('button', {
          type: 'button',
          className: 'inline-link',
          text: 'Ver análisis ›',
          onClick: () => abrirAnalisisEntidad(item.entidad, scope)
        })
      )
    );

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
        text: descLarga,
        onClick: () => abrirDetalleContrato(item)
      })
    );
    trData.appendChild(objCell);

    const budgetCell = el('td', { className: 'cell-right' },
      el('div', { className: 'budget-text', text: formatCop(item.precio_base) })
    );
    if (diasCierre !== null && diasCierre >= 0 && diasCierre <= 10) {
      budgetCell.appendChild(
        el('div', {
          className: `closing-pill${diasCierre <= 2 ? ' urgent' : ''}`,
          text: `⏰ Cierra ${diasCierre === 0 ? 'hoy' : `en ${diasCierre}d`}`
        })
      );
    }
    trData.appendChild(budgetCell);

    trData.appendChild(
      el('td', null,
        el('div', { className: 'modality-title', text: item.modalidad_de_contratacion }),
        item.tipo_de_contrato ? el('div', { className: 'modality-sub', text: item.tipo_de_contrato }) : null
      )
    );

    trData.appendChild(el('td', { className: 'code-cell', text: item.referencia_del_proceso || 'N/D' }));

    trData.appendChild(
      el('td', { className: 'cell-center' },
        el('span', { className: `status-badge ${estadoInfo.cls}` },
          el('span', { 'aria-hidden': 'true', text: estadoInfo.icon }),
          el('span', { text: estadoInfo.label })
        )
      )
    );

    trData.appendChild(
      el('td', null,
        el('div', { className: 'date-main', text: formatDateShort(item.fecha_de_publicacion_del) }),
        item.fecha_de_recepcion_de
          ? el('div', { className: 'date-sub', text: `Cierre: ${formatDateShort(item.fecha_de_recepcion_de)}` })
          : null
      )
    );

    trData.appendChild(
      el('td', null,
        el('div', { className: 'loc-main', title: ubicacion, text: `📍 ${ubicacion}` }),
        el('button', {
          type: 'button',
          className: 'inline-link',
          text: 'Ver análisis ›',
          onClick: () => abrirAnalisisUbicacion(item.departamento_entidad, item.ciudad_entidad, scope)
        })
      )
    );

    trData.appendChild(
      el('td', {
        className: `contractor-cell${item.contratista ? ' awarded' : ''}`,
        title: contratistaTxt,
        text: contratistaTxt
      })
    );

    trData.appendChild(
      el('td', {
        className: 'code-cell unspsc cell-center',
        text: item.codigo_principal_de_categoria || 'N/D'
      })
    );

    // Fila de acciones rápidas
    const detailHashHref = `#/contrato/${encodeURIComponent(portal)}/${encodeURIComponent(obtenerIdDetalle(item))}`;
    const trAction = el('tr', {
      className: `action-row${estaSeguido ? ' is-tracked' : ''}${esFavorito ? ' is-favorite' : ''}`
    },
    el('td', { colSpan: colCount },
      el('div', { className: `row-actions-bar${isTodos ? '' : ' no-indent'}` },
        el('button', {
          type: 'button',
          className: 'btn-docs',
          text: '📄 Ver detalle completo ›',
          onClick: () => abrirDetalleContrato(item)
        }),
        el('div', { className: 'row-icon-group' },
          el('a', {
            href: detailHashHref,
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'icon-action',
            title: 'Abrir detalle completo en nueva pestaña',
            'aria-label': `Abrir detalle de ${item.referencia_del_proceso || 'proceso'} en nueva pestaña`
          }, svgIcon(ICONS.external, { width: 14, height: 14 }), el('span', { text: 'Pestaña' })),

          el('button', {
            type: 'button',
            className: `icon-action${esFavorito ? ' is-starred' : ''}`,
            title: esFavorito ? 'Quitar de favoritos' : 'Marcar como favorito',
            'aria-label': esFavorito ? 'Quitar de favoritos' : 'Marcar como favorito',
            onClick: () => toggleFavorito(item)
          }, svgIcon(ICONS.star), esFavorito ? el('span', { text: 'Favorito' }) : null),

          el('button', {
            type: 'button',
            className: `icon-action${estaSeguido ? ' is-tracked' : ''}`,
            title: estaSeguido ? 'Quitar de seguimientos' : 'Agregar a seguimientos',
            onClick: () => toggleSeguimiento(item)
          }, svgIcon(ICONS.track), el('span', { text: estaSeguido ? 'Siguiendo' : 'Seguir' })),

          el('button', {
            type: 'button',
            className: 'icon-action is-trash',
            title: 'Enviar a papelera',
            'aria-label': `Enviar ${item.referencia_del_proceso || 'proceso'} a papelera`,
            onClick: () => moverAPapelera(item)
          }, svgIcon(ICONS.trash)),

          el('button', {
            type: 'button',
            className: `icon-action${estaSeguido && reg._notaSeguimiento ? ' has-data' : ''}`,
            title: 'Editar nota y etapa',
            'aria-label': 'Editar nota y etapa',
            onClick: () => abrirModalCarpeta(item)
          },
          svgIcon(ICONS.note),
          estaSeguido && reg._notaSeguimiento
            ? el('span', { text: reg._notaSeguimiento.slice(0, 22) + (reg._notaSeguimiento.length > 22 ? '…' : '') })
            : null
          ),

          el('button', {
            type: 'button',
            className: 'icon-action',
            title: 'Copiar resumen y enlace',
            'aria-label': 'Copiar resumen y enlace oficial',
            onClick: () => compartirProceso(item)
          }, svgIcon(ICONS.copy)),

          el('button', {
            type: 'button',
            className: `icon-action${estaSeguido && reg._carpeta ? ' has-data' : ''}`,
            title: 'Asignar carpeta',
            'aria-label': 'Asignar carpeta',
            onClick: () => abrirModalCarpeta(item)
          },
          svgIcon(ICONS.folder),
          estaSeguido && reg._carpeta ? el('span', { text: reg._carpeta }) : null
          ),

          el('a', {
            href: directUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'icon-action',
            title: `Abrir proceso oficial en ${portal === 'S1' ? 'SECOP I' : 'SECOP II'}`
          }, svgIcon(ICONS.external), el('span', { text: portal === 'S1' ? 'SECOP I' : 'SECOP II' }))
        )
      )
    )
    );

    frag.appendChild(trData);
    frag.appendChild(trAction);
  });

  tbody.appendChild(frag);
}

function renderCardsDOM(lista, contenedorId, esVistaSeguimientos = false) {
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
            onClick: () => switchView('todos')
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
    const reg = guardadosMap[clave];
    const estaSeguido = Boolean(reg);
    const portal = item._portal || 'S2';
    const directUrl = extraerEnlace(item);
    const estadoInfo = clasificarEstado(item);

    const card = el('article', { className: `card-item${estaSeguido ? ' is-tracked' : ''}` });

    if (reg && reg._novedad) {
      card.appendChild(el('div', { className: 'novedad-banner', text: `🔔 Novedad detectada en SECOP: ${reg._novedad}` }));
    }

    const tagsRow = el('div', { className: 'card-tags-row' },
      el('span', { className: `portal-badge ${portal === 'S1' ? 's1' : 's2'}`, text: portal }),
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
        onClick: () => abrirDetalleContrato(item)
      })
    );

    const locStr = `${item.ciudad_entidad ? `${item.ciudad_entidad}, ` : ''}${item.departamento_entidad || 'Colombia'}`;
    const metaLine = el('div', { className: 'card-meta-line' },
      el('strong', { text: item.entidad }),
      document.createTextNode(` · 📍 ${locStr} · 📅 Pub: ${formatDateShort(item.fecha_de_publicacion_del)}`),
      item.fecha_de_recepcion_de
        ? document.createTextNode(` · ⏰ Cierre: ${formatDateBogota(item.fecha_de_recepcion_de, { includeTime: true })}`)
        : null
    );
    card.appendChild(metaLine);

    if (estaSeguido) {
      const stageSel = el('select', {
        'aria-label': 'Etapa de seguimiento',
        onChange: e => actualizarCRM(clave, '_estadoSeguimiento', e.target.value)
      }, KANBAN_STAGES.map(st => el('option', { value: st, selected: (reg._estadoSeguimiento || 'Por revisar') === st, text: st })));

      const folderSel = el('select', {
        'aria-label': 'Carpeta',
        onChange: e => actualizarCRM(clave, '_carpeta', e.target.value)
      },
      el('option', { value: '', text: 'Sin carpeta' }),
      ...carpetasList.map(c => el('option', { value: c, selected: reg._carpeta === c, text: `📁 ${c}` }))
      );

      const recInput = el('input', {
        type: 'date',
        'aria-label': 'Fecha de recordatorio',
        value: reg._fechaRecordatorio || '',
        onChange: e => actualizarCRM(clave, '_fechaRecordatorio', e.target.value)
      });

      const noteInput = el('input', {
        type: 'text',
        'aria-label': 'Notas de seguimiento',
        value: reg._notaSeguimiento || '',
        placeholder: 'Observaciones, póliza, visita técnica...',
        onInput: e => actualizarCRM(clave, '_notaSeguimiento', e.target.value)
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
                onChange: e => toggleChecklistItem(clave, chk.id, e.target.checked)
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
          el('button', { type: 'button', className: 'btn btn-sm btn-outline-green', text: '📄 Detalle completo', onClick: () => abrirDetalleContrato(item) }),
          el('button', { type: 'button', className: 'btn btn-sm', text: '📁 Carpeta', onClick: () => abrirModalCarpeta(item) }),
          el('button', { type: 'button', className: 'btn btn-sm', text: estaSeguido ? '📡 Dejar de seguir' : '📡 Seguir', onClick: () => toggleSeguimiento(item) }),
          el('button', { type: 'button', className: 'btn btn-sm', text: '🔗 Copiar', onClick: () => compartirProceso(item) }),
          el('a', {
            href: directUrl,
            target: '_blank',
            rel: 'noopener noreferrer',
            className: 'btn btn-sm btn-primary',
            text: `${portal === 'S1' ? 'SECOP I' : 'SECOP II'} ↗`
          })
        )
      )
    );

    frag.appendChild(card);
  });

  contenedor.appendChild(frag);
}

/* ==========================================================================
   SECCIÓN PERFILES AUTÓNOMA (SIN REDIRECCIÓN A TODOS)
   ========================================================================== */
function seleccionarPerfilEnVista(profileId) {
  const p = presetsList.find(x => x.id === profileId);
  if (!p) return;

  perfilState.activeId = p.id;
  perfilState.page = 0;

  // Limpiar refinamientos previos al cambiar de perfil
  document.getElementById('perfilSearchInput').value = '';
  document.getElementById('perfilRefEntidad').value = '';
  document.getElementById('perfilRefCiudad').value = '';
  document.getElementById('perfilRefModalidad').value = '';
  document.getElementById('perfilRefFecha').value = '';
  document.getElementById('perfilRefMinPrice').value = '';
  document.getElementById('perfilRefMaxPrice').value = '';
  clearColFilters('perfiles', false);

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

  if (presetsList.length === 0) {
    grid.appendChild(
      el('div', { className: 'empty-state field-span-all' },
        el('h3', { text: 'No tienes perfiles configurados' }),
        el('button', { type: 'button', className: 'btn btn-primary', text: '+ Crear mi primer perfil', onClick: iniciarNuevoPerfilWizard })
      )
    );
    const ws = document.getElementById('perfilWorkspace');
    if (ws) ws.hidden = true;
    return;
  }

  const frag = document.createDocumentFragment();
  presetsList.forEach(p => {
    const isSelected = perfilState.activeId === p.id;
    const card = el('article', {
      className: `box-card${p.fija ? ' pinned' : ''}${isSelected ? ' is-selected' : ''}`
    },
    el('div', null,
      el('div', { className: 'card-head-row' },
        el('h3', { className: 'box-card-title', text: p.nombre }),
        p.fija ? el('span', { className: 'tag tag-green', text: '📌 Fijo' }) : null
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
        text: isSelected ? '✓ Consultando aquí' : '▶ Consultar aquí',
        onClick: () => {
          seleccionarPerfilEnVista(p.id);
          const ws = document.getElementById('perfilWorkspace');
          if (ws) ws.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }),
      el('button', { type: 'button', className: 'btn btn-sm', text: '✎ Editar', onClick: () => editarPerfilWizard(p.id) }),
      el('button', { type: 'button', className: 'btn btn-sm', text: p.fija ? 'Quitar fijo' : '📌 Fijar', onClick: () => toggleFijarPreset(p.id) }),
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
  document.getElementById('perfilViewFilterMode').value = 'all';
  clearColFilters('perfiles', false);
  perfilState.page = 0;
  ejecutarConsultaScope('perfiles');
}

/* ==========================================================================
   WIZARD DE 5 PASOS PARA PERFILES
   ========================================================================== */
function construirActividadesWizard() {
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

function filtrarActividadesWizard() {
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

function toggleCategoriaWizard(catId, checked) {
  document.querySelectorAll(`.wiz-unspsc-chk[data-cat="${catId}"]`).forEach(chk => { chk.checked = checked; });
  syncUnspscDesdeWizard();
}

function syncUnspscDesdeWizard() {
  wizardSelectedUnspsc.clear();
  document.querySelectorAll('.wiz-unspsc-chk:checked').forEach(chk => wizardSelectedUnspsc.add(chk.value));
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

function iniciarNuevoPerfilWizard() {
  if (vistaActual !== 'perfiles') switchView('perfiles');
  editingPresetId = null;
  document.getElementById('wizardTitle').textContent = 'Crear perfil de negocio';
  limpiarFormularioPreset();
  document.getElementById('perfilWizardCard').hidden = false;
  irPasoWizard(1);
}

function editarPerfilWizard(id) {
  const p = presetsList.find(x => x.id === id);
  if (!p) return;
  if (vistaActual !== 'perfiles') switchView('perfiles');
  editingPresetId = p.id;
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

function cerrarWizardPerfil() {
  document.getElementById('perfilWizardCard').hidden = true;
  editingPresetId = null;
}

function irPasoWizard(step) {
  wizardStep = Math.max(1, Math.min(5, step));
  for (let i = 1; i <= 5; i++) {
    const pane = document.getElementById(`wizardStep-${i}`);
    const node = document.getElementById(`stepNode-${i}`);
    if (pane) pane.classList.toggle('active', i === wizardStep);
    if (node) {
      node.classList.toggle('active', i === wizardStep);
      node.classList.toggle('done', i < wizardStep);
    }
  }
  document.getElementById('btnWizPrev').hidden = wizardStep <= 1;
  document.getElementById('btnWizNext').hidden = wizardStep >= 5;
  document.getElementById('btnWizSave').hidden = wizardStep !== 5;
  if (wizardStep === 5) actualizarResumenWizard();
}

function obtenerUnspscCombinadoWizard() {
  const manual = (document.getElementById('cfgUnspsc').value || '')
    .split(',').map(c => c.trim()).filter(Boolean);
  return Array.from(new Set([...wizardSelectedUnspsc, ...manual])).join(', ');
}

function actualizarResumenWizard() {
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

function limpiarFormularioPreset() {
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

async function guardarPresetPersonalizado() {
  const nombre = document.getElementById('cfgNombre').value.trim();
  if (!nombre) {
    showToast('Ingresa un nombre para tu perfil en el paso 5.', 'warn');
    irPasoWizard(5);
    document.getElementById('cfgNombre').focus();
    return;
  }

  const uid = await ensureSignedIn();
  if (!uid) return;

  const portals = ['S2', 'S1'];

  const esFija = document.getElementById('cfgFija').checked;
  const writes = [];
  if (esFija) {
    presetsList = presetsList.map(p => {
      if (p.fija && p.id !== editingPresetId) {
        const updated = { ...p, fija: false };
        writes.push(window.FirebaseBridge.saveSearchProfile(uid, updated));
        return updated;
      }
      return { ...p, fija: false };
    });
  }

  const nuevoObj = {
    id: editingPresetId || `preset_${Date.now()}`,
    nombre,
    descripcion: document.getElementById('cfgDescripcion').value.trim(),
    unspsc: obtenerUnspscCombinadoWizard(),
    query: document.getElementById('cfgQuery').value.trim(),
    portals,
    depto: document.getElementById('cfgDepto').value,
    ciudad: document.getElementById('cfgCiudad').value.trim(),
    modalidad: document.getElementById('cfgModalidad').value,
    tipo: document.getElementById('cfgTipo').value,
    minPrice: document.getElementById('cfgMinPrice').value.trim(),
    maxPrice: document.getElementById('cfgMaxPrice').value.trim(),
    fecha: document.getElementById('cfgFecha').value,
    fija: esFija
  };

  if (editingPresetId) {
    presetsList = presetsList.map(p => p.id === editingPresetId ? nuevoObj : p);
  } else {
    presetsList.push(nuevoObj);
  }
  writes.push(window.FirebaseBridge.saveSearchProfile(uid, nuevoObj));

  try {
    await Promise.all(writes);
    showToast(editingPresetId ? `Perfil "${nombre}" actualizado.` : `Perfil "${nombre}" creado.`);
  } catch {
    showToast('No se pudo guardar el perfil.', 'error');
  }

  cerrarWizardPerfil();
  seleccionarPerfilEnVista(nuevoObj.id);
}

async function toggleFijarPreset(id) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  presetsList = presetsList.map(p => ({ ...p, fija: p.id === id ? !p.fija : false }));
  try {
    await Promise.all(presetsList.map(p => window.FirebaseBridge.saveSearchProfile(uid, p)));
    renderizarPerfiles();
  } catch {
    showToast('No se pudo actualizar el perfil fijo.', 'error');
  }
}

async function eliminarPreset(id) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  presetsList = presetsList.filter(p => p.id !== id);
  if (perfilState.activeId === id) {
    perfilState.activeId = null;
  }
  try {
    await window.FirebaseBridge.deleteSearchProfile(uid, id);
    renderizarPerfiles();
    if (presetsList.length > 0 && !perfilState.activeId) {
      seleccionarPerfilEnVista(presetsList[0].id);
    }
    showToast('Perfil eliminado.');
  } catch {
    showToast('No se pudo eliminar el perfil.', 'error');
  }
}

async function restaurarPresetsDefecto() {
  const uid = await ensureSignedIn();
  if (!uid) return;
  presetsList = DEFAULT_PRESETS.map(p => ({ ...p }));
  try {
    await Promise.all(presetsList.map(p => window.FirebaseBridge.saveSearchProfile(uid, p)));
    renderizarPerfiles();
    if (presetsList.length > 0) seleccionarPerfilEnVista(presetsList[0].id);
    showToast('Perfiles de ejemplo restaurados.');
  } catch {
    showToast('No se pudieron restaurar los perfiles.', 'error');
  }
}

/* ==========================================================================
   SEGUIMIENTOS, KANBAN, FAVORITOS, CARPETAS Y PAPELERA
   ========================================================================== */
async function toggleSeguimiento(item) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const clave = obtenerClaveUnica(item);
  try {
    if (guardadosMap[clave]) {
      delete guardadosMap[clave];
      await window.FirebaseBridge.deleteTrackedProcess(uid, clave);
      showToast('Proceso retirado de Mis seguimientos.');
    } else {
      const nuevo = {
        ...item,
        _estadoSeguimiento: 'Por revisar',
        _notaSeguimiento: '',
        _carpeta: '',
        _fechaRecordatorio: '',
        _checklist: {},
        _fechaGuardado: new Date().toISOString().slice(0, 10)
      };
      guardadosMap[clave] = nuevo;
      await window.FirebaseBridge.saveTrackedProcess(uid, clave, nuevo);
      showToast('Agregado a Mis seguimientos.');
    }
    refrescarTodasLasVistas();
  } catch {
    showToast('No se pudo guardar el cambio.', 'error');
  }
}

async function toggleFavorito(item) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const clave = obtenerClaveUnica(item);
  if (starredMap[clave]) {
    delete starredMap[clave];
    showToast('Quitado de favoritos.');
  } else {
    starredMap[clave] = true;
    showToast('Marcado como favorito ★');
  }
  try {
    await window.FirebaseBridge.saveMetaState(uid, carpetasList, Object.keys(starredMap));
    if (vistaActual === 'todos') renderScopeResults('todos');
    if (vistaActual === 'perfiles' && perfilState.activeId) renderScopeResults('perfiles');
  } catch {
    showToast('No se pudo actualizar favoritos.', 'error');
  }
}

async function moverAPapelera(item) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const clave = obtenerClaveUnica(item);
  const reg = { ...item, _fechaPapelera: new Date().toISOString().slice(0, 10) };
  trashMap[clave] = reg;
  selectedKeys.delete(clave);
  actualizarBulkBar();
  actualizarContadores();
  try {
    await window.FirebaseBridge.saveTrashedProcess(uid, clave, reg);
    showToast('Proceso enviado a la papelera.');
    if (vistaActual === 'todos') renderScopeResults('todos');
    if (vistaActual === 'perfiles' && perfilState.activeId) renderScopeResults('perfiles');
    if (vistaActual === 'papelera') renderPapelera();
  } catch {
    showToast('No se pudo mover a la papelera.', 'error');
  }
}

async function restaurarDePapelera(clave) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  delete trashMap[clave];
  try {
    await window.FirebaseBridge.deleteTrashedProcess(uid, clave);
    actualizarContadores();
    renderPapelera();
    showToast('Proceso restaurado.');
  } catch {
    showToast('No se pudo restaurar el proceso.', 'error');
  }
}

async function vaciarPapelera() {
  const keys = Object.keys(trashMap);
  if (keys.length === 0) {
    showToast('La papelera ya está vacía.');
    return;
  }
  const uid = await ensureSignedIn();
  if (!uid) return;
  trashMap = {};
  try {
    await Promise.all(keys.map(k => window.FirebaseBridge.deleteTrashedProcess(uid, k)));
    actualizarContadores();
    renderPapelera();
    showToast('Papelera vaciada.');
  } catch {
    showToast('No se pudo vaciar la papelera.', 'error');
  }
}

function renderPapelera() {
  const cont = document.getElementById('contenedorPapelera');
  if (!cont) return;
  cont.textContent = '';

  const items = Object.entries(trashMap);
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
            el('span', { className: `portal-badge ${portal === 'S1' ? 's1' : 's2'}`, style: { marginRight: '6px' }, text: portal }),
            el('strong', { text: it.entidad || 'N/D' }),
            document.createTextNode(' · '),
            el('span', { className: 'code-cell', text: it.referencia_del_proceso || '' }),
            el('div', { className: 'card-meta-line', style: { marginTop: '4px' }, text: it.nombre_del_procedimiento || '' })
          ),
          el('button', {
            type: 'button',
            className: 'btn btn-primary btn-sm',
            text: '↺ Restaurar',
            onClick: () => restaurarDePapelera(clave)
          })
        )
      )
    );
  });
  cont.appendChild(list);
}

function actualizarCRM(clave, campo, valor) {
  if (!guardadosMap[clave] || !authState.uid) return;
  guardadosMap[clave][campo] = valor;
  actualizarContadores();
  if (campo === '_carpeta' || campo === '_estadoSeguimiento') {
    renderizarCarpetas();
    renderizarFlyoutCarpetas();
    if (vistaActual === 'seguimientos') renderSeguimientos();
  }
  clearTimeout(crmSaveTimers[clave]);
  const delay = campo === '_notaSeguimiento' ? 450 : 80;
  crmSaveTimers[clave] = setTimeout(() => {
    if (authState.uid && guardadosMap[clave]) {
      window.FirebaseBridge.saveTrackedProcess(authState.uid, clave, guardadosMap[clave])
        .catch(() => showToast('No se pudo guardar el cambio.', 'error'));
    }
  }, delay);
}

function toggleChecklistItem(clave, checkId, checked) {
  if (!guardadosMap[clave] || !authState.uid) return;
  if (!guardadosMap[clave]._checklist) guardadosMap[clave]._checklist = {};
  guardadosMap[clave]._checklist[checkId] = checked;
  window.FirebaseBridge.saveTrackedProcess(authState.uid, clave, guardadosMap[clave])
    .catch(() => showToast('No se pudo guardar el checklist.', 'error'));
}

function renderSeguimientos() {
  const todos = Object.values(guardadosMap);
  const filtroCarpeta = document.getElementById('filtroSegCarpeta').value;
  const filtroEstado = document.getElementById('filtroSegEstado').value;
  const layoutMode = document.getElementById('segLayoutMode').value;

  const filtrados = todos.filter(item => {
    const matchCarpeta = !filtroCarpeta
      || (filtroCarpeta === '__SIN_CARPETA__' && !item._carpeta)
      || item._carpeta === filtroCarpeta;
    const matchEstado = !filtroEstado || (item._estadoSeguimiento || 'Por revisar') === filtroEstado;
    return matchCarpeta && matchEstado;
  });

  const suma = filtrados.reduce((acc, d) => acc + (parseFloat(d.precio_base) || 0), 0);
  document.getElementById('segCount').textContent = String(filtrados.length);
  document.getElementById('segTotal').textContent = formatCopCompact(suma);

  if (layoutMode === 'kanban' && filtrados.length > 0) {
    renderKanbanSeguimientos(filtrados);
  } else {
    renderCardsDOM(filtrados, 'contenedorSeguimientos', true);
  }
}

function renderKanbanSeguimientos(lista) {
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
          onChange: e => actualizarCRM(clave, '_estadoSeguimiento', e.target.value)
        }, ...KANBAN_STAGES.map(s => el('option', { value: s, selected: s === stage, text: s })));

        col.appendChild(
          el('div', { className: 'kanban-card' },
            el('div', { className: 'card-head-row' },
              el('span', { className: `portal-badge ${portal === 'S1' ? 's1' : 's2'} badge-xs`, text: portal }),
              el('strong', { style: { fontSize: '0.8rem', color: 'var(--sage-800)' }, text: formatCopCompact(it.precio_base) })
            ),
            el('button', {
              type: 'button',
              className: 'card-title-btn',
              style: { fontSize: '0.8rem' },
              text: titleTxt,
              onClick: () => abrirDetalleContrato(it)
            }),
            el('div', { className: 'date-sub', text: it.entidad || '' }),
            it._carpeta ? el('span', { className: 'tag tag-green', style: { width: 'fit-content' }, text: `📁 ${it._carpeta}` }) : null,
            selStage
          )
        );
      });
    }
    board.appendChild(col);
  });

  cont.appendChild(board);
}

async function verificarActualizacionesSeguimientos() {
  const entries = Object.entries(guardadosMap);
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
    const freshItems = await fetchTrackedUpdates(entries);
    const updatedKeys = [];

    freshItems.forEach(fresh => {
      const clave = obtenerClaveUnica(fresh);
      const prev = guardadosMap[clave];
      if (!prev) return;
      const diffs = [];
      if (fresh.fase && fresh.fase !== prev.fase) diffs.push(`Estado: "${prev.fase || 'N/D'}" → "${fresh.fase}"`);
      if (fresh.contratista && fresh.contratista !== prev.contratista) diffs.push(`Adjudicado a: ${fresh.contratista}`);
      if (fresh.fecha_de_recepcion_de && fresh.fecha_de_recepcion_de !== prev.fecha_de_recepcion_de) {
        diffs.push(`Nuevo cierre: ${formatDateBogota(fresh.fecha_de_recepcion_de, { includeTime: true })}`);
      }
      guardadosMap[clave] = {
        ...prev,
        ...fresh,
        _estadoSeguimiento: prev._estadoSeguimiento,
        _notaSeguimiento: prev._notaSeguimiento,
        _carpeta: prev._carpeta,
        _fechaRecordatorio: prev._fechaRecordatorio,
        _checklist: prev._checklist,
        _fechaGuardado: prev._fechaGuardado,
        _novedad: diffs.length ? diffs.join(' · ') : (prev._novedad || '')
      };
      updatedKeys.push(clave);
      if (diffs.length) cambios++;
    });

    if (authState.uid && updatedKeys.length > 0) {
      await Promise.all(updatedKeys.map(k => window.FirebaseBridge.saveTrackedProcess(authState.uid, k, guardadosMap[k])));
    }
    actualizarContadores();
    renderSeguimientos();
    showToast(cambios > 0 ? `¡Se detectaron ${cambios} proceso(s) con novedades!` : 'Estados actualizados sin novedades.');
  } catch (err) {
    showToast(`Error al verificar cambios: ${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    txt.textContent = '↻ Actualizar estados';
  }
}

/* ==========================================================================
   CARPETAS Y MODALES SECUNDARIOS
   ========================================================================== */
function abrirModalCarpeta(item, isBulk = false) {
  bulkCarpetaMode = isBulk;
  itemPendienteCarpeta = item;

  const emptyEl = document.getElementById('folderModalEmptyState');
  if (emptyEl) emptyEl.hidden = carpetasList.length !== 0;

  const reg = item ? guardadosMap[obtenerClaveUnica(item)] : null;
  document.getElementById('folderModalTitle').textContent = isBulk
    ? `Asignar carpeta a ${selectedKeys.size} proceso(s)`
    : 'Seguimiento, carpeta y nota';
  document.getElementById('selModalEstado').value = reg ? (reg._estadoSeguimiento || 'Por revisar') : 'Por revisar';
  document.getElementById('txtModalNota').value = reg ? (reg._notaSeguimiento || '') : '';
  document.getElementById('txtModalFechaRecordatorio').value = reg ? (reg._fechaRecordatorio || '') : '';
  document.getElementById('txtModalNuevaCarpeta').value = '';

  const sel = document.getElementById('selModalCarpeta');
  const actual = reg ? (reg._carpeta || '') : '';
  sel.textContent = '';
  sel.appendChild(el('option', { value: '', text: 'Sin carpeta' }));
  carpetasList.forEach(c => {
    sel.appendChild(el('option', { value: c, selected: c === actual, text: `📁 ${c}` }));
  });
  document.getElementById('folderModal').showModal();
}

function cerrarModalCarpeta() {
  document.getElementById('folderModal').close();
  itemPendienteCarpeta = null;
  bulkCarpetaMode = false;
}

async function confirmarAsignarCarpeta() {
  const uid = await ensureSignedIn();
  if (!uid) return;

  const nueva = document.getElementById('txtModalNuevaCarpeta').value.trim();
  let carpetaFinal = document.getElementById('selModalCarpeta').value;
  const estado = document.getElementById('selModalEstado').value;
  const nota = document.getElementById('txtModalNota').value.trim();
  const fechaRec = document.getElementById('txtModalFechaRecordatorio').value;

  const writes = [];
  if (nueva) {
    carpetaFinal = nueva;
    if (!carpetasList.includes(nueva)) {
      carpetasList.push(nueva);
      writes.push(window.FirebaseBridge.saveMetaState(uid, carpetasList, Object.keys(starredMap)));
    }
  }

  if (bulkCarpetaMode) {
    let count = 0;
    todosState.items.forEach(it => {
      const clave = obtenerClaveUnica(it);
      if (selectedKeys.has(clave)) {
        const reg = {
          ...it,
          ...(guardadosMap[clave] || {}),
          _estadoSeguimiento: estado,
          _notaSeguimiento: nota || (guardadosMap[clave] && guardadosMap[clave]._notaSeguimiento) || '',
          _carpeta: carpetaFinal,
          _fechaRecordatorio: fechaRec || (guardadosMap[clave] && guardadosMap[clave]._fechaRecordatorio) || '',
          _checklist: (guardadosMap[clave] && guardadosMap[clave]._checklist) || {},
          _fechaGuardado: (guardadosMap[clave] && guardadosMap[clave]._fechaGuardado) || new Date().toISOString().slice(0, 10)
        };
        guardadosMap[clave] = reg;
        writes.push(window.FirebaseBridge.saveTrackedProcess(uid, clave, reg));
        count++;
      }
    });
    limpiarSeleccionMasiva();
    try {
      await Promise.all(writes);
      showToast(`${count} proceso(s) guardados en ${carpetaFinal || 'Mis seguimientos'}.`);
    } catch {
      showToast('No se pudieron guardar los cambios.', 'error');
    }
  } else if (itemPendienteCarpeta) {
    const clave = obtenerClaveUnica(itemPendienteCarpeta);
    const reg = {
      ...itemPendienteCarpeta,
      ...(guardadosMap[clave] || {}),
      _estadoSeguimiento: estado,
      _notaSeguimiento: nota,
      _carpeta: carpetaFinal,
      _fechaRecordatorio: fechaRec,
      _checklist: (guardadosMap[clave] && guardadosMap[clave]._checklist) || {},
      _fechaGuardado: (guardadosMap[clave] && guardadosMap[clave]._fechaGuardado) || new Date().toISOString().slice(0, 10)
    };
    guardadosMap[clave] = reg;
    writes.push(window.FirebaseBridge.saveTrackedProcess(uid, clave, reg));
    try {
      await Promise.all(writes);
      showToast('Seguimiento guardado.');
    } catch {
      showToast('No se pudo guardar el seguimiento.', 'error');
    }
  }

  cerrarModalCarpeta();
  refrescarTodasLasVistas();
}

function abrirModalNuevaCarpeta() {
  const input = document.getElementById('txtNombreCarpetaNueva');
  input.value = '';
  document.getElementById('newFolderModal').showModal();
  setTimeout(() => input.focus(), 40);
}

async function confirmarCrearCarpeta() {
  const nombre = document.getElementById('txtNombreCarpetaNueva').value.trim();
  if (!nombre) {
    showToast('Escribe un nombre para la carpeta.', 'warn');
    return;
  }
  const uid = await ensureSignedIn();
  if (!uid) return;
  if (!carpetasList.includes(nombre)) {
    carpetasList.push(nombre);
    try {
      await window.FirebaseBridge.saveMetaState(uid, carpetasList, Object.keys(starredMap));
      showToast(`Carpeta "${nombre}" creada.`);
    } catch {
      showToast('No se pudo crear la carpeta.', 'error');
    }
  }
  document.getElementById('newFolderModal').close();
  renderizarCarpetas();
  actualizarSelectorFiltroCarpetas();
  renderizarFlyoutCarpetas();
}

async function eliminarCarpeta(nombre) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  carpetasList = carpetasList.filter(c => c !== nombre);
  const writes = [window.FirebaseBridge.saveMetaState(uid, carpetasList, Object.keys(starredMap))];
  Object.keys(guardadosMap).forEach(k => {
    if (guardadosMap[k]._carpeta === nombre) {
      guardadosMap[k]._carpeta = '';
      writes.push(window.FirebaseBridge.saveTrackedProcess(uid, k, guardadosMap[k]));
    }
  });
  try {
    await Promise.all(writes);
    renderizarCarpetas();
    renderizarFlyoutCarpetas();
    showToast(`Carpeta "${nombre}" eliminada.`);
  } catch {
    showToast('No se pudo eliminar la carpeta.', 'error');
  }
}

function renderizarCarpetas() {
  const grid = document.getElementById('gridCarpetas');
  if (!grid) return;
  grid.textContent = '';

  const guardados = Object.values(guardadosMap);
  if (carpetasList.length === 0) {
    grid.appendChild(
      el('div', { className: 'empty-state' },
        el('h3', null, 'Aún no tienes ', el('span', { text: 'carpetas creadas' })),
        el('p', { text: 'Añade tu primera carpeta para agrupar licitaciones por entidad, región o línea de negocio.' }),
        el('button', { type: 'button', className: 'btn btn-primary', text: '+ Crear primera carpeta', onClick: abrirModalNuevaCarpeta })
      )
    );
    return;
  }

  const wrap = el('div', { className: 'cards-grid' });
  carpetasList.forEach(c => {
    const items = guardados.filter(g => g._carpeta === c);
    const suma = items.reduce((acc, it) => acc + (parseFloat(it.precio_base) || 0), 0);
    wrap.appendChild(
      el('div', { className: 'box-card' },
        el('div', null,
          el('h3', { className: 'box-card-title', text: `📁 ${c}` }),
          el('p', { className: 'box-card-desc' },
            document.createTextNode(`${items.length} proceso(s) · `),
            el('strong', { text: formatCopCompact(suma) })
          )
        ),
        el('div', { className: 'box-card-actions' },
          el('button', { type: 'button', className: 'btn btn-primary btn-sm', text: 'Ver procesos', onClick: () => abrirCarpetaEnSeguimientos(c) }),
          el('button', { type: 'button', className: 'btn btn-danger btn-sm', text: 'Eliminar', onClick: () => eliminarCarpeta(c) })
        )
      )
    );
  });
  grid.appendChild(wrap);
}

function abrirCarpetaEnSeguimientos(nombre) {
  switchView('seguimientos');
  const sel = document.getElementById('filtroSegCarpeta');
  if (sel) sel.value = nombre;
  renderSeguimientos();
}

function actualizarSelectorFiltroCarpetas() {
  const sel = document.getElementById('filtroSegCarpeta');
  if (!sel) return;
  const prev = sel.value;
  sel.textContent = '';
  sel.appendChild(el('option', { value: '', text: 'Todas las carpetas' }));
  sel.appendChild(el('option', { value: '__SIN_CARPETA__', text: 'Sin carpeta asignada' }));
  carpetasList.forEach(c => sel.appendChild(el('option', { value: c, text: `📁 ${c}` })));
  if (prev) sel.value = prev;
}

/* ==========================================================================
   ACCIONES MASIVAS (EN VISTA CONTRATOS)
   ========================================================================== */
function toggleRowSelection(clave, checked) {
  if (checked) selectedKeys.add(clave);
  else selectedKeys.delete(clave);
  actualizarBulkBar();
}

function toggleSelectAll(checked) {
  const visibles = getFilteredAndSorted('todos');
  selectedKeys.clear();
  if (checked) visibles.forEach(item => selectedKeys.add(obtenerClaveUnica(item)));
  actualizarBulkBar();
  renderScopeResults('todos');
}

function limpiarSeleccionMasiva() {
  selectedKeys.clear();
  const chkAll = document.getElementById('chkSelectAll');
  if (chkAll) chkAll.checked = false;
  actualizarBulkBar();
  renderScopeResults('todos');
}

function actualizarBulkBar() {
  const bar = document.getElementById('bulkActionBar');
  const cnt = document.getElementById('bulkCount');
  if (!bar || !cnt) return;
  cnt.textContent = String(selectedKeys.size);
  bar.classList.toggle('open', selectedKeys.size > 0);
}

async function bulkSeguir() {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const writes = [];
  todosState.items.forEach(item => {
    const clave = obtenerClaveUnica(item);
    if (selectedKeys.has(clave) && !guardadosMap[clave]) {
      const reg = {
        ...item,
        _estadoSeguimiento: 'Por revisar',
        _notaSeguimiento: '',
        _carpeta: '',
        _fechaRecordatorio: '',
        _checklist: {},
        _fechaGuardado: new Date().toISOString().slice(0, 10)
      };
      guardadosMap[clave] = reg;
      writes.push(window.FirebaseBridge.saveTrackedProcess(uid, clave, reg));
    }
  });
  try {
    await Promise.all(writes);
    actualizarContadores();
    limpiarSeleccionMasiva();
    showToast(`${writes.length} proceso(s) agregados a Mis seguimientos.`);
  } catch {
    showToast('No se pudieron guardar todos los procesos.', 'error');
  }
}

async function bulkPapelera() {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const writes = [];
  todosState.items.forEach(item => {
    const clave = obtenerClaveUnica(item);
    if (selectedKeys.has(clave)) {
      const reg = { ...item, _fechaPapelera: new Date().toISOString().slice(0, 10) };
      trashMap[clave] = reg;
      writes.push(window.FirebaseBridge.saveTrashedProcess(uid, clave, reg));
    }
  });
  try {
    await Promise.all(writes);
    actualizarContadores();
    limpiarSeleccionMasiva();
    showToast(`${writes.length} proceso(s) enviados a la papelera.`);
  } catch {
    showToast('No se pudieron mover todos los procesos.', 'error');
  }
}

/* ==========================================================================
   ANÁLISIS Y NOTIFICACIONES (DOM 100% SEGURO)
   ========================================================================== */
function abrirAnalisisEntidad(entidad, scope) {
  const source = scope === 'perfiles' ? perfilState.items : todosState.items;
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
        if (scope === 'perfiles') {
          document.getElementById('perfilRefEntidad').value = entidad;
          perfilState.page = 0;
          ejecutarConsultaScope('perfiles');
        } else {
          document.getElementById('filtroEntidad').value = entidad;
          todosState.page = 0;
          ejecutarConsultaScope('todos');
        }
      }
    })
  );
  document.getElementById('analysisModal').showModal();
}

function abrirAnalisisUbicacion(depto, ciudad, scope) {
  const source = scope === 'perfiles' ? perfilState.items : todosState.items;
  const mismos = source.filter(d => (d.departamento_entidad || '').toUpperCase() === (depto || '').toUpperCase());
  const suma = mismos.reduce((acc, d) => acc + (parseFloat(d.precio_base) || 0), 0);

  document.getElementById('analysisTitle').textContent = 'Análisis de Ubicación';
  const body = document.getElementById('analysisBody');
  body.textContent = '';

  body.appendChild(
    el('p', { style: { margin: '0 0 8px' } },
      el('strong', { text: 'Ubicación: ' }),
      document.createTextNode(`📍 ${depto || 'Colombia'}${ciudad ? ` · ${ciudad}` : ''}`)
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
        if (scope === 'perfiles') {
          document.getElementById('perfilRefCiudad').value = ciudad || '';
          perfilState.page = 0;
          ejecutarConsultaScope('perfiles');
        } else {
          const sel = document.getElementById('selDepto');
          const match = Array.from(sel.options).find(o => o.value.toUpperCase() === (depto || '').toUpperCase());
          if (match) {
            sel.value = match.value;
            onDepartamentoChange();
            todosState.page = 0;
            ejecutarConsultaScope('todos');
          } else {
            document.getElementById('colUbicacion').value = depto || '';
            renderScopeResults('todos');
          }
        }
      }
    })
  );
  document.getElementById('analysisModal').showModal();
}

function obtenerAlertasActivas() {
  const alertas = [];
  Object.values(guardadosMap).forEach(g => {
    if (g._novedad) {
      alertas.push({ titulo: `🔔 Novedad en ${g.referencia_del_proceso || g.entidad}`, detalle: g._novedad });
    }
    const dias = calcularDiasHastaCierre(g.fecha_de_recepcion_de);
    if (dias !== null && dias >= 0 && dias <= 7) {
      alertas.push({
        titulo: `⏰ Cierre próximo (${dias === 0 ? 'hoy' : `en ${dias} día(s)`}): ${g.referencia_del_proceso}`,
        detalle: `${g.entidad} — Cierre: ${formatDateBogota(g.fecha_de_recepcion_de, { includeTime: true })}`
      });
    }
    if (g._fechaRecordatorio) {
      const diff = calcularDiasHastaCierre(`${g._fechaRecordatorio}T23:59:59`);
      if (diff !== null && diff >= 0 && diff <= 5) {
        alertas.push({
          titulo: `📌 Recordatorio interno (${g._fechaRecordatorio}): ${g.referencia_del_proceso}`,
          detalle: g._notaSeguimiento || g.entidad
        });
      }
    }
  });
  return alertas;
}

function abrirModalNotificaciones() {
  const alertas = obtenerAlertasActivas();
  const body = document.getElementById('notifModalBody');
  body.textContent = '';

  if (alertas.length === 0) {
    body.appendChild(el('p', { className: 'box-card-desc', text: 'Sin alertas pendientes.' }));
  } else {
    alertas.forEach(a => {
      body.appendChild(
        el('div', { className: 'box-card', style: { padding: '12px', marginBottom: '10px', gap: '4px' } },
          el('div', { style: { fontWeight: '700', color: 'var(--sage-900)' }, text: a.titulo }),
          el('div', { className: 'box-card-desc', text: a.detalle })
        )
      );
    });
  }
  document.getElementById('notifModal').showModal();
}

/* ==========================================================================
   SELECTORES GEOGRÁFICOS, CONTADORES, PORTALES Y EXPORTACIÓN LAZY CSV/JSON
   ========================================================================== */
function onDepartamentoChange() {
  const depto = document.getElementById('selDepto').value;
  const contenedor = document.getElementById('contenedorCiudad');
  if (!contenedor) return;
  contenedor.textContent = '';

  if (!depto) {
    contenedor.appendChild(
      el('input', { type: 'text', id: 'txtCiudadLibre', list: 'dlCiudadesPrincipales', placeholder: 'Cualquier municipio' })
    );
  } else {
    const municipios = MUNICIPIOS_POR_DEPTO[depto] || ['Todos los municipios'];
    const sel = el('select', { id: 'selCiudadDepto', onChange: onCiudadSelectChange },
      ...municipios.map(m =>
        m.startsWith('Todos los')
          ? el('option', { value: '', selected: true, text: m })
          : el('option', { value: m, text: m })
      ),
      el('option', { value: '__MANUAL__', text: '✍️ Escribir otro municipio...' })
    );
    contenedor.appendChild(sel);
  }
}

function onCiudadSelectChange() {
  const sel = document.getElementById('selCiudadDepto');
  if (sel && sel.value === '__MANUAL__') {
    const contenedor = document.getElementById('contenedorCiudad');
    contenedor.textContent = '';
    contenedor.appendChild(el('input', { type: 'text', id: 'txtCiudadManual', placeholder: 'Escribe el municipio...' }));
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

function clearColFilters(scope, rerender = true) {
  document.querySelectorAll(`.col-filter[data-scope="${scope}"]`).forEach(input => { input.value = ''; });
  if (rerender) renderScopeResults(scope);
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
  document.getElementById('viewFilterMode').value = 'all';
  clearColFilters('todos', false);
  todosState.page = 0;
  todosState.items = [];
  todosState.hasMore = false;
  todosState.hasSearched = false;
  renderScopeResults('todos');
}

function actualizarContadores() {
  const bSeg = document.getElementById('badgeSeguimientos');
  const bPap = document.getElementById('badgePapelera');
  if (bSeg) bSeg.textContent = String(Object.keys(guardadosMap).length);
  if (bPap) bPap.textContent = String(Object.keys(trashMap).length);

  const alertas = obtenerAlertasActivas();
  const badgeNotif = document.getElementById('badgeNotif');
  if (badgeNotif) {
    badgeNotif.textContent = String(alertas.length);
    badgeNotif.classList.toggle('visible', alertas.length > 0);
  }
}

function aplicarDatosUsuarioUI() {
  const signedIn = Boolean(authState.uid);
  const nombre = signedIn ? (authState.displayName || 'Usuario') : 'Ingresar con Google';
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
  if (adminCard) adminCard.hidden = !(signedIn && authState.isAdmin);
}

function compartirProceso(item) {
  const url = extraerEnlace(item);
  const texto = `[${item._portal || 'S2'}] ${item.referencia_del_proceso} | ${item.entidad}\nObjeto: ${item.nombre_del_procedimiento}\nCuantía: ${formatCop(item.precio_base)}\nEnlace: ${url}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(texto)
      .then(() => showToast(`Resumen y enlace copiados (${item.referencia_del_proceso}).`))
      .catch(() => showToast('No se pudo copiar al portapapeles.', 'warn'));
  } else {
    showToast(`Referencia: ${item.referencia_del_proceso}`);
  }
}

async function exportarCSVSeguro(origen) {
  let fuente = [];
  if (origen === 'todos') fuente = getFilteredAndSorted('todos');
  else if (origen === 'perfiles') fuente = getFilteredAndSorted('perfiles');
  else fuente = Object.values(guardadosMap);

  if (fuente.length === 0) {
    showToast('No hay datos para exportar.', 'warn');
    return;
  }

  try {
    const { exportarRegistrosCSV } = await import('./js/export-csv.js?v=6');
    const count = exportarRegistrosCSV(fuente, origen);
    showToast(`Archivo CSV exportado (${count} registros).`);
  } catch (err) {
    console.error(err);
    showToast('No se pudo generar el archivo CSV.', 'error');
  }
}

function exportarRespaldoJSON() {
  const payload = {
    version: 4,
    fecha: new Date().toISOString(),
    guardados: guardadosMap,
    favoritos: starredMap,
    papelera: trashMap,
    carpetas: carpetasList,
    perfiles: presetsList
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Respaldo_SECOP_Licitaciones_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Respaldo JSON descargado.');
}

async function importarRespaldoJSON(event) {
  const file = event.target.files[0];
  if (!file) return;
  const uid = await ensureSignedIn();
  if (!uid) {
    event.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = async e => {
    try {
      const data = JSON.parse(String(e.target.result || ''));
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Estructura JSON inválida');
      }
      const writes = [];
      if (data.guardados && typeof data.guardados === 'object' && !Array.isArray(data.guardados)) {
        Object.entries(data.guardados).forEach(([k, v]) => {
          if (v && typeof v === 'object') {
            guardadosMap[k] = v;
            writes.push(window.FirebaseBridge.saveTrackedProcess(uid, k, v));
          }
        });
      }
      if (data.favoritos && typeof data.favoritos === 'object' && !Array.isArray(data.favoritos)) {
        Object.keys(data.favoritos).forEach(k => { if (data.favoritos[k]) starredMap[k] = true; });
      }
      if (data.papelera && typeof data.papelera === 'object' && !Array.isArray(data.papelera)) {
        Object.entries(data.papelera).forEach(([k, v]) => {
          if (v && typeof v === 'object') {
            trashMap[k] = v;
            writes.push(window.FirebaseBridge.saveTrashedProcess(uid, k, v));
          }
        });
      }
      if (Array.isArray(data.carpetas)) {
        const cleanFolders = data.carpetas.filter(c => typeof c === 'string' && c.trim());
        carpetasList = Array.from(new Set([...carpetasList, ...cleanFolders]));
      }
      writes.push(window.FirebaseBridge.saveMetaState(uid, carpetasList, Object.keys(starredMap)));
      if (Array.isArray(data.perfiles)) {
        const validProfiles = data.perfiles.filter(p => p && typeof p === 'object' && typeof p.nombre === 'string');
        if (validProfiles.length > 0) {
          presetsList = validProfiles;
          presetsList.forEach(p => writes.push(window.FirebaseBridge.saveSearchProfile(uid, p)));
        }
      }
      await Promise.all(writes);
      refrescarTodasLasVistas();
      showToast('Respaldo restaurado en tu cuenta.');
    } catch {
      showToast('El archivo seleccionado no es un respaldo JSON válido.', 'error');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

/* ==========================================================================
   FALLBACK SAFARI <dialog closedby="any"> Y REGISTRO DE EVENTOS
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

function bindEvents() {
  // Portada comercial (Landing Page) y acceso con Google
  document.getElementById('btnLandingHeaderLogin')?.addEventListener('click', iniciarSesionGoogle);
  document.getElementById('btnLandingHeroLogin')?.addEventListener('click', iniciarSesionGoogle);
  document.getElementById('btnLandingPricingLogin')?.addEventListener('click', iniciarSesionGoogle);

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

  // Acceso discreto al panel de administración (footer, cuenta y atajo Ctrl+Shift+A)
  document.getElementById('btnDiscreetAdmin')?.addEventListener('click', solicitarAccesoAdmin);
  document.getElementById('btnOpenAdminFromAccount')?.addEventListener('click', solicitarAccesoAdmin);
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      solicitarAccesoAdmin();
    }
  });
  document.getElementById('btnCloseAdminModal')?.addEventListener('click', () => document.getElementById('adminModal').close());
  document.getElementById('btnCancelAdminModal')?.addEventListener('click', () => document.getElementById('adminModal').close());
  document.getElementById('btnSaveAdminConfig')?.addEventListener('click', guardarConfigAdmin);
  document.getElementById('admMonthlyPrice')?.addEventListener('input', updateAdminAnnualPreview);
  document.getElementById('admAnnualMonths')?.addEventListener('input', updateAdminAnnualPreview);

  // Topbar y navegación principal
  document.getElementById('btnBrandHome')?.addEventListener('click', () => switchView('todos'));
  document.getElementById('btnNotificaciones')?.addEventListener('click', abrirModalNotificaciones);
  document.getElementById('btnCuentaTopbar')?.addEventListener('click', () => {
    if (authState.uid) switchView('ajustes');
    else iniciarSesionGoogle();
  });

  document.querySelectorAll('.side-item[data-view]').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.getElementById('btnFlyoutCarpetas')?.addEventListener('click', toggleFlyoutCarpetas);
  document.getElementById('btnCloseFlyoutCarpetas')?.addEventListener('click', closeFlyouts);
  document.getElementById('btnFlyoutNewCarpeta')?.addEventListener('click', () => {
    closeFlyouts();
    abrirModalNuevaCarpeta();
  });
  document.getElementById('mainContent')?.addEventListener('click', closeFlyouts);

  // Vista Todos los Contratos (sin carga masiva automática al entrar)
  const debouncedTodosSearch = debounce(() => {
    const q = document.getElementById('filtroUniversal')?.value.trim() || '';
    if (!q && !todosState.hasSearched) return;
    todosState.page = 0;
    ejecutarConsultaScope('todos');
  }, 350);

  const inputUniversal = document.getElementById('filtroUniversal');
  inputUniversal?.addEventListener('input', debouncedTodosSearch);
  inputUniversal?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      todosState.page = 0;
      ejecutarConsultaScope('todos');
    }
  });

  document.getElementById('btnQuickSearch')?.addEventListener('click', () => {
    todosState.page = 0;
    ejecutarConsultaScope('todos');
  });
  document.getElementById('btnBuscar')?.addEventListener('click', () => {
    todosState.page = 0;
    ejecutarConsultaScope('todos');
  });
  document.getElementById('btnExplorarRecientes')?.addEventListener('click', () => {
    todosState.page = 0;
    ejecutarConsultaScope('todos');
  });
  document.getElementById('btnIrAPerfilesDesdeInicio')?.addEventListener('click', () => {
    switchView('perfiles');
  });

  document.getElementById('viewFilterMode')?.addEventListener('change', () => renderScopeResults('todos'));
  document.getElementById('layoutMode')?.addEventListener('change', () => renderScopeResults('todos'));

  document.getElementById('btnToggleDrawer')?.addEventListener('click', () => {
    const drawer = document.getElementById('apiDrawer');
    const btn = document.getElementById('btnToggleDrawer');
    const isOpen = drawer.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(isOpen));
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
  document.getElementById('btnLimpiarFiltros')?.addEventListener('click', limpiarFiltrosTodos);
  document.getElementById('btnAplicarFiltros')?.addEventListener('click', () => {
    todosState.page = 0;
    ejecutarConsultaScope('todos');
  });

  document.getElementById('chkSelectAll')?.addEventListener('change', e => toggleSelectAll(e.target.checked));
  document.getElementById('btnBulkSeguir')?.addEventListener('click', bulkSeguir);
  document.getElementById('btnBulkCarpeta')?.addEventListener('click', () => abrirModalCarpeta(null, true));
  document.getElementById('btnBulkPapelera')?.addEventListener('click', bulkPapelera);
  document.getElementById('btnBulkCancelar')?.addEventListener('click', limpiarSeleccionMasiva);

  // Ordenamiento y filtros de columna (ambos ámbitos)
  document.querySelectorAll('.th-sort-btn[data-scope]').forEach(btn => {
    btn.addEventListener('click', () => ordenarScopePor(btn.dataset.scope, btn.dataset.sort));
  });

  const debouncedColRender = {
    todos: debounce(() => renderScopeResults('todos'), 120),
    perfiles: debounce(() => renderScopeResults('perfiles'), 120)
  };
  document.querySelectorAll('.col-filter[data-scope]').forEach(input => {
    input.addEventListener('input', () => debouncedColRender[input.dataset.scope]());
  });
  document.getElementById('btnClearColTodos')?.addEventListener('click', () => clearColFilters('todos', true));
  document.getElementById('btnClearColPerfil')?.addEventListener('click', () => clearColFilters('perfiles', true));

  // Vista Perfiles (autónoma)
  document.getElementById('btnNuevoPerfil')?.addEventListener('click', iniciarNuevoPerfilWizard);
  document.getElementById('btnRestaurarPerfiles')?.addEventListener('click', restaurarPresetsDefecto);
  document.getElementById('btnEditarPerfilActivo')?.addEventListener('click', () => {
    if (perfilState.activeId) editarPerfilWizard(perfilState.activeId);
  });
  document.getElementById('btnRefreshPerfil')?.addEventListener('click', () => {
    clearApiCache();
    ejecutarConsultaScope('perfiles', { forceRefresh: true });
    showToast('Actualizando resultados del perfil...');
  });

  const debouncedPerfilSearch = debounce(() => {
    perfilState.page = 0;
    ejecutarConsultaScope('perfiles');
  }, 350);

  const perfilSearch = document.getElementById('perfilSearchInput');
  perfilSearch?.addEventListener('input', debouncedPerfilSearch);
  perfilSearch?.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      perfilState.page = 0;
      ejecutarConsultaScope('perfiles');
    }
  });
  document.getElementById('btnPerfilQuickSearch')?.addEventListener('click', () => {
    perfilState.page = 0;
    ejecutarConsultaScope('perfiles');
  });

  document.getElementById('perfilViewFilterMode')?.addEventListener('change', () => renderScopeResults('perfiles'));
  document.getElementById('perfilLayoutMode')?.addEventListener('change', () => renderScopeResults('perfiles'));

  document.getElementById('btnPerfilToggleDrawer')?.addEventListener('click', () => {
    const drawer = document.getElementById('perfilRefineDrawer');
    const btn = document.getElementById('btnPerfilToggleDrawer');
    const isOpen = drawer.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(isOpen));
  });
  document.getElementById('btnPerfilLimpiarRef')?.addEventListener('click', limpiarRefinamientosPerfil);
  document.getElementById('btnPerfilAplicarRef')?.addEventListener('click', () => {
    perfilState.page = 0;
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
  document.getElementById('btnWizPrev')?.addEventListener('click', () => irPasoWizard(wizardStep - 1));
  document.getElementById('btnWizNext')?.addEventListener('click', () => irPasoWizard(wizardStep + 1));
  document.getElementById('btnWizSave')?.addEventListener('click', guardarPresetPersonalizado);

  // Seguimientos, Carpetas, Papelera y Cuenta
  document.getElementById('btnVerificarCambios')?.addEventListener('click', verificarActualizacionesSeguimientos);
  document.getElementById('btnExportSeguimientos')?.addEventListener('click', () => exportarCSVSeguro('seguimientos'));
  document.getElementById('filtroSegCarpeta')?.addEventListener('change', renderSeguimientos);
  document.getElementById('filtroSegEstado')?.addEventListener('change', renderSeguimientos);
  document.getElementById('segLayoutMode')?.addEventListener('change', renderSeguimientos);

  document.getElementById('btnNuevaCarpeta')?.addEventListener('click', abrirModalNuevaCarpeta);
  document.getElementById('btnVaciarPapelera')?.addEventListener('click', vaciarPapelera);

  document.getElementById('btnGoogleSignOut')?.addEventListener('click', cerrarSesionGoogle);
  document.getElementById('btnExportarJSON')?.addEventListener('click', exportarRespaldoJSON);
  document.getElementById('btnImportarJSON')?.addEventListener('click', () => document.getElementById('inputImportarJSON').click());
  document.getElementById('inputImportarJSON')?.addEventListener('change', importarRespaldoJSON);

  // Modales secundarios
  document.getElementById('btnCloseFolderModal')?.addEventListener('click', cerrarModalCarpeta);
  document.getElementById('btnCancelFolderModal')?.addEventListener('click', cerrarModalCarpeta);
  document.getElementById('btnConfirmFolderModal')?.addEventListener('click', confirmarAsignarCarpeta);

  document.getElementById('btnCloseNewFolderModal')?.addEventListener('click', () => document.getElementById('newFolderModal').close());
  document.getElementById('btnCancelNewFolderModal')?.addEventListener('click', () => document.getElementById('newFolderModal').close());
  document.getElementById('btnConfirmNewFolderModal')?.addEventListener('click', confirmarCrearCarpeta);
  document.getElementById('txtNombreCarpetaNueva')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') confirmarCrearCarpeta();
  });

  document.getElementById('btnCloseAnalysisModal')?.addEventListener('click', () => document.getElementById('analysisModal').close());
  document.getElementById('btnCloseNotifModal')?.addEventListener('click', () => document.getElementById('notifModal').close());
  document.getElementById('btnNotifRefreshEstados')?.addEventListener('click', () => {
    document.getElementById('notifModal').close();
    switchView('seguimientos');
    verificarActualizacionesSeguimientos();
  });
  document.getElementById('btnCloseAuthFallback')?.addEventListener('click', () => document.getElementById('authFallbackModal').close());

  // Adaptación responsiva en redimensionamiento
  window.addEventListener('resize', debounce(() => {
    const isMobileNow = window.innerWidth <= 900;
    if (isMobileNow !== lastIsMobileViewport) {
      lastIsMobileViewport = isMobileNow;
      if (vistaActual === 'todos' && todosState.hasSearched && document.getElementById('layoutMode')?.value === 'auto') {
        renderScopeResults('todos');
      }
      if (vistaActual === 'perfiles' && perfilState.activeId && document.getElementById('perfilLayoutMode')?.value === 'auto') {
        renderScopeResults('perfiles');
      }
    }
  }, 150));

  window.addEventListener('hashchange', handleHashRoute);
}

/* ==========================================================================
   ARRANQUE DE LA APLICACIÓN
   ========================================================================== */
window.addEventListener('firebase-bridge-ready', conectarFirebaseBridge);

document.addEventListener('DOMContentLoaded', () => {
  initDialogClosedByFallback();
  applySiteConfigToDOM();
  initLandingInteractions();
  setAuthGateVisibility(false);
  bindEvents();
  aplicarDatosUsuarioUI();
  construirActividadesWizard();
  actualizarContadores();
  renderizarPerfiles();
  renderizarCarpetas();
  renderizarFlyoutCarpetas();
  conectarFirebaseBridge();
  handleHashRoute();
});
