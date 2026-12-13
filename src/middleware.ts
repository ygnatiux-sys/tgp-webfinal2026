// src/middleware.ts
// Enrutamiento para grafo.thegreatpuzzleproject.com (cualquier ruta -> /tgp-app/bento-hubs)
import { defineMiddleware } from 'astro:middleware';

export const onRequest = defineMiddleware((context, next) => {
  const host = context.url.hostname || '';

  if (
    host.startsWith('grafo.') &&
    !context.url.pathname.startsWith('/tgp-app/bento-hubs') &&
    !context.url.pathname.startsWith('/api/')
  ) {
    return context.rewrite('/tgp-app/bento-hubs');
  }

  return next();
});
