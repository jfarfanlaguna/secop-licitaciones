#!/usr/bin/env node
/* ==========================================================================
   scripts/smoke-tests.mjs — Pruebas automáticas ligeras (Node puro, 0 deps)
   Ejecución: node scripts/smoke-tests.mjs
   ========================================================================== */

import assert from 'node:assert/strict';

import {
  sanitizeSoqlValue,
  validateExternalUrl,
  sanitizeOfficialUrl,
  neutralizeCsvCell,
  parseSecopDate,
  getBogotaDateISO,
  shortDeterministicHash,
  validatePriceRange,
  validateProfileDraft,
  POLICY_VERSION,
  hasAcceptedPolicyVersion,
  recordPolicyConsent,
  shouldShowBackupReminder
} from '../js/security.js?v=20';

import {
  mergeTrackedRecord,
  buildSecopIIListUrl,
  buildSecopIListUrl
} from '../js/secop-api.js?v=20';

import { DEFAULT_SITE_CONFIG } from '../js/site-config.js?v=20';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`✗ ${name}`);
    console.error(`  ${err.message}`);
  }
}

/* 1. sanitizeSoqlValue */
test('sanitizeSoqlValue escapa comillas, barras invertidas y neutraliza comodines %/_', () => {
  assert.equal(sanitizeSoqlValue("O'Connor\\test"), "O''Connor\\\\test");
  const cleaned = sanitizeSoqlValue('100% seguro_ok');
  assert.ok(!cleaned.includes('%') && !cleaned.includes('_'), `No debe contener % ni _: ${cleaned}`);
  assert.equal(sanitizeSoqlValue('CO1.PCCNTR.123_45', 80, { allowWildcards: true }), 'CO1.PCCNTR.123_45');
  assert.equal(sanitizeSoqlValue('a'.repeat(300), 20).length, 20);
});

/* 2. validateExternalUrl */
test('validateExternalUrl permite solo HTTPS hacia dominios oficiales y bloquea esquemas/hosts inseguros', () => {
  const ok1 = 'https://community.secop.gov.co/Public/Tendering/OpportunityDetail/Index?noticeUID=123';
  const ok2 = 'https://www.contratos.gov.co/consultas/detalleProceso.do?numConstancia=1';
  const ok3 = 'https://www.datos.gov.co/resource/p6dx-8zbt.json';
  const ok4 = 'https://colombiacompra.gov.co/secop-ii';
  assert.equal(validateExternalUrl(ok1, ''), ok1);
  assert.equal(validateExternalUrl(ok2, ''), ok2);
  assert.equal(validateExternalUrl(ok3, ''), ok3);
  assert.equal(validateExternalUrl(ok4, ''), ok4);
  // SECOP I legacy http:// en dominios oficiales se normaliza a https://
  assert.equal(validateExternalUrl('http://community.secop.gov.co/test', ''), 'https://community.secop.gov.co/test');

  assert.equal(validateExternalUrl('ftp://community.secop.gov.co/test', ''), '');
  assert.equal(validateExternalUrl('javascript:alert(1)', ''), '');
  assert.equal(validateExternalUrl('data:text/html,<script>alert(1)</script>', ''), '');
  assert.equal(validateExternalUrl('https://evil.example.com/secop.gov.co', ''), '');
});

