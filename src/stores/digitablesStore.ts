import { atom, computed } from 'nanostores';
import {
  FAUNA_ARGENTINA,
  type DigitableAnimalId
} from '../data/digitables/faunaArgentina';

const MUTE_KEY = 'tgp_digitables_muted_v1';
const ACTIVE_LEVEL_KEY = 'tgp_digitables_active_level_v1';
const ARTWORK_PREFIX = 'tgp_digitables_artwork_';
const UNLOCKED_AT_PREFIX = 'tgp_digitables_unlocked_at_';

export interface DigitableCardProgress {
  unlocked: boolean;
  artworkDataUrl?: string;
  unlockedAt?: string;
}

function readInitialMute(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(MUTE_KEY) === 'true';
  } catch {
    return false;
  }
}

function readAnimalCompleted(storageKey: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { completado?: boolean };
    return Boolean(parsed.completado);
  } catch {
    return false;
  }
}

function createEmptyCompletionMap(): Record<DigitableAnimalId, boolean> {
  return FAUNA_ARGENTINA.reduce(
    (acc, sp) => {
      acc[sp.id] = false;
      return acc;
    },
    {} as Record<DigitableAnimalId, boolean>
  );
}

export const $isMuted = atom<boolean>(false);
export const $activeLevelIndex = atom<number>(0);
export const $completedAnimals = atom<Record<DigitableAnimalId, boolean>>(
  createEmptyCompletionMap()
);
export const $paintedArtworks = atom<Partial<Record<DigitableAnimalId, string>>>({});
export const $digitableProgress = atom<Record<DigitableAnimalId, DigitableCardProgress>>(
  FAUNA_ARGENTINA.reduce(
    (acc, sp) => {
      acc[sp.id] = { unlocked: false };
      return acc;
    },
    {} as Record<DigitableAnimalId, DigitableCardProgress>
  )
);

export const $completedCount = computed($completedAnimals, (map) => {
  return Object.values(map).filter(Boolean).length;
});

export function hydrateDigitablesStore() {
  if (typeof window === 'undefined') return;
  $isMuted.set(readInitialMute());

  const nextMap = createEmptyCompletionMap();
  const nextArtworks: Partial<Record<DigitableAnimalId, string>> = {};
  const nextProgress = {} as Record<DigitableAnimalId, DigitableCardProgress>;
  for (const sp of FAUNA_ARGENTINA) {
    const unlocked = readAnimalCompleted(sp.storageKey);
    nextMap[sp.id] = unlocked;
    let artworkDataUrl: string | undefined;
    let unlockedAt: string | undefined;
    try {
      artworkDataUrl = localStorage.getItem(`${ARTWORK_PREFIX}${sp.id}_v1`) || undefined;
      unlockedAt = localStorage.getItem(`${UNLOCKED_AT_PREFIX}${sp.id}_v1`) || undefined;
      if (artworkDataUrl) nextArtworks[sp.id] = artworkDataUrl;
    } catch {
      // Ignorar
    }
    nextProgress[sp.id] = { unlocked: unlocked || Boolean(artworkDataUrl), artworkDataUrl, unlockedAt };
  }
  $completedAnimals.set(nextMap);
  $paintedArtworks.set(nextArtworks);
  $digitableProgress.set(nextProgress);

  try {
    const savedIdx = Number(localStorage.getItem(ACTIVE_LEVEL_KEY));
    if (Number.isInteger(savedIdx) && savedIdx >= 0 && savedIdx < FAUNA_ARGENTINA.length) {
      $activeLevelIndex.set(savedIdx);
    }
  } catch {
    // Ignorar errores de almacenamiento
  }
}

export function setMuted(muted: boolean) {
  $isMuted.set(muted);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(MUTE_KEY, String(muted));
    } catch {
      // Ignorar
    }
  }
}

export function toggleMuted(): boolean {
  const next = !$isMuted.get();
  setMuted(next);
  return next;
}

export function setAnimalCompleted(id: DigitableAnimalId, completed: boolean) {
  const current = $completedAnimals.get();
  if (current[id] !== completed) {
    $completedAnimals.set({
      ...current,
      [id]: completed
    });
  }
  const curProg = $digitableProgress.get();
  const prev = curProg[id] ?? { unlocked: false };
  const unlockedAt = completed ? prev.unlockedAt || new Date().toLocaleDateString() : undefined;
  if (completed && typeof window !== 'undefined' && unlockedAt) {
    try {
      localStorage.setItem(`${UNLOCKED_AT_PREFIX}${id}_v1`, unlockedAt);
    } catch {
      // Ignorar
    }
  }
  $digitableProgress.set({
    ...curProg,
    [id]: { ...prev, unlocked: completed, unlockedAt }
  });
}

export function savePaintedArtwork(id: DigitableAnimalId, dataUrl: string) {
  const current = $paintedArtworks.get();
  $paintedArtworks.set({ ...current, [id]: dataUrl });
  const unlockedAt = new Date().toLocaleDateString();
  const curProg = $digitableProgress.get();
  $digitableProgress.set({
    ...curProg,
    [id]: { unlocked: true, artworkDataUrl: dataUrl, unlockedAt }
  });
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(`${ARTWORK_PREFIX}${id}_v1`, dataUrl);
      localStorage.setItem(`${UNLOCKED_AT_PREFIX}${id}_v1`, unlockedAt);
    } catch {
      // Ignorar si excede cuota
    }
  }
}

export function setActiveLevelIndex(idx: number) {
  const clamped = Math.max(0, Math.min(FAUNA_ARGENTINA.length - 1, idx));
  $activeLevelIndex.set(clamped);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(ACTIVE_LEVEL_KEY, String(clamped));
    } catch {
      // Ignorar
    }
  }
}

export type { DigitableAnimalId };
