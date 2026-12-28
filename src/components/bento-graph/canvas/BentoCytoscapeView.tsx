// src/components/bento-graph/canvas/BentoCytoscapeView.tsx
// Motor Cytoscape.js acelerado (importación dinámica solo en /tgp-app/bento-hubs -> 0 KB en artículos públicos de alternative.)
// Ontología 2 Capas Encendibles (Analítica continua / Analógica punteada) + 6 Conectores Cerrados +
// Grosor dinámico por Memoria Sináptica (weight + evidence_refs_json + legacy_relation_type) +
// 3 Layouts (Constelación · Mandala Concéntrico · Jerárquico) + Aduana IA con casillas individuales

import React, { useEffect, useRef, useState } from 'react';
import type { BentoNode, BentoEdge } from '../../../lib/bentoGraphDb';
import {
  CLOSED_CONNECTOR_META,
  normalizeConnectorAndCategory,
  extractLegacyRelationType,
  extractEvidenceRefs,
  getEdgeStrokeWidth,
  type ClosedRelationType
} from '../../../lib/graphOntology';

interface Props {
  nodes: BentoNode[];
  edges: BentoEdge[];
  showAnaliticaLayer: boolean;
  setShowAnaliticaLayer: React.Dispatch<React.SetStateAction<boolean>>;
  showAnalogicaLayer: boolean;
  setShowAnalogicaLayer: React.Dispatch<React.SetStateAction<boolean>>;
  currentHubId?: string;
  onRefreshGraph?: () => void;
  onSelectNode: (node: BentoNode) => void;
  onPromoteEntity?: (entityType: 'node' | 'edge', id: string) => Promise<{ ok: boolean; error?: string }>;
}

type CyLayoutMode = 'cose' | 'concentric' | 'breadthfirst';

interface SeedSummary {
  folio: string;
  source: string;
  anio: number;
  mes: number;
  fecha_original: string;
  origen_tipo: string;
  titulo: string;
  ejes_tgp: string;
}

interface AduanaCandidate {
  target_node_id: string;
  target_label: string;
  target_epoch?: string;
  direction: 'out' | 'in';
  layer: 'analitica' | 'analogica';
  relation_type: ClosedRelationType;
  relation_label: string;
  rationale: string;
  will_reinforce?: boolean;
  current_weight?: number | null;
  current_evidence_count?: number;
}