/* 3. neutralizeCsvCell */
test('neutralizeCsvCell neutraliza fórmulas peligrosas (=, +, -, @) y escapa comillas', () => {
  assert.equal(neutralizeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(neutralizeCsvCell('+1+2'), `"'` + `+1+2"`);
  assert.equal(neutralizeCsvCell('-SUM(A1:A2)'), `"'-SUM(A1:A2)"`);
  assert.equal(neutralizeCsvCell('@SUM(1,2)'), `"'@SUM(1,2)"`);
  assert.equal(neutralizeCsvCell('Alcaldía de "Neiva"'), `"Alcaldía de ""Neiva"""`);
});

/* 4. parseSecopDate */
test('parseSecopDate normaliza espacio a T y aplica zona horaria Bogotá (-05:00)', () => {
  const d1 = parseSecopDate('2026-05-15 14:30:00');
  assert.ok(d1 instanceof Date && !Number.isNaN(d1.getTime()));
  assert.equal(d1.toISOString(), '2026-05-15T19:30:00.000Z');

  const d2 = parseSecopDate('2026-05-15T14:30:00');
  assert.equal(d2.toISOString(), '2026-05-15T19:30:00.000Z');

  assert.equal(parseSecopDate('fecha-invalida'), null);
});

/* 5. getBogotaDateISO */
test('getBogotaDateISO devuelve fecha YYYY-MM-DD en zona America/Bogota', () => {
  // 2026-05-16T02:30:00Z corresponde a 2026-05-15 21:30 en Bogotá (-05:00)
  const iso = getBogotaDateISO(new Date('2026-05-16T02:30:00.000Z'));
  assert.equal(iso, '2026-05-15');
  assert.match(getBogotaDateISO(), /^\d{4}-\d{2}-\d{2}$/);
});

/* 6. shortDeterministicHash */
test('shortDeterministicHash es determinístico y distingue cadenas distintas', () => {
  const h1 = shortDeterministicHash('CO1.PCCNTR.12345');
  const h2 = shortDeterministicHash('CO1.PCCNTR.12345');
  const h3 = shortDeterministicHash('CO1.PCCNTR.12346');
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.ok(h1.length >= 6);
});

/* 7. mergeTrackedRecord */
test('mergeTrackedRecord no sobrescribe nit_entidad, duracion_texto ni valor_adjudicado con vacíos/ceros', () => {
  const prev = {
    entidad: 'GOBERNACIÓN DEL HUILA',
    nit_entidad: '800103913',
    duracion_texto: '6 Meses',
    adjudicado: 'Sí',
    valor_adjudicado: 250000000,
    fase: 'Presentación de oferta',
    _notaSeguimiento: 'Revisar póliza'
  };
  const fresh = {
    entidad: 'GOBERNACIÓN DEL HUILA',
    nit_entidad: '',
    duracion_texto: '',
    adjudicado: '',
    valor_adjudicado: 0,
    fase: 'Adjudicado',
    contratista: 'INGENIERÍA HUILA S.A.S.'
  };
  const merged = mergeTrackedRecord(prev, fresh);
  assert.equal(merged.nit_entidad, '800103913');
  assert.equal(merged.duracion_texto, '6 Meses');
  assert.equal(merged.adjudicado, 'Sí');
  assert.equal(merged.valor_adjudicado, 250000000);
  assert.equal(merged.fase, 'Adjudicado');
  assert.equal(merged.contratista, 'INGENIERÍA HUILA S.A.S.');
  assert.equal(merged._notaSeguimiento, 'Revisar póliza');
});

/* 8. buildSecopIIListUrl */
test('buildSecopIIListUrl genera cláusulas SoQL seguras para estado, contratista y UNSPSC', () => {
  const url = buildSecopIIListUrl({
    q: 'acueducto',
    depto: 'Huila',
    ciudad: 'Neiva',
    entidad: 'Alcaldía',
    modalidad: 'SOLO_OFERTABLES',
    tipoContrato: 'Obra',
    estado: 'adjudicado',
    contratista: 'Constructora Sur',
    unspscCodes: ['8110'],
    minPrice: '10000000',
    maxPrice: '500000000',
    diasVentana: '30'
  }, 50, 0);

  const parsed = new URL(url);
  const where = parsed.searchParams.get('$where') || '';
  assert.equal(parsed.origin, 'https://www.datos.gov.co');
  assert.ok(where.includes("upper(nombre_del_proveedor) like upper('%Constructora Sur%')"), `Falta filtro contratista S2: ${where}`);
  assert.ok(where.includes("upper(adjudicado) like 'SI%'"), `Falta filtro estado adjudicado S2: ${where}`);
  assert.ok(where.includes("codigo_principal_de_categoria like 'V1.8110%'"), `Falta filtro UNSPSC S2: ${where}`);
  assert.ok(where.includes('precio_base >= 10000000') && where.includes('precio_base <= 500000000'));
});

/* 9. buildSecopIListUrl */
test('buildSecopIListUrl genera cláusulas SoQL seguras para estado, contratista e id_clase (>4 dígitos)', () => {
  const url = buildSecopIListUrl({
    q: 'interventoria',
    depto: 'Huila',
    ciudad: '',
    entidad: '',
    modalidad: 'TODAS',
    tipoContrato: '',
    estado: 'abierto',
    contratista: 'Consultores Andinos',
    unspscCodes: ['811015'],
    minPrice: '',
    maxPrice: '',
    diasVentana: '30'
  }, 50, 0);

  const parsed = new URL(url);
  const where = parsed.searchParams.get('$where') || '';
  assert.equal(parsed.origin, 'https://www.datos.gov.co');
  assert.ok(where.includes("upper(nom_razon_social_contratista) like upper('%Consultores Andinos%')"), `Falta filtro contratista S1: ${where}`);
  assert.ok(where.includes("upper(estado_del_proceso) like '%CONVOCAD%'"), `Falta filtro estado abierto S1: ${where}`);
  assert.ok(where.includes("id_clase like '811015%'") && !where.includes("id_familia like '811015%'"), `UNSPSC >4 dígitos debe usar solo id_clase: ${where}`);
});

/* 10. sanitizeOfficialUrl (post-encoding <= 1000 chars + S1::26-9-512794) */
test('sanitizeOfficialUrl valida <= 1000 chars tras percent-encoding y acepta S1::26-9-512794', () => {
  const s1Url = 'http://www.contratos.gov.co/consultas/detalleProceso.do?numConstancia=26-9-512794';
  assert.equal(
    sanitizeOfficialUrl(s1Url),
    'https://www.contratos.gov.co/consultas/detalleProceso.do?numConstancia=26-9-512794'
  );
  // Raw length = 990 chars, pero al codificar espacios/acentos excede 1000 chars -> debe devolver ''
  const rawUnder1000 = `https://www.contratos.gov.co/consultas/detalleProceso.do?q=${'á '.repeat(465)}`;
  assert.ok(rawUnder1000.length <= 1000);
  assert.equal(sanitizeOfficialUrl(rawUnder1000), '');
  assert.equal(sanitizeOfficialUrl('https://evil.example.com/secop'), '');
});

/* 11. validatePriceRange */
test('validatePriceRange rechaza negativos o minPrice > maxPrice y acepta rangos válidos', () => {
  assert.equal(validatePriceRange('', '').valid, true);
  assert.equal(validatePriceRange('0', '50000000').valid, true);
  assert.equal(validatePriceRange('10000000', '10000000').valid, true);
  assert.equal(validatePriceRange('-5', '').valid, false);
  assert.equal(validatePriceRange('', '-1').valid, false);
  assert.equal(validatePriceRange('50000000', '10000000').valid, false);
});

/* 12. validateProfileDraft */
test('validateProfileDraft valida longitudes máximas de firestore.rules y rango de cuantías', () => {
  assert.equal(validateProfileDraft({ nombre: 'Obras Huila', minPrice: '1000', maxPrice: '5000' }).valid, true);
  assert.equal(validateProfileDraft({ nombre: '' }).valid, false);
  assert.equal(validateProfileDraft({ nombre: 'x'.repeat(121) }).valid, false);
  assert.equal(validateProfileDraft({ nombre: 'Ok', descripcion: 'x'.repeat(401) }).valid, false);
  assert.equal(validateProfileDraft({ nombre: 'Ok', unspsc: '8'.repeat(501) }).valid, false);
  assert.equal(validateProfileDraft({ nombre: 'Ok', minPrice: '90000000', maxPrice: '10000000' }).valid, false);
});

/* 13. POLICY_VERSION y consentimiento previo */
test('POLICY_VERSION y helpers de consentimiento registran y validan la versión vigente', () => {
  assert.match(POLICY_VERSION, /^\d{4}-\d{2}-\d{2}$/);
  const store = new Map();
  const mockStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); }
  };
  assert.equal(hasAcceptedPolicyVersion(mockStorage, POLICY_VERSION), false);
  assert.equal(recordPolicyConsent(mockStorage, POLICY_VERSION, '2026-12-27T12:00:00.000Z'), true);
  assert.equal(hasAcceptedPolicyVersion(mockStorage, POLICY_VERSION), true);
  assert.equal(hasAcceptedPolicyVersion(mockStorage, '2027-01-01'), false);
});

