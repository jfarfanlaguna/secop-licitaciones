/* ==========================================================================
   js/site-config.js — Configuración comercial, legales y Panel de Administración
   - Defaults seguros + sincronización desde Firestore /siteConfig/public con caché TTL
   - Validación explícita con errores visibles (sin clamping ni descartes silenciosos)
   - Modal lector de Política de Privacidad, Términos y Condiciones y Política de Cookies
   - Efecto interactivo 3D con throttle via requestAnimationFrame
     (excepción dinámica documentada: transform / --mx / --my según puntero)
   ========================================================================== */

import { el, formatCop, EMAIL_REGEX, POLICY_VERSION } from './security.js?v=20';

export const DEFAULT_SITE_CONFIG = Object.freeze({
  brandName: 'LiciDesk',
  heroTitle: 'Licitaciones de Colombia, *bajo control*',
  heroSubtitle:
    'Búsqueda y seguimiento en SECOP 1 y 2 para PYMEs, consultores y personas naturales.',
  monthlyPrice: 9900,
  annualMonthsCharged: 10,
  contactEmail: 'lakendew@gmail.com',
  aboutTitle: 'Sobre LiciDesk',
  aboutText:
    'LiciDesk ayuda a PYMEs, consultores y personas naturales en Colombia a buscar y gestionar licitaciones de SECOP 1 y SECOP 2 de forma ágil, clara y segura.',
  stat1Value: 'SECOP 1 + 2',
  stat1Label: 'Portales oficiales unificados',
  stat2Value: '50 / pág.',
  stat2Label: 'Consulta ágil y detallada',
  stat3Value: '100% Privado',
  stat3Label: 'Seguimiento aislado por usuario',
  stat4Value: '24/7',
  stat4Label: 'Acceso desde computador o celular',
  privacyPolicy: `POLÍTICA DE PRIVACIDAD Y TRATAMIENTO DE DATOS PERSONALES

Versión: v${POLICY_VERSION}

1. Responsable del tratamiento y marco legal
LiciDesk actúa como responsable del tratamiento de los datos personales recolectados a través de esta plataforma, en cumplimiento de la Ley 1581 de 2012, el Decreto 1377 de 2013 y el Decreto 1074 de 2015 de la República de Colombia. La identificación del titular del servicio y el canal oficial de atención se encuentran publicados en la sección "Sobre LiciDesk" y en el correo de contacto configurado en la plataforma.

2. Datos recolectados (sin datos sensibles)
Al iniciar sesión mediante Google, la plataforma recibe únicamente el identificador técnico de cuenta y el nombre visible asociado a tu perfil de Google. Adicionalmente, almacena de forma privada y aislada los perfiles de búsqueda, procesos en seguimiento, notas, recordatorios, listas de chequeo y papelera que tú mismo registres. La plataforma no solicita ni trata datos sensibles (salud, biometría, orientación política o religiosa) ni datos de menores de edad.

3. Finalidades del tratamiento
Tus datos se utilizan exclusivamente para:
- Autenticar tu acceso mediante Google y gestionar el control de sesión única por dispositivo.
- Almacenar, sincronizar y respaldar tus perfiles de búsqueda, seguimientos y papelera en Cloud Firestore.
- Atender consultas, reclamos, soporte técnico y, cuando se habiliten planes pagos, gestionar la facturación y el estado de tu suscripción.

4. Transferencia y transmisión internacional de datos
Para operar el servicio, los datos se alojan y procesan en infraestructura en la nube de Google Firebase / Google Cloud y en el proveedor de alojamiento web estático bajo estándares internacionales de cifrado en tránsito y en reposo. No vendemos, alquilamos ni compartimos tu información personal con terceros con fines publicitarios.

5. Derechos de los titulares, canal PQRS y plazos legales
Como titular puedes conocer, actualizar, rectificar, suprimir tus datos y revocar la autorización otorgada escribiendo al correo de contacto publicado en la plataforma. Las consultas serán atendidas en un plazo máximo de diez (10) días hábiles y los reclamos en un plazo máximo de quince (15) días hábiles, prorrogables únicamente conforme a los términos previstos en la Ley 1581 de 2012.

6. Eliminación total de cuenta y datos
Puedes solicitar la supresión definitiva de tu cuenta y de todos los registros asociados en Firestore enviando una solicitud desde tu correo registrado al canal de contacto publicado en la plataforma. Una vez verificada tu identidad, procederemos a eliminar tus datos dentro del plazo legal y te enviaremos confirmación.

7. Autoridad de control
Si consideras que tus derechos de protección de datos personales no han sido atendidos adecuadamente tras agotar el reclamo directo ante la plataforma, puedes acudir ante la Superintendencia de Industria y Comercio (https://www.sic.gov.co).`,

  termsConditions: `TÉRMINOS Y CONDICIONES DE USO

Versión: v${POLICY_VERSION}

1. Aceptación electrónica y marco normativo
Al ingresar y utilizar LiciDesk aceptas estos Términos y Condiciones con plena validez jurídica conforme a la Ley 527 de 1999 (comercio electrónico y mensajes de datos), la Ley 1480 de 2011 (Estatuto del Consumidor), la Ley 1712 de 2014 (transparencia y acceso a la información pública), la Ley 23 de 1982 (derechos de autor) y la Ley 1273 de 2009 (protección de la información y de los datos).

2. Plataforma independiente (sin afiliación estatal) y atribución de datos
LiciDesk es una plataforma privada e independiente; NO está afiliada, patrocinada ni avalada por Colombia Compra Eficiente, SECOP ni ninguna entidad estatal de Colombia. La información de procesos contractuales se consulta directamente desde el portal oficial de Datos Abiertos de Colombia (https://www.datos.gov.co — SECOP 1 y SECOP 2). Todas las marcas, siglas y nombres de entidades públicas pertenecen a sus respectivos titulares.

3. Alcance informativo y responsabilidad sobre plazos
Esta plataforma es una herramienta de apoyo para consulta y organización sujeta a la disponibilidad, integridad y eventuales demoras de actualización de https://www.datos.gov.co. Es responsabilidad exclusiva del usuario verificar pliegos definitivos, adendas, cronogramas, cierres y requisitos habilitantes directamente en el portal oficial de SECOP antes de preparar o radicar cualquier oferta.

4. Elegibilidad y cuenta de acceso
El servicio está dirigido exclusivamente a personas naturales mayores de 18 años o personas jurídicas con capacidad legal en Colombia. El acceso mediante cuenta de Google es personal, intransferible y opera bajo control de sesión única por dispositivo.

5. Uso aceptable, seguridad y propiedad intelectual
Todos los derechos sobre el diseño, interfaz, código fuente y estructura de LiciDesk están reservados (Ley 23 de 1982). Conforme a la Ley 1273 de 2009, queda prohibido el scraping abusivo, la ingeniería inversa con fines maliciosos, el uso automatizado no autorizado, la suplantación o cualquier intento de vulnerar la seguridad o acceder a datos de otros usuarios.

6. Condiciones comerciales, cancelación, retracto y reversión del pago
Actualmente la plataforma se encuentra en fase de acceso sin cobros activos. Cuando se habiliten planes de suscripción pagos, los precios se informarán siempre en pesos colombianos (COP) indicando los impuestos aplicables y su periodicidad (mensual o anual), sin cláusulas de permanencia mínima y con cancelación disponible en cualquier momento para el siguiente periodo. De conformidad con los artículos 47, 50 y 51 de la Ley 1480 de 2011 y el Decreto 587 de 2016, los consumidores contarán con derecho de retracto dentro de los cinco (5) días hábiles siguientes a la compra (sujeto a las excepciones legales aplicables) y con el procedimiento de reversión del pago electrónico cuando proceda.

7. Atención al usuario y autoridad de protección al consumidor
Para soporte, peticiones, quejas o reclamos (PQR), comunícate a través del correo de contacto publicado en la plataforma. Para información sobre tus derechos como consumidor en Colombia, puedes consultar el portal de la Superintendencia de Industria y Comercio en https://www.sic.gov.co.`,

  cookiesPolicy: `POLÍTICA DE COOKIES Y ALMACENAMIENTO LOCAL

Versión: v${POLICY_VERSION}

1. Almacenamiento técnico estrictamente necesario
LiciDesk utiliza únicamente mecanismos técnicos esenciales del navegador para funcionar de manera segura y rápida:
- localStorage: guarda preferencias de interfaz (tema visual y vista Tabla o Tarjetas), registro de aceptación de políticas vigentes, fecha del último respaldo JSON exportado, caché breve de textos de portada e indicadores técnicos de sesión única por dispositivo.
- IndexedDB y almacenamiento técnico de Firebase: mantiene la sesión autenticada con Google (Firebase Authentication), la caché offline de tus registros en Cloud Firestore y la caché temporal de consultas públicas a Datos Abiertos (con expiración y revalidación en segundo plano).

2. Sin cookies publicitarias ni rastreo invasivo
Actualmente esta plataforma NO utiliza cookies publicitarias, píxeles de seguimiento de redes de anuncios ni rastreadores de analítica invasiva de terceros.

3. Cómo gestionar o borrar los datos del sitio
Puedes cerrar sesión desde "Mi cuenta" o eliminar cookies, localStorage e IndexedDB en cualquier momento desde la configuración de privacidad de tu navegador (Borrar datos de navegación / Datos del sitio). Ten en cuenta que bloquear el almacenamiento técnico esencial impedirá iniciar sesión con Google.`
});

