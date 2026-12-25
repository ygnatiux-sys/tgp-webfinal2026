// src/components/bento-graph/canvas/BentoOrbital3DView.tsx
// Red Orbital 3D Interactiva (3d-force-graph + Three.js + CSS2DRenderer)
// - Importación dinámica: 0 KB en páginas públicas.
// - Física de Galaxias por cúmulo/época (atracción intra-cúmulo + repulsión inter-cúmulo).
// - Hack 2D de legibilidad (LOD por distancia de cámara: lejos = títulos de cúmulo; cerca = nombres 2D nítidos).
// - Vuelo de cámara (800ms) + panel lateral 2D clicable + tecla F (zoomToFit) + Escape + dispose WebGL estricto.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { BentoEdge, BentoHub, BentoNode } from '../../../lib/bentoGraphDb';

interface Props {
  hubs: BentoHub[];
  nodes: BentoNode[];
  edges: BentoEdge[];
  onSelectNodeExternal?: (node: BentoNode) => void;
  externalFocusNodeId?: string | null;
  grafoTheme?: 'dark' | 'cielo' | 'pizarra' | 'cozy';
}

const GALAXY_COLORS = [
  '#A8C7FA',
  '#E5C158',
  '#2DD4BF',
  '#C084FC',
  '#F472B6',
  '#FB923C',
  '#60A5FA',
  '#34D399'
];

