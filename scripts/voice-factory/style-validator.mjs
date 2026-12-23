/**
 * scripts/voice-factory/style-validator.mjs
 * Validador estricto del estándar editorial "Punto Dulce" de Voz (Answer-First / Lectura Fácil)
 * para ES, EN y PT.
 */

export const BRAND_CLOSINGS = {
  es: 'Encontrá más detalles en The Great Puzzle Project.',
  en: 'Find more details at The Great Puzzle Project.',
  pt: 'Encontre mais detalhes no The Great Puzzle Project.'
};

const URL_RE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|org|net|io|dev|edu|gov)\b)/i;
const MARKDOWN_HTML_RE = /(<[^>]+>|\*\*|__|`|\[[^\]]+\]\([^)]+\)|^#+\s)/m;
const PARENS_RE = /[()[\]{}]/;
const FORBIDDEN_ABBR_RE =
  /\b(s\.|ss\.|c\.|ca\.|a\.?\s?c\.|d\.?\s?c\.|ej\.|p\.?\s?ej\.|pág\.|etc\.|aprox\.|vol\.|cap\.|dr\.|sr\.|prof\.|fig\.)/i;
const VISUAL_UI_RE =
  /\b(mir[áa]\s+la\s+imagen|hac[ée]\s+clic|haz\s+clic|en\s+pantalla|arriba|abajo|en\s+este\s+enlace|click\s+here|see\s+the\s+image|look\s+at\s+the\s+photo|clique\s+aqui|veja\s+a\s+imagem)\b/i;

export function countWords(text) {
  const clean = String(text || '').trim();
  if (!clean) return 0;
  return clean.split(/\s+/).filter(Boolean).length;
}

export function splitSentences(text) {
  return String(text || '')
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function validateVoiceScript(rawText, lang = 'es') {
  const text = String(rawText || '').replace(/\s+/g, ' ').trim();
  const errors = [];
  const words = countWords(text);
  const sentences = splitSentences(text);
  const expectedClosing = BRAND_CLOSINGS[lang] || BRAND_CLOSINGS.es;

  if (words < 45 || words > 65) {
    errors.push(`Conteo de palabras fuera de rango (${words}; requerido 45–65, ideal 45–60).`);
  }
  if (sentences.length < 3 || sentences.length > 6) {
    errors.push(`Cantidad de oraciones fuera de rango (${sentences.length}; ideal 3–5).`);
  }
  sentences.forEach((s, idx) => {
    const sw = countWords(s);
    if (sw > 20) {
      errors.push(`Oración ${idx + 1} demasiado larga (${sw} palabras; máximo 20).`);
    }
  });
  if (URL_RE.test(text)) {
    errors.push('Contiene URL o dominio hablado prohibido.');
  }
  if (PARENS_RE.test(text)) {
    errors.push('Contiene paréntesis o corchetes prohibidos.');
  }
  if (MARKDOWN_HTML_RE.test(text)) {
    errors.push('Contiene Markdown o HTML prohibido.');
  }
  if (FORBIDDEN_ABBR_RE.test(text)) {
    errors.push('Contiene abreviaturas prohibidas (expandir a texto hablado completo).');
  }
  if (VISUAL_UI_RE.test(text)) {
    errors.push('Contiene lenguaje visual o de interfaz prohibido.');
  }
  if (!text.endsWith(expectedClosing)) {
    errors.push(`Debe cerrar exactamente con: "${expectedClosing}"`);
  }

  return {
    ok: errors.length === 0,
    words,
    sentences: sentences.length,
    maxSentenceWords: sentences.reduce((m, s) => Math.max(m, countWords(s)), 0),
    errors,
    cleanText: text
  };
}
