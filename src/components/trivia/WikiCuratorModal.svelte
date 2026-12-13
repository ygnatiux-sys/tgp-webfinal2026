<script>
  /**
   * src/components/trivia/WikiCuratorModal.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * Fase 4 — Panel Curador Integrado (Workbench Mode · Wikimedia Commons).
   * - Reutiliza el sanitizador y filtros CirrusSearch de `src/lib/wikimediaSearch.ts`
   *   y el endpoint `/api/wiki-curator-search` (con fallback CORS directo `origin=*`
   *   para que funcione tanto en `npm run dev` como en producción estática en Cloudflare Pages).
   * - Permite seleccionar cualquiera de las 6 cartas del mazo, buscar nuevas fotografías
   *   reales de las pirámides/detalles en Wikimedia Commons, hacer clic directo sobre el
   *   lienzo 1:1 para definir visualmente `focalPoint` (x%, y%) con vista previa de Zoom 2.8x,
   *   y exportar/copiar el JSON actualizado (`giza-deck.json`) en un clic.
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import { stripHtml } from '../../lib/wikimediaSearch';
  import { playTriviaSound } from '../../lib/trivia/SoundManager';

  /** @type {import('../../lib/trivia/schema').TriviaDeck} */
  export let deck;
  export let initialCardIndex = 0;
  export let onClose = undefined;
  export let onUpdateDeck = undefined;
  export let onResetOriginalDeck = undefined;

  let selectedIdx = initialCardIndex;
  let searchQuery = 'Pyramid of Khafre Giza';
  let isSearching = false;
  let searchError = '';
  /** @type {Array<{ title: string; thumbUrl: string; originalUrl: string; author: string; license: string; width: number; height: number }>} */
  let results = [];
  let copySuccess = false;
  let previewZoom = false;
  let focalCanvasEl;

  const QUICK_QUERIES = [
    'Great Pyramid of Giza Khufu',
    'Pyramid of Khafre apex casing',
    'Pyramid of Menkaure granite',
    'Osireion Abydos granite pillars',
    'Great Sphinx and Khafre Pyramid'
  ];

  $: cards = deck?.cards || [];
  $: activeCard = cards[selectedIdx] || cards[0];

  async function runWikiSearch(customQuery) {
    if (typeof customQuery === 'string') {
      searchQuery = customQuery;
    }
    const q = searchQuery.trim();
    if (!q) return;

    playTriviaSound('click');
    isSearching = true;
    searchError = '';

    try {
      // 1. Intentar primero el endpoint local `/api/wiki-curator-search` (activo en `npm run dev`)
      let loadedFromLocalApi = false;
      try {
        const localRes = await fetch(
          `/api/wiki-curator-search?query=${encodeURIComponent(q)}&limit=12`
        );
        if (localRes.ok && localRes.headers.get('content-type')?.includes('application/json')) {
          const localData = await localRes.json();
          if (Array.isArray(localData?.images) && localData.images.length > 0) {
            results = localData.images.map((img) => ({
              title: img.cleanTitle || img.title,
              thumbUrl: img.thumbUrl || img.url,
              originalUrl: img.url,
              author: img.author || 'Wikimedia Commons',
              license: img.licenseShortName || img.license || 'CC BY-SA',
              width: img.width || 1280,
              height: img.height || 960
            }));
            loadedFromLocalApi = true;
          }
        }
      } catch {
        // En producción estática (Cloudflare Pages) pasamos directo a Commons CORS API
      }

      if (!loadedFromLocalApi) {
        const cirrusFilter =
          'filetype:bitmap fileres:>1000 -intitle:map -intitle:diagram -intitle:plan -intitle:coat -intitle:flag -intitle:svg';
        const params = new URLSearchParams({
          action: 'query',
          format: 'json',
          generator: 'search',
          gsrsearch: `${q} ${cirrusFilter}`,
          gsrnamespace: '6',
          gsrlimit: '18',
          prop: 'imageinfo',
          iiprop: 'url|size|mime|extmetadata',
          iiurlwidth: '1280',
          origin: '*'
        });

        const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`);
        if (!res.ok) throw new Error(`Wikimedia HTTP ${res.status}`);
        const data = await res.json();
        const pages = Object.values(data?.query?.pages || {});

        const parsed = [];
        for (const p of pages) {
          const ii = p?.imageinfo?.[0];
          if (!ii) continue;
          const mime = String(ii.mime || '').toLowerCase();
          if (mime.includes('svg')) continue;
          const meta = ii.extmetadata || {};
          const rawTitle = String(p.title || '').replace(/^File:/i, '');
          const author =
            stripHtml(meta.Artist?.value || meta.Credit?.value || 'Wikimedia Commons') ||
            'Wikimedia Commons';
          const license =
            stripHtml(meta.LicenseShortName?.value || meta.UsageTerms?.value || 'CC BY-SA') ||
            'CC BY-SA';

          parsed.push({
            title: rawTitle.replace(/\.[^/.]+$/, ''),
            thumbUrl: ii.thumburl || ii.url,
            originalUrl: ii.url,
            author: `${author} · Wikimedia Commons (${rawTitle})`,
            license,
            width: Number(ii.width || 1280),
            height: Number(ii.height || 960)
          });
        }
        results = parsed.slice(0, 12);
      }

      if (results.length === 0) {
        searchError = 'No se encontraron fotografías de alta resolución para esa consulta.';
      }
    } catch (err) {
      searchError = err?.message || 'Error al consultar Wikimedia Commons.';
    } finally {
      isSearching = false;
    }
  }

  function applyImageToCard(img) {
    if (!activeCard) return;
    playTriviaSound('correct');
    const updatedCards = cards.map((c, idx) =>
      idx === selectedIdx
        ? {
            ...c,
            imageUrl: img.thumbUrl,
            wikiCredit: img.author,
            license: img.license
          }
        : c
    );
    const nextDeck = {
      ...deck,
      updatedAt: new Date().toISOString(),
      cards: updatedCards
    };
    if (onUpdateDeck) onUpdateDeck(nextDeck);
  }

  function handleFocalCanvasClick(event) {
    if (!focalCanvasEl || !activeCard) return;
    const rect = focalCanvasEl.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(100, Math.round(((event.clientX - rect.left) / rect.width) * 100)));
    const yPct = Math.max(0, Math.min(100, Math.round(((event.clientY - rect.top) / rect.height) * 100)));

    playTriviaSound('hint');
    const updatedCards = cards.map((c, idx) =>
      idx === selectedIdx
        ? {
            ...c,
            focalPoint: { x: xPct, y: yPct }
          }
        : c
    );
    const nextDeck = {
      ...deck,
      updatedAt: new Date().toISOString(),
      cards: updatedCards
    };
    if (onUpdateDeck) onUpdateDeck(nextDeck);
  }

  async function copyDeckJson() {
    playTriviaSound('click');
    try {
      await navigator.clipboard.writeText(JSON.stringify(deck, null, 2));
      copySuccess = true;
      setTimeout(() => (copySuccess = false), 2200);
    } catch {
      // Fallback
    }
  }

  function downloadDeckJson() {
    playTriviaSound('correct');
    const blob = new Blob([JSON.stringify(deck, null, 2) + '\n'], {
      type: 'application/json;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'giza-deck.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
</script>

<!-- Backdrop Modal Curador Material You Dark -->
<div
  class="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
  role="dialog"
  aria-modal="true"
  aria-label="Modo Curador Wikimedia Commons"
>
  <div
    class="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-[28px] bg-[#1B1E26] border border-[#E6C38E]/30 shadow-[0_25px_80px_rgba(0,0,0,0.75)] p-5 sm:p-7 text-[#F3F0EA] flex flex-col gap-5"
  >
    <!-- Header del Workbench Curador -->
    <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
      <div>
        <div class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#E6C38E]">
          TGP Scriptorium Workbench · Fase 4
        </div>
        <h2 class="text-xl sm:text-2xl font-serif font-bold text-[#F4E4C1]">
          🛠️ Modo Curador (Wikimedia Commons &amp; Foco 1:1)
        </h2>
      </div>

      <div class="flex items-center gap-2">
        {#if onResetOriginalDeck}
          <button
            type="button"
            on:click={() => {
              playTriviaSound('click');
              onResetOriginalDeck();
            }}
            class="px-3 py-1.5 rounded-full bg-[#252A34] hover:bg-[#2F3542] border border-white/10 text-xs font-mono text-[#C9C5B8] cursor-pointer transition"
          >
            ↺ Restaurar Original
          </button>
        {/if}
        <button
          type="button"
          on:click={() => onClose && onClose()}
          class="px-3.5 py-1.5 rounded-full bg-[#252A34] hover:bg-[#F2B8B5]/20 text-[#F3F0EA] hover:text-[#F2B8B5] border border-white/15 text-xs font-mono font-bold cursor-pointer transition"
        >
          ✕ Cerrar
        </button>
      </div>
    </div>

    <!-- Selector de Carta a Editar (01..06) -->
    <div class="flex flex-wrap items-center gap-1.5">
      <span class="text-xs font-mono text-[#C9C5B8] mr-1">Carta a curar:</span>
      {#each cards as c, idx}
        <button
          type="button"
          on:click={() => {
            playTriviaSound('click');
            selectedIdx = idx;
          }}
          class="px-3 py-1.5 rounded-full text-xs font-mono transition cursor-pointer flex items-center gap-1.5 {selectedIdx ===
          idx
            ? 'bg-[#E6C38E] text-[#2B1F0E] font-bold'
            : 'bg-[#252A34] text-[#C9C5B8] hover:text-white border border-white/8'}"
        >
          <span>0{idx + 1}</span>
          <span class="truncate max-w-32">{c.title}</span>
        </button>
      {/each}
    </div>

    <!-- Cuerpo en 2 Columnas: Izquierda (Calibrador de Foco 1:1) | Derecha (Buscador Wikimedia) -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <!-- COLUMNA IZQUIERDA (5 cols): Lienzo 1:1 para marcar focalPoint (x%, y%) con un clic -->
      <div class="lg:col-span-5 flex flex-col gap-3">
        <div class="flex items-center justify-between">
          <span class="text-xs font-mono uppercase tracking-wider text-[#E6C38E]">
            1. Clic en la foto para fijar Foco
          </span>
          <button
            type="button"
            on:click={() => (previewZoom = !previewZoom)}
            class="px-2.5 py-1 rounded-full bg-[#252A34] border border-[#E6C38E]/30 text-[11px] font-mono text-[#E6C38E] cursor-pointer"
          >
            {previewZoom ? '🔍 Vista 2.8x Activa' : '🖼️ Ver Zoom 2.8x'}
          </button>
        </div>

        {#if activeCard}
          <!-- svelte-ignore a11y-click-events-have-key-events -->
          <!-- svelte-ignore a11y-no-static-element-interactions -->
          <div
            bind:this={focalCanvasEl}
            on:click={handleFocalCanvasClick}
            class="relative w-full aspect-square rounded-[22px] overflow-hidden bg-[#111318] border-2 border-[#E6C38E]/40 cursor-crosshair select-none group"
            title="Hacé clic en cualquier punto para definir focalPoint (x%, y%)"
          >
            <img
              src={activeCard.imageUrl}
              alt={activeCard.title}
              referrerpolicy="no-referrer"
              class="w-full h-full object-cover transition-transform duration-500"
              style={previewZoom
                ? `transform: scale(${activeCard.zoomSteps?.[0] || 2.8}); transform-origin: ${activeCard.focalPoint.x}% ${activeCard.focalPoint.y}%;`
                : ''}
            />

            <!-- Marcador visual focal-marker.svg en las coordenadas (x%, y%) -->
            <div
              class="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-200"
              style={`left: ${activeCard.focalPoint.x}%; top: ${activeCard.focalPoint.y}%;`}
            >
              <img src="/trivia/svg/focal-marker.svg" alt="Punto Focal" class="w-10 h-10 drop-shadow-md" />
            </div>

            <div
              class="pointer-events-none absolute bottom-2.5 inset-x-2.5 px-3 py-1.5 rounded-xl bg-[#111318]/85 backdrop-blur-xs border border-[#E6C38E]/25 flex items-center justify-between text-[11px] font-mono"
            >
              <span class="text-[#F4E4C1]">
                Foco: <strong>{activeCard.focalPoint.x}% X, {activeCard.focalPoint.y}% Y</strong>
              </span>
              <span class="text-[#C9C5B8]">{activeCard.license}</span>
            </div>
          </div>

          <div class="rounded-2xl bg-[#252A34] border border-white/8 p-3 text-xs font-mono space-y-1">
            <div class="text-[#E6C38E] font-bold truncate">{activeCard.id} · {activeCard.mode}</div>
            <div class="text-[#C9C5B8] truncate" title={activeCard.wikiCredit}>
              📷 {activeCard.wikiCredit}
            </div>
          </div>
        {/if}
      </div>

      <!-- COLUMNA DERECHA (7 cols): Buscador en Vivo de Wikimedia Commons -->
      <div class="lg:col-span-7 flex flex-col gap-3">
        <span class="text-xs font-mono uppercase tracking-wider text-[#E6C38E]">
          2. Buscar y Reemplazar Fotografía en Wikimedia Commons
        </span>

        <form
          on:submit|preventDefault={() => runWikiSearch()}
          class="flex items-center gap-2"
        >
          <input
            type="text"
            bind:value={searchQuery}
            placeholder="Ej: Pyramid of Khafre apex, Osireion Abydos..."
            class="flex-1 px-4 py-2.5 rounded-full bg-[#111318] border border-[#E6C38E]/30 text-xs sm:text-sm text-white placeholder-[#C9C5B8]/50 focus:outline-none focus:border-[#E6C38E]"
          />
          <button
            type="submit"
            disabled={isSearching}
            class="px-5 py-2.5 rounded-full bg-[#E6C38E] hover:bg-[#F4E4C1] text-[#2B1F0E] text-xs font-mono font-bold cursor-pointer transition disabled:opacity-50"
          >
            {isSearching ? 'Buscando...' : 'Buscar Wiki'}
          </button>
        </form>

        <!-- Chips de Búsqueda Rápida Arqueológica -->
        <div class="flex flex-wrap items-center gap-1.5">
          {#each QUICK_QUERIES as q}
            <button
              type="button"
              on:click={() => runWikiSearch(q)}
              class="px-2.5 py-1 rounded-full bg-[#252A34] hover:bg-[#2E3440] border border-white/10 text-[11px] font-mono text-[#C9C5B8] hover:text-[#E6C38E] cursor-pointer transition"
            >
              {q}
            </button>
          {/each}
        </div>

        {#if searchError}
          <div class="p-3 rounded-2xl bg-[#F2B8B5]/15 border border-[#F2B8B5]/40 text-xs text-[#F2B8B5]">
            {searchError}
          </div>
        {/if}

        <!-- Grilla de Resultados de Wikimedia Commons -->
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-80 overflow-y-auto pr-1">
          {#each results as img}
            <button
              type="button"
              on:click={() => applyImageToCard(img)}
              class="group relative rounded-2xl overflow-hidden bg-[#111318] border border-white/10 hover:border-[#E6C38E] text-left flex flex-col cursor-pointer transition"
            >
              <div class="w-full aspect-4/3 overflow-hidden bg-black">
                <img
                  src={img.thumbUrl}
                  alt={img.title}
                  referrerpolicy="no-referrer"
                  loading="lazy"
                  class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div class="p-2 flex flex-col gap-0.5">
                <span class="text-[11px] font-sans font-semibold text-white truncate">
                  {img.title}
                </span>
                <span class="text-[10px] font-mono text-[#E6C38E] truncate">
                  {img.license} · {img.width}×{img.height}
                </span>
              </div>
            </button>
          {/each}
        </div>

        {#if results.length === 0 && !isSearching && !searchError}
          <div class="rounded-2xl bg-[#111318]/60 border border-white/8 p-6 text-center text-xs text-[#C9C5B8]">
            Elegí un chip rápido o escribí un término para traer fotografías verificadas de Wikimedia Commons (1280px) y asignarlas a la carta seleccionada.
          </div>
        {/if}
      </div>
    </div>

    <!-- Pie de Exportación del Mazo JSON Actualizado -->
    <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
      <span class="text-xs font-mono text-[#C9C5B8]">
        Los cambios se aplican en vivo al juego y podés exportarlos a <code>src/data/trivia/giza-deck.json</code>:
      </span>

      <div class="flex items-center gap-2">
        <button
          type="button"
          on:click={copyDeckJson}
          class="px-4 py-2 rounded-full bg-[#252A34] hover:bg-[#2F3542] border border-[#E6C38E]/35 text-xs font-mono font-bold text-[#E6C38E] cursor-pointer transition"
        >
          {copySuccess ? '✓ JSON Copiado' : '📋 Copiar JSON'}
        </button>

        <button
          type="button"
          on:click={downloadDeckJson}
          class="px-5 py-2 rounded-full bg-[#E6C38E] hover:bg-[#F4E4C1] text-[#2B1F0E] text-xs font-mono font-bold cursor-pointer transition shadow-md"
        >
          ⬇️ Descargar giza-deck.json
        </button>
      </div>
    </div>
  </div>
</div>