/* 14. shouldShowBackupReminder */
test('shouldShowBackupReminder dispara solo tras >30d sin respaldo o >7d inicial y respeta descarte', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const now = Date.parse('2026-12-27T12:00:00.000Z');
  assert.equal(shouldShowBackupReminder({ hasUserData: false, firstDataIso: new Date(now - 20 * DAY).toISOString(), nowMs: now }), false);
  assert.equal(shouldShowBackupReminder({ hasUserData: true, firstDataIso: new Date(now - 3 * DAY).toISOString(), nowMs: now }), false);
  assert.equal(shouldShowBackupReminder({ hasUserData: true, firstDataIso: new Date(now - 8 * DAY).toISOString(), nowMs: now }), true);
  assert.equal(shouldShowBackupReminder({ hasUserData: true, lastBackupIso: new Date(now - 10 * DAY).toISOString(), nowMs: now }), false);
  assert.equal(shouldShowBackupReminder({ hasUserData: true, lastBackupIso: new Date(now - 31 * DAY).toISOString(), nowMs: now }), true);
  assert.equal(shouldShowBackupReminder({ hasUserData: true, lastBackupIso: new Date(now - 40 * DAY).toISOString(), dismissedAtIso: new Date(now - 2 * DAY).toISOString(), nowMs: now }), false);
});

