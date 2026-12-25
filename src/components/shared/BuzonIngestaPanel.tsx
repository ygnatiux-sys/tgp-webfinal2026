import React, { useCallback, useEffect, useRef, useState } from 'react';

interface RoomItem {
  slug: string;
  titulo: string;
  estado: string;
  dominio: string | null;
}

interface NodePreviewItem {
  slug: string;
  label: string;
  type: string;
  subtipo_entidad: string;
  epoch: string;
  wikidata_qid: string | null;
  existsInD1: boolean;
}

interface EdgePreviewItem {
  source_label: string;
  target_label: string;
  relation_type: string;
  sub_arista: string;
  relation_label: string;
  nivel_certeza: string;
  fuente: string;
}

interface FeedDespacho {
  titular?: string;
  bajada?: string;
  columna_izq_hecho?: string;
  columna_der_lectura_tgp?: string;
  fuente_principal?: string;
}

interface TriagePreview {
  ok: boolean;
  error?: string;
  canDirectIngest?: boolean;
  canIngestWithAutoRoom?: boolean;
  roomExists?: boolean;
  roomMeta?: RoomItem | null;
  suggestedRoomTitle?: string;
  blockReasons?: string[];
  errors?: string[];
  warnings?: string[];
  feedDespacho?: FeedDespacho | null;
  nodesPreview?: NodePreviewItem[];
  edgesPreview?: EdgePreviewItem[];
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
  const [adaptedJson, setAdaptedJson] = useState<string>('');
  const [triageMeta, setTriageMeta] = useState<{ usedAi: boolean; engine: string } | null>(null);

  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [targetSala, setTargetSala] = useState<string>('');
  const [mode, setMode] = useState<'archivo' | 'feed'>('archivo');
  const [createRoomIfMissing, setCreateRoomIfMissing] = useState<boolean>(true);
  const [roomTitle, setRoomTitle] = useState<string>('');

  const [fileName, setFileName] = useState<string>('');
  const [captures, setCaptures] = useState<CaptureItem[]>([]);
  const [compressing, setCompressing] = useState<boolean>(false);
  const [busy, setBusy] = useState<'idle' | 'triage' | 'validate' | 'ingest' | 'blueprint'>('idle');
  const [preview, setPreview] = useState<TriagePreview | null>(null);
  const [resultMsg, setResultMsg] = useState<{
    kind: 'ok' | 'err' | 'info';
    text: string;
    url?: string;
    grafoUrl?: string;
  } | null>(null);
  const [installPromptEvent, setInstallPromptEvent] = useState<any>(null);

  const capturesRef = useRef<CaptureItem[]>([]);
  capturesRef.current = captures;

  useEffect(() => {
    return () => {
      capturesRef.current.forEach((c) => URL.revokeObjectURL(c.previewUrl));
    };
  }, []);

