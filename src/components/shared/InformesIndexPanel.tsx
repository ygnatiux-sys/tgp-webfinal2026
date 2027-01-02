import React, { useEffect, useState } from 'react';
import { buildGreenPublicUrl } from '../../lib/greenAtlasLensAdapter';
import { GreenDossierPreviewDrawer } from './GreenDossierPreviewDrawer';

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

const GREEN_PUBLIC_BASE = 'https://thegreenpuzzleproject.com';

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
  const [previewGreenSlug, setPreviewGreenSlug] = useState<string | null>(null);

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
    if (s === 'verde') return 'bg-[var(--green-dot)]';
    if (s === 'rojo') return 'bg-rose-500';
    return 'bg-[var(--yellow-dot)]';
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div className="rounded-lg border border-[color:var(--green-border)] bg-[var(--green-surface)] px-4 py-2.5 text-xs font-medium text-[var(--green-text)]">
          {toast}
        </div>
      )}

      {/* Conmutador de destino (Historia | Green) y pestañas */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--cabina-border)] pb-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-full border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] p-1">
            <button
              type="button"
              onClick={() => setDestino('historia')}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition cursor-pointer ${
                destino === 'historia'
                  ? 'bg-[var(--cabina-accent-soft)] text-[var(--cabina-accent-ink)]'
                  : 'text-[var(--cabina-text-muted)] hover:text-[var(--cabina-text)]'
              }`}
            >
              Historia
            </button>
            <button
              type="button"
              onClick={() => setDestino('green')}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold transition cursor-pointer border ${
                destino === 'green'
                  ? 'bg-[var(--green-surface)] text-[var(--green-text)] border-[color:var(--green-border)]'
                  : 'border-transparent text-[var(--cabina-text-muted)] hover:text-[var(--green-text)]'
              }`}
            >
              Green
            </button>
          </div>

          {destino === 'historia' && (
            <div className="inline-flex rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('informes')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'informes'
                    ? 'bg-[var(--cabina-accent-soft)] text-[var(--cabina-accent-ink)]'
                    : 'text-[var(--cabina-text-muted)] hover:text-[var(--cabina-text)]'
                }`}
              >
                Informes ({informes.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('pendientes')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'pendientes'
                    ? 'bg-[var(--yellow-surface)] text-[var(--yellow-text)]'
                    : 'text-[var(--cabina-text-muted)] hover:text-[var(--cabina-text)]'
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
              className="rounded-lg border border-[color:var(--green-border)] bg-[var(--green-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--green-text)] hover:bg-[var(--green-surface-hover)] no-underline"
            >
              Green Grafo →
            </a>
          )}
          <a
            href={destino === 'green' ? '/tgp-app/buzon-ingesta/?destino=green' : '/tgp-app/buzon-ingesta/'}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold no-underline ${
              destino === 'green'
                ? 'border-[color:var(--green-cta-bg)] bg-[var(--green-cta-bg)] text-[var(--green-cta-text)] hover:bg-[var(--green-cta-hover)]'
                : 'border-[color:var(--cabina-border-strong)] bg-[var(--cabina-accent-soft)] text-[var(--cabina-accent-ink)] hover:opacity-90'
            }`}
          >
            {destino === 'green' ? '+ Nuevo en Buzón Green' : '+ Nuevo en Buzón'}
          </a>
        </div>
      </div>

      {destino === 'green' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex rounded-lg border border-[color:var(--green-border)] bg-[var(--cabina-surface-subtle)] p-0.5 text-xs">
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
                        ? 'bg-[var(--yellow-surface)] font-semibold text-[var(--yellow-text)]'
                        : 'bg-[var(--green-surface)] font-semibold text-[var(--green-text)]'
                      : 'text-[var(--cabina-text-muted)] hover:text-[var(--cabina-text)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={loadGreenInformes}
              className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] px-3 py-1.5 text-xs text-[var(--cabina-text-secondary)] hover:bg-[var(--cabina-surface-subtle)] cursor-pointer"
            >
              Actualizar
            </button>
          </div>

          {greenError && (
            <div className="rounded-lg border border-[color:var(--danger-border)] bg-[var(--danger-surface)] p-3 text-xs text-[var(--danger-text)]">
              {greenError}
            </div>
          )}

          {loadingGreen ? (
            <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-8 text-center text-xs text-[var(--cabina-text-muted)]">
              Cargando informes de Green Puzzle...
            </div>
          ) : greenInformes.length === 0 ? (
            <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-8 text-center text-sm text-[var(--cabina-text-muted)]">
              Todavía no hay ingestas de Green Puzzle para este filtro.
            </div>
          ) : (
            <div className="space-y-3">
              {greenInformes.map((item) => {
                const publicUrl = buildGreenPublicUrl({
                  slug: item.slug,
                  country: item.country,
                  kind: item.kind,
                  dossier_path: item.dossier_path
                });
                const previewUrl = `${publicUrl}?preview=amarillo`;
                const grafoUrl = `/tgp-app/green-grafo?slug=${encodeURIComponent(item.slug)}`;
                const isYellow = item.semaforo === 'amarillo';

                return (
                  <article
                    key={item.id}
                    className={`rounded-xl border bg-[var(--cabina-surface)] p-4 transition shadow-xs ${
                      isYellow
                        ? 'border-[color:var(--yellow-border)]'
                        : 'border-[color:var(--green-border)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-block h-2.5 w-2.5 rounded-full ${
                              isYellow ? 'bg-[var(--yellow-dot)]' : 'bg-[var(--green-dot)]'
                            }`}
                          />
                          <span className="rounded-md bg-[var(--green-surface)] border border-[color:var(--green-border)] px-2 py-0.5 text-[11px] font-semibold text-[var(--green-text)] uppercase">
                            {item.country} · {item.kind}
                          </span>
                          <span className="text-[11px] text-[var(--cabina-text-secondary)]">
                            {item.nodes_added} nodos · {item.edges_added} aristas
                          </span>
                          <span className="text-[11px] text-[var(--cabina-text-muted)]">{String(item.created_at || '').slice(0, 16)}</span>
                          {item.authorized_at && (
                            <span className="rounded-full border border-[color:var(--green-border)] bg-[var(--green-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--green-text)]">
                              Autorizado
                            </span>
                          )}
                        </div>

                        <h3 className="text-base font-semibold text-[var(--cabina-text)]">{item.title_es}</h3>
                      </div>

                      {isYellow && (
                        <button
                          type="button"
                          disabled={authorizingSlug !== null}
                          onClick={() => authorizeGreenItem(item)}
                          className="rounded-full bg-[var(--green-cta-bg)] hover:bg-[var(--green-cta-hover)] px-3.5 py-1.5 text-xs font-semibold text-[var(--green-cta-text)] cursor-pointer disabled:opacity-50 transition-colors"
                        >
                          {authorizingSlug === item.slug ? 'Autorizando…' : 'ok-autorizo'}
                        </button>
                      )}
                    </div>

                    {isYellow && item.yellow_reasons && item.yellow_reasons.length > 0 && (
                      <div className="mt-2.5 rounded-lg border border-[color:var(--yellow-border)] bg-[var(--yellow-surface)] px-3 py-2 text-[11px] text-[var(--yellow-text)]">
                        {item.yellow_reasons.join(' · ')}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-[color:var(--cabina-border)] pt-2.5 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => setPreviewGreenSlug(item.slug)}
                        className="text-[var(--green-text)] hover:underline cursor-pointer"
                      >
                        Ver vista previa
                      </button>
                      {!isYellow && (
                        <a
                          href={publicUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--green-text)] hover:underline"
                        >
                          Abrir HTML público ↗
                        </a>
                      )}
                      <a href={grafoUrl} className="text-[var(--green-text)] hover:underline">
                        Ver en Green Grafo
                      </a>
                      {item.source_url && (
                        <a
                          href={item.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--cabina-text-muted)] hover:underline"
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
            <div className="inline-flex rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] p-0.5 text-xs">
              {(['todos', 'verde', 'amarillo', 'rojo'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSemaforoFilter(st)}
                  className={`rounded-md px-2.5 py-1 capitalize transition cursor-pointer ${
                    semaforoFilter === st
                      ? 'bg-[var(--cabina-surface)] font-semibold text-[var(--cabina-text)] shadow-xs'
                      : 'text-[var(--cabina-text-muted)] hover:text-[var(--cabina-text)]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <select
              value={salaFilter}
              onChange={(e) => setSalaFilter(e.target.value)}
              className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-input-bg)] px-3 py-1.5 text-xs text-[var(--cabina-text)]"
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
              className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] px-3 py-1.5 text-xs text-[var(--cabina-text-secondary)] hover:bg-[var(--cabina-surface-subtle)] cursor-pointer"
            >
              Actualizar
            </button>
          </div>

          {error && (
            <div className="rounded-lg border border-[color:var(--danger-border)] bg-[var(--danger-surface)] p-3 text-xs text-[var(--danger-text)]">{error}</div>
          )}

          {loading ? (
            <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-8 text-center text-xs text-[var(--cabina-text-muted)]">
              Cargando informes...
            </div>
          ) : informes.length === 0 ? (
            <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-8 text-center text-sm text-[var(--cabina-text-muted)]">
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
                    className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-4 transition hover:border-[color:var(--cabina-border-strong)] shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`inline-block h-2.5 w-2.5 rounded-full ${dotColor(item.semaforo)}`} />
                          <span className="rounded-md bg-[var(--cabina-surface-subtle)] border border-[color:var(--cabina-border)] px-2 py-0.5 text-[11px] text-[var(--cabina-text-secondary)]">
                            {item.sala_slug}
                          </span>
                          <span className="text-[11px] text-[var(--cabina-text-muted)]">
                            {item.nodos_guardados} entidades · {item.aristas_guardadas} vínculos
                          </span>
                          <span className="text-[11px] text-[var(--cabina-text-muted)]">{String(item.created_at || '').slice(0, 16)}</span>
                          {item.medios_licencia?.some(
                            (m) => m.visibilidad_maxima !== 'publica' || m.estado_licencia === 'prensa_restringida'
                          ) && (
                            <span className="rounded-full border border-[color:var(--yellow-border)] bg-[var(--yellow-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--yellow-text)]">
                              Foto con derechos (solo uso privado)
                            </span>
                          )}
                          {item.tema_sugerido && (
                            <span className="rounded-full border border-[color:var(--cabina-border-strong)] bg-[var(--cabina-accent-soft)] px-2 py-0.5 text-[10px] text-[var(--cabina-accent-ink)]">
                              Tema sugerido: {item.tema_sugerido}
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-semibold text-[var(--cabina-text)]">
                          <a href={privateUrl} className="hover:text-[var(--cabina-accent)] hover:underline">
                            {item.titulo}
                          </a>
                        </h3>
                        {item.resumen_editorial && (
                          <p className="line-clamp-2 text-xs text-[var(--cabina-text-secondary)]">{item.resumen_editorial}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => toggleCompartible(item)}
                          className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            item.es_compartible
                              ? 'border-[color:var(--green-border)] bg-[var(--green-surface)] text-[var(--green-text)]'
                              : 'border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] text-[var(--cabina-text-muted)]'
                          }`}
                        >
                          {item.es_compartible ? 'Público' : 'Privado'}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyPublicLink(item)}
                          className="rounded-md border border-[color:var(--cabina-border-strong)] bg-[var(--cabina-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--cabina-accent-ink)] hover:opacity-90 cursor-pointer"
                        >
                          Copiar link
                        </button>
                      </div>
                    </div>

                    {item.warnings && item.warnings.length > 0 && (
                      <div className="mt-2.5 rounded-lg border border-[color:var(--yellow-border)] bg-[var(--yellow-surface)] px-3 py-2 text-[11px] text-[var(--yellow-text)]">
                        {item.warnings.map(cleanEditorialWarning).join(' · ')}
                      </div>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-[color:var(--cabina-border)] pt-2.5 text-xs font-semibold">
                      <a href={privateUrl} className="text-[var(--cabina-accent)] hover:underline">
                        Ver Informe
                      </a>
                      {item.es_compartible && (
                        <a href={publicUrl} target="_blank" rel="noopener" className="text-[var(--cabina-accent)] hover:underline">
                          Abrir público ↗
                        </a>
                      )}
                      <a href={grafoUrl} className="text-[var(--cabina-accent)] hover:underline">
                        Ver en Grafo
                      </a>
                      <a href={raseroUrl} className="text-[var(--cabina-accent)] hover:underline">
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
            <div className="rounded-xl border border-[color:var(--green-border)] bg-[var(--green-surface)] p-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--cabina-text)]">
                <span className={`inline-block h-2.5 w-2.5 rounded-full ${dotColor(lastPublishedReceipt.semaforo)}`} />
                <strong className="text-sm text-[var(--cabina-text)]">{lastPublishedReceipt.titulo}</strong>
                <span className="text-[var(--cabina-text-secondary)]">
                  · {lastPublishedReceipt.nodos_guardados} entidades · {lastPublishedReceipt.aristas_guardadas} vínculos
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                <a href={lastPublishedReceipt.links.informePrivado} className="text-[var(--cabina-accent)] hover:underline">
                  Ver Informe
                </a>
                <a
                  href={lastPublishedReceipt.links.grafo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--cabina-accent)] hover:underline"
                >
                  Ver en Grafo
                </a>
                <a href={lastPublishedReceipt.links.rasero} className="text-[var(--cabina-accent)] hover:underline">
                  Ver en Rasero
                </a>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[var(--cabina-text-muted)]">
              Material en espera listo para publicar directamente en el grafo con un solo clic.
            </p>
            <button
              type="button"
              onClick={loadPendientes}
              className="rounded-lg border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] px-3 py-1.5 text-xs text-[var(--cabina-text-secondary)] hover:bg-[var(--cabina-surface-subtle)] cursor-pointer"
            >
              Actualizar
            </button>
          </div>

          {pendientesError && (
            <div className="rounded-lg border border-[color:var(--danger-border)] bg-[var(--danger-surface)] p-3 text-xs text-[var(--danger-text)]">
              {pendientesError}
            </div>
          )}

          {loadingPendientes ? (
            <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-8 text-center text-xs text-[var(--cabina-text-muted)]">
              Cargando pendientes...
            </div>
          ) : pendientes.length === 0 ? (
            <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] p-8 text-center text-sm text-[var(--cabina-text-muted)]">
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
                        ? 'border-[color:var(--cabina-border-strong)] bg-[var(--cabina-accent-soft)]'
                        : 'border-[color:var(--cabina-border)] bg-[var(--cabina-surface)] hover:border-[color:var(--cabina-border-strong)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-[var(--cabina-text)] break-all">{item.filename}</div>
                        <div className="mt-0.5 text-[11px] text-[var(--cabina-text-muted)]">
                          {(item.size / 1024).toFixed(1)} KB · {item.uploaded ? item.uploaded.slice(0, 16) : 'sin fecha'}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openPending(item)}
                          className="rounded-md border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] px-2.5 py-1 text-[11px] text-[var(--cabina-text-secondary)] hover:opacity-90 cursor-pointer"
                        >
                          Leer
                        </button>
                        <button
                          type="button"
                          disabled={publishingKey !== null}
                          onClick={() => publishPendingDirect(item)}
                          className="rounded-md border border-[color:var(--cabina-border-strong)] bg-[var(--cabina-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--cabina-accent-ink)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
                        >
                          {publishingKey === item.key ? 'Publicando...' : 'Publicar en el Grafo'}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] p-4">
                {loadingContent ? (
                  <div className="text-xs text-[var(--cabina-text-muted)]">Abriendo contenido...</div>
                ) : selectedPending ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 border-b border-[color:var(--cabina-border)] pb-2">
                      <span className="text-xs font-semibold text-[var(--cabina-text)] break-all">{selectedPending.filename}</span>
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
                        className="shrink-0 rounded-md border border-[color:var(--cabina-border-strong)] bg-[var(--cabina-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--cabina-accent-ink)] disabled:opacity-50 cursor-pointer"
                      >
                        {publishingKey === selectedPending.key ? 'Publicando...' : 'Publicar en el Grafo'}
                      </button>
                    </div>
                    <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap font-mono text-[11.5px] leading-relaxed text-[var(--cabina-text-secondary)]">
                      {selectedPending.content}
                    </pre>
                  </div>
                ) : (
                  <div className="text-xs text-[var(--cabina-text-muted)]">
                    Seleccioná un pendiente para leerlo o tocá «Publicar en el Grafo» para incorporarlo en un paso.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <GreenDossierPreviewDrawer
        slug={previewGreenSlug}
        onClose={() => setPreviewGreenSlug(null)}
        onAuthorized={(authSlug, res) => {
          setGreenInformes((prev) => {
            const updated = prev.map((x) =>
              x.slug === authSlug
                ? {
                    ...x,
                    semaforo: 'verde' as const,
                    authorized_at: new Date().toISOString().slice(0, 19).replace('T', ' ')
                  }
                : x
            );
            return greenSemaforoFilter === 'amarillo' ? updated.filter((x) => x.slug !== authSlug) : updated;
          });
          flashToast(
            `ok-autorizo aplicado (${Number(res.promoted_nodes || 0)} nodos · ${Number(res.promoted_edges || 0)} aristas).`
          );
        }}
      />
    </div>
  );
}
