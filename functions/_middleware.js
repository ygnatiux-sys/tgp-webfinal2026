/**
 * functions/_middleware.js
 * Enrutador de Subdominio en Cloudflare Pages Edge:
 * Si entra por `https://grafo.thegreatpuzzleproject.com/*`, sirve directamente
 * la Suite Visual de 3 Herramientas:
 * 1. '/' -> Bento Hubs (D3)
 * 2. '/ontologia' o '/grafo' -> TGP Grapher (Cypher / KG)
 * 3. '/revistero' o '/curador' -> Revistero Maker (Mesa de Luz)
 */

export async function onRequest(context) {
  const url = new URL(context.request.url);

  // 0A. Rutas dinámicas SSR de Entidades (/entidad/:slug, /en/entidad/:slug, /pt/entidad/:slug)
  // e Informes públicos compartibles (/informes/:slug) pasan directo a sus Pages Functions en TODOS los hosts
  if (
    /^(\/(en|pt))?\/entidad\/[a-z0-9-]+\/?$/i.test(url.pathname) ||
    /^\/informes\/[a-z0-9-]+\/?$/i.test(url.pathname)
  ) {
    return context.next();
  }

  // 0B. Rutas dinámicas públicas de Puzzles (/puzzles/:tema)
  // Sirve el cascarón Dark Academia de Astro sin recompilar al sumar nuevos Puzzles en D1.
  if (
    !url.hostname.startsWith('grafo.') &&
    !url.pathname.startsWith('/api/') &&
    !url.pathname.startsWith('/_astro/') &&
    !url.pathname.includes('.')
  ) {
    let shellAsset = null;
    if (url.pathname === '/puzzles' || url.pathname.startsWith('/puzzles/')) {
      shellAsset = '/puzzles/';
    } else if (url.pathname === '/entidad' || url.pathname === '/entidad/') {
      shellAsset = '/entidad/';
    }

    if (shellAsset && context.env?.ASSETS) {
      try {
        const shellUrl = new URL(shellAsset, url.origin);
        const res = await context.env.ASSETS.fetch(new Request(shellUrl.toString()));
        if (res && res.status === 200) {
          return new Response(res.body, {
            status: 200,
            headers: {
              ...Object.fromEntries(res.headers),
              'content-type': 'text/html; charset=utf-8',
              'cache-control': 'public, max-age=0, must-revalidate'
            }
          });
        }
      } catch {}
    }
  }

  // 0. Enrutamiento exclusivo para el subdominio hermano atlas.*
  if (url.hostname.startsWith('atlas.')) {
    if (
      url.pathname.startsWith('/api/') ||
      url.pathname.startsWith('/_astro/') ||
      url.pathname.startsWith('/fonts/') ||
      url.pathname.includes('.')
    ) {
      return context.next();
    }
    if (url.pathname.startsWith('/atlas')) {
      return context.next();
    }

    // Mapeo limpio de salas: /sala/[slug] (con o sin barra final)
    // IMPORTANTE: Cloudflare Pages ASSETS redirige con 308 las rutas terminadas en /index.html;
    // se deben pedir con barra final (/atlas/sala/[slug]/) para obtener HTTP 200 directo.
    const salaMatch = url.pathname.match(/^\/sala\/([a-z0-9-]+)\/?$/i);
    const candidateAssets = salaMatch
      ? [`/atlas/sala/${salaMatch[1].toLowerCase()}/`, '/atlas/sala/']
      : ['/atlas/'];

    for (const targetAtlasAsset of candidateAssets) {
      try {
        const atlasUrl = new URL(targetAtlasAsset, url.origin);
        let res = await context.env.ASSETS.fetch(new Request(atlasUrl.toString()));
        if (res && res.status >= 300 && res.status < 400) {
          const loc = res.headers.get('location');
          if (loc) {
            res = await context.env.ASSETS.fetch(new Request(new URL(loc, url.origin).toString()));
          }
        }
        if (res && res.status === 200) {
          const html = await res.text();
          // Cloudflare Pages devuelve /index.html (200) como fallback SPA para slugs dinámicos no pre-renderizados;
          // solo aceptamos el candidato si realmente es la plantilla de Atlas (contiene 'atlas-root').
          if (salaMatch && targetAtlasAsset !== '/atlas/sala/' && !html.includes('atlas-root')) {
            continue;
          }
          return new Response(html, {
            status: 200,
            headers: {
              ...Object.fromEntries(res.headers),
              'content-type': 'text/html; charset=utf-8',
              'cache-control': 'public, max-age=0, must-revalidate'
            }
          });
        }
      } catch {}
    }
    return Response.redirect(new URL('/atlas/', url.origin), 302);
  }

  // 1. Enrutamiento exclusivo para el subdominio grafo.*
  if (url.hostname.startsWith('grafo.')) {
    // A. Permitir peticiones API intactas
    if (url.pathname.startsWith('/api/')) {
      return context.next();
    }

    // B. Permitir assets estáticos directos (_astro, revistero-estilos, js, css, fuentes, imágenes, etc.)
    if (url.pathname.startsWith('/_astro/') || url.pathname.startsWith('/revistero-estilos/') || url.pathname.includes('.')) {
      if (context.env && context.env.ASSETS) {
        return context.env.ASSETS.fetch(context.request);
      }
      return context.next();
    }

    // C. Si ya viene explícitamente a /tgp-app/..., continuar normalmente
    if (url.pathname.startsWith('/tgp-app/')) {
      return context.next();
    }

    // D. Mapeo de Rutas Limpias de la Suite Visual:
    let targetAsset = '/tgp-app/bento-hubs/index.html';

    if (url.pathname.startsWith('/ontologia') || url.pathname.startsWith('/grafo')) {
      targetAsset = '/tgp-app/laboratorio-ontologico/index.html';
    } else if ((url.pathname.startsWith('/revistero') && !url.pathname.startsWith('/revistero-estilos')) || url.pathname.startsWith('/curador')) {
      targetAsset = '/tgp-app/revistero/index.html';
    }

    try {
      const assetUrl = new URL(targetAsset, url.origin);
      const assetResponse = await context.env.ASSETS.fetch(new Request(assetUrl.toString(), context.request));
      
      if (assetResponse && assetResponse.status === 200) {
        return new Response(assetResponse.body, {
          status: 200,
          headers: {
            ...Object.fromEntries(assetResponse.headers),
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'public, max-age=0, must-revalidate'
          }
        });
      }
    } catch (e) {
      // Fallback
    }

    // Fallback: Redirección limpia al asset correspondiente
    return Response.redirect(new URL(targetAsset.replace('/index.html', '/'), url.origin), 302);
  }

  // 2. Para thegreatpuzzleproject.com y cualquier otro dominio, continuar con el flujo normal
  return context.next();
}
