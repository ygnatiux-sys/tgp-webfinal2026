import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GreenDossierPreviewDrawer } from './GreenDossierPreviewDrawer';

interface RoomOption {
  slug: string;
  titulo: string;
  estado: 'borrador' | 'publicado';
  dominio: string | null;
}

interface CaptureItem {
  id: string;
  name: string;
  previewUrl: string;
  dataBase64: string;
  mimeType: string;
  sizeKb: number;
  width: number;
  height: number;
}

interface InformeReceipt {
  id: string;
  slug: string;
  titulo: string;
  sala_slug: string;
  semaforo: 'verde' | 'amarillo' | 'rojo';
  es_compartible: boolean;
  nodos_esperados: number;
  nodos_guardados: number;
  aristas_esperadas: number;
  aristas_guardadas: number;
  warnings: string[];
  readSummary?: string | null;
  links: {
    informePrivado: string;
    informePublico: string;
    grafo: string;
    rasero: string;
  };
}

type GreenKindOption =
  | 'auto'
  | 'protected_area'
  | 'ecoregion'
  | 'landform'
  | 'biome'
  | 'taxon'
  | 'cultural_landscape';

interface GreenReceipt {
  slug: string;
  country: string;
  kind: 'parque' | 'region' | 'bioma';
  entity_kind?: string | null;
  wwf_biome_code?: string | null;
  biome_id?: string | null;
  editorial_hook_es?: string | null;
  hero_r2_key?: string | null;
  hero_preview_url?: string | null;
  magazine_pool_status?: { queued: number; prefix: string } | null;
  title_es: string;
  semaforo: 'verde' | 'amarillo';
  yellow_reasons: string[];
  nodes_added: number;
  edges_added: number;
  dossier_path: string;
  dossier_url: string;
  yellow_preview_url: string;
  readSummary?: string | null;
  authorizedMessage?: string | null;
}

const GREEN_COUNTRY_PRESETS = [
  'argentina',
  'brasil',
  'chile',
  'peru',
  'bolivia',
  'ecuador',
  'colombia',
  'mexico',
  'uruguay',
  'paraguay',
  'costa-rica',
  'espana',
  'estados-unidos',
  'canada',
  'islandia',
  'noruega',
  'japon',
  'australia',
  'nueva-zelanda',
  'sudafrica'
];

const MAX_CAPTURES = 10;
const MAX_DIMENSION = 1600;
const SHARE_DB_NAME = 'tgp-buzon-share-db';
const SHARE_STORE_NAME = 'pending';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(blob);
  });
}

async function compressImageToWebP(file: Blob, name: string): Promise<CaptureItem> {
  let width = 0;
  let height = 0;
  let drawSource: CanvasImageSource;
  let closeBitmap: (() => void) | null = null;

  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    width = bitmap.width;
    height = bitmap.height;
    drawSource = bitmap;
    closeBitmap = () => bitmap.close();
  } else {
    const objUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('No se pudo decodificar la imagen.'));
        el.src = objUrl;
      });
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      drawSource = img;
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  }

  let targetW = width;
  let targetH = height;
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    const scale = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
    targetW = Math.max(1, Math.round(width * scale));
    targetH = Math.max(1, Math.round(height * scale));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if (closeBitmap) closeBitmap();
    throw new Error('No se pudo procesar la imagen.');
  }
  ctx.drawImage(drawSource, 0, 0, targetW, targetH);
  if (closeBitmap) closeBitmap();

  const webpBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('No se pudo exportar la imagen.'))),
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
    try {
      const req = indexedDB.open(SHARE_DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(SHARE_STORE_NAME)) {
          req.result.createObjectStore(SHARE_STORE_NAME);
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
        const getReq = store.get('latest');
        getReq.onsuccess = () => {
          const val = getReq.result || null;
          if (val) store.delete('latest');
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
    } catch {
      resolve(null);
    }
  });
}

