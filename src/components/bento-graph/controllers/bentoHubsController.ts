/**
 * src/components/bento-graph/controllers/bentoHubsController.ts
 * Controlador modular para la vista Bento Hubs · Red Conceptual:
 * - Alternancia de Modos: [Lienzo Infinito D3] vs [Galería Epocal Bento]
 * - Orquestación de Informes y Dossiers con Soma-Wiki-Light
 * - Exportación de Dossiers a Word (.DOC con imágenes)
 * - Hidratación de la Galería 4:3 y selectores de Hub
 */

let isControllerInitialized = false;
let savedReports: any[] = [];
let currentReport: any = null;

export function initBentoHubsPage(): void {
  initModeSwitch();
  initReportsAndSoma();
  loadInitialData();
}

/**
 * 1. Conmutador entre Lienzo Infinito y Galería Epocal
 */
function initModeSwitch(): void {
  const btnCanvas = document.getElementById('btn-mode-canvas');
  const btnGallery = document.getElementById('btn-mode-gallery');
  const viewCanvas = document.getElementById('view-infinite-canvas');
  const viewGallery = document.getElementById('view-bento-gallery');
  const galleryControls = document.getElementById('gallery-controls-bar');

  btnCanvas?.addEventListener('click', () => {
    viewCanvas?.classList.remove('hidden');
    viewGallery?.classList.add('hidden');
    galleryControls?.classList.remove('flex');
    galleryControls?.classList.add('hidden');
    btnCanvas.className =
      'px-4 py-1.5 rounded-lg bg-[#D3E3FD] text-[#041E49] font-medium text-xs tracking-wider cursor-pointer transition shadow-xs';
    if (btnGallery) {
      btnGallery.className =
        'px-4 py-1.5 rounded-lg text-[#C4C7CE] hover:text-white font-light text-xs tracking-wider cursor-pointer transition';
    }
  });

  btnGallery?.addEventListener('click', () => {
    viewCanvas?.classList.add('hidden');
    viewGallery?.classList.remove('hidden');
    galleryControls?.classList.remove('hidden');
    galleryControls?.classList.add('flex');
    btnGallery.className =
      'px-4 py-1.5 rounded-lg bg-[#D3E3FD] text-[#041E49] font-medium text-xs tracking-wider cursor-pointer transition shadow-xs';
    if (btnCanvas) {
      btnCanvas.className =
        'px-4 py-1.5 rounded-lg text-[#C4C7CE] hover:text-white font-light text-xs tracking-wider cursor-pointer transition';
    }
  });

  // Botón móvil de Inbox IA
  document.getElementById('btn-open-inbox-ia-mobile')?.addEventListener('click', () => {
    (document.getElementById('bento-inbox-ia-modal') as HTMLDialogElement)?.showModal();
  });
}

/**
 * 2. Renderizado de Preview de Informe Soma-Wiki-Light
 */
function renderReportPreview(rep: any): void {
  if (!rep) return;
  currentReport = rep;
  const reportTitleEl = document.getElementById('report-modal-title');
  const reportPreviewEl = document.getElementById('report-rendered-preview');

  if (reportTitleEl) reportTitleEl.textContent = rep.title || 'Dossier TGP';
  if (reportPreviewEl) {
    const html = (rep.report_markdown || '')
      .replace(/^### (.*$)/gim, '<h4 class="text-sm font-medium text-[#E5C158] mt-4 mb-1">$1</h4>')
      .replace(/^## (.*$)/gim, '<h3 class="text-base font-medium text-[#A8C7FA] mt-5 mb-2 border-b border-white/10 pb-1">$1</h3>')
      .replace(/^# (.*$)/gim, '<h2 class="text-xl font-medium text-white mb-2">$1</h2>')
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/gim, '<img src="$2" alt="$1" class="my-3 max-h-60 rounded-lg border border-white/10 object-cover" />')
      .replace(/\*\*([^*]+)\*\*/gim, '<strong class="text-white font-medium">$1</strong>')
      .replace(/\*([^*]+)\*/gim, '<em class="text-[#C4C7CE]">$1</em>')
      .replace(/^- (.*$)/gim, '<div class="pl-3 border-l border-white/15 my-1">$1</div>')
      .replace(/\n/g, '<br/>');
    reportPreviewEl.innerHTML = html;
  }
}

/**
 * 3. Renderizado de la barra lateral con historial de dossiers
 */
function renderReportsSidebar(): void {
  const badgeCountEl = document.getElementById('badge-reports-count');
  const savedSidebarEl = document.getElementById('saved-reports-sidebar');

  if (badgeCountEl) badgeCountEl.textContent = String(savedReports.length);
  if (!savedSidebarEl) return;

  if (savedReports.length === 0) {
    savedSidebarEl.innerHTML = `<div class="text-xs text-[#8E939B] py-4">Aún no hay dossiers generados. Ejecutá ⚡ Run Soma arriba.</div>`;
    return;
  }

  savedSidebarEl.innerHTML = savedReports
    .map(
      (r, i) => `
      <button data-rep-idx="${i}" class="soma-rep-item w-full text-left p-2.5 rounded-lg bg-[#23262B] hover:bg-[#2C3037] border border-white/8 transition cursor-pointer">
        <div class="text-xs font-normal text-white truncate">${r.title || r.prompt}</div>
        <div class="text-[10px] text-[#9AA0A6] mt-0.5">${(r.created_at || '').slice(0, 10)}</div>
      </button>`
    )
    .join('');

  savedSidebarEl.querySelectorAll('.soma-rep-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-rep-idx') || 0);
      renderReportPreview(savedReports[idx]);
    });
  });
}