  const fetchRooms = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/buzon-ingest', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'rooms' })
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && Array.isArray(data.rooms)) {
        setRooms(data.rooms);
      }
    } catch {}
  }, []);

  useEffect(() => {
    void fetchRooms();
  }, [fetchRooms]);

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
      setAdaptedJson('');
      setTriageMeta(null);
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

  const handleInstallPwa = async () => {
    if (!installPromptEvent) return;
    installPromptEvent.prompt();
    await installPromptEvent.userChoice.catch(() => null);
    setInstallPromptEvent(null);
  };

  const runTriage = async () => {
    if (!rawText.trim() && captures.length === 0) {
      setResultMsg({
        kind: 'err',
        text: 'Pegá texto, JSON o adjuntá al menos 1 captura para analizar en el Triaje.'
      });
      return;
    }

    const inputSnapshot = rawText;
    setBusy('triage');
    setResultMsg(null);

    try {
      const payloadCaptures = captures.map((c) => ({
        name: c.name,
        mimeType: c.mimeType,
        dataBase64: c.dataBase64
      }));

      const res = await fetch('/api/v1/buzon-ingest', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'triage',
          rawText: inputSnapshot,
          targetSala: targetSala.trim(),
          mode,
          ...(payloadCaptures.length > 0 ? { captures: payloadCaptures } : {})
        })
      });

      const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setResultMsg({ kind: 'err', text: data?.error || `Error HTTP ${res.status}` });
        setPreview(null);
        return;
      }

      if (data.usedAi && inputSnapshot.trim()) {
        setOriginalRawText(inputSnapshot);
      } else {
        setOriginalRawText(null);
      }

      const nextPreview: TriagePreview | null = data.preview || null;
      setAdaptedJson(data.adaptedJson || '');
      setTriageMeta({ usedAi: Boolean(data.usedAi), engine: String(data.engine || '') });
      setPreview(nextPreview);

      if (nextPreview) {
        setRoomTitle(nextPreview.suggestedRoomTitle || nextPreview.stats?.puzzle_slug || '');
        setCreateRoomIfMissing(!nextPreview.roomExists);
      }
    } catch (err: any) {
      setResultMsg({ kind: 'err', text: err?.message || 'Error de red durante el Triaje.' });
    } finally {
      setBusy('idle');
    }
  };

  const revalidateManualJson = async () => {
    if (!adaptedJson.trim()) return;
    setBusy('validate');
    setResultMsg(null);
    try {
      const res = await fetch('/api/v1/buzon-ingest', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'validate',
          rawText: adaptedJson,
          targetSala: targetSala === '__new__' ? '' : targetSala.trim()
        })
      });
      const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setResultMsg({ kind: 'err', text: data?.error || `Error HTTP ${res.status}` });
        return;
      }
      setPreview(data);
      if (data.suggestedRoomTitle && !roomTitle.trim()) {
        setRoomTitle(data.suggestedRoomTitle);
      }
      setResultMsg({ kind: 'info', text: 'Edición manual re-validada contra el contrato D1.' });
    } catch (err: any) {
      setResultMsg({ kind: 'err', text: err?.message || 'Error de red al re-validar.' });
    } finally {
      setBusy('idle');
    }
  };

  const runDecision = async (decision: 'ingest' | 'blueprint') => {
    const payloadText = adaptedJson.trim() || rawText.trim();
    if (!payloadText) return;

    setBusy(decision);
    setResultMsg(null);

    try {
      const payloadCaptures = captures.map((c) => ({
        name: c.name,
        mimeType: c.mimeType,
        dataBase64: c.dataBase64
      }));

      const cleanTargetSala = targetSala === '__new__' ? '' : targetSala.trim();

      const res = await fetch('/api/v1/buzon-ingest', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: decision,
          rawText: payloadText,
          targetSala: cleanTargetSala,
          ...(decision === 'ingest'
            ? {
                createRoomIfMissing,
                roomTitle: roomTitle.trim()
              }
            : {}),
          ...(decision === 'blueprint' && originalRawText ? { originalRawText } : {}),
          ...(payloadCaptures.length > 0 ? { captures: payloadCaptures } : {})
        })
      });

      const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setResultMsg({ kind: 'err', text: data?.error || `Error HTTP ${res.status}` });
        return;
      }

      if (decision === 'ingest') {
        const evCount = Array.isArray(data.evidenceKeys) ? data.evidenceKeys.length : 0;
        const thumbs = Number(data.thumbsResolved || 0);
        const parts = [
          data.roomCreated ? 'Sala creada en D1' : 'Sala actualizada',
          `${data.nodesUpserted} nodos`,
          `${data.edgesUpserted} aristas`
        ];
        if (thumbs > 0) parts.push(`${thumbs} miniatura(s) 800px en R2`);
        if (evCount > 0) parts.push(`${evCount} captura(s) en Vault privado`);

        const publishedSlug =
          preview?.stats?.puzzle_slug ||
          String(data.liveAtlasUrl || '')
            .split('/sala/')
            .pop()
            ?.replace(/\/+$/, '') ||
          cleanTargetSala;

        setResultMsg({
          kind: 'ok',
          text: `Publicado directo al Grafo: ${parts.join(' · ')}.`,
          url: data.liveAtlasUrl,
          grafoUrl: publishedSlug
            ? `https://grafo.thegreatpuzzleproject.com/?puzzle=${encodeURIComponent(publishedSlug)}`
            : undefined
        });
        if (data.roomCreated) {
          void fetchRooms();
        }
      } else {
        const evCount = Array.isArray(data.evidenceKeys) ? data.evidenceKeys.length : 0;
        setResultMsg({
          kind: 'ok',
          text: `Dejado en espera (Blueprint) en el Vault privado: ${data.key}${evCount > 0 ? ` (+ ${evCount} captura(s) WebP)` : ''}.`
        });
      }
    } catch (err: any) {
      setResultMsg({ kind: 'err', text: err?.message || 'Error de red.' });
    } finally {
      setBusy('idle');
    }
  };

  const canPublishDirect = Boolean(
    preview &&
      (preview.canDirectIngest ||
        (preview.canIngestWithAutoRoom && createRoomIfMissing && roomTitle.trim().length > 0))
  );

  return (
    <div className="min-h-screen bg-[#1B1C20] text-[#E6E3DC] px-3.5 sm:px-8 py-6 sm:py-8 font-['Plus_Jakarta_Sans',sans-serif]">
      <div className="max-w-5xl mx-auto space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="text-[10.5px] uppercase tracking-[0.2em] text-[#8BB4E0] font-semibold">
              Triaje Rápido PWA · Protegido por Zero Trust
            </div>
            <h1 className="font-['Gloock',serif] text-2xl sm:text-3xl text-[#F5F3EE]">
              Buzón TGP · Ingesta en 1 Paso
            </h1>
            <p className="text-xs sm:text-sm text-[#9FA4AE]">
              Pegá o compartí texto crudo, JSON o capturas · El triaje decide solo entre validación $0 y Flash, y vos elegís publicar directo al Grafo o dejar en espera.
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

        {/* BLOQUE 1: ENTRADA DE INSUMO */}
        <section className="rounded-2xl bg-[#24262C] border border-white/10 p-4 sm:p-5 space-y-4 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#1B1C20] hover:bg-[#2A2D35] border border-white/15 text-xs text-[#8BB4E0] cursor-pointer transition-colors">
                <span>📄 Archivo</span>
                <input
                  type="file"
                  accept=".json,.md,.markdown,.txt,application/json,text/plain,text/markdown"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#1B1C20] hover:bg-[#2A2D35] border border-white/15 text-xs text-[#E3C49A] cursor-pointer transition-colors">
                <span>
                  📷 Capturas ({captures.length}/{MAX_CAPTURES})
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
                className="px-3.5 py-2 rounded-full bg-[#16171B] border border-white/15 focus:border-[#8BB4E0] text-xs text-[#E6E3DC] outline-none cursor-pointer max-w-[240px] truncate"
              >
                <option value="">Sala: Detectar automáticamente</option>
                <option value="__new__">🆕 Nueva sala</option>
                {rooms.length > 0 && (
                  <optgroup label="Salas existentes en D1">
                    {rooms.map((r) => (
                      <option key={r.slug} value={r.slug}>
                        {r.estado === 'publicado' ? '🌐' : '🔒'} {r.titulo || r.slug}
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

              <div
                className="inline-flex rounded-full bg-[#16171B] border border-white/15 p-0.5 text-[11px]"
                role="group"
                aria-label="Modo de salida"
              >
                <button
                  type="button"
                  onClick={() => setMode('archivo')}
                  className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                    mode === 'archivo'
                      ? 'bg-[#8BB4E0] text-[#111827] font-semibold'
                      : 'text-[#9FA4AE] hover:text-[#E6E3DC]'
                  }`}
                >
                  Archivo
                </button>
                <button
                  type="button"
                  onClick={() => setMode('feed')}
                  className={`px-3 py-1 rounded-full cursor-pointer transition-colors ${
                    mode === 'feed'
                      ? 'bg-[#E3C49A] text-[#1C160E] font-semibold'
                      : 'text-[#9FA4AE] hover:text-[#E6E3DC]'
                  }`}
                >
                  Feed 2 col
                </button>
              </div>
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
                <span>Capturas WebP (máx. 1600px, sin recortes · se archivan en el Vault privado)</span>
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
            rows={10}
            className="w-full rounded-xl bg-[#16171B] border border-white/10 focus:border-[#8BB4E0] p-3.5 sm:p-4 font-mono text-xs text-[#E6E3DC] outline-none resize-y leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              disabled={busy !== 'idle' || compressing}
              onClick={runTriage}
              className="px-5 py-2.5 rounded-full bg-[#8BB4E0] hover:bg-[#A8C7FA] text-[#111827] text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50 transition-colors shadow-md"
            >
              {busy === 'triage' ? '⏳ Analizando para Triaje...' : '⚡ Analizar para Triaje'}
            </button>

            {(rawText.trim() || preview) && (
              <button
                type="button"
                disabled={busy !== 'idle'}
                onClick={() => {
                  setRawText('');
                  setAdaptedJson('');
                  setOriginalRawText(null);
                  setTriageMeta(null);
                  setPreview(null);
                  setResultMsg(null);
                  setFileName('');
                }}
                className="px-3.5 py-2 rounded-full bg-[#1B1C20] hover:bg-[#2E3139] border border-white/10 text-xs text-[#9FA4AE] cursor-pointer transition-colors"
              >
                Limpiar bandeja
              </button>
            )}
          </div>
        </section>

        {/* MENSAJE DE RESULTADO */}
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
            {(resultMsg.url || resultMsg.grafoUrl) && (
              <div className="mt-2.5 flex flex-wrap items-center gap-4">
                {resultMsg.url && (
                  <a
                    href={resultMsg.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#8BB4E0] hover:text-[#A8C7FA] font-semibold underline"
                  >
                    Ver en Atlas ↗
                  </a>
                )}
                {resultMsg.grafoUrl && (
                  <a
                    href={resultMsg.grafoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#8BB4E0] hover:text-[#A8C7FA] font-semibold underline"
                  >
                    Ver en Grafo ↗
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* BLOQUE 2: FICHA DE TRIAJE LEGIBLE */}
        {preview && preview.stats && (
          <section className="rounded-2xl bg-[#24262C] border border-white/10 p-5 space-y-5 shadow-xl">
            {/* Encabezado de Ficha */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-['Gloock',serif] text-xl text-[#F5F3EE]">
                    {preview.roomExists ? preview.roomMeta?.titulo || preview.stats.puzzle_slug : roomTitle || preview.suggestedRoomTitle || preview.stats.puzzle_slug}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-[#1B1C20] border border-white/10 text-[#8BB4E0]">
                    {preview.stats.puzzle_slug}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      preview.roomExists
                        ? 'bg-emerald-950/60 border border-emerald-500/35 text-emerald-300'
                        : 'bg-amber-950/60 border border-amber-500/35 text-amber-300'
                    }`}
                  >
                    {preview.roomExists ? 'Sala existente' : 'Sala nueva'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#9FA4AE]">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#1B1C20] border border-white/10">
                    Dominio: {preview.stats.dominio || 'sin definir'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#1B1C20] border border-white/10">
                    Capa: {preview.stats.capa_editorial}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#1B1C20] border border-white/10">
                    {preview.stats.nodesCount} nodos · {preview.stats.edgesCount} aristas
                  </span>
                </div>
              </div>

              {triageMeta && (
                <span
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold border ${
                    triageMeta.usedAi
                      ? 'bg-[#E3C49A]/15 border-[#E3C49A]/35 text-[#E3C49A]'
                      : 'bg-emerald-950/50 border-emerald-500/35 text-emerald-300'
                  }`}
                >
                  {triageMeta.usedAi ? '✨ Adaptado con Gemini 2.5 Flash' : '⚡ Validación determinista · $0 tokens'}
                </span>
              )}
            </div>

            {/* Toggle de auto-creación de sala cuando es nueva */}
            {!preview.roomExists && (
              <div className="rounded-xl bg-[#1B1C20] border border-[#8BB4E0]/30 p-3.5 space-y-2.5">
                <label className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-[#F5F3EE] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createRoomIfMissing}
                    onChange={(e) => setCreateRoomIfMissing(e.target.checked)}
                    className="w-4 h-4 accent-[#8BB4E0] cursor-pointer"
                  />
                  <span>🆕 Crear esta sala automáticamente en D1 al publicar</span>
                </label>
                {createRoomIfMissing && (
                  <div className="pl-6.5 space-y-1">
                    <label className="block text-[11px] text-[#9FA4AE]">
                      Título visible de la sala en Atlas
                    </label>
                    <input
                      type="text"
                      value={roomTitle}
                      onChange={(e) => setRoomTitle(e.target.value)}
                      placeholder="Ej. Hespérides e Hiperbórea: Geografía del Mito"
                      className="w-full sm:max-w-lg rounded-lg bg-[#16171B] border border-white/15 focus:border-[#8BB4E0] px-3 py-2 text-xs text-[#F5F3EE] outline-none"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Tarjeta doble columna en modo Feed */}
            {preview.feedDespacho && (
              <div className="rounded-xl bg-[#1B1C20] border border-[#E3C49A]/30 p-4 space-y-3">
                <div className="space-y-1">
                  <div className="text-[10px] uppercase tracking-[0.18em] text-[#E3C49A] font-semibold">
                    Despacho de Feed (Doble Columna)
                  </div>
                  {preview.feedDespacho.titular && (
                    <h3 className="font-['Gloock',serif] text-lg text-[#F5F3EE]">
                      {preview.feedDespacho.titular}
                    </h3>
                  )}
                  {preview.feedDespacho.bajada && (
                    <p className="text-xs text-[#C8C4BC]">{preview.feedDespacho.bajada}</p>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg bg-[#24262C] border border-white/10 p-3 space-y-1">
                    <div className="text-[10px] uppercase tracking-wider text-[#8BB4E0] font-semibold">
                      Hecho verificable
                    </div>
                    <p className="text-[#E6E3DC] leading-relaxed">
                      {preview.feedDespacho.columna_izq_hecho || '—'}
                    </p>
                  </div>
                  <div className="rounded-lg bg-[#24262C] border border-white/10 p-3 space-y-1">
                    <div className="text-[10px] uppercase tracking-wider text-[#E3C49A] font-semibold">
                      Lectura TGP
                    </div>
                    <p className="text-[#E6E3DC] leading-relaxed">
                      {preview.feedDespacho.columna_der_lectura_tgp || '—'}
                    </p>
                  </div>
                </div>
                {preview.feedDespacho.fuente_principal && (
                  <div className="text-[11px] text-[#9FA4AE]">
                    Fuente principal: {preview.feedDespacho.fuente_principal}
                  </div>
                )}
              </div>
            )}

            {/* Estado de validación */}
            {preview.blockReasons && preview.blockReasons.length > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-950/40 border border-amber-500/35 text-amber-200 text-xs space-y-1.5">
                <div className="font-semibold">⚠️ Observaciones que impiden publicación directa:</div>
                <ul className="list-disc pl-5 space-y-0.5 max-h-48 overflow-y-auto">
                  {preview.blockReasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Listas compactas legibles: Nodos y Aristas */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Nodos */}
              <div className="rounded-xl bg-[#1B1C20] border border-white/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#F5F3EE]">
                  <span>Nodos ({preview.nodesPreview?.length || 0})</span>
                  <span className="text-[11px] font-normal text-[#9FA4AE]">
                    {preview.stats.existingBySlug.length} ya en D1
                  </span>
                </div>
                <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-1 text-xs">
                  {(preview.nodesPreview || []).map((n) => (
                    <li
                      key={n.slug}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[#24262C] border border-white/5 px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#F5F3EE] truncate">{n.label}</div>
                        <div className="text-[11px] text-[#9FA4AE] truncate">
                          {n.epoch ? `${n.epoch} · ` : ''}
                          {n.subtipo_entidad || n.type}
                          {n.wikidata_qid ? ` · ${n.wikidata_qid}` : ''}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-mono ${
                          n.existsInD1
                            ? 'bg-[#8BB4E0]/15 text-[#8BB4E0]'
                            : 'bg-emerald-950/60 text-emerald-300'
                        }`}
                      >
                        {n.existsInD1 ? 'En D1' : 'Nuevo'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Aristas */}
              <div className="rounded-xl bg-[#1B1C20] border border-white/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#F5F3EE]">
                  <span>Aristas ({preview.edgesPreview?.length || 0})</span>
                  <span className="text-[11px] font-normal text-[#9FA4AE]">Ontología 6×12</span>
                </div>
                <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-1 text-xs">
                  {(preview.edgesPreview || []).map((e, idx) => (
                    <li
                      key={`${e.source_label}-${e.target_label}-${idx}`}
                      className="rounded-lg bg-[#24262C] border border-white/5 px-2.5 py-2 space-y-1"
                    >
                      <div className="text-[#F5F3EE] leading-snug">
                        <span className="font-medium">{e.source_label}</span>{' '}
                        <span className="text-[#8BB4E0]">— [{e.relation_label || e.sub_arista}] →</span>{' '}
                        <span className="font-medium">{e.target_label}</span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[10.5px] text-[#9FA4AE]">
                        <span className="font-mono">
                          {e.relation_type} · {e.sub_arista}
                        </span>
                        <span className="truncate max-w-[210px]" title={e.fuente}>
                          {e.fuente}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* JSON técnico colapsado */}
            <details className="rounded-xl bg-[#1B1C20] border border-white/10 p-3 text-xs">
              <summary className="cursor-pointer select-none font-medium text-[#9FA4AE] hover:text-[#E6E3DC]">
                Ver / editar JSON técnico
              </summary>
              <div className="mt-3 space-y-2.5">
                <textarea
                  value={adaptedJson}
                  onChange={(e) => setAdaptedJson(e.target.value)}
                  rows={12}
                  className="w-full rounded-lg bg-[#121316] border border-white/10 focus:border-[#8BB4E0] p-3 font-mono text-[11px] text-[#E6E3DC] outline-none resize-y"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy !== 'idle'}
                    onClick={revalidateManualJson}
                    className="px-3.5 py-1.5 rounded-full bg-[#24262C] hover:bg-[#2E3139] border border-white/15 text-xs text-[#8BB4E0] cursor-pointer disabled:opacity-50"
                  >
                    {busy === 'validate' ? 'Re-validando...' : 'Re-validar edición manual'}
                  </button>
                  {originalRawText && (
                    <button
                      type="button"
                      onClick={() => {
                        setRawText(originalRawText);
                        setResultMsg({
                          kind: 'info',
                          text: 'Texto original restaurado en la bandeja superior.'
                        });
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-[#24262C] hover:bg-[#2E3139] border border-[#E3C49A]/30 text-xs text-[#E3C49A] cursor-pointer"
                    >
                      ↩️ Restaurar original en bandeja
                    </button>
                  )}
                </div>
              </div>
            </details>

            {/* SOLO 2 BOTONES DE DECISIÓN FINAL */}
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/10">
              <button
                type="button"
                disabled={busy !== 'idle' || compressing || !canPublishDirect}
                onClick={() => runDecision('ingest')}
                title={
                  canPublishDirect
                    ? 'Publicar nodos y aristas en D1, resolver miniaturas libres de 800px en R2 y archivar capturas en el Vault privado'
                    : 'Revisá las observaciones arriba o activá la creación automática de sala'
                }
                className="px-5 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-md"
              >
                {busy === 'ingest' ? '⏳ Publicando y resolviendo miniaturas...' : '⚡ Directo al Grafo'}
              </button>

              <button
                type="button"
                disabled={busy !== 'idle' || compressing}
                onClick={() => runDecision('blueprint')}
                className="px-5 py-2.5 rounded-full bg-[#2E3139] hover:bg-[#383C46] border border-white/15 text-[#E6E3DC] text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-40 transition-colors"
              >
                {busy === 'blueprint' ? '⏳ Guardando en Vault...' : '📁 Dejar en espera (Blueprint)'}
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