const ADMIN_FIELD_IDS = [
  'admBrandName', 'admHeroTitle', 'admHeroSubtitle',
  'admMonthlyPrice', 'admAnnualMonths', 'admContactEmail',
  'admAboutTitle', 'admAboutText',
  'admStat1Val', 'admStat1Lbl', 'admStat2Val', 'admStat2Lbl',
  'admStat3Val', 'admStat3Lbl', 'admStat4Val', 'admStat4Lbl',
  'admPrivacyPolicy', 'admTermsConditions', 'admCookiesPolicy',
  'admExtraEmails'
];

let currentConfig = { ...DEFAULT_SITE_CONFIG };
let currentAdminEmails = [];
let onConfigUpdatedCallbacks = [];
let initialAdminSnapshot = '';

export function getSiteConfig() {
  return currentConfig;
}

export function onSiteConfigChange(fn) {
  onConfigUpdatedCallbacks.push(fn);
}

export function mergeSiteConfig(remote) {
  if (!remote || typeof remote !== 'object') {
    currentConfig = { ...DEFAULT_SITE_CONFIG };
  } else {
    const monthly = Number(remote.monthlyPrice);
    const months = Number(remote.annualMonthsCharged);
    currentConfig = {
      ...DEFAULT_SITE_CONFIG,
      ...remote,
      monthlyPrice: Number.isFinite(monthly) && monthly >= 0 ? Math.round(monthly) : DEFAULT_SITE_CONFIG.monthlyPrice,
      annualMonthsCharged: Number.isFinite(months) && months >= 1 && months <= 12 ? Math.round(months) : DEFAULT_SITE_CONFIG.annualMonthsCharged
    };
  }
  applySiteConfigToDOM(currentConfig);
  onConfigUpdatedCallbacks.forEach(fn => {
    try { fn(currentConfig); } catch { /* noop */ }
  });
}

