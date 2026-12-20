import React, { useEffect, useMemo, useRef, useState } from 'react';

interface PuzzleNode {
  id: string;
  slug: string;
  label: string;
  type: string;
  subtipo_entidad?: string;
  wikidata_qid?: string | null;
  r2_thumb_key?: string | null;
  primary_image_url?: string | null;
  resolved_image_url?: string | null;
  img_autor?: string | null;
  img_licencia?: string | null;
  summary?: string | null;
  epoch?: string | null;
  year_start?: number | null;
  year_end?: number | null;
  city_name?: string | null;
}

interface PuzzleEdge {
  id: string;
  source_id: string;
  target_id: string;
  layer: string;
  conector_maestro: string;
  sub_arista?: string;
  verbo_llano: string;
  relation_label: string;
  matiz_tecnico?: string | null;
  nivel_certeza: string;
  anio_inicio?: string | null;
  anio_fin?: string | null;
  fuente?: string | null;
  nota_breve?: string | null;
}

interface EnrichedData {
  entity_type?: string;
  datos_duros?: Record<string, string | string[]>;
  extracto_wiki_es?: string;
  enlaces_externos?: Array<{ id: string; label: string; url: string }>;
}

interface PuzzlePayload {
  ok: boolean;
  puzzle: string;
  nodes: PuzzleNode[];
  edges: PuzzleEdge[];
  stats: { total_nodes: number; total_edges: number; conector_counts: Record<string, number> };
  error?: string;
}

function getPuzzleSlugFromUrl(): string {
  if (typeof window === 'undefined') return 'tango';
  const qs = new URLSearchParams(window.location.search).get('tema');
  if (qs) return qs.toLowerCase();
  const match = window.location.pathname.match(/^\/puzzles\/([a-z0-9-]+)/i);
  return match?.[1]?.toLowerCase() || 'tango';
}

function resolvePuzzleNodeImg(n: PuzzleNode | null): string {
  if (!n) return '';
  if (n.resolved_image_url) return n.resolved_image_url;
  if (n.r2_thumb_key && n.r2_thumb_key.trim() !== '') {
    return `https://storage.thegreatpuzzleproject.com/${n.r2_thumb_key.trim().replace(/^\/+/, '')}`;
  }
  return n.primary_image_url || '';
}

const SUBTIPO_LABELS: Record<string, string> = {
  persona: 'Persona',
  obra: 'Obra',
  lugar: 'Lugar',
  hecho: 'Hecho',
  institucion: 'Institución',
  concepto_simbolo: 'Concepto / Símbolo',
  periodo: 'Período'
};

