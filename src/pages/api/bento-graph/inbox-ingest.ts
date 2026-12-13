/**
 * src/pages/api/bento-graph/inbox-ingest.ts
 * Endpoint de Ingesta Inteligente con Gemini Flash:
 * - Recibe texto libre o pegado de ChatGPT/Claude.
 * - Extrae entidades (autores, obras, conceptos), años/década, región y relaciones (maestro-discípulo, autor-obra).
 * - Busca automáticamente la imagen principal 1=1 en Wikimedia Commons (600px).
 * - Transmuta a .WebP en R2 y guarda en DB_BENTO_GRAPH con status = 'auto_soma_pending'.
 */

import type { APIRoute } from 'astro';
import {
  upsertBentoHub,
  upsertBentoNode,
  upsertBentoEdge,
  getBentoR2,
  type BentoHub,
  type BentoNode,
  type BentoEdge
} from '../../../lib/bentoGraphDb';
import { searchWikimediaImages } from '../../../lib/wikimediaSearch';
import {
  TGP_WIKI_USER_AGENT,
  ensureOptimizedWikiUrl,
  transmuteImageToR2Webp
} from '../../../lib/bentoImageTransmuter';
import { normalizeConnectorAndCategory } from '../../../lib/graphOntology';

interface ExtractedEntity {
  label: string;
  type: 'autor' | 'obra' | 'concepto' | 'acontecimiento';
  epoch: string;
  year_start?: number;
  decade?: string;
  region?: string;
  summary: string;
}

