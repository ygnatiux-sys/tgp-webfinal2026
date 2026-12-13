/**
 * src/pages/api/bento-graph/nodes.ts
 * Endpoint aislado para gestión de Hubs y Nodos (con soporte M:N en `bento_hub_nodes`
 * y sincronización automática de imágenes a .WebP en R2).
 */

import type { APIRoute } from 'astro';
import {
  fetchFullBentoGraph,
  upsertBentoHub,
  upsertBentoNode,
  getBentoR2,
  type BentoHub,
  type BentoNode
} from '../../../lib/bentoGraphDb';
import {
  transmuteImageArrayToR2,
  transmuteImageToR2Webp
} from '../../../lib/bentoImageTransmuter';


export const GET: APIRoute = async ({ request, locals }) => {
  const url = new URL(request.url);
  const hubId = url.searchParams.get('hub_id') || undefined;

  try {
    const graphData = await fetchFullBentoGraph(locals, hubId);
    return new Response(JSON.stringify({ ok: true, ...graphData }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Error leyendo DB_BENTO_GRAPH' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const body = await request.json();
    const runtimeEnv = (locals as any)?.runtime?.env || {};
    const vaultPin =
      runtimeEnv.VAULT_PIN ||
      (typeof process !== 'undefined' ? process.env?.VAULT_PIN : '') ||
      '';
    const r2Bucket = getBentoR2(locals);

    // 1. CREAR / ACTUALIZAR HUB (Hipernodo)
    if (body.action === 'upsert-hub') {
      const rawTitle = (body.title || '').trim();
      if (!rawTitle) {
        return new Response(JSON.stringify({ ok: false, error: 'Título del Hub requerido' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        });
      }

      const id =
        body.id ||
        `hub-${rawTitle
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')}`;

      let coverUrl = body.cover_image_url || '';
      if (coverUrl) {
        const transmuted = await transmuteImageToR2Webp(coverUrl, {
          title: id,
          topic: 'bento-graph/hubs',
          vaultPin,
          r2Bucket
        });
        coverUrl = transmuted.r2WebpUrl;
      }

      const hub: BentoHub = {
        id,
        title: rawTitle,
        era: body.era || '',
        description: body.description || '',
        cover_image_url: coverUrl,
        parent_hub_id: body.parent_hub_id || null,
        created_at: new Date().toISOString()
      };

      const savedHub = await upsertBentoHub(locals, hub);
      return new Response(JSON.stringify({ ok: true, hub: savedHub }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    // 2. CREAR / ACTUALIZAR NODO BENTO 1x1 + RELACIÓN MULTI-HUB (M:N)
    const label = (body.label || '').trim();
    if (!label) {
      return new Response(JSON.stringify({ ok: false, error: 'Nombre (label) del nodo requerido' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const id =
      body.id ||
      `node-${label
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')}`;

    // Procesar array de imágenes seleccionadas -> convertir a .WebP y sincronizar en R2
    const rawImages: string[] = Array.isArray(body.images_array)
      ? body.images_array
      : typeof body.images_array_json === 'string'
        ? JSON.parse(body.images_array_json || '[]')
        : body.primary_image_url
          ? [body.primary_image_url]
          : [];

    const r2WebpImages = await transmuteImageArrayToR2(rawImages, {
      title: id,
      topic: 'bento-graph/nodes',
      vaultPin,
      r2Bucket
    });

    const primaryImageUrl = r2WebpImages[0] || body.primary_image_url || '';

    const hubIds: string[] = Array.isArray(body.hub_ids)
      ? body.hub_ids
      : body.hub_id
        ? [body.hub_id]
        : [];

    const validTypes = ['autor', 'obra', 'concepto', 'acontecimiento'] as const;
    const nodeType = validTypes.includes(body.type) ? body.type : 'autor';

    const node: BentoNode = {
      id,
      label,
      type: nodeType,
      google_kg_id: body.google_kg_id || '',
      wikidata_qid: body.wikidata_qid || '',
      primary_image_url: primaryImageUrl,
      images_array_json: JSON.stringify(r2WebpImages),
      summary: body.summary || '',
      epoch: body.epoch || '',
      status: body.status === 'auto_soma_pending' ? 'auto_soma_pending' : 'grounded',
      metadata_json:
        typeof body.metadata_json === 'string'
          ? body.metadata_json
          : JSON.stringify(body.metadata || {})
    };

    const savedNode = await upsertBentoNode(locals, node, hubIds);

    return new Response(
      JSON.stringify({
        ok: true,
        node: savedNode,
        syncedR2Images: r2WebpImages
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  } catch (err: any) {
    console.error('[api/bento-graph/nodes] Error:', err);
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Error guardando nodo en DB_BENTO_GRAPH' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

