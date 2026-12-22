#!/usr/bin/env node
/**
 * scripts/set-admin-claim.mjs
 *
 * Script administrativo (ejecutar en local o entorno seguro con Firebase Admin SDK)
 * para asignar/revocar Custom Claims (`admin` y `activeSub`) sin quemar correos
 * ni credenciales en el código cliente o en firestore.rules.
 *
 * Requisitos:
 *   1. Node.js 18+ y `npm install firebase-admin` (en una carpeta local fuera del repo o temporal)
 *   2. Autenticación mediante ADC (`gcloud auth application-default login`) o variable
 *      `GOOGLE_APPLICATION_CREDENTIALS=/ruta/segura/service-account.json` (NUNCA subir al repo).
 *
 * Ejemplos de uso:
 *   # Otorgar permiso de administrador + suscripción activa:
 *   node scripts/set-admin-claim.mjs --email=tu-correo@gmail.com --admin=true --sub=true
 *
 *   # Revocar permiso de administrador:
 *   node scripts/set-admin-claim.mjs --email=otro@gmail.com --admin=false
 *
 *   # Activar suscripción a un cliente (ej. desde backend/webhook Wompi o Mercado Pago):
 *   node scripts/set-admin-claim.mjs --email=cliente@gmail.com --sub=true
 *
 * Nota: Después de cambiar un Custom Claim, el usuario debe cerrar sesión y volver
 * a iniciar sesión con Google (o esperar a la renovación del ID token) para que el claim
 * tenga efecto en el navegador.
 */

import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'essential-castle-0m2sj';

function parseArgs(argv) {
  const args = {};
  for (const token of argv.slice(2)) {
    const m = token.match(/^--([^=]+)=(.*)$/);
    if (m) args[m[1]] = m[2];
  }
  return args;
}

function parseOptionalBool(val) {
  if (val === undefined) return undefined;
  if (val === 'true' || val === '1') return true;
  if (val === 'false' || val === '0') return false;
  throw new Error(`Valor booleano inválido: "${val}". Usa true o false.`);
}

async function main() {
  const args = parseArgs(process.argv);
  const email = (args.email || '').trim().toLowerCase();
  const adminFlag = parseOptionalBool(args.admin);
  const subFlag = parseOptionalBool(args.sub);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('Uso: node scripts/set-admin-claim.mjs --email=correo@dominio.com [--admin=true|false] [--sub=true|false]');
    process.exit(1);
  }
  if (adminFlag === undefined && subFlag === undefined) {
    console.error('Especifica al menos --admin=true|false o --sub=true|false.');
    process.exit(1);
  }

  initializeApp({
    credential: applicationDefault(),
    projectId: PROJECT_ID
  });

  const auth = getAuth();
  const user = await auth.getUserByEmail(email);
  const nextClaims = { ...(user.customClaims || {}) };

  if (adminFlag !== undefined) {
    if (adminFlag) nextClaims.admin = true;
    else delete nextClaims.admin;
  }
  if (subFlag !== undefined) {
    if (subFlag) nextClaims.activeSub = true;
    else delete nextClaims.activeSub;
  }

  await auth.setCustomUserClaims(user.uid, nextClaims);
  console.log(`Claims actualizados para UID ${user.uid}:`, nextClaims);
  console.log('Indica al usuario cerrar sesión y volver a entrar con Google para refrescar su token.');
}

main().catch(err => {
  console.error('Error al actualizar Custom Claims:', err && err.message ? err.message : err);
  process.exit(1);
});
