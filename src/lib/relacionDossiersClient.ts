/**
 * src/lib/relacionDossiersClient.ts
 * Caché en memoria compartida para `grafo_relacion_dossiers` (Nivel 1 / Nivel 2 / Nota crítica).
 * Carga perezosa (lazy): 0 bytes de consulta D1 al abrir el grafo; se pide una sola vez
 * la primera vez que el lector pasa sobre una arista o abre el panel EXPEDIENTE.
 */

export interface DossierFuenteVerificada {
  autor: string;
  titulo: string;
  publicacion?: string;
  anio?: string;
  detalle?: string;
}

export interface RelacionDossier {
  id: string;
  relacion_id: string;
  slug: string;
  etiqueta_codigo: string;
  etiqueta_humana: string;
  fecha_origen?: number | null;
  fecha_destino?: number | null;
  delta_anios?: number | null;
  etiqueta_temporal?: string | null;
  matiz_editorial?: string | null;
  titulo_cruce?: string | null;
  resumen_nivel1: string;
  brief_nivel2?: string | null;
  tiene_nota_critica: boolean;
  titulo_nota_critica?: string | null;
  nota_critica?: string | null;
  fuentes_verificadas: DossierFuenteVerificada[];
  destacado: boolean;
  url_articulo?: string | null;
  estado: 'borrador' | 'en_revision' | 'aprobado' | 'obsoleto' | string;
  version_prompt?: string | null;
  hash_fuente: string;
  creado_por: string;
  revisado_por?: string | null;
  updated_at?: string;
}

const cacheByRelacionId = new Map<string, RelacionDossier>();
let loaded = false;
let inflight: Promise<Map<string, RelacionDossier>> | null = null;
const listeners = new Set<() => void>();

export function getCachedRelacionDossier(relacionId?: string | null): RelacionDossier | null {
  if (!relacionId) return null;
  return cacheByRelacionId.get(relacionId) || null;
}

export function isRelacionDossiersLoaded(): boolean {
  return loaded;
}

export function subscribeRelacionDossiers(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function ensureRelacionDossiersLoaded(): Promise<Map<string, RelacionDossier>> {
  if (loaded) return Promise.resolve(cacheByRelacionId);
  if (inflight) return inflight;

  inflight = fetch('/api/bento-graph/relacion-dossiers')
    .then(async (res) => {
      if (!res.ok) return cacheByRelacionId;
      const data = await res.json().catch(() => ({}));
      const list = Array.isArray(data?.dossiers) ? data.dossiers : [];
      for (const d of list) {
        if (d?.relacion_id) {
          cacheByRelacionId.set(String(d.relacion_id), d as RelacionDossier);
        }
      }
      loaded = true;
      listeners.forEach((fn) => {
        try {
          fn();
        } catch {}
      });
      return cacheByRelacionId;
    })
    .catch(() => cacheByRelacionId)
    .finally(() => {
      inflight = null;
    });

  return inflight;
}
