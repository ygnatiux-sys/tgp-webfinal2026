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
  tema_sugerido?: string | null;
  medios_licencia?: Array<{
    fuente_credito?: string;
    estado_licencia?: string;
    visibilidad_maxima?: string;
  }>;
  created_at: string;
}

function cleanEditorialWarning(w: string): string {
  return String(w || '')
    .replace(/(\d+)\s+nodo\(s\)\s+quedaron\s+sin\s+miniatura\s+automática\s*\(imagen_requiere_curaduria\s*=\s*1\)\.?/gi, '$1 entidades sin imagen (pendientes de curaduría)')
    .replace(/\(imagen_requiere_curaduria\s*=\s*1\)/gi, '(pendientes de curaduría)')
    .replace(/imagen_requiere_curaduria\s*=\s*1/gi, 'pendientes de curaduría');
}

interface RoomOption {
  slug: string;
  titulo: string;
  estado: string;
}

interface PendingItem {
  key: string;
  filename: string;
  size: number;
  uploaded: string | null;
}

interface PublishedReceipt {
  slug: string;
  titulo: string;
  sala_slug: string;
  semaforo: 'verde' | 'amarillo' | 'rojo';
  nodos_guardados: number;
  aristas_guardadas: number;
  links: {
    informePrivado: string;
    informePublico: string;
    grafo: string;
    rasero: string;
  };
}

interface GreenInformeItem {
  id: string;
  slug: string;
  country: string;
  kind: 'parque' | 'region' | 'bioma';
  title_es: string;
  source_url: string | null;
  semaforo: 'verde' | 'amarillo';
  yellow_reasons: string[];
  nodes_added: number;
  edges_added: number;
  dossier_path: string;
  created_at: string;
  authorized_at: string | null;
}

const GREEN_PUBLIC_BASE = 'https://green.thegreatpuzzleproject.com';

