/**
 * src/scripts/tesinas/atelierApp.ts
 * Controlador de Aplicación Cliente para el Atelier de Tesinas (SPA D1/R2)
 */
import { escapeHtml, formatMarkdownWithNodeAnchors } from './markdownParser';
import { renderMiniGraph } from './miniGraph';

export function initAtelierTesinas() {
  let state: any = {
    activeThesisId: 'tesis-01-civilizacion-madre',
    activeNotebook: null,
    notebooks: [],
    threads: [],
    thesisNodes: [],
    thesisEdges: [],
    groundingCorpus: [],
    crossThesisBridges: [],
    compiledChapters: [],
    selectedIngIds: new Set<number>(),
    selectedNodeFilter: null as string | null,
    activeCompiledChapter: null as any
  };

  const titleEl = document.getElementById('atelier-active-title');
  const statusEl = document.getElementById('atelier-active-status');
  const hypHeaderEl = document.getElementById('atelier-active-hypothesis');
  const hypCenterEl = document.getElementById('center-hypothesis-box');
  const thesisCodeEl = document.getElementById('center-thesis-id-code');

  const notebooksListEl = document.getElementById('notebooks-list-container');
  const sidebarThreadsEl = document.getElementById('sidebar-threads-list');
  const sidebarChaptersEl = document.getElementById('sidebar-chapters-list');
  const threadsCountBadge = document.getElementById('threads-count-badge');
  const chaptersCountBadge = document.getElementById('chapters-count-badge');

  const centerThreadsStack = document.getElementById('center-threads-stack');
  const statusBanner = document.getElementById('center-status-banner');
  const statusText = document.getElementById('center-status-text');

  const panelLiveNotebook = document.getElementById('panel-live-notebook');
  const panelCompiledChapter = document.getElementById('panel-compiled-chapter');
  const tabBtnLive = document.getElementById('tab-btn-live-notebook');
  const tabBtnCompiled = document.getElementById('tab-btn-compiled-chapter');

  const compiledTitleEl = document.getElementById('compiled-chapter-title');
  const compiledMetaEl = document.getElementById('compiled-chapter-meta');
  const compiledProseEl = document.getElementById('compiled-chapter-prose');

  const col3BridgesEl = document.getElementById('col3-bridges-container');
  const col3GroundingEl = document.getElementById('col3-grounding-container');
  const bridgesCountBadge = document.getElementById('bridges-count-badge');
  const groundingCountBadge = document.getElementById('grounding-count-badge');
  const nodeFilterPill = document.getElementById('selected-node-filter-pill');

  function showBanner(msg: string, autoHideMs = 0) {
    if (!statusBanner || !statusText) return;
    statusText.textContent = msg;
    statusBanner.classList.remove('hidden');
    if (autoHideMs > 0) {
      setTimeout(() => statusBanner.classList.add('hidden'), autoHideMs);
    }
  }

  function switchCenterTab(mode: 'live' | 'compiled') {
    const isLive = mode === 'live';
    panelLiveNotebook?.classList.toggle('hidden', !isLive);
    panelCompiledChapter?.classList.toggle('hidden', isLive);

    if (tabBtnLive && tabBtnCompiled) {
      tabBtnLive.className = isLive
        ? 'px-3 py-1.5 rounded-[7px] text-xs font-medium bg-[#2DD4BF]/15 text-[#2DD4BF] border border-[#2DD4BF]/35 cursor-pointer transition'
        : 'px-3 py-1.5 rounded-[7px] text-xs font-normal text-[#9AA0A6] hover:text-white border border-transparent cursor-pointer transition';
      tabBtnCompiled.className = !isLive
        ? 'px-3 py-1.5 rounded-[7px] text-xs font-medium bg-[#E5C158]/20 text-[#E5C158] border border-[#E5C158]/40 cursor-pointer transition'
        : 'px-3 py-1.5 rounded-[7px] text-xs font-normal text-[#9AA0A6] hover:text-white border border-transparent cursor-pointer transition';
    }
  }

  tabBtnLive?.addEventListener('click', () => switchCenterTab('live'));
  tabBtnCompiled?.addEventListener('click', () => switchCenterTab('compiled'));

  nodeFilterPill?.addEventListener('click', () => {
    state.selectedNodeFilter = null;
    nodeFilterPill.classList.add('hidden');
    renderColumn3();
    handleRenderMiniGraph();
  });

  async function loadThesisState(thesisId?: string) {
    const targetId = thesisId || state.activeThesisId;
    showBanner('⏳ Sincronizando Cuaderno de Tesina, Grounding D1/R2 y Puentes del Grafo Global...');
    try {
      const res = await fetch(`/api/bento-graph/rooms/tesinas?thesis_id=${encodeURIComponent(targetId)}`);
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Error al cargar Atelier de Tesinas');

      state.activeThesisId = data.activeThesisId;
      state.activeNotebook = data.activeNotebook;
      state.notebooks = data.notebooks || [];
      state.threads = data.threads || [];
      state.thesisNodes = data.thesisNodes || [];
      state.thesisEdges = data.thesisEdges || [];
      state.groundingCorpus = data.groundingCorpus || [];
      state.crossThesisBridges = data.crossThesisBridges || [];
      state.compiledChapters = data.compiledChapters || [];
      state.selectedIngIds = new Set(state.threads.map((t: any) => Number(t.ing_id)));
      state.activeCompiledChapter = state.compiledChapters[0] || null;

      renderAll();
      statusBanner?.classList.add('hidden');
    } catch (err: any) {
      showBanner(`❌ ${err.message}`, 5000);
    }
  }

  function handleRenderMiniGraph() {
    const svg = document.getElementById('tesina-mini-graph-svg') as unknown as SVGSVGElement;
    const tooltip = document.getElementById('mini-graph-tooltip');
    renderMiniGraph(svg, tooltip, state, (nid, nObj) => {
      state.selectedNodeFilter = state.selectedNodeFilter === nid ? null : nid;
      if (nodeFilterPill) {
        if (state.selectedNodeFilter) {
          nodeFilterPill.textContent = `📍 Filtrando Grounding: ${nObj?.label || nid} ✕`;
          nodeFilterPill.classList.remove('hidden');
        } else {
          nodeFilterPill.classList.add('hidden');
        }
      }
      renderColumn3();
      handleRenderMiniGraph();
    });
  }

  function renderAll() {
    const nb = state.activeNotebook;
    if (titleEl) titleEl.textContent = nb?.title || 'Cuaderno de Tesina';
    if (statusEl) statusEl.textContent = nb?.status || 'ACTIVE';
    if (hypHeaderEl) hypHeaderEl.textContent = nb?.core_hypothesis || '';
    if (hypCenterEl) hypCenterEl.textContent = nb?.core_hypothesis || '';
    if (thesisCodeEl) thesisCodeEl.textContent = nb?.thesis_id || '';

    renderColumn1();
    renderColumn2();
    renderColumn3();
    handleRenderMiniGraph();
    populateModalSelects();
  }

  function renderColumn1() {
    if (notebooksListEl) {
      notebooksListEl.innerHTML = state.notebooks
        .map((nb: any) => {
          const isAct = nb.thesis_id === state.activeThesisId;
          return `
            <button
              type="button"
              data-select-thesis="${nb.thesis_id}"
              class="w-full text-left p-2.5 rounded-[9px] border transition cursor-pointer block ${
                isAct
                  ? 'bg-[#2DD4BF]/12 border-[#2DD4BF]/50 text-white shadow-xs'
                  : 'bg-[#1B1E24] hover:bg-[#22262E] border-white/8 text-[#C4C7CE]'
              }"
            >
              <div class="flex items-center justify-between gap-1.5 mb-1">
                <span class="text-xs font-semibold ${isAct ? 'text-[#2DD4BF]' : 'text-white'} line-clamp-1">
                  ${escapeHtml(nb.title)}
                </span>
              </div>
              <div class="flex items-center justify-between text-[10px] text-[#9AA0A6] font-mono">
                <span>🧵 ${nb.thread_count || 0} hilos #ING</span>
                <span>📜 ${nb.chapter_count || 0} cap.</span>
              </div>
            </button>
          `;
        })
        .join('');

      notebooksListEl.querySelectorAll<HTMLButtonElement>('[data-select-thesis]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tid = btn.getAttribute('data-select-thesis');
          if (tid && tid !== state.activeThesisId) {
            state.selectedNodeFilter = null;
            nodeFilterPill?.classList.add('hidden');
            loadThesisState(tid);
          }
        });
      });
    }

    if (threadsCountBadge) threadsCountBadge.textContent = String(state.threads.length);

    if (sidebarThreadsEl) {
      sidebarThreadsEl.innerHTML = state.threads
        .map((t: any) => {
          const checked = state.selectedIngIds.has(Number(t.ing_id)) ? 'checked' : '';
          const aiBadgeColor =
            t.source_ai === 'CLAUDE'
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
              : t.source_ai === 'GEMINI'
                ? 'bg-blue-500/20 text-blue-300 border-blue-500/35'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35';
          return `
            <div class="p-2 rounded-lg bg-[#1B1E24] border border-white/8 hover:border-white/20 transition space-y-1">
              <div class="flex items-center justify-between gap-1.5">
                <label class="flex items-center gap-1.5 text-xs font-mono font-semibold text-[#2DD4BF] cursor-pointer">
                  <input type="checkbox" data-check-ing="${t.ing_id}" ${checked} class="accent-[#2DD4BF] rounded" />
                  <span>${t.ing_code}</span>
                </label>
                <span class="text-[9px] font-mono px-1.5 py-0.2 rounded border ${aiBadgeColor}">
                  ${escapeHtml(t.source_ai || 'CLAUDE')}
                </span>
              </div>
              <button
                type="button"
                data-scroll-ing="${t.ing_id}"
                class="text-left text-[11px] text-[#E3E5E8] hover:text-[#2DD4BF] line-clamp-2 cursor-pointer w-full"
              >
                ${escapeHtml(t.stage_title)}
              </button>
            </div>
          `;
        })
        .join('');

      sidebarThreadsEl.querySelectorAll<HTMLInputElement>('[data-check-ing]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const id = Number(chk.getAttribute('data-check-ing'));
          if (chk.checked) state.selectedIngIds.add(id);
          else state.selectedIngIds.delete(id);
        });
      });

      sidebarThreadsEl.querySelectorAll<HTMLButtonElement>('[data-scroll-ing]').forEach((btn) => {
        btn.addEventListener('click', () => {
          switchCenterTab('live');
          const id = btn.getAttribute('data-scroll-ing');
          const card = document.getElementById(`ing-card-${id}`);
          card?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
    }

    if (chaptersCountBadge) chaptersCountBadge.textContent = String(state.compiledChapters.length);

    if (sidebarChaptersEl) {
      if (state.compiledChapters.length === 0) {
        sidebarChaptersEl.innerHTML = `
          <div class="p-2.5 rounded-lg bg-[#1B1E24]/60 border border-dashed border-white/10 text-[11px] text-[#8E939B]">
            Aún no hay capítulos compilados en esta tesis. Tocá <strong>✨ Compilar Capítulo con Gemini Pro</strong> arriba.
          </div>
        `;
      } else {
        sidebarChaptersEl.innerHTML = state.compiledChapters
          .map(
            (c: any) => `
            <button
              type="button"
              data-open-chapter="${c.chapter_id}"
              class="w-full text-left p-2 rounded-lg bg-[#1B1E24] hover:bg-[#242830] border border-[#E5C158]/30 text-xs text-white cursor-pointer transition space-y-0.5"
            >
              <div class="font-medium text-[#E5C158] line-clamp-1">📜 ${escapeHtml(c.title)}</div>
              <div class="text-[10px] font-mono text-[#9AA0A6]">Hilos: ${(c.source_ing_ids || []).map((i: number) => `#ING-000${i}`).join(', ')}</div>
            </button>
          `
          )
          .join('');

        sidebarChaptersEl.querySelectorAll<HTMLButtonElement>('[data-open-chapter]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const cid = btn.getAttribute('data-open-chapter');
            const found = state.compiledChapters.find((x: any) => x.chapter_id === cid);
            if (found) {
              state.activeCompiledChapter = found;
              renderCompiledChapterView();
              switchCenterTab('compiled');
            }
          });
        });
      }
    }
  }

  function renderColumn2() {
    const nodeMap = new Map<string, any>(state.thesisNodes.map((n: any) => [n.id, n]));

    if (centerThreadsStack) {
      centerThreadsStack.innerHTML = state.threads
        .map((t: any, idx: number) => {
          const quotes = Array.isArray(t.extracted_quotes) ? t.extracted_quotes : [];
          const alerts = Array.isArray(t.verification_alerts) ? t.verification_alerts : [];
          const renderedPulpa = formatMarkdownWithNodeAnchors(t.pulpa_markdown, nodeMap);

          return `
            <article
              id="ing-card-${t.ing_id}"
              class="rounded-xl bg-[#1A1D22] border border-white/12 overflow-hidden shadow-lg"
            >
              <!-- Cabecera de la Ficha #ING -->
              <div class="px-4 py-3 bg-[#21252C] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <span class="px-2.5 py-1 rounded-md bg-[#2DD4BF]/15 border border-[#2DD4BF]/40 text-[#2DD4BF] text-xs font-mono font-bold">
                    ${t.ing_code}
                  </span>
                  <span class="px-2 py-0.5 rounded bg-white/8 text-[10px] font-mono text-[#E3E5E8]">
                    ${escapeHtml(t.source_ai || 'CLAUDE')}
                  </span>
                  <h3 class="text-xs sm:text-sm font-semibold text-white">
                    ${escapeHtml(t.stage_title)}
                  </h3>
                </div>

                <div class="flex items-center gap-1.5">
                  <span class="text-[10px] font-mono text-[#8E939B] hidden sm:inline" title="Respaldo crudo inmutable en Cloudflare R2">
                    ☁️ ${escapeHtml(t.r2_raw_backup_key || '')}
                  </span>
                  ${
                    idx > 0
                      ? `<button type="button" data-move-dir="up" data-ing-id="${t.ing_id}" class="px-2 py-1 rounded bg-white/6 hover:bg-white/15 text-[11px] text-white cursor-pointer" title="Subir bloque">↑</button>`
                      : ''
                  }
                  ${
                    idx < state.threads.length - 1
                      ? `<button type="button" data-move-dir="down" data-ing-id="${t.ing_id}" class="px-2 py-1 rounded bg-white/6 hover:bg-white/15 text-[11px] text-white cursor-pointer" title="Bajar bloque">↓</button>`
                      : ''
                  }
                  <button
                    type="button"
                    data-toggle-edit="${t.ing_id}"
                    class="px-2.5 py-1 rounded bg-white/6 hover:bg-white/15 text-[11px] text-[#A8C7FA] cursor-pointer"
                  >
                    ✏️ Editar
                  </button>
                </div>
              </div>

              <!-- Cuerpo de Lectura de la Pulpa Conceptual -->
              <div id="pulpa-view-${t.ing_id}" class="p-4 text-xs sm:text-sm text-[#D6D9DF] space-y-2">
                ${renderedPulpa}
              </div>

              <!-- Editor Markdown Oculto -->
              <div id="pulpa-edit-${t.ing_id}" class="hidden p-4 bg-[#141619] border-t border-white/10 space-y-2">
                <textarea
                  id="pulpa-textarea-${t.ing_id}"
                  rows="7"
                  class="w-full bg-[#1C1F24] border border-white/15 rounded-lg p-3 text-xs font-mono text-white outline-none focus:border-[#2DD4BF]"
                >${escapeHtml(t.pulpa_markdown)}</textarea>
                <div class="flex justify-end gap-2">
                  <button
                    type="button"
                    data-save-edit="${t.ing_id}"
                    class="px-3.5 py-1.5 rounded bg-[#2DD4BF] text-[#042F2E] font-semibold text-xs cursor-pointer"
                  >
                    💾 Guardar Cambios en D1
                  </button>
                </div>
              </div>

              <!-- Bloque de Citas / Quotes Extraídas -->
              ${
                quotes.length > 0
                  ? `
                <div class="px-4 py-3 bg-[#16191E] border-t border-white/8 space-y-2">
                  <div class="text-[10px] font-mono uppercase tracking-wider text-[#E5C158]">
                    📖 Citas, Obras y Pasajes Extraídos (${quotes.length})
                  </div>
                  <div class="grid grid-cols-1 gap-2">
                    ${quotes
                      .map(
                        (q: any) => `
                      <div class="p-2.5 rounded-lg bg-[#1E2229] border-l-2 border-[#E5C158] text-xs space-y-1">
                        <div class="flex items-center justify-between text-[11px] text-[#E5C158] font-medium">
                          <span>${escapeHtml(q.author || '')} — <em>${escapeHtml(q.work || '')}</em></span>
                          <span class="font-mono">${escapeHtml(String(q.year || ''))}</span>
                        </div>
                        <p class="text-[#E3E5E8] italic text-xs leading-relaxed">"${escapeHtml(q.quote || q.claim || '')}"</p>
                      </div>
                    `
                      )
                      .join('')}
                  </div>
                </div>
              `
                  : ''
              }

              <!-- Bloque de Alertas de Verificación ("De Memoria" vs Grounding D1/R2) -->
              ${
                alerts.length > 0
                  ? `
                <div class="px-4 py-3 bg-[#142223] border-t border-[#2DD4BF]/25 space-y-1.5">
                  <div class="text-[10px] font-mono uppercase tracking-wider text-[#2DD4BF]">
                    🛡️ Cruce Automático: Datos "De Memoria" del Chat vs. Grounding Privado D1/R2
                  </div>
                  ${alerts
                    .map(
                      (al: any) => `
                    <div class="text-xs space-y-0.5">
                      <div class="text-[#C4C7CE]">⚠️ <strong>Duda del hilo:</strong> ${escapeHtml(al.claim || '')}</div>
                      <div class="text-[#2DD4BF]">✅ <strong>Resolución D1/R2:</strong> ${escapeHtml(al.resolution || 'Verificado en corpus privado')}</div>
                    </div>
                  `
                    )
                    .join('')}
                </div>
              `
                  : ''
              }
            </article>
          `;
        })
        .join('');

      // Eventos de chips [[node-id]]
      centerThreadsStack.querySelectorAll<HTMLButtonElement>('.node-anchor-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          const nid = chip.getAttribute('data-node-chip');
          if (!nid) return;
          state.selectedNodeFilter = nid;
          const nodeObj = nodeMap.get(nid);
          if (nodeFilterPill) {
            nodeFilterPill.textContent = `📍 Filtrando Grounding: ${nodeObj?.label || nid} ✕`;
            nodeFilterPill.classList.remove('hidden');
          }
          renderColumn3();
          handleRenderMiniGraph();
        });
      });

      // Eventos de reordenar ↑ / ↓
      centerThreadsStack.querySelectorAll<HTMLButtonElement>('[data-move-dir]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const ingId = Number(btn.getAttribute('data-ing-id'));
          const direction = btn.getAttribute('data-move-dir');
          await fetch('/api/bento-graph/rooms/tesinas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'update-thread', ing_id: ingId, direction })
          });
          loadThesisState(state.activeThesisId);
        });
      });

      // Eventos de editar / guardar pulpa_markdown
      centerThreadsStack.querySelectorAll<HTMLButtonElement>('[data-toggle-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-toggle-edit');
          document.getElementById(`pulpa-edit-${id}`)?.classList.toggle('hidden');
        });
      });

      centerThreadsStack.querySelectorAll<HTMLButtonElement>('[data-save-edit]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = Number(btn.getAttribute('data-save-edit'));
          const ta = document.getElementById(`pulpa-textarea-${id}`) as HTMLTextAreaElement;
          if (!ta) return;
          btn.textContent = '⏳ Guardando...';
          await fetch('/api/bento-graph/rooms/tesinas', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'update-thread',
              ing_id: id,
              pulpa_markdown: ta.value
            })
          });
          loadThesisState(state.activeThesisId);
        });
      });
    }

    renderCompiledChapterView();
  }

  function renderCompiledChapterView() {
    const nodeMap = new Map<string, any>(state.thesisNodes.map((n: any) => [n.id, n]));
    const chap = state.activeCompiledChapter;
    if (!chap) {
      if (compiledTitleEl) compiledTitleEl.textContent = 'Sin capítulo compilado aún';
      if (compiledProseEl) {
        compiledProseEl.innerHTML = `
          <div class="p-6 rounded-[10px] bg-[#1A1D22] border border-white/10 text-xs text-[#9AA0A6]">
            Seleccioná los hilos <code class="text-[#2DD4BF]">#ING</code> en la Columna 1 y presioná <strong>✨ Compilar Capítulo con Gemini Pro (Grounded)</strong> arriba para ejecutar el Prompt Maestro de Fase 2.
          </div>
        `;
      }
      return;
    }

    if (compiledTitleEl) compiledTitleEl.textContent = chap.title;
    if (compiledMetaEl) {
      compiledMetaEl.textContent = `ID: ${chap.chapter_id} · Hilos integrados: ${(chap.source_ing_ids || []).map((i: number) => `#ING-000${i}`).join(', ')}`;
    }
    if (compiledProseEl) {
      compiledProseEl.innerHTML = formatMarkdownWithNodeAnchors(chap.compiled_prose_markdown || '', nodeMap);
      compiledProseEl.querySelectorAll<HTMLButtonElement>('.node-anchor-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          const nid = chip.getAttribute('data-node-chip');
          if (!nid) return;
          state.selectedNodeFilter = nid;
          renderColumn3();
          handleRenderMiniGraph();
        });
      });
    }
  }

  function renderColumn3() {
    // 1. Puentes Sugeridos & Cruces IA
    if (bridgesCountBadge) bridgesCountBadge.textContent = String(state.crossThesisBridges.length);
    if (col3BridgesEl) {
      if (state.crossThesisBridges.length === 0) {
        col3BridgesEl.innerHTML = `<div class="text-xs text-[#8E939B]">No se detectaron puentes en este corte.</div>`;
      } else {
        col3BridgesEl.innerHTML = state.crossThesisBridges
          .map((b: any) => {
            const isCrossThesis = b.other_thesis_id && b.other_thesis_id !== state.activeThesisId;
            return `
              <div class="p-3 rounded-[9px] bg-[#182425] border border-[#2DD4BF]/40 space-y-1.5 shadow-sm">
                <div class="flex items-center justify-between gap-2">
                  <span class="px-2 py-0.5 rounded bg-[#2DD4BF]/20 text-[#2DD4BF] text-[10px] font-mono font-semibold">
                    🟢⚡ ${escapeHtml(b.relation_type || 'Cruce / Puente IA')}
                  </span>
                  ${
                    isCrossThesis
                      ? `<button type="button" data-jump-thesis="${b.other_thesis_id}" class="text-[10px] text-[#E5C158] hover:underline cursor-pointer font-medium">Saltar a otra Tesis →</button>`
                      : `<span class="text-[10px] font-mono text-[#9AA0A6]">Trasbordo Interno</span>`
                  }
                </div>
                <div class="text-xs font-semibold text-white">
                  ${escapeHtml(b.source_label)} <span class="text-[#2DD4BF]">⟷</span> ${escapeHtml(b.target_label)}
                </div>
                <p class="text-[11px] text-[#D6D9DF] leading-snug">
                  ${escapeHtml(b.explanation || '')}
                </p>
                ${
                  b.book_title
                    ? `<div class="text-[10px] font-mono text-[#E5C158]">📖 ${escapeHtml(b.book_title)}</div>`
                    : ''
                }
              </div>
            `;
          })
          .join('');

        col3BridgesEl.querySelectorAll<HTMLButtonElement>('[data-jump-thesis]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const tid = btn.getAttribute('data-jump-thesis');
            if (tid) loadThesisState(tid);
          });
        });
      }
    }

    // 2. Grounding Privado D1/R2
    const filteredGrounding = state.selectedNodeFilter
      ? state.groundingCorpus.filter((g: any) => g.node_id === state.selectedNodeFilter)
      : state.groundingCorpus;

    if (groundingCountBadge) groundingCountBadge.textContent = String(filteredGrounding.length);

    if (col3GroundingEl) {
      col3GroundingEl.innerHTML = filteredGrounding
        .map(
          (g: any) => `
          <div class="p-3 rounded-[9px] bg-[#1B1E24] border border-white/10 hover:border-[#E5C158]/40 transition space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs font-semibold text-[#E5C158]">
                🏛️ ${escapeHtml(g.node_label || g.node_id)}
              </span>
              <span class="px-1.5 py-0.5 rounded bg-white/8 text-[9px] font-mono text-[#2DD4BF]">
                ${escapeHtml(g.source_type || 'WIKI_DUMP_D1')}
              </span>
            </div>
            <p class="text-[11px] text-[#E3E5E8] leading-relaxed">
              ${escapeHtml(g.verified_excerpt || '')}
            </p>
            <div class="pt-1 border-t border-white/6 flex flex-col gap-0.5 text-[10px] font-mono text-[#9AA0A6]">
              <span class="text-[#C4C7CE]">📖 ${escapeHtml(g.bibliographic_ref || '')}</span>
              <span class="text-[#2DD4BF]/80 truncate">${escapeHtml(g.r2_bucket_path || '')}</span>
            </div>
          </div>
        `
        )
        .join('');
    }
  }

  // --- Crear Nueva Tesis (+ Nueva Tesis de Inspiración) ---
  const btnToggleNewThesis = document.getElementById('btn-toggle-new-thesis-box');
  const newThesisBox = document.getElementById('new-thesis-form-box');
  const btnCreateNewThesis = document.getElementById('btn-create-new-thesis');

  btnToggleNewThesis?.addEventListener('click', () => {
    newThesisBox?.classList.toggle('hidden');
  });

  btnCreateNewThesis?.addEventListener('click', async () => {
    const titleInput = document.getElementById('new-thesis-title-input') as HTMLInputElement;
    const hypInput = document.getElementById('new-thesis-hypothesis-input') as HTMLTextAreaElement;
    const title = titleInput?.value.trim();
    if (!title) return alert('Ingresá un título para la nueva Tesina.');

    const res = await fetch('/api/bento-graph/rooms/tesinas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create-thesis',
        title,
        core_hypothesis: hypInput?.value.trim() || ''
      })
    });
    const data = await res.json();
    if (data?.ok && data.thesis_id) {
      if (titleInput) titleInput.value = '';
      if (hypInput) hypInput.value = '';
      newThesisBox?.classList.add('hidden');
      loadThesisState(data.thesis_id);
    }
  });

  // --- Modal de Ingesta de Hilo (#ING-XXXX) ---
  const modalIngest = document.getElementById('modal-ingest-thread') as HTMLDialogElement;
  const btnOpenIngestModal = document.getElementById('btn-open-ingest-thread-modal');
  const btnCloseIngestModal = document.getElementById('btn-close-ingest-thread-modal');
  const btnSubmitIngestThread = document.getElementById('btn-submit-ingest-thread') as HTMLButtonElement;
  const modalThesisSelect = document.getElementById('modal-thread-thesis-select') as HTMLSelectElement;
  const modalStatus = document.getElementById('modal-thread-status');

  function populateModalSelects() {
    if (!modalThesisSelect) return;
    modalThesisSelect.innerHTML = state.notebooks
      .map(
        (nb: any) =>
          `<option value="${nb.thesis_id}" ${nb.thesis_id === state.activeThesisId ? 'selected' : ''}>${escapeHtml(nb.title)}</option>`
      )
      .join('');
  }

  btnOpenIngestModal?.addEventListener('click', () => {
    populateModalSelects();
    modalIngest?.showModal();
  });

  btnCloseIngestModal?.addEventListener('click', () => {
    modalIngest?.close();
  });

  btnSubmitIngestThread?.addEventListener('click', async () => {
    const thesisId = modalThesisSelect?.value || state.activeThesisId;
    const sourceAi = (document.getElementById('modal-thread-source-ai') as HTMLSelectElement)?.value || 'CLAUDE';
    const stageTitle = (document.getElementById('modal-thread-stage-title') as HTMLInputElement)?.value.trim();
    const rawText = (document.getElementById('modal-thread-raw-text') as HTMLTextAreaElement)?.value.trim();

    if (!rawText) return alert('Pegá el texto del hilo de conversación.');

    btnSubmitIngestThread.disabled = true;
    const origLabel = btnSubmitIngestThread.textContent;
    btnSubmitIngestThread.textContent = '⏳ Extrayendo con Gemini Flash + R2 + D1...';
    if (modalStatus) {
      modalStatus.textContent = 'Guardando crudo en R2, extrayendo nodos/cruces IA y cruzando con node_grounding_corpus...';
      modalStatus.classList.remove('hidden');
    }

    try {
      const res = await fetch('/api/bento-graph/rooms/tesinas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'ingest-thread',
          thesis_id: thesisId,
          source_ai: sourceAi,
          stage_title: stageTitle,
          raw_text: rawText
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Error al ingestar hilo');

      if (modalStatus) {
        modalStatus.textContent = `✅ Creada ficha ${data.ing_code} (${data.nodes_added} nodos tocados y ${data.hydrated_grounding_count} fichas de Grounding D1/R2 hidratadas).`;
      }
      setTimeout(() => {
        modalIngest?.close();
        if (modalStatus) modalStatus.classList.add('hidden');
        (document.getElementById('modal-thread-raw-text') as HTMLTextAreaElement).value = '';
        loadThesisState(thesisId);
      }, 900);
    } catch (err: any) {
      if (modalStatus) modalStatus.textContent = `❌ ${err.message}`;
    } finally {
      btnSubmitIngestThread.disabled = false;
      btnSubmitIngestThread.textContent = origLabel;
    }
  });

  // --- Botón Maestro: ✨ Compilar Capítulo con Gemini Pro (Grounded) ---
  const btnCompilePro = document.getElementById('btn-compile-gemini-pro') as HTMLButtonElement;
  btnCompilePro?.addEventListener('click', async () => {
    const ingIds = Array.from(state.selectedIngIds);
    if (ingIds.length === 0) {
      return alert('Seleccioná al menos un hilo #ING en la Columna 1 para compilar.');
    }

    const origText = btnCompilePro.innerHTML;
    btnCompilePro.disabled = true;
    btnCompilePro.innerHTML = '<span>⏳ Compilando con Gemini Pro + Grounding D1/R2...</span>';
    showBanner('✨ Ejecutando Prompt Maestro de Fase 2 (Redactor Jefe): cruzando hilos #ING + Aristas + Grounding Privado D1/R2...');

    try {
      const res = await fetch('/api/bento-graph/rooms/tesinas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'compile-chapter',
          thesis_id: state.activeThesisId,
          ing_ids: ingIds
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Error al compilar capítulo');

      state.compiledChapters.unshift(data.chapter);
      state.activeCompiledChapter = data.chapter;
      renderColumn1();
      renderCompiledChapterView();
      switchCenterTab('compiled');
      showBanner(`✅ Capítulo compilado con éxito: "${data.chapter.title}"`, 4000);
    } catch (err: any) {
      showBanner(`❌ ${err.message}`, 6000);
    } finally {
      btnCompilePro.disabled = false;
      btnCompilePro.innerHTML = origText;
    }
  });

  // --- Copiar y Descargar Capítulo Compilado ---
  document.getElementById('btn-copy-compiled-md')?.addEventListener('click', () => {
    const md = state.activeCompiledChapter?.compiled_prose_markdown || '';
    if (!md) return;
    navigator.clipboard.writeText(md);
    showBanner('📋 Markdown con aparato crítico copiado al portapapeles.', 3000);
  });

  document.getElementById('btn-download-compiled-doc')?.addEventListener('click', () => {
    const chap = state.activeCompiledChapter;
    if (!chap?.compiled_prose_markdown) return;
    const blob = new Blob([chap.compiled_prose_markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${chap.chapter_id || 'capitulo-tgp'}.md`;
    a.click();
    URL.revokeObjectURL(url);
  });

  loadThesisState();
}

