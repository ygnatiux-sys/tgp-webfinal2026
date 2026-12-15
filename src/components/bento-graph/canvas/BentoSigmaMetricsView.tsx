// src/components/bento-graph/canvas/BentoSigmaMetricsView.tsx
// Motor WebGL Sigma.js + Graphology para métricas epistémicas instantáneas:
// 1. Termómetro de Densidad Epistémica (radio por peso de evidencia + conexiones)
// 2. Contador de Puentes y Cuellos de Botella (Centralidad de Intermediación / % de flujo)
// 3. Radar de Fricción y Ruptura (Continuidad vs Ruptura DESMONTA_A / TENSION + filtro 1-clic)
// 4. Mapa de Calor Temporal por Siglos (burbujas estadísticas por siglo con actores + velocidad/década)

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { BentoEdge, BentoHub, BentoNode } from '../../../lib/bentoGraphDb';

interface Props {
  hubs: BentoHub[];
  nodes: BentoNode[];
  edges: BentoEdge[];
  onSelectNodeExternal?: (node: BentoNode) => void;
  externalFocusNodeId?: string | null;
}

function parseCentury(node: BentoNode): { key: string; label: string; order: number } {
  const rawYear =
    typeof node.year_start === 'number'
      ? node.year_start
      : (() => {
          const m = String(node.epoch || '').match(/-?\d{3,4}/);
          return m ? parseInt(m[0], 10) : 1600;
        })();
  if (rawYear < 0) {
    const c = Math.ceil(Math.abs(rawYear) / 100);
    return { key: `bc-${c}`, label: `S. ${c} a. C.`, order: -c };
  }
  const c = Math.max(1, Math.ceil(rawYear / 100));
  const romans: Record<number, string> = {
    12: 'XII',
    13: 'XIII',
    14: 'XIV',
    15: 'XV',
    16: 'XVI',
    17: 'XVII',
    18: 'XVIII',
    19: 'XIX',
    20: 'XX',
    21: 'XXI'
  };
  return { key: `ad-${c}`, label: `Siglo ${romans[c] || c}`, order: c };
}

function isRuptureEdge(e: BentoEdge): boolean {
  const hay = `${e.relation_type || ''} ${e.category || ''} ${e.relation_label || ''}`.toUpperCase();
  return /DESMONTA|TENSION|REFUTA|RUPTURA|CONTRA|CRITICA/.test(hay);
}

// Algoritmo exacto de Centralidad de Intermediación (Brandes no ponderado)
function computeBetweenness(nodeIds: string[], edgeList: Array<{ s: string; t: string }>): Map<string, number> {
  const adj = new Map<string, string[]>();
  nodeIds.forEach((id) => adj.set(id, []));
  for (const { s, t } of edgeList) {
    if (s === t) continue;
    adj.get(s)?.push(t);
    adj.get(t)?.push(s);
  }

  const cb = new Map<string, number>();
  nodeIds.forEach((id) => cb.set(id, 0));

  for (const s of nodeIds) {
    const stack: string[] = [];
    const pred = new Map<string, string[]>();
    const sigma = new Map<string, number>();
    const dist = new Map<string, number>();

    nodeIds.forEach((v) => {
      pred.set(v, []);
      sigma.set(v, 0);
      dist.set(v, -1);
    });
    sigma.set(s, 1);
    dist.set(s, 0);

    const queue: string[] = [s];
    while (queue.length > 0) {
      const v = queue.shift()!;
      stack.push(v);
      const dv = dist.get(v)!;
      for (const w of adj.get(v) || []) {
        if (dist.get(w)! < 0) {
          queue.push(w);
          dist.set(w, dv + 1);
        }
        if (dist.get(w)! === dv + 1) {
          sigma.set(w, sigma.get(w)! + sigma.get(v)!);
          pred.get(w)!.push(v);
        }
      }
    }

    const delta = new Map<string, number>();
    nodeIds.forEach((v) => delta.set(v, 0));
    while (stack.length > 0) {
      const w = stack.pop()!;
      for (const v of pred.get(w) || []) {
        const contrib = (sigma.get(v)! / Math.max(1, sigma.get(w)!)) * (1 + delta.get(w)!);
        delta.set(v, delta.get(v)! + contrib);
      }
      if (w !== s) {
        cb.set(w, cb.get(w)! + delta.get(w)!);
      }
    }
  }

  // Normalizar a porcentaje (0–100 % respecto al máximo flujo)
  let maxVal = 0;
  cb.forEach((v) => {
    if (v > maxVal) maxVal = v;
  });
  const pct = new Map<string, number>();
  cb.forEach((v, k) => pct.set(k, maxVal > 0 ? Math.round((v / maxVal) * 100) : 0));
  return pct;
}

