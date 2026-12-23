// src/middleware.ts
// Enrutamiento de subdominios hermanos:
// - grafo.thegreatpuzzleproject.com -> /tgp-app/bento-hubs
// - atlas.thegreatpuzzleproject.com -> /atlas/ (portada Bento) y /atlas/sala/[slug] (sala interactiva)
import { defineMiddleware } from 'astro:middleware';

export const onRequest = defineMiddleware((context, next) => {
  const host = context.url.hostname || '';
  const pathname = context.url.pathname;

  if (
    host.startsWith('grafo.') &&
    !pathname.startsWith('/tgp-app/bento-hubs') &&
    !pathname.startsWith('/api/')
  ) {
    return context.rewrite('/tgp-app/bento-hubs');
  }

  if (
    host.startsWith('atlas.') &&
    !pathname.startsWith('/atlas') &&
    !pathname.startsWith('/entidad') &&
    !pathname.startsWith('/puzzles') &&
    !pathname.startsWith('/api/') &&
    !pathname.startsWith('/_astro/') &&
    !pathname.startsWith('/fonts/')
  ) {
    if (pathname === '/' || pathname === '') {
      return context.rewrite('/atlas/');
    }
    if (pathname.startsWith('/sala/')) {
      return context.rewrite(`/atlas${pathname}`);
    }
  }

  return next();
});
