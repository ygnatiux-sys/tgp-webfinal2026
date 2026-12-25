import React, { useCallback, useEffect, useRef, useState } from 'react';

interface RoomItem {
  slug: string;
  titulo: string;
  estado: string;
  dominio: string | null;
}

interface ValidateResponse {
  ok: boolean;
  error?: string;
  canDirectIngest?: boolean;
  roomExists?: boolean;
  roomMeta?: RoomItem | null;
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

interface CaptureItem {
  id: string;
  name: string;
  previewUrl: string;
  dataBase64: string;
  mimeType: 'image/webp';
  sizeKb: number;
  width: number;
  height: number;
}

const SHARE_DB_NAME = 'tgp-buzon-share-db';
const SHARE_STORE_NAME = 'pending-shares';
const SHARE_KEY = 'latest';
const MAX_CAPTURES = 10;
const MAX_IMAGE_DIM = 1600;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = String(reader.result || '');
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Comprime cualquier imagen en el cliente a WebP (máx 1600px, calidad 0.84)
 * SIN recortar ni quitar fondos (preserva relación de aspecto original).
 */
async function compressImageBlobToWebp(blob: Blob, name: string): Promise<CaptureItem> {
  let width = 0;
  let height = 0;
  let drawSource: CanvasImageSource;
  let closeBitmap: (() => void) | null = null;

  if (typeof createImageBitmap === 'function') {
    const bmp = await createImageBitmap(blob);
    width = bmp.width;
    height = bmp.height;
    drawSource = bmp;
    closeBitmap = () => bmp.close();
  } else {
    const objUrl = URL.createObjectURL(blob);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = (err) => reject(err);
      el.src = objUrl;
    });
    URL.revokeObjectURL(objUrl);
    width = img.naturalWidth || img.width;
    height = img.naturalHeight || img.height;
    drawSource = img;
  }

  let targetW = width;
  let targetH = height;
  if (width > MAX_IMAGE_DIM || height > MAX_IMAGE_DIM) {
    const scale = Math.min(MAX_IMAGE_DIM / width, MAX_IMAGE_DIM / height);
    targetW = Math.max(1, Math.round(width * scale));
    targetH = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if (closeBitmap) closeBitmap();
    throw new Error('No se pudo inicializar Canvas 2D para comprimir a WebP.');
  }
  ctx.drawImage(drawSource, 0, 0, targetW, targetH);
  if (closeBitmap) closeBitmap();

  const webpBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Fallo al exportar WebP en navegador.'))),
      'image/webp',
      0.84
    );
  });

  const dataBase64 = await blobToBase64(webpBlob);
  const previewUrl = URL.createObjectURL(webpBlob);

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: name.replace(/\.[^.]+$/, '') + '.webp',
    previewUrl,
    dataBase64,
    mimeType: 'image/webp',
    sizeKb: Math.max(1, Math.round(webpBlob.size / 1024)),
    width: targetW,
    height: targetH
  };
}

async function consumePendingWebShare(): Promise<{
  title: string;
  text: string;
  url: string;
  files: Array<{ name: string; type: string; buffer: ArrayBuffer }>;
} | null> {
  if (typeof indexedDB === 'undefined') return null;
  return new Promise((resolve) => {
    const req = indexedDB.open(SHARE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_STORE_NAME)) {
        db.createObjectStore(SHARE_STORE_NAME);
      }
    };
    req.onerror = () => resolve(null);
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SHARE_STORE_NAME)) {
        db.close();
        resolve(null);
        return;
      }
      const tx = db.transaction(SHARE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(SHARE_STORE_NAME);
      const getReq = store.get(SHARE_KEY);
      getReq.onsuccess = () => {
        const val = getReq.result || null;
        if (val) {
          store.delete(SHARE_KEY);
        }
        tx.oncomplete = () => {
          db.close();
          resolve(val);
        };
      };
      getReq.onerror = () => {
        db.close();
        resolve(null);
      };
    };
  });
}

