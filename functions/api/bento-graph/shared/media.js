/**
 * functions/api/bento-graph/shared/media.js
 * Utilidades de imágenes, Wikimedia Commons y transmutación directa a Cloudflare R2 ($0/mes, cero Cloud Run)
 */

export const TGP_WIKI_USER_AGENT =
  'TGP-BentoGraph/2.1 (https://thegreatpuzzleproject.com; contact@thegreatpuzzleproject.com)';
export const R2_PUBLIC_BASE = 'https://storage.thegreatpuzzleproject.com';

export function ensureOptimizedWikiUrl(url, width = 800) {
  if (!url) return '';
  let trimmed = url.trim();
  if (trimmed.includes('thegreatpuzzleproject.com') || trimmed.includes('r2.dev')) return trimmed;
  trimmed = trimmed.split('?')[0];
  if (trimmed.includes('/wikipedia/commons/thumb/')) {
    return trimmed.replace(/\/\d+px-/, `/${width}px-`);
  }
  if (trimmed.includes('upload.wikimedia.org/wikipedia/commons/')) {
    const filename = trimmed.split('/').pop();
    if (filename) return `https://commons.wikimedia.org/wiki/Special:FilePath/${filename}?width=${width}`;
  }
  if (trimmed.includes('commons.wikimedia.org/wiki/Special:FilePath/')) {
    return `${trimmed}?width=${width}`;
  }
  return trimmed;
}

function slugifyKey(str) {
  return String(str || 'asset')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'asset';
}

function extFromContentType(ct) {
  const lower = String(ct || '').toLowerCase();
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('png')) return 'png';
  if (lower.includes('gif')) return 'gif';
  return 'jpg';
}

/**
 * Descarga la imagen (Wikimedia o fuente pública) desde el Worker y la aloja directamente
 * en Cloudflare R2 (`env.R2_BENTO_MEDIA` -> `tgp-storage`), devolviendo la URL pública permanente
 * en `https://storage.thegreatpuzzleproject.com/...` sin depender jamás de Cloud Run ni hotlinks de Wikimedia.
 */
export async function transmuteUrlToR2(rawUrl, title, topic, env) {
  const optUrl = ensureOptimizedWikiUrl(rawUrl, 800);
  if (!optUrl) return '';
  if (optUrl.includes('storage.thegreatpuzzleproject.com')) return optUrl;

  if (env?.R2_BENTO_MEDIA) {
    try {
      const res = await fetch(optUrl, {
        headers: {
          'User-Agent': TGP_WIKI_USER_AGENT,
          'Accept': 'image/webp,image/jpeg,image/png,image/*;q=0.8'
        },
        redirect: 'follow'
      });
      if (res.ok) {
        const ct = res.headers.get('content-type') || 'image/jpeg';
        if (ct.startsWith('image/')) {
          const buf = await res.arrayBuffer();
          if (buf.byteLength > 500 && buf.byteLength < 12 * 1024 * 1024) {
            const folder = String(topic || 'bento-graph/nodes').replace(/^\/+|\/+$/g, '');
            const ext = extFromContentType(ct);
            const r2Key = `${folder}/${slugifyKey(title)}.${ext}`;
            await env.R2_BENTO_MEDIA.put(r2Key, buf, {
              httpMetadata: {
                contentType: ct,
                cacheControl: 'public, max-age=31536000, immutable'
              }
            });
            return `${R2_PUBLIC_BASE}/${r2Key}`;
          }
        }
      }
    } catch {}
  }
  return optUrl;
}

export async function fetchOneWikiThumb(searchTerm, width = 600) {
  try {
    const cirrus = `${searchTerm} filetype:bitmap fileres:>500 -intitle:map -intitle:svg -intitle:flag`;
    const cmParams = new URLSearchParams({
      action: 'query',
      format: 'json',
      generator: 'search',
      gsrsearch: cirrus,
      gsrnamespace: '6',
      gsrlimit: '4',
      prop: 'imageinfo',
      iiprop: 'url|size',
      iiurlwidth: String(width),
      origin: '*'
    });
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${cmParams.toString()}`, {
      headers: {
        'Accept': 'application/json',
        'Api-User-Agent': TGP_WIKI_USER_AGENT,
        'User-Agent': TGP_WIKI_USER_AGENT
      }
    });
    if (res.ok) {
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {});
      for (const p of pages) {
        const info = p?.imageinfo?.[0];
        if (info && (info.thumburl || info.url)) {
          return ensureOptimizedWikiUrl(info.thumburl || info.url, width);
        }
      }
    }
  } catch {}
  return '';
}
