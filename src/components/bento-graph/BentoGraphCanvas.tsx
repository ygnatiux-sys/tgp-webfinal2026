/**
 * src/components/bento-graph/BentoGraphCanvas.tsx
 * TGP Graph Engine v4 — Dark Material You Minimalista ("Cero Cabina de Avión")
 * - Rail fino izquierdo estilo Antigravity (54px, 7 vistas sin solapas + margen editable + Google Apps launcher)
 * - Barra superior única de 48px (Universo único + filtros limpios + botón Asistente)
 * - Protagonista con margen generoso editable (0px / 16px / 28px) ocupando ~94% de la pantalla
 * - Sidebar derecho retráctil estilo Gemini App (cerrado por defecto, Lentes Turso/Abierto/Híbrido + Crear Post HITL)
 */

import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import type { BentoHub, BentoNode, BentoEdge, BentoReport } from '../../lib/bentoGraphDb';
import { BentoLeafletMap } from './BentoLeafletMap';
import { useBentoGraphData } from './canvas/useBentoGraphData';
import { BentoNodeDetailPanel } from './canvas/BentoNodeDetailPanel';
import { BentoTopDock, type TopDockPuzzleItem } from './canvas/BentoTopDock';
import { adaptPuzzleDataForDissection } from '../../lib/puzzleDissectionAdapter';
import { BentoBottomDock } from './canvas/BentoBottomDock';
import { BentoTimeFilterBar } from './canvas/BentoTimeFilterBar';
import { BentoZoomControls } from './canvas/BentoZoomControls';
import { BentoEdgePopover } from './canvas/BentoEdgePopover';
import { BentoGraphEdgesLayer } from './canvas/BentoGraphEdgesLayer';
import { BentoGraphNodesLayer } from './canvas/BentoGraphNodesLayer';
import { BentoCytoscapeView } from './canvas/BentoCytoscapeView';
import { BentoDissectionView, type DissectionSelectionSummary } from './canvas/BentoDissectionView';
import { BentoOrbital3DView } from './canvas/BentoOrbital3DView';
import { BentoSigmaMetricsView } from './canvas/BentoSigmaMetricsView';
import { BentoViewRail, type ProtagonistMargin } from './canvas/BentoViewRail';
import { BentoSmartAssistantDrawer } from './canvas/BentoSmartAssistantDrawer';
import { BentoGalleryEmbedded } from './canvas/BentoGalleryEmbedded';
import { BentoPresentationOverlay, BentoMirrorStage } from './canvas/BentoPresentationOverlay';
import { BentoSceneOverlay, type ScenePayload } from './canvas/BentoSceneOverlay';
import { EDGE_CATEGORY_META, normalizeConnectorAndCategory, type EdgeCategory } from '../../lib/graphOntology';
import { BentoSalasLobby, BentoSalaDetailView, BentoMembersGate } from './canvas/BentoSalasViews';
import { HubAmbientBackdrop, type AmbientCollectionImage } from '../puzzles/HubAmbientBackdrop';
import { resolveEffectiveAccessMode, isHubLocked } from '../../lib/grafoAccessConfig';

export type CanvasViewMode = 'mindmap' | 'orbital' | 'lineage' | 'timeline' | 'map' | 'cytoscape' | 'sigma' | 'dissection';
type GraphRouteMode = 'vestibulo' | 'sala' | 'taller';

function parseGraphRoute(): { mode: GraphRouteMode; salaSlug?: string; hubId?: string } {
  if (typeof window === 'undefined') return { mode: 'taller' };
  const path = window.location.pathname.replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);

  if (params.get('present')) {
    return { mode: 'taller', hubId: params.get('tema') || undefined };
  }
  if (params.get('puzzle') || params.get('node') || params.get('estatuto')) {
    return { mode: 'taller', hubId: params.get('tema') || undefined };
  }
  if (path.endsWith('/salas') || params.get('salas') === '1') {
    return { mode: 'vestibulo' };
  }
  const salaMatch = path.match(/\/sala\/([^/]+)$/);
  if (salaMatch) return { mode: 'sala', salaSlug: decodeURIComponent(salaMatch[1]) };
  if (params.get('sala')) return { mode: 'sala', salaSlug: params.get('sala') || undefined };

  const temaMatch = path.match(/\/tema\/([^/]+)$/);
  if (temaMatch) return { mode: 'taller', hubId: decodeURIComponent(temaMatch[1]) };
  if (params.get('tema')) return { mode: 'taller', hubId: params.get('tema') || undefined };

  // Por defecto abrimos directo el taller completo con las 7 vistas intactas;
  // "Salas" queda como capa clickeable arriba a la izquierda (o en /salas).
  return { mode: 'taller', hubId: undefined };
}

interface Props {
  initialHubs?: BentoHub[];
  initialNodes?: BentoNode[];
  initialEdges?: BentoEdge[];
  initialReports?: BentoReport[];
  activeHubId?: string;
  onOpenInjector?: (type: 'node' | 'edge' | 'hub') => void;
  onRunSomaPrompt?: (prompt: string, hubId?: string) => void;
}

const MARGIN_CYCLE: ProtagonistMargin[] = [16, 28, 0];
const AUTO_HIDE_MS = 3500;
const EDGE_REVEAL_DELAY_MS = 280;

