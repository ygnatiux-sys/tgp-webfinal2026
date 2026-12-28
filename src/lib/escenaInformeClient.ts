/**
 * src/lib/escenaInformeClient.ts
 * Caché en memoria de sesión para lecturas por clave de `grafo_escenas_informes` + `grafo_notas_rag_ancladas`.
 * Alternar entre las solapas Escena | Informe | Notas RAG no dispara nuevas consultas a D1.
 */

export interface EscenaNodoCurado {
  nodo_id: string;
  nombre: string;
  anio_nacimiento?: number | null;
  anio_muerte?: number | null;
  anio_obra_ancla?: number | null;
  obra_ancla?: string | null;
  editorial?: string | null;
  rol_en_linaje?: string | null;
}

export interface EscenaNotaRag {
  id: string;
  clave_canonica: string;
  nodo_id?: string | null;
  orden: number;
  autor: string;
  obra: string;
  anio?: number | null;
  editorial_o_contexto?: string | null;
  cita_o_sintesis: string;
  tipo_nota: 'fuente_primaria' | 'critica_academica' | 'fragmento_turso' | string;
  turso_libro_id?: string | null;
  turso_fragmento_id?: string | null;
  estado_verificacion: string;
}

export interface EscenaInformeCurado {
  clave_canonica: string;
  sala_id: string;
  capa: 'analitica' | 'analogica' | 'mixta' | string;
  relacion_tipo: string;
  titulo: string;
  rango_anios_obras?: string | null;
  rango_anios_biograficos?: string | null;
  escala_temporal?: string | null;
  clasificacion_009?: Record<string, any> | null;
  nodos_ordenados: EscenaNodoCurado[];
  escena_resumen: string;
  informe_estructurado: {
    tesis?: string;
    secuencia_comentada?: Array<{ nodo_id?: string; hito: string; funcion: string }>;
    limite_de_prueba?: string;
  };
  hash_fuentes: string;
  modelo_generador: string;
  estado: string;
  actualizado_en?: string;
  notas_rag: EscenaNotaRag[];
}

const sessionCache = new Map<string, EscenaInformeCurado | null>();

export function buildCanonicalSceneKey(
  salaId: string,
  capa: string,
  relacionTipo: string,
  nodeIds: string[]
): string {
  const sorted = Array.from(new Set(nodeIds)).sort().join(',');
  return `${salaId}|${capa}|${relacionTipo.toUpperCase()}|${sorted}`;
}

export async function fetchEscenaInforme(params: {
  clave?: string;
  sala?: string;
  relacion?: string;
  capa?: string;
}): Promise<EscenaInformeCurado | null> {
  const cacheKey = params.clave || `${params.sala || ''}|${params.capa || ''}|${params.relacion || ''}`;
  if (sessionCache.has(cacheKey)) {
    return sessionCache.get(cacheKey) ?? null;
  }

  const qs = new URLSearchParams();
  if (params.clave) qs.set('clave', params.clave);
  if (params.sala) qs.set('sala', params.sala);
  if (params.relacion) qs.set('relacion', params.relacion);
  if (params.capa) qs.set('capa', params.capa);

  try {
    const res = await fetch(`/api/bento-graph/escena-informe?${qs.toString()}`);
    if (!res.ok) {
      sessionCache.set(cacheKey, null);
      return null;
    }
    const data = await res.json().catch(() => ({}));
    const item: EscenaInformeCurado | null = data?.encontrado && data?.informe ? data.informe : null;
    sessionCache.set(cacheKey, item);
    return item;
  } catch {
    return null;
  }
}