/**
 * 4. Carga de datos iniciales desde /api/bento-graph/nodes
 */
async function loadInitialData(): Promise<void> {
  try {
    const res = await fetch('/api/bento-graph/nodes');
    const data = await res.json();
    if (!data.ok) return;

    savedReports = data.reports || [];
    renderReportsSidebar();
    if (savedReports[0]) renderReportPreview(savedReports[0]);

    // Selector de Hub en la topbar
    const hubSel = document.getElementById('soma-hub-selector') as HTMLSelectElement | null;
    if (hubSel && Array.isArray(data.hubs)) {
      hubSel.innerHTML =
        `<option value="">🌐 Red Global TGP</option>` +
        data.hubs.map((h: any) => `<option value="${h.id}">🪐 ${h.title}</option>`).join('');
    }

    // Grilla de Hubs en Galería Epocal
    const hubsGrid = document.getElementById('bento-hubs-grid');
    if (hubsGrid && Array.isArray(data.hubs)) {
      hubsGrid.innerHTML = data.hubs
        .map(
          (h: any) => `
          <div class="p-4 rounded-[10px] bg-[#22252A] border border-white/8 space-y-2">
            <div class="text-[10px] uppercase tracking-wider text-[#A8C7FA]">${h.era || 'Era Histórica'}</div>
            <h3 class="text-base text-white font-normal">${h.title}</h3>
            <p class="text-xs text-[#9AA0A6] font-light">${h.description || ''}</p>
          </div>`
        )
        .join('');
    }

    // Grilla de Nodos en Galería Epocal
    const nodesGrid = document.getElementById('bento-nodes-1x1-grid');
    if (nodesGrid && Array.isArray(data.nodes)) {
      nodesGrid.innerHTML = data.nodes
        .map(
          (n: any) => `
          <div class="rounded-[10px] bg-[#22252A] border border-white/8 overflow-hidden flex flex-col">
            ${
              n.primary_image_url
                ? `<div class="aspect-4/3 w-full bg-black overflow-hidden"><img src="${n.primary_image_url}" alt="${n.label}" class="w-full h-full object-cover" /></div>`
                : ''
            }
            <div class="p-4 space-y-1.5 flex-1">
              <div class="text-[10px] uppercase tracking-wider text-[#E5C158]">${n.epoch || n.type}</div>
              <h4 class="text-base text-white font-normal">${n.label}</h4>
              <p class="text-xs text-[#C4C7CE] font-light leading-relaxed">${n.summary || ''}</p>
            </div>
          </div>`
        )
        .join('');
    }

    // Lista de Aristas en Galería Epocal
    const edgesList = document.getElementById('bento-edges-list');
    if (edgesList && Array.isArray(data.edges)) {
      edgesList.innerHTML = data.edges
        .map(
          (e: any) => `
          <div class="p-3.5 rounded-[10px] bg-[#22252A] border border-white/8 flex items-start justify-between gap-3">
            <div class="space-y-1">
              <span class="px-2 py-0.5 rounded bg-white/8 text-[10px] text-[#E5C158] uppercase">${e.category || 'FILIACION'} · ${e.relation_type || 'Influyó en'} (Peso ${e.weight || 5}/10)</span>
              <div class="text-xs text-white font-normal mt-1">${e.relation_label}</div>
              <div class="text-[11px] text-[#A8C7FA] italic">📖 ${e.book_or_source_title || e.evidence_book || 'Fuente primaria'}</div>
              <div class="text-[11px] text-[#9AA0A6] font-light">${e.evidence_note || ''}</div>
            </div>
          </div>`
        )
        .join('');
    }
  } catch {}
}

