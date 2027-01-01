import React, { useEffect } from 'react';

export interface GreenSheetPhoto {
  r2_key: string;
  source_repo?: string;
  author?: string;
  license?: string;
  source_url?: string;
  width?: number;
  height?: number;
  aspect_ratio?: number;
  layout_fit?: string;
}

export interface GreenSheetNeighbor {
  id: string;
  slug: string;
  title_es: string;
  country_es?: string;
  category?: string;
}

export interface GreenEditorialSheetModalProps {
  open: boolean;
  onClose: () => void;
  onOpenMagazine: () => void;
  publicUrl: string;
  mediaVersion: number;
  slug: string;
  titleEs: string;
  country: string;
  kind: string;
  isYellow: boolean;
  heroR2Key: string | null;
  heroFallbackUrl: string | null;
  heroCaption?: string | null;
  summaryMd: string;
  facts: {
    area_km2?: number | string | null;
    elevation_range_m?: string | null;
    established_year?: number | string | null;
    unesco?: boolean;
  };
  layers: {
    geologia?: string;
    clima_hidrologia?: string;
    biodiversidad?: string;
    presencia_humana?: string;
    amenazas_y_futuro?: string;
  };
  magazinePool: GreenSheetPhoto[];
  relatedNodes: GreenSheetNeighbor[];
  biomeMeta: {
    publicHubLabel: string;
    taxonomyMetaLine: string;
    ecoregionId?: string | null;
    iucnCategory?: string | null;
    wikidataId?: string | null;
    lat?: number | null;
    lng?: number | null;
    elevationM?: number | null;
    scientificName?: string | null;
    license?: string | null;
    sourceUrl?: string | null;
  };
}

const SHEET_LAYERS: Array<{ key: keyof GreenEditorialSheetModalProps['layers']; label: string }> = [
  { key: 'geologia', label: 'Geología y relieve' },
  { key: 'clima_hidrologia', label: 'Clima e hidrología' },
  { key: 'biodiversidad', label: 'Biodiversidad y ecosistemas' },
  { key: 'presencia_humana', label: 'Presencia humana y conservación' },
  { key: 'amenazas_y_futuro', label: 'Amenazas y futuro' }
];

function buildProxyUrl(r2Key: string, version: number): string {
  return `/api/v1/green-magazine-asset?key=${encodeURIComponent(r2Key)}&v=${encodeURIComponent(String(version))}`;
}

