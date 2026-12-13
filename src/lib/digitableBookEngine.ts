import confetti from 'canvas-confetti';
import gsap from 'gsap';
import { FAUNA_BY_ID } from '../data/digitables/faunaArgentina';
import { FAUNA_EN_BY_ID, ZONE_LABELS_EN } from '../data/digitables/faunaArgentinaEn';
import {
  $completedCount,
  $isMuted,
  hydrateDigitablesStore,
  setAnimalCompleted,
  toggleMuted,
  type DigitableAnimalId
} from '../stores/digitablesStore';
import {
  playEasterEggSound,
  playEraseSound,
  playErrorSound,
  playPaintSound,
  playResetSound,
  playRevealSound,
  syncHowlerMute
} from './digitablesAudio';
import { downloadDigitablePostcard } from './digitablePostcardExport';

export interface RevealAnimHandle {
  kill(): void;
}

export interface BookLabConfig {
  animalId: DigitableAnimalId;
  storageKey: string;
  defaultColor: string;
  confettiColors: string[];
  nextClueBadge: string;
  onStartReveal: (root: HTMLElement) => RevealAnimHandle[];
  onStopReveal: (root: HTMLElement) => void;
}

interface PersistedState {
  zones: Record<string, string>;
  completado: boolean;
}

const EMPTY_FILL = '#FFFFFF';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function fireTriumphConfetti(colors: string[]) {
  if (typeof window === 'undefined' || prefersReducedMotion()) return;
  const palette = [...colors, '#FDE68A', '#FFFDF8'];

  confetti({
    particleCount: 55,
    angle: 60,
    spread: 62,
    origin: { x: 0.08, y: 0.68 },
    colors: palette
  });

  confetti({
    particleCount: 55,
    angle: 120,
    spread: 62,
    origin: { x: 0.92, y: 0.68 },
    colors: palette
  });
}

function fireEasterEggStars() {
  if (typeof window === 'undefined' || prefersReducedMotion()) return;
  confetti({
    particleCount: 28,
    spread: 70,
    startVelocity: 26,
    scalar: 0.95,
    shapes: ['star'],
    colors: ['#FDE68A', '#E3A84F', '#68A357', '#FFFDF8'],
    origin: { x: 0.5, y: 0.52 }
  });
}

