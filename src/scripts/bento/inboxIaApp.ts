// src/scripts/bento/inboxIaApp.ts
import { parseGeohistoricalFile, type CleanGeoPoint } from '../../utils/fileParsers';

export function initInboxIaV4() {
  const modal = document.getElementById('bento-inbox-ia-modal') as HTMLDialogElement;
  const btnOpen = document.getElementById('btn-open-inbox-ia');
  const btnClose = document.getElementById('btn-close-inbox-ia');

  if (!modal) return;

  // --- Navegación de Pestañas (Rooms) ---
  const tabBtns = document.querySelectorAll<HTMLButtonElement>('.inbox-tab-btn');
  const tabPanels = document.querySelectorAll<HTMLElement>('.inbox-tab-panel');

  function switchTab(targetId: string) {
    tabBtns.forEach((b) => {
      const isTarget = b.getAttribute('data-inbox-tab') === targetId;
      b.classList.toggle('border-[#A8C7FA]', isTarget);
      b.classList.toggle('bg-[#1E2024]', isTarget);
      b.classList.toggle('text-[#A8C7FA]', isTarget);
      b.classList.toggle('border-transparent', !isTarget);
      b.classList.toggle('text-[#9AA0A6]', !isTarget);
    });
    tabPanels.forEach((p) => {
      const isTarget = p.id === targetId;
      p.classList.toggle('hidden', !isTarget);
      p.classList.toggle('flex', isTarget);
    });
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-inbox-tab');
      if (target) switchTab(target);
    });
  });

  // --- Cargar catálogo actualizado de la Bodega TGP ---
  const bodegaSelect = document.getElementById('distiller-bodega-select') as HTMLSelectElement;

  async function refreshBodegaCatalog(selectIdAfter?: string) {
    if (!bodegaSelect) return;
    try {
      const res = await fetch('/api/bento-graph/rooms/bodega');
      if (!res.ok) return;
      const data = await res.json();
      if (data?.ok && Array.isArray(data.datasets) && data.datasets.length > 0) {
        bodegaSelect.innerHTML = '';
        const dlOpt = document.createElement('option');
        dlOpt.value = '__datalake_fts5__';
        dlOpt.textContent = '⚡ Data Lake D1 FTS5 (historical_entities + entities_fts) — Etimologías Maya / Griego + Taxonomía Nativa';
        bodegaSelect.appendChild(dlOpt);

        for (const ds of data.datasets) {
          const opt = document.createElement('option');
          opt.value = ds.id;
          opt.textContent = `${ds.title} — ${ds.total_points || 0} sitios (${(ds.source_type || 'kmz').toUpperCase()})`;
          bodegaSelect.appendChild(opt);
        }
        const upOpt = document.createElement('option');
        upOpt.value = '__upload__';
        upOpt.textContent = '📂 Subir un archivo nuevo (.KMZ, .KML, .CSV o .GeoJSON) desde mi equipo...';
        bodegaSelect.appendChild(upOpt);

        if (selectIdAfter) {
          bodegaSelect.value = selectIdAfter;
        }
      }
    } catch {}
  }

  btnOpen?.addEventListener('click', () => {
    modal?.showModal();
    refreshBodegaCatalog();
  });

  btnClose?.addEventListener('click', () => {
    modal?.close();
  });

  // =========================================================================
  // PESTAÑA 1: FLUJO CLÁSICO DE LINAJES (100% INTACTO + PRESET CIVILIZACIÓN MADRE)
  // =========================================================================
  const btnSubmitClassic = document.getElementById('btn-submit-inbox-ia') as HTMLButtonElement;
  const statusMsgClassic = document.getElementById('inbox-status-msg');
  const btnLoadCivilizacionMadre = document.getElementById('btn-load-preset-civilizacion-madre');

  btnLoadCivilizacionMadre?.addEventListener('click', () => {
    const titleInput = document.getElementById('inbox-hub-title') as HTMLInputElement;
    const rawTextarea = document.getElementById('inbox-raw-text') as HTMLTextAreaElement;
    if (titleInput) {
      titleInput.value = 'Hacia la Civilización Madre: De Babel a la Atlántida (1462–1882)';
    }
    if (rawTextarea) {
      rawTextarea.value = `Hacia la Civilización Madre: De Babel a la Atlántida (1462–1882):
- Al-Maqrizi (1462, El Cairo): Compila en Al-Khitat la tradición árabe de Surid ibn Salhouk e Idris/Hermes edificando las pirámides para preservar la ciencia antes del Diluvio (Línea Hermética Árabe).
- Annio de Viterbo (1498, Viterbo): Publica Antiquitates (Pseudo-Beroso), conectando a Noé y sus hijos con las monarquías europeas (Línea Bíblica).
- Gonzalo Fernández de Oviedo (1535, Santo Domingo): Historia general y natural de las Indias, debate colombino sobre las Hespérides y Atlántida en América.
- José de Acosta (1590, Lima): Historia natural y moral de las Indias; refuta el difusionismo atlante y propone el paso terrestre por estrecho septentrional (Autoctonía / Contralínea).
- Gregorio García (1607, Madrid): Origen de los indios de el Nuevo Mundo; sistematiza las 11 hipótesis (tribus perdidas, fenicios, atlantes) y cita a Oviedo y Acosta.
- Menasseh ben Israel (1650, Ámsterdam): Esperança de Israel; sostiene que los indígenas americanos descienden de las Diez Tribus Perdidas de Israel (Línea Mesiánica).
- Athanasius Kircher (1652, Roma): Oedipus Aegyptiacus y China Illustrata; gran trasbordo que sintetiza hermetismo, genealogía noájida y difusión egipcia hacia China y América.
- Olof Rudbeck (1679, Upsala): Atlantica; traslada la cuna post-diluviana al norte hiperbóreo identificando Suecia con la Atlántida de Platón (Línea Nórdica).
- Joseph-François Lafitau (1724, Quebec): Moeurs des sauvages américains; etnografía comparada entre iroqueses y pueblos antiguos bajo tronco difusionista (influye tras Kircher).
- Antoine Court de Gébelin (1773, París): Le Monde primitif; alegoría de una civilización primitiva de alta cultura cuyo lenguaje simbólico sobrevive en mitos y el Tarot.
- Jean-Sylvain Bailly (1775, París): Lettres sur l'origine des sciences et sur l'Atlantide de Platon; segundo gran trasbordo: seculariza la tesis proponiendo un pueblo astronómico prehistórico en Asia boreal / Atlántida.
- Francisco Javier Clavijero (1780, Bolonia): Historia antigua de México; defiende la autonomía civilizatoria mesoamericana y refuta a Court de Gébelin y Bailly.
- William Jones (1786, Calcuta): Discurso sobre la familia indoeuropea (Sánscrito, Griego, Latín) desde la Asiatic Society de Bengala (Línea Lingüística).
- Charles-François Dupuis (1795, París): Origine de tous les cultes; sistematiza el origen astronómico zodiacal único de todas las religiones antiguas siguiendo a Bailly.
- Friedrich Schlegel (1808, Heidelberg): Über die Sprache und Weisheit der Indier; consolida la primacía espiritual y lingüística de la India a partir de William Jones.
- Lord Kingsborough (1831, Dublín): Antiquities of Mexico; financia la edición monumental de códices mayas y mexicas para probar el origen hebreo de Mesoamérica siguiendo a Menasseh ben Israel.
- Godfrey Higgins (1836, Londres): Anacalypsis; tercer gran trasbordo que fusiona a Bailly, Dupuis, Jones y Kircher en una nación primordial pre-diluviana común.
- Charles-Étienne Brasseur de Bourbourg (1861, París): Traduce el Popol Vuh y el Manuscrito Troano intentando vincular la catástrofe maya con la Atlántida.
- Helena Blavatsky (1877, Nueva York): Isis Unveiled; sintetiza a Godfrey Higgins, Bailly y el orientalismo romántico en la doctrina esotérica de las razas raíz atlantes.
- Ignatius Donnelly (1882, Nueva York): Atlantis: The Antediluvian World; terminal secular que sintetiza a Brasseur de Bourbourg, Bailly y Kircher en el canon moderno de la Atlántida como Civilización Madre.`;
    }
    if (statusMsgClassic) {
      statusMsgClassic.textContent = '✨ Tesis "Hacia la Civilización Madre (1462–1882)" cargada (20 estaciones globales y 6 líneas). Presioná Ingestar o revisá el Universo ya activo en el lienzo.';
      statusMsgClassic.classList.remove('hidden');
    }
  });

  btnSubmitClassic?.addEventListener('click', async () => {
    const hubTitle = (document.getElementById('inbox-hub-title') as HTMLInputElement)?.value.trim();
    const rawText = (document.getElementById('inbox-raw-text') as HTMLTextAreaElement)?.value.trim();

    if (!rawText) return alert('Por favor pegá un texto o redactá un tema genealógico.');

    const origText = btnSubmitClassic.innerHTML;
    btnSubmitClassic.innerHTML = '<span>⏳ Ingestando con Gemini Flash + Wikimedia...</span>';
    btnSubmitClassic.disabled = true;

    if (statusMsgClassic) {
      statusMsgClassic.textContent = 'Procesando ontología, buscando imágenes 1=1 y transmutando a R2...';
      statusMsgClassic.classList.remove('hidden');
    }

    try {
      const res = await fetch('/api/bento-graph/inbox-ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hub_title: hubTitle || 'Escuela Histórica',
          text: rawText
        })
      });

      const textResponse = await res.text();
      let data: any = {};
      try {
        data = JSON.parse(textResponse);
      } catch {
        throw new Error(`El servidor respondió status ${res.status}: ${textResponse.slice(0, 150) || 'Sin respuesta'}`);
      }
      if (res.ok && data.ok) {
        let ingSuffix = '';
        const syncTesina = (document.getElementById('inbox-sync-tesina-check') as HTMLInputElement)?.checked;
        if (syncTesina) {
          const selThesis = (document.getElementById('inbox-thesis-select') as HTMLSelectElement)?.value || 'tesis-01-civilizacion-madre';
          const selSourceAi = (document.getElementById('inbox-source-ai-select') as HTMLSelectElement)?.value || 'CLAUDE';
          try {
            const tRes = await fetch('/api/bento-graph/rooms/tesinas', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'ingest-thread',
                thesis_id: selThesis === '__new__' ? '' : selThesis,
                new_thesis_title: selThesis === '__new__' ? (hubTitle || 'Nueva Tesina TGP') : '',
                source_ai: selSourceAi,
                stage_title: hubTitle || 'Tramo Ingerido',
                raw_text: rawText
              })
            });
            const tData = await tRes.json();
            if (tData?.ok && tData.ing_code) {
              ingSuffix = ` + Ficha ${tData.ing_code} guardada en Atelier de Tesinas (R2 + Grounding D1)`;
            }
          } catch {}
        }

        if (statusMsgClassic) {
          statusMsgClassic.textContent = `✅ Ingestados ${data.count} nodos y ${data.createdEdges?.length || 0} relaciones en '${data.hub?.title}'${ingSuffix}. Recargando lienzo...`;
        }
        setTimeout(() => {
          modal?.close();
          window.location.reload();
        }, 1400);
      } else {
        throw new Error(data.error || 'Error al ingestar');
      }
    } catch (err: any) {
      if (statusMsgClassic) {
        statusMsgClassic.textContent = `❌ ${err.message}`;
      }
    } finally {
      btnSubmitClassic.innerHTML = origText;
      btnSubmitClassic.disabled = false;
    }
  });

  // =========================================================================
  // PESTAÑA 2: DESTILADOR KMZ / CSV + BODEGA PERSISTENTE TGP
  // =========================================================================
  let uploadedParsedPoints: CleanGeoPoint[] = [];
  let uploadedSourceType = 'kmz';
  let uploadedDatasetTitle = '';

  const fileInput = document.getElementById('distiller-file-input') as HTMLInputElement;
  const fileSummary = document.getElementById('distiller-file-summary');
  const distillerHubTitle = document.getElementById('distiller-hub-title') as HTMLInputElement;
  const distillerMaxNodes = document.getElementById('distiller-max-nodes') as HTMLInputElement;
  const distillerSniperPrompt = document.getElementById('distiller-sniper-prompt') as HTMLTextAreaElement;
  const saveBodegaCheck = document.getElementById('distiller-save-bodega-check') as HTMLInputElement;
  const distillerStatus = document.getElementById('distiller-status-msg');
  const btnSubmitDistiller = document.getElementById('btn-submit-distiller') as HTMLButtonElement;
  const btnPreviewFts5 = document.getElementById('btn-preview-fts5') as HTMLButtonElement;
  const fts5PreviewBox = document.getElementById('datalake-fts5-preview');

  async function previewDatalakeFts5() {
    if (!fts5PreviewBox) return;
    const q = distillerSniperPrompt?.value.trim() || '';
    const limit = Number(distillerMaxNodes?.value || 10);
    fts5PreviewBox.innerHTML = '<div class="text-[11px] text-[#81C995]">⏳ Consultando índice SQLite FTS5 en Cloudflare D1...</div>';
    fts5PreviewBox.classList.remove('hidden');

    try {
      const res = await fetch('/api/bento-graph/rooms/datalake-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'search',
          q,
          limit
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Error FTS5');

      const items = data.entities || [];
      const headerHtml = `
        <div class="flex items-center justify-between text-[11px] border-b border-white/10 pb-1.5">
          <span class="text-[#81C995] font-medium">⚡ D1 FTS5: ${items.length} entidades encontradas en <strong>${data.query_ms} ms</strong></span>
          <span class="text-[#9AA0A6] text-[10px]">100% Toponimia &amp; Taxonomía Nativa Preservada</span>
        </div>
      `;

      const cardsHtml = items
        .map((ent: any) => {
          const nativeList = (ent.native_and_attested_names || []).join(' · ');
          const tagsList = (ent.native_tags || []).slice(0, 5).join(', ');
          const years =
            ent.min_year !== null && ent.max_year !== null ? `${ent.min_year} a ${ent.max_year}` : '';
          return `
            <div class="p-2 rounded-[7px] bg-[#1C2026] border border-white/[0.07] space-y-1">
              <div class="flex items-center justify-between gap-2">
                <div class="text-xs font-medium text-white">
                  📍 ${ent.canonical_name}
                  <span class="text-[10px] text-[#FDD663] ml-1">[${ent.id}]</span>
                </div>
                <button
                  type="button"
                  data-deep-id="${ent.id}"
                  class="btn-inspect-deep px-2 py-0.5 rounded bg-white/6 hover:bg-white/15 text-[10px] text-[#A8C7FA] cursor-pointer"
                >
                  🔍 Ficha Profunda
                </button>
              </div>
              <div class="text-[11px] text-[#81C995]">🗣️ <strong>Topónimos / Etimología Nativa:</strong> ${nativeList}</div>
              <div class="text-[10px] text-[#9AA0A6]">🏷️ <strong>Tags Nativos:</strong> ${tagsList} ${years ? `· ⏳ ${years}` : ''}</div>
            </div>
          `;
        })
        .join('');

      fts5PreviewBox.innerHTML = headerHtml + `<div class="space-y-1.5 pt-1">${cardsHtml}</div>`;

      fts5PreviewBox.querySelectorAll<HTMLButtonElement>('.btn-inspect-deep').forEach((b) => {
        b.addEventListener('click', async () => {
          const id = b.getAttribute('data-deep-id');
          if (!id) return;
          b.textContent = '⏳ Cargando...';
          try {
            const dRes = await fetch(`/api/bento-graph/entity-deep?id=${encodeURIComponent(id)}`);
            const dData = await dRes.json();
            if (dData?.ok && dData.entity) {
              const srcs = (dData.entity.external_uris?.primary_sources || []).join(' | ');
              alert(
                `🏛️ ${dData.entity.canonical_name} (${dData.entity.id})\n\n` +
                  `🗣️ Toponimia Nativa:\n${(dData.entity.native_and_attested_names || []).join('\n')}\n\n` +
                  `📜 Fuentes Primarias:\n${srcs || 'Catálogo nativo'}\n\n` +
                  `📖 Descripción Limpia:\n${dData.entity.summary_clean}`
              );
            }
          } catch {}
          b.textContent = '🔍 Ficha Profunda';
        });
      });
    } catch (err: any) {
      fts5PreviewBox.innerHTML = `<div class="text-[11px] text-red-400">❌ ${err.message}</div>`;
    }
  }

  btnPreviewFts5?.addEventListener('click', () => {
    previewDatalakeFts5();
  });

  // Presets de prueba (Maya Posclásico, Maya Clásico, Helenístico)
  document.querySelectorAll<HTMLButtonElement>('.distiller-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const bId = btn.getAttribute('data-preset-bodega') || '__datalake_fts5__';
      const title = btn.getAttribute('data-preset-title') || '';
      const sniper = btn.getAttribute('data-preset-sniper') || '';
      const maxN = btn.getAttribute('data-preset-max') || '7';

      if (bodegaSelect) bodegaSelect.value = bId;
      if (distillerHubTitle) distillerHubTitle.value = title;
      if (distillerSniperPrompt) distillerSniperPrompt.value = sniper;
      if (distillerMaxNodes) distillerMaxNodes.value = maxN;
      uploadedParsedPoints = [];
      if (fileSummary) fileSummary.classList.add('hidden');
      if (bId === '__datalake_fts5__') {
        previewDatalakeFts5();
      }
    });
  });

  // Parseo en el navegador al subir un archivo .KMZ / .KML / .CSV / .GeoJSON
  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;

    if (fileSummary) {
      fileSummary.textContent = `⏳ Descomprimiendo y limpiando "${file.name}" en el navegador...`;
      fileSummary.classList.remove('hidden');
    }

    try {
      const parsed = await parseGeohistoricalFile(file);
      uploadedParsedPoints = parsed.points;
      uploadedSourceType = parsed.sourceType;
      uploadedDatasetTitle = parsed.title;

      if (bodegaSelect) bodegaSelect.value = '__upload__';
      if (distillerHubTitle && (!distillerHubTitle.value || distillerHubTitle.value.includes('Mayapán'))) {
        distillerHubTitle.value = `${parsed.title} (Subgrafo Destilado)`;
      }

      if (fileSummary) {
        fileSummary.textContent = `✅ Archivo limpio: ${parsed.totalPoints} sitios con coordenadas GPS válidas extraídos de "${file.name}". Etiquetas detectadas: ${
          parsed.sampleTags.slice(0, 6).join(', ') || 'coordenadas puras'
        }.`;
      }
    } catch (err: any) {
      if (fileSummary) {
        fileSummary.textContent = `❌ Error al leer archivo: ${err.message}`;
      }
    }
  });

  btnSubmitDistiller?.addEventListener('click', async () => {
    const selectedBodega = bodegaSelect?.value || 'bodega-mayagis-mesoamerica';
    const hubTitle = distillerHubTitle?.value.trim() || 'Subgrafo Geohistórico';
    const sniperPrompt = distillerSniperPrompt?.value.trim() || '';
    const maxNodes = Number(distillerMaxNodes?.value || 8);
    const saveToBodega = Boolean(saveBodegaCheck?.checked);

    const isUsingUpload = selectedBodega === '__upload__' || uploadedParsedPoints.length > 0;
    if (isUsingUpload && uploadedParsedPoints.length === 0) {
      return alert('Por favor seleccioná un archivo .KMZ, .KML, .CSV o .GeoJSON o elegí un dataset de la Bodega TGP.');
    }

    const origText = btnSubmitDistiller.innerHTML;
    btnSubmitDistiller.innerHTML = '<span>⏳ Destilando sitios 1:1 + fotos R2...</span>';
    btnSubmitDistiller.disabled = true;

    if (distillerStatus) {
      distillerStatus.textContent =
        'Ejecutando Filtro Francotirador, sintetizando relaciones ponderadas y transmutando fotos 1=1 en paralelo...';
      distillerStatus.classList.remove('hidden');
    }

    try {
      const isDatalakeFts5 = selectedBodega === '__datalake_fts5__' && !isUsingUpload;
      const endpointUrl = isDatalakeFts5
        ? '/api/bento-graph/rooms/datalake-search'
        : '/api/bento-graph/rooms/file-distiller';

      const payload = isDatalakeFts5
        ? {
            action: 'materialize',
            hub_title: hubTitle,
            q: sniperPrompt,
            limit: maxNodes
          }
        : {
            hub_title: hubTitle,
            sniper_prompt: sniperPrompt,
            max_nodes: maxNodes,
            bodega_id: isUsingUpload ? '' : selectedBodega,
            points: isUsingUpload ? uploadedParsedPoints : [],
            save_to_bodega: isUsingUpload && saveToBodega,
            dataset_title: uploadedDatasetTitle || hubTitle,
            source_type: uploadedSourceType
          };

      const res = await fetch(endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (res.ok && data.ok) {
        if (distillerStatus) {
          distillerStatus.textContent = `✅ ¡Destilado exitoso! Creado Hub "${data.hub?.title}" con ${data.count} sitios georreferenciados 1:1 y ${data.createdEdges?.length || 0} conexiones. Recargando lienzo...`;
        }
        setTimeout(() => {
          modal?.close();
          window.location.reload();
        }, 1200);
      } else {
        throw new Error(data.error || 'Error al destilar dataset');
      }
    } catch (err: any) {
      if (distillerStatus) {
        distillerStatus.textContent = `❌ ${err.message}`;
      }
    } finally {
      btnSubmitDistiller.innerHTML = origText;
      btnSubmitDistiller.disabled = false;
    }
  });

  // =========================================================================
  // PESTAÑA 3: CAZADOR DE REPOSITORIOS & WIKIDATA SPARQL EN VIVO
  // =========================================================================
  const hunterInput = document.getElementById('hunter-query-input') as HTMLInputElement;
  const btnRunHunter = document.getElementById('btn-run-hunter') as HTMLButtonElement;
  const hunterStatus = document.getElementById('hunter-status-msg');
  const hunterResults = document.getElementById('hunter-results-container');

  let lastSparqlPoints: any[] = [];
  let lastSparqlTitle = '';

  async function executeHunterSearch(q: string) {
    if (!q.trim()) return;
    const origText = btnRunHunter.innerHTML;
    btnRunHunter.innerHTML = '⏳ Consultando SPARQL + GitHub...';
    btnRunHunter.disabled = true;

    if (hunterStatus) {
      hunterStatus.textContent = `Consultando en paralelo Wikidata SPARQL (P625 + P18), GitHub API y HuggingFace para "${q}"...`;
      hunterStatus.classList.remove('hidden');
    }

    try {
      const res = await fetch('/api/bento-graph/rooms/repo-hunter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Error en búsqueda de repositorios');
      }

      lastSparqlPoints = data.sparqlPreview?.points || [];
      lastSparqlTitle = data.sparqlPreview?.title || `Wikidata SPARQL · ${q}`;

      if (hunterStatus) {
        hunterStatus.textContent = `✅ Encontrados ${lastSparqlPoints.length} sitios georreferenciados en vivo en Wikidata SPARQL, ${
          data.academicCatalogs?.length || 0
        } catálogos académicos y ${data.githubRepos?.length || 0} repositorios en GitHub.`;
      }

      if (hunterResults) {
        const sparqlSampleHtml = lastSparqlPoints
          .slice(0, 8)
          .map(
            (p: any) =>
              `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/6 text-[11px] text-[#E3E5E8]">📍 ${p.name} <span class="text-[#81C995]">(${p.lat.toFixed(2)}, ${p.lng.toFixed(2)})</span></span>`
          )
          .join(' ');

        const catalogsHtml = (data.academicCatalogs || [])
          .map(
            (cat: any) => `
            <div class="p-3 rounded-lg bg-[#181A1E] border border-white/10 flex items-start justify-between gap-3">
              <div>
                <div class="text-xs font-medium text-white">${cat.title}</div>
                <div class="text-[11px] text-[#9AA0A6] mt-0.5">${cat.description}</div>
                <div class="text-[10px] text-[#FDD663] mt-1">Formato: ${cat.format} · ★ ${cat.stars}</div>
              </div>
              <div class="flex flex-col gap-1.5 shrink-0">
                ${
                  cat.bodega_id
                    ? `<button type="button" data-use-bodega="${cat.bodega_id}" class="btn-hunter-use-bodega px-2.5 py-1 rounded bg-[#FDD663]/20 hover:bg-[#FDD663]/30 border border-[#FDD663]/40 text-[#FDD663] text-[11px] cursor-pointer">Usar en Destilador ➔</button>`
                    : ''
                }
                <a href="${cat.url}" target="_blank" rel="noopener" class="px-2.5 py-1 rounded bg-white/6 hover:bg-white/10 text-center text-[11px] text-[#A8C7FA]">Abrir Catálogo ↗</a>
              </div>
            </div>`
          )
          .join('');

        const githubHtml = (data.githubRepos || [])
          .map(
            (r: any) => `
            <div class="p-2.5 rounded-lg bg-[#181A1E] border border-white/[0.07] flex items-center justify-between gap-3">
              <div>
                <div class="text-xs font-medium text-[#A8C7FA]">📦 ${r.name} <span class="text-[#FDD663] text-[11px]">★ ${r.stars}</span></div>
                <div class="text-[11px] text-[#9AA0A6] line-clamp-1">${r.description}</div>
              </div>
              <a href="${r.url}" target="_blank" rel="noopener" class="px-2.5 py-1 rounded bg-white/6 hover:bg-white/10 text-[11px] text-white shrink-0">GitHub ↗</a>
            </div>`
          )
          .join('');

        hunterResults.innerHTML = `
          <!-- TARJETA 1: WIKIDATA SPARQL EN VIVO -->
          <div class="p-3.5 rounded-[10px] bg-[#14231A] border border-[#81C995]/40 space-y-2.5">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div class="text-xs font-semibold text-[#81C995]">⚡ ${lastSparqlTitle}</div>
                <div class="text-[11px] text-[#C4C7CE]">${lastSparqlPoints.length} sitios extraídos en vivo con coordenadas <code class="text-[#81C995]">wdt:P625</code> e imagen <code class="text-[#81C995]">wdt:P18</code></div>
              </div>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  id="btn-sparql-save-bodega"
                  class="px-3 py-1.5 rounded-[7px] bg-[#FDD663]/20 hover:bg-[#FDD663]/30 border border-[#FDD663]/40 text-[#FDD663] text-[11px] font-medium cursor-pointer transition"
                >
                  💾 Guardar en Bodega TGP
                </button>
                <button
                  type="button"
                  id="btn-sparql-inject-graph"
                  class="px-3 py-1.5 rounded-[7px] bg-[#81C995] hover:bg-[#9AD6AA] text-[#072711] text-[11px] font-semibold cursor-pointer transition"
                >
                  ⚡ Inyectar directo al Grafo D1 (1-Clic)
                </button>
              </div>
            </div>
            <div class="flex flex-wrap gap-1.5 pt-1">
              ${sparqlSampleHtml || '<span class="text-[11px] text-[#9AA0A6]">Sin puntos directos en SPARQL; usá los catálogos pre-cargados debajo.</span>'}
            </div>
          </div>

          <!-- TARJETA 2: CATÁLOGOS ACADÉMICOS CURADOS -->
          <div class="space-y-2">
            <div class="text-[11px] uppercase tracking-wider text-[#9AA0A6]">🏛️ Catálogos Geohistóricos Curados (Pleiades / ToposText / MayaGIS)</div>
            ${catalogsHtml}
          </div>

          <!-- TARJETA 3: REPOSITORIOS GITHUB -->
          ${
            githubHtml
              ? `<div class="space-y-1.5">
                  <div class="text-[11px] uppercase tracking-wider text-[#9AA0A6]">🐙 Repositorios en GitHub (Ordenados por ★ Estrellas)</div>
                  ${githubHtml}
                </div>`
              : ''
          }
        `;

        // Conectar botones "Usar en Destilador ➔"
        hunterResults.querySelectorAll<HTMLButtonElement>('.btn-hunter-use-bodega').forEach((b) => {
          b.addEventListener('click', () => {
            const bId = b.getAttribute('data-use-bodega') || 'bodega-mayagis-mesoamerica';
            if (bodegaSelect) bodegaSelect.value = bId;
            switchTab('tab-distiller');
          });
        });

        // Conectar botón "💾 Guardar en Bodega TGP"
        const btnSaveSparql = document.getElementById('btn-sparql-save-bodega') as HTMLButtonElement;
        btnSaveSparql?.addEventListener('click', async () => {
          if (lastSparqlPoints.length === 0) return alert('No hay puntos SPARQL para guardar.');
          btnSaveSparql.textContent = '⏳ Guardando...';
          btnSaveSparql.disabled = true;
          try {
            const sRes = await fetch('/api/bento-graph/rooms/bodega', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                title: lastSparqlTitle,
                source_type: 'sparql',
                points: lastSparqlPoints
              })
            });
            const sData = await sRes.json();
            if (sData?.ok && sData.saved?.id) {
              await refreshBodegaCatalog(sData.saved.id);
              btnSaveSparql.textContent = '✅ Guardado en Bodega';
            }
          } catch {
            btnSaveSparql.textContent = '❌ Error';
          }
        });

        // Conectar botón "⚡ Inyectar directo al Grafo D1 (1-Clic)"
        const btnInjectSparql = document.getElementById('btn-sparql-inject-graph') as HTMLButtonElement;
        btnInjectSparql?.addEventListener('click', async () => {
          if (lastSparqlPoints.length === 0) return alert('No hay puntos SPARQL para inyectar.');
          btnInjectSparql.textContent = '⏳ Inyectando al Grafo + R2...';
          btnInjectSparql.disabled = true;
          try {
            const dRes = await fetch('/api/bento-graph/rooms/file-distiller', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                hub_title: lastSparqlTitle,
                sniper_prompt: q,
                max_nodes: 10,
                points: lastSparqlPoints.slice(0, 12),
                save_to_bodega: true,
                dataset_title: lastSparqlTitle,
                source_type: 'sparql'
              })
            });
            const dData = await dRes.json();
            if (dData?.ok) {
              btnInjectSparql.textContent = `✅ Creado (${dData.count} sitios)`;
              setTimeout(() => {
                modal?.close();
                window.location.reload();
              }, 1100);
            }
          } catch {
            btnInjectSparql.textContent = '❌ Error al inyectar';
            btnInjectSparql.disabled = false;
          }
        });
      }
    } catch (err: any) {
      if (hunterStatus) {
        hunterStatus.textContent = `❌ ${err.message}`;
      }
    } finally {
      btnRunHunter.innerHTML = origText;
      btnRunHunter.disabled = false;
    }
  }

  btnRunHunter?.addEventListener('click', () => {
    executeHunterSearch(hunterInput?.value || 'Ciudades Mayas');
  });

  document.querySelectorAll<HTMLButtonElement>('.hunter-preset-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const preset = chip.getAttribute('data-hunter-preset') || 'Ciudades Mayas';
      if (hunterInput) hunterInput.value = preset;
      executeHunterSearch(preset);
    });
  });
}