export function setCurrentAdminEmails(emails) {
  currentAdminEmails = Array.isArray(emails) ? emails : [];
  const input = document.getElementById('admExtraEmails');
  if (input) input.value = currentAdminEmails.join(', ');
}

function renderEditorialHeroTitle(node, rawText) {
  if (!node) return;
  const text = String(rawText == null ? '' : rawText).trim();
  node.textContent = '';
  if (!text) return;

  if (/\*[^*]+\*/.test(text)) {
    const parts = text.split(/(\*[^*]+\*)/g);
    parts.forEach(part => {
      if (!part) return;
      if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
        node.appendChild(el('em', { text: part.slice(1, -1) }));
      } else {
        node.appendChild(document.createTextNode(part));
      }
    });
    return;
  }

  const words = text.split(/\s+/);
  if (words.length >= 4) {
    const lead = words.slice(0, -2).join(' ') + ' ';
    const accent = words.slice(-2).join(' ');
    node.appendChild(document.createTextNode(lead));
    node.appendChild(el('em', { text: accent }));
  } else {
    node.textContent = text;
  }
}

export function applySiteConfigToDOM(cfg = currentConfig) {
  const setText = (id, text) => {
    const node = document.getElementById(id);
    if (node) node.textContent = String(text == null ? '' : text);
  };

  setText('landingBrandName', cfg.brandName);
  setText('landingFooterBrand', cfg.brandName);
  setText('appFooterBrand', cfg.brandName);
  renderEditorialHeroTitle(document.getElementById('landingHeroTitle'), cfg.heroTitle);
  setText('landingHeroSubtitle', cfg.heroSubtitle);

  setText('stat1Value', cfg.stat1Value);
  setText('stat1Label', cfg.stat1Label);
  setText('stat2Value', cfg.stat2Value);
  setText('stat2Label', cfg.stat2Label);
  setText('stat3Value', cfg.stat3Value);
  setText('stat3Label', cfg.stat3Label);
  setText('stat4Value', cfg.stat4Value);
  setText('stat4Label', cfg.stat4Label);

  setText('landingAboutTitle', cfg.aboutTitle);
  setText('landingAboutText', cfg.aboutText);

  // Fix FASE 1.4: validar correo con regex y NO codificar `@` en mailto: (solo codificar subject)
  const candidateEmail = String(cfg.contactEmail || '').trim();
  const safeEmail = EMAIL_REGEX.test(candidateEmail) ? candidateEmail : DEFAULT_SITE_CONFIG.contactEmail;
  const mailHref = `mailto:${safeEmail}?subject=${encodeURIComponent(`Información sobre suscripción — ${cfg.brandName}`)}`;

  const mailLinks = [
    document.getElementById('landingContactEmailLink'),
    document.getElementById('landingPricingContactLink')
  ];
  mailLinks.forEach(a => {
    if (!a) return;
    a.setAttribute('href', mailHref);
    if (a.id === 'landingContactEmailLink') a.textContent = safeEmail;
    if (a.id === 'landingPricingContactLink') a.textContent = `¿Dudas o facturación? Escríbenos a ${safeEmail}`;
  });

  renderPricingDisplay(cfg);
}

