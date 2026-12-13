/**
 * functions/api/bento-graph/handlers/searchDual.js
 * Búsqueda dual: Wikidata entidades + Wikimedia Commons imágenes Cirrus
 */
import { TGP_WIKI_USER_AGENT, ensureOptimizedWikiUrl } from '../shared/media.js';

export async function handleSearchDual(request, env, jsonHeaders) {
  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ ok: false, error: 'Método no permitido' }), {
      status: 405,
      headers: jsonHeaders
    });
  }

  const url = new URL(request.url);
  const query = (url.searchParams.get('query') || '').trim();
  const limit = Math.min(Number(url.searchParams.get('limit') || '24'), 40);

  const headers = {
    'Accept': 'application/json',
    'Api-User-Agent': TGP_WIKI_USER_AGENT,
    'User-Agent': TGP_WIKI_USER_AGENT
  };

  let qid = '', label = query, description = '', searchTermEn = query;
  const wdRes = await fetch(
    `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(query)}&language=es&format=json&limit=3&origin=*`,
    { headers }
  ).catch(() => null);
  if (wdRes && wdRes.ok) {
    const wdData = await wdRes.json();
    const first = wdData?.search?.[0];
    if (first) {
      qid = first.id || '';
      label = first.label || query;
      description = first.description || '';
    }
  }

  const cirrus = `${searchTermEn} filetype:bitmap fileres:>800 -intitle:map -intitle:svg -intitle:flag`;
  const cmParams = new URLSearchParams({
    action: 'query', format: 'json', generator: 'search',
    gsrsearch: cirrus, gsrnamespace: '6', gsrlimit: String(limit),
    prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '800', origin: '*'
  });
  const cmRes = await fetch(`https://commons.wikimedia.org/w/api.php?${cmParams.toString()}`, { headers }).catch(() => null);
  const images = [];
  if (cmRes && cmRes.ok) {
    const cmData = await cmRes.json();
    const pages = Object.values(cmData?.query?.pages || {});
    pages.forEach((p, idx) => {
      const info = p?.imageinfo?.[0];
      if (!info) return;
      images.push({
        id: `wiki-${idx}`,
        title: (p.title || '').replace(/^File:/i, '').replace(/\.[^/.]+$/, ''),
        rawTitle: p.title || '',
        thumbUrl: ensureOptimizedWikiUrl(info.thumburl || info.url, 800),
        originalUrl: info.url,
        width: info.width || 800,
        height: info.height || 800,
        license: info.extmetadata?.LicenseShortName?.value || 'CC / PD'
      });
    });
  }

  return new Response(
    JSON.stringify({
      ok: true,
      query,
      searchTermEnglish: searchTermEn,
      entity: {
        label,
        type: 'autor',
        google_kg_id: qid ? `kg:/wikidata/${qid}` : '',
        wikidata_qid: qid,
        summary: description || `Entidad histórica en TGP Bento Graph: ${label}`,
        epoch: 'Archivo TGP',
        primary_image_url: images[0]?.thumbUrl || ''
      },
      images
    }),
    { status: 200, headers: jsonHeaders }
  );
}

