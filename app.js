/* ==========================================================================
   SECOP Licitaciones — Motor gratuito SECOP I + SECOP II (Datos Abiertos)
   Diseño y flujo inspirados en Licitaciones.info · Paleta Verde Claro
   0 APIs pagas · 100% Datos Abiertos oficiales (datos.gov.co) + LocalStorage
   ========================================================================== */

'use strict';

const API_SECOP_II = 'https://www.datos.gov.co/resource/p6dx-8zbt.json';
const API_SECOP_I  = 'https://www.datos.gov.co/resource/f789-7hwg.json';

const DEFAULT_CHECKLIST = [
  { id: 'previos',    label: 'Estudios previos' },
  { id: 'pliego',     label: 'Pliego / Invitación' },
  { id: 'rup',        label: 'RUP y experiencia' },
  { id: 'poliza',     label: 'Póliza seriedad' },
  { id: 'economica',  label: 'Propuesta económica' },
  { id: 'cargue',     label: 'Cargue en SECOP' }
];

const KANBAN_STAGES = [
  'Por revisar',
  'Estudiando pliegos',
  'Preparando oferta',
  'Presentada',
  'Adjudicada',
  'Descartada'
];

/* Catálogo de actividades económicas estilo Licitaciones.info mapeadas a códigos UNSPSC reales */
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
  "Huila": ["Todos los municipios de Huila", "Neiva", "Acevedo", "Agrado", "Aipe", "Algeciras", "Altamira", "Baraya", "Campoalegre", "Colombia", "Elías", "Garzón", "Gigante", "Guadalupe", "Hobo", "Íquira", "Isnos", "La Argentina", "La Plata", "Nátaga", "Oporapa", "Paicol", "Palermo", "Palestina", "Pital", "Pitalito", "Rivera", "Saladoblanco", "San Agustín", "Santa María", "Suaza", "Tarqui", "Tello", "Teruel", "Tesalia", "Timaná", "Villavieja", "Yaguará"],
  "Bogotá D.C.": ["Bogotá"],
  "Antioquia": ["Todos los municipios de Antioquia", "Medellín", "Abejorral", "Amagá", "Andes", "Apartadó", "Bello", "Caldas", "Caucasia", "Chigorodó", "Copacabana", "Envigado", "Girardota", "Itagüí", "La Ceja", "La Estrella", "Marinilla", "Rionegro", "Sabaneta", "Santa Fe de Antioquia", "Turbo", "Yarumal"],
  "Cundinamarca": ["Todos los municipios de Cundinamarca", "Agua de Dios", "Anapoima", "Arbeláez", "Cajicá", "Chía", "Chocontá", "Cota", "Facatativá", "Funza", "Fusagasugá", "Gachancipá", "Girardot", "Guaduas", "La Calera", "La Mesa", "Madrid", "Mosquera", "Pacho", "Ricaurte", "Sibaté", "Silvania", "Soacha", "Sopó", "Subachoque", "Tabio", "Tenjo", "Tocancipá", "Ubaté", "Villeta", "Zipaquirá"],
  "Valle del Cauca": ["Todos los municipios de Valle del Cauca", "Cali", "Buenaventura", "Buga", "Caicedonia", "Candelaria", "Cartago", "Dagua", "El Cerrito", "Florida", "Ginebra", "Guacarí", "Jamundí", "La Unión", "Palmira", "Pradera", "Roldanillo", "Sevilla", "Tuluá", "Yumbo", "Zarzal"],
  "Santander": ["Todos los municipios de Santander", "Bucaramanga", "Barbosa", "Barrancabermeja", "Charalá", "Cimitarra", "Floridablanca", "Girón", "Lebrija", "Málaga", "Piedecuesta", "Puente Nacional", "Rionegro", "Sabana de Torres", "San Gil", "San Vicente de Chucurí", "Socorro", "Vélez"],
  "Tolima": ["Todos los municipios de Tolima", "Ibagué", "Alpujarra", "Armero Guayabal", "Cajamarca", "Chaparral", "Espinal", "Flandes", "Fresno", "Guamo", "Honda", "Lérida", "Líbano", "Mariquita", "Melgar", "Natagaima", "Purificación", "Saldaña"],
  "Boyacá": ["Todos los municipios de Boyacá", "Tunja", "Chiquinquirá", "Duitama", "Moniquirá", "Nobsa", "Paipa", "Puerto Boyacá", "Samacá", "Sogamoso", "Tibasosa", "Villa de Leyva"],
  "Atlántico": ["Todos los municipios de Atlántico", "Barranquilla", "Baranoa", "Galapa", "Malambo", "Palmar de Varela", "Puerto Colombia", "Sabanalarga", "Sabanagrande", "Soledad"],
  "Bolívar": ["Todos los municipios de Bolívar", "Cartagena", "Arjona", "Carmen de Bolívar", "Magangué", "Mompós", "San Juan Nepomuceno", "Turbaco", "Turbaná"],
  "Caldas": ["Todos los municipios de Caldas", "Manizales", "Anserma", "Chinchiná", "La Dorada", "Riosucio", "Salamina", "Villamaría"],
  "Risaralda": ["Todos los municipios de Risaralda", "Pereira", "Dosquebradas", "La Virginia", "Santa Rosa de Cabal"],
  "Quindío": ["Todos los municipios de Quindío", "Armenia", "Calarcá", "Circasia", "La Tebaida", "Montenegro", "Quimbaya", "Salento"],
  "Cauca": ["Todos los municipios de Cauca", "Popayán", "El Tambo", "Patía", "Piendamó", "Puerto Tejada", "Santander de Quilichao", "Silvia"],
  "Nariño": ["Todos los municipios de Nariño", "Pasto", "Ipiales", "La Unión", "Samaniego", "Tumaco", "Túquerres"],
  "Cesar": ["Todos los municipios de Cesar", "Valledupar", "Aguachica", "Agustín Codazzi", "Bosconia", "Curumaní", "La Jagua de Ibirico"],
  "Córdoba": ["Todos los municipios de Córdoba", "Montería", "Cereté", "Lorica", "Montelíbano", "Planeta Rica", "Sahagún", "Tierralta"],
  "Meta": ["Todos los municipios de Meta", "Villavicencio", "Acacías", "Granada", "Guamal", "Puerto Gaitán", "Puerto López", "Restrepo", "San Martín"],
  "Magdalena": ["Todos los municipios de Magdalena", "Santa Marta", "Aracataca", "Ciénaga", "El Banco", "Fundación", "Plato"],
  "Norte de Santander": ["Todos los municipios de Norte de Santander", "Cúcuta", "Los Patios", "Ocaña", "Pamplona", "Tibú", "Villa del Rosario"],
  "La Guajira": ["Todos los municipios de La Guajira", "Riohacha", "Fonseca", "Maicao", "Manaure", "San Juan del Cesar", "Uribia"],
  "Casanare": ["Todos los municipios de Casanare", "Yopal", "Aguazul", "Maní", "Monterrey", "Paz de Ariporo", "Tauramena", "Villanueva"],
  "Caquetá": ["Todos los municipios de Caquetá", "Florencia", "Belén de los Andaquíes", "Cartagena del Chairá", "Curillo", "El Doncello", "Puerto Rico", "San Vicente del Caguán"],
  "Putumayo": ["Todos los municipios de Putumayo", "Mocoa", "Orito", "Puerto Asís", "Puerto Leguízamo", "Sibundoy", "Valle del Guamuez"],
  "Chocó": ["Todos los municipios de Chocó", "Quibdó", "Bahía Solano", "Condoto", "Istmina", "Nuquí", "Tadó"],
  "Arauca": ["Todos los municipios de Arauca", "Arauca", "Arauquita", "Saravena", "Tame"],
  "Sucre": ["Todos los municipios de Sucre", "Sincelejo", "Corozal", "San Marcos", "San Onofre", "Tolú", "Sampués"],
  "Amazonas": ["Leticia", "Puerto Nariño"],
  "Guainía": ["Inírida"],
  "Guaviare": ["San José del Guaviare", "Calamar", "El Retorno"],
  "Vaupés": ["Mitú"],
  "Vichada": ["Puerto Carreño", "Cumaribo", "La Primavera", "Santa Rosalía"],
  "San Andrés y Providencia": ["San Andrés", "Providencia"]
};

const DEFAULT_PRESETS = [
  { id: 'p1', nombre: 'Huila: Ingeniería y Consultoría', descripcion: 'Procesos ofertables de ingeniería en Huila (SECOP I y II)', depto: 'Huila', ciudad: '', query: '', unspsc: '8110', modalidad: 'SOLO_OFERTABLES', tipo: '', minPrice: '', maxPrice: '', fecha: '30', portals: ['S2', 'S1'], fija: false },
  { id: 'p2', nombre: 'Huila: Ambiental e Hídrico', descripcion: 'Gestión ambiental, protección y recursos hídricos', depto: 'Huila', ciudad: '', query: '', unspsc: '7710, 7711, 7017', modalidad: 'SOLO_OFERTABLES', tipo: '', minPrice: '', maxPrice: '', fecha: '30', portals: ['S2', 'S1'], fija: false },
  { id: 'p3', nombre: 'Huila: Obras Civiles', descripcion: 'Contratos de obra pública en Huila', depto: 'Huila', ciudad: '', query: '', unspsc: '', modalidad: 'SOLO_OFERTABLES', tipo: 'Obra', minPrice: '', maxPrice: '', fecha: '30', portals: ['S2', 'S1'], fija: false },
  { id: 'p4', nombre: 'Huila: Mínima Cuantía', descripcion: 'Oportunidades ágiles de mínima cuantía', depto: 'Huila', ciudad: '', query: '', unspsc: '', modalidad: 'Mínima cuantía', tipo: '', minPrice: '', maxPrice: '', fecha: '30', portals: ['S2', 'S1'], fija: false }
];

/* ==========================================================================
   ESTADO GLOBAL (Privado por usuario autenticado vía Firebase + Firestore)
   ========================================================================== */
let ultimosDatos = [];
let guardadosMap = {};
let starredMap   = {};
let trashMap     = {};
let presetsList  = DEFAULT_PRESETS.map(p => ({ ...p }));
let carpetasList = [];
let authState    = { uid: null, displayName: '' };
let firebaseSubscribed = false;
let appliedPinnedAfterLogin = false;

let vistaActual = 'todos';
let paginaActual = 0;
let perfilActivoId = null;
let itemPendienteCarpeta = null;
let bulkCarpetaMode = false;
let selectedKeys = new Set();
let sortState = { field: 'fecha_de_publicacion_del', dir: 'desc' };
let ultimaSyncInfo = { s2Date: null, s1Date: null, s2Count: 0, s1Count: 0, errors: [] };

/* Estado del Wizard de 5 pasos */
let wizardStep = 1;
let editingPresetId = null;
let wizardSelectedUnspsc = new Set();

/* ==========================================================================
   AUTENTICACIÓN SOLO GOOGLE Y SINCRONIZACIÓN PRIVADA EN FIRESTORE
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

  window.FirebaseBridge.subscribeAuth({
    onSignedIn({ uid, displayName }) {
      authState = { uid, displayName };
      appliedPinnedAfterLogin = false;
      aplicarDatosUsuarioUI();
      showToast(`Hola, ${displayName}`);
    },
    onSignedOut() {
      authState = { uid: null, displayName: '' };
      guardadosMap = {};
      starredMap = {};
      trashMap = {};
      carpetasList = [];
      presetsList = DEFAULT_PRESETS.map(p => ({ ...p }));
      perfilActivoId = null;
      const lblActive = document.getElementById('lblActiveProfile');
      if (lblActive) lblActive.textContent = 'Todos los contratos';
      aplicarDatosUsuarioUI();
      refrescarTodasLasVistas();
    },
    onTracked(map) {
      guardadosMap = map || {};
      refrescarTodasLasVistas();
    },
    onProfiles(list) {
      presetsList = (Array.isArray(list) && list.length > 0)
        ? list
        : DEFAULT_PRESETS.map(p => ({ ...p }));
      renderizarBarraPresets();
      renderizarPerfiles();
      renderizarFlyouts();
      if (!appliedPinnedAfterLogin) {
        appliedPinnedAfterLogin = true;
        const pinned = presetsList.find(p => p.fija);
        if (pinned && vistaActual === 'todos') {
          aplicarPresetPorId(pinned.id);
        }
      }
    },
    onTrash(map) {
      trashMap = map || {};
      actualizarContadores();
      if (vistaActual === 'todos') renderizarVistaPrincipal();
      if (vistaActual === 'papelera') renderPapelera();
    },
    onMeta({ folders, starredKeys }) {
      carpetasList = Array.isArray(folders) ? folders : [];
      starredMap = {};
      (Array.isArray(starredKeys) ? starredKeys : []).forEach(k => { starredMap[k] = true; });
      renderizarCarpetas();
      actualizarSelectorFiltroCarpetas();
      renderizarFlyouts();
      if (vistaActual === 'todos') renderizarVistaPrincipal();
    }
  });
}

function refrescarTodasLasVistas() {
  actualizarContadores();
  renderizarBarraPresets();
  renderizarPerfiles();
  renderizarCarpetas();
  actualizarSelectorFiltroCarpetas();
  renderizarFlyouts();
  if (vistaActual === 'todos') renderizarVistaPrincipal();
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
  } catch (_) {
    showToast('Error al cerrar sesión.', 'error');
  }
}

function onCuentaTopbarClick() {
  if (authState.uid) {
    switchView('ajustes');
  } else {
    iniciarSesionGoogle();
  }
}

async function ensureSignedIn() {
  if (authState.uid) return authState.uid;
  showToast('Ingresa con tu cuenta de Google para guardar tus datos privados.');
  const uid = await iniciarSesionGoogle();
  if (uid) {
    authState.uid = uid;
    return uid;
  }
  return null;
}

/* ==========================================================================
   INICIALIZACIÓN Y FALLBACKS MODERN WEB GUIDANCE
   ========================================================================== */
window.addEventListener('firebase-bridge-ready', conectarFirebaseBridge);

window.addEventListener('DOMContentLoaded', () => {
  initDialogClosedByFallback();
  aplicarDatosUsuarioUI();
  construirActividadesWizard();
  actualizarContadores();
  renderizarBarraPresets();
  renderizarPerfiles();
  renderizarCarpetas();
  renderizarFlyouts();
  syncPortalFilterLabel();
  conectarFirebaseBridge();
  ejecutarConsulta();
});

/* Fallback para <dialog closedby="any"> en Safari según Modern Web Guidance */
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

