/**
 * src/lib/bentoImageTransmuter.ts
 * Motor Dual de Optimización y Persistencia en R2 (.webp <= 800px) para TGP Bento Graph.
 *
 * Reglas de Oro:
 * 1. User-Agent oficial de TGP obligatorio para Wikimedia Commons (evita HTTP 403).
 * 2. Nunca descarga originales TIFF/PNG gigantes de 40MB: fuerza siempre URLs escaladas a 800px.
 * 3. Transmuta a .WebP y aloja en R2 usando el servicio existente `tgp-vault-run` (/image-ingest)
 *    bajo el tópico/carpeta aislada `bento-graph`, o directamente en el binding `R2_BENTO_MEDIA`.
 */

export const TGP_WIKI_USER_AGENT =
  'TGP-BentoGraph/1.0 (https://thegreatpuzzleproject.com; contact@thegreatpuzzleproject.com)';

export const VAULT_RUN_IMAGE_INGEST_URL =
  'https://tgp-vault-run-713934653057.us-central1.run.app/image-ingest';

/**
 * Asegura que cualquier URL de Wikimedia Commons apunte a un thumbnail rasterizado de <= 800px
 * en lugar de un archivo TIFF/PNG original de 30-50 MB.
 */
export function ensureOptimizedWikiUrl(url: string, targetWidth = 800): string {
  if (!url) return '';
  const trimmed = url.trim();

  // Si ya es de nuestro R2, devolver intacta
  if (
    trimmed.includes('thegreatpuzzleproject.com') ||
    trimmed.includes('r2.dev') ||
    trimmed.includes('r2.cloudflarestorage.com')
  ) {
    return trimmed;
  }

  // Si ya es un thumbnail de Wikimedia con /px-, ajustar a targetWidth si es mayor a 1280px
  if (trimmed.includes('upload.wikimedia.org/wikipedia/commons/thumb/')) {
    return trimmed.replace(/\/\d+px-/, `/${targetWidth}px-`);
  }

  // Si es una URL cruda de Wikimedia Commons sin /thumb/, convertir a Special:FilePath con width
  if (trimmed.includes('upload.wikimedia.org/wikipedia/commons/')) {
    const parts = trimmed.split('/');
    const filename = parts[parts.length - 1];
    if (filename) {
      return `https://commons.wikimedia.org/wiki/Special:FilePath/${filename}?width=${targetWidth}`;
    }
  }

  return trimmed;
}

export interface TransmuteResult {
  originalUrl: string;
  r2WebpUrl: string;
  source: 'r2-already' | 'vault-run-webp' | 'r2-binding-direct' | 'wiki-800px-fallback';
}

/**
 * Transmuta una URL de imagen (Wikimedia u otra) a .WebP en R2 para que quede persistida
 * en nuestros propios repositorios sin CORS ni enlaces rotos.
 */
