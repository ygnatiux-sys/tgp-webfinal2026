import React, { useEffect, useState } from 'react';
import { getGreenBiomePresentation, getGreenNodeDisplayLabels } from '../../lib/greenAtlasLensAdapter';
import { GreenEditorialSheetModal } from './GreenEditorialSheetModal';
import { GreenMagazineViewerModal } from './GreenMagazineViewerModal';

interface DossierFacts {
  area_km2?: number | string | null;
  elevation_range_m?: string | number | null;
  established_year?: number | string | null;
  unesco?: boolean | null;
}

interface DossierLayers {
  geologia?: string;
  clima_hidrologia?: string;
  biodiversidad?: string;
  presencia_humana?: string;
  amenazas_y_futuro?: string;
}

interface MagazinePoolItem {
  r2_key: string;
  source_repo?: string;
  author?: string;
  license?: string;
  source_url?: string;
  width?: number;
  height?: number;
  layout_fit?: string;
}

interface DossierDetail {
  slug: string;
  country: string;
  kind: 'parque' | 'region' | 'bioma';
  entity_kind?: string | null;
  wwf_biome_code?: string | null;
  editorial_hook_es?: string | null;
  title_es: string;
  title_en?: string;
  wikidata_id: string | null;
  biome_id: string | null;
  vibe_theme: string | null;
  summary_md: string;
  dossier: {
    facts?: DossierFacts;
    hero?: { eyebrow?: string; caption_es?: string };
    layers?: DossierLayers;
  };
  hero_r2_key: string | null;
  gallery: string[];
  magazine_pool?: MagazinePoolItem[];
  source_url: string | null;
  license: string;
  publish_state: 'verde' | 'amarillo';
  yellow_reasons: string[];
  updated_at?: string;
  authorized_at?: string | null;
}

interface PrimaryNodeLite {
  id: string;
  slug: string;
  title_es: string;
  country_es: string;
  continent: string;
  category: string;
  biome_id: string | null;
  entity_kind?: string | null;
  wwf_biome_code?: string | null;
  ecoregion_id?: string | null;
  iucn_category?: string | null;
  scientific_name?: string | null;
  editorial_hook_es?: string | null;
  magazine_pool?: MagazinePoolItem[];
  lat: number;
  lng: number;
  elevation_m: number | null;
  summary_es: string;
  hero_image_url: string | null;
  publish_state: 'verde' | 'amarillo';
}

interface RelatedEdgeLite {
  id: string;
  source_id: string;
  target_id: string;
  relation_type: string;
  label_es: string | null;
}

export interface GreenDossierPreviewDrawerProps {
  slug: string | null;
  onClose: () => void;
  onAuthorized?: (slug: string, result: { promoted_nodes?: number; promoted_edges?: number }) => void;
}

const GREEN_PUBLIC_BASE = 'https://green.thegreatpuzzleproject.com';

const LAYER_META: Array<{ key: keyof DossierLayers; label: string }> = [
  { key: 'geologia', label: 'Geología y relieve' },
  { key: 'clima_hidrologia', label: 'Clima e hidrología' },
  { key: 'biodiversidad', label: 'Biodiversidad y ecosistemas' },
  { key: 'presencia_humana', label: 'Presencia humana y conservación' },
  { key: 'amenazas_y_futuro', label: 'Amenazas y futuro' }
];

