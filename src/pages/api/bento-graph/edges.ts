/**
 * src/pages/api/bento-graph/edges.ts
 * Endpoint aislado para gestión de Aristas Documentadas (`bento_edges`) con sincronización
 * automática de imágenes de libros/manuscritos a .WebP en R2.
 */

import type { APIRoute } from 'astro';
import {
  fetchFullBentoGraph,
  upsertBentoEdge,
  getBentoR2,
  type BentoEdge
} from '../../../lib/bentoGraphDb';
import { transmuteImageArrayToR2 } from '../../../lib/bentoImageTransmuter';
import { normalizeConnectorAndCategory } from '../../../lib/graphOntology';


export const GET: APIRoute = async ({ locals }) => {
  try {
    const graphData = await fetchFullBentoGraph(locals);
    return new Response(JSON.stringify({ ok: true, edges: graphData.edges }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Error leyendo aristas' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const body = await request.json();
    const { source_id, target_id, relation_label } = body;

    if (!source_id || !target_id || !relation_label) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'source_id, target_id y relation_label son obligatorios'
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const runtimeEnv = (locals as any)?.runtime?.env || {};
    const vaultPin =
      runtimeEnv.VAULT_PIN ||
      (typeof process !== 'undefined' ? process.env?.VAULT_PIN : '') ||
      '';
    const r2Bucket = getBentoR2(locals);

    const id =
      body.id ||
      `edge-${source_id.replace(/^node-/, '')}-${target_id.replace(/^node-/, '')}-${Date.now().toString(36)}`;

    const rawEdgeImages: string[] = Array.isArray(body.edge_images_array)
      ? body.edge_images_array
      : body.edge_image_url
        ? [body.edge_image_url]
        : [];

    const r2WebpEdgeImages = await transmuteImageArrayToR2(rawEdgeImages, {
      title: id,
      topic: 'bento-graph/edges',
      vaultPin,
      r2Bucket
    });

    const primaryEdgeImage = r2WebpEdgeImages[0] || body.edge_image_url || '';

    const { category, relationType } = normalizeConnectorAndCategory(
      body.relation_type,
      body.category,
      relation_label
    );
    const weight = Math.max(1, Math.min(10, Number(body.weight) || 5));
    const bookSource = (body.book_or_source_title || body.evidence_book || '').trim();

    const edge: BentoEdge = {
      id,
      source_id,
      target_id,
      category,
      relation_type: relationType,
      relation_label: (relation_label || relationType).trim(),
      weight,
      book_or_source_title: bookSource,
      evidence_book: bookSource,
      edge_image_url: primaryEdgeImage,
      edge_images_array_json: JSON.stringify(r2WebpEdgeImages),
      evidence_note: (body.evidence_note || '').trim(),
      metadata_json: typeof body.metadata_json === 'string' ? body.metadata_json : JSON.stringify(body.metadata || {})
    };

    const savedEdge = await upsertBentoEdge(locals, edge);

    return new Response(
      JSON.stringify({
        ok: true,
        edge: savedEdge,
        syncedR2EdgeImages: r2WebpEdgeImages
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    console.error('[api/bento-graph/edges] Error:', err);
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Error guardando arista' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

