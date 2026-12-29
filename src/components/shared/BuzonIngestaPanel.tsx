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
  subtipo_sem?: string;
  funcion_editorial?: string;
  epoch: string;
  wikidata_qid: string | null;
  existsInD1: boolean;
  possibleExistingMatch?: { slug: string; label: string } | null;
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
  nivel_fuente?: string;
  escalon?: string;
  medio?: string;
  fecha_publicacion?: string;
  fecha_real?: string;
  estado_temporal?: string;
  lo_que_se_dice?: string;
  nucleo_verificable?: string;
  reencuadre_tgp?: string;
  lectura_mentalidades?: string;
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
  salaFitScore?: number | null;
  salaFitReason?: string | null;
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

const SUBTIPO_SEM_TO_D1: Record<string, string> = {
  artefacto: 'obra',
  persona: 'persona',
  yacimiento: 'lugar',
  texto_fuente: 'obra',
  hecho: 'hecho',
  concepto: 'concepto_simbolo',
  institucion: 'institucion'
};

const FUNCION_EDITORIAL_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'evidencia_material', label: 'Evidencia material' },
  { id: 'recepcion_y_mentalidades', label: 'Recepción y mentalidades' },
  { id: 'bisagra_genealogica', label: 'Bisagra genealógica' },
  { id: 'controversia_critica', label: 'Controversia crítica' },
  { id: 'contexto_filologico', label: 'Contexto filológico' }
];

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
  const [createRoomIfMissing, setCreateRoomIfMissing] = useState<boolean>(false);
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
  const [verifiedReceipt, setVerifiedReceipt] = useState<{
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
    links: {
      informePrivado: string;
      informePublico: string;
      grafo: string;
      rasero: string;
    };
  } | null>(null);
  const [receiptShareFeedback, setReceiptShareFeedback] = useState<string | null>(null);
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

    const blueprintKey = (params.get('blueprintKey') || '').trim();
    if (blueprintKey) {
      (async () => {
        try {
          const r = await fetch(`/api/v1/informes?action=r2-blueprint-read&key=${encodeURIComponent(blueprintKey)}`, {
            credentials: 'include'
          });
          const d = await r.json().catch(() => null);
          if (r.ok && d?.ok && typeof d.content === 'string') {
            setRawText(d.content);
            setResultMsg({
              kind: 'info',
              text: `Blueprint rescatado desde R2 (${d.filename}). Tocá "⚡ Analizar para Triaje" para inyectarlo en D1.`
            });
          } else {
            setResultMsg({ kind: 'err', text: d?.error || 'No se pudo cargar el blueprint desde R2.' });
          }
        } catch {
          setResultMsg({ kind: 'err', text: 'Error de red cargando blueprint desde R2.' });
        }
      })();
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
        // Destildado por defecto para frenar la proliferación accidental de micro-salas
        setCreateRoomIfMissing(false);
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

  const reassignToExistingRoom = async (newSlug: string) => {
    if (!newSlug || !adaptedJson.trim()) return;
    let updatedJson = adaptedJson;
    try {
      const parsed = JSON.parse(adaptedJson);
      parsed.sala_puzzle = newSlug;
      const roomObj = rooms.find((r) => r.slug === newSlug);
      if (roomObj?.titulo) parsed.titulo_sala = roomObj.titulo;
      if (roomObj?.dominio && !parsed.dominio) parsed.dominio = roomObj.dominio;
      updatedJson = JSON.stringify(parsed, null, 2);
      setAdaptedJson(updatedJson);
    } catch {}

    setTargetSala(newSlug);
    setCreateRoomIfMissing(false);
    setBusy('validate');
    setResultMsg(null);
    try {
      const res = await fetch('/api/v1/buzon-ingest', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'validate',
          rawText: updatedJson,
          targetSala: newSlug
        })
      });
      const data = await res.json().catch(() => ({ ok: false, error: `HTTP ${res.status}` }));
      if (!res.ok || !data?.ok) {
        setResultMsg({ kind: 'err', text: data?.error || `Error HTTP ${res.status}` });
        return;
      }
      setPreview(data);
      setResultMsg({
        kind: 'info',
        text: `Lote reasignado a la sala existente ${newSlug} ($0 tokens, sin volver a llamar a Flash).`
      });
    } catch (err: any) {
      setResultMsg({ kind: 'err', text: err?.message || 'Error al reasignar sala.' });
    } finally {
      setBusy('idle');
    }
  };

  const updateNodeInDraft = (
    nodeSlug: string,
    patch: { type?: string; subtipo_sem?: string; funcion_editorial?: string }
  ) => {
    try {
      const parsed = JSON.parse(adaptedJson || '{}');
      const list = Array.isArray(parsed.nodos)
        ? parsed.nodos
        : Array.isArray(parsed.nodes)
          ? parsed.nodes
          : [];
      for (const n of list) {
        if (n && (n.slug === nodeSlug || n.id === nodeSlug)) {
          if (patch.type) n.type = patch.type;
          if (patch.subtipo_sem) {
            n.subtipo_entidad = SUBTIPO_SEM_TO_D1[patch.subtipo_sem] || 'concepto_simbolo';
            n.metadata_json = { ...(n.metadata_json || {}), subtipo_sem: patch.subtipo_sem };
          }
          if (patch.funcion_editorial) {
            n.metadata_json = { ...(n.metadata_json || {}), funcion_editorial: patch.funcion_editorial };
          }
        }
      }
      setAdaptedJson(JSON.stringify(parsed, null, 2));
    } catch {}

    setPreview((prev) => {
      if (!prev?.nodesPreview) return prev;
      return {
        ...prev,
        nodesPreview: prev.nodesPreview.map((n) =>
          n.slug === nodeSlug
            ? {
                ...n,
                type: patch.type ?? n.type,
                subtipo_sem: patch.subtipo_sem ?? n.subtipo_sem,
                subtipo_entidad: patch.subtipo_sem
                  ? SUBTIPO_SEM_TO_D1[patch.subtipo_sem] || n.subtipo_entidad
                  : n.subtipo_entidad,
                funcion_editorial: patch.funcion_editorial ?? n.funcion_editorial
              }
            : n
        )
      };
    });
  };

  const mergeNodeWithExisting = (oldSlug: string, match: { slug: string; label: string }) => {
    try {
      const parsed = JSON.parse(adaptedJson || '{}');
      const list = Array.isArray(parsed.nodos)
        ? parsed.nodos
        : Array.isArray(parsed.nodes)
          ? parsed.nodes
          : [];
      for (const n of list) {
        if (n && (n.slug === oldSlug || n.id === oldSlug)) {
          n.slug = match.slug;
          n.label = match.label;
        }
      }
      const edges = Array.isArray(parsed.aristas)
        ? parsed.aristas
        : Array.isArray(parsed.edges)
          ? parsed.edges
          : [];
      for (const e of edges) {
        if (!e) continue;
        if (e.source_slug === oldSlug) e.source_slug = match.slug;
        if (e.target_slug === oldSlug) e.target_slug = match.slug;
      }
      setAdaptedJson(JSON.stringify(parsed, null, 2));
    } catch {}

    setPreview((prev) => {
      if (!prev?.nodesPreview) return prev;
      return {
        ...prev,
        nodesPreview: prev.nodesPreview.map((n) =>
          n.slug === oldSlug
            ? {
                ...n,
                slug: match.slug,
                label: match.label,
                existsInD1: true,
                possibleExistingMatch: null
              }
            : n
        )
      };
    });
    setResultMsg({
      kind: 'info',
      text: `Nodo fusionado con "${match.label}" (${match.slug}). Al publicar se enriquecerá sin duplicarlo.`
    });
  };

  const updateFeedNivelInDraft = (
    newNivel: 'primaria_academica' | 'divulgacion_secundaria' | 'alternativo_o_refrito'
  ) => {
    try {
      const parsed = JSON.parse(adaptedJson || '{}');
      if (parsed.feed_despacho && typeof parsed.feed_despacho === 'object') {
        parsed.feed_despacho.nivel_fuente = newNivel;
        parsed.feed_despacho.escalon = newNivel;
      }
      const list = Array.isArray(parsed.nodos)
        ? parsed.nodos
        : Array.isArray(parsed.nodes)
          ? parsed.nodes
          : [];
      for (const n of list) {
        if (n?.metadata_json?.feed_despacho) {
          n.metadata_json.feed_despacho.nivel_fuente = newNivel;
          n.metadata_json.feed_despacho.escalon = newNivel;
        }
      }
      setAdaptedJson(JSON.stringify(parsed, null, 2));
    } catch {}

    setPreview((prev) => {
      if (!prev?.feedDespacho) return prev;
      return {
        ...prev,
        feedDespacho: {
          ...prev.feedDespacho,
          nivel_fuente: newNivel,
          escalon: newNivel
        }
      };
    });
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
      if (decision === 'ingest' && data?.informe) {
        setVerifiedReceipt(data.informe);
        setReceiptShareFeedback(null);
      }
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

        setResultMsg({
          kind: 'ok',
          text: `Publicado y verificado en D1: ${parts.join(' · ')}.`,
          url: data.liveAtlasUrl,
          grafoUrl: data.informe?.links?.grafo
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

        {/* RECIBO VERIFICADO EN D1 (PERSISTENTE) */}
        {verifiedReceipt && (
          <section
            className={`rounded-2xl border p-5 space-y-3.5 shadow-xl ${
              verifiedReceipt.semaforo === 'verde'
                ? 'bg-[#14251E] border-[#2D6A4F]/70'
                : verifiedReceipt.semaforo === 'rojo'
                  ? 'bg-[#2B1418] border-[#7F2933]/80'
                  : 'bg-[#292111] border-[#7A5E21]/80'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                    verifiedReceipt.semaforo === 'verde'
                      ? 'bg-[#163327] text-[#74C69D] border-[#2D6A4F]'
                      : verifiedReceipt.semaforo === 'rojo'
                        ? 'bg-[#3B191E] text-[#F5A3AC] border-[#7F2933]'
                        : 'bg-[#3A2E14] text-[#F2C96B] border-[#7A5E21]'
                  }`}
                >
                  Semáforo: {verifiedReceipt.semaforo}
                </span>
                <span className="text-xs font-mono text-[#E5E7EB]">
                  {verifiedReceipt.nodos_guardados}/{verifiedReceipt.nodos_esperados} nodos ·{' '}
                  {verifiedReceipt.aristas_guardadas}/{verifiedReceipt.aristas_esperadas} aristas (D1 real)
                </span>
              </div>
              <a
                href="/tgp-app/informes/"
                className="text-[11px] font-semibold text-[#A8C7FA] hover:underline"
              >
                Todos los informes →
              </a>
            </div>

            <div className="text-sm font-semibold text-[#F5F3EE]">{verifiedReceipt.titulo}</div>

            {verifiedReceipt.warnings && verifiedReceipt.warnings.length > 0 && (
              <ul className="list-disc pl-5 text-xs text-[#F7D78B] space-y-1">
                {verifiedReceipt.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <a
                href={verifiedReceipt.links.informePrivado}
                className="px-3 py-1.5 rounded-lg border border-[#3B5374] bg-[#1E2E44] text-xs font-semibold text-[#A8C7FA] hover:bg-[#273B57]"
              >
                1. Ver Informe →
              </a>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const nextShare = !verifiedReceipt.es_compartible;
                    if (nextShare || !verifiedReceipt.es_compartible) {
                      const r = await fetch('/api/v1/informes', {
                        method: 'PATCH',
                        credentials: 'include',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ slug: verifiedReceipt.slug, es_compartible: true })
                      });
                      const d = await r.json().catch(() => null);
                      if (r.ok && d?.ok) {
                        setVerifiedReceipt((prev) => (prev ? { ...prev, es_compartible: true } : prev));
                      }
                    }
                    await navigator.clipboard.writeText(verifiedReceipt.links.informePublico);
                    setReceiptShareFeedback(`Link público copiado: ${verifiedReceipt.links.informePublico}`);
                  } catch {
                    setReceiptShareFeedback(`Link público: ${verifiedReceipt.links.informePublico}`);
                  }
                }}
                className="px-3 py-1.5 rounded-lg border border-[#2D6A4F] bg-[#163327] text-xs font-semibold text-[#8FD3BE] hover:bg-[#1E4434] cursor-pointer"
              >
                Compartir (copiar link público)
              </button>
              <a
                href={verifiedReceipt.links.grafo}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg border border-[#3B5374] bg-[#1E2E44] text-xs font-semibold text-[#A8C7FA] hover:bg-[#273B57]"
              >
                2. Ver en Grafo →
              </a>
              <a
                href={verifiedReceipt.links.rasero}
                className="px-3 py-1.5 rounded-lg border border-[#3B5374] bg-[#1E2E44] text-xs font-semibold text-[#A8C7FA] hover:bg-[#273B57]"
              >
                3. Ver en Rasero →
              </a>
            </div>
            {receiptShareFeedback && (
              <div className="text-[11px] font-mono text-[#8FD3BE] break-all">{receiptShareFeedback}</div>
            )}
          </section>
        )}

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

              <div className="flex flex-wrap items-center gap-2">
                {typeof preview.salaFitScore === 'number' && (
                  <span
                    title={preview.salaFitReason || 'Nivel de encaje temático con las salas existentes'}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold border ${
                      preview.salaFitScore >= 7
                        ? 'bg-emerald-950/50 border-emerald-500/35 text-emerald-300'
                        : preview.salaFitScore >= 4
                          ? 'bg-amber-950/50 border-amber-500/35 text-amber-300'
                          : 'bg-sky-950/50 border-sky-500/35 text-sky-300'
                    }`}
                  >
                    Encaje: {preview.salaFitScore}/10
                  </span>
                )}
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
            </div>

            {preview.salaFitReason && (
              <div className="text-[11.5px] text-[#B8BCC6] bg-[#1B1C20] border border-white/10 rounded-xl px-3.5 py-2">
                <span className="text-[#8BB4E0] font-semibold">Criterio de encaje:</span> {preview.salaFitReason}
              </div>
            )}

            {/* Reasignación rápida a sala existente (0 tokens) + Toggle de sala nueva destildado por defecto */}
            <div className="rounded-xl bg-[#1B1C20] border border-white/10 p-3.5 space-y-3">
              {rooms.length > 0 && (
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="text-[11px] font-medium text-[#9FA4AE] shrink-0">
                    Reasignar a sala existente ($0):
                  </label>
                  <select
                    value={preview.roomExists ? preview.stats.puzzle_slug : ''}
                    disabled={busy !== 'idle'}
                    onChange={(e) => {
                      if (e.target.value) void reassignToExistingRoom(e.target.value);
                    }}
                    className="px-3 py-1.5 rounded-full bg-[#16171B] border border-white/15 focus:border-[#8BB4E0] text-xs text-[#E6E3DC] outline-none cursor-pointer max-w-[300px] truncate"
                  >
                    <option value="">Elegir sala de D1...</option>
                    {rooms.map((r) => (
                      <option key={r.slug} value={r.slug}>
                        {r.estado === 'publicado' ? '🌐' : '🔒'} {r.titulo || r.slug}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {!preview.roomExists && (
                <div className="pt-2 border-t border-white/10 space-y-2.5">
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
            </div>

            {/* Tarjeta doble columna en modo Feed (fiel a Despacho Crítico + Historia de las Mentalidades) */}
            {preview.feedDespacho && (() => {
              const fd = preview.feedDespacho;
              const nivel = String(fd.nivel_fuente || fd.escalon || 'divulgacion_secundaria').toLowerCase();
              const medio = fd.medio || fd.fuente_principal || '';
              const fecha = fd.fecha_publicacion || fd.fecha_real || '';
              const cita = fd.lo_que_se_dice || fd.titular || '';
              const nucleo = fd.nucleo_verificable || fd.columna_izq_hecho || '';
              const reencuadre = fd.reencuadre_tgp || fd.columna_der_lectura_tgp || '';
              const mentalidades = fd.lectura_mentalidades || '';

              const tierButtons: Array<{
                id: 'primaria_academica' | 'divulgacion_secundaria' | 'alternativo_o_refrito';
                label: string;
                activeCls: string;
              }> = [
                {
                  id: 'primaria_academica',
                  label: 'Primaria / Académica',
                  activeCls: 'bg-[#2C3321] text-[#D2DFB8] border-[#6F8451]/70 font-semibold'
                },
                {
                  id: 'divulgacion_secundaria',
                  label: 'Divulgación 2ª mano',
                  activeCls: 'bg-[#332F1E] text-[#E6D7A8] border-[#A89355]/70 font-semibold'
                },
                {
                  id: 'alternativo_o_refrito',
                  label: 'Alternativo / Opinión pública',
                  activeCls: 'bg-[#382722] text-[#E8BFB3] border-[#B4705C]/70 font-semibold'
                }
              ];

              return (
                <div className="rounded-2xl bg-[#222413] border border-[#8E8B70]/35 overflow-hidden">
                  <div className="px-4 py-2.5 bg-[#1B1D0F] border-b border-[#8E8B70]/25 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] uppercase tracking-[0.18em] text-[#C4BE95] font-semibold">
                      Despacho Crítico · Feed 2 col
                    </span>
                    <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Escalón de fuente">
                      {tierButtons.map((tb) => (
                        <button
                          key={tb.id}
                          type="button"
                          onClick={() => updateFeedNivelInDraft(tb.id)}
                          className={`px-2.5 py-0.5 rounded-full text-[10.5px] border cursor-pointer transition-colors ${
                            nivel === tb.id
                              ? tb.activeCls
                              : 'bg-transparent border-[#8E8B70]/25 text-[#A5A28E] hover:text-[#ECE9DF]'
                          }`}
                        >
                          {tb.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#8E8B70]/25 text-xs">
                    <div className="p-4 space-y-2.5">
                      <div className="text-[10px] uppercase tracking-[0.15em] text-[#B8B49A] font-semibold">
                        Columna 1 · Lo que circula
                      </div>
                      {(medio || fecha || fd.estado_temporal) && (
                        <div className="flex flex-wrap gap-1.5 text-[10.5px]">
                          {medio && (
                            <span className="px-2 py-0.5 rounded bg-[#2B2E1A] border border-[#8E8B70]/30 text-[#E6E2D5]">
                              {medio}
                            </span>
                          )}
                          {fecha && (
                            <span className="px-2 py-0.5 rounded bg-[#2B2E1A] border border-[#8E8B70]/30 text-[#CFCBBE]">
                              {fecha}
                            </span>
                          )}
                          {fd.estado_temporal && (
                            <span className="px-2 py-0.5 rounded bg-[#2B2E1A] border border-[#C4BE95]/35 text-[#D8D1A8]">
                              {fd.estado_temporal}
                            </span>
                          )}
                        </div>
                      )}
                      {cita && (
                        <blockquote className="m-0 rounded-xl bg-[#181A0D] border border-[#8E8B70]/25 border-l-2 border-l-[#C4BE95] px-3 py-2.5 text-[#E8E4D8] italic leading-relaxed">
                          “{cita}”
                        </blockquote>
                      )}
                    </div>
                    <div className="p-4 space-y-3 bg-[#1F2112]">
                      <div className="text-[10px] uppercase tracking-[0.15em] text-[#8BB4E0] font-semibold">
                        Columna 2 · Evidencia y Reencuadre TGP
                      </div>
                      <div className="space-y-1">
                        <div className="text-[10px] uppercase tracking-[0.14em] text-[#A6C478] font-semibold">
                          Núcleo verificable
                        </div>
                        <p className="text-[#ECE9DF] leading-relaxed">{nucleo || '—'}</p>
                      </div>
                      <div className="pt-2.5 border-t border-[#8E8B70]/25 space-y-1">
                        <div className="text-[10px] uppercase tracking-[0.14em] text-[#C4BE95] font-semibold">
                          Reencuadre TGP
                        </div>
                        <p className="text-[#DDD9CC] leading-relaxed">{reencuadre || '—'}</p>
                      </div>
                      {mentalidades && (
                        <div className="pt-2.5 border-t border-[#8E8B70]/25 space-y-1">
                          <div className="text-[10px] uppercase tracking-[0.14em] text-[#D5BFF5] font-semibold">
                            Lectura de mentalidades
                          </div>
                          <p className="text-[#E3DFF0] leading-relaxed">{mentalidades}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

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
                <ul className="space-y-2 max-h-80 overflow-y-auto pr-1 text-xs">
                  {(preview.nodesPreview || []).map((n) => (
                    <li
                      key={n.slug}
                      className="rounded-lg bg-[#24262C] border border-white/5 px-2.5 py-2 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-[#F5F3EE] truncate">{n.label}</div>
                          <div className="text-[11px] text-[#9FA4AE] truncate">
                            {n.epoch ? `${n.epoch} · ` : ''}
                            {n.slug}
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
                      </div>

                      {n.possibleExistingMatch && (
                        <button
                          type="button"
                          onClick={() => mergeNodeWithExisting(n.slug, n.possibleExistingMatch!)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg bg-[#8BB4E0]/12 hover:bg-[#8BB4E0]/22 border border-[#8BB4E0]/40 text-[11px] text-[#A8C7FA] font-medium cursor-pointer transition-colors"
                        >
                          🔗 Fusionar con existente: {n.possibleExistingMatch.label}
                        </button>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                        <select
                          aria-label={`Tipo D1 de ${n.label}`}
                          value={n.type}
                          onChange={(e) => updateNodeInDraft(n.slug, { type: e.target.value })}
                          className="px-2 py-1 rounded bg-[#16171B] border border-white/10 text-[#E6E3DC] outline-none cursor-pointer"
                        >
                          <option value="obra">obra</option>
                          <option value="autor">autor</option>
                          <option value="concepto">concepto</option>
                          <option value="acontecimiento">acontecimiento</option>
                        </select>

                        <select
                          aria-label={`Subtipo de ${n.label}`}
                          value={n.subtipo_sem || n.subtipo_entidad}
                          onChange={(e) => updateNodeInDraft(n.slug, { subtipo_sem: e.target.value })}
                          className="px-2 py-1 rounded bg-[#16171B] border border-white/10 text-[#E6E3DC] outline-none cursor-pointer"
                        >
                          <option value="artefacto">artefacto</option>
                          <option value="persona">persona</option>
                          <option value="yacimiento">yacimiento</option>
                          <option value="texto_fuente">texto_fuente</option>
                          <option value="hecho">hecho</option>
                          <option value="concepto">concepto</option>
                          <option value="institucion">institucion</option>
                        </select>

                        <select
                          aria-label={`Función editorial de ${n.label}`}
                          value={n.funcion_editorial || 'bisagra_genealogica'}
                          onChange={(e) => updateNodeInDraft(n.slug, { funcion_editorial: e.target.value })}
                          className="px-2 py-1 rounded bg-[#16171B] border border-white/10 text-[#C4BE95] outline-none cursor-pointer"
                        >
                          {FUNCION_EDITORIAL_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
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
