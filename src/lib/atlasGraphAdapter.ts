/**
 * src/lib/atlasGraphAdapter.ts
 * Modelo unificado AtlasGraphData para todas las salas de atlas.thegreatpuzzleproject.com:
 * - fromMapa08Json(): adapta el Mapa #8 local (JSON + GeoJSON)
 * - fromD1PuzzlePayload(): adapta cualquier sala servida desde Cloudflare D1 (/api/v1/puzzles/:tema)
 *
 * Preserva todos los campos ricos necesarios para las futuras 6 lentes (Flowsint, brober, ChartDB, DoubleLoop, Ameliorate, Bookgram).
 */

import type { AtlasCardNode, AtlasCausalEdge } from '../components/visual-core/CausalFlowCanvas';

export type FeedEscalon =
  | 'primaria_academica'
  | 'divulgacion_secundaria'
  | 'alternativo_o_refrito';

export interface FeedDespachoNodeMeta {
  nivel_fuente?: FeedEscalon | string | null;
  escalon?: FeedEscalon | string | null;
  medio?: string | null;
  fecha_publicacion?: string | null;
  fecha_real?: string | null;
  estado_temporal?: string | null;
  lo_que_se_dice?: string | null;
  nucleo_verificable?: string | null;
  reencuadre_tgp?: string | null;
  lectura_mentalidades?: string | null;
  titular?: string | null;
  bajada?: string | null;
  columna_izq_hecho?: string | null;
  columna_der_lectura_tgp?: string | null;
  fuente_principal?: string | null;
}

export interface AtlasEntityNode extends AtlasCardNode {
  slug?: string;
  entityType: string;
  subtype?: string | null;
  wikidataQid?: string | null;
  imageAuthor?: string | null;
  imageLicense?: string | null;
  entityHref?: string | null;
  yearStart?: number | null;
  yearEnd?: number | null;
  epoch?: string | null;
  region?: string | null;
  city?: string | null;
  degree: number;
  dominio?: string | null;
  capaEditorial?: 'archivo_historico' | 'canon_tgp';
  estatutoEpistemico?: string | null;
  soporteEvidencia?: string | null;
  metadata?: Record<string, any> | null;
  feedDespacho?: FeedDespachoNodeMeta | null;
  datosDuros?: Record<string, string | string[]> | null;
  extracto?: string | null;
  galeria?: any[];
  textosPrimarios?: any[];
}

export interface AtlasEntityEdge extends AtlasCausalEdge {
  id: string;
  conectorMaestro?: string | null;
  subArista?: string | null;
  relationLabel?: string | null;
  nivelCerteza?: string | null;
  fuente?: string | null;
  notaBreve?: string | null;
  anioInicio?: string | null;
  anioFin?: string | null;
}

export interface AtlasGraphData {
  slug: string;
  titulo: string;
  descripcion?: string | null;
  dominio?: string | null;
  sourceKind: 'mapa08-json' | 'd1-puzzle';
  nodes: AtlasEntityNode[];
  edges: AtlasEntityEdge[];
  geojson: GeoJSON.FeatureCollection | null;
  perspectives: Array<{ id: string; label: string }>;
  capabilities: {
    hasGeo: boolean;
    hasFlows: boolean;
    hasInstitutional: boolean;
  };
}

const MAPA08_PERSPECTIVES = [
  { id: 'todos', label: 'Todos' },
  { id: 'castilla', label: 'Castilla' },
  { id: 'portugal', label: 'Portugal' },
  { id: 'otomano', label: 'Mundo otomano' },
  { id: 'america', label: 'América' },
  { id: 'rivales', label: 'Rivales y corsarios (s. XVI)' }
];

function computeDegrees(nodeIds: string[], edges: Array<{ source: string; target: string }>): Map<string, number> {
  const deg = new Map<string, number>();
  nodeIds.forEach((id) => deg.set(id, 0));
  edges.forEach((e) => {
    deg.set(e.source, (deg.get(e.source) || 0) + 1);
    deg.set(e.target, (deg.get(e.target) || 0) + 1);
  });
  return deg;
}

