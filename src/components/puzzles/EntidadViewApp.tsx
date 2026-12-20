import React, { useEffect, useState } from 'react';

interface EntidadConnection {
  id: string;
  direction: 'outgoing' | 'incoming';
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
  other: {
    id: string;
    slug: string;
    label: string;
    subtipo_entidad?: string | null;
  };
}

interface EntidadPayload {
  ok: boolean;
  entidad?: {
    id: string;
    slug: string;
    label: string;
    type: string;
    subtipo_entidad?: string | null;
    wikidata_qid?: string | null;
    r2_thumb_key?: string | null;
    primary_image_url?: string | null;
    resolved_image_url?: string | null;
    img_autor?: string | null;
    img_licencia?: string | null;
    summary?: string | null;
    enriched_data?: {
      entity_type?: string;
      datos_duros?: Record<string, string | string[]>;
      extracto_wiki_es?: string;
      enlaces_externos?: Array<{ id: string; label: string; url: string }>;
    } | null;
    enriched_at?: string | null;
    epoch?: string | null;
    year_start?: number | null;
    year_end?: number | null;
    region?: string | null;
    city_name?: string | null;
  };
  puzzles?: string[];
  connections?: EntidadConnection[];
  error?: string;
}

function getSlugFromUrl(): string {
  if (typeof window === 'undefined') return 'astor-piazzolla';
  const qs = new URLSearchParams(window.location.search).get('slug');
  if (qs) return qs.toLowerCase();
  const match = window.location.pathname.match(/^\/entidad\/([a-z0-9-]+)/i);
  return match?.[1]?.toLowerCase() || 'astor-piazzolla';
}