export const GreenEditorialSheetModal: React.FC<GreenEditorialSheetModalProps> = ({
  open,
  onClose,
  onOpenMagazine,
  publicUrl,
  mediaVersion,
  slug,
  titleEs,
  country,
  kind,
  isYellow,
  heroR2Key,
  heroFallbackUrl,
  heroCaption,
  summaryMd,
  facts,
  layers,
  magazinePool,
  relatedNodes,
  biomeMeta
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;

  const heroSrc = heroR2Key ? buildProxyUrl(heroR2Key, mediaVersion) : heroFallbackUrl;
  const activeLayers = SHEET_LAYERS.filter((l) => Boolean(layers?.[l.key] && String(layers[l.key]).trim()));
  const neighbors = relatedNodes.filter((n) => n.slug !== slug);
  const coordsLabel =
    biomeMeta.lat || biomeMeta.lng
      ? `${Number(biomeMeta.lat || 0).toFixed(3)}, ${Number(biomeMeta.lng || 0).toFixed(3)}`
      : '—';
  const altLabel =
    facts.elevation_range_m ||
    (biomeMeta.elevationM !== null && biomeMeta.elevationM !== undefined
      ? `${Math.round(biomeMeta.elevationM)} m`
      : '—');
  const unescoIucn = [
    facts.unesco ? 'Patrimonio UNESCO' : '',
    biomeMeta.iucnCategory ? `IUCN ${biomeMeta.iucnCategory}` : ''
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      className="fixed inset-0 z-[85] flex flex-col bg-[var(--cabina-bg,#F6F4EF)] text-[var(--cabina-text,#1C1F22)] font-['Plus_Jakarta_Sans',sans-serif] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Ficha armada: ${titleEs}`}
    >
      {/* Barra superior fija discreta */}
      <header className="shrink-0 flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-3 bg-[var(--cabina-surface,#FFFFFF)] border-b border-[color:var(--cabina-border,#E4DFD4)] shadow-xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="rounded-full bg-[var(--green-surface,#D6E4D9)] border border-[color:var(--green-border,#9DBCA6)] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--green-text,#1F4A33)]">
            Ficha armada · Atlas Verde
          </span>
          <span className="text-xs font-semibold truncate text-[var(--cabina-text)]">{titleEs}</span>
          {isYellow && (
            <span className="rounded-full bg-[var(--yellow-surface)] border border-[color:var(--yellow-border)] px-2 py-0.5 text-[10px] font-semibold text-[var(--yellow-text)]">
              Zona Amarilla
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenMagazine}
            className="rounded-full bg-[#1C2A22] hover:bg-[#263A2E] text-[#F5F2EB] px-3.5 py-1.5 text-[11px] font-semibold cursor-pointer transition-colors"
          >
            Abrir en Magazine 3D
          </button>
          <a
            href={publicUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] hover:opacity-90 px-3 py-1.5 text-[11px] font-semibold text-[var(--cabina-text-secondary)] no-underline"
          >
            Abrir HTML público ↗
          </a>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[color:var(--cabina-border)] bg-transparent hover:bg-[var(--cabina-surface-subtle)] px-3 py-1.5 text-[11px] font-semibold text-[var(--cabina-text-secondary)] cursor-pointer"
          >
            Cerrar (Esc)
          </button>
        </div>
      </header>

      {/* Cuerpo editorial scrollable */}
      <div className="flex-1 overflow-y-auto">
        {/* Hero IMAX full-bleed */}
        <section className="relative w-full h-[46vh] min-h-[300px] max-h-[500px] bg-[#161B18] overflow-hidden">
          {heroSrc ? (
            <img
              src={heroSrc}
              alt={titleEs}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#1F3428] via-[#2B4334] to-[#17211B]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/32 to-black/15" />

          <div className="absolute inset-x-0 bottom-0 mx-auto max-w-5xl px-5 sm:px-8 pb-7 sm:pb-9 text-white space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#D6E4D9]/20 backdrop-blur-md border border-white/25 px-3 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#E6F2E9]">
                {biomeMeta.publicHubLabel}
              </span>
              <span className="text-[11px] uppercase tracking-[0.16em] text-white/80">
                {country} · {kind}
              </span>
            </div>

            <h1 className="font-['Gloock',serif] text-3xl sm:text-5xl leading-[1.08] tracking-tight text-white drop-shadow-sm">
              {titleEs}
            </h1>

            {biomeMeta.scientificName && (
              <div className="text-sm italic text-white/85">{biomeMeta.scientificName}</div>
            )}

            {biomeMeta.taxonomyMetaLine && (
              <div className="text-[11px] font-mono text-white/75 tracking-wide">
                {biomeMeta.taxonomyMetaLine}
              </div>
            )}
          </div>
        </section>

        {/* Contenedor editorial principal */}
        <main className="mx-auto max-w-5xl px-5 sm:px-8 py-8 sm:py-10 space-y-8">
          {heroCaption && (
            <p className="text-sm sm:text-base italic text-[var(--cabina-text-secondary)] border-l-2 border-[color:var(--green-border,#9DBCA6)] pl-4">
              {heroCaption}
            </p>
          )}

          {/* Grilla limpia de datos de campo */}
          <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="rounded-2xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-3.5">
              <div className="text-[10px] uppercase tracking-wider text-[var(--cabina-text-muted)]">Altitud</div>
              <div className="mt-1 text-xs font-semibold text-[var(--cabina-text)] tabular-nums">{altLabel}</div>
            </div>
            <div className="rounded-2xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-3.5">
              <div className="text-[10px] uppercase tracking-wider text-[var(--cabina-text-muted)]">Superficie</div>
              <div className="mt-1 text-xs font-semibold text-[var(--cabina-text)] tabular-nums">
                {facts.area_km2 ? `${facts.area_km2} km²` : '—'}
              </div>
            </div>
            <div className="rounded-2xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-3.5">
              <div className="text-[10px] uppercase tracking-wider text-[var(--cabina-text-muted)]">Creación</div>
              <div className="mt-1 text-xs font-semibold text-[var(--cabina-text)] tabular-nums">
                {facts.established_year || '—'}
              </div>
            </div>
            <div className="rounded-2xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-3.5">
              <div className="text-[10px] uppercase tracking-wider text-[var(--cabina-text-muted)]">Coordenadas</div>
              <div className="mt-1 text-xs font-semibold text-[var(--cabina-text)] tabular-nums">{coordsLabel}</div>
            </div>
            <div className="rounded-2xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-3.5">
              <div className="text-[10px] uppercase tracking-wider text-[var(--cabina-text-muted)]">UNESCO / IUCN</div>
              <div className="mt-1 text-xs font-semibold text-[var(--green-text)] truncate" title={unescoIucn || '—'}>
                {unescoIucn || '—'}
              </div>
            </div>
            <div className="rounded-2xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-3.5">
              <div className="text-[10px] uppercase tracking-wider text-[var(--cabina-text-muted)]">Ecorregión</div>
              <div className="mt-1 text-xs font-semibold text-[var(--cabina-text)] truncate" title={biomeMeta.ecoregionId || '—'}>
                {biomeMeta.ecoregionId || '—'}
              </div>
            </div>
          </section>

          {/* Síntesis editorial */}
          {summaryMd && (
            <section className="rounded-2xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-6 sm:p-7 space-y-3">
              <h2 className="text-[11px] uppercase tracking-[0.18em] font-semibold text-[var(--green-text)]">
                Síntesis de campo
              </h2>
              <div className="space-y-3 text-[15px] leading-relaxed text-[var(--cabina-text)]">
                {summaryMd
                  .split(/\n{2,}/)
                  .map((p) => p.trim())
                  .filter(Boolean)
                  .map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
              </div>
            </section>
          )}

          {/* 5 Capas editoriales */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[11px] uppercase tracking-[0.18em] font-semibold text-[var(--green-text)]">
                Capas territoriales del dossier
              </h2>
              <span className="text-[11px] text-[var(--cabina-text-muted)]">
                {activeLayers.length}/5 capas redactadas
              </span>
            </div>

            {activeLayers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] p-5 text-xs text-[var(--cabina-text-muted)]">
                Esta ficha corresponde a un registro anterior sin las 5 capas territoriales desarrolladas todavía. Se muestra la síntesis disponible arriba.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeLayers.map((layer) => (
                  <article
                    key={layer.key}
                    className="rounded-2xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-5 space-y-2"
                  >
                    <h3 className="font-['Gloock',serif] text-lg text-[var(--cabina-text)]">{layer.label}</h3>
                    <p className="text-[13.5px] leading-relaxed text-[var(--cabina-text-secondary)]">
                      {layers[layer.key]}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Tira visual del banco de revista */}
          {magazinePool.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[11px] uppercase tracking-[0.18em] font-semibold text-[var(--green-text)]">
                  Archivo fotográfico ({magazinePool.length} láminas)
                </h2>
                <button
                  type="button"
                  onClick={onOpenMagazine}
                  className="text-xs font-semibold text-[var(--green-text)] hover:underline cursor-pointer"
                >
                  Ver maquetado en Magazine 3D →
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {magazinePool.map((ph, idx) => {
                  const hasKey = Boolean(ph.r2_key && ph.r2_key.startsWith('magazine-pool/'));
                  const src = hasKey ? buildProxyUrl(ph.r2_key, mediaVersion) : ph.source_url || '';
                  return (
                    <figure
                      key={ph.r2_key || idx}
                      className="rounded-2xl overflow-hidden border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] flex flex-col"
                    >
                      <div className="h-44 w-full bg-[var(--cabina-surface-subtle)]">
                        {src && (
                          <img
                            src={src}
                            alt={`${titleEs} · lámina ${idx + 1}`}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <figcaption className="px-3.5 py-2.5 text-[11px] text-[var(--cabina-text-secondary)] space-y-0.5">
                        <div className="font-semibold text-[var(--cabina-text)] truncate">
                          {ph.author || 'Archivo editorial'}
                        </div>
                        <div className="text-[var(--cabina-text-muted)] truncate">
                          {ph.source_repo || 'R2'} · {ph.license || 'CC'}
                          {ph.width && ph.height ? ` · ${ph.width}×${ph.height}` : ''}
                        </div>
                      </figcaption>
                    </figure>
                  );
                })}
              </div>
            </section>
          )}

          {/* Nodos vecinos conectados */}
          {neighbors.length > 0 && (
            <section className="rounded-2xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-5 space-y-3">
              <h2 className="text-[11px] uppercase tracking-[0.18em] font-semibold text-[var(--cabina-text-muted)]">
                Territorios y nodos conectados ({neighbors.length})
              </h2>
              <div className="flex flex-wrap gap-2">
                {neighbors.map((n) => (
                  <span
                    key={n.id}
                    className="rounded-full bg-[var(--green-surface,#D6E4D9)]/60 border border-[color:var(--green-border)] px-3 py-1 text-xs font-medium text-[var(--cabina-text)]"
                  >
                    {n.title_es}
                    {n.country_es ? ` · ${n.country_es}` : ''}
                  </span>
                ))}
              </div>
            </section>
          )}

          {/* Pie de fuente y Wikidata */}
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[color:var(--cabina-border)] pt-4 pb-6 text-xs text-[var(--cabina-text-muted)]">
            <div className="flex flex-wrap items-center gap-3">
              <span>Licencia: {biomeMeta.license || 'CC BY-SA 4.0'}</span>
              {biomeMeta.wikidataId && <span className="font-mono">Wikidata: {biomeMeta.wikidataId}</span>}
            </div>
            {biomeMeta.sourceUrl && (
              <a
                href={biomeMeta.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--green-text)] hover:underline"
              >
                Fuente original ↗
              </a>
            )}
          </footer>
        </main>
      </div>
    </div>
  );
};
