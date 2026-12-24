import React, { useState } from 'react';

interface ValidateResponse {
  ok: boolean;
  error?: string;
  canDirectIngest?: boolean;
  roomExists?: boolean;
  roomMeta?: { slug: string; titulo: string; estado: string; dominio: string | null } | null;
  blockReasons?: string[];
  errors?: string[];
  warnings?: string[];
  stats?: {
    puzzle_slug: string;
    dominio: string | null;
    capa_editorial: string;
    nodesCount: number;
    edgesCount: number;
    existingBySlug: string[];
    existingByQid: string[];
  };
}

export const BuzonIngestaPanel: React.FC = () => {
  const [rawText, setRawText] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [busy, setBusy] = useState<'idle' | 'validate' | 'ingest' | 'blueprint'>('idle');
  const [preview, setPreview] = useState<ValidateResponse | null>(null);
  const [resultMsg, setResultMsg] = useState<{ kind: 'ok' | 'err'; text: string; url?: string } | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setRawText(text);
    setPreview(null);
    setResultMsg(null);
  };

  const callBuzon = async (action: 'validate' | 'ingest' | 'blueprint') => {
    if (!rawText.trim()) {
      setResultMsg({ kind: 'err', text: 'Pegá un JSON/Markdown o subí un archivo primero.' });
      return;
    }
    setBusy(action);
    setResultMsg(null);
    try {
      const res = await fetch('/api/v1/buzon-ingest', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, rawText })
      });
      const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setResultMsg({ kind: 'err', text: data?.error || `Error HTTP ${res.status}` });
        if (action === 'validate') setPreview(null);
        return;
      }
      if (action === 'validate') {
        setPreview(data);
      } else if (action === 'ingest') {
        setResultMsg({
          kind: 'ok',
          text: `Ingesta aprobada en D1: ${data.nodesUpserted} nodos · ${data.edgesUpserted} aristas.`,
          url: data.liveAtlasUrl
        });
      } else if (action === 'blueprint') {
        setResultMsg({
          kind: 'ok',
          text: `Blueprint guardado en tgp-private-vault: ${data.key} (descargable con npm run blueprints:pull)`
        });
      }
    } catch (err: any) {
      setResultMsg({ kind: 'err', text: err?.message || 'Error de red' });
    } finally {
      setBusy('idle');
    }
  };

  return (
    <div className="min-h-screen bg-[#1B1C20] text-[#E6E3DC] px-4 sm:px-8 py-8 font-['Plus_Jakarta_Sans',sans-serif]">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-1">
            <div className="text-[11px] uppercase tracking-[0.2em] text-[#8BB4E0] font-semibold">
              TGP Producción · Protegido por Zero Trust
            </div>
            <h1 className="font-['Gloock',serif] text-2xl sm:text-3xl text-[#F5F3EE]">
              Buzón JSON de Ingesta Masiva
            </h1>
            <p className="text-xs sm:text-sm text-[#9FA4AE]">
              Sin límite de 4.096 caracteres · Valida directo contra D1 (`tgp-bento-graph`) y permite ingesta aprobada o guardado en `tgp-private-vault`.
            </p>
          </div>
          <a
            href="/tgp-app"
            className="px-3.5 py-2 rounded-full bg-[#24262C] hover:bg-[#2E3139] border border-white/10 text-xs text-[#E6E3DC] no-underline transition-colors"
          >
            ← Volver a TGP-App
          </a>
        </header>

        <section className="rounded-2xl bg-[#24262C] border border-white/10 p-5 space-y-4 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#1B1C20] hover:bg-[#2A2D35] border border-white/15 text-xs text-[#8BB4E0] cursor-pointer transition-colors">
              <span>📄 Subir archivo (.json / .md / .txt)</span>
              <input
                type="file"
                accept=".json,.md,.markdown,.txt,application/json,text/plain,text/markdown"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
            <span className="font-mono text-[11px] text-[#9FA4AE]">
              {fileName ? `${fileName} · ` : ''}{rawText.length.toLocaleString('es-AR')} caracteres
            </span>
          </div>

          <textarea
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setPreview(null);
            }}
            placeholder="Pegá acá el JSON completo (o Markdown con bloque ```json) sin límite de caracteres..."
            rows={14}
            className="w-full rounded-xl bg-[#16171B] border border-white/10 focus:border-[#8BB4E0] p-4 font-mono text-xs text-[#E6E3DC] outline-none resize-y leading-relaxed"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy !== 'idle'}
              onClick={() => callBuzon('validate')}
              className="px-4 py-2 rounded-full bg-[#8BB4E0] hover:bg-[#A8C7FA] text-[#111827] text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
            >
              {busy === 'validate' ? 'Validando contra D1...' : 'Validar y previsualizar'}
            </button>

            <button
              type="button"
              disabled={busy !== 'idle' || !preview?.canDirectIngest}
              onClick={() => callBuzon('ingest')}
              title={
                preview?.canDirectIngest
                  ? 'Ingestar nodos y aristas en estado aprobado'
                  : 'Primero validá un lote con sala existente, 6×12 y fuentes'
              }
              className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {busy === 'ingest' ? 'Ingiriendo en D1...' : '⚡ Ingestar directo'}
            </button>

            <button
              type="button"
              disabled={busy !== 'idle' || !rawText.trim()}
              onClick={() => callBuzon('blueprint')}
              className="px-4 py-2 rounded-full bg-[#2E3139] hover:bg-[#383C46] border border-white/15 text-[#E6E3DC] text-xs font-medium cursor-pointer disabled:opacity-40 transition-colors"
            >
              {busy === 'blueprint' ? 'Guardando en R2...' : '📁 Guardar Blueprint'}
            </button>
          </div>
        </section>

        {preview && preview.stats && (
          <section className="rounded-2xl bg-[#24262C] border border-white/10 p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="font-semibold text-sm text-[#F5F3EE]">
                Auditoría D1 · Sala <code className="text-[#8BB4E0]">{preview.stats.puzzle_slug}</code>{' '}
                {preview.roomExists ? '✅ existente' : '🆕 nueva (requiere Blueprint)'}
              </div>
              <span className="font-mono text-[11px] text-[#9FA4AE]">
                {preview.stats.nodesCount} nodos · {preview.stats.edgesCount} aristas
              </span>
            </div>

            <div className="flex flex-wrap gap-2 font-mono text-[11px]">
              <span className="px-2.5 py-1 rounded-full bg-[#1B1C20] border border-white/10">
                Dominio: {preview.stats.dominio || 'sin definir'}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#1B1C20] border border-white/10">
                Capa: {preview.stats.capa_editorial}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#1B1C20] border border-white/10">
                Existentes D1: {preview.stats.existingBySlug.length} slug · {preview.stats.existingByQid.length} QID
              </span>
            </div>

            {preview.canDirectIngest ? (
              <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/35 text-emerald-200">
                ✅ Pasa 100 % las restricciones reales de D1 (`6×12`, `nivel_certeza`, facetas y fuentes). Listo para <b>⚡ Ingestar directo</b>.
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/35 text-amber-200 space-y-1">
                <div className="font-semibold">⚠️ Ingesta directa bloqueada (usá 📁 Guardar Blueprint):</div>
                <ul className="list-disc pl-5 space-y-0.5 max-h-56 overflow-y-auto">
                  {(preview.blockReasons || []).map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {resultMsg && (
          <div
            className={`p-4 rounded-2xl border text-xs ${
              resultMsg.kind === 'ok'
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
            }`}
          >
            <div>{resultMsg.text}</div>
            {resultMsg.url && (
              <a
                href={resultMsg.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block mt-2 text-[#8BB4E0] underline"
              >
                Ver sala en vivo en Atlas ↗
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
