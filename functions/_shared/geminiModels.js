/**
 * functions/_shared/geminiModels.js
 * Fuente única de verdad para modelos Gemini Flash/Pro y fallback automático (SMART -> FAST)
 * en todas las Cloudflare Pages Functions de la Cabina TGP.
 *
 * Variables de entorno opcionales en Cloudflare Pages:
 *  - GEMINI_MODEL_SMART (default: gemini-3.8-flash)
 *  - GEMINI_MODEL_FAST  (default: gemini-3.5-flash-lite)
 *  - GEMINI_MODEL_PRO   (default: gemini-3.1-pro-preview)
 */

export const DEFAULT_GEMINI_MODELS = Object.freeze({
  SMART: 'gemini-3.8-flash',
  FAST: 'gemini-3.5-flash-lite',
  PRO: 'gemini-3.1-pro-preview',
});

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
  const fast = String(env?.GEMINI_MODEL_FAST || DEFAULT_GEMINI_MODELS.FAST).trim();
  const smart = String(env?.GEMINI_MODEL_SMART || DEFAULT_GEMINI_MODELS.SMART).trim();
  const pro = String(env?.GEMINI_MODEL_PRO || DEFAULT_GEMINI_MODELS.PRO).trim();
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

function shouldFallback(status, errText) {
  if (status === 404 || status === 429 || status >= 500) return true;
  return /not_found|no longer available|not found|deprecated|overloaded|resource_exhausted|unavailable/i.test(
    String(errText || '')
  );
}

export async function fetchGeminiWithFallback(
  env,
  initialTier = 'SMART',
  bodyBase = {},
  genOpts = {},
  fetchOpts = {}
) {
  const apiKey = String(fetchOpts?.apiKey || env?.GEMINI_API_KEY || '').trim();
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

    let res;
    try {
      const init = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...bodyBase, generationConfig }),
      };
      if (fetchOpts?.signal) init.signal = fetchOpts.signal;
      res = await fetch(url, init);
    } catch (netErr) {
      if (netErr?.name === 'AbortError' || i === chain.length - 1) {
        throw netErr;
      }
      failedModels.push(`${model}(net)`);
      lastErr = netErr?.message || String(netErr);
      continue;
    }

    if (res.ok) {
      const data = await res.json();
      if (failedModels.length > 0) {
        console.warn(
          `[_shared/geminiModels.js] ⚠️ MODEL FALLBACK ACTIVADO: falló ${failedModels.join(', ')}, respondí con ${model}`
        );
      }
      return { res, data, modelUsed: model, tierUsed: tier, fallbackTriggered: failedModels.length > 0 };
    }

    lastStatus = res.status;
    lastErr = await res.text().catch(() => '');
    if (shouldFallback(res.status, lastErr) && i < chain.length - 1) {
      failedModels.push(`${model}(${res.status})`);
      continue;
    }
    throw new Error(`Gemini API (${model}) HTTP ${res.status}: ${lastErr.slice(0, 240)}`);
  }

  throw new Error(`Gemini API fallback agotado (HTTP ${lastStatus}): ${lastErr.slice(0, 240)}`);
}
