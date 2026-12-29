import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MarkerType,
  type Node as RfNode,
  type Edge as RfEdge
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

interface RoomItem {
  slug: string;
  titulo: string;
  estado: string;
  dominio: string | null;
}

interface RaseroNode {
  id: string;
  slug: string;
  label: string;
  type: string;
  subtipo_entidad?: string | null;
  wikidata_qid?: string | null;
  summary: string;
  epoch?: string | null;
  year_start?: number | null;
  year_end?: number | null;
  region?: string | null;
  city_name?: string | null;
  dominio?: string | null;
  capa_editorial?: string;
  estatuto_grafo: 'canonico' | 'semilla_chat' | string;
  degree: number;
  roomCount: number;
  rooms: string[];
  metadata?: Record<string, any>;
}

interface RaseroEdge {
  id: string;
  source_id: string;
  target_id: string;
  layer: string;
  relation_type: string;
  sub_arista?: string | null;
  relation_label: string;
  nivel_certeza: string;
  fuente: string;
  evidence_note?: string;
  estatuto_grafo: string;
  metadata?: Record<string, any>;
}

type RaseroTheme = 'grafito' | 'dia';
type EstatutoFilter = 'canonico' | 'todos' | 'semilla_chat';
type PresetId =
  | 'ficha_educativa'
  | 'tesina_dossier'
  | 'capitulo_ebook'
  | 'guion_3_actos'
  | 'radar_puentes';

const FUNCION_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'evidencia_material', label: 'Evidencia material' },
  { id: 'recepcion_y_mentalidades', label: 'Recepción y mentalidades' },
  { id: 'bisagra_genealogica', label: 'Bisagra genealógica' },
  { id: 'controversia_critica', label: 'Controversia crítica' },
  { id: 'contexto_filologico', label: 'Contexto filológico' }
];

const PRESET_OPTIONS: Array<{ id: PresetId; icon: string; label: string; desc: string }> = [
  {
    id: 'ficha_educativa',
    icon: '🎓',
    label: 'Ficha Educativa',
    desc: 'Tiempo/espacio, materia, contraste crítico y 2 consignas de aula'
  },
  {
    id: 'tesina_dossier',
    icon: '📜',
    label: 'Tesina / Dossier',
    desc: 'Tesis articuladora, genealogía literal, controversias y fuentes'
  },
  {
    id: 'capitulo_ebook',
    icon: '📖',
    label: 'Capítulo Ebook',
    desc: 'Markdown limpio listo para Typst/Pandoc con evidencia vs. recepción'
  },
  {
    id: 'guion_3_actos',
    icon: '🎬',
    label: 'Guion 3 Actos',
    desc: 'Gancho mentalidades → giro material verificable → cierre de sentido'
  },
  {
    id: 'radar_puentes',
    icon: '📡',
    label: 'Radar de Puentes',
    desc: 'Nodos bisagra entre salas, semillas del Vivero y huecos a verificar'
  }
];

const THEME_STORAGE_KEY = 'tgp-rasero-theme';

function formatYear(y?: number | null): string {
  if (typeof y !== 'number' || !Number.isFinite(y)) return 's/f';
  return y < 0 ? `${Math.abs(y)} a. C.` : String(y);
}

