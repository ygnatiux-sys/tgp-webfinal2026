/**
 * functions/api/bento-graph/shared/models.js
 * Re-export de la fuente única de verdad en functions/_shared/geminiModels.js
 * para mantener compatibilidad con todos los handlers y rooms de bento-graph.
 */

export {
  DEFAULT_GEMINI_MODELS,
  getModelForTier,
  buildGenConfig,
  fetchGeminiWithFallback,
} from '../../../_shared/geminiModels.js';