export const BentoCytoscapeView: React.FC<Props> = ({
  nodes,
  edges,
  showAnaliticaLayer,
  setShowAnaliticaLayer,
  showAnalogicaLayer,
  setShowAnalogicaLayer,
  currentHubId,
  onRefreshGraph,
  onSelectNode,
  onPromoteEntity
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<any>(null);
  const [layoutMode, setLayoutMode] = useState<CyLayoutMode>('cose');

  // Semillas Carril 2 (solo lectura desde R2 vía semillas-bridge)
  const [showSeeds, setShowSeeds] = useState(false);
  const [seedsQuery, setSeedsQuery] = useState('');
  const [seedsList, setSeedsList] = useState<SeedSummary[]>([]);
  const [seedsTotal, setSeedsTotal] = useState(0);
  const [loadingSeeds, setLoadingSeeds] = useState(false);

  // Inspector de Arista Seleccionada (muestra legacy_relation_type + evidence_refs_json + peso sináptico)
  const [selectedEdge, setSelectedEdge] = useState<BentoEdge | null>(null);
  const [promotingEdgeId, setPromotingEdgeId] = useState<string | null>(null);
  const [promoteFeedback, setPromoteFeedback] = useState<string | null>(null);

  // Hover Card flotante tipo Notion al pasar el cursor sobre cualquier retrato circular
  const [hoveredNodeCard, setHoveredNodeCard] = useState<{
    node: BentoNode;
    x: number;
    y: number;
    degree: number;
  } | null>(null);

  // Cajón de Aduana IA
  const [activeSeed, setActiveSeed] = useState<SeedSummary | null>(null);
  const [aduanaLoading, setAduanaLoading] = useState(false);
  const [aduanaError, setAduanaError] = useState<string | null>(null);
  const [aduanaProposal, setAduanaProposal] = useState<{
    model_used: string;
    context_nodes_evaluated: number;
    suggested_node: {
      id: string;
      existing_node_id: string | null;
      label: string;
      type: string;
      epoch: string;
      summary: string;
      topics: string[];
    };
    candidates: AduanaCandidate[];
  } | null>(null);
  const [checkedIdxs, setCheckedIdxs] = useState<Set<number>>(new Set());
  const [isFoundationalOverride, setIsFoundationalOverride] = useState(false);
  const [plantingStatus, setPlantingStatus] = useState<string | null>(null);

  // Cargar puente de solo lectura hacia las 1.216 semillas cuando se enciende el toggle
  useEffect(() => {
    if (!showSeeds) {
      setSeedsList([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingSeeds(true);
      try {
        const params = new URLSearchParams({ limit: '45' });
        if (seedsQuery.trim()) params.set('q', seedsQuery.trim());
        const res = await fetch(`/api/bento-graph/semillas-bridge?${params.toString()}`);
        const data = await res.json();
        if (!cancelled && res.ok && data.ok) {
          setSeedsList(Array.isArray(data.semillas) ? data.semillas : []);
          setSeedsTotal(Number(data.total_universo || 0));
        }
      } catch {
      } finally {
        if (!cancelled) setLoadingSeeds(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showSeeds, seedsQuery]);

  // Ejecutar Aduana IA sobre la semilla seleccionada
  const runAduanaForSeed = async (seed: SeedSummary) => {
    const okConfirm = window.confirm(
      `⚡ AVISO DE CONSUMO IA (Aduana IA · Gemini)\n\n` +
        `Se enviará la semilla "${seed.titulo}" (${seed.folio}) contra tus nodos del grafo para proponer 3–5 puentes.\n` +
        `• No escribe en D1 hasta que vos apruebes manualmente.\n\n` +
        `¿Confirmás consultar a Gemini ahora?`
    );
    if (!okConfirm) return;

    setAduanaLoading(true);
    setAduanaError(null);
    setAduanaProposal(null);
    setPlantingStatus(null);
    setCheckedIdxs(new Set());
    setIsFoundationalOverride(false);
    try {
      const res = await fetch('/api/bento-graph/aduana-ia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folio: seed.folio,
          source: seed.source,
          anio: seed.anio,
          fecha_original: seed.fecha_original,
          titulo: seed.titulo,
          ejes_tgp: seed.ejes_tgp
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Error consultando Aduana IA');
      }
      setAduanaProposal(data);
      // Pre-tildar los primeros 2 candidatos para facilitar cumplir Cero Nodos Huérfanos, siempre editable por el usuario
      const defaults = new Set<number>();
      (data.candidates || []).slice(0, 2).forEach((_: any, i: number) => defaults.add(i));
      setCheckedIdxs(defaults);
    } catch (err: any) {
      setAduanaError(err.message || 'Fallo al cruzar semilla con el grafo');
    } finally {
      setAduanaLoading(false);
    }
  };

  // Aprobar y plantar en D1 solo las casillas tildadas
  const handleApproveAndPlant = async () => {
    if (!activeSeed || !aduanaProposal) return;
    const chosen = aduanaProposal.candidates.filter((_, idx) => checkedIdxs.has(idx));
    if (!isFoundationalOverride && chosen.length < 2) {
      setAduanaError(
        'Regla Cero Nodos Huérfanos: tildá al menos 2 puentes candidatos (o activá la excepción de nodo semilla inicial).'
      );
      return;
    }

    setAduanaLoading(true);
    setAduanaError(null);
    try {
      const res = await fetch('/api/bento-graph/aduana-aprobar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seed: activeSeed,
          hub_id: currentHubId || undefined,
          is_foundational_seed: isFoundationalOverride,
          node: aduanaProposal.suggested_node,
          approved_bridges: chosen
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Error guardando en D1');
      }
      setPlantingStatus(
        `✅ Consolidado (${data.planted_bridges} puente(s) nuevo(s) · ${data.reinforced_bridges} arista(s) engrosada(s) +0.5)`
      );
      onRefreshGraph?.();
    } catch (err: any) {
      setAduanaError(err.message || 'No se pudo consolidar en D1');
    } finally {
      setAduanaLoading(false);
    }
  };

  useEffect(() => {
    let destroyed = false;
    const nodeById = new Map<string, BentoNode>(nodes.map((n) => [n.id, n]));
    const edgeById = new Map<string, BentoEdge>(edges.map((e) => [e.id, e]));
    const seedById = new Map<string, SeedSummary>(seedsList.map((s) => [`seed-${s.folio}`, s]));

    (async () => {
      if (!containerRef.current) return;
      const cytoscapeModule = await import('cytoscape');
      const cytoscape = cytoscapeModule.default || (cytoscapeModule as any);
      if (destroyed || !containerRef.current) return;

      const degreeMap = new Map<string, number>();
      for (const e of edges) {
        degreeMap.set(e.source_id, (degreeMap.get(e.source_id) || 0) + 1);
        degreeMap.set(e.target_id, (degreeMap.get(e.target_id) || 0) + 1);
      }

      const elements: any[] = [];
      const validIds = new Set<string>();

      for (const n of nodes) {
        validIds.add(n.id);
        const hasImg = Boolean(n.primary_image_url && /^https?:\/\//i.test(n.primary_image_url));
        const isSemilla = n.estatuto_grafo === 'semilla_chat';
        const nodeClasses = [hasImg ? 'portrait-node' : 'concept-node', isSemilla ? 'node-semilla' : '']
          .filter(Boolean)
          .join(' ');
        elements.push({
          data: {
            id: n.id,
            label: n.label,
            kind: n.type || 'autor',
            epoch: n.epoch || (n.year_start ? String(n.year_start) : ''),
            img: hasImg ? n.primary_image_url : '',
            degree: degreeMap.get(n.id) || 0,
            isSeed: false,
            estatuto_grafo: n.estatuto_grafo || 'canonico'
          },
          classes: nodeClasses
        });
      }

      for (const e of edges) {
        if (!validIds.has(e.source_id) || !validIds.has(e.target_id)) continue;
        const norm = normalizeConnectorAndCategory(e.relation_type, e.layer || e.category, e.relation_label);
        const connKey = (norm.relationType in CLOSED_CONNECTOR_META
          ? norm.relationType
          : 'DERIVA_DE') as ClosedRelationType;
        const connMeta = CLOSED_CONNECTOR_META[connKey];
        const edgeLayer = e.layer === 'analogica' || connMeta.layer === 'analogica' ? 'analogica' : 'analitica';
        const legacy = extractLegacyRelationType(e);
        const displayLabel = legacy && legacy !== connKey ? `${connKey} (${legacy})` : connKey;
        const isSemillaEdge = e.estatuto_grafo === 'semilla_chat';
        const edgeClasses = [
          edgeLayer === 'analogica' ? 'edge-analogica' : 'edge-analitica',
          isSemillaEdge ? 'edge-semilla' : ''
        ]
          .filter(Boolean)
          .join(' ');

        elements.push({
          data: {
            id: e.id,
            source: e.source_id,
            target: e.target_id,
            label: displayLabel,
            layer: edgeLayer,
            color: connMeta.color,
            strokeWidth: getEdgeStrokeWidth(e.weight),
            estatuto_grafo: e.estatuto_grafo || 'canonico'
          },
          classes: edgeClasses
        });
      }

      // Superponer capa de semillas (Carril 2) sin alterar bento_nodes
      if (showSeeds && seedsList.length > 0) {
        for (const s of seedsList) {
          const sid = `seed-${s.folio}`;
          elements.push({
            data: {
              id: sid,
              label: `${s.source === 'chatgpt' ? 'CGP' : 'GEM'} · ${s.anio} · ${String(s.titulo || '').slice(0, 34)}`,
              degree: 0,
              isSeed: true,
              source: s.source
            },
            classes: s.source === 'chatgpt' ? 'seed-node-cgp' : 'seed-node-gem'
          });
        }
      }

      if (cyRef.current) {
        try {
          cyRef.current.destroy();
        } catch {}
      }

      const cy = cytoscape({
        container: containerRef.current,
        elements,
        wheelSensitivity: 0.25,
        minZoom: 0.18,
        maxZoom: 3,
        style: [
          {
            selector: 'node',
            style: {
              width: 72,
              height: 72,
              'background-color': '#232833',
              'border-width': 2.5,
              'border-color': '#DFBE82',
              label: 'data(label)',
              color: '#F3F5F8',
              'font-family': 'Plus Jakarta Sans, Inter, sans-serif',
              'font-size': 13,
              'font-weight': 600,
              'text-valign': 'bottom',
              'text-halign': 'center',
              'text-margin-y': 8,
              'text-background-color': '#121418',
              'text-background-opacity': 0.9,
              'text-background-padding': '4px',
              'text-background-shape': 'roundrectangle',
              'text-max-width': '168px',
              'text-wrap': 'wrap'
            }
          },
          {
            selector: 'node.portrait-node',
            style: {
              'background-image': 'data(img)',
              'background-fit': 'cover',
              'background-clip': 'node',
              'border-color': '#E5C158',
              'border-width': 3
            }
          },
          {
            selector: 'node.seed-node-gem',
            style: {
              shape: 'diamond',
              width: 48,
              height: 48,
              'background-color': '#2A2214',
              'border-color': '#DFBE82',
              'border-style': 'dashed',
              'font-size': 11,
              color: '#F5DCA8'
            }
          },
          {
            selector: 'node.seed-node-cgp',
            style: {
              shape: 'diamond',
              width: 48,
              height: 48,
              'background-color': '#122620',
              'border-color': '#34D399',
              'border-style': 'dashed',
              'font-size': 11,
              color: '#A7F3D0'
            }
          },
          {
            selector: 'node:selected',
            style: {
              'border-color': '#2DD4BF',
              'border-width': 4,
              'overlay-opacity': 0.14,
              'overlay-color': '#2DD4BF'
            }
          },
          {
            selector: 'edge',
            style: {
              width: 'data(strokeWidth)',
              'line-color': 'data(color)',
              'target-arrow-color': 'data(color)',
              'target-arrow-shape': 'triangle',
              'curve-style': 'bezier',
              opacity: 0.78,
              label: 'data(label)',
              'font-size': 10,
              color: '#C4C7CE',
              'text-rotation': 'autorotate',
              'text-background-color': '#14161A',
              'text-background-opacity': 0.86,
              'text-background-padding': '2.5px'
            }
          },
          {
            selector: 'node.node-semilla',
            style: {
              opacity: 0.58,
              'border-style': 'dashed',
              'border-color': '#38BDF8',
              'border-width': 2.5
            }
          },
          {
            selector: 'edge.edge-analogica',
            style: {
              'line-style': 'dashed',
              'line-dash-pattern': [7, 5],
              opacity: 0.86
            }
          },
          {
            selector: 'edge.edge-semilla',
            style: {
              opacity: 0.58,
              'line-style': 'dashed',
              'line-dash-pattern': [6, 5],
              'line-color': '#38BDF8',
              'target-arrow-color': '#38BDF8'
            }
          },
          {
            selector: 'edge:selected',
            style: {
              'line-color': '#FFFFFF',
              'target-arrow-color': '#FFFFFF',
              opacity: 1
            }
          }
        ],
        layout:
          layoutMode === 'concentric'
            ? {
                name: 'concentric',
                concentric: (node: any) => Number(node.data('degree') || 0),
                levelWidth: () => 2,
                minNodeSpacing: 72,
                animate: true,
                animationDuration: 450
              }
            : layoutMode === 'breadthfirst'
              ? {
                  name: 'breadthfirst',
                  directed: true,
                  spacingFactor: 1.5,
                  animate: true,
                  animationDuration: 450
                }
              : {
                  name: 'cose',
                  idealEdgeLength: 155,
                  nodeRepulsion: 14000,
                  padding: 50,
                  animate: true,
                  animationDuration: 550
                }
      });

      cy.on('mouseover', 'node', (evt: any) => {
        const d = evt.target.data();
        if (d.isSeed) return;
        const found = nodeById.get(d.id);
        if (!found) return;
        const pos = evt.target.renderedPosition();
        setHoveredNodeCard({
          node: found,
          x: Number(pos?.x || 0),
          y: Number(pos?.y || 0),
          degree: Number(d.degree || 0)
        });
      });

      cy.on('mouseout', 'node', () => {
        setHoveredNodeCard(null);
      });

      cy.on('pan zoom', () => {
        setHoveredNodeCard(null);
      });

      cy.on('tap', 'node', (evt: any) => {
        setHoveredNodeCard(null);
        const d = evt.target.data();
        setSelectedEdge(null);
        if (d.isSeed) {
          const seed = seedById.get(d.id);
          if (seed) {
            setActiveSeed(seed);
            setAduanaProposal(null);
            setAduanaError(null);
            setPlantingStatus(null);
          }
          return;
        }
        setActiveSeed(null);
        const found = nodeById.get(d.id);
        if (found) onSelectNode(found);
      });

      cy.on('tap', 'edge', (evt: any) => {
        const d = evt.target.data();
        const foundEdge = edgeById.get(d.id);
        if (foundEdge) {
          setSelectedEdge(foundEdge);
        }
      });

      cy.on('tap', (evt: any) => {
        if (evt.target === cy) {
          setSelectedEdge(null);
        }
      });

      cyRef.current = cy;
    })();

    return () => {
      destroyed = true;
      if (cyRef.current) {
        try {
          cyRef.current.destroy();
        } catch {}
        cyRef.current = null;
      }
    };
  }, [nodes, edges, layoutMode, showSeeds, seedsList]);

  const selectedEdgeLegacy = selectedEdge ? extractLegacyRelationType(selectedEdge) : null;
  const selectedEdgeRefs = selectedEdge ? extractEvidenceRefs(selectedEdge) : [];
  const selectedEdgeSource = selectedEdge ? nodes.find((n) => n.id === selectedEdge.source_id)?.label || selectedEdge.source_id : '';
  const selectedEdgeTarget = selectedEdge ? nodes.find((n) => n.id === selectedEdge.target_id)?.label || selectedEdge.target_id : '';

  return (
    <div className="relative w-full h-full bg-[#15171C]">
      {/* HOVER CARD FLOTANTE TIPO NOTION AL APOYAR EL CURSOR EN UN NODO */}
      {hoveredNodeCard && (
        <div
          className="pointer-events-none absolute z-30 w-72 rounded-xl bg-[#161920]/96 backdrop-blur-xl border border-[#DFBE82]/50 p-3 shadow-2xl transition-opacity duration-150"
          style={{
            left: `${Math.min(Math.max(16, hoveredNodeCard.x + 22), Math.max(16, (containerRef.current?.clientWidth || 900) - 310))}px`,
            top: `${Math.min(Math.max(64, hoveredNodeCard.y - 24), Math.max(64, (containerRef.current?.clientHeight || 600) - 180))}px`
          }}
        >
          <div className="flex items-center gap-2.5">
            {hoveredNodeCard.node.primary_image_url && (
              <img
                src={hoveredNodeCard.node.primary_image_url}
                alt={hoveredNodeCard.node.label}
                className="w-11 h-11 rounded-lg object-cover border border-[#DFBE82]/45 shrink-0 bg-black"
              />
            )}
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {hoveredNodeCard.node.label}
              </div>
              <div className="text-[10px] text-[#DFBE82] truncate">
                {hoveredNodeCard.node.epoch || hoveredNodeCard.node.type} · {hoveredNodeCard.degree} puentes
              </div>
            </div>
          </div>
          {hoveredNodeCard.node.summary && (
            <p className="mt-2 text-[11px] text-[#C4C7CE] leading-snug line-clamp-2">
              {hoveredNodeCard.node.summary}
            </p>
          )}
          <div className="mt-2 pt-1.5 border-t border-white/10 text-[9.5px] font-mono text-[#9AA0A6]">
            Clic para abrir Split-View y Ficha Expandida
          </div>
        </div>
      )}

      {/* INSPECTOR DE ARISTA SINÁPTICA (ARRIBA DERECHA AL TOCAR UNA FLECHA) */}
      {selectedEdge && (
        <div className="absolute top-18 right-4 z-30 w-92 max-w-[92vw] rounded-[12px] bg-[#1A1D24]/96 backdrop-blur-xl border border-white/15 p-4 shadow-2xl text-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase tracking-wider ${
                selectedEdge.layer === 'analogica'
                  ? 'bg-[#2DD4BF]/18 text-[#2DD4BF] border border-[#2DD4BF]/40'
                  : 'bg-[#E5C158]/18 text-[#E5C158] border border-[#E5C158]/40'
              }`}
            >
              {selectedEdge.layer === 'analogica' ? '╌╌ Capa Analógica' : '━━ Capa Analítica'} · {selectedEdge.relation_type}
            </span>
            <button
              type="button"
              onClick={() => setSelectedEdge(null)}
              className="text-zinc-400 hover:text-white cursor-pointer px-1.5"
            >
              ✕
            </button>
          </div>

          <div className="text-sm font-semibold text-white">
            {selectedEdgeSource} <span className="text-[#DFBE82]">➔</span> {selectedEdgeTarget}
          </div>

          {selectedEdgeLegacy && selectedEdgeLegacy !== selectedEdge.relation_type && (
            <div className="px-2.5 py-1 rounded bg-white/5 border border-white/10 text-[11px] text-[#A8C7FA] font-mono">
              Matiz histórico original: «{selectedEdgeLegacy}»
            </div>
          )}

          <div className="flex items-center gap-3 text-[11px] text-zinc-300">
            <span>
              Peso sináptico: <strong className="text-[#E5C158]">{Number(selectedEdge.weight || 1).toFixed(2)}</strong>
            </span>
            <span>·</span>
            <span>
              Evidencias: <strong className="text-emerald-300">×{Math.max(1, Number(selectedEdge.evidence_count || 1))}</strong>
            </span>
          </div>

          {selectedEdgeRefs.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10px] uppercase tracking-wider text-zinc-400">
                Referencias acumuladas (evidence_refs_json)
              </div>
              <ul className="space-y-1 max-h-28 overflow-y-auto">
                {selectedEdgeRefs.map((r, i) => (
                  <li key={i} className="px-2 py-1 rounded bg-black/40 border border-white/8 text-[11px] text-[#E3E5E8]">
                    📖 {r}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {selectedEdge.evidence_note && (
            <p className="text-[11px] text-zinc-300 leading-relaxed border-t border-white/10 pt-2">
              {selectedEdge.evidence_note}
            </p>
          )}

          {selectedEdge.estatuto_grafo === 'semilla_chat' && onPromoteEntity && (
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <button
                type="button"
                disabled={promotingEdgeId === selectedEdge.id}
                onClick={async () => {
                  setPromotingEdgeId(selectedEdge.id);
                  setPromoteFeedback(null);
                  const res = await onPromoteEntity('edge', selectedEdge.id);
                  setPromotingEdgeId(null);
                  if (res.ok) {
                    setSelectedEdge((prev) => (prev ? { ...prev, estatuto_grafo: 'canonico' } : null));
                    setPromoteFeedback('✅ Ascendida a Oficial (con sus nodos extremos).');
                  } else {
                    setPromoteFeedback(`❌ ${res.error || 'No se pudo ascender.'}`);
                  }
                }}
                className="w-full py-2 rounded-lg bg-[#38BDF8]/20 hover:bg-[#38BDF8]/30 border border-[#38BDF8]/50 text-[#7DD3FC] font-semibold text-xs cursor-pointer transition disabled:opacity-50"
              >
                {promotingEdgeId === selectedEdge.id ? 'Ascendiendo...' : '⬆ Ascender a Oficial'}
              </button>
              {promoteFeedback && (
                <div className="text-[11px] text-[#E3E5E8]">{promoteFeedback}</div>
              )}
            </div>
          )}
        </div>
      )}

      {/* CAJÓN DE ADUANA IA (AL SELECCIONAR UNA SEMILLA DE CARRIL 2) */}
      {activeSeed && (
        <div className="absolute top-18 right-4 z-30 w-108 max-w-[94vw] max-h-[78vh] overflow-y-auto rounded-[14px] bg-[#1A1D24]/98 backdrop-blur-xl border border-[#DFBE82]/40 p-4 shadow-2xl text-xs space-y-3">
          <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-2.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded bg-[#DFBE82]/20 text-[#DFBE82] font-mono text-[10px] uppercase">
                  {activeSeed.source.toUpperCase()} · {activeSeed.fecha_original || activeSeed.anio}
                </span>
                <span className="font-mono text-[10px] text-zinc-400">{activeSeed.folio}</span>
              </div>
              <h3 className="text-sm font-semibold text-white mt-1.5 leading-snug">{activeSeed.titulo}</h3>
              {activeSeed.ejes_tgp && (
                <div className="text-[11px] text-zinc-400 mt-0.5">Ejes: {activeSeed.ejes_tgp}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveSeed(null)}
              className="text-zinc-400 hover:text-white cursor-pointer px-1.5 py-0.5"
            >
              ✕
            </button>
          </div>

          {!aduanaProposal && (
            <button
              type="button"
              disabled={aduanaLoading}
              title="⚡ Usa Gemini API (consume tokens · pide confirmación antes de ejecutar)"
              onClick={() => runAduanaForSeed(activeSeed)}
              className="group relative w-full py-2.5 rounded-[10px] bg-[#DFBE82] hover:bg-[#ebd09c] text-[#15171C] font-semibold text-xs tracking-wide cursor-pointer transition disabled:opacity-50"
            >
              {aduanaLoading ? '⚡ Cruzando semilla contra el Grafo (hasta 500 nodos)...' : '⚡ Pasar por Aduana IA (Proponer 3–5 Puentes)'}
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-2 rounded-lg bg-[#14171F] border border-[#DFBE82]/60 text-[#F3E4C3] text-[10.5px] font-normal tracking-normal text-left leading-snug shadow-xl z-50">
                ⚡ Consume tokens de Gemini API para proponer 3–5 puentes. Pide confirmación antes de correr y no escribe en D1 sin tu OK.
              </span>
            </button>
          )}

          {aduanaError && (
            <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-400/40 text-red-200 text-[11px]">
              {aduanaError}
            </div>
          )}

          {aduanaProposal && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
                <span>Modelo: {aduanaProposal.model_used}</span>
                <span>Evaluados: {aduanaProposal.context_nodes_evaluated} nodos</span>
              </div>

              <div className="p-2.5 rounded-lg bg-black/35 border border-white/10 space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-[#DFBE82]">Nodo candidato</div>
                <div className="text-xs font-semibold text-white">{aduanaProposal.suggested_node.label}</div>
                <div className="text-[11px] text-zinc-300 leading-relaxed">{aduanaProposal.suggested_node.summary}</div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-white">
                    Puentes propuestos (aprobación individual)
                  </span>
                  <span className="text-[10px] font-mono text-[#DFBE82]">
                    {checkedIdxs.size} tildado(s) · mín. 2
                  </span>
                </div>

                {aduanaProposal.candidates.map((c, idx) => {
                  const checked = checkedIdxs.has(idx);
                  const isAnalog = c.layer === 'analogica';
                  return (
                    <label
                      key={idx}
                      className={`block p-2.5 rounded-lg border cursor-pointer transition space-y-1 ${
                        checked
                          ? 'bg-white/8 border-[#DFBE82]/60'
                          : 'bg-black/25 border-white/10 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setCheckedIdxs((prev) => {
                                const next = new Set(prev);
                                if (next.has(idx)) next.delete(idx);
                                else next.add(idx);
                                return next;
                              });
                            }}
                            className="accent-[#DFBE82]"
                          />
                          <span
                            className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] uppercase ${
                              isAnalog
                                ? 'bg-[#2DD4BF]/18 text-[#2DD4BF]'
                                : 'bg-[#E5C158]/18 text-[#E5C158]'
                            }`}
                          >
                            {isAnalog ? '╌ Analógica' : '━ Analítica'} · {c.relation_type}
                          </span>
                        </div>
                        {c.will_reinforce && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9.5px] font-mono">
                            ⚡ Engrosa +0.5
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-white pl-5">
                        {c.direction === 'in' ? `⬅ Desde ` : `➔ Hacia `}
                        <strong>{c.target_label}</strong>
                        {c.target_epoch ? <span className="text-zinc-400"> ({c.target_epoch})</span> : null}
                      </div>

                      <p className="text-[11px] text-zinc-300 pl-5 leading-snug">{c.rationale}</p>
                    </label>
                  );
                })}
              </div>

              <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={isFoundationalOverride}
                  onChange={(e) => setIsFoundationalOverride(e.target.checked)}
                  className="accent-[#DFBE82]"
                />
                <span>Excepción explícita: permitir como nodo semilla inicial (&lt; 2 puentes)</span>
              </label>

              {plantingStatus ? (
                <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs font-medium">
                  {plantingStatus}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={aduanaLoading}
                    onClick={handleApproveAndPlant}
                    className="flex-1 py-2.5 rounded-[10px] bg-[#2DD4BF] hover:bg-[#5EEAD4] text-[#08201D] font-semibold text-xs cursor-pointer transition disabled:opacity-50"
                  >
                    {aduanaLoading ? 'Guardando en D1...' : `🌱 Plantar aprobados en D1 (${checkedIdxs.size})`}
                  </button>
                  <button
                    type="button"
                    disabled={aduanaLoading}
                    onClick={() => runAduanaForSeed(activeSeed)}
                    className="px-3 py-2.5 rounded-[10px] bg-white/8 hover:bg-white/15 text-zinc-200 text-xs cursor-pointer"
                    title="Re-ejecutar propuesta"
                  >
                    ↻
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* HUD MONOCROMÁTICO MINIMALISTA 2027: 2 CAPAS + 3 LAYOUTS + SEMILLAS */}
      <div className="absolute bottom-5 left-4 z-20 max-w-[calc(100vw-2rem)]">
        <div className="flex flex-wrap items-center gap-0.5 bg-[#141517]/88 backdrop-blur-md px-2 py-1 rounded-full border border-white/[0.10] shadow-2xl text-xs">
          <button
            type="button"
            onClick={() => setShowAnaliticaLayer((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full cursor-pointer transition ${
              showAnaliticaLayer
                ? 'text-[#E3E3E3] hover:bg-white/[0.06]'
                : 'text-[#747775] hover:text-[#9AA0A6]'
            }`}
            title="Capa Analítica (hechos, cronología y archivo · trazo continuo)"
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 transition ${showAnaliticaLayer ? 'bg-[#E5C158]' : 'bg-white/20'}`} />
            <span>Analítica</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAnalogicaLayer((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full cursor-pointer transition ${
              showAnalogicaLayer
                ? 'text-[#E3E3E3] hover:bg-white/[0.06]'
                : 'text-[#747775] hover:text-[#9AA0A6]'
            }`}
            title="Capa Analógica (resonancias y puentes de sentido TGP · trazo punteado)"
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 transition ${showAnalogicaLayer ? 'bg-[#2DD4BF]' : 'bg-white/20'}`} />
            <span>Analógica</span>
          </button>

          <span className="w-px h-3.5 bg-white/[0.10] mx-1 shrink-0" />

          {([
            { id: 'cose' as const, label: 'Constelación' },
            { id: 'concentric' as const, label: 'Mandala' },
            { id: 'breadthfirst' as const, label: 'Jerárquico' }
          ]).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setLayoutMode(m.id)}
              className={`px-2.5 py-1 rounded-full cursor-pointer transition ${
                layoutMode === m.id
                  ? 'bg-white/[0.12] text-white font-medium'
                  : 'text-[#9AA0A6] hover:bg-white/[0.05] hover:text-[#E3E3E3]'
              }`}
            >
              {m.label}
            </button>
          ))}

          <span className="w-px h-3.5 bg-white/[0.10] mx-1 shrink-0" />

          <button
            type="button"
            onClick={() => setShowSeeds((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full cursor-pointer transition ${
              showSeeds
                ? 'bg-white/[0.08] text-white font-medium'
                : 'text-[#9AA0A6] hover:bg-white/[0.06] hover:text-[#E3E3E3]'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 transition ${showSeeds ? 'bg-[#DFBE82]' : 'bg-white/20'}`} />
            <span>Semillas{showSeeds && seedsTotal ? ` (${seedsList.length}/${seedsTotal})` : ''}</span>
          </button>
          {showSeeds && (
            <input
              type="search"
              value={seedsQuery}
              onChange={(e) => setSeedsQuery(e.target.value)}
              placeholder="Filtrar 1.216 semillas..."
              className="bg-black/40 border border-white/[0.10] rounded-full px-2.5 py-0.5 text-xs text-white outline-none w-36 ml-1"
            />
          )}
          {loadingSeeds && <span className="text-[10px] font-mono text-[#A8C7FA] px-1">↻</span>}
          <button
            type="button"
            onClick={() => cyRef.current?.fit(undefined, 40)}
            className="px-2.5 py-1 rounded-full text-[#9AA0A6] hover:bg-white/[0.06] hover:text-white cursor-pointer transition"
          >
            Centrar
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        className="w-full h-full"
        style={{
          backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 1px)',
          backgroundSize: '24px 24px'
        }}
      />
    </div>
  );
};