export const RaseroStudioPanel: React.FC = () => {
  const [theme, setTheme] = useState<RaseroTheme>(() => {
    if (typeof window === 'undefined') return 'grafito';
    try {
      return window.localStorage.getItem(THEME_STORAGE_KEY) === 'dia' ? 'dia' : 'grafito';
    } catch {
      return 'grafito';
    }
  });

  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [selectedSalas, setSelectedSalas] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    const params = new URLSearchParams(window.location.search);
    const s = (params.get('sala') || params.get('puzzle') || '').trim().toLowerCase();
    return s ? [s] : [];
  });

  const [estatuto, setEstatuto] = useState<EstatutoFilter>(() => {
    if (typeof window === 'undefined') return 'canonico';
    const raw = (new URLSearchParams(window.location.search).get('estatuto') || '').trim().toLowerCase();
    if (raw === 'todos' || raw === 'semilla_chat' || raw === 'canonico') return raw;
    return 'canonico';
  });
  const [minDegree, setMinDegree] = useState<number>(0);
  const [soloPuentes, setSoloPuentes] = useState<boolean>(false);
  const [selectedFunciones, setSelectedFunciones] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'peso' | 'cronologico'>('peso');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'tarjetas' | 'espinazo'>('tarjetas');

  const [nodes, setNodes] = useState<RaseroNode[]>([]);
  const [edges, setEdges] = useState<RaseroEdge[]>([]);
  const [loadingQuery, setLoadingQuery] = useState<boolean>(false);
  const [queryError, setQueryError] = useState<string | null>(null);

  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());

  const [preset, setPreset] = useState<PresetId>('ficha_educativa');
  const [instruccionExtra, setInstruccionExtra] = useState<string>('');
  const [generating, setGenerating] = useState<boolean>(false);
  const [savingDraft, setSavingDraft] = useState<boolean>(false);
  const [markdownOut, setMarkdownOut] = useState<string>('');
  const [genStats, setGenStats] = useState<{ nodesUsed: number; edgesUsed: number; preset: string } | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ kind: 'ok' | 'err' | 'info'; text: string } | null>(null);

  const isDia = theme === 'dia';

  const toggleTheme = () => {
    setTheme((prev) => {
      const next: RaseroTheme = prev === 'grafito' ? 'dia' : 'grafito';
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {}
      return next;
    });
  };

  const runQuery = useCallback(async () => {
    setLoadingQuery(true);
    setQueryError(null);
    try {
      const res = await fetch('/api/v1/rasero-studio', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'query',
          salas: selectedSalas,
          estatuto,
          funcionesEditorial: selectedFunciones,
          minDegree,
          soloPuentes
        })
      });
      const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setQueryError(data?.error || `Error HTTP ${res.status}`);
        return;
      }
      setRooms(Array.isArray(data.rooms) ? data.rooms : []);
      const nextNodes: RaseroNode[] = Array.isArray(data.nodes) ? data.nodes : [];
      const nextEdges: RaseroEdge[] = Array.isArray(data.edges) ? data.edges : [];
      setNodes(nextNodes);
      setEdges(nextEdges);

      // Conservar solo tildes de nodos que siguen visibles
      const visibleSet = new Set(nextNodes.map((n) => n.id));
      setCheckedIds((prev) => {
        const next = new Set<string>();
        prev.forEach((id) => {
          if (visibleSet.has(id)) next.add(id);
        });
        return next;
      });
    } catch (err: any) {
      setQueryError(err?.message || 'Error de red consultando el Rasero.');
    } finally {
      setLoadingQuery(false);
    }
  }, [selectedSalas, estatuto, selectedFunciones, minDegree, soloPuentes]);

  useEffect(() => {
    void runQuery();
  }, [runQuery]);

  const sortedNodes = useMemo(() => {
    const copy = [...nodes];
    if (sortBy === 'peso') {
      copy.sort((a, b) => b.degree - a.degree || b.roomCount - a.roomCount || a.label.localeCompare(b.label, 'es'));
    } else {
      copy.sort((a, b) => {
        const ay = typeof a.year_start === 'number' ? a.year_start : 99999;
        const by = typeof b.year_start === 'number' ? b.year_start : 99999;
        return ay - by || a.label.localeCompare(b.label, 'es');
      });
    }
    return copy;
  }, [nodes, sortBy]);

  const labelById = useMemo(() => new Map(nodes.map((n) => [n.id, n.label])), [nodes]);

  const outgoingByNode = useMemo(() => {
    const map = new Map<string, RaseroEdge[]>();
    for (const e of edges) {
      const arr = map.get(e.source_id) || [];
      arr.push(e);
      map.set(e.source_id, arr);
    }
    return map;
  }, [edges]);

  const selectedNodesList = useMemo(
    () => sortedNodes.filter((n) => checkedIds.has(n.id)),
    [sortedNodes, checkedIds]
  );

  const selectedEdgesList = useMemo(
    () => edges.filter((e) => checkedIds.has(e.source_id) && checkedIds.has(e.target_id)),
    [edges, checkedIds]
  );

  // Espinazo causal (React Flow solo lectura sobre los nodos tildados)
  const { rfNodes, rfEdges } = useMemo(() => {
    const ordered = [...selectedNodesList].sort((a, b) => {
      const ay = typeof a.year_start === 'number' ? a.year_start : 99999;
      const by = typeof b.year_start === 'number' ? b.year_start : 99999;
      return ay - by || b.degree - a.degree;
    });

    const rows = ordered.length > 8 ? 3 : ordered.length > 4 ? 2 : 1;
    const colGap = 270;
    const rowGap = 135;

    const builtNodes: RfNode[] = ordered.map((n, idx) => {
      const col = Math.floor(idx / rows);
      const row = idx % rows;
      return {
        id: n.id,
        position: { x: col * colGap + 24, y: row * rowGap + 28 },
        data: {
          label: (
            <div className="text-left space-y-1">
              <div
                className="font-['Inter',sans-serif] text-[10px] uppercase tracking-wider"
                style={{ color: isDia ? '#1F5144' : '#8BB4E0' }}
              >
                {formatYear(n.year_start)} · {n.degree} vínc.
              </div>
              <div
                className="font-['Plus_Jakarta_Sans',sans-serif] text-xs font-semibold leading-snug"
                style={{ color: isDia ? '#1B2420' : '#F2F0EA' }}
              >
                {n.label}
              </div>
            </div>
          )
        },
        style: {
          width: 224,
          borderRadius: 14,
          padding: '10px 12px',
          background: isDia ? '#FAF8F4' : '#252B33',
          border:
            n.estatuto_grafo === 'semilla_chat'
              ? `1.5px dashed ${isDia ? '#2C6248' : '#7AD4B9'}`
              : `1px solid ${isDia ? '#D2CCC0' : 'rgba(255,255,255,0.14)'}`,
          boxShadow: isDia ? '0 4px 14px rgba(27,36,32,0.06)' : '0 8px 24px rgba(0,0,0,0.32)'
        }
      };
    });

    const builtEdges: RfEdge[] = selectedEdgesList.map((e) => ({
      id: e.id,
      source: e.source_id,
      target: e.target_id,
      label: e.relation_label || e.relation_type,
      animated: false,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: isDia ? '#1F5144' : '#8BB4E0'
      },
      style: {
        stroke: isDia ? '#1F5144' : '#8BB4E0',
        strokeWidth: 1.5,
        strokeDasharray: e.layer === 'analogica' ? '5 4' : undefined
      },
      labelStyle: {
        fontSize: 10,
        fontFamily: 'Inter, sans-serif',
        fill: isDia ? '#1B2420' : '#DCE4EE'
      },
      labelBgStyle: {
        fill: isDia ? '#F3EFE6' : '#1B1F24',
        fillOpacity: 0.92
      },
      labelBgPadding: [6, 3] as [number, number],
      labelBgBorderRadius: 6
    }));

    return { rfNodes: builtNodes, rfEdges: builtEdges };
  }, [selectedNodesList, selectedEdgesList, isDia]);

  const toggleNodeCheck = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setCheckedIds(new Set(sortedNodes.map((n) => n.id)));
  };

  const clearSelection = () => {
    setCheckedIds(new Set());
  };

  const toggleFuncion = (fnId: string) => {
    setSelectedFunciones((prev) =>
      prev.includes(fnId) ? prev.filter((x) => x !== fnId) : [...prev, fnId]
    );
  };

  const handleAddSala = (slug: string) => {
    if (!slug) {
      setSelectedSalas([]);
      return;
    }
    setSelectedSalas((prev) => (prev.includes(slug) ? prev : [...prev, slug]));
  };

  const handleRemoveSala = (slug: string) => {
    setSelectedSalas((prev) => prev.filter((s) => s !== slug));
  };

  const handleGenerate = async () => {
    if (selectedNodesList.length === 0) {
      setStatusBanner({
        kind: 'err',
        text: 'Tildá al menos 1 nodo en el canasto antes de generar el borrador.'
      });
      return;
    }
    setGenerating(true);
    setStatusBanner(null);
    try {
      const res = await fetch('/api/v1/rasero-studio', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'generate',
          preset,
          instruccionExtra,
          nodes: selectedNodesList.slice(0, 35),
          edges: selectedEdgesList
        })
      });
      const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setStatusBanner({ kind: 'err', text: data?.error || `Error HTTP ${res.status}` });
        return;
      }
      setMarkdownOut(data.markdown || '');
      setGenStats(data.stats || null);
      setStatusBanner({
        kind: 'ok',
        text: `Borrador generado (${data.stats?.nodesUsed || selectedNodesList.length} entidades · ${data.stats?.edgesUsed || 0} vínculos).`
      });
    } catch (err: any) {
      setStatusBanner({ kind: 'err', text: err?.message || 'Error de red al generar borrador.' });
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!markdownOut) return;
    try {
      await navigator.clipboard.writeText(markdownOut);
      setStatusBanner({ kind: 'info', text: 'Markdown copiado al portapapeles.' });
    } catch {
      const ta = document.createElement('textarea');
      ta.value = markdownOut;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setStatusBanner({ kind: 'info', text: 'Markdown copiado al portapapeles.' });
    }
  };

  const handleDownloadMd = () => {
    if (!markdownOut) return;
    const blob = new Blob([markdownOut], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tgp-rasero-${preset}-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveToVault = async () => {
    if (!markdownOut) return;
    setSavingDraft(true);
    setStatusBanner(null);
    try {
      const res = await fetch('/api/v1/rasero-studio', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_draft',
          preset,
          markdown: markdownOut,
          salas: selectedSalas,
          slugs: selectedNodesList.map((n) => n.slug)
        })
      });
      const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setStatusBanner({ kind: 'err', text: data?.error || `Error HTTP ${res.status}` });
        return;
      }
      setStatusBanner({
        kind: 'ok',
        text: `Borrador guardado en archivo privado.`
      });
    } catch (err: any) {
      setStatusBanner({ kind: 'err', text: err?.message || 'No se pudo guardar el borrador.' });
    } finally {
      setSavingDraft(false);
    }
  };

  // Paleta Material You calma: Grafito/Celeste + verde tranquilo de green.app vs Día pergamino/botánico
  const surfaceBg = isDia ? 'bg-[#F3EFE6] text-[#1B2420]' : 'bg-[#1B1F24] text-[#ECEAE4]';
  const cardBg = isDia
    ? 'bg-[#FAF8F4] border-[#DCD6C9]'
    : 'bg-[#232830] border-white/[0.09]';
  const subSurfaceBg = isDia
    ? 'bg-[#EFECE3] border-[#D8D2C5]'
    : 'bg-[#1D2229] border-white/[0.08]';
  const mutedText = isDia ? 'text-[#5A6560]' : 'text-[#A3ABB7]';
  const strongText = isDia ? 'text-[#18211D]' : 'text-[#F5F3EE]';
  const accentText = isDia ? 'text-[#1F5144]' : 'text-[#8BB4E0]';
  const primaryBtn = isDia
    ? 'bg-[#1F5144] hover:bg-[#173F35] text-[#FAF8F4]'
    : 'bg-[#B8D6F7] hover:bg-[#CFE4FC] text-[#0F243D]';
  const subtleBtn = isDia
    ? 'bg-[#EFECE3] hover:bg-[#E4DFD3] border-[#D5CFC2] text-[#1B2420]'
    : 'bg-[#2A303A] hover:bg-[#323945] border-white/[0.11] text-[#E6E4DE]';
  const activeSeg = isDia
    ? 'bg-[#1F5144] text-[#FAF8F4] font-semibold'
    : 'bg-[#B8D6F7] text-[#0F243D] font-semibold';
  const idleSeg = isDia
    ? 'text-[#55615B] hover:text-[#1B2420]'
    : 'text-[#A3ABB7] hover:text-[#F5F3EE]';

  return (
    <div className={`min-h-screen transition-colors duration-200 ${surfaceBg} font-['Plus_Jakarta_Sans',sans-serif]`}>
      <div className="max-w-[1440px] mx-auto px-4 sm:px-7 py-6 space-y-5">
        {/* CABECERA SOBRIA */}
        <header className={`flex flex-wrap items-center justify-between gap-4 pb-4 border-b ${isDia ? 'border-[#DCD6C9]' : 'border-white/[0.09]'}`}>
          <div className="space-y-1">
            <div className={`font-['Inter',sans-serif] text-[10.5px] uppercase tracking-[0.2em] font-semibold ${accentText}`}>
              Mesa de Cosecha
            </div>
            <h1 className={`font-['Gloock',serif] text-2xl sm:text-3xl tracking-tight ${strongText}`}>
              Rasero Editorial
            </h1>
            <p className={`text-xs sm:text-sm ${mutedText}`}>
              Filtrá entidades por sala, revisá su espinazo de vínculos y redactá borradores editoriales.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${subtleBtn}`}
              title="Alternar entre modo Grafito y modo Día"
            >
              <span aria-hidden="true">{isDia ? '☀' : '◐'}</span>
              <span>{isDia ? 'Día' : 'Grafito'}</span>
            </button>
            <a
              href="https://grafo.thegreatpuzzleproject.com/"
              className={`px-3.5 py-2 rounded-lg border text-xs font-medium no-underline transition-colors ${subtleBtn}`}
            >
              Ver en Grafo ↗
            </a>
          </div>
        </header>

        {/* BARRA DE RASERO DESPEJADA */}
        <section className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
          <div className="flex flex-wrap items-center gap-3">
            {/* Selector de Salas */}
            <div className="flex items-center gap-2">
              <label className={`font-['Inter',sans-serif] text-[11px] uppercase tracking-wider font-medium ${mutedText}`}>
                Sala
              </label>
              <select
                value=""
                onChange={(e) => handleAddSala(e.target.value)}
                aria-label="Filtrar por sala"
                className={`px-3 py-1.5 rounded-lg border text-xs outline-none cursor-pointer max-w-[260px] truncate ${subSurfaceBg} ${strongText}`}
              >
                <option value="">
                  {selectedSalas.length === 0 ? 'Todas las salas' : '+ Agregar sala...'}
                </option>
                {rooms.map((r) => (
                  <option key={r.slug} value={r.slug}>
                    {r.titulo || r.slug}
                  </option>
                ))}
              </select>
            </div>

            {/* Conmutador rápido Oficial / Todo */}
            <div className={`inline-flex items-center rounded-lg border p-0.5 text-xs ${subSurfaceBg}`} role="group" aria-label="Alcance">
              {([
                { id: 'canonico', label: 'Oficial' },
                { id: 'todos', label: 'Todo' }
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setEstatuto(opt.id)}
                  className={`px-3 py-1 rounded-md cursor-pointer transition-colors ${
                    estatuto === opt.id ? activeSeg : idleSeg
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Botón desplegable Filtros ▾ */}
            <button
              type="button"
              onClick={() => setShowAdvancedFilters((v) => !v)}
              className={`ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                showAdvancedFilters || minDegree > 0 || soloPuentes || selectedFunciones.length > 0 || estatuto === 'semilla_chat'
                  ? isDia
                    ? 'bg-[#E2E9E4] border-[#1F5144]/40 text-[#1F5144]'
                    : 'bg-[#1E2E44] border-[#3B5374] text-[#A8C7FA]'
                  : subtleBtn
              }`}
            >
              <span>Filtros</span>
              <span aria-hidden="true">{showAdvancedFilters ? '▴' : '▾'}</span>
            </button>
          </div>

          {selectedSalas.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedSalas.map((slug) => {
                const roomObj = rooms.find((r) => r.slug === slug);
                return (
                  <button
                    key={slug}
                    type="button"
                    onClick={() => handleRemoveSala(slug)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                      isDia
                        ? 'bg-[#E2E9E4] border-[#BFCFC4] text-[#1F5144]'
                        : 'bg-[#1E433A] border-[#2F6658] text-[#8FD3BE]'
                    }`}
                  >
                    <span>{roomObj?.titulo || slug}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Panel desplegable de filtros avanzados */}
          {showAdvancedFilters && (
            <div className="space-y-3 pt-3 border-t border-white/[0.08]">
              <div className="flex flex-wrap items-center gap-3">
                <div className={`inline-flex items-center rounded-lg border p-0.5 text-xs ${subSurfaceBg}`} role="group" aria-label="Peso mínimo">
                  {([
                    { val: 0, label: 'Todos' },
                    { val: 2, label: '≥ 2 vínc.' },
                    { val: 4, label: '≥ 4 clave' }
                  ] as const).map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setMinDegree(opt.val)}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                        minDegree === opt.val ? activeSeg : idleSeg
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <label className={`inline-flex items-center gap-2 text-xs cursor-pointer select-none px-2.5 py-1.5 rounded-lg border ${subSurfaceBg}`}>
                  <input
                    type="checkbox"
                    checked={soloPuentes}
                    onChange={(e) => setSoloPuentes(e.target.checked)}
                    className="accent-[#8BB4E0] cursor-pointer"
                  />
                  <span>Solo puentes (≥ 2 salas)</span>
                </label>

                <button
                  type="button"
                  onClick={() => setEstatuto(estatuto === 'semilla_chat' ? 'todos' : 'semilla_chat')}
                  className={`px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                    estatuto === 'semilla_chat' ? activeSeg : `${subSurfaceBg} ${mutedText}`
                  }`}
                >
                  Solo Vivero
                </button>

                <div className={`inline-flex items-center rounded-lg border p-0.5 text-xs ml-auto ${subSurfaceBg}`} role="group" aria-label="Orden de lista">
                  <button
                    type="button"
                    onClick={() => setSortBy('peso')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      sortBy === 'peso' ? activeSeg : idleSeg
                    }`}
                  >
                    Por peso ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortBy('cronologico')}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      sortBy === 'cronologico' ? activeSeg : idleSeg
                    }`}
                  >
                    Cronológico
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`font-['Inter',sans-serif] text-[10.5px] uppercase tracking-wider mr-1 ${mutedText}`}>
                  Función:
                </span>
                {FUNCION_OPTIONS.map((fn) => {
                  const active = selectedFunciones.includes(fn.id);
                  return (
                    <button
                      key={fn.id}
                      type="button"
                      onClick={() => toggleFuncion(fn.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] border cursor-pointer transition-colors ${
                        active
                          ? isDia
                            ? 'bg-[#1F5144] border-[#1F5144] text-[#FAF8F4] font-medium'
                            : 'bg-[#1E433A] border-[#3C7E6C] text-[#9BE2CB] font-medium'
                          : `${subSurfaceBg} ${mutedText} hover:opacity-90`
                      }`}
                    >
                      {fn.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

            {/* Contador vivo del canasto */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06] font-['Inter',sans-serif] text-xs">
              <span className={`font-medium ${strongText}`}>
                Seleccionados: <strong className={accentText}>{selectedNodesList.length}</strong> entidades ·{' '}
                <strong className={accentText}>{selectedEdgesList.length}</strong> vínculos
              </span>
              <button
                type="button"
                onClick={selectAllVisible}
                disabled={sortedNodes.length === 0}
                className={`px-2.5 py-1 rounded-md border text-[11px] cursor-pointer disabled:opacity-40 ${subtleBtn}`}
              >
                Seleccionar visibles ({sortedNodes.length})
              </button>
              <button
                type="button"
                onClick={clearSelection}
                disabled={checkedIds.size === 0}
                className={`px-2.5 py-1 rounded-md border text-[11px] cursor-pointer disabled:opacity-40 ${subtleBtn}`}
              >
                Limpiar
              </button>
            </div>

          {selectedNodesList.length > 30 && (
            <div
              className={`rounded-lg px-3 py-2 text-xs border ${
                isDia
                  ? 'bg-[#F8F1E1] border-[#D8C294] text-[#6B4E1B]'
                  : 'bg-[#2C281E] border-[#78653A] text-[#E6D4A4]'
              }`}
            >
              Sugerencia editorial: seleccionaste {selectedNodesList.length} entidades. Para mayor densidad se envían hasta 35; recortar a 12–25 suele dar mejor resultado.
            </div>
          )}
        </section>

        {queryError && (
          <div className="rounded-xl px-4 py-3 border border-rose-500/40 bg-rose-950/35 text-rose-200 text-xs">
            {queryError}
          </div>
        )}

        {/* ZONA PRINCIPAL DE 2 COLUMNAS: PESCA (IZQ) + SALIDA EDITORIAL (DER) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* COLUMNA IZQUIERDA (7/12): ZONA DE PESCA */}
          <section className={`lg:col-span-7 rounded-2xl border overflow-hidden ${cardBg}`}>
            <div className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${isDia ? 'border-[#DCD6C9] bg-[#F5F1E9]' : 'border-white/[0.08] bg-[#1E232A]'}`}>
              <div className={`inline-flex items-center rounded-lg border p-0.5 text-xs ${subSurfaceBg}`}>
                <button
                  type="button"
                  onClick={() => setActiveTab('tarjetas')}
                  className={`px-3 py-1 rounded-md cursor-pointer transition-colors ${
                    activeTab === 'tarjetas' ? activeSeg : idleSeg
                  }`}
                >
                  📋 Tarjetas y Cronología
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('espinazo')}
                  className={`px-3 py-1 rounded-md cursor-pointer transition-colors ${
                    activeTab === 'espinazo' ? activeSeg : idleSeg
                  }`}
                >
                  🔗 Espinazo causal ({selectedNodesList.length})
                </button>
              </div>

              <span className={`font-['Inter',sans-serif] text-[11px] ${mutedText}`}>
                {loadingQuery ? 'Cargando entidades...' : `${sortedNodes.length} entidades · ${edges.length} vínculos`}
              </span>
            </div>

            {activeTab === 'tarjetas' ? (
              <div className="p-4 space-y-2.5 max-h-[680px] overflow-y-auto">
                {!loadingQuery && sortedNodes.length === 0 ? (
                  <div className={`py-12 text-center text-xs ${mutedText}`}>
                    No hay nodos que coincidan con esta combinación de filtros. Probá bajar el peso mínimo o cambiar de sala.
                  </div>
                ) : (
                  sortedNodes.map((n) => {
                    const checked = checkedIds.has(n.id);
                    const outs = outgoingByNode.get(n.id) || [];
                    const fnEd = n.metadata?.funcion_editorial || null;
                    const isSemilla = n.estatuto_grafo === 'semilla_chat';

                    return (
                      <label
                        key={n.id}
                        className={`block rounded-xl border p-3.5 cursor-pointer transition-colors ${
                          checked
                            ? isDia
                              ? 'bg-[#E9EFEA] border-[#1F5144]/60'
                              : 'bg-[#26303D] border-[#8BB4E0]/50'
                            : `${subSurfaceBg} hover:opacity-95`
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleNodeCheck(n.id)}
                            className="mt-1 w-4 h-4 accent-[#8BB4E0] cursor-pointer shrink-0"
                          />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h2 className={`text-sm font-semibold leading-snug ${strongText}`}>
                                {n.label}
                              </h2>
                              <div className="flex flex-wrap items-center gap-1.5 font-['Inter',sans-serif] text-[10.5px]">
                                <span className={`font-semibold ${accentText}`}>
                                  ● {n.degree} {n.degree === 1 ? 'vínculo' : 'vínculos'}
                                </span>
                                {n.roomCount > 1 && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded border ${
                                      isDia
                                        ? 'bg-[#E2E9E4] border-[#BFCFC4] text-[#1F5144]'
                                        : 'bg-[#1E433A] border-[#2F6658] text-[#8FD3BE]'
                                    }`}
                                  >
                                    Puente ({n.roomCount} salas)
                                  </span>
                                )}
                                <span
                                  className={`px-1.5 py-0.5 rounded border ${
                                    isSemilla
                                      ? 'border-sky-400/40 text-sky-300'
                                      : isDia
                                        ? 'border-[#D5CFC2] text-[#5A6560]'
                                        : 'border-white/10 text-[#9FA7B3]'
                                  }`}
                                >
                                  {isSemilla ? 'Vivero' : 'Oficial'}
                                </span>
                              </div>
                            </div>

                            <div className={`flex flex-wrap items-center gap-2 font-['Inter',sans-serif] text-[11px] ${mutedText}`}>
                              <span>{n.epoch || formatYear(n.year_start)}</span>
                              <span>·</span>
                              <span>{n.type}</span>
                              {fnEd && (
                                <>
                                  <span>·</span>
                                  <span className={isDia ? 'text-[#1F5144]' : 'text-[#8FD3BE]'}>
                                    {fnEd.replace(/_/g, ' ')}
                                  </span>
                                </>
                              )}
                            </div>

                            {n.summary && (
                              <p className={`text-xs leading-relaxed line-clamp-2 ${isDia ? 'text-[#2E3833]' : 'text-[#D3D7DE]'}`}>
                                {n.summary}
                              </p>
                            )}

                            {outs.length > 0 && (
                              <div className={`font-['Inter',sans-serif] text-[11px] truncate pt-1 ${mutedText}`}>
                                {outs.slice(0, 2).map((e, i) => (
                                  <span key={e.id}>
                                    {i > 0 ? ' · ' : ''}
                                    → {e.relation_label} <strong className={strongText}>{labelById.get(e.target_id) || e.target_id}</strong>
                                  </span>
                                ))}
                                {outs.length > 2 ? ` (+${outs.length - 2})` : ''}
                              </div>
                            )}
                          </div>
                        </div>
                      </label>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="h-[540px] relative">
                {selectedNodesList.length === 0 ? (
                  <div className={`h-full flex items-center justify-center p-6 text-center text-xs ${mutedText}`}>
                    Tildá nodos en «Tarjetas y Cronología» para visualizar su espinazo causal aquí.
                  </div>
                ) : (
                  <>
                    {selectedEdgesList.length === 0 && (
                      <div
                        className={`absolute top-3 left-3 right-3 z-10 rounded-lg border px-3 py-2 text-xs ${
                          isDia
                            ? 'bg-[#FAF8F4]/95 border-[#D8C294] text-[#6B4E1B]'
                            : 'bg-[#232830]/95 border-white/15 text-[#D8D3C2]'
                        }`}
                      >
                        Los {selectedNodesList.length} nodos seleccionados no tienen aristas directas entre sí; se muestran ordenados cronológicamente.
                      </div>
                    )}
                    <ReactFlow
                      nodes={rfNodes}
                      edges={rfEdges}
                      fitView
                      fitViewOptions={{ padding: 0.22 }}
                      nodesDraggable={false}
                      nodesConnectable={false}
                      elementsSelectable={false}
                      proOptions={{ hideAttribution: true }}
                    >
                      <Background
                        gap={22}
                        size={1}
                        color={isDia ? '#CFC8B8' : 'rgba(255,255,255,0.08)'}
                      />
                      <Controls showInteractive={false} />
                    </ReactFlow>
                  </>
                )}
              </div>
            )}
          </section>

          {/* COLUMNA DERECHA (5/12): PANEL DE SALIDA EDITORIAL */}
          <section className={`lg:col-span-5 rounded-2xl border p-4 sm:p-5 space-y-4 ${cardBg}`}>
            <div className="space-y-1">
              <h2 className={`text-base font-semibold ${strongText}`}>
                Salida Editorial
              </h2>
              <p className={`text-xs ${mutedText}`}>
                Elegí un molde para redactar usando únicamente las fuentes y datos seleccionados.
              </p>
            </div>

            {/* 5 Moldes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PRESET_OPTIONS.map((p) => {
                const active = preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreset(p.id)}
                    className={`text-left p-3 rounded-xl border cursor-pointer transition-colors space-y-1 ${
                      active
                        ? isDia
                          ? 'bg-[#E9EFEA] border-[#1F5144] text-[#18211D]'
                          : 'bg-[#283342] border-[#8BB4E0] text-[#F5F3EE]'
                        : `${subSurfaceBg} ${strongText} hover:opacity-95`
                    }`}
                  >
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <span>{p.icon}</span>
                      <span>{p.label}</span>
                    </div>
                    <div className={`text-[11px] leading-snug ${mutedText}`}>{p.desc}</div>
                  </button>
                );
              })}
            </div>

            {/* Pregunta guía opcional */}
            <div className="space-y-1">
              <label className={`block font-['Inter',sans-serif] text-[11px] ${mutedText}`}>
                Enfoque o pregunta guía opcional
              </label>
              <input
                type="text"
                value={instruccionExtra}
                onChange={(e) => setInstruccionExtra(e.target.value)}
                placeholder="Ej. Enfatizar la transición del martillado en frío a la fundición..."
                className={`w-full rounded-lg border px-3 py-2 text-xs outline-none ${subSurfaceBg} ${strongText}`}
              />
            </div>

            <button
              type="button"
              disabled={generating || selectedNodesList.length === 0}
              onClick={handleGenerate}
              className={`w-full py-2.5 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${primaryBtn}`}
            >
              {generating
                ? 'Redactando borrador...'
                : `Generar borrador (${selectedNodesList.length} entidades)`}
            </button>

            {statusBanner && (
              <div
                className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                  statusBanner.kind === 'ok'
                    ? isDia
                      ? 'bg-[#E5EFE8] border-[#9BBFA7] text-[#174233]'
                      : 'bg-[#1A342E] border-[#2E6254] text-[#9BE2CB]'
                    : statusBanner.kind === 'info'
                      ? isDia
                        ? 'bg-[#E7EFF6] border-[#B6CBE0] text-[#1E3A5F]'
                        : 'bg-[#1D2D3D] border-[#385878] text-[#B8D6F7]'
                      : 'bg-rose-950/45 border-rose-500/40 text-rose-200'
                }`}
              >
                {statusBanner.text}
              </div>
            )}

            {/* Visor Markdown generado */}
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className={`text-xs font-semibold uppercase tracking-wider font-['Inter',sans-serif] ${mutedText}`}>
                  Borrador generado
                  {genStats ? ` · ${genStats.nodesUsed}n / ${genStats.edgesUsed}a` : ''}
                </h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!markdownOut}
                    onClick={handleCopyMarkdown}
                    className={`px-2.5 py-1 rounded-md border text-[11px] cursor-pointer disabled:opacity-40 ${subtleBtn}`}
                  >
                    📋 Copiar Markdown
                  </button>
                  <button
                    type="button"
                    disabled={!markdownOut}
                    onClick={handleDownloadMd}
                    className={`px-2.5 py-1 rounded-md border text-[11px] cursor-pointer disabled:opacity-40 ${subtleBtn}`}
                  >
                    ⬇ Descargar .md
                  </button>
                  <button
                    type="button"
                    disabled={!markdownOut || savingDraft}
                    onClick={handleSaveToVault}
                    className={`px-2.5 py-1 rounded-md border text-[11px] cursor-pointer disabled:opacity-40 ${subtleBtn}`}
                  >
                    {savingDraft ? 'Guardando...' : 'Guardar borrador'}
                  </button>
                </div>
              </div>

              <textarea
                value={markdownOut}
                onChange={(e) => setMarkdownOut(e.target.value)}
                rows={16}
                placeholder="El borrador aparecerá aquí, listo para copiar, descargar o guardar..."
                className={`w-full rounded-xl border p-3.5 font-mono text-xs leading-relaxed outline-none resize-y ${subSurfaceBg} ${strongText}`}
              />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