export const BentoOrbital3DView: React.FC<Props> = ({
  hubs,
  nodes,
  edges,
  onSelectNodeExternal,
  externalFocusNodeId,
  grafoTheme = 'dark'
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const graphRef = useRef<any>(null);
  const selectedIdRef = useRef<string | null>(null);

  const [selectedNode, setSelectedNode] = useState<BentoNode | null>(null);
  const [loading3D, setLoading3D] = useState(true);
  const [error3D, setError3D] = useState<string | null>(null);

  const nodeMap = useMemo(() => {
    const m = new Map<string, BentoNode>();
    nodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [nodes]);

  const hubMap = useMemo(() => {
    const m = new Map<string, BentoHub>();
    hubs.forEach((h) => m.set(h.id, h));
    return m;
  }, [hubs]);

  // Vecinos directos del nodo seleccionado
  const selectedConnections = useMemo(() => {
    if (!selectedNode) return [];
    const list: Array<{ neighbor: BentoNode; label: string; edgeId: string }> = [];
    for (const e of edges) {
      if (e.source_id === selectedNode.id && nodeMap.has(e.target_id)) {
        list.push({ neighbor: nodeMap.get(e.target_id)!, label: e.relation_label, edgeId: e.id });
      } else if (e.target_id === selectedNode.id && nodeMap.has(e.source_id)) {
        list.push({ neighbor: nodeMap.get(e.source_id)!, label: e.relation_label, edgeId: e.id });
      }
    }
    return list;
  }, [selectedNode, edges, nodeMap]);

  const highlightSet = useMemo(() => {
    const s = new Set<string>();
    if (!selectedNode) return s;
    s.add(selectedNode.id);
    selectedConnections.forEach((c) => s.add(c.neighbor.id));
    return s;
  }, [selectedNode, selectedConnections]);

  const flyToNodeId = (nodeId: string, silent = false) => {
    const fg = graphRef.current;
    const raw = nodeMap.get(nodeId);
    if (!raw) return;
    selectedIdRef.current = nodeId;
    setSelectedNode(raw);
    if (!silent) onSelectNodeExternal?.(raw);

    if (fg) {
      const gNodes = fg.graphData().nodes || [];
      const target = gNodes.find((n: any) => n.id === nodeId);
      if (target && typeof target.x === 'number') {
        const dist = 125;
        const distRatio = 1 + dist / Math.hypot(target.x || 1, target.y || 1, target.z || 1);
        fg.cameraPosition(
          {
            x: target.x * distRatio,
            y: target.y * distRatio + 20,
            z: target.z * distRatio
          },
          { x: target.x, y: target.y, z: target.z },
          800
        );
      }
      fg.nodeColor(fg.nodeColor());
      fg.linkColor(fg.linkColor());
      fg.linkDirectionalParticles(fg.linkDirectionalParticles());
    }
  };

  useEffect(() => {
    const fg = graphRef.current;
    if (!fg) return;
    const isLight = grafoTheme === 'cielo' || grafoTheme === 'pizarra' || grafoTheme === 'cozy';
    fg.backgroundColor(grafoTheme === 'cozy' ? '#F8F5F0' : isLight ? '#EEF4FB' : '#0D0E11');
  }, [grafoTheme]);

  const clearSelection = () => {
    selectedIdRef.current = null;
    setSelectedNode(null);
    const fg = graphRef.current;
    if (fg) {
      fg.nodeColor(fg.nodeColor());
      fg.linkColor(fg.linkColor());
      fg.linkDirectionalParticles(fg.linkDirectionalParticles());
    }
  };

  const zoomToFitAll = () => {
    graphRef.current?.zoomToFit?.(600, 50);
  };

  // Vuelo suave de cámara 3D cuando el Modo Presentación cambia de diapositiva
  useEffect(() => {
    if (!externalFocusNodeId) return;
    flyToNodeId(externalFocusNodeId, true);
  }, [externalFocusNodeId]);

  // Atajos de teclado: Escape (cerrar/restaurar) y F (zoomToFit)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        clearSelection();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        zoomToFitAll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let mounted = true;
    let fgInstance: any = null;
    let rafLodId: number | null = null;
    let resizeObs: ResizeObserver | null = null;
    const clusterLabelObjects: any[] = [];
    const nodeLabelElements = new Map<string, HTMLElement>();

    async function init3D() {
      if (!containerRef.current) return;
      setLoading3D(true);
      setError3D(null);
      try {
        const [fgMod, THREE, css2dMod] = await Promise.all([
          import('3d-force-graph'),
          import('three'),
          import('three/examples/jsm/renderers/CSS2DRenderer.js')
        ]);
        if (!mounted || !containerRef.current) return;

        const ForceGraph3D = fgMod.default;
        const { CSS2DRenderer, CSS2DObject } = css2dMod;

        // Centros de masa 3D por cúmulo/hub
        const hubIds = Array.from(new Set(nodes.map((n) => n.hub_id || 'global')));
        const clusterCenters = new Map<string, { x: number; y: number; z: number; color: string; title: string }>();
        const R = 175;
        hubIds.forEach((hid, i) => {
          const phi = Math.acos(-1 + (2 * (i + 0.5)) / Math.max(1, hubIds.length));
          const theta = Math.sqrt(hubIds.length * Math.PI) * phi;
          const hubObj = hubMap.get(hid);
          clusterCenters.set(hid, {
            x: R * Math.cos(theta) * Math.sin(phi),
            y: R * Math.sin(theta) * Math.sin(phi) * 0.75,
            z: R * Math.cos(phi),
            color: GALAXY_COLORS[i % GALAXY_COLORS.length],
            title: hubObj?.title || 'Constelación TGP'
          });
        });

        const validIds = new Set(nodes.map((n) => n.id));
        const gData = {
          nodes: nodes.map((n) => {
            const c = clusterCenters.get(n.hub_id || 'global') || { x: 0, y: 0, z: 0, color: '#A8C7FA', title: 'TGP' };
            return {
              id: n.id,
              label: n.label,
              epoch: n.epoch || '',
              hubId: n.hub_id || 'global',
              color: c.color,
              x: c.x + (Math.random() - 0.5) * 45,
              y: c.y + (Math.random() - 0.5) * 45,
              z: c.z + (Math.random() - 0.5) * 45,
              raw: n
            };
          }),
          links: edges
            .filter((e) => validIds.has(e.source_id) && validIds.has(e.target_id))
            .map((e) => ({
              id: e.id,
              source: e.source_id,
              target: e.target_id,
              label: e.relation_label,
              weight: e.weight || 4
            }))
        };

        const css2dRenderer = new CSS2DRenderer();
        const rect = containerRef.current.getBoundingClientRect();

        const isLightTheme = grafoTheme === 'cielo' || grafoTheme === 'pizarra' || grafoTheme === 'cozy';
        const orbitalBg = grafoTheme === 'cozy' ? '#F8F5F0' : isLightTheme ? '#EEF4FB' : '#0D0E11';

        fgInstance = (ForceGraph3D as any)({
          extraRenderers: [css2dRenderer]
        })(containerRef.current)
          .width(Math.max(320, rect.width))
          .height(Math.max(320, rect.height))
          .backgroundColor(orbitalBg)
          .graphData(gData)
          .nodeRelSize(5.5)
          .nodeThreeObjectExtend(true)
          .nodeThreeObject((node: any) => {
            const el = document.createElement('div');
            el.textContent = node.label;
            el.style.cssText = isLightTheme
              ? 'font-family:Inter,system-ui,sans-serif;font-size:11.5px;font-weight:600;color:#111827;background:rgba(255,255,255,0.92);padding:2px 8px;border-radius:999px;border:1px solid rgba(15,23,42,0.18);pointer-events:none;white-space:nowrap;transition:opacity 220ms ease;opacity:0;'
              : 'font-family:Inter,system-ui,sans-serif;font-size:11px;color:#E8EAED;background:rgba(14,15,18,0.78);padding:2px 7px;border-radius:999px;border:1px solid rgba(255,255,255,0.12);pointer-events:none;white-space:nowrap;transition:opacity 220ms ease;opacity:0;';
            nodeLabelElements.set(node.id, el);
            const obj = new CSS2DObject(el);
            obj.position.set(0, 10, 0);
            return obj;
          })
          .nodeColor((node: any) => {
            const sel = selectedIdRef.current;
            if (!sel) return node.color;
            if (node.id === sel) return '#FFFFFF';
            const connected = gData.links.some(
              (l: any) =>
                (l.source?.id === sel && l.target?.id === node.id) ||
                (l.target?.id === sel && l.source?.id === node.id) ||
                (l.source === sel && l.target === node.id) ||
                (l.target === sel && l.source === node.id)
            );
            return connected ? node.color : 'rgba(120,125,135,0.22)';
          })
          .linkCurvature(0.22)
          .linkWidth((l: any) => {
            const sel = selectedIdRef.current;
            if (!sel) return 0.7;
            const isRel = l.source?.id === sel || l.target?.id === sel || l.source === sel || l.target === sel;
            return isRel ? 1.8 : 0.35;
          })
          .linkColor((l: any) => {
            const sel = selectedIdRef.current;
            if (!sel) return 'rgba(168,199,250,0.22)';
            const isRel = l.source?.id === sel || l.target?.id === sel || l.source === sel || l.target === sel;
            return isRel ? '#E5C158' : 'rgba(120,125,135,0.06)';
          })
          .linkDirectionalParticles((l: any) => {
            const sel = selectedIdRef.current;
            if (!sel) return 0;
            return l.source?.id === sel || l.target?.id === sel || l.source === sel || l.target === sel ? 3 : 0;
          })
          .linkDirectionalParticleSpeed(0.006)
          .linkDirectionalParticleWidth(2.2)
          .onNodeClick((node: any) => {
            if (node?.id) flyToNodeId(node.id);
          })
          .onBackgroundClick(() => clearSelection());

        // Fuerza custom de galaxias: atracción intra-cúmulo hacia el centro de masa 3D del eje
        fgInstance.d3Force('charge')?.strength(-95);
        fgInstance.d3Force('clusterGalaxy', () => {
          const strength = 0.085;
          for (const n of gData.nodes as any[]) {
            const c = clusterCenters.get(n.hubId);
            if (!c) continue;
            n.vx = (n.vx || 0) + (c.x - (n.x || 0)) * strength;
            n.vy = (n.vy || 0) + (c.y - (n.y || 0)) * strength;
            n.vz = (n.vz || 0) + (c.z - (n.z || 0)) * strength;
          }
        });

        // Etiquetas 2D grandes en el centro de masa de cada cúmulo (Vista lejana Galaxia)
        const scene = fgInstance.scene();
        clusterCenters.forEach((c, hid) => {
          const el = document.createElement('div');
          el.textContent = c.title;
          el.style.cssText = `font-family:Inter,system-ui,sans-serif;font-size:12px;font-weight:500;letter-spacing:0.06em;text-transform:uppercase;color:${c.color};background:rgba(13,14,17,0.72);padding:4px 10px;border-radius:999px;border:1px solid ${c.color}55;pointer-events:none;white-space:nowrap;transition:opacity 260ms ease;opacity:0.9;`;
          const labelObj = new CSS2DObject(el);
          labelObj.position.set(c.x, c.y + 22, c.z);
          scene.add(labelObj);
          clusterLabelObjects.push({ hid, obj: labelObj, el, center: c });
        });

        // Hack 2D LOD por distancia de cámara
        const updateLOD = () => {
          if (!mounted || !fgInstance) return;
          const cam = fgInstance.camera();
          if (cam) {
            const camPos = cam.position;
            for (const cl of clusterLabelObjects) {
              const d = camPos.distanceTo(cl.obj.position);
              cl.el.style.opacity = d > 290 ? '0.92' : '0.10';
            }
            const sel = selectedIdRef.current;
            for (const n of gData.nodes as any[]) {
              const el = nodeLabelElements.get(n.id);
              if (!el || typeof n.x !== 'number') continue;
              const d = Math.hypot(camPos.x - n.x, camPos.y - n.y, camPos.z - n.z);
              const isFocused = sel && n.id === sel;
              el.style.opacity = isFocused || d < 280 ? '1' : '0';
            }
          }
          rafLodId = requestAnimationFrame(updateLOD);
        };
        rafLodId = requestAnimationFrame(updateLOD);

        graphRef.current = fgInstance;
        setTimeout(() => fgInstance?.zoomToFit?.(600, 50), 750);

        resizeObs = new ResizeObserver((entries) => {
          const box = entries[0]?.contentRect;
          if (box && fgInstance) {
            fgInstance.width(Math.max(320, box.width)).height(Math.max(320, box.height));
          }
        });
        resizeObs.observe(containerRef.current);

        setLoading3D(false);
      } catch (err: any) {
        if (mounted) {
          setError3D(err?.message || 'Error iniciando motor WebGL 3D');
          setLoading3D(false);
        }
      }
    }

    init3D();

    return () => {
      mounted = false;
      if (rafLodId) cancelAnimationFrame(rafLodId);
      resizeObs?.disconnect();
      if (fgInstance) {
        try {
          const scene = fgInstance.scene?.();
          clusterLabelObjects.forEach((c) => scene?.remove(c.obj));
          const renderer = fgInstance.renderer?.();
          renderer?.dispose?.();
          fgInstance._destructor?.();
        } catch {}
      }
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
      graphRef.current = null;
    };
  }, [nodes, edges, hubs]);

  return (
    <div className="relative w-full h-full bg-[#0D0E11] overflow-hidden select-none">
      <div ref={containerRef} className="w-full h-full" />

      {loading3D && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0D0E11]/85 text-xs font-mono text-[#9AA0A6] z-20">
          Inicializando constelación 3D ({nodes.length} nodos)...
        </div>
      )}

      {error3D && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0D0E11] text-xs text-red-300 z-20 p-6">
          ⚠️ {error3D}
        </div>
      )}

      {/* HUD minimalista 2027 abajo-izquierda */}
      <div className="absolute bottom-5 left-4 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#141517]/88 backdrop-blur-md border border-white/[0.10] text-[11px] text-[#C4C7C5] shadow-2xl">
        <span className="w-1.5 h-1.5 rounded-full bg-[#A8C7FA]" />
        <span>Red Orbital 3D · {nodes.length} nodos</span>
        <span className="w-px h-3 bg-white/[0.12] mx-1" />
        <button
          type="button"
          onClick={zoomToFitAll}
          title="Centrar toda la galaxia (Tecla F)"
          className="px-2 py-0.5 rounded-full hover:bg-white/[0.08] text-[#E3E3E3] cursor-pointer transition"
        >
          ⊙ Centrar (F)
        </button>
      </div>

      {/* PANEL LATERAL 2D DESLIZABLE (Lectura sin esfuerzo + vuelo a vecinos) */}
      {selectedNode && (
        <aside className="absolute top-4 right-4 bottom-4 w-80 max-w-[calc(100vw-2rem)] z-30 rounded-2xl bg-[#141517]/95 backdrop-blur-xl border border-white/[0.12] shadow-2xl flex flex-col overflow-hidden">
          <div className="p-4 border-b border-white/[0.08] flex items-start justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              {selectedNode.primary_image_url && (
                <img
                  src={selectedNode.primary_image_url}
                  alt={selectedNode.label}
                  className="w-12 h-12 rounded-xl object-cover border border-white/[0.12] shrink-0"
                />
              )}
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-white truncate">{selectedNode.label}</h3>
                <p className="text-[11px] font-mono text-[#9AA0A6] truncate">
                  {selectedNode.epoch || selectedNode.type}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={clearSelection}
              title="Cerrar (Escape)"
              className="text-xs text-[#8E918F] hover:text-white px-1.5 py-0.5 cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
            {selectedNode.summary && (
              <p className="text-[#D4D6D8] leading-relaxed font-light">{selectedNode.summary}</p>
            )}

            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-[#8E918F] mb-2">
                Conexiones directas ({selectedConnections.length})
              </div>
              {selectedConnections.length === 0 ? (
                <p className="text-[#747775]">Sin conexiones directas en la vista actual.</p>
              ) : (
                <div className="space-y-1.5">
                  {selectedConnections.map((conn) => (
                    <button
                      key={`${conn.edgeId}-${conn.neighbor.id}`}
                      type="button"
                      onClick={() => flyToNodeId(conn.neighbor.id)}
                      className="w-full text-left px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.06] transition cursor-pointer"
                    >
                      <div className="text-xs font-medium text-[#E3E3E3]">{conn.neighbor.label}</div>
                      <div className="text-[10px] text-[#A8C7FA] mt-0.5">{conn.label}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
};
