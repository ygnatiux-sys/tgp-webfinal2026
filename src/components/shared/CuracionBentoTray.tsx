/**
 * src/components/shared/CuracionBentoTray.tsx
 * Bandeja Bento minimalista reciclada del enfoque de Revistero para previsualizar,
 * seleccionar, desechar y limpiar imágenes R2 + textos primarios HITL desde Copiloto ampliado.
 * Usa progressive reveal suave y popovers discretos de metadatos.
 */
import React, { useMemo, useState } from 'react';
import type { CuratedGalleryItem, PrimaryTextItem } from './EntityGalleryViewer';

export interface CuracionEntitySource {
  id: string;
  slug?: string;
  label: string;
  galeria?: CuratedGalleryItem[] | string | null;
  textos_primarios?: PrimaryTextItem[] | string | null;
}

interface Props {
  entities: CuracionEntitySource[];
}

function parseArr<T>(v: T[] | string | null | undefined): T[] {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string' && v.trim()) {
    try {
      const p = JSON.parse(v);
      return Array.isArray(p) ? p : [];
    } catch {
      return [];
    }
  }
  return [];
}

export const CuracionBentoTray: React.FC<Props> = ({ entities }) => {
  const [subTab, setSubTab] = useState<'imagenes' | 'textos'>('imagenes');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [discardedIds, setDiscardedIds] = useState<Set<string>>(new Set());
  const [popoverId, setPopoverId] = useState<string | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  const flatImages = useMemo(() => {
    const out: Array<{ key: string; entityLabel: string; entitySlug: string; item: CuratedGalleryItem }> = [];
    for (const ent of entities) {
      const imgs = parseArr<CuratedGalleryItem>(ent.galeria);
      imgs.forEach((item, idx) => {
        if (!item?.url_r2) return;
        const key = `img:${ent.slug || ent.id}:${idx}`;
        if (!discardedIds.has(key)) {
          out.push({ key, entityLabel: ent.label, entitySlug: ent.slug || ent.id, item });
        }
      });
    }
    return out;
  }, [entities, discardedIds]);

  const flatTexts = useMemo(() => {
    const out: Array<{ key: string; entityLabel: string; entitySlug: string; item: PrimaryTextItem }> = [];
    for (const ent of entities) {
      const txs = parseArr<PrimaryTextItem>(ent.textos_primarios);
      txs.forEach((item, idx) => {
        if (!item?.titulo) return;
        const key = `txt:${ent.slug || ent.id}:${idx}`;
        if (!discardedIds.has(key)) {
          out.push({ key, entityLabel: ent.label, entitySlug: ent.slug || ent.id, item });
        }
      });
    }
    return out;
  }, [entities, discardedIds]);

  const activeKeys = subTab === 'imagenes' ? flatImages.map((x) => x.key) : flatTexts.map((x) => x.key);

  const toggleSelect = (key: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAllVisible = () => setSelectedIds(new Set(activeKeys));
  const clearSelection = () => setSelectedIds(new Set());
  const discardSelected = () => {
    if (selectedIds.size === 0) return;
    setDiscardedIds((prev) => new Set([...prev, ...selectedIds]));
    setSelectedIds(new Set());
  };

  const copySelectedManifest = () => {
    const chosen =
      subTab === 'imagenes'
        ? flatImages.filter((x) => selectedIds.has(x.key)).map((x) => ({ slug: x.entitySlug, ...x.item }))
        : flatTexts.filter((x) => selectedIds.has(x.key)).map((x) => ({ slug: x.entitySlug, ...x.item }));
    navigator.clipboard?.writeText(JSON.stringify(chosen, null, 2));
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 1800);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#0D0E10]">
      {/* Barra minimalista de solapas + acciones en lote */}
      <div className="shrink-0 px-4 py-3 border-b border-white/[0.07] bg-[#16171A] flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-[#0D0E10] border border-white/[0.08] p-0.5 text-[11px] font-['Inter',sans-serif]">
          <button
            type="button"
            onClick={() => setSubTab('imagenes')}
            className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
              subTab === 'imagenes' ? 'bg-[#D4A359] text-[#111214] font-semibold' : 'text-[#8C919A] hover:text-white'
            }`}
          >
            Galería ({flatImages.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('textos')}
            className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
              subTab === 'textos' ? 'bg-[#D4A359] text-[#111214] font-semibold' : 'text-[#8C919A] hover:text-white'
            }`}
          >
            Textos HITL ({flatTexts.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-['Inter',sans-serif]">
          <button
            type="button"
            onClick={selectAllVisible}
            className="px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.1] text-white/80 cursor-pointer transition"
          >
            Sel. todo
          </button>
          <button
            type="button"
            onClick={clearSelection}
            className="px-2.5 py-1 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.1] text-white/70 cursor-pointer transition"
          >
            Limpiar
          </button>
          {selectedIds.size > 0 && (
            <>
              <button
                type="button"
                onClick={discardSelected}
                className="px-2.5 py-1 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 cursor-pointer transition"
              >
                Desechar ({selectedIds.size})
              </button>
              <button
                type="button"
                onClick={copySelectedManifest}
                className="px-2.5 py-1 rounded-full bg-[#D4A359]/20 hover:bg-[#D4A359] border border-[#D4A359]/45 text-[#F3CF8E] hover:text-[#111214] font-medium cursor-pointer transition"
              >
                {copiedMsg ? '✓ Copiado' : `Exportar (${selectedIds.size})`}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Grilla Bento con progressive reveal suave */}
      <div className="flex-1 overflow-y-auto p-4">
        {subTab === 'imagenes' ? (
          flatImages.length === 0 ? (
            <div className="rounded-2xl bg-[#16171A] border border-white/[0.08] p-6 text-center text-xs text-[#8C919A]">
              No hay imágenes en <code>galeria_json</code> para los nodos en foco todavía. Corré <code>curate-entity-gallery-r2.mjs</code> para poblarlas.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {flatImages.map(({ key, entityLabel, item }, idx) => {
                const isSel = selectedIds.has(key);
                const showPop = popoverId === key;
                return (
                  <div
                    key={key}
                    style={{ animationDelay: `${Math.min(idx * 45, 360)}ms` }}
                    className={`relative group rounded-2xl overflow-hidden bg-[#16171A] border transition-all duration-300 ${
                      isSel ? 'border-[#D4A359] ring-1 ring-[#D4A359]/50' : 'border-white/[0.08] hover:border-white/[0.2]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSelect(key)}
                      className="block w-full text-left cursor-pointer"
                    >
                      <div className="relative aspect-[4/3] bg-[#121316] overflow-hidden">
                        <img
                          src={item.url_r2}
                          alt={item.titulo}
                          loading="lazy"
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <span
                          className={`absolute top-2 left-2 w-5 h-5 rounded-full border flex items-center justify-center text-[10px] transition ${
                            isSel
                              ? 'bg-[#D4A359] border-[#D4A359] text-[#111214] font-bold'
                              : 'bg-black/60 border-white/30 text-transparent'
                          }`}
                        >
                          ✓
                        </span>
                      </div>
                      <div className="p-2.5 space-y-0.5">
                        <div className="text-[10px] text-[#D4A359] font-['Inter',sans-serif] truncate">{entityLabel}</div>
                        <div className="text-xs text-white/90 truncate">{item.titulo}</div>
                      </div>
                    </button>

                    {/* Popover minimalista de metadatos */}
                    <button
                      type="button"
                      onClick={() => setPopoverId(showPop ? null : key)}
                      title="Ver metadatos y enlace original"
                      className="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/65 hover:bg-black/85 border border-white/20 text-[10px] text-white/80 flex items-center justify-center cursor-pointer opacity-80 group-hover:opacity-100 transition"
                    >
                      i
                    </button>
                    {showPop && (
                      <div className="absolute inset-x-2 bottom-2 z-20 rounded-xl bg-[#0D0E10]/95 backdrop-blur-md border border-white/[0.16] p-2.5 text-[10.5px] space-y-1 shadow-xl">
                        <div className="text-white font-medium line-clamp-2">{item.titulo}</div>
                        <div className="text-[#8C919A]">
                          {item.fecha || 's/f'} · {item.fuente} · {item.credito}
                        </div>
                        {item.url_origen && (
                          <a
                            href={item.url_origen}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block text-[#D4A359] hover:underline"
                          >
                            Ver original ↗
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : flatTexts.length === 0 ? (
          <div className="rounded-2xl bg-[#16171A] border border-white/[0.08] p-6 text-center text-xs text-[#8C919A]">
            No hay textos primarios en cola para los nodos en foco.
          </div>
        ) : (
          <div className="space-y-2.5">
            {flatTexts.map(({ key, entityLabel, item }) => {
              const isSel = selectedIds.has(key);
              return (
                <div
                  key={key}
                  onClick={() => toggleSelect(key)}
                  className={`rounded-2xl bg-[#16171A] border p-3.5 cursor-pointer transition-all flex items-center justify-between gap-3 ${
                    isSel ? 'border-[#D4A359]' : 'border-white/[0.08] hover:border-white/[0.18]'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-[10px] font-['Inter',sans-serif] uppercase tracking-wider text-[#D4A359]">
                      {entityLabel} · {item.estado === 'pendiente_hitl' ? '⏸ Pendiente HITL (>120 KB)' : '✓ Descargado en R2'}
                    </div>
                    <div className="text-sm text-white truncate">{item.titulo}</div>
                    <div className="text-[11px] text-[#8C919A]">
                      {item.fuente} · {(item.idioma || 'und').toUpperCase()} · {item.peso_kb ? `${item.peso_kb} KB` : 'liviano'}
                    </div>
                  </div>
                  <a
                    href={item.url_r2 || item.url_origen || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="shrink-0 px-3 py-1 rounded-full bg-white/[0.05] hover:bg-[#D4A359]/20 border border-white/[0.12] text-[11px] text-white/85 no-underline"
                  >
                    Abrir ↗
                  </a>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