let billingPeriod = 'monthly'; // 'monthly' | 'annual'

export function setBillingPeriod(period) {
  billingPeriod = period === 'annual' ? 'annual' : 'monthly';
  const btnM = document.getElementById('btnPlanMonthly');
  const btnA = document.getElementById('btnPlanAnnual');
  if (btnM) {
    btnM.classList.toggle('is-active', billingPeriod === 'monthly');
    btnM.setAttribute('aria-pressed', String(billingPeriod === 'monthly'));
  }
  if (btnA) {
    btnA.classList.toggle('is-active', billingPeriod === 'annual');
    btnA.setAttribute('aria-pressed', String(billingPeriod === 'annual'));
  }
  renderPricingDisplay(currentConfig);
}

function renderPricingDisplay(cfg) {
  // Fix FASE 1.4: respetar monthlyPrice === 0 usando Number.isFinite
  const rawMonthly = Number(cfg.monthlyPrice);
  const monthly = Number.isFinite(rawMonthly) && rawMonthly >= 0 ? Math.round(rawMonthly) : DEFAULT_SITE_CONFIG.monthlyPrice;
  const rawMonths = Number(cfg.annualMonthsCharged);
  const chargedMonths = Number.isFinite(rawMonths) && rawMonths >= 1 && rawMonths <= 12
    ? Math.round(rawMonths)
    : DEFAULT_SITE_CONFIG.annualMonthsCharged;

  const freeMonths = 12 - chargedMonths;
  const annualTotal = monthly * chargedMonths;
  const annualRegular = monthly * 12;
  const annualSavings = annualRegular - annualTotal;
  const effectiveMonthly = Math.round(annualTotal / 12);

  const priceEl = document.getElementById('pricingMainAmount');
  const periodEl = document.getElementById('pricingMainPeriod');
  const subEl = document.getElementById('pricingSubNote');
  const badgeEl = document.getElementById('pricingSaveBadge');

  if (badgeEl) {
    badgeEl.textContent = freeMonths > 0
      ? `Ahorra ${freeMonths} ${freeMonths === 1 ? 'mes' : 'meses'} (pagas ${chargedMonths} de 12)`
      : 'Pago único anual';
  }

  if (billingPeriod === 'monthly') {
    if (priceEl) priceEl.textContent = formatCop(monthly);
    if (periodEl) periodEl.textContent = 'COP / mes';
    if (subEl) {
      subEl.textContent = freeMonths > 0
        ? `O elige el plan anual por ${formatCop(annualTotal)}/año (solo ${chargedMonths} meses en un solo pago y ahorras ${formatCop(annualSavings)}).`
        : `Plan anual disponible por ${formatCop(annualTotal)}/año.`;
    }
  } else {
    if (priceEl) priceEl.textContent = formatCop(annualTotal);
    if (periodEl) periodEl.textContent = 'COP / año';
    if (subEl) {
      subEl.textContent = freeMonths > 0
        ? `Equivale a ${formatCop(effectiveMonthly)}/mes · Pagas ${chargedMonths} meses en vez de 12 (ahorras ${formatCop(annualSavings)}).`
        : `Pago único anual equivalente a ${formatCop(effectiveMonthly)}/mes.`;
    }
  }
}

