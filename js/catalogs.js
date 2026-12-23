/* ==========================================================================
   js/catalogs.js — Catálogos estáticos de la plataforma (Capa 0 · sin imports)
   ========================================================================== */

export function portalLabel(portal) {
  return portal === 'S1' ? 'SECOP 1' : 'SECOP 2';
}

export const DEFAULT_CHECKLIST = [
  { id: 'previos',   label: 'Estudios previos' },
  { id: 'pliego',    label: 'Pliego / Invitación' },
  { id: 'rup',       label: 'RUP y experiencia' },
  { id: 'poliza',    label: 'Póliza seriedad' },
  { id: 'economica', label: 'Propuesta económica' },
  { id: 'cargue',    label: 'Cargue en SECOP' }
];

export const KANBAN_STAGES = [
  'Por revisar',
  'Estudiando pliegos',
  'Preparando oferta',
  'Presentada',
  'Adjudicada',
  'Descartada'
];

export const ECONOMIC_CATEGORIES = [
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

export const MUNICIPIOS_POR_DEPTO = {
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

export const DEFAULT_PRESETS = [
  { id: 'p1', nombre: 'Huila: Ingeniería y Consultoría', descripcion: 'Procesos ofertables de ingeniería en Huila (SECOP I y II)', depto: 'Huila', ciudad: '', query: '', unspsc: '8110', modalidad: 'SOLO_OFERTABLES', tipo: '', minPrice: '', maxPrice: '', fecha: '30', portals: ['S2', 'S1'], fija: false },
  { id: 'p2', nombre: 'Huila: Ambiental e Hídrico', descripcion: 'Gestión ambiental, protección y recursos hídricos', depto: 'Huila', ciudad: '', query: '', unspsc: '7710, 7711, 7017', modalidad: 'SOLO_OFERTABLES', tipo: '', minPrice: '', maxPrice: '', fecha: '30', portals: ['S2', 'S1'], fija: false },
  { id: 'p3', nombre: 'Huila: Obras Civiles', descripcion: 'Contratos de obra pública en Huila', depto: 'Huila', ciudad: '', query: '', unspsc: '', modalidad: 'SOLO_OFERTABLES', tipo: 'Obra', minPrice: '', maxPrice: '', fecha: '30', portals: ['S2', 'S1'], fija: false },
  { id: 'p4', nombre: 'Huila: Mínima Cuantía', descripcion: 'Oportunidades ágiles de mínima cuantía', depto: 'Huila', ciudad: '', query: '', unspsc: '', modalidad: 'Mínima cuantía', tipo: '', minPrice: '', maxPrice: '', fecha: '30', portals: ['S2', 'S1'], fija: false }
];

export const VIEW_TITLES = {
  todos: 'Contratos | SECOP Licitaciones',
  perfiles: 'Perfiles | SECOP Licitaciones',
  seguimientos: 'Mis seguimientos | SECOP Licitaciones',
  carpetas: 'Carpetas | SECOP Licitaciones',
  papelera: 'Papelera | SECOP Licitaciones',
  ajustes: 'Mi cuenta | SECOP Licitaciones'
};
