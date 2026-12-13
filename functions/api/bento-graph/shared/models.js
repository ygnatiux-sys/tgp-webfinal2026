/**
 * functions/api/bento-graph/shared/models.js
 * Capa central de modelos Gemini 3.x + Runtime Fallback (PRO -> SMART -> FAST)
 * para Cloudflare Pages Functions (WEB FINAL 2026).
 */

const FALLBACK_CHAIN = {
  PRO: ['PRO', 'SMART', 'FAST'],
  SMART: ['SMART', 'FAST'],
  FAST: ['FAST'],
};

const DEPRECATED_PARAMS = new Set([
  'temperature',
  'topP',
  'top_p',
  'topK',
  'top_k',
  'candidateCount',
  'candidate_count',
  'thinkingBudget',
  'thinking_budget',
]);

export function getModelForTier(env, tier = 'SMART') {
  const fast = (env?.GEMINI_MODEL_FAST || 'gemini-3.5-flash-lite').trim();
  const smart = (env?.GEMINI_MODEL_SMART || 'gemini-3.8-flash').trim();
  const pro = (env?.GEMINI_MODEL_PRO || 'gemini-3.1-pro-preview').trim();
  if (tier === 'FAST') return fast;
  if (tier === 'PRO') return pro;
  return smart;
}

export function buildGenConfig(tier, modelName, opts = {}) {
  const isLite = /flash-lite/i.test(modelName);
  const def = tier === 'FAST' ? (isLite ? 'minimal' : 'low') : tier === 'PRO' ? 'medium' : 'low';
  let thinkingLevel = opts.thinkingLevel || def;
  if (thinkingLevel === 'minimal' && !isLite) thinkingLevel = 'low';

  const cfg = { thinkingConfig: { thinkingLevel } };
  for (const [k, v] of Object.entries(opts)) {
    if (k === 'thinkingLevel' || k === 'thinkingConfig' || DEPRECATED_PARAMS.has(k)) continue;
    if (v !== undefined) cfg[k] = v;
  }
  return cfg;
}

export async function fetchGeminiWithFallback(env, initialTier, bodyBase, genOpts = {}) {
  const apiKey = (env?.GEMINI_API_KEY || '').trim();
  if (!apiKey) throw new Error('GEMINI_API_KEY no configurada en Cloudflare Pages Secrets.');

  const chain = FALLBACK_CHAIN[initialTier] || FALLBACK_CHAIN.SMART;
  const failedModels = [];
  let lastStatus = 500;
  let lastErr = '';

  for (let i = 0; i < chain.length; i++) {
    const tier = chain[i];
    const model = getModelForTier(env, tier);
    const generationConfig = buildGenConfig(tier, model, genOpts);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...bodyBase, generationConfig }),
    });

    if (res.ok) {
      const data = await res.json();
      if (failedModels.length > 0) {
        console.warn(`[bento-graph/models.js] ⚠️ MODEL FALLBACK ACTIVADO: falló ${failedModels.join(', ')}, respondí con ${model}`);
      }
      return { res, data, modelUsed: model, tierUsed: tier, fallbackTriggered: failedModels.length > 0 };
    }

    lastStatus = res.status;
    lastErr = await res.text().catch(() => '');
    const isUnavailable = res.status === 404 || /not_found|no longer available|not found|deprecated/i.test(lastErr);
    if (isUnavailable && i < chain.length - 1) {
      failedModels.push(model);
      continue;
    }
    throw new Error(`Gemini API (${model}) HTTP ${res.status}: ${lastErr.slice(0, 240)}`);
  }

  throw new Error(`Gemini API fallback agotado (HTTP ${lastStatus}): ${lastErr.slice(0, 240)}`);
}