export const BentoGraphCanvas: React.FC<Props> = ({
  initialHubs = [],
  initialNodes = [],
  initialEdges = [],
  initialReports = [],
  activeHubId,
  onRunSomaPrompt
}) => {
  // Fase 2A-Bis: Gestión de Puzzles Temáticos (con candadito 🔒 borrador / 🌐 publicado) dentro de grafo.*
  const [puzzlesList, setPuzzlesList] = useState<TopDockPuzzleItem[]>([]);
  const [activePuzzleSlug, setActivePuzzleSlug] = useState<string | null>(null);
  const [activePuzzleMeta, setActivePuzzleMeta] = useState<TopDockPuzzleItem | null>(null);
  const [activePuzzleNodes, setActivePuzzleNodes] = useState<BentoNode[]>([]);
  const [activePuzzleEdges, setActivePuzzleEdges] = useState<BentoEdge[]>([]);
  const [togglingPuzzleState, setTogglingPuzzleState] = useState<boolean>(false);

  const g = useBentoGraphData({
    initialHubs,
    initialNodes,
    initialEdges,
    initialReports,
    activeHubId,
    puzzleScope: activePuzzleSlug
      ? {
          slug: activePuzzleSlug,
          title: activePuzzleMeta?.titulo || activePuzzleSlug,
          nodes: activePuzzleNodes,
          edges: activePuzzleEdges
        }
      : null
  });

  const [isGalleryView, setIsGalleryView] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [isPresenting, setIsPresenting] = useState(false);
  const [activeScene, setActiveScene] = useState<ScenePayload | null>(null);
  const [initialVersus, setInitialVersus] = useState(false);
  const [presentationFocusId, setPresentationFocusId] = useState<string | null>(null);
  const [isMirrorStage, setIsMirrorStage] = useState(false);
  const [protagonistMargin, setProtagonistMargin] = useState<ProtagonistMargin>(16);
  const [routeMode, setRouteMode] = useState<GraphRouteMode>('taller');
  const [activeSalaSlug, setActiveSalaSlug] = useState<string | undefined>(undefined);
  const [openFullBleedDirectly, setOpenFullBleedDirectly] = useState(false);
  const [dissectionCrop, setDissectionCrop] = useState<DissectionSelectionSummary<BentoNode, BentoEdge>>({
    nodes: [],
    edges: []
  });

  // Progressive reveal estilo Atlas (auto-ocultamiento 3,5 s + retardo de borde 280 ms + pin + lienzo limpio)
  const [cleanCanvas, setCleanCanvas] = useState<boolean>(false);
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [quickSearchQuery, setQuickSearchQuery] = useState<string>('');
  const [grafoTheme, setGrafoTheme] = useState<'dark' | 'cielo' | 'pizarra' | 'cozy'>(() => {
    if (typeof window === 'undefined') return 'dark';
    const q = (new URLSearchParams(window.location.search).get('theme') || '').toLowerCase();
    if (q === 'cielo' || q === 'pizarra' || q === 'cozy' || q === 'dark') return q;
    const attr = document.documentElement.getAttribute('data-grafo-theme');
    if (attr === 'cielo' || attr === 'pizarra' || attr === 'cozy') return attr;
    try {
      const saved = localStorage.getItem('tgp_grafo_theme');
      if (saved === 'cielo' || saved === 'pizarra' || saved === 'cozy') return saved;
    } catch {}
    return 'dark';
  });

  const [grafoScale, setGrafoScale] = useState<'normal' | 'medium' | 'large'>(() => {
    if (typeof window === 'undefined') return 'normal';
    const qs = (new URLSearchParams(window.location.search).get('scale') || '').toLowerCase();
    if (qs === 'normal' || qs === 'medium' || qs === 'large') return qs;
    const attr = document.documentElement.getAttribute('data-grafo-scale');
    if (attr === 'medium' || attr === 'large') return attr;
    try {
      const saved = localStorage.getItem('tgp_grafo_scale');
      if (saved === 'medium' || saved === 'large') return saved;
    } catch {}
    return 'normal';
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-grafo-theme', grafoTheme);
    try {
      localStorage.setItem('tgp_grafo_theme', grafoTheme);
    } catch {}
  }, [grafoTheme]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-grafo-scale', grafoScale);
    try {
      localStorage.setItem('tgp_grafo_scale', grafoScale);
    } catch {}
  }, [grafoScale]);

  const handleOpenNewSala = useCallback(() => {
    const dlg = document.getElementById('bento-dual-injector-modal') as HTMLDialogElement | null;
    if (dlg) {
      if (!dlg.open) dlg.showModal();
      const hubTab = dlg.querySelector('button[data-injector-tab="hub"]') as HTMLButtonElement | null;
      if (hubTab) hubTab.click();
    }
  }, []);
  const [chromePinned, setChromePinned] = useState<boolean>(false);
  const [chromeVisible, setChromeVisible] = useState<boolean>(true);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(false);
  const chromeHoveredRef = useRef<boolean>(false);
  const hideTimerRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);

  const hasOpenChromeOverlay = isAssistantOpen || isSearchOpen || g.isTopicsMenuOpen || g.isFiltersMenuOpen || isPresenting || Boolean(activeScene) || Boolean(g.selectedEntity);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      setIsTouchDevice(window.matchMedia('(pointer: coarse)').matches);
    }
  }, []);

  const clearChromeTimers = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  }, []);

  const scheduleChromeAutoHide = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (isTouchDevice || chromePinned || hasOpenChromeOverlay || cleanCanvas || chromeHoveredRef.current) {
      return;
    }
    hideTimerRef.current = window.setTimeout(() => {
      if (!chromeHoveredRef.current) setChromeVisible(false);
    }, AUTO_HIDE_MS);
  }, [isTouchDevice, chromePinned, hasOpenChromeOverlay, cleanCanvas]);

  useEffect(() => {
    if (isTouchDevice || chromePinned || hasOpenChromeOverlay) {
      clearChromeTimers();
      setChromeVisible(true);
      return;
    }
    if (!cleanCanvas) scheduleChromeAutoHide();
    return clearChromeTimers;
  }, [isTouchDevice, chromePinned, hasOpenChromeOverlay, cleanCanvas, scheduleChromeAutoHide, clearChromeTimers]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        setIsSearchOpen((v) => !v);
        setChromeVisible(true);
        return;
      }
      if (ev.key === 'Escape' && isSearchOpen) {
        setIsSearchOpen(false);
        return;
      }
      if (ev.key === 'Escape' && cleanCanvas) {
        setCleanCanvas(false);
        setChromeVisible(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cleanCanvas, isSearchOpen]);

  const handleChromeMouseEnter = () => {
    chromeHoveredRef.current = true;
    clearChromeTimers();
    setChromeVisible(true);
  };

  const handleChromeMouseLeave = () => {
    chromeHoveredRef.current = false;
    scheduleChromeAutoHide();
  };

  const handleEdgeSensorEnter = () => {
    if (cleanCanvas || chromeVisible) return;
    if (revealTimerRef.current !== null) window.clearTimeout(revealTimerRef.current);
    revealTimerRef.current = window.setTimeout(() => {
      setChromeVisible(true);
    }, EDGE_REVEAL_DELAY_MS);
  };

  const handleEdgeSensorLeave = () => {
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  };

  const showChrome = !cleanCanvas && (chromeVisible || chromePinned || hasOpenChromeOverlay || isTouchDevice);

  const refreshPuzzlesList = async () => {
    try {
      const res = await fetch('/api/v1/puzzles', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok && Array.isArray(data.puzzles)) {
        setPuzzlesList(data.puzzles);
      }
    } catch {}
  };

  const loadPuzzleInGrafo = async (slug: string, overrideEstatuto?: string) => {
    try {
      const mode = overrideEstatuto || g.estatutoMode || 'canonico';
      const res = await fetch(
        `/api/v1/puzzles/${encodeURIComponent(slug)}?estatuto=${encodeURIComponent(mode)}&hipotesis=1`,
        { cache: 'no-store', credentials: 'include' }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) return;
      const adapted = adaptPuzzleDataForDissection(data.nodes || [], data.edges || []);
      setActivePuzzleSlug(slug);
      setActivePuzzleMeta(
        data.meta ||
          puzzlesList.find((p) => p.slug === slug) || {
            slug,
            titulo: slug,
            estado: 'borrador'
          }
      );
      setActivePuzzleNodes(adapted.nodes as unknown as BentoNode[]);
      setActivePuzzleEdges(adapted.edges as unknown as BentoEdge[]);
      setDissectionCrop({ nodes: [], edges: [] });
      g.setSelectedEntity(null);
      setRouteMode('taller');
      setIsGalleryView(false);
      if (g.viewMode === 'dissection') {
        g.setViewMode('mindmap');
      }
    } catch {}
  };

  const handleTogglePuzzleState = async () => {
    if (!activePuzzleSlug) return;
    const current = puzzlesList.find((p) => p.slug === activePuzzleSlug) || activePuzzleMeta;
    const nextEstado: 'borrador' | 'publicado' =
      current?.estado === 'publicado' ? 'borrador' : 'publicado';
    setTogglingPuzzleState(true);
    try {
      const res = await fetch(`/api/v1/puzzles/${encodeURIComponent(activePuzzleSlug)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: nextEstado })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        setActivePuzzleMeta((prev) => (prev ? { ...prev, estado: data.estado } : prev));
        setPuzzlesList((prev) =>
          prev.map((p) => (p.slug === activePuzzleSlug ? { ...p, estado: data.estado } : p))
        );
      }
    } finally {
      setTogglingPuzzleState(false);
    }
  };

  useEffect(() => {
    refreshPuzzlesList();
    try {
      const qs = new URLSearchParams(window.location.search);
      const pSlug = qs.get('puzzle') || ((qs.get('node') || qs.get('estatuto')) ? qs.get('sala') : null);
      const est = (qs.get('estatuto') || '').trim().toLowerCase() || undefined;
      if (pSlug) {
        loadPuzzleInGrafo(pSlug.toLowerCase(), est);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (activePuzzleSlug) {
      loadPuzzleInGrafo(activePuzzleSlug, g.estatutoMode);
    }
  }, [g.estatutoMode]);

  const navigateRoute = (nextMode: GraphRouteMode, opts?: { salaSlug?: string; hubId?: string }) => {
    setRouteMode(nextMode);
    setActiveSalaSlug(opts?.salaSlug);
    if (nextMode === 'taller') {
      setActivePuzzleSlug(null);
      setActivePuzzleMeta(null);
      setActivePuzzleNodes([]);
      setActivePuzzleEdges([]);
      g.handleSelectHub(opts?.hubId);
    }
    try {
      const isGrafoHost = window.location.hostname.startsWith('grafo.');
      let nextUrl = isGrafoHost ? '/' : '/tgp-app/bento-hubs/';
      if (nextMode === 'vestibulo') {
        nextUrl = isGrafoHost ? '/salas' : '/tgp-app/bento-hubs/?salas=1';
      } else if (nextMode === 'sala' && opts?.salaSlug) {
        nextUrl = isGrafoHost
          ? `/sala/${encodeURIComponent(opts.salaSlug)}`
          : `/tgp-app/bento-hubs/?sala=${encodeURIComponent(opts.salaSlug)}`;
      } else if (nextMode === 'taller' && opts?.hubId) {
        nextUrl = isGrafoHost
          ? `/tema/${encodeURIComponent(opts.hubId)}`
          : `/tgp-app/bento-hubs/?tema=${encodeURIComponent(opts.hubId)}`;
      } else if (nextMode === 'taller') {
        nextUrl = isGrafoHost ? '/' : '/tgp-app/bento-hubs/';
      }
      if (window.location.pathname + window.location.search !== nextUrl) {
        window.history.pushState({ nextMode, opts }, '', nextUrl);
      }
    } catch {}
  };

  useEffect(() => {
    const applyCurrentRoute = () => {
      const r = parseGraphRoute();
      setRouteMode(r.mode);
      setActiveSalaSlug(r.salaSlug);
      if (r.mode === 'taller') {
        g.handleSelectHub(r.hubId);
      }
    };
    applyCurrentRoute();
    window.addEventListener('popstate', applyCurrentRoute);
    return () => window.removeEventListener('popstate', applyCurrentRoute);
  }, []);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const presentParam = params.get('present');
      if (presentParam === 'mirror') {
        setIsMirrorStage(true);
      } else if (presentParam === 'versus') {
        setInitialVersus(true);
        setIsPresenting(true);
      } else if (presentParam === '1' || presentParam === 'true') {
        setIsPresenting(true);
      }
      const saved = Number(localStorage.getItem('tgp_grafo_margin'));
      if (saved === 0 || saved === 16 || saved === 28) {
        setProtagonistMargin(saved);
      }
    } catch {}
  }, []);

  const handleCycleMargin = () => {
    setProtagonistMargin((prev) => {
      const next = MARGIN_CYCLE[(MARGIN_CYCLE.indexOf(prev) + 1) % MARGIN_CYCLE.length];
      try {
        localStorage.setItem('tgp_grafo_margin', String(next));
      } catch {}
      return next;
    });
  };

  const activeRailMode: CanvasViewMode | 'gallery' = isGalleryView ? 'gallery' : g.viewMode;

  const handleSelectRailMode = (mode: CanvasViewMode | 'gallery') => {
    if (mode === 'gallery') {
      setIsGalleryView(true);
    } else {
      setIsGalleryView(false);
      g.setViewMode(mode);
    }
  };

  // Racimo en foco para el Asistente Smart (prioriza el recorte activo de Mesa de Disección si existe)
  const { focusNodes, focusEdges, activeHubTitle } = useMemo(() => {
    const hubObj = g.hubs.find((h) => h.id === g.currentHubId);
    const title = activePuzzleSlug
      ? `Puzzle: ${activePuzzleMeta?.titulo || activePuzzleSlug}`
      : hubObj
        ? hubObj.title
        : 'Red Global TGP';

    if (!isGalleryView && g.viewMode === 'dissection' && dissectionCrop.nodes.length > 0) {
      return {
        focusNodes: dissectionCrop.nodes,
        focusEdges: dissectionCrop.edges,
        activeHubTitle: `${title} · Recorte (${dissectionCrop.nodes.length} nodos)`
      };
    }

    if (activePuzzleSlug) {
      return {
        focusNodes: activePuzzleNodes.slice(0, 20),
        focusEdges: activePuzzleEdges.slice(0, 30),
        activeHubTitle: title
      };
    }

    if (g.selectedEntity) {
      const centerId = g.selectedEntity.id;
      const relatedEdges = g.filteredEdges.filter(
        (e) => e.source_id === centerId || e.target_id === centerId
      );
      const neighborIds = new Set<string>([centerId]);
      relatedEdges.forEach((e) => {
        neighborIds.add(e.source_id);
        neighborIds.add(e.target_id);
      });
      const relatedNodes = g.filteredNodes.filter((n) => neighborIds.has(n.id));
      // Colocar primero la entidad seleccionada
      relatedNodes.sort((a, b) => (a.id === centerId ? -1 : b.id === centerId ? 1 : 0));
      return {
        focusNodes: relatedNodes,
        focusEdges: relatedEdges,
        activeHubTitle: title
      };
    }

    return {
      focusNodes: g.filteredNodes.slice(0, 12),
      focusEdges: g.filteredEdges.slice(0, 14),
      activeHubTitle: title
    };
  }, [isGalleryView, g.viewMode, dissectionCrop, g.selectedEntity, g.filteredNodes, g.filteredEdges, g.hubs, g.currentHubId, activePuzzleSlug, activePuzzleMeta, activePuzzleNodes, activePuzzleEdges]);

  const handleRunSoma = (prompt: string, hubId?: string) => {
    if (onRunSomaPrompt) {
      onRunSomaPrompt(prompt, hubId);
      return;
    }
    const winFn = (window as any).__tgpRunSomaSynthesis;
    if (typeof winFn === 'function') {
      winFn(prompt, hubId);
    } else {
      (document.getElementById('soma-report-modal') as HTMLDialogElement | null)?.showModal?.();
    }
  };

  const selectNodeToDetail = (node: BentoNode, openFullBleed = false) => {
    setOpenFullBleedDirectly(openFullBleed);
    g.setSelectedEntity({
      id: node.id,
      label: node.label,
      type: node.type,
      x: 0,
      y: 0,
      width: 240,
      height: 120,
      epoch: node.epoch || '',
      summary: node.summary || '',
      imageUrl: node.primary_image_url || '',
      hasChildren: false,
      isCollapsed: false,
      rawNode: node
    });
    g.setActiveCarouselIdx(0);
  };

  // Soporte de enlace directo ?autor=<id> y ?node=<id|slug>
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const autorParam = params.get('autor');
    const nodeParam = params.get('node');
    const targetRef = autorParam || nodeParam;
    if (!targetRef) return;

    const pool = activePuzzleNodes.length > 0 ? [...activePuzzleNodes, ...g.nodes] : g.nodes;
    if (!pool.length) return;
    const found = pool.find((n) => n.id === targetRef || (n as any).slug === targetRef);
    if (found && g.selectedEntity?.id !== found.id) {
      if (routeMode !== 'taller') {
        setRouteMode('taller');
        const targetHub = (found.hub_ids && found.hub_ids[0]) || found.hub_id || undefined;
        if (targetHub) g.handleSelectHub(targetHub);
      }
      selectNodeToDetail(found, Boolean(autorParam));
    }
  }, [g.nodes, activePuzzleNodes]);

  // Si se abre con ?present=mirror, renderizar únicamente la Segunda Pantalla limpia sin controles
  if (isMirrorStage) {
    return <BentoMirrorStage />;
  }

  const activeHubObj = g.hubs.find((h) => h.id === g.currentHubId) || null;
  const resolvedSalaSlug = activeSalaSlug || activeHubObj?.sala_slug;
  const activeSalaObj = g.salas.find((s) => s.slug === resolvedSalaSlug) || null;

  // Nivel 1: Vestíbulo de las 3 Salas
  if (routeMode === 'vestibulo') {
    return (
      <BentoSalasLobby
        salas={g.salas}
        hubs={g.hubs}
        nodes={g.nodes}
        onOpenSala={(slug) => navigateRoute('sala', { salaSlug: slug })}
        onOpenGlobal={() => navigateRoute('taller', { hubId: undefined })}
      />
    );
  }

  // Nivel 2: Portada de Sala (/sala/:slugSala)
  if (routeMode === 'sala') {
    const salaToShow = activeSalaObj || g.salas[0];
    if (salaToShow) {
      return (
        <BentoSalaDetailView
          sala={salaToShow}
          hubs={g.hubs}
          nodes={g.nodes}
          onBackToLobby={() => navigateRoute('vestibulo')}
          onOpenHub={(hubId) => navigateRoute('taller', { hubId, salaSlug: salaToShow.slug })}
          onOpenGlobal={() => navigateRoute('taller', { hubId: undefined })}
        />
      );
    }
  }

  // Nivel 3 con compuerta freemium lista (hoy inactiva en private_workshop; previsualizable con ?preview_access=freemium)
  const effectiveAccessMode = resolveEffectiveAccessMode();
  if (routeMode === 'taller' && isHubLocked(activeHubObj, effectiveAccessMode)) {
    const openSampleHub =
      g.hubs.find(
        (h) =>
          h.acceso === 'publica' &&
          (!activeSalaObj || (h.sala_slug || 'transmision-y-hermetismo') === activeSalaObj.slug)
      ) || g.hubs.find((h) => h.acceso === 'publica') || null;
    return (
      <BentoMembersGate
        hub={activeHubObj}
        sala={activeSalaObj}
        openSampleHub={openSampleHub}
        nodeCount={g.nodes.length}
        onBackToLobby={() => navigateRoute('vestibulo')}
        onBackToSala={(slug) => navigateRoute('sala', { salaSlug: slug })}
        onOpenSampleHub={(hubId) => navigateRoute('taller', { hubId })}
      />
    );
  }

  // Enlaces salientes del ecosistema para el nodo / constelación / sala activos
  const detailEcoLinks = (() => {
    const merged = [
      ...(g.selectedEntity?.rawNode?.ecosystem_links || []),
      ...(activeHubObj?.ecosystem_links || []),
      ...(activeSalaObj?.ecosystem_links || [])
    ];
    const seen = new Set<string>();
    return merged.filter((l) => {
      if (!l?.url || seen.has(l.url)) return false;
      seen.add(l.url);
      return true;
    });
  })();

  const ambientCollectionImages = useMemo<AmbientCollectionImage[]>(() => {
    const source = activePuzzleSlug ? activePuzzleNodes : g.filteredNodes;
    const out: AmbientCollectionImage[] = [];
    const seen = new Set<string>();
    for (const n of source) {
      const url =
        (n.primary_image_url && String(n.primary_image_url).trim()) ||
        (n.r2_thumb_key ? `https://storage.thegreatpuzzleproject.com/${String(n.r2_thumb_key).replace(/^\/+/, '')}` : '');
      if (!url || seen.has(url)) continue;
      seen.add(url);
      out.push({
        id: n.id,
        url,
        titulo: n.label,
        autor: n.img_autor || undefined,
        licencia: n.img_licencia || undefined,
        source_page_url: n.wikidata_url || undefined
      });
      if (out.length >= 10) break;
    }
    return out;
  }, [activePuzzleSlug, activePuzzleNodes, g.filteredNodes]);

  const openNodeScene = useCallback(() => {
    const sel = g.selectedEntity;
    if (!sel) return;
    const roomNodes = g.hubScopedNodes;
    const roomEdges = g.hubScopedEdges;
    if (sel.type === 'hub' || sel.type === 'root') {
      const layers = new Set(roomEdges.map((e) => (e.layer === 'analogica' ? 'analogica' : 'analitica')));
      setActiveScene({
        salaId: activePuzzleSlug || 'red-global-tgp',
        title: sel.label,
        subtitle: `${roomNodes.length} piezas en esta sala`,
        anchorNode: sel.rawNode || null,
        layer: layers.size > 1 ? 'mixta' : layers.has('analogica') ? 'analogica' : 'analitica',
        nodes: roomNodes,
        edges: roomEdges
      });
      return;
    }
    const connectedEdges = roomEdges.filter((e) => e.source_id === sel.id || e.target_id === sel.id);
    const idSet = new Set<string>([sel.id]);
    for (const e of connectedEdges) {
      idSet.add(e.source_id);
      idSet.add(e.target_id);
    }
    const sceneNodes = roomNodes.filter((n) => idSet.has(n.id));
    const layers = new Set(connectedEdges.map((e) => (e.layer === 'analogica' ? 'analogica' : 'analitica')));
    setActiveScene({
      salaId: activePuzzleSlug || 'red-global-tgp',
      title: sel.label,
      subtitle: sel.epoch || undefined,
      anchorNode: sel.rawNode || null,
      layer: layers.size > 1 ? 'mixta' : layers.has('analogica') ? 'analogica' : 'analitica',
      nodes: sceneNodes.length > 0 ? sceneNodes : sel.rawNode ? [sel.rawNode] : [],
      edges: connectedEdges
    });
  }, [activePuzzleSlug, g.selectedEntity, g.hubScopedNodes, g.hubScopedEdges]);

  const openRelationScene = useCallback(
    (relationCode: string) => {
      const code = relationCode.toUpperCase();
      const matchedEdges = g.hubScopedEdges.filter(
        (e) => String(e.relation_type || 'DERIVA_DE').toUpperCase() === code
      );
      const idSet = new Set<string>();
      for (const e of matchedEdges) {
        idSet.add(e.source_id);
        idSet.add(e.target_id);
      }
      const sceneNodes = g.hubScopedNodes.filter((n) => idSet.has(n.id));
      const layers = new Set(matchedEdges.map((e) => (e.layer === 'analogica' ? 'analogica' : 'analitica')));
      setActiveScene({
        salaId: activePuzzleSlug || 'red-global-tgp',
        title: `Vínculos · ${code}`,
        subtitle: `${matchedEdges.length} conexiones registradas en la sala actual`,
        relationCode: code,
        layer: layers.size > 1 ? 'mixta' : layers.has('analogica') ? 'analogica' : 'analitica',
        nodes: sceneNodes,
        edges: matchedEdges
      });
    },
    [activePuzzleSlug, g.hubScopedNodes, g.hubScopedEdges]
  );

  const openCategoryScene = useCallback(
    (cat: EdgeCategory) => {
      const matchedEdges = g.hubScopedEdges.filter((e) => {
        const norm = normalizeConnectorAndCategory(e.relation_type, e.layer || e.category, e.relation_label);
        return norm.category === cat;
      });
      const idSet = new Set<string>();
      for (const e of matchedEdges) {
        idSet.add(e.source_id);
        idSet.add(e.target_id);
      }
      const sceneNodes = g.hubScopedNodes.filter((n) => idSet.has(n.id));
      const meta = EDGE_CATEGORY_META[cat];
      setActiveScene({
        salaId: activePuzzleSlug || 'red-global-tgp',
        title: `Relaciones · ${meta?.shortLabel || cat}`,
        subtitle: meta?.description,
        relationCode: cat,
        layer: meta?.layer === 'analogica' ? 'analogica' : 'analitica',
        nodes: sceneNodes,
        edges: matchedEdges
      });
    },
    [activePuzzleSlug, g.hubScopedNodes, g.hubScopedEdges]
  );

  return (
    <div className="relative w-full h-screen flex overflow-hidden bg-[#1b1c20] text-[#e6e4de] select-none">
      {/* Sensores de borde para Progressive Reveal cuando las barras están ocultas */}
      {!showChrome && !cleanCanvas && !isTouchDevice && (
        <>
          <div
            onMouseEnter={handleEdgeSensorEnter}
            onMouseLeave={handleEdgeSensorLeave}
            className="fixed inset-x-0 top-0 h-4 z-40"
            aria-hidden="true"
          />
          <div
            onMouseEnter={handleEdgeSensorEnter}
            onMouseLeave={handleEdgeSensorLeave}
            className="fixed inset-y-0 left-0 w-4 z-40"
            aria-hidden="true"
          />
        </>
      )}

      {/* Botón mínimo para restaurar la interfaz cuando está activo Lienzo Limpio */}
      {cleanCanvas && (
        <button
          type="button"
          onClick={() => {
            setCleanCanvas(false);
            setChromeVisible(true);
          }}
          className="fixed top-3 left-3 z-50 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#24262c]/90 hover:bg-[#2a2d35] border border-white/15 hover:border-[#8bb4e0]/45 text-[11px] font-medium text-[#e6e4de] backdrop-blur-md shadow-lg transition cursor-pointer"
          title="Restaurar barras y controles (Esc)"
        >
          <span>⤢</span>
          <span>Mostrar controles</span>
        </button>
      )}

      {/* 1. RAIL FINO IZQUIERDO FLOTANTE CON PROGRESSIVE REVEAL */}
      <div
        onMouseEnter={handleChromeMouseEnter}
        onMouseLeave={handleChromeMouseLeave}
        className={`fixed inset-y-0 left-0 z-40 transition-[transform,opacity] duration-300 ease-out ${
          showChrome
            ? 'translate-x-0 opacity-100 pointer-events-auto'
            : '-translate-x-full opacity-0 pointer-events-none'
        }`}
      >
        <BentoViewRail
          activeMode={activeRailMode}
          onSelectMode={handleSelectRailMode}
          protagonistMargin={protagonistMargin}
          onCycleMargin={handleCycleMargin}
          isAssistantOpen={isAssistantOpen}
          onToggleAssistant={() => setIsAssistantOpen((v) => !v)}
          chromePinned={chromePinned}
          onTogglePinChrome={() => setChromePinned((v) => !v)}
          cleanCanvas={cleanCanvas}
          onToggleCleanCanvas={() => {
            setCleanCanvas((v) => !v);
            setChromeVisible(true);
          }}
          onNewSala={handleOpenNewSala}
          onGoHome={() => navigateRoute('vestibulo')}
          isSearchOpen={isSearchOpen}
          onToggleSearch={() => setIsSearchOpen((v) => !v)}
        />
      </div>

      {/* 2. COLUMNA CENTRAL: LIENZO AL 100% + BARRA SUPERIOR FLOTANTE */}
      <div className="relative flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <div
          onMouseEnter={handleChromeMouseEnter}
          onMouseLeave={handleChromeMouseLeave}
          className={`fixed top-0 right-0 z-30 transition-[transform,opacity] duration-300 ease-out ${
            showChrome
              ? 'left-[54px] translate-y-0 opacity-100 pointer-events-auto'
              : 'left-0 -translate-y-full opacity-0 pointer-events-none'
          }`}
        >
          <BentoTopDock
          viewMode={activeRailMode}
          currentHubId={g.currentHubId}
          onSelectHub={(hubId) => navigateRoute('taller', { hubId })}
          puzzles={puzzlesList}
          activePuzzleSlug={activePuzzleSlug}
          onSelectPuzzle={loadPuzzleInGrafo}
          onTogglePuzzleState={handleTogglePuzzleState}
          togglingPuzzleState={togglingPuzzleState}
          salas={g.salas}
          activeSala={activeSalaObj}
          onGoToLobby={() => navigateRoute('vestibulo')}
          onGoToSala={(slug) => navigateRoute('sala', { salaSlug: slug })}
          hubs={g.hubs}
          nodesCount={g.nodes.length}
          availableTopics={g.availableTopics}
          selectedTopics={g.selectedTopics}
          toggleTopicPill={g.toggleTopicPill}
          onClearTopics={() => g.setSelectedTopics([])}
          isTopicsMenuOpen={g.isTopicsMenuOpen}
          setIsTopicsMenuOpen={g.setIsTopicsMenuOpen}
          topicsMenuRef={g.topicsMenuRef}
          hubScopedNodesCount={g.hubScopedNodes.length}
          filteredNodesCount={g.filteredNodes.length}
          clustersCount={g.networkAnalysis.clusters.length}
          showGeoBackdrop={g.showGeoBackdrop}
          setShowGeoBackdrop={g.setShowGeoBackdrop}
          showAnaliticaLayer={g.showAnaliticaLayer}
          setShowAnaliticaLayer={g.setShowAnaliticaLayer}
          showAnalogicaLayer={g.showAnalogicaLayer}
          setShowAnalogicaLayer={g.setShowAnalogicaLayer}
          isAssistantOpen={isAssistantOpen}
          onToggleAssistant={() => setIsAssistantOpen((v) => !v)}
          focusCount={
            !isGalleryView && g.viewMode === 'dissection' && dissectionCrop.nodes.length > 0
              ? dissectionCrop.nodes.length
              : g.selectedEntity
                ? focusNodes.length
                : 0
          }
          isPresenting={isPresenting}
          onTogglePresent={() => {
            setIsPresenting((v) => {
              if (v) setPresentationFocusId(null);
              return !v;
            });
          }}
          grafoTheme={grafoTheme}
          onSelectGrafoTheme={setGrafoTheme}
          grafoScale={grafoScale}
          onSelectGrafoScale={setGrafoScale}
          estatutoMode={g.estatutoMode}
          onSelectEstatutoMode={g.setEstatutoMode}
        />
        </div>

        {/* BARRA DE BÚSQUEDA FLOTANTE ACTIVADA POR LA LUPA DEL RAIL (Ctrl+K) */}
        {isSearchOpen && (() => {
          const q = quickSearchQuery.trim().toLowerCase();
          const sourceNodes = activePuzzleSlug ? activePuzzleNodes : g.nodes;
          const matchedNodes = q
            ? sourceNodes
                .filter(
                  (n) =>
                    n.label.toLowerCase().includes(q) ||
                    (n.summary || '').toLowerCase().includes(q) ||
                    (n.epoch || '').toLowerCase().includes(q)
                )
                .slice(0, 8)
            : sourceNodes.slice(0, 6);
          const matchedPuzzles = q
            ? puzzlesList
                .filter((p) => (p.titulo || p.slug).toLowerCase().includes(q))
                .slice(0, 4)
            : puzzlesList.slice(0, 3);
          return (
            <div
              data-grafo-surface="popover"
              className="fixed top-14 left-[68px] z-50 w-[min(420px,calc(100vw-84px))] rounded-2xl bg-[#1E1F20]/96 border border-white/15 shadow-2xl backdrop-blur-xl overflow-hidden"
            >
              <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-white/10">
                <svg className="w-4 h-4 text-[#9AA0A6] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" strokeLinecap="round" />
                </svg>
                <input
                  type="text"
                  autoFocus
                  value={quickSearchQuery}
                  onChange={(e) => setQuickSearchQuery(e.target.value)}
                  placeholder="Buscar autor, concepto o sala..."
                  className="flex-1 bg-transparent text-sm text-white placeholder-[#9AA0A6] outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setIsSearchOpen(false);
                    setQuickSearchQuery('');
                  }}
                  className="px-2 py-0.5 rounded-lg text-[11px] text-[#9AA0A6] hover:text-white cursor-pointer"
                >
                  Esc
                </button>
              </div>
              <div className="max-h-80 overflow-y-auto p-2 space-y-2">
                {matchedPuzzles.length > 0 && (
                  <div>
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9AA0A6]">
                      Salas temáticas
                    </div>
                    {matchedPuzzles.map((p) => (
                      <button
                        key={p.slug}
                        type="button"
                        onClick={() => {
                          loadPuzzleInGrafo(p.slug);
                          setIsSearchOpen(false);
                          setQuickSearchQuery('');
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-white/[0.08] text-xs text-[#E3E3E3] flex items-center justify-between cursor-pointer transition"
                      >
                        <span className="truncate font-medium">{p.titulo || p.slug}</span>
                        <span className="text-[10px] text-[#9AA0A6] shrink-0 ml-2">Sala →</span>
                      </button>
                    ))}
                  </div>
                )}
                <div>
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9AA0A6]">
                    Entidades ({matchedNodes.length})
                  </div>
                  {matchedNodes.length === 0 ? (
                    <div className="px-2.5 py-3 text-xs text-[#9AA0A6]">Sin resultados para «{quickSearchQuery}»</div>
                  ) : (
                    matchedNodes.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          selectNodeToDetail(n);
                          setIsSearchOpen(false);
                          setQuickSearchQuery('');
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-white/[0.08] text-xs text-[#E3E3E3] flex items-center justify-between gap-2 cursor-pointer transition"
                      >
                        <span className="truncate font-medium">{n.label}</span>
                        <span className="text-[10px] text-[#9AA0A6] shrink-0">{n.epoch || n.type}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        {/* ÁREA DE TRABAJO AL 100% (las fichas flotan sin aplastar el grafo) */}
        <div
          className="relative flex-1 flex min-h-0 overflow-hidden bg-[#1b1c20] transition-all duration-300"
          style={{ padding: !cleanCanvas && protagonistMargin > 0 ? `${protagonistMargin}px` : '0px' }}
        >
          {/* FLOATING PEEK SHEET DE FICHA DE ENTIDAD (despegada con glassmorphism y click-outside) */}
          {g.selectedEntity && (isGalleryView || g.viewMode !== 'dissection' || openFullBleedDirectly) && (
            <div className="absolute top-14 right-4 bottom-4 z-30 w-[calc(100%-2rem)] sm:w-[390px] lg:w-[410px] pointer-events-auto">
              <BentoNodeDetailPanel
                selectedEntity={g.selectedEntity}
                nodes={activePuzzleSlug ? activePuzzleNodes : g.nodes}
                edges={activePuzzleSlug ? activePuzzleEdges : g.edges}
                selectedTopics={g.selectedTopics}
                toggleTopicPill={g.toggleTopicPill}
                selectedMetrics={g.selectedMetrics}
                selectedCityInfo={g.selectedCityInfo}
                selectedNodeTopics={g.selectedNodeTopics}
                selectedPhotos={g.selectedPhotos}
                activeCarouselIdx={g.activeCarouselIdx}
                setActiveCarouselIdx={g.setActiveCarouselIdx}
                currentHubId={g.effectiveHubId}
                ecosystemLinks={detailEcoLinks}
                initialExpanded={openFullBleedDirectly}
                onClose={() => {
                  setOpenFullBleedDirectly(false);
                  g.setSelectedEntity(null);
                }}
                onSelectNodeById={(nodeId) => {
                  const sourceList = activePuzzleSlug ? activePuzzleNodes : g.nodes;
                  const found = sourceList.find((n) => n.id === nodeId);
                  if (found) selectNodeToDetail(found, openFullBleedDirectly);
                }}
                onRunSomaPrompt={handleRunSoma}
                onOpenScene={openNodeScene}
                onPromoteNode={(nodeId) => g.promoteEntity('node', nodeId)}
              />
            </div>
          )}

          {/* MARCO PROTAGONISTA (GRAFO / JERARQUÍA / CYTOSCAPE / MAPA / GALERÍA) */}
          <main
            className={`flex-1 relative h-full min-w-0 overflow-hidden ${
              !isGalleryView && g.viewMode !== 'map' ? 'bg-[#0b0c10]' : 'bg-[#18191B]'
            } ${
              protagonistMargin > 0
                ? 'rounded-2xl border border-white/[0.08] shadow-2xl'
                : ''
            }`}
          >
            {grafoTheme === 'dark' && !isGalleryView && g.viewMode !== 'map' && (
              <HubAmbientBackdrop
                tema={activePuzzleSlug || activeHubObj?.title || activeSalaObj?.slug || 'gnosticismo'}
                collectionImages={ambientCollectionImages}
                blurOnly={g.viewMode === 'timeline'}
                dimmed={g.viewMode === 'dissection' || g.viewMode === 'sigma'}
                showAttributionPill={false}
                className="absolute inset-0 z-0"
              />
            )}
            {isGalleryView ? (
              <BentoGalleryEmbedded
                hubs={g.filteredHubs}
                nodes={g.filteredNodes}
                edges={g.filteredEdges}
                puzzleSlug={activePuzzleSlug}
                onSelectNode={selectNodeToDetail}
              />
            ) : (
              <>
                {/* LEYENDA Y CONTROLES INFERIORES DISCRETOS */}
                {g.viewMode !== 'map' && g.viewMode !== 'cytoscape' && g.viewMode !== 'orbital' && g.viewMode !== 'sigma' && g.viewMode !== 'dissection' && (
                  <BentoBottomDock
                    viewMode={g.viewMode}
                    mindmapSubLayout={g.mindmapSubLayout}
                    setMindmapSubLayout={g.setMindmapSubLayout}
                    onCenterView={() => g.handleCenter(400)}
                    clustersCount={g.networkAnalysis.clusters.length}
                    showClusterHulls={g.showClusterHulls}
                    setShowClusterHulls={g.setShowClusterHulls}
                    showAnaliticaLayer={g.showAnaliticaLayer}
                    setShowAnaliticaLayer={g.setShowAnaliticaLayer}
                    showAnalogicaLayer={g.showAnalogicaLayer}
                    setShowAnalogicaLayer={g.setShowAnalogicaLayer}
                    categoryFilter={g.categoryFilter}
                    setCategoryFilter={g.setCategoryFilter}
                    selectedRelationType={g.selectedRelationType}
                    setSelectedRelationType={g.setSelectedRelationType}
                    isRelationsMenuOpen={g.isRelationsMenuOpen}
                    setIsRelationsMenuOpen={g.setIsRelationsMenuOpen}
                    relationsMenuRef={g.relationsMenuRef}
                    showTimeFilter={g.showTimeFilter}
                    setShowTimeFilter={g.setShowTimeFilter}
                    timeMinYear={g.timeMinYear}
                    timeMaxYear={g.timeMaxYear}
                    isFiltersMenuOpen={g.isFiltersMenuOpen}
                    setIsFiltersMenuOpen={g.setIsFiltersMenuOpen}
                    roomFilters={g.roomFilters}
                    setRoomFilters={g.setRoomFilters}
                    dynamicRoomFacets={g.dynamicRoomFacets}
                    activeRoomFiltersCount={g.activeRoomFiltersCount}
                    isolatedCount={g.isolatedNodeIds?.length || 0}
                    onClearRoomFilters={g.clearRoomFilters}
                    onOpenRelationScene={openRelationScene}
                    onOpenCategoryScene={openCategoryScene}
                  />
                )}

                {/* BARRA FLOTANTE DE CONTROL TEMPORAL */}
                {g.viewMode !== 'map' && g.viewMode !== 'dissection' && g.showTimeFilter && (
                  <BentoTimeFilterBar
                    timeMinYear={g.timeMinYear}
                    setTimeMinYear={g.setTimeMinYear}
                    timeMaxYear={g.timeMaxYear}
                    setTimeMaxYear={g.setTimeMaxYear}
                  />
                )}

                {g.viewMode === 'orbital' ? (
                  <BentoOrbital3DView
                    hubs={g.filteredHubs}
                    nodes={g.filteredNodes}
                    edges={g.filteredEdges}
                    onSelectNodeExternal={selectNodeToDetail}
                    externalFocusNodeId={presentationFocusId}
                    grafoTheme={grafoTheme}
                  />
                ) : g.viewMode === 'sigma' ? (
                  <BentoSigmaMetricsView
                    hubs={g.filteredHubs}
                    nodes={g.filteredNodes}
                    edges={g.filteredEdges}
                    onSelectNodeExternal={selectNodeToDetail}
                    externalFocusNodeId={presentationFocusId}
                  />
                ) : g.viewMode === 'dissection' ? (
                  <BentoDissectionView
                    nodes={activePuzzleSlug ? activePuzzleNodes : g.hubScopedNodes}
                    edges={activePuzzleSlug ? activePuzzleEdges : g.edges}
                    catalogNodes={g.nodes}
                    activePuzzleSlug={activePuzzleSlug}
                    activePuzzleEstado={activePuzzleMeta?.estado || null}
                    initialPivotNodeId={g.selectedEntity?.id || null}
                    onOpenFullCard={(node) => selectNodeToDetail(node, true)}
                    onRefreshGraph={
                      activePuzzleSlug
                        ? () => {
                            loadPuzzleInGrafo(activePuzzleSlug);
                            refreshPuzzlesList();
                          }
                        : g.reloadGraph
                    }
                    onCropSelectionChange={setDissectionCrop}
                    onAnalyzeCropWithFlash={(sel) => {
                      setDissectionCrop(sel);
                      setIsAssistantOpen(true);
                    }}
                  />
                ) : g.viewMode === 'cytoscape' ? (
                  <BentoCytoscapeView
                    nodes={g.filteredNodes}
                    edges={g.filteredEdges}
                    showAnaliticaLayer={g.showAnaliticaLayer}
                    setShowAnaliticaLayer={g.setShowAnaliticaLayer}
                    showAnalogicaLayer={g.showAnalogicaLayer}
                    setShowAnalogicaLayer={g.setShowAnalogicaLayer}
                    currentHubId={g.effectiveHubId}
                    onRefreshGraph={activePuzzleSlug ? () => loadPuzzleInGrafo(activePuzzleSlug) : g.reloadGraph}
                    onSelectNode={selectNodeToDetail}
                    onPromoteEntity={g.promoteEntity}
                  />
                ) : g.viewMode === 'map' ? (
                  <BentoLeafletMap
                    hubs={g.filteredHubs}
                    nodes={g.filteredNodes}
                    edges={g.filteredEdges}
                    currentHubId={g.effectiveHubId}
                    selectedEntity={g.selectedEntity}
                    nodeMetrics={g.networkAnalysis.nodeMetrics}
                    onSelectEntity={(entity) => {
                      g.setSelectedEntity(entity);
                      g.setActiveCarouselIdx(0);
                    }}
                  />
                ) : (
                  <>
                    <BentoZoomControls
                      onZoomIn={g.handleZoomIn}
                      onZoomOut={g.handleZoomOut}
                      onCenter={g.handleCenter}
                    />

                    <BentoEdgePopover hoveredEdge={g.hoveredEdge} />

                    {/* HOVER PREVIEW CARD MINIMALISTA (foto + título + 1 línea antes de abrir la ficha) */}
                    {g.hoveredNodeId && g.selectedEntity?.id !== g.hoveredNodeId && (() => {
                      const hoveredNode = g.visualNodes.find((vn) => vn.id === g.hoveredNodeId);
                      if (!hoveredNode) return null;
                      const hImg = hoveredNode.rawNode?.primary_image_url || '';
                      return (
                        <div className="pointer-events-none absolute left-5 bottom-16 z-30 w-[264px] rounded-2xl bg-[#1b1c20]/90 backdrop-blur-xl border border-white/12 shadow-[0_18px_45px_rgba(0,0,0,0.55)] p-3 flex items-center gap-3 transition-all duration-200">
                          {hImg ? (
                            <img
                              src={hImg}
                              alt=""
                              className="w-12 h-14 rounded-lg object-cover object-top shrink-0 border border-white/10"
                            />
                          ) : (
                            <div className="w-12 h-14 rounded-lg bg-[#24262c] border border-white/10 flex items-center justify-center font-gloock text-sm text-white/30 shrink-0">
                              {hoveredNode.label.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="font-gloock text-sm text-[#f5f3ee] truncate">
                              {hoveredNode.label}
                            </div>
                            <p className="font-inter text-[11px] text-[#9fa4ae] line-clamp-1">
                              {hoveredNode.summary || hoveredNode.epoch || hoveredNode.type}
                            </p>
                          </div>
                        </div>
                      );
                    })()}

                    {/* ESTADO VACÍO CLARO SI UNA COMBINACIÓN DE FILTROS DEJA 0 NODOS VISIBLES */}
                    {g.filteredNodes.length === 0 && g.hubScopedNodes.length > 0 && (
                      <div className="absolute inset-0 z-20 flex items-center justify-center p-6 pointer-events-none">
                        <div
                          data-grafo-surface="popover"
                          className="pointer-events-auto max-w-sm w-full rounded-2xl bg-[#1b1c20]/94 border border-white/14 p-6 text-center shadow-2xl backdrop-blur-xl space-y-3"
                        >
                          <div className="font-gloock text-xl text-[#f5f3ee]">
                            Sin nodos visibles con estos filtros
                          </div>
                          <p className="text-xs text-[#9fa4ae] leading-relaxed">
                            La combinación actual de filtros dejó 0 fichas en esta sala. Limpiá los filtros para volver a ver la constelación completa.
                          </p>
                          <button
                            type="button"
                            onClick={g.clearRoomFilters}
                            className="px-4 py-2 rounded-full bg-[#B3D9FF] hover:bg-[#96CAFF] text-[#0C2340] text-xs font-semibold cursor-pointer transition"
                          >
                            Limpiar filtros
                          </button>
                        </div>
                      </div>
                    )}

                    <svg
                      ref={g.svgRef}
                      onClick={(ev) => {
                        if (ev.target === g.svgRef.current) {
                          if (g.selectedEntity) g.setSelectedEntity(null);
                          if (g.focusedEdgeId) g.setFocusedEdgeId(null);
                        }
                      }}
                      className="relative z-10 w-full h-full cursor-grab active:cursor-grabbing transition-colors duration-500"
                      style={{
                        backgroundColor: 'transparent',
                        backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 1px)',
                        backgroundSize: '26px 26px'
                      }}
                    >
                      <g ref={g.gRef}>
                        <BentoGraphEdgesLayer
                          clusterHulls={g.clusterHulls}
                          viewMode={g.viewMode}
                          timelineDecades={g.timelineDecades}
                          visualEdges={g.visualEdges}
                          categoryFilter={g.categoryFilter}
                          edgeWeightScale={g.edgeWeightScale}
                          hoveredEdge={g.hoveredEdge}
                          setHoveredEdge={g.setHoveredEdge}
                          showTimeFilter={g.showTimeFilter}
                          nodeYearMap={g.nodeYearMap}
                          isLODMode={g.isLODMode}
                          svgRef={g.svgRef}
                          hideEdgeLabelsAtRest={g.roomFilters.hideEdgeLabelsAtRest}
                          selectionBehavior={g.roomFilters.selectionBehavior}
                          focusConnectedIds={g.focusConnectedIds}
                          focusedEdgeId={g.focusedEdgeId}
                          onClickEdge={(edge) => {
                            const id = edge.rawEdge?.id || edge.id;
                            g.setFocusedEdgeId((prev) => (prev === id ? null : id));
                            g.setSelectedEntity(null);
                          }}
                        />

                        <BentoGraphNodesLayer
                          visualNodes={g.visualNodes}
                          clusterContainers={g.clusterContainers}
                          viewMode={g.viewMode}
                          zoomScale={g.zoomScale}
                          selectedEntity={g.selectedEntity}
                          hoveredNodeId={g.hoveredNodeId}
                          focusConnectedIds={g.focusConnectedIds}
                          selectionBehavior={g.roomFilters.selectionBehavior}
                          networkAnalysis={g.networkAnalysis}
                          nodeYearMap={g.nodeYearMap}
                          isLODMode={g.isLODMode}
                          onSelectNode={(vn) => {
                            g.setFocusedEdgeId(null);
                            g.setSelectedEntity(vn);
                            g.setActiveCarouselIdx(0);
                            if (vn.type === 'hub') g.setGeoFocusHubId(vn.id);
                          }}
                          onHoverNode={g.setHoveredNodeId}
                          onToggleCollapse={g.toggleCollapse}
                        />
                      </g>
                    </svg>
                  </>
                )}
                {/* MODO PRESENTACIÓN AUDIOVISUAL (2 CAPAS: FONDO VIVO + GSAP + CARA A CARA + SEGUNDA PANTALLA) */}
                <BentoPresentationOverlay
                  isOpen={isPresenting}
                  onClose={() => {
                    setIsPresenting(false);
                    setInitialVersus(false);
                    setPresentationFocusId(null);
                  }}
                  hubTitle={activeHubTitle}
                  nodes={g.filteredNodes}
                  edges={g.filteredEdges}
                  selectedNodeId={g.selectedEntity?.id || null}
                  initialOnlyVersus={initialVersus}
                  onFocusNode={(node) => {
                    setPresentationFocusId(node.id);
                    if (g.viewMode === 'map') {
                      selectNodeToDetail(node);
                    }
                  }}
                />
                {/* PANEL CINEMÁTICO "ESCENA" (HASTA 5 CARTAS CRONOLÓGICAS + HILO COMÚN SIN IA) */}
                <BentoSceneOverlay
                  isOpen={Boolean(activeScene)}
                  scene={activeScene}
                  onClose={() => setActiveScene(null)}
                  onIsolateGroup={(ids) => {
                    g.setIsolatedNodeIds(ids);
                    g.setFocusedEdgeId(null);
                  }}
                  onSelectNode={(node) => {
                    setActiveScene(null);
                    selectNodeToDetail(node);
                  }}
                />
              </>
            )}
          </main>
        </div>
      </div>

      {/* 3. SIDEBAR DERECHO ESTILO GEMINI APP (RETRÁCTIL, CERRADO POR DEFECTO) */}
      <BentoSmartAssistantDrawer
        isOpen={isAssistantOpen}
        onClose={() => setIsAssistantOpen(false)}
        focusNodes={focusNodes}
        focusEdges={focusEdges}
        hubTitle={activeHubTitle}
        currentHubId={g.currentHubId}
        isDissectionCrop={!isGalleryView && g.viewMode === 'dissection' && dissectionCrop.nodes.length > 0}
        onRunSomaPrompt={handleRunSoma}
      />
    </div>
  );
};

export default BentoGraphCanvas;