/* ==========================================================================
   MODALES LEGALES (PRIVACIDAD, TÉRMINOS Y COOKIES)
   ========================================================================== */
export function openLegalModal(type) {
  const dialog = document.getElementById('legalModal');
  const titleEl = document.getElementById('legalModalTitle');
  const bodyEl = document.getElementById('legalModalBody');
  if (!dialog || !titleEl || !bodyEl) return;

  const map = {
    about: { title: currentConfig.aboutTitle || 'Sobre LiciDesk', text: currentConfig.aboutText },
    privacy: { title: 'Política de privacidad', text: currentConfig.privacyPolicy },
    terms: { title: 'Términos y condiciones', text: currentConfig.termsConditions },
    cookies: { title: 'Política de cookies', text: currentConfig.cookiesPolicy }
  };
  const chosen = map[type] || map.terms;
  titleEl.textContent = chosen.title;
  bodyEl.textContent = '';

  const paragraphs = String(chosen.text || '').split(/\n{2,}/);
  const frag = document.createDocumentFragment();
  paragraphs.forEach(p => {
    const trimmed = p.trim();
    if (!trimmed) return;
    frag.appendChild(el('p', { className: 'legal-paragraph', text: trimmed }));
  });
  if (type === 'about') {
    const candidateEmail = String(currentConfig.contactEmail || '').trim();
    const safeEmail = EMAIL_REGEX.test(candidateEmail) ? candidateEmail : DEFAULT_SITE_CONFIG.contactEmail;
    frag.appendChild(
      el('div', { className: 'legal-official-links' },
        el('a', {
          href: `mailto:${safeEmail}?subject=${encodeURIComponent(`Contacto — ${currentConfig.brandName || 'LiciDesk'}`)}`,
          className: 'btn btn-sm btn-outline-green',
          text: `Contacto: ${safeEmail}`
        })
      )
    );
  }
  if (type === 'privacy' || type === 'terms') {
    frag.appendChild(
      el('div', { className: 'legal-official-links' },
        el('a', {
          href: 'https://www.sic.gov.co',
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'btn btn-sm',
          text: 'Portal Superintendencia de Industria y Comercio (SIC) ↗'
        }),
        el('a', {
          href: 'https://www.datos.gov.co',
          target: '_blank',
          rel: 'noopener noreferrer',
          className: 'btn btn-sm',
          text: 'Portal Datos Abiertos Colombia ↗'
        })
      )
    );
  }
  bodyEl.appendChild(frag);
  dialog.showModal();
}

/* ==========================================================================
   PANEL DE ADMINISTRACIÓN (VALIDACIÓN EXPLÍCITA + DETECCIÓN DE CAMBIOS)
   ========================================================================== */
function captureAdminFormSnapshot() {
  return JSON.stringify(ADMIN_FIELD_IDS.map(id => document.getElementById(id)?.value || ''));
}

export function isAdminFormDirty() {
  return initialAdminSnapshot !== '' && captureAdminFormSnapshot() !== initialAdminSnapshot;
}

export function resetAdminDirtyState() {
  initialAdminSnapshot = captureAdminFormSnapshot();
}

export function clearAdminFormErrors() {
  const box = document.getElementById('adminFormErrors');
  if (!box) return;
  box.textContent = '';
  box.hidden = true;
}

