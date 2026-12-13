// src/scripts/revista/revistaApp.ts
import { PageFlip } from 'page-flip';
import 'page-flip/src/Style/stPageFlip.css';
import { buildPagesHtml, type MagazineCoverMeta } from './pageBuilder';
import { DEFAULT_MOAI_IMAGES } from './revistaContent';

let pageFlipInstance: any = null;
let autoplayTimer: any = null;
let isAutoplayActive = false;
let isPerspectiveEnabled = true;
let currentFormat: 'vertical' | 'landscape' = 'vertical';
let currentImagesList: any[] = [];
let currentMagazineTitle = "Los Vigías de Rapa Nui";
let currentCoverMeta: MagazineCoverMeta = {};

function updateOrientationUI() {
  const isLandscape = currentFormat === 'landscape';
  const badge = document.getElementById('mag-format-badge');
  const label = document.getElementById('mag-orient-label');
  const icon = document.getElementById('mag-orient-icon');
  const sectionEl = document.getElementById('tgp-magazine-a5-section');

  if (badge) {
    badge.textContent = isLandscape ? 'A5 210×148 mm (Apaisado)' : 'A5 148×210 mm (Vertical)';
  }
  if (label) {
    label.textContent = isLandscape ? 'A5 Vertical' : 'A5 Apaisado';
  }
  if (icon) {
    icon.textContent = isLandscape ? '📄' : '🖼️';
  }

  if (sectionEl) {
    if (isLandscape) sectionEl.classList.add('format-landscape');
    else sectionEl.classList.remove('format-landscape');
  }

  // Actualizar estilo dinámico de impresión @page
  let dynPrint = document.getElementById('tgp-mag-dynamic-print');
  if (!dynPrint) {
    dynPrint = document.createElement('style');
    dynPrint.id = 'tgp-mag-dynamic-print';
    document.head.appendChild(dynPrint);
  }
  dynPrint.textContent = isLandscape 
    ? '@page { size: 210mm 148mm; margin: 0; } .page-sheet { width: 210mm !important; height: 148mm !important; }' 
    : '@page { size: 148mm 210mm; margin: 0; } .page-sheet { width: 148mm !important; height: 210mm !important; }';
}

function toggleOrientation() {
  currentFormat = (currentFormat === 'vertical') ? 'landscape' : 'vertical';
  mountFlipbook(currentImagesList, currentMagazineTitle, currentFormat);
}

function updateAutoplayButton() {
  const dot = document.getElementById('mag-auto-dot');
  const text = document.getElementById('mag-auto-text');
  if (!dot || !text) return;

  if (isAutoplayActive) {
    dot.className = "w-2 h-2 rounded-full bg-emerald-400 animate-pulse";
    text.textContent = "⏸ Pausar";
  } else {
    dot.className = "w-2 h-2 rounded-full bg-zinc-500";
    text.textContent = "▶ Pase Auto";
  }
}

function toggleAutoplay() {
  if (!pageFlipInstance) return;

  if (isAutoplayActive) {
    isAutoplayActive = false;
    if (autoplayTimer) {
      clearInterval(autoplayTimer);
      autoplayTimer = null;
    }
    updateAutoplayButton();
  } else {
    isAutoplayActive = true;
    updateAutoplayButton();
    autoplayTimer = setInterval(() => {
      if (!pageFlipInstance) return;
      const total = pageFlipInstance.getPageCount();
      const current = pageFlipInstance.getCurrentPageIndex();
      if (current < total - 1) {
        pageFlipInstance.flipNext();
      } else {
        pageFlipInstance.flip(0);
      }
    }, 4800);
  }
}

function togglePerspective() {
  const chassis = document.getElementById('tgp-book-chassis');
  const label = document.getElementById('mag-persp-label');
  const icon = document.getElementById('mag-persp-icon');
  if (!chassis) return;

  isPerspectiveEnabled = !isPerspectiveEnabled;
  if (isPerspectiveEnabled) {
    chassis.classList.remove('view-flat');
    if (label) label.textContent = 'Perspectiva 3D';
    if (icon) icon.textContent = '📐';
  } else {
    chassis.classList.add('view-flat');
    if (label) label.textContent = 'Vista Plana';
    if (icon) icon.textContent = '🔍';
  }

  // Re-aplicar posición con/sin rotación
  if (pageFlipInstance) {
    const isCover = pageFlipInstance.getCurrentPageIndex() === 0;
    const isBackCover = pageFlipInstance.getCurrentPageIndex() >= pageFlipInstance.getPageCount() - 1;
    const rot = isPerspectiveEnabled ? 'rotateX(5.5deg) rotateY(-0.8deg)' : 'rotateX(0deg) rotateY(0deg)';
    if (isCover) chassis.style.transform = `translateX(-25%) ${rot}`;
    else if (isBackCover) chassis.style.transform = `translateX(25%) ${rot}`;
    else chassis.style.transform = `translateX(0%) ${rot}`;
  }
}

