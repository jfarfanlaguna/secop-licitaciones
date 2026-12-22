/* ==========================================================================
   js/export-csv.js — Exportación CSV con carga diferida y defensa CSV Injection
   ========================================================================== */

import { neutralizeCsvCell, getBogotaDateISO } from './security.js?v=10';
import { extraerEnlace } from './secop-api.js?v=10';

export function exportarRegistrosCSV(registros, origen = 'contratos') {
  if (!Array.isArray(registros) || registros.length === 0) {
    return 0;
  }

  const headers = [
    'Portal',
    'ID_Proceso',
    'Referencia',
    'Entidad',
    'NIT_Entidad',
    'Departamento',
    'Municipio',
    'Objeto',
    'Modalidad',
    'Tipo_Contrato',
    'Estado',
    'UNSPSC',
    'Cuantia_COP',
    'Fecha_Publicacion',
    'Ultima_Actualizacion',
    'Fecha_Cierre',
    'Fecha_Recordatorio',
    'Adjudicado',
    'Valor_Adjudicado',
    'Contratista',
    'Carpeta',
    'Etapa_Seguimiento',
    'Notas',
    'Enlace_Oficial'
  ];

  const filas = registros.map(r => {
    const cuantia = Number(r.precio_base);
    const cuantiaSafe = Number.isFinite(cuantia) && cuantia > 0 ? String(Math.round(cuantia)) : '0';
    const valorAdj = Number(r.valor_adjudicado);
    const valorAdjSafe = Number.isFinite(valorAdj) && valorAdj > 0 ? String(Math.round(valorAdj)) : '0';

    return [
      neutralizeCsvCell(r._portal === 'S1' ? 'SECOP I' : 'SECOP II'),
      neutralizeCsvCell(r.id_del_proceso),
      neutralizeCsvCell(r.referencia_del_proceso),
      neutralizeCsvCell(r.entidad),
      neutralizeCsvCell(r.nit_entidad),
      neutralizeCsvCell(r.departamento_entidad),
      neutralizeCsvCell(r.ciudad_entidad),
      neutralizeCsvCell(r.descripci_n_del_procedimiento || r.nombre_del_procedimiento),
      neutralizeCsvCell(r.modalidad_de_contratacion),
      neutralizeCsvCell(r.tipo_de_contrato),
      neutralizeCsvCell(r.fase),
      neutralizeCsvCell(r.codigo_principal_de_categoria),
      cuantiaSafe,
      neutralizeCsvCell(r.fecha_de_publicacion_del),
      neutralizeCsvCell(r.fecha_de_ultima_publicaci),
      neutralizeCsvCell(r.fecha_de_recepcion_de),
      neutralizeCsvCell(r._fechaRecordatorio),
      neutralizeCsvCell(r.adjudicado),
      valorAdjSafe,
      neutralizeCsvCell(r.contratista),
      neutralizeCsvCell(r._carpeta),
      neutralizeCsvCell(r._estadoSeguimiento),
      neutralizeCsvCell(r._notaSeguimiento),
      neutralizeCsvCell(extraerEnlace(r))
    ].join(';');
  });

  const csvContent = '\uFEFF' + [headers.join(';'), ...filas].join('\r\n');
  const safeOrigen = String(origen || 'contratos').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
  const fileName = `SECOP_${safeOrigen}_${getBogotaDateISO()}.csv`;

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);

  return registros.length;
}