export const EntidadViewApp: React.FC = () => {
  const [slug, setSlug] = useState<string>(() => getSlugFromUrl());
  const [data, setData] = useState<EntidadPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/v1/entidad/${encodeURIComponent(slug)}`)
      .then((r) => r.json())
      .then((res: EntidadPayload) => {
        if (!active) return;
        if (!res.ok || !res.entidad) {
          setError(res.error || 'Entidad no encontrada.');
          setData(null);
        } else {
          setData(res);
          document.title = `${res.entidad.label} · Atlas TGP`;
        }
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Error consultando la ficha.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const navigateEntity = (nextSlug: string) => {
    setSlug(nextSlug);
    window.history.pushState({}, '', `/entidad/${nextSlug}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0b0c10] px-4 py-16 text-center text-sm text-zinc-400">
        Cargando ficha canónica...
      </div>
    );
  }

  if (error || !data?.entidad) {
    return (
      <div className="min-h-screen bg-[#0b0c10] px-4 py-16 text-[#ece8df]">
        <div className="mx-auto max-w-2xl rounded-xl border border-red-500/30 bg-red-950/20 p-6 space-y-3">
          <div className="text-sm text-red-200">{error || 'Entidad no encontrada'}</div>
          <a href="/puzzles/tango" className="inline-block text-xs text-[#d4af37] hover:underline">
            ← Volver al Puzzle Tango
          </a>
        </div>
      </div>
    );
  }

  const { entidad, puzzles = [], connections = [] } = data;
  const resolvedImg =
    entidad.resolved_image_url ||
    (entidad.r2_thumb_key
      ? `https://storage.thegreatpuzzleproject.com/${entidad.r2_thumb_key.replace(/^\/+/, '')}`
      : entidad.primary_image_url || '');
  const outgoing = connections.filter((c) => c.direction === 'outgoing');
  const incoming = connections.filter((c) => c.direction === 'incoming');

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#ece8df] px-4 py-10 md:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <nav className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.18em] text-zinc-400">
          <a href="/atlas/" className="text-[#d4af37] hover:underline">Atlas TGP</a>
          <span>/</span>
          {puzzles[0] && (
            <>
              <a href={`/puzzles/${puzzles[0]}`} className="text-[#d4af37] hover:underline capitalize">
                Puzzle {puzzles[0]}
              </a>
              <span>/</span>
            </>
          )}
          <span className="text-zinc-300">{entidad.label}</span>
        </nav>

        <header className="space-y-4 rounded-2xl border border-white/10 bg-[#121318] p-6 md:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="rounded border border-[#d4af37]/40 bg-[#d4af37]/10 px-2.5 py-0.5 text-[11px] uppercase tracking-wider text-[#f5d061]">
              {entidad.subtipo_entidad || entidad.type}
            </span>
            {entidad.wikidata_qid && (
              <a
                href={`https://www.wikidata.org/wiki/${entidad.wikidata_qid}`}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-xs text-zinc-400 hover:text-white"
              >
                Wikidata: {entidad.wikidata_qid} ↗
              </a>
            )}
          </div>

          <div className="flex items-center gap-4">
            {resolvedImg && (
              <img
                src={resolvedImg}
                alt={entidad.label}
                className="h-20 w-20 shrink-0 rounded-full border-2 border-[#DFBE82] object-cover bg-[#181920]"
              />
            )}
            <h1 className="font-serif text-3xl font-semibold text-white md:text-5xl">
              {entidad.label}
            </h1>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-zinc-400">
            {entidad.epoch && <span>Época: {entidad.epoch}</span>}
            {entidad.year_start && (
              <span>
                Cronología: {entidad.year_start}
                {entidad.year_end ? `–${entidad.year_end}` : ''}
              </span>
            )}
            {(entidad.city_name || entidad.region) && (
              <span>Territorio: {[entidad.city_name, entidad.region].filter(Boolean).join(', ')}</span>
            )}
          </div>

          {entidad.summary && (
            <p className="pt-2 text-base leading-relaxed text-zinc-200">{entidad.summary}</p>
          )}

          {entidad.enriched_data?.datos_duros && Object.keys(entidad.enriched_data.datos_duros).length > 0 && (
            <div className="grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-[#171820] p-4 sm:grid-cols-2">
              {Object.entries(entidad.enriched_data.datos_duros).map(([k, v]) => (
                <div key={k} className="text-xs">
                  <span className="capitalize text-zinc-500">{k.replace(/_/g, ' ')}: </span>
                  <span className="text-zinc-200">{Array.isArray(v) ? v.join(', ') : v}</span>
                </div>
              ))}
            </div>
          )}

          {entidad.enriched_data?.enlaces_externos && entidad.enriched_data.enlaces_externos.length > 0 && (
            <div className="space-y-2 pt-2">
              <div className="text-[11px] uppercase tracking-wider text-zinc-400">Archivos y referencias externas</div>
              <div className="flex flex-wrap gap-2">
                {entidad.enriched_data.enlaces_externos.map((link) => (
                  <a
                    key={link.id}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-md border border-white/15 bg-white/5 px-3 py-1 text-xs text-zinc-200 transition hover:border-[#d4af37]/60 hover:text-white"
                  >
                    {link.label} ↗
                  </a>
                ))}
              </div>
            </div>
          )}

          {(entidad.img_autor || entidad.img_licencia) && (
            <div className="text-[11px] text-zinc-500">
              Crédito de imagen: {[entidad.img_autor, entidad.img_licencia].filter(Boolean).join(' · ')}
            </div>
          )}

          {puzzles.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-white/10">
              <span className="text-xs text-zinc-400">Presente en Puzzles:</span>
              {puzzles.map((p) => (
                <a
                  key={p}
                  href={`/puzzles/${p}`}
                  className="rounded-md border border-white/15 bg-white/5 px-2.5 py-1 text-xs text-zinc-200 hover:border-[#d4af37]/60 hover:text-white capitalize"
                >
                  {p.replace(/-/g, ' ')}
                </a>
              ))}
            </div>
          )}
        </header>

        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <h2 className="text-xs uppercase tracking-[0.18em] text-[#d4af37]">
              Relaciones salientes ({outgoing.length})
            </h2>
            {outgoing.length === 0 ? (
              <p className="text-xs text-zinc-500">Sin relaciones salientes aprobadas.</p>
            ) : (
              outgoing.map((c) => (
                <div key={c.id} className="rounded-xl border border-white/10 bg-[#121318] p-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="text-[#f5d061]">{c.verbo_llano}</span>
                    <span>{c.anio_inicio || ''}</span>
                  </div>
                  <button
                    onClick={() => navigateEntity(c.other.slug)}
                    className="block text-left font-serif text-lg font-medium text-white hover:text-[#f5d061]"
                  >
                    → {c.other.label}
                  </button>
                  <p className="text-xs leading-relaxed text-zinc-300">{c.relation_label}</p>
                  {c.fuente && (
                    <div className="text-[11px] text-zinc-500">Fuente: {c.fuente}</div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-xs uppercase tracking-[0.18em] text-sky-400">
              Relaciones entrantes ({incoming.length})
            </h2>
            {incoming.length === 0 ? (
              <p className="text-xs text-zinc-500">Sin relaciones entrantes aprobadas.</p>
            ) : (
              incoming.map((c) => (
                <div key={c.id} className="rounded-xl border border-white/10 bg-[#121318] p-4 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span className="text-sky-300">{c.verbo_llano}</span>
                    <span>{c.anio_inicio || ''}</span>
                  </div>
                  <button
                    onClick={() => navigateEntity(c.other.slug)}
                    className="block text-left font-serif text-lg font-medium text-white hover:text-sky-300"
                  >
                    ← {c.other.label}
                  </button>
                  <p className="text-xs leading-relaxed text-zinc-300">{c.relation_label}</p>
                  {c.fuente && (
                    <div className="text-[11px] text-zinc-500">Fuente: {c.fuente}</div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
