/* ==========================================================================
   js/site-config.js — Configuración comercial, legales y Panel de Administración
   - Defaults seguros + sincronización en tiempo real desde Firestore /siteConfig/public
   - Modal lector de Política de Privacidad, Términos y Condiciones y Política de Cookies
   - Panel de Administración discreto (solo cuentas Google verificadas autorizadas)
   ========================================================================== */

import { el, formatCop } from './security.js?v=6';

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
- Guardar temporalmente en caché de sesión (sessionStorage, con expiración automática corta) los resultados públicos de consultas a Datos Abiertos para acelerar tu navegación.

2. Cookies de terceros y publicidad
No utilizamos cookies de rastreo publicitario ni vendemos perfiles de navegación a redes de anuncios.

3. Control del usuario
Puedes cerrar tu sesión en cualquier momento desde la sección "Mi cuenta" o borrar las cookies y caché de sesión desde la configuración de tu navegador. Ten en cuenta que bloquear las cookies técnicas de autenticación impedirá iniciar sesión con Google.`
});

let currentConfig = { ...DEFAULT_SITE_CONFIG };
let currentAdminEmails = [];
let onConfigUpdatedCallbacks = [];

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

  const email = (cfg.contactEmail || DEFAULT_SITE_CONFIG.contactEmail).trim();
  const mailLinks = [
    document.getElementById('landingContactEmailLink'),
    document.getElementById('landingPricingContactLink')
  ];
  mailLinks.forEach(a => {
    if (!a) return;
    a.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Información sobre suscripción — ${cfg.brandName}`)}`;
    if (a.id === 'landingContactEmailLink') a.textContent = email;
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
  const monthly = Math.max(0, Number(cfg.monthlyPrice) || 9900);
  const chargedMonths = Math.max(1, Math.min(12, Number(cfg.annualMonthsCharged) || 10));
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
   PANEL DE ADMINISTRACIÓN DISCRETO (SIN CÓDIGO, AUTENTICADO CON GOOGLE)
   ========================================================================== */
export function populateAdminForm(cfg = currentConfig) {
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
}

export function updateAdminAnnualPreview() {
  const preview = document.getElementById('admAnnualPreview');
  if (!preview) return;
  const m = Math.max(0, Number(document.getElementById('admMonthlyPrice')?.value) || 0);
  const months = Math.max(1, Math.min(12, Number(document.getElementById('admAnnualMonths')?.value) || 10));
  const total = m * months;
  const save = m * (12 - months);
  preview.textContent = `Plan anual calculado: ${formatCop(total)} / año (ahorro de ${formatCop(save)} · ${12 - months} meses gratis).`;
}

export function readAdminFormPayload() {
  const val = id => (document.getElementById(id)?.value || '').trim();
  const monthlyPrice = Math.max(0, Math.min(10000000, Math.round(Number(val('admMonthlyPrice')) || 0)));
  const annualMonthsCharged = Math.max(1, Math.min(12, Math.round(Number(val('admAnnualMonths')) || 10)));

  const extraEmails = val('admExtraEmails')
    .split(',')
    .map(e => e.trim().toLowerCase())
    .filter(e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
    .slice(0, 10);

  return {
    siteConfig: {
      brandName: val('admBrandName') || DEFAULT_SITE_CONFIG.brandName,
      heroTitle: val('admHeroTitle') || DEFAULT_SITE_CONFIG.heroTitle,
      heroSubtitle: val('admHeroSubtitle') || DEFAULT_SITE_CONFIG.heroSubtitle,
      monthlyPrice,
      annualMonthsCharged,
      contactEmail: val('admContactEmail') || DEFAULT_SITE_CONFIG.contactEmail,
      aboutTitle: val('admAboutTitle') || DEFAULT_SITE_CONFIG.aboutTitle,
      aboutText: val('admAboutText') || DEFAULT_SITE_CONFIG.aboutText,
      stat1Value: val('admStat1Val') || DEFAULT_SITE_CONFIG.stat1Value,
      stat1Label: val('admStat1Lbl') || DEFAULT_SITE_CONFIG.stat1Label,
      stat2Value: val('admStat2Val') || DEFAULT_SITE_CONFIG.stat2Value,
      stat2Label: val('admStat2Lbl') || DEFAULT_SITE_CONFIG.stat2Label,
      stat3Value: val('admStat3Val') || DEFAULT_SITE_CONFIG.stat3Value,
      stat3Label: val('admStat3Lbl') || DEFAULT_SITE_CONFIG.stat3Label,
      stat4Value: val('admStat4Val') || DEFAULT_SITE_CONFIG.stat4Value,
      stat4Label: val('admStat4Lbl') || DEFAULT_SITE_CONFIG.stat4Label,
      privacyPolicy: val('admPrivacyPolicy') || DEFAULT_SITE_CONFIG.privacyPolicy,
      termsConditions: val('admTermsConditions') || DEFAULT_SITE_CONFIG.termsConditions,
      cookiesPolicy: val('admCookiesPolicy') || DEFAULT_SITE_CONFIG.cookiesPolicy
    },
    adminEmails: extraEmails
  };
}

/* ==========================================================================
   EFECTO INTERACTIVO CON CURSOR EN LA TARJETA HERO Y PROTECCIÓN LANDING
   ========================================================================== */
export function initLandingInteractions() {
  const stage = document.getElementById('heroInteractiveStage');
  const card = document.getElementById('heroInteractiveCard');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (stage && card && !reducedMotion) {
    stage.addEventListener('pointermove', e => {
      const rect = stage.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rotY = (px - 0.5) * 14;
      const rotX = (0.5 - py) * 12;
      card.style.transform = `perspective(1000px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-2px)`;
      card.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
    });

    stage.addEventListener('pointerleave', () => {
      card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg)';
      card.style.setProperty('--mx', '50%');
      card.style.setProperty('--my', '50%');
    });
  }

  // Disuasión básica contra copia en la portada pública (sin bloquear inputs/formularios)
  const landing = document.getElementById('landingView');
  if (landing) {
    landing.addEventListener('contextmenu', e => {
      if (!e.target.closest('a[href^="mailto:"]')) e.preventDefault();
    });
    landing.addEventListener('copy', e => {
      if (!e.target.closest('a[href^="mailto:"]')) e.preventDefault();
    });
    landing.addEventListener('dragstart', e => e.preventDefault());
  }
}