export function mountFlipbook(images: any[], title: string = "Los Vigías de Rapa Nui", format: 'vertical' | 'landscape' = currentFormat, meta: MagazineCoverMeta = currentCoverMeta) {
  const hostEl = document.getElementById('tgp-flipbook-host');
  const chassisEl = document.getElementById('tgp-book-chassis');
  if (!hostEl || !chassisEl) return;
  const chassis: HTMLElement = chassisEl;

  currentImagesList = images;
  currentMagazineTitle = title;
  currentFormat = format;
  currentCoverMeta = meta;
  const isLandscape = format === 'landscape';

  updateOrientationUI();

  // Destruir instancia previa de PageFlip si existía
  if (pageFlipInstance) {
    try {
      pageFlipInstance.destroy();
    } catch (e) {}
    pageFlipInstance = null;
  }

  if (autoplayTimer) {
    clearInterval(autoplayTimer);
    autoplayTimer = null;
    isAutoplayActive = false;
    updateAutoplayButton();
  }

  // Actualizar títulos de cabecera
  const headerTitle = document.getElementById('mag-header-title');
  if (headerTitle) headerTitle.textContent = title;

  // Crear contenedor nuevo para las páginas
  hostEl.innerHTML = `
    <div id="magazine-pages-book" class="flex items-center justify-center">
      ${buildPagesHtml(title, images, isLandscape, currentCoverMeta)}
    </div>
  `;

  const bookContainer = document.getElementById('magazine-pages-book');
  if (!bookContainer) return;

  try {
    const isMobile = window.innerWidth < 840;
    const vh = window.innerHeight || 860;
    let pageWidth: number;
    let pageHeight: number;

    if (isLandscape) {
      pageHeight = isMobile ? 254 : Math.max(320, Math.min(400, Math.round(vh * 0.46)));
      pageWidth = isMobile ? 360 : Math.round(pageHeight * 1.4189);
    } else {
      pageHeight = isMobile ? 452 : Math.max(460, Math.min(620, Math.round(vh * 0.7)));
      pageWidth = isMobile ? 320 : Math.round(pageHeight * 0.7047);
    }

    if (!isMobile) {
      chassis.style.width = `${pageWidth * 2}px`;
      chassis.style.height = `${pageHeight}px`;
    } else {
      chassis.style.width = `${pageWidth}px`;
      chassis.style.height = `${pageHeight}px`;
    }

    const pageFlip = new PageFlip(bookContainer, {
      width: pageWidth,
      height: pageHeight,
      size: 'fixed',
      maxShadowOpacity: 0.45,
      showCover: true,
      mobileScrollSupport: false,
      flippingTime: 700,
      usePortrait: isMobile,
      startPage: 0
    });

    const pageElements = Array.from(bookContainer.querySelectorAll('.page-sheet'));
    pageFlip.loadFromHTML(pageElements);

    /**
     * Función de Auto-Centrado Físico:
     * - En página 0 (Tapa): Desplaza el libro -25% para centrar la tapa frontal en el medio de la pantalla.
     * - En pliegos abiertos: Desplaza a 0% para centrar el pliego doble.
     * - En última página (Contratapa): Desplaza +25% para centrar la contratapa en el medio de la pantalla.
     */
    function syncChassisCentering(pageIndex: number) {
      if (isMobile) {
        chassis.style.transform = 'none';
        chassis.setAttribute('data-state', 'spread');
        return;
      }

      const totalPages = pageFlip.getPageCount();
      const isCover = pageIndex === 0;
      const isBackCover = pageIndex >= totalPages - 1;
      const rot = isPerspectiveEnabled ? 'rotateX(5.5deg) rotateY(-0.8deg)' : 'rotateX(0deg) rotateY(0deg)';

      if (isCover) {
        chassis.style.transform = `translateX(-25%) ${rot}`;
        chassis.setAttribute('data-state', 'cover');
      } else if (isBackCover) {
        chassis.style.transform = `translateX(25%) ${rot}`;
        chassis.setAttribute('data-state', 'back-cover');
      } else {
        chassis.style.transform = `translateX(0%) ${rot}`;
        chassis.setAttribute('data-state', 'spread');
      }
    }

    function updatePageIndicatorUI(pageIndex: number) {
      const indicator = document.getElementById('mag-page-indicator');
      if (!indicator || !pageFlip) return;
      const totalPages = pageFlip.getPageCount();

      if (pageIndex === 0) {
        indicator.textContent = 'Portada (Tapa Cerrada)';
      } else if (pageIndex >= totalPages - 1) {
        indicator.textContent = 'Contratapa (Fin)';
      } else {
        const currentSpread = Math.floor((pageIndex - 1) / 2) + 1;
        const totalSpreads = Math.floor((totalPages - 2) / 2);
        indicator.textContent = `Pliego ${String(currentSpread).padStart(2, '0')} / ${String(totalSpreads).padStart(2, '0')}`;
      }
    }

    pageFlip.on('flip', (e: any) => {
      syncChassisCentering(e.data);
      updatePageIndicatorUI(e.data);
    });

    pageFlip.on('changeState', (e: any) => {
      if (e.data === 'flipping' || e.data === 'user_fold') {
        // Si estamos hojeando desde la portada o hacia la contratapa, abrir chasis al pliego completo
        if (chassis.getAttribute('data-state') === 'cover' || chassis.getAttribute('data-state') === 'back-cover') {
          const rot = isPerspectiveEnabled ? 'rotateX(5.5deg) rotateY(-0.8deg)' : 'rotateX(0deg) rotateY(0deg)';
          chassis.style.transform = `translateX(0%) ${rot}`;
          chassis.setAttribute('data-state', 'spread');
        }
      }
    });

    pageFlipInstance = pageFlip;

    // Estado inicial centrado en Tapa
    syncChassisCentering(0);
    updatePageIndicatorUI(0);
  } catch (err) {
    console.error('Error inicializando StPageFlip:', err);
  }
}

