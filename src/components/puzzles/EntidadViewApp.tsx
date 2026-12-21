import React, { useEffect, useState } from 'react';
import { EditorialBioPlate } from './EditorialBioPlate';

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
  const outgoing = connections.filter((c) => c.direction === 'outgoing');
  const incoming = connections.filter((c) => c.direction === 'incoming');

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#ece8df] px-4 py-10 md:px-8">
      <div className="mx-auto max-w-6xl space-y-10">
        <nav className="flex flex-wrap items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-zinc-400">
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

        <EditorialBioPlate entidad={entidad} puzzles={puzzles} />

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