/* 15. Textos legales Colombia y marca LiciDesk */
test('DEFAULT_SITE_CONFIG valida marca LiciDesk y marco legal Colombia (Ley 1581, Ley 1480, datos.gov.co, sic.gov.co) sin placeholders', () => {
  assert.equal(DEFAULT_SITE_CONFIG.brandName, 'LiciDesk');
  const priv = DEFAULT_SITE_CONFIG.privacyPolicy;
  const terms = DEFAULT_SITE_CONFIG.termsConditions;
  const cookies = DEFAULT_SITE_CONFIG.cookiesPolicy;
  assert.ok(priv.includes('LiciDesk') && priv.includes('Ley 1581 de 2012'), 'Privacidad debe citar LiciDesk y Ley 1581 de 2012');
  assert.ok(priv.includes('https://www.sic.gov.co'), 'Privacidad debe incluir enlace a SIC');
  assert.ok(priv.includes(`v${POLICY_VERSION}`), 'Privacidad debe incluir versión de política');
  assert.ok(terms.includes('LiciDesk') && terms.includes('Ley 1480 de 2011'), 'Términos debe citar LiciDesk y Ley 1480 de 2011');
  assert.ok(terms.includes('Ley 527 de 1999'), 'Términos debe citar Ley 527 de 1999');
  assert.ok(terms.includes('https://www.datos.gov.co'), 'Términos debe citar datos.gov.co');
  assert.ok(terms.includes('https://www.sic.gov.co'), 'Términos debe citar sic.gov.co');
  assert.ok(cookies.includes('LiciDesk') && cookies.includes('localStorage') && cookies.includes('IndexedDB'), 'Cookies debe documentar LiciDesk, localStorage e IndexedDB');
  for (const txt of [priv, terms, cookies, DEFAULT_SITE_CONFIG.aboutText, DEFAULT_SITE_CONFIG.heroTitle]) {
    assert.ok(!/SECOP Licitaciones/i.test(txt), `No debe quedar la marca anterior en: ${txt.slice(0, 60)}`);
    assert.ok(!/\[(?:completar|placeholder|todo|insertar)[^\]]*\]/i.test(txt), `No debe contener placeholders con corchetes: ${txt.slice(0, 60)}`);
  }
});

console.log(`\nSmoke tests finalizados: ${passed} aprobadas, ${failed} fallidas.`);
process.exit(failed ? 1 : 0);