export function renderAdminFormErrors(errors) {
  const box = document.getElementById('adminFormErrors');
  if (!box) return;
  box.textContent = '';
  if (!Array.isArray(errors) || errors.length === 0) {
    box.hidden = true;
    return;
  }
  box.appendChild(el('strong', { text: 'Revisa los siguientes campos antes de guardar:' }));
  const ul = el('ul', null, ...errors.map(msg => el('li', { text: msg })));
  box.appendChild(ul);
  box.hidden = false;
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

export function populateAdminForm(cfg = currentConfig) {
  clearAdminFormErrors();
  const setVal = (id, val) => {
    const node = document.getElementById(id);
    if (node) node.value = val == null ? '' : String(val);
  };
  setVal('admBrandName', cfg.brandName);
  setVal('admHeroTitle', cfg.heroTitle);
  setVal('admHeroSubtitle', cfg.heroSubtitle);
  setVal('admMonthlyPrice', cfg.monthlyPrice);
  setVal('admAnnualMonths', cfg.annualMonthsCharged);
  setVal('admContactEmail', cfg.contactEmail);
  setVal('admAboutTitle', cfg.aboutTitle);
  setVal('admAboutText', cfg.aboutText);
  setVal('admStat1Val', cfg.stat1Value);
  setVal('admStat1Lbl', cfg.stat1Label);
  setVal('admStat2Val', cfg.stat2Value);
  setVal('admStat2Lbl', cfg.stat2Label);
  setVal('admStat3Val', cfg.stat3Value);
  setVal('admStat3Lbl', cfg.stat3Label);
  setVal('admStat4Val', cfg.stat4Value);
  setVal('admStat4Lbl', cfg.stat4Label);
  setVal('admPrivacyPolicy', cfg.privacyPolicy);
  setVal('admTermsConditions', cfg.termsConditions);
  setVal('admCookiesPolicy', cfg.cookiesPolicy);
  setVal('admExtraEmails', currentAdminEmails.join(', '));
  updateAdminAnnualPreview();
  resetAdminDirtyState();
}

export function updateAdminAnnualPreview() {
  const preview = document.getElementById('admAnnualPreview');
  if (!preview) return;
  const rawM = (document.getElementById('admMonthlyPrice')?.value || '').trim();
  const rawMonths = (document.getElementById('admAnnualMonths')?.value || '').trim();
  const m = Number(rawM);
  const months = Number(rawMonths);

  if (rawM === '' || !Number.isFinite(m) || m < 0 || m > 10000000) {
    preview.textContent = 'Ingresa un precio mensual válido entre 0 y 10.000.000 COP.';
    return;
  }
  if (rawMonths === '' || !Number.isInteger(months) || months < 1 || months > 12) {
    preview.textContent = 'Ingresa un número entero de meses anuales entre 1 y 12.';
    return;
  }
  const total = Math.round(m) * months;
  const save = Math.round(m) * (12 - months);
  preview.textContent = `Plan anual calculado: ${formatCop(total)} / año (ahorro de ${formatCop(save)} · ${12 - months} meses gratis).`;
}

/**
 * Lee y valida explícitamente todos los campos del panel de administración.
 * No convierte vacíos a 0 ni aplica clamping o truncamiento silencioso.
 */
export function readAdminFormPayload() {
  const val = id => (document.getElementById(id)?.value || '').trim();
  const errors = [];

  const monthlyRaw = val('admMonthlyPrice');
  const monthlyNum = Number(monthlyRaw);
  if (monthlyRaw === '' || !Number.isFinite(monthlyNum) || !Number.isInteger(monthlyNum) || monthlyNum < 0 || monthlyNum > 10000000) {
    errors.push('El precio mensual debe ser un número entero entre 0 y 10.000.000 COP (no puede quedar vacío).');
  }

  const monthsRaw = val('admAnnualMonths');
  const monthsNum = Number(monthsRaw);
  if (monthsRaw === '' || !Number.isInteger(monthsNum) || monthsNum < 1 || monthsNum > 12) {
    errors.push('Los meses cobrados en el plan anual deben ser un entero entre 1 y 12.');
  }

  const contactEmail = val('admContactEmail');
  if (!contactEmail || contactEmail.length > 120 || !EMAIL_REGEX.test(contactEmail)) {
    errors.push('Ingresa un correo de contacto válido (máximo 120 caracteres).');
  }

  const checkRequiredText = (id, label, maxLen) => {
    const v = val(id);
    if (!v) errors.push(`El campo "${label}" es obligatorio.`);
    else if (v.length > maxLen) errors.push(`"${label}" supera el máximo permitido (${v.length}/${maxLen} caracteres).`);
    return v;
  };

  const checkOptionalText = (id, label, maxLen) => {
    const v = val(id);
    if (v.length > maxLen) errors.push(`"${label}" supera el máximo permitido (${v.length}/${maxLen} caracteres).`);
    return v;
  };

  const brandName = checkRequiredText('admBrandName', 'Nombre de la plataforma', 80);
  const heroTitle = checkRequiredText('admHeroTitle', 'Título principal de portada', 180);
  const heroSubtitle = checkRequiredText('admHeroSubtitle', 'Subtítulo de portada', 500);
  const aboutTitle = checkRequiredText('admAboutTitle', 'Título sección Nosotros', 120);
  const aboutText = checkRequiredText('admAboutText', 'Texto sección Nosotros', 3000);
  const privacyPolicy = checkRequiredText('admPrivacyPolicy', 'Política de privacidad', 20000);
  const termsConditions = checkRequiredText('admTermsConditions', 'Términos y condiciones', 20000);
  const cookiesPolicy = checkRequiredText('admCookiesPolicy', 'Política de cookies', 20000);

  const stat1Value = checkOptionalText('admStat1Val', 'Indicador 1 (valor)', 40);
  const stat1Label = checkOptionalText('admStat1Lbl', 'Indicador 1 (etiqueta)', 80);
  const stat2Value = checkOptionalText('admStat2Val', 'Indicador 2 (valor)', 40);
  const stat2Label = checkOptionalText('admStat2Lbl', 'Indicador 2 (etiqueta)', 80);
  const stat3Value = checkOptionalText('admStat3Val', 'Indicador 3 (valor)', 40);
  const stat3Label = checkOptionalText('admStat3Lbl', 'Indicador 3 (etiqueta)', 80);
  const stat4Value = checkOptionalText('admStat4Val', 'Indicador 4 (valor)', 40);
  const stat4Label = checkOptionalText('admStat4Lbl', 'Indicador 4 (etiqueta)', 80);

  const rawExtra = val('admExtraEmails');
  const rawEmailTokens = rawExtra ? rawExtra.split(',').map(s => s.trim()).filter(Boolean) : [];
  const invalidEmails = rawEmailTokens.filter(e => e.length > 120 || !EMAIL_REGEX.test(e));
  if (invalidEmails.length > 0) {
    errors.push(`Correos administradores con formato inválido: ${invalidEmails.join(', ')}.`);
  }
  const uniqueEmails = Array.from(new Set(rawEmailTokens.map(e => e.toLowerCase())));
  if (uniqueEmails.length > 10) {
    errors.push(`Máximo 10 correos administradores adicionales (ingresaste ${uniqueEmails.length}).`);
  }

  return {
    ok: errors.length === 0,
    errors,
    siteConfig: {
      brandName,
      heroTitle,
      heroSubtitle,
      monthlyPrice: monthlyNum,
      annualMonthsCharged: monthsNum,
      contactEmail,
      aboutTitle,
      aboutText,
      stat1Value,
      stat1Label,
      stat2Value,
      stat2Label,
      stat3Value,
      stat3Label,
      stat4Value,
      stat4Label,
      privacyPolicy,
      termsConditions,
      cookiesPolicy
    },
    adminEmails: uniqueEmails
  };
}

/* ==========================================================================
   EFECTO INTERACTIVO CON CURSOR EN LA TARJETA HERO (rAF THROTTLED)
   ========================================================================== */
export function initLandingInteractions() {
  const stage = document.getElementById('heroInteractiveStage');
  const card = document.getElementById('heroInteractiveCard');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (stage && card && !reducedMotion) {
    let rafId = 0;
    let lastClientX = 0;
    let lastClientY = 0;

    const applyTilt = () => {
      rafId = 0;
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.max(0, Math.min(1, (lastClientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (lastClientY - rect.top) / rect.height));
      const rotY = (px - 0.5) * 14;
      const rotX = (0.5 - py) * 12;
      card.style.transform = `perspective(1000px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-2px)`;
      card.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    };

    stage.addEventListener('pointermove', e => {
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      if (!rafId) rafId = requestAnimationFrame(applyTilt);
    });

    stage.addEventListener('pointerleave', () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg)';
      card.style.setProperty('--mx', '50%');
      card.style.setProperty('--my', '50%');
    });
  }
}
