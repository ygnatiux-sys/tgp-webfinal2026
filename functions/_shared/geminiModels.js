/**
 * functions/_shared/geminiModels.js
 * Fuente única de verdad para modelos Gemini Flash/Pro/Embeddings y fallback automático
 * (SMART -> FAST) en todas las Cloudflare Pages Functions de la Cabina TGP.
 *
 * Variables de entorno opcionales en Cloudflare Pages:
 *  - GEMINI_MODEL_SMART (default: gemini-3.8-flash)
 *  - GEMINI_MODEL_FAST  (default: gemini-3.5-flash-lite)
 *  - GEMINI_MODEL_PRO   (default: gemini-3.1-pro-preview)
 *  - GEMINI_MODEL_EMBED (default: gemini-embedding-001)
 */

export const DEFAULT_GEMINI_MODELS = Object.freeze({
  SMART: 'gemini-3.8-flash',
  FAST: 'gemini-3.5-flash-lite',
  PRO: 'gemini-3.1-pro-preview',
  EMBED: 'gemini-embedding-001',
});

const FALLBACK_CHAIN = {
  PRO: ['PRO', 'SMART', 'FAST'],
  SMART: ['SMART', 'FAST'],
  FAST: ['FAST'],
};

const DEFAULT_ATTEMPT_TIMEOUT_MS = 22000;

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
  const embed = String(env?.GEMINI_MODEL_EMBED || DEFAULT_GEMINI_MODELS.EMBED).trim();
  if (tier === 'FAST') return fast;
  if (tier === 'PRO') return pro;
  if (tier === 'EMBED') return embed;
  return smart;
}

export function buildGenConfig(tier, modelName, opts = {}) {
  const isFastOrLite = tier === 'FAST' || /flash-lite/i.test(modelName);
  const cfg = {};

  // Regla Fase 1B: NUNCA enviar thinkingConfig / thinkingLevel a FAST / flash-lite (evita HTTP 400 en fallback)
  if (!isFastOrLite) {
    const def = tier === 'PRO' ? 'medium' : 'low';
    let thinkingLevel = opts.thinkingLevel || def;
    if (thinkingLevel === 'minimal') thinkingLevel = 'low';
    cfg.thinkingConfig = { thinkingLevel };
  }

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
  const timeoutMs = Math.max(3000, Number(fetchOpts?.timeoutMs || DEFAULT_ATTEMPT_TIMEOUT_MS));
  const failedModels = [];
  let lastStatus = 500;
  let lastErr = '';

  for (let i = 0; i < chain.length; i++) {
    const tier = chain[i];
    const model = getModelForTier(env, tier);
    const generationConfig = buildGenConfig(tier, model, genOpts);
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const attemptController = new AbortController();
    const timer = setTimeout(() => attemptController.abort(), timeoutMs);
    const onOuterAbort = () => attemptController.abort();
    if (fetchOpts?.signal) {
      if (fetchOpts.signal.aborted) {
        clearTimeout(timer);
        throw new Error('Solicitud cancelada por señal externa.');
      }
      fetchOpts.signal.addEventListener('abort', onOuterAbort, { once: true });
    }

    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: attemptController.signal,
        body: JSON.stringify({ ...bodyBase, generationConfig }),
      });
    } catch (netErr) {
      clearTimeout(timer);
      if (fetchOpts?.signal) fetchOpts.signal.removeEventListener('abort', onOuterAbort);
      const isOuterAbort = Boolean(fetchOpts?.signal?.aborted);
      if (isOuterAbort || i === chain.length - 1) {
        throw netErr;
      }
      const tag = netErr?.name === 'AbortError' ? 'timeout' : 'net';
      failedModels.push(`${model}(${tag})`);
      lastErr = netErr?.message || String(netErr);
      continue;
    }

    clearTimeout(timer);
    if (fetchOpts?.signal) fetchOpts.signal.removeEventListener('abort', onOuterAbort);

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

/**
 * Genera un vector de 768 dimensiones compatible con Cloudflare Vectorize (tgp-grafo-salas-nodos).
 */
export async function embedText768(env, text, taskType = 'RETRIEVAL_QUERY', timeoutMs = 10000) {
  const apiKey = String(env?.GEMINI_API_KEY || '').trim();
  const cleanText = String(text || '').trim().slice(0, 6000);
  if (!apiKey || !cleanText) return null;

  const model = getModelForTier(env, 'EMBED');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:embedContent?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: `models/${model}`,
        content: { parts: [{ text: cleanText }] },
        taskType,
        outputDimensionality: 768,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const values = data?.embedding?.values;
    return Array.isArray(values) && values.length === 768 ? values : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
