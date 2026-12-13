/**
 * src/pages/api/bento-graph/search-dual.ts
 * Endpoint del Inyector Visual Dual (Google Knowledge Graph + Wikidata + Wikimedia Commons Array 800px).
 *
 * Reglas cumplidas:
 * - Header obligatorio User-Agent: TGP-BentoGraph/1.0 (https://thegreatpuzzleproject.com; contact@thegreatpuzzleproject.com)
 * - Miniaturas forzadas a iiurlwidth=800 (~80-120 KB) para evitar bloqueos 403 y archivos de 40MB.
 */

import type { APIRoute } from 'astro';
import { searchWikimediaImages } from '../../../lib/wikimediaSearch';
import { TGP_WIKI_USER_AGENT, ensureOptimizedWikiUrl } from '../../../lib/bentoImageTransmuter';


interface DualEntityCandidate {
  label: string;
  type: 'autor' | 'obra' | 'concepto' | 'acontecimiento';
  google_kg_id: string;
  wikidata_qid: string;
  summary: string;
  epoch: string;
  primary_image_url: string;
}

function inferBentoType(rawTypes: string[], description: string): 'autor' | 'obra' | 'concepto' | 'acontecimiento' {
  const joined = `${rawTypes.join(' ')} ${description}`.toLowerCase();
  if (
    joined.includes('person') ||
    joined.includes('human') ||
    joined.includes('philosopher') ||
    joined.includes('scientist') ||
    joined.includes('writer') ||
    joined.includes('author') ||
    joined.includes('filósofo') ||
    joined.includes('escritor') ||
    joined.includes('polímata') ||
    joined.includes('historiador')
  ) {
    return 'autor';
  }
  if (
    joined.includes('book') ||
    joined.includes('creativework') ||
    joined.includes('written work') ||
    joined.includes('manuscript') ||
    joined.includes('libro') ||
    joined.includes('tratado') ||
    joined.includes('obra') ||
    joined.includes('codex')
  ) {
    return 'obra';
  }
  if (
    joined.includes('event') ||
    joined.includes('war') ||
    joined.includes('revolution') ||
    joined.includes('council') ||
    joined.includes('siglo') ||
    joined.includes('batalla') ||
    joined.includes('tratado de paz')
  ) {
    return 'acontecimiento';
  }
  return 'concepto';
}

function extractEpochFromText(text: string): string {
  if (!text) return '';
  const lifeSpan = text.match(/\b(1\d{3}|20\d{2}|\d{3}\s*a\.\s*C\.)\s*[–—-]\s*(1\d{3}|20\d{2}|\d{3}\s*a\.\s*C\.)\b/);
  if (lifeSpan) return `${lifeSpan[1]} - ${lifeSpan[2]}`;
  const yearMatch = text.match(/\b(1[1-9]\d{2}|20[0-2]\d)\b/);
  if (yearMatch) return `Circa ${yearMatch[1]}`;
  const centuryMatch = text.match(/siglo\s+[IVXLC]+/i);
  if (centuryMatch) return centuryMatch[0];
  return '';
}

async function queryGoogleKG(query: string, apiKey?: string) {
  if (!apiKey) return null;
  try {
    const params = new URLSearchParams({
      query,
      key: apiKey,
      limit: '3',
      indent: 'true',
      languages: 'es,en'
    });
    const res = await fetch(`https://kgsearch.googleapis.com/v1/entities:search?${params.toString()}`, {
      headers: { 'User-Agent': TGP_WIKI_USER_AGENT }
    });
    if (!res.ok) return null;
    const data = await res.json();
    const first = data?.itemListElement?.[0]?.result;
    if (!first) return null;

    return {
      google_kg_id: first['@id'] || '',
      label: first.name || query,
      rawTypes: Array.isArray(first['@type']) ? first['@type'] : [String(first['@type'] || '')],
      description: first.description || '',
      detailedDescription: first.detailedDescription?.articleBody || '',
      imageUrl: first.image?.contentUrl || ''
    };
  } catch (err) {
    console.warn('[search-dual] Google KG warning:', err);
    return null;
  }
}

