import React, { useEffect, useMemo, useState } from 'react';
import type { GreenSheetNeighbor, GreenSheetPhoto } from './GreenEditorialSheetModal';

export interface GreenMagazineViewerModalProps {
  open: boolean;
  onClose: () => void;
  mediaVersion: number;
  slug: string;
  titleEs: string;
  country: string;
  kind: string;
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

type PaperMode = 'couche' | 'obsidiana';

interface LayerItem {
  key: string;
  label: string;
  text: string;
}

type SpreadSpec =
  | { type: 'cover' }
  | { type: 'opening'; firstLayer: LayerItem | null; photo: GreenSheetPhoto | null }
  | { type: 'middle'; layer: LayerItem | null; photo: GreenSheetPhoto | null; photoOnLeft: boolean; spreadNum: number }
  | { type: 'colophon' };

const LAYER_LABELS: Array<{ key: keyof GreenMagazineViewerModalProps['layers']; label: string }> = [
  { key: 'geologia', label: 'Geología y relieve' },
  { key: 'clima_hidrologia', label: 'Clima e hidrología' },
  { key: 'biodiversidad', label: 'Biodiversidad y ecosistemas' },
  { key: 'presencia_humana', label: 'Presencia humana y conservación' },
  { key: 'amenazas_y_futuro', label: 'Amenazas y futuro' }
];

function proxyAsset(r2Key: string, version: number): string {
  return `/api/v1/green-magazine-asset?key=${encodeURIComponent(r2Key)}&v=${encodeURIComponent(String(version))}`;
}

export const GreenMagazineViewerModal: React.FC<GreenMagazineViewerModalProps> = ({
  open,
  onClose,
  mediaVersion,
  slug,
  titleEs,
  country,
  kind,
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
  const [paperMode, setPaperMode] = useState<PaperMode>('couche');
  const [spreadIndex, setSpreadIndex] = useState(0);
  const [turning, setTurning] = useState<{ dir: 'next' | 'prev'; active: boolean } | null>(null);

  const heroSrc = heroR2Key ? proxyAsset(heroR2Key, mediaVersion) : heroFallbackUrl;
  const resolvePhotoSrc = (ph: GreenSheetPhoto | null): string | null => {
    if (!ph) return null;
    if (ph.r2_key && ph.r2_key.startsWith('magazine-pool/')) {
      return proxyAsset(ph.r2_key, mediaVersion);
    }
    return ph.source_url || null;
  };

  const spreads = useMemo<SpreadSpec[]>(() => {
    const filledLayers: LayerItem[] = LAYER_LABELS.filter((l) => Boolean(layers?.[l.key] && String(layers[l.key]).trim())).map(
      (l) => ({
        key: l.key,
        label: l.label,
        text: String(layers[l.key] || '').trim()
      })
    );

    const list: SpreadSpec[] = [{ type: 'cover' }];
    const firstLayer = filledLayers[0] || null;
    const firstPhoto = magazinePool[0] || null;
    list.push({ type: 'opening', firstLayer, photo: firstPhoto });

    const remainingLayers = filledLayers.slice(1);
    const remainingPhotos = magazinePool.slice(1, 5);
    const midCount = Math.max(remainingLayers.length, remainingPhotos.length);

    for (let i = 0; i < midCount; i++) {
      list.push({
        type: 'middle',
        layer: remainingLayers[i] || null,
        photo: remainingPhotos[i] || null,
        photoOnLeft: i % 2 === 1,
        spreadNum: i + 2
      });
    }

    list.push({ type: 'colophon' });
    return list;
  }, [layers, magazinePool]);

  useEffect(() => {
    if (open) {
      setSpreadIndex(0);
      setTurning(null);
    }
  }, [open, slug]);

  const goSpread = (dir: 'next' | 'prev') => {
    if (turning) return;
    const target = dir === 'next' ? spreadIndex + 1 : spreadIndex - 1;
    if (target < 0 || target >= spreads.length) return;
    setTurning({ dir, active: false });
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setTurning({ dir, active: true });
      });
    });
    window.setTimeout(() => {
      setSpreadIndex(target);
      setTurning(null);
    }, 680);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goSpread('next');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goSpread('prev');
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, spreadIndex, turning, spreads.length, onClose]);

  if (!open) return null;

  const isObsidian = paperMode === 'obsidiana';
  const paperSurface = isObsidian
    ? 'bg-gradient-to-br from-[#101215] to-[#171B20] text-[#F3F1EC] border-[#262C34]'
    : 'bg-gradient-to-br from-[#FAF8F4] to-[#FFFFFF] text-[#1C1F22] border-[#E5E0D6]';
  const mutedText = isObsidian ? 'text-[#A7B0B9]' : 'text-[#5A626A]';
  const accentText = isObsidian ? 'text-[#9ED3B1]' : 'text-[#215137]';
  const subtleBox = isObsidian
    ? 'bg-white/[0.04] border-white/10'
    : 'bg-[#F2EFE8]/85 border-[#E2DCCE]';

  const currentSpread = spreads[spreadIndex] || spreads[0];
  const neighbors = relatedNodes.filter((n) => n.slug !== slug);
  const altLabel =
    facts.elevation_range_m ||
    (biomeMeta.elevationM !== null && biomeMeta.elevationM !== undefined
      ? `${Math.round(biomeMeta.elevationM)} m`
      : '—');
  const coordsLabel =
    biomeMeta.lat || biomeMeta.lng
      ? `${Number(biomeMeta.lat || 0).toFixed(3)}, ${Number(biomeMeta.lng || 0).toFixed(3)}`
      : '—';

  const renderPhotoPane = (ph: GreenSheetPhoto | null, fallbackAlt: string, pageNum: number) => {
    const src = resolvePhotoSrc(ph) || heroSrc;
    const isVertical = ph?.layout_fit === 'cover_vertical';
    const isSpread169 = ph?.layout_fit === 'spread_16_9';

    if (!src) {
      return (
        <div className="h-full w-full flex flex-col items-center justify-center p-8 text-center">
          <div className={`text-[11px] uppercase tracking-[0.2em] ${accentText}`}>{biomeMeta.publicHubLabel}</div>
          <div className="mt-2 font-['Gloock',serif] text-2xl">{titleEs}</div>
          <p className={`mt-2 text-xs ${mutedText}`}>Sin lámina fotográfica asignada en este pliego.</p>
        </div>
      );
    }

    if (isVertical) {
      return (
        <div className="relative h-full w-full overflow-hidden">
          <img src={src} alt={fallbackAlt} className="w-full h-full object-cover" />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent p-4 text-white">
            <div className="text-[10.5px] font-medium opacity-95">
              {ph?.author || 'Archivo editorial'} · {ph?.license || 'CC'}
            </div>
          </div>
          <span className="absolute bottom-3 right-4 text-[10px] font-mono text-white/75">{pageNum}</span>
        </div>
      );
    }

    if (isSpread169) {
      return (
        <div className="h-full w-full flex flex-col justify-between p-6 sm:p-8">
          <div className={`text-[10px] uppercase tracking-[0.2em] font-semibold ${accentText}`}>
            Lámina panorámica · {country}
          </div>
          <div className="my-auto space-y-3">
            <div className="aspect-[16/9] w-full overflow-hidden rounded-lg shadow-md border border-black/10">
              <img src={src} alt={fallbackAlt} className="w-full h-full object-cover" />
            </div>
            <div className={`flex items-center justify-between text-[10.5px] ${mutedText}`}>
              <span className="truncate">{ph?.author || 'Archivo editorial'}</span>
              <span className="font-mono shrink-0 ml-2">
                {ph?.license || 'CC'} {ph?.width && ph?.height ? `· ${ph.width}×${ph.height}` : ''}
              </span>
            </div>
          </div>
          <div className={`text-right text-[10px] font-mono ${mutedText}`}>{pageNum}</div>
        </div>
      );
    }

    return (
      <div className="relative h-full w-full overflow-hidden">
        <img src={src} alt={fallbackAlt} className="w-full h-full object-cover" />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent px-5 py-4 text-white flex items-end justify-between gap-2">
          <div className="text-[10.5px] leading-snug">
            <div className="font-semibold">{ph?.author || 'Archivo editorial'}</div>
            <div className="text-white/75">
              {ph?.source_repo || 'R2'} · {ph?.license || 'CC'}
            </div>
          </div>
          <span className="text-[10px] font-mono text-white/80">{pageNum}</span>
        </div>
      </div>
    );
  };

  const renderSpread = (spec: SpreadSpec, idx: number) => {
    if (spec.type === 'cover') {
      return (
        <div className="relative w-full h-full overflow-hidden bg-[#101311]">
          {heroSrc ? (
            <img src={heroSrc} alt={titleEs} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#1C3326] via-[#274031] to-[#111814]" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-black/25" />

          <div className="absolute inset-0 flex flex-col justify-between p-6 sm:p-10 text-white">
            <div className="flex items-center justify-between gap-3 text-[10px] sm:text-[11px] uppercase tracking-[0.26em] text-white/85 font-semibold">
              <span>THE GREEN PUZZLE · EDICIÓN DE CAMPO</span>
              <span className="font-mono opacity-80">{country.toUpperCase()}</span>
            </div>

            <div className="max-w-2xl space-y-2.5">
              <div className="inline-block rounded-full bg-white/15 backdrop-blur-md border border-white/25 px-3 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#E6F4EA]">
                {biomeMeta.publicHubLabel}
              </div>
              <h1 className="font-['Gloock',serif] text-3xl sm:text-5xl lg:text-6xl leading-[1.05] text-white drop-shadow-md">
                {titleEs}
              </h1>
              {heroCaption && <p className="text-xs sm:text-sm text-white/85 max-w-xl leading-relaxed">{heroCaption}</p>}
              {biomeMeta.taxonomyMetaLine && (
                <div className="pt-1 text-[10.5px] font-mono text-white/75 tracking-wide">
                  {biomeMeta.taxonomyMetaLine}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (spec.type === 'opening') {
      const leftPageNum = idx * 2;
      const rightPageNum = idx * 2 + 1;
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 w-full h-full">
          {/* Página izquierda: síntesis + datos técnicos + primera capa */}
          <div className={`p-6 sm:p-8 flex flex-col justify-between overflow-y-auto ${paperSurface}`}>
            <div className="space-y-4">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.2em]">
                <span className={`font-semibold ${accentText}`}>{biomeMeta.publicHubLabel}</span>
                <span className={mutedText}>{country}</span>
              </div>

              <h2 className="font-['Gloock',serif] text-2xl sm:text-3xl leading-tight">{titleEs}</h2>

              <div className="grid grid-cols-3 gap-2 text-[10.5px]">
                <div className={`rounded-lg border p-2 ${subtleBox}`}>
                  <div className={`uppercase text-[9px] ${mutedText}`}>Altitud</div>
                  <div className="font-semibold tabular-nums mt-0.5">{altLabel}</div>
                </div>
                <div className={`rounded-lg border p-2 ${subtleBox}`}>
                  <div className={`uppercase text-[9px] ${mutedText}`}>Superficie</div>
                  <div className="font-semibold tabular-nums mt-0.5">
                    {facts.area_km2 ? `${facts.area_km2} km²` : '—'}
                  </div>
                </div>
                <div className={`rounded-lg border p-2 ${subtleBox}`}>
                  <div className={`uppercase text-[9px] ${mutedText}`}>Creación</div>
                  <div className="font-semibold tabular-nums mt-0.5">{facts.established_year || '—'}</div>
                </div>
              </div>

              {summaryMd && (
                <p className="text-[12.5px] sm:text-[13px] leading-relaxed opacity-92">
                  {summaryMd.split(/\n{2,}/)[0]}
                </p>
              )}

              {spec.firstLayer && (
                <div className={`rounded-xl border p-3.5 space-y-1 ${subtleBox}`}>
                  <div className={`text-[10px] uppercase tracking-[0.16em] font-semibold ${accentText}`}>
                    {spec.firstLayer.label}
                  </div>
                  <p className="text-[12px] leading-relaxed opacity-90">{spec.firstLayer.text}</p>
                </div>
              )}
            </div>

            <div className={`pt-3 flex items-center justify-between text-[10px] font-mono ${mutedText}`}>
              <span>{leftPageNum}</span>
              <span className="truncate ml-3">{biomeMeta.taxonomyMetaLine || kind}</span>
            </div>
          </div>

          {/* Página derecha: foto #1 */}
          <div className={`h-full min-h-[260px] ${paperSurface}`}>
            {renderPhotoPane(spec.photo, `${titleEs} · Apertura`, rightPageNum)}
          </div>
        </div>
      );
    }

    if (spec.type === 'middle') {
      const leftPageNum = idx * 2;
      const rightPageNum = idx * 2 + 1;
      const textPane = (pageNum: number) => (
        <div className={`p-6 sm:p-9 flex flex-col justify-between overflow-y-auto ${paperSurface}`}>
          <div className="space-y-4 my-auto">
            <div className={`text-[10px] uppercase tracking-[0.22em] font-semibold ${accentText}`}>
              Cuaderno de campo · Pliego {spec.spreadNum}
            </div>
            {spec.layer ? (
              <>
                <h3 className="font-['Gloock',serif] text-2xl sm:text-3xl leading-snug">{spec.layer.label}</h3>
                <p className="text-[13px] sm:text-[14px] leading-[1.7] opacity-92">{spec.layer.text}</p>
              </>
            ) : (
              <>
                <h3 className="font-['Gloock',serif] text-2xl leading-snug">{titleEs}</h3>
                <p className={`text-xs leading-relaxed ${mutedText}`}>
                  Registro visual complementario de archivo para maquetación editorial.
                </p>
              </>
            )}
          </div>
          <div className={`pt-3 flex items-center justify-between text-[10px] font-mono ${mutedText}`}>
            <span>{pageNum}</span>
            <span>{biomeMeta.ecoregionId || country}</span>
          </div>
        </div>
      );

      return (
        <div className="grid grid-cols-1 md:grid-cols-2 w-full h-full">
          {spec.photoOnLeft ? (
            <>
              <div className={`h-full min-h-[260px] ${paperSurface}`}>
                {renderPhotoPane(spec.photo, `${titleEs} · Pliego ${spec.spreadNum}`, leftPageNum)}
              </div>
              {textPane(rightPageNum)}
            </>
          ) : (
            <>
              {textPane(leftPageNum)}
              <div className={`h-full min-h-[260px] ${paperSurface}`}>
                {renderPhotoPane(spec.photo, `${titleEs} · Pliego ${spec.spreadNum}`, rightPageNum)}
              </div>
            </>
          )}
        </div>
      );
    }

    // Colofón y Red
    const leftPageNum = idx * 2;
    const rightPageNum = idx * 2 + 1;
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 w-full h-full">
        {/* Izquierda: Red de nodos vecinos + ficha técnica */}
        <div className={`p-6 sm:p-8 flex flex-col justify-between overflow-y-auto ${paperSurface}`}>
          <div className="space-y-4">
            <div className={`text-[10px] uppercase tracking-[0.22em] font-semibold ${accentText}`}>
              Colofón y Red Territorial
            </div>
            <h3 className="font-['Gloock',serif] text-2xl leading-tight">Conexiones en el Atlas</h3>

            <div className={`rounded-xl border p-3.5 space-y-1.5 text-[11.5px] ${subtleBox}`}>
              <div>
                <span className={mutedText}>Hub editorial: </span>
                <strong>{biomeMeta.publicHubLabel}</strong>
              </div>
              {biomeMeta.taxonomyMetaLine && (
                <div className={`font-mono text-[10.5px] ${mutedText}`}>{biomeMeta.taxonomyMetaLine}</div>
              )}
              <div>
                <span className={mutedText}>Coordenadas: </span>
                <span className="font-mono">{coordsLabel}</span>
              </div>
              {biomeMeta.wikidataId && (
                <div>
                  <span className={mutedText}>Wikidata: </span>
                  <span className="font-mono">{biomeMeta.wikidataId}</span>
                </div>
              )}
            </div>

            {neighbors.length > 0 ? (
              <div className="space-y-2">
                <div className={`text-[10px] uppercase tracking-wider font-semibold ${mutedText}`}>
                  Nodos vecinos ({neighbors.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {neighbors.map((n) => (
                    <span
                      key={n.id}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] ${subtleBox}`}
                    >
                      {n.title_es}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <p className={`text-xs ${mutedText}`}>Sin nodos vecinos registrados todavía en esta red.</p>
            )}
          </div>
          <div className={`pt-3 text-[10px] font-mono ${mutedText}`}>{leftPageNum}</div>
        </div>

        {/* Derecha: Tabla de créditos fotográficos y licencias */}
        <div className={`p-6 sm:p-8 flex flex-col justify-between overflow-y-auto ${paperSurface}`}>
          <div className="space-y-3">
            <div className={`text-[10px] uppercase tracking-[0.22em] font-semibold ${accentText}`}>
              Créditos fotográficos y licencias
            </div>

            {magazinePool.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[10.5px]">
                  <thead>
                    <tr className={`border-b ${isObsidian ? 'border-white/15' : 'border-black/15'} ${mutedText}`}>
                      <th className="py-1.5 pr-2 font-semibold">#</th>
                      <th className="py-1.5 pr-2 font-semibold">Autor</th>
                      <th className="py-1.5 pr-2 font-semibold">Licencia</th>
                      <th className="py-1.5 font-semibold">Origen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {magazinePool.map((ph, i) => (
                      <tr key={ph.r2_key || i} className={`border-b ${isObsidian ? 'border-white/10' : 'border-black/10'}`}>
                        <td className="py-1.5 pr-2 font-mono">{String(i + 1).padStart(2, '0')}</td>
                        <td className="py-1.5 pr-2 truncate max-w-[130px]">{ph.author || 'N/D'}</td>
                        <td className="py-1.5 pr-2 font-mono">{ph.license || 'CC'}</td>
                        <td className="py-1.5">{ph.source_repo || 'R2'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className={`text-xs ${mutedText}`}>Edición compuesta con portada principal y texto de campo.</p>
            )}

            <div className={`pt-2 text-[11px] space-y-1 ${mutedText}`}>
              <div>Licencia textual: {biomeMeta.license || 'CC BY-SA 4.0'}</div>
              {biomeMeta.sourceUrl && (
                <a
                  href={biomeMeta.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-block font-semibold hover:underline ${accentText}`}
                >
                  Fuente original verificada ↗
                </a>
              )}
            </div>
          </div>

          <div className={`pt-3 flex items-center justify-between text-[10px] font-mono ${mutedText}`}>
            <span>THE GREEN PUZZLE PROJECT</span>
            <span>{rightPageNum}</span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      className="tgp-mag-modal fixed inset-0 z-[90] flex flex-col bg-[#0C0F12]/92 backdrop-blur-md text-[#F3F1EC] font-['Plus_Jakarta_Sans',sans-serif]"
      role="dialog"
      aria-modal="true"
      aria-label={`Magazine 3D: ${titleEs}`}
    >
      <style>{`
        .tgp-mag-stage {
          perspective: 2200px;
        }
        .tgp-mag-book {
          transform-style: preserve-3d;
          box-shadow: 0 32px 70px -18px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(255,255,255,0.08);
        }
        .tgp-mag-spine {
          pointer-events: none;
          background: linear-gradient(
            90deg,
            transparent 0%,
            rgba(0,0,0,0.06) 38%,
            rgba(0,0,0,0.28) 49.5%,
            rgba(255,255,255,0.14) 50.5%,
            rgba(0,0,0,0.16) 54%,
            transparent 100%
          );
        }
        .tgp-mag-leaf {
          transform-style: preserve-3d;
          backface-visibility: hidden;
          transition: transform 680ms cubic-bezier(0.22, 1, 0.36, 1), opacity 680ms ease;
        }
        .tgp-mag-sheen {
          pointer-events: none;
          background: linear-gradient(
            115deg,
            transparent 18%,
            rgba(255, 252, 240, 0.36) 46%,
            rgba(255, 255, 255, 0.58) 50%,
            rgba(255, 252, 240, 0.18) 56%,
            transparent 80%
          );
          transition: transform 680ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms ease;
        }
        .tgp-mag-sheen-obsidian {
          background: linear-gradient(
            115deg,
            transparent 18%,
            rgba(215, 228, 240, 0.14) 46%,
            rgba(255, 255, 255, 0.28) 50%,
            rgba(215, 228, 240, 0.10) 56%,
            transparent 80%
          );
        }
        @media print {
          body * {
            visibility: hidden !important;
          }
          .tgp-mag-print-root,
          .tgp-mag-print-root * {
            visibility: visible !important;
          }
          .tgp-mag-print-root {
            position: fixed !important;
            inset: 0 !important;
            background: white !important;
            color: #111 !important;
          }
          .tgp-mag-no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Barra superior */}
      <header className="tgp-mag-no-print shrink-0 flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-3 bg-[#12161A]/95 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="rounded-full bg-[#243B2E] border border-[#3E634D] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#B6E2C6]">
            Magazine 3D
          </span>
          <span className="text-xs font-semibold truncate">{titleEs}</span>
          <span className="text-[11px] font-mono text-white/60">
            Pliego {spreadIndex + 1} / {spreads.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selector de acabado de papel */}
          <div className="inline-flex rounded-full border border-white/15 bg-white/5 p-0.5 text-[10.5px]">
            <button
              type="button"
              onClick={() => setPaperMode('couche')}
              className={`rounded-full px-2.5 py-1 font-semibold cursor-pointer transition-colors ${
                paperMode === 'couche' ? 'bg-[#FAF8F4] text-[#1C1F22]' : 'text-white/75 hover:text-white'
              }`}
            >
              Couché Blanco
            </button>
            <button
              type="button"
              onClick={() => setPaperMode('obsidiana')}
              className={`rounded-full px-2.5 py-1 font-semibold cursor-pointer transition-colors ${
                paperMode === 'obsidiana' ? 'bg-[#262D36] text-[#F3F1EC] shadow-xs' : 'text-white/75 hover:text-white'
              }`}
            >
              Obsidiana Brillosa
            </button>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-full border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/90 cursor-pointer"
          >
            Imprimir / PDF
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-white/15 bg-transparent hover:bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/80 cursor-pointer"
          >
            Cerrar (Esc)
          </button>
        </div>
      </header>

      {/* Escenario 3D del pliego */}
      <div className="tgp-mag-stage tgp-mag-print-root flex-1 flex items-center justify-center p-3 sm:p-6 overflow-auto">
        <div
          className={`tgp-mag-book relative w-full max-w-[1120px] md:aspect-[16/10] min-h-[520px] rounded-xl overflow-hidden border ${
            isObsidian ? 'border-white/15 bg-[#101215]' : 'border-[#D8D1C4] bg-[#FAF8F4]'
          }`}
        >
          {/* Pliego activo */}
          <div className="w-full h-full">{renderSpread(currentSpread, spreadIndex)}</div>

          {/* Sombreado cilíndrico del lomo central (solo escritorio) */}
          <div className="tgp-mag-spine hidden md:block absolute inset-y-0 left-1/2 -translate-x-1/2 w-12 z-20" />

          {/* Hoja giratoria 3D Bézier + brillo satinado durante el giro */}
          {turning && (
            <div
              className={`tgp-mag-leaf absolute inset-y-0 z-30 w-1/2 overflow-hidden ${
                turning.dir === 'next' ? 'right-0 origin-left' : 'left-0 origin-right'
              } ${isObsidian ? 'bg-[#14181D]' : 'bg-[#FDFBF7]'}`}
              style={{
                transform: turning.active
                  ? turning.dir === 'next'
                    ? 'rotateY(-180deg)'
                    : 'rotateY(180deg)'
                  : 'rotateY(0deg)',
                boxShadow: turning.active ? '-16px 0 36px rgba(0,0,0,0.45)' : '0 0 0 rgba(0,0,0,0)'
              }}
            >
              <div
                className={`tgp-mag-sheen ${isObsidian ? 'tgp-mag-sheen-obsidian' : ''} absolute inset-0`}
                style={{
                  transform: turning.active
                    ? turning.dir === 'next'
                      ? 'translateX(-45%)'
                      : 'translateX(45%)'
                    : 'translateX(0%)',
                  opacity: turning.active ? 0.95 : 0.35
                }}
              />
            </div>
          )}

          {/* Zonas clicables en borde izquierdo/derecho */}
          {spreadIndex > 0 && (
            <button
              type="button"
              aria-label="Pliego anterior"
              onClick={() => goSpread('prev')}
              className="tgp-mag-no-print absolute inset-y-0 left-0 w-12 sm:w-16 z-20 bg-transparent hover:bg-black/10 transition-colors cursor-pointer"
            />
          )}
          {spreadIndex < spreads.length - 1 && (
            <button
              type="button"
              aria-label="Pliego siguiente"
              onClick={() => goSpread('next')}
              className="tgp-mag-no-print absolute inset-y-0 right-0 w-12 sm:w-16 z-20 bg-transparent hover:bg-black/10 transition-colors cursor-pointer"
            />
          )}
        </div>
      </div>

      {/* Controles inferiores */}
      <footer className="tgp-mag-no-print shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-[#12161A]/95 border-t border-white/10">
        <button
          type="button"
          disabled={spreadIndex <= 0 || Boolean(turning)}
          onClick={() => goSpread('prev')}
          className="rounded-full border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-35"
        >
          ← Anterior
        </button>

        <div className="flex items-center gap-1.5">
          {spreads.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Ir al pliego ${i + 1}`}
              onClick={() => {
                if (!turning) setSpreadIndex(i);
              }}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                i === spreadIndex ? 'w-6 bg-[#8FD3A8]' : 'w-2 bg-white/25 hover:bg-white/50'
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          disabled={spreadIndex >= spreads.length - 1 || Boolean(turning)}
          onClick={() => goSpread('next')}
          className="rounded-full border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-35"
        >
          Siguiente →
        </button>
      </footer>
    </div>
  );
};
