// src/scripts/magazine/magazineApp.ts
import type { MagazinePage } from '../../data/magazineCatalog';

declare global {
  interface Window {
    setTheme: (t: string) => void;
    renderPage: (index: number, animate?: boolean) => void;
    changePage: (delta: number) => void;
    goToPage: (idx: number) => void;
    initMagazineApp: (defaultPages: MagazinePage[]) => void;
  }
}

let magazinePages: MagazinePage[] = [];
let currentPageIndex = 0;

if (typeof window !== 'undefined') {
  window.setTheme = setTheme;
  window.renderPage = renderPage;
  window.changePage = changePage;
  window.goToPage = goToPage;
}

export function setTheme(t: string) {
  const html = document.documentElement;
  const btnC = document.getElementById('btn-charcoal');
  const btnP = document.getElementById('btn-paper');

  if (t === 'paper') {
    html.className = 'theme-paper';
    btnP?.classList.add('active');
    btnC?.classList.remove('active');
  } else {
    html.className = 'theme-charcoal';
    btnC?.classList.add('active');
    btnP?.classList.remove('active');
  }
}

export function renderPage(index: number, animate: boolean = true) {
  if (!magazinePages || magazinePages.length === 0) return;
  if (index < 0 || index >= magazinePages.length) return;

  currentPageIndex = index;
  const page = magazinePages[index];

  const imgEl = document.getElementById('hero-img') as HTMLImageElement | null;
  const capEl = document.getElementById('hero-caption');
  const contentCol = document.getElementById('mag-content-col');

  function updateDOM() {
    // 1. Imagen y pie
    if (imgEl && page.imageUrl) {
      imgEl.src = page.imageUrl;
      imgEl.alt = page.title;
    }
    const elCapStrong = document.getElementById('caption-strong');
    if (elCapStrong) elCapStrong.textContent = page.imageCaption || page.subtitle || '';
    const elCapCredit = document.getElementById('caption-credit');
    if (elCapCredit) elCapCredit.textContent = page.imageCredit || '';

    // 2. Textos
    document.title = `${page.title} — TGP Magazine`;
    const elTag = document.getElementById('tag-text');
    if (elTag) elTag.textContent = page.tag || `FOLIO ${String(index + 1).padStart(2, '0')}`;
    const elTitle = document.getElementById('article-title');
    if (elTitle) elTitle.textContent = page.title;
    const elSub = document.getElementById('article-subtitle');
    if (elSub) elSub.textContent = page.subtitle || '';
    const elExcerpt = document.getElementById('article-excerpt');
    if (elExcerpt) elExcerpt.textContent = page.excerpt || '';
    const elBody = document.getElementById('article-body');
    if (elBody && page.body) {
      elBody.innerHTML = page.body.split('\n\n').map(p => `<p>${p}</p>`).join('');
    }

    // 3. Metadata
    const elDate = document.getElementById('meta-date');
    if (elDate) elDate.textContent = page.date || new Date().toLocaleDateString('es-ES');
    const elSlug = document.getElementById('meta-slug');
    if (elSlug) elSlug.textContent = `/${page.slug || 'magazine'}`;
    const elRead = document.getElementById('meta-read');
    if (elRead) elRead.textContent = page.readingTime || '5 min lectura';

    // 4. Paginador
    const elCurNum = document.getElementById('current-page-num');
    if (elCurNum) elCurNum.textContent = String(index + 1).padStart(2, '0');
    const elTotNum = document.getElementById('total-pages-num');
    if (elTotNum) elTotNum.textContent = String(magazinePages.length).padStart(2, '0');

    const prevBtn = document.getElementById('prev-page-btn') as HTMLButtonElement | null;
    const nextBtn = document.getElementById('next-page-btn') as HTMLButtonElement | null;
    if (prevBtn) prevBtn.disabled = index === 0;
    if (nextBtn) nextBtn.disabled = index === magazinePages.length - 1;

    // 5. Miniaturas activas
    const thumbs = document.querySelectorAll('.mag-spread-thumb');
    thumbs.forEach((t, i) => {
      if (i === index) t.classList.add('active');
      else t.classList.remove('active');
    });

    // 6. Banner siguiente folio
    const banner = document.getElementById('next-page-banner');
    const bannerTitle = document.getElementById('next-page-title');
    if (banner) {
      if (index < magazinePages.length - 1) {
        banner.style.display = 'flex';
        if (bannerTitle) bannerTitle.textContent = magazinePages[index + 1].title;
      } else {
        banner.style.display = 'none';
      }
    }

    // Scroll top de la columna de texto al cambiar de página
    if (contentCol) contentCol.scrollTop = 0;
  }

  if (animate) {
    if (imgEl) imgEl.classList.add('fade-out');
    if (capEl) capEl.classList.add('fade-out');
    if (contentCol) contentCol.classList.add('fade-out');

    setTimeout(() => {
      updateDOM();
      if (imgEl) imgEl.classList.remove('fade-out');
      if (capEl) capEl.classList.remove('fade-out');
      if (contentCol) contentCol.classList.remove('fade-out');
    }, 180);
  } else {
    updateDOM();
  }
}

export function changePage(delta: number) {
  const nextIdx = currentPageIndex + delta;
  if (nextIdx >= 0 && nextIdx < magazinePages.length) {
    renderPage(nextIdx, true);
  }
}