async function queryWikidataAndWikipedia(query: string) {
  const headers = {
    'Accept': 'application/json',
    'Api-User-Agent': TGP_WIKI_USER_AGENT,
    'User-Agent': TGP_WIKI_USER_AGENT
  };

  let qid = '';
  let label = query;
  let description = '';
  let searchTermEn = query;

  try {
    const wdParams = new URLSearchParams({
      action: 'wbsearchentities',
      search: query,
      language: 'es',
      uselang: 'es',
      format: 'json',
      limit: '3',
      origin: '*'
    });
    const wdRes = await fetch(`https://www.wikidata.org/w/api.php?${wdParams.toString()}`, { headers });
    if (wdRes.ok) {
      const wdData = await wdRes.json();
      const first = wdData?.search?.[0];
      if (first) {
        qid = first.id || '';
        label = first.label || query;
        description = first.description || '';
      }
    }

    // Obtener también el label en inglés de esa QID para enriquecer la búsqueda de fotos en Commons
    if (qid) {
      const entityParams = new URLSearchParams({
        action: 'wbgetentities',
        ids: qid,
        props: 'labels|descriptions',
        languages: 'en|es',
        format: 'json',
        origin: '*'
      });
      const entRes = await fetch(`https://www.wikidata.org/w/api.php?${entityParams.toString()}`, { headers });
      if (entRes.ok) {
        const entData = await entRes.json();
        const ent = entData?.entities?.[qid];
        if (ent?.labels?.en?.value) {
          searchTermEn = ent.labels.en.value;
        }
        if (!description && ent?.descriptions?.es?.value) {
          description = ent.descriptions.es.value;
        } else if (!description && ent?.descriptions?.en?.value) {
          description = ent.descriptions.en.value;
        }
      }
    }
  } catch (err) {
    console.warn('[search-dual] Wikidata warning:', err);
  }

  // Consultar extracto enciclopédico en Wikipedia ES (con fallback a EN)
  let wikiSummary = '';
  let wikiThumb = '';
  for (const [lang, titleToTry] of [
    ['es', label],
    ['en', searchTermEn]
  ]) {
    if (wikiSummary) break;
    try {
      const wpRes = await fetch(
        `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(titleToTry)}`,
        { headers }
      );
      if (wpRes.ok) {
        const wpData = await wpRes.json();
        if (wpData?.extract) {
          wikiSummary = wpData.extract;
        }
        if (wpData?.thumbnail?.source && !wikiThumb) {
          wikiThumb = ensureOptimizedWikiUrl(wpData.thumbnail.source, 800);
        }
      }
    } catch {
      // Continuar
    }
  }

  return {
    wikidata_qid: qid,
    label,
    description,
    wikiSummary,
    wikiThumb,
    searchTermEn
  };
}

