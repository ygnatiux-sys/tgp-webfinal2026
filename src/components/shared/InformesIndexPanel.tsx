import React, { useEffect, useState } from 'react';

interface InformeItem {
  id: string;
  slug: string;
  titulo: string;
  sala_slug: string;
  semaforo: 'verde' | 'amarillo' | 'rojo';
  es_compartible: boolean;
  resumen_editorial: string;
  nodos_esperados: number;
  nodos_guardados: number;
  aristas_esperadas: number;
  aristas_guardadas: number;
  entidades: {
    primer_grado?: Array<{ id: string; slug: string; label: string; type?: string; epoch?: string | null }>;
    segundo_grado?: Array<{ id: string; slug: string; label: string; type?: string; epoch?: string | null }>;
  };
  warnings: string[];
  payload_crudo_r2_key?: string | null;
  created_at: string;
}

interface RoomOption {
  slug: string;
  titulo: string;
  estado: string;
  dominio?: string | null;
}

interface R2BlueprintItem {
  key: string;
  filename: string;
  size: number;
  uploaded: string | null;
}

export default function InformesIndexPanel() {
  const [activeTab, setActiveTab] = useState<'informes' | 'rescate'>('informes');
  const [informes, setInformes] = useState<InformeItem[]>([]);
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [semaforoFilter, setSemaforoFilter] = useState<string>('todos');
  const [salaFilter, setSalaFilter] = useState<string>('');
  const [toast, setToast] = useState<string | null>(null);

  // Rescate R2
  const [blueprints, setBlueprints] = useState<R2BlueprintItem[]>([]);
  const [loadingR2, setLoadingR2] = useState(false);
  const [r2Error, setR2Error] = useState<string | null>(null);
  const [selectedBp, setSelectedBp] = useState<{ key: string; filename: string; content: string } | null>(null);
  const [loadingBpContent, setLoadingBpContent] = useState(false);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3800);
  };

  const loadInformes = async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (semaforoFilter !== 'todos') qs.set('semaforo', semaforoFilter);
      if (salaFilter) qs.set('sala', salaFilter);
      const res = await fetch(`/api/v1/informes${qs.toString() ? `?${qs.toString()}` : ''}`, {
        credentials: 'include'
      });
      const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setError(data?.error || `Error HTTP ${res.status}`);
        return;
      }
      setInformes(Array.isArray(data.informes) ? data.informes : []);
      if (Array.isArray(data.rooms)) setRooms(data.rooms);
    } catch (err: any) {
      setError(err?.message || 'Error de red cargando informes.');
    } finally {
      setLoading(false);
    }
  };

  const loadBlueprints = async () => {
    setLoadingR2(true);
    setR2Error(null);
    try {
      const res = await fetch('/api/v1/informes?action=r2-blueprints', { credentials: 'include' });
      const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setR2Error(data?.error || `Error HTTP ${res.status}`);
        return;
      }
      setBlueprints(Array.isArray(data.items) ? data.items : []);
    } catch (err: any) {
      setR2Error(err?.message || 'Error consultando R2_PRIVATE_VAULT.');
    } finally {
      setLoadingR2(false);
    }
  };

  useEffect(() => {
    loadInformes();
  }, [semaforoFilter, salaFilter]);

  useEffect(() => {
    if (activeTab === 'rescate' && blueprints.length === 0 && !loadingR2) {
      loadBlueprints();
    }
  }, [activeTab]);

  const toggleCompartible = async (item: InformeItem, forceValue?: boolean) => {
    const nextVal = typeof forceValue === 'boolean' ? forceValue : !item.es_compartible;
    try {
      const res = await fetch('/api/v1/informes', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: item.slug, es_compartible: nextVal })
      });
      const data = await res.json().catch(() => ({ ok: false }));
      if (!res.ok || !data?.ok) {
        flashToast(data?.error || 'No se pudo actualizar es_compartible.');
        return false;
      }
      setInformes((prev) =>
        prev.map((x) => (x.slug === item.slug ? { ...x, es_compartible: Boolean(data.informe?.es_compartible) } : x))
      );
      flashToast(nextVal ? `Habilitado link público para ${item.slug}` : `Informe vuelto a solo privado.`);
      return true;
    } catch {
      flashToast('Error de red al cambiar estado compartible.');
      return false;
    }
  };

  const copyPublicLink = async (item: InformeItem) => {
    if (!item.es_compartible) {
      const ok = await toggleCompartible(item, true);
      if (!ok) return;
    }
    const url = `https://atlas.thegreatpuzzleproject.com/informes/${encodeURIComponent(item.slug)}`;
    try {
      await navigator.clipboard.writeText(url);
      flashToast(`Link público copiado: ${url}`);
    } catch {
      flashToast(`Link público: ${url}`);
    }
  };

  const openBlueprint = async (bp: R2BlueprintItem) => {
    setLoadingBpContent(true);
    try {
      const res = await fetch(`/api/v1/informes?action=r2-blueprint-read&key=${encodeURIComponent(bp.key)}`, {
        credentials: 'include'
      });
      const data = await res.json().catch(() => ({ ok: false }));
      if (!res.ok || !data?.ok) {
        flashToast(data?.error || 'No se pudo leer el archivo .md');
        return;
      }
      setSelectedBp({ key: bp.key, filename: bp.filename, content: data.content || '' });
    } catch {
      flashToast('Error leyendo blueprint desde R2.');
    } finally {
      setLoadingBpContent(false);
    }
  };

  const semaforoBadge = (s: InformeItem['semaforo']) => {
    if (s === 'verde') return 'bg-[#163327] text-[#74C69D] border-[#2D6A4F]';
    if (s === 'rojo') return 'bg-[#3B191E] text-[#F5A3AC] border-[#7F2933]';
    return 'bg-[#3A2E14] text-[#F2C96B] border-[#7A5E21]';
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div className="rounded-lg border border-[#35557A] bg-[#1A293B] px-4 py-2.5 text-xs font-medium text-[#CBE0FF]">
          {toast}
        </div>
      )}

      {/* Conmutador de pestañas */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2D34] pb-3">
        <div className="inline-flex rounded-lg border border-[#2F333C] bg-[#181A1F] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('informes')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === 'informes'
                ? 'bg-[#25364C] text-[#CBE0FF]'
                : 'text-[#9CA3AF] hover:text-[#E5E7EB]'
            }`}
          >
            Informes verificados ({informes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('rescate')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
              activeTab === 'rescate'
                ? 'bg-[#3A2E14] text-[#F2C96B]'
                : 'text-[#9CA3AF] hover:text-[#E5E7EB]'
            }`}
          >
            Rescate R2 (Blueprints pendientes{blueprints.length ? ` · ${blueprints.length}` : ''})
          </button>
        </div>

        <a
          href="/tgp-app/buzon-ingesta/"
          className="rounded-lg border border-[#3B5374] bg-[#1E2E44] px-3 py-1.5 text-xs font-semibold text-[#A8C7FA] hover:bg-[#273B57]"
        >
          + Nueva ingesta en Buzón
        </a>
      </div>

      {activeTab === 'informes' ? (
        <div className="space-y-4">
          {/* Filtros */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg border border-[#2F333C] bg-[#181A1F] p-0.5 text-xs">
              {(['todos', 'verde', 'amarillo', 'rojo'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSemaforoFilter(st)}
                  className={`rounded-md px-2.5 py-1 capitalize transition ${
                    semaforoFilter === st
                      ? 'bg-[#2A2E37] font-semibold text-[#F3F4F6]'
                      : 'text-[#9CA3AF] hover:text-[#E5E7EB]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <select
              value={salaFilter}
              onChange={(e) => setSalaFilter(e.target.value)}
              className="rounded-lg border border-[#2F333C] bg-[#181A1F] px-3 py-1.5 text-xs text-[#E5E7EB]"
            >
              <option value="">Todas las salas</option>
              {rooms.map((r) => (
                <option key={r.slug} value={r.slug}>
                  {r.titulo} ({r.estado})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={loadInformes}
              className="rounded-lg border border-[#2F333C] bg-[#181A1F] px-3 py-1.5 text-xs text-[#CBD5E1] hover:bg-[#232730]"
            >
              Actualizar
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-[#7F2933] bg-[#3B191E] p-3 text-xs text-[#F5A3AC]">{error}</div>
          )}

          {loading ? (
            <div className="rounded-xl border border-[#2A2D34] bg-[#1B1E23] p-8 text-center text-xs text-[#9CA3AF]">
              Cargando informes desde D1...
            </div>
          ) : informes.length === 0 ? (
            <div className="rounded-xl border border-[#2A2D34] bg-[#1B1E23] p-8 text-center text-sm text-[#9CA3AF]">
              Todavía no hay informes registrados para este filtro. Apenas publiques una ingesta en el{' '}
              <a href="/tgp-app/buzon-ingesta/" className="text-[#A8C7FA] underline">
                Buzón
              </a>
              , quedará trazada aquí con su semáforo y enlaces verificados.
            </div>
          ) : (
            <div className="space-y-3">
              {informes.map((item) => {
                const firstNodeId = item.entidades?.primer_grado?.[0]?.id || '';
                const grafoUrl = `https://grafo.thegreatpuzzleproject.com/?sala=${encodeURIComponent(item.sala_slug)}${
                  firstNodeId ? `&node=${encodeURIComponent(firstNodeId)}` : ''
                }&estatuto=todos`;
                const raseroUrl = `/tgp-app/rasero/?sala=${encodeURIComponent(item.sala_slug)}&estatuto=todos`;
                const privateUrl = `/tgp-app/informes/${encodeURIComponent(item.slug)}`;
                const publicUrl = `https://atlas.thegreatpuzzleproject.com/informes/${encodeURIComponent(item.slug)}`;

                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-[#2D323B] bg-[#1B1E23] p-4 transition hover:border-[#3E4654]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${semaforoBadge(item.semaforo)}`}
                          >
                            {item.semaforo}
                          </span>
                          <span className="rounded-md bg-[#232730] px-2 py-0.5 text-[11px] text-[#CBD5E1]">
                            {item.sala_slug}
                          </span>
                          <span className="text-[11px] text-[#8E98A8]">
                            {item.nodos_guardados}/{item.nodos_esperados} nodos · {item.aristas_guardadas}/
                            {item.aristas_esperadas} aristas
                          </span>
                          <span className="text-[11px] text-[#6B7280]">{String(item.created_at || '').slice(0, 16)}</span>
                        </div>
                        <h3 className="text-base font-semibold text-[#F3F4F6]">
                          <a href={privateUrl} className="hover:text-[#A8C7FA] hover:underline">
                            {item.titulo}
                          </a>
                        </h3>
                        {item.resumen_editorial && (
                          <p className="line-clamp-2 text-xs text-[#9CA3AF]">{item.resumen_editorial}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleCompartible(item)}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition ${
                            item.es_compartible
                              ? 'border-[#2D6A4F] bg-[#163327] text-[#74C69D]'
                              : 'border-[#333944] bg-[#15181D] text-[#9CA3AF]'
                          }`}
                        >
                          {item.es_compartible ? 'Compartible: SÍ' : 'Compartible: NO'}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyPublicLink(item)}
                          className="rounded-md border border-[#3B5374] bg-[#1E2E44] px-2.5 py-1 text-[11px] font-semibold text-[#A8C7FA] hover:bg-[#273B57]"
                        >
                          Copiar link público
                        </button>
                      </div>
                    </div>

                    {item.warnings && item.warnings.length > 0 && (
                      <div className="mt-2.5 rounded-lg border border-[#6B501B] bg-[#2B2210] px-3 py-2 text-[11px] text-[#F7D78B]">
                        <strong>Avisos ({item.warnings.length}):</strong> {item.warnings.join(' · ')}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#262A33] pt-2.5 text-xs font-medium">
                      <a href={privateUrl} className="text-[#A8C7FA] hover:underline">
                        Ver Informe privado →
                      </a>
                      {item.es_compartible && (
                        <a href={publicUrl} target="_blank" rel="noopener" className="text-[#93C5FD] hover:underline">
                          Lámina pública ↗
                        </a>
                      )}
                      <a href={grafoUrl} className="text-[#A8C7FA] hover:underline">
                        Ver en Grafo (Oficial + Vivero) →
                      </a>
                      <a href={raseroUrl} className="text-[#A8C7FA] hover:underline">
                        Ver en Rasero (Oficial + Vivero) →
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#9CA3AF]">
              Archivos <code className="text-[#E5E7EB]">.md</code> guardados en{' '}
              <code className="text-[#E5E7EB]">R2_PRIVATE_VAULT/blueprints/pendientes/</code> que todavía no se
              inyectaron a D1.
            </p>
            <button
              type="button"
              onClick={loadBlueprints}
              className="rounded-lg border border-[#2F333C] bg-[#181A1F] px-3 py-1.5 text-xs text-[#CBD5E1] hover:bg-[#232730]"
            >
              Refrescar R2
            </button>
          </div>

          {r2Error && (
            <div className="rounded-lg border border-[#7F2933] bg-[#3B191E] p-3 text-xs text-[#F5A3AC]">{r2Error}</div>
          )}

          {loadingR2 ? (
            <div className="rounded-xl border border-[#2A2D34] bg-[#1B1E23] p-8 text-center text-xs text-[#9CA3AF]">
              Listando blueprints en R2_PRIVATE_VAULT...
            </div>
          ) : blueprints.length === 0 ? (
            <div className="rounded-xl border border-[#2A2D34] bg-[#1B1E23] p-8 text-center text-sm text-[#9CA3AF]">
              No hay archivos pendientes en <code>blueprints/pendientes/</code>.
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                {blueprints.map((bp) => (
                  <div
                    key={bp.key}
                    className={`rounded-xl border p-3.5 transition ${
                      selectedBp?.key === bp.key
                        ? 'border-[#3B5374] bg-[#1B2533]'
                        : 'border-[#2D323B] bg-[#1B1E23] hover:border-[#3E4654]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-[#F3F4F6] break-all">{bp.filename}</div>
                        <div className="mt-0.5 text-[11px] text-[#8E98A8]">
                          {(bp.size / 1024).toFixed(1)} KB · {bp.uploaded ? bp.uploaded.slice(0, 16) : 'sin fecha'}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openBlueprint(bp)}
                          className="rounded-md border border-[#333944] bg-[#15181D] px-2.5 py-1 text-[11px] text-[#CBD5E1] hover:bg-[#222730]"
                        >
                          Leer
                        </button>
                        <a
                          href={`/tgp-app/buzon-ingesta/?blueprintKey=${encodeURIComponent(bp.key)}`}
                          className="rounded-md border border-[#3B5374] bg-[#1E2E44] px-2.5 py-1 text-[11px] font-semibold text-[#A8C7FA] hover:bg-[#273B57]"
                        >
                          Pasar al Buzón →
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#2D323B] bg-[#14171B] p-4">
                {loadingBpContent ? (
                  <div className="text-xs text-[#9CA3AF]">Leyendo archivo desde R2...</div>
                ) : selectedBp ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-[#262A33] pb-2">
                      <span className="text-xs font-semibold text-[#E5E7EB] break-all">{selectedBp.filename}</span>
                      <a
                        href={`/tgp-app/buzon-ingesta/?blueprintKey=${encodeURIComponent(selectedBp.key)}`}
                        className="shrink-0 rounded-md border border-[#3B5374] bg-[#1E2E44] px-2.5 py-1 text-[11px] font-semibold text-[#A8C7FA]"
                      >
                        Abrir en Buzón →
                      </a>
                    </div>
                    <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap font-mono text-[11.5px] leading-relaxed text-[#CBD5E1]">
                      {selectedBp.content}
                    </pre>
                  </div>
                ) : (
                  <div className="text-xs text-[#8E98A8]">
                    Elegí un blueprint de la lista para leer su contenido completo o pasarlo directo al Buzón para
                    rescatarlo en D1.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