export const BentoSigmaMetricsView: React.FC<Props> = ({
  nodes,
  edges,
  onSelectNodeExternal,
  externalFocusNodeId
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sigmaRef = useRef<any>(null);

  const [onlyRuptures, setOnlyRuptures] = useState(false);
  const [centuryMode, setCenturyMode] = useState(false);
  const [activeCenturyKey, setActiveCenturyKey] = useState<string | null>(null);
  const [selectedMetricNode, setSelectedMetricNode] = useState<{
    node: BentoNode;
    flowPct: number;
    evidenceWeight: number;
    continuities: number;
    ruptures: number;
  } | null>(null);

  const metrics = useMemo(() => {
    const validIds = new Set(nodes.map((n) => n.id));
    const validEdges = edges.filter((e) => validIds.has(e.source_id) && validIds.has(e.target_id));
    const rupturesCount = validEdges.filter(isRuptureEdge).length;
    const continuitiesCount = validEdges.length - rupturesCount;

    const flowPctMap = computeBetweenness(
      nodes.map((n) => n.id),
      validEdges.map((e) => ({ s: e.source_id, t: e.target_id }))
    );

    const evidenceMap = new Map<string, number>();
    const nodeContinuities = new Map<string, number>();
    const nodeRuptures = new Map<string, number>();

    nodes.forEach((n) => {
      evidenceMap.set(n.id, 1);
      nodeContinuities.set(n.id, 0);
      nodeRuptures.set(n.id, 0);
    });

    for (const e of validEdges) {
      const w = Math.max(1, Number(e.weight || 4)) + Math.max(0, Number(e.evidence_count || 1));
      evidenceMap.set(e.source_id, (evidenceMap.get(e.source_id) || 1) + w);
      evidenceMap.set(e.target_id, (evidenceMap.get(e.target_id) || 1) + w);
      if (isRuptureEdge(e)) {
        nodeRuptures.set(e.source_id, (nodeRuptures.get(e.source_id) || 0) + 1);
        nodeRuptures.set(e.target_id, (nodeRuptures.get(e.target_id) || 0) + 1);
      } else {
        nodeContinuities.set(e.source_id, (nodeContinuities.get(e.source_id) || 0) + 1);
        nodeContinuities.set(e.target_id, (nodeContinuities.get(e.target_id) || 0) + 1);
      }
    }

    const topBridges = [...nodes]
      .map((n) => ({ node: n, flowPct: flowPctMap.get(n.id) || 0 }))
      .sort((a, b) => b.flowPct - a.flowPct)
      .slice(0, 4);

    // Agrupación por Siglos (Mapa de Calor Temporal)
    const centuryBuckets = new Map<
      string,
      { key: string; label: string; order: number; nodes: BentoNode[]; edgeCount: number }
    >();
    for (const n of nodes) {
      const c = parseCentury(n);
      if (!centuryBuckets.has(c.key)) {
        centuryBuckets.set(c.key, { ...c, nodes: [], edgeCount: 0 });
      }
      centuryBuckets.get(c.key)!.nodes.push(n);
    }
    const nodeCenturyKey = new Map<string, string>();
    nodes.forEach((n) => nodeCenturyKey.set(n.id, parseCentury(n).key));
    for (const e of validEdges) {
      const ck = nodeCenturyKey.get(e.source_id);
      if (ck && centuryBuckets.has(ck)) centuryBuckets.get(ck)!.edgeCount++;
    }

    const centuries = Array.from(centuryBuckets.values())
      .sort((a, b) => a.order - b.order)
      .map((b) => ({
        ...b,
        velocityPerDecade: Number((b.edgeCount / 10).toFixed(1))
      }));

    return {
      validEdges,
      rupturesCount,
      continuitiesCount,
      flowPctMap,
      evidenceMap,
      nodeContinuities,
      nodeRuptures,
      topBridges,
      centuries
    };
  }, [nodes, edges]);

  useEffect(() => {
    let mounted = true;
    let renderer: any = null;

    async function mountSigma() {
      if (!containerRef.current) return;
      const [{ default: Sigma }, { default: Graph }] = await Promise.all([
        import('sigma'),
        import('graphology')
      ]);
      if (!mounted || !containerRef.current) return;

      const graph = new Graph({ multi: false, allowSelfLoops: false });

      if (centuryMode && !activeCenturyKey) {
        // MODO 4: BURBUJAS ESTADÍSTICAS POR SIGLO
        const count = Math.max(1, metrics.centuries.length);
        metrics.centuries.forEach((c, idx) => {
          const x = (idx - (count - 1) / 2) * 2.2;
          const y = Math.sin(idx * 1.1) * 0.6;
          const size = Math.min(44, Math.max(16, 12 + c.nodes.length * 2.2));
          const heatColor =
            c.velocityPerDecade >= 1.5 ? '#E5C158' : c.velocityPerDecade >= 0.7 ? '#2DD4BF' : '#A8C7FA';
          graph.addNode(c.key, {
            x,
            y,
            size,
            color: heatColor,
            label: `${c.label} · ${c.nodes.length} actores · ${c.velocityPerDecade}/década`,
            isCentury: true
          });
          if (idx > 0) {
            const prev = metrics.centuries[idx - 1];
            graph.addEdge(prev.key, c.key, {
              size: 1.5,
              color: 'rgba(168,199,250,0.28)'
            });
          }
        });
      } else {
        // MODO HILOS CON MÉTRICAS EPISTÉMICAS
        const scopedNodes = activeCenturyKey
          ? nodes.filter((n) => parseCentury(n).key === activeCenturyKey)
          : nodes;
        const scopedSet = new Set(scopedNodes.map((n) => n.id));
        const scopedEdges = metrics.validEdges.filter((e) => {
          if (!scopedSet.has(e.source_id) || !scopedSet.has(e.target_id)) return false;
          if (onlyRuptures && !isRuptureEdge(e)) return false;
          return true;
        });

        // Posicionamiento determinista en espiral agrupado por época/siglo
        const sorted = [...scopedNodes].sort((a, b) => parseCentury(a).order - parseCentury(b).order);
        const maxEv = Math.max(1, ...sorted.map((n) => metrics.evidenceMap.get(n.id) || 1));

        sorted.forEach((n, i) => {
          const angle = i * 0.72;
          const radius = 1.2 + Math.sqrt(i + 1) * 1.15;
          const ev = metrics.evidenceMap.get(n.id) || 1;
          const flow = metrics.flowPctMap.get(n.id) || 0;
          const size = 6 + (ev / maxEv) * 18;
          const isHighBridge = flow >= 50;
          graph.addNode(n.id, {
            x: Math.cos(angle) * radius,
            y: Math.sin(angle) * radius,
            size,
            color: isHighBridge ? '#E5C158' : '#A8C7FA',
            label: isHighBridge ? `${n.label} (${flow}% flujo)` : n.label
          });
        });

        for (const e of scopedEdges) {
          if (!graph.hasEdge(e.source_id, e.target_id)) {
            const rup = isRuptureEdge(e);
            graph.addEdge(e.source_id, e.target_id, {
              size: Math.min(4.5, Math.max(1, Number(e.weight || 4) * 0.35)),
              color: rup ? '#F87171' : 'rgba(168,199,250,0.38)'
            });
          }
        }
      }

      containerRef.current.innerHTML = '';
      renderer = new Sigma(graph, containerRef.current, {
        renderEdgeLabels: false,
        labelColor: { color: '#E8EAED' },
        labelSize: 12,
        labelFont: 'Inter, system-ui, sans-serif',
        defaultEdgeColor: 'rgba(168,199,250,0.32)',
        zIndex: true
      });

      renderer.on('clickNode', ({ node }: { node: string }) => {
        if (centuryMode && !activeCenturyKey) {
          setActiveCenturyKey(node);
          return;
        }
        const raw = nodes.find((n) => n.id === node);
        if (raw) {
          setSelectedMetricNode({
            node: raw,
            flowPct: metrics.flowPctMap.get(raw.id) || 0,
            evidenceWeight: metrics.evidenceMap.get(raw.id) || 1,
            continuities: metrics.nodeContinuities.get(raw.id) || 0,
            ruptures: metrics.nodeRuptures.get(raw.id) || 0
          });
          onSelectNodeExternal?.(raw);
        }
      });

      renderer.on('clickStage', () => setSelectedMetricNode(null));
      sigmaRef.current = renderer;
    }

    mountSigma();

    return () => {
      mounted = false;
      try {
        renderer?.kill?.();
      } catch {}
      sigmaRef.current = null;
    };
  }, [nodes, metrics, onlyRuptures, centuryMode, activeCenturyKey]);

  // Vuelo suave de cámara nativa cuando el Modo Presentación cambia de diapositiva
  useEffect(() => {
    if (!externalFocusNodeId || !sigmaRef.current) return;
    try {
      const renderer = sigmaRef.current;
      const graph = renderer.getGraph?.();
      if (graph?.hasNode?.(externalFocusNodeId)) {
        const attrs = renderer.getNodeDisplayData?.(externalFocusNodeId);
        if (attrs && typeof attrs.x === 'number' && typeof attrs.y === 'number') {
          renderer.getCamera().animate({ x: attrs.x, y: attrs.y, ratio: 0.36 }, { duration: 650 });
        }
      }
    } catch {}
  }, [externalFocusNodeId]);

  return (
    <div className="relative w-full h-full bg-[#0E0F11] overflow-hidden select-none">
      <div ref={containerRef} className="w-full h-full" />

      {/* CONTADOR RADAR DE FRICCIÓN Y RUPTURA (ARRIBA IZQUIERDA) */}
      <div className="absolute top-4 left-4 z-20 flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-full bg-[#141517]/90 backdrop-blur-md border border-white/[0.10] text-xs text-[#E3E3E3] shadow-2xl">
        <span className="font-mono text-[11px] text-[#9AA0A6]">
          <strong className="text-white">{nodes.length}</strong> nodos
        </span>
        <span className="text-white/20">·</span>
        <span className="inline-flex items-center gap-1.5 text-[11px]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#A8C7FA]" />
          <strong>{metrics.continuitiesCount}</strong> continuaciones
        </span>
        <span className="text-white/20">·</span>
        <span className="inline-flex items-center gap-1.5 text-[11px]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#F87171]" />
          <strong>{metrics.rupturesCount}</strong> rupturas
        </span>
      </div>

      {/* PANEL COMPACTO DE PUENTES DE FLUJO (ARRIBA DERECHA) */}
      <div className="hidden md:block absolute top-4 right-4 z-20 w-64 rounded-2xl bg-[#141517]/90 backdrop-blur-md border border-white/[0.10] p-3.5 shadow-2xl space-y-2">
        <div className="text-[10px] font-mono uppercase tracking-wider text-[#8E918F]">
          Puentes de Intermediación (% flujo)
        </div>
        <div className="space-y-1.5">
          {metrics.topBridges.map(({ node, flowPct }) => (
            <button
              key={node.id}
              type="button"
              onClick={() => {
                setCenturyMode(false);
                setActiveCenturyKey(null);
                setSelectedMetricNode({
                  node,
                  flowPct,
                  evidenceWeight: metrics.evidenceMap.get(node.id) || 1,
                  continuities: metrics.nodeContinuities.get(node.id) || 0,
                  ruptures: metrics.nodeRuptures.get(node.id) || 0
                });
                onSelectNodeExternal?.(node);
              }}
              className="w-full flex items-center justify-between gap-2 text-left text-xs px-2 py-1 rounded-lg hover:bg-white/[0.06] cursor-pointer transition"
            >
              <span className="text-[#E3E3E3] truncate">{node.label}</span>
              <span className="font-mono text-[11px] text-[#E5C158] shrink-0">{flowPct}%</span>
            </button>
          ))}
        </div>
      </div>

      {/* FICHA MÉTRICA DEL NODO SELECCIONADO */}
      {selectedMetricNode && (
        <div className="absolute bottom-20 left-4 z-30 w-80 rounded-2xl bg-[#141517]/95 backdrop-blur-xl border border-white/[0.12] p-4 shadow-2xl space-y-2.5 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-sm font-medium text-white">{selectedMetricNode.node.label}</div>
              <div className="text-[10px] font-mono text-[#9AA0A6]">{selectedMetricNode.node.epoch}</div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedMetricNode(null)}
              className="text-[#8E918F] hover:text-white cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1 text-center font-mono">
            <div className="rounded-lg bg-white/[0.04] p-2">
              <div className="text-sm text-[#E5C158] font-semibold">{selectedMetricNode.flowPct}%</div>
              <div className="text-[9px] text-[#8E918F]">FLUJO</div>
            </div>
            <div className="rounded-lg bg-white/[0.04] p-2">
              <div className="text-sm text-[#A8C7FA] font-semibold">{selectedMetricNode.continuities}</div>
              <div className="text-[9px] text-[#8E918F]">CONTINUIDAD</div>
            </div>
            <div className="rounded-lg bg-white/[0.04] p-2">
              <div className="text-sm text-[#F87171] font-semibold">{selectedMetricNode.ruptures}</div>
              <div className="text-[9px] text-[#8E918F]">RUPTURAS</div>
            </div>
          </div>
        </div>
      )}

      {/* HUD INFERIOR MONOCROMÁTICO 2027 */}
      <div className="absolute bottom-5 left-4 z-20 flex flex-wrap items-center gap-1 px-2 py-1 rounded-full bg-[#141517]/90 backdrop-blur-md border border-white/[0.10] text-xs shadow-2xl">
        <button
          type="button"
          onClick={() => {
            setCenturyMode(false);
            setActiveCenturyKey(null);
            setOnlyRuptures((v) => !v);
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full cursor-pointer transition ${
            onlyRuptures ? 'bg-white/[0.12] text-white font-medium' : 'text-[#C4C7C5] hover:bg-white/[0.06]'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${onlyRuptures ? 'bg-[#F87171]' : 'bg-white/25'}`} />
          <span>Solo Rupturas</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveCenturyKey(null);
            setCenturyMode((v) => !v);
          }}
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full cursor-pointer transition ${
            centuryMode ? 'bg-white/[0.12] text-white font-medium' : 'text-[#C4C7C5] hover:bg-white/[0.06]'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${centuryMode ? 'bg-[#2DD4BF]' : 'bg-white/25'}`} />
          <span>Burbujas por Siglo</span>
        </button>

        {activeCenturyKey && (
          <button
            type="button"
            onClick={() => setActiveCenturyKey(null)}
            className="px-2.5 py-1 rounded-full bg-[#A8C7FA]/15 text-[#A8C7FA] cursor-pointer"
          >
            ← Volver a Siglos
          </button>
        )}

        <span className="w-px h-3.5 bg-white/[0.10] mx-1" />

        <button
          type="button"
          onClick={() => sigmaRef.current?.getCamera?.().animatedReset?.({ duration: 400 })}
          className="px-2.5 py-1 rounded-full text-[#9AA0A6] hover:text-white hover:bg-white/[0.06] cursor-pointer transition"
        >
          ⊙ Centrar
        </button>
      </div>
    </div>
  );
};
