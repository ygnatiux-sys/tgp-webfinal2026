/**
 * src/pages/api/wiki-curator-search.ts
 * Endpoint del motor pre-fetch con CirrusSearch para WikiDeveloperLightbox.astro y Bento Graph.
 * Devuelve lotes de hasta 40 imágenes con `thumbUrl` (800px), `url`, `cleanTitle`, `author`,
 * `licenseShortName`, `width`, `height` y header User-Agent oficial de TGP.
 */

import type { APIRoute } from 'astro';
import { searchWikimediaImages } from '../../lib/wikimediaSearch';
import { TGP_WIKI_USER_AGENT, ensureOptimizedWikiUrl } from '../../lib/bentoImageTransmuter';


export const GET: APIRoute = async ({ request }) => {
  const url = new URL(request.url);
  const query = (url.searchParams.get('query') || '').trim();
  const limit = Math.min(Number(url.searchParams.get('limit') || '40'), 40);

  if (!query) {
    return new Response(JSON.stringify({ images: [], searchTermEnglish: '' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  }

  try {
    // Traducción semántica vía Wikidata wbsearchentities para buscar en inglés en Commons
    let searchTermEnglish = query;
    try {
      const wdRes = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(query)}&language=es&format=json&limit=1&origin=*`,
        { headers: { 'User-Agent': TGP_WIKI_USER_AGENT } }
      );
      if (wdRes.ok) {
        const wdData = await wdRes.json();
        const qid = wdData?.search?.[0]?.id;
        if (qid) {
          const entRes = await fetch(
            `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=labels&languages=en&format=json&origin=*`,
            { headers: { 'User-Agent': TGP_WIKI_USER_AGENT } }
          );
          if (entRes.ok) {
            const entData = await entRes.json();
            const enLabel = entData?.entities?.[qid]?.labels?.en?.value;
            if (enLabel) searchTermEnglish = enLabel;
          }
        }
      }
    } catch {
      // Fallback al query directo
    }

    const rawImages = await searchWikimediaImages(searchTermEnglish, {
      limit,
      fetchCandidates: 50,
      thumbWidth: 800,
      minWidth: 400,
      minHeight: 350,
      orientation: 'any',
      userAgent: TGP_WIKI_USER_AGENT
    });

    const images = rawImages.map((img, idx) => {
      const isCC0 = /cc0|public domain|pd/i.test(img.license || '');
      return {
        id: `wiki-${idx + 1}`,
        title: img.rawTitle,
        cleanTitle: img.title,
        url: img.originalUrl,
        thumbUrl: ensureOptimizedWikiUrl(img.thumbUrl || img.originalUrl, 800),
        width: img.width,
        height: img.height,
        license: img.license,
        licenseShortName: img.license,
        isCC0OrPublicDomain: isCC0,
        author: img.author,
        description: img.description || ''
      };
    });

    return new Response(
      JSON.stringify({
        ok: true,
        query,
        searchTermEnglish,
        images
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ ok: false, error: err?.message || 'Error en wiki-curator-search', images: [] }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};

