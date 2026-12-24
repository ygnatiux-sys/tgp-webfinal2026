/**
 * src/components/atlas/AtlasMacroD3.tsx
 * Conmutador editorial en la portada /atlas/:
 *   1. Salas (Bento) -> mantiene intacto el Bento Grid SSR existente
 *   2. Mapa Macro (6 Dominios) -> D3 Circle Packing con escala amortiguada, piso mínimo de radio,
 *      nodos residuales de Archivo base y puentes inter-dominio clicables
 *   3. Mesas de Ensayo (Zettelkasten) -> recortes virtuales por facetas con prioridad a puentes
 *      inter-dominio y exportación "Copiar dossier (.md)" para ensayos/ebooks.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { hierarchy, pack } from 'd3-hierarchy';
import { ATLAS_THEME_EVENT, getAtlasTheme, type AtlasTheme } from '../../lib/atlasTheme';
import { DOMINIO_LABELS, ESTATUTO_LABELS, SOPORTE_LABELS } from './lenses/facetFilters';

type PortalViewMode = 'salas' | 'macro' | 'mesas';
type MesaVertiente = 'todas' | 'oficial' | 'alternativo' | 'canon';

function getMesaVertientes(m: MesaSummary): Array<Exclude<MesaVertiente, 'todas'>> {
  const doms = m.filtros?.dominios || [];
  const capas = m.filtros?.capas || [];
  const tags: Array<Exclude<MesaVertiente, 'todas'>> = [];
  if (doms.includes('anomalias-y-fronteras')) {
    tags.push('alternativo');
  } else {
    tags.push('oficial');
  }
  if (
    capas.includes('canon_tgp') ||
    doms.includes('poder-archivo-y-epistemologia') ||
    /tgp|canon|clasificacion/i.test(`${m.slug} ${m.titulo}`)
  ) {
    tags.push('canon');
  }
  return tags;
}

interface MacroSala {
  slug: string;
  titulo: string;
  nodos_count: number;
  href: string;
}

interface MacroDomain {
  id: string;
  label: string;
  shortLabel: string;
  tone: string;
  total_nodos: number;
  canon_nodos: number;
  nodos_archivo_base: number;
  salas: MacroSala[];
}

interface MacroBridge {
  source: string;
  target: string;
  weight: number;
  conectores: string[];
}

interface MacroPayload {
  ok: boolean;
  stats: { total_nodes: number; total_domains: number; total_bridges: number };
  domains: MacroDomain[];
  bridges: MacroBridge[];
}

interface MesaSummary {
  slug: string;
  titulo: string;
  descripcion: string;
  filtros: {
    dominios?: string[];
    salas?: string[];
    capas?: string[];
    estatutos?: string[];
    soportes?: string[];
  };
  estado: string;
}

interface MesaNodeItem {
  id: string;
  slug: string;
  label: string;
  type: string;
  wikidata_qid?: string | null;
  summary?: string | null;
  epoch?: string | null;
  year_start?: number | null;
  year_end?: number | null;
  dominio?: string | null;
  capa_editorial?: string;
  estatuto_epistemico?: string | null;
  soporte_evidencia?: string | null;
  resolved_image_url?: string | null;
  degree: number;
  bridge_count: number;
}

interface MesaEdgeItem {
  id: string;
  source_label: string;
  target_label: string;
  conector_maestro: string;
  sub_arista?: string | null;
  relation_label?: string | null;
  verbo_llano?: string | null;
  fuente?: string | null;
  is_inter_domain: boolean;
}

interface MesaDetailPayload {
  ok: boolean;
  mesa: MesaSummary;
  stats: {
    total_nodes: number;
    total_edges: number;
    inter_domain_edges: number;
    bridge_nodes: number;
  };
  nodes: MesaNodeItem[];
  edges: MesaEdgeItem[];
}

interface PackDatum {
  name: string;
  kind: 'root' | 'domain' | 'sala' | 'residual';
  id: string;
  realCount: number;
  dampedValue?: number;
  tone?: string;
  href?: string;
  domainData?: MacroDomain;
  children?: PackDatum[];
}

function dampedWeight(realCount: number, isResidual = false): number {
  const safe = Math.max(1, realCount);
  // Escala amortiguada con piso mínimo generoso para que dominios de 4 y 7 nodos sean legibles junto al de 94
  return Math.pow(safe, 0.52) + (isResidual ? 2.4 : 3.2);
}

function getToneColors(tone: string, isLight: boolean) {
  switch (tone) {
    case 'blue':
      return {
        fill: isLight ? 'rgba(217, 229, 245, 0.82)' : 'rgba(139, 180, 224, 0.14)',
        stroke: isLight ? '#4A6FA5' : '#8BB4E0',
        text: isLight ? '#24416B' : '#A8C7FA'
      };
    case 'lavender':
      return {
        fill: isLight ? 'rgba(231, 223, 242, 0.84)' : 'rgba(194, 164, 235, 0.14)',
        stroke: isLight ? '#573E7C' : '#C2A4EB',
        text: isLight ? '#3E2A5C' : '#D5BFF5'
      };
    case 'terracotta':
      return {
        fill: isLight ? 'rgba(244, 223, 220, 0.84)' : 'rgba(224, 145, 139, 0.14)',
        stroke: isLight ? '#9E4742' : '#E0918B',
        text: isLight ? '#6E2D29' : '#F0B2AD'
      };
    case 'sage':
      return {
        fill: isLight ? 'rgba(217, 234, 224, 0.84)' : 'rgba(139, 201, 163, 0.14)',
        stroke: isLight ? '#2C6248' : '#8BC9A3',
        text: isLight ? '#1E4A35' : '#A8DEC0'
      };
    default:
      return {
        fill: isLight ? 'rgba(242, 227, 208, 0.84)' : 'rgba(227, 196, 154, 0.14)',
        stroke: isLight ? '#764F25' : '#E3C49A',
        text: isLight ? '#573919' : '#EED4B2'
      };
  }
}

function buildMesaDossierMarkdown(detail: MesaDetailPayload): string {
  const { mesa, stats, nodes, edges } = detail;
  const lines: string[] = [
    `# Mesa de Ensayo: ${mesa.titulo}`,
    '',
    mesa.descripcion ? `> ${mesa.descripcion}` : '',
    '',
    `- **Slug:** \`${mesa.slug}\``,
    `- **Resumen del recorte:** ${stats.total_nodes} entidades · ${stats.total_edges} vínculos (${stats.inter_domain_edges} puentes inter-dominio)`,
    ''
  ];

  const bridgeNodes = nodes.filter((n) => n.bridge_count > 0);
  if (bridgeNodes.length > 0) {
    lines.push(`## Puentes inter-dominio destacados (${bridgeNodes.length})`, '');
    bridgeNodes.forEach((n) => {
      const yr = n.year_start ? ` (${n.year_start < 0 ? `${Math.abs(n.year_start)} a. C.` : n.year_start})` : '';
      lines.push(`- **${n.label}**${yr} — \`${n.dominio || 'sin-dominio'}\` · ${n.bridge_count} puentes`);
    });
    lines.push('');
  }

  lines.push(`## Entidades del recorte (${nodes.length})`, '');
  lines.push('| Entidad | Cronología | Dominio | Capa | Estatuto | Wikidata |');
  lines.push('| --- | --- | --- | --- | --- | --- |');
  nodes.forEach((n) => {
    const cron = n.epoch || (n.year_start ? String(n.year_start) : '—');
    const dom = DOMINIO_LABELS[n.dominio || ''] || n.dominio || '—';
    const est = ESTATUTO_LABELS[n.estatuto_epistemico || ''] || n.estatuto_epistemico || '—';
    const qid = n.wikidata_qid || '—';
    lines.push(
      `| ${n.label.replace(/\|/g, '\\|')} | ${String(cron).replace(/\|/g, '\\|')} | ${dom} | ${n.capa_editorial || 'archivo_historico'} | ${est} | ${qid} |`
    );
  });
  lines.push('');

  if (edges.length > 0) {
    lines.push(`## Vínculos 6 × 12 (${edges.length})`, '');
    edges.forEach((e) => {
      const bridgeTag = e.is_inter_domain ? ' **[PUENTE INTER-DOMINIO]**' : '';
      const rel = e.relation_label || e.verbo_llano || e.conector_maestro;
      const srcTag = e.fuente ? ` — *Fuente: ${e.fuente}*` : '';
      lines.push(
        `- **${e.source_label}** → \`${e.conector_maestro}${e.sub_arista ? ` / ${e.sub_arista}` : ''}\` (*${rel}*) → **${e.target_label}**${bridgeTag}${srcTag}`
      );
    });
    lines.push('');
  }

  const fuentes = Array.from(
    new Set(
      edges
        .map((e) => String(e.fuente || '').trim())
        .filter((f) => f && f.length >= 3 && !/\[citar fuente\]/i.test(f))
    )
  ).sort((a, b) => a.localeCompare(b, 'es'));

  if (fuentes.length > 0) {
    lines.push(`## Bibliografía deduplicada (${fuentes.length})`, '');
    fuentes.forEach((f) => lines.push(`- ${f}`));
    lines.push('');
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n');
}

export const AtlasMacroD3: React.FC = () => {
  const [mode, setMode] = useState<PortalViewMode>('salas');
  const [theme, setTheme] = useState<AtlasTheme>(() => getAtlasTheme());

  const [macroData, setMacroData] = useState<MacroPayload | null>(null);
  const [macroLoading, setMacroLoading] = useState(false);
  const [macroError, setMacroError] = useState<string | null>(null);
  const [selectedDomainId, setSelectedDomainId] = useState<string | null>(null);
  const [hoveredBridgeIdx, setHoveredBridgeIdx] = useState<number | null>(null);

  const [mesas, setMesas] = useState<MesaSummary[] | null>(null);
  const [mesasLoading, setMesasLoading] = useState(false);
  const [mesasError, setMesasError] = useState<string | null>(null);
  const [vertienteFilter, setVertienteFilter] = useState<MesaVertiente>('todas');

  const [activeMesa, setActiveMesa] = useState<MesaDetailPayload | null>(null);
  const [mesaDetailLoading, setMesaDetailLoading] = useState(false);
  const [bridgesOnly, setBridgesOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(24);
  const [dossierCopied, setDossierCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onTheme = (e: Event) => {
      setTheme((e as CustomEvent<AtlasTheme>).detail || getAtlasTheme());
    };
    window.addEventListener(ATLAS_THEME_EVENT, onTheme);
    return () => window.removeEventListener(ATLAS_THEME_EVENT, onTheme);
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Ocultar/mostrar el Bento Grid SSR existente cuando se cambia de vista
  useEffect(() => {
    const wrap = document.getElementById('atlas-bento-grid-wrap');
    if (wrap) {
      wrap.style.display = mode === 'salas' ? '' : 'none';
    }
  }, [mode]);

  // Carga diferida de /api/v1/atlas/macro solo al activar Vista Macro
  useEffect(() => {
    if (mode !== 'macro' || macroData || macroLoading) return;
    let cancelled = false;
    setMacroLoading(true);
    setMacroError(null);
    fetch('/api/v1/atlas/macro', { credentials: 'include' })
      .then((r) => r.json())
      .then((j: MacroPayload) => {
        if (cancelled) return;
        if (!j?.ok) throw new Error('No se pudo cargar el mapa macro');
        setMacroData(j);
      })
      .catch((err) => {
        if (!cancelled) setMacroError(err?.message || 'Error al cargar los dominios');
      })
      .finally(() => {
        if (!cancelled) setMacroLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, macroData, macroLoading]);

  // Carga diferida de /api/v1/mesas solo al activar Mesas de Ensayo
  useEffect(() => {
    if (mode !== 'mesas' || mesas !== null || mesasLoading) return;
    let cancelled = false;
    setMesasLoading(true);
    setMesasError(null);
    fetch('/api/v1/mesas', { credentials: 'include' })
      .then((r) => r.json())
      .then((j: { ok: boolean; mesas?: MesaSummary[] }) => {
        if (cancelled) return;
        if (!j?.ok) throw new Error('No se pudieron cargar las mesas de ensayo');
        setMesas(j.mesas || []);
      })
      .catch((err) => {
        if (!cancelled) setMesasError(err?.message || 'Error al cargar mesas');
      })
      .finally(() => {
        if (!cancelled) setMesasLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, mesas, mesasLoading]);

  const handleOpenMesa = (slug: string) => {
    setMesaDetailLoading(true);
    setBridgesOnly(false);
    setVisibleCount(24);
    setDossierCopied(false);
    fetch(`/api/v1/mesas/${encodeURIComponent(slug)}`, { credentials: 'include' })
      .then((r) => r.json())
      .then((j: MesaDetailPayload) => {
        if (j?.ok) {
          setActiveMesa(j);
        }
      })
      .finally(() => setMesaDetailLoading(false));
  };

  const handleCopyDossier = async () => {
    if (!activeMesa) return;
    const md = buildMesaDossierMarkdown(activeMesa);
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(md);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = md;
        ta.setAttribute('readonly', 'true');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        copied = true;
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setDossierCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setDossierCopied(false);
        copyTimerRef.current = null;
      }, 2400);
    }
  };

  const isLight = theme === 'light';

  // Calcular Circle Packing D3 con escala amortiguada + nodos residuales para dominios sin sala publicada
  const packedLayout = useMemo(() => {
    if (!macroData) return null;
    const W = 920;
    const H = 560;

    const rootDatum: PackDatum = {
      name: 'Atlas TGP',
      kind: 'root',
      id: 'root',
      realCount: macroData.stats.total_nodes,
      children: macroData.domains.map((dom) => {
        const children: PackDatum[] = dom.salas.map((s) => ({
          name: s.titulo,
          kind: 'sala',
          id: `sala:${s.slug}`,
          realCount: s.nodos_count,
          dampedValue: dampedWeight(s.nodos_count, false),
          tone: dom.tone,
          href: s.href
        }));
        if (dom.nodos_archivo_base > 0 || children.length === 0) {
          const residualCount = dom.nodos_archivo_base > 0 ? dom.nodos_archivo_base : dom.total_nodos;
          children.push({
            name: 'Archivo base',
            kind: 'residual',
            id: `residual:${dom.id}`,
            realCount: residualCount,
            dampedValue: dampedWeight(residualCount, true),
            tone: dom.tone
          });
        }
        return {
          name: dom.shortLabel,
          kind: 'domain',
          id: dom.id,
          realCount: dom.total_nodos,
          tone: dom.tone,
          domainData: dom,
          children
        };
      })
    };

    const root = hierarchy<PackDatum>(rootDatum)
      .sum((d) => d.dampedValue || 0)
      .sort((a, b) => (b.value || 0) - (a.value || 0));

    const layout = pack<PackDatum>().size([W, H]).padding(16)(root);
    const domainNodes = layout.descendants().filter((n) => n.data.kind === 'domain');
    const leafNodes = layout.descendants().filter((n) => n.data.kind === 'sala' || n.data.kind === 'residual');

    const centerByDomain = new Map<string, { x: number; y: number; r: number }>();
    domainNodes.forEach((n) => centerByDomain.set(n.data.id, { x: n.x, y: n.y, r: n.r }));

    return { W, H, domainNodes, leafNodes, centerByDomain };
  }, [macroData]);

  const selectedDomain = useMemo(() => {
    if (!macroData || !selectedDomainId) return null;
    return macroData.domains.find((d) => d.id === selectedDomainId) || null;
  }, [macroData, selectedDomainId]);

  const filteredMesas = useMemo(() => {
    if (!mesas) return null;
    if (vertienteFilter === 'todas') return mesas;
    return mesas.filter((m) => getMesaVertientes(m).includes(vertienteFilter));
  }, [mesas, vertienteFilter]);

  const displayedMesaNodes = useMemo(() => {
    if (!activeMesa) return [];
    const base = bridgesOnly
      ? activeMesa.nodes.filter((n) => n.bridge_count > 0)
      : activeMesa.nodes;
    return base.slice(0, visibleCount);
  }, [activeMesa, bridgesOnly, visibleCount]);

  const totalFilteredMesaNodes = useMemo(() => {
    if (!activeMesa) return 0;
    return bridgesOnly
      ? activeMesa.nodes.filter((n) => n.bridge_count > 0).length
      : activeMesa.nodes.length;
  }, [activeMesa, bridgesOnly]);

  return (
    <section
      aria-label="Navegación macro del Atlas"
      className="w-full max-w-[1380px] mx-auto px-5 sm:px-8 lg:px-12 mb-8 font-['Plus_Jakarta_Sans',sans-serif]"
    >
      {/* Conmutador editorial discreto */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[color:var(--atlas-border)]">
        <div className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--atlas-bg-elevated)] border border-[color:var(--atlas-border)]">
          {(
            [
              { id: 'salas', label: 'Salas (Bento)' },
              { id: 'macro', label: 'Mapa Macro (6 Dominios)' },
              { id: 'mesas', label: 'Ensayos y Tesinas' }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors ${
                mode === tab.id
                  ? 'bg-[var(--atlas-accent)] text-[var(--atlas-accent-ink)] font-semibold'
                  : 'text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] hover:bg-[var(--atlas-surface-hover)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="font-inter text-[11px] text-[var(--atlas-muted)]">
          {mode === 'salas'
            ? 'Catálogo de salas interactivas · 7 lentes por sala'
            : mode === 'macro'
              ? 'Constelación de 6 Dominios (escala amortiguada con conteos reales y puentes)'
              : 'Recortes editoriales Zettelkasten · Historia Oficial, TGP Alternativo y Canon TGP'}
        </span>
      </div>

      {/* VISTA 2: MAPA MACRO D3 (6 DOMINIOS + PUENTES) */}
      {mode === 'macro' && (
        <div className="mt-6 space-y-5">
          {macroLoading && (
            <div className="py-16 text-center text-sm text-[var(--atlas-muted)]">
              Calculando constelación de los 6 Dominios desde D1…
            </div>
          )}

          {macroError && (
            <div className="p-4 rounded-2xl bg-[var(--atlas-surface)] border border-[color:var(--atlas-border)] text-xs text-[var(--atlas-terracotta)]">
              {macroError}
            </div>
          )}

          {macroData && packedLayout && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div
                className="lg:col-span-8 rounded-3xl bg-[var(--atlas-surface)] border border-[color:var(--atlas-border)] p-4 overflow-hidden"
                style={{ boxShadow: 'var(--atlas-shadow)' }}
              >
                <svg
                  viewBox={`0 0 ${packedLayout.W} ${packedLayout.H}`}
                  className="w-full h-auto max-h-[580px] select-none"
                  role="img"
                  aria-label="Mapa macro de los 6 dominios del Atlas TGP"
                >
                  {/* Curvas de puentes inter-dominio */}
                  <g>
                    {macroData.bridges.map((b, idx) => {
                      const p1 = packedLayout.centerByDomain.get(b.source);
                      const p2 = packedLayout.centerByDomain.get(b.target);
                      if (!p1 || !p2) return null;
                      const mx = (p1.x + p2.x) / 2;
                      const my = (p1.y + p2.y) / 2 - 28;
                      const isHot =
                        hoveredBridgeIdx === idx ||
                        selectedDomainId === b.source ||
                        selectedDomainId === b.target;
                      return (
                        <path
                          key={`${b.source}-${b.target}`}
                          d={`M ${p1.x} ${p1.y} Q ${mx} ${my} ${p2.x} ${p2.y}`}
                          fill="none"
                          stroke={isLight ? '#4A6FA5' : '#8BB4E0'}
                          strokeWidth={Math.min(5, 1.4 + Math.sqrt(b.weight) * 0.8)}
                          strokeOpacity={isHot ? 0.78 : 0.25}
                          strokeDasharray={isHot ? undefined : '4 4'}
                          className="cursor-pointer transition-opacity"
                          onMouseEnter={() => setHoveredBridgeIdx(idx)}
                          onMouseLeave={() => setHoveredBridgeIdx(null)}
                        >
                          <title>
                            {`${DOMINIO_LABELS[b.source] || b.source} ↔ ${DOMINIO_LABELS[b.target] || b.target}: ${b.weight} puentes (${b.conectores.join(', ')})`}
                          </title>
                        </path>
                      );
                    })}
                  </g>

                  {/* Círculos de los 6 Dominios */}
                  {packedLayout.domainNodes.map((n) => {
                    const colors = getToneColors(n.data.tone || 'blue', isLight);
                    const isSelected = selectedDomainId === n.data.id;
                    return (
                      <g
                        key={n.data.id}
                        transform={`translate(${n.x}, ${n.y})`}
                        onClick={() =>
                          setSelectedDomainId((prev) => (prev === n.data.id ? null : n.data.id))
                        }
                        className="cursor-pointer"
                      >
                        <circle
                          r={n.r}
                          fill={colors.fill}
                          stroke={colors.stroke}
                          strokeWidth={isSelected ? 2.5 : 1.4}
                          strokeOpacity={isSelected ? 1 : 0.65}
                        />
                        <text
                          y={-n.r + 22}
                          textAnchor="middle"
                          fill={colors.text}
                          fontSize={n.r > 105 ? 12.5 : 10.5}
                          fontWeight={600}
                          style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
                        >
                          {n.data.name}
                        </text>
                        <text
                          y={-n.r + 36}
                          textAnchor="middle"
                          fill={isLight ? '#655E53' : '#9FA4AE'}
                          fontSize={10}
                          style={{ fontFamily: 'Inter, sans-serif' }}
                        >
                          {n.data.realCount} {n.data.realCount === 1 ? 'nodo' : 'nodos'}
                        </text>
                      </g>
                    );
                  })}

                  {/* Sub-círculos: Salas publicadas y Archivo base residual */}
                  {packedLayout.leafNodes.map((n) => {
                    const colors = getToneColors(n.data.tone || 'blue', isLight);
                    const isSala = n.data.kind === 'sala';
                    const shortTitle =
                      n.data.name.length > 18 ? `${n.data.name.slice(0, 17)}…` : n.data.name;

                    const inner = (
                      <g transform={`translate(${n.x}, ${n.y})`}>
                        <circle
                          r={Math.max(14, n.r - 3)}
                          fill={
                            isSala
                              ? isLight
                                ? '#FAF7F0'
                                : '#1B1C20'
                              : isLight
                                ? 'rgba(250,247,240,0.52)'
                                : 'rgba(27,28,32,0.52)'
                          }
                          stroke={colors.stroke}
                          strokeWidth={isSala ? 1.4 : 1}
                          strokeDasharray={isSala ? undefined : '3 3'}
                          strokeOpacity={isSala ? 0.85 : 0.45}
                        />
                        {n.r >= 26 && (
                          <>
                            <text
                              y={-2}
                              textAnchor="middle"
                              fill={isLight ? '#1E1C18' : '#F5F3EE'}
                              fontSize={n.r > 46 ? 10.5 : 9}
                              fontWeight={isSala ? 600 : 500}
                              style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
                            >
                              {shortTitle}
                            </text>
                            <text
                              y={11}
                              textAnchor="middle"
                              fill={colors.text}
                              fontSize={9}
                              style={{ fontFamily: 'Inter, sans-serif' }}
                            >
                              {n.data.realCount}
                            </text>
                          </>
                        )}
                        <title>{`${n.data.name} (${n.data.realCount} nodos)`}</title>
                      </g>
                    );

                    return isSala && n.data.href ? (
                      <a key={n.data.id} href={n.data.href} className="cursor-pointer">
                        {inner}
                      </a>
                    ) : (
                      <g key={n.data.id}>{inner}</g>
                    );
                  })}
                </svg>
              </div>

              {/* Panel lateral de detalle de Dominio / Puentes */}
              <aside
                className="lg:col-span-4 rounded-3xl bg-[var(--atlas-surface)] border border-[color:var(--atlas-border)] p-5 space-y-4"
                style={{ boxShadow: 'var(--atlas-shadow)' }}
              >
                <div className="space-y-1 border-b border-[color:var(--atlas-border)] pb-3">
                  <span className="font-inter text-[10px] uppercase tracking-[0.16em] text-[var(--atlas-accent)] font-semibold">
                    {selectedDomain ? 'Dominio seleccionado' : 'Panorama de los 6 Dominios'}
                  </span>
                  <h2 className="font-['Gloock',serif] text-xl text-[var(--atlas-text-strong)]">
                    {selectedDomain
                      ? selectedDomain.label
                      : `${macroData.stats.total_nodes} entidades · ${macroData.stats.total_bridges} puentes`}
                  </h2>
                </div>

                {selectedDomain ? (
                  <div className="space-y-3 text-xs">
                    <div className="flex flex-wrap gap-2 font-inter text-[11px]">
                      <span className="px-2.5 py-1 rounded-full bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] font-semibold">
                        {selectedDomain.total_nodos} nodos reales
                      </span>
                      {selectedDomain.canon_nodos > 0 && (
                        <span className="px-2.5 py-1 rounded-full bg-[var(--atlas-sand-soft)] text-[var(--atlas-sand)] font-semibold">
                          {selectedDomain.canon_nodos} en Canon TGP
                        </span>
                      )}
                      {selectedDomain.nodos_archivo_base > 0 && (
                        <span className="px-2.5 py-1 rounded-full bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)] border border-[color:var(--atlas-border)]">
                          {selectedDomain.nodos_archivo_base} en archivo base
                        </span>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="font-inter text-[10px] uppercase tracking-[0.12em] text-[var(--atlas-muted)]">
                        Salas publicadas en este dominio
                      </div>
                      {selectedDomain.salas.length === 0 ? (
                        <p className="text-[11.5px] text-[var(--atlas-muted)] italic">
                          Sus {selectedDomain.total_nodos} entidades pertenecen hoy al archivo base (listo para agrupar en salas futuras o Mesas de Ensayo).
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {selectedDomain.salas.map((s) => (
                            <li key={s.slug}>
                              <a
                                href={s.href}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-surface-hover)] border border-[color:var(--atlas-border)] hover:border-[color:var(--atlas-accent-border)] text-[var(--atlas-text-strong)] no-underline transition-colors"
                              >
                                <span className="truncate font-medium">{s.titulo}</span>
                                <span className="font-inter text-[10.5px] text-[var(--atlas-accent)] shrink-0">
                                  {s.nodos_count} →
                                </span>
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedDomainId(null)}
                      className="text-[11px] text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] cursor-pointer"
                    >
                      ← Ver los 6 dominios
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <ul className="space-y-1.5">
                      {macroData.domains.map((d) => (
                        <li key={d.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedDomainId(d.id)}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-surface-hover)] border border-[color:var(--atlas-border)] text-left text-xs cursor-pointer transition-colors"
                          >
                            <span className="text-[var(--atlas-text-strong)] font-medium truncate">
                              {d.label}
                            </span>
                            <span className="font-inter text-[11px] text-[var(--atlas-accent)] font-semibold shrink-0">
                              {d.total_nodos}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>

                    {macroData.bridges.length > 0 && (
                      <div className="pt-3 border-t border-[color:var(--atlas-border)] space-y-1.5">
                        <div className="font-inter text-[10px] uppercase tracking-[0.12em] text-[var(--atlas-muted)]">
                          Puentes inter-dominio detectados
                        </div>
                        <ul className="space-y-1 text-[11px] text-[var(--atlas-muted)]">
                          {macroData.bridges.slice(0, 6).map((b, idx) => (
                            <li
                              key={`${b.source}-${b.target}`}
                              onMouseEnter={() => setHoveredBridgeIdx(idx)}
                              onMouseLeave={() => setHoveredBridgeIdx(null)}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[var(--atlas-surface-hover)] cursor-default"
                            >
                              <span className="truncate">
                                {DOMINIO_LABELS[b.source] || b.source} ↔{' '}
                                {DOMINIO_LABELS[b.target] || b.target}
                              </span>
                              <span className="font-inter font-semibold text-[var(--atlas-accent)] shrink-0">
                                {b.weight}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </aside>
            </div>
          )}
        </div>
      )}

      {/* VISTA 3: MESAS DE ENSAYO (ZETTELKASTEN) */}
      {mode === 'mesas' && (
        <div className="mt-6 space-y-6">
          {mesasLoading && (
            <div className="py-12 text-center text-sm text-[var(--atlas-muted)]">
              Cargando Mesas de Ensayo desde D1…
            </div>
          )}

          {mesasError && (
            <div className="p-4 rounded-2xl bg-[var(--atlas-surface)] border border-[color:var(--atlas-border)] text-xs text-[var(--atlas-terracotta)]">
              {mesasError}
            </div>
          )}

          {mesas && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'todas', label: 'Todas' },
                      { id: 'oficial', label: 'Historia Oficial' },
                      { id: 'alternativo', label: 'TGP Alternativo' },
                      { id: 'canon', label: 'Canon TGP' }
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setVertienteFilter(opt.id)}
                      className={`px-3 py-1 rounded-full text-[11.5px] font-medium border cursor-pointer transition-colors ${
                        vertienteFilter === opt.id
                          ? 'bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border-[color:var(--atlas-accent-border)]'
                          : 'bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)] border-[color:var(--atlas-border)] hover:text-[var(--atlas-text-strong)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <span className="font-inter text-[11px] text-[var(--atlas-muted)]">
                  {(filteredMesas || []).length} {(filteredMesas || []).length === 1 ? 'mesa' : 'mesas'}
                </span>
              </div>

              {filteredMesas && filteredMesas.length === 0 ? (
                <div className="p-6 rounded-2xl bg-[var(--atlas-surface)] border border-[color:var(--atlas-border)] text-center text-xs text-[var(--atlas-muted)]">
                  Todavía no hay mesas publicadas en esta vertiente. Probá con «Todas».
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(filteredMesas || []).map((m) => {
                    const isSelected = activeMesa?.mesa.slug === m.slug;
                    const vertientes = getMesaVertientes(m);
                    return (
                      <article
                        key={m.slug}
                        className={`rounded-2xl border p-5 space-y-3 transition-colors ${
                          isSelected
                            ? 'bg-[var(--atlas-surface-hover)] border-[color:var(--atlas-accent)]'
                            : 'bg-[var(--atlas-surface)] border-[color:var(--atlas-border)]'
                        }`}
                        style={{ boxShadow: 'var(--atlas-shadow)' }}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-['Gloock',serif] text-lg text-[var(--atlas-text-strong)] leading-snug">
                            {m.titulo}
                          </h3>
                          <div className="flex flex-wrap justify-end gap-1 shrink-0">
                            {vertientes.includes('alternativo') ? (
                              <span className="font-inter text-[9.5px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--atlas-terracotta-soft)] text-[var(--atlas-terracotta)] border border-[color:var(--atlas-terracotta)]">
                                TGP Alternativo
                              </span>
                            ) : (
                              <span className="font-inter text-[9.5px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)] border border-[color:var(--atlas-border)]">
                                Historia Oficial
                              </span>
                            )}
                            {vertientes.includes('canon') && (
                              <span className="font-inter text-[9.5px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--atlas-sand-soft)] text-[var(--atlas-sand)] border border-[color:var(--atlas-sand)]">
                                Canon TGP
                              </span>
                            )}
                          </div>
                        </div>

                    {m.descripcion && (
                      <p className="text-xs text-[var(--atlas-muted)] leading-relaxed">
                        {m.descripcion}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-1.5 font-inter text-[10.5px]">
                      {(m.filtros.dominios || []).map((dom) => (
                        <span
                          key={dom}
                          className="px-2.5 py-0.5 rounded-full bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)]"
                        >
                          {DOMINIO_LABELS[dom] || dom}
                        </span>
                      ))}
                      {(m.filtros.soportes || []).map((sop) => (
                        <span
                          key={sop}
                          className="px-2.5 py-0.5 rounded-full bg-[var(--atlas-sage-soft)] text-[var(--atlas-sage)]"
                        >
                          {SOPORTE_LABELS[sop] || sop}
                        </span>
                      ))}
                    </div>

                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => handleOpenMesa(m.slug)}
                        className="px-4 py-2 rounded-full text-xs font-semibold bg-[var(--atlas-accent)] hover:bg-[var(--atlas-accent-strong)] text-[var(--atlas-accent-ink)] cursor-pointer transition-colors"
                      >
                        {isSelected ? 'Recorte abierto' : 'Abrir recorte →'}
                      </button>
                    </div>
                  </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Panel del recorte abierto */}
          {mesaDetailLoading && (
            <div className="py-10 text-center text-xs text-[var(--atlas-muted)]">
              Consultando entidades y puentes del recorte…
            </div>
          )}

          {activeMesa && !mesaDetailLoading && (
            <div
              className="rounded-3xl bg-[var(--atlas-surface)] border border-[color:var(--atlas-border)] p-5 sm:p-6 space-y-5"
              style={{ boxShadow: 'var(--atlas-shadow)' }}
            >
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[color:var(--atlas-border)]">
                <div className="space-y-1">
                  <span className="font-inter text-[10px] uppercase tracking-[0.16em] text-[var(--atlas-accent)] font-semibold">
                    Recorte activo · {activeMesa.stats.total_nodes} entidades ·{' '}
                    {activeMesa.stats.total_edges} vínculos ({activeMesa.stats.inter_domain_edges}{' '}
                    puentes inter-dominio)
                  </span>
                  <h3 className="font-['Gloock',serif] text-2xl text-[var(--atlas-text-strong)]">
                    {activeMesa.mesa.titulo}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeMesa.stats.bridge_nodes > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setBridgesOnly((v) => !v);
                        setVisibleCount(24);
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition-colors ${
                        bridgesOnly
                          ? 'bg-[var(--atlas-sand-soft)] text-[var(--atlas-sand)] border-[color:var(--atlas-sand)] font-semibold'
                          : 'bg-[var(--atlas-bg-elevated)] text-[var(--atlas-muted)] border-[color:var(--atlas-border)] hover:text-[var(--atlas-text-strong)]'
                      }`}
                    >
                      {bridgesOnly
                        ? `Mostrando puentes (${activeMesa.stats.bridge_nodes})`
                        : `Solo puentes inter-dominio (${activeMesa.stats.bridge_nodes})`}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleCopyDossier}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition-colors ${
                      dossierCopied
                        ? 'bg-[var(--atlas-sage-soft)] text-[var(--atlas-sage)] border-[color:var(--atlas-sage)] font-semibold'
                        : 'bg-[var(--atlas-accent-soft)] text-[var(--atlas-accent)] border-[color:var(--atlas-accent-border)] hover:opacity-90'
                    }`}
                  >
                    {dossierCopied ? 'Dossier copiado ✓' : 'Copiar dossier (.md)'}
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveMesa(null)}
                    className="px-2.5 py-1.5 rounded-full text-xs text-[var(--atlas-muted)] hover:text-[var(--atlas-text-strong)] cursor-pointer"
                  >
                    Cerrar ✕
                  </button>
                </div>
              </div>

              {/* Grilla de entidades (priorizando arriba los nodos con puentes inter-dominio) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {displayedMesaNodes.map((node) => (
                  <a
                    key={node.id}
                    href={`/entidad/${encodeURIComponent(node.slug)}`}
                    className={`group rounded-2xl border p-3.5 flex flex-col justify-between gap-2 no-underline transition-colors ${
                      node.bridge_count > 0
                        ? 'bg-[var(--atlas-bg-elevated)] border-[color:var(--atlas-sand)] hover:bg-[var(--atlas-surface-hover)]'
                        : 'bg-[var(--atlas-bg-elevated)] border-[color:var(--atlas-border)] hover:border-[color:var(--atlas-accent-border)] hover:bg-[var(--atlas-surface-hover)]'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 font-inter text-[10px]">
                        <span className="text-[var(--atlas-accent)] truncate">
                          {DOMINIO_LABELS[node.dominio || ''] || node.dominio}
                        </span>
                        {node.bridge_count > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[var(--atlas-sand-soft)] text-[var(--atlas-sand)] font-semibold shrink-0">
                            {node.bridge_count} {node.bridge_count === 1 ? 'puente' : 'puentes'}
                          </span>
                        )}
                      </div>
                      <div className="font-['Gloock',serif] text-[15px] text-[var(--atlas-text-strong)] group-hover:text-[var(--atlas-accent)] transition-colors leading-snug">
                        {node.label}
                      </div>
                      {node.summary && (
                        <p className="text-[11px] text-[var(--atlas-muted)] line-clamp-2 leading-relaxed">
                          {node.summary}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-[color:var(--atlas-border)] flex items-center justify-between font-inter text-[10px] text-[var(--atlas-muted)]">
                      <span>{node.epoch || (node.year_start ? String(node.year_start) : '—')}</span>
                      <span>{node.degree} vínculos →</span>
                    </div>
                  </a>
                ))}
              </div>

              {visibleCount < totalFilteredMesaNodes && (
                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((n) => n + 24)}
                    className="px-4 py-2 rounded-full text-xs font-medium bg-[var(--atlas-bg-elevated)] hover:bg-[var(--atlas-surface-hover)] border border-[color:var(--atlas-border)] text-[var(--atlas-text-strong)] cursor-pointer transition-colors"
                  >
                    Mostrar más entidades ({visibleCount} de {totalFilteredMesaNodes})
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