/**
 * 5. Disparador de Síntesis con Soma-Wiki-Light
 */
export async function triggerSomaSynthesis(promptText: string, hubId?: string): Promise<void> {
  const cleanPrompt = String(promptText || '').trim();
  const okConfirm = window.confirm(
    `⚡ AVISO DE CONSUMO IA (Gemini API)\n\n` +
      `Esta acción ejecuta Soma-Wiki-Light usando tu API de Gemini y guarda un informe en D1.\n` +
      `• Consulta: "${cleanPrompt.slice(0, 130)}${cleanPrompt.length > 130 ? '…' : ''}"\n\n` +
      `¿Confirmás ejecutar Run Soma ahora?`
  );
  if (!okConfirm) return;

  const btn = document.getElementById('btn-run-soma-report') as HTMLButtonElement | null;
  const reportModal = document.getElementById('soma-report-modal') as HTMLDialogElement | null;
  const orig = btn?.innerHTML || '⚡ Run Soma';

  if (btn) {
    btn.innerHTML = '<span>⏳ Sintetizando GraphRAG...</span>';
    btn.disabled = true;
  }

  try {
    const res = await fetch('/api/bento-graph/run-soma', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: promptText, hub_id: hubId || undefined })
    });
    const data = await res.json();
    if (data.ok && data.report) {
      savedReports.unshift(data.report);
      renderReportsSidebar();
      renderReportPreview(data.report);
      reportModal?.showModal();
    }
  } catch {} finally {
    if (btn) {
      btn.innerHTML = orig;
      btn.disabled = false;
    }
  }
}

/**
 * 6. Inicializar listeners de Run Soma, modales y exportación a Word (.DOC)
 */
function initReportsAndSoma(): void {
  if (isControllerInitialized) return;
  isControllerInitialized = true;

  const reportModal = document.getElementById('soma-report-modal') as HTMLDialogElement | null;

  // Selector de Hub en la barra superior: aísla el universo histórico en el lienzo y en Soma
  const hubSelEl = document.getElementById('soma-hub-selector') as HTMLSelectElement | null;
  hubSelEl?.addEventListener('change', () => {
    window.dispatchEvent(
      new CustomEvent('tgp:select-hub', {
        detail: { hubId: hubSelEl.value || undefined }
      })
    );
  });

  // Sincronizar el selector superior cuando el usuario cambia de Hub desde el lienzo
  window.addEventListener('tgp:hub-changed', ((e: CustomEvent) => {
    const sel = document.getElementById('soma-hub-selector') as HTMLSelectElement | null;
    if (sel) {
      sel.value = e.detail?.hubId || '';
    }
  }) as EventListener);

  // Botón "⚡ Run Soma" en la barra superior
  document.getElementById('btn-run-soma-report')?.addEventListener('click', () => {
    const promptInput = document.getElementById('soma-prompt-input') as HTMLInputElement | null;
    const hubSel = document.getElementById('soma-hub-selector') as HTMLSelectElement | null;
    const p = promptInput?.value.trim() || 'Síntesis dialéctica del grafo';
    triggerSomaSynthesis(p, hubSel?.value || undefined);
  });

  // Event bus para invocar Run Soma desde el panel lateral 28% de React
  window.addEventListener('tgp:run-soma', ((e: CustomEvent) => {
    if (e.detail?.prompt) {
      triggerSomaSynthesis(e.detail.prompt, e.detail.hubId);
    }
  }) as EventListener);

  // Apertura y Cierre de Dossiers
  document.getElementById('btn-toggle-reports-drawer')?.addEventListener('click', () => {
    reportModal?.showModal();
  });

  document.getElementById('btn-close-report-modal')?.addEventListener('click', () => {
    reportModal?.close();
  });

  // Exportar Dossier a archivo Word (.DOC / .DOCX con imágenes incrustadas)
  document.getElementById('btn-export-report-docx')?.addEventListener('click', () => {
    if (!currentReport) return;
    const previewEl = document.getElementById('report-rendered-preview');
    const htmlDoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${currentReport.title}</title></head><body style="font-family:Georgia,serif;line-height:1.6;max-width:760px;margin:2rem auto;">${
      previewEl?.innerHTML || ''
    }</body></html>`;
    const blob = new Blob([htmlDoc], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(currentReport.title || 'dossier-tgp').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  });
}

