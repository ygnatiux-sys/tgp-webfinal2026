import React, { useEffect, useState } from 'react';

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

  useEffect(() => {
    if (!slug) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slug, onClose]);

  useEffect(() => {
    if (!slug) {
      setDossier(null);
      setPrimaryNode(null);
      setRelatedNodes([]);
      setEdges([]);
      setError(null);
      setAuthNotice(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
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
    ? `/api/v1/green-media/${dossier.hero_r2_key.split('/').map(encodeURIComponent).join('/')}`
    : primaryNode?.hero_image_url || null;
  const publicUrl = buildPublicHtmlUrl(slug, country, kind);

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

              {/* Hero visual si existe */}
              {heroSrc && (
                <figure className="rounded-2xl overflow-hidden border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)]">
                  <img
                    src={heroSrc}
                    alt={titleEs}
                    className="w-full max-h-[260px] object-cover"
                    loading="lazy"
                  />
                  {heroMeta.caption_es && (
                    <figcaption className="px-4 py-2 text-[11.5px] text-[var(--cabina-text-muted)] border-t border-[color:var(--cabina-border)]">
                      {heroMeta.caption_es}
                    </figcaption>
                  )}
                </figure>
              )}

              {/* Encabezado editorial estilo ParkDossierView + Doble Capa */}
              <div className="space-y-2">
                <div className="text-[11px] uppercase tracking-[0.18em] font-semibold text-[var(--green-text)]">
                  {dossier?.editorial_hook_es ||
                    primaryNode?.editorial_hook_es ||
                    heroMeta.eyebrow ||
                    `${country.toUpperCase()} · ${dossier?.biome_id || primaryNode?.biome_id || 'ATLAS VERDE'}`}
                </div>
                <h2 className="font-['Gloock',serif] text-2xl sm:text-3xl text-[var(--cabina-text)] leading-tight">
                  {titleEs}
                </h2>
                {(dossier?.entity_kind || primaryNode?.entity_kind || dossier?.wwf_biome_code || primaryNode?.wwf_biome_code) && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono text-[var(--cabina-text-muted)]">
                    <span>{dossier?.entity_kind || primaryNode?.entity_kind}</span>
                    {(dossier?.wwf_biome_code || primaryNode?.wwf_biome_code) && (
                      <span>· {dossier?.wwf_biome_code || primaryNode?.wwf_biome_code}</span>
                    )}
                    {primaryNode?.iucn_category && <span>· IUCN {primaryNode.iucn_category}</span>}
                    {primaryNode?.scientific_name && <span className="italic">· {primaryNode.scientific_name}</span>}
                  </div>
                )}
                {!heroSrc && heroMeta.caption_es && (
                  <p className="text-sm text-[var(--cabina-text-secondary)] leading-relaxed">{heroMeta.caption_es}</p>
                )}
              </div>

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
                  <div className="mt-0.5 font-semibold text-[var(--green-text)] truncate">
                    {dossier?.biome_id || primaryNode?.biome_id || '—'}
                  </div>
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

              {/* Lote revista (magazine-pool) */}
              {(() => {
                const pool =
                  (dossier?.magazine_pool && dossier.magazine_pool.length > 0
                    ? dossier.magazine_pool
                    : primaryNode?.magazine_pool) || [];
                if (!pool.length) return null;
                return (
                  <section className="rounded-2xl border border-[color:var(--green-border)] bg-[var(--cabina-surface)] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[11px] uppercase tracking-[0.16em] font-semibold text-[var(--green-text)]">
                        Lote revista ({pool.length} fotos en R2)
                      </h3>
                      <span className="text-[10px] font-mono text-[var(--cabina-text-muted)]">magazine-pool</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {pool.map((ph, idx) => (
                        <figure
                          key={ph.r2_key || idx}
                          className="rounded-xl overflow-hidden border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)]"
                        >
                          <img
                            src={`/api/v1/green-media/${String(ph.r2_key || '').split('/').map(encodeURIComponent).join('/')}`}
                            alt={`${titleEs} · revista ${idx + 1}`}
                            loading="lazy"
                            className="w-full h-24 object-cover"
                          />
                          <figcaption className="px-2 py-1 text-[9.5px] text-[var(--cabina-text-muted)] truncate">
                            {ph.layout_fit || 'editorial'} · {ph.source_repo || 'R2'}
                          </figcaption>
                        </figure>
                      ))}
                    </div>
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
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 px-5 py-3.5 bg-[var(--cabina-surface)] border-t border-[color:var(--cabina-border)]">
          <div className="flex flex-wrap items-center gap-2.5">
            {isYellow ? (
              <button
                type="button"
                disabled={authorizing || loading}
                onClick={handleAuthorize}
                className="px-4 py-2 rounded-full bg-[var(--green-cta-bg)] hover:bg-[var(--green-cta-hover)] text-[var(--green-cta-text)] text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
              >
                {authorizing ? 'Autorizando…' : 'ok-autorizo'}
              </button>
            ) : (
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-full bg-[var(--green-cta-bg)] hover:bg-[var(--green-cta-hover)] text-[var(--green-cta-text)] text-xs font-semibold no-underline transition-colors"
              >
                Abrir HTML público ↗
              </a>
            )}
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
    </div>
  );
};
