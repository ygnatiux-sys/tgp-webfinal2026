/**
 * src/components/bento-graph/canvas/BentoDissectionView.tsx
 * FASE 1B + FASE 1C — Vista "Mesa de Disección" (Six Degrees of Francis Bacon).
 * - Componente 100 % desacoplado (`DissectionNode` / `DissectionEdge`), reutilizable en `grafo` y `atlas`.
 * - Panel lateral izquierdo plegable con 3 secciones en acordeón:
 *   1) Inspector de Entidad Y de Arista (con botón manual bajo demanda a Turso 1.514 libros).
 *   2) Lentes Matemáticos en cliente (cero gasto de IA): Puentes de Intermediación (Brandes),
 *      Camino más corto (Dijkstra sobre capa activa), Detector de Islas y Detector de Ausencias (±N años).
 *   3) Maqueta visual bloqueada de Edición de Aristas (lista para conectar a D1 en Fase 1D).
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeConnectedIslands,
  computeDatasetYearBounds,
  computeDissectionSubgraph,
  computeShortestPath,
  computeStructuralAbsences,
  rankBridgeNodes,
  resolveDissectionEdgeLayer,
  type DissectionDegreeLimit,
  type DissectionEdge,
  type DissectionLayerFilter,
  type DissectionNode
} from '../../../lib/dissectionMath';

export interface DissectionSelectionSummary<
  N extends DissectionNode = DissectionNode,
  E extends DissectionEdge = DissectionEdge
> {
  nodes: N[];
  edges: E[];
}

export interface TursoBookHit {
  excerpt: string;
  book: string;
  author: string;
  estatuto: string;
}

export interface BentoDissectionViewProps<
  N extends DissectionNode = DissectionNode,
  E extends DissectionEdge = DissectionEdge
> {
  nodes: N[];
  edges: E[];
  initialPivotNodeId?: string | null;
  tursoEndpoint?: string;
  edgesEndpoint?: string;
  readOnlyEdges?: boolean;
  enableAiTools?: boolean;
  openFullCardLabel?: string;
  catalogNodes?: N[];
  activePuzzleSlug?: string | null;
  activePuzzleEstado?: 'borrador' | 'publicado' | null;
  onSelectNode?: (node: N) => void;
  onOpenFullCard?: (node: N) => void;
  onRefreshGraph?: () => void;
  onAnalyzeCropWithFlash?: (selection: DissectionSelectionSummary<N, E>) => void;
  onCropSelectionChange?: (selection: DissectionSelectionSummary<N, E>) => void;
}

const CLOSED_CONNECTORS_BY_LAYER: Record<'analitica' | 'analogica', Array<{ id: string; label: string; hint: string }>> = {
  analitica: [
    { id: 'DERIVA_DE', label: 'DERIVA_DE', hint: 'Posterior (Origen) deriva de Precursor (Destino)' },
    { id: 'SITUADO_EN', label: 'SITUADO_EN', hint: 'Entidad situada en lugar, corte o institución' },
    { id: 'DESMONTA_A', label: 'DESMONTA_A', hint: 'Crítica, refutación o cisma documentado' }
  ],
  analogica: [
    { id: 'RESUENA_CON', label: 'RESUENA_CON', hint: 'Paralelo mítico, simbólico o técnico convergente' },
    { id: 'MUTA_EN', label: 'MUTA_EN', hint: 'Metamorfosis de soporte, sincretismo o reemplazo' },
    { id: 'ENCARNA_HIPOTESIS', label: 'ENCARNA_HIPOTESIS', hint: 'Simboliza o funciona como síntoma histórico' }
  ]
};

const NODE_KIND_PALETTE: Record<string, { fill: string; border: string; label: string }> = {
  autor: { fill: '#C89B54', border: '#E5C17B', label: 'Autor / Persona' },
  persona: { fill: '#C89B54', border: '#E5C17B', label: 'Persona' },
  obra: { fill: '#5F87A8', border: '#8FB6D8', label: 'Obra / Fuente' },
  concepto: { fill: '#8B74A8', border: '#B49DD2', label: 'Concepto / Símbolo' },
  concepto_simbolo: { fill: '#8B74A8', border: '#B49DD2', label: 'Concepto / Símbolo' },
  acontecimiento: { fill: '#A86454', border: '#D48A78', label: 'Acontecimiento / Lugar' },
  hecho: { fill: '#A86454', border: '#D48A78', label: 'Hecho' },
  lugar: { fill: '#5B8C7A', border: '#85B8A5', label: 'Lugar' },
  institucion: { fill: '#7E8863', border: '#A8B38A', label: 'Institución' }
};

function resolveNodePalette(node: DissectionNode) {
  const key = String(node.subtipo_entidad || node.type || 'autor').toLowerCase();
  return NODE_KIND_PALETTE[key] || { fill: '#9A845C', border: '#DFBE82', label: 'Entidad' };
}

function resolveNodeRagBooks(node: DissectionNode) {
  const count = Number(node.rag_books_count || 0);
  let preview = Array.isArray(node.rag_books_preview) ? node.rag_books_preview : [];
  if (preview.length === 0 && node.rag_books_preview_json) {
    try {
      const parsed = JSON.parse(node.rag_books_preview_json);
      if (Array.isArray(parsed)) preview = parsed;
    } catch {}
  }
  return { count, preview };
}

type AccordionSection = 'inspector' | 'lenses' | 'editor';

export function BentoDissectionView<
  N extends DissectionNode = DissectionNode,
  E extends DissectionEdge = DissectionEdge
>({
  nodes,
  edges,
  initialPivotNodeId = null,
  tursoEndpoint = '/api/bento-graph/smart-assistant',
  edgesEndpoint = '/api/bento-graph/edges',
  readOnlyEdges = false,
  enableAiTools = true,
  openFullCardLabel = 'Abrir ficha completa / Run Soma ↗',
  catalogNodes,
  activePuzzleSlug = null,
  activePuzzleEstado = null,
  onSelectNode,
  onOpenFullCard,
  onRefreshGraph,
  onAnalyzeCropWithFlash,
  onCropSelectionChange
}: BentoDissectionViewProps<N, E>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<any>(null);

  const yearBounds = useMemo(() => computeDatasetYearBounds(nodes), [nodes]);

  // Barra superior Six Degrees
  const [pivotNodeId, setPivotNodeId] = useState<string | null>(initialPivotNodeId);
  const [pivotQuery, setPivotQuery] = useState<string>('');
  const [pivotDropdownOpen, setPivotDropdownOpen] = useState<boolean>(false);
  const [degreeLimit, setDegreeLimit] = useState<DissectionDegreeLimit>('all');
  const [layerFilter, setLayerFilter] = useState<DissectionLayerFilter>('all');
  const [yearMinInput, setYearMinInput] = useState<string>('');
  const [yearMaxInput, setYearMaxInput] = useState<string>('');
  const [includeUndated, setIncludeUndated] = useState<boolean>(true);
  const [hideIsolated, setHideIsolated] = useState<boolean>(false);
  const [maxVisibleNodes, setMaxVisibleNodes] = useState<number>(100);
  const [pointerMode, setPointerMode] = useState<'pan' | 'box'>('pan');
  const [showPortraits, setShowPortraits] = useState<boolean>(false);

  // Hover cards flotantes (nodos con miniatura TGP y aristas con relación)
  const [hoveredNodeTip, setHoveredNodeTip] = useState<{ node: N; x: number; y: number } | null>(null);
  const [hoveredEdgeTip, setHoveredEdgeTip] = useState<{
    edge: E;
    sourceLabel: string;
    targetLabel: string;
    x: number;
    y: number;
  } | null>(null);

  // Recorte manual activo (subgrafo seleccionado)
  const [croppedNodeIds, setCroppedNodeIds] = useState<string[]>([]);

  // Sección 3 (Fase 1D): Formulario de Creación / Refuerzo de Aristas en D1
  const [edgeSourceId, setEdgeSourceId] = useState<string>('');
  const [edgeTargetId, setEdgeTargetId] = useState<string>('');
  const [edgeLayer, setEdgeLayer] = useState<'analitica' | 'analogica'>('analitica');
  const [edgeRelationType, setEdgeRelationType] = useState<string>('DERIVA_DE');
  const [edgeRelationLabel, setEdgeRelationLabel] = useState<string>('');
  const [edgePeriod, setEdgePeriod] = useState<string>('');
  const [edgeBookSource, setEdgeBookSource] = useState<string>('');
  const [edgeEvidenceNote, setEdgeEvidenceNote] = useState<string>('');
  const [edgeSaving, setEdgeSaving] = useState<boolean>(false);
  const [edgeFeedback, setEdgeFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Fase 1C — Panel lateral izquierdo plegable + Acordeón
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [openSections, setOpenSections] = useState<Record<AccordionSection, boolean>>({
    inspector: true,
    lenses: true,
    editor: false
  });

  // Sección 1: Inspector de Nodo O Arista + Consulta manual a Turso
  const [inspectedNodeId, setInspectedNodeId] = useState<string | null>(initialPivotNodeId);
  const [inspectedEdgeId, setInspectedEdgeId] = useState<string | null>(null);
  const [tursoState, setTursoState] = useState<{
    forNodeId: string | null;
    loading: boolean;
    hits: TursoBookHit[];
    notice: string | null;
    error: string | null;
  }>({ forNodeId: null, loading: false, hits: [], notice: null, error: null });
  const [tursoModalOpen, setTursoModalOpen] = useState<boolean>(false);
  const [copiedCitationKey, setCopiedCitationKey] = useState<string | null>(null);

  // Sync en tandas Turso -> D1 (Fase 2B-1B, solo en grafo.* / local)
  const [syncModalOpen, setSyncModalOpen] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<{
    running: boolean;
    mode: 'dry-run' | 'write' | null;
    progressText: string;
    error: string | null;
    sample: Array<{
      id: string;
      label: string;
      ownedCount: number;
      mentionCount: number;
      totalCount: number;
      preview: Array<{ titulo: string; autor: string; tipo: string }>;
    }>;
  }>({ running: false, mode: null, progressText: '', error: null, sample: [] });

  // Importador privado de lotes JSON / Texto suelto -> Flash (Fase 2B-2, solo grafo.* / local)
  const [importModalOpen, setImportModalOpen] = useState<boolean>(false);
  const [importTab, setImportTab] = useState<'json' | 'raw'>('json');
  const [importJsonText, setImportJsonText] = useState<string>('');
  const [importRawText, setImportRawText] = useState<string>('');
  const [importTemplateCopied, setImportTemplateCopied] = useState<boolean>(false);
  const [importConverting, setImportConverting] = useState<boolean>(false);
  const [importSubmitting, setImportSubmitting] = useState<boolean>(false);
  const [importApproving, setImportApproving] = useState<boolean>(false);
  const [importFeedback, setImportFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [importPreview, setImportPreview] = useState<{
    valid: boolean;
    puzzleSlug: string;
    nodesCount: number;
    edgesCount: number;
    errors: string[];
    warnings: string[];
    payload: any;
  } | null>(null);
  const [ingestedBatchIds, setIngestedBatchIds] = useState<{
    nodeIds: string[];
    edgeIds: string[];
  } | null>(null);

  const MAESTRO_SUB_MAP: Record<string, string[]> = {
    SITUADO_EN: ['marco_espacio_tiempo', 'pertenece_a'],
    DERIVA_DE: ['autoria_o_fuente', 'genealogia_o_influencia'],
    DESMONTA_A: ['refuta_o_corrige', 'rompe_o_polemiza'],
    MUTA_EN: ['metamorfosis_soporte', 'reemplaza_o_retoma'],
    RESUENA_CON: ['paralelo_mitico_simbolico', 'tecnica_convergente'],
    ENCARNA_HIPOTESIS: ['simboliza', 'sintoma_de']
  };

  const buildGeminiBatchTemplate = () => {
    const slug = activePuzzleSlug || 'gnosticismo';
    return JSON.stringify(
      {
        puzzle_slug: slug,
        _instrucciones: {
          conectores_cerrados: MAESTRO_SUB_MAP,
          regla_deriva_de: 'source_ref = Posterior/Derivado -> target_ref = Precursor/Matriz'
        },
        nodes: [
          {
            label: 'Ejemplo Autor Posterior',
            slug: 'ejemplo-autor-posterior',
            type: 'autor',
            subtipo_entidad: 'persona',
            wikidata_qid: null,
            year_start: 150,
            year_end: 215,
            epoch: 'Siglo II d.C.',
            summary: 'Síntesis breve verificada.'
          },
          {
            label: 'Ejemplo Matriz Precursora',
            slug: 'ejemplo-matriz-precursora',
            type: 'concepto',
            subtipo_entidad: 'concepto_simbolo',
            wikidata_qid: null,
            year_start: null,
            year_end: null,
            epoch: 'Antigüedad Tardía',
            summary: 'Concepto o escuela matriz.'
          }
        ],
        edges: [
          {
            source_ref: 'ejemplo-autor-posterior',
            target_ref: 'ejemplo-matriz-precursora',
            relation_type: 'DERIVA_DE',
            sub_arista: 'genealogia_o_influencia',
            relation_label: 'Deriva de la tradición',
            nivel_certeza: 'verificado',
            fuente: 'Autor, Título del Libro (Año), p. X',
            nota_breve: 'Cita o evidencia documental breve.'
          }
        ]
      },
      null,
      2
    );
  };

  const validateAndPreviewBatch = (rawJson: string) => {
    setImportFeedback(null);
    setIngestedBatchIds(null);
    let parsed: any;
    try {
      parsed = JSON.parse(rawJson);
    } catch (e: any) {
      setImportPreview({
        valid: false,
        puzzleSlug: activePuzzleSlug || '',
        nodesCount: 0,
        edgesCount: 0,
        errors: [`JSON inválido: ${e?.message || 'error de sintaxis'}`],
        warnings: [],
        payload: null
      });
      return;
    }

    const errs: string[] = [];
    const warns: string[] = [];
    const pSlug = String(activePuzzleSlug || parsed?.puzzle_slug || '')
      .trim()
      .toLowerCase();
    if (!pSlug || !/^[a-z0-9-]+$/.test(pSlug)) {
      errs.push('Falta puzzle_slug válido (ej. gnosticismo).');
    }

    const batchNodes = Array.isArray(parsed?.nodes) ? parsed.nodes : [];
    const batchEdges = Array.isArray(parsed?.edges) ? parsed.edges : [];
    if (batchNodes.length === 0 && batchEdges.length === 0) {
      errs.push('El lote debe incluir al menos 1 nodo o 1 arista.');
    }

    batchNodes.forEach((n: any, idx: number) => {
      if (!String(n?.label || '').trim()) errs.push(`Nodo[${idx}]: falta label.`);
      if (!['autor', 'obra', 'concepto', 'acontecimiento'].includes(String(n?.type || ''))) {
        errs.push(`Nodo[${idx}] (${n?.label || '?'}): type inválido '${n?.type}'.`);
      }
    });

    batchEdges.forEach((e: any, idx: number) => {
      const rel = String(e?.relation_type || '').trim();
      const sub = String(e?.sub_arista || '').trim();
      const fuente = String(e?.fuente || e?.book_or_source_title || '').trim();
      if (!MAESTRO_SUB_MAP[rel]?.includes(sub)) {
        errs.push(`Arista[${idx}]: sub_arista '${sub}' no corresponde a '${rel}'.`);
      }
      if (!String(e?.relation_label || '').trim()) {
        errs.push(`Arista[${idx}]: falta relation_label.`);
      }
      if (!fuente) {
        errs.push(`Arista[${idx}]: falta fuente bibliográfica obligatoria.`);
      } else if (fuente.includes('[CITAR FUENTE]')) {
        warns.push(`Arista[${idx}]: contiene marcador [CITAR FUENTE]; completá la fuente antes de aprobar.`);
      }
      if (!(e?.source_ref || e?.source_qid || e?.source_slug || e?.source_id)) {
        errs.push(`Arista[${idx}]: falta source_ref.`);
      }
      if (!(e?.target_ref || e?.target_qid || e?.target_slug || e?.target_id)) {
        errs.push(`Arista[${idx}]: falta target_ref.`);
      }
    });

    setImportPreview({
      valid: errs.length === 0,
      puzzleSlug: pSlug,
      nodesCount: batchNodes.length,
      edgesCount: batchEdges.length,
      errors: errs,
      warnings: warns,
      payload: { ...parsed, puzzle_slug: pSlug }
    });
  };

  const handleConvertRawWithFlash = async () => {
    if (!importRawText.trim()) return;
    setImportConverting(true);
    setImportFeedback(null);
    try {
      const res = await fetch(tursoEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'raw-to-batch',
          prompt: importRawText.trim(),
          puzzleSlug: activePuzzleSlug || 'gnosticismo'
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        throw new Error(
          'Protegido: iniciá sesión desde grafo.thegreatpuzzleproject.com con Cloudflare Access'
        );
      }
      if (!res.ok || !data?.ok || !data?.batch) {
        throw new Error(data?.error || `Error HTTP ${res.status}`);
      }
      const formatted = JSON.stringify(data.batch, null, 2);
      setImportJsonText(formatted);
      validateAndPreviewBatch(formatted);
      setImportTab('json');
    } catch (err: any) {
      setImportFeedback({ type: 'err', text: err?.message || 'Error convirtiendo texto con Flash.' });
    } finally {
      setImportConverting(false);
    }
  };

  const handleSendToAduana = async () => {
    if (!importPreview?.valid || !importPreview.payload) return;
    setImportSubmitting(true);
    setImportFeedback(null);
    try {
      const res = await fetch('/api/v1/colab-ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(importPreview.payload)
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        throw new Error(
          'Protegido: iniciá sesión desde grafo.thegreatpuzzleproject.com con Cloudflare Access'
        );
      }
      if (!res.ok && !data?.aduana) {
        throw new Error(data?.error || `Error HTTP ${res.status}`);
      }
      const nodeIds = Array.isArray(data?.aduana?.node_ids) ? data.aduana.node_ids : [];
      const edgeIds = Array.isArray(data?.aduana?.edge_ids) ? data.aduana.edge_ids : [];
      setIngestedBatchIds({ nodeIds, edgeIds });
      const errNote =
        Array.isArray(data?.errors) && data.errors.length > 0
          ? ` (con ${data.errors.length} avisos: ${data.errors[0]})`
          : '';
      setImportFeedback({
        type: 'ok',
        text: `Enviado a Aduana en pendiente: ${data?.aduana?.nodes_upserted || 0} nodos · ${
          data?.aduana?.edges_upserted || 0
        } aristas${errNote}.`
      });
    } catch (err: any) {
      setImportFeedback({ type: 'err', text: err?.message || 'Error enviando lote a Aduana.' });
    } finally {
      setImportSubmitting(false);
    }
  };

  const handleApproveBatchNow = async () => {
    if (!ingestedBatchIds) return;
    if (ingestedBatchIds.nodeIds.length === 0 && ingestedBatchIds.edgeIds.length === 0) {
      setImportFeedback({ type: 'err', text: 'No hay IDs nuevos de este lote para aprobar.' });
      return;
    }
    setImportApproving(true);
    setImportFeedback(null);
    try {
      const res = await fetch('/api/v1/aduana', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          node_ids: ingestedBatchIds.nodeIds,
          edge_ids: ingestedBatchIds.edgeIds
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        throw new Error(
          'Protegido: iniciá sesión desde grafo.thegreatpuzzleproject.com con Cloudflare Access'
        );
      }
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `Error HTTP ${res.status}`);
      }
      setImportFeedback({
        type: 'ok',
        text: `✓ Lote aprobado en D1 (${ingestedBatchIds.nodeIds.length} nodos · ${ingestedBatchIds.edgeIds.length} aristas). Refrescando grafo...`
      });
      setIngestedBatchIds(null);
      onRefreshGraph?.();
    } catch (err: any) {
      setImportFeedback({ type: 'err', text: err?.message || 'Error aprobando el lote.' });
    } finally {
      setImportApproving(false);
    }
  };

  const runTursoCountsSync = async (dryRun: boolean) => {
    setSyncStatus({
      running: true,
      mode: dryRun ? 'dry-run' : 'write',
      progressText: dryRun
        ? 'Consultando muestra de 15 nodos en Turso...'
        : 'Iniciando actualización en tandas de 15 nodos...',
      error: null,
      sample: []
    });
    try {
      let offset = 0;
      let totalProcessed = 0;
      let totalNodes = 0;
      const collectedSample: typeof syncStatus.sample = [];

      // eslint-disable-next-line no-constant-condition
      while (true) {
        const res = await fetch('/api/bento-graph/sync-turso-counts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dryRun, offset, limit: 15 })
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          throw new Error(
            'Protegido: iniciá sesión desde grafo.thegreatpuzzleproject.com con Cloudflare Access'
          );
        }
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || `Error HTTP ${res.status}`);
        }
        totalNodes = Number(data.totalNodes || 0);
        totalProcessed += Number(data.processed || 0);
        if (Array.isArray(data.sample)) {
          for (const item of data.sample) {
            if (collectedSample.length < 15) collectedSample.push(item);
          }
        }
        setSyncStatus((prev) => ({
          ...prev,
          progressText: dryRun
            ? `Muestra lista: ${totalProcessed} de ${totalNodes} nodos analizados (sin escribir en D1).`
            : `Actualizados ${totalProcessed} / ${totalNodes} nodos en D1...`,
          sample: collectedSample
        }));

        if (dryRun || !data.hasMore) break;
        offset = Number(data.nextOffset || offset + 15);
      }

      if (!dryRun) {
        setSyncStatus((prev) => ({
          ...prev,
          running: false,
          progressText: `✓ Sincronización completa: ${totalProcessed} nodos actualizados en D1.`
        }));
        onRefreshGraph?.();
      } else {
        setSyncStatus((prev) => ({ ...prev, running: false }));
      }
    } catch (err: any) {
      setSyncStatus((prev) => ({
        ...prev,
        running: false,
        error: err?.message || 'No se pudo completar la sincronización con Turso.'
      }));
    }
  };

  // Sección 2: Lentes Matemáticos
  const [bridgesEnabled, setBridgesEnabled] = useState<boolean>(false);
  const [pathNodeAId, setPathNodeAId] = useState<string>('');
  const [pathNodeBId, setPathNodeBId] = useState<string>('');
  const [activeIslandIndex, setActiveIslandIndex] = useState<number | null>(null);
  const [absencesEnabled, setAbsencesEnabled] = useState<boolean>(false);
  const [absenceWindowYears, setAbsenceWindowYears] = useState<number>(30);

  const pivotSearchRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (ev: MouseEvent) => {
      if (pivotSearchRef.current && !pivotSearchRef.current.contains(ev.target as Node)) {
        setPivotDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (pivotNodeId && !nodes.some((n) => n.id === pivotNodeId)) {
      setPivotNodeId(null);
      setPivotQuery('');
    }
  }, [nodes, pivotNodeId]);

  const parsedYearMin = useMemo(() => {
    const t = yearMinInput.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }, [yearMinInput]);

  const parsedYearMax = useMemo(() => {
    const t = yearMaxInput.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }, [yearMaxInput]);

  // 1. Subgrafo visible
  const subgraph = useMemo(
    () =>
      computeDissectionSubgraph(nodes, edges, {
        pivotNodeId,
        degreeLimit: pivotNodeId ? degreeLimit : 'all',
        layerFilter,
        yearMin: parsedYearMin,
        yearMax: parsedYearMax,
        includeUndated,
        hideIsolated,
        maxVisibleNodes
      }),
    [
      nodes,
      edges,
      pivotNodeId,
      degreeLimit,
      layerFilter,
      parsedYearMin,
      parsedYearMax,
      includeUndated,
      hideIsolated,
      maxVisibleNodes
    ]
  );

  const visibleNodeMap = useMemo(
    () => new Map<string, N>(subgraph.visibleNodes.map((n) => [n.id, n])),
    [subgraph.visibleNodes]
  );

  const allNodeMap = useMemo(
    () => new Map<string, N>(nodes.map((n) => [n.id, n])),
    [nodes]
  );

  // 2. Lentes matemáticos calculados en cliente (cero llamadas de IA)
  const bridgeAnalysis = useMemo(
    () => rankBridgeNodes(subgraph.visibleNodes, subgraph.visibleEdges, subgraph.degreeByNode, 7),
    [subgraph.visibleNodes, subgraph.visibleEdges, subgraph.degreeByNode]
  );

  const islands = useMemo(
    () => computeConnectedIslands(subgraph.visibleNodes, subgraph.visibleEdges, subgraph.degreeByNode),
    [subgraph.visibleNodes, subgraph.visibleEdges, subgraph.degreeByNode]
  );

  const shortestPath = useMemo(() => {
    if (!pathNodeAId || !pathNodeBId) return null;
    return computeShortestPath(subgraph.visibleNodes, subgraph.visibleEdges, pathNodeAId, pathNodeBId);
  }, [subgraph.visibleNodes, subgraph.visibleEdges, pathNodeAId, pathNodeBId]);

  const absences = useMemo(() => {
    if (!absencesEnabled) return [];
    return computeStructuralAbsences(subgraph.visibleNodes, subgraph.visibleEdges, {
      yearWindow: absenceWindowYears,
      minSharedNeighbors: 2,
      maxResults: 20
    });
  }, [absencesEnabled, absenceWindowYears, subgraph.visibleNodes, subgraph.visibleEdges]);

  // Limpiar isla activa si cambia el subgrafo
  useEffect(() => {
    setActiveIslandIndex(null);
  }, [subgraph.visibleNodes.length, layerFilter, pivotNodeId]);

  const sortedVisibleNodesAlpha = useMemo(
    () => [...subgraph.visibleNodes].sort((a, b) => a.label.localeCompare(b.label, 'es')),
    [subgraph.visibleNodes]
  );

  const edgeCatalogNodesAlpha = useMemo(() => {
    const sourcePool = catalogNodes && catalogNodes.length > 0 ? catalogNodes : subgraph.visibleNodes;
    return [...sourcePool].sort((a, b) => a.label.localeCompare(b.label, 'es'));
  }, [catalogNodes, subgraph.visibleNodes]);

  const pivotMatches = useMemo(() => {
    const q = pivotQuery.trim().toLowerCase();
    const sorted = [...nodes].sort((a, b) => a.label.localeCompare(b.label, 'es'));
    if (!q) return sorted.slice(0, 40);
    return sorted.filter((n) => n.label.toLowerCase().includes(q)).slice(0, 30);
  }, [nodes, pivotQuery]);

  const activePivotNode = useMemo(
    () => (pivotNodeId ? allNodeMap.get(pivotNodeId) || null : null),
    [allNodeMap, pivotNodeId]
  );

  const inspectedNode = useMemo(
    () => (inspectedNodeId ? allNodeMap.get(inspectedNodeId) || null : null),
    [allNodeMap, inspectedNodeId]
  );

  const inspectedEdge = useMemo(
    () => (inspectedEdgeId ? subgraph.visibleEdges.find((e) => e.id === inspectedEdgeId) || null : null),
    [subgraph.visibleEdges, inspectedEdgeId]
  );

  // Estadísticas del recorte activo y elevación al contenedor padre (`BentoGraphCanvas`)
  const cropStats = useMemo(() => {
    if (croppedNodeIds.length === 0) {
      return { nodes: [] as N[], edges: [] as E[] };
    }
    const selectedNodes = croppedNodeIds
      .map((id) => visibleNodeMap.get(id))
      .filter((n): n is N => Boolean(n));
    const selectedSet = new Set(selectedNodes.map((n) => n.id));
    const inducedEdges = subgraph.visibleEdges.filter(
      (e) => selectedSet.has(e.source_id) && selectedSet.has(e.target_id)
    );
    return { nodes: selectedNodes, edges: inducedEdges };
  }, [croppedNodeIds, visibleNodeMap, subgraph.visibleEdges]);

  useEffect(() => {
    onCropSelectionChange?.(cropStats);
  }, [cropStats, onCropSelectionChange]);

  // Consulta MANUAL bajo demanda a Turso (solo lectura, nunca automática en clic de nodo)
  const handleManualTursoLookup = async (node: N) => {
    setTursoState({ forNodeId: node.id, loading: true, hits: [], notice: null, error: null });
    try {
      const res = await fetch(tursoEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'turso-mentions',
          prompt: node.label,
          focusNodes: [{ id: node.id, label: node.label }]
        })
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      setTursoState({
        forNodeId: node.id,
        loading: false,
        hits: Array.isArray(data.hits) ? data.hits : [],
        notice: data.configured === false ? data.notice : null,
        error: null
      });
    } catch {
      setTursoState({
        forNodeId: node.id,
        loading: false,
        hits: [],
        notice:
          'Endpoint de Turso no disponible en este servidor local sin Pages Functions (.dev.vars). En Cloudflare Pages consulta los 1.514 libros.',
        error: null
      });
    }
  };

  // Construcción del lienzo Cytoscape base
  useEffect(() => {
    let destroyed = false;

    (async () => {
      if (!containerRef.current) return;
      const cytoscapeModule = await import('cytoscape');
      const cytoscape = cytoscapeModule.default || (cytoscapeModule as any);
      if (destroyed || !containerRef.current) return;

      if (cyRef.current) {
        cyRef.current.destroy();
        cyRef.current = null;
      }

      const elements: any[] = [];
      for (const n of subgraph.visibleNodes) {
        const deg = subgraph.degreeByNode.get(n.id) || 0;
        // Ajuste 1: Puntos sobrios tipo Six Degrees (16px a 34px según grado; +6px en modo Retratos)
        const rawSize = Math.max(16, Math.min(34, 16 + Math.round(Math.sqrt(deg) * 4.8)));
        const baseSize = showPortraits ? Math.max(30, rawSize + 10) : rawSize;
        const pal = resolveNodePalette(n);
        const isPivot = pivotNodeId === n.id;
        const imgUrl = n.primary_image_url && /^https?:\/\//i.test(n.primary_image_url) ? n.primary_image_url : '';

        elements.push({
          data: {
            id: n.id,
            label: n.label,
            baseSize: isPivot ? Math.max(baseSize + 6, 30) : baseSize,
            size: isPivot ? Math.max(baseSize + 6, 30) : baseSize,
            fillColor: isPivot ? '#DFBE82' : pal.fill,
            borderColor: isPivot ? '#FFF3D1' : pal.border,
            isPivot: isPivot ? 'yes' : 'no',
            img: imgUrl
          },
          classes: showPortraits && imgUrl ? 'portrait-node' : ''
        });
      }

      for (const e of subgraph.visibleEdges) {
        const layer = resolveDissectionEdgeLayer(e);
        elements.push({
          data: {
            id: e.id,
            source: e.source_id,
            target: e.target_id,
            layer,
            relLabel: e.relation_type || e.relation_label || '',
            isAbsence: 'no'
          }
        });
      }

      const isSmallSubgraph = subgraph.visibleNodes.length <= 25;
      const useConcentric = Boolean(
        pivotNodeId &&
          !isSmallSubgraph &&
          subgraph.visibleNodes.some((n) => n.id === pivotNodeId)
      );

      const cy = cytoscape({
        container: containerRef.current,
        elements,
        boxSelectionEnabled: true,
        selectionType: 'additive',
        userPanningEnabled: pointerMode === 'pan',
        wheelSensitivity: 0.24,
        minZoom: 0.16,
        maxZoom: 3.4,
        style: [
          {
            selector: 'node',
            style: {
              shape: 'ellipse',
              width: 'data(size)',
              height: 'data(size)',
              'background-color': 'data(fillColor)',
              'background-opacity': 0.92,
              'border-width': 1.6,
              'border-color': 'data(borderColor)',
              label: 'data(label)',
              color: '#EAE5DA',
              'font-family': 'Inter, Plus Jakarta Sans, system-ui, sans-serif',
              'font-size': 10,
              'font-weight': 500,
              'text-valign': 'bottom',
              'text-halign': 'center',
              'text-margin-y': 5,
              'text-background-color': '#121413',
              'text-background-opacity': 0.82,
              'text-background-padding': '2px',
              'text-background-shape': 'roundrectangle',
              'text-max-width': '125px',
              'text-wrap': 'wrap'
            }
          },
          {
            selector: 'node.portrait-node',
            style: {
              'background-image': 'data(img)',
              'background-image-crossorigin': 'null' as any,
              'background-fit': 'cover',
              'background-position-y': '22%',
              'background-clip': 'node',
              'border-width': 2.2,
              'border-color': '#DFBE82'
            }
          },
          {
            selector: 'node[isPivot = "yes"]',
            style: {
              'border-width': 3,
              'font-weight': 700,
              color: '#FFF6DE'
            }
          },
          {
            selector: 'node.bridge-highlight',
            style: {
              'border-width': 3.2,
              'border-color': '#F5D061',
              'background-color': '#D99B38',
              color: '#FFF8E6',
              'font-weight': 700
            }
          },
          {
            selector: 'node.lens-dimmed',
            style: {
              opacity: 0.18
            }
          },
          {
            selector: 'node.path-highlight',
            style: {
              opacity: 1,
              'border-width': 3.5,
              'border-color': '#FFF3D1',
              'background-color': '#DFBE82',
              color: '#FFFFFF',
              'font-weight': 700
            }
          },
          {
            selector: 'node.island-highlight',
            style: {
              opacity: 1,
              'border-width': 2.8,
              'border-color': '#E5C17B'
            }
          },
          {
            selector: 'node:selected',
            style: {
              'border-width': 3.2,
              'border-color': '#F5D061',
              'background-color': '#E2B45A',
              'overlay-color': '#DFBE82',
              'overlay-padding': 4,
              'overlay-opacity': 0.18
            }
          },
          {
            selector: 'edge',
            style: {
              width: 1.4,
              'curve-style': 'bezier',
              'target-arrow-shape': 'triangle',
              'arrow-scale': 0.85,
              'line-color': '#A8894E',
              'target-arrow-color': '#A8894E',
              opacity: 0.78,
              'overlay-padding': 8,
              'overlay-opacity': 0
            }
          },
          {
            selector: 'edge[layer = "analitica"]',
            style: {
              'line-style': 'solid',
              'line-color': '#C8A25A',
              'target-arrow-color': '#C8A25A'
            }
          },
          {
            selector: 'edge[layer = "analogica"]',
            style: {
              'line-style': 'dashed',
              'line-dash-pattern': [6, 4],
              'line-color': '#879B8F',
              'target-arrow-color': '#879B8F'
            }
          },
          {
            selector: 'edge.edge-hovered',
            style: {
              width: 2.6,
              opacity: 1,
              'line-color': '#F5D061',
              'target-arrow-color': '#F5D061',
              'overlay-color': '#DFBE82',
              'overlay-padding': 6,
              'overlay-opacity': 0.14
            }
          },
          {
            selector: 'edge.absence-edge',
            style: {
              width: 1.8,
              'line-style': 'dashed',
              'line-dash-pattern': [3, 5],
              'line-color': '#D97757',
              'target-arrow-shape': 'none',
              opacity: 0.88
            }
          },
          {
            selector: 'edge.lens-dimmed',
            style: {
              opacity: 0.1
            }
          },
          {
            selector: 'edge.path-highlight',
            style: {
              width: 3,
              opacity: 1,
              'line-color': '#F5D061',
              'target-arrow-color': '#F5D061'
            }
          },
          {
            selector: 'edge:selected',
            style: {
              width: 2.8,
              opacity: 1,
              'line-color': '#F5D061',
              'target-arrow-color': '#F5D061'
            }
          }
        ],
        layout: useConcentric
          ? ({
              name: 'concentric',
              animate: false,
              padding: 64,
              avoidOverlap: true,
              nodeDimensionsIncludeLabels: true,
              minNodeSpacing: 52,
              concentric: (ele: any) => {
                const dist = subgraph.hopDistanceByNode.get(ele.id()) ?? 4;
                return 10 - Math.min(9, dist);
              },
              levelWidth: () => 1
            } as any)
          : ({
              name: 'cose',
              animate: false,
              padding: isSmallSubgraph ? 34 : 64,
              avoidOverlap: true,
              nodeDimensionsIncludeLabels: true,
              nodeOverlap: isSmallSubgraph ? 18 : 24,
              componentSpacing: isSmallSubgraph ? 65 : 95,
              nodeRepulsion: () => (isSmallSubgraph ? 16000 : 28000),
              idealEdgeLength: () => (isSmallSubgraph ? 130 : 165),
              edgeElasticity: () => 80
            } as any)
      });

      if (isSmallSubgraph) {
        cy.fit(undefined, 36);
        if (cy.zoom() > 1.35) {
          cy.zoom(1.35);
          cy.center();
        }
      }

      const syncSelectedNodes = () => {
        const ids: string[] = cy.$('node:selected').map((ele: any) => String(ele.id()));
        setCroppedNodeIds(ids);
      };

      cy.on('select unselect', 'node', syncSelectedNodes);

      // Hover sobre nodos -> Tarjeta flotante TGP con miniatura, años y resumen
      cy.on('mouseover', 'node', (evt: any) => {
        const nid = String(evt.target.id());
        const raw = visibleNodeMap.get(nid);
        if (!raw || !containerRef.current) return;
        const rp = evt.target.renderedPosition();
        setHoveredEdgeTip(null);
        setHoveredNodeTip({ node: raw, x: rp.x, y: rp.y });
        containerRef.current.style.cursor = 'pointer';
      });
      cy.on('mouseout', 'node', () => {
        setHoveredNodeTip(null);
        if (containerRef.current) containerRef.current.style.cursor = '';
      });

      // Hover sobre aristas -> Área cómoda + resaltado dorado + etiqueta flotante con relation_type / relation_label
      cy.on('mouseover', 'edge', (evt: any) => {
        const edgeEle = evt.target;
        if (edgeEle.data('isAbsence') === 'yes') return;
        edgeEle.addClass('edge-hovered');
        const eid = String(edgeEle.id());
        const rawEdge = subgraph.visibleEdges.find((e) => e.id === eid);
        if (rawEdge && containerRef.current) {
          const mp = edgeEle.renderedMidpoint();
          setHoveredNodeTip(null);
          setHoveredEdgeTip({
            edge: rawEdge,
            sourceLabel: allNodeMap.get(rawEdge.source_id)?.label || rawEdge.source_id,
            targetLabel: allNodeMap.get(rawEdge.target_id)?.label || rawEdge.target_id,
            x: mp.x,
            y: mp.y
          });
          containerRef.current.style.cursor = 'pointer';
        }
      });
      cy.on('mouseout', 'edge', (evt: any) => {
        evt.target.removeClass('edge-hovered');
        setHoveredEdgeTip(null);
        if (containerRef.current) containerRef.current.style.cursor = '';
      });
      cy.on('pan zoom', () => {
        setHoveredNodeTip(null);
        setHoveredEdgeTip(null);
      });

      cy.on('tap', 'node', (evt: any) => {
        const clickedId = String(evt.target.id());
        const raw = visibleNodeMap.get(clickedId);
        const origEvent = evt.originalEvent as MouseEvent | undefined;
        const isAdditiveClick = Boolean(origEvent?.shiftKey || pointerMode === 'box');

        setInspectedEdgeId(null);
        setInspectedNodeId(clickedId);
        setDrawerOpen(true);
        setOpenSections((prev) => ({ ...prev, inspector: true }));

        if (!isAdditiveClick && cy.$('node:selected').length <= 1) {
          cy.$('node:selected').unselect();
          evt.target.select();
        }
        if (raw && onSelectNode && !isAdditiveClick) {
          onSelectNode(raw);
        }
      });

      cy.on('tap', 'edge', (evt: any) => {
        const edgeEle = evt.target;
        if (edgeEle.data('isAbsence') === 'yes') return;
        const eid = String(edgeEle.id());
        setInspectedEdgeId(eid);
        setDrawerOpen(true);
        setOpenSections((prev) => ({ ...prev, inspector: true }));
      });

      if (croppedNodeIds.length > 0) {
        cy.batch(() => {
          for (const id of croppedNodeIds) {
            const ele = cy.getElementById(id);
            if (ele && ele.length > 0) ele.select();
          }
        });
        syncSelectedNodes();
      }

      cyRef.current = cy;
    })();

    return () => {
      destroyed = true;
      if (cyRef.current) {
        cyRef.current.destroy();
        cyRef.current = null;
      }
    };
  }, [subgraph, pivotNodeId, showPortraits]);

  // Aplicar en caliente los Lentes Matemáticos (Puentes Brandes, Camino Dijkstra, Islas y Ausencias) sin reconstruir el layout
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;

    cy.batch(() => {
      // 1. Limpiar clases previas y aristas fantasma de ausencia
      cy.elements('.absence-edge').remove();
      cy.nodes().removeClass('bridge-highlight lens-dimmed path-highlight island-highlight');
      cy.edges().removeClass('lens-dimmed path-highlight');

      // Restaurar tamaños base o agrandar Puentes de Intermediación
      cy.nodes().forEach((ele: any) => {
        const base = Number(ele.data('baseSize')) || 24;
        if (bridgesEnabled) {
          const pct = bridgeAnalysis.flowByNode.get(String(ele.id())) || 0;
          if (pct >= 25) {
            ele.data('size', Math.min(64, base + Math.round((pct / 100) * 22)));
            ele.addClass('bridge-highlight');
          } else {
            ele.data('size', base);
          }
        } else {
          ele.data('size', base);
        }
      });

      // 2. Lente de Camino más corto (Dijkstra)
      if (shortestPath && shortestPath.found && shortestPath.nodeIds.length > 0) {
        cy.nodes().addClass('lens-dimmed');
        cy.edges().addClass('lens-dimmed');
        for (const nid of shortestPath.nodeIds) {
          const nEle = cy.getElementById(nid);
          nEle.removeClass('lens-dimmed').addClass('path-highlight');
        }
        for (const eid of shortestPath.edgeIds) {
          const eEle = cy.getElementById(eid);
          eEle.removeClass('lens-dimmed').addClass('path-highlight');
        }
      } else if (activeIslandIndex !== null) {
        // 3. Lente de Isla seleccionada
        const targetIsland = islands.find((isl) => isl.index === activeIslandIndex);
        if (targetIsland) {
          const idSet = new Set(targetIsland.nodeIds);
          cy.nodes().forEach((nEle: any) => {
            if (idSet.has(String(nEle.id()))) {
              nEle.addClass('island-highlight');
            } else {
              nEle.addClass('lens-dimmed');
            }
          });
          cy.edges().forEach((eEle: any) => {
            const s = String(eEle.data('source'));
            const t = String(eEle.data('target'));
            if (!idSet.has(s) || !idSet.has(t)) {
              eEle.addClass('lens-dimmed');
            }
          });
        }
      }

      // 4. Lente Detector de Ausencias (líneas punteadas de alerta cobre/ámbar)
      if (absencesEnabled && absences.length > 0) {
        for (const ab of absences) {
          if (cy.getElementById(ab.nodeAId).length > 0 && cy.getElementById(ab.nodeBId).length > 0) {
            cy.add({
              group: 'edges',
              data: {
                id: ab.id,
                source: ab.nodeAId,
                target: ab.nodeBId,
                isAbsence: 'yes'
              },
              classes: 'absence-edge',
              selectable: false
            });
          }
        }
      }
    });
  }, [
    subgraph,
    bridgesEnabled,
    bridgeAnalysis,
    shortestPath,
    activeIslandIndex,
    islands,
    absencesEnabled,
    absences
  ]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.userPanningEnabled(pointerMode === 'pan');
    cy.boxSelectionEnabled(true);
  }, [pointerMode]);

  const focusNodeInCanvas = (nodeId: string) => {
    setInspectedEdgeId(null);
    setInspectedNodeId(nodeId);
    const cy = cyRef.current;
    if (!cy) return;
    const ele = cy.getElementById(nodeId);
    if (ele && ele.length > 0) {
      cy.animate({ center: { eles: ele }, duration: 260 });
    }
  };

  const focusIslandInCanvas = (islandIndex: number) => {
    const next = activeIslandIndex === islandIndex ? null : islandIndex;
    setActiveIslandIndex(next);
    const cy = cyRef.current;
    if (!cy || next === null) return;
    const isl = islands.find((i) => i.index === next);
    if (!isl) return;
    const selector = isl.nodeIds.map((id) => `#${CSS.escape(id)}`).join(', ');
    const eles = cy.$(selector);
    if (eles && eles.length > 0) {
      cy.fit(eles, 64);
    }
  };

  const handleClearCrop = () => {
    const cy = cyRef.current;
    if (cy) cy.$('node:selected').unselect();
    setCroppedNodeIds([]);
  };

  const handleSelectAllVisible = () => {
    cyRef.current?.nodes().select();
  };

  const handleResetFilters = () => {
    setPivotNodeId(null);
    setPivotQuery('');
    setDegreeLimit('all');
    setLayerFilter('all');
    setYearMinInput('');
    setYearMaxInput('');
    setIncludeUndated(true);
    setHideIsolated(false);
    setMaxVisibleNodes(100);
    setBridgesEnabled(false);
    setPathNodeAId('');
    setPathNodeBId('');
    setActiveIslandIndex(null);
    setAbsencesEnabled(false);
  };

  const toggleSection = (key: AccordionSection) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Al cambiar la capa en Sección 3, garantizar que el conector cerrado pertenezca a esa capa
  const handleEdgeLayerChange = (nextLayer: 'analitica' | 'analogica') => {
    setEdgeLayer(nextLayer);
    const allowed = CLOSED_CONNECTORS_BY_LAYER[nextLayer];
    if (!allowed.some((c) => c.id === edgeRelationType)) {
      setEdgeRelationType(allowed[0].id);
    }
  };

  // Enviar nueva arista / refuerzo a POST /api/bento-graph/edges
  const handleSaveEdge = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setEdgeFeedback(null);

    if (!edgeSourceId || !edgeTargetId || edgeSourceId === edgeTargetId) {
      setEdgeFeedback({ type: 'err', text: 'Elegí dos entidades distintas (Origen y Destino).' });
      return;
    }
    const cleanSourceBook = edgeBookSource.trim();
    const cleanNote = edgeEvidenceNote.trim();
    if (!cleanSourceBook) {
      setEdgeFeedback({
        type: 'err',
        text: 'El campo Libro / Fuente es obligatorio por rigor TGP.'
      });
      return;
    }

    setEdgeSaving(true);
    try {
      const periodPrefix = edgePeriod.trim() ? `[${edgePeriod.trim()}] ` : '';
      const finalLabel = edgeRelationLabel.trim() || `${edgeRelationType} (${edgeLayer})`;
      const res = await fetch(edgesEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source_id: edgeSourceId,
          target_id: edgeTargetId,
          layer: edgeLayer,
          category: edgeLayer.toUpperCase(),
          relation_type: edgeRelationType,
          relation_label: finalLabel,
          book_or_source_title: cleanSourceBook,
          evidence_book: cleanSourceBook,
          evidence_note: `${periodPrefix}${cleanNote}`.trim(),
          puzzle_slug: activePuzzleSlug || undefined,
          metadata: edgePeriod.trim() ? { period: edgePeriod.trim() } : {}
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        throw new Error(
          'Edición protegida: iniciá sesión desde grafo.thegreatpuzzleproject.com con Cloudflare Access'
        );
      }
      if (!res.ok || !data.ok) {
        throw new Error(
          data.error ||
            `No se pudo guardar (HTTP ${res.status}). Si estás en local sin D1 remoto, la escritura requiere Cloudflare Pages / Wrangler.`
        );
      }
      setEdgeFeedback({
        type: 'ok',
        text: data.reinforced
          ? `Arista reforzada (+0.5 peso · ${data.evidence_count} fuentes). Refrescando grafo...`
          : 'Arista guardada en D1 y aprobada. Refrescando grafo...'
      });
      setEdgeRelationLabel('');
      setEdgePeriod('');
      setEdgeEvidenceNote('');
      onRefreshGraph?.();
    } catch (err: any) {
      setEdgeFeedback({
        type: 'err',
        text:
          err?.message ||
          'Endpoint D1 no accesible en este servidor local. Probá con Wrangler / Cloudflare Pages.'
      });
    } finally {
      setEdgeSaving(false);
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#121413] text-[#E6E1D6] select-none overflow-hidden">
      {/* BARRA SUPERIOR FIJA DE FILTROS (ESTILO SIX DEGREES, FLUIDA SIN DESBORDAR) */}
      <header className="shrink-0 w-full min-w-0 bg-[#161513] border-b border-[#DFBE82]/15 px-3 py-2 flex flex-wrap items-center gap-x-2 gap-y-2 z-20">
        {/* Botón plegar/desplegar Acordeón Izquierdo */}
        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          className={`px-2.5 py-1 rounded-lg border text-xs font-mono transition cursor-pointer shrink-0 ${
            drawerOpen
              ? 'bg-[#22201C] text-[#DFBE82] border-[#DFBE82]/40'
              : 'bg-[#121413] text-[#ABA69B] border-[#E6E1D6]/15 hover:text-[#F2EDE4]'
          }`}
          title="Mostrar u ocultar el panel acordeón de lentes e inspector"
        >
          {drawerOpen ? '◂ Panel' : '▸ Lentes'}
        </button>

        {/* 1. Buscador / Selector de Nodo Pivote */}
        <div ref={pivotSearchRef} className="relative flex-1 min-w-[165px] max-w-[230px]">
          <div className="flex items-center rounded-lg bg-[#121413] border border-[#E6E1D6]/15 focus-within:border-[#DFBE82]/60 px-2.5 py-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#DFBE82] mr-2 shrink-0">
              Pivote
            </span>
            <input
              type="text"
              value={pivotDropdownOpen ? pivotQuery : activePivotNode?.label || pivotQuery}
              onFocus={() => {
                setPivotQuery('');
                setPivotDropdownOpen(true);
              }}
              onChange={(e) => {
                setPivotQuery(e.target.value);
                setPivotDropdownOpen(true);
              }}
              placeholder="Elegir centro..."
              className="w-full bg-transparent text-xs text-[#F2EDE4] placeholder-[#8A857B] focus:outline-none"
            />
            {activePivotNode && (
              <button
                type="button"
                onClick={() => {
                  setPivotNodeId(null);
                  setPivotQuery('');
                }}
                title="Quitar nodo pivote"
                className="ml-1 text-xs text-[#8A857B] hover:text-[#F2EDE4] cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {pivotDropdownOpen && (
            <div className="absolute left-0 top-full mt-1 w-72 max-h-64 overflow-y-auto rounded-xl bg-[#161513] border border-[#DFBE82]/30 shadow-2xl py-1 z-40">
              <button
                type="button"
                onClick={() => {
                  setPivotNodeId(null);
                  setPivotQuery('');
                  setPivotDropdownOpen(false);
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-[#ABA69B] hover:bg-[#1E1D1A] hover:text-[#F2EDE4] cursor-pointer"
              >
                — Sin pivote (ver constelación completa)
              </button>
              {pivotMatches.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setPivotNodeId(n.id);
                    setPivotQuery(n.label);
                    if (degreeLimit === 'all') setDegreeLimit(2);
                    setPivotDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                    n.id === pivotNodeId
                      ? 'bg-[#DFBE82]/20 text-[#DFBE82] font-medium'
                      : 'text-[#E6E1D6] hover:bg-[#1E1D1A]'
                  }`}
                >
                  <span className="truncate">{n.label}</span>
                  {n.year_start != null && (
                    <span className="text-[10px] font-mono text-[#8A857B] shrink-0">
                      {n.year_start}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 2. Grados de Separación (BFS 1, 2, 3, Todos) */}
        <div
          className={`flex items-center rounded-lg bg-[#121413] border border-[#E6E1D6]/12 p-0.5 text-[11px] ${
            !activePivotNode ? 'opacity-50' : ''
          }`}
        >
          {(
            [
              { val: 1, label: '1°' },
              { val: 2, label: '2°' },
              { val: 3, label: '3°' },
              { val: 'all', label: 'Todos' }
            ] as Array<{ val: DissectionDegreeLimit; label: string }>
          ).map((opt) => {
            const active = (activePivotNode ? degreeLimit : 'all') === opt.val;
            return (
              <button
                key={String(opt.val)}
                type="button"
                disabled={!activePivotNode && opt.val !== 'all'}
                onClick={() => setDegreeLimit(opt.val)}
                className={`px-2 py-1 rounded-md font-mono transition cursor-pointer disabled:cursor-not-allowed ${
                  active
                    ? 'bg-[#DFBE82]/20 text-[#DFBE82] border border-[#DFBE82]/40 font-semibold'
                    : 'text-[#ABA69B] hover:text-[#F2EDE4]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* 3. Capa de Aristas + Ocultar nodos sueltos */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg bg-[#121413] border border-[#E6E1D6]/12 p-0.5 text-[11px]">
            {(
              [
                { id: 'all', label: 'Todas' },
                { id: 'analitica', label: 'Analítica (―)' },
                { id: 'analogica', label: 'Analógica (┄)' }
              ] as Array<{ id: DissectionLayerFilter; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setLayerFilter(opt.id);
                  setHideIsolated(opt.id !== 'all');
                }}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                  layerFilter === opt.id
                    ? 'bg-[#DFBE82]/20 text-[#DFBE82] border border-[#DFBE82]/40 font-medium'
                    : 'text-[#ABA69B] hover:text-[#F2EDE4]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <label
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#121413] border border-[#E6E1D6]/12 px-2.5 py-1.5 text-[11px] text-[#CFC9BD] cursor-pointer hover:border-[#DFBE82]/35 transition"
            title="Oculta los nodos que quedan sin ninguna arista en la capa o filtro activo"
          >
            <input
              type="checkbox"
              checked={hideIsolated}
              onChange={(e) => setHideIsolated(e.target.checked)}
              className="accent-[#DFBE82]"
            />
            <span>Ocultar nodos sueltos</span>
          </label>
        </div>

        {/* 4. Rango de Años + Incluir nodos sin fecha */}
        <div className="flex items-center gap-1.5 rounded-lg bg-[#121413] border border-[#E6E1D6]/12 px-2.5 py-1 text-[11px]">
          <span className="text-[10px] font-mono uppercase text-[#8A857B]">Años</span>
          <input
            type="number"
            value={yearMinInput}
            onChange={(e) => setYearMinInput(e.target.value)}
            placeholder={String(yearBounds.min)}
            className="w-16 bg-[#161513] border border-[#E6E1D6]/12 rounded px-1.5 py-0.5 text-xs font-mono text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/50 focus:outline-none"
          />
          <span className="text-[#8A857B]">–</span>
          <input
            type="number"
            value={yearMaxInput}
            onChange={(e) => setYearMaxInput(e.target.value)}
            placeholder={String(yearBounds.max)}
            className="w-16 bg-[#161513] border border-[#E6E1D6]/12 rounded px-1.5 py-0.5 text-xs font-mono text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/50 focus:outline-none"
          />
          <label className="ml-1 inline-flex items-center gap-1 text-[11px] text-[#CFC9BD] cursor-pointer">
            <input
              type="checkbox"
              checked={includeUndated}
              onChange={(e) => setIncludeUndated(e.target.checked)}
              className="accent-[#DFBE82]"
            />
            <span>Incluir nodos sin fecha</span>
          </label>
        </div>

        {/* 5. Límite visible */}
        <div className="flex items-center gap-1.5 rounded-lg bg-[#121413] border border-[#E6E1D6]/12 px-2.5 py-1 text-[11px]">
          <span className="text-[10px] font-mono uppercase text-[#8A857B]">Tope</span>
          <select
            value={maxVisibleNodes}
            onChange={(e) => setMaxVisibleNodes(Number(e.target.value))}
            className="bg-[#161513] text-xs font-mono text-[#F2EDE4] focus:outline-none cursor-pointer"
          >
            <option value={50}>50 nodos</option>
            <option value={100}>100 nodos</option>
            <option value={200}>200 nodos</option>
            <option value={500}>500 nodos</option>
          </select>
        </div>

        {/* 5.5 Botón opcional Retratos (apagado por defecto, ideal en recortes <= 25 nodos) */}
        <button
          type="button"
          onClick={() => setShowPortraits((v) => !v)}
          className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono transition cursor-pointer ${
            showPortraits
              ? 'bg-[#DFBE82]/20 text-[#DFBE82] border-[#DFBE82]/45 font-semibold'
              : 'bg-[#121413] text-[#ABA69B] border-[#E6E1D6]/12 hover:text-[#F2EDE4]'
          }`}
          title="Activar o desactivar miniaturas circulares dentro de los nodos (recomendado en recortes <= 25 nodos)"
        >
          ◉ Retratos
        </button>

        {/* 6. Conmutador táctil para notebook: Mover mapa vs Recortar caja (solo cuando IA/recorte está activo) */}
        {enableAiTools && (
          <div className="flex items-center rounded-lg bg-[#121413] border border-[#DFBE82]/30 p-0.5 text-[11px] shrink-0">
            <button
              type="button"
              onClick={() => setPointerMode('pan')}
              className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                pointerMode === 'pan'
                  ? 'bg-[#262420] text-[#F2EDE4] font-medium'
                  : 'text-[#ABA69B] hover:text-[#F2EDE4]'
              }`}
            >
              ✋ Mover mapa
            </button>
            <button
              type="button"
              onClick={() => setPointerMode('box')}
              className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                pointerMode === 'box'
                  ? 'bg-[#DFBE82] text-[#121413] font-semibold'
                  : 'text-[#DFBE82]/85 hover:text-[#DFBE82]'
              }`}
            >
              ⬚ Recortar caja
            </button>
          </div>
        )}
      </header>

      {/* CUERPO PRINCIPAL: PANEL ACORDEÓN IZQUIERDO PLEGABLE + LIENZO CYTOSCAPE */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {drawerOpen && (
          <aside className="w-[330px] sm:w-[350px] shrink-0 h-full bg-[#161513] border-r border-[#DFBE82]/15 overflow-y-auto select-text divide-y divide-white/8">
            {/* ── SECCIÓN 1: INSPECTOR DE ENTIDAD Y DE ARISTA ── */}
            <section>
              <button
                type="button"
                onClick={() => toggleSection('inspector')}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#1C1B18] cursor-pointer transition"
              >
                <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#DFBE82] font-semibold">
                  1. Inspector {inspectedEdge ? '· Arista' : '· Entidad'}
                </span>
                <span className="text-xs text-[#8A857B]">{openSections.inspector ? '▾' : '▸'}</span>
              </button>

              {openSections.inspector && (
                <div className="px-4 pb-4 space-y-3 text-xs">
                  {inspectedEdge ? (
                    /* INSPECTOR DE ARISTA (Auditoría documental y sentido de DERIVA_DE) */
                    (() => {
                      const srcNode = allNodeMap.get(inspectedEdge.source_id);
                      const tgtNode = allNodeMap.get(inspectedEdge.target_id);
                      const layer = resolveDissectionEdgeLayer(inspectedEdge);
                      const bookSource =
                        inspectedEdge.book_or_source_title || inspectedEdge.evidence_book || '';
                      return (
                        <div className="rounded-xl bg-[#121413] border border-[#DFBE82]/25 p-3.5 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                                layer === 'analogica'
                                  ? 'bg-[#879B8F]/20 text-[#B8CCC0] border border-[#879B8F]/40'
                                  : 'bg-[#DFBE82]/15 text-[#DFBE82] border border-[#DFBE82]/35'
                              }`}
                            >
                              Capa {layer}
                            </span>
                            <button
                              type="button"
                              onClick={() => setInspectedEdgeId(null)}
                              className="text-[11px] text-[#8A857B] hover:text-white cursor-pointer"
                            >
                              Ver nodo ✕
                            </button>
                          </div>

                          {/* Dirección exacta: Origen -> Conector -> Destino */}
                          <div className="rounded-lg bg-[#181715] border border-white/8 p-2.5 space-y-1.5 font-mono text-[11px]">
                            <button
                              type="button"
                              onClick={() => srcNode && focusNodeInCanvas(srcNode.id)}
                              className="block text-left text-[#F2EDE4] hover:text-[#DFBE82] font-semibold cursor-pointer"
                            >
                              {srcNode?.label || inspectedEdge.source_id}
                            </button>
                            <div className="text-[#DFBE82] pl-2">
                              ↓ {inspectedEdge.relation_type || 'VÍNCULO'}
                            </div>
                            <button
                              type="button"
                              onClick={() => tgtNode && focusNodeInCanvas(tgtNode.id)}
                              className="block text-left text-[#F2EDE4] hover:text-[#DFBE82] font-semibold cursor-pointer"
                            >
                              {tgtNode?.label || inspectedEdge.target_id}
                            </button>
                          </div>

                          {inspectedEdge.relation_label && (
                            <p className="text-[#DDD7CB] leading-relaxed">
                              {inspectedEdge.relation_label}
                            </p>
                          )}

                          <div className="space-y-1 pt-1 border-t border-white/8 text-[11px]">
                            <div>
                              <span className="text-[#8A857B] font-mono">Fuente/Libro: </span>
                              <span className="text-[#E6E1D6]">
                                {bookSource || 'Sin libro consignado'}
                              </span>
                            </div>
                            {inspectedEdge.evidence_note && (
                              <div>
                                <span className="text-[#8A857B] font-mono">Nota documental: </span>
                                <span className="text-[#CFC9BD]">{inspectedEdge.evidence_note}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()
                  ) : inspectedNode ? (
                    /* INSPECTOR DE ENTIDAD + MINIATURA TGP + CONSULTA MANUAL A TURSO */
                    <div className="rounded-xl bg-[#121413] border border-white/10 p-3.5 space-y-3">
                      <div className="flex items-start gap-3">
                        {inspectedNode.primary_image_url && /^https?:\/\//i.test(inspectedNode.primary_image_url) ? (
                          <img
                            src={inspectedNode.primary_image_url}
                            alt={inspectedNode.label}
                            className="w-14 h-14 rounded-xl object-cover object-[50%_20%] border border-[#DFBE82]/35 bg-[#181715] shrink-0 grayscale-[12%] contrast-[1.06]"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-xl bg-[#1A1916] border border-white/10 flex items-center justify-center font-serif text-lg text-[#DFBE82]/60 shrink-0">
                            {inspectedNode.label.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono text-[#DFBE82]">
                            <span className="uppercase">
                              {inspectedNode.subtipo_entidad || inspectedNode.type || 'entidad'}
                            </span>
                            <span>
                              {inspectedNode.year_start != null
                                ? `${inspectedNode.year_start}${
                                    inspectedNode.year_end ? `–${inspectedNode.year_end}` : ''
                                  }`
                                : inspectedNode.epoch || 'Sin fecha'}
                            </span>
                          </div>
                          <h3 className="text-base font-serif font-semibold text-[#F5F2EB] leading-snug">
                            {inspectedNode.label}
                          </h3>
                        </div>
                      </div>

                      {inspectedNode.summary && (
                        <p className="text-xs text-[#CFC9BD] leading-relaxed">
                          {inspectedNode.summary}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {inspectedNode.wikidata_qid && (
                          <a
                            href={`https://www.wikidata.org/wiki/${inspectedNode.wikidata_qid}`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded-md bg-[#1B1A17] hover:bg-[#25231E] border border-[#DFBE82]/30 text-[10.5px] font-mono text-[#DFBE82] transition"
                          >
                            Wikidata {inspectedNode.wikidata_qid} ↗
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setPivotNodeId(inspectedNode.id);
                            setPivotQuery(inspectedNode.label);
                            if (degreeLimit === 'all') setDegreeLimit(2);
                          }}
                          className="px-2.5 py-1 rounded-md bg-[#1B1A17] hover:bg-[#25231E] border border-white/12 text-[10.5px] font-mono text-[#CFC9BD] hover:text-white cursor-pointer transition"
                        >
                          Usar como Pivote
                        </button>
                        {onOpenFullCard && (
                          <button
                            type="button"
                            onClick={() => onOpenFullCard(inspectedNode)}
                            className="px-2.5 py-1 rounded-md bg-[#DFBE82]/15 hover:bg-[#DFBE82]/25 border border-[#DFBE82]/40 text-[10.5px] font-mono text-[#DFBE82] cursor-pointer transition"
                          >
                            {openFullCardLabel}
                          </button>
                        )}
                      </div>

                      {/* Resumen precalculado de libros Turso + Slot de consulta MANUAL */}
                      {enableAiTools && (
                      <div className="pt-2.5 border-t border-white/8 space-y-2">
                        {(() => {
                          const rag = resolveNodeRagBooks(inspectedNode);
                          if (rag.count <= 0) return null;
                          return (
                            <div className="rounded-lg bg-[#161513] border border-[#DFBE82]/25 p-2.5 space-y-1">
                              <div className="text-[10.5px] font-mono text-[#DFBE82] font-semibold">
                                📚 En tu biblioteca: {rag.count} {rag.count === 1 ? 'libro' : 'libros'}
                              </div>
                              {rag.preview.slice(0, 3).map((b, idx) => (
                                <div key={`${b.titulo}-${idx}`} className="text-[10.5px] text-[#CFC9BD] truncate">
                                  <span className="text-[#8A857B]">
                                    {b.tipo === 'obra_propia' ? '★ Obra:' : '• Cita:'}
                                  </span>{' '}
                                  {b.titulo}
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                        <button
                          type="button"
                          disabled={tursoState.loading && tursoState.forNodeId === inspectedNode.id}
                          onClick={() => handleManualTursoLookup(inspectedNode)}
                          className="w-full py-1.5 px-3 rounded-lg bg-[#1D1B17] hover:bg-[#27241E] border border-[#DFBE82]/35 text-[11px] font-mono text-[#DFBE82] cursor-pointer transition disabled:opacity-50"
                        >
                          {tursoState.loading && tursoState.forNodeId === inspectedNode.id
                            ? 'Buscando en corpus Turso...'
                            : 'Buscar menciones en mis libros (Turso)'}
                        </button>

                        {tursoState.forNodeId === inspectedNode.id && !tursoState.loading && (
                          <div className="space-y-1.5">
                            {tursoState.notice ? (
                              <div className="rounded-lg bg-[#181714] border border-white/10 p-2.5 text-[11px] text-[#ABA69B] leading-relaxed">
                                {tursoState.notice}
                              </div>
                            ) : tursoState.hits.length === 0 ? (
                              <div className="text-[11px] text-[#8A857B]">
                                Sin fragmentos directos para «{inspectedNode.label}» en el índice FTS5 de Turso.
                              </div>
                            ) : (
                              <div className="space-y-2">
                                <button
                                  type="button"
                                  onClick={() => setTursoModalOpen(true)}
                                  className="w-full py-1.5 px-2.5 rounded-lg bg-[#DFBE82]/15 hover:bg-[#DFBE82]/25 border border-[#DFBE82]/45 text-[11px] font-mono text-[#DFBE82] font-semibold cursor-pointer transition text-center"
                                >
                                  ⤢ Abrir lector ampliado ({tursoState.hits.length} citas)
                                </button>
                                {tursoState.hits.map((h, i) => (
                                  <button
                                    key={`${h.book}-${i}`}
                                    type="button"
                                    onClick={() => setTursoModalOpen(true)}
                                    className="w-full text-left rounded-lg bg-[#181714] hover:bg-[#201E1A] border border-white/8 hover:border-[#DFBE82]/30 p-2.5 space-y-1 cursor-pointer transition"
                                  >
                                    <div className="text-[10.5px] font-mono text-[#DFBE82] truncate">
                                      {h.author} · {h.book}
                                    </div>
                                    <p className="text-[11px] text-[#CFC9BD] leading-snug line-clamp-2">
                                      {h.excerpt}
                                    </p>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-[#8A857B] leading-relaxed">
                      Hacé clic en cualquier círculo (nodo) o flecha (arista) del lienzo para auditar sus fechas, dirección exacta y fuentes.
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* ── SECCIÓN 2: LENTES MATEMÁTICOS (CÁLCULO PURO EN CLIENTE, CERO IA) ── */}
            <section>
              <button
                type="button"
                onClick={() => toggleSection('lenses')}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#1C1B18] cursor-pointer transition"
              >
                <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#DFBE82] font-semibold">
                  2. Lentes Matemáticos (0 IA)
                </span>
                <span className="text-xs text-[#8A857B]">{openSections.lenses ? '▾' : '▸'}</span>
              </button>

              {openSections.lenses && (
                <div className="px-4 pb-4 space-y-4 text-xs">
                  {/* Lente A: Detector de Islas (Componentes Conexos) */}
                  <div className="rounded-xl bg-[#121413] border border-white/10 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-mono uppercase text-[#CFC9BD]">
                        Islas / Componentes
                      </span>
                      <span className="text-[10.5px] font-mono text-[#DFBE82]">
                        {islands.length} {islands.length === 1 ? 'isla' : 'islas'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {islands.map((isl) => {
                        const active = activeIslandIndex === isl.index;
                        return (
                          <button
                            key={isl.index}
                            type="button"
                            onClick={() => focusIslandInCanvas(isl.index)}
                            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-mono border transition cursor-pointer ${
                              active
                                ? 'bg-[#DFBE82] text-[#121413] border-[#DFBE82] font-semibold'
                                : 'bg-[#181715] text-[#CFC9BD] border-white/10 hover:border-[#DFBE82]/45'
                            }`}
                            title={`Núcleo: ${isl.leadLabel}`}
                          >
                            Isla {isl.index}: {isl.size} nodos ({isl.leadLabel.split(' ').slice(-1)[0]})
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Lente B: Puentes de Intermediación (Brandes) */}
                  <div className="rounded-xl bg-[#121413] border border-white/10 p-3 space-y-2.5">
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-[10.5px] font-mono uppercase text-[#CFC9BD]">
                        Puentes de Intermediación
                      </span>
                      <input
                        type="checkbox"
                        checked={bridgesEnabled}
                        onChange={(e) => setBridgesEnabled(e.target.checked)}
                        className="accent-[#DFBE82]"
                      />
                    </label>
                    {bridgeAnalysis.ranking.length > 0 ? (
                      <div className="space-y-1">
                        {bridgeAnalysis.ranking.slice(0, 5).map((b) => (
                          <button
                            key={b.nodeId}
                            type="button"
                            onClick={() => {
                              setBridgesEnabled(true);
                              focusNodeInCanvas(b.nodeId);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-[#1B1A17] text-left cursor-pointer transition"
                          >
                            <span className="truncate text-[#E6E1D6]">{b.label}</span>
                            <span className="font-mono text-[10.5px] text-[#DFBE82] shrink-0">
                              {b.flowPct}% · {b.degree}v
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[#8A857B]">
                        Sin nodos bisagra en este recorte.
                      </div>
                    )}
                  </div>

                  {/* Lente C: Camino más corto (Dijkstra sobre capa activa) */}
                  <div className="rounded-xl bg-[#121413] border border-white/10 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-mono uppercase text-[#CFC9BD]">
                        Camino más corto
                      </span>
                      {(pathNodeAId || pathNodeBId) && (
                        <button
                          type="button"
                          onClick={() => {
                            setPathNodeAId('');
                            setPathNodeBId('');
                          }}
                          className="text-[10px] font-mono text-[#8A857B] hover:text-white cursor-pointer"
                        >
                          Limpiar
                        </button>
                      )}
                    </div>

                    <select
                      value={pathNodeAId}
                      onChange={(e) => setPathNodeAId(e.target.value)}
                      className="w-full rounded-lg bg-[#181715] border border-white/12 px-2 py-1.5 text-xs text-[#F2EDE4] focus:border-[#DFBE82]/50 focus:outline-none"
                    >
                      <option value="">Nodo A (origen)...</option>
                      {sortedVisibleNodesAlpha.map((n) => (
                        <option key={`a-${n.id}`} value={n.id}>
                          {n.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={pathNodeBId}
                      onChange={(e) => setPathNodeBId(e.target.value)}
                      className="w-full rounded-lg bg-[#181715] border border-white/12 px-2 py-1.5 text-xs text-[#F2EDE4] focus:border-[#DFBE82]/50 focus:outline-none"
                    >
                      <option value="">Nodo B (destino)...</option>
                      {sortedVisibleNodesAlpha.map((n) => (
                        <option key={`b-${n.id}`} value={n.id}>
                          {n.label}
                        </option>
                      ))}
                    </select>

                    {shortestPath && (
                      <div className="pt-1">
                        {shortestPath.found ? (
                          <div className="rounded-lg bg-[#181715] border border-[#DFBE82]/30 p-2.5 space-y-1">
                            <div className="text-[10.5px] font-mono text-[#DFBE82]">
                              Ruta hallada: {shortestPath.hops}{' '}
                              {shortestPath.hops === 1 ? 'salto' : 'saltos'}
                            </div>
                            <div className="text-[11px] text-[#E6E1D6] leading-relaxed">
                              {shortestPath.nodeIds
                                .map((id) => visibleNodeMap.get(id)?.label || id)
                                .join(' → ')}
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-lg bg-[#221715] border border-[#D97757]/40 p-2.5 text-[11px] text-[#F0B8A6]">
                            Sin conexión en esta capa — mundos aislados
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Lente D: Detector de Ausencias (≥2 vecinos en común + ventana ±N años) */}
                  <div className="rounded-xl bg-[#121413] border border-white/10 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={absencesEnabled}
                          onChange={(e) => setAbsencesEnabled(e.target.checked)}
                          className="accent-[#D97757]"
                        />
                        <span className="text-[10.5px] font-mono uppercase text-[#CFC9BD]">
                          Detector de Ausencias
                        </span>
                      </label>
                      <div className="flex items-center gap-1 text-[10.5px] font-mono text-[#ABA69B]">
                        <span>±</span>
                        <input
                          type="number"
                          min={5}
                          max={250}
                          step={5}
                          value={absenceWindowYears}
                          onChange={(e) =>
                            setAbsenceWindowYears(Math.max(0, Number(e.target.value) || 30))
                          }
                          className="w-12 rounded bg-[#181715] border border-white/12 px-1 py-0.5 text-center text-[#F2EDE4]"
                        />
                        <span>a</span>
                      </div>
                    </div>

                    {absencesEnabled && (
                      <div className="space-y-1.5">
                        {absences.length === 0 ? (
                          <div className="text-[11px] text-[#8A857B]">
                            Sin ausencias detectadas con ≥2 vecinos en común dentro de ±
                            {absenceWindowYears} años (nodos sin fecha excluidos).
                          </div>
                        ) : (
                          absences.slice(0, 6).map((ab) => (
                            <div
                              key={ab.id}
                              onClick={() => focusNodeInCanvas(ab.nodeAId)}
                              className="rounded-lg bg-[#1A1614] hover:bg-[#231D1A] border border-[#D97757]/35 p-2 cursor-pointer transition space-y-0.5"
                            >
                              <div className="text-[11px] font-medium text-[#F2DFD7]">
                                {ab.nodeALabel} ({ab.yearA}) ┄ {ab.nodeBLabel} ({ab.yearB})
                              </div>
                              <div className="text-[10px] font-mono text-[#D97757]">
                                {ab.sharedNeighborIds.length} vecinos comunes (
                                {ab.sharedNeighborLabels.slice(0, 2).join(', ')}) · Δ {ab.yearGap}a
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* ── SECCIÓN 3: CREAR / REFORZAR ARISTA EN D1 (FASE 1D OPERATIVA, OCULTA EN MODO SOLO LECTURA) ── */}
            {!readOnlyEdges && (
            <section>
              <button
                type="button"
                onClick={() => toggleSection('editor')}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-[#1C1B18] cursor-pointer transition"
              >
                <span className="text-[11px] font-mono uppercase tracking-[0.15em] text-[#DFBE82] font-semibold">
                  3. Crear / Reforzar Arista (D1)
                </span>
                <span className="text-xs text-[#8A857B]">{openSections.editor ? '▾' : '▸'}</span>
              </button>

              {openSections.editor &&
                (readOnlyEdges ? (
                  <div className="px-4 pb-4 text-xs">
                    <div className="rounded-lg bg-[#181714] border border-[#DFBE82]/25 p-3 text-[11px] font-mono text-[#ABA69B] leading-relaxed">
                      Solo lectura desde Atlas — editar aristas en{' '}
                      <a
                        href="https://grafo.thegreatpuzzleproject.com/"
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#DFBE82] underline hover:text-[#E9CC96]"
                      >
                        grafo.thegreatpuzzleproject.com
                      </a>
                      .
                    </div>
                  </div>
                ) : (
                <form onSubmit={handleSaveEdge} className="px-4 pb-4 space-y-2.5 text-xs">
                  {/* Botón rápido para precargar el nodo inspeccionado como Origen */}
                  {inspectedNode && edgeSourceId !== inspectedNode.id && (
                    <button
                      type="button"
                      onClick={() => setEdgeSourceId(inspectedNode.id)}
                      className="w-full py-1 px-2 rounded-lg bg-[#1A1916] hover:bg-[#23211D] border border-white/10 text-[10.5px] font-mono text-[#CFC9BD] cursor-pointer transition text-left truncate"
                    >
                      + Usar «{inspectedNode.label}» como Origen
                    </button>
                  )}

                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-mono uppercase text-[#8A857B]">
                      Nodo Origen {edgeRelationType === 'DERIVA_DE' ? '(Posterior / Receptor)' : ''}
                    </label>
                    <select
                      value={edgeSourceId}
                      onChange={(e) => setEdgeSourceId(e.target.value)}
                      className="w-full rounded-lg bg-[#121413] border border-white/12 px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#DFBE82]/60 focus:outline-none"
                    >
                      <option value="">Seleccionar origen...</option>
                      {edgeCatalogNodesAlpha.map((n) => (
                        <option key={`src-${n.id}`} value={n.id}>
                          {n.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-mono uppercase text-[#8A857B]">
                      Nodo Destino {edgeRelationType === 'DERIVA_DE' ? '(Precursor / Matriz)' : ''}
                    </label>
                    <select
                      value={edgeTargetId}
                      onChange={(e) => setEdgeTargetId(e.target.value)}
                      className="w-full rounded-lg bg-[#121413] border border-white/12 px-2.5 py-1.5 text-xs text-[#F2EDE4] focus:border-[#DFBE82]/60 focus:outline-none"
                    >
                      <option value="">Seleccionar destino...</option>
                      {edgeCatalogNodesAlpha.map((n) => (
                        <option key={`tgt-${n.id}`} value={n.id}>
                          {n.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="block text-[10px] font-mono uppercase text-[#8A857B]">
                        Capa
                      </label>
                      <select
                        value={edgeLayer}
                        onChange={(e) => handleEdgeLayerChange(e.target.value as 'analitica' | 'analogica')}
                        className="w-full rounded-lg bg-[#121413] border border-white/12 px-2 py-1.5 text-xs font-mono text-[#F2EDE4] focus:border-[#DFBE82]/60 focus:outline-none"
                      >
                        <option value="analitica">analitica</option>
                        <option value="analogica">analogica</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[10px] font-mono uppercase text-[#8A857B]">
                        Conector (6 cerrados)
                      </label>
                      <select
                        value={edgeRelationType}
                        onChange={(e) => setEdgeRelationType(e.target.value)}
                        className="w-full rounded-lg bg-[#121413] border border-white/12 px-2 py-1.5 text-xs font-mono text-[#DFBE82] focus:border-[#DFBE82]/60 focus:outline-none"
                      >
                        {CLOSED_CONNECTORS_BY_LAYER[edgeLayer].map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Vista previa clara de dirección para evitar inversiones */}
                  <div className="rounded-lg bg-[#121413] border border-[#DFBE82]/25 p-2.5 text-[11px] font-mono leading-relaxed">
                    <div className="text-[#F2EDE4]">
                      [{allNodeMap.get(edgeSourceId)?.label || 'Origen'}] —(
                      <span className="text-[#DFBE82]">{edgeRelationType}</span>)→ [
                      {allNodeMap.get(edgeTargetId)?.label || 'Destino'}]
                    </div>
                    <div className="text-[10px] text-[#8A857B] mt-1">
                      {CLOSED_CONNECTORS_BY_LAYER[edgeLayer].find((c) => c.id === edgeRelationType)?.hint}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={edgeRelationLabel}
                    onChange={(e) => setEdgeRelationLabel(e.target.value)}
                    placeholder="Etiqueta descriptiva (ej. Retoma el modelo de...)"
                    className="w-full rounded-lg bg-[#121413] border border-white/12 px-2.5 py-1.5 text-xs text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/60 focus:outline-none"
                  />

                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={edgePeriod}
                      onChange={(e) => setEdgePeriod(e.target.value)}
                      placeholder="Año/Período"
                      className="col-span-1 rounded-lg bg-[#121413] border border-white/12 px-2 py-1.5 text-xs font-mono text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/60 focus:outline-none"
                    />
                    <input
                      type="text"
                      required
                      value={edgeBookSource}
                      onChange={(e) => setEdgeBookSource(e.target.value)}
                      placeholder="Libro / Fuente (obligatorio)*"
                      className="col-span-2 rounded-lg bg-[#121413] border border-white/12 px-2.5 py-1.5 text-xs text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/60 focus:outline-none"
                    />
                  </div>

                  <textarea
                    rows={2}
                    value={edgeEvidenceNote}
                    onChange={(e) => setEdgeEvidenceNote(e.target.value)}
                    placeholder="Nota de evidencia / página / cita breve..."
                    className="w-full rounded-lg bg-[#121413] border border-white/12 px-2.5 py-1.5 text-xs text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/60 focus:outline-none resize-none"
                  />

                  {edgeFeedback && (
                    <div
                      className={`rounded-lg p-2 text-[11px] leading-snug border ${
                        edgeFeedback.type === 'ok'
                          ? 'bg-[#142019] border-emerald-500/35 text-emerald-200'
                          : 'bg-[#221715] border-[#D97757]/40 text-[#F0B8A6]'
                      }`}
                    >
                      {edgeFeedback.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={edgeSaving}
                    className="w-full py-2 rounded-lg bg-[#DFBE82] hover:bg-[#E7CA94] text-[#121413] font-mono text-[11px] font-semibold cursor-pointer transition disabled:opacity-50"
                  >
                    {edgeSaving ? 'Guardando en D1...' : 'Guardar / Reforzar Arista en D1'}
                  </button>
                </form>
                ))}

              {/* Acceso directo al puente Flash también desde el acordeón */}
              {enableAiTools && cropStats.nodes.length > 0 && onAnalyzeCropWithFlash && (
                <div className="px-4 pb-4 pt-2 border-t border-white/8 space-y-1.5">
                  <button
                    type="button"
                    onClick={() => onAnalyzeCropWithFlash(cropStats)}
                    className="w-full py-2 px-3 rounded-xl bg-[#DFBE82]/15 hover:bg-[#DFBE82]/25 border border-[#DFBE82]/45 text-[11px] font-mono text-[#DFBE82] font-semibold cursor-pointer transition"
                  >
                    ✦ Analizar recorte con Flash ({cropStats.nodes.length}n · {cropStats.edges.length}a)
                  </button>
                  {cropStats.nodes.length > 25 && (
                    <div className="text-[10.5px] text-[#D97757] leading-snug">
                      Sugerencia: recortá entre 5 y 15 nodos para evitar respuestas genéricas.
                    </div>
                  )}
                </div>
              )}
            </section>
            )}
          </aside>
        )}

        {/* LIENZO CYTOSCAPE CRUDO (CON HOVER CARDS TGP + PIE FLEX SIN SUPERPOSICIÓN) */}
        <div className="relative flex-1 min-w-0 min-h-0 h-full flex flex-col bg-[#121413]">
          <div className="relative flex-1 min-h-0 w-full">
            <div ref={containerRef} className="w-full h-full" />

            {nodes.length === 0 && (
              <div className="absolute inset-0 z-10 flex items-center justify-center p-6 pointer-events-none">
                <div className="pointer-events-auto max-w-md rounded-2xl bg-[#161513]/95 border border-[#DFBE82]/35 p-5 text-center space-y-3 shadow-2xl">
                  <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#DFBE82]">
                    {activePuzzleEstado === 'publicado' ? '🌐 Puzzle Publicado' : '🔒 Puzzle en Borrador'}
                  </div>
                  <p className="text-xs text-[#CFC9BD] leading-relaxed">
                    Puzzle en borrador (0 vínculos): creá la primera arista en la Sección 3 o cargalo desde Colab.
                  </p>
                  {!readOnlyEdges && (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(true);
                        setOpenSections((prev) => ({ ...prev, editor: true }));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#DFBE82] hover:bg-[#E7CA94] text-[#121413] font-mono text-[11px] font-semibold cursor-pointer transition"
                    >
                      Abrir Sección 3 (+ Crear arista)
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Hover Card Flotante TGP para Nodo (miniatura + años + 1 línea resumen) */}
            {hoveredNodeTip && (
              <div
                className="pointer-events-none absolute z-30 w-64 rounded-xl bg-[#161513]/96 border border-[#DFBE82]/35 shadow-2xl p-3 backdrop-blur-md flex items-start gap-2.5"
                style={{
                  left: `${Math.max(12, Math.min(hoveredNodeTip.x + 16, (containerRef.current?.clientWidth || 700) - 270))}px`,
                  top: `${Math.max(12, Math.min(hoveredNodeTip.y - 12, (containerRef.current?.clientHeight || 500) - 110))}px`
                }}
              >
                {hoveredNodeTip.node.primary_image_url && /^https?:\/\//i.test(hoveredNodeTip.node.primary_image_url) && (
                  <img
                    src={hoveredNodeTip.node.primary_image_url}
                    alt={hoveredNodeTip.node.label}
                    className="w-11 h-11 rounded-lg object-cover object-[50%_20%] border border-[#DFBE82]/30 bg-[#121413] shrink-0"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-[10px] font-mono text-[#DFBE82]">
                    {hoveredNodeTip.node.year_start != null
                      ? `${hoveredNodeTip.node.year_start}${
                          hoveredNodeTip.node.year_end ? `–${hoveredNodeTip.node.year_end}` : ''
                        }`
                      : hoveredNodeTip.node.epoch || hoveredNodeTip.node.type || 'Entidad'}
                  </div>
                  <div className="text-xs font-serif font-semibold text-[#F5F2EB] truncate">
                    {hoveredNodeTip.node.label}
                  </div>
                  {hoveredNodeTip.node.summary && (
                    <p className="text-[11px] text-[#ABA69B] line-clamp-1">
                      {hoveredNodeTip.node.summary}
                    </p>
                  )}
                  {enableAiTools && (() => {
                    const rag = resolveNodeRagBooks(hoveredNodeTip.node);
                    if (rag.count <= 0) return null;
                    return (
                      <div className="pt-1 mt-1 border-t border-white/10 space-y-0.5">
                        <div className="text-[10px] font-mono text-[#DFBE82]">
                          📚 En tu biblioteca: {rag.count} {rag.count === 1 ? 'libro' : 'libros'}
                        </div>
                        {rag.preview.slice(0, 2).map((b, idx) => (
                          <div key={`${b.titulo}-${idx}`} className="text-[9.5px] text-[#CFC9BD] truncate">
                            {b.tipo === 'obra_propia' ? '★ ' : '• '}
                            {b.titulo}
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Hover Badge Flotante para Arista */}
            {hoveredEdgeTip && (
              <div
                className="pointer-events-none absolute z-30 max-w-xs rounded-lg bg-[#161513]/96 border border-[#DFBE82]/40 shadow-xl px-2.5 py-1.5 backdrop-blur-md space-y-0.5"
                style={{
                  left: `${Math.max(12, Math.min(hoveredEdgeTip.x + 10, (containerRef.current?.clientWidth || 700) - 260))}px`,
                  top: `${Math.max(12, Math.min(hoveredEdgeTip.y - 34, (containerRef.current?.clientHeight || 500) - 70))}px`
                }}
              >
                <div className="text-[10px] font-mono text-[#DFBE82] truncate">
                  {hoveredEdgeTip.sourceLabel} → {hoveredEdgeTip.edge.relation_type || 'VÍNCULO'} →{' '}
                  {hoveredEdgeTip.targetLabel}
                </div>
                {hoveredEdgeTip.edge.relation_label && (
                  <div className="text-[10.5px] text-[#DDD7CB] line-clamp-1">
                    {hoveredEdgeTip.edge.relation_label}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* PIE DE LIENZO FLEX LIMPIO (CERO SUPERPOSICIÓN EN PANTALLAS DE LAPTOP) */}
          <footer className="shrink-0 bg-[#161513] border-t border-[#DFBE82]/15 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 z-20">
            <div className="flex flex-wrap items-center gap-2">
              {enableAiTools && (
                <div className="rounded-lg bg-[#121413] border border-[#DFBE82]/30 px-2.5 py-1 text-xs font-mono text-[#E6E1D6] flex flex-wrap items-center gap-2">
                  <span>
                    Recorte activo:{' '}
                    <strong className="text-[#DFBE82]">{cropStats.nodes.length}</strong> nodos ·{' '}
                    <strong className="text-[#DFBE82]">{cropStats.edges.length}</strong> aristas
                  </span>
                  {onAnalyzeCropWithFlash && (
                    <button
                      type="button"
                      disabled={cropStats.nodes.length === 0}
                      onClick={() => onAnalyzeCropWithFlash(cropStats)}
                      title={
                        cropStats.nodes.length === 0
                          ? "Encerrá 5–15 nodos con 'Recortar caja' o tocá 'Tomar visibles'"
                          : 'Enviar este recorte al Asistente Editorial (Gemini Flash)'
                      }
                      className={`px-2.5 py-0.5 rounded-md text-[10.5px] font-semibold transition ${
                        cropStats.nodes.length > 0
                          ? 'bg-[#DFBE82] hover:bg-[#E9CC96] text-[#121413] cursor-pointer'
                          : 'bg-[#24221E] text-[#8A857B] border border-white/10 opacity-60 cursor-not-allowed'
                      }`}
                    >
                      ✦ Analizar recorte con Flash
                    </button>
                  )}
                  {cropStats.nodes.length > 0 ? (
                    <button
                      type="button"
                      onClick={handleClearCrop}
                      className="px-2 py-0.5 rounded bg-[#24221E] hover:bg-[#2F2C26] text-[10.5px] text-[#CFC9BD] hover:text-white border border-white/10 cursor-pointer transition"
                    >
                      Limpiar
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSelectAllVisible}
                      className="px-2 py-0.5 rounded bg-[#24221E] hover:bg-[#2F2C26] text-[10.5px] text-[#ABA69B] hover:text-[#DFBE82] border border-white/10 cursor-pointer transition"
                    >
                      Tomar visibles
                    </button>
                  )}
                </div>
              )}

              {enableAiTools && cropStats.nodes.length > 25 && (
                <div className="rounded-lg bg-[#221715] border border-[#D97757]/45 px-2.5 py-1 text-[11px] font-mono text-[#F0B8A6]">
                  Óptimo: 5–15 nodos (tenés {cropStats.nodes.length})
                </div>
              )}

              <div className="rounded-lg bg-[#121413] border border-white/10 px-2.5 py-1 text-[11px] font-mono text-[#ABA69B]">
                Visibles: {subgraph.visibleNodes.length} nodos · {subgraph.visibleEdges.length} aristas
                {subgraph.wasCapped && (
                  <span className="text-[#DFBE82] ml-1.5">
                    (tope sobre {subgraph.totalBeforeCap})
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {enableAiTools && !readOnlyEdges && (
                <button
                  type="button"
                  onClick={() => setImportModalOpen(true)}
                  className="px-2.5 py-1 rounded-lg bg-[#DFBE82]/15 hover:bg-[#DFBE82]/25 border border-[#DFBE82]/45 text-[11px] font-mono text-[#DFBE82] font-semibold cursor-pointer transition"
                  title="Importar lote JSON o convertir notas con Flash hacia Aduana"
                >
                  + Importar lote
                </button>
              )}
              {enableAiTools && (
                <button
                  type="button"
                  onClick={() => setSyncModalOpen(true)}
                  className="px-2.5 py-1 rounded-lg bg-[#121413] hover:bg-[#22201C] border border-[#DFBE82]/30 text-[11px] font-mono text-[#DFBE82] cursor-pointer transition"
                  title="Precalcular conteos de libros propios y citas desde Turso hacia D1"
                >
                  ↻ Sync libros (Turso)
                </button>
              )}
              <button
                type="button"
                onClick={() => cyRef.current?.fit(undefined, 48)}
                className="px-2.5 py-1 rounded-lg bg-[#121413] hover:bg-[#22201C] border border-white/12 text-[11px] font-mono text-[#CFC9BD] hover:text-white cursor-pointer transition"
              >
                ⌖ Centrar
              </button>
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-2.5 py-1 rounded-lg bg-[#121413] hover:bg-[#22201C] border border-white/12 text-[11px] font-mono text-[#ABA69B] hover:text-[#DFBE82] cursor-pointer transition"
              >
                Reiniciar filtros
              </button>
            </div>
          </footer>
        </div>
      </div>

      {/* MODAL PRIVADO: + IMPORTAR LOTE (JSON / FLASH -> ADUANA) */}
      {importModalOpen && enableAiTools && !readOnlyEdges && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => !importSubmitting && !importApproving && setImportModalOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-[#121413] border border-[#DFBE82]/35 shadow-2xl overflow-hidden text-[#F2EDE4]"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="shrink-0 px-5 py-4 bg-[#161513] border-b border-[#DFBE82]/20 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#DFBE82]">
                  Ingesta Curada · Aduana TGP
                </div>
                <h3 className="font-gloock text-xl text-[#F7F4EC]">
                  + Importar lote{' '}
                  {activePuzzleSlug ? (
                    <span className="text-sm font-mono text-[#DFBE82] ml-1">
                      → {activePuzzleEstado === 'publicado' ? '🌐' : '🔒'} {activePuzzleSlug}
                    </span>
                  ) : null}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex rounded-lg bg-[#121413] border border-white/12 p-0.5 text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => setImportTab('json')}
                    className={`px-3 py-1 rounded-md cursor-pointer transition ${
                      importTab === 'json'
                        ? 'bg-[#DFBE82] text-[#121413] font-semibold'
                        : 'text-[#ABA69B] hover:text-white'
                    }`}
                  >
                    Pegar JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportTab('raw')}
                    className={`px-3 py-1 rounded-md cursor-pointer transition ${
                      importTab === 'raw'
                        ? 'bg-[#DFBE82] text-[#121413] font-semibold'
                        : 'text-[#ABA69B] hover:text-white'
                    }`}
                  >
                    ✦ Modo rápido (Texto → Flash)
                  </button>
                </div>
                <button
                  type="button"
                  disabled={importSubmitting || importApproving}
                  onClick={() => setImportModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg bg-[#1C1B18] hover:bg-[#272520] border border-white/12 font-mono text-[11px] text-[#CFC9BD] hover:text-white cursor-pointer transition"
                >
                  ✕ Cerrar
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {importTab === 'raw' ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#ABA69B] leading-relaxed">
                    Pegá notas desordenadas, listas de autores o borradores rápidos. Gemini Flash los convertirá al esquema estricto de 6 conectores (marcando <code className="text-[#DFBE82]">[CITAR FUENTE]</code> donde falte respaldo) y cargará el resultado en la pestaña <strong>Pegar JSON</strong>.
                  </p>
                  <textarea
                    rows={10}
                    value={importRawText}
                    onChange={(e) => setImportRawText(e.target.value)}
                    placeholder="Ej: Valentín y Basílides en Alejandría siglo II; influencia platónica media; Evangelio de la Verdad (Nag Hammadi)..."
                    className="w-full rounded-xl bg-[#161513] border border-white/12 p-3 text-xs text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/60 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={importConverting || !importRawText.trim()}
                    onClick={handleConvertRawWithFlash}
                    className="px-4 py-2 rounded-lg bg-[#DFBE82] hover:bg-[#E7CA94] text-[#121413] text-xs font-mono font-semibold cursor-pointer transition disabled:opacity-50"
                  >
                    {importConverting ? 'Convirtiendo con Gemini Flash...' : '✦ Convertir a lote con Flash'}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[#ABA69B]">
                      Pegá el JSON de 5–50 nodos/aristas generado con Gemini o Colab:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(buildGeminiBatchTemplate());
                        setImportTemplateCopied(true);
                        setTimeout(() => setImportTemplateCopied(false), 1800);
                      }}
                      className="px-3 py-1 rounded-lg bg-[#1D1B17] hover:bg-[#28241E] border border-[#DFBE82]/35 text-[11px] font-mono text-[#DFBE82] cursor-pointer transition"
                    >
                      {importTemplateCopied ? '✓ Plantilla copiada' : 'Copiar plantilla para Gemini'}
                    </button>
                  </div>

                  <textarea
                    rows={10}
                    value={importJsonText}
                    onChange={(e) => {
                      setImportJsonText(e.target.value);
                      setImportPreview(null);
                      setIngestedBatchIds(null);
                    }}
                    placeholder='{ "puzzle_slug": "gnosticismo", "nodes": [...], "edges": [...] }'
                    className="w-full rounded-xl bg-[#161513] border border-white/12 p-3 font-mono text-[11.5px] text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/60 focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!importJsonText.trim()}
                      onClick={() => validateAndPreviewBatch(importJsonText)}
                      className="px-3.5 py-2 rounded-lg bg-[#1E1C18] hover:bg-[#2A2721] border border-[#DFBE82]/40 text-xs font-mono text-[#DFBE82] cursor-pointer transition disabled:opacity-50"
                    >
                      Validar y previsualizar
                    </button>

                    {importPreview?.valid && (
                      <button
                        type="button"
                        disabled={importSubmitting}
                        onClick={handleSendToAduana}
                        className="px-3.5 py-2 rounded-lg bg-[#DFBE82] hover:bg-[#E7CA94] text-[#121413] text-xs font-mono font-semibold cursor-pointer transition disabled:opacity-50"
                      >
                        {importSubmitting ? 'Enviando...' : 'Enviar a Aduana (pendiente)'}
                      </button>
                    )}

                    {ingestedBatchIds &&
                      (ingestedBatchIds.nodeIds.length > 0 || ingestedBatchIds.edgeIds.length > 0) && (
                        <button
                          type="button"
                          disabled={importApproving}
                          onClick={handleApproveBatchNow}
                          className="px-3.5 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-xs font-mono text-emerald-200 font-semibold cursor-pointer transition disabled:opacity-50"
                        >
                          {importApproving
                            ? 'Aprobando lote...'
                            : `✓ Aprobar este lote ahora (1 clic · ${ingestedBatchIds.nodeIds.length}n / ${ingestedBatchIds.edgeIds.length}a)`}
                        </button>
                      )}
                  </div>

                  {importPreview && (
                    <div className="rounded-xl bg-[#161513] border border-white/10 p-3.5 space-y-2 text-xs">
                      <div className="font-mono text-[#DFBE82]">
                        {importPreview.nodesCount} nodos · {importPreview.edgesCount} aristas · Destino:{' '}
                        {activePuzzleEstado === 'publicado' ? '🌐' : '🔒'}{' '}
                        {importPreview.puzzleSlug || 'sin slug'}
                      </div>
                      {importPreview.errors.length > 0 && (
                        <ul className="space-y-1 text-[#F0B8A6] list-disc pl-4">
                          {importPreview.errors.map((err, i) => (
                            <li key={i}>{err}</li>
                          ))}
                        </ul>
                      )}
                      {importPreview.warnings.length > 0 && (
                        <ul className="space-y-1 text-amber-300 list-disc pl-4">
                          {importPreview.warnings.map((w, i) => (
                            <li key={i}>{w}</li>
                          ))}
                        </ul>
                      )}
                      {importPreview.valid && importPreview.warnings.length === 0 && (
                        <div className="text-emerald-300 font-mono text-[11px]">
                          ✓ Estructura válida (6 conectores + fuentes presentes). Listo para enviar a Aduana.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {importFeedback && (
                <div
                  className={`rounded-xl p-3 text-xs border ${
                    importFeedback.type === 'ok'
                      ? 'bg-[#142019] border-emerald-500/35 text-emerald-200'
                      : 'bg-[#221715] border-[#D97757]/40 text-[#F0B8A6]'
                  }`}
                >
                  {importFeedback.text}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL AMPLIADO: LECTOR DE CITAS DE BIBLIOTECA (TURSO) */}
      {syncModalOpen && enableAiTools && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => !syncStatus.running && setSyncModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[85vh] flex flex-col rounded-2xl bg-[#121413] border border-[#DFBE82]/35 shadow-2xl overflow-hidden text-[#F2EDE4]"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="shrink-0 px-5 py-4 bg-[#161513] border-b border-[#DFBE82]/20 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#DFBE82]">
                  Sincronización Turso → D1 (En tandas de 15 nodos)
                </div>
                <h3 className="font-gloock text-xl text-[#F7F4EC]">
                  Conteo de Obras Propias y Citas Exactas
                </h3>
              </div>
              <button
                type="button"
                disabled={syncStatus.running}
                onClick={() => setSyncModalOpen(false)}
                className="px-3 py-1.5 rounded-lg bg-[#1C1B18] hover:bg-[#272520] border border-white/12 font-mono text-[11px] text-[#CFC9BD] hover:text-white cursor-pointer transition disabled:opacity-50"
              >
                ✕ Cerrar
              </button>
            </header>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={syncStatus.running}
                  onClick={() => runTursoCountsSync(true)}
                  className="px-3.5 py-2 rounded-lg bg-[#1D1B17] hover:bg-[#28241E] border border-[#DFBE82]/40 text-xs font-mono text-[#DFBE82] cursor-pointer transition disabled:opacity-50"
                >
                  Probar muestra (dry-run)
                </button>
                <button
                  type="button"
                  disabled={syncStatus.running}
                  onClick={() => runTursoCountsSync(false)}
                  className="px-3.5 py-2 rounded-lg bg-[#DFBE82] hover:bg-[#E7CA94] text-[#121413] text-xs font-mono font-semibold cursor-pointer transition disabled:opacity-50"
                >
                  Actualizar conteos en D1
                </button>
              </div>

              {syncStatus.progressText && (
                <div className="rounded-lg bg-[#161513] border border-white/10 px-3 py-2 text-xs font-mono text-[#DFBE82]">
                  {syncStatus.progressText}
                </div>
              )}

              {syncStatus.error && (
                <div className="rounded-lg bg-[#221715] border border-[#D97757]/40 px-3 py-2 text-xs text-[#F0B8A6]">
                  {syncStatus.error}
                </div>
              )}

              {syncStatus.sample.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#161513]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-[10px] font-mono uppercase text-[#8A857B]">
                        <th className="py-2 px-3">Nodo</th>
                        <th className="py-2 px-2 text-right">Propias</th>
                        <th className="py-2 px-2 text-right">Citas</th>
                        <th className="py-2 px-2 text-right">Total</th>
                        <th className="py-2 px-3">Principal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {syncStatus.sample.map((row) => (
                        <tr key={row.id} className="hover:bg-white/[0.02]">
                          <td className="py-2 px-3 font-medium text-[#F2EDE4]">{row.label}</td>
                          <td className="py-2 px-2 text-right font-mono text-[#DFBE82]">{row.ownedCount}</td>
                          <td className="py-2 px-2 text-right font-mono text-[#CFC9BD]">{row.mentionCount}</td>
                          <td className="py-2 px-2 text-right font-mono font-semibold text-white">{row.totalCount}</td>
                          <td className="py-2 px-3 text-[11px] text-[#ABA69B] truncate max-w-[260px]">
                            {row.preview[0]
                              ? `${row.preview[0].tipo === 'obra_propia' ? '★' : '•'} ${row.preview[0].titulo}`
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL PRIVADO: + IMPORTAR LOTE (JSON / FLASH -> ADUANA) */}
      {importModalOpen && enableAiTools && !readOnlyEdges && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => !importSubmitting && !importApproving && setImportModalOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-[#121413] border border-[#DFBE82]/35 shadow-2xl overflow-hidden text-[#F2EDE4]"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="shrink-0 px-5 py-4 bg-[#161513] border-b border-[#DFBE82]/20 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#DFBE82]">
                  Ingesta Curada · Aduana TGP
                </div>
                <h3 className="font-gloock text-xl text-[#F7F4EC]">
                  + Importar lote{' '}
                  {activePuzzleSlug ? (
                    <span className="text-sm font-mono text-[#DFBE82] ml-1">
                      → {activePuzzleEstado === 'publicado' ? '🌐' : '🔒'} {activePuzzleSlug}
                    </span>
                  ) : null}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex rounded-lg bg-[#121413] border border-white/12 p-0.5 text-[11px] font-mono">
                  <button
                    type="button"
                    onClick={() => setImportTab('json')}
                    className={`px-3 py-1 rounded-md cursor-pointer transition ${
                      importTab === 'json'
                        ? 'bg-[#DFBE82] text-[#121413] font-semibold'
                        : 'text-[#ABA69B] hover:text-white'
                    }`}
                  >
                    Pegar JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportTab('raw')}
                    className={`px-3 py-1 rounded-md cursor-pointer transition ${
                      importTab === 'raw'
                        ? 'bg-[#DFBE82] text-[#121413] font-semibold'
                        : 'text-[#ABA69B] hover:text-white'
                    }`}
                  >
                    ✦ Modo rápido (Texto → Flash)
                  </button>
                </div>
                <button
                  type="button"
                  disabled={importSubmitting || importApproving}
                  onClick={() => setImportModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg bg-[#1C1B18] hover:bg-[#272520] border border-white/12 font-mono text-[11px] text-[#CFC9BD] hover:text-white cursor-pointer transition"
                >
                  ✕ Cerrar
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {importTab === 'raw' ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#ABA69B] leading-relaxed">
                    Pegá notas desordenadas, listas de autores o borradores rápidos. Gemini Flash los convertirá al esquema estricto de 6 conectores (marcando <code className="text-[#DFBE82]">[CITAR FUENTE]</code> donde falte respaldo) y cargará el resultado en la pestaña <strong>Pegar JSON</strong>.
                  </p>
                  <textarea
                    rows={10}
                    value={importRawText}
                    onChange={(e) => setImportRawText(e.target.value)}
                    placeholder="Ej: Valentín y Basílides en Alejandría siglo II; influencia platónica media; Evangelio de la Verdad (Nag Hammadi)..."
                    className="w-full rounded-xl bg-[#161513] border border-white/12 p-3 text-xs text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/60 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={importConverting || !importRawText.trim()}
                    onClick={handleConvertRawWithFlash}
                    className="px-4 py-2 rounded-lg bg-[#DFBE82] hover:bg-[#E7CA94] text-[#121413] text-xs font-mono font-semibold cursor-pointer transition disabled:opacity-50"
                  >
                    {importConverting ? 'Convirtiendo con Gemini Flash...' : '✦ Convertir a lote con Flash'}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[#ABA69B]">
                      Pegá el JSON de 5–50 nodos/aristas generado con Gemini o Colab:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(buildGeminiBatchTemplate());
                        setImportTemplateCopied(true);
                        setTimeout(() => setImportTemplateCopied(false), 1800);
                      }}
                      className="px-3 py-1 rounded-lg bg-[#1D1B17] hover:bg-[#28241E] border border-[#DFBE82]/35 text-[11px] font-mono text-[#DFBE82] cursor-pointer transition"
                    >
                      {importTemplateCopied ? '✓ Plantilla copiada' : 'Copiar plantilla para Gemini'}
                    </button>
                  </div>

                  <textarea
                    rows={10}
                    value={importJsonText}
                    onChange={(e) => {
                      setImportJsonText(e.target.value);
                      setImportPreview(null);
                      setIngestedBatchIds(null);
                    }}
                    placeholder='{ "puzzle_slug": "gnosticismo", "nodes": [...], "edges": [...] }'
                    className="w-full rounded-xl bg-[#161513] border border-white/12 p-3 font-mono text-[11.5px] text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/60 focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!importJsonText.trim()}
                      onClick={() => validateAndPreviewBatch(importJsonText)}
                      className="px-3.5 py-2 rounded-lg bg-[#1E1C18] hover:bg-[#2A2721] border border-[#DFBE82]/40 text-xs font-mono text-[#DFBE82] cursor-pointer transition disabled:opacity-50"
                    >
                      Validar y previsualizar
                    </button>

                    {importPreview?.valid && (
                      <button
                        type="button"
                        disabled={importSubmitting}
                        onClick={handleSendToAduana}
                        className="px-3.5 py-2 rounded-lg bg-[#DFBE82] hover:bg-[#E7CA94] text-[#121413] text-xs font-mono font-semibold cursor-pointer transition disabled:opacity-50"
                      >
                        {importSubmitting ? 'Enviando...' : 'Enviar a Aduana (pendiente)'}
                      </button>
                    )}

                    {ingestedBatchIds &&
                      (ingestedBatchIds.nodeIds.length > 0 || ingestedBatchIds.edgeIds.length > 0) && (
                        <button
                          type="button"
                          disabled={importApproving}
                          onClick={handleApproveBatchNow}
                          className="px-3.5 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-xs font-mono text-emerald-200 font-semibold cursor-pointer transition disabled:opacity-50"
                        >
                          {importApproving
                            ? 'Aprobando lote...'
                            : `✓ Aprobar este lote ahora (1 clic · ${ingestedBatchIds.nodeIds.length}n / ${ingestedBatchIds.edgeIds.length}a)`}
                        </button>
                      )}
                  </div>

                  {importPreview && (
                    <div className="rounded-xl bg-[#161513] border border-white/10 p-3.5 space-y-2 text-xs">
                      <div className="font-mono text-[#DFBE82]">
                        {importPreview.nodesCount} nodos · {importPreview.edgesCount} aristas · Destino:{' '}
                        {activePuzzleEstado === 'publicado' ? '🌐' : '🔒'}{' '}
                        {importPreview.puzzleSlug || 'sin slug'}
                      </div>
                      {importPreview.errors.length > 0 && (
                        <ul className="space-y-1 text-[#F0B8A6] list-disc pl-4">
                          {importPreview.errors.map((err, i) => (
                            <li key={i}>{err}</li>
                          ))}
                        </ul>
                      )}
                      {importPreview.warnings.length > 0 && (
                        <ul className="space-y-1 text-amber-300 list-disc pl-4">
                          {importPreview.warnings.map((w, i) => (
                            <li key={i}>{w}</li>
                          ))}
                        </ul>
                      )}
                      {importPreview.valid && importPreview.warnings.length === 0 && (
                        <div className="text-emerald-300 font-mono text-[11px]">
                          ✓ Estructura válida (6 conectores + fuentes presentes). Listo para enviar a Aduana.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {importFeedback && (
                <div
                  className={`rounded-xl p-3 text-xs border ${
                    importFeedback.type === 'ok'
                      ? 'bg-[#142019] border-emerald-500/35 text-emerald-200'
                      : 'bg-[#221715] border-[#D97757]/40 text-[#F0B8A6]'
                  }`}
                >
                  {importFeedback.text}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL AMPLIADO: LECTOR DE CITAS DE BIBLIOTECA (TURSO) */}
      {tursoModalOpen && tursoState.hits.length > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          onClick={() => setTursoModalOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-2xl bg-[#121413] border border-[#DFBE82]/35 shadow-2xl overflow-hidden text-[#F2EDE4]"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="shrink-0 px-5 py-4 bg-[#161513] border-b border-[#DFBE82]/20 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#DFBE82]">
                  Lector de Citas de Biblioteca (Turso)
                </div>
                <h3 className="font-gloock text-xl text-[#F7F4EC]">
                  {inspectedNode?.label || 'Entidad'} · {tursoState.hits.length} fragmentos
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const allMd = tursoState.hits
                      .map(
                        (h, idx) =>
                          `### ${idx + 1}. ${h.book} — ${h.author} (${h.estatuto})\n\n> ${h.excerpt.replace(/\n+/g, '\n> ')}`
                      )
                      .join('\n\n---\n\n');
                    navigator.clipboard?.writeText(allMd);
                    setCopiedCitationKey('all');
                    setTimeout(() => setCopiedCitationKey(null), 1800);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#DFBE82] hover:bg-[#E7CA94] text-[#121413] font-mono text-[11px] font-semibold cursor-pointer transition"
                >
                  {copiedCitationKey === 'all' ? '✓ Todas copiadas (.md)' : 'Copiar todas (.md)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const esc = (s: string) =>
                      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    const title = esc(inspectedNode?.label || 'Citas Turso');
                    const cardsHtml = tursoState.hits
                      .map(
                        (h, idx) => `
                        <article class="card">
                          <div class="meta">${idx + 1}. ${esc(h.author)} · <strong>${esc(h.book)}</strong> <span class="badge">${esc(h.estatuto)}</span></div>
                          <blockquote>${esc(h.excerpt)}</blockquote>
                        </article>`
                      )
                      .join('\n');
                    const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Citas Turso · ${title}</title>
<style>
  body { background:#121413; color:#F2EDE4; font-family: Georgia, serif; max-width:820px; margin:40px auto; padding:0 20px; line-height:1.65; }
  h1 { font-size:26px; color:#DFBE82; border-bottom:1px solid rgba(223,190,130,0.25); padding-bottom:12px; }
  .card { background:#161513; border:1px solid rgba(255,255,255,0.1); border-radius:12px; padding:18px 20px; margin:18px 0; }
  .meta { font-family: monospace; font-size:12px; color:#DFBE82; margin-bottom:10px; }
  .badge { border:1px solid rgba(223,190,130,0.35); border-radius:4px; padding:1px 6px; font-size:10px; text-transform:uppercase; margin-left:6px; }
  blockquote { margin:0; font-size:15px; color:#E6E1D6; white-space:pre-wrap; }
  @media print { body { background:#fff; color:#111; } .card { background:#fff; border-color:#ccc; } .meta, h1 { color:#222; } blockquote { color:#111; } }
</style>
</head>
<body>
  <h1>Lector de Citas · ${title}</h1>
  ${cardsHtml}
</body>
</html>`;
                    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
                    const blobUrl = URL.createObjectURL(blob);
                    window.open(blobUrl, '_blank', 'noopener,noreferrer');
                    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#1E1C18] hover:bg-[#2A2721] border border-[#DFBE82]/35 font-mono text-[11px] text-[#DFBE82] cursor-pointer transition"
                >
                  Abrir en pestaña aparte ↗
                </button>
                <button
                  type="button"
                  onClick={() => setTursoModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg bg-[#1C1B18] hover:bg-[#272520] border border-white/12 font-mono text-[11px] text-[#CFC9BD] hover:text-white cursor-pointer transition"
                >
                  ✕ Cerrar
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {tursoState.hits.map((h, i) => {
                const key = `hit-${i}`;
                return (
                  <article
                    key={`${h.book}-${i}`}
                    className="rounded-xl bg-[#161513] border border-white/10 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="text-xs font-mono text-[#DFBE82] font-semibold">
                          {h.book}
                        </div>
                        <div className="text-[11px] font-mono text-[#ABA69B]">
                          {h.author}
                          {h.estatuto ? (
                            <span className="ml-2 px-1.5 py-0.5 rounded bg-[#121413] border border-[#DFBE82]/25 text-[9.5px] uppercase text-[#DFBE82]">
                              {h.estatuto}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const md = `**${h.book}** — *${h.author}* (${h.estatuto})\n\n> ${h.excerpt.replace(/\n+/g, '\n> ')}`;
                          navigator.clipboard?.writeText(md);
                          setCopiedCitationKey(key);
                          setTimeout(() => setCopiedCitationKey(null), 1800);
                        }}
                        className="px-2.5 py-1 rounded-md bg-[#121413] hover:bg-[#24211B] border border-[#DFBE82]/30 text-[10.5px] font-mono text-[#DFBE82] cursor-pointer transition"
                      >
                        {copiedCitationKey === key ? '✓ Copiada (.md)' : 'Copiar cita (.md)'}
                      </button>
                    </div>

                    <p className="font-serif text-[15px] leading-relaxed text-[#E6E1D6] whitespace-pre-wrap">
                      {h.excerpt}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default BentoDissectionView;
