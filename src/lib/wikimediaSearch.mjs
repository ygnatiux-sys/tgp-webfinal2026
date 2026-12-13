/**
 * src/lib/wikimediaSearch.mjs
 * Módulo ESM nativo para Astro y Node.js (>= 18)
 * Curaduría y Búsqueda de Patrimonio Histórico en Wikimedia Commons
 * 
 * Estrategia de Búsqueda Exhaustiva:
 * 1. CirrusSearch con filtros de archivo (filetype:bitmap, resolución y exclusión de planos/mapas).
 * 2. Si no halla resultados, búsqueda en cascada iterativa limpiando paréntesis, fechas y subtítulos.
 * 3. Scoring heurístico en memoria (resolución, metadatos, formato).
 * 4. Sanitización profunda de extmetadata.
 */

// Regex de exclusión de diagramas, mapas y gráficos vectoriales
const BACKUP_EXCLUSION_REGEX = /(flag|bandera|coat of arms|escudo|arms of|locator|location map|carte|mapa|icon|icono|logo|symbol|diagram|drawing|seal of|blank map|floor plan|croquis|planimetry|ground plan)/i;

/**
 * Sanitiza texto eliminando etiquetas HTML y entidades codificadas.
 */
export function stripHtml(raw) {
  if (!raw) return '';
  return String(raw)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#\d+;/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Ejecuta una consulta individual contra la API de Wikimedia Commons
 */
async function queryWikimediaAPI(searchTerm, options = {}) {
  const {
    limit = 10,
    fetchCandidates = 30,
    thumbWidth = 1920,
    minWidth = 800,
    minHeight = 450,
    orientation = 'landscape',
    timeoutMs = 12000,
    userAgent = 'TGP-Cognitive-Studio/1.0 (https://thegreatpuzzleproject.com; contact@thegreatpuzzleproject.com)'
  } = options;

  const cirrusFilter = 'filetype:bitmap -intitle:map -intitle:diagram -intitle:plan -intitle:coat -intitle:flag -intitle:svg';
  const fullSearch = `${searchTerm} ${cirrusFilter}`;

  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    generator: 'search',
    gsrsearch: fullSearch,
    gsrnamespace: '6', // Namespace File:
    gsrlimit: String(Math.min(Math.max(fetchCandidates, limit), 50)),
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiurlwidth: String(thumbWidth),
    origin: '*'
  });

  const apiUrl = `https://commons.wikimedia.org/w/api.php?${params.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(apiUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'Api-User-Agent': userAgent,
        'User-Agent': userAgent
      },
      signal: controller.signal
    });

    if (!res.ok) return [];

    const data = await res.json();
    if (!data.query || !data.query.pages) return [];

    const pages = Object.values(data.query.pages);
    const candidates = [];

    for (const page of pages) {
      if (!page.imageinfo || !page.imageinfo.length) continue;

      const info = page.imageinfo[0];
      const mime = (info.mime || '').toLowerCase();
      const rawTitle = page.title || '';
      const originalUrl = info.url || '';
      const thumbUrl = info.thumburl || originalUrl;
      const width = Number(info.width || 0);
      const height = Number(info.height || 0);

      // Descarte de SVG y formatos no raster
      if (mime.includes('svg') || originalUrl.toLowerCase().endsWith('.svg')) continue;
      if (!mime.includes('jpeg') && !mime.includes('jpg') && !mime.includes('png') && !mime.includes('webp')) continue;

      // Descarte por dimensiones mínimas
      if (width < minWidth || height < minHeight) continue;

      // Aspect ratio
      const ratio = height > 0 ? Number((width / height).toFixed(3)) : 1;
      let detectedOrientation = 'square';
      if (ratio >= 1.2) detectedOrientation = 'landscape';
      else if (ratio <= 0.85) detectedOrientation = 'portrait';

      // Filtro de orientación si es estricto
      if (orientation === 'landscape' && ratio < 1.15) continue;
      if (orientation === 'portrait' && ratio > 0.9) continue;

      // Exclusión heurística
      if (BACKUP_EXCLUSION_REGEX.test(rawTitle)) continue;

      const meta = info.extmetadata || {};
      const licenseShort = stripHtml(meta.LicenseShortName?.value || meta.UsageTerms?.value || 'Licencia libre Wikimedia');
      const author = stripHtml(meta.Artist?.value || meta.Credit?.value || 'Archivo Wikimedia');
      const description = stripHtml(meta.ImageDescription?.value || '');
      const descUrl = info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(rawTitle.replace(/\s+/g, '_'))}`;
      const cleanTitle = rawTitle.replace(/^File:/i, '').replace(/\.[^/.]+$/, '');

      // Score heurístico
      let score = 0;
      if (width >= 1920) score += 30;
      else if (width >= 1280) score += 20;
      else score += 10;

      if (description && description.length > 20) score += 25;
      if (author && !author.toLowerCase().includes('unknown')) score += 20;
      if (!licenseShort.toLowerCase().includes('desconocid')) score += 15;
      if (ratio >= 1.33 && ratio <= 1.85) score += 15;

      candidates.push({
        title: cleanTitle,
        rawTitle,
        originalUrl,
        thumbUrl,
        width,
        height,
        aspectRatio: ratio,
        orientation: detectedOrientation,
        thumbWidth: info.thumbwidth,
        thumbHeight: info.thumbheight,
        mime,
        sizeBytes: info.size,
        license: licenseShort,
        author,
        descriptionUrl: descUrl,
        description,
        score
      });
    }

    candidates.sort((a, b) => b.score - a.score);
    return candidates.slice(0, limit);

  } catch (err) {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Búsqueda persistente e iterativa en Wikimedia Commons:
 * Si el término complejo no arroja resultados, va simplificando hasta
 * agotar las variantes léxicas antes de declarar ausencia.
 * 
 * @param {string} query - Título, tema o locación arqueológica
 * @param {object} options - Opciones de filtrado
 * @returns {Promise<Array>} Lista de candidatos ordenados por calidad
 */
export async function searchWikimediaImages(query, options = {}) {
  if (!query || typeof query !== 'string') return [];

  // 1. Intento con consulta directa limpia
  const q1 = query.trim();
  let results = await queryWikimediaAPI(q1, options);
  if (results.length > 0) return results;

  // 2. Intento eliminando subtítulos (después de dos puntos, guión largo o paréntesis)
  const q2 = query
    .replace(/[:—–-].*$/, '')
    .replace(/\(.*?\)/g, '')
    .replace(/\[.*?\]/g, '')
    .trim();

  if (q2 && q2 !== q1) {
    results = await queryWikimediaAPI(q2, options);
    if (results.length > 0) return results;
  }

  // 3. Intento extrayendo sustantivos propios o términos nucleares (palabras de >4 letras)
  const palabras = q2
    .split(/\s+/)
    .map(w => w.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ0-9]/g, ''))
    .filter(w => w.length >= 4 && !['sobre', 'entre', 'hacia', 'desde', 'hasta', 'tiempo', 'espacio', 'breve', 'sintesis', 'estudio', 'analisis'].includes(w.toLowerCase()));

  if (palabras.length >= 2) {
    const q3 = palabras.slice(0, 3).join(' ');
    results = await queryWikimediaAPI(q3, options);
    if (results.length > 0) return results;
  } else if (palabras.length === 1) {
    results = await queryWikimediaAPI(palabras[0], options);
    if (results.length > 0) return results;
  }

  // 4. Último recurso: orientación flexible si estaba en 'landscape'
  if (options.orientation === 'landscape') {
    results = await queryWikimediaAPI(q2 || q1, { ...options, orientation: 'any' });
    if (results.length > 0) return results;
  }

  return [];
}
