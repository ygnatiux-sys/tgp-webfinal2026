/**
 * src/lib/atlasNavigation.ts
 * Helpers compartidos de enrutamiento para el ecosistema Atlas TGP.
 * Resuelve '/' en subdominio atlas.* y '/atlas/' en entornos locales/preview,
 * protegiendo la navegación de usuarios que ingresan desde grafo.*.
 */

export function isAtlasSubdomain(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.toLowerCase().startsWith('atlas.');
}

export function isGrafoSubdomain(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.toLowerCase().startsWith('grafo.');
}

/**
 * Devuelve la URL raíz del Atlas según el dominio actual:
 * - En atlas.thegreatpuzzleproject.com -> '/'
 * - En local / preview / dominio principal -> '/atlas/'
 */
export function getAtlasHomeHref(): string {
  return isAtlasSubdomain() ? '/' : '/atlas/';
}

/**
 * Devuelve la URL de una sala del Atlas según el dominio actual:
 * - En atlas.thegreatpuzzleproject.com -> '/sala/<slug>'
 * - En local / preview / dominio principal -> '/atlas/sala/<slug>'
 */
export function getAtlasSalaHref(slug: string): string {
  const clean = encodeURIComponent(slug);
  return isAtlasSubdomain() ? `/sala/${clean}` : `/atlas/sala/${clean}`;
}

/**
 * Indica si conviene mostrar el botón persistente "← Volver al Atlas"
 * (visible en atlas.*, rutas /atlas y local/preview; oculto si el usuario navega dentro de grafo.*).
 */
export function shouldShowAtlasReturn(): boolean {
  if (typeof window === 'undefined') return true;
  if (isGrafoSubdomain()) return false;
  return true;
}
