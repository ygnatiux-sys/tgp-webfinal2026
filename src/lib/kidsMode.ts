import { atom } from 'nanostores';
import { playColorPick } from './soundEngine';

const KIDS_MODE_KEY = 'digitables_kids_mode';

function readInitialKidsMode(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(KIDS_MODE_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export const $isKidsMode = atom<boolean>(readInitialKidsMode());

export function setKidsMode(enabled: boolean): void {
  $isKidsMode.set(enabled);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(KIDS_MODE_KEY, String(enabled));
    } catch {
      // Ignorar errores de almacenamiento
    }
  }
}

export function useKidsMode() {
  return {
    get isKidsMode() {
      return $isKidsMode.get();
    },
    setKidsMode,
    subscribe: (cb: (enabled: boolean) => void) => $isKidsMode.subscribe(cb)
  };
}

export interface HoldButtonOptions {
  durationMs?: number;
  shouldRequireHold?: () => boolean;
  holdingText?: string;
  onConfirm: () => void;
}

/**
 * Convierte cualquier botón o enlace táctil en un HoldButton (2000ms) cuando
 * `shouldRequireHold()` devuelve `true`. Aplica barra de llenado a 60fps,
 * `scale(0.96)`, bloqueo de menú contextual iOS/Android y vibración háptica.
 */
export function bindHoldButton(
  el: HTMLElement,
  {
    durationMs = 2000,
    shouldRequireHold = () => $isKidsMode.get(),
    holdingText = 'Mantené 2s...',
    onConfirm
  }: HoldButtonOptions
): () => void {
  el.style.position = el.style.position || 'relative';
  el.style.overflow = 'hidden';
  el.style.userSelect = 'none';
  (el.style as CSSStyleDeclaration & { webkitUserSelect?: string; webkitTouchCallout?: string }).webkitUserSelect = 'none';
  (el.style as CSSStyleDeclaration & { webkitTouchCallout?: string }).webkitTouchCallout = 'none';
  el.style.touchAction = 'manipulation';

  // Barra de llenado progresivo a 60fps
  const fillBar = document.createElement('span');
  fillBar.setAttribute('aria-hidden', 'true');
  fillBar.style.cssText =
    'position:absolute;inset:0;width:0%;background:rgba(228,176,74,0.38);pointer-events:none;transition:none;border-radius:inherit;z-index:0;';
  el.prepend(fillBar);

  // Etiqueta temporal durante el hold
  const holdBadge = document.createElement('span');
  holdBadge.setAttribute('aria-hidden', 'true');
  holdBadge.textContent = holdingText;
  holdBadge.style.cssText =
    'display:none;position:relative;z-index:2;font-size:11px;font-weight:700;margin-left:4px;';
  el.appendChild(holdBadge);

  let rafId = 0;
  let startTime = 0;
  let activePointerId: number | null = null;
  let confirmedThisPress = false;

  const resetHold = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    activePointerId = null;
    startTime = 0;
    el.style.transform = '';
    fillBar.style.transition = 'width 180ms ease-out';
    fillBar.style.width = '0%';
    holdBadge.style.display = 'none';
  };

  const onContextMenu = (e: Event) => {
    e.preventDefault();
  };

  const onPointerDown = (e: PointerEvent) => {
    if (!shouldRequireHold()) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    confirmedThisPress = false;
    activePointerId = e.pointerId;
    startTime = performance.now();
    fillBar.style.transition = 'none';
    el.style.transform = 'scale(0.96)';
    holdBadge.style.display = 'inline';

    const tick = (now: number) => {
      if (activePointerId === null) return;
      const elapsed = now - startTime;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      fillBar.style.width = `${pct}%`;

      if (elapsed >= durationMs) {
        confirmedThisPress = true;
        resetHold();
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(35);
        }
        playColorPick();
        onConfirm();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
  };

  const onPointerCancelOrUp = () => {
    if (activePointerId !== null) resetHold();
  };

  const onClick = (e: MouseEvent) => {
    if (!shouldRequireHold()) {
      onConfirm();
      return;
    }
    // En Modo Niño, bloqueamos el click corto (e incluso el click tras confirm)
    // para que `onConfirm()` se ejecute únicamente al completar los 2000ms.
    e.preventDefault();
    e.stopImmediatePropagation();
    confirmedThisPress = false;
  };

  el.addEventListener('contextmenu', onContextMenu);
  el.addEventListener('pointerdown', onPointerDown);
  el.addEventListener('pointerup', onPointerCancelOrUp);
  el.addEventListener('pointerleave', onPointerCancelOrUp);
  el.addEventListener('pointercancel', onPointerCancelOrUp);
  el.addEventListener('click', onClick, true);

  return () => {
    resetHold();
    el.removeEventListener('contextmenu', onContextMenu);
    el.removeEventListener('pointerdown', onPointerDown);
    el.removeEventListener('pointerup', onPointerCancelOrUp);
    el.removeEventListener('pointerleave', onPointerCancelOrUp);
    el.removeEventListener('pointercancel', onPointerCancelOrUp);
    el.removeEventListener('click', onClick, true);
  };
}
