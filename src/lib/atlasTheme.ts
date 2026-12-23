// src/lib/atlasTheme.ts
// Gestión liviana del tema Material You (Noche calmado / Día pastel) para atlas.*
// Persistido en localStorage y sincronizado con document.documentElement.dataset.atlasTheme.

export type AtlasTheme = 'dark' | 'light';

export const ATLAS_THEME_STORAGE_KEY = 'tgp-atlas-theme';
export const ATLAS_THEME_EVENT = 'tgp:atlas-theme-change';

export function getAtlasTheme(): AtlasTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const stored = window.localStorage.getItem(ATLAS_THEME_STORAGE_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {}
  const attr = document.documentElement.getAttribute('data-atlas-theme');
  return attr === 'light' ? 'light' : 'dark';
}

export function applyAtlasTheme(theme: AtlasTheme): void {
  if (typeof window === 'undefined') return;
  document.documentElement.setAttribute('data-atlas-theme', theme);
  try {
    window.localStorage.setItem(ATLAS_THEME_STORAGE_KEY, theme);
  } catch {}
  window.dispatchEvent(new CustomEvent<AtlasTheme>(ATLAS_THEME_EVENT, { detail: theme }));
}

export function toggleAtlasTheme(): AtlasTheme {
  const next: AtlasTheme = getAtlasTheme() === 'light' ? 'dark' : 'light';
  applyAtlasTheme(next);
  return next;
}