export function fromMapa08Json(
  mapa08Data: { id?: string; titulo: string; nodes: any[]; edges: any[] },
  mapa08GeoRaw: string
): AtlasGraphData {
  const rawNodes = (mapa08Data.nodes || []) as AtlasCardNode[];
  const rawEdges = (mapa08Data.edges || []) as AtlasCausalEdge[];
  const degMap = computeDegrees(
    rawNodes.map((n) => n.id),
    rawEdges
  );

  const nodes: AtlasEntityNode[] = rawNodes.map((n) => ({
    ...n,
    slug: n.id,
    entityType: n.phase === 'hito' ? 'Hito' : n.phase === 'causa' ? 'Causa' : 'Consecuencia',
    subtype: n.block,
    wikidataQid: null,
    imageAuthor: null,
    imageLicense: 'Public domain / Wikimedia',
    entityHref: n.wikiUrl || null,
    yearStart: n.year,
    yearEnd: null,
    epoch: 'Edad Moderna (1453–1520)',
    region: n.track === 'america' ? 'América' : n.track === 'europa' ? 'Europa / Afro-Eurasia' : 'Atlántico',
    city: n.portName,
    degree: degMap.get(n.id) || 0,
    dominio: 'poder-archivo-y-epistemologia',
    capaEditorial: 'archivo_historico',
    estatutoEpistemico: 'consenso_documentado',
    soporteEvidencia: 'texto_primario',
    datosDuros: null,
    extracto: n.summary
  }));

  const edges: AtlasEntityEdge[] = rawEdges.map((e, idx) => ({
    ...e,
    id: `m8-e-${idx}-${e.source}-${e.target}`,
    conectorMaestro: 'CAUSALIDAD',
    subArista: null,
    relationLabel: e.label,
    nivelCerteza: 'verificado',
    fuente: 'Archivo Mapa #8 TGP',
    notaBreve: null,
    anioInicio: null,
    anioFin: null
  }));

  let parsedGeo: GeoJSON.FeatureCollection | null = null;
  try {
    parsedGeo = JSON.parse(mapa08GeoRaw) as GeoJSON.FeatureCollection;
  } catch {
    parsedGeo = null;
  }

  return {
    slug: 'la-expansion-ultramarina',
    titulo: mapa08Data.titulo,
    sourceKind: 'mapa08-json',
    nodes,
    edges,
    geojson: parsedGeo,
    perspectives: MAPA08_PERSPECTIVES,
    capabilities: {
      hasGeo: Boolean(parsedGeo),
      hasFlows: true,
      hasInstitutional: true
    }
  };
}

function mapD1TypeToTrack(type: string): 'europa' | 'america' | 'atlantico' {
  const t = (type || '').toLowerCase();
  if (t.includes('obra') || t.includes('concepto') || t.includes('texto')) return 'america';
  if (t.includes('acontecimiento') || t.includes('hito') || t.includes('institucion')) return 'atlantico';
  return 'europa';
}

function mapD1TypeToLabel(type: string): string {
  const t = (type || '').toLowerCase();
  if (t === 'autor' || t === 'persona') return 'Persona';
  if (t === 'obra') return 'Obra';
  if (t === 'concepto') return 'Concepto';
  if (t === 'acontecimiento') return 'Hito';
  if (t === 'lugar' || t === 'sitio') return 'Lugar';
  if (t === 'institucion') return 'Institución';
  return type ? type.charAt(0).toUpperCase() + type.slice(1) : 'Entidad';
}