export const BuzonIngestaPanel: React.FC = () => {
  const [destination, setDestination] = useState<'historia' | 'green'>('historia');
  const [greenCountry, setGreenCountry] = useState<string>('argentina');
  const [greenKind, setGreenKind] = useState<GreenKindOption>('auto');
  const [greenReceipt, setGreenReceipt] = useState<GreenReceipt | null>(null);
  const [authorizingGreen, setAuthorizingGreen] = useState<boolean>(false);
  const [previewSlug, setPreviewSlug] = useState<string | null>(null);

  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [rawText, setRawText] = useState<string>('');
  const [targetSala, setTargetSala] = useState<string>('');
  const [captures, setCaptures] = useState<CaptureItem[]>([]);
  const [compressing, setCompressing] = useState<boolean>(false);
  const [publishing, setPublishing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<InformeReceipt | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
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
    const textFiles: File[] = [];
    const imageFiles: File[] = [];

    for (const f of files) {
      if (f.type.startsWith('image/')) {
        imageFiles.push(f);
      } else {
        textFiles.push(f);
      }
    }

    if (textFiles.length > 0) {
      const contents = await Promise.all(textFiles.map((f) => f.text()));
      const merged = contents.map((c) => c.trim()).filter(Boolean).join('\n\n');
      if (merged) {
        setRawText((prev) => (prev.trim() ? `${prev.trim()}\n\n${merged}` : merged));
      }
    }

    if (imageFiles.length > 0) {
      setCompressing(true);
      try {
        const remaining = Math.max(0, MAX_CAPTURES - capturesRef.current.length);
        const batch = imageFiles.slice(0, remaining);
        const compressed: CaptureItem[] = [];
        for (const img of batch) {
          const item = await compressImageToWebP(img, img.name || 'imagen.png');
          compressed.push(item);
        }
        if (compressed.length > 0) {
          setCaptures((prev) => [...prev, ...compressed].slice(0, MAX_CAPTURES));
        }
      } catch (err: any) {
        setErrorMsg(err?.message || 'No se pudieron procesar las imágenes.');
      } finally {
        setCompressing(false);
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const params = new URLSearchParams(window.location.search);
    const salaParam = (params.get('sala') || params.get('puzzle') || '').trim().toLowerCase();
    if (salaParam) setTargetSala(salaParam);
    const destParam = (params.get('destino') || '').trim().toLowerCase();
    if (destParam === 'green') setDestination('green');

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
    setErrorMsg(null);
    await addFilesToBuzon(list);
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imgs: File[] = [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) imgs.push(f);
      }
    }
    if (imgs.length > 0) {
      e.preventDefault();
      await addFilesToBuzon(imgs);
    }
  };

  const removeCapture = (id: string) => {
    setCaptures((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((c) => c.id !== id);
    });
  };

  const handleInstallPwa = async () => {
    if (!installPromptEvent) return;
    installPromptEvent.prompt();
    try {
      await installPromptEvent.userChoice;
    } catch {}
    setInstallPromptEvent(null);
  };

  const handlePublishOneClick = async () => {
    if (!rawText.trim() && captures.length === 0) {
      setErrorMsg('Pegá un enlace, texto o adjuntá al menos una imagen.');
      return;
    }

    setPublishing(true);
    setErrorMsg(null);
    setReceipt(null);
    setGreenReceipt(null);
    setShareFeedback(null);

    try {
      const payloadCaptures = captures.map((c) => ({
        name: c.name,
        mimeType: c.mimeType,
        dataBase64: c.dataBase64
      }));

      if (destination === 'green') {
        const res = await fetch('/api/v1/green-ingest', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            rawText: rawText.trim(),
            country: greenCountry.trim().toLowerCase() || 'argentina',
            kind: greenKind,
            ...(payloadCaptures.length > 0 ? { captures: payloadCaptures } : {})
          })
        });

        const data = await res.json().catch(() => ({ ok: false, error: 'No se pudo completar la ingesta en Green.' }));
        if (!res.ok || !data?.ok) {
          setErrorMsg(data?.error || 'No se pudo ingestar en Green.');
          return;
        }

        setGreenReceipt({
          slug: data.slug,
          country: data.country || greenCountry,
          kind: data.kind || 'parque',
          entity_kind: data.entity_kind || null,
          wwf_biome_code: data.wwf_biome_code || null,
          biome_id: data.biome_id || null,
          editorial_hook_es: data.editorial_hook_es || null,
          hero_r2_key: data.hero_r2_key || null,
          hero_preview_url: data.hero_preview_url || null,
          magazine_pool_status: data.magazine_pool_status || null,
          title_es: data.title_es || data.slug,
          semaforo: data.semaforo === 'verde' ? 'verde' : 'amarillo',
          yellow_reasons: Array.isArray(data.yellow_reasons) ? data.yellow_reasons : [],
          nodes_added: Number(data.nodes_added || 0),
          edges_added: Number(data.edges_added || 0),
          dossier_path: data.dossier_path || '',
          dossier_url: data.dossier_url || '',
          yellow_preview_url: data.yellow_preview_url || '',
          readSummary: data.readSummary || null,
          authorizedMessage: null
        });

        setRawText('');
        capturesRef.current.forEach((c) => URL.revokeObjectURL(c.previewUrl));
        setCaptures([]);
        return;
      }

      const res = await fetch('/api/v1/buzon-ingest', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'publish_auto',
          rawText: rawText.trim(),
          targetSala: targetSala.trim(),
          ...(payloadCaptures.length > 0 ? { captures: payloadCaptures } : {})
        })
      });

      const data = await res.json().catch(() => ({ ok: false, error: 'No se pudo completar la publicación.' }));
      if (data?.informe) {
        setReceipt(data.informe);
      }

      if (!res.ok || !data?.ok || data?.semaforo === 'rojo' || data?.informe?.semaforo === 'rojo') {
        setErrorMsg(data?.error || 'No se pudo publicar el contenido.');
        return;
      }

      if (data.roomCreated) {
        void fetchRooms();
      }
      setRawText('');
      capturesRef.current.forEach((c) => URL.revokeObjectURL(c.previewUrl));
      setCaptures([]);
    } catch {
      setErrorMsg('Error de conexión al publicar.');
    } finally {
      setPublishing(false);
    }
  };

  const handleAuthorizeGreenReceipt = async () => {
    if (!greenReceipt || authorizingGreen) return;
    setAuthorizingGreen(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/v1/green-authorize', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: greenReceipt.slug })
      });
      const data = await res.json().catch(() => ({ ok: false, error: 'No se pudo autorizar.' }));
      if (!res.ok || !data?.ok) {
        setErrorMsg(data?.error || 'No se pudo promover a verde.');
        return;
      }
      setGreenReceipt((prev) =>
        prev
          ? {
              ...prev,
              semaforo: 'verde',
              authorizedMessage: `Promovido a verde (${Number(data.promoted_nodes || 0)} nodos · ${Number(data.promoted_edges || 0)} aristas).`
            }
          : prev
      );
    } catch {
      setErrorMsg('Error de conexión al ejecutar ok-autorizo.');
    } finally {
      setAuthorizingGreen(false);
    }
  };

  const dotClass =
    receipt?.semaforo === 'verde'
      ? 'bg-[var(--green-dot)]'
      : receipt?.semaforo === 'rojo'
        ? 'bg-rose-500'
        : 'bg-[var(--yellow-dot)]';

  const receiptCardClass =
    receipt?.semaforo === 'verde'
      ? 'bg-[var(--green-surface)] border-[color:var(--green-border)]'
      : receipt?.semaforo === 'rojo'
        ? 'bg-[var(--danger-surface)] border-[color:var(--danger-border)]'
        : 'bg-[var(--yellow-surface)] border-[color:var(--yellow-border)]';

  const isGreen = destination === 'green';

  return (
    <div className="min-h-screen bg-[var(--cabina-bg)] text-[var(--cabina-text)] px-3.5 sm:px-8 py-6 sm:py-8 font-['Plus_Jakarta_Sans',sans-serif] transition-colors duration-200">
      <div className="max-w-4xl mx-auto space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--cabina-border)] pb-4">
          <div className="space-y-1">
            <div
              className={`text-[10.5px] uppercase tracking-[0.2em] font-semibold ${
                isGreen ? 'text-[var(--green-text)]' : 'text-[var(--cabina-accent)]'
              }`}
            >
              {isGreen ? 'ATLAS VERDE' : 'Archivo Editorial'}
            </div>
            <h1 className="font-['Gloock',serif] text-2xl sm:text-3xl text-[var(--cabina-text)]">
              {isGreen ? 'Buzón · Green Puzzle' : 'Buzón'}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--cabina-text-muted)]">
              {isGreen
                ? 'Pegá una URL (Wikivoyage, Wikipedia o artículo), texto o capturas para ingestar directo en el Atlas Verde.'
                : 'Pegá un enlace, texto o capturas para incorporar al archivo y al grafo en un solo paso.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {installPromptEvent && (
              <button
                type="button"
                onClick={handleInstallPwa}
                className="px-3.5 py-2 rounded-full bg-[var(--cabina-accent-soft)] hover:opacity-90 border border-[color:var(--cabina-border-strong)] text-xs font-semibold text-[var(--cabina-accent-ink)] cursor-pointer transition-colors"
              >
                Instalar app
              </button>
            )}
            <a
              href={isGreen ? '/tgp-app/informes/?destino=green' : '/tgp-app/informes/'}
              className={`px-3.5 py-2 rounded-full border text-xs font-medium no-underline transition-colors ${
                isGreen
                  ? 'bg-[var(--green-surface)] hover:bg-[var(--green-surface-hover)] border-[color:var(--green-border)] text-[var(--green-text)]'
                  : 'bg-[var(--cabina-surface)] hover:bg-[var(--cabina-surface-subtle)] border-[color:var(--cabina-border)] text-[var(--cabina-accent)]'
              }`}
            >
              {isGreen ? 'Informes Green →' : 'Informes y Pendientes →'}
            </a>
          </div>
        </header>

        {/* Selector de destino */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-full border border-[color:var(--cabina-border)] bg-[var(--cabina-surface-subtle)] p-1">
            <button
              type="button"
              onClick={() => {
                setDestination('historia');
                setErrorMsg(null);
              }}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                !isGreen
                  ? 'bg-[var(--cabina-accent-soft)] text-[var(--cabina-accent-ink)] shadow-xs'
                  : 'text-[var(--cabina-text-muted)] hover:text-[var(--cabina-text)]'
              }`}
            >
              Archivo TGP
            </button>
            <button
              type="button"
              onClick={() => {
                setDestination('green');
                setErrorMsg(null);
              }}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer border ${
                isGreen
                  ? 'bg-[var(--green-surface)] text-[var(--green-text)] border-[color:var(--green-border)] shadow-xs'
                  : 'border-transparent text-[var(--cabina-text-muted)] hover:text-[var(--green-text)]'
              }`}
            >
              Green Puzzle
            </button>
          </div>

          {isGreen && (
            <a
              href="/tgp-app/green-grafo"
              className="text-xs font-semibold text-[var(--green-text)] hover:underline no-underline"
            >
              Abrir Green Grafo →
            </a>
          )}
        </div>

        <section
          className={`rounded-2xl bg-[var(--cabina-surface)] border p-4 sm:p-5 space-y-4 shadow-sm transition-colors ${
            isGreen ? 'border-[color:var(--green-border)]' : 'border-[color:var(--cabina-border)]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--cabina-surface-subtle)] hover:opacity-90 border border-[color:var(--cabina-border)] text-xs font-medium text-[var(--cabina-accent)] cursor-pointer transition-colors">
              <span>Archivo</span>
              <input
                type="file"
                accept=".json,.md,.markdown,.txt,application/json,text/plain,text/markdown"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[var(--cabina-surface-subtle)] hover:opacity-90 border border-[color:var(--cabina-border)] text-xs font-medium text-[var(--yellow-text)] cursor-pointer transition-colors">
              <span>
                Imágenes ({captures.length}/{MAX_CAPTURES})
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

            {isGreen ? (
              <>
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--cabina-input-bg)] border border-[color:var(--green-border)] text-xs">
                  <span className="text-[var(--green-text)] text-[11px] font-semibold">País</span>
                  <input
                    type="text"
                    list="green-countries-list"
                    value={greenCountry}
                    onChange={(e) => setGreenCountry(e.target.value)}
                    aria-label="País destino Green"
                    placeholder="argentina"
                    className="w-28 bg-transparent text-xs text-[var(--cabina-text)] outline-none"
                  />
                  <datalist id="green-countries-list">
                    {GREEN_COUNTRY_PRESETS.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <select
                  value={greenKind}
                  onChange={(e) => setGreenKind(e.target.value as GreenKindOption)}
                  aria-label="Tipo de ficha Green"
                  className="px-3.5 py-2 rounded-full bg-[var(--cabina-input-bg)] border border-[color:var(--green-border)] text-xs text-[var(--cabina-text)] outline-none cursor-pointer"
                >
                  <option value="auto">Tipo: Auto</option>
                  <option value="protected_area">Santuario / Parque</option>
                  <option value="ecoregion">Ecorregión</option>
                  <option value="landform">Relieve</option>
                  <option value="biome">Bioma</option>
                  <option value="taxon">Especie</option>
                  <option value="cultural_landscape">Paisaje Cultural</option>
                </select>
              </>
            ) : (
              <select
                value={targetSala}
                onChange={(e) => setTargetSala(e.target.value)}
                aria-label="Seleccionar sala"
                className="px-3.5 py-2 rounded-full bg-[var(--cabina-input-bg)] border border-[color:var(--cabina-border)] text-xs text-[var(--cabina-text)] outline-none cursor-pointer max-w-[260px] truncate"
              >
                <option value="">Sala: Automática</option>
                {rooms.map((r) => (
                  <option key={r.slug} value={r.slug}>
                    {r.titulo || r.slug}
                  </option>
                ))}
              </select>
            )}
          </div>

          {captures.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[var(--cabina-text-muted)]">
                <span>Imágenes adjuntas ({captures.length}/{MAX_CAPTURES})</span>
                <button
                  type="button"
                  onClick={() => {
                    captures.forEach((c) => URL.revokeObjectURL(c.previewUrl));
                    setCaptures([]);
                  }}
                  className="text-[var(--danger-text)] underline cursor-pointer"
                >
                  Quitar todas
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {captures.map((cap, idx) => (
                  <div
                    key={cap.id}
                    className="relative group rounded-lg overflow-hidden bg-[var(--cabina-input-bg)] border border-[color:var(--cabina-border)]"
                  >
                    <img
                      src={cap.previewUrl}
                      alt={cap.name}
                      className="w-full h-24 object-contain bg-[var(--cabina-input-bg)]"
                    />
                    <button
                      type="button"
                      onClick={() => removeCapture(cap.id)}
                      aria-label={`Quitar imagen ${idx + 1}`}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 hover:bg-rose-600 text-white text-xs flex items-center justify-center cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <textarea
            value={rawText}
            onPaste={handlePaste}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Pegá acá un enlace, artículo, nota o capturas con Ctrl+V..."
            rows={9}
            className="w-full rounded-xl bg-[var(--cabina-input-bg)] border border-[color:var(--cabina-border)] focus:border-[color:var(--cabina-border-strong)] p-3.5 sm:p-4 text-sm text-[var(--cabina-text)] outline-none resize-y leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              disabled={publishing || compressing}
              onClick={handlePublishOneClick}
              className={`px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50 transition-colors shadow-sm ${
                isGreen
                  ? 'bg-[var(--green-cta-bg)] hover:bg-[var(--green-cta-hover)] text-[var(--green-cta-text)]'
                  : 'bg-[var(--cabina-cta-bg)] hover:bg-[var(--cabina-cta-hover)] text-[var(--cabina-cta-text)]'
              }`}
            >
              {publishing
                ? isGreen
                  ? 'Leyendo fuente e ingestando en Green…'
                  : 'Leyendo artículo y ubicando en el grafo…'
                : isGreen
                  ? 'Procesar e ingestar en Green'
                  : 'Procesar y publicar'}
            </button>

            {rawText.trim() && (
              <button
                type="button"
                disabled={publishing}
                onClick={() => {
                  setRawText('');
                  setErrorMsg(null);
                }}
                className="px-3.5 py-2 rounded-full bg-transparent hover:bg-[var(--cabina-surface-subtle)] border border-[color:var(--cabina-border)] text-xs text-[var(--cabina-text-muted)] cursor-pointer"
              >
                Limpiar
              </button>
            )}
          </div>
        </section>

        {greenReceipt && (
          <section
            className={`rounded-2xl border p-4 sm:p-5 space-y-3 shadow-sm ${
              greenReceipt.semaforo === 'verde'
                ? 'bg-[var(--green-surface)] border-[color:var(--green-border)]'
                : 'bg-[var(--yellow-surface)] border-[color:var(--yellow-border)]'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                {greenReceipt.hero_preview_url && (
                  <img
                    src={greenReceipt.hero_preview_url}
                    alt={greenReceipt.title_es}
                    className="w-24 h-14 rounded-lg object-cover border border-[color:var(--green-border)] shrink-0"
                  />
                )}
                <div className="space-y-1 min-w-0">
                  {greenReceipt.editorial_hook_es && (
                    <div className="text-[10.5px] uppercase tracking-[0.16em] font-semibold text-[var(--green-text)]">
                      {greenReceipt.editorial_hook_es}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-block h-3 w-3 rounded-full shrink-0 ${
                        greenReceipt.semaforo === 'verde' ? 'bg-[var(--green-dot)]' : 'bg-[var(--yellow-dot)]'
                      }`}
                    />
                    <span className="text-sm font-semibold text-[var(--cabina-text)]">{greenReceipt.title_es}</span>
                    <span className="rounded-full bg-[var(--cabina-surface)] border border-[color:var(--green-border)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--green-text)] uppercase">
                      {greenReceipt.country} · {greenReceipt.entity_kind || greenReceipt.kind}
                    </span>
                    <span className="text-xs text-[var(--cabina-text-secondary)]">
                      · {greenReceipt.nodes_added} nodos · {greenReceipt.edges_added} aristas
                    </span>
                  </div>
                  {(greenReceipt.wwf_biome_code || greenReceipt.biome_id) && (
                    <div className="text-[11px] font-mono text-[var(--cabina-text-muted)]">
                      {[greenReceipt.entity_kind, greenReceipt.wwf_biome_code, greenReceipt.biome_id]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                  {greenReceipt.magazine_pool_status && greenReceipt.magazine_pool_status.queued > 0 && (
                    <div className="text-[11px] text-[var(--green-text)] font-medium">
                      Lote revista: {greenReceipt.magazine_pool_status.queued} fotos →{' '}
                      <span className="font-mono">{greenReceipt.magazine_pool_status.prefix}</span>
                    </div>
                  )}
                </div>
              </div>

              {greenReceipt.semaforo === 'amarillo' && (
                <button
                  type="button"
                  disabled={authorizingGreen}
                  onClick={handleAuthorizeGreenReceipt}
                  className="px-3.5 py-1.5 rounded-full bg-[var(--green-cta-bg)] hover:bg-[var(--green-cta-hover)] text-[var(--green-cta-text)] text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors shrink-0"
                >
                  {authorizingGreen ? 'Autorizando…' : 'ok-autorizo'}
                </button>
              )}
            </div>

            {greenReceipt.readSummary && (
              <div className="text-xs text-[var(--cabina-text-muted)]">{greenReceipt.readSummary}</div>
            )}

            {greenReceipt.authorizedMessage && (
              <div className="text-xs text-[var(--green-text)] font-semibold">{greenReceipt.authorizedMessage}</div>
            )}

            {greenReceipt.semaforo === 'amarillo' && greenReceipt.yellow_reasons.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-[var(--yellow-text)] space-y-1">
                {greenReceipt.yellow_reasons.map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setPreviewSlug(greenReceipt.slug)}
                className="text-[var(--green-text)] hover:underline cursor-pointer"
              >
                Ver vista previa
              </button>
              {greenReceipt.semaforo === 'verde' && (
                <a
                  href={greenReceipt.dossier_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--green-text)] hover:underline"
                >
                  Abrir HTML público ↗
                </a>
              )}
              <a
                href={`/tgp-app/green-grafo?slug=${encodeURIComponent(greenReceipt.slug)}`}
                className="text-[var(--green-text)] hover:underline"
              >
                Ver en Green Grafo
              </a>
              <a
                href="/tgp-app/informes/?destino=green"
                className="text-[var(--cabina-text-secondary)] hover:underline"
              >
                Ver en Informes Green
              </a>
            </div>
          </section>
        )}

        {receipt && (
          <section className={`rounded-2xl border p-4 sm:p-5 space-y-3 shadow-sm ${receiptCardClass}`}>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className={`inline-block h-3 w-3 rounded-full ${dotClass}`} />
              <span className="text-sm font-semibold text-[var(--cabina-text)]">{receipt.titulo}</span>
              <span className="text-xs text-[var(--cabina-text-secondary)]">
                · {receipt.nodos_guardados} entidades · {receipt.aristas_guardadas} vínculos
              </span>
            </div>

            {receipt.readSummary && (
              <div className="text-xs text-[var(--cabina-text-muted)]">{receipt.readSummary}</div>
            )}

            {receipt.semaforo === 'rojo' && receipt.warnings?.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-[var(--danger-text)] space-y-1">
                {receipt.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-semibold">
              <a href={receipt.links.informePrivado} className="text-[var(--cabina-accent)] hover:underline">
                Ver Informe
              </a>
              <a
                href={receipt.links.grafo}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--cabina-accent)] hover:underline"
              >
                Ver en Grafo
              </a>
              <a href={receipt.links.rasero} className="text-[var(--cabina-accent)] hover:underline">
                Ver en Rasero
              </a>
              <button
                type="button"
                onClick={async () => {
                  try {
                    if (!receipt.es_compartible) {
                      const r = await fetch('/api/v1/informes', {
                        method: 'PATCH',
                        credentials: 'include',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ slug: receipt.slug, es_compartible: true })
                      });
                      const d = await r.json().catch(() => null);
                      if (r.ok && d?.ok) {
                        setReceipt((prev) => (prev ? { ...prev, es_compartible: true } : prev));
                      }
                    }
                    await navigator.clipboard.writeText(receipt.links.informePublico);
                    setShareFeedback(`Enlace público copiado: ${receipt.links.informePublico}`);
                  } catch {
                    setShareFeedback(`Enlace público: ${receipt.links.informePublico}`);
                  }
                }}
                className="ml-auto text-[11px] font-semibold text-[var(--green-text)] hover:underline cursor-pointer"
              >
                Copiar link público
              </button>
            </div>
            {shareFeedback && <div className="text-[11px] text-[var(--green-text)] break-all">{shareFeedback}</div>}
          </section>
        )}

        {errorMsg && (
          <div className="p-4 rounded-2xl border border-[color:var(--danger-border)] bg-[var(--danger-surface)] text-xs sm:text-sm text-[var(--danger-text)] shadow-sm flex items-start gap-2.5">
            <span className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-rose-500" />
            <div>{errorMsg}</div>
          </div>
        )}
      </div>

      <GreenDossierPreviewDrawer
        slug={previewSlug}
        onClose={() => setPreviewSlug(null)}
        onAuthorized={(authSlug, res) => {
          setGreenReceipt((prev) =>
            prev && prev.slug === authSlug
              ? {
                  ...prev,
                  semaforo: 'verde',
                  authorizedMessage: `Promovido a verde (${Number(res.promoted_nodes || 0)} nodos · ${Number(res.promoted_edges || 0)} aristas).`
                }
              : prev
          );
        }}
      />
    </div>
  );
};