export const BuzonIngestaPanel: React.FC = () => {
  const [rawText, setRawText] = useState<string>('');
  const [originalRawText, setOriginalRawText] = useState<string | null>(null);
  const [showingOriginal, setShowingOriginal] = useState<boolean>(false);
  const [adaptedJsonCache, setAdaptedJsonCache] = useState<string | null>(null);

  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [targetSala, setTargetSala] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [captures, setCaptures] = useState<CaptureItem[]>([]);
  const [compressing, setCompressing] = useState<boolean>(false);
  const [busy, setBusy] = useState<'idle' | 'adapt' | 'validate' | 'ingest' | 'blueprint'>('idle');
  const [preview, setPreview] = useState<ValidateResponse | null>(null);
  const [resultMsg, setResultMsg] = useState<{
    kind: 'ok' | 'err' | 'info';
    text: string;
    url?: string;
  } | null>(null);
  const [installPromptEvent, setInstallPromptEvent] = useState<any>(null);

  const capturesRef = useRef<CaptureItem[]>([]);
  capturesRef.current = captures;

  useEffect(() => {
    return () => {
      capturesRef.current.forEach((c) => URL.revokeObjectURL(c.previewUrl));
    };
  }, []);

  // Cargar salas reales registradas en D1
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/v1/buzon-ingest', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'rooms' })
        });
        const data = await res.json().catch(() => null);
        if (!cancelled && res.ok && data?.ok && Array.isArray(data.rooms)) {
          setRooms(data.rooms);
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const addFilesToBuzon = useCallback(async (files: File[]) => {
    if (!files.length) return;
    const textParts: string[] = [];
    const imageFiles: File[] = [];
    let lastTextFileName = '';

    for (const f of files) {
      const lower = f.name.toLowerCase();
      if (f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(lower)) {
        imageFiles.push(f);
      } else if (
        /\.(json|md|markdown|txt)$/i.test(lower) ||
        f.type.startsWith('text/') ||
        f.type === 'application/json'
      ) {
        const txt = await f.text();
        if (txt.trim()) {
          textParts.push(txt.trim());
          lastTextFileName = f.name;
        }
      }
    }

    if (textParts.length > 0) {
      setFileName(lastTextFileName);
      setOriginalRawText(null);
      setAdaptedJsonCache(null);
      setShowingOriginal(false);
      setRawText((prev) => (prev.trim() ? `${prev.trim()}\n\n${textParts.join('\n\n')}` : textParts.join('\n\n')));
      setPreview(null);
    }

    if (imageFiles.length > 0) {
      setCompressing(true);
      try {
        const availableSlots = Math.max(0, MAX_CAPTURES - capturesRef.current.length);
        const toProcess = imageFiles.slice(0, availableSlots);
        const compressed: CaptureItem[] = [];
        for (const imgFile of toProcess) {
          const item = await compressImageBlobToWebp(imgFile, imgFile.name);
          compressed.push(item);
        }
        if (compressed.length > 0) {
          setCaptures((prev) => [...prev, ...compressed].slice(0, MAX_CAPTURES));
        }
        if (imageFiles.length > availableSlots) {
          setResultMsg({
            kind: 'info',
            text: `Se adjuntaron hasta el tope de ${MAX_CAPTURES} capturas WebP.`
          });
        }
      } catch (err: any) {
        setResultMsg({
          kind: 'err',
          text: err?.message || 'No se pudo comprimir una de las imágenes a WebP.'
        });
      } finally {
        setCompressing(false);
      }
    }
  }, []);

  // Leer ?sala=..., ?shared=1 (IndexedDB anti-Zero-Trust) y evento de instalación PWA
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const salaParam = (params.get('sala') || params.get('puzzle') || '').trim().toLowerCase();
    if (salaParam) {
      setTargetSala(salaParam);
    }

    (async () => {
      const shared = await consumePendingWebShare();
      if (shared) {
        const chunks = [shared.title, shared.text, shared.url]
          .map((s) => String(s || '').trim())
          .filter(Boolean);
        if (chunks.length > 0) {
          setRawText((prev) => (prev.trim() ? `${prev.trim()}\n\n${chunks.join('\n')}` : chunks.join('\n')));
        }
        if (Array.isArray(shared.files) && shared.files.length > 0) {
          const reconstructed = shared.files.map(
            (sf) => new File([sf.buffer], sf.name || 'compartido', { type: sf.type || 'application/octet-stream' })
          );
          await addFilesToBuzon(reconstructed);
        }
        setResultMsg({
          kind: 'info',
          text: 'Contenido recibido desde Compartir y recuperado localmente sin pérdidas.'
        });
      }

      if (params.has('shared')) {
        params.delete('shared');
        const nextQuery = params.toString();
        const cleanUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`;
        window.history.replaceState({}, '', cleanUrl);
      }
    })();

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, [addFilesToBuzon]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (!list.length) return;
    setResultMsg(null);
    await addFilesToBuzon(list);
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imgFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.kind === 'file' && it.type.startsWith('image/')) {
        const f = it.getAsFile();
        if (f) imgFiles.push(f);
      }
    }
    if (imgFiles.length > 0) {
      await addFilesToBuzon(imgFiles);
    }
  };

  const removeCapture = (id: string) => {
    setCaptures((prev) => {
      const found = prev.find((c) => c.id === id);
      if (found) URL.revokeObjectURL(found.previewUrl);
      return prev.filter((c) => c.id !== id);
    });
  };

  const clearAllCaptures = () => {
    captures.forEach((c) => URL.revokeObjectURL(c.previewUrl));
    setCaptures([]);
  };

  const handleToggleOriginal = () => {
    if (!originalRawText) return;
    if (!showingOriginal) {
      setAdaptedJsonCache(rawText);
      setRawText(originalRawText);
      setShowingOriginal(true);
      setPreview(null);
      setResultMsg({
        kind: 'info',
        text: 'Texto crudo original restaurado en el editor. Podés editarlo o volver al JSON adaptado.'
      });
    } else if (adaptedJsonCache) {
      setRawText(adaptedJsonCache);
      setShowingOriginal(false);
      setResultMsg({
        kind: 'info',
        text: 'JSON adaptado restaurado. Tocá Validar y previsualizar si hiciste cambios.'
      });
    }
  };

  const handleInstallPwa = async () => {
    if (!installPromptEvent) return;
    installPromptEvent.prompt();
    await installPromptEvent.userChoice.catch(() => null);
    setInstallPromptEvent(null);
  };

  const callBuzon = async (action: 'adapt' | 'validate' | 'ingest' | 'blueprint') => {
    if (!rawText.trim() && !(action === 'adapt' && captures.length > 0)) {
      setResultMsg({
        kind: 'err',
        text:
          action === 'adapt'
            ? 'Pegá texto/JSON libre o adjuntá al menos 1 captura para adaptar con Flash.'
            : 'Pegá un JSON/Markdown o usá primero Adaptar con Flash.'
      });
      return;
    }

    const preAdaptSnapshot =
      action === 'adapt' ? (showingOriginal || !originalRawText ? rawText : originalRawText) : originalRawText;

    setBusy(action);
    setResultMsg(null);

    try {
      const payloadCaptures =
        action === 'adapt' || action === 'ingest' || action === 'blueprint'
          ? captures.map((c) => ({
              name: c.name,
              mimeType: c.mimeType,
              dataBase64: c.dataBase64
            }))
          : undefined;

      const res = await fetch('/api/v1/buzon-ingest', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          rawText,
          targetSala: targetSala.trim(),
          ...(action === 'blueprint' && originalRawText ? { originalRawText } : {}),
          ...(payloadCaptures && payloadCaptures.length > 0 ? { captures: payloadCaptures } : {})
        })
      });

      const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setResultMsg({ kind: 'err', text: data?.error || `Error HTTP ${res.status}` });
        if (action === 'validate') setPreview(null);
        return;
      }

      if (action === 'adapt') {
        if (preAdaptSnapshot && preAdaptSnapshot.trim()) {
          setOriginalRawText(preAdaptSnapshot);
        }
        setAdaptedJsonCache(data.adaptedJson || '');
        setShowingOriginal(false);
        setRawText(data.adaptedJson || '');
        setPreview(data.preview || null);
        setResultMsg({
          kind: 'ok',
          text: `Adaptado al contrato D1 (6×12 y facetas) con ${data.engine === 'cloudflare-gemini-2.5-flash' ? 'Gemini 2.5 Flash directo' : 'Gemini Flash (Cloud Run)'}. Revisá la previsualización abajo.`
        });
      } else if (action === 'validate') {
        setPreview(data);
      } else if (action === 'ingest') {
        const evCount = Array.isArray(data.evidenceKeys) ? data.evidenceKeys.length : 0;
        setResultMsg({
          kind: 'ok',
          text: `Ingesta aprobada en D1: ${data.nodesUpserted} nodos · ${data.edgesUpserted} aristas${evCount > 0 ? ` · ${evCount} captura(s) archivadas en el Vault privado` : ''}.`,
          url: data.liveAtlasUrl
        });
      } else if (action === 'blueprint') {
        const evCount = Array.isArray(data.evidenceKeys) ? data.evidenceKeys.length : 0;
        setResultMsg({
          kind: 'ok',
          text: `Blueprint guardado en el Vault privado: ${data.key}${evCount > 0 ? ` (+ ${evCount} captura(s) WebP)` : ''}${originalRawText ? ' con respaldo del texto original' : ''}. Descargable en IDE con npm run blueprints:pull.`
        });
      }
    } catch (err: any) {
      setResultMsg({ kind: 'err', text: err?.message || 'Error de red' });
    } finally {
      setBusy('idle');
    }
  };

  return (
    <div className="min-h-screen bg-[#1B1C20] text-[#E6E3DC] px-3.5 sm:px-8 py-6 sm:py-8 font-['Plus_Jakarta_Sans',sans-serif]">
      <div className="max-w-5xl mx-auto space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="text-[10.5px] uppercase tracking-[0.2em] text-[#8BB4E0] font-semibold">
              PWA Multi-Ingesta · Protegido por Zero Trust
            </div>
            <h1 className="font-['Gloock',serif] text-2xl sm:text-3xl text-[#F5F3EE]">
              Buzón TGP · D1 &amp; Vault Privado
            </h1>
            <p className="text-xs sm:text-sm text-[#9FA4AE]">
              Pegá o compartí texto crudo, JSON libre o 1 a 10 capturas · Adaptá a conectores 6×12 con Flash, validá en D1 o guardá un Blueprint en el Vault privado.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {installPromptEvent && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="px-3.5 py-2 rounded-full bg-[#8BB4E0]/15 hover:bg-[#8BB4E0]/25 border border-[#8BB4E0]/40 text-xs font-semibold text-[#A8C7FA] cursor-pointer transition-colors"
              >
                📲 Instalar PWA
              </button>
            )}
            <a
              href="/tgp-app"
              className="px-3.5 py-2 rounded-full bg-[#24262C] hover:bg-[#2E3139] border border-white/10 text-xs text-[#E6E3DC] no-underline transition-colors"
            >
              ← TGP-App
            </a>
          </div>
        </header>

        <section className="rounded-2xl bg-[#24262C] border border-white/10 p-4 sm:p-5 space-y-4 shadow-xl">
          {/* Barra superior de archivos, capturas y selector de sala real D1 */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#1B1C20] hover:bg-[#2A2D35] border border-white/15 text-xs text-[#8BB4E0] cursor-pointer transition-colors">
                <span>📄 Subir .json / .md / .txt</span>
                <input
                  type="file"
                  accept=".json,.md,.markdown,.txt,application/json,text/plain,text/markdown"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#1B1C20] hover:bg-[#2A2D35] border border-white/15 text-xs text-[#E3C49A] cursor-pointer transition-colors">
                <span>
                  📷 Capturas WebP ({captures.length}/{MAX_CAPTURES})
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileChange}
                  disabled={captures.length >= MAX_CAPTURES || compressing}
                  className="hidden"
                />
              </label>

              <select
                value={targetSala}
                onChange={(e) => {
                  setTargetSala(e.target.value);
                  setPreview(null);
                }}
                aria-label="Seleccionar sala destino"
                className="px-3.5 py-2 rounded-full bg-[#16171B] border border-white/15 focus:border-[#8BB4E0] text-xs text-[#E6E3DC] outline-none cursor-pointer max-w-[260px] truncate"
              >
                <option value="">Sala: Detectar automáticamente</option>
                <option value="__new__">🆕 Nueva sala (Blueprint)</option>
                {rooms.length > 0 && (
                  <optgroup label="Salas existentes en D1">
                    {rooms.map((r) => (
                      <option key={r.slug} value={r.slug}>
                        {r.estado === 'publicado' ? '🌐' : '🔒'} {r.titulo || r.slug} ({r.slug})
                      </option>
                    ))}
                  </optgroup>
                )}
                {targetSala &&
                  targetSala !== '__new__' &&
                  !rooms.some((r) => r.slug === targetSala) && (
                    <option value={targetSala}>{targetSala}</option>
                  )}
              </select>

              {originalRawText && (
                <button
                  type="button"
                  onClick={handleToggleOriginal}
                  className="px-3 py-1.5 rounded-full bg-[#1B1C20] hover:bg-[#2A2D35] border border-[#E3C49A]/35 text-xs text-[#E3C49A] cursor-pointer transition-colors"
                >
                  {showingOriginal ? '↪️ Volver al JSON adaptado' : '↩️ Ver / restaurar original'}
                </button>
              )}
            </div>

            <span className="font-mono text-[11px] text-[#9FA4AE]">
              {compressing
                ? 'Comprimiendo a WebP...'
                : `${fileName ? `${fileName} · ` : ''}${rawText.length.toLocaleString('es-AR')} chars`}
            </span>
          </div>

          {/* Tira de miniaturas WebP (1 a 10 capturas sin recorte) */}
          {captures.length > 0 && (
            <div className="rounded-xl bg-[#1B1C20] border border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#9FA4AE]">
                <span>
                  Capturas comprimidas a WebP en cliente (máx. 1600px, sin recortes · se archivan en el Vault privado)
                </span>
                <button
                  type="button"
                  onClick={clearAllCaptures}
                  className="text-rose-300 hover:underline cursor-pointer"
                >
                  Quitar todas
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {captures.map((cap, idx) => (
                  <div
                    key={cap.id}
                    className="relative group rounded-lg overflow-hidden bg-[#121316] border border-white/10"
                  >
                    <img
                      src={cap.previewUrl}
                      alt={cap.name}
                      className="w-full h-24 object-contain bg-[#121316]"
                    />
                    <button
                      type="button"
                      onClick={() => removeCapture(cap.id)}
                      aria-label={`Quitar captura ${idx + 1}`}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 hover:bg-rose-600 text-white text-xs flex items-center justify-center cursor-pointer"
                    >
                      ×
                    </button>
                    <div className="px-2 py-1 text-[10px] font-mono text-[#9FA4AE] truncate border-t border-white/5">
                      #{idx + 1} · {cap.sizeKb} KB
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <textarea
            value={rawText}
            onPaste={handlePaste}
            onChange={(e) => {
              setRawText(e.target.value);
              setPreview(null);
            }}
            placeholder="Pegá acá texto crudo, informe de otra IA, JSON libre o JSON 6×12 (también podés pegar capturas con Ctrl+V o compartir desde Android)..."
            rows={14}
            className="w-full rounded-xl bg-[#16171B] border border-white/10 focus:border-[#8BB4E0] p-3.5 sm:p-4 font-mono text-xs text-[#E6E3DC] outline-none resize-y leading-relaxed"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busy !== 'idle' || compressing}
              onClick={() => callBuzon('adapt')}
              title="Traduce texto crudo, JSON en formato libre o capturas al contrato exacto de D1 conservando verbos y ejes analíticos"
              className="px-4 py-2 rounded-full bg-[#E3C49A] hover:bg-[#EED4B2] text-[#1C160E] text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
            >
              {busy === 'adapt' ? '✨ Adaptando con Flash...' : '✨ Adaptar con Flash'}
            </button>

            <button
              type="button"
              disabled={busy !== 'idle' || compressing}
              onClick={() => callBuzon('validate')}
              className="px-4 py-2 rounded-full bg-[#8BB4E0] hover:bg-[#A8C7FA] text-[#111827] text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
            >
              {busy === 'validate' ? 'Validando contra D1...' : 'Validar y previsualizar'}
            </button>

            <button
              type="button"
              disabled={busy !== 'idle' || compressing || !preview?.canDirectIngest}
              onClick={() => callBuzon('ingest')}
              title={
                preview?.canDirectIngest
                  ? 'Ingestar nodos y aristas en estado aprobado y archivar capturas en el Vault privado'
                  : 'Primero validá o adaptá un lote cuya sala exista en D1 y cumpla 6×12 y fuentes'
              }
              className="px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {busy === 'ingest' ? 'Ingiriendo en D1...' : '⚡ Ingestar directo'}
            </button>

            <button
              type="button"
              disabled={busy !== 'idle' || compressing || !rawText.trim()}
              onClick={() => callBuzon('blueprint')}
              className="px-4 py-2 rounded-full bg-[#2E3139] hover:bg-[#383C46] border border-white/15 text-[#E6E3DC] text-xs font-medium cursor-pointer disabled:opacity-40 transition-colors"
            >
              {busy === 'blueprint' ? 'Guardando en R2...' : '📁 Guardar Blueprint'}
            </button>
          </div>
        </section>

        {resultMsg && (
          <div
            className={`p-4 rounded-2xl border text-xs ${
              resultMsg.kind === 'ok'
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                : resultMsg.kind === 'info'
                  ? 'bg-sky-950/50 border-sky-500/40 text-sky-200'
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

        {preview && preview.stats && (
          <section className="rounded-2xl bg-[#24262C] border border-white/10 p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="font-semibold text-sm text-[#F5F3EE]">
                Auditoría D1 · Sala <code className="text-[#8BB4E0]">{preview.stats.puzzle_slug}</code>{' '}
                {preview.roomExists ? '✅ existente' : '🆕 nueva (requiere Blueprint)'}
              </div>
              <span className="font-mono text-[11px] text-[#9FA4AE]">
                {preview.stats.nodesCount} nodos · {preview.stats.edgesCount} aristas
                {captures.length > 0 ? ` · ${captures.length} captura(s) WebP` : ''}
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
                ✅ Pasa 100 % las restricciones reales de D1 (conectores 6×12, nivel de certeza, facetas y fuentes). Listo para{' '}
                <b>⚡ Ingestar directo</b>.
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
      </div>
    </div>
  );
};