export function goToPage(idx: number) {
  if (idx !== currentPageIndex && idx >= 0 && idx < magazinePages.length) {
    renderPage(idx, true);
  }
}

export function initMagazineApp(defaultPages: MagazinePage[] = []) {
  // Asignar funciones a window para compatibilidad con atributos onclick
  window.setTheme = setTheme;
  window.renderPage = renderPage;
  window.changePage = changePage;
  window.goToPage = goToPage;

  // Atajos de teclado (flechas ← y →)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown') {
      changePage(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
      changePage(-1);
    }
  });

  try {
    const urlParams = new URLSearchParams(window.location.search);
    const queryId = urlParams.get('id') || urlParams.get('edition');
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    const pathId = pathParts[pathParts.length - 1];
    const curId = queryId || pathId || 'viewer';

    // 1. Buscar directamente por clave individual de edición (publicada o borrador)
    let raw = localStorage.getItem(`tgp_magazine_${curId}`) || localStorage.getItem(`tgp_magazine_draft_${curId}`);

    // 2. Si no se encuentra, buscar en el array de historial permanente
    if (!raw) {
      try {
        const rawHistory = localStorage.getItem('tgp_magazines_history');
        if (rawHistory) {
          const history = JSON.parse(rawHistory);
          if (Array.isArray(history)) {
            const found = history.find((h: any) => h.id === curId || h.slug === curId);
            if (found && found.data) {
              raw = JSON.stringify(found.data);
            }
          }
        }
      } catch {}
    }

    // 3. Fallbacks de retrocompatibilidad
    if (!raw && (curId === 'draft' || curId === 'draft_id' || curId === 'viewer')) {
      raw = localStorage.getItem(`tgp_magazine_${curId}`)
         || localStorage.getItem('tgp_magazine_draft')
         || sessionStorage.getItem('tgp_current_magazine')
         || localStorage.getItem('tgp_current_magazine');
    }

    if (raw) {
      const art = JSON.parse(raw);
      if (art && art.titulo) {
        console.log('[TGP Magazine] Cargando edición dinámica:', art.titulo);

        // Página 1: Hero Principal
        const pages: MagazinePage[] = [
          {
            folio: '01',
            tag: 'FOLIO I · SÍNTESIS COGNITIVA',
            title: art.titulo,
            subtitle: art.subtitulo || 'Edición Inmersiva TGP',
            excerpt: art.excerpt || '',
            body: art.body || '',
            imageUrl: art.heroUrl || 'https://storage.thegreatpuzzleproject.com/vault-media/1792044290145-53f05a9f.webp',
            imageCaption: art.heroCaption || art.subtitulo || '',
            imageCredit: art.heroCredit || 'TGP Vault · R2 Archive',
            date: art.date || new Date().toLocaleDateString('es-ES'),
            slug: art.slug || 'ensayo',
            readingTime: art.reading_time || '6 min'
          }
        ];

        // Páginas 2..N: Cada artefacto del slider se convierte en un folio editorial completo
        const slider = art.galeria?.slider;
        if (Array.isArray(slider) && slider.length > 0) {
          slider.forEach((item: any, idx: number) => {
            const folioNum = String(idx + 2).padStart(2, '0');
            const rawCaption = item.caption || `Artefacto Visual ${idx + 1}`;
            const captionParts = rawCaption.split(':');
            const subTitle = captionParts.length > 1 ? captionParts[0].trim() : `Análisis del Artefacto ${idx + 1}`;
            const desc = captionParts.length > 1 ? captionParts.slice(1).join(':').trim() : rawCaption;

            pages.push({
              folio: folioNum,
              tag: `FOLIO ${folioNum} · REGISTRO ARQUEOLÓGICO`,
              title: subTitle,
              subtitle: `Perspectiva material e iconográfica`,
              excerpt: desc,
              body: `Este registro fotográfico evidencia los patrones materiales preservados en la estratigrafía del yacimiento. La correlación entre la técnica constructiva y la narrativa iconográfica revela un dominio tecnológico avanzado en diálogo directo con las estructuras sagradas de la época.`,
              imageUrl: item.url,
              imageCaption: desc,
              imageCredit: item.credit || art.heroCredit || 'Colección TGP Vault',
              date: art.date || new Date().toLocaleDateString('es-ES'),
              slug: `${art.slug || 'ensayo'}/folio-${folioNum}`,
              readingTime: '3 min'
            });
          });
        }

        magazinePages = pages;

        // Reconstruir la tira de miniaturas
        const track = document.getElementById('spreads-track');
        if (track) {
          track.innerHTML = magazinePages.map((p, idx) => `
            <button type="button" class="mag-spread-thumb ${idx === 0 ? 'active' : ''}" onclick="goToPage(${idx})">
              <img src="${p.imageUrl}" alt="${p.title}" loading="lazy" />
              <div class="mag-spread-thumb__info">
                <span class="mag-spread-thumb__num">FOLIO ${p.folio}</span>
                <span class="mag-spread-thumb__title">${p.title}</span>
              </div>
            </button>
          `).join('');
        }

        if (art.theme) setTheme(art.theme);
        renderPage(0, false);
        return;
      }
    }
  } catch (e) {
    console.warn('[TGP Magazine] Error en hidratación:', e);
  }

  // Si no hay datos dinámicos en storage, usar las páginas estáticas correspondientes a esta edición
  magazinePages = defaultPages || [];
  renderPage(0, false);
}