function showToast(msg, type = 'ok') {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'warn' ? 'warn' : type === 'error' ? 'error' : ''}`;
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    el.style.transition = 'opacity 0.2s, transform 0.2s';
    setTimeout(() => el.remove(), 220);
  }, 3400);
}

/* ==========================================================================
   NAVEGACIÓN Y FLYOUTS (>>)
   ========================================================================== */
function switchView(vista) {
  closeFlyouts();
  vistaActual = vista;
  document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.side-item').forEach(b => b.classList.remove('active'));

  const sec = document.getElementById('view-' + vista);
  const nav = document.getElementById('nav-' + vista);
  if (sec) sec.classList.add('active');
  if (nav) nav.classList.add('active');

  if (vista === 'todos') {
    renderizarVistaPrincipal();
  } else if (vista === 'seguimientos') {
    actualizarSelectorFiltroCarpetas();
    renderSeguimientos();
  } else if (vista === 'carpetas') {
    renderizarCarpetas();
  } else if (vista === 'perfiles') {
    renderizarPerfiles();
  } else if (vista === 'papelera') {
    renderPapelera();
  } else if (vista === 'ajustes') {
    cargarAjustesEnFormulario();
  }
}

function toggleFlyout(tipo) {
  const id = tipo === 'perfiles' ? 'flyoutPerfiles' : 'flyoutCarpetas';
  const target = document.getElementById(id);
  const wasOpen = target.classList.contains('open');
  closeFlyouts();
  if (!wasOpen) {
    renderizarFlyouts();
    target.classList.add('open');
  }
}

function closeFlyouts() {
  document.querySelectorAll('.flyout-drawer.open').forEach(d => d.classList.remove('open'));
}

function renderizarFlyouts() {
  const pBody = document.getElementById('flyoutPerfilesBody');
  if (pBody) {
    if (presetsList.length === 0) {
      pBody.innerHTML = `<p style="padding:12px; color:var(--text-muted); font-size:0.83rem;">Aún no tienes perfiles creados.</p>`;
    } else {
      pBody.innerHTML = presetsList.map(p => `
        <button type="button" class="flyout-item ${perfilActivoId === p.id ? 'active' : ''}" onclick="aplicarPresetPorId('${escapeAttr(p.id)}'); closeFlyouts();">
          <div>
            <div class="flyout-item-title">${p.fija ? '📌 ' : ''}${escapeHtml(p.nombre)}</div>
            <div class="flyout-item-sub">${escapeHtml(p.depto || 'Colombia')} · ${escapeHtml((p.portals || ['S2','S1']).join(' + '))}</div>
          </div>
          <span style="color:var(--brand-accent); font-weight:700;">›</span>
        </button>
      `).join('');
    }
  }

  const cBody = document.getElementById('flyoutCarpetasBody');
  if (cBody) {
    const guardados = Object.values(guardadosMap);
    if (carpetasList.length === 0) {
      cBody.innerHTML = `<p style="padding:12px; color:var(--text-muted); font-size:0.83rem;">Sin carpetas todavía.</p>`;
    } else {
      cBody.innerHTML = carpetasList.map(c => {
        const cnt = guardados.filter(g => g._carpeta === c).length;
        return `
          <button type="button" class="flyout-item" onclick="abrirCarpetaEnSeguimientos('${encodeURIComponent(c)}'); closeFlyouts();">
            <div>
              <div class="flyout-item-title">📁 ${escapeHtml(c)}</div>
              <div class="flyout-item-sub">${cnt} proceso(s)</div>
            </div>
            <span style="color:var(--brand-accent); font-weight:700;">›</span>
          </button>
        `;
      }).join('');
    }
  }
}

function toggleApiDrawer() {
  const drawer = document.getElementById('apiDrawer');
  const btn = document.getElementById('btnToggleDrawer');
  const isOpen = drawer.classList.toggle('open');
  if (btn) btn.setAttribute('aria-expanded', String(isOpen));
}

/* ==========================================================================
   UTILIDADES DE FORMATO Y FECHAS (ESTILO LICITACIONES.INFO)
   ========================================================================== */
const MESES_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function escapeHtml(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/`/g, '&#96;');
}

function formatearFechaLicitaciones(iso) {
  if (!iso) return 'N/D';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(iso).slice(0, 10);
  const mes = MESES_ES[parseInt(m[2], 10) - 1] || m[2];
  return `${m[3]} / ${mes} / ${m[1]}`;
}

function formatearFechaHora(iso) {
  if (!iso) return 'No definida';
  const base = formatearFechaLicitaciones(iso);
  const t = String(iso).match(/T(\d{2}:\d{2})/);
  return t && t[1] !== '00:00' ? `${base} ${t[1]}` : base;
}

function formatearDinero(valor) {
  const n = parseFloat(valor);
  if (isNaN(n) || n <= 0) return '$ 0';
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n);
}

