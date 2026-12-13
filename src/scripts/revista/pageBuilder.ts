// src/scripts/revista/pageBuilder.ts
import { MOAI_STORIES } from './revistaContent';

/**
 * Genera el libro físico completo:
 * - Si isLandscape === false: Formato A5 Vertical (148 × 210 mm).
 * - Si isLandscape === true:  Formato A5 Apaisado / Landscape (210 × 148 mm) cinematográfico.
 * - PÁGINA 0 (HARD): Tapa frontal simple centrada como libro cerrado.
 * - PLIEGOS INTERIORES ALTERNADOS: Lámina Izq/Der y Pliegos Panorámicos a 2 páginas.
 * - PÁGINA FINAL (HARD): Contratapa simple centrada al cerrar el libro.
 */
export interface MagazineCoverMeta {
  subtitle?: string;
  locationLabel?: string;
  fascicle?: string;
}

export function buildPagesHtml(
  title: string,
  images: any[],
  isLandscape: boolean = false,
  meta: MagazineCoverMeta = {}
): string {
  if (!images || images.length === 0) return '';

  const list = images.slice(0, 12);
  const coverImage = list[0];
  const locationLabel = meta.locationLabel || 'Acervo Rapa Nui';
  const coverSubtitle =
    meta.subtitle ||
    'Colosos de toba volcánica, canteras dormidas y la mirada sagrada que custodia el linaje de los clanes ancestrales.';
  const fascicleLabel = meta.fascicle || 'Monografía Visual • Fascículo 01';

  // =========================================================================
  // 1. TAPA FRONTAL SIMPLE (PÁGINA 00 - DENSITY: HARD - CENTRADA)
  // =========================================================================
  let coverHtml = '';
  if (isLandscape) {
    coverHtml = `
      <div class="page-sheet page-right page-paper-texture bg-[#07080B] text-white p-6 sm:p-8 flex flex-col justify-between border-l border-white/10 select-none shadow-2xl" data-density="hard">
        <div class="flex justify-between items-center border-b border-white/15 pb-2.5 font-commercial text-[10px]">
          <span class="tracking-[0.3em] text-amber-400 font-semibold uppercase">TGP Scriptorium • Vol. 01</span>
          <span class="text-zinc-400 font-mono tracking-wider">A5 LANDSCAPE DARK</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-5 my-auto items-center">
          <!-- Portada con Lámina Monumental enmarcada en Oro -->
          <div class="aspect-16/10 w-full rounded-xl overflow-hidden bg-black border-2 border-amber-400/30 shadow-[0_20px_50px_rgba(0,0,0,0.9)] relative group">
            <img src="${coverImage.thumbUrl || coverImage.url}" alt="${title}" class="w-full h-full object-cover group-hover:scale-104 transition duration-700" />
            <div class="absolute inset-0 bg-linear-to-t from-black/85 via-transparent to-transparent"></div>
            <div class="absolute bottom-2 left-3 right-3 flex items-center justify-between text-[9px]">
              <span class="px-2 py-0.5 rounded bg-black/85 backdrop-blur-md font-commercial text-amber-300 border border-white/15">
                📍 Acervo Rapa Nui
              </span>
              <span class="font-mono text-zinc-400 bg-black/70 px-1.5 py-0.5 rounded">
                ${coverImage.width}×${coverImage.height} HD
              </span>
            </div>
          </div>

          <!-- Títulos y Textos a la derecha -->
          <div class="space-y-2.5">
            <div class="flex items-center gap-2">
              <span class="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
              <span class="text-[9px] font-commercial uppercase tracking-[0.28em] text-amber-400/90 font-light">
                Monografía Arqueológica • Fascículo 01
              </span>
            </div>
            
            <h1 class="text-2xl sm:text-3xl font-gloock text-white tracking-normal leading-[1.06] uppercase">
              ${title}
            </h1>
            
            <p class="text-xs text-zinc-300 font-commercial font-light leading-relaxed border-l-2 border-amber-400/80 pl-3.5">
              ${coverSubtitle}
            </p>

            <div class="pt-1 flex items-center gap-2 text-[10px] font-commercial text-amber-300/90">
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
              <span>Edición Apaisada Panorámica (210×148 mm)</span>
            </div>
          </div>
        </div>

        <div class="flex justify-between items-end border-t border-white/15 pt-2.5 text-[10px] font-commercial text-zinc-400">
          <div class="flex items-center gap-2">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            <span class="font-light tracking-wide">12 Láminas Curadas</span>
          </div>
          <span class="text-amber-400 font-mono tracking-widest uppercase font-semibold">Tapa Frontal</span>
        </div>
      </div>
    `;
  } else {
    coverHtml = `
      <div class="page-sheet page-right page-paper-texture bg-[#0A0C10] text-white p-6 sm:p-8 flex flex-col justify-between border-l border-white/10 select-none shadow-2xl" data-density="hard">
        <div class="flex justify-between items-center border-b border-white/12 pb-3 font-commercial text-[10px]">
          <span class="tracking-[0.28em] text-amber-400 font-semibold uppercase">TGP Scriptorium • Vol. 01</span>
          <span class="text-zinc-400 font-mono tracking-wider">A5 EDITION</span>
        </div>

        <div class="space-y-4 my-auto">
          <div class="aspect-4/3 w-full rounded-xl overflow-hidden bg-black border border-amber-400/35 shadow-[0_18px_42px_rgba(0,0,0,0.75)] relative group">
            <img src="${coverImage.thumbUrl || coverImage.url}" alt="${title}" class="w-full h-full object-cover group-hover:scale-104 transition duration-700" />
            <div class="absolute inset-0 bg-linear-to-t from-black/75 via-transparent to-transparent"></div>
            <div class="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
              <span class="px-2 py-0.5 rounded bg-black/80 backdrop-blur-md text-[10px] font-commercial text-amber-300 border border-white/15 tracking-wide">
                📍 ${locationLabel}
              </span>
              <span class="text-[10px] font-mono text-zinc-300 bg-black/70 px-2 py-0.5 rounded">
                ${coverImage.width}×${coverImage.height} HD
              </span>
            </div>
          </div>

          <div class="space-y-2 pt-1">
            <div class="text-[9px] font-commercial uppercase tracking-[0.24em] text-amber-400/90">
              ${fascicleLabel}
            </div>
            
            <h1 class="text-2xl sm:text-[28px] font-gloock text-white tracking-normal leading-[1.06] uppercase">
              ${title}
            </h1>
            
            <p class="text-[11px] sm:text-xs text-zinc-300 font-commercial font-light leading-relaxed border-l-2 border-amber-400/80 pl-3.5">
              ${coverSubtitle}
            </p>
          </div>
        </div>

        <div class="flex justify-between items-end border-t border-white/12 pt-3 text-[10px] font-commercial text-zinc-400">
          <span class="font-light tracking-wide">${list.length} Láminas Curadas</span>
          <span class="text-amber-400 font-mono tracking-widest uppercase font-semibold">Tapa Frontal</span>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 2. ANTEPORTADA INTERIOR (PÁGINA 01 - IZQUIERDA DE SPREAD 1)
  // =========================================================================
  let anteportadaHtml = '';
  if (isLandscape) {
    anteportadaHtml = `
      <div class="page-sheet page-left page-paper-texture bg-[#0A0C10] text-white p-6 sm:p-7 flex flex-col justify-between border-r border-white/5 select-none" data-density="soft">
        <div class="flex justify-between items-center border-b border-white/10 pb-2 font-commercial text-[10px]">
          <span class="tracking-[0.25em] text-zinc-400 font-light uppercase">TGP Scriptorium</span>
          <span class="text-zinc-500 font-mono">ANTEPORTADA</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 my-auto items-center">
          <div class="text-center sm:text-left space-y-2">
            <div class="w-12 h-12 rounded-2xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-amber-400 font-serif text-xl font-bold shadow-[0_0_25px_rgba(245,158,11,0.2)]">
              TGP
            </div>
            <div>
              <span class="text-[8px] font-commercial font-light tracking-[0.3em] text-zinc-400 uppercase block">Serie Monografías Visuales</span>
              <h2 class="text-lg font-gloock text-white uppercase tracking-wider">The Great Puzzle Project</h2>
              <p class="text-[9px] text-amber-300/80 font-commercial tracking-widest uppercase">ARCHIVO HISTÓRICO Y CURADURÍA</p>
            </div>
            <blockquote class="text-[10px] text-zinc-400 italic font-serif leading-relaxed border-l border-amber-400/50 pl-2">
              «El tiempo es un río que me arrebata, pero yo soy el río...»
              <span class="block not-italic text-[8px] font-commercial text-zinc-500">— Jorge Luis Borges</span>
            </blockquote>
          </div>

          <div class="p-3 rounded-xl bg-white/2 border border-white/5 text-left font-commercial text-[10px] text-zinc-400 space-y-1.5 shadow-inner">
            <div class="flex justify-between border-b border-white/5 pb-1">
              <span class="font-light">Curaduría:</span>
              <strong class="text-white font-medium">Revistero Maker v3</strong>
            </div>
            <div class="flex justify-between border-b border-white/5 pb-1">
              <span class="font-light">Formato:</span>
              <span class="text-amber-300">A5 Apaisado (210×148 mm)</span>
            </div>
            <div class="flex justify-between border-b border-white/5 pb-1">
              <span class="font-light">Tipografía:</span>
              <span class="text-zinc-300">Gloock + Commercial Sans</span>
            </div>
            <div class="flex justify-between">
              <span class="font-light">Licencias:</span>
              <span class="text-emerald-400 font-medium">Public Domain / CC BY-SA</span>
            </div>
          </div>
        </div>

        <div class="flex justify-between items-end border-t border-white/10 pt-2 text-[9px] font-commercial text-zinc-500">
          <span class="tracking-wider">EDICIÓN FACSIMILAR DIGITAL</span>
          <span class="text-zinc-600 font-mono">— 01 —</span>
        </div>
      </div>
    `;
  } else {
    anteportadaHtml = `
      <div class="page-sheet page-left page-paper-texture bg-[#0A0C10] text-white p-7 sm:p-9 flex flex-col justify-between border-r border-white/5 select-none" data-density="soft">
        <div class="flex justify-between items-center border-b border-white/10 pb-3 font-commercial text-[10px]">
          <span class="tracking-[0.25em] text-zinc-400 font-light uppercase">TGP Scriptorium</span>
          <span class="text-zinc-500 font-mono">ANTEPORTADA</span>
        </div>

        <div class="my-auto space-y-6 text-center max-w-70 mx-auto">
          <div class="w-16 h-16 mx-auto rounded-2xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-amber-400 font-serif text-2xl font-bold shadow-[0_0_35px_rgba(245,158,11,0.2)]">
            TGP
          </div>

          <div class="space-y-1">
            <span class="text-[9px] font-commercial font-light tracking-[0.3em] text-zinc-400 uppercase block">Serie Monografías Visuales</span>
            <h2 class="text-xl font-gloock text-white uppercase tracking-wider">The Great Puzzle Project</h2>
            <p class="text-[10px] text-amber-300/80 font-commercial tracking-widest uppercase">ARCHIVO HISTÓRICO Y CURADURÍA DE FUENTES</p>
          </div>

          <div class="p-4 rounded-xl bg-white/2 border border-white/5 text-left font-commercial text-[11px] text-zinc-400 space-y-2 shadow-inner">
            <div class="flex justify-between border-b border-white/5 pb-1">
              <span class="font-light">Curaduría:</span>
              <strong class="text-white font-medium">Revistero Maker v3</strong>
            </div>
            <div class="flex justify-between border-b border-white/5 pb-1">
              <span class="font-light">Formato:</span>
              <span class="text-amber-300">A5 Vertical (148×210 mm)</span>
            </div>
            <div class="flex justify-between border-b border-white/5 pb-1">
              <span class="font-light">Tipografía:</span>
              <span class="text-zinc-300">Gloock + Commercial Sans</span>
            </div>
            <div class="flex justify-between">
              <span class="font-light">Licencias:</span>
              <span class="text-emerald-400 font-medium">Public Domain / CC BY-SA</span>
            </div>
          </div>

          <blockquote class="text-[11px] text-zinc-400 italic font-serif leading-relaxed border-l-2 border-amber-400/50 pl-3.5 text-left">
            «El tiempo es un río que me arrebata, pero yo soy el río; es un fuego que me consume, pero yo soy el fuego.»
            <span class="block not-italic text-[9px] font-commercial font-light text-zinc-500 mt-1">— Jorge Luis Borges</span>
          </blockquote>
        </div>

        <div class="flex justify-between items-end border-t border-white/10 pt-3 text-[10px] font-commercial text-zinc-500">
          <span class="tracking-wider">EDICIÓN FACSIMILAR DIGITAL</span>
          <span class="text-zinc-600 font-mono">— 01 —</span>
        </div>
      </div>
    `;
  }

  // =========================================================================
  // 3. MANIFIESTO DE APERTURA (PÁGINA 02 - DERECHA DE SPREAD 1)
  // =========================================================================
  let manifiestoHtml = '';
  if (isLandscape) {
    manifiestoHtml = `
      <div class="page-sheet page-right page-paper-texture bg-[#0D0F14] text-white p-6 sm:p-7 flex flex-col justify-between border-l border-white/5 select-none" data-density="soft">
        <div class="flex justify-between items-center border-b border-white/10 pb-2 font-commercial text-[10px]">
          <span class="tracking-[0.25em] text-amber-400 font-medium uppercase">MANIFIESTO ARQUEOLÓGICO</span>
          <span class="text-zinc-500 font-mono">PÁG. 02</span>
        </div>

        <div class="my-auto space-y-3">
          <div class="space-y-0.5">
            <span class="text-[9px] font-commercial font-light uppercase tracking-[0.3em] text-amber-400/90 block">
              Proemio Historiográfico
            </span>
            <h2 class="text-xl sm:text-2xl font-gloock text-white leading-tight">
              Los Rostros del Océano Inmóvil
            </h2>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-zinc-300 font-commercial font-light leading-relaxed text-justify">
            <p>
              <span class="font-gloock text-3xl float-left mr-2 mt-0.5 text-amber-400 leading-none">N</span>ingún enigma megalítico de la Tierra guarda un silencio tan austero como las plataformas de Rapa Nui. A más de tres mil kilómetros de cualquier masa continental, los talladores polinesios concibieron una cosmología donde la toba volcánica no era materia inerte, sino vehículo del Maná divino.
            </p>
            <div class="space-y-2">
              <p>
                Esta publicación recopila doce registros de máxima resolución que abarcan desde las primeras expediciones europeas de 1774 hasta las prospecciones estratigráficas modernas en las laderas de Rano Raraku.
              </p>
              <div class="p-2 rounded-lg bg-white/3 border border-white/5 font-commercial text-[10px] text-zinc-400 flex items-center justify-between">
                <span>Coordinación:</span>
                <span class="text-amber-300 font-medium">TGP Scriptorium Studio</span>
              </div>
            </div>
          </div>
        </div>

        <div class="flex justify-between items-end border-t border-white/10 pt-2 text-[9px] font-commercial text-zinc-500">
          <span>VOL. 01 • RAPA NUI</span>
          <span class="text-zinc-600 font-mono">— 02 —</span>
        </div>
      </div>
    `;
  } else {
    manifiestoHtml = `
      <div class="page-sheet page-right page-paper-texture bg-[#0D0F14] text-white p-7 sm:p-9 flex flex-col justify-between border-l border-white/5 select-none" data-density="soft">
        <div class="flex justify-between items-center border-b border-white/10 pb-3 font-commercial text-[10px]">
          <span class="tracking-[0.25em] text-amber-400 font-medium uppercase">MANIFIESTO ARQUEOLÓGICO</span>
          <span class="text-zinc-500 font-mono">PÁG. 02</span>
        </div>

        <div class="my-auto space-y-5">
          <div class="space-y-1">
            <span class="text-[10px] font-commercial font-light uppercase tracking-[0.3em] text-amber-400/90 block">
              Proemio Historiográfico
            </span>
            <h2 class="text-2xl sm:text-3xl font-gloock text-white leading-tight">
              Los Rostros del Océano Inmóvil
            </h2>
          </div>

          <p class="text-xs sm:text-[13px] text-zinc-200 leading-[1.75] font-commercial font-light text-justify">
            <span class="font-gloock text-4xl float-left mr-2.5 mt-0.5 text-amber-400 leading-none">N</span>ingún enigma megalítico de la Tierra guarda un silencio tan austero como las plataformas de Rapa Nui. A más de tres mil kilómetros de cualquier masa continental, los talladores polinesios concibieron una cosmología donde la toba volcánica no era materia inerte, sino vehículo del Maná divino.
          </p>

          <p class="text-xs sm:text-[13px] text-zinc-300 leading-[1.75] font-commercial font-light text-justify">
            Esta publicación recopila doce registros de máxima resolución que abarcan desde las primeras expediciones europeas de 1774 hasta las prospecciones estratigráficas modernas en las laderas de Rano Raraku.
          </p>

          <div class="p-3.5 rounded-xl bg-white/3 border border-white/5 font-commercial text-[11px] text-zinc-400 flex items-center justify-between">
            <span>Coordinación Editorial:</span>
            <span class="text-amber-300 font-medium">TGP Scriptorium Studio</span>
          </div>
        </div>

        <div class="flex justify-between items-end border-t border-white/10 pt-3 text-[10px] font-commercial text-zinc-500">
          <span>VOL. 01 • RAPA NUI</span>
          <span class="text-zinc-600 font-mono">— 02 —</span>
        </div>
      </div>
    `;
  }

  let html = coverHtml + anteportadaHtml + manifiestoHtml;

  // =========================================================================
  // 4. GENERACIÓN DE PLIEGOS INTERIORES CON ALTERNANCIA Y PANORÁMICAS A 2 PÁGINAS
  // =========================================================================
  let pageCounter = 3;

  list.forEach((img: any, idx: number) => {
    const story = MOAI_STORIES[idx % MOAI_STORIES.length];
    const cleanImgTitle = img.cleanTitle || (img.title || '').replace(/^File:/i, '').replace(/\.[^/.]+$/, '');
    const ratio = (img.width && img.height) ? (img.width / img.height).toFixed(2) : '1.33';

    // En Landscape, todas las fotos panorámicas se disfrutan todavía más a doble página
    const isDoublePagePanorama = (idx === 1 || idx === 6) && Number(ratio) >= 1.25;

    if (isDoublePagePanorama) {
      // PLIEGO PANORÁMICO CONTINUO A DOBLE PÁGINA (SPREAD)
      const leftPageNum = pageCounter++;
      const rightPageNum = pageCounter++;

      html += `
        <!-- PÁGINA ${leftPageNum}: PLIEGO PANORÁMICO MITAD IZQUIERDA -->
        <div class="page-sheet page-left bg-black text-white p-0 select-none overflow-hidden relative flex flex-col justify-between" data-density="soft">
          <div class="absolute inset-0 w-[200%] h-full pointer-events-none">
            <img src="${img.thumbUrl || img.url}" alt="${cleanImgTitle}" class="w-full h-full object-cover object-left" />
            <div class="absolute inset-0 bg-linear-to-r from-black/75 via-black/10 to-black/35"></div>
          </div>

          <div class="relative z-10 p-5 sm:p-7 flex justify-between items-center text-[10px] font-commercial">
            <span class="px-2.5 py-1 rounded-full bg-black/80 backdrop-blur-md text-amber-400 border border-white/15 uppercase tracking-[0.25em] font-medium text-[9px]">
              ★ Pliego Panorámico ${isLandscape ? 'Landscape' : ''}
            </span>
            <span class="text-zinc-400 font-mono text-[9px]">Lado Izquierdo</span>
          </div>

          <div class="relative z-10 p-5 sm:p-7 max-w-xs space-y-1.5">
            <span class="font-commercial font-light text-[9px] uppercase tracking-[0.3em] text-amber-300/90 block">
              ${story.era}
            </span>
            <h3 class="font-gloock text-xl sm:text-2xl text-white leading-tight uppercase">
              ${cleanImgTitle.length > 32 ? cleanImgTitle.slice(0, 30) + '…' : cleanImgTitle}
            </h3>
            <p class="font-commercial text-xs text-zinc-300 font-light leading-relaxed border-l-2 border-amber-400/70 pl-2.5">
              ${story.quote || story.lines.slice(0, 110) + '...'}
            </p>
          </div>
        </div>

        <!-- PÁGINA ${rightPageNum}: PLIEGO PANORÁMICO MITAD DERECHA -->
        <div class="page-sheet page-right bg-black text-white p-0 select-none overflow-hidden relative flex flex-col justify-between" data-density="soft">
          <div class="absolute inset-0 w-[200%] h-full -left-full pointer-events-none">
            <img src="${img.thumbUrl || img.url}" alt="${cleanImgTitle}" class="w-full h-full object-cover object-right" />
            <div class="absolute inset-0 bg-linear-to-l from-black/75 via-black/10 to-black/35"></div>
          </div>

          <div class="relative z-10 p-5 sm:p-7 flex justify-end items-center text-[10px] font-mono text-zinc-300">
            <span class="px-3 py-1 rounded-full bg-black/80 backdrop-blur-md border border-white/15 text-[10px] text-emerald-400">
              ${img.width} × ${img.height} • Doble Página
            </span>
          </div>

          <div class="relative z-10 p-5 sm:p-7 flex justify-end">
            <div class="p-3.5 rounded-2xl bg-black/85 backdrop-blur-md border border-white/15 max-w-xs text-right font-commercial space-y-1.5 shadow-2xl">
              <span class="text-[9px] font-commercial uppercase tracking-[0.25em] text-amber-300 block">
                Topónimo: ${story.site}
              </span>
              <p class="text-xs text-zinc-200 leading-relaxed font-light">
                ${story.lines}
              </p>
              <div class="text-[9px] font-mono text-zinc-400 pt-1 border-t border-white/10 flex justify-between">
                <span>${img.author}</span>
                <span class="text-amber-300">${img.licenseShortName || 'CC BY-SA'}</span>
              </div>
            </div>
          </div>
        </div>
      `;
    } else {
      const isImageOnLeft = idx % 2 === 0;
      const page1Num = pageCounter++;
      const page2Num = pageCounter++;

      const imagePageHtml = (isLeft: boolean, _pNum: number) => `
        <div class="page-sheet ${isLeft ? 'page-left' : 'page-right'} page-paper-texture bg-[#08090C] text-white ${isLandscape ? 'p-4 sm:p-5' : 'p-5 sm:p-7'} flex flex-col justify-between ${isLeft ? 'border-r' : 'border-l'} border-white/5 select-none" data-density="soft">
          <div class="flex justify-between items-center text-[10px] font-commercial text-zinc-400 border-b border-white/5 pb-2">
            <span class="text-amber-300 font-semibold tracking-wider">LÁMINA #${String(idx + 1).padStart(2, '0')}</span>
            <span class="font-mono text-[9px]">${ratio}:1 • ${img.width}×${img.height}</span>
          </div>

          <div class="my-auto w-full ${isLandscape ? 'h-[75%]' : 'h-[76%]'} rounded-2xl overflow-hidden bg-black/90 border border-white/10 shadow-[0_18px_45px_rgba(0,0,0,0.88)] relative flex items-center justify-center p-1.5 group">
            <img src="${img.thumbUrl || img.url}" alt="${cleanImgTitle}" class="w-full h-full object-contain group-hover:scale-102 transition duration-500" />
          </div>

          <div class="flex justify-between items-center text-[10px] font-commercial text-zinc-400 border-t border-white/5 pt-2">
            <span class="truncate max-w-50 text-zinc-300 font-light">${img.author || 'Wikimedia Commons'}</span>
            <span class="text-zinc-400 font-mono text-[9px] font-semibold">${img.licenseShortName || img.license || 'Public Domain'}</span>
          </div>
        </div>
      `;

      const storyPageHtml = (isLeft: boolean, pNum: number) => `
        <div class="page-sheet ${isLeft ? 'page-left' : 'page-right'} page-paper-texture bg-[#0D0F14] text-white ${isLandscape ? 'p-5 sm:p-6' : 'p-7 sm:p-9'} flex flex-col justify-between ${isLeft ? 'border-r' : 'border-l'} border-white/5 select-none" data-density="soft">
          <div class="flex justify-between items-center text-[10px] font-commercial text-zinc-400 border-b border-white/5 pb-2">
            <span class="uppercase tracking-[0.25em] text-amber-400 font-medium text-[9px]">${story.site}</span>
            <span class="text-zinc-500 font-mono text-[9px]">PÁG. ${String(pNum).padStart(2, '0')}</span>
          </div>

          ${isLandscape ? `
            <!-- Maquetación Apaisada en 2 Columnas -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 my-auto items-center">
              <div class="space-y-1.5">
                <span class="text-[8px] font-commercial font-light text-zinc-400 uppercase tracking-[0.3em] block">${story.era}</span>
                <h3 class="text-lg sm:text-xl font-gloock text-white leading-tight uppercase">${cleanImgTitle.length > 28 ? cleanImgTitle.slice(0, 26) + '…' : cleanImgTitle}</h3>
                <p class="text-xs text-zinc-200 leading-relaxed font-commercial font-light text-justify border-l-2 border-amber-400/40 pl-2.5">${story.lines}</p>
              </div>

              <div class="space-y-2">
                ${story.quote ? `<div class="italic text-xs font-serif text-amber-200/90 py-1 pl-2 border-l border-white/20">«${story.quote}»</div>` : ''}
                <div class="p-2.5 rounded-xl bg-white/3 border border-white/5 font-commercial text-[10px] text-zinc-400 space-y-1 shadow-inner">
                  <div class="flex justify-between"><span class="font-light">Topónimo:</span><strong class="text-white">${story.site}</strong></div>
                  <div class="flex justify-between"><span class="font-light">Registro:</span><span class="text-sky-300">Archivo TGP</span></div>
                  <div class="flex justify-between"><span class="font-light">Materia:</span><span class="text-amber-300/90 font-medium">Toba / Basalto</span></div>
                </div>
              </div>
            </div>
          ` : `
            <!-- Maquetación Vertical Estándar -->
            <div class="my-auto space-y-4">
              <div class="space-y-1">
                <span class="text-[9px] font-commercial font-light text-zinc-400 uppercase tracking-[0.3em] block">${story.era}</span>
                <h3 class="text-xl sm:text-2xl font-gloock text-white leading-tight uppercase">${cleanImgTitle.length > 34 ? cleanImgTitle.slice(0, 32) + '…' : cleanImgTitle}</h3>
              </div>

              <p class="text-xs sm:text-[13px] text-zinc-200 leading-[1.75] font-commercial font-light text-justify border-l-2 border-amber-400/40 pl-3.5">${story.lines}</p>

              ${story.quote ? `<div class="italic text-xs font-serif text-amber-200/90 py-1 pl-2 border-l border-white/20">«${story.quote}»</div>` : ''}

              <div class="p-3.5 rounded-xl bg-white/3 border border-white/5 font-commercial text-[10px] text-zinc-400 space-y-1.5 shadow-inner">
                <div class="flex justify-between"><span class="font-light">Topónimo:</span><strong class="text-white font-medium">${story.site}</strong></div>
                <div class="flex justify-between"><span class="font-light">Registro:</span><span class="text-sky-300">Archivo TGP Scriptorium</span></div>
                <div class="flex justify-between"><span class="font-light">Materia:</span><span class="text-amber-300/90 font-medium">Toba Volcánica / Basalto</span></div>
              </div>
            </div>
          `}

          <div class="text-center text-[10px] font-mono text-zinc-600 border-t border-white/5 pt-2">
            — ${String(pNum).padStart(2, '0')} —
          </div>
        </div>
      `;

      if (isImageOnLeft) {
        html += imagePageHtml(true, page1Num);
        html += storyPageHtml(false, page2Num);
      } else {
        html += storyPageHtml(true, page1Num);
        html += imagePageHtml(false, page2Num);
      }
    }
  });

  // =========================================================================
  // 5. PLIEGO FINAL PREVIO: ÍNDICE DE LÁMINAS (IZQ) + COLOFÓN EDITORIAL (DER)
  // =========================================================================
  const idxPageNum = pageCounter++;
  const colophonPageNum = pageCounter++;

  html += `
    <!-- PÁGINA ${idxPageNum}: ÍNDICE SUMARIO DE LÁMINAS -->
    <div class="page-sheet page-left page-paper-texture bg-[#0A0B0E] text-white ${isLandscape ? 'p-5 sm:p-6' : 'p-7 sm:p-8'} flex flex-col justify-between border-r border-white/5 select-none" data-density="soft">
      <div class="flex justify-between items-center text-[10px] font-commercial text-zinc-400 border-b border-white/5 pb-2">
        <span class="text-amber-400 uppercase tracking-[0.25em] font-semibold text-[9px]">ÍNDICE DE LÁMINAS</span>
        <span class="font-mono text-[9px]">12 REGISTROS</span>
      </div>

      <div class="my-auto ${isLandscape ? 'grid grid-cols-2 gap-x-4 gap-y-1' : 'space-y-2'} font-commercial text-[10px] text-zinc-400 overflow-hidden">
        ${list.map((img: any, i: number) => {
          const clean = (img.cleanTitle || img.title || '').replace(/^File:/i, '').replace(/\.[^/.]+$/, '');
          return `
            <div class="flex items-center justify-between border-b border-white/4 pb-1">
              <span class="text-zinc-500 font-mono font-bold text-[9px]">#${String(i + 1).padStart(2, '0')}</span>
              <span class="text-zinc-300 font-light truncate max-w-37.5 mx-1 text-left">${clean}</span>
              <span class="text-amber-300/80 font-mono text-[9px] shrink-0">${img.licenseShortName || 'CC'}</span>
            </div>
          `;
        }).join('')}
      </div>

      <div class="flex justify-between items-center text-[10px] font-commercial text-zinc-500 border-t border-white/5 pt-2">
        <span class="tracking-wide">ATRIBUCIÓN WIKIMEDIA COMMONS</span>
        <span class="font-mono text-[9px]">— ${idxPageNum} —</span>
      </div>
    </div>

    <!-- PÁGINA ${colophonPageNum}: COLOFÓN TIPOGRÁFICO Y SELLO EDITORIAL -->
    <div class="page-sheet page-right page-paper-texture bg-[#0B0D12] text-white ${isLandscape ? 'p-6 sm:p-7' : 'p-8'} flex flex-col justify-between border-l border-white/5 select-none" data-density="soft">
      <div class="text-right text-[10px] font-commercial text-zinc-500">COLOFÓN DE IMPRENTA</div>
      
      <div class="my-auto text-center space-y-4 max-w-xs mx-auto">
        <div class="w-12 h-12 mx-auto rounded-2xl bg-amber-400/10 border border-amber-400/30 flex items-center justify-center text-amber-400 font-bold font-mono text-base shadow-[0_0_25px_rgba(245,158,11,0.2)]">
          TGP
        </div>
        <div class="space-y-1">
          <h4 class="text-base font-gloock text-white uppercase tracking-wider">The Great Puzzle Project</h4>
          <p class="text-[9px] font-commercial tracking-widest text-amber-300/80 uppercase">LABORATORIO DE HUMANIDADES Y VISUALIZACIÓN</p>
        </div>
        <p class="text-[10px] text-zinc-400 leading-relaxed font-commercial font-light border-t border-b border-white/5 py-2">
          Esta monografía digital A5 fue curada y maquetada en tiempo real mediante el motor <strong>Revistero Maker v3</strong> para el Scriptorium de TGP.
        </p>
        <div class="text-[9px] font-mono text-zinc-500 space-y-0.5">
          <div>Tipografías: Gloock & Google Sans Commercial</div>
          <div>Formato: ${isLandscape ? 'A5 Apaisado (210×148 mm)' : 'A5 Vertical (148×210 mm)'}</div>
        </div>
      </div>

      <div class="text-center text-[10px] font-mono text-zinc-600 border-t border-white/10 pt-2">
        CC BY-SA 4.0 / Public Domain • — ${colophonPageNum} —
      </div>
    </div>
  `;

  // =========================================================================
  // 6. PÁGINA FINAL: CONTRATAPA SIMPLE (DENSITY: HARD - CENTRADA)
  // =========================================================================
  if (isLandscape) {
    html += `
      <div class="page-sheet page-left page-paper-texture bg-[#07080B] text-white p-6 sm:p-8 flex flex-col justify-between border-r border-white/10 select-none shadow-2xl" data-density="hard">
        <div class="flex justify-between items-center border-b border-white/15 pb-2.5 font-commercial text-[10px]">
          <span class="tracking-[0.3em] text-zinc-400 font-light uppercase">CONTRATAPA</span>
          <span class="text-amber-400 font-mono tracking-wider">TGP-A5-LANDSCAPE</span>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 my-auto items-center text-center sm:text-left">
          <div class="space-y-2">
            <div class="w-12 h-12 rounded-xl bg-white/3 border border-white/10 flex items-center justify-center text-zinc-300 font-serif text-xl font-semibold">
              TGP
            </div>
            <h3 class="text-base font-gloock text-white uppercase tracking-wider">${title}</h3>
            <p class="text-xs text-zinc-400 font-commercial font-light leading-relaxed">
              Monografía arqueológica dedicada al estudio de los linajes constructores de Rapa Nui y la dispersión cultural en Oceanía.
            </p>
          </div>
          <div class="text-center sm:text-right space-y-2">
            <div class="p-2.5 rounded-lg bg-black/60 border border-white/10 inline-block font-mono text-[9px] text-zinc-400 tracking-[0.2em]">
              ||| | ||||| || |||| ||||| |||
              <div class="text-[8px] text-zinc-500 mt-0.5 tracking-widest">ISBN 978-0-9988-7766-5</div>
            </div>
            <div class="text-[9px] font-mono text-zinc-500">Formato A5 Apaisado 210×148 mm</div>
          </div>
        </div>

        <div class="flex justify-between items-end border-t border-white/15 pt-2.5 text-[10px] font-commercial text-zinc-500">
          <span class="tracking-widest uppercase">FIN DEL VOLUMEN</span>
          <span class="text-amber-400 font-mono tracking-widest uppercase font-semibold">Contratapa</span>
        </div>
      </div>
    `;
  } else {
    html += `
      <div class="page-sheet page-left page-paper-texture bg-[#07080B] text-white p-8 sm:p-11 flex flex-col justify-between border-r border-white/10 select-none shadow-2xl" data-density="hard">
        <div class="flex justify-between items-center border-b border-white/15 pb-4 font-commercial text-[10px]">
          <span class="tracking-[0.3em] text-zinc-400 font-light uppercase">CONTRATAPA</span>
          <span class="text-amber-400 font-mono tracking-wider">TGP-A5-2026</span>
        </div>

        <div class="my-auto space-y-6 text-center max-w-70 mx-auto">
          <div class="w-16 h-16 mx-auto rounded-2xl bg-white/3 border border-white/10 flex items-center justify-center text-zinc-300 font-serif text-2xl font-semibold">
            TGP
          </div>

          <div class="space-y-2">
            <h3 class="text-lg font-gloock text-white uppercase tracking-wider">
              ${title}
            </h3>
            <p class="text-xs text-zinc-400 font-commercial font-light leading-relaxed">
              Monografía arqueológica dedicada al estudio de los linajes constructores de Rapa Nui y la dispersión cultural en Oceanía.
            </p>
          </div>

          <div class="p-3 rounded-lg bg-black/60 border border-white/10 inline-block font-mono text-[9px] text-zinc-400 tracking-[0.2em]">
            ||| | ||||| || |||| ||||| |||
            <div class="text-[8px] text-zinc-500 mt-1 tracking-widest">ISBN 978-0-9988-7766-5</div>
          </div>
        </div>

        <div class="flex justify-between items-end border-t border-white/15 pt-4 text-[10px] font-commercial text-zinc-500">
          <span class="tracking-widest uppercase">FIN DEL VOLUMEN</span>
          <span class="text-amber-400 font-mono tracking-widest uppercase font-semibold">Contratapa</span>
        </div>
      </div>
    `;
  }

  return html;
}

