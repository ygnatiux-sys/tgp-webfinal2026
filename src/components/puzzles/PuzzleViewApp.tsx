import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  BentoDissectionView,
  type DissectionSelectionSummary
} from '../bento-graph/canvas/BentoDissectionView';
import { BentoSmartAssistantDrawer } from '../bento-graph/canvas/BentoSmartAssistantDrawer';
import { HubAmbientBackdrop } from './HubAmbientBackdrop';
import { adaptPuzzleDataForDissection } from '../../lib/puzzleDissectionAdapter';
import { getAtlasHomeHref, shouldShowAtlasReturn } from '../../lib/atlasNavigation';
import type { DissectionEdge, DissectionNode } from '../../lib/dissectionMath';
import type { BentoEdge, BentoNode } from '../../lib/bentoGraphDb';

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

async function fetchClosestWikiThumbnail(label: string): Promise<string> {
  const clean = label.trim();
  if (!clean) return '';
  const slugTitle = encodeURIComponent(clean.replace(/\s+/g, '_'));

  const trySummary = async (lang: 'es' | 'en') => {
    try {
      const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${slugTitle}`);
      if (!res.ok) return '';
      const json = await res.json();
      return json?.thumbnail?.source || json?.originalimage?.source || '';
    } catch {
      return '';
    }
  };

  const trySearch = async (lang: 'es' | 'en') => {
    try {
      const url = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(clean)}&gsrlimit=4&prop=pageimages&piprop=thumbnail&pithumbsize=400&format=json&origin=*`;
      const res = await fetch(url);
      if (!res.ok) return '';
      const json = await res.json();
      const pages = Object.values(json?.query?.pages || {}) as Array<{ thumbnail?: { source?: string }; index?: number }>;
      pages.sort((a, b) => (a.index ?? 99) - (b.index ?? 99));
      const withThumb = pages.find((p) => p?.thumbnail?.source);
      return withThumb?.thumbnail?.source || '';
    } catch {
      return '';
    }
  };

  return (
    (await trySummary('es')) ||
    (await trySummary('en')) ||
    (await trySearch('es')) ||
    (await trySearch('en')) ||
    ''
  );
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
  const [wikiFallbackImg, setWikiFallbackImg] = useState<string>('');
  const [isFullBleed, setIsFullBleed] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverHovered, setPopoverHovered] = useState(false);
  const [floatingCardOpen, setFloatingCardOpen] = useState(false);
  const [floatingCardHovered, setFloatingCardHovered] = useState(false);
  const [controlsAmbient, setControlsAmbient] = useState(false);
  const [dissectionMode, setDissectionMode] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [dissectionCrop, setDissectionCrop] = useState<
    DissectionSelectionSummary<DissectionNode, DissectionEdge>
  >({ nodes: [], edges: [] });

  const canUseAiTools = useMemo(() => {
    if (typeof window === 'undefined') return false;
    const host = window.location.hostname;
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host.startsWith('grafo.') ||
      document.cookie.includes('CF_Authorization=')
    );
  }, []);

  const enrichedCacheRef = useRef<Map<string, EnrichedData | null>>(new Map());
  const wikiThumbCacheRef = useRef<Map<string, string>>(new Map());
  const cyContainerRef = useRef<HTMLDivElement | null>(null);
  const cyInstanceRef = useRef<any>(null);
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const sideCardRef = useRef<HTMLElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const floatingCardRef = useRef<HTMLDivElement | null>(null);

  // Sincronización con botones Atrás / Adelante del navegador (popstate)
  useEffect(() => {
    const onPopState = () => {
      setTema(getPuzzleSlugFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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

      const connectedIds = new Set<string>();
      filteredEdges.forEach((e) => {
        connectedIds.add(e.source_id);
        connectedIds.add(e.target_id);
      });
      const activeNodesCount =
        layerFilter === 'all' ? data.nodes.length : connectedIds.size || data.nodes.length;
      const isCompactSegment =
        filteredEdges.length > 0 && (layerFilter !== 'all' || activeNodesCount <= 8);

      const elements = [
        ...data.nodes.map((n) => {
          const cachedWiki = wikiThumbCacheRef.current.get(n.slug || n.id) || '';
          const imgUrl = resolvePuzzleNodeImg(n) || cachedWiki;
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
            style: isCompactSegment
              ? {
                  shape: 'round-rectangle',
                  width: 90,
                  height: 120,
                  'corner-radius': '14px',
                  'background-color': '#1b1d24',
                  'border-width': 2,
                  'border-color': '#DFBE82',
                  label: 'data(label)',
                  color: '#F3F5F8',
                  'font-size': 12,
                  'font-weight': 600,
                  'font-family': 'Plus Jakarta Sans, Inter, system-ui, sans-serif',
                  'text-valign': 'bottom',
                  'text-halign': 'center',
                  'text-margin-y': 10,
                  'text-background-color': '#101216',
                  'text-background-opacity': 0.92,
                  'text-background-padding': '5px',
                  'text-background-shape': 'roundrectangle',
                  'text-max-width': '160px',
                  'text-wrap': 'wrap'
                }
              : {
                  shape: 'ellipse',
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
              'background-position-y': '22%',
              'background-clip': 'node',
              'border-color': '#E5C158',
              'border-width': isCompactSegment ? 2.5 : 3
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
          nodeRepulsion: () => (isCompactSegment ? 20000 : 9500),
          idealEdgeLength: () => (isCompactSegment ? 210 : 135),
          padding: isCompactSegment ? 60 : 40
        } as any
      });

      cy.on('tap', 'node', (evt: any) => {
        setSelectedNodeId(evt.target.id());
        setSelectedEdgeId(null);
        setFloatingCardOpen(true);
      });

      cy.on('tap', 'edge', (evt: any) => {
        setSelectedEdgeId(evt.target.id());
        setPopoverOpen(true);
      });

      cyInstanceRef.current = cy;

      // Hidratar en segundo plano globos que aún no tengan foto en R2/D1 usando Wikipedia REST/Search
      const missingNodes = data.nodes.filter((n) => !resolvePuzzleNodeImg(n));
      missingNodes.forEach(async (n) => {
        const cacheKey = n.slug || n.id;
        let wikiUrl = wikiThumbCacheRef.current.get(cacheKey);
        if (wikiUrl === undefined) {
          wikiUrl = await fetchClosestWikiThumbnail(n.label);
          wikiThumbCacheRef.current.set(cacheKey, wikiUrl);
        }
        if (destroyed || !wikiUrl || !cyInstanceRef.current) return;
        const cyNode = cyInstanceRef.current.getElementById(n.id);
        if (cyNode && cyNode.length > 0) {
          cyNode.data('img', wikiUrl);
          cyNode.removeClass('concept-node').addClass('portrait-node');
        }
      });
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

  // Fallback automático a Wikipedia REST/Search cuando el nodo aún no tiene imagen en R2/D1
  useEffect(() => {
    if (!selectedNode) {
      setWikiFallbackImg('');
      return;
    }
    const directImg = resolvePuzzleNodeImg(selectedNode);
    if (directImg) {
      setWikiFallbackImg('');
      return;
    }
    const cacheKey = selectedNode.slug || selectedNode.id;
    if (wikiThumbCacheRef.current.has(cacheKey)) {
      setWikiFallbackImg(wikiThumbCacheRef.current.get(cacheKey) || '');
      return;
    }
    let active = true;
    fetchClosestWikiThumbnail(selectedNode.label)
      .then((url) => {
        if (!active) return;
        wikiThumbCacheRef.current.set(cacheKey, url || '');
        setWikiFallbackImg(url || '');
      })
      .catch(() => {
        if (active) setWikiFallbackImg('');
      });
    return () => {
      active = false;
    };
  }, [selectedNode]);

  // GSAP: Expansión / contracción fluida a Full-Bleed y Progressive Reveal de card lateral
  useEffect(() => {
    const stageEl = stageWrapperRef.current;
    if (!stageEl) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReducedMotion) {
      gsap.fromTo(
        stageEl,
        { opacity: 0.9, scale: 0.99 },
        {
          opacity: 1,
          scale: 1,
          duration: 0.42,
          ease: 'power3.out',
          onComplete: () => {
            cyInstanceRef.current?.resize();
            cyInstanceRef.current?.fit(undefined, 48);
          }
        }
      );
      if (!isFullBleed && sideCardRef.current) {
        gsap.fromTo(
          sideCardRef.current,
          { opacity: 0, x: 18 },
          { opacity: 1, x: 0, duration: 0.38, ease: 'power3.out' }
        );
      }
    } else {
      cyInstanceRef.current?.resize();
      cyInstanceRef.current?.fit(undefined, 48);
    }
  }, [isFullBleed]);

  // Fade out soft de controles flotantes luego de mostrarse (hover los trae de vuelta suavemente)
  useEffect(() => {
    setControlsAmbient(false);
    const t = window.setTimeout(() => setControlsAmbient(true), 3200);
    return () => window.clearTimeout(t);
  }, [isFullBleed, tema, selectedNodeId]);

  // GSAP: Popover lateral (?) de aristas y filtros + auto-cierre suave tras unos instantes sin hover
  useEffect(() => {
    if (!popoverOpen || !popoverRef.current) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReducedMotion) {
      gsap.fromTo(
        popoverRef.current,
        { opacity: 0, x: -14, scale: 0.97 },
        { opacity: 1, x: 0, scale: 1, duration: 0.3, ease: 'power3.out' }
      );
    }
  }, [popoverOpen]);

  useEffect(() => {
    if (!popoverOpen || popoverHovered) return;
    const timer = window.setTimeout(() => {
      if (popoverRef.current) {
        gsap.to(popoverRef.current, {
          opacity: 0,
          x: -10,
          duration: 0.35,
          ease: 'power2.inOut',
          onComplete: () => setPopoverOpen(false)
        });
      } else {
        setPopoverOpen(false);
      }
    }, 5800);
    return () => window.clearTimeout(timer);
  }, [popoverOpen, popoverHovered, selectedNodeId, selectedEdgeId, layerFilter]);

  // GSAP: Card flotante en Full-Bleed con progressive reveal y auto-cierre suave (sin exigir clic en X)
  useEffect(() => {
    if (!isFullBleed || !floatingCardOpen || !floatingCardRef.current) return;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReducedMotion) {
      gsap.fromTo(
        floatingCardRef.current,
        { opacity: 0, y: 14, scale: 0.98 },
        { opacity: 1, y: 0, scale: 1, duration: 0.34, ease: 'power3.out' }
      );
    }
  }, [isFullBleed, floatingCardOpen, selectedNodeId]);

  useEffect(() => {
    if (!isFullBleed || !floatingCardOpen || floatingCardHovered) return;
    const timer = window.setTimeout(() => {
      if (floatingCardRef.current) {
        gsap.to(floatingCardRef.current, {
          opacity: 0,
          y: 10,
          duration: 0.38,
          ease: 'power2.inOut',
          onComplete: () => setFloatingCardOpen(false)
        });
      } else {
        setFloatingCardOpen(false);
      }
    }, 6200);
    return () => window.clearTimeout(timer);
  }, [isFullBleed, floatingCardOpen, floatingCardHovered, selectedNodeId]);

  const selectedEdge = useMemo(
    () => filteredEdges.find((e) => e.id === selectedEdgeId) || null,
    [filteredEdges, selectedEdgeId]
  );

  const dissectionData = useMemo(() => {
    if (!data) return { nodes: [], edges: [] };
    return adaptPuzzleDataForDissection(data.nodes, data.edges);
  }, [data]);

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
    <div className="relative min-h-screen bg-[#0b0c10] text-[#ece8df] px-4 py-8 md:px-8">
      <HubAmbientBackdrop tema={tema} dimmed={dissectionMode} />
      <div className="relative z-10 mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 border-b border-white/10 pb-6 md:flex-row md:items-end md:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5 font-['Plus_Jakarta_Sans',sans-serif] text-[11px] font-medium uppercase tracking-[0.18em] text-[#D4A359]/90">
              {shouldShowAtlasReturn() && (
                <a
                  href={getAtlasHomeHref()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#16171A] hover:bg-[#1E2024] hover:border-[#D4A359]/45 px-3 py-1 text-[11px] normal-case tracking-normal font-medium text-[#ECE8DF] hover:text-[#E0B066] transition-colors no-underline"
                >
                  <span aria-hidden="true">←</span>
                  <span>Volver al Atlas</span>
                </a>
              )}
              <a href={getAtlasHomeHref()} className="hover:underline no-underline text-[#D4A359] font-semibold">Atlas TGP</a>
              <span>/</span>
              <span>Puzzle Temático</span>
            </div>
            <h1 className="font-gloock text-3xl tracking-tight text-[#f7f4ec] md:text-4xl capitalize">
              Puzzle: {tema.replace(/-/g, ' ')}
            </h1>
            <p className="max-w-2xl font-google-sans text-sm text-zinc-400">
              Red verificada de actores, obras, instituciones y tensiones conceptuales. Cada vínculo exige fuente bibliográfica y revisión aprobada.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-inter">
            {puzzlesList.length > 0 && (
              <select
                value={tema}
                onChange={(e) => {
                  const next = e.target.value;
                  setTema(next);
                  window.history.pushState({ tema: next }, '', `/puzzles/${next}`);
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
              href={getAtlasHomeHref()}
              className="rounded-md border border-white/15 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-[#D4A359]/60 hover:text-white no-underline"
            >
              Todas las salas
            </a>
            {!loading && !error && data && (
              <>
                <button
                  type="button"
                  onClick={() => setDissectionMode((prev) => !prev)}
                  className={`rounded-md border px-3 py-1.5 text-xs transition cursor-pointer ${
                    dissectionMode
                      ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f5d061]'
                      : 'border-white/15 bg-white/[0.04] text-zinc-200 hover:border-[#d4af37]/55 hover:text-white'
                  }`}
                >
                  {dissectionMode ? '✕ Vista Clásica' : '◈ Mesa de Disección'}
                </button>
                {!dissectionMode && (
                  <button
                    type="button"
                    onClick={() => setIsFullBleed((prev) => !prev)}
                    className={`rounded-md border px-3 py-1.5 text-xs transition cursor-pointer ${
                      isFullBleed
                        ? 'border-[#d4af37]/70 bg-[#d4af37]/15 text-[#f5d061]'
                        : 'border-white/15 bg-white/[0.04] text-zinc-200 hover:border-[#d4af37]/55 hover:text-white'
                    }`}
                  >
                    {isFullBleed ? '✕ Vista dividida' : '⤢ Grafo Full-Bleed'}
                  </button>
                )}
              </>
            )}
          </div>
        </header>

        {loading && (
          <div className="flex h-[560px] items-center justify-center rounded-2xl border border-white/10 bg-[#101116] font-inter text-sm text-zinc-400">
            Cargando red del Puzzle desde Cloudflare D1...
          </div>
        )}

        {error && !loading && (
          <div className="rounded-2xl border border-red-500/30 bg-red-950/20 p-6 font-inter text-sm text-red-200">
            {error}
          </div>
        )}

        {!loading && data && dissectionMode && (
          <div className="h-[calc(100vh-210px)] min-h-[640px] rounded-[24px] overflow-hidden border border-[#d4af37]/25 bg-[#121413] shadow-[0_28px_75px_rgba(0,0,0,0.75)]">
            <BentoDissectionView
              nodes={dissectionData.nodes}
              edges={dissectionData.edges}
              initialPivotNodeId={selectedNodeId}
              readOnlyEdges={true}
              enableAiTools={canUseAiTools}
              openFullCardLabel="Abrir ficha ↗"
              onSelectNode={(node) => setSelectedNodeId(node.id)}
              onOpenFullCard={(node) => {
                const found = data.nodes.find((n) => n.id === node.id);
                if (found?.slug) {
                  window.open(`/entidad/${found.slug}`, '_blank', 'noopener,noreferrer');
                }
              }}
              onCropSelectionChange={(sel) => setDissectionCrop(sel)}
              onAnalyzeCropWithFlash={
                canUseAiTools
                  ? (sel) => {
                      setDissectionCrop(sel);
                      setAssistantOpen(true);
                    }
                  : undefined
              }
            />
          </div>
        )}

        {!loading && data && !dissectionMode && (
          <div
            className={`grid grid-cols-1 gap-6 items-start ${
              isFullBleed ? 'lg:grid-cols-1' : 'lg:grid-cols-12'
            }`}
          >
            {/* PROTAGONISTA: GRAFO FULL-BLEED / EXPANDIBLE CON SIDEBAR FINITO (?) POPOVER */}
            <div
              ref={stageWrapperRef}
              className={`relative overflow-hidden rounded-[24px] border border-white/15 bg-[#0b0c10]/34 shadow-[0_28px_75px_rgba(0,0,0,0.75)] ${
                isFullBleed ? 'lg:col-span-1' : 'lg:col-span-9'
              }`}
            >
              <div
                ref={cyContainerRef}
                className={`w-full transition-[height] duration-300 ${
                  isFullBleed ? 'h-[78vh] min-h-[620px]' : 'h-[600px]'
                }`}
              />

              {/* Sidebar finito lateral (?) Popover: fade out soft en reposo, hover lo trae suave */}
              <div
                className={`absolute left-3 top-3 z-20 flex flex-col items-center gap-2 rounded-2xl border border-white/12 bg-[#14151a]/90 p-1.5 backdrop-blur-md shadow-xl transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-100 focus-within:opacity-100 ${
                  controlsAmbient && !popoverOpen ? 'opacity-35' : 'opacity-100'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setPopoverOpen((prev) => !prev)}
                  aria-expanded={popoverOpen}
                  title="Filtros, aristas y datos (?)"
                  className={`flex h-9 w-9 items-center justify-center rounded-xl font-inter text-xs font-semibold transition cursor-pointer ${
                    popoverOpen
                      ? 'bg-[#d4af37] text-[#0b0c10]'
                      : 'bg-white/[0.06] text-[#f5d061] hover:bg-white/[0.12]'
                  }`}
                >
                  ?
                </button>
                <button
                  type="button"
                  onClick={() => cyInstanceRef.current?.fit(undefined, 45)}
                  title="Centrar red"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.04] font-inter text-xs text-white/75 transition hover:bg-white/[0.12] hover:text-white cursor-pointer"
                >
                  ⌖
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullBleed((prev) => !prev)}
                  title={isFullBleed ? 'Volver a tamaño anterior' : 'Expandir a pantalla completa'}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.04] font-inter text-xs text-white/75 transition hover:bg-white/[0.12] hover:text-white cursor-pointer"
                >
                  {isFullBleed ? '↙' : '⤢'}
                </button>
              </div>

              {/* Popover flotante para cerrar o volver a tamaño anterior en Full-Bleed (fade out soft + hover reveal) */}
              {isFullBleed && (
                <div
                  className={`absolute right-3 top-3 z-20 flex items-center gap-2 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-100 focus-within:opacity-100 ${
                    controlsAmbient ? 'opacity-35' : 'opacity-100'
                  }`}
                >
                  {selectedNode && (
                    <a
                      href={`/entidad/${selectedNode.slug}`}
                      className="rounded-full border border-[#d4af37]/45 bg-[#14151a]/90 px-3.5 py-1.5 font-inter text-[11px] font-medium text-[#f5d061] backdrop-blur-md transition hover:bg-[#d4af37]/20"
                    >
                      {selectedNode.label} · Abrir ficha →
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsFullBleed(false)}
                    className="rounded-full border border-white/15 bg-[#14151a]/90 px-3.5 py-1.5 font-inter text-[11px] text-white/85 backdrop-blur-md transition hover:border-[#d4af37]/60 hover:text-white cursor-pointer"
                  >
                    ✕ Volver a vista anterior
                  </button>
                </div>
              )}

              {/* Card flotante efímera en Full-Bleed: se abre al clicar nodo y se cierra sola tras unos instantes sin hover */}
              {isFullBleed && floatingCardOpen && selectedNode && (() => {
                const floatImg = resolvePuzzleNodeImg(selectedNode) || wikiFallbackImg;
                return (
                  <div
                    ref={floatingCardRef}
                    onMouseEnter={() => setFloatingCardHovered(true)}
                    onMouseLeave={() => setFloatingCardHovered(false)}
                    onFocusCapture={() => setFloatingCardHovered(true)}
                    onBlurCapture={() => setFloatingCardHovered(false)}
                    className="absolute bottom-4 right-4 z-30 w-[280px] sm:w-[300px] rounded-[22px] border border-white/15 bg-[#14151a]/95 p-3.5 shadow-[0_24px_65px_rgba(0,0,0,0.85)] backdrop-blur-xl space-y-3"
                  >
                    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-white/10 bg-[#101014]">
                      {floatImg ? (
                        <img
                          src={floatImg}
                          alt={selectedNode.label}
                          className="h-full w-full object-cover object-[50%_22%] grayscale-[15%] contrast-[1.07]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#20222b] to-[#111216] font-gloock text-3xl text-white/15">
                          {selectedNode.label.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background:
                            'radial-gradient(ellipse at 50% 42%, transparent 38%, rgba(14,14,18,0.45) 78%, rgba(14,14,18,0.86) 100%)',
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center justify-between font-inter text-[10px] uppercase tracking-[0.14em]">
                        <span className="text-[#f5d061]">
                          {SUBTIPO_LABELS[selectedNode.subtipo_entidad || ''] || selectedNode.type}
                        </span>
                        <button
                          type="button"
                          onClick={() => setFloatingCardOpen(false)}
                          aria-label="Cerrar tarjeta"
                          className="text-white/40 hover:text-white cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                      <div className="font-gloock text-xl leading-tight text-white">{selectedNode.label}</div>
                      {selectedNode.summary && (
                        <p className="font-google-sans text-[11px] leading-relaxed text-white/70 line-clamp-2">
                          {selectedNode.summary}
                        </p>
                      )}
                    </div>
                    <a
                      href={`/entidad/${selectedNode.slug}`}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#d4af37]/45 bg-[#d4af37]/12 px-3 py-2 font-inter text-[10px] font-medium uppercase tracking-[0.14em] text-[#f5d061] transition hover:bg-[#d4af37]/20"
                    >
                      <span>Abrir ficha</span>
                      <span>→</span>
                    </a>
                  </div>
                );
              })()}

              {/* Popover (?) desplegable: se cierra solo tras unos instantes si no hay hover/focus */}
              {popoverOpen && (
                <div
                  ref={popoverRef}
                  onMouseEnter={() => setPopoverHovered(true)}
                  onMouseLeave={() => setPopoverHovered(false)}
                  onFocusCapture={() => setPopoverHovered(true)}
                  onBlurCapture={() => setPopoverHovered(false)}
                  className="absolute left-16 top-3 z-30 w-[300px] sm:w-[340px] max-h-[calc(100%-24px)] overflow-y-auto rounded-2xl border border-white/15 bg-[#14151a]/95 p-4 shadow-[0_24px_70px_rgba(0,0,0,0.85)] backdrop-blur-xl space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                    <span className="font-google-sans text-xs font-semibold uppercase tracking-[0.16em] text-[#d4af37]">
                      Capas, Aristas &amp; Datos
                    </span>
                    <button
                      type="button"
                      onClick={() => setPopoverOpen(false)}
                      className="rounded-lg px-2 py-0.5 font-inter text-xs text-white/55 hover:bg-white/10 hover:text-white cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>

                  {/* Filtros de capa */}
                  <div className="space-y-2 font-inter text-xs">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLayerFilter('all')}
                        className={`rounded-full px-2.5 py-1 transition cursor-pointer ${
                          layerFilter === 'all' ? 'bg-white/15 text-white' : 'bg-white/[0.04] text-zinc-400 hover:text-white'
                        }`}
                      >
                        Todas ({data.edges.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setLayerFilter('analitica')}
                        className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 transition cursor-pointer ${
                          layerFilter === 'analitica' ? 'bg-[#d4af37]/20 text-[#f5d061]' : 'bg-white/[0.04] text-zinc-400 hover:text-white'
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-[#d4af37]" />
                        Analítica
                      </button>
                      <button
                        type="button"
                        onClick={() => setLayerFilter('analogica')}
                        className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 transition cursor-pointer ${
                          layerFilter === 'analogica' ? 'bg-sky-500/20 text-sky-300' : 'bg-white/[0.04] text-zinc-400 hover:text-white'
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                        Analógica
                      </button>
                    </div>

                    <label className="flex cursor-pointer items-center gap-2 pt-1 text-[11px] text-zinc-400 hover:text-zinc-200">
                      <input
                        type="checkbox"
                        checked={incluirHipotesis}
                        onChange={(e) => setIncluirHipotesis(e.target.checked)}
                        className="accent-[#d4af37]"
                      />
                      Incluir hipótesis alternativas
                    </label>
                  </div>

                  {selectedEdge && (
                    <div className="space-y-1.5 rounded-xl border border-[#d4af37]/30 bg-[#101116] p-3">
                      <div className="font-inter text-[10px] font-semibold uppercase tracking-[0.14em] text-[#d4af37]">
                        Arista seleccionada · {selectedEdge.conector_maestro}
                      </div>
                      <div className="font-google-sans text-xs font-medium text-white">{selectedEdge.verbo_llano}</div>
                      <p className="font-google-sans text-[11px] leading-relaxed text-white/75">{selectedEdge.relation_label}</p>
                      {selectedEdge.fuente && (
                        <div className="font-inter text-[10px] text-white/45">Fuente: {selectedEdge.fuente}</div>
                      )}
                    </div>
                  )}

                  {/* Aristas conectadas al nodo seleccionado */}
                  {selectedNode && (
                    <div className="space-y-2 border-t border-white/10 pt-3">
                      <div className="font-google-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
                        Aristas de {selectedNode.label} ({nodeConnections.length})
                      </div>
                      <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                        {nodeConnections.map(({ edge, isOut, other }) => (
                          <button
                            key={edge.id}
                            type="button"
                            onClick={() => {
                              if (other) setSelectedNodeId(other.id);
                              setSelectedEdgeId(edge.id);
                            }}
                            className="group/conn relative isolate w-full rounded-xl border border-white/10 bg-[#101116] p-2.5 text-left transition-[background-color,border-color] duration-300 hover:border-[#d4af37]/45 hover:bg-[#191a22] cursor-pointer"
                          >
                            <div className="flex items-center justify-between gap-2 font-inter text-[10px] text-white/55">
                              <span>{isOut ? '→' : '←'} {edge.verbo_llano}</span>
                              <span>{edge.anio_inicio || ''}</span>
                            </div>
                            <div className="mt-1 font-gloock text-sm text-white group-hover/conn:text-[#f5d061]">
                              {other?.label || 'Entidad'}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Datos verificados & Badges externos (fuera de la visual principal) */}
                  {!enrichedLoading && enrichedProfile?.datos_duros && Object.keys(enrichedProfile.datos_duros).length > 0 && (
                    <div className="space-y-1.5 rounded-xl border border-white/8 bg-[#101116] p-3 font-inter text-[11px]">
                      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">
                        Datos verificados
                      </div>
                      {Object.entries(enrichedProfile.datos_duros).map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-2">
                          <span className="capitalize text-white/45">{k.replace(/_/g, ' ')}:</span>
                          <span className="text-right text-white/85">{Array.isArray(v) ? v.join(', ') : v}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {!enrichedLoading && enrichedProfile?.enlaces_externos && enrichedProfile.enlaces_externos.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-3">
                      {enrichedProfile.enlaces_externos.map((link) => (
                        <a
                          key={link.id}
                          href={link.url}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 font-inter text-[10px] text-white/75 transition hover:border-[#d4af37]/50 hover:text-white"
                        >
                          {link.label} ↗
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* SIDEPANEL COMPACTO: Tamaño de una card pequeña (solo para clikar y abrir; desaparece en Full-Bleed) */}
            {!isFullBleed && (
              <aside
                ref={sideCardRef}
                className="rounded-[24px] border border-white/10 bg-[#18181c] p-4 shadow-[0_20px_55px_rgba(0,0,0,0.65)] lg:col-span-3"
              >
                {selectedNode ? (() => {
                  const inspectorImg = resolvePuzzleNodeImg(selectedNode) || wikiFallbackImg;
                  return (
                    <div className="space-y-4">
                      {/* Imagen protagonista aspect-[16/10] sin badges encima + vignette artsy */}
                      <div className="group/img relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#101014]">
                        {inspectorImg ? (
                          <img
                            src={inspectorImg}
                            alt={selectedNode.label}
                            className="h-full w-full object-cover object-[50%_22%] grayscale-[15%] contrast-[1.07] brightness-[0.96] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/img:scale-[1.035]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#20222b] to-[#111216] font-gloock text-3xl text-white/15">
                            {selectedNode.label.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div
                          className="pointer-events-none absolute inset-0"
                          style={{
                            background:
                              'radial-gradient(ellipse at 50% 42%, transparent 38%, rgba(14,14,18,0.45) 78%, rgba(14,14,18,0.86) 100%)',
                          }}
                        />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#18181c] via-[#18181c]/40 to-transparent" />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 font-inter text-[10px] font-medium uppercase tracking-[0.14em]">
                          <span className="text-[#f5d061]">
                            {SUBTIPO_LABELS[selectedNode.subtipo_entidad || ''] || selectedNode.type}
                          </span>
                          {selectedNode.wikidata_qid && (
                            <span className="text-white/45">{selectedNode.wikidata_qid}</span>
                          )}
                        </div>

                        <h2 className="font-gloock text-2xl leading-tight text-white">
                          {selectedNode.label}
                        </h2>

                        {selectedNode.summary && (
                          <p className="font-google-sans text-xs leading-relaxed text-white/70 line-clamp-3">
                            {selectedNode.summary}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2 pt-1">
                        <a
                          href={`/entidad/${selectedNode.slug}`}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#d4af37]/45 bg-[#d4af37]/12 px-3.5 py-2.5 font-inter text-[11px] font-medium uppercase tracking-[0.14em] text-[#f5d061] transition duration-300 hover:border-[#d4af37]/80 hover:bg-[#d4af37]/20"
                        >
                          <span>Abrir ficha</span>
                          <span>→</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => setPopoverOpen(true)}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 font-inter text-[11px] text-white/65 transition hover:border-white/25 hover:text-white cursor-pointer"
                        >
                          <span>Aristas &amp; Datos (?)</span>
                          <span className="text-white/40">({nodeConnections.length})</span>
                        </button>
                      </div>
                    </div>
                  );
                })() : (
                  <div className="font-google-sans text-xs text-zinc-400">
                    Tocá un nodo del grafo para ver su card resumida.
                  </div>
                )}
              </aside>
            )}
          </div>
        )}

        {canUseAiTools && (
          <BentoSmartAssistantDrawer
            isOpen={assistantOpen}
            onClose={() => setAssistantOpen(false)}
            focusNodes={dissectionCrop.nodes as unknown as BentoNode[]}
            focusEdges={dissectionCrop.edges as unknown as BentoEdge[]}
            hubTitle={`Puzzle Atlas: ${tema.replace(/-/g, ' ')}`}
            isDissectionCrop={dissectionCrop.nodes.length > 0}
          />
        )}
      </div>
    </div>
  );
};
