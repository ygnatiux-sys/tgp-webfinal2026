/**
 * src/components/bento-graph/canvas/BentoBatchImportModal.tsx
 * Modal privado "+ Importar lote" (Pegar JSON / Modo rápido Flash -> Aduana -> Aprobar lote)
 * Extraído de BentoDissectionView.tsx para mantener modularidad.
 */

import React, { useState } from 'react';

export const MAESTRO_SUB_MAP: Record<string, string[]> = {
  SITUADO_EN: ['marco_espacio_tiempo', 'pertenece_a'],
  DERIVA_DE: ['genealogia_o_influencia', 'autoria_o_fuente'],
  DESMONTA_A: ['refuta_o_corrige', 'rompe_o_polemiza'],
  MUTA_EN: ['metamorfosis_soporte', 'reemplaza_o_retoma'],
  RESUENA_CON: ['paralelo_mitico_simbolico', 'tecnica_convergente'],
  ENCARNA_HIPOTESIS: ['simboliza', 'sintoma_de']
};

interface BentoBatchImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  activePuzzleSlug?: string | null;
  activePuzzleEstado?: 'borrador' | 'publicado' | null;
  tursoEndpoint?: string;
  onRefreshGraph?: () => void;
  onOpenTursoSync?: () => void;
}

export function BentoBatchImportModal({
  isOpen,
  onClose,
  activePuzzleSlug = null,
  activePuzzleEstado = null,
  tursoEndpoint = '/api/bento-graph/smart-assistant',
  onRefreshGraph,
  onOpenTursoSync
}: BentoBatchImportModalProps) {
  const [importTab, setImportTab] = useState<'json' | 'raw'>('json');
  const [importJsonText, setImportJsonText] = useState<string>('');
  const [importRawText, setImportRawText] = useState<string>('');
  const [importTemplateCopied, setImportTemplateCopied] = useState<boolean>(false);
  const [importConverting, setImportConverting] = useState<boolean>(false);
  const [importSubmitting, setImportSubmitting] = useState<boolean>(false);
  const [submitProgress, setSubmitProgress] = useState<string | null>(null);
  const [importApproving, setImportApproving] = useState<boolean>(false);
  const [approvedSuccess, setApprovedSuccess] = useState<boolean>(false);
  const [importFeedback, setImportFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [importPreview, setImportPreview] = useState<{
    valid: boolean;
    hasMissingSubArista: boolean;
    puzzleSlug: string;
    nodesCount: number;
    edgesCount: number;
    errors: string[];
    warnings: string[];
    payload: any;
  } | null>(null);
  const [ingestedBatchIds, setIngestedBatchIds] = useState<{
    nodeIds: string[];
    edgeIds: string[];
  } | null>(null);

  if (!isOpen) return null;

  const buildGeminiBatchTemplate = () => {
    const slug = activePuzzleSlug || 'gnosticismo';
    return JSON.stringify(
      {
        puzzle_slug: slug,
        _instrucciones: {
          nota: 'Cada arista DEBE incluir relation_type y sub_arista exactos de esta tabla:',
          sub_aristas_validas_por_conector: MAESTRO_SUB_MAP,
          regla_deriva_de: 'source_ref = Posterior/Derivado -> target_ref = Precursor/Matriz'
        },
        nodes: [
          {
            label: 'Ejemplo Autor Posterior',
            slug: 'ejemplo-autor-posterior',
            type: 'autor',
            subtipo_entidad: 'persona',
            wikidata_qid: null,
            year_start: 150,
            year_end: 215,
            epoch: 'Siglo II d.C.',
            summary: 'Síntesis breve verificada.'
          },
          {
            label: 'Ejemplo Matriz Precursora',
            slug: 'ejemplo-matriz-precursora',
            type: 'concepto',
            subtipo_entidad: 'concepto_simbolo',
            wikidata_qid: null,
            year_start: null,
            year_end: null,
            epoch: 'Antigüedad Tardía',
            summary: 'Concepto o escuela matriz.'
          }
        ],
        edges: [
          {
            source_ref: 'ejemplo-autor-posterior',
            target_ref: 'ejemplo-matriz-precursora',
            relation_type: 'DERIVA_DE',
            sub_arista: 'genealogia_o_influencia',
            relation_label: 'Deriva de la tradición',
            nivel_certeza: 'verificado',
            fuente: 'Autor, Título del Libro (Año), p. X',
            nota_breve: 'Cita o evidencia documental breve.'
          }
        ]
      },
      null,
      2
    );
  };

  const validateAndPreviewBatch = (rawJson: string, extraWarnings: string[] = []) => {
    setImportFeedback(null);
    setIngestedBatchIds(null);
    setApprovedSuccess(false);
    let parsed: any;
    try {
      parsed = JSON.parse(rawJson);
    } catch (e: any) {
      setImportPreview({
        valid: false,
        hasMissingSubArista: false,
        puzzleSlug: activePuzzleSlug || '',
        nodesCount: 0,
        edgesCount: 0,
        errors: [`JSON inválido: ${e?.message || 'error de sintaxis'}`],
        warnings: [],
        payload: null
      });
      return;
    }

    const errs: string[] = [];
    const warns: string[] = [...extraWarnings];
    let hasMissingSubArista = false;
    const pSlug = String(activePuzzleSlug || parsed?.puzzle_slug || '')
      .trim()
      .toLowerCase();
    const validSlug = Boolean(pSlug && /^[a-z0-9-]+$/.test(pSlug));
    if (!validSlug) {
      errs.push('Falta puzzle_slug válido (ej. gnosticismo).');
    }

    const batchNodes = Array.isArray(parsed?.nodes) ? parsed.nodes : [];
    const batchEdges = Array.isArray(parsed?.edges) ? parsed.edges : [];
    if (batchNodes.length === 0 && batchEdges.length === 0) {
      errs.push('El lote debe incluir al menos 1 nodo o 1 arista.');
    }

    const validNodes: any[] = [];
    batchNodes.forEach((n: any, idx: number) => {
      const nodeErrs: string[] = [];
      if (!String(n?.label || '').trim()) nodeErrs.push(`Nodo[${idx}]: falta label.`);
      if (!['autor', 'obra', 'concepto', 'acontecimiento'].includes(String(n?.type || ''))) {
        nodeErrs.push(`Nodo[${idx}] (${n?.label || '?'}): type inválido '${n?.type}'.`);
      }
      if (nodeErrs.length > 0) errs.push(...nodeErrs);
      else validNodes.push(n);
    });

    const validEdges: any[] = [];
    batchEdges.forEach((e: any, idx: number) => {
      const edgeErrs: string[] = [];
      const rel = String(e?.relation_type || '').trim();
      const sub = String(e?.sub_arista || '').trim();
      const fuente = String(e?.fuente || e?.book_or_source_title || '').trim();
      const validSubs = MAESTRO_SUB_MAP[rel];
      if (!validSubs) {
        edgeErrs.push(`Arista[${idx}]: relation_type '${rel}' inválido.`);
      } else if (!validSubs.includes(sub)) {
        if (!sub) hasMissingSubArista = true;
        edgeErrs.push(
          `Arista[${idx}]: sub_arista '${sub}' no corresponde a '${rel}'. Válidas: ${validSubs.join(' | ')}`
        );
      }
      if (!String(e?.relation_label || '').trim()) {
        edgeErrs.push(`Arista[${idx}]: falta relation_label.`);
      }
      if (!fuente) {
        edgeErrs.push(`Arista[${idx}]: falta fuente bibliográfica obligatoria.`);
      } else if (fuente.includes('[CITAR FUENTE]')) {
        warns.push(`Arista[${idx}]: contiene marcador [CITAR FUENTE]; completá la fuente antes de aprobar.`);
      }
      if (!(e?.source_ref || e?.source_qid || e?.source_slug || e?.source_id)) {
        edgeErrs.push(`Arista[${idx}]: falta source_ref.`);
      }
      if (!(e?.target_ref || e?.target_qid || e?.target_slug || e?.target_id)) {
        edgeErrs.push(`Arista[${idx}]: falta target_ref.`);
      }
      if (edgeErrs.length > 0) errs.push(...edgeErrs);
      else validEdges.push(e);
    });

    const canSubmit = validSlug && (validNodes.length > 0 || validEdges.length > 0);
    setImportPreview({
      valid: canSubmit,
      hasMissingSubArista,
      puzzleSlug: pSlug,
      nodesCount: validNodes.length,
      edgesCount: validEdges.length,
      errors: errs,
      warnings: warns,
      payload: canSubmit ? { ...parsed, puzzle_slug: pSlug, nodes: validNodes, edges: validEdges } : null
    });
  };

  const handleAutoFillMissingSubAristas = () => {
    try {
      const parsed = JSON.parse(importJsonText);
      const batchEdges = Array.isArray(parsed?.edges) ? parsed.edges : [];
      let filledCount = 0;
      const updatedEdges = batchEdges.map((e: any) => {
        const rel = String(e?.relation_type || '').trim();
        const sub = String(e?.sub_arista || '').trim();
        const validSubs = MAESTRO_SUB_MAP[rel];
        if (validSubs && !sub) {
          filledCount++;
          return { ...e, sub_arista: validSubs[0] };
        }
        return e;
      });
      const updatedJson = JSON.stringify({ ...parsed, edges: updatedEdges }, null, 2);
      setImportJsonText(updatedJson);
      validateAndPreviewBatch(updatedJson, [
        `Se autocompletaron ${filledCount} sub_aristas faltantes con el valor por defecto de su conector maestro.`
      ]);
    } catch {}
  };

  const handleConvertRawWithFlash = async () => {
    if (!importRawText.trim()) return;
    setImportConverting(true);
    setImportFeedback(null);
    try {
      const res = await fetch(tursoEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'raw-to-batch',
          prompt: importRawText.trim(),
          puzzleSlug: activePuzzleSlug || 'gnosticismo'
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        throw new Error(
          'Protegido: iniciá sesión desde grafo.thegreatpuzzleproject.com con Cloudflare Access'
        );
      }
      if (!res.ok || !data?.ok || !data?.batch) {
        throw new Error(data?.error || `Error HTTP ${res.status}`);
      }
      const formatted = JSON.stringify(data.batch, null, 2);
      setImportJsonText(formatted);
      validateAndPreviewBatch(formatted);
      setImportTab('json');
    } catch (err: any) {
      setImportFeedback({ type: 'err', text: err?.message || 'Error convirtiendo texto con Flash.' });
    } finally {
      setImportConverting(false);
    }
  };

  const handleSendToAduana = async () => {
    if (!importPreview?.valid || !importPreview.payload) return;
    setImportSubmitting(true);
    setSubmitProgress(null);
    setImportFeedback(null);
    setApprovedSuccess(false);
    try {
      const pSlug = importPreview.payload.puzzle_slug;
      const allNodes: any[] = Array.isArray(importPreview.payload.nodes) ? importPreview.payload.nodes : [];
      const allEdges: any[] = Array.isArray(importPreview.payload.edges) ? importPreview.payload.edges : [];
      const CHUNK = 15;
      const nodeChunks: any[][] = [];
      for (let i = 0; i < allNodes.length; i += CHUNK) nodeChunks.push(allNodes.slice(i, i + CHUNK));
      const edgeChunks: any[][] = [];
      for (let i = 0; i < allEdges.length; i += CHUNK) edgeChunks.push(allEdges.slice(i, i + CHUNK));

      const totalSteps = nodeChunks.length + edgeChunks.length;
      let step = 0;
      let nodesUpserted = 0;
      let edgesUpserted = 0;
      const accNodeIds = new Set<string>();
      const accEdgeIds = new Set<string>();
      const accErrors: string[] = [];

      const postChunk = async (nodesPart: any[], edgesPart: any[]) => {
        step++;
        setSubmitProgress(`Bloque ${step}/${totalSteps}...`);
        const res = await fetch('/api/v1/colab-ingest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ puzzle_slug: pSlug, nodes: nodesPart, edges: edgesPart })
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          throw new Error(
            'Protegido: iniciá sesión desde grafo.thegreatpuzzleproject.com con Cloudflare Access'
          );
        }
        if (!res.ok && !data?.aduana) {
          accErrors.push(data?.error || `Bloque ${step}: HTTP ${res.status}`);
          return;
        }
        nodesUpserted += Number(data?.aduana?.nodes_upserted || 0);
        edgesUpserted += Number(data?.aduana?.edges_upserted || 0);
        for (const id of data?.aduana?.node_ids || []) accNodeIds.add(id);
        for (const id of data?.aduana?.edge_ids || []) accEdgeIds.add(id);
        if (Array.isArray(data?.errors)) accErrors.push(...data.errors);
      };

      for (const nc of nodeChunks) await postChunk(nc, []);
      for (const ec of edgeChunks) await postChunk([], ec);

      const nodeIds = Array.from(accNodeIds);
      const edgeIds = Array.from(accEdgeIds);
      setIngestedBatchIds({ nodeIds, edgeIds });
      const errNote =
        accErrors.length > 0 ? ` (con ${accErrors.length} avisos: ${accErrors[0]})` : '';
      setImportFeedback({
        type: 'ok',
        text: `Enviado a Aduana en pendiente (${totalSteps} bloques): ${nodesUpserted} nodos · ${edgesUpserted} aristas${errNote}.`
      });
    } catch (err: any) {
      setImportFeedback({ type: 'err', text: err?.message || 'Error enviando lote a Aduana.' });
    } finally {
      setImportSubmitting(false);
      setSubmitProgress(null);
    }
  };

  const handleApproveBatchNow = async () => {
    if (!ingestedBatchIds) return;
    if (ingestedBatchIds.nodeIds.length === 0 && ingestedBatchIds.edgeIds.length === 0) {
      setImportFeedback({ type: 'err', text: 'No hay IDs nuevos de este lote para aprobar.' });
      return;
    }
    setImportApproving(true);
    setImportFeedback(null);
    try {
      const res = await fetch('/api/v1/aduana', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'approve',
          node_ids: ingestedBatchIds.nodeIds,
          edge_ids: ingestedBatchIds.edgeIds
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        throw new Error(
          'Protegido: iniciá sesión desde grafo.thegreatpuzzleproject.com con Cloudflare Access'
        );
      }
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `Error HTTP ${res.status}`);
      }
      setImportFeedback({
        type: 'ok',
        text: `✓ Lote aprobado en D1 (${ingestedBatchIds.nodeIds.length} nodos · ${ingestedBatchIds.edgeIds.length} aristas). Grafo actualizado.`
      });
      setIngestedBatchIds(null);
      setApprovedSuccess(true);
      onRefreshGraph?.();
    } catch (err: any) {
      setImportFeedback({ type: 'err', text: err?.message || 'Error aprobando el lote.' });
    } finally {
      setImportApproving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={() => !importSubmitting && !importApproving && onClose()}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl bg-[#121413] border border-[#DFBE82]/35 shadow-2xl overflow-hidden text-[#F2EDE4]"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="shrink-0 px-5 py-4 bg-[#161513] border-b border-[#DFBE82]/20 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#DFBE82]">
              Ingesta Curada · Aduana TGP
            </div>
            <h3 className="font-gloock text-xl text-[#F7F4EC]">
              + Importar lote{' '}
              {activePuzzleSlug ? (
                <span className="text-sm font-mono text-[#DFBE82] ml-1">
                  → {activePuzzleEstado === 'publicado' ? '🌐' : '🔒'} {activePuzzleSlug}
                </span>
              ) : null}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-[#121413] border border-white/12 p-0.5 text-[11px] font-mono">
              <button
                type="button"
                onClick={() => setImportTab('json')}
                className={`px-3 py-1 rounded-md cursor-pointer transition ${
                  importTab === 'json'
                    ? 'bg-[#DFBE82] text-[#121413] font-semibold'
                    : 'text-[#ABA69B] hover:text-white'
                }`}
              >
                Pegar JSON
              </button>
              <button
                type="button"
                onClick={() => setImportTab('raw')}
                className={`px-3 py-1 rounded-md cursor-pointer transition ${
                  importTab === 'raw'
                    ? 'bg-[#DFBE82] text-[#121413] font-semibold'
                    : 'text-[#ABA69B] hover:text-white'
                }`}
              >
                ✦ Modo rápido (Texto → Flash)
              </button>
            </div>
            <button
              type="button"
              disabled={importSubmitting || importApproving}
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-[#1C1B18] hover:bg-[#272520] border border-white/12 font-mono text-[11px] text-[#CFC9BD] hover:text-white cursor-pointer transition"
            >
              ✕ Cerrar
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
          {importTab === 'raw' ? (
            <div className="space-y-3">
              <p className="text-xs text-[#ABA69B] leading-relaxed">
                Pegá notas desordenadas, listas de autores o borradores rápidos. Gemini Flash los convertirá al esquema estricto de 6 conectores y 12 <code className="text-[#DFBE82]">sub_arista</code> (marcando <code className="text-[#DFBE82]">[CITAR FUENTE]</code> donde falte respaldo) y cargará el resultado en la pestaña <strong>Pegar JSON</strong>.
              </p>
              <textarea
                rows={9}
                value={importRawText}
                onChange={(e) => setImportRawText(e.target.value)}
                placeholder="Ej: Valentín y Basílides en Alejandría siglo II; influencia platónica media; Evangelio de la Verdad (Nag Hammadi)..."
                className="w-full rounded-xl bg-[#161513] border border-white/12 p-3 text-xs text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/60 focus:outline-none"
              />
              <button
                type="button"
                disabled={importConverting || !importRawText.trim()}
                onClick={handleConvertRawWithFlash}
                className="px-4 py-2 rounded-lg bg-[#DFBE82] hover:bg-[#E7CA94] text-[#121413] text-xs font-mono font-semibold cursor-pointer transition disabled:opacity-50"
              >
                {importConverting ? 'Convirtiendo con Gemini Flash...' : '✦ Convertir a lote con Flash'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[#ABA69B]">
                  Pegá el JSON de 5–50 nodos/aristas generado con Gemini o Colab:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(buildGeminiBatchTemplate());
                    setImportTemplateCopied(true);
                    setTimeout(() => setImportTemplateCopied(false), 1800);
                  }}
                  className="px-3 py-1 rounded-lg bg-[#1D1B17] hover:bg-[#28241E] border border-[#DFBE82]/35 text-[11px] font-mono text-[#DFBE82] cursor-pointer transition"
                >
                  {importTemplateCopied ? '✓ Plantilla copiada' : 'Copiar plantilla para Gemini'}
                </button>
              </div>

              <textarea
                rows={8}
                value={importJsonText}
                onChange={(e) => {
                  setImportJsonText(e.target.value);
                  setImportPreview(null);
                  setIngestedBatchIds(null);
                  setApprovedSuccess(false);
                }}
                placeholder='{ "puzzle_slug": "gnosticismo", "nodes": [...], "edges": [...] }'
                className="w-full rounded-xl bg-[#161513] border border-white/12 p-3 font-mono text-[11.5px] text-[#F2EDE4] placeholder-[#6E6A61] focus:border-[#DFBE82]/60 focus:outline-none"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!importJsonText.trim()}
                  onClick={() => validateAndPreviewBatch(importJsonText)}
                  className="px-3.5 py-2 rounded-lg bg-[#1E1C18] hover:bg-[#2A2721] border border-[#DFBE82]/40 text-xs font-mono text-[#DFBE82] cursor-pointer transition disabled:opacity-50"
                >
                  Validar y previsualizar
                </button>

                {importPreview?.hasMissingSubArista && (
                  <button
                    type="button"
                    onClick={handleAutoFillMissingSubAristas}
                    className="px-3.5 py-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-xs font-mono text-amber-200 cursor-pointer transition"
                  >
                    Completar sub_aristas faltantes con valor por defecto
                  </button>
                )}

                {importPreview?.valid && (
                  <button
                    type="button"
                    disabled={importSubmitting}
                    onClick={handleSendToAduana}
                    className="px-3.5 py-2 rounded-lg bg-[#DFBE82] hover:bg-[#E7CA94] text-[#121413] text-xs font-mono font-semibold cursor-pointer transition disabled:opacity-50"
                  >
                    {importSubmitting ? (submitProgress || 'Enviando...') : importPreview.errors.length > 0 ? `Enviar válidos (${importPreview.nodesCount}n / ${importPreview.edgesCount}a)` : 'Enviar a Aduana (pendiente)'}
                  </button>
                )}

                {ingestedBatchIds &&
                  (ingestedBatchIds.nodeIds.length > 0 || ingestedBatchIds.edgeIds.length > 0) && (
                    <button
                      type="button"
                      disabled={importApproving}
                      onClick={handleApproveBatchNow}
                      className="px-3.5 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-xs font-mono text-emerald-200 font-semibold cursor-pointer transition disabled:opacity-50"
                    >
                      {importApproving
                        ? 'Aprobando lote...'
                        : `✓ Aprobar este lote ahora (1 clic · ${ingestedBatchIds.nodeIds.length}n / ${ingestedBatchIds.edgeIds.length}a)`}
                    </button>
                  )}

                {approvedSuccess && onOpenTursoSync && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenTursoSync();
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#1D1B17] hover:bg-[#28241E] border border-[#DFBE82]/50 text-xs font-mono text-[#DFBE82] font-semibold cursor-pointer transition"
                  >
                    ↻ Sync libros (Turso) sobre el grafo
                  </button>
                )}
              </div>

              {importPreview && (
                <div className="rounded-xl bg-[#161513] border border-white/10 p-3 space-y-2 text-xs max-h-40 overflow-y-auto">
                  <div className="font-mono text-[#DFBE82] sticky top-0 bg-[#161513] pb-1">
                    {importPreview.nodesCount} nodos · {importPreview.edgesCount} aristas · Destino:{' '}
                    {activePuzzleEstado === 'publicado' ? '🌐' : '🔒'}{' '}
                    {importPreview.puzzleSlug || 'sin slug'}
                  </div>
                  {importPreview.errors.length > 0 && (
                    <ul className="space-y-1 text-[#F0B8A6] list-disc pl-4">
                      {importPreview.errors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  )}
                  {importPreview.warnings.length > 0 && (
                    <ul className="space-y-1 text-amber-300 list-disc pl-4">
                      {importPreview.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}
                  {importPreview.valid && importPreview.warnings.length === 0 && (
                    <div className="text-emerald-300 font-mono text-[11px]">
                      ✓ Estructura válida (6 conectores + 12 sub_aristas + fuentes). Listo para enviar a Aduana.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {importFeedback && (
            <div
              className={`rounded-xl p-3 text-xs border ${
                importFeedback.type === 'ok'
                  ? 'bg-[#142019] border-emerald-500/35 text-emerald-200'
                  : 'bg-[#221715] border-[#D97757]/40 text-[#F0B8A6]'
              }`}
            >
              {importFeedback.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