export function initMagazineViewer() {
  // 1. Escuchar actualización inmediata desde la mesa de luz
  window.addEventListener('tgp:magazine-batch-update', (e: any) => {
    const data = e.detail;
    if (data && Array.isArray(data.images) && data.images.length > 0) {
      const topic = data.query || 'Acervo Curado';
      const formattedTitle = topic.charAt(0).toUpperCase() + topic.slice(1);
      mountFlipbook(data.images, formattedTitle, currentFormat, {
        locationLabel: `Acervo ${formattedTitle}`,
        subtitle: data.subtitle || `Curaduría visual de ${data.images.length} láminas de alta resolución sobre ${formattedTitle}.`
      });
    }
  });

  // 2. Botones de Navegación del Visor
  document.getElementById('mag-btn-prev')?.addEventListener('click', () => {
    if (pageFlipInstance) pageFlipInstance.flipPrev();
  });

  document.getElementById('mag-btn-next')?.addEventListener('click', () => {
    if (pageFlipInstance) pageFlipInstance.flipNext();
  });

  document.getElementById('mag-btn-autoplay')?.addEventListener('click', toggleAutoplay);

  document.getElementById('mag-btn-perspective')?.addEventListener('click', togglePerspective);

  document.getElementById('mag-btn-orientation')?.addEventListener('click', toggleOrientation);

  document.getElementById('mag-btn-print-pdf')?.addEventListener('click', () => {
    window.print();
  });

  // 3. Teclado de accesibilidad
  window.addEventListener('keydown', (e) => {
    if (!pageFlipInstance) return;
    if (e.key === 'ArrowLeft') pageFlipInstance.flipPrev();
    if (e.key === 'ArrowRight') pageFlipInstance.flipNext();
  });

  // 4. Montaje Inicial Automático (12 Moáis por defecto o imágenes del dataset)
  const sectionEl = document.getElementById('tgp-magazine-a5-section');
  let initImgs: any[] = [];
  let initTitle = "Los Vigías de Rapa Nui";
  if (sectionEl) {
    try {
      const parsed = JSON.parse(sectionEl.dataset.initialImages || '[]');
      if (Array.isArray(parsed) && parsed.length > 0) initImgs = parsed;
    } catch {}
    if (sectionEl.dataset.initialTitle) initTitle = sectionEl.dataset.initialTitle;
  }

  if (initImgs.length === 0) {
    initImgs = DEFAULT_MOAI_IMAGES;
  }

  // Timeout mínimo para asegurar renderizado del DOM de Astro
  setTimeout(() => {
    mountFlipbook(initImgs, initTitle);
  }, 60);
}

