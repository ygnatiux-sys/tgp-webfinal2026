/**
 * functions/_shared/urlExtractor.js
 * Extractor compartido de artículos desde URLs para Cabina TGP (Historia y The Green Puzzle).
 * - Fast-path oficial MediaWiki (*.wikivoyage.org / *.wikipedia.org) con sanitizador de secciones no objetivas.
 * - Fallback HTML general (JSON-LD -> og:* / twitter:* -> <article> / <main> / <p>).
 * - Freno duro en rojo si el texto limpio extraído tiene < 400 caracteres.
 */

const MEDIAWIKI_NOISE_SECTIONS = new Set([
  'llegar',
  'como llegar',
  'circular',
  'desplazarse',
  'dormir',
  'alojarse',
  'alojamiento',
  'comer',
  'beber',
  'comprar',
  'compras',
  'conectarse',
  'comunicarse',
  'get in',
  'get around',
  'sleep',
  'eat',
  'drink',
  'buy',
  'connect',
  'stay safe',
  'cope',
  'ver tambien',
  'vease tambien',
  'referencias',
  'enlaces externos',
  'bibliografia'
]);

function normHeading(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeMediaWikiExtract(rawExtract) {
  const lines = String(rawExtract || '').split(/\r?\n/);
  const kept = [];
  let skipLevel = 0;

  for (const line of lines) {
    const headingMatch = line.match(/^(={2,6})\s*(.+?)\s*\1\s*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingNorm = normHeading(headingMatch[2]);
      if (skipLevel > 0 && level <= skipLevel) {
        skipLevel = 0;
      }
      if (skipLevel === 0 && MEDIAWIKI_NOISE_SECTIONS.has(headingNorm)) {
        skipLevel = level;
        continue;
      }
      if (skipLevel > 0) continue;
      kept.push(line);
      continue;
    }

    if (skipLevel > 0) continue;

    // Filtrar avisos de traducción/esquema y guías fonéticas
    if (
      /^\s*(este art[ií]culo es un (esquema|esbozo|borrador)|this article is an outline|traducci[oó]n en curso|gu[ií]a de pronunciaci[oó]n)/i.test(
        line
      )
    ) {
      continue;
    }
    const cleanedLine = line
      .replace(/\(\s*(?:pronunciado|AFI|IPA)\s*:[^)]{2,60}\)/gi, '')
      .replace(/\/[^/\n]{2,40}\//g, (m) => (/[ˈˌːʃʒθðŋɲɾʁχʔ]/.test(m) ? '' : m));
    kept.push(cleanedLine);
  }

  return kept
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

async function fetchMediaWikiFastPath(urlObj, domain) {
  const host = urlObj.hostname.toLowerCase();
  let pageTitle = '';
  const wikiMatch = urlObj.pathname.match(/^\/wiki\/(.+)$/i);
  if (wikiMatch) {
    pageTitle = decodeURIComponent(wikiMatch[1]).replace(/_/g, ' ').trim();
  } else if (urlObj.searchParams.get('title')) {
    pageTitle = urlObj.searchParams.get('title').replace(/_/g, ' ').trim();
  }
  if (!pageTitle) return null;

  const apiUrl =
    `https://${host}/w/api.php?action=query` +
    `&prop=extracts|pageprops|coordinates|categories|pageimages` +
    `&explaintext=1&redirects=1&piprop=original&cllimit=40&format=json` +
    `&titles=${encodeURIComponent(pageTitle)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  try {
    const res = await fetch(apiUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'TGP-Cabina-Extractor/1.0 (https://thegreatpuzzleproject.com; contact@thegreatpuzzleproject.com)',
        Accept: 'application/json'
      }
    });
    if (!res.ok) {
      return { ok: false, domain, reason: `error MediaWiki HTTP ${res.status}`, charsRead: 0 };
    }
    const data = await res.json();
    const pages = data?.query?.pages || {};
    const page = Object.values(pages)[0];
    if (!page || page.missing !== undefined) {
      return { ok: false, domain, reason: 'artículo no encontrado en MediaWiki', charsRead: 0 };
    }

    const title = String(page.title || pageTitle).trim();
    const rawExtract = String(page.extract || '');
    const cleanText = sanitizeMediaWikiExtract(rawExtract);
    const categories = (Array.isArray(page.categories) ? page.categories : []).map((c) =>
      String(c?.title || '').toLowerCase()
    );
    const isStub =
      categories.some((c) => /(esquema|esbozo|stub|outline|art[ií]culos esquema)/i.test(c)) ||
      /\b(es un esquema|es un esbozo|outline article)\b/i.test(rawExtract.slice(0, 600));

    const wikidataId = String(page?.pageprops?.wikibase_item || '').trim() || null;
    const coord = Array.isArray(page.coordinates) && page.coordinates.length > 0 ? page.coordinates[0] : null;
    const lat = coord && Number.isFinite(Number(coord.lat)) ? Number(coord.lat) : null;
    const lng = coord && Number.isFinite(Number(coord.lon)) ? Number(coord.lon) : null;
    const originalImg = String(page?.original?.source || '').trim();
    const publisher = host.includes('wikivoyage') ? 'Wikivoyage' : 'Wikipedia';

    if (cleanText.length < 400) {
      return {
        ok: false,
        domain,
        reason: `texto insuficiente (${cleanText.length} caracteres extraídos)`,
        charsRead: cleanText.length,
        isStub
      };
    }

    const combinedText = [
      `Título: ${title}`,
      `Fuente: ${publisher} (${domain}) · Licencia: CC BY-SA 4.0`,
      wikidataId ? `Wikidata: ${wikidataId}` : '',
      lat !== null && lng !== null ? `Coordenadas reales: lat=${lat}, lng=${lng}` : '',
      `URL: ${urlObj.toString()}`,
      '',
      cleanText
    ]
      .filter(Boolean)
      .join('\n')
      .trim();

    return {
      ok: true,
      isMediaWiki: true,
      domain,
      publisher,
      title,
      datePublished: '',
      source_url: urlObj.toString(),
      license: 'CC BY-SA 4.0',
      wikidata_id: wikidataId,
      lat,
      lng,
      isStub,
      editorialImageUrl: originalImg && /^https?:\/\//i.test(originalImg) ? originalImg : '',
      text: cleanText.slice(0, 14000),
      extractedText: combinedText.slice(0, 14000),
      charsRead: cleanText.length
    };
  } catch (err) {
    const reason = err?.name === 'AbortError' ? 'tiempo de espera agotado' : 'no se pudo consultar MediaWiki';
    return { ok: false, domain, reason, charsRead: 0 };
  } finally {
    clearTimeout(timer);
  }
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&laquo;/gi, '«')
    .replace(/&raquo;/gi, '»')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    });
}

function stripHtmlToCleanText(html) {
  return decodeHtmlEntities(
    String(html || '')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(script|style|noscript|svg|nav|footer|header|aside|iframe|form|button)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<(br|\/p|\/div|\/h[1-6]|\/li|\/section|\/article)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function extractMetaContent(html, attrName, attrVal) {
  const esc = attrVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(`<meta[^>]+${attrName}=["']${esc}["'][^>]+content=["']([^"']+)["']`, 'i');
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${esc}["']`, 'i');
  const m = html.match(re1) || html.match(re2);
  return m ? decodeHtmlEntities(m[1]).trim() : '';
}

function extractJsonLdArticle(html) {
  const scripts = [...String(html || '').matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  const candidates = [];

  const collectObjects = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(collectObjects);
      return;
    }
    if (Array.isArray(node['@graph'])) {
      node['@graph'].forEach(collectObjects);
    }
    const rawType = node['@type'];
    const types = Array.isArray(rawType) ? rawType : [rawType];
    if (types.some((t) => /Article|NewsArticle|ReportageNewsArticle|BlogPosting/i.test(String(t || '')))) {
      candidates.push(node);
    }
  };

  for (const m of scripts) {
    try {
      const parsed = JSON.parse(m[1].trim());
      collectObjects(parsed);
    } catch {}
  }

  if (!candidates.length) return null;
  candidates.sort((a, b) => String(b.articleBody || '').length - String(a.articleBody || '').length);
  const best = candidates[0];

  let imageUrl = '';
  const img = best.image;
  if (typeof img === 'string') imageUrl = img;
  else if (Array.isArray(img) && img.length > 0) {
    imageUrl = typeof img[0] === 'string' ? img[0] : String(img[0]?.url || '');
  } else if (img && typeof img === 'object') {
    imageUrl = String(img.url || img.contentUrl || '');
  }

  const publisher =
    typeof best.publisher === 'string'
      ? best.publisher
      : String(best.publisher?.name || (Array.isArray(best.author) ? best.author[0]?.name : best.author?.name) || '').trim();

  return {
    headline: decodeHtmlEntities(best.headline || best.name || '').trim(),
    description: decodeHtmlEntities(best.description || '').trim(),
    articleBody: decodeHtmlEntities(best.articleBody || '').trim(),
    imageUrl: imageUrl.trim(),
    publisher,
    datePublished: String(best.datePublished || '').slice(0, 10)
  };
}

export function detectStandaloneOrPrimaryUrl(rawText) {
  const txt = String(rawText || '').trim();
  if (!txt) return null;
  const match = txt.match(/https?:\/\/[^\s"'<>]+/i);
  if (!match) return null;
  const urlStr = match[0].replace(/[),.;]+$/, '');
  const withoutUrl = txt.replace(match[0], '').trim();
  if (withoutUrl.length < 400) {
    return { url: urlStr, userNote: withoutUrl };
  }
  return null;
}

export async function fetchAndExtractArticleFromUrl(urlStr) {
  let urlObj;
  let domain = 'el sitio';
  try {
    urlObj = new URL(urlStr);
    domain = urlObj.hostname.replace(/^www\./i, '');
  } catch {
    return { ok: false, domain, reason: 'URL inválida', charsRead: 0 };
  }

  // Fast-path MediaWiki (*.wikivoyage.org / *.wikipedia.org)
  if (/\.(wikivoyage|wikipedia)\.org$/i.test(urlObj.hostname)) {
    const mwRes = await fetchMediaWikiFastPath(urlObj, domain);
    if (mwRes) return mwRes;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8500);
  try {
    const res = await fetch(urlStr, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'es-AR,es;q=0.9,en;q=0.8'
      }
    });

    if (!res.ok) {
      const reason =
        res.status === 401 || res.status === 403
          ? `acceso bloqueado (HTTP ${res.status})`
          : res.status === 429
            ? 'límite de solicitudes del sitio (HTTP 429)'
            : `error HTTP ${res.status}`;
      return { ok: false, domain, reason, charsRead: 0 };
    }

    const html = await res.text();
    const isAntiBot =
      /cf-browser-verification|Just a moment\.\.\.|Checking your browser|captcha-delivery|Access Denied|enable javascript and cookies/i.test(
        html.slice(0, 6000)
      );

    const ld = extractJsonLdArticle(html);
    const ogTitle = extractMetaContent(html, 'property', 'og:title') || extractMetaContent(html, 'name', 'twitter:title');
    const ogDesc =
      extractMetaContent(html, 'property', 'og:description') ||
      extractMetaContent(html, 'name', 'description') ||
      extractMetaContent(html, 'name', 'twitter:description');
    const ogImage =
      extractMetaContent(html, 'property', 'og:image') ||
      extractMetaContent(html, 'name', 'twitter:image');
    const ogSite = extractMetaContent(html, 'property', 'og:site_name');
    const ogDate = extractMetaContent(html, 'property', 'article:published_time').slice(0, 10);

    const title = ld?.headline || ogTitle || (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '').trim();
    const description = ld?.description || ogDesc || '';
    const publisher = ld?.publisher || ogSite || domain;
    const datePublished = ld?.datePublished || ogDate || '';
    const editorialImageUrl = ld?.imageUrl || ogImage || '';

    let bodyText = ld?.articleBody || '';
    if (bodyText.length < 400) {
      const articleMatch = html.match(/<article[^>]*>([\s\S]*?)<\/article>/i);
      const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
      const targetHtml = articleMatch?.[1] || mainMatch?.[1] || html;
      const pMatches = [...targetHtml.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)]
        .map((m) => stripHtmlToCleanText(m[1]))
        .filter((p) => p.length >= 35);
      const joinedP = pMatches.join('\n\n');
      const fallbackClean = joinedP.length >= 250 ? joinedP : stripHtmlToCleanText(targetHtml);
      if (fallbackClean.length > bodyText.length) {
        bodyText = fallbackClean;
      }
    }

    const combinedText = [
      title ? `Título: ${title}` : '',
      publisher ? `Medio: ${publisher} (${domain})` : `Fuente: ${domain}`,
      datePublished ? `Fecha: ${datePublished}` : '',
      `URL: ${urlStr}`,
      description && !bodyText.includes(description.slice(0, 60)) ? `Bajada: ${description}` : '',
      '',
      bodyText
    ]
      .filter(Boolean)
      .join('\n')
      .trim();

    const cleanBodyChars = bodyText.trim().length;
    if (cleanBodyChars < 400) {
      const reason = isAntiBot
        ? 'acceso bloqueado / protección anti-bot'
        : `texto insuficiente (${cleanBodyChars} caracteres extraídos)`;
      return { ok: false, domain, reason, charsRead: cleanBodyChars };
    }

    return {
      ok: true,
      isMediaWiki: false,
      domain,
      publisher,
      title,
      datePublished,
      source_url: urlStr,
      license: null,
      wikidata_id: null,
      lat: null,
      lng: null,
      isStub: false,
      editorialImageUrl: editorialImageUrl && /^https?:\/\//i.test(editorialImageUrl) ? editorialImageUrl : '',
      text: bodyText.slice(0, 14000),
      extractedText: combinedText.slice(0, 14000),
      charsRead: cleanBodyChars
    };
  } catch (err) {
    const reason = err?.name === 'AbortError' ? 'tiempo de espera agotado' : 'no se pudo conectar al sitio';
    return { ok: false, domain, reason, charsRead: 0 };
  } finally {
    clearTimeout(timer);
  }
}