export const PuzzleViewApp: React.FC = () => {
  const [tema, setTema] = useState<string>(() => getPuzzleSlugFromUrl());
  const [puzzlesList, setPuzzlesList] = useState<Array<{ slug: string; total_edges: number }>>([]);
  const [data, setData] = useState<PuzzlePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [layerFilter, setLayerFilter] = useState<'all' | 'analitica' | 'analogica'>('all');
  const [incluirHipotesis, setIncluirHipotesis] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [enrichedProfile, setEnrichedProfile] = useState<EnrichedData | null>(null);
  const [enrichedLoading, setEnrichedLoading] = useState(false);

  const enrichedCacheRef = useRef<Map<string, EnrichedData | null>>(new Map());
  const cyContainerRef = useRef<HTMLDivElement | null>(null);
  const cyInstanceRef = useRef<any>(null);

  useEffect(() => {
    fetch('/api/v1/puzzles')
      .then((r) => r.json())
      .then((res) => {
        if (res?.ok && Array.isArray(res.puzzles)) setPuzzlesList(res.puzzles);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const url = `/api/v1/puzzles/${encodeURIComponent(tema)}${incluirHipotesis ? '?hipotesis=1' : ''}`;
    fetch(url)
      .then((r) => r.json())
      .then((res: PuzzlePayload) => {
        if (!active) return;
        if (!res.ok) {
          setError(res.error || 'No se pudo cargar este Puzzle.');
          setData(null);
        } else {
          setData(res);
          setSelectedNodeId(res.nodes[0]?.id || null);
          setSelectedEdgeId(null);
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Error de red consultando el Puzzle.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tema, incluirHipotesis]);

  const filteredEdges = useMemo(() => {
    if (!data) return [];
    if (layerFilter === 'all') return data.edges;
    return data.edges.filter((e) => (e.layer || 'analitica').toLowerCase() === layerFilter);
  }, [data, layerFilter]);

  useEffect(() => {
    if (!cyContainerRef.current || !data || data.nodes.length === 0) return;
    let destroyed = false;

    import('cytoscape').then(({ default: cytoscape }) => {
      if (destroyed || !cyContainerRef.current) return;
      if (cyInstanceRef.current) {
        cyInstanceRef.current.destroy();
      }

      const elements = [
        ...data.nodes.map((n) => {
          const imgUrl = resolvePuzzleNodeImg(n);
          const hasImg = Boolean(imgUrl && /^https?:\/\//i.test(imgUrl));
          return {
            data: {
              id: n.id,
              label: n.label,
              subtipo: n.subtipo_entidad || n.type,
              img: hasImg ? imgUrl : ''
            },
            classes: hasImg ? 'portrait-node' : 'concept-node'
          };
        }),
        ...filteredEdges.map((e) => ({
          data: {
            id: e.id,
            source: e.source_id,
            target: e.target_id,
            label: e.verbo_llano,
            layer: (e.layer || 'analitica').toLowerCase(),
            conector: e.conector_maestro
          }
        }))
      ];

      const cy = cytoscape({
        container: cyContainerRef.current,
        elements,
        wheelSensitivity: 0.25,
        minZoom: 0.2,
        maxZoom: 3,
        style: [
          {
            selector: 'node',
            style: {
              width: 68,
              height: 68,
              'background-color': '#232833',
              'border-width': 2.5,
              'border-color': '#DFBE82',
              label: 'data(label)',
              color: '#F3F5F8',
              'font-size': 12,
              'font-weight': 600,
              'font-family': 'Plus Jakarta Sans, Inter, system-ui, sans-serif',
              'text-valign': 'bottom',
              'text-halign': 'center',
              'text-margin-y': 8,
              'text-background-color': '#121418',
              'text-background-opacity': 0.9,
              'text-background-padding': '4px',
              'text-background-shape': 'roundrectangle',
              'text-max-width': '160px',
              'text-wrap': 'wrap'
            }
          },
          {
            selector: 'node.portrait-node',
            style: {
              'background-image': 'data(img)',
              'background-image-crossorigin': 'null',
              'background-fit': 'cover',
              'background-clip': 'node',
              'border-color': '#E5C158',
              'border-width': 3
            }
          },
          {
            selector: 'node:selected',
            style: {
              'border-width': 3.5,
              'border-color': '#f5d061',
              'background-color': '#231f14'
            }
          },
          {
            selector: 'edge',
            style: {
              width: 1.8,
              'line-color': '#9ca3af',
              'target-arrow-color': '#9ca3af',
              'target-arrow-shape': 'triangle',
              'curve-style': 'bezier',
              label: 'data(label)',
              'font-size': '9px',
              color: '#b6bcc8',
              'text-rotation': 'autorotate',
              'text-background-color': '#0b0c10',
              'text-background-opacity': 0.85,
              'text-background-padding': '2px'
            }
          },
          {
            selector: 'edge[layer = "analitica"]',
            style: {
              'line-color': '#c8a24a',
              'target-arrow-color': '#c8a24a'
            }
          },
          {
            selector: 'edge[layer = "analogica"]',
            style: {
              'line-color': '#38bdf8',
              'target-arrow-color': '#38bdf8',
              'line-style': 'dashed'
            }
          },
          {
            selector: 'edge[conector = "DESMONTA_A"]',
            style: {
              'line-color': '#f87171',
              'target-arrow-color': '#f87171',
              'line-style': 'dashed'
            }
          }
        ],
        layout: {
          name: 'cose',
          animate: true,
          animationDuration: 500,
          nodeRepulsion: () => 9500,
          idealEdgeLength: () => 135,
          padding: 40
        } as any
      });

      cy.on('tap', 'node', (evt: any) => {
        setSelectedNodeId(evt.target.id());
        setSelectedEdgeId(null);
      });

      cy.on('tap', 'edge', (evt: any) => {
        setSelectedEdgeId(evt.target.id());
      });

      cyInstanceRef.current = cy;
    });

    return () => {
      destroyed = true;
      if (cyInstanceRef.current) {
        cyInstanceRef.current.destroy();
        cyInstanceRef.current = null;
      }
    };
  }, [data, filteredEdges]);

  const selectedNode = useMemo(
    () => data?.nodes.find((n) => n.id === selectedNodeId) || null,
    [data, selectedNodeId]
  );

  // Carga bajo demanda del perfil enriquecido (1 sola fila de D1 al hacer clic)
  useEffect(() => {
    if (!selectedNode?.slug) {
      setEnrichedProfile(null);
      return;
    }
    const slug = selectedNode.slug;
    if (enrichedCacheRef.current.has(slug)) {
      setEnrichedProfile(enrichedCacheRef.current.get(slug) || null);
      return;
    }
    let active = true;
    setEnrichedLoading(true);
    fetch(`/api/v1/entidad/${encodeURIComponent(slug)}`)
      .then((r) => r.json())
      .then((res) => {
        if (!active) return;
        const prof: EnrichedData | null = res?.entidad?.enriched_data || null;
        enrichedCacheRef.current.set(slug, prof);
        setEnrichedProfile(prof);
      })
      .catch(() => {
        if (active) setEnrichedProfile(null);
      })
      .finally(() => {
        if (active) setEnrichedLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedNode?.slug]);

  const selectedEdge = useMemo(
    () => filteredEdges.find((e) => e.id === selectedEdgeId) || null,
    [filteredEdges, selectedEdgeId]
  );

  const nodeConnections = useMemo(() => {
    if (!selectedNode || !data) return [];
    const nodeMap = new Map(data.nodes.map((n) => [n.id, n]));
    return filteredEdges
      .filter((e) => e.source_id === selectedNode.id || e.target_id === selectedNode.id)
      .map((e) => {
        const isOut = e.source_id === selectedNode.id;
        const other = nodeMap.get(isOut ? e.target_id : e.source_id);
        return { edge: e, isOut, other };
      });
  }, [selectedNode, data, filteredEdges]);

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#ece8df] px-4 py-8 md:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 border-b border-white/10 pb-6 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.18em] text-[#d4af37]/90">
              <a href="/atlas/" className="hover:underline">Atlas TGP</a>
              <span>/</span>
              <span>Puzzle Temático</span>
            </div>
            <h1 className="font-serif text-3xl font-semibold tracking-tight text-[#f7f4ec] md:text-4xl capitalize">
              Puzzle: {tema.replace(/-/g, ' ')}
            </h1>
            <p className="max-w-2xl text-sm text-zinc-400">
              Red verificada de actores, obras, instituciones y tensiones conceptuales. Cada vínculo exige fuente bibliográfica y revisión aprobada.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {puzzlesList.length > 0 && (
              <select
                value={tema}
                onChange={(e) => {
                  const next = e.target.value;
                  setTema(next);
                  window.history.replaceState({}, '', `/puzzles/${next}`);
                }}
                className="rounded-md border border-white/15 bg-[#14151a] px-3 py-1.5 text-xs text-zinc-200 focus:border-[#d4af37] focus:outline-none"
              >
                {puzzlesList.map((p) => (
                  <option key={p.slug} value={p.slug}>
                    Puzzle: {p.slug} ({p.total_edges} vínculos)
                  </option>
                ))}
              </select>
            )}
            <a
              href="/atlas/"
              className="rounded-md border border-white/15 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-[#d4af37]/60 hover:text-white"
            >
              Ver Mapas Causales
            </a>
          </div>
        </header>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#121318] px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setLayerFilter('all')}
              className={`rounded px-2.5 py-1 transition ${
                layerFilter === 'all' ? 'bg-white/15 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Todas ({data?.edges.length || 0})
            </button>
            <button
              onClick={() => setLayerFilter('analitica')}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 transition ${
                layerFilter === 'analitica' ? 'bg-[#d4af37]/20 text-[#f5d061]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#d4af37]" />
              Analítica
            </button>
            <button
              onClick={() => setLayerFilter('analogica')}
              className={`flex items-center gap-1.5 rounded px-2.5 py-1 transition ${
                layerFilter === 'analogica' ? 'bg-sky-500/20 text-sky-300' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
              Analógica
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-zinc-400 hover:text-zinc-200">
              <input
                type="checkbox"
                checked={incluirHipotesis}
                onChange={(e) => setIncluirHipotesis(e.target.checked)}
                className="accent-[#d4af37]"
              />
              Incluir hipótesis alternativas
            </label>
            <button
              onClick={() => cyInstanceRef.current?.fit(undefined, 40)}
              className="rounded border border-white/15 px-2.5 py-1 text-zinc-300 hover:border-white/40 hover:text-white"
            >
              Centrar red
            </button>
          </div>
        </div>

        {loading && (
          <div className="flex h-[540px] items-center justify-center rounded-xl border border-white/10 bg-[#101116] text-sm text-zinc-400">
            Cargando red del Puzzle desde Cloudflare D1...
          </div>
        )}

        {error && !loading && (
          <div className="rounded-xl border border-red-500/30 bg-red-950/20 p-6 text-sm text-red-200">
            {error}
          </div>
        )}

        {!loading && data && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8">
              <div
                ref={cyContainerRef}
                className="h-[560px] w-full rounded-xl border border-white/10 bg-[#0d0e13]"
              />
            </div>

            <aside className="space-y-4 rounded-xl border border-white/10 bg-[#121318] p-5 lg:col-span-4">
              {selectedEdge && (
                <div className="space-y-2 border-b border-white/10 pb-4">
                  <div className="text-[11px] uppercase tracking-wider text-[#d4af37]">
                    Vínculo seleccionado · {selectedEdge.conector_maestro}
                  </div>
                  <div className="text-sm font-medium text-white">{selectedEdge.verbo_llano}</div>
                  <p className="text-xs leading-relaxed text-zinc-300">{selectedEdge.relation_label}</p>
                  {selectedEdge.fuente && (
                    <div className="text-[11px] text-zinc-400">
                      <span className="text-zinc-500">Fuente:</span> {selectedEdge.fuente}
                    </div>
                  )}
                </div>
              )}

              {selectedNode ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    {resolvePuzzleNodeImg(selectedNode) && (
                      <img
                        src={resolvePuzzleNodeImg(selectedNode)}
                        alt={selectedNode.label}
                        className="h-14 w-14 shrink-0 rounded-full border-2 border-[#DFBE82]/80 object-cover bg-[#181920]"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-wider text-[#d4af37]">
                        <span>{SUBTIPO_LABELS[selectedNode.subtipo_entidad || ''] || selectedNode.type}</span>
                        {selectedNode.wikidata_qid && (
                          <a
                            href={`https://www.wikidata.org/wiki/${selectedNode.wikidata_qid}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-zinc-400 hover:text-white"
                          >
                            {selectedNode.wikidata_qid} ↗
                          </a>
                        )}
                      </div>
                      <h2 className="mt-1 font-serif text-2xl font-semibold text-white">
                        {selectedNode.label}
                      </h2>
                      {(selectedNode.epoch || selectedNode.year_start) && (
                        <div className="mt-1 text-xs text-zinc-400">
                          {selectedNode.epoch || ''} {selectedNode.year_start ? `(${selectedNode.year_start}${selectedNode.year_end ? `–${selectedNode.year_end}` : ''})` : ''}
                        </div>
                      )}
                    </div>
                  </div>

                  {selectedNode.summary && (
                    <p className="text-sm leading-relaxed text-zinc-300">{selectedNode.summary}</p>
                  )}

                  {enrichedLoading && (
                    <div className="text-[11px] text-zinc-500">Cargando ficha ampliada...</div>
                  )}

                  {!enrichedLoading && enrichedProfile?.datos_duros && Object.keys(enrichedProfile.datos_duros).length > 0 && (
                    <div className="space-y-1.5 rounded-lg border border-white/10 bg-[#16171e] p-3 text-xs">
                      <div className="text-[10px] uppercase tracking-wider text-zinc-400">Datos verificados</div>
                      {Object.entries(enrichedProfile.datos_duros).map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-2 text-[11px]">
                          <span className="capitalize text-zinc-500">{k.replace(/_/g, ' ')}:</span>
                          <span className="text-right text-zinc-200">{Array.isArray(v) ? v.join(', ') : v}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {!enrichedLoading && enrichedProfile?.enlaces_externos && enrichedProfile.enlaces_externos.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {enrichedProfile.enlaces_externos.map((link) => (
                        <a
                          key={link.id}
                          href={link.url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] text-zinc-300 transition hover:border-[#d4af37]/60 hover:text-white"
                        >
                          {link.label} ↗
                        </a>
                      ))}
                    </div>
                  )}

                  <a
                    href={`/entidad/${selectedNode.slug}`}
                    className="inline-flex w-full items-center justify-center rounded-md border border-[#d4af37]/50 bg-[#d4af37]/10 px-4 py-2 text-xs font-medium text-[#f5d061] transition hover:bg-[#d4af37]/20"
                  >
                    Abrir ficha canónica →
                  </a>

                  <div className="space-y-2 pt-2">
                    <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                      Conexiones en este Puzzle ({nodeConnections.length})
                    </div>
                    <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                      {nodeConnections.map(({ edge, isOut, other }) => (
                        <button
                          key={edge.id}
                          onClick={() => {
                            if (other) setSelectedNodeId(other.id);
                            setSelectedEdgeId(edge.id);
                          }}
                          className="w-full rounded-lg border border-white/10 bg-[#181920] p-2.5 text-left transition hover:border-[#d4af37]/40"
                        >
                          <div className="flex items-center justify-between text-[11px] text-zinc-400">
                            <span>{isOut ? '→' : '←'} {edge.verbo_llano}</span>
                            <span className="font-mono text-[10px]">{edge.anio_inicio || ''}</span>
                          </div>
                          <div className="mt-0.5 text-xs font-medium text-white">
                            {other?.label || 'Entidad'}
                          </div>
                          {edge.fuente && (
                            <div className="mt-1 truncate text-[10px] text-zinc-500">
                              Fuente: {edge.fuente}
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-zinc-400">
                  Hacé clic en cualquier nodo del grafo para ver su ficha y conexiones documentadas.
                </div>
              )}
            </aside>
          </div>
        )}
      </div>
    </div>
  );
};