function slugifyCountry(str: string): string {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function buildPublicHtmlUrl(slug: string, country: string, kind: string): string {
  const c = slugifyCountry(country || 'argentina') || 'argentina';
  const basePath =
    kind === 'parque'
      ? `/es/parques/${encodeURIComponent(c)}/${encodeURIComponent(slug)}`
      : `/es/regiones/${encodeURIComponent(c)}/${encodeURIComponent(slug)}`;
  return `${GREEN_PUBLIC_BASE}${basePath}`;
}

export const GreenDossierPreviewDrawer: React.FC<GreenDossierPreviewDrawerProps> = ({
  slug,
  onClose,
  onAuthorized
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dossier, setDossier] = useState<DossierDetail | null>(null);
  const [primaryNode, setPrimaryNode] = useState<PrimaryNodeLite | null>(null);
  const [relatedNodes, setRelatedNodes] = useState<PrimaryNodeLite[]>([]);
  const [edges, setEdges] = useState<RelatedEdgeLite[]>([]);
  const [authorizing, setAuthorizing] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [refreshingMedia, setRefreshingMedia] = useState(false);
  const [refreshMode, setRefreshMode] = useState<'rag' | 'force' | null>(null);
  const [promotingKey, setPromotingKey] = useState<string | null>(null);
  const [discardingSlot, setDiscardingSlot] = useState<string | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [mediaCacheBust, setMediaCacheBust] = useState<number>(() => Date.now());
  const [mediaRagStats, setMediaRagStats] = useState<{
    r2_count: number;
    d1_count: number;
    rag_count: number;
    hero_vectorized?: boolean;
  } | null>(null);
  const [heroError, setHeroError] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [magazineOpen, setMagazineOpen] = useState(false);

  useEffect(() => {
    if (!slug) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sheetOpen && !magazineOpen) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slug, onClose, sheetOpen, magazineOpen]);

  useEffect(() => {
    if (!slug) {
      setDossier(null);
      setPrimaryNode(null);
      setRelatedNodes([]);
      setEdges([]);
      setError(null);
      setAuthNotice(null);
      setSheetOpen(false);
      setMagazineOpen(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setHeroError(false);
    setSheetOpen(false);
    setMagazineOpen(false);
    setMediaCacheBust(Date.now());
    setAuthNotice(null);

    (async () => {
      try {
        const res = await fetch(`/api/v1/green-graph?slug=${encodeURIComponent(slug)}`, {
          credentials: 'include'
        });
        const data = await res.json().catch(() => ({ ok: false, error: `Error ${res.status}` }));
        if (cancelled) return;
        if (!res.ok || !data?.ok) {
          setError(data?.error || 'No se pudo cargar la vista previa del dossier.');
          return;
        }
        setDossier(data.dossier || null);
        setPrimaryNode(data.primary_node || null);
        setRelatedNodes(Array.isArray(data.nodes) ? data.nodes : []);
        setEdges(Array.isArray(data.edges) ? data.edges : []);
        setMediaRagStats(data.media_rag_stats || null);
      } catch {
        if (!cancelled) setError('Error de conexión al cargar la vista previa.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (!slug) return null;

  const effectiveState: 'verde' | 'amarillo' =
    dossier?.publish_state === 'amarillo' || primaryNode?.publish_state === 'amarillo' ? 'amarillo' : 'verde';
  const isYellow = effectiveState === 'amarillo';
  const titleEs = dossier?.title_es || primaryNode?.title_es || slug;
  const country = dossier?.country || primaryNode?.country_es || 'argentina';
  const kind = dossier?.kind || 'parque';
  const facts = dossier?.dossier?.facts || {};
  const heroMeta = dossier?.dossier?.hero || {};
  const layers = dossier?.dossier?.layers || {};
  const heroSrc = dossier?.hero_r2_key
    ? `/api/v1/green-magazine-asset?key=${encodeURIComponent(dossier.hero_r2_key)}&v=${encodeURIComponent(String(mediaCacheBust))}`
    : primaryNode?.hero_image_url || null;
  const publicUrl = buildPublicHtmlUrl(slug, country, kind);
  const activePool =
    (dossier?.magazine_pool && dossier.magazine_pool.length > 0
      ? dossier.magazine_pool
      : primaryNode?.magazine_pool) || [];
  const biomePres = getGreenBiomePresentation({
    editorial_hook_es: dossier?.editorial_hook_es || primaryNode?.editorial_hook_es,
    wwf_biome_code: dossier?.wwf_biome_code || primaryNode?.wwf_biome_code,
    ecoregion_id: primaryNode?.ecoregion_id,
    iucn_category: primaryNode?.iucn_category,
    biome_id: dossier?.biome_id || primaryNode?.biome_id,
    category: primaryNode?.category
  });

  const handleAuthorize = async () => {
    if (authorizing) return;
    setAuthorizing(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/green-authorize', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug })
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'No se pudo autorizar.' }));
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Error al ejecutar ok-autorizo.');
        return;
      }
      setDossier((prev) => (prev ? { ...prev, publish_state: 'verde' } : prev));
      setPrimaryNode((prev) => (prev ? { ...prev, publish_state: 'verde' } : prev));
      setAuthNotice(
        `Promovido a verde (${Number(data.promoted_nodes || 0)} nodos · ${Number(data.promoted_edges || 0)} aristas).`
      );
      if (onAuthorized) {
        onAuthorized(slug, {
          promoted_nodes: Number(data.promoted_nodes || 0),
          promoted_edges: Number(data.promoted_edges || 0)
        });
      }
    } catch {
      setError('Error de conexión al ejecutar ok-autorizo.');
    } finally {
      setAuthorizing(false);
    }
  };

  const handleRefreshMedia = async (force = false) => {
    if (!slug || refreshingMedia) return;
    setRefreshingMedia(true);
    setRefreshMode(force ? 'force' : 'rag');
    setError(null);
    setAuthNotice(
      force
        ? 'Rebuscando 5 fotos nuevas en repositorios abiertos…'
        : 'Completando banco de revista e indexación RAG…'
    );
    try {
      const res = await fetch('/api/v1/green-ingest', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'refresh_media', slug, force })
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'No se pudo refrescar el lote de revista.' }));
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'No se pudieron obtener fotos de revista.');
        setAuthNotice(null);
        return;
      }
      const nextPool: MagazinePoolItem[] = Array.isArray(data.magazine_pool) ? data.magazine_pool : [];
      setHeroError(false);
      setMediaCacheBust(Date.now());
      setDossier((prev) =>
        prev
          ? {
              ...prev,
              magazine_pool: nextPool,
              hero_r2_key: data.hero_r2_key || prev.hero_r2_key
            }
          : prev
      );
      setPrimaryNode((prev) =>
        prev
          ? {
              ...prev,
              magazine_pool: nextPool,
              hero_image_url: data.hero_image_url || prev.hero_image_url
            }
          : prev
      );
      const rag = data.rag_summary;
      if (data.media_rag_stats) {
        setMediaRagStats(data.media_rag_stats);
      } else if (rag) {
        setMediaRagStats((prev) => ({
          r2_count: nextPool.length || prev?.r2_count || 0,
          d1_count: Math.max(nextPool.length, prev?.d1_count || 0),
          rag_count:
            Number(rag.vector_pending || 0) === 0
              ? Math.max(nextPool.length, Number(rag.vector_upserted || 0) + Number(rag.skipped_already_indexed || 0))
              : Number(rag.vector_upserted || 0),
          hero_vectorized: prev?.hero_vectorized
        }));
      }
      setAuthNotice(
        data.skipped
          ? 'Ya estaba respaldado e indexado (5/5 en R2, D1 y RAG). Usá «Rebuscar 5 fotos» si querés reemplazar el lote.'
          : data.reindexed_only
            ? `Re-indexado en Vectorize sin re-descargar (${Number(rag?.vector_upserted || 0)} vectores).`
            : nextPool.length > 0
              ? `Banco de revista actualizado: ${nextPool.length} fotos en R2 · RAG ${
                  Number(rag?.vector_pending || 0) > 0 ? `pendiente (${rag.vector_pending})` : 'indexado'
                }.`
              : 'No se encontraron candidatos nuevos que cumplan el filtro editorial (>= 1280px).'
      );
    } catch {
      setError('Error de conexión al ejecutar refresh_media.');
      setAuthNotice(null);
    } finally {
      setRefreshingMedia(false);
      setRefreshMode(null);
    }
  };

  const handleDiscardMagazineSlot = async (slot: string) => {
    if (!slug || discardingSlot || refreshingMedia) return;
    const confirmed = window.confirm(
      `¿Descartar la foto ${slot} del banco de revista? Luego podés recuperar el cupo con «Completar RAG» o «Rebuscar 5 fotos».`
    );
    if (!confirmed) return;

    setDiscardingSlot(slot);
    setError(null);
    setAuthNotice(null);
    try {
      const res = await fetch('/api/v1/green-ingest', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'discard_magazine_slot', slug, slot })
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'No se pudo descartar la foto.' }));
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Error al descartar la foto del banco de revista.');
        return;
      }
      const nextPool: MagazinePoolItem[] = Array.isArray(data.magazine_pool) ? data.magazine_pool : [];
      setHeroError(false);
      setMediaCacheBust(Date.now());
      setDossier((prev) => (prev ? { ...prev, magazine_pool: nextPool } : prev));
      setPrimaryNode((prev) => (prev ? { ...prev, magazine_pool: nextPool } : prev));
      if (data.media_rag_stats) {
        setMediaRagStats(data.media_rag_stats);
      }
      setAuthNotice(`Foto ${slot} descartada de R2, D1 y Vectorize. Cupo disponible para completar.`);
    } catch {
      setError('Error de conexión al descartar la foto.');
    } finally {
      setDiscardingSlot(null);
    }
  };

  const handlePromoteMagazineHero = async (r2Key: string) => {
    if (!slug || promotingKey) return;
    setPromotingKey(r2Key);
    setError(null);
    try {
      const res = await fetch('/api/v1/green-ingest', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'promote_magazine_hero', slug, r2_key: r2Key })
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'No se pudo promover como Hero.' }));
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Error al promover la foto como Hero.');
        return;
      }
      setHeroError(false);
      setMediaCacheBust(Date.now());
      setDossier((prev) => (prev ? { ...prev, hero_r2_key: data.hero_r2_key } : prev));
      setPrimaryNode((prev) => (prev ? { ...prev, hero_image_url: data.hero_image_url } : prev));
      setAuthNotice(`Hero actualizado en R2 (${data.hero_r2_key}).`);
    } catch {
      setError('Error de conexión al promover la foto como Hero.');
    } finally {
      setPromotingKey(null);
    }
  };

  const handleCopyMagazineManifest = async (pool: MagazinePoolItem[]) => {
    const creditsText = pool
      .map(
        (ph, idx) =>
          `${idx + 1}. ${ph.r2_key} | ${ph.layout_fit || 'editorial'} | ${ph.width || '?'}x${ph.height || '?'} | ${ph.author || 'Autor N/D'} (${ph.license || 'N/D'} · ${ph.source_repo || 'R2'}) — ${ph.source_url || ''}`
      )
      .join('\n');
    const payload = `CRÉDITOS BANCO DE REVISTA (${titleEs})\n${creditsText}\n\nMANIFEST JSON:\n${JSON.stringify(
      { slug, country, count: pool.length, items: pool },
      null,
      2
    )}`;
    try {
      await navigator.clipboard.writeText(payload);
      setCopyFeedback('Créditos y manifest JSON copiados al portapapeles.');
      setTimeout(() => setCopyFeedback(null), 3200);
    } catch {
      setCopyFeedback('No se pudo copiar automáticamente.');
    }
  };

  const formatLayoutFit = (fit?: string) => {
    if (fit === 'spread_16_9') return '16:9 Doble pág.';
    if (fit === 'editorial_3_2') return '3:2 Editorial';
    if (fit === 'cover_vertical') return 'Vertical Tapa';
    return fit || 'Editorial';
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex justify-end bg-black/45 backdrop-blur-[2px] font-['Plus_Jakarta_Sans',sans-serif]"
      role="dialog"
      aria-modal="true"
      aria-label={`Vista previa: ${titleEs}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full md:w-[50vw] max-w-[760px] h-full bg-[var(--cabina-bg)] text-[var(--cabina-text)] border-l border-[color:var(--cabina-border-strong)] shadow-2xl flex flex-col">
        {/* Cabecera fija del drawer */}
        <header className="shrink-0 flex items-center justify-between gap-3 px-5 py-3.5 bg-[var(--cabina-surface)] border-b border-[color:var(--cabina-border)]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full shrink-0 ${
                isYellow ? 'bg-[var(--yellow-dot)]' : 'bg-[var(--green-dot)]'
              }`}
            />
            <span
              className={`text-[11px] font-semibold uppercase tracking-wider ${
                isYellow ? 'text-[var(--yellow-text)]' : 'text-[var(--green-text)]'
              }`}
            >
              {isYellow ? 'Zona Amarilla · Borrador' : 'Verde · Publicado'}
            </span>
            <span className="rounded-full bg-[var(--green-surface)] border border-[color:var(--green-border)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--green-text)] uppercase">
              {country} · {kind}
            </span>
            {dossier?.wikidata_id && (
              <span className="text-[10.5px] font-mono text-[var(--cabina-text-muted)]">{dossier.wikidata_id}</span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar vista previa"
            className="rounded-lg px-2.5 py-1 text-sm font-semibold text-[var(--cabina-text-muted)] hover:bg-[var(--cabina-surface-subtle)] hover:text-[var(--cabina-text)] cursor-pointer"
          >
            ×
          </button>
        </header>

        {/* Cuerpo editorial scrollable */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 space-y-5">
          {loading ? (
            <div className="py-16 text-center text-xs text-[var(--cabina-text-muted)]">
              Cargando dossier desde Atlas Verde…
            </div>
          ) : error ? (
            <div className="rounded-xl border border-[color:var(--danger-border)] bg-[var(--danger-surface)] p-4 text-xs text-[var(--danger-text)]">
              {error}
            </div>
          ) : (
            <>
              {authNotice && (
                <div className="rounded-xl border border-[color:var(--green-border)] bg-[var(--green-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--green-text)]">
                  {authNotice}
                </div>
              )}

              {/* Hero visual directo desde proxy autenticado de R2 (fallback a hero_image_url solo si falta hero_r2_key) */}
              {heroSrc && !heroError && (
                <figure className="rounded-2xl overflow-hidden border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)]">
                  <img
                    src={heroSrc}
                    alt={titleEs}
                    className="w-full max-h-[260px] object-cover"
                    loading="lazy"
                    onError={() => setHeroError(true)}
                  />
                  {heroMeta.caption_es && (
                    <figcaption className="px-4 py-2 text-[11.5px] text-[var(--cabina-text-muted)] border-t border-[color:var(--cabina-border)]">
                      {heroMeta.caption_es}
                    </figcaption>
                  )}
                </figure>
              )}

              {/* Encabezado editorial estilo ParkDossierView + Doble Capa */}
              {(() => {
                const display = getGreenNodeDisplayLabels({
                  editorial_hook_es: dossier?.editorial_hook_es || primaryNode?.editorial_hook_es,
                  entity_kind: dossier?.entity_kind || primaryNode?.entity_kind,
                  category: primaryNode?.category,
                  wwf_biome_code: dossier?.wwf_biome_code || primaryNode?.wwf_biome_code,
                  iucn_category: primaryNode?.iucn_category,
                  country_es: primaryNode?.country_es || country,
                  biome_id: dossier?.biome_id || primaryNode?.biome_id
                });
                return (
                  <div className="space-y-2">
                    <div className="text-[11px] uppercase tracking-[0.18em] font-semibold text-[var(--green-text)]">
                      {display.hookLabel || heroMeta.eyebrow || `${country.toUpperCase()} · ATLAS VERDE`}
                    </div>
                    <h2 className="font-['Gloock',serif] text-2xl sm:text-3xl text-[var(--cabina-text)] leading-tight">
                      {titleEs}
                    </h2>
                    <div className="text-xs text-[var(--cabina-text-secondary)]">
                      {display.taxonomySubtitle}
                      {primaryNode?.scientific_name && <span className="italic"> · {primaryNode.scientific_name}</span>}
                    </div>
                    {display.technicalMeta && (
                      <div className="text-[10px] font-mono text-[var(--cabina-text-muted)] opacity-80">
                        {display.technicalMeta}
                      </div>
                    )}
                    {!heroSrc && heroMeta.caption_es && (
                      <p className="text-sm text-[var(--cabina-text-secondary)] leading-relaxed">{heroMeta.caption_es}</p>
                    )}
                  </div>
                );
              })()}

              {/* Cinta de motivos amarillos si aplica */}
              {isYellow && dossier?.yellow_reasons && dossier.yellow_reasons.length > 0 && (
                <div className="rounded-xl border border-[color:var(--yellow-border)] bg-[var(--yellow-surface)] p-4 space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--yellow-text)]">
                    Observaciones de revisión (Zona Amarilla)
                  </div>
                  <ul className="list-disc pl-5 text-xs text-[var(--yellow-text)] space-y-1">
                    {dossier.yellow_reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Metadatos / Facts */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-3">
                  <div className="text-[10.5px] uppercase tracking-wider text-[var(--cabina-text-muted)]">Bioma</div>
                  {(() => {
                    const biomePres = getGreenBiomePresentation({
                      editorial_hook_es: dossier?.editorial_hook_es || primaryNode?.editorial_hook_es,
                      wwf_biome_code: dossier?.wwf_biome_code || primaryNode?.wwf_biome_code,
                      ecoregion_id: primaryNode?.ecoregion_id,
                      iucn_category: primaryNode?.iucn_category,
                      biome_id: dossier?.biome_id || primaryNode?.biome_id,
                      category: primaryNode?.category
                    });
                    return (
                      <>
                        <div className="mt-0.5 font-semibold text-[var(--green-text)] truncate" title={biomePres.publicHubLabel}>
                          {biomePres.publicHubLabel}
                        </div>
                        {biomePres.taxonomyMetaLine && (
                          <div className="mt-0.5 text-[9.5px] font-mono text-[var(--cabina-text-muted)] truncate" title={biomePres.taxonomyMetaLine}>
                            {biomePres.taxonomyMetaLine}
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>
                <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-3">
                  <div className="text-[10.5px] uppercase tracking-wider text-[var(--cabina-text-muted)]">Altitud</div>
                  <div className="mt-0.5 font-semibold text-[var(--cabina-text)] tabular-nums">
                    {facts.elevation_range_m ||
                      (primaryNode?.elevation_m !== null && primaryNode?.elevation_m !== undefined
                        ? `${Math.round(primaryNode.elevation_m)} m`
                        : '—')}
                  </div>
                </div>
                <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-3">
                  <div className="text-[10.5px] uppercase tracking-wider text-[var(--cabina-text-muted)]">Superficie</div>
                  <div className="mt-0.5 font-semibold text-[var(--cabina-text)] tabular-nums">
                    {facts.area_km2 ? `${facts.area_km2} km²` : '—'}
                  </div>
                </div>
                <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-3">
                  <div className="text-[10.5px] uppercase tracking-wider text-[var(--cabina-text-muted)]">Creación</div>
                  <div className="mt-0.5 font-semibold text-[var(--cabina-text)] tabular-nums">
                    {facts.established_year || '—'}
                  </div>
                </div>
                <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-3">
                  <div className="text-[10.5px] uppercase tracking-wider text-[var(--cabina-text-muted)]">Coordenadas</div>
                  <div className="mt-0.5 font-semibold text-[var(--cabina-text)] tabular-nums">
                    {primaryNode && (primaryNode.lat || primaryNode.lng)
                      ? `${Number(primaryNode.lat).toFixed(2)}, ${Number(primaryNode.lng).toFixed(2)}`
                      : '—'}
                  </div>
                </div>
                <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-3">
                  <div className="text-[10.5px] uppercase tracking-wider text-[var(--cabina-text-muted)]">UNESCO</div>
                  <div className="mt-0.5 font-semibold text-[var(--cabina-text)]">
                    {facts.unesco ? 'Sí' : 'No declarado'}
                  </div>
                </div>
              </div>

              {/* Resumen editorial */}
              {(dossier?.summary_md || primaryNode?.summary_es) && (
                <section className="rounded-2xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-4 sm:p-5 space-y-2.5">
                  <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[var(--green-text)]">
                    Síntesis de campo
                  </h3>
                  <div className="space-y-2.5 text-sm leading-relaxed text-[var(--cabina-text-secondary)]">
                    {String(dossier?.summary_md || primaryNode?.summary_es || '')
                      .split(/\n{2,}/)
                      .map((p) => p.trim())
                      .filter(Boolean)
                      .map((para, idx) => (
                        <p key={idx}>{para}</p>
                      ))}
                  </div>
                </section>
              )}

              {/* Las 5 capas editoriales */}
              {dossier && (
                <section className="space-y-3">
                  <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[var(--cabina-text-muted)]">
                    Capas del dossier
                  </h3>
                  <div className="space-y-2.5">
                    {LAYER_META.map(({ key, label }) => {
                      const val = String(layers[key] || '').trim();
                      const words = val ? val.split(/\s+/).filter(Boolean).length : 0;
                      return (
                        <div
                          key={key}
                          className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-4 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-['Gloock',serif] text-base text-[var(--cabina-text)]">{label}</h4>
                            <span
                              className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                                words < 40
                                  ? 'bg-[var(--yellow-surface)] text-[var(--yellow-text)] border border-[color:var(--yellow-border)]'
                                  : 'bg-[var(--green-surface)] text-[var(--green-text)] border border-[color:var(--green-border)]'
                              }`}
                            >
                              {words} palabras
                            </span>
                          </div>
                          <p className="text-xs sm:text-[13px] leading-relaxed text-[var(--cabina-text-secondary)]">
                            {val || 'Sin contenido redactado para esta capa.'}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Banco de Revista (magazine-pool) */}
              {(() => {
                const pool =
                  (dossier?.magazine_pool && dossier.magazine_pool.length > 0
                    ? dossier.magazine_pool
                    : primaryNode?.magazine_pool) || [];
                const r2Count = mediaRagStats ? mediaRagStats.r2_count : pool.length;
                const d1Count = mediaRagStats ? mediaRagStats.d1_count : 0;
                const ragCount = mediaRagStats ? mediaRagStats.rag_count : 0;
                const isFullyIndexed = r2Count >= 5 && d1Count >= 5 && ragCount >= 5;
                return (
                  <section className="rounded-2xl border border-[color:var(--green-border)] bg-[var(--cabina-surface)] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[var(--green-text)]">
                          Banco de Revista ({pool.length}/5 fotos en R2)
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-[var(--cabina-text-muted)]">
                          <span>magazine-pool/{slugifyCountry(country)}/{slug}/</span>
                          <span
                            className={`rounded-full px-2 py-0.5 border font-sans font-semibold ${
                              isFullyIndexed
                                ? 'bg-[var(--green-surface)] text-[var(--green-text)] border-[color:var(--green-border)]'
                                : 'bg-[var(--yellow-surface)] text-[var(--yellow-text)] border-[color:var(--yellow-border)]'
                            }`}
                          >
                            R2: {r2Count}/5 · D1: {d1Count}/5 · {ragCount > 0 ? `RAG: ${ragCount}/5` : 'RAG pendiente'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {pool.length > 0 && (
                          <button
                            type="button"
                            onClick={() => handleCopyMagazineManifest(pool)}
                            className="rounded-full border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--cabina-text-secondary)] hover:opacity-90 cursor-pointer"
                          >
                            Copiar créditos + manifest JSON
                          </button>
                        )}
                        {!isFullyIndexed && (
                          <button
                            type="button"
                            disabled={refreshingMedia || discardingSlot !== null}
                            onClick={() => handleRefreshMedia(false)}
                            className="rounded-full border border-[color:var(--green-border)] bg-[var(--green-surface)] hover:bg-[var(--green-surface-hover)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--green-text)] cursor-pointer disabled:opacity-50"
                          >
                            {refreshingMedia && refreshMode === 'rag'
                              ? 'Buscando fotos…'
                              : pool.length === 0
                                ? 'Buscar fotos revista'
                                : 'Completar RAG'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={refreshingMedia || discardingSlot !== null}
                          onClick={() => handleRefreshMedia(true)}
                          title="Limpiar lote actual y rebuscar 5 fotos nuevas en repositorios abiertos"
                          className="rounded-full border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] hover:opacity-90 px-2.5 py-1 text-[10.5px] font-semibold text-[var(--cabina-text-secondary)] cursor-pointer disabled:opacity-50"
                        >
                          {refreshingMedia && refreshMode === 'force' ? 'Rebuscando...' : 'Rebuscar 5 fotos'}
                        </button>
                      </div>
                    </div>

                    {copyFeedback && (
                      <div className="text-[11px] font-medium text-[var(--green-text)]">{copyFeedback}</div>
                    )}

                    {pool.length === 0 ? (
                      <p className="text-xs text-[var(--cabina-text-muted)]">
                        Todavía no hay fotos de revista descargadas para esta ficha. Tocá «Buscar fotos revista» para ejecutar la cascada multi-repo sin tocar el texto.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {pool.map((ph, idx) => {
                          const hasKey = Boolean(ph.r2_key && ph.r2_key.startsWith('magazine-pool/'));
                          const slotMatch = String(ph.r2_key || '').match(/\/(\d{2})\.[^.]+$/);
                          const slotNum = slotMatch ? slotMatch[1] : String(idx + 1).padStart(2, '0');
                          const cacheVersion = encodeURIComponent(String(dossier?.updated_at || mediaCacheBust));
                          const imgSrc = hasKey
                            ? `/api/v1/green-magazine-asset?key=${encodeURIComponent(ph.r2_key)}&v=${cacheVersion}&t=${mediaCacheBust}`
                            : ph.source_url || '';
                          const downloadHref = hasKey
                            ? `/api/v1/green-magazine-asset?key=${encodeURIComponent(ph.r2_key)}&download=1`
                            : ph.source_url || '#';
                          return (
                            <figure
                              key={ph.r2_key || idx}
                              className="rounded-xl overflow-hidden border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] flex flex-col"
                            >
                              <div className="relative h-32 w-full bg-[var(--cabina-bg)]">
                                {imgSrc && (
                                  <img
                                    src={imgSrc}
                                    alt={`${titleEs} · revista ${idx + 1}`}
                                    loading="lazy"
                                    className="w-full h-full object-cover"
                                  />
                                )}
                                <span className="absolute top-2 left-2 rounded-full bg-[var(--cabina-surface)]/90 border border-[color:var(--green-border)] px-2 py-0.5 text-[9.5px] font-semibold text-[var(--green-text)]">
                                  {formatLayoutFit(ph.layout_fit)}
                                </span>
                                {ph.width && ph.height && (
                                  <span className="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[9.5px] font-mono text-white">
                                    {ph.width}×{ph.height}
                                  </span>
                                )}
                              </div>
                              <figcaption className="p-2.5 space-y-1.5 flex-1 flex flex-col justify-between">
                                <div className="text-[10.5px] leading-snug text-[var(--cabina-text-secondary)]">
                                  <div className="font-semibold text-[var(--cabina-text)] truncate">
                                    {ph.author || 'Autor N/D'}
                                  </div>
                                  <div className="text-[var(--cabina-text-muted)] truncate">
                                    {ph.source_repo || 'R2'} · {ph.license || 'CC'}
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[color:var(--cabina-border)] text-[10.5px] font-semibold">
                                  <a
                                    href={downloadHref}
                                    download
                                    className="text-[var(--green-text)] hover:underline"
                                  >
                                    Descargar original
                                  </a>
                                  {hasKey && (
                                    <button
                                      type="button"
                                      disabled={discardingSlot !== null || promotingKey !== null || refreshingMedia}
                                      onClick={() => handleDiscardMagazineSlot(slotNum)}
                                      className="text-[var(--danger-text)] hover:underline cursor-pointer disabled:opacity-50"
                                    >
                                      {discardingSlot === slotNum ? 'Descartando…' : 'Descartar'}
                                    </button>
                                  )}
                                  {hasKey && (
                                    <button
                                      type="button"
                                      disabled={promotingKey !== null || discardingSlot !== null}
                                      onClick={() => handlePromoteMagazineHero(ph.r2_key)}
                                      className="ml-auto text-[var(--cabina-accent)] hover:underline cursor-pointer disabled:opacity-50"
                                    >
                                      {promotingKey === ph.r2_key ? 'Aplicando…' : 'Usar como Hero'}
                                    </button>
                                  )}
                                </div>
                              </figcaption>
                            </figure>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* Conexiones en grafo (1 salto) */}
              {relatedNodes.length > 1 && (
                <section className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-4 space-y-2">
                  <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[var(--cabina-text-muted)]">
                    Red inmediata ({relatedNodes.length} nodos · {edges.length} aristas)
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {relatedNodes
                      .filter((n) => n.slug !== slug)
                      .map((n) => (
                        <span
                          key={n.id}
                          className="rounded-full bg-[var(--cabina-surface-subtle)] border border-[color:var(--cabina-border)] px-2.5 py-1 text-[11px] text-[var(--cabina-text-secondary)]"
                        >
                          {n.title_es}
                        </span>
                      ))}
                  </div>
                </section>
              )}

              {/* Atribución y licencia */}
              <footer className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] p-3.5 text-[11.5px] text-[var(--cabina-text-muted)] flex flex-wrap items-center justify-between gap-2">
                <div>
                  Licencia: <strong className="text-[var(--cabina-text-secondary)]">{dossier?.license || 'CC BY-SA 4.0'}</strong>
                </div>
                {dossier?.source_url && (
                  <a
                    href={dossier.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[var(--green-text)] font-semibold hover:underline"
                  >
                    Ver fuente original ↗
                  </a>
                )}
              </footer>
            </>
          )}
        </div>

        {/* Barra de acción fija inferior */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 bg-[var(--cabina-surface)] border-t border-[color:var(--cabina-border)]">
          <div className="flex flex-wrap items-center gap-2">
            {isYellow && (
              <button
                type="button"
                disabled={authorizing || loading}
                onClick={handleAuthorize}
                className="px-3.5 py-2 rounded-full bg-[var(--yellow-surface)] border border-[color:var(--yellow-border)] text-[var(--yellow-text)] text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
              >
                {authorizing ? 'Autorizando…' : 'ok-autorizo'}
              </button>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => setSheetOpen(true)}
              className="px-3.5 py-2 rounded-full bg-[var(--green-cta-bg)] hover:bg-[var(--green-cta-hover)] text-[var(--green-cta-text)] text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
            >
              Ver ficha armada
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => setMagazineOpen(true)}
              className="px-3.5 py-2 rounded-full bg-[#1C2A22] hover:bg-[#263A2E] text-[#F4F1EA] text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
            >
              Ver magazine
            </button>
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-2 text-xs font-medium text-[var(--cabina-text-muted)] hover:text-[var(--green-text)] no-underline transition-colors"
            >
              Abrir HTML público ↗
            </a>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-full border border-[color:var(--cabina-border)] bg-transparent hover:bg-[var(--cabina-surface-subtle)] text-xs text-[var(--cabina-text-secondary)] cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>

      {/* Modal: Ver ficha armada */}
      <GreenEditorialSheetModal
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onOpenMagazine={() => {
          setSheetOpen(false);
          setMagazineOpen(true);
        }}
        publicUrl={publicUrl}
        mediaVersion={mediaCacheBust}
        slug={slug}
        titleEs={titleEs}
        country={country}
        kind={kind}
        isYellow={isYellow}
        heroR2Key={dossier?.hero_r2_key || null}
        heroFallbackUrl={primaryNode?.hero_image_url || null}
        heroCaption={heroMeta.caption_es || null}
        summaryMd={dossier?.summary_md || primaryNode?.summary_es || ''}
        facts={facts}
        layers={layers}
        magazinePool={activePool}
        relatedNodes={relatedNodes}
        biomeMeta={{
          publicHubLabel: biomePres.publicHubLabel,
          taxonomyMetaLine: biomePres.taxonomyMetaLine,
          ecoregionId: primaryNode?.ecoregion_id || null,
          iucnCategory: primaryNode?.iucn_category || null,
          wikidataId: dossier?.wikidata_id || null,
          lat: primaryNode?.lat ?? null,
          lng: primaryNode?.lng ?? null,
          elevationM: primaryNode?.elevation_m ?? null,
          scientificName: primaryNode?.scientific_name || null,
          license: dossier?.license || null,
          sourceUrl: dossier?.source_url || null
        }}
      />

      {/* Modal: Ver magazine 3D */}
      <GreenMagazineViewerModal
        open={magazineOpen}
        onClose={() => setMagazineOpen(false)}
        mediaVersion={mediaCacheBust}
        slug={slug}
        titleEs={titleEs}
        country={country}
        kind={kind}
        heroR2Key={dossier?.hero_r2_key || null}
        heroFallbackUrl={primaryNode?.hero_image_url || null}
        heroCaption={heroMeta.caption_es || null}
        summaryMd={dossier?.summary_md || primaryNode?.summary_es || ''}
        facts={facts}
        layers={layers}
        magazinePool={activePool}
        relatedNodes={relatedNodes}
        biomeMeta={{
          publicHubLabel: biomePres.publicHubLabel,
          taxonomyMetaLine: biomePres.taxonomyMetaLine,
          ecoregionId: primaryNode?.ecoregion_id || null,
          iucnCategory: primaryNode?.iucn_category || null,
          wikidataId: dossier?.wikidata_id || null,
          lat: primaryNode?.lat ?? null,
          lng: primaryNode?.lng ?? null,
          elevationM: primaryNode?.elevation_m ?? null,
          scientificName: primaryNode?.scientific_name || null,
          license: dossier?.license || null,
          sourceUrl: dossier?.source_url || null
        }}
      />
    </div>
  );
};
