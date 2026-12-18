// src/lib/grafoAccessConfig.ts
// Fase 3: Bandera central de acceso para TGP Grafo (taller privado hoy -> freemium / suscripción mañana).

import type { BentoHub } from './bentoGraphDb';

export type GrafoAccessMode = 'private_workshop' | 'freemium_public';

/**
 * Cambiar a 'freemium_public' cuando se abra TGP Grafo al público con muestras gratuitas + suscripción.
 * Mientras permanezca en 'private_workshop', todas las Salas, constelaciones y la Red Global están abiertas para el taller.
 */
export const ACCESS_MODE: GrafoAccessMode = 'private_workshop';

export function resolveEffectiveAccessMode(): GrafoAccessMode {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('preview_access') === 'freemium') {
      return 'freemium_public';
    }
  }
  return ACCESS_MODE;
}

export function isHubLocked(hub: BentoHub | null | undefined, mode: GrafoAccessMode): boolean {
  if (mode === 'private_workshop') return false;
  if (!hub) return true; // Red Global completa requiere membresía en modo freemium
  return hub.acceso !== 'publica';
}