export default function InformesIndexPanel() {
  const [destino, setDestino] = useState<'historia' | 'green'>(() => {
    if (typeof window !== 'undefined') {
      const d = new URLSearchParams(window.location.search).get('destino');
      if (d && d.trim().toLowerCase() === 'green') return 'green';
    }
    return 'historia';
  });
  const [activeTab, setActiveTab] = useState<'informes' | 'pendientes'>('informes');
  const [informes, setInformes] = useState<InformeItem[]>([]);
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [semaforoFilter, setSemaforoFilter] = useState<string>('todos');
  const [salaFilter, setSalaFilter] = useState<string>('');
  const [toast, setToast] = useState<string | null>(null);

  // Destino Green (aislado en DB_GREEN)
  const [greenInformes, setGreenInformes] = useState<GreenInformeItem[]>([]);
  const [greenSemaforoFilter, setGreenSemaforoFilter] = useState<'todos' | 'verde' | 'amarillo'>('todos');
  const [loadingGreen, setLoadingGreen] = useState(false);
  const [greenError, setGreenError] = useState<string | null>(null);
  const [authorizingSlug, setAuthorizingSlug] = useState<string | null>(null);

  // Pendientes (cola de rescate en 1 clic)
  const [pendientes, setPendientes] = useState<PendingItem[]>([]);
  const [loadingPendientes, setLoadingPendientes] = useState(false);
  const [pendientesError, setPendientesError] = useState<string | null>(null);
  const [selectedPending, setSelectedPending] = useState<{ key: string; filename: string; content: string } | null>(null);
  const [loadingContent, setLoadingContent] = useState(false);
  const [publishingKey, setPublishingKey] = useState<string | null>(null);
  const [lastPublishedReceipt, setLastPublishedReceipt] = useState<PublishedReceipt | null>(null);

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
      const data = await res.json().catch(() => ({ ok: false, error: `Error ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'No se pudieron cargar los informes.');
        return;
      }
      setInformes(Array.isArray(data.informes) ? data.informes : []);
      if (Array.isArray(data.rooms)) setRooms(data.rooms);
    } catch {
      setError('No se pudo conectar para cargar los informes.');
    } finally {
      setLoading(false);
    }
  };

  const loadPendientes = async () => {
    setLoadingPendientes(true);
    setPendientesError(null);
    try {
      const res = await fetch('/api/v1/informes?action=r2-blueprints', { credentials: 'include' });
      const data = await res.json().catch(() => ({ ok: false, error: `Error ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setPendientesError(data?.error || 'No se pudo cargar la bandeja de pendientes.');
        return;
      }
      setPendientes(Array.isArray(data.items) ? data.items : []);
    } catch {
      setPendientesError('No se pudo conectar con la bandeja de pendientes.');
    } finally {
      setLoadingPendientes(false);
    }
  };

  const loadGreenInformes = async () => {
    setLoadingGreen(true);
    setGreenError(null);
    try {
      const qs = new URLSearchParams({ destino: 'green' });
      if (greenSemaforoFilter !== 'todos') qs.set('semaforo', greenSemaforoFilter);
      const res = await fetch(`/api/v1/informes?${qs.toString()}`, {
        credentials: 'include'
      });
      const data = await res.json().catch(() => ({ ok: false, error: `Error ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setGreenError(data?.error || 'No se pudieron cargar los informes de Green.');
        return;
      }
      setGreenInformes(Array.isArray(data.informes) ? data.informes : []);
    } catch {
      setGreenError('No se pudo conectar para cargar los informes de Green.');
    } finally {
      setLoadingGreen(false);
    }
  };

  const authorizeGreenItem = async (item: GreenInformeItem) => {
    if (authorizingSlug) return;
    setAuthorizingSlug(item.slug);
    try {
      const res = await fetch('/api/v1/green-authorize', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: item.slug })
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'No se pudo autorizar.' }));
      if (!res.ok || !data?.ok) {
        flashToast(data?.error || 'No se pudo promover el dossier.');
        return;
      }
      setGreenInformes((prev) => {
        const updated = prev.map((x) =>
          x.slug === item.slug
            ? { ...x, semaforo: 'verde' as const, authorized_at: new Date().toISOString().slice(0, 19).replace('T', ' ') }
            : x
        );
        return greenSemaforoFilter === 'amarillo' ? updated.filter((x) => x.slug !== item.slug) : updated;
      });
      flashToast(
        `ok-autorizo aplicado en "${item.title_es}" (${Number(data.promoted_nodes || 0)} nodos · ${Number(data.promoted_edges || 0)} aristas).`
      );
    } catch {
      flashToast('Error de conexión al ejecutar ok-autorizo.');
    } finally {
      setAuthorizingSlug(null);
    }
  };

  useEffect(() => {
    if (destino === 'historia') {
      loadInformes();
    }
  }, [destino, semaforoFilter, salaFilter]);

  useEffect(() => {
    if (destino === 'green') {
      loadGreenInformes();
    }
  }, [destino, greenSemaforoFilter]);

  useEffect(() => {
    if (destino === 'historia' && activeTab === 'pendientes' && pendientes.length === 0 && !loadingPendientes) {
      loadPendientes();
    }
  }, [destino, activeTab]);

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
        flashToast(data?.error || 'No se pudo actualizar el enlace público.');
        return false;
      }
      setInformes((prev) =>
        prev.map((x) => (x.slug === item.slug ? { ...x, es_compartible: Boolean(data.informe?.es_compartible) } : x))
      );
      flashToast(nextVal ? 'Enlace público activado.' : 'Informe vuelto a privado.');
      return true;
    } catch {
      flashToast('No se pudo actualizar el estado.');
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
      flashToast(`Enlace copiado: ${url}`);
    } catch {
      flashToast(`Enlace público: ${url}`);
    }
  };

  const openPending = async (item: PendingItem) => {
    setLoadingContent(true);
    try {
      const res = await fetch(`/api/v1/informes?action=r2-blueprint-read&key=${encodeURIComponent(item.key)}`, {
        credentials: 'include'
      });
      const data = await res.json().catch(() => ({ ok: false }));
      if (!res.ok || !data?.ok) {
        flashToast(data?.error || 'No se pudo abrir el pendiente.');
        return;
      }
      setSelectedPending({ key: item.key, filename: item.filename, content: data.content || '' });
    } catch {
      flashToast('Error leyendo el archivo pendiente.');
    } finally {
      setLoadingContent(false);
    }
  };

  const publishPendingDirect = async (item: PendingItem) => {
    setPublishingKey(item.key);
    setPendientesError(null);
    setLastPublishedReceipt(null);
    try {
      const res = await fetch('/api/v1/informes', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'publish-blueprint', key: item.key })
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'No se pudo publicar el pendiente.' }));
      if (!res.ok || !data?.ok) {
        setPendientesError(data?.error || 'No se pudo publicar en el Grafo.');
        return;
      }
      setPendientes((prev) => prev.filter((p) => p.key !== item.key));
      if (selectedPending?.key === item.key) setSelectedPending(null);
      if (data.informe) {
        setLastPublishedReceipt(data.informe);
      }
      void loadInformes();
    } catch {
      setPendientesError('Error de red al publicar el pendiente.');
    } finally {
      setPublishingKey(null);
    }
  };

  const dotColor = (s: 'verde' | 'amarillo' | 'rojo') => {
    if (s === 'verde') return 'bg-emerald-400';
    if (s === 'rojo') return 'bg-rose-400';
    return 'bg-amber-400';
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div className="rounded-lg border border-[#35557A] bg-[#1A293B] px-4 py-2.5 text-xs font-medium text-[#CBE0FF]">
          {toast}
        </div>
      )}

      {/* Conmutador de destino (Historia | Green) y pestañas */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2A2D34] pb-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-full border border-[#2F333C] bg-[#14161B] p-1">
            <button
              type="button"
              onClick={() => setDestino('historia')}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition cursor-pointer ${
                destino === 'historia'
                  ? 'bg-[#25364C] text-[#CBE0FF]'
                  : 'text-[#9CA3AF] hover:text-[#E5E7EB]'
              }`}
            >
              Historia
            </button>
            <button
              type="button"
              onClick={() => setDestino('green')}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition cursor-pointer ${
                destino === 'green'
                  ? 'bg-emerald-900/75 text-emerald-200 border border-emerald-400/40'
                  : 'text-[#9CA3AF] hover:text-emerald-200'
              }`}
            >
              Green
            </button>
          </div>

          {destino === 'historia' && (
            <div className="inline-flex rounded-lg border border-[#2F333C] bg-[#181A1F] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('informes')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'informes'
                    ? 'bg-[#25364C] text-[#CBE0FF]'
                    : 'text-[#9CA3AF] hover:text-[#E5E7EB]'
                }`}
              >
                Informes ({informes.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('pendientes')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'pendientes'
                    ? 'bg-[#3A2E14] text-[#F2C96B]'
                    : 'text-[#9CA3AF] hover:text-[#E5E7EB]'
                }`}
              >
                Pendientes{pendientes.length ? ` (${pendientes.length})` : ''}
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {destino === 'green' && (
            <a
              href="/tgp-app/green-grafo"
              className="rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/60"
            >
              Green Grafo →
            </a>
          )}
          <a
            href={destino === 'green' ? '/tgp-app/buzon-ingesta/?destino=green' : '/tgp-app/buzon-ingesta/'}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              destino === 'green'
                ? 'border-emerald-500/40 bg-emerald-900/40 text-emerald-200 hover:bg-emerald-900/70'
                : 'border-[#3B5374] bg-[#1E2E44] text-[#A8C7FA] hover:bg-[#273B57]'
            }`}
          >
            {destino === 'green' ? '+ Nuevo en Buzón Green' : '+ Nuevo en Buzón'}
          </a>
        </div>
      </div>

      {destino === 'green' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg border border-emerald-500/30 bg-[#181A1F] p-0.5 text-xs">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'verde', label: 'Verde' },
                  { id: 'amarillo', label: 'Zona Amarilla' }
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setGreenSemaforoFilter(opt.id)}
                  className={`rounded-md px-3 py-1 transition cursor-pointer ${
                    greenSemaforoFilter === opt.id
                      ? opt.id === 'amarillo'
                        ? 'bg-[#3A2E14] font-semibold text-[#F2C96B]'
                        : 'bg-emerald-900/70 font-semibold text-emerald-200'
                      : 'text-[#9CA3AF] hover:text-[#E5E7EB]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={loadGreenInformes}
              className="rounded-lg border border-[#2F333C] bg-[#181A1F] px-3 py-1.5 text-xs text-[#CBD5E1] hover:bg-[#232730] cursor-pointer"
            >
              Actualizar
            </button>
          </div>

          {greenError && (
            <div className="rounded-lg border border-[#7F2933] bg-[#3B191E] p-3 text-xs text-[#F5A3AC]">
              {greenError}
            </div>
          )}

          {loadingGreen ? (
            <div className="rounded-xl border border-[#2A2D34] bg-[#1B1E23] p-8 text-center text-xs text-[#9CA3AF]">
              Cargando informes de Green Puzzle...
            </div>
          ) : greenInformes.length === 0 ? (
            <div className="rounded-xl border border-[#2A2D34] bg-[#1B1E23] p-8 text-center text-sm text-[#9CA3AF]">
              Todavía no hay ingestas de Green Puzzle para este filtro.
            </div>
          ) : (
            <div className="space-y-3">
              {greenInformes.map((item) => {
                const publicUrl = `${GREEN_PUBLIC_BASE}${item.dossier_path}`;
                const previewUrl = `${publicUrl}?preview=amarillo`;
                const grafoUrl = `/tgp-app/green-grafo?slug=${encodeURIComponent(item.slug)}`;
                const isYellow = item.semaforo === 'amarillo';

                return (
                  <article
                    key={item.id}
                    className={`rounded-xl border bg-[#1B1E23] p-4 transition ${
                      isYellow
                        ? 'border-amber-500/45 hover:border-amber-400/70'
                        : 'border-emerald-500/30 hover:border-emerald-400/55'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-block h-2.5 w-2.5 rounded-full ${
                              isYellow ? 'bg-amber-400' : 'bg-emerald-400'
                            }`}
                          />
                          <span className="rounded-md bg-emerald-950/70 border border-emerald-500/25 px-2 py-0.5 text-[11px] text-emerald-200 uppercase">
                            {item.country} · {item.kind}
                          </span>
                          <span className="text-[11px] text-[#8E98A8]">
                            {item.nodes_added} nodos · {item.edges_added} aristas
                          </span>
                          <span className="text-[11px] text-[#6B7280]">{String(item.created_at || '').slice(0, 16)}</span>
                          {item.authorized_at && (
                            <span className="rounded-full border border-emerald-500/35 bg-emerald-950/60 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                              Autorizado
                            </span>
                          )}
                        </div>

                        <h3 className="text-base font-semibold text-[#F3F4F6]">{item.title_es}</h3>
                      </div>

                      {isYellow && (
                        <button
                          type="button"
                          disabled={authorizingSlug !== null}
                          onClick={() => authorizeGreenItem(item)}
                          className="rounded-full bg-emerald-400 hover:bg-emerald-300 px-3.5 py-1.5 text-xs font-bold text-[#072016] cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          {authorizingSlug === item.slug ? 'Autorizando…' : 'ok-autorizo'}
                        </button>
                      )}
                    </div>

                    {isYellow && item.yellow_reasons && item.yellow_reasons.length > 0 && (
                      <div className="mt-2.5 rounded-lg border border-amber-500/40 bg-[#2B2210] px-3 py-2 text-[11px] text-amber-200">
                        {item.yellow_reasons.join(' · ')}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-[#262A33] pt-2.5 text-xs font-medium">
                      <a
                        href={isYellow ? previewUrl : publicUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={isYellow ? 'text-amber-300 hover:underline' : 'text-emerald-300 hover:underline'}
                      >
                        {isYellow ? 'Vista previa amarilla ↗' : 'Abrir página ↗'}
                      </a>
                      <a href={grafoUrl} className="text-emerald-300 hover:underline">
                        Ver en Green Grafo
                      </a>
                      {item.source_url && (
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#9CA3AF] hover:underline"
                        >
                          Fuente ↗
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : activeTab === 'informes' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg border border-[#2F333C] bg-[#181A1F] p-0.5 text-xs">
              {(['todos', 'verde', 'amarillo', 'rojo'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSemaforoFilter(st)}
                  className={`rounded-md px-2.5 py-1 capitalize transition cursor-pointer ${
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
                  {r.titulo}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={loadInformes}
              className="rounded-lg border border-[#2F333C] bg-[#181A1F] px-3 py-1.5 text-xs text-[#CBD5E1] hover:bg-[#232730] cursor-pointer"
            >
              Actualizar
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-[#7F2933] bg-[#3B191E] p-3 text-xs text-[#F5A3AC]">{error}</div>
          )}

          {loading ? (
            <div className="rounded-xl border border-[#2A2D34] bg-[#1B1E23] p-8 text-center text-xs text-[#9CA3AF]">
              Cargando informes...
            </div>
          ) : informes.length === 0 ? (
            <div className="rounded-xl border border-[#2A2D34] bg-[#1B1E23] p-8 text-center text-sm text-[#9CA3AF]">
              Todavía no hay informes publicados para este filtro.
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
                          <span className={`inline-block h-2.5 w-2.5 rounded-full ${dotColor(item.semaforo)}`} />
                          <span className="rounded-md bg-[#232730] px-2 py-0.5 text-[11px] text-[#CBD5E1]">
                            {item.sala_slug}
                          </span>
                          <span className="text-[11px] text-[#8E98A8]">
                            {item.nodos_guardados} entidades · {item.aristas_guardadas} vínculos
                          </span>
                          <span className="text-[11px] text-[#6B7280]">{String(item.created_at || '').slice(0, 16)}</span>
                          {item.medios_licencia?.some(
                            (m) => m.visibilidad_maxima !== 'publica' || m.estado_licencia === 'prensa_restringida'
                          ) && (
                            <span className="rounded-full border border-[#7A5E21] bg-[#3A2E14] px-2 py-0.5 text-[10px] font-semibold text-[#F2C96B]">
                              Foto con derechos (solo uso privado)
                            </span>
                          )}
                          {item.tema_sugerido && (
                            <span className="rounded-full border border-[#4B3E70] bg-[#242033] px-2 py-0.5 text-[10px] text-[#C8B6FF]">
                              Tema sugerido: {item.tema_sugerido}
                            </span>
                          )}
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
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            item.es_compartible
                              ? 'border-[#2D6A4F] bg-[#163327] text-[#74C69D]'
                              : 'border-[#333944] bg-[#15181D] text-[#9CA3AF]'
                          }`}
                        >
                          {item.es_compartible ? 'Público' : 'Privado'}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyPublicLink(item)}
                          className="rounded-md border border-[#3B5374] bg-[#1E2E44] px-2.5 py-1 text-[11px] font-semibold text-[#A8C7FA] hover:bg-[#273B57] cursor-pointer"
                        >
                          Copiar link
                        </button>
                      </div>
                    </div>

                    {item.warnings && item.warnings.length > 0 && (
                      <div className="mt-2.5 rounded-lg border border-[#6B501B] bg-[#2B2210] px-3 py-2 text-[11px] text-[#F7D78B]">
                        {item.warnings.map(cleanEditorialWarning).join(' · ')}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-[#262A33] pt-2.5 text-xs font-medium">
                      <a href={privateUrl} className="text-[#A8C7FA] hover:underline">
                        Ver Informe
                      </a>
                      {item.es_compartible && (
                        <a href={publicUrl} target="_blank" rel="noopener" className="text-[#93C5FD] hover:underline">
                          Abrir público ↗
                        </a>
                      )}
                      <a href={grafoUrl} className="text-[#A8C7FA] hover:underline">
                        Ver en Grafo
                      </a>
                      <a href={raseroUrl} className="text-[#A8C7FA] hover:underline">
                        Ver en Rasero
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
          {lastPublishedReceipt && (
            <div className="rounded-xl border border-[#2D6A4F]/70 bg-[#14251E] p-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#E5E7EB]">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${dotColor(lastPublishedReceipt.semaforo)}`} />
                <strong className="text-sm text-[#F5F3EE]">{lastPublishedReceipt.titulo}</strong>
                <span className="text-[#9CA3AF]">
                  · {lastPublishedReceipt.nodos_guardados} entidades · {lastPublishedReceipt.aristas_guardadas} vínculos
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                <a href={lastPublishedReceipt.links.informePrivado} className="text-[#A8C7FA] hover:underline">
                  Ver Informe
                </a>
                <a
                  href={lastPublishedReceipt.links.grafo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#A8C7FA] hover:underline"
                >
                  Ver en Grafo
                </a>
                <a href={lastPublishedReceipt.links.rasero} className="text-[#A8C7FA] hover:underline">
                  Ver en Rasero
                </a>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#9CA3AF]">
              Material en espera listo para publicar directamente en el grafo con un solo clic.
            </p>
            <button
              type="button"
              onClick={loadPendientes}
              className="rounded-lg border border-[#2F333C] bg-[#181A1F] px-3 py-1.5 text-xs text-[#CBD5E1] hover:bg-[#232730] cursor-pointer"
            >
              Actualizar
            </button>
          </div>

          {pendientesError && (
            <div className="rounded-lg border border-[#7F2933] bg-[#3B191E] p-3 text-xs text-[#F5A3AC]">
              {pendientesError}
            </div>
          )}

          {loadingPendientes ? (
            <div className="rounded-xl border border-[#2A2D34] bg-[#1B1E23] p-8 text-center text-xs text-[#9CA3AF]">
              Cargando pendientes...
            </div>
          ) : pendientes.length === 0 ? (
            <div className="rounded-xl border border-[#2A2D34] bg-[#1B1E23] p-8 text-center text-sm text-[#9CA3AF]">
              No hay elementos pendientes en la cola.
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                {pendientes.map((item) => (
                  <div
                    key={item.key}
                    className={`rounded-xl border p-3.5 transition ${
                      selectedPending?.key === item.key
                        ? 'border-[#3B5374] bg-[#1B2533]'
                        : 'border-[#2D323B] bg-[#1B1E23] hover:border-[#3E4654]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-[#F3F4F6] break-all">{item.filename}</div>
                        <div className="mt-0.5 text-[11px] text-[#8E98A8]">
                          {(item.size / 1024).toFixed(1)} KB · {item.uploaded ? item.uploaded.slice(0, 16) : 'sin fecha'}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openPending(item)}
                          className="rounded-md border border-[#333944] bg-[#15181D] px-2.5 py-1 text-[11px] text-[#CBD5E1] hover:bg-[#222730] cursor-pointer"
                        >
                          Leer
                        </button>
                        <button
                          type="button"
                          disabled={publishingKey !== null}
                          onClick={() => publishPendingDirect(item)}
                          className="rounded-md border border-[#3B5374] bg-[#1E2E44] px-2.5 py-1 text-[11px] font-semibold text-[#A8C7FA] hover:bg-[#273B57] disabled:opacity-50 cursor-pointer"
                        >
                          {publishingKey === item.key ? 'Publicando...' : 'Publicar en el Grafo'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[#2D323B] bg-[#14171B] p-4">
                {loadingContent ? (
                  <div className="text-xs text-[#9CA3AF]">Abriendo contenido...</div>
                ) : selectedPending ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-[#262A33] pb-2">
                      <span className="text-xs font-semibold text-[#E5E7EB] break-all">{selectedPending.filename}</span>
                      <button
                        type="button"
                        disabled={publishingKey !== null}
                        onClick={() =>
                          publishPendingDirect({
                            key: selectedPending.key,
                            filename: selectedPending.filename,
                            size: selectedPending.content.length,
                            uploaded: null
                          })
                        }
                        className="shrink-0 rounded-md border border-[#3B5374] bg-[#1E2E44] px-2.5 py-1 text-[11px] font-semibold text-[#A8C7FA] disabled:opacity-50 cursor-pointer"
                      >
                        {publishingKey === selectedPending.key ? 'Publicando...' : 'Publicar en el Grafo'}
                      </button>
                    </div>
                    <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap font-mono text-[11.5px] leading-relaxed text-[#CBD5E1]">
                      {selectedPending.content}
                    </pre>
                  </div>
                ) : (
                  <div className="text-xs text-[#8E98A8]">
                    Seleccioná un pendiente para leerlo o tocá «Publicar en el Grafo» para incorporarlo en un paso.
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
