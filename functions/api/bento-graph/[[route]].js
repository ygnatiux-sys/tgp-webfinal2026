/**
 * functions/api/bento-graph/[[route]].js
 * Router central para la API de Bento Graph en Cloudflare Pages
 * TGP Graph Engine v2 + V4 (Modular)
 */

import { ensureSchema } from './shared/schema.js';
import { handleSalas } from './shared/salas.js';
import { handleSearchDual } from './handlers/searchDual.js';
import { handleNodes } from './handlers/nodes.js';
import { handleEdges } from './handlers/edges.js';
import { handlePromote } from './handlers/promote.js';
import { handleInboxIngest } from './handlers/inboxIngest.js';
import { handleRunSoma } from './handlers/runSoma.js';
import { handleSmartAssistant } from './handlers/smartAssistant.js';
import { handleSyncTursoCounts } from './handlers/syncTursoCounts.js';
import { handleRelacionDossiers } from './handlers/relacionDossiers.js';
import { handleEscenaInforme, handleMacroSalas } from './handlers/escenaInforme.js';
import { handleBodegaRoom } from './rooms/bodegaRoom.js';
import { handleFileDistillerRoom } from './rooms/fileDistillerRoom.js';
import { handleRepoHunterRoom } from './rooms/repoHunterRoom.js';
import { handleDatalakeSearchRoom, handleEntityDeepRoom } from './rooms/datalakeRoom.js';
import { handleTesinasRoom } from './rooms/tesinasRoom.js';
import { handleSemillasBridge } from './rooms/semillasBridgeRoom.js';
import { handleAduanaIa, handleAduanaAprobar } from './rooms/aduanaSemillasRoom.js';

const ROOMS_REQUIRING_SCHEMA = new Set([
  'rooms/bodega',
  'rooms/file-distiller',
  'rooms/datalake-search',
  'rooms/tesinas',
  'tesinas',
  'aduana-ia',
  'aduana-aprobar',
  'salas'
]);

const ROUTE_HANDLERS = {
  'rooms/bodega': handleBodegaRoom,
  'rooms/file-distiller': handleFileDistillerRoom,
  'rooms/repo-hunter': handleRepoHunterRoom,
  'rooms/datalake-search': handleDatalakeSearchRoom,
  'rooms/entity-deep': handleEntityDeepRoom,
  'entity-deep': handleEntityDeepRoom,
  'rooms/tesinas': handleTesinasRoom,
  'tesinas': handleTesinasRoom,
  'semillas-bridge': handleSemillasBridge,
  'aduana-ia': handleAduanaIa,
  'aduana-aprobar': handleAduanaAprobar,
  'search-dual': handleSearchDual,
  'salas': handleSalas,
  'nodes': handleNodes,
  'edges': handleEdges,
  'promote': handlePromote,
  'inbox-ingest': handleInboxIngest,
  'run-soma': handleRunSoma,
  'smart-assistant': handleSmartAssistant,
  'sync-turso-counts': handleSyncTursoCounts,
  'relacion-dossiers': handleRelacionDossiers,
  'escena-informe': handleEscenaInforme,
  'macro-salas': handleMacroSalas
};

export async function onRequest(context) {
  const { request, env, params } = context;
  const routeParts = Array.isArray(params.route) ? params.route : [params.route];
  const actionRoute = routeParts.join('/');

  const jsonHeaders = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*'
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        ...jsonHeaders,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });
  }

  const handler = ROUTE_HANDLERS[actionRoute];
  if (!handler) {
    return context.next();
  }

  try {
    if (ROOMS_REQUIRING_SCHEMA.has(actionRoute) && env.DB_BENTO_GRAPH) {
      await ensureSchema(env.DB_BENTO_GRAPH);
    }
    return await handler(request, env, jsonHeaders);
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err.message }), {
      status: 500,
      headers: jsonHeaders
    });
  }
}