export function fromD1PuzzlePayload(
  payload: {
    puzzle: string;
    meta?: { titulo?: string; descripcion?: string | null; dominio?: string | null } | null;
    nodes?: any[];
    edges?: any[];
  },
  fallbackTitle?: string
): AtlasGraphData {
  const rawNodes = Array.isArray(payload.nodes) ? payload.nodes : [];
  const rawEdges = Array.isArray(payload.edges) ? payload.edges : [];

  const normalizedEdges: AtlasEntityEdge[] = rawEdges.map((e, idx) => {
    const conector = String(e.conector_maestro || 'VINCULO').trim();
    const label = String(e.verbo_llano || e.relation_label || conector).trim();
    return {
      id: String(e.id || `d1-e-${idx}`),
      source: String(e.source_id),
      target: String(e.target_id),
      label,
      perspectives: ['todos', conector.toLowerCase()],
      conectorMaestro: conector,
      subArista: e.sub_arista || null,
      relationLabel: e.relation_label || label,
      nivelCerteza: e.nivel_certeza || 'verificado',
      fuente: e.fuente || null,
      notaBreve: e.nota_breve || null,
      anioInicio: e.anio_inicio ? String(e.anio_inicio) : null,
      anioFin: e.anio_fin ? String(e.anio_fin) : null
    };
  });

  const degMap = computeDegrees(
    rawNodes.map((n) => String(n.id)),
    normalizedEdges
  );

  // Recolectar conectores por nodo para filtrado por perspectiva
  const nodePerspectives = new Map<string, Set<string>>();
  rawNodes.forEach((n) => {
    nodePerspectives.set(String(n.id), new Set(['todos']));
  });
  normalizedEdges.forEach((e) => {
    const key = (e.conectorMaestro || '').toLowerCase();
    if (!key) return;
    nodePerspectives.get(e.source)?.add(key);
    nodePerspectives.get(e.target)?.add(key);
  });

  const nodes: AtlasEntityNode[] = rawNodes.map((n) => {
    const id = String(n.id);
    const slug = String(n.slug || id);
    const deg = degMap.get(id) || 0;
    const yearStart = typeof n.year_start === 'number' && Number.isFinite(n.year_start) ? n.year_start : null;
    const yearEnd = typeof n.year_end === 'number' && Number.isFinite(n.year_end) ? n.year_end : null;
    const lat = typeof n.lat === 'number' && Number.isFinite(n.lat) ? n.lat : null;
    const lng = typeof n.lng === 'number' && Number.isFinite(n.lng) ? n.lng : null;
    const hasCoords = lat !== null && lng !== null && (lat !== 0 || lng !== 0);
    const thumb =
      n.resolved_image_url ||
      (n.r2_thumb_key
        ? `https://storage.thegreatpuzzleproject.com/${String(n.r2_thumb_key).replace(/^\/+/, '')}`
        : n.primary_image_url || null);
    const entityHref = `/entidad/${encodeURIComponent(slug)}`;
    let parsedMeta: Record<string, any> | null = null;
    if (n.metadata && typeof n.metadata === 'object') {
      parsedMeta = n.metadata;
    } else if (typeof n.metadata_json === 'string' && n.metadata_json.trim()) {
      try {
        parsedMeta = JSON.parse(n.metadata_json);
      } catch {
        parsedMeta = null;
      }
    }
    const rawDispatch =
      parsedMeta?.feed_despacho && typeof parsedMeta.feed_despacho === 'object'
        ? (parsedMeta.feed_despacho as FeedDespachoNodeMeta)
        : null;

    return {
      id,
      slug,
      title: String(n.label || slug),
      summary: String(n.summary || n.enriched_data?.extracto_wiki_es || 'Entidad verificada en el archivo documental de TGP.'),
      thumbnail: thumb,
      wikiUrl: entityHref,
      entityHref,
      year: yearStart ?? 0,
      yearStart,
      yearEnd,
      track: mapD1TypeToTrack(n.type),
      phase: deg >= 4 ? 'hito' : deg >= 2 ? 'causa' : 'consecuencia',
      block: n.epoch || n.region || mapD1TypeToLabel(n.type),
      perspectives: Array.from(nodePerspectives.get(id) || ['todos']),
      coords: hasCoords ? [lng as number, lat as number] : [0, 0],
      portName: n.city_name || n.region || n.epoch || mapD1TypeToLabel(n.type),
      entityType: mapD1TypeToLabel(n.type),
      subtype: n.subtipo_entidad || null,
      wikidataQid: n.wikidata_qid || null,
      imageAuthor: n.img_autor || null,
      imageLicense: n.img_licencia || 'Wikimedia Commons',
      epoch: n.epoch || null,
      region: n.region || null,
      city: n.city_name || null,
      degree: deg,
      galeria: Array.isArray(n.galeria) ? n.galeria : [],
      textosPrimarios: Array.isArray(n.textos_primarios) ? n.textos_primarios : [],
      dominio: n.dominio || payload.meta?.dominio || null,
      capaEditorial: n.capa_editorial === 'canon_tgp' ? 'canon_tgp' : 'archivo_historico',
      estatutoEpistemico: n.estatuto_epistemico || 'consenso_documentado',
      soporteEvidencia: n.soporte_evidencia || null,
      metadata: parsedMeta,
      feedDespacho: rawDispatch,
      datosDuros: n.enriched_data?.datos_duros || null,
      extracto: n.enriched_data?.extracto_wiki_es || n.summary || null,
      hingeToMap9: null,
      hingeToGrafo: null
    };
  });

  // Construir GeoJSON solo si existen nodos con coordenadas válidas
  const geoNodes = nodes.filter((n) => n.coords[0] !== 0 || n.coords[1] !== 0);
  const geojson: GeoJSON.FeatureCollection | null =
    geoNodes.length > 0
      ? {
          type: 'FeatureCollection',
          features: geoNodes.map((n) => ({
            type: 'Feature',
            geometry: {
              type: 'Point',
              coordinates: n.coords
            },
            properties: {
              id: n.id,
              title: n.title,
              year: n.yearStart ?? '',
              portName: n.portName,
              track: n.track,
              perspectives: n.perspectives
            }
          }))
        }
      : null;

  // Construir filtros de perspectiva dinámicos según los conectores reales de la sala
  const connectorSet = new Set<string>();
  normalizedEdges.forEach((e) => {
    if (e.conectorMaestro) connectorSet.add(e.conectorMaestro);
  });

  const perspectives: Array<{ id: string; label: string }> = [
    { id: 'todos', label: 'Todos' },
    ...Array.from(connectorSet)
      .slice(0, 6)
      .map((c) => ({
        id: c.toLowerCase(),
        label: c.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (ch) => ch.toUpperCase())
      }))
  ];

  const titulo =
    payload.meta?.titulo && payload.meta.titulo !== payload.puzzle
      ? payload.meta.titulo
      : fallbackTitle || payload.puzzle.replace(/-/g, ' ');

  return {
    slug: payload.puzzle,
    titulo,
    descripcion: payload.meta?.descripcion || null,
    dominio: payload.meta?.dominio || null,
    sourceKind: 'd1-puzzle',
    nodes,
    edges: normalizedEdges,
    geojson,
    perspectives,
    capabilities: {
      hasGeo: geoNodes.length > 0,
      hasFlows: false,
      hasInstitutional: false
    }
  };
}