export function mountDigitableBook(root: HTMLElement, config: BookLabConfig) {
  if (root.dataset.labReady === 'true') return;
  root.dataset.labReady = 'true';

  hydrateDigitablesStore();

  const lang: 'es' | 'en' = root.dataset.lang === 'en' ? 'en' : 'es';
  const isEn = lang === 'en';
  const species = isEn ? FAUNA_EN_BY_ID[config.animalId] : FAUNA_BY_ID[config.animalId];
  const svgEl = root.querySelector<SVGSVGElement>('svg[viewBox="0 0 800 800"]');
  const zones = Array.from(root.querySelectorAll<SVGElement>('.zona-pintable'));
  const totalZones = zones.length;
  const toolButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-tool]'));
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-action="reset"]');
  const muteBtn = root.querySelector<HTMLButtonElement>('[data-action="toggle-mute"]');
  const freePaletteBtn = root.querySelector<HTMLButtonElement>('[data-action="toggle-free-palette"]');
  const freePaletteIcon = root.querySelector<HTMLElement>('[data-free-palette-icon]');
  const freePaletteRow = root.querySelector<HTMLElement>('[data-free-palette-row]');
  const postcardBtn = root.querySelector<HTMLButtonElement>('[data-action="download-postcard"]');
  const easterBtn = root.querySelector<HTMLButtonElement>('[data-easter-egg-btn]');
  const easterPanel = root.querySelector<HTMLElement>('[data-easter-egg-panel]');

  const progressText = root.querySelector<HTMLElement>('[data-progress-text]');
  const progressBar = root.querySelector<HTMLElement>('[data-progress-bar]');
  const hintPill = root.querySelector<HTMLElement>('[data-zone-hint]');
  const activeLabel = root.querySelector<HTMLElement>('[data-zone-active-label]');

  const unlockCard = root.querySelector<HTMLElement>('[data-unlock-card]');
  const statusBadge = root.querySelector<HTMLElement>('[data-status-badge]');
  const clueBadge = root.querySelector<HTMLElement>('[data-clue-badge]');
  const errorToast = root.querySelector<HTMLElement>('[data-error-toast]');
  const nextBtn = root.querySelector<HTMLAnchorElement | HTMLButtonElement>('[data-next-btn]');
  const stampEl = root.querySelector<HTMLElement>('[data-exlibris-stamp]');
  const realRevealCard = root.querySelector<HTMLElement>('[data-real-reveal-card]');
  const bookFrame = root.querySelector<HTMLElement>('[data-book-frame]');

  let activeColor = config.defaultColor.toUpperCase();
  let isCompleted = false;
  let remainingZones = totalZones;
  let activeAnimations: RevealAnimHandle[] = [];
  let errorTimeout: number | null = null;

  function readState(): PersistedState {
    try {
      const raw = localStorage.getItem(config.storageKey);
      if (!raw) return { zones: {}, completado: false };
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        zones: parsed.zones && typeof parsed.zones === 'object' ? parsed.zones : {},
        completado: Boolean(parsed.completado)
      };
    } catch {
      return { zones: {}, completado: false };
    }
  }

  function writeState() {
    const zonesMap: Record<string, string> = {};
    zones.forEach((z) => {
      const id = z.dataset.zonaId || '';
      const fill = (z.getAttribute('fill') || EMPTY_FILL).toUpperCase();
      if (id) zonesMap[id] = fill;
    });

    try {
      localStorage.setItem(
        config.storageKey,
        JSON.stringify({ zones: zonesMap, completado: isCompleted })
      );
    } catch {
      // Ignorar errores de cuota o modo privado
    }
  }

  function stopReveal() {
    activeAnimations.forEach((anim) => anim.kill());
    activeAnimations = [];
    config.onStopReveal(root);
  }

  function startReveal() {
    stopReveal();
    if (prefersReducedMotion()) return;
    activeAnimations = config.onStartReveal(root);
  }

  function showErrorFeedback(targetEl: HTMLElement | null, message: string) {
    playErrorSound();
    if (targetEl && !prefersReducedMotion()) {
      gsap.fromTo(
        targetEl,
        { x: 0 },
        {
          keyframes: [{ x: -7 }, { x: 7 }, { x: -5 }, { x: 5 }, { x: 0 }],
          duration: 0.36,
          ease: 'power2.inOut'
        }
      );
    }
    if (errorToast) {
      errorToast.textContent = message;
      errorToast.classList.remove('opacity-0', 'pointer-events-none');
      errorToast.classList.add('opacity-100');
      if (errorTimeout) window.clearTimeout(errorTimeout);
      errorTimeout = window.setTimeout(() => {
        errorToast.classList.add('opacity-0', 'pointer-events-none');
        errorToast.classList.remove('opacity-100');
      }, 2400);
    }
  }

  function syncFreePaletteLock() {
    const unlocked = isCompleted || $completedCount.get() >= 1;
    if (freePaletteIcon) {
      freePaletteIcon.textContent = unlocked ? '🎨' : '🔒';
    }
    if (freePaletteBtn) {
      freePaletteBtn.classList.toggle('border-solid', unlocked);
      freePaletteBtn.classList.toggle('border-dashed', !unlocked);
      freePaletteBtn.classList.toggle('text-[#2D241E]', unlocked);
    }
  }

  function updateUnlockUI(completed: boolean, animateReveal = false) {
    if (!unlockCard || !statusBadge || !clueBadge || !nextBtn) return;

    if (completed) {
      unlockCard.classList.remove('bg-[#F7F2E7]', 'border-[#2D241E]/15');
      unlockCard.classList.add('bg-[#E9F5DF]', 'border-[#68A357]');

      statusBadge.textContent = isEn ? '🎉 Field Card Unlocked!' : '🎉 Nivel Completado';
      statusBadge.classList.remove('bg-[#EFE6D5]', 'text-[#6E5644]');
      statusBadge.classList.add('bg-[#68A357]', 'text-white');

      clueBadge.textContent = `🔓 ${config.nextClueBadge}`;
      clueBadge.classList.remove('opacity-60', 'blur-[1.5px]');
      clueBadge.classList.add('opacity-100', 'bg-white/90', 'border-[#68A357]/40');

      nextBtn.dataset.locked = 'false';
      nextBtn.classList.remove('bg-[#E5DEC9]', 'text-[#7A6F5E]', 'border-[#2D241E]/15');
      nextBtn.classList.add(
        'bg-[#2D241E]',
        'hover:bg-[#46382F]',
        'text-[#FFFDF8]',
        'shadow-md',
        'scale-[1.02]'
      );

      if (stampEl) {
        if (animateReveal && !prefersReducedMotion()) {
          gsap.fromTo(
            stampEl,
            { opacity: 0, scale: 1.9, rotation: -24 },
            { opacity: 1, scale: 1, rotation: -12, duration: 0.45, ease: 'back.out(2.2)' }
          );
        } else {
          gsap.set(stampEl, { opacity: 1, scale: 1, rotation: -12 });
        }
      }

      if (easterBtn) {
        easterBtn.classList.remove('hidden');
        easterBtn.classList.add('inline-flex');
      }

      if (realRevealCard) {
        realRevealCard.classList.remove('hidden');
        if (animateReveal && !prefersReducedMotion()) {
          gsap.fromTo(
            realRevealCard,
            { opacity: 0, y: 18, scale: 0.96 },
            { opacity: 1, y: 0, scale: 1, duration: 0.55, delay: 0.12, ease: 'power3.out' }
          );
        } else {
          gsap.set(realRevealCard, { opacity: 1, y: 0, scale: 1 });
        }
      }
    } else {
      unlockCard.classList.add('bg-[#F7F2E7]', 'border-[#2D241E]/15');
      unlockCard.classList.remove('bg-[#E9F5DF]', 'border-[#68A357]');

      statusBadge.textContent = isEn
        ? `🔒 ${remainingZones} ${remainingZones === 1 ? 'shape' : 'shapes'} left`
        : `🔒 Faltan ${remainingZones} zonas`;
      statusBadge.classList.add('bg-[#EFE6D5]', 'text-[#6E5644]');
      statusBadge.classList.remove('bg-[#68A357]', 'text-white');

      clueBadge.textContent = isEn
        ? '🔒 Next clue unlocks when you finish coloring'
        : '🔒 Pista del siguiente nivel oculta hasta completar';
      clueBadge.classList.add('opacity-60');
      clueBadge.classList.remove('opacity-100', 'bg-white/90', 'border-[#68A357]/40');

      nextBtn.dataset.locked = 'true';
      nextBtn.classList.add('bg-[#E5DEC9]', 'text-[#7A6F5E]', 'border-[#2D241E]/15');
      nextBtn.classList.remove(
        'bg-[#2D241E]',
        'hover:bg-[#46382F]',
        'text-[#FFFDF8]',
        'shadow-md',
        'scale-[1.02]'
      );

      if (stampEl) gsap.set(stampEl, { opacity: 0, scale: 1.5, rotation: -12 });
      if (easterBtn) {
        easterBtn.classList.add('hidden');
        easterBtn.classList.remove('inline-flex');
      }
      if (easterPanel) easterPanel.classList.add('hidden');
      if (realRevealCard) realRevealCard.classList.add('hidden');
    }

    syncFreePaletteLock();
  }

  function evaluateProgress(celebrateNow: boolean) {
    const paintedCount = zones.filter((z) => {
      const f = (z.getAttribute('fill') || EMPTY_FILL).toUpperCase();
      return f !== EMPTY_FILL;
    }).length;

    remainingZones = Math.max(0, totalZones - paintedCount);
    const pct = totalZones > 0 ? Math.round((paintedCount / totalZones) * 100) : 0;
    if (progressText) {
      progressText.textContent = isEn
        ? `${paintedCount} / ${totalZones} shapes`
        : `${paintedCount} / ${totalZones} zonas`;
    }
    if (progressBar) progressBar.style.width = `${pct}%`;

    const nowComplete = totalZones > 0 && paintedCount === totalZones;
    if (nowComplete && !isCompleted) {
      isCompleted = true;
      setAnimalCompleted(config.animalId, true);
      updateUnlockUI(true, celebrateNow);
      startReveal();
      if (celebrateNow) {
        playRevealSound();
        fireTriumphConfetti(config.confettiColors);
      }
    } else if (!nowComplete) {
      if (isCompleted) {
        isCompleted = false;
        setAnimalCompleted(config.animalId, false);
        stopReveal();
      }
      updateUnlockUI(false, false);
    }
  }

  function renderMuteButton(muted: boolean) {
    if (!muteBtn) return;
    muteBtn.setAttribute('aria-pressed', String(muted));
    muteBtn.innerHTML = muted
      ? `<span aria-hidden="true">🔇</span><span>${isEn ? 'Muted' : 'Silencio'}</span>`
      : `<span aria-hidden="true">🔊</span><span>${isEn ? 'Sound' : 'Sonido'}</span>`;
    muteBtn.classList.toggle('opacity-70', muted);
  }

  function selectTool(targetBtn: HTMLButtonElement) {
    activeColor = (targetBtn.dataset.color || EMPTY_FILL).toUpperCase();

    toolButtons.forEach((btn) => {
      const isTarget = btn === targetBtn;
      btn.setAttribute('aria-checked', String(isTarget));
      if (btn.dataset.tool === 'color') {
        btn.classList.toggle('border-[#2D241E]', isTarget);
        btn.classList.toggle('scale-110', isTarget);
        btn.classList.toggle('ring-4', isTarget);
        btn.classList.toggle('ring-[#2D241E]/15', isTarget);
        btn.classList.toggle('border-[#2D241E]/25', !isTarget);
      }
    });
  }

  const unsubMute = $isMuted.subscribe((muted) => {
    syncHowlerMute(muted);
    renderMuteButton(muted);
  });

  const unsubCount = $completedCount.subscribe(() => {
    syncFreePaletteLock();
  });

  muteBtn?.addEventListener('click', () => {
    const nextMuted = toggleMuted();
    syncHowlerMute(nextMuted);
    if (!nextMuted) playPaintSound();
  });

  freePaletteBtn?.addEventListener('click', () => {
    const unlocked = isCompleted || $completedCount.get() >= 1;
    if (!unlocked) {
      showErrorFeedback(
        freePaletteBtn,
        isEn
          ? 'Finish at least 1 animal to unlock the Free Studio Palette!'
          : '¡Completá al menos 1 animalito para desbloquear la Paleta Libre!'
      );
      return;
    }
    if (freePaletteRow) {
      const isHidden = freePaletteRow.classList.contains('hidden');
      freePaletteRow.classList.toggle('hidden', !isHidden);
      freePaletteRow.classList.toggle('flex', isHidden);
      playPaintSound();
    }
  });

  easterBtn?.addEventListener('click', () => {
    playEasterEggSound();
    fireEasterEggStars();
    if (easterPanel) {
      easterPanel.classList.remove('hidden');
      if (!prefersReducedMotion()) {
        gsap.fromTo(
          easterPanel,
          { opacity: 0, y: -8, scale: 0.96 },
          { opacity: 1, y: 0, scale: 1, duration: 0.35, ease: 'back.out(2)' }
        );
      }
    }
  });

  postcardBtn?.addEventListener('click', async () => {
    if (!svgEl || !species) return;
    playPaintSound();
    postcardBtn.disabled = true;
    const prevHtml = postcardBtn.innerHTML;
    postcardBtn.innerHTML = isEn
      ? '<span>⏳</span><span>Creating...</span>'
      : '<span>⏳</span><span>Generando...</span>';
    try {
      await downloadDigitablePostcard(svgEl, species, lang);
    } finally {
      postcardBtn.disabled = false;
      postcardBtn.innerHTML = prevHtml;
    }
  });

  toolButtons.forEach((btn) => {
    btn.addEventListener('click', () => selectTool(btn));
  });

  zones.forEach((zone) => {
    const rawLabel = zone.dataset.zona || (isEn ? 'Shape' : 'Zona');
    const label = isEn ? (ZONE_LABELS_EN[rawLabel] || rawLabel) : rawLabel;

    zone.addEventListener('mouseenter', () => {
      if (hintPill) {
        hintPill.textContent = label;
        hintPill.style.opacity = '1';
      }
      if (activeLabel) activeLabel.textContent = isEn ? `Shape: ${label}` : `Zona: ${label}`;
    });

    zone.addEventListener('mouseleave', () => {
      if (hintPill) hintPill.style.opacity = '0';
    });

    zone.addEventListener('click', () => {
      zone.setAttribute('fill', activeColor);
      if (activeColor === EMPTY_FILL) {
        playEraseSound();
      } else {
        playPaintSound();
      }

      if (bookFrame && !prefersReducedMotion()) {
        gsap.fromTo(
          bookFrame,
          { scale: 0.992 },
          { scale: 1, duration: 0.24, ease: 'back.out(2.4)' }
        );
      }

      if (hintPill) {
        hintPill.textContent = label;
        hintPill.style.opacity = '1';
      }
      if (activeLabel) {
        activeLabel.textContent =
          activeColor === EMPTY_FILL
            ? isEn
              ? `Erased: ${label}`
              : `Borrado: ${label}`
            : isEn
              ? `Painted: ${label}`
              : `Pintado: ${label}`;
      }

      evaluateProgress(true);
      writeState();
    });
  });

  nextBtn?.addEventListener('click', (e) => {
    if (!isCompleted) {
      e.preventDefault();
      showErrorFeedback(
        nextBtn,
        isEn
          ? `Oops! ${remainingZones} ${remainingZones === 1 ? 'shape' : 'shapes'} still left to color!`
          : `¡Ups! Todavía faltan ${remainingZones} zonas por pintar`
      );
      return;
    }

    const nextLevelRaw = nextBtn.dataset.nextLevelIndex;
    if (nextLevelRaw !== undefined && nextLevelRaw !== '') {
      e.preventDefault();
      window.dispatchEvent(
        new CustomEvent('tgp:digitable-advance', {
          detail: {
            toIndex: Number(nextLevelRaw),
            colors: config.confettiColors
          }
        })
      );
    }
  });

  resetBtn?.addEventListener('click', () => {
    zones.forEach((z) => z.setAttribute('fill', EMPTY_FILL));
    isCompleted = false;
    setAnimalCompleted(config.animalId, false);
    stopReveal();
    evaluateProgress(false);
    playResetSound();
    try {
      localStorage.removeItem(config.storageKey);
    } catch {
      // Ignorar
    }
    if (activeLabel) {
      activeLabel.textContent = isEn
        ? 'Clean canvas · Ready to paint!'
        : 'Lienzo limpio · Listo para empezar';
    }
  });

  document.addEventListener(
    'astro:before-swap',
    () => {
      unsubMute();
      unsubCount();
      stopReveal();
      if (errorTimeout) window.clearTimeout(errorTimeout);
    },
    { once: true }
  );

  // Hidratación inicial
  const saved = readState();
  zones.forEach((z) => {
    const id = z.dataset.zonaId || '';
    const savedFill = id ? saved.zones[id] : undefined;
    if (savedFill && /^#[0-9A-F]{6}$/i.test(savedFill)) {
      z.setAttribute('fill', savedFill.toUpperCase());
    } else {
      z.setAttribute('fill', EMPTY_FILL);
    }
  });

  evaluateProgress(false);
}