interface ExtractedRelation {
  source_label: string;
  target_label: string;
  category?: 'FILIACION' | 'TENSION' | 'RED_SOCIAL' | 'PRODUCCION' | 'ESTRUCTURAL';
  relation_type: string;
  relation_label: string;
  weight?: number;
  book_title?: string;
  evidence_book?: string;
  evidence_note?: string;
}

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    let body: any = {};
    try {
      const cloned = request.clone();
      const rawBody = await cloned.text();
      body = rawBody ? JSON.parse(rawBody) : {};
    } catch {
      try {
        body = await request.json();
      } catch {}
    }
    const rawText = (body.text || body.prompt || '').trim();
    const hubTitle = (body.hub_title || 'Escuela / Genealogía Histórica').trim();

    if (!rawText) {
      return new Response(JSON.stringify({ ok: false, error: 'Texto o prompt requerido' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const runtimeEnv = (locals as any)?.runtime?.env || {};
    let localFileKey = '';
    let localFilePin = '';
    try {
      const envRaw = (await import('node:fs')).readFileSync('.env', 'utf8');
      const mK = envRaw.match(/GEMINI_API_KEY\s*=\s*["']?([^"'\r\n]+)["']?/);
      if (mK) localFileKey = mK[1].trim();
      const mP = envRaw.match(/VAULT_PIN\s*=\s*["']?([^"'\r\n]+)["']?/);
      if (mP) localFilePin = mP[1].trim();
    } catch {}
    const geminiKey =
      runtimeEnv.GEMINI_API_KEY ||
      (typeof process !== 'undefined' ? process.env?.GEMINI_API_KEY : '') ||
      localFileKey || '';
    const vaultPin =
      runtimeEnv.VAULT_PIN ||
      (typeof process !== 'undefined' ? process.env?.VAULT_PIN : '') ||
      localFilePin || '';
    const r2Bucket = getBentoR2(locals);

    let extractedEntities: ExtractedEntity[] = [];
    let extractedRelations: ExtractedRelation[] = [];

    // Llamada a Gemini 1.5/2.0 Flash para estructurar el texto
    if (geminiKey) {
      const systemInstruction = `Sos un ontólogo e historiador de ideas para The Great Puzzle Project (TGP Graph Engine v2).
Analizá el texto o tema histórico y extraé una lista en formato JSON estricto.
REGLA CRÍTICA DE CONECTORES HISTORIOGRÁFICOS:
Cada relación en "relations" DEBE clasificarse obligatoriamente en una de estas 5 categorías ("category") y uno de los 15 conectores canónicos ("relation_type"):
1. FILIACION: "Fue discípulo de" | "Influyó en" | "Tradujo / Comentó a" | "Sistematizó a"
2. TENSION: "Polemizó con" | "Refutó / Se opuso a" | "Fue censurado por" | "Rompió con (Cisma)"
3. RED_SOCIAL: "Mantuvo correspondencia con" | "Colaboró con" | "Mecenó / Financió a" | "Perteneció a"
4. PRODUCCION: "Escribió / Fue autor de" | "Sintetizó / Sincretizó" | "Desarrolló el concepto"
5. ESTRUCTURAL: "Contiene"

Asigná también un peso histórico "weight" (entero de 1 a 10) según la intensidad documental del vínculo.

Esquema JSON requerido:
{
  "hub_title": "${hubTitle}",
  "era": "Rango de años o siglo",
  "description": "Breve descripción de la escuela o linaje",
  "entities": [
    {
      "label": "Nombre del autor, obra o concepto",
      "type": "autor" | "obra" | "concepto" | "acontecimiento",
      "epoch": "Ej: 1856 - 1939",
      "year_start": 1856,
      "decade": "1850s",
      "region": "Viena, Austria",
      "summary": "Breve síntesis biográfica de 2 líneas"
    }
  ],
  "relations": [
    {
      "source_label": "Nombre exacto de origen",
      "target_label": "Nombre exacto de destino",
      "category": "FILIACION" | "TENSION" | "RED_SOCIAL" | "PRODUCCION" | "ESTRUCTURAL",
      "relation_type": "Uno de los 15 conectores canónicos exactos",
      "relation_label": "Frase descriptiva del vínculo histórico",
      "weight": 8,
      "book_title": "Título del libro, tratado o carta probatoria",
      "evidence_note": "Nota explicativa de 1 línea con fecha o contexto"
    }
  ]
}
Respondé ÚNICAMENTE el bloque JSON válido, sin explicaciones ni markdown envolvente.`;

      const promptPayload = {
        contents: [{ parts: [{ text: `${systemInstruction}\n\nTEXTO A PROCESAR:\n${rawText}` }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2, thinkingConfig: { thinkingBudget: 0 } }
      };

      try {
        let geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(promptPayload)
          }
        );
        if (!geminiRes.ok) {
          geminiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(promptPayload)
            }
          );
        }
        if (geminiRes.ok) {
          const geminiData = await geminiRes.json();
          const rawReply = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
          const parsed = JSON.parse(rawReply);
          extractedEntities = parsed.entities || [];
          extractedRelations = parsed.relations || [];
        }
      } catch (err) {
        console.warn('[inbox-ingest] Gemini Flash warning:', err);
      }
    }

    // Fallback heurístico si no hay clave de Gemini
    if (extractedEntities.length === 0) {
      const lines = rawText.split(/[\n,;]+/).map((l: string) => l.trim()).filter(Boolean);
      extractedEntities = lines.slice(0, 8).map((line: string) => ({
        label: line,
        type: line.toLowerCase().includes('obra') || line.toLowerCase().includes('libro') ? 'obra' : 'autor',
        epoch: 'Época Histórica',
        summary: `Entidad extraída desde Inbox TGP: ${line}`
      }));
    }

    // 1. Crear Hub
    const hubId = `hub-${hubTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36)}`;
    const newHub: BentoHub = {
      id: hubId,
      title: hubTitle,
      era: extractedEntities[0]?.epoch || 'Siglo Histórico',
      description: `Ingesta desde Inbox IA TGP: ${rawText.slice(0, 140)}...`,
      created_at: new Date().toISOString()
    };
    await upsertBentoHub(locals, newHub);

    // 2. Buscar imagen 1=1 en Wikimedia para cada entidad, transmutar a .WebP en R2 y guardar Nodo
    const createdNodes: BentoNode[] = [];
    const labelToIdMap = new Map<string, string>();
    const seenNodeIds = new Set<string>();

    for (const ent of extractedEntities) {
      const baseSlug = ent.label.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36) || 'entidad';
      let nodeId = `node-${baseSlug}`;
      let suffix = 2;
      while (seenNodeIds.has(nodeId)) {
        nodeId = `node-${baseSlug}-${suffix++}`;
      }
      seenNodeIds.add(nodeId);
      labelToIdMap.set(ent.label.toLowerCase(), nodeId);

      let primaryImg = '';
      try {
        const imgs = await searchWikimediaImages(ent.label, {
          limit: 1,
          fetchCandidates: 15,
          thumbWidth: 600,
          minWidth: 350,
          minHeight: 350,
          orientation: 'any',
          userAgent: TGP_WIKI_USER_AGENT
        });
        if (imgs.length > 0) {
          const optUrl = ensureOptimizedWikiUrl(imgs[0].thumbUrl || imgs[0].originalUrl, 600);
          const transmuted = await transmuteImageToR2Webp(optUrl, {
            title: nodeId,
            topic: 'bento-graph/inbox-nodes',
            vaultPin,
            r2Bucket
          });
          primaryImg = transmuted.r2WebpUrl || optUrl;
        }
      } catch (err) {
        console.warn(`[inbox-ingest] Error buscando imagen para ${ent.label}:`, err);
      }

      const nodeObj: BentoNode = {
        id: nodeId,
        label: ent.label,
        type: ent.type || 'autor',
        primary_image_url: primaryImg,
        images_array_json: JSON.stringify(primaryImg ? [primaryImg] : []),
        summary: ent.summary || `Entidad curada por Inbox IA: ${ent.label}`,
        epoch: ent.epoch || '',
        year_start: ent.year_start,
        decade: ent.decade,
        region: ent.region,
        status: 'auto_soma_pending',
        metadata_json: JSON.stringify({ ingestedFrom: 'inbox-ia', rawPrompt: rawText })
      };

      const savedNode = await upsertBentoNode(locals, nodeObj, [hubId]);
      createdNodes.push(savedNode);
    }

    // 3. Crear Aristas genealógicas y bibliográficas
    const createdEdges: BentoEdge[] = [];
    for (const rel of extractedRelations) {
      const srcId = labelToIdMap.get(rel.source_label.toLowerCase());
      const tgtId = labelToIdMap.get(rel.target_label.toLowerCase());
      if (!srcId || !tgtId) continue;

      let bookImg = '';
      if (rel.book_title) {
        try {
          const bImgs = await searchWikimediaImages(rel.book_title, {
            limit: 1,
            fetchCandidates: 12,
            thumbWidth: 600,
            orientation: 'any',
            userAgent: TGP_WIKI_USER_AGENT
          });
          if (bImgs.length > 0) {
            bookImg = ensureOptimizedWikiUrl(bImgs[0].thumbUrl || bImgs[0].originalUrl, 600);
          }
        } catch {}
      }

      const { category, relationType } = normalizeConnectorAndCategory(
        rel.relation_type,
        rel.category,
        rel.relation_label
      );
      const bookSource = rel.book_title || rel.evidence_book || '';
      const edgeObj: BentoEdge = {
        id: `edge-inbox-${srcId.replace('node-', '')}-${tgtId.replace('node-', '')}`,
        source_id: srcId,
        target_id: tgtId,
        category,
        relation_type: relationType,
        relation_label: rel.relation_label || relationType,
        weight: Math.max(1, Math.min(10, Number(rel.weight) || 7)),
        book_or_source_title: bookSource,
        evidence_book: bookSource,
        edge_image_url: bookImg,
        evidence_note: rel.evidence_note || ''
      };

      const savedEdge = await upsertBentoEdge(locals, edgeObj);
      createdEdges.push(savedEdge);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        hub: newHub,
        createdNodes,
        createdEdges,
        count: createdNodes.length
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    console.error('[inbox-ingest] Error:', err);
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Error procesando Inbox IA', stack: err?.stack }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