export async function transmuteImageToR2Webp(
  rawUrl: string,
  options: {
    title?: string;
    topic?: string;
    vaultPin?: string;
    r2Bucket?: any; // R2Bucket binding (R2_BENTO_MEDIA)
    publicR2BaseUrl?: string;
  } = {}
): Promise<TransmuteResult> {
  const optimizedSourceUrl = ensureOptimizedWikiUrl(rawUrl, 800);
  if (!optimizedSourceUrl) {
    return { originalUrl: rawUrl, r2WebpUrl: '', source: 'wiki-800px-fallback' };
  }

  // 1. Si ya está en nuestro R2 en formato .webp, no gastar créditos ni re-procesar
  if (
    optimizedSourceUrl.includes('thegreatpuzzleproject.com') ||
    optimizedSourceUrl.includes('storage.tgp') ||
    optimizedSourceUrl.endsWith('.webp') && optimizedSourceUrl.includes('r2.')
  ) {
    return {
      originalUrl: rawUrl,
      r2WebpUrl: optimizedSourceUrl,
      source: 'r2-already'
    };
  }

  const topic = options.topic || 'bento-graph';
  const cleanSlug = (options.title || rawUrl.split('/').pop() || 'bento-asset')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);

  // 2. VÍA PRIMARIA: Servicio existente `tgp-vault-run` en Cloud Run (Convierte a WebP con Sharp y sube a R2)
  const pin = options.vaultPin || (typeof process !== 'undefined' ? process.env?.VAULT_PIN : '') || '';
  if (pin) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      const res = await fetch(VAULT_RUN_IMAGE_INGEST_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${pin}`,
          'User-Agent': TGP_WIKI_USER_AGENT
        },
        body: JSON.stringify({
          url: optimizedSourceUrl,
          topic,
          title: cleanSlug
        }),
        signal: controller.signal
      });
      clearTimeout(timer);

      if (res.ok) {
        const data = await res.json();
        const r2Url = data.url || data.r2url || data.publicUrl;
        if (r2Url) {
          return {
            originalUrl: rawUrl,
            r2WebpUrl: r2Url,
            source: 'vault-run-webp'
          };
        }
      }
    } catch (err) {
      console.warn('[BentoImageTransmuter] Fallback desde tgp-vault-run:', err);
    }
  }

  // 3. VÍA SECUNDARIA: Binding directo R2_BENTO_MEDIA en Cloudflare Worker (con Cloudflare Image Resizing a WebP)
  if (options.r2Bucket && typeof options.r2Bucket.put === 'function') {
    try {
      const imgRes = await fetch(optimizedSourceUrl, {
        headers: {
          'User-Agent': TGP_WIKI_USER_AGENT,
          'Accept': 'image/webp,image/avif,image/*,*/*;q=0.8'
        },
        // En Cloudflare Workers solicita conversión automática a WebP 800px en el borde
        cf: {
          image: {
            width: 800,
            quality: 82,
            format: 'webp'
          }
        } as any
      });

      if (imgRes.ok) {
        const buffer = await imgRes.arrayBuffer();
        const hash = Math.abs(
          optimizedSourceUrl.split('').reduce((a, b) => ((a << 5) - a + b.charCodeAt(0)) | 0, 0)
        ).toString(36);
        const key = `bento-graph/${cleanSlug}-${hash}.webp`;

        await options.r2Bucket.put(key, buffer, {
          httpMetadata: {
            contentType: 'image/webp',
            cacheControl: 'public, max-age=31536000, immutable'
          }
        });

        const baseUrl = (options.publicR2BaseUrl || 'https://storage.thegreatpuzzleproject.com').replace(/\/$/, '');
        return {
          originalUrl: rawUrl,
          r2WebpUrl: `${baseUrl}/${key}`,
          source: 'r2-binding-direct'
        };
      }
    } catch (err) {
      console.warn('[BentoImageTransmuter] Fallback desde R2_BENTO_MEDIA directo:', err);
    }
  }

  // 4. FALLBACK GARANTIZADO: URL de Wikimedia optimizada a 800px (lista para ser procesada por el script Desk Sharp)
  return {
    originalUrl: rawUrl,
    r2WebpUrl: optimizedSourceUrl,
    source: 'wiki-800px-fallback'
  };
}

/**
 * Procesa un array completo de URLs seleccionadas en el Selector Visual y las convierte/sincroniza a R2.
 */
export async function transmuteImageArrayToR2(
  urls: string[],
  options: {
    title?: string;
    topic?: string;
    vaultPin?: string;
    r2Bucket?: any;
    publicR2BaseUrl?: string;
  } = {}
): Promise<string[]> {
  if (!Array.isArray(urls) || urls.length === 0) return [];
  const uniqueUrls = Array.from(new Set(urls.filter(Boolean)));
  const results = await Promise.all(
    uniqueUrls.map((url, idx) =>
      transmuteImageToR2Webp(url, {
        ...options,
        title: `${options.title || 'node'}-${idx + 1}`
      })
    )
  );
  return results.map((r) => r.r2WebpUrl).filter(Boolean);
}

