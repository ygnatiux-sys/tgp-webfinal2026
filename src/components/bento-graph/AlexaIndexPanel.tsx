/**
 * src/components/bento-graph/AlexaIndexPanel.tsx
 * Panel privado (protegido por Cloudflare Zero Trust en grafo.thegreatpuzzleproject.com)
 * "Índice de Audio / Alexa" para gestionar alexa_script, audio_r2_key, audio_status y wikidata_url.
 */
import React, { useEffect, useMemo, useState } from 'react';

interface AlexaEntityRow {
  id: string;
  slug: string;
  label: string;
  type: string;
  subtipo_entidad?: string | null;
  status: string;
  wikidata_qid?: string | null;
  wikidata_url?: string | null;
  summary?: string | null;
  epoch?: string | null;
  alexa_script?: string | null;
  audio_r2_key?: string | null;
  audio_duration_sec?: number | null;
  audio_status: 'pending' | 'script_ready' | 'ready';
  is_notable: boolean;
  last_featured_at?: string | null;
  puzzles: string[];
}

function countWords(text: string): number {
  const clean = String(text || '').trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

const STATUS_BADGE: Record<string, string> = {
  ready: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  script_ready: 'border-[#d4af37]/45 bg-[#d4af37]/15 text-[#f5d061]',
  pending: 'border-white/15 bg-white/[0.05] text-zinc-400'
};

export const AlexaIndexPanel: React.FC = () => {
  const [items, setItems] = useState<AlexaEntityRow[]>([]);
  const [counts, setCounts] = useState({ all: 0, pending: 0, script_ready: 0, ready: 0 });
  const [r2Enabled, setR2Enabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'script_ready' | 'ready'>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Estado del formulario del cajón lateral
  const [scriptVal, setScriptVal] = useState('');
  const [r2KeyVal, setR2KeyVal] = useState('');
  const [durVal, setDurVal] = useState('');
  const [statusVal, setStatusVal] = useState<'pending' | 'script_ready' | 'ready'>('pending');
  const [notableVal, setNotableVal] = useState(false);
  const [wikidataVal, setWikidataVal] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedFfmpeg, setCopiedFfmpeg] = useState(false);

  const loadIndex = async () => {
    setLoading(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/v1/admin/alexa-index', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) {
        setAuthError(
          data?.error ||
            'Acceso restringido: iniciá sesión con Cloudflare Zero Trust en grafo.thegreatpuzzleproject.com.'
        );
        return;
      }
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `Error HTTP ${res.status}`);
      }
      setItems(data.items || []);
      setCounts(data.counts || { all: 0, pending: 0, script_ready: 0, ready: 0 });
      setR2Enabled(Boolean(data.r2_upload_enabled));
      if (!selectedId && Array.isArray(data.items) && data.items.length > 0) {
        selectRow(data.items[0]);
      }
    } catch (err: any) {
      setAuthError(err?.message || 'Error consultando el índice privado.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIndex();
  }, []);

  const selectRow = (row: AlexaEntityRow) => {
    setSelectedId(row.id);
    setScriptVal(row.alexa_script || '');
    setR2KeyVal(row.audio_r2_key || '');
    setDurVal(row.audio_duration_sec ? String(row.audio_duration_sec) : '');
    setStatusVal(row.audio_status || 'pending');
    setNotableVal(Boolean(row.is_notable));
    setWikidataVal(
      row.wikidata_url || (row.wikidata_qid ? `https://www.wikidata.org/wiki/${row.wikidata_qid}` : '')
    );
    setFeedback(null);
    setCopiedFfmpeg(false);
  };

  const selectedRow = useMemo(
    () => items.find((i) => i.id === selectedId) || null,
    [items, selectedId]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (statusFilter !== 'all' && it.audio_status !== statusFilter) return false;
      if (!q) return true;
      const hay = `${it.label} ${it.slug} ${(it.puzzles || []).join(' ')} ${it.epoch || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, statusFilter, search]);

  const wordCount = countWords(scriptVal);
  const estSeconds = Math.round(wordCount / 2.25);
  const wordHealthClass =
    wordCount >= 40 && wordCount <= 65
      ? 'text-emerald-300'
      : wordCount > 0
      ? 'text-[#f5d061]'
      : 'text-zinc-500';

  const handleSave = async (overrideStatus?: 'pending' | 'script_ready' | 'ready') => {
    if (!selectedRow) return;
    const targetStatus = overrideStatus || statusVal;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/v1/admin/alexa-index', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: selectedRow.id,
          slug: selectedRow.slug,
          alexa_script: scriptVal.trim() || null,
          audio_r2_key: r2KeyVal.trim() || null,
          audio_duration_sec: durVal.trim() ? Number(durVal.trim()) : null,
          audio_status: targetStatus,
          is_notable: notableVal,
          wikidata_url: wikidataVal.trim() || null
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `Error HTTP ${res.status}`);
      }
      setStatusVal(targetStatus);
      setFeedback({ type: 'ok', text: `Guardado en D1 (${selectedRow.slug} → ${targetStatus}).` });
      await loadIndex();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Error guardando cambios.' });
    } finally {
      setSaving(false);
    }
  };

  const handleUploadMp3 = async (file: File | null) => {
    if (!file || !selectedRow) return;
    setUploading(true);
    setFeedback(null);

    // Detectar duración real en el navegador sin tipearla a mano
    try {
      const objectUrl = URL.createObjectURL(file);
      const probe = new Audio();
      probe.preload = 'metadata';
      const detectedSec = await new Promise<number | null>((resolve) => {
        const timer = setTimeout(() => resolve(null), 4000);
        probe.onloadedmetadata = () => {
          clearTimeout(timer);
          resolve(Number.isFinite(probe.duration) ? Math.round(probe.duration) : null);
        };
        probe.onerror = () => {
          clearTimeout(timer);
          resolve(null);
        };
        probe.src = objectUrl;
      });
      URL.revokeObjectURL(objectUrl);
      if (detectedSec !== null && detectedSec > 0) {
        setDurVal(String(detectedSec));
      }
    } catch {}

    try {
      const fd = new FormData();
      fd.append('slug', selectedRow.slug);
      fd.append('file', file);
      const res = await fetch('/api/v1/admin/alexa-index', {
        method: 'POST',
        body: fd
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `Error HTTP ${res.status}`);
      }
      setR2KeyVal(data.audio_r2_key);
      setFeedback({
        type: 'ok',
        text: `MP3 subido a R2 (${data.size_kb} KB) → ${data.audio_r2_key}. Presioná Guardar o Marcar Ready.`
      });
    } catch (err: any) {
      setFeedback({ type: 'err', text: err?.message || 'Error subiendo MP3 a R2.' });
    } finally {
      setUploading(false);
    }
  };

  const handleCopyFfmpeg = () => {
    if (!selectedRow) return;
    const cmd = `node scripts/normalize-alexa-audio.mjs ./voz-${selectedRow.slug}.wav ${selectedRow.slug}`;
    navigator.clipboard?.writeText(cmd).then(() => {
      setCopiedFfmpeg(true);
      setTimeout(() => setCopiedFfmpeg(false), 2000);
    });
  };

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#ece8df] px-4 py-8 md:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-1">
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#d4af37]">
              Producción Privada · Cloudflare Zero Trust
            </div>
            <h1 className="font-gloock text-3xl text-[#f7f4ec]">Índice de Audio / Alexa</h1>
            <p className="text-xs text-zinc-400">
              Gestión evergreen de guiones (40–65 palabras), MP3 en R2 y estado público de <code>/entidad/[slug]</code> y{' '}
              <a
                href="/api/alexa/flash-briefing.json"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#8bb4e0] hover:underline"
              >
                /api/alexa/flash-briefing.json ↗
              </a>
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <a
              href="/tgp-app/bento-hubs/"
              className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-zinc-300 hover:border-[#d4af37]/50 hover:text-white"
            >
              ← Volver al Grafo
            </a>
          </div>
        </header>

        {authError ? (
          <div className="rounded-2xl border border-red-500/35 bg-red-950/25 p-6 text-sm text-red-200">
            🔒 {authError}
          </div>
        ) : loading && items.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#13151b] p-8 text-sm text-zinc-400">
            Cargando entidades desde D1...
          </div>
        ) : (
          <>
            {/* Filtros + Buscador */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    ['all', `Todos (${counts.all})`],
                    ['pending', `pending (${counts.pending})`],
                    ['script_ready', `script_ready (${counts.script_ready})`],
                    ['ready', `ready (${counts.ready})`]
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key)}
                    className={`rounded-full border px-3 py-1 text-xs transition cursor-pointer ${
                      statusFilter === key
                        ? 'border-[#d4af37] bg-[#d4af37]/20 text-[#f5d061]'
                        : 'border-white/12 bg-[#13151b] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, slug o puzzle..."
                className="w-full sm:w-72 rounded-xl border border-white/12 bg-[#13151b] px-3.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#d4af37] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
              {/* Tabla de entidades */}
              <div className="lg:col-span-7 overflow-hidden rounded-2xl border border-white/10 bg-[#13151b]">
                <div className="max-h-[70vh] overflow-y-auto divide-y divide-white/[0.06]">
                  {filteredItems.map((row) => {
                    const active = row.id === selectedId;
                    return (
                      <button
                        key={row.id}
                        type="button"
                        onClick={() => selectRow(row)}
                        className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition cursor-pointer ${
                          active ? 'bg-[#d4af37]/12' : 'hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-sm text-[#f7f4ec] truncate">{row.label}</span>
                            {row.is_notable && (
                              <span title="Notable" className="text-[11px] text-[#f5d061]">
                                ★
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-zinc-500 truncate">
                            /entidad/{row.slug}
                            {row.puzzles.length > 0 ? ` · ${row.puzzles.join(', ')}` : ''}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10.5px] font-mono ${
                            STATUS_BADGE[row.audio_status] || STATUS_BADGE.pending
                          }`}
                        >
                          {row.audio_status}
                        </span>
                      </button>
                    );
                  })}
                  {filteredItems.length === 0 && (
                    <div className="p-6 text-xs text-zinc-500">Sin resultados para ese filtro.</div>
                  )}
                </div>
              </div>

              {/* Cajón lateral de edición */}
              <aside className="lg:col-span-5 rounded-2xl border border-white/12 bg-[#13151b] p-5 space-y-4">
                {!selectedRow ? (
                  <div className="text-xs text-zinc-400">Seleccioná una entidad de la lista.</div>
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
                      <div>
                        <h2 className="font-gloock text-2xl text-[#f7f4ec]">{selectedRow.label}</h2>
                        <div className="font-mono text-[11px] text-zinc-400">{selectedRow.slug}</div>
                      </div>
                      <a
                        href={`/entidad/${encodeURIComponent(selectedRow.slug)}?nocache=1`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 rounded-lg border border-[#8bb4e0]/35 bg-[#8bb4e0]/12 px-2.5 py-1 text-[11px] text-[#8bb4e0] hover:bg-[#8bb4e0]/20"
                      >
                        Ver ficha en vivo ↗
                      </a>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <label className="font-medium text-zinc-300">Guion Alexa (alexa_script)</label>
                        <span className={`font-mono ${wordHealthClass}`}>
                          {wordCount} palabras · ~{estSeconds}s (meta 40–65)
                        </span>
                      </div>
                      <textarea
                        rows={4}
                        value={scriptVal}
                        onChange={(e) => setScriptVal(e.target.value)}
                        placeholder="Texto plano sin HTML ni Markdown, pensado para lectura en voz alta..."
                        className="w-full rounded-xl border border-white/12 bg-[#0d0e13] p-3 text-xs text-zinc-100 placeholder-zinc-600 focus:border-[#d4af37] focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[11px] text-zinc-400">Ruta R2 (audio_r2_key)</label>
                        <input
                          type="text"
                          value={r2KeyVal}
                          onChange={(e) => setR2KeyVal(e.target.value)}
                          placeholder={`vault-audio/entidades/${selectedRow.slug}.mp3`}
                          className="w-full rounded-lg border border-white/12 bg-[#0d0e13] px-3 py-1.5 font-mono text-[11px] text-zinc-100 focus:border-[#d4af37] focus:outline-none"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-zinc-400">Duración (s)</label>
                        <input
                          type="number"
                          min={0}
                          value={durVal}
                          onChange={(e) => setDurVal(e.target.value)}
                          placeholder="45"
                          className="w-full rounded-lg border border-white/12 bg-[#0d0e13] px-3 py-1.5 font-mono text-[11px] text-zinc-100 focus:border-[#d4af37] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[11px] text-zinc-400">Estado (audio_status)</label>
                        <select
                          value={statusVal}
                          onChange={(e) => setStatusVal(e.target.value as any)}
                          className="w-full rounded-lg border border-white/12 bg-[#0d0e13] px-3 py-1.5 text-xs text-zinc-100 focus:border-[#d4af37] focus:outline-none"
                        >
                          <option value="pending">pending</option>
                          <option value="script_ready">script_ready</option>
                          <option value="ready">ready</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] text-zinc-400">Wikidata URL (sameAs)</label>
                        <input
                          type="url"
                          value={wikidataVal}
                          onChange={(e) => setWikidataVal(e.target.value)}
                          placeholder="https://www.wikidata.org/wiki/Q..."
                          className="w-full rounded-lg border border-white/12 bg-[#0d0e13] px-3 py-1.5 font-mono text-[11px] text-zinc-100 focus:border-[#d4af37] focus:outline-none"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notableVal}
                        onChange={(e) => setNotableVal(e.target.checked)}
                        className="accent-[#d4af37]"
                      />
                      Marcar como entidad notable (<code>is_notable</code>)
                    </label>

                    {/* Utilidades: Copiar FFmpeg + Subida directa MP3 a R2 */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleCopyFfmpeg}
                        className="rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-[11px] text-zinc-200 hover:border-[#8bb4e0]/50 cursor-pointer"
                      >
                        {copiedFfmpeg ? '✓ Comando copiado' : 'Copiar comando FFmpeg'}
                      </button>

                      {r2Enabled && (
                        <label className="rounded-lg border border-[#d4af37]/35 bg-[#d4af37]/10 px-3 py-1.5 text-[11px] text-[#f5d061] hover:bg-[#d4af37]/20 cursor-pointer">
                          {uploading ? 'Subiendo MP3...' : 'Subir .mp3 a R2'}
                          <input
                            type="file"
                            accept="audio/mpeg,.mp3"
                            disabled={uploading}
                            onChange={(e) => handleUploadMp3(e.target.files?.[0] || null)}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>

                    {r2KeyVal.trim() && (
                      <div className="rounded-xl border border-white/10 bg-[#0d0e13] p-2.5 space-y-1">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                          Vista previa de audio (R2)
                        </div>
                        <audio
                          controls
                          preload="none"
                          src={
                            /^https?:\/\//i.test(r2KeyVal.trim())
                              ? r2KeyVal.trim()
                              : `https://storage.thegreatpuzzleproject.com/${r2KeyVal.trim().replace(/^\/+/, '')}`
                          }
                          className="w-full h-8"
                        />
                      </div>
                    )}

                    {feedback && (
                      <div
                        className={`rounded-lg border px-3 py-2 text-xs ${
                          feedback.type === 'ok'
                            ? 'border-emerald-500/35 bg-emerald-950/30 text-emerald-200'
                            : 'border-red-500/35 bg-red-950/30 text-red-200'
                        }`}
                      >
                        {feedback.text}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSave()}
                        className="rounded-xl border border-white/15 bg-white/[0.08] px-4 py-2 text-xs font-medium text-white hover:bg-white/[0.14] disabled:opacity-50 cursor-pointer"
                      >
                        {saving ? 'Guardando...' : 'Guardar cambios'}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSave('ready')}
                        className="rounded-xl bg-[#d4af37] px-4 py-2 text-xs font-semibold text-[#0b0c10] hover:bg-[#e5c158] disabled:opacity-50 cursor-pointer"
                      >
                        Marcar Ready ✓
                      </button>
                    </div>
                  </>
                )}
              </aside>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