export const GET: APIRoute = async ({ request, locals }) => {
  const url = new URL(request.url);
  const query = (url.searchParams.get('query') || '').trim();
  const limit = Math.min(Number(url.searchParams.get('limit') || '24'), 40);

  if (!query) {
    return new Response(JSON.stringify({ error: 'Parámetro query requerido' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  const runtimeEnv = (locals as any)?.runtime?.env || {};
  const googleKgKey =
    runtimeEnv.GOOGLE_KG_API_KEY ||
    (typeof process !== 'undefined' ? process.env?.GOOGLE_KG_API_KEY : '') ||
    '';

  try {
    // 1. Ejecutar Google KG y Wikidata/Wikipedia en paralelo
    const [kgData, wdData] = await Promise.all([
      queryGoogleKG(query, googleKgKey),
      queryWikidataAndWikipedia(query)
    ]);

    // 2. Buscar imágenes en Wikimedia Commons usando tanto el término en inglés como el original
    // con iiurlwidth=800 y orientation='any' (para incluir retratos verticales, portadas de libros y grabados)
    const commonsQuery = wdData.searchTermEn && wdData.searchTermEn.toLowerCase() !== query.toLowerCase()
      ? wdData.searchTermEn
      : query;

    let wikiImages = await searchWikimediaImages(commonsQuery, {
      limit,
      fetchCandidates: 45,
      thumbWidth: 800,
      minWidth: 380,
      minHeight: 380,
      orientation: 'any',
      userAgent: TGP_WIKI_USER_AGENT
    }).catch(() => []);

    // Si en inglés trajo pocas fotos, complementar con la búsqueda en el idioma original
    if (wikiImages.length < 6 && commonsQuery !== query) {
      const extraImages = await searchWikimediaImages(query, {
        limit,
        fetchCandidates: 40,
        thumbWidth: 800,
        minWidth: 380,
        minHeight: 380,
        orientation: 'any',
        userAgent: TGP_WIKI_USER_AGENT
      }).catch(() => []);

      const seen = new Set(wikiImages.map((i) => i.rawTitle));
      for (const img of extraImages) {
        if (!seen.has(img.rawTitle)) {
          wikiImages.push(img);
          seen.add(img.rawTitle);
        }
      }
    }

    // Normalizar todas las miniaturas a <= 800px
    const visualArray = wikiImages.slice(0, limit).map((img, index) => ({
      id: `wiki-${index}-${img.rawTitle.replace(/[^a-zA-Z0-9]/g, '').slice(0, 24)}`,
      title: img.title,
      rawTitle: img.rawTitle,
      thumbUrl: ensureOptimizedWikiUrl(img.thumbUrl || img.originalUrl, 800),
      originalUrl: img.originalUrl,
      width: img.width,
      height: img.height,
      aspectRatio: img.aspectRatio,
      orientation: img.orientation,
      license: img.license,
      author: img.author,
      description: img.description || '',
      score: img.score
    }));

    // Si Wikipedia trajo un retrato principal que no estaba primero en la lista, inyectarlo al inicio
    if (wdData.wikiThumb && !visualArray.some((v) => v.thumbUrl === wdData.wikiThumb)) {
      visualArray.unshift({
        id: 'wiki-lead-thumb',
        title: `${wdData.label} (Retrato / Imagen Principal)`,
        rawTitle: `File:${wdData.label}.jpg`,
        thumbUrl: wdData.wikiThumb,
        originalUrl: wdData.wikiThumb,
        width: 800,
        height: 800,
        aspectRatio: 1,
        orientation: 'square',
        license: 'Public Domain / CC Wikimedia',
        author: 'Wikimedia Commons',
        description: wdData.description || '',
        score: 100
      });
    }

    const combinedSummary =
      kgData?.detailedDescription ||
      wdData.wikiSummary ||
      kgData?.description ||
      wdData.description ||
      `Entidad histórica registrada en el grafo conceptual TGP: ${query}.`;

    const inferredType = inferBentoType(
      kgData?.rawTypes || [],
      `${kgData?.description || ''} ${wdData.description || ''} ${combinedSummary}`
    );

    const epoch =
      extractEpochFromText(`${wdData.description} ${combinedSummary}`) ||
      'Edad Moderna / Archivo TGP';

    const entity: DualEntityCandidate = {
      label: kgData?.label || wdData.label || query,
      type: inferredType,
      google_kg_id: kgData?.google_kg_id || (wdData.wikidata_qid ? `kg:/wikidata/${wdData.wikidata_qid}` : ''),
      wikidata_qid: wdData.wikidata_qid || '',
      summary: combinedSummary,
      epoch,
      primary_image_url:
        visualArray[0]?.thumbUrl ||
        ensureOptimizedWikiUrl(kgData?.imageUrl || '', 800) ||
        ''
    };

    return new Response(
      JSON.stringify({
        ok: true,
        query,
        searchTermEnglish: wdData.searchTermEn,
        entity,
        images: visualArray
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  } catch (err: any) {
    console.error('[api/bento-graph/search-dual] Error:', err);
    return new Response(
      JSON.stringify({
        ok: false,
        error: err?.message || 'Error consultando Google KG + Wikimedia Commons'
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
};