function formatearDineroCompacto(valor) {
  const n = parseFloat(valor);
  if (isNaN(n) || n <= 0) return '$ 0';
  return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

function calcularEtiquetaFrescura(fechaISO) {
  if (!fechaISO) return '';
  const pub = new Date(String(fechaISO).slice(0, 10) + 'T00:00:00');
  if (isNaN(pub)) return '';
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const diffDias = Math.round((hoy - pub) / 86400000);
  if (diffDias <= 0) return 'Hoy';
  if (diffDias === 1) return 'Ayer';
  if (diffDias <= 3) return `Hace ${diffDias}d`;
  return '';
}

function calcularDiasHastaCierre(cierreISO) {
  if (!cierreISO) return null;
  const cierre = new Date(cierreISO);
  if (isNaN(cierre)) return null;
  const ahora = new Date();
  return Math.ceil((cierre - ahora) / 86400000);
}

function clasificarEstado(item) {
  const txt = ((item.fase || '') + ' ' + (item.estado_de_apertura_del_proceso || '')).toLowerCase();
  if (txt.includes('adjudic') || txt.includes('celebrado') || txt.includes('terminado') || txt.includes('liquidado') || txt.includes('desierto') || txt.includes('cancelad') || txt.includes('cerrad')) {
    return { cls: 'closed', icon: '●', label: item.fase || item.estado_de_apertura_del_proceso || 'Cerrado' };
  }
  if (txt.includes('evaluaci') || txt.includes('observaci') || txt.includes('selecci') || txt.includes('manifestaci')) {
    return { cls: 'eval', icon: '◐', label: item.fase || 'En evaluación' };
  }
  if (txt.includes('convoca') || txt.includes('oferta') || txt.includes('abierto') || txt.includes('borrador') || txt.includes('publicad')) {
    return { cls: 'open', icon: '◉', label: item.fase || item.estado_de_apertura_del_proceso || 'Convocatoria' };
  }
  return { cls: 'closed', icon: '○', label: item.fase || item.estado_de_apertura_del_proceso || 'En curso' };
}

function obtenerClaveUnica(item) {
  const portal = item._portal || 'S2';
  const base = item.id_del_proceso || item.referencia_del_proceso || item.nombre_del_procedimiento || 'sin-id';
  return portal === 'S1' ? `S1::${base}` : base;
}

function extraerEnlace(item) {
  if (item.url_oficial) return item.url_oficial;
  if (item.urlproceso && item.urlproceso.url) return item.urlproceso.url;
  if (item._portal === 'S1') {
    const c = item.numero_de_constancia || item.id_del_proceso || '';
    return c
      ? `https://www.contratos.gov.co/consultas/detalleProceso.do?numConstancia=${encodeURIComponent(c)}`
      : 'https://www.contratos.gov.co/consultas/inicioConsulta.do';
  }
  if (item.id_del_proceso) {
    return `https://community.secop.gov.co/Public/Tendering/OpportunityDetail/Index?noticeUID=${encodeURIComponent(item.id_del_proceso)}&isFromPublicArea=True&isModal=False`;
  }
  if (item.referencia_del_proceso) {
    return `https://community.secop.gov.co/Public/Tendering/ContractNoticeManagement/Index?ProcessCode=${encodeURIComponent(item.referencia_del_proceso)}`;
  }
  return 'https://community.secop.gov.co/Public/Tendering/ContractNoticeManagement/Index';
}

/* ==========================================================================
   NORMALIZACIÓN DE DATOS SECOP II (p6dx-8zbt) Y SECOP I (f789-7hwg)
   ========================================================================== */
function normalizarSecopII(r) {
  const prov = r.nombre_del_proveedor && r.nombre_del_proveedor !== 'No Definido' ? r.nombre_del_proveedor : '';
  const dur = r.duracion && r.duracion !== '0' ? `${r.duracion} ${r.unidad_de_duracion || ''}`.trim() : 'No especificada';
  const manif = parseInt(r.proveedores_que_manifestaron || '0', 10) || 0;
  const resp  = parseInt(r.respuestas_al_procedimiento || '0', 10) || 0;
  return {
    _portal: 'S2',
    id_del_proceso: r.id_del_proceso || '',
    referencia_del_proceso: r.referencia_del_proceso || r.id_del_proceso || '',
    entidad: r.entidad || 'Entidad no informada',
    nit_entidad: r.nit_entidad || '',
    departamento_entidad: r.departamento_entidad || 'Colombia',
    ciudad_entidad: r.ciudad_entidad || '',
    nombre_del_procedimiento: r.nombre_del_procedimiento || r.descripci_n_del_procedimiento || 'Sin objeto registrado',
    descripci_n_del_procedimiento: r.descripci_n_del_procedimiento || r.nombre_del_procedimiento || '',
    fase: r.estado_resumen || r.fase || r.estado_del_procedimiento || 'En curso',
    estado_de_apertura_del_proceso: r.estado_de_apertura_del_proceso || '',
    modalidad_de_contratacion: r.modalidad_de_contratacion || 'Sin modalidad',
    tipo_de_contrato: r.tipo_de_contrato || '',
    codigo_principal_de_categoria: (r.codigo_principal_de_categoria || '').replace(/^V1\./i, ''),
    precio_base: parseFloat(r.precio_base) || 0,
    duracion_texto: dur,
    fecha_de_publicacion_del: r.fecha_de_publicacion_del || '',
    fecha_de_ultima_publicaci: r.fecha_de_ultima_publicaci || '',
    fecha_de_recepcion_de: r.fecha_de_recepcion_de || '',
    adjudicado: r.adjudicado || 'No',
    contratista: prov,
    valor_adjudicado: parseFloat(r.valor_total_adjudicacion) || 0,
    participantes_info: (manif || resp) ? `${manif} int. · ${resp} of.` : '',
    urlproceso: r.urlproceso || null,
    url_oficial: (r.urlproceso && r.urlproceso.url) ? r.urlproceso.url : (r.id_del_proceso ? `https://community.secop.gov.co/Public/Tendering/OpportunityDetail/Index?noticeUID=${encodeURIComponent(r.id_del_proceso)}&isFromPublicArea=True&isModal=False` : '')
  };
}

function normalizarSecopI(r) {
  const prov = r.nom_razon_social_contratista && r.nom_razon_social_contratista !== 'No Definido' ? r.nom_razon_social_contratista : '';
  const rangoMap = { D: 'día(s)', M: 'mes(es)', A: 'año(s)' };
  const dur = r.plazo_de_ejec_del_contrato && r.plazo_de_ejec_del_contrato !== '0'
    ? `${r.plazo_de_ejec_del_contrato} ${rangoMap[r.rango_de_ejec_del_contrato] || ''}`.trim()
    : 'No especificada';
  const unspsc = r.id_clase || r.id_familia || (r.id_objeto_a_contratar ? String(r.id_objeto_a_contratar) : '');
  const url = (r.ruta_proceso_en_secop_i && r.ruta_proceso_en_secop_i.url)
    ? r.ruta_proceso_en_secop_i.url
    : (r.numero_de_constancia ? `https://www.contratos.gov.co/consultas/detalleProceso.do?numConstancia=${encodeURIComponent(r.numero_de_constancia)}` : '');
  return {
    _portal: 'S1',
    id_del_proceso: r.uid || r.numero_de_constancia || '',
    numero_de_constancia: r.numero_de_constancia || '',
    referencia_del_proceso: r.numero_de_proceso || r.numero_de_constancia || '',
    entidad: r.nombre_entidad || 'Entidad no informada',
    nit_entidad: r.nit_de_la_entidad || '',
    departamento_entidad: r.departamento_entidad || 'Colombia',
    ciudad_entidad: r.municipio_entidad || '',
    nombre_del_procedimiento: r.detalle_del_objeto_a_contratar || r.objeto_a_contratar || 'Sin objeto registrado',
    descripci_n_del_procedimiento: r.detalle_del_objeto_a_contratar || r.objeto_a_contratar || '',
    fase: r.estado_del_proceso || 'Convocado',
    estado_de_apertura_del_proceso: r.estado_del_proceso || '',
    modalidad_de_contratacion: r.modalidad_de_contratacion || 'Sin modalidad',
    tipo_de_contrato: r.tipo_de_contrato || '',
    codigo_principal_de_categoria: unspsc,
    precio_base: parseFloat(r.cuantia_proceso) || parseFloat(r.cuantia_contrato) || 0,
    duracion_texto: dur,
    fecha_de_publicacion_del: r.fecha_de_cargue_en_el_secop || '',
    fecha_de_ultima_publicaci: r.ultima_actualizacion || '',
    fecha_de_recepcion_de: '',
    adjudicado: prov ? 'Si' : 'No',
    contratista: prov,
    valor_adjudicado: parseFloat(r.cuantia_contrato) || 0,
    participantes_info: '',
    url_oficial: url
  };
}

/* ==========================================================================
   CONSULTA DUAL GRATUITA: SECOP II + SECOP I (DATOS ABIERTOS)
   ========================================================================== */
function getPortalesActivos() {
  const s2 = document.getElementById('chkPortalS2').checked;
  const s1 = document.getElementById('chkPortalS1').checked;
  return { s2, s1 };
}

function syncPortalFilterLabel() {
  const { s2, s1 } = getPortalesActivos();
  const btn = document.getElementById('btnColPortal');
  if (!btn) return;
  if (s2 && s1) btn.textContent = 'Todos (S1+S2)';
  else if (s2) btn.textContent = 'Solo S2';
  else if (s1) btn.textContent = 'Solo S1';
  else btn.textContent = 'Ninguno';
}

function abrirModalPortales() {
  const { s2, s1 } = getPortalesActivos();
  document.getElementById('modalPortalS2').checked = s2;
  document.getElementById('modalPortalS1').checked = s1;
  document.getElementById('modalPortalAll').checked = s2 && s1;
  document.getElementById('portalModal').showModal();
}

function toggleTodosPortalesModal(checked) {
  document.getElementById('modalPortalS2').checked = checked;
  document.getElementById('modalPortalS1').checked = checked;
}

function aplicarPortalesDesdeModal() {
  const s2 = document.getElementById('modalPortalS2').checked;
  const s1 = document.getElementById('modalPortalS1').checked;
  if (!s2 && !s1) {
    showToast('Selecciona al menos un portal (SECOP I o SECOP II).', 'warn');
    return;
  }
  document.getElementById('chkPortalS2').checked = s2;
  document.getElementById('chkPortalS1').checked = s1;
  syncPortalFilterLabel();
  document.getElementById('portalModal').close();
  nuevaConsulta();
}

function buildSecopIIUrl(filtros, limit, offset) {
  const cols = [
    'id_del_proceso', 'referencia_del_proceso', 'entidad', 'nit_entidad',
    'departamento_entidad', 'ciudad_entidad', 'nombre_del_procedimiento',
    'descripci_n_del_procedimiento', 'fase', 'estado_resumen',
    'estado_de_apertura_del_proceso', 'estado_del_procedimiento',
    'modalidad_de_contratacion', 'tipo_de_contrato',
    'codigo_principal_de_categoria', 'precio_base', 'duracion',
    'unidad_de_duracion', 'fecha_de_publicacion_del',
    'fecha_de_ultima_publicaci', 'fecha_de_recepcion_de',
    'adjudicado', 'nombre_del_proveedor', 'valor_total_adjudicacion',
    'proveedores_que_manifestaron', 'respuestas_al_procedimiento', 'urlproceso'
  ].join(',');

  const params = new URLSearchParams();
  params.append('$select', cols);
  params.append('$order', 'fecha_de_publicacion_del DESC');
  params.append('$limit', String(limit));
  params.append('$offset', String(offset));
  if (filtros.q) params.append('$q', filtros.q);

  const cond = [`fecha_de_publicacion_del >= '${filtros.fechaCorteISO}'`];
  const esc = s => s.replace(/'/g, "''");

  if (filtros.modalidad === 'SOLO_OFERTABLES') {
    cond.push(`modalidad_de_contratacion is not null`);
    cond.push(`upper(modalidad_de_contratacion) not like '%DIRECTA%'`);
    cond.push(`upper(modalidad_de_contratacion) not like '%ESPECIAL%'`);
  } else if (filtros.modalidad === 'Regimen Especial') {
    cond.push(`upper(modalidad_de_contratacion) like '%ESPECIAL%'`);
  } else if (filtros.modalidad === 'Contratacion Directa') {
    cond.push(`upper(modalidad_de_contratacion) like '%DIRECTA%'`);
  } else if (filtros.modalidad !== 'TODAS') {
    cond.push(`upper(modalidad_de_contratacion) like upper('%${esc(filtros.modalidad)}%')`);
  }

  if (filtros.depto) {
    if (filtros.depto === 'Bogotá D.C.') {
      cond.push(`(upper(departamento_entidad) like '%BOGOT%' or upper(ciudad_entidad) like '%BOGOT%')`);
    } else {
      cond.push(`upper(departamento_entidad) like upper('%${esc(filtros.depto)}%')`);
    }
  }
  if (filtros.ciudad) cond.push(`upper(ciudad_entidad) like upper('%${esc(filtros.ciudad)}%')`);
  if (filtros.entidad) cond.push(`upper(entidad) like upper('%${esc(filtros.entidad)}%')`);
  if (filtros.tipoContrato) cond.push(`upper(tipo_de_contrato) like upper('%${esc(filtros.tipoContrato)}%')`);

  if (filtros.unspscCodes.length === 1) {
    cond.push(`upper(codigo_principal_de_categoria) like upper('%${esc(filtros.unspscCodes[0])}%')`);
  } else if (filtros.unspscCodes.length > 1) {
    cond.push(`(${filtros.unspscCodes.map(c => `upper(codigo_principal_de_categoria) like upper('%${esc(c)}%')`).join(' OR ')})`);
  }

  if (filtros.minPrice) cond.push(`precio_base >= ${Number(filtros.minPrice)}`);
  if (filtros.maxPrice) cond.push(`precio_base <= ${Number(filtros.maxPrice)}`);

  params.append('$where', cond.join(' AND '));
  return `${API_SECOP_II}?${params.toString()}`;
}

function buildSecopIUrl(filtros, limit, offset) {
  const cols = [
    'uid', 'numero_de_constancia', 'numero_de_proceso', 'nombre_entidad',
    'nit_de_la_entidad', 'departamento_entidad', 'municipio_entidad',
    'objeto_a_contratar', 'detalle_del_objeto_a_contratar',
    'estado_del_proceso', 'modalidad_de_contratacion', 'tipo_de_contrato',
    'id_clase', 'id_familia', 'id_objeto_a_contratar',
    'cuantia_proceso', 'cuantia_contrato', 'plazo_de_ejec_del_contrato',
    'rango_de_ejec_del_contrato', 'fecha_de_cargue_en_el_secop',
    'ultima_actualizacion', 'nom_razon_social_contratista', 'ruta_proceso_en_secop_i'
  ].join(',');

  const params = new URLSearchParams();
  params.append('$select', cols);
  params.append('$order', 'fecha_de_cargue_en_el_secop DESC');
  params.append('$limit', String(limit));
  params.append('$offset', String(offset));
  if (filtros.q) params.append('$q', filtros.q);

  const cond = [`fecha_de_cargue_en_el_secop >= '${filtros.fechaCorteISO}'`];
  const esc = s => s.replace(/'/g, "''");

  if (filtros.modalidad === 'SOLO_OFERTABLES') {
    cond.push(`modalidad_de_contratacion is not null`);
    cond.push(`upper(modalidad_de_contratacion) not like '%DIRECTA%'`);
    cond.push(`upper(modalidad_de_contratacion) not like '%ESPECIAL%'`);
  } else if (filtros.modalidad === 'Regimen Especial') {
    cond.push(`upper(modalidad_de_contratacion) like '%ESPECIAL%'`);
  } else if (filtros.modalidad === 'Contratacion Directa') {
    cond.push(`upper(modalidad_de_contratacion) like '%DIRECTA%'`);
  } else if (filtros.modalidad !== 'TODAS') {
    // Ajuste de nombres comunes entre SECOP II y SECOP I
    const modS1 = filtros.modalidad === 'Mínima cuantía' ? 'MÍNIMA CUANTÍA' : filtros.modalidad;
    cond.push(`upper(modalidad_de_contratacion) like upper('%${esc(modS1)}%')`);
  }

  if (filtros.depto) {
    if (filtros.depto === 'Bogotá D.C.') {
      cond.push(`(upper(departamento_entidad) like '%BOGOT%' or upper(municipio_entidad) like '%BOGOT%')`);
    } else {
      cond.push(`upper(departamento_entidad) like upper('%${esc(filtros.depto)}%')`);
    }
  }
  if (filtros.ciudad) cond.push(`upper(municipio_entidad) like upper('%${esc(filtros.ciudad)}%')`);
  if (filtros.entidad) cond.push(`upper(nombre_entidad) like upper('%${esc(filtros.entidad)}%')`);
  if (filtros.tipoContrato) cond.push(`upper(tipo_de_contrato) like upper('%${esc(filtros.tipoContrato)}%')`);

  if (filtros.unspscCodes.length > 0) {
    const clauses = filtros.unspscCodes.map(c => {
      const clean = esc(c.replace(/\D/g, ''));
      if (!clean) return null;
      return `(id_familia like '${clean.slice(0, 4)}%' OR id_clase like '${clean}%')`;
    }).filter(Boolean);
    if (clauses.length === 1) cond.push(clauses[0]);
    else if (clauses.length > 1) cond.push(`(${clauses.join(' OR ')})`);
  }

  if (filtros.minPrice) cond.push(`cuantia_proceso >= ${Number(filtros.minPrice)}`);
  if (filtros.maxPrice) cond.push(`cuantia_proceso <= ${Number(filtros.maxPrice)}`);

  params.append('$where', cond.join(' AND '));
  return `${API_SECOP_I}?${params.toString()}`;
}

async function fetchJsonConTimeout(url, timeoutMs = 11000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { headers: { 'Accept': 'application/json' }, signal: controller.signal });
    clearTimeout(id);
    if (!resp.ok) {
      const txt = await resp.text();
      throw new Error(`HTTP ${resp.status}: ${txt.slice(0, 140)}`);
    }
    return await resp.json();
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
}

async function ejecutarConsulta() {
  const btn = document.getElementById('btnBuscar');
  const btnText = document.getElementById('btnText');
  const tbody = document.getElementById('tableBody');

  const { s2, s1 } = getPortalesActivos();
  if (!s2 && !s1) {
    showToast('Activa al menos SECOP I o SECOP II para consultar.', 'warn');
    return;
  }

  btn.disabled = true;
  btnText.innerHTML = '<span class="loader"></span>';
  const loadingHtml = `
    <tr>
      <td colspan="12" style="padding:32px; text-align:center; color:var(--sage-800); background:var(--brand-tint);">
        <span class="loader dark" style="vertical-align:middle; margin-right:8px;"></span>
        <strong>Cargando procesos...</strong>
      </td>
    </tr>
  `;
  tbody.innerHTML = loadingHtml;
  const cardsCont = document.getElementById('cardsContainer');
  if (cardsCont && cardsCont.style.display !== 'none') {
    cardsCont.innerHTML = `<div class="empty-state"><span class="loader dark"></span><p>Cargando procesos...</p></div>`;
  }

  const diasVentana = parseInt(document.getElementById('filtroFecha').value, 10) || 30;
  const fechaCorte = new Date();
  fechaCorte.setDate(fechaCorte.getDate() - diasVentana);
  const fechaCorteISO = fechaCorte.toISOString().split('T')[0] + 'T00:00:00.000';

  const unspscRaw = document.getElementById('filtroUnspsc').value.trim();
  const filtros = {
    q: document.getElementById('filtroUniversal').value.trim(),
    depto: document.getElementById('selDepto').value.trim(),
    ciudad: obtenerMunicipioSeleccionado(),
    entidad: document.getElementById('filtroEntidad').value.trim(),
    modalidad: document.getElementById('filtroModalidad').value,
    tipoContrato: document.getElementById('filtroTipo').value,
    unspscCodes: unspscRaw ? unspscRaw.split(',').map(c => c.trim()).filter(Boolean) : [],
    minPrice: document.getElementById('filtroMinPrice').value.trim(),
    maxPrice: document.getElementById('filtroMaxPrice').value.trim(),
    fechaCorteISO
  };

  const totalLimit = parseInt(document.getElementById('filtroLimite').value, 10) || 25;
  const perPortalLimit = (s2 && s1) ? Math.ceil(totalLimit * 0.7) : totalLimit;
  const offset = paginaActual * (s2 && s1 ? Math.floor(totalLimit / 2) : totalLimit);

  const tasks = [];
  if (s2) {
    tasks.push(
      fetchJsonConTimeout(buildSecopIIUrl(filtros, perPortalLimit, offset))
        .then(rows => ({ portal: 'S2', rows: rows.map(normalizarSecopII) }))
    );
  }
  if (s1) {
    tasks.push(
      fetchJsonConTimeout(buildSecopIUrl(filtros, perPortalLimit, offset))
        .then(rows => ({ portal: 'S1', rows: rows.map(normalizarSecopI) }))
    );
  }

  try {
    const settled = await Promise.allSettled(tasks);
    let combined = [];
    let s2Count = 0;
    let s1Count = 0;
    let s2Date = null;
    let s1Date = null;
    const errors = [];

    settled.forEach(res => {
      if (res.status === 'fulfilled') {
        const { portal, rows } = res.value;
        combined = combined.concat(rows);
        if (portal === 'S2') {
          s2Count = rows.length;
          if (rows[0]) s2Date = rows[0].fecha_de_publicacion_del;
        } else {
          s1Count = rows.length;
          if (rows[0]) s1Date = rows[0].fecha_de_publicacion_del;
        }
      } else {
        errors.push(res.reason ? res.reason.message : 'Error de red');
      }
    });

    if (combined.length === 0 && errors.length > 0) {
      throw new Error(errors.join(' | '));
    }

    if (errors.length > 0) {
      showToast('Uno de los portales tardó en responder; mostrando resultados disponibles.', 'warn');
    }

    combined.sort((a, b) => (b.fecha_de_publicacion_del || '').localeCompare(a.fecha_de_publicacion_del || ''));
    ultimosDatos = combined;
    ultimaSyncInfo = { s2Date, s1Date, s2Count, s1Count, errors };

    const lblSync = document.getElementById('lblApiSync');
    const latest = [s2Date, s1Date].filter(Boolean).sort().pop();
    if (lblSync && latest) {
      lblSync.textContent = `· Corte ${formatearFechaLicitaciones(latest)}`;
    }

    selectedKeys.clear();
    actualizarBulkBar();
    actualizarPaginacion(combined.length, totalLimit);
    renderizarVistaPrincipal();
  } catch (err) {
    console.error(err);
    const esTimeout = err.name === 'AbortError' || String(err.message).includes('aborted');
    tbody.innerHTML = `
      <tr>
        <td colspan="12" style="padding:28px; text-align:center; color:var(--danger-ink); background:var(--danger-bg);">
          <strong>${esTimeout ? 'Tiempo de espera agotado:' : 'No se pudo completar la consulta:'}</strong>
          ${esTimeout
            ? 'Datos Abiertos tardó más de 11 segundos. Prueba reducir la ventana de fechas o seleccionar un departamento.'
            : escapeHtml(err.message)}
        </td>
      </tr>
    `;
  } finally {
    btn.disabled = false;
    btnText.textContent = 'Buscar';
  }
}

/* ==========================================================================
   FILTRADO LOCAL, ORDENAMIENTO Y RENDERIZADO DE TABLA / TARJETAS
   ========================================================================== */
function ordenarPor(campo) {
  if (sortState.field === campo) {
    sortState.dir = sortState.dir === 'desc' ? 'asc' : 'desc';
  } else {
    sortState.field = campo;
    sortState.dir = campo === 'precio_base' || campo === 'fecha_de_publicacion_del' ? 'desc' : 'asc';
  }
  document.querySelectorAll('.sort-indicator').forEach(el => { el.textContent = '↕'; });
  const ind = document.getElementById(`sort-${campo}`);
  if (ind) ind.textContent = sortState.dir === 'desc' ? '↓' : '↑';
  renderizarVistaPrincipal();
}

function obtenerDatosFiltradosPorColumna() {
  const viewMode     = document.getElementById('viewFilterMode').value;
  const cEntidad     = document.getElementById('colEntidad').value.toLowerCase();
  const cObjeto      = document.getElementById('colObjeto').value.toLowerCase();
  const cPresupuesto = document.getElementById('colPresupuesto').value.toLowerCase();
  const cModalidad   = document.getElementById('colModalidad').value.toLowerCase();
  const cCodigo      = document.getElementById('colCodigo').value.toLowerCase();
  const cEstado      = document.getElementById('colEstado').value.toLowerCase();
  const cFecha       = document.getElementById('colFecha').value.toLowerCase();
  const cUbicacion   = document.getElementById('colUbicacion').value.toLowerCase();
  const cContratista = document.getElementById('colContratista').value.toLowerCase();
  const cUnspsc      = document.getElementById('colUnspsc').value.toLowerCase();

  const lista = ultimosDatos.filter(item => {
    const clave = obtenerClaveUnica(item);
    if (trashMap[clave]) return false;

    const reg = guardadosMap[clave];
    const estaSeguido = Boolean(reg);
    const esFavorito  = Boolean(starredMap[clave]);

    if (viewMode === 'tracked' && !estaSeguido) return false;
    if (viewMode === 'starred' && !esFavorito) return false;
    if (viewMode === 'with_notes' && !(reg && reg._notaSeguimiento)) return false;
    if (viewMode === 'open' && clasificarEstado(item).cls !== 'open') return false;

    const entidad     = (item.entidad || '').toLowerCase();
    const objeto      = ((item.nombre_del_procedimiento || '') + ' ' + (item.descripci_n_del_procedimiento || '')).toLowerCase();
    const presupuesto = (formatearDinero(item.precio_base) + ' ' + String(item.precio_base || '')).toLowerCase();
    const modTipo     = ((item.modalidad_de_contratacion || '') + ' ' + (item.tipo_de_contrato || '')).toLowerCase();
    const codigo      = (item.referencia_del_proceso || item.id_del_proceso || '').toLowerCase();
    const estado      = ((item.fase || '') + ' ' + (item.estado_de_apertura_del_proceso || '')).toLowerCase();
    const fecha       = (formatearFechaLicitaciones(item.fecha_de_publicacion_del) + ' ' + (item.fecha_de_publicacion_del || '')).toLowerCase();
    const ubicacion   = ((item.departamento_entidad || '') + ' ' + (item.ciudad_entidad || '')).toLowerCase();
    const contratista = (item.contratista || 'sin adjudicar').toLowerCase();
    const unspsc      = (item.codigo_principal_de_categoria || '').toLowerCase();

    if (cEntidad && !entidad.includes(cEntidad)) return false;
    if (cObjeto && !objeto.includes(cObjeto)) return false;
    if (cPresupuesto && !presupuesto.includes(cPresupuesto)) return false;
    if (cModalidad && !modTipo.includes(cModalidad)) return false;
    if (cCodigo && !codigo.includes(cCodigo)) return false;
    if (cEstado && !estado.includes(cEstado)) return false;
    if (cFecha && !fecha.includes(cFecha)) return false;
    if (cUbicacion && !ubicacion.includes(cUbicacion)) return false;
    if (cContratista && !contratista.includes(cContratista)) return false;
    if (cUnspsc && !unspsc.includes(cUnspsc)) return false;

    return true;
  });

  const { field, dir } = sortState;
  const mult = dir === 'desc' ? -1 : 1;
  lista.sort((a, b) => {
    if (field === 'precio_base') return ((a.precio_base || 0) - (b.precio_base || 0)) * mult;
    return String(a[field] || '').localeCompare(String(b[field] || ''), 'es') * mult;
  });

  return lista;
}

let lastIsMobileViewport = window.innerWidth <= 900;

function onLayoutModeChange() {
  renderizarVistaPrincipal();
}

window.addEventListener('resize', () => {
  const isMobileNow = window.innerWidth <= 900;
  if (isMobileNow !== lastIsMobileViewport) {
    lastIsMobileViewport = isMobileNow;
    const mode = document.getElementById('layoutMode');
    if (vistaActual === 'todos' && mode && mode.value === 'auto') {
      renderizarVistaPrincipal();
    }
  }
});

function resolverModoVistaPrincipal() {
  const mode = document.getElementById('layoutMode').value;
  if (mode === 'auto') {
    return window.innerWidth <= 900 ? 'cards' : 'table';
  }
  return mode;
}

function renderizarVistaPrincipal() {
  const filtrados = obtenerDatosFiltradosPorColumna();
  actualizarMetricasExplorador(filtrados);

  const layout = resolverModoVistaPrincipal();
  const tableCont = document.getElementById('tableContainer');
  const cardsCont = document.getElementById('cardsContainer');

  if (layout === 'table') {
    tableCont.style.display = 'block';
    cardsCont.style.display = 'none';
    renderizarTabla(filtrados);
  } else {
    tableCont.style.display = 'none';
    cardsCont.style.display = 'flex';
    renderizarTarjetas(filtrados, 'cardsContainer', false);
  }
}

function renderizarTabla(lista) {
  const tbody = document.getElementById('tableBody');
  tbody.innerHTML = '';

  if (!lista || lista.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="12" style="padding:38px; text-align:center; color:var(--text-muted);">
          No encontramos procesos con los filtros actuales. Prueba ampliar la ventana de fechas o limpiar los filtros de columna.
        </td>
      </tr>
    `;
    return;
  }

  lista.forEach(item => {
    const clave       = obtenerClaveUnica(item);
    const reg         = guardadosMap[clave];
    const estaSeguido = Boolean(reg);
    const esFavorito  = Boolean(starredMap[clave]);
    const isChecked   = selectedKeys.has(clave);
    const portal      = item._portal || 'S2';
    const directUrl   = extraerEnlace(item);
    const frescura    = calcularEtiquetaFrescura(item.fecha_de_publicacion_del);
    const diasCierre  = calcularDiasHastaCierre(item.fecha_de_recepcion_de);
    const estadoInfo  = clasificarEstado(item);
    const titulo      = item.nombre_del_procedimiento || 'Sin objeto registrado';
    const descLarga   = item.descripci_n_del_procedimiento && item.descripci_n_del_procedimiento !== titulo
      ? `${titulo} — ${item.descripci_n_del_procedimiento}`
      : titulo;
    const ubicacion   = item.ciudad_entidad ? `${item.departamento_entidad} : ${item.ciudad_entidad}` : (item.departamento_entidad || 'Colombia');
    const contratistaTxt = item.contratista
      ? escapeHtml(item.contratista)
      : (estadoInfo.cls === 'closed' ? 'No publicado por la entidad' : 'Proceso aún sin adjudicar');

    const cierreBadge = (diasCierre !== null && diasCierre >= 0 && diasCierre <= 10)
      ? `<div class="closing-pill ${diasCierre <= 2 ? 'urgent' : ''}">⏰ Cierra en ${diasCierre === 0 ? 'hoy' : diasCierre + 'd'}</div>`
      : '';

    const trData = document.createElement('tr');
    trData.className = `data-row ${estaSeguido ? 'is-tracked' : ''} ${esFavorito ? 'is-favorite' : ''}`;
    trData.innerHTML = `
      <td><input type="checkbox" ${isChecked ? 'checked' : ''} aria-label="Seleccionar proceso ${escapeAttr(item.referencia_del_proceso)}" data-action="chk"></td>
      <td><span class="portal-badge ${portal === 'S1' ? 's1' : 's2'}" title="${portal === 'S1' ? 'SECOP I' : 'SECOP II'}">${portal}</span></td>
      <td>
        <div class="entity-name">${escapeHtml(item.entidad)}</div>
        <button type="button" class="inline-link" data-action="analysis-entity">Ver análisis ›</button>
      </td>
      <td class="text-left">
        <div>
          ${frescura ? `<span class="fresh-pill">${escapeHtml(frescura)}</span>` : ''}
          ${estaSeguido && reg._estadoSeguimiento ? `<span class="fresh-pill" style="background:var(--amber-bg); color:var(--amber-ink); border-color:var(--amber-border);">${escapeHtml(reg._estadoSeguimiento)}</span>` : ''}
        </div>
        <div class="object-text" data-role="obj-text">${escapeHtml(descLarga)}</div>
        ${descLarga.length > 135 ? `<button type="button" class="inline-link" data-action="toggle-more">Ver más ⌄</button>` : ''}
      </td>
      <td>
        <div class="budget-text">${formatearDinero(item.precio_base)}</div>
        ${cierreBadge}
      </td>
      <td>
        <div class="modality-title">${escapeHtml(item.modalidad_de_contratacion)}</div>
        <div class="modality-sub">${escapeHtml(item.tipo_de_contrato)}</div>
      </td>
      <td class="code-cell">${escapeHtml(item.referencia_del_proceso)}</td>
      <td>
        <span class="status-badge ${estadoInfo.cls}">
          <span aria-hidden="true">${estadoInfo.icon}</span>
          <span>${escapeHtml(estadoInfo.label)}</span>
        </span>
      </td>
      <td>
        <div class="date-main">${formatearFechaLicitaciones(item.fecha_de_publicacion_del)}</div>
        ${item.fecha_de_recepcion_de ? `<div class="date-sub">Cierre: ${formatearFechaLicitaciones(item.fecha_de_recepcion_de)}</div>` : ''}
      </td>
      <td>
        <div style="font-weight:600; color:var(--text-main);">📍 ${escapeHtml(ubicacion)}</div>
        <button type="button" class="inline-link" data-action="analysis-loc">Ver análisis ›</button>
      </td>
      <td class="contractor-cell ${item.contratista ? 'awarded' : ''}">
        ${contratistaTxt}
        ${item.participantes_info ? `<div class="date-sub">${escapeHtml(item.participantes_info)}</div>` : ''}
      </td>
      <td class="code-cell" style="color:var(--sage-800);">${escapeHtml(item.codigo_principal_de_categoria || 'N/D')}</td>
    `;

    const trAction = document.createElement('tr');
    trAction.className = `action-row ${estaSeguido ? 'is-tracked' : ''} ${esFavorito ? 'is-favorite' : ''}`;
    trAction.innerHTML = `
      <td colspan="12">
        <div class="row-actions-bar">
          <button type="button" class="btn-docs" data-action="docs">
            📄 Ver documentos ›
          </button>

          <div class="row-icon-group">
            <button type="button" class="icon-action ${esFavorito ? 'is-starred' : ''}" data-action="star" title="${esFavorito ? 'Quitar de favoritos' : 'Marcar como favorito'}">
              <svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
              <span>${esFavorito ? 'Favorito' : ''}</span>
            </button>

            <button type="button" class="icon-action ${estaSeguido ? 'is-tracked' : ''}" data-action="track" title="${estaSeguido ? 'Quitar de Mis seguimientos' : 'Agregar a Mis seguimientos'}">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/></svg>
              <span>${estaSeguido ? 'Siguiendo' : 'Seguir'}</span>
            </button>

            <button type="button" class="icon-action is-trash" data-action="trash" title="Agregar a papelera">
              <svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
            </button>

            <button type="button" class="icon-action ${estaSeguido && reg._notaSeguimiento ? 'has-data' : ''}" data-action="note" title="Agregar o editar nota y etapa">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
              ${estaSeguido && reg._notaSeguimiento ? `<span>${escapeHtml(reg._notaSeguimiento.slice(0, 24))}${reg._notaSeguimiento.length > 24 ? '…' : ''}</span>` : ''}
            </button>

            <button type="button" class="icon-action" data-action="copy" title="Copiar resumen y enlace oficial">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
            </button>

            <button type="button" class="icon-action ${estaSeguido && reg._carpeta ? 'has-data' : ''}" data-action="folder" title="Agregar a carpeta">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
              ${estaSeguido && reg._carpeta ? `<span>${escapeHtml(reg._carpeta)}</span>` : ''}
            </button>

            <a href="${directUrl}" target="_blank" rel="noreferrer noopener" referrerpolicy="no-referrer" class="icon-action" title="Abrir proceso oficial en nueva pestaña (${portal === 'S1' ? 'SECOP I' : 'SECOP II'})">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
              <span>${portal === 'S1' ? 'SECOP I' : 'SECOP II'}</span>
            </a>
          </div>
        </div>
      </td>
    `;

    trData.querySelector('[data-action="chk"]').addEventListener('change', e => toggleRowSelection(clave, e.target.checked));
    trData.querySelector('[data-action="analysis-entity"]').addEventListener('click', () => abrirAnalisisEntidad(item.entidad));
    trData.querySelector('[data-action="analysis-loc"]').addEventListener('click', () => abrirAnalisisUbicacion(item.departamento_entidad, item.ciudad_entidad));

    const toggleMoreBtn = trData.querySelector('[data-action="toggle-more"]');
    if (toggleMoreBtn) {
      toggleMoreBtn.addEventListener('click', () => {
        const box = trData.querySelector('[data-role="obj-text"]');
        const expanded = box.classList.toggle('expanded');
        toggleMoreBtn.textContent = expanded ? 'Ver menos ⌃' : 'Ver más ⌄';
      });
    }

    trAction.querySelector('[data-action="docs"]').addEventListener('click', () => abrirModalDocumentos(item));
    trAction.querySelector('[data-action="star"]').addEventListener('click', () => toggleFavorito(item));
    trAction.querySelector('[data-action="track"]').addEventListener('click', () => toggleSeguimiento(item));
    trAction.querySelector('[data-action="trash"]').addEventListener('click', () => moverAPapelera(item));
    trAction.querySelector('[data-action="note"]').addEventListener('click', () => abrirModalCarpeta(item));
    trAction.querySelector('[data-action="copy"]').addEventListener('click', () => compartirProceso(item));
    trAction.querySelector('[data-action="folder"]').addEventListener('click', () => abrirModalCarpeta(item));

    tbody.appendChild(trData);
    tbody.appendChild(trAction);
  });
}

function renderizarTarjetas(lista, contenedorId, esVistaSeguimientos = false) {
  const contenedor = document.getElementById(contenedorId);
  contenedor.innerHTML = '';

  if (!lista || lista.length === 0) {
    if (esVistaSeguimientos) {
      contenedor.innerHTML = `
        <div class="empty-state">
          <svg width="110" height="92" viewBox="0 0 120 100" fill="none" aria-hidden="true">
            <rect x="26" y="10" width="54" height="66" rx="8" fill="#f1f5f2" stroke="#bfd0c5" stroke-width="2.5"/>
            <line x1="38" y1="26" x2="68" y2="26" stroke="#bfd0c5" stroke-width="4" stroke-linecap="round"/>
            <line x1="38" y1="38" x2="64" y2="38" stroke="#d8e3dc" stroke-width="4" stroke-linecap="round"/>
            <path d="M16 42C16 38.686 18.686 36 22 36H38L44 43H70C73.314 43 76 45.686 76 49V80C76 83.314 73.314 86 70 86H22C18.686 86 16 83.314 16 80V42Z" fill="#dce6df" stroke="#4b6e5a" stroke-width="2"/>
            <circle cx="82" cy="54" r="19" fill="#ffffff" stroke="#395747" stroke-width="4"/>
            <line x1="96" y1="68" x2="108" y2="80" stroke="#395747" stroke-width="5" stroke-linecap="round"/>
          </svg>
          <h3>No has agregado procesos para realizar <span>seguimientos</span></h3>
          <p>Agrega procesos desde el botón Seguir para llevar control de etapas, notas y requisitos.</p>
          <button type="button" class="btn btn-primary" onclick="switchView('todos')">Explorar licitaciones disponibles</button>
        </div>
      `;
    } else {
      contenedor.innerHTML = `<div class="empty-state"><h3>Sin procesos para mostrar</h3><p>Ajusta los filtros para ver resultados.</p></div>`;
    }
    return;
  }

  lista.forEach(item => {
    const clave       = obtenerClaveUnica(item);
    const reg         = guardadosMap[clave];
    const estaSeguido = Boolean(reg);
    const portal      = item._portal || 'S2';
    const directUrl   = extraerEnlace(item);
    const estadoInfo  = clasificarEstado(item);
    const claveEnc    = encodeURIComponent(clave);

    let folderOptions = `<option value="">Sin carpeta</option>`;
    carpetasList.forEach(c => {
      const sel = estaSeguido && reg._carpeta === c ? 'selected' : '';
      folderOptions += `<option value="${escapeAttr(c)}" ${sel}>📁 ${escapeHtml(c)}</option>`;
    });

    const checklistState = (reg && reg._checklist) ? reg._checklist : {};
    const checklistHtml = estaSeguido ? `
      <div class="checklist-strip" aria-label="Lista de chequeo de requisitos">
        ${DEFAULT_CHECKLIST.map(chk => `
          <label class="check-pill">
            <input type="checkbox" ${checklistState[chk.id] ? 'checked' : ''} onchange="toggleChecklistItem('${claveEnc}', '${chk.id}', this.checked)">
            ${escapeHtml(chk.label)}
          </label>
        `).join('')}
      </div>
    ` : '';

    const bloqueCRM = estaSeguido ? `
      <div class="crm-bar">
        <div>
          <label>Etapa</label>
          <select onchange="actualizarCRM('${claveEnc}', '_estadoSeguimiento', this.value)">
            ${KANBAN_STAGES.map(st => `<option value="${st}" ${(reg._estadoSeguimiento || 'Por revisar') === st ? 'selected' : ''}>${st}</option>`).join('')}
          </select>
        </div>
        <div>
          <label>Carpeta</label>
          <select onchange="actualizarCRM('${claveEnc}', '_carpeta', this.value)">${folderOptions}</select>
        </div>
        <div>
          <label>Recordatorio</label>
          <input type="date" value="${escapeAttr(reg._fechaRecordatorio || '')}" onchange="actualizarCRM('${claveEnc}', '_fechaRecordatorio', this.value)">
        </div>
        <div>
          <label>Notas</label>
          <input type="text" value="${escapeAttr(reg._notaSeguimiento || '')}" placeholder="Observaciones, póliza, visita técnica..." oninput="actualizarCRM('${claveEnc}', '_notaSeguimiento', this.value)">
        </div>
      </div>
      ${checklistHtml}
    ` : '';

    const novedadBanner = (reg && reg._novedad)
      ? `<div style="background:var(--brand-tint-strong); border:1px solid var(--sage-300); color:var(--sage-900); padding:6px 10px; border-radius:6px; font-size:0.8rem; font-weight:700;">🔔 Novedad detectada en SECOP: ${escapeHtml(reg._novedad)}</div>`
      : '';

    const card = document.createElement('article');
    card.className = `card-item ${estaSeguido ? 'is-tracked' : ''}`;
    card.innerHTML = `
      ${novedadBanner}
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
          <span class="portal-badge ${portal === 'S1' ? 's1' : 's2'}">${portal}</span>
          <span class="tag tag-green">${escapeHtml(item.modalidad_de_contratacion)}</span>
          ${item.tipo_de_contrato ? `<span class="tag">${escapeHtml(item.tipo_de_contrato)}</span>` : ''}
          <span class="status-badge ${estadoInfo.cls}">${escapeHtml(estadoInfo.label)}</span>
          ${item.codigo_principal_de_categoria ? `<span class="tag">UNSPSC: ${escapeHtml(item.codigo_principal_de_categoria)}</span>` : ''}
        </div>
        <span class="code-cell">${escapeHtml(item.referencia_del_proceso)}</span>
      </div>

      <div style="font-weight:700; font-size:0.96rem; color:var(--text-main);">${escapeHtml(item.nombre_del_procedimiento)}</div>
      <div style="color:var(--text-muted); font-size:0.82rem;">
        <strong>${escapeHtml(item.entidad)}</strong> · 📍 ${escapeHtml(item.ciudad_entidad || '')}${item.ciudad_entidad ? ', ' : ''}${escapeHtml(item.departamento_entidad || '')} · 📅 Pub: ${formatearFechaLicitaciones(item.fecha_de_publicacion_del)}
        ${item.fecha_de_recepcion_de ? ` · ⏰ Cierre: ${formatearFechaHora(item.fecha_de_recepcion_de)}` : ''}
      </div>

      ${bloqueCRM}

      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding-top:8px; border-top:1px solid var(--border);">
        <strong style="font-size:1.05rem; color:var(--sage-800);">${formatearDinero(item.precio_base)}</strong>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" data-action="docs">📄 Documentos</button>
          <button type="button" class="btn btn-sm" data-action="folder">📁 Carpeta</button>
          <button type="button" class="btn btn-sm" data-action="track">${estaSeguido ? '📡 Dejar de seguir' : '📡 Seguir'}</button>
          <button type="button" class="btn btn-sm" data-action="copy">🔗 Copiar</button>
          <a href="${directUrl}" target="_blank" rel="noreferrer noopener" referrerpolicy="no-referrer" class="btn btn-sm btn-primary">
            Abrir en ${portal === 'S1' ? 'SECOP I' : 'SECOP II'} ↗
          </a>
        </div>
      </div>
    `;

    card.querySelector('[data-action="docs"]').addEventListener('click', () => abrirModalDocumentos(item));
    card.querySelector('[data-action="folder"]').addEventListener('click', () => abrirModalCarpeta(item));
    card.querySelector('[data-action="track"]').addEventListener('click', () => toggleSeguimiento(item));
    card.querySelector('[data-action="copy"]').addEventListener('click', () => compartirProceso(item));
    contenedor.appendChild(card);
  });
}

/* ==========================================================================
   SEGUIMIENTOS, KANBAN, FAVORITOS, PAPELERA Y SINCRONIZACIÓN PRIVADA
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
    actualizarContadores();
    if (vistaActual === 'todos') renderizarVistaPrincipal();
    if (vistaActual === 'seguimientos') renderSeguimientos();
    renderizarCarpetas();
    renderizarFlyouts();
  } catch (err) {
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
    if (vistaActual === 'todos') renderizarVistaPrincipal();
  } catch (err) {
    showToast('No se pudo actualizar favoritos.', 'error');
  }
}

async function moverAPapelera(item) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const clave = obtenerClaveUnica(item);
  const reg = {
    ...item,
    _fechaPapelera: new Date().toISOString().slice(0, 10)
  };
  trashMap[clave] = reg;
  selectedKeys.delete(clave);
  actualizarBulkBar();
  actualizarContadores();
  try {
    await window.FirebaseBridge.saveTrashedProcess(uid, clave, reg);
    showToast('Proceso enviado a la papelera.');
    if (vistaActual === 'todos') renderizarVistaPrincipal();
    if (vistaActual === 'papelera') renderPapelera();
  } catch (err) {
    showToast('No se pudo mover a la papelera.', 'error');
  }
}

async function restaurarDePapelera(claveEnc) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const clave = decodeURIComponent(claveEnc);
  delete trashMap[clave];
  try {
    await window.FirebaseBridge.deleteTrashedProcess(uid, clave);
    actualizarContadores();
    renderPapelera();
    showToast('Proceso restaurado.');
  } catch (err) {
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
  } catch (err) {
    showToast('No se pudo vaciar la papelera.', 'error');
  }
}

function renderPapelera() {
  const cont = document.getElementById('contenedorPapelera');
  const items = Object.entries(trashMap);
  if (items.length === 0) {
    cont.innerHTML = `
      <div class="empty-state">
        <h3>Papelera <span>vacía</span></h3>
        <p>Los procesos que descartes aparecerán aquí y podrás restaurarlos cuando quieras.</p>
      </div>
    `;
    return;
  }
  cont.innerHTML = `<div class="cards-list">${items.map(([clave, it]) => `
    <div class="card-item">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
        <div>
          <span class="portal-badge ${(it._portal || 'S2') === 'S1' ? 's1' : 's2'}" style="margin-right:6px;">${it._portal || 'S2'}</span>
          <strong>${escapeHtml(it.entidad || 'N/D')}</strong> · <span class="code-cell">${escapeHtml(it.referencia_del_proceso || '')}</span>
          <div style="margin-top:4px; color:var(--text-secondary); font-size:0.84rem;">${escapeHtml(it.nombre_del_procedimiento || '')}</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" onclick="restaurarDePapelera('${encodeURIComponent(clave)}')">↺ Restaurar</button>
      </div>
    </div>
  `).join('')}</div>`;
}

const crmSaveTimers = {};

function actualizarCRM(claveEncoded, campo, valor) {
  const clave = decodeURIComponent(claveEncoded);
  if (!guardadosMap[clave] || !authState.uid) return;
  guardadosMap[clave][campo] = valor;
  actualizarContadores();
  if (campo === '_carpeta' || campo === '_estadoSeguimiento') {
    renderizarCarpetas();
    renderizarFlyouts();
    if (vistaActual === 'seguimientos') renderSeguimientos();
  }
  clearTimeout(crmSaveTimers[clave]);
  const delay = campo === '_notaSeguimiento' ? 450 : 80;
  crmSaveTimers[clave] = setTimeout(() => {
    if (authState.uid && guardadosMap[clave]) {
      window.FirebaseBridge.saveTrackedProcess(authState.uid, clave, guardadosMap[clave])
        .catch(() => showToast('No se pudo guardar la nota.', 'error'));
    }
  }, delay);
}

function toggleChecklistItem(claveEncoded, checkId, checked) {
  const clave = decodeURIComponent(claveEncoded);
  if (!guardadosMap[clave] || !authState.uid) return;
  if (!guardadosMap[clave]._checklist) guardadosMap[clave]._checklist = {};
  guardadosMap[clave]._checklist[checkId] = checked;
  window.FirebaseBridge.saveTrackedProcess(authState.uid, clave, guardadosMap[clave])
    .catch(() => showToast('No se pudo guardar el checklist.', 'error'));
}

function renderSeguimientos() {
  const todos = Object.values(guardadosMap);
  const filtroCarpeta = document.getElementById('filtroSegCarpeta').value;
  const filtroEstado  = document.getElementById('filtroSegEstado').value;
  const filtroPortal  = document.getElementById('filtroSegPortal').value;
  const layoutMode    = document.getElementById('segLayoutMode').value;

  const filtrados = todos.filter(item => {
    const matchCarpeta = !filtroCarpeta
      || (filtroCarpeta === '__SIN_CARPETA__' && !item._carpeta)
      || item._carpeta === filtroCarpeta;
    const matchEstado = !filtroEstado || (item._estadoSeguimiento || 'Por revisar') === filtroEstado;
    const matchPortal = !filtroPortal || (item._portal || 'S2') === filtroPortal;
    return matchCarpeta && matchEstado && matchPortal;
  });

  const suma = filtrados.reduce((acc, d) => acc + (parseFloat(d.precio_base) || 0), 0);
  document.getElementById('segCount').textContent = filtrados.length;
  document.getElementById('segTotal').textContent = formatearDineroCompacto(suma);

  if (layoutMode === 'kanban' && filtrados.length > 0) {
    renderKanbanSeguimientos(filtrados);
  } else {
    renderizarTarjetas(filtrados, 'contenedorSeguimientos', true);
  }
}

function renderKanbanSeguimientos(lista) {
  const cont = document.getElementById('contenedorSeguimientos');
  cont.innerHTML = `<div class="kanban-board">${KANBAN_STAGES.map(stage => {
    const items = lista.filter(i => (i._estadoSeguimiento || 'Por revisar') === stage);
    const cardsHtml = items.length === 0
      ? `<p style="font-size:0.78rem; color:var(--text-muted); text-align:center; padding:12px 0;">Sin procesos en esta etapa</p>`
      : items.map(it => {
          const clave = encodeURIComponent(obtenerClaveUnica(it));
          const portal = it._portal || 'S2';
          return `
            <div class="kanban-card">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                <span class="portal-badge ${portal === 'S1' ? 's1' : 's2'}" style="width:22px; height:22px; font-size:0.66rem;">${portal}</span>
                <span style="font-weight:800; font-size:0.8rem; color:var(--sage-800);">${formatearDineroCompacto(it.precio_base)}</span>
              </div>
              <div style="font-weight:700; font-size:0.8rem; color:var(--text-main);">${escapeHtml((it.nombre_del_procedimiento || '').slice(0, 90))}${(it.nombre_del_procedimiento || '').length > 90 ? '…' : ''}</div>
              <div style="font-size:0.74rem; color:var(--text-muted);">${escapeHtml(it.entidad || '')}</div>
              ${it._carpeta ? `<span class="tag tag-green" style="width:fit-content;">📁 ${escapeHtml(it._carpeta)}</span>` : ''}
              <select class="ctrl-select" style="font-size:0.74rem; padding:4px 6px;" onchange="actualizarCRM('${clave}', '_estadoSeguimiento', this.value)" aria-label="Cambiar etapa">
                ${KANBAN_STAGES.map(s => `<option value="${s}" ${s === stage ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
          `;
        }).join('');
    return `
      <div class="kanban-col">
        <div class="kanban-col-head">
          <span>${escapeHtml(stage)}</span>
          <span class="tag tag-green">${items.length}</span>
        </div>
        ${cardsHtml}
      </div>
    `;
  }).join('')}</div>`;
}

/* Verificación 100% gratuita de cambios en SECOP I y SECOP II para todos los seguimientos */
async function verificarActualizacionesSeguimientos() {
  const entries = Object.entries(guardadosMap);
  if (entries.length === 0) {
    showToast('No tienes procesos en seguimiento para verificar.', 'warn');
    return;
  }

  const btn = document.getElementById('btnVerificarCambios');
  const txt = document.getElementById('txtVerificarCambios');
  btn.disabled = true;
  txt.innerHTML = '<span class="loader"></span> Actualizando...';

  const s2Ids = entries.filter(([, v]) => (v._portal || 'S2') === 'S2' && v.id_del_proceso).map(([, v]) => v.id_del_proceso);
  const s1Ids = entries.filter(([, v]) => v._portal === 'S1' && v.id_del_proceso).map(([, v]) => v.id_del_proceso);
  const esc = s => String(s).replace(/'/g, "''");

  let cambios = 0;
  try {
    const tasks = [];
    if (s2Ids.length > 0) {
      const inClause = s2Ids.slice(0, 40).map(id => `'${esc(id)}'`).join(',');
      const url = `${API_SECOP_II}?$where=id_del_proceso in(${inClause})&$limit=50`;
      tasks.push(fetchJsonConTimeout(url, 12000).then(rows => rows.map(normalizarSecopII)));
    }
    if (s1Ids.length > 0) {
      const inClause = s1Ids.slice(0, 40).map(id => `'${esc(id)}'`).join(',');
      const url = `${API_SECOP_I}?$where=uid in(${inClause})&$limit=50`;
      tasks.push(fetchJsonConTimeout(url, 12000).then(rows => rows.map(normalizarSecopI)));
    }

    const results = await Promise.allSettled(tasks);
    const updatedKeys = [];
    results.forEach(res => {
      if (res.status !== 'fulfilled') return;
      res.value.forEach(fresh => {
        const clave = obtenerClaveUnica(fresh);
        const prev = guardadosMap[clave];
        if (!prev) return;
        const diffs = [];
        if (fresh.fase && fresh.fase !== prev.fase) diffs.push(`Estado: "${prev.fase || 'N/D'}" → "${fresh.fase}"`);
        if (fresh.contratista && fresh.contratista !== prev.contratista) diffs.push(`Adjudicado a: ${fresh.contratista}`);
        if (fresh.fecha_de_recepcion_de && fresh.fecha_de_recepcion_de !== prev.fecha_de_recepcion_de) {
          diffs.push(`Nuevo cierre: ${formatearFechaHora(fresh.fecha_de_recepcion_de)}`);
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
    });

    if (authState.uid && updatedKeys.length > 0) {
      await Promise.all(updatedKeys.map(k => window.FirebaseBridge.saveTrackedProcess(authState.uid, k, guardadosMap[k])));
    }
    actualizarContadores();
    renderSeguimientos();
    showToast(cambios > 0
      ? `¡Se detectaron ${cambios} proceso(s) con novedades!`
      : 'Estados actualizados sin novedades.'
    );
  } catch (err) {
    showToast('Error al verificar cambios: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    txt.textContent = '↻ Actualizar estados';
  }
}

/* ==========================================================================
   ACCIONES MASIVAS (CHECKBOXES)
   ========================================================================== */
function toggleRowSelection(clave, checked) {
  if (checked) selectedKeys.add(clave);
  else selectedKeys.delete(clave);
  actualizarBulkBar();
}

function toggleSelectAll(checked) {
  const visibles = obtenerDatosFiltradosPorColumna();
  selectedKeys.clear();
  if (checked) visibles.forEach(item => selectedKeys.add(obtenerClaveUnica(item)));
  actualizarBulkBar();
  renderizarVistaPrincipal();
}

function limpiarSeleccionMasiva() {
  selectedKeys.clear();
  const chkAll = document.getElementById('chkSelectAll');
  if (chkAll) chkAll.checked = false;
  actualizarBulkBar();
  renderizarVistaPrincipal();
}

function actualizarBulkBar() {
  const bar = document.getElementById('bulkActionBar');
  const cnt = document.getElementById('bulkCount');
  if (!bar || !cnt) return;
  cnt.textContent = selectedKeys.size;
  bar.classList.toggle('open', selectedKeys.size > 0);
}

async function bulkSeguir() {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const writes = [];
  ultimosDatos.forEach(item => {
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
  } catch (_) {
    showToast('No se pudieron guardar todos los procesos.', 'error');
  }
}

function bulkAgregarCarpeta() {
  bulkCarpetaMode = true;
  itemPendienteCarpeta = null;
  abrirModalCarpeta(null, true);
}

async function bulkPapelera() {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const writes = [];
  ultimosDatos.forEach(item => {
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
  } catch (_) {
    showToast('No se pudieron mover todos los procesos.', 'error');
  }
}

/* ==========================================================================
   MODALES: DOCUMENTOS, CARPETAS, ANÁLISIS, NOTIFICACIONES, API INFO
   ========================================================================== */
function abrirModalDocumentos(item) {
  const portal = item._portal || 'S2';
  const url = extraerEnlace(item);
  const estadoInfo = clasificarEstado(item);
  const clave = obtenerClaveUnica(item);
  const estaSeguido = Boolean(guardadosMap[clave]);

  document.getElementById('docsModalTitle').textContent = `Expediente · ${item.referencia_del_proceso || 'Proceso'}`;
  document.getElementById('docsModalBody').innerHTML = `
    <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:12px;">
      <span class="portal-badge ${portal === 'S1' ? 's1' : 's2'}">${portal}</span>
      <span class="status-badge ${estadoInfo.cls}">${escapeHtml(estadoInfo.label)}</span>
      <span class="tag tag-green">${escapeHtml(item.modalidad_de_contratacion)}</span>
      <strong style="margin-left:auto; font-size:1.05rem; color:var(--sage-800);">${formatearDinero(item.precio_base)}</strong>
    </div>

    <p style="margin:0 0 6px; font-weight:700; color:var(--text-main);">${escapeHtml(item.entidad)} ${item.nit_entidad ? `<span style="color:var(--text-muted); font-weight:500;">(NIT ${escapeHtml(item.nit_entidad)})</span>` : ''}</p>
    <p style="margin:0 0 12px; color:var(--text-secondary); font-size:0.86rem; background:var(--surface-subtle); padding:10px 12px; border-radius:8px; border:1px solid var(--border);">${escapeHtml(item.descripci_n_del_procedimiento || item.nombre_del_procedimiento)}</p>

    <div class="grid-filters" style="margin-bottom:12px;">
      <div class="box-card" style="padding:10px 12px; gap:4px;">
        <span class="strip-label">Fecha publicación</span>
        <strong>${formatearFechaHora(item.fecha_de_publicacion_del)}</strong>
      </div>
      <div class="box-card" style="padding:10px 12px; gap:4px;">
        <span class="strip-label">Cierre / Recepción</span>
        <strong>${item.fecha_de_recepcion_de ? formatearFechaHora(item.fecha_de_recepcion_de) : 'Consultar en portal oficial'}</strong>
      </div>
      <div class="box-card" style="padding:10px 12px; gap:4px;">
        <span class="strip-label">Plazo / Duración</span>
        <strong>${escapeHtml(item.duracion_texto || 'No informada')}</strong>
      </div>
      <div class="box-card" style="padding:10px 12px; gap:4px;">
        <span class="strip-label">Ubicación / UNSPSC</span>
        <strong>${escapeHtml(item.departamento_entidad)} · ${escapeHtml(item.codigo_principal_de_categoria || 'N/D')}</strong>
      </div>
    </div>

    <h2 style="font-size:0.9rem; color:var(--sage-900); margin:10px 0 4px;">Documentos oficiales del proceso</h2>
    <p style="font-size:0.8rem; color:var(--text-muted); margin:0 0 8px;">
      Accede a los anexos oficiales del proceso:
    </p>
    <table class="docs-table">
      <thead>
        <tr>
          <th>Documento habitual</th>
          <th>Fuente oficial</th>
          <th style="text-align:right;">Acceso</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>1. Estudios y documentos previos / Ficha técnica</td>
          <td>${portal === 'S1' ? 'SECOP I (contratos.gov.co)' : 'SECOP II (community.secop.gov.co)'}</td>
          <td style="text-align:right;"><a href="${url}" target="_blank" rel="noreferrer noopener" class="btn btn-sm btn-outline-green">Abrir expediente ↗</a></td>
        </tr>
        <tr>
          <td>2. Invitación pública / Pliego de condiciones y anexos</td>
          <td>${portal === 'S1' ? 'SECOP I' : 'SECOP II'}</td>
          <td style="text-align:right;"><a href="${url}" target="_blank" rel="noreferrer noopener" class="btn btn-sm btn-outline-green">Ver anexos ↗</a></td>
        </tr>
        <tr>
          <td>3. CDP, Certificación PAA y Cronograma actualizado</td>
          <td>${portal === 'S1' ? 'SECOP I' : 'SECOP II'}</td>
          <td style="text-align:right;"><a href="${url}" target="_blank" rel="noreferrer noopener" class="btn btn-sm btn-outline-green">Ir al portal ↗</a></td>
        </tr>
      </tbody>
    </table>
  `;

  const foot = document.getElementById('docsModalFoot');
  foot.innerHTML = `
    <button type="button" class="btn" id="btnDocsTrack">${estaSeguido ? '📡 Ya en seguimiento' : '📡 Agregar a seguimientos'}</button>
    <a href="${url}" target="_blank" rel="noreferrer noopener" class="btn btn-primary">Abrir expediente oficial (${portal === 'S1' ? 'SECOP I' : 'SECOP II'}) ↗</a>
  `;
  foot.querySelector('#btnDocsTrack').addEventListener('click', () => {
    if (!guardadosMap[clave]) toggleSeguimiento(item);
    document.getElementById('docsModal').close();
  });

  document.getElementById('docsModal').showModal();
}

function abrirModalCarpeta(item, isBulk = false) {
  bulkCarpetaMode = isBulk;
  itemPendienteCarpeta = item;

  const emptyEl = document.getElementById('folderModalEmptyState');
  if (emptyEl) emptyEl.style.display = carpetasList.length === 0 ? 'block' : 'none';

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
  let opts = `<option value="">Sin carpeta</option>`;
  carpetasList.forEach(c => {
    opts += `<option value="${escapeAttr(c)}" ${c === actual ? 'selected' : ''}>📁 ${escapeHtml(c)}</option>`;
  });
  sel.innerHTML = opts;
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
    ultimosDatos.forEach(it => {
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
    } catch (_) {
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
    } catch (_) {
      showToast('No se pudo guardar el seguimiento.', 'error');
    }
  }

  actualizarContadores();
  cerrarModalCarpeta();
  renderizarCarpetas();
  renderizarFlyouts();
  if (vistaActual === 'todos') renderizarVistaPrincipal();
  if (vistaActual === 'seguimientos') {
    actualizarSelectorFiltroCarpetas();
    renderSeguimientos();
  }
}

function abrirModalNuevaCarpeta() {
  document.getElementById('txtNombreCarpetaNueva').value = '';
  document.getElementById('newFolderModal').showModal();
  setTimeout(() => document.getElementById('txtNombreCarpetaNueva').focus(), 40);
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
    } catch (_) {
      showToast('No se pudo crear la carpeta.', 'error');
    }
  }
  document.getElementById('newFolderModal').close();
  renderizarCarpetas();
  actualizarSelectorFiltroCarpetas();
  renderizarFlyouts();
}

async function eliminarCarpeta(nombreEnc) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  const nombre = decodeURIComponent(nombreEnc);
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
    renderizarFlyouts();
    showToast(`Carpeta "${nombre}" eliminada.`);
  } catch (_) {
    showToast('No se pudo eliminar la carpeta.', 'error');
  }
}

function renderizarCarpetas() {
  const grid = document.getElementById('gridCarpetas');
  if (!grid) return;
  const guardados = Object.values(guardadosMap);

  if (carpetasList.length === 0) {
    grid.innerHTML = `
      <div class="empty-state">
        <svg width="96" height="80" viewBox="0 0 100 84" fill="none" aria-hidden="true">
          <path d="M8 18C8 13.58 11.58 10 16 10H38L46 20H84C88.42 20 92 23.58 92 28V68C92 72.42 88.42 76 84 76H16C11.58 76 8 72.42 8 68V18Z" fill="#dce6df" stroke="#4b6e5a" stroke-width="2.5"/>
          <path d="M50 38V58M40 48H60" stroke="#1d2d25" stroke-width="4" stroke-linecap="round"/>
        </svg>
        <h3>Aún no tienes <span>carpetas creadas</span></h3>
        <p>Añade tu primera carpeta para agrupar licitaciones por entidad, región o línea de negocio.</p>
        <button type="button" class="btn btn-primary" onclick="abrirModalNuevaCarpeta()">+ Crear primera carpeta</button>
      </div>
    `;
    return;
  }

  grid.innerHTML = `<div class="cards-grid">${carpetasList.map(c => {
    const items = guardados.filter(g => g._carpeta === c);
    const suma = items.reduce((acc, it) => acc + (parseFloat(it.precio_base) || 0), 0);
    const enc = encodeURIComponent(c);
    return `
      <div class="box-card">
        <div>
          <h3 style="margin:0; font-size:1rem; color:var(--sage-900);">📁 ${escapeHtml(c)}</h3>
          <p style="color:var(--text-muted); margin:6px 0 0;">${items.length} proceso(s) · <strong>${formatearDineroCompacto(suma)}</strong></p>
        </div>
        <div style="display:flex; gap:8px; padding-top:10px; border-top:1px solid var(--border);">
          <button type="button" class="btn btn-primary btn-sm" onclick="abrirCarpetaEnSeguimientos('${enc}')">Ver procesos</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="eliminarCarpeta('${enc}')">Eliminar</button>
        </div>
      </div>
    `;
  }).join('')}</div>`;
}

function abrirCarpetaEnSeguimientos(nombreEnc) {
  const nombre = decodeURIComponent(nombreEnc);
  switchView('seguimientos');
  document.getElementById('filtroSegCarpeta').value = nombre;
  renderSeguimientos();
}

function actualizarSelectorFiltroCarpetas() {
  const sel = document.getElementById('filtroSegCarpeta');
  if (!sel) return;
  const prev = sel.value;
  let opts = `<option value="">Todas las carpetas</option><option value="__SIN_CARPETA__">Sin carpeta asignada</option>`;
  carpetasList.forEach(c => {
    opts += `<option value="${escapeAttr(c)}">📁 ${escapeHtml(c)}</option>`;
  });
  sel.innerHTML = opts;
  if (prev) sel.value = prev;
}

function abrirAnalisisEntidad(entidad) {
  const delMismo = ultimosDatos.filter(d => (d.entidad || '').toUpperCase() === (entidad || '').toUpperCase());
  const suma = delMismo.reduce((acc, d) => acc + (parseFloat(d.precio_base) || 0), 0);
  const s2 = delMismo.filter(d => (d._portal || 'S2') === 'S2').length;
  const s1 = delMismo.filter(d => d._portal === 'S1').length;

  document.getElementById('analysisTitle').textContent = 'Análisis de Entidad';
  document.getElementById('analysisBody').innerHTML = `
    <p style="margin:0 0 10px;"><strong>Entidad:</strong> ${escapeHtml(entidad)}</p>
    <div class="cards-grid" style="grid-template-columns:1fr 1fr; margin-bottom:14px;">
      <div class="box-card" style="padding:12px;">
        <span class="strip-label">Procesos en pantalla</span>
        <strong style="font-size:1.25rem; color:var(--sage-800);">${delMismo.length}</strong>
        <span style="font-size:0.76rem; color:var(--text-muted);">SECOP II: ${s2} · SECOP I: ${s1}</span>
      </div>
      <div class="box-card" style="padding:12px;">
        <span class="strip-label">Cuantía acumulada</span>
        <strong style="font-size:1.15rem; color:var(--sage-800);">${formatearDineroCompacto(suma)}</strong>
        <span style="font-size:0.76rem; color:var(--text-muted);">${formatearDinero(suma)}</span>
      </div>
    </div>
    <button type="button" class="btn btn-primary" onclick="filtrarPorEntidadDesdeAnalisis('${encodeURIComponent(entidad)}')">
      Filtrar solo procesos de esta entidad
    </button>
  `;
  document.getElementById('analysisModal').showModal();
}

function filtrarPorEntidadDesdeAnalisis(entEnc) {
  document.getElementById('analysisModal').close();
  document.getElementById('filtroEntidad').value = decodeURIComponent(entEnc);
  nuevaConsulta();
}

function abrirAnalisisUbicacion(depto, ciudad) {
  const mismos = ultimosDatos.filter(d => (d.departamento_entidad || '').toUpperCase() === (depto || '').toUpperCase());
  const suma = mismos.reduce((acc, d) => acc + (parseFloat(d.precio_base) || 0), 0);

  document.getElementById('analysisTitle').textContent = 'Análisis de Ubicación';
  document.getElementById('analysisBody').innerHTML = `
    <p style="margin:0 0 10px;"><strong>Ubicación:</strong> 📍 ${escapeHtml(depto || 'Colombia')}${ciudad ? ' : ' + escapeHtml(ciudad) : ''}</p>
    <p style="margin:0 0 6px;">• Procesos visibles en este departamento: <strong>${mismos.length}</strong></p>
    <p style="margin:0 0 14px;">• Cuantía total visible: <strong>${formatearDinero(suma)}</strong></p>
    <button type="button" class="btn btn-primary" onclick="filtrarPorDeptoDesdeAnalisis('${encodeURIComponent(depto || '')}')">
      Consultar solo en ${escapeHtml(depto || 'este departamento')}
    </button>
  `;
  document.getElementById('analysisModal').showModal();
}

function filtrarPorDeptoDesdeAnalisis(deptoEnc) {
  document.getElementById('analysisModal').close();
  const depto = decodeURIComponent(deptoEnc);
  const sel = document.getElementById('selDepto');
  const match = Array.from(sel.options).find(o => o.value.toUpperCase() === depto.toUpperCase());
  if (match) {
    sel.value = match.value;
    onDepartamentoChange();
    nuevaConsulta();
  } else {
    document.getElementById('colUbicacion').value = depto;
    renderizarVistaPrincipal();
  }
}

function abrirModalNotificaciones() {
  const alertas = obtenerAlertasActivas();
  const body = document.getElementById('notifModalBody');
  if (alertas.length === 0) {
    body.innerHTML = `<p style="color:var(--text-muted); margin:0;">Sin alertas pendientes.</p>`;
  } else {
    body.innerHTML = alertas.map(a => `
      <div class="box-card" style="padding:12px; margin-bottom:10px; gap:4px;">
        <div style="font-weight:700; color:var(--sage-900);">${escapeHtml(a.titulo)}</div>
        <div style="font-size:0.82rem; color:var(--text-secondary);">${escapeHtml(a.detalle)}</div>
      </div>
    `).join('');
  }
  document.getElementById('notifModal').showModal();
}

function obtenerAlertasActivas() {
  const alertas = [];
  Object.values(guardadosMap).forEach(g => {
    if (g._novedad) {
      alertas.push({
        titulo: `🔔 Novedad en ${g.referencia_del_proceso || g.entidad}`,
        detalle: g._novedad
      });
    }
    const dias = calcularDiasHastaCierre(g.fecha_de_recepcion_de);
    if (dias !== null && dias >= 0 && dias <= 7) {
      alertas.push({
        titulo: `⏰ Cierre próximo (${dias === 0 ? 'hoy' : 'en ' + dias + ' día(s)'}): ${g.referencia_del_proceso}`,
        detalle: `${g.entidad} — Cierre: ${formatearFechaHora(g.fecha_de_recepcion_de)}`
      });
    }
    if (g._fechaRecordatorio) {
      const diff = calcularDiasHastaCierre(g._fechaRecordatorio + 'T23:59:59');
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

/* ==========================================================================
   WIZARD DE 5 PASOS "PERFIL DE NEGOCIO" (ESTILO LICITACIONES.INFO)
   ========================================================================== */
function construirActividadesWizard() {
  const grid = document.getElementById('wizardActivityGrid');
  if (!grid) return;
  grid.innerHTML = ECONOMIC_CATEGORIES.map(cat => `
    <div class="activity-cat" id="actCat-${cat.id}" data-cat-name="${escapeAttr(cat.name.toLowerCase())}">
      <div class="activity-cat-head">
        <input type="checkbox" id="chkCat-${cat.id}" aria-label="Seleccionar categoría ${escapeAttr(cat.name)}" onchange="toggleCategoriaWizard('${cat.id}', this.checked)">
        <button type="button" class="activity-pill-btn" onclick="document.getElementById('actCat-${cat.id}').classList.toggle('open')">
          <span>${escapeHtml(cat.name)}</span>
          <span aria-hidden="true">⌄</span>
        </button>
      </div>
      <div class="activity-sublist">
        ${cat.items.map(it => `
          <label class="activity-sub-item" data-search="${escapeAttr((it.label + ' ' + it.unspsc).toLowerCase())}">
            <span style="display:flex; align-items:center; gap:8px;">
              <input type="checkbox" class="wiz-unspsc-chk" data-cat="${cat.id}" value="${it.unspsc}" onchange="syncUnspscDesdeWizard()">
              <span>${escapeHtml(it.label)}</span>
            </span>
            <code>${it.unspsc}</code>
          </label>
        `).join('')}
      </div>
    </div>
  `).join('');
}

function filtrarActividadesWizard() {
  const q = (document.getElementById('wizSearchAct').value || '').trim().toLowerCase();
  document.querySelectorAll('.activity-cat').forEach(catEl => {
    const items = catEl.querySelectorAll('.activity-sub-item');
    let anyMatch = !q || catEl.dataset.catName.includes(q);
    items.forEach(itemEl => {
      const match = !q || itemEl.dataset.search.includes(q);
      itemEl.style.display = match ? 'flex' : 'none';
      if (match) anyMatch = true;
    });
    catEl.style.display = anyMatch ? 'block' : 'none';
    if (q && anyMatch) catEl.classList.add('open');
  });
}

function toggleCategoriaWizard(catId, checked) {
  document.querySelectorAll(`.wiz-unspsc-chk[data-cat="${catId}"]`).forEach(chk => {
    chk.checked = checked;
  });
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
  switchView('perfiles');
  editingPresetId = null;
  document.getElementById('wizardTitle').textContent = 'Crear perfil de negocio';
  limpiarFormularioPreset();
  document.getElementById('perfilWizardCard').style.display = 'block';
  irPasoWizard(1);
}

function editarPerfilWizard(id) {
  const p = presetsList.find(x => x.id === id);
  if (!p) return;
  switchView('perfiles');
  editingPresetId = p.id;
  document.getElementById('wizardTitle').textContent = `Editar perfil: ${p.nombre}`;
  limpiarFormularioPreset();

  const codes = (p.unspsc || '').split(',').map(c => c.trim()).filter(Boolean);
  const manualCodes = [];
  codes.forEach(code => {
    const chk = document.querySelector(`.wiz-unspsc-chk[value="${code}"]`);
    if (chk) chk.checked = true;
    else manualCodes.push(code);
  });
  syncUnspscDesdeWizard();

  document.getElementById('cfgUnspsc').value = manualCodes.join(', ');
  document.getElementById('cfgQuery').value = p.query || '';
  const portals = Array.isArray(p.portals) ? p.portals : ['S2', 'S1'];
  document.getElementById('cfgPortalS2').checked = portals.includes('S2');
  document.getElementById('cfgPortalS1').checked = portals.includes('S1');
  document.getElementById('cfgModalidad').value = p.modalidad || 'SOLO_OFERTABLES';
  document.getElementById('cfgTipo').value = p.tipo || '';
  document.getElementById('cfgDepto').value = p.depto || '';
  document.getElementById('cfgCiudad').value = p.ciudad || '';
  document.getElementById('cfgMinPrice').value = p.minPrice || '';
  document.getElementById('cfgMaxPrice').value = p.maxPrice || '';
  document.getElementById('cfgNombre').value = p.nombre || '';
  document.getElementById('cfgDescripcion').value = p.descripcion || '';
  document.getElementById('cfgFecha').value = p.fecha || '30';
  document.getElementById('cfgFija').checked = Boolean(p.fija);

  document.getElementById('perfilWizardCard').style.display = 'block';
  irPasoWizard(1);
}

function cerrarWizardPerfil() {
  document.getElementById('perfilWizardCard').style.display = 'none';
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
  document.getElementById('btnWizPrev').style.display = wizardStep > 1 ? 'inline-flex' : 'none';
  document.getElementById('btnWizNext').style.display = wizardStep < 5 ? 'inline-flex' : 'none';
  document.getElementById('btnWizSave').style.display = wizardStep === 5 ? 'inline-flex' : 'none';
  if (wizardStep === 5) actualizarResumenWizard();
}

function moverPasoWizard(delta) {
  irPasoWizard(wizardStep + delta);
}

function setRangoWizard(min, max) {
  document.getElementById('cfgMinPrice').value = min;
  document.getElementById('cfgMaxPrice').value = max;
}

function obtenerUnspscCombinadoWizard() {
  const manual = (document.getElementById('cfgUnspsc').value || '')
    .split(',').map(c => c.trim()).filter(Boolean);
  return Array.from(new Set([...wizardSelectedUnspsc, ...manual])).join(', ');
}

function actualizarResumenWizard() {
  const box = document.getElementById('wizardSummaryPreview');
  if (!box) return;
  const unspsc = obtenerUnspscCombinadoWizard();
  const portals = [];
  if (document.getElementById('cfgPortalS2').checked) portals.push('SECOP II');
  if (document.getElementById('cfgPortalS1').checked) portals.push('SECOP I');
  const depto = document.getElementById('cfgDepto').value || 'Toda Colombia';
  const ciudad = document.getElementById('cfgCiudad').value.trim();
  const minP = document.getElementById('cfgMinPrice').value;
  const maxP = document.getElementById('cfgMaxPrice').value;

  box.innerHTML = `
    <strong>Resumen del perfil:</strong><br>
    • <strong>Portales:</strong> ${portals.join(' + ') || 'Ninguno'} · <strong>Modalidad:</strong> ${escapeHtml(document.getElementById('cfgModalidad').value)}<br>
    • <strong>Ubicación:</strong> ${escapeHtml(ciudad ? `${ciudad}, ${depto}` : depto)}<br>
    • <strong>Actividades / UNSPSC:</strong> ${escapeHtml(unspsc || 'Todas las actividades')}<br>
    • <strong>Rango cuantía:</strong> ${minP ? formatearDinero(minP) : '$0'} — ${maxP ? formatearDinero(maxP) : 'Sin límite superior'}
  `;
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
  document.getElementById('cfgPortalS2').checked = true;
  document.getElementById('cfgPortalS1').checked = true;
  document.getElementById('cfgDepto').value = '';
  document.getElementById('cfgCiudad').value = '';
  document.getElementById('cfgModalidad').value = 'SOLO_OFERTABLES';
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

  const portals = [];
  if (document.getElementById('cfgPortalS2').checked) portals.push('S2');
  if (document.getElementById('cfgPortalS1').checked) portals.push('S1');
  if (portals.length === 0) portals.push('S2', 'S1');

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
    id: editingPresetId || ('preset_' + Date.now()),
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
  } catch (_) {
    showToast('No se pudo guardar el perfil.', 'error');
  }

  cerrarWizardPerfil();
  renderizarBarraPresets();
  renderizarPerfiles();
  renderizarFlyouts();
}

function guardarFiltrosComoPerfil() {
  iniciarNuevoPerfilWizard();
  document.getElementById('cfgUnspsc').value = document.getElementById('filtroUnspsc').value.trim();
  document.getElementById('cfgQuery').value = document.getElementById('filtroUniversal').value.trim();
  document.getElementById('cfgPortalS2').checked = document.getElementById('chkPortalS2').checked;
  document.getElementById('cfgPortalS1').checked = document.getElementById('chkPortalS1').checked;
  document.getElementById('cfgModalidad').value = document.getElementById('filtroModalidad').value;
  document.getElementById('cfgTipo').value = document.getElementById('filtroTipo').value;
  document.getElementById('cfgDepto').value = document.getElementById('selDepto').value;
  document.getElementById('cfgCiudad').value = obtenerMunicipioSeleccionado();
  document.getElementById('cfgMinPrice').value = document.getElementById('filtroMinPrice').value;
  document.getElementById('cfgMaxPrice').value = document.getElementById('filtroMaxPrice').value;
  document.getElementById('cfgFecha').value = document.getElementById('filtroFecha').value;
  irPasoWizard(5);
  document.getElementById('cfgNombre').focus();
}

function renderizarBarraPresets() {
  const barra = document.getElementById('barraPresetsExplorador');
  if (!barra) return;
  let html = `<span class="strip-label">Perfiles:</span>`;
  html += `<button type="button" class="preset-chip ${perfilActivoId === null ? 'is-active' : ''}" onclick="limpiarFiltros()">Todos</button>`;
  presetsList.forEach(p => {
    html += `<button type="button" class="preset-chip ${perfilActivoId === p.id ? 'is-active' : ''}" onclick="aplicarPresetPorId('${escapeAttr(p.id)}')">${p.fija ? '📌 ' : ''}${escapeHtml(p.nombre)}</button>`;
  });
  html += `<button type="button" class="preset-chip-add" onclick="iniciarNuevoPerfilWizard()">+ Crear perfil</button>`;
  barra.innerHTML = html;
}

function aplicarPresetPorId(id) {
  const p = presetsList.find(item => item.id === id);
  if (!p) return;

  perfilActivoId = p.id;
  document.getElementById('lblActiveProfile').textContent = p.nombre;

  const portals = Array.isArray(p.portals) ? p.portals : ['S2', 'S1'];
  document.getElementById('chkPortalS2').checked = portals.includes('S2');
  document.getElementById('chkPortalS1').checked = portals.includes('S1');
  syncPortalFilterLabel();

  document.getElementById('filtroUniversal').value = p.query || '';
  document.getElementById('selDepto').value = p.depto || '';
  onDepartamentoChange();

  if (p.depto && p.ciudad) {
    const selCiudad = document.getElementById('selCiudadDepto');
    if (selCiudad) {
      const existe = Array.from(selCiudad.options).some(o => o.value === p.ciudad);
      if (existe) {
        selCiudad.value = p.ciudad;
      } else {
        selCiudad.value = '__MANUAL__';
        onCiudadSelectChange();
        const txtManual = document.getElementById('txtCiudadManual');
        if (txtManual) txtManual.value = p.ciudad;
      }
    }
  } else if (!p.depto && p.ciudad) {
    const txtLibre = document.getElementById('txtCiudadLibre');
    if (txtLibre) txtLibre.value = p.ciudad;
  }

  document.getElementById('filtroEntidad').value = '';
  document.getElementById('filtroModalidad').value = p.modalidad || 'SOLO_OFERTABLES';
  document.getElementById('filtroTipo').value = p.tipo || '';
  document.getElementById('filtroUnspsc').value = p.unspsc || '';
  document.getElementById('filtroMinPrice').value = p.minPrice || '';
  document.getElementById('filtroMaxPrice').value = p.maxPrice || '';
  document.getElementById('filtroFecha').value = p.fecha || '30';

  renderizarBarraPresets();
  if (vistaActual !== 'todos') switchView('todos');
  nuevaConsulta();
}

async function toggleFijarPreset(id) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  presetsList = presetsList.map(p => ({ ...p, fija: p.id === id ? !p.fija : false }));
  try {
    await Promise.all(presetsList.map(p => window.FirebaseBridge.saveSearchProfile(uid, p)));
    renderizarBarraPresets();
    renderizarPerfiles();
    renderizarFlyouts();
  } catch (_) {
    showToast('No se pudo actualizar el perfil fijo.', 'error');
  }
}

async function eliminarPreset(id) {
  const uid = await ensureSignedIn();
  if (!uid) return;
  presetsList = presetsList.filter(p => p.id !== id);
  if (perfilActivoId === id) {
    perfilActivoId = null;
    document.getElementById('lblActiveProfile').textContent = 'Todos los contratos';
  }
  try {
    await window.FirebaseBridge.deleteSearchProfile(uid, id);
    renderizarBarraPresets();
    renderizarPerfiles();
    renderizarFlyouts();
    showToast('Perfil eliminado.');
  } catch (_) {
    showToast('No se pudo eliminar el perfil.', 'error');
  }
}

async function restaurarPresetsDefecto() {
  const uid = await ensureSignedIn();
  if (!uid) return;
  presetsList = DEFAULT_PRESETS.map(p => ({ ...p }));
  try {
    await Promise.all(presetsList.map(p => window.FirebaseBridge.saveSearchProfile(uid, p)));
    renderizarBarraPresets();
    renderizarPerfiles();
    renderizarFlyouts();
    showToast('Perfiles de ejemplo restaurados.');
  } catch (_) {
    showToast('No se pudieron restaurar los perfiles.', 'error');
  }
}

function renderizarPerfiles() {
  const grid = document.getElementById('gridPerfiles');
  if (!grid) return;
  if (presetsList.length === 0) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;"><h3>No tienes perfiles configurados</h3><button type="button" class="btn btn-primary" onclick="iniciarNuevoPerfilWizard()">+ Crear mi primer perfil</button></div>`;
    return;
  }

  grid.innerHTML = presetsList.map(p => {
    const tags = [];
    tags.push((p.portals || ['S2', 'S1']).join(' + '));
    tags.push(p.depto ? (p.ciudad ? `${p.ciudad}, ${p.depto}` : p.depto) : (p.ciudad || 'Colombia'));
    if (p.unspsc) tags.push(`UNSPSC: ${p.unspsc}`);
    if (p.query) tags.push(`"${p.query}"`);
    if (p.tipo) tags.push(p.tipo);
    if (p.minPrice || p.maxPrice) tags.push(`${p.minPrice ? formatearDineroCompacto(p.minPrice) : '$0'} – ${p.maxPrice ? formatearDineroCompacto(p.maxPrice) : '∞'}`);

    return `
      <div class="box-card ${p.fija ? 'pinned' : ''}">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
            <h3 style="margin:0; font-size:0.98rem; color:var(--sage-900);">${escapeHtml(p.nombre)}</h3>
            ${p.fija ? '<span class="tag tag-green">📌 Fija</span>' : ''}
          </div>
          ${p.descripcion ? `<p style="margin:6px 0 0; font-size:0.8rem; color:var(--text-muted);">${escapeHtml(p.descripcion)}</p>` : ''}
          <div class="tag-list">
            ${tags.map(t => `<span class="tag">${escapeHtml(t)}</span>`).join('')}
          </div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap; padding-top:10px; border-top:1px solid var(--border);">
          <button type="button" class="btn btn-primary btn-sm" onclick="aplicarPresetPorId('${escapeAttr(p.id)}')">▶ Ver procesos</button>
          <button type="button" class="btn btn-sm" onclick="editarPerfilWizard('${escapeAttr(p.id)}')">✎ Editar</button>
          <button type="button" class="btn btn-sm" onclick="toggleFijarPreset('${escapeAttr(p.id)}')">${p.fija ? 'Quitar fija' : '📌 Fijar'}</button>
          <button type="button" class="btn btn-danger btn-sm" onclick="eliminarPreset('${escapeAttr(p.id)}')">Eliminar</button>
        </div>
      </div>
    `;
  }).join('');
}

/* ==========================================================================
   SELECTORES GEOGRÁFICOS, PAGINACIÓN, MÉTRICAS Y CONTADORES
   ========================================================================== */
function onDepartamentoChange() {
  const depto = document.getElementById('selDepto').value;
  const contenedor = document.getElementById('contenedorCiudad');
  if (!depto) {
    contenedor.innerHTML = `<input type="text" id="txtCiudadLibre" list="dlCiudadesPrincipales" placeholder="Cualquier municipio">`;
  } else {
    const municipios = MUNICIPIOS_POR_DEPTO[depto] || ["Todos los municipios"];
    let options = municipios.map(m => m.startsWith("Todos los")
      ? `<option value="" selected>${escapeHtml(m)}</option>`
      : `<option value="${escapeAttr(m)}">${escapeHtml(m)}</option>`
    ).join('');
    options += `<option value="__MANUAL__">✍️ Escribir otro municipio...</option>`;
    contenedor.innerHTML = `<select id="selCiudadDepto" onchange="onCiudadSelectChange()">${options}</select>`;
  }
}

function onCiudadSelectChange() {
  const sel = document.getElementById('selCiudadDepto');
  if (sel && sel.value === '__MANUAL__') {
    document.getElementById('contenedorCiudad').innerHTML = `<input type="text" id="txtCiudadManual" placeholder="Escribe el municipio...">`;
  }
}

function obtenerMunicipioSeleccionado() {
  const selCiudad = document.getElementById('selCiudadDepto');
  if (selCiudad) return selCiudad.value.trim();
  const txtManual = document.getElementById('txtCiudadManual');
  if (txtManual) return txtManual.value.trim();
  const txtLibre = document.getElementById('txtCiudadLibre');
  if (txtLibre) return txtLibre.value.trim();
  return '';
}

function limpiarFiltros() {
  perfilActivoId = null;
  document.getElementById('lblActiveProfile').textContent = 'Todos los contratos';
  document.getElementById('chkPortalS2').checked = true;
  document.getElementById('chkPortalS1').checked = true;
  syncPortalFilterLabel();
  document.getElementById('filtroUniversal').value = '';
  document.getElementById('selDepto').value = '';
  onDepartamentoChange();
  document.getElementById('filtroEntidad').value = '';
  document.getElementById('filtroModalidad').value = 'SOLO_OFERTABLES';
  document.getElementById('filtroTipo').value = '';
  document.getElementById('filtroUnspsc').value = '';
  document.getElementById('filtroMinPrice').value = '';
  document.getElementById('filtroMaxPrice').value = '';
  document.getElementById('filtroFecha').value = '30';
  document.getElementById('viewFilterMode').value = 'all';
  clearColFilters(false);
  renderizarBarraPresets();
  nuevaConsulta();
}

function clearColFilters(rerender = true) {
  document.querySelectorAll('.col-filter').forEach(el => { el.value = ''; });
  if (rerender) renderizarVistaPrincipal();
}

function nuevaConsulta() {
  paginaActual = 0;
  ejecutarConsulta();
}

function irAPagina(pag) {
  paginaActual = Math.max(0, pag);
  ejecutarConsulta();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function cambiarPagina(delta) {
  if (paginaActual + delta < 0) return;
  paginaActual += delta;
  ejecutarConsulta();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function actualizarPaginacion(cantidadRecibida, limit) {
  const inicio = cantidadRecibida === 0 ? 0 : (paginaActual * limit + 1);
  const fin = paginaActual * limit + cantidadRecibida;
  document.getElementById('lblPagina').textContent = cantidadRecibida > 0 ? `${inicio}–${fin} (Pág. ${paginaActual + 1})` : `Pág. ${paginaActual + 1}`;
  document.getElementById('btnFirstPage').disabled = paginaActual === 0;
  document.getElementById('btnPrevPage').disabled = paginaActual === 0;
  document.getElementById('btnNextPage').disabled = cantidadRecibida < Math.min(limit, 10);
}

function actualizarMetricasExplorador(data) {
  const countEl = document.getElementById('metricCount');
  const splitEl = document.getElementById('metricPortalSplit');
  const totalEl = document.getElementById('metricTotal');
  const avgEl   = document.getElementById('metricAvg');

  if (!data || data.length === 0) {
    countEl.textContent = '0';
    if (splitEl) splitEl.textContent = '';
    totalEl.textContent = '$ 0';
    avgEl.textContent = '$ 0';
    return;
  }

  let suma = 0, conPrecio = 0, cS2 = 0, cS1 = 0;
  data.forEach(d => {
    if ((d._portal || 'S2') === 'S1') cS1++; else cS2++;
    const val = parseFloat(d.precio_base);
    if (!isNaN(val) && val > 0) { suma += val; conPrecio++; }
  });

  countEl.textContent = data.length;
  if (splitEl) splitEl.textContent = `(S2: ${cS2} · S1: ${cS1})`;
  totalEl.textContent = formatearDineroCompacto(suma);
  avgEl.textContent = formatearDineroCompacto(conPrecio > 0 ? suma / conPrecio : 0);
}

function actualizarContadores() {
  document.getElementById('badgeSeguimientos').textContent = Object.keys(guardadosMap).length;
  document.getElementById('badgePapelera').textContent = Object.keys(trashMap).length;

  const alertas = obtenerAlertasActivas();
  const badgeNotif = document.getElementById('badgeNotif');
  if (badgeNotif) {
    badgeNotif.textContent = alertas.length;
    badgeNotif.classList.toggle('visible', alertas.length > 0);
  }
}

/* ==========================================================================
   COMPARTIR, AJUSTES DE USUARIO, CSV Y RESPALDO JSON
   ========================================================================== */
function compartirProceso(item) {
  const url = extraerEnlace(item);
  const texto = `[${item._portal || 'S2'}] ${item.referencia_del_proceso} | ${item.entidad}\nObjeto: ${item.nombre_del_procedimiento}\nCuantía: ${formatearDinero(item.precio_base)}\nEnlace: ${url}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(texto).then(() => {
      showToast(`Resumen y enlace copiados (${item.referencia_del_proceso}).`);
    }).catch(() => showToast('No se pudo copiar al portapapeles.', 'warn'));
  } else {
    showToast(`Referencia: ${item.referencia_del_proceso}`);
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
  const av  = document.getElementById('userAvatarInitials');
  const btn = document.getElementById('btnCuentaTopbar');
  if (lbl) lbl.textContent = nombre;
  if (av) av.textContent = initials;
  if (btn) btn.title = signedIn ? nombre : 'Ingresar con Google';

  const cardOut = document.getElementById('accountCardSignedOut');
  const cardIn  = document.getElementById('accountCardSignedIn');
  const accName = document.getElementById('accountDisplayName');
  const accAv   = document.getElementById('accountAvatarInitials');
  if (cardOut) cardOut.style.display = signedIn ? 'none' : 'flex';
  if (cardIn) cardIn.style.display = signedIn ? 'flex' : 'none';
  if (accName) accName.textContent = nombre;
  if (accAv) accAv.textContent = initials;
}

function cargarAjustesEnFormulario() {
  aplicarDatosUsuarioUI();
}

function exportarCSV(origen) {
  const fuente = origen === 'explorador' ? obtenerDatosFiltradosPorColumna() : Object.values(guardadosMap);
  if (fuente.length === 0) {
    showToast('No hay datos para exportar.', 'warn');
    return;
  }
  const headers = ['Portal', 'ID', 'Referencia', 'Entidad', 'Departamento', 'Municipio', 'Objeto', 'Modalidad', 'Tipo_Contrato', 'Estado', 'UNSPSC', 'Cuantia_COP', 'Fecha_Publicacion', 'Fecha_Cierre', 'Contratista', 'Carpeta', 'Etapa_Seguimiento', 'Notas', 'Enlace_Oficial'];
  const q = s => `"${String(s || '').replace(/"/g, '""')}"`;
  const filas = fuente.map(r => [
    q(r._portal || 'S2'),
    q(r.id_del_proceso),
    q(r.referencia_del_proceso),
    q(r.entidad),
    q(r.departamento_entidad),
    q(r.ciudad_entidad),
    q(r.nombre_del_procedimiento),
    q(r.modalidad_de_contratacion),
    q(r.tipo_de_contrato),
    q(r.fase),
    q(r.codigo_principal_de_categoria),
    r.precio_base || 0,
    q(r.fecha_de_publicacion_del),
    q(r.fecha_de_recepcion_de),
    q(r.contratista),
    q(r._carpeta),
    q(r._estadoSeguimiento),
    q(r._notaSeguimiento),
    q(extraerEnlace(r))
  ]);

  const csvContent = '\uFEFF' + [headers.join(';'), ...filas.map(e => e.join(';'))].join('\r\n');
  descargarArchivo(csvContent, `SECOP_${origen}_${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8;');
  showToast(`Archivo CSV exportado (${fuente.length} registros).`);
}

function exportarRespaldoJSON() {
  const payload = {
    version: 3,
    fecha: new Date().toISOString(),
    guardados: guardadosMap,
    favoritos: starredMap,
    papelera: trashMap,
    carpetas: carpetasList,
    perfiles: presetsList
  };
  descargarArchivo(JSON.stringify(payload, null, 2), `Respaldo_SECOP_Licitaciones_${new Date().toISOString().slice(0, 10)}.json`, 'application/json');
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
      const data = JSON.parse(e.target.result);
      const writes = [];
      if (data.guardados && typeof data.guardados === 'object') {
        Object.entries(data.guardados).forEach(([k, v]) => {
          guardadosMap[k] = v;
          writes.push(window.FirebaseBridge.saveTrackedProcess(uid, k, v));
        });
      }
      if (data.favoritos && typeof data.favoritos === 'object') {
        starredMap = { ...starredMap, ...data.favoritos };
      }
      if (data.papelera && typeof data.papelera === 'object') {
        Object.entries(data.papelera).forEach(([k, v]) => {
          trashMap[k] = v;
          writes.push(window.FirebaseBridge.saveTrashedProcess(uid, k, v));
        });
      }
      if (Array.isArray(data.carpetas)) {
        carpetasList = Array.from(new Set([...carpetasList, ...data.carpetas]));
      }
      writes.push(window.FirebaseBridge.saveMetaState(uid, carpetasList, Object.keys(starredMap)));
      if (Array.isArray(data.perfiles)) {
        presetsList = data.perfiles;
        presetsList.forEach(p => writes.push(window.FirebaseBridge.saveSearchProfile(uid, p)));
      }
      await Promise.all(writes);
      refrescarTodasLasVistas();
      showToast('Respaldo restaurado en tu cuenta.');
    } catch (_) {
      showToast('El archivo seleccionado no es un respaldo JSON válido.', 'error');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

function descargarArchivo(contenido, nombre, mime) {
  const blob = new Blob([contenido], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
