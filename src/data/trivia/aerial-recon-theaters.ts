/**
 * src/data/trivia/aerial-recon-theaters.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Catálogo cartográfico de teatros de reconocimiento aéreo cenital (estilo Xevious):
 * - Teatro 01 (Fase 1 Activa): Valle del Nilo (Saqqara -> Dahshur -> Meseta de Guiza)
 * - Teatro 02 (Base lista para Fase 2): Pampa de Nazca y Jumana (Geoglifos · María Reiche)
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type TheaterId = 'nile' | 'nazca';

export type MonumentShapeKind =
  | 'zoser_step'
  | 'dashur_bent'
  | 'dashur_red'
  | 'giza_menkaure'
  | 'giza_khafre_sphinx'
  | 'giza_khufu'
  | 'nazca_hummingbird'
  | 'nazca_monkey'
  | 'nazca_spider'
  | 'nazca_condor';

export interface AerialMonumentSpec {
  id: string;
  name: string;
  shortLabel: string;
  coordinates: string;
  siteGroup: string;
  shape: MonumentShapeKind;
  scaleWidth: number;
  scaleHeight: number;
  laneXRatio: number; // 0.22 a 0.72 (dejando margen para el Nilo o falla geológica)
  scanPoints: number;
  epistemicNote: string;
}

export interface AerialTheaterConfig {
  id: TheaterId;
  title: string;
  subtitle: string;
  badge: string;
  craftName: string;
  bgHex: string;
  gridColor: string;
  accentHex: string;
  secondaryHex: string;
  riverOrFaultLabel: string;
  hazardLabel: string;
  monuments: AerialMonumentSpec[];
}

export const AERIAL_THEATERS: Record<TheaterId, AerialTheaterConfig> = {
  nile: {
    id: 'nile',
    title: 'Nile Recon · Cartografía Aérea del Nilo',
    subtitle:
      'Vuelo cenital estilo Xevious desde Saqqara y Dahshur hasta la diagonal astronómica de Guiza.',
    badge: 'FASE 1 · VALLE DEL NILO (EGIPTO)',
    craftName: 'Khepri Solvalou · Escarabajo Alado',
    bgHex: '#121212',
    gridColor: 'rgba(229, 193, 88, 0.12)',
    accentHex: '#E5C158',
    secondaryHex: '#F5F0E6',
    riverOrFaultLabel: 'RÍO NILO',
    hazardLabel: 'Tormentas Khamsin y Obeliscos',
    monuments: [
      {
        id: 'saqqara-zoser',
        name: 'Pirámide Escalonada de Zoser',
        shortLabel: 'ZOSER · SAQQARA',
        coordinates: '29°52′17″N 31°12′59″E',
        siteGroup: 'Necrópolis de Saqqara (0 – 1.000 PTS)',
        shape: 'zoser_step',
        scaleWidth: 112,
        scaleHeight: 96,
        laneXRatio: 0.34,
        scanPoints: 300,
        epistemicNote:
          'Diseñada por Imhotep (~2650 a. C.): primera estructura monumental en piedra caliza con planta rectangular de 121×109 m y 6 mastabas superpuestas.'
      },
      {
        id: 'dashur-bent',
        name: 'Pirámide Acodada de Seneferu',
        shortLabel: 'ACODADA · DAHSHUR',
        coordinates: '29°47′25″N 31°12′33″E',
        siteGroup: 'Meseta de Dahshur (1.000 – 2.000 PTS)',
        shape: 'dashur_bent',
        scaleWidth: 118,
        scaleHeight: 118,
        laneXRatio: 0.56,
        scanPoints: 300,
        epistemicNote:
          'Única en Egipto por su cambio de pendiente a mitad de altura (de 54° a 43°) y por conservar la mayor superficie de revestimiento calizo original.'
      },
      {
        id: 'dashur-red',
        name: 'Pirámide Roja de Seneferu',
        shortLabel: 'PIRÁMIDE ROJA · DAHSHUR',
        coordinates: '29°48′30″N 31°12′21″E',
        siteGroup: 'Meseta de Dahshur (1.500 – 2.500 PTS)',
        shape: 'dashur_red',
        scaleWidth: 124,
        scaleHeight: 124,
        laneXRatio: 0.3,
        scanPoints: 300,
        epistemicNote:
          'Primera pirámide de caras lisas exitosa de la historia (pendiente constante de 43° 22′), labrada en caliza ferruginosa rojiza.'
      },
      {
        id: 'giza-menkaure',
        name: 'Pirámide de Micerinos y las 3 Reinas',
        shortLabel: 'MICERINOS · GUIZA SUR',
        coordinates: '29°58′21″N 31°07′42″E',
        siteGroup: 'Meseta de Guiza (2.500+ PTS)',
        shape: 'giza_menkaure',
        scaleWidth: 94,
        scaleHeight: 116,
        laneXRatio: 0.32,
        scanPoints: 300,
        epistemicNote:
          'Cierra la diagonal meridional de Guiza con revestimiento basal de granito rojo de Asuán y tres pirámides satélites alineadas al sur.'
      },
      {
        id: 'giza-khafre',
        name: 'Pirámide de Kefrén + Gran Esfinge',
        shortLabel: 'KEFRÉN & ESFINGE · GUIZA',
        coordinates: '29°58′34″N 31°07′51″E',
        siteGroup: 'Meseta de Guiza (2.500+ PTS)',
        shape: 'giza_khafre_sphinx',
        scaleWidth: 146,
        scaleHeight: 132,
        laneXRatio: 0.45,
        scanPoints: 300,
        epistemicNote:
          'Conserva el capuchón superior de caliza blanca de Tura y proyecta hacia el este su calzada procesional custodiada por la Gran Esfinge.'
      },
      {
        id: 'giza-khufu',
        name: 'Gran Pirámide de Keops (Khufu)',
        shortLabel: 'KEOPS · GUIZA NORTE',
        coordinates: '29°58′45″N 31°08′03″E',
        siteGroup: 'Meseta de Guiza (2.500+ PTS)',
        shape: 'giza_khufu',
        scaleWidth: 148,
        scaleHeight: 148,
        laneXRatio: 0.56,
        scanPoints: 300,
        epistemicNote:
          'Cúspide truncada de 10×10 m y base de 230,3 m orientada a los cuatro puntos cardinales con un error menor a 3,6 minutos de arco.'
      }
    ]
  },
  nazca: {
    id: 'nazca',
    title: 'Nazca Recon · Pampa de Jumana (María Reiche)',
    subtitle:
      'Homenaje al Xevious original de 1983: vuelo cenital sobre los geoglifos y pistas geométricas del desierto peruano.',
    badge: 'FASE 2 PRE-LISTA · LLANURA DE NAZCA',
    craftName: 'Condor Solvalou · Sonda Andina',
    bgHex: '#151210',
    gridColor: 'rgba(244, 228, 193, 0.13)',
    accentHex: '#E5C158',
    secondaryHex: '#F4E4C1',
    riverOrFaultLabel: 'RÍO INGENIO',
    hazardLabel: 'Vientos Paracas y Dunas',
    monuments: [
      {
        id: 'nazca-colibri',
        name: 'Geoglifo del Colibrí (Pampa de Jumana)',
        shortLabel: 'EL COLIBRÍ · NAZCA',
        coordinates: '14°41′31″S 75°08′56″W',
        siteGroup: 'Llanura de Nazca · Sector Norte',
        shape: 'nazca_hummingbird',
        scaleWidth: 136,
        scaleHeight: 118,
        laneXRatio: 0.36,
        scanPoints: 300,
        epistemicNote:
          'Trazado de 96 metros de longitud mediante sustracción de guijarros oxidados para exponer el subsuelo calcáreo claro.'
      },
      {
        id: 'nazca-mono',
        name: 'Geoglifo del Mono de Cola Espiral',
        shortLabel: 'EL MONO · NAZCA',
        coordinates: '14°42′25″S 75°08′18″W',
        siteGroup: 'Llanura de Nazca · Sector Central',
        shape: 'nazca_monkey',
        scaleWidth: 132,
        scaleHeight: 124,
        laneXRatio: 0.54,
        scanPoints: 300,
        epistemicNote:
          'Estudiado por María Reiche como marcador astronómico vinculado a la Osa Mayor y a los ciclos de agua en los Andes.'
      },
      {
        id: 'nazca-arana',
        name: 'Geoglifo de la Araña (Ricinulei)',
        shortLabel: 'LA ARAÑA · NAZCA',
        coordinates: '14°41′39″S 75°07′20″W',
        siteGroup: 'Llanura de Nazca · Sector Este',
        shape: 'nazca_spider',
        scaleWidth: 122,
        scaleHeight: 118,
        laneXRatio: 0.34,
        scanPoints: 300,
        epistemicNote:
          'Figura biomorfa de 46 metros realizada con una única línea continua que nunca se cruza a sí misma.'
      },
      {
        id: 'nazca-condor',
        name: 'Geoglifo del Cóndor Andino',
        shortLabel: 'EL CÓNDOR · NAZCA',
        coordinates: '14°41′50″S 75°07′34″W',
        siteGroup: 'Llanura de Nazca · Pista Solar',
        shape: 'nazca_condor',
        scaleWidth: 144,
        scaleHeight: 124,
        laneXRatio: 0.5,
        scanPoints: 300,
        epistemicNote:
          'Con casi 135 metros de envergadura, sus plumas rectrices se alinean con los grandes trapecios rituales de la pampa.'
      }
    ]
  }
};
