import React, { useEffect, useState } from 'react';
import {
  buildGreenPublicUrl,
  getGreenBiomePresentation,
  getGreenNodeDisplayLabels
} from '../../lib/greenAtlasLensAdapter';
import { GreenEditorialSheetModal } from './GreenEditorialSheetModal';
import { GreenMagazineViewerModal, type MagazineEditionData } from './GreenMagazineViewerModal';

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
  magazine_edition?: MagazineEditionData | null;
  r2_folder?: string | null;
  isbn_code?: string | null;
  collection_type?: string | null;
  park_scope?: string | null;
  dossier_path?: string | null;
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

type DeskTab = 'ficha' | 'fotos_guion' | 'magazine';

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

export const GreenDossierPreviewDrawer: React.FC<GreenDossierPreviewDrawerProps> = ({
  slug,
  onClose,
  onAuthorized
}) => {
  const [activeTab, setActiveTab] = useState<DeskTab>('ficha');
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
  const [producingEdition, setProducingEdition] = useState(false);
  const [regeneratingSpread, setRegeneratingSpread] = useState<number | null>(null);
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

  useEffect(() => {
    if (!slug) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sheetOpen) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slug, onClose, sheetOpen]);

  useEffect(() => {
    if (!slug) {
      setDossier(null);
      setPrimaryNode(null);
      setRelatedNodes([]);
      setEdges([]);
      setError(null);
      setAuthNotice(null);
      setSheetOpen(false);
      setActiveTab('ficha');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setHeroError(false);
    setSheetOpen(false);
    setActiveTab('ficha');
    setMediaCacheBust(Date.now());

    (async () => {
      try {
        const res = await fetch(`/api/v1/green-graph?slug=${encodeURIComponent(slug)}`, {
          credentials: 'include'
        });
        const data = await res.json().catch(() => ({ ok: false, error: 'Respuesta inválida del servidor.' }));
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
  const entityKind = dossier?.entity_kind || primaryNode?.entity_kind || null;
  const facts = dossier?.dossier?.facts || {};
  const heroMeta = dossier?.dossier?.hero || {};
  const layers = dossier?.dossier?.layers || {};
  const heroSrc = dossier?.hero_r2_key
    ? `/api/v1/green-magazine-asset?key=${encodeURIComponent(dossier.hero_r2_key)}&v=${encodeURIComponent(String(mediaCacheBust))}`
    : primaryNode?.hero_image_url || null;
  const publicUrl = buildGreenPublicUrl({
    slug,
    country,
    kind,
    entity_kind: entityKind,
    dossier_path: dossier?.dossier_path || null
  });
  const activePool =
    (dossier?.magazine_pool && dossier.magazine_pool.length > 0
      ? dossier.magazine_pool
      : primaryNode?.magazine_pool) || [];
  const edition = dossier?.magazine_edition || null;
  const hasEdition = Boolean(
    edition && edition.cover && edition.prologue && Array.isArray(edition.spreads) && edition.spreads.length === 5
  );
  const activeR2Folder = dossier?.r2_folder || edition?.r2_folder || null;
  const activeIsbnCode = dossier?.isbn_code || edition?.back_cover?.isbn_mockup || null;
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
        `Publicado en Verde (${data.promoted_nodes ?? 1} nodo(s), ${data.promoted_edges ?? 0} arista(s)).`
      );
      onAuthorized?.(slug, {
        promoted_nodes: data.promoted_nodes,
        promoted_edges: data.promoted_edges
      });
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

  const handleProduceMagazineEdition = async (force = false, spreadIndex?: number) => {
    if (!slug || producingEdition || regeneratingSpread !== null) return;
    if (spreadIndex !== undefined) {
      setRegeneratingSpread(spreadIndex);
    } else {
      setProducingEdition(true);
    }
    setError(null);
    setAuthNotice(
      spreadIndex !== undefined
        ? `Regenerando pliego ${spreadIndex + 1} con Director Editorial + Juez Multimodal…`
        : 'Produciendo Edición Magazine (4 pliegos + Juez Visual Multimodal, ~12–22 s)…'
    );
    try {
      const payload: Record<string, unknown> = { slug };
      if (force) payload.force = true;
      if (spreadIndex !== undefined) payload.spreadIndex = spreadIndex;

      const res = await fetch('/api/v1/green-magazine-director', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'No se pudo generar la Edición Magazine.' }));
      if (!res.ok || !data?.ok || !data?.edition) {
        setError(data?.error || 'Error en green-magazine-director.');
        setAuthNotice(null);
        return;
      }
      setMediaCacheBust(Date.now());
      setDossier((prev) =>
        prev
          ? {
              ...prev,
              magazine_edition: data.edition,
              r2_folder: data.r2_folder || data.edition?.r2_folder || prev.r2_folder,
              isbn_code: data.isbn_code || data.edition?.back_cover?.isbn_mockup || prev.isbn_code,
              collection_type: data.collection_type || data.edition?.collection_type || prev.collection_type
            }
          : {
              slug,
              country,
              kind: (kind as 'parque' | 'region' | 'bioma') || 'parque',
              title_es: titleEs,
              wikidata_id: null,
              biome_id: primaryNode?.biome_id || null,
              vibe_theme: null,
              summary_md: primaryNode?.summary_es || '',
              dossier: {},
              hero_r2_key: null,
              gallery: [],
              magazine_edition: data.edition,
              r2_folder: data.r2_folder || data.edition?.r2_folder || null,
              isbn_code: data.isbn_code || data.edition?.back_cover?.isbn_mockup || null,
              source_url: null,
              license: 'CC BY-SA 4.0',
              publish_state: effectiveState,
              yellow_reasons: []
            }
      );
      setAuthNotice(
        spreadIndex !== undefined
          ? `Pliego ${spreadIndex + 1} regenerado en ${Math.round((data.generation_ms || 0) / 1000)} s.`
          : data.cached
            ? 'Edición Magazine cargada desde caché en D1 ($0 tokens).'
            : `Edición Magazine producida (${Math.round((data.generation_ms || 0) / 1000)} s).`
      );
      if (spreadIndex === undefined) {
        setActiveTab('magazine');
      }
    } catch {
      setError('Error de conexión con /api/v1/green-magazine-director.');
      setAuthNotice(null);
    } finally {
      setProducingEdition(false);
      setRegeneratingSpread(null);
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

  const r2Count = mediaRagStats ? mediaRagStats.r2_count : activePool.length;
  const d1Count = mediaRagStats ? mediaRagStats.d1_count : 0;
  const ragCount = mediaRagStats ? mediaRagStats.rag_count : 0;
  const isFullyIndexed = r2Count >= 5 && d1Count >= 5 && ragCount >= 5;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 backdrop-blur-[3px] p-2 sm:p-4 font-['Plus_Jakarta_Sans',sans-serif]"
      role="dialog"
      aria-modal="true"
      aria-label={`Mesa editorial: ${titleEs}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-[94vw] max-w-[1440px] h-[92vh] rounded-2xl overflow-hidden bg-[var(--cabina-bg)] text-[var(--cabina-text)] border border-[color:var(--cabina-border-strong)] shadow-2xl flex flex-col">
        {/* Barra superior fija de Mesa Editorial */}
        <header className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-3 bg-[var(--cabina-surface)] border-b border-[color:var(--cabina-border)]">
          {/* Izquierda: Volver al Grafo + Título + Semáforo */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] hover:opacity-90 px-3 py-1.5 text-[11px] font-semibold text-[var(--cabina-text)] cursor-pointer shrink-0"
            >
              ← Volver al Grafo
            </button>
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full shrink-0 ${
                isYellow ? 'bg-[var(--yellow-dot)]' : 'bg-[var(--green-dot)]'
              }`}
              title={isYellow ? 'Zona Amarilla · Borrador' : 'Verde · Publicado'}
            />
            <span className="font-['Gloock',serif] text-base sm:text-lg truncate text-[var(--cabina-text)]">
              {titleEs}
            </span>
            {isYellow && (
              <button
                type="button"
                disabled={authorizing || loading}
                onClick={handleAuthorize}
                className="rounded-full bg-[var(--yellow-surface)] border border-[color:var(--yellow-border)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--yellow-text)] cursor-pointer disabled:opacity-50 shrink-0"
              >
                {authorizing ? 'Autorizando…' : 'ok-autorizo'}
              </button>
            )}
          </div>

          {/* Centro: 3 Pestañas de Mesa Editorial */}
          <nav className="inline-flex rounded-full border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] p-0.5 text-[11px]">
            {(
              [
                { id: 'ficha', label: '1. Ficha Editorial' },
                { id: 'fotos_guion', label: '2. Fotos y Guion' },
                { id: 'magazine', label: '3. Magazine 3D' }
              ] as Array<{ id: DeskTab; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`rounded-full px-3 py-1 font-semibold cursor-pointer transition-colors ${
                  activeTab === t.id
                    ? 'bg-[var(--green-cta-bg)] text-[var(--green-cta-text)] shadow-xs'
                    : 'text-[var(--cabina-text-secondary)] hover:text-[var(--cabina-text)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          {/* Derecha: Persistencia + Producir Magazine (IA) + Abrir HTML público */}
          <div className="flex flex-wrap items-center gap-2">
            {activeR2Folder && (
              <span
                className="hidden xl:inline-block rounded-full border border-[color:var(--green-border)] bg-[var(--green-surface)]/70 px-2.5 py-1 text-[9.5px] font-mono text-[var(--green-text)] max-w-[260px] truncate"
                title={`Guardado en R2: ${activeR2Folder} · D1 · RAG`}
              >
                R2: {activeR2Folder} · D1 · RAG
              </span>
            )}
            <button
              type="button"
              disabled={producingEdition || loading}
              onClick={() => handleProduceMagazineEdition(true)}
              className="rounded-full bg-[#1C2A22] hover:bg-[#263A2E] text-[#F4F1EA] px-3 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50 transition-colors"
            >
              {producingEdition
                ? 'Produciendo…'
                : hasEdition
                  ? 'Regenerar 14 págs (IA)'
                  : 'Producir 14 págs (IA)'}
            </button>
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full border border-[color:var(--cabina-border)] bg-transparent hover:bg-[var(--cabina-surface-subtle)] px-3 py-1.5 text-[11px] font-semibold text-[var(--green-text)] no-underline"
            >
              Abrir HTML público ↗
            </a>
          </div>
        </header>

        {/* Avisos globales inline */}
        {(error || authNotice) && (
          <div className="shrink-0 px-5 py-2 border-b border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
            {error ? (
              <span className="font-semibold text-[var(--danger-text)]">{error}</span>
            ) : (
              <span className="font-semibold text-[var(--green-text)]">{authNotice}</span>
            )}
            <button
              type="button"
              onClick={() => {
                setError(null);
                setAuthNotice(null);
              }}
              className="text-[10.5px] text-[var(--cabina-text-muted)] hover:underline cursor-pointer"
            >
              Ocultar
            </button>
          </div>
        )}

        {/* Contenido según pestaña activa */}
        {loading ? (
          <div className="flex-1 flex items-center justify-center text-xs text-[var(--cabina-text-muted)]">
            Cargando dossier desde Atlas Verde…
          </div>
        ) : activeTab === 'magazine' ? (
          <div className="flex-1 min-h-0 overflow-hidden">
            <GreenMagazineViewerModal
              open={true}
              embedded={true}
              onClose={() => setActiveTab('ficha')}
              mediaVersion={mediaCacheBust}
              slug={slug}
              titleEs={titleEs}
              country={country}
              kind={kind}
              entityKind={entityKind}
              dossierPath={dossier?.dossier_path || null}
              r2Folder={activeR2Folder}
              isbnCode={activeIsbnCode}
              heroR2Key={dossier?.hero_r2_key || null}
              heroFallbackUrl={primaryNode?.hero_image_url || null}
              edition={edition}
              producingEdition={producingEdition}
              onProduceEdition={(force) => handleProduceMagazineEdition(Boolean(force))}
              magazinePool={activePool}
              relatedNodes={relatedNodes}
              biomeMeta={{
                publicHubLabel: biomePres.publicHubLabel,
                taxonomyMetaLine: biomePres.taxonomyMetaLine,
                ecoregionId: primaryNode?.ecoregion_id || null,
                iucnCategory: primaryNode?.iucn_category || null,
                wikidataId: dossier?.wikidata_id || null,
                license: dossier?.license || null,
                sourceUrl: dossier?.source_url || null
              }}
            />
          </div>
        ) : activeTab === 'fotos_guion' ? (
          <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Columna 1: Banco de Revista (magazine-pool) */}
              <section className="rounded-2xl border border-[color:var(--green-border)] bg-[var(--cabina-surface)] p-4 sm:p-5 space-y-3.5 h-fit">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[var(--green-text)]">
                      Banco de Revista ({activePool.length}/5 fotos en R2)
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
                    {activePool.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleCopyMagazineManifest(activePool)}
                        className="rounded-full border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] px-2.5 py-1 text-[10.5px] font-semibold text-[var(--cabina-text-secondary)] hover:opacity-90 cursor-pointer"
                      >
                        Copiar créditos + JSON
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
                          : activePool.length === 0
                            ? 'Buscar fotos revista'
                            : 'Completar RAG'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={refreshingMedia || discardingSlot !== null}
                      onClick={() => handleRefreshMedia(true)}
                      className="rounded-full border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] hover:opacity-90 px-2.5 py-1 text-[10.5px] font-semibold text-[var(--cabina-text-secondary)] cursor-pointer disabled:opacity-50"
                    >
                      {refreshingMedia && refreshMode === 'force' ? 'Rebuscando...' : 'Rebuscar 5 fotos'}
                    </button>
                  </div>
                </div>

                {copyFeedback && (
                  <div className="text-[11px] font-medium text-[var(--green-text)]">{copyFeedback}</div>
                )}

                {activePool.length === 0 ? (
                  <p className="text-xs text-[var(--cabina-text-muted)]">
                    Todavía no hay fotos de revista descargadas para esta ficha. Tocá «Buscar fotos revista» para ejecutar la cascada multi-repo.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activePool.map((ph, idx) => {
                      const hasKey = Boolean(ph.r2_key && ph.r2_key.startsWith('magazine-pool/'));
                      const slotMatch = String(ph.r2_key || '').match(/\/(\d{2})\.[^.]+$/);
                      const slotNum = slotMatch ? slotMatch[1] : String(idx + 1).padStart(2, '0');
                      const imgSrc = hasKey
                        ? `/api/v1/green-magazine-asset?key=${encodeURIComponent(ph.r2_key)}&v=${mediaCacheBust}`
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
                              <a href={downloadHref} download className="text-[var(--green-text)] hover:underline">
                                Descargar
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

              {/* Columna 2: Guion Editorial y Pliegos del Magazine */}
              <section className="rounded-2xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-4 sm:p-5 space-y-3.5 h-fit">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[var(--green-text)]">
                      Guion del Libro Magazine (14 págs · 5 pliegos)
                    </h3>
                    <p className="text-[11px] text-[var(--cabina-text-muted)]">
                      {hasEdition
                        ? `Modelo ${edition!.script_model || 'SMART'} · ${edition!.updated_at?.slice(0, 16) || 'Persistido en D1'}`
                        : 'Aún sin edición generada para este nodo.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={producingEdition}
                    onClick={() => handleProduceMagazineEdition(hasEdition)}
                    className="rounded-full bg-[#1C2A22] hover:bg-[#263A2E] text-[#F4F1EA] px-3 py-1 text-[10.5px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {producingEdition
                      ? 'Produciendo…'
                      : hasEdition
                        ? 'Regenerar edición completa'
                        : 'Producir edición (IA)'}
                  </button>
                </div>

                {!hasEdition ? (
                  <div className="rounded-xl border border-dashed border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] p-5 text-xs text-[var(--cabina-text-muted)] space-y-2">
                    <p>
                      Tocá «Producir edición (IA)» para redactar 4 pliegos documentales y curar las fotografías con el Juez Visual Multimodal (Wikimedia + NASA + Openverse + Pexels).
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {edition!.spreads.map((sp, idx) => {
                      const spPhotoSrc = sp.photo?.r2_key
                        ? `/api/v1/green-magazine-asset?key=${encodeURIComponent(sp.photo.r2_key)}&v=${mediaCacheBust}`
                        : null;
                      return (
                        <article
                          key={sp.id || idx}
                          className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] p-3.5 flex gap-3 items-start"
                        >
                          <div className="w-24 h-20 rounded-lg overflow-hidden shrink-0 bg-[var(--cabina-bg)] border border-[color:var(--cabina-border)] flex items-center justify-center">
                            {spPhotoSrc ? (
                              <img src={spPhotoSrc} alt={sp.headline} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-[9px] font-mono text-[var(--cabina-text-muted)] px-1 text-center">
                                Cita tipográfica
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--green-text)]">
                                Pliego {idx + 1} · {sp.chapter_label}
                              </span>
                              <button
                                type="button"
                                disabled={regeneratingSpread !== null || producingEdition}
                                onClick={() => handleProduceMagazineEdition(false, idx)}
                                className="rounded-full border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--cabina-text-secondary)] hover:text-[var(--green-text)] cursor-pointer disabled:opacity-50 shrink-0"
                              >
                                {regeneratingSpread === idx ? 'Regenerando…' : 'Regenerar pliego'}
                              </button>
                            </div>
                            <div className="text-xs font-semibold text-[var(--cabina-text)] truncate">{sp.headline}</div>
                            {sp.lead_quote && (
                              <p className="text-[11px] italic text-[var(--cabina-text-muted)] line-clamp-2">
                                «{sp.lead_quote}»
                              </p>
                            )}
                            <div className="text-[9.5px] font-mono text-[var(--cabina-text-muted)]">
                              layout: {sp.layout_style}
                              {sp.photo?.source_repo ? ` · ${sp.photo.source_repo}` : ''}
                              {sp.photo?.aesthetic_score ? ` · ★${sp.photo.aesthetic_score}/${sp.photo.coherence_score}` : ''}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        ) : (
          /* Pestaña 1: Ficha Editorial */
          <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-6">
            <div className="mx-auto max-w-5xl space-y-6">
              {/* Hero visual directo desde proxy autenticado de R2 */}
              {heroSrc && !heroError && (
                <figure className="rounded-2xl overflow-hidden border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)]">
                  <img
                    src={heroSrc}
                    alt={titleEs}
                    className="w-full max-h-[340px] object-cover"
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

              {/* Encabezado Doble Capa + CTA Ficha Armada */}
              {(() => {
                const display = getGreenNodeDisplayLabels({
                  editorial_hook_es: dossier?.editorial_hook_es || primaryNode?.editorial_hook_es,
                  entity_kind: dossier?.entity_kind || primaryNode?.entity_kind,
                  category: primaryNode?.category,
                  wwf_biome_code: dossier?.wwf_biome_code || primaryNode?.wwf_biome_code,
                  ecoregion_id: primaryNode?.ecoregion_id,
                  iucn_category: primaryNode?.iucn_category,
                  country_es: primaryNode?.country_es || country,
                  biome_id: dossier?.biome_id || primaryNode?.biome_id
                });
                return (
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="text-[11px] uppercase tracking-[0.18em] font-semibold text-[var(--green-text)]">
                        {display.hookLabel || heroMeta.eyebrow || `${country.toUpperCase()} · ATLAS VERDE`}
                      </div>
                      <h2 className="font-['Gloock',serif] text-2xl sm:text-4xl text-[var(--cabina-text)] leading-tight">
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
                    </div>

                    <button
                      type="button"
                      onClick={() => setSheetOpen(true)}
                      className="rounded-full bg-[var(--green-cta-bg)] hover:bg-[var(--green-cta-hover)] text-[var(--green-cta-text)] px-4 py-2 text-xs font-semibold cursor-pointer transition-colors"
                    >
                      Ver ficha armada (IMAX)
                    </button>
                  </div>
                );
              })()}

              {/* Motivos Zona Amarilla */}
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
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-3">
                  <div className="text-[10.5px] uppercase tracking-wider text-[var(--cabina-text-muted)]">Bioma</div>
                  <div className="mt-0.5 font-semibold text-[var(--green-text)] truncate" title={biomePres.publicHubLabel}>
                    {biomePres.publicHubLabel}
                  </div>
                  {biomePres.taxonomyMetaLine && (
                    <div
                      className="mt-0.5 text-[9.5px] font-mono text-[var(--cabina-text-muted)] truncate"
                      title={biomePres.taxonomyMetaLine}
                    >
                      {biomePres.taxonomyMetaLine}
                    </div>
                  )}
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
              </div>

              {/* Síntesis editorial */}
              {(dossier?.summary_md || primaryNode?.summary_es) && (
                <section className="rounded-2xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-5 space-y-2.5">
                  <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[var(--green-text)]">
                    Síntesis editorial
                  </h3>
                  <div className="text-sm leading-relaxed text-[var(--cabina-text)] space-y-2.5 whitespace-pre-line">
                    {dossier?.summary_md || primaryNode?.summary_es}
                  </div>
                </section>
              )}

              {/* 5 Capas sustantivas */}
              <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {LAYER_META.map((layer) => {
                  const text = layers[layer.key];
                  if (!text) return null;
                  return (
                    <article
                      key={layer.key}
                      className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-4 space-y-1.5"
                    >
                      <h4 className="font-['Gloock',serif] text-base text-[var(--cabina-text)]">{layer.label}</h4>
                      <p className="text-xs leading-relaxed text-[var(--cabina-text-secondary)]">{text}</p>
                    </article>
                  );
                })}
              </section>

              {/* Red inmediata */}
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

              {/* Pie de atribución */}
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
            </div>
          </div>
        )}
      </div>

      {/* Modal Full-Screen IMAX: Ver ficha armada */}
      <GreenEditorialSheetModal
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onOpenMagazine={() => {
          setSheetOpen(false);
          setActiveTab('magazine');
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
    </div>
  );
};
