/**
 * src/scripts/revistero/laboratorioLab.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Lógica cliente interactiva para el Laboratorio de Estilos de Revista.
 * Maneja búsqueda Desk-First (Wikimedia Commons API), sincronización postMessage
 * con iframes de estilo, compresión Canvas a WebP local y empaquetado JSZip.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import JSZip from 'jszip';

export function initLab() {
  const searchInput = document.getElementById('search-input') as HTMLInputElement | null;
  const btnRunSearch = document.getElementById('btn-run-search');
  const btnClearSearch = document.getElementById('btn-clear-search');
  const btnSelectTop12 = document.getElementById('btn-select-top12');
  const btnSelectAll = document.getElementById('btn-select-all');
  const btnDeselectAll = document.getElementById('btn-deselect-all');
  const btnSyncFrames = document.getElementById('btn-sync-frames');
  const btnZipDesk = document.getElementById('btn-zip-desk');
  const btnWebpConvert = document.getElementById('btn-webp-convert');
  const cardsGrid = document.getElementById('cards-grid');
  const lblSelected = document.getElementById('lbl-selected-count');
  const lblWeight = document.getElementById('lbl-weight-est');
  const toastModal = document.getElementById('toast-modal') as HTMLDialogElement | null;
  const toastTitle = document.getElementById('toast-title');
  const toastMsg = document.getElementById('toast-msg');
  const toastBar = document.getElementById('toast-bar');
  const toastIcon = document.getElementById('toast-icon');
  const toastClose = document.getElementById('toast-close');

  toastClose?.addEventListener('click', () => toastModal?.close());

  function showToast(icon: string, title: string, msg: string, progress = 0) {
    if (!toastModal) return;
    if (toastIcon) toastIcon.textContent = icon;
    if (toastTitle) toastTitle.textContent = title;
    if (toastMsg) toastMsg.textContent = msg;
    if (toastBar) toastBar.style.width = `${progress}%`;
    if (!toastModal.open) toastModal.showModal();
  }

  function getCards(): HTMLElement[] {
    return Array.from(document.querySelectorAll<HTMLElement>('.batch-card'));
  }

  function getSelectedData(): any[] {
    const selected: any[] = [];
    getCards().forEach(card => {
      const cb = card.querySelector<HTMLInputElement>('.card-cb');
      if (cb && cb.checked && card.style.display !== 'none') {
        const raw = card.getAttribute('data-json');
        if (raw) selected.push(JSON.parse(raw));
      }
    });
    return selected;
  }

  function updateCounters() {
    const sel = getSelectedData();
    if (lblSelected) lblSelected.textContent = String(sel.length);
    const estMB = (sel.length * 0.19).toFixed(1);
    if (lblWeight) lblWeight.textContent = `(~${estMB} MB en .webP comprimido)`;
  }

  // Filtros de píldoras
  document.querySelectorAll<HTMLButtonElement>('.filter-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active', 'bg-white', 'text-black', 'font-semibold'));
      btn.classList.add('active', 'bg-white', 'text-black', 'font-semibold');
      const filter = btn.dataset.filter;

      getCards().forEach(card => {
        if (filter === 'all') {
          card.style.display = '';
        } else if (filter === 'cc0') {
          card.style.display = card.dataset.isCc0 === 'true' ? '' : 'none';
        } else if (filter === 'landscape') {
          card.style.display = card.dataset.aspect === 'landscape' ? '' : 'none';
        }
      });
      updateCounters();
    });
  });

  // Checkbox updates
  cardsGrid?.addEventListener('change', (e) => {
    if ((e.target as HTMLElement)?.classList.contains('card-cb')) {
      updateCounters();
    }
  });

  btnSelectTop12?.addEventListener('click', () => {
    let count = 0;
    getCards().forEach(c => {
      const cb = c.querySelector<HTMLInputElement>('.card-cb');
      if (cb) {
        if (c.style.display !== 'none' && count < 12) {
          cb.checked = true;
          count++;
        } else {
          cb.checked = false;
        }
      }
    });
    updateCounters();
  });

  btnSelectAll?.addEventListener('click', () => {
    getCards().forEach(c => {
      if (c.style.display !== 'none') {
        const cb = c.querySelector<HTMLInputElement>('.card-cb');
        if (cb) cb.checked = true;
      }
    });
    updateCounters();
  });

  btnDeselectAll?.addEventListener('click', () => {
    getCards().forEach(c => {
      const cb = c.querySelector<HTMLInputElement>('.card-cb');
      if (cb) cb.checked = false;
    });
    updateCounters();
  });

  btnClearSearch?.addEventListener('click', () => {
    if (searchInput) {
      searchInput.value = '';
      searchInput.focus();
    }
  });

  // Búsqueda Desk-First directa a Wikimedia Commons API
  btnRunSearch?.addEventListener('click', async () => {
    const query = searchInput?.value.trim();
    if (!query) return;

    const btn = btnRunSearch as HTMLButtonElement;
    const originalText = btn.innerHTML;
    btn.innerHTML = `<span class="inline-block animate-spin mr-1">↻</span> Buscando...`;
    btn.disabled = true;

    try {
      const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=40&gsrnamespace=6&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1280&format=json&origin=*`;
      const res = await fetch(apiUrl, { headers: { 'User-Agent': 'TGP-Revistero/1.0 (contacto@thegreatpuzzleproject.com)' } });
      if (!res.ok) throw new Error('Error al conectar con Wikimedia Commons');
      const data = await res.json();
      const pages = Object.values(data.query?.pages || {}) as any[];

      if (!pages.length) {
        alert('No se encontraron imágenes para este término en Wikimedia Commons.');
        return;
      }

      const newItems = pages.map((p) => {
        const info = p.imageinfo?.[0] || {};
        const meta = info.extmetadata || {};
        const titleClean = (p.title || '').replace(/^File:/i, '').replace(/\.[^/.]+$/, '').replace(/_/g, ' ');
        const license = meta.UsageTerms?.value || meta.LicenseShortName?.value || 'CC-BY-SA';
        const isCC0 = license.toLowerCase().includes('cc0') || license.toLowerCase().includes('public domain');
        const width = info.width || 1280;
        const height = info.height || 850;

        return {
          id: p.title,
          title: titleClean,
          cleanTitle: titleClean,
          url: info.url || info.thumburl,
          thumbUrl: info.thumburl || info.url,
          author: (meta.Artist?.value || 'Wikimedia Commons').replace(/<[^>]*>?/gm, ''),
          license: license,
          licenseShortName: license,
          isCC0OrPublicDomain: isCC0,
          width,
          height,
          era: meta.DateTimeOriginal?.value || 'Registro Histórico',
          description: (meta.ImageDescription?.value || '').replace(/<[^>]*>?/gm, '').slice(0, 150)
        };
      });

      // Re-render tarjetas de curaduría
      if (cardsGrid) {
        cardsGrid.innerHTML = newItems.map((item, idx) => `
          <div 
            class="batch-card group relative rounded-2xl border border-(--surface-border) bg-(--surface-card) overflow-hidden flex flex-col transition hover:border-(--google-blue)/50 shadow-xs"
            data-json='${JSON.stringify(item).replace(/'/g, "&#39;")}'
            data-license="${item.licenseShortName}"
            data-is-cc0="${item.isCC0OrPublicDomain ? 'true' : 'false'}"
            data-aspect="${(item.width / item.height >= 1.6) ? 'landscape' : 'standard'}"
          >
            <div class="relative w-full aspect-video bg-(--bg-canvas) overflow-hidden">
              <img 
                src="${item.thumbUrl}" 
                alt="${item.cleanTitle}"
                loading="lazy"
                decoding="async"
                class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
              />
              <span class="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-(--surface-low)/90 backdrop-blur-md border border-(--surface-border) text-[10px] font-mono font-bold text-(--google-blue)">
                #${String(idx + 1).padStart(2, '0')}
              </span>
              <label class="absolute top-1.5 right-1.5 cursor-pointer">
                <input 
                  type="checkbox" 
                  ${idx < 12 ? 'checked' : ''} 
                  class="card-cb w-5 h-5 rounded-md accent-(--google-blue) cursor-pointer shadow-md"
                />
              </label>
            </div>
            <div class="p-2 flex flex-col justify-between flex-1 text-[11px] font-mono leading-tight">
              <div class="font-sans font-medium text-(--text-primary) line-clamp-1" title="${item.cleanTitle}">
                ${item.cleanTitle}
              </div>
              <div class="flex items-center justify-between text-[10px] text-(--text-secondary) mt-2">
                <span class="truncate max-w-22.5">${item.author}</span>
                <span class="text-(--google-blue) font-semibold">${item.licenseShortName}</span>
              </div>
            </div>
          </div>
        `).join('');
      }

      const totalCountEl = document.getElementById('total-pool-count');
      const countAllPillsEl = document.getElementById('count-all-pills');
      if (totalCountEl) totalCountEl.textContent = String(newItems.length);
      if (countAllPillsEl) countAllPillsEl.textContent = String(newItems.length);

      updateCounters();
      pushImagesToFrames();

    } catch (err: any) {
      alert('Error al buscar: ' + err.message);
    } finally {
      btn.innerHTML = originalText;
      btn.disabled = false;
    }
  });

  // Enviar lote a todos los frames
  function pushImagesToFrames() {
    const items = getSelectedData();
    if (!items.length) {
      alert('Selecciona al menos una lámina con los checkboxes para actualizar los visores.');
      return;
    }

    const queryTerm = searchInput?.value.trim() || 'Teotihuacán';
    document.querySelectorAll<HTMLIFrameElement>('iframe').forEach(frame => {
      try {
        frame.contentWindow?.postMessage({
          type: 'tgp:update-images',
          images: items,
          collectionTitle: queryTerm
        }, '*');
      } catch (e) {
        console.warn('Frame sync warn:', e);
      }
    });
  }

  btnSyncFrames?.addEventListener('click', () => {
    pushImagesToFrames();
    showToast('🔄', '¡Visores Sincronizados!', 'Todas las revistas se han actualizado con la selección actual de láminas.', 100);
    setTimeout(() => toastModal?.close(), 1800);
  });

  // Handshake reactivo: cuando un iframe notifica que terminó de cargar, le inyectamos el lote activo
  window.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'tgp:frame-ready') {
      const items = getSelectedData();
      if (items.length > 0) {
        pushImagesToFrames();
      }
    }
  });

  // Disparo inicial automático para que ningún visor empiece con fotos viejas
  setTimeout(() => {
    pushImagesToFrames();
  }, 1000);

  // Botón 1: Descargar .ZIP a Desk
  btnZipDesk?.addEventListener('click', async () => {
    const items = getSelectedData();
    if (!items.length) {
      alert('Selecciona al menos una lámina para descargar.');
      return;
    }

    showToast('📦', 'Generando .ZIP...', 'Descargando y empaquetando imágenes y metadatos...', 20);

    try {
      const zip = new JSZip();
      const imgFolder = zip.folder('imagenes');
      const manifest = {
        proyecto: 'The Great Puzzle Project - Scriptorium Magazine Hub',
        fecha: new Date().toISOString(),
        totalImagenes: items.length,
        lote: items
      };

      zip.file('manifiesto_y_licencias.json', JSON.stringify(manifest, null, 2));

      // Descargar imágenes como blobs
      let loaded = 0;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const filename = `lamina_${String(i + 1).padStart(2, '0')}.jpg`;
        try {
          const resp = await fetch(item.url || item.thumbUrl);
          const blob = await resp.blob();
          imgFolder?.file(filename, blob);
        } catch {
          // fallback al thumb
        }
        loaded++;
        const pct = Math.round(20 + (loaded / items.length) * 60);
        showToast('📦', 'Empaquetando láminas...', `Procesando ${loaded} de ${items.length} imágenes...`, pct);
      }

      showToast('📦', 'Comprimiendo archivo...', 'Generando archivo .ZIP para descarga...', 90);
      const content = await zip.generateAsync({ type: 'blob' });

      const a = document.createElement('a');
      a.href = URL.createObjectURL(content);
      a.download = `tgp-revista-teotihuacan-lote-${items.length}fotos.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      showToast('✅', '¡Descarga Completa!', 'El archivo .ZIP ha sido enviado a tu carpeta de descargas.', 100);
      setTimeout(() => toastModal?.close(), 2500);

    } catch (err: any) {
      showToast('❌', 'Error al generar .ZIP', err.message, 0);
    }
  });

  // Botón 2: Convertir Array a WebP en Local
  btnWebpConvert?.addEventListener('click', async () => {
    const items = getSelectedData();
    if (!items.length) {
      alert('Selecciona láminas para convertir a WebP.');
      return;
    }

    showToast('⚡', 'Conversión a .WebP en Local', 'Iniciando compresión de alta fidelidad q82...', 10);

    try {
      const zip = new JSZip();
      const webpFolder = zip.folder('webp-optimizadas');
      let processed = 0;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const img = new Image();
        img.crossOrigin = 'anonymous';

        await new Promise((resolve) => {
          img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            ctx?.drawImage(img, 0, 0);
            canvas.toBlob((blob) => {
              if (blob) {
                webpFolder?.file(`teotihuacan_${String(i + 1).padStart(2, '0')}.webp`, blob);
              }
              resolve(true);
            }, 'image/webp', 0.82);
          };
          img.onerror = () => resolve(false);
          img.src = item.url || item.thumbUrl;
        });

        processed++;
        const pct = Math.round(10 + (processed / items.length) * 75);
        showToast('⚡', 'Convirtiendo a WebP...', `Comprimiendo ${processed} de ${items.length} imágenes...`, pct);
      }

      showToast('⚡', 'Empaquetando lote WebP...', 'Generando archivo comprimido...', 90);
      const zipBlob = await zip.generateAsync({ type: 'blob' });

      const a = document.createElement('a');
      a.href = URL.createObjectURL(zipBlob);
      a.download = `teotihuacan-array-webp-q82.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);

      showToast('🎉', '¡Conversión Exitosa!', `Se convirtieron ${processed} imágenes a .WebP q82 ultraligero.`, 100);
      setTimeout(() => toastModal?.close(), 2500);

    } catch (err: any) {
      showToast('❌', 'Error al convertir a WebP', err.message, 0);
    }
  });

  // Botones destacados: Copiar Comando CLI Local con WARN
  document.querySelectorAll<HTMLButtonElement>('.btn-copy-cli-command').forEach(btn => {
    btn.addEventListener('click', async () => {
      const styleId = btn.dataset.cliStyle || 'revista';
      const currentQuery = searchInput?.value.trim() || 'Teotihuacan';
      const cleanSlug = currentQuery.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'coleccion';
      
      const fullCmd = `node scripts/exportar-revista-webp.mjs --query "${currentQuery}" --limit 12 --out "./revistas/${cleanSlug}-${styleId}"`;
      
      try {
        await navigator.clipboard.writeText(fullCmd);
        showToast('📋', '¡Comando CLI Copiado!', `Pegá este comando en tu terminal para generar WebP + Manifiesto en LOCAL 100% GRATIS (0 Créditos):

${fullCmd}`, 100);
      } catch {
        showToast('📋', 'Comando CLI:', fullCmd, 100);
      }
    });
  });

  // Botones de exportación individual por cada estilo
  document.querySelectorAll<HTMLButtonElement>('.btn-export-single-style').forEach(btn => {
    btn.addEventListener('click', async () => {
      const styleId = btn.dataset.exportStyle;
      const items = getSelectedData();
      showToast('📦', `Exportando Estilo ${styleId}...`, 'Preparando bundle individual de la revista...', 50);

      try {
        const zip = new JSZip();
        zip.file('lote-imagenes.json', JSON.stringify(items, null, 2));
        // Descargar el template html
        const htmlRes = await fetch(`/revistero-estilos/${styleId}.html`);
        if (htmlRes.ok) {
          const htmlText = await htmlRes.text();
          zip.file(`revista-${styleId}.html`, htmlText);
        }

        const blob = await zip.generateAsync({ type: 'blob' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `revista-estilo-${styleId}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);

        showToast('✅', `¡Estilo ${styleId} Exportado!`, 'HTML y datos descargados correctamente.', 100);
        setTimeout(() => toastModal?.close(), 2000);
      } catch (e: any) {
        showToast('❌', 'Error en exportación', e.message, 0);
      }
    });
  });

  updateCounters();
}

