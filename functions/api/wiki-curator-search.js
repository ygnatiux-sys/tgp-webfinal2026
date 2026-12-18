// functions/api/wiki-curator-search.js
// Cloudflare Pages Function para /api/wiki-curator-search (usado por revistero.thegreatpuzzleproject.com)
// Evita el 404 en producción causado por la eliminación de dist/api durante el build estático de Astro.

const TGP_UA = 'TheGreatPuzzleProject/2.0 (https://thegreatpuzzleproject.com; contacto@thegreatpuzzleproject.com)';

function stripHtml(str) {
  return String(str || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const query = (url.searchParams.get('query') || '').trim();
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || '40') || 40, 1), 40);

  const jsonHeaders = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=300'
  };

  if (!query) {
    return new Response(JSON.stringify({ images: [], searchTermEnglish: '' }), {
      status: 200,
      headers: jsonHeaders
    });
  }

  try {
    // 1. Traducción semántica vía Wikidata (español -> inglés)
    let searchTermEnglish = query;
    try {
      const wdRes = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(query)}&language=es&format=json&limit=1&origin=*`,
        { headers: { 'User-Agent': TGP_UA } }
      );
      if (wdRes.ok) {
        const wdData = await wdRes.json();
        const qid = wdData?.search?.[0]?.id;
        if (qid) {
          const entRes = await fetch(
            `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${qid}&props=labels&languages=en&format=json&origin=*`,
            { headers: { 'User-Agent': TGP_UA } }
          );
          if (entRes.ok) {
            const entData = await entRes.json();
            const enLabel = entData?.entities?.[qid]?.labels?.en?.value;
            if (enLabel) searchTermEnglish = enLabel;
          }
        }
      }
    } catch {
      // Fallback al query original
    }

    // 2. Búsqueda en Wikimedia Commons con User-Agent oficial
    const commonsUrl =
      'https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6' +
      `&gsrsearch=${encodeURIComponent(searchTermEnglish)}` +
      '&gsrlimit=50&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=800&format=json&origin=*';

    const cmRes = await fetch(commonsUrl, { headers: { 'User-Agent': TGP_UA } });
    if (!cmRes.ok) {
      return new Response(
        JSON.stringify({ images: [], searchTermEnglish, error: `Wikimedia HTTP ${cmRes.status}` }),
        { status: 200, headers: jsonHeaders }
      );
    }

    const cmData = await cmRes.json();
    const pages = Object.values(cmData?.query?.pages || {});

    const images = [];
    for (const p of pages) {
      if (images.length >= limit) break;
      const info = p?.imageinfo?.[0];
      if (!info) continue;
      const mime = String(info.mime || '');
      if (!/^image\/(jpeg|png|webp|tiff)/i.test(mime)) continue;
      const w = Number(info.width || 0);
      const h = Number(info.height || 0);
      if (w < 400 || h < 350) continue;

      const meta = info.extmetadata || {};
      const license = stripHtml(meta.LicenseShortName?.value || meta.License?.value || 'Wikimedia Commons');
      const author = stripHtml(meta.Artist?.value || 'Wikimedia Commons');
      const description = stripHtml(meta.ImageDescription?.value || '');
      const rawTitle = String(p.title || '').replace(/^File:/i, '');
      const cleanTitle = rawTitle.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
      const isCC0 = /cc0|public domain|pd/i.test(license);

      images.push({
        id: `wiki-${images.length + 1}`,
        title: rawTitle,
        cleanTitle,
        url: info.url,
        thumbUrl: info.thumburl || info.url,
        width: w,
        height: h,
        license,
        licenseShortName: license,
        isCC0OrPublicDomain: isCC0,
        author,
        description
      });
    }

    return new Response(JSON.stringify({ images, searchTermEnglish }), {
      status: 200,
      headers: jsonHeaders
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ images: [], searchTermEnglish: query, error: String(err?.message || err) }),
      { status: 200, headers: jsonHeaders }
    );
  }
}
