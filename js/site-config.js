/* ==========================================================================
   js/site-config.js — Configuración comercial, legales y Panel de Administración
   - Defaults seguros + sincronización desde Firestore /siteConfig/public con caché TTL
   - Validación explícita con errores visibles (sin clamping ni descartes silenciosos)
   - Modal lector de Política de Privacidad, Términos y Condiciones y Política de Cookies
   - Efecto interactivo 3D con throttle via requestAnimationFrame
   ========================================================================== */

import { el, formatCop, EMAIL_REGEX } from './security.js?v=7';

export const DEFAULT_SITE_CONFIG = Object.freeze({
  brandName: 'SECOP Licitaciones',
  heroTitle: 'Todas las licitaciones públicas de Colombia, organizadas para ganar',
  heroSubtitle:
    'Centraliza oportunidades de SECOP I y SECOP II en tiempo real, filtra por tus perfiles de negocio, lleva el seguimiento de cada proceso y consulta expedientes completos sin perder tiempo.',
  monthlyPrice: 9900,
  annualMonthsCharged: 10,
  contactEmail: 'lakendew@gmail.com',
  aboutTitle: 'Sobre nosotros',
  aboutText:
    'Somos una plataforma diseñada para empresas, consultores y contratistas en Colombia que buscan simplificar el monitoreo diario de contratación pública. Unificamos la información oficial de Datos Abiertos (SECOP I y SECOP II) en una interfaz clara, rápida y pensada para ayudarte a encontrar oportunidades reales y organizar tus propuestas.',
  stat1Value: 'SECOP I + II',
  stat1Label: 'Portales oficiales unificados',
  stat2Value: '50 / pág.',
  stat2Label: 'Consulta ágil y detallada',
  stat3Value: '100% Privado',
  stat3Label: 'Seguimiento aislado por usuario',
  stat4Value: '24/7',
  stat4Label: 'Acceso desde computador o celular',
  privacyPolicy: `POLÍTICA DE PRIVACIDAD Y TRATAMIENTO DE DATOS PERSONALES

Última actualización: 2026

1. Responsable del tratamiento
SECOP Licitaciones, con correo de contacto lakendew@gmail.com, actúa como responsable del tratamiento de los datos personales recolectados a través de esta plataforma, en cumplimiento de la Ley 1581 de 2012 y el Decreto 1377 de 2013 de la República de Colombia.

2. Datos recolectados
Para el acceso mediante cuenta de Google, la plataforma solicita y almacena únicamente el identificador técnico de sesión y el nombre visible asociado a tu cuenta de Google. Los perfiles de búsqueda, carpetas, notas y procesos en seguimiento que registres son almacenados de forma estrictamente privada y aislada por usuario.

3. Finalidad del tratamiento
Los datos se utilizan exclusivamente para:
- Autenticar de manera segura tu acceso a la plataforma.
- Guardar y sincronizar tus seguimientos, carpetas, notas y perfiles de búsqueda.
- Atender solicitudes de soporte, información o suscripción enviadas al correo de contacto.

4. Seguridad y confidencialidad
Cada usuario solo puede consultar, modificar y eliminar sus propios registros. Ningún otro usuario tiene acceso a tus notas, carpetas ni perfiles guardados. No vendemos ni compartimos tu información con terceros.

5. Derechos del titular (Habeas Data)
Puedes conocer, actualizar, rectificar o solicitar la eliminación de tus datos personales escribiendo a lakendew@gmail.com.`,

  termsConditions: `TÉRMINOS Y CONDICIONES DE USO

Última actualización: 2026

1. Aceptación de los términos
Al ingresar y utilizar SECOP Licitaciones aceptas estos Términos y Condiciones. Si no estás de acuerdo con alguna disposición, debes abstenerte de usar la plataforma.

2. Naturaleza del servicio y fuente de datos
SECOP Licitaciones es una herramienta tecnológica de consulta, organización y seguimiento que consume información pública oficial publicada en el portal de Datos Abiertos de Colombia (SECOP I y SECOP II). La veracidad, disponibilidad, cronogramas y documentos definitivos de cada proceso corresponden exclusivamente a la entidad contratante y a Colombia Compra Eficiente. El usuario debe verificar siempre los pliegos y anexos directamente en el portal oficial antes de presentar una oferta.

3. Cuenta de acceso
El acceso a la plataforma es personal e intransferible mediante cuenta de Google. El usuario es responsable del uso que realice bajo su sesión.

4. Suscripción y tarifas
El servicio opera bajo un plan único de suscripción mensual o anual (con descuento por pago anual equivalente a los meses publicados en la página de inicio). Los valores vigentes y condiciones comerciales pueden actualizarse con aviso previo en la plataforma.

5. Propiedad intelectual y derechos reservados
Todos los derechos sobre el diseño visual, interfaz, estructura, código fuente, textos, marcas y organización de SECOP Licitaciones están reservados. Queda prohibida la copia, reproducción total o parcial, ingeniería inversa, redistribución comercial o extracción automatizada del diseño o del código sin autorización escrita previa del titular.

6. Contacto
Para información comercial, soporte o solicitudes legales, escribe a lakendew@gmail.com.`,

  cookiesPolicy: `POLÍTICA DE COOKIES Y ALMACENAMIENTO LOCAL

Última actualización: 2026

1. ¿Qué tecnologías de almacenamiento utilizamos?
SECOP Licitaciones utiliza únicamente almacenamiento técnico esencial del navegador para:
- Mantener tu sesión segura autenticada con Google (cookies y almacenamiento técnico de Firebase Authentication).
- Guardar en caché local del navegador (IndexedDB con expiración automática y revalidación en segundo plano) los resultados públicos de consultas a Datos Abiertos y la caché offline de tus datos sincronizados de Firestore para acelerar la carga.
- Almacenar en localStorage únicamente preferencias técnicas no sensibles (indicador de sesión activa para evitar parpadeos al recargar y caché breve de textos/tarifas de portada).

2. Cookies de terceros y publicidad
No utilizamos cookies de rastreo publicitario ni vendemos perfiles de navegación a redes de anuncios.

3. Control del usuario
Puedes cerrar tu sesión en cualquier momento desde la sección "Mi cuenta" o borrar las cookies, IndexedDB y almacenamiento local desde la configuración de tu navegador. Ten en cuenta que bloquear el almacenamiento técnico de autenticación impedirá iniciar sesión con Google.`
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

export function applySiteConfigToDOM(cfg = currentConfig) {
  const setText = (id, text) => {
    const node = document.getElementById(id);
    if (node) node.textContent = String(text == null ? '' : text);
  };

  setText('landingBrandName', cfg.brandName);
  setText('landingFooterBrand', cfg.brandName);
  setText('landingHeroTitle', cfg.heroTitle);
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
