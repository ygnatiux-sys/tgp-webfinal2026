/**
 * src/scripts/laboratorio/ontologiaApp.ts
 * Controlador del Laboratorio Ontológico y Visualizador Force-Graph 2D
 * Google Pixel Latest (Oct 2026 Material You Expressive Dark)
 */
import defaultSeedGraph from '../../data/tgp-ontology.json';

declare const ForceGraph: any;

export function getColorForGroup(group: string, type?: string): string {
  if (type === 'CONTINENTE' || group === 'Continente') return '#dfbe82'; // Champagne Sand
  if (type === 'GEORREFERENCIA' || group === 'Georreferencia') return '#a8dab5'; // Mint Sage
  if (type === 'EDICION_REVISTA' || group === 'Edición Revista') return '#ffb77b'; // Peach Amber
  if (type === 'ENSAYO_HEMEROTECA' || group === 'Hemeroteca') return '#a8c7fa'; // Ice Blue
  if (type === 'ENSAYO_CINEMATICO' || group === 'Cinemático') return '#d0bcff'; // Soft Lilac
  if (type === 'ENSAYO_ALTERNATIVE' || group === 'Alternative') return '#f2b8b5'; // Soft Coral
  if (type === 'ARQUETIPO' || group === 'Arquetipo') return '#fcd34d'; // Warm Honey
  if (group === 'Category') return '#dfbe82';
  if (group === 'KG') return '#a8dab5';
  return '#a8c7fa';
}

export function initOntologiaApp(customGraph?: any) {
  const defaultGraph = customGraph || defaultSeedGraph;
  const STORAGE_KEY_GRAPH = 'tgp_global_ontology_v3';
  const STORAGE_KEY_CYPHER = 'tgp_global_cypher_v3';

  let savedGraph = localStorage.getItem(STORAGE_KEY_GRAPH);
  let graphData: any;
  let cypherHistory: string[];

  if (savedGraph) {
    try {
      graphData = JSON.parse(savedGraph);
      cypherHistory = JSON.parse(localStorage.getItem(STORAGE_KEY_CYPHER) || '[]');
    } catch {
      graphData = defaultGraph;
      cypherHistory = defaultGraph.cypherStatements || [];
    }
  } else {
    graphData = defaultGraph;
    cypherHistory = defaultGraph.cypherStatements || [];
    localStorage.setItem(STORAGE_KEY_GRAPH, JSON.stringify(graphData));
    localStorage.setItem(STORAGE_KEY_CYPHER, JSON.stringify(cypherHistory));
  }

  const container = document.getElementById('graph-container');
  const nodeCountEl = document.getElementById('node-count');
  const linkCountEl = document.getElementById('link-count');
  const cypherOutput = document.getElementById('cypher-output') as HTMLTextAreaElement | null;
  const inputQuery = document.getElementById('input-query') as HTMLInputElement | null;
  const btnExtract = document.getElementById('btn-extract') as HTMLButtonElement | null;
  const statusText = document.getElementById('status-text');

  const detailCard = document.getElementById('selected-node-box');
  const cardTag = document.getElementById('card-tag');
  const cardTitle = document.getElementById('card-title');
  const cardDek = document.getElementById('card-dek');
  const cardUrl = document.getElementById('card-url') as HTMLAnchorElement | null;
  const actionFeedbackMsg = document.getElementById('action-feedback-msg');

  // Botones de Acción del Ecosistema
  const btnActionD1 = document.getElementById('btn-action-d1');
  const btnActionTesinas = document.getElementById('btn-action-tesinas');
  const btnActionGeo = document.getElementById('btn-action-geo');
  const btnActionDraft = document.getElementById('btn-action-draft');

  let Graph: any = null;
  let hoverNode: any = null;
  let currentNode: any = null;
  let resize: (() => void) | null = null;

  const workspaceEl = document.getElementById('workspace');
  const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
  const btnCloseSidebar = document.getElementById('btn-close-sidebar');
  const btnFloatingOpen = document.getElementById('btn-floating-open');

  function toggleSidebar(open?: boolean) {
    if (!workspaceEl) return;
    const isCurrentlyCollapsed = workspaceEl.classList.contains('sidebar-collapsed');
    const shouldCollapse = open !== undefined ? !open : !isCurrentlyCollapsed;

    if (shouldCollapse) {
      workspaceEl.classList.add('sidebar-collapsed');
      if (btnToggleSidebar) btnToggleSidebar.innerHTML = '◨ Abrir Consola';
    } else {
      workspaceEl.classList.remove('sidebar-collapsed');
      if (btnToggleSidebar) btnToggleSidebar.innerHTML = '◨ Consola';
    }

    setTimeout(() => {
      if (resize) resize();
    }, 310);
  }

  btnToggleSidebar?.addEventListener('click', () => toggleSidebar());
  btnCloseSidebar?.addEventListener('click', () => toggleSidebar(false));
  btnFloatingOpen?.addEventListener('click', () => toggleSidebar(true));

  function showActionFeedback(msg: string, isError = false) {
    if (!actionFeedbackMsg) return;
    actionFeedbackMsg.style.display = 'block';
    actionFeedbackMsg.style.borderColor = isError ? 'rgba(242, 184, 181, 0.4)' : 'rgba(168, 218, 181, 0.35)';
    actionFeedbackMsg.style.color = isError ? '#f2b8b5' : '#a8dab5';
    actionFeedbackMsg.style.background = isError ? 'rgba(242, 184, 181, 0.12)' : 'rgba(168, 218, 181, 0.12)';
    actionFeedbackMsg.textContent = msg;
  }

  function showNodeDetails(node: any) {
    if (!node || !detailCard || !cardTitle || !cardDek || !cardTag) return;
    currentNode = node;

    if (workspaceEl && workspaceEl.classList.contains('sidebar-collapsed')) {
      toggleSidebar(true);
    }
    detailCard.classList.add('active');
    cardTitle.textContent = node.name;
    cardDek.textContent = node.dek || (node.isCategory ? 'Hub de Categoría con ensayos vinculados.' : 'Entidad ontológica TGP.');

    // Actualizar nombre del nodo en todos los tooltips de acciones del ecosistema
    const targetLabels = detailCard.querySelectorAll('.tip-node-name-target');
    targetLabels.forEach((el) => {
      el.textContent = node.name || 'este nodo';
    });

    if (actionFeedbackMsg) {
      actionFeedbackMsg.style.display = 'none';
      actionFeedbackMsg.textContent = '';
    }

    if (node.isCategory) {
      cardTag.textContent = 'Hub Categoría';
      cardTag.style.background = 'rgba(223, 190, 130, 0.16)';
      cardTag.style.color = '#dfbe82';
      if (cardUrl) cardUrl.style.display = 'none';
    } else {
      cardTag.textContent =
        node.type === 'CONTINENTE'
          ? 'Eje Continental'
          : node.type === 'GEORREFERENCIA'
            ? 'Georreferencia Megalítica'
            : node.type === 'EDICION_REVISTA'
              ? 'Edición Revista'
              : node.type === 'ENSAYO_ALTERNATIVE'
                ? 'TGP Alternative'
                : node.type === 'ENSAYO_CINEMATICO'
                  ? 'Ensayo Cinemático'
                  : node.type === 'ARQUETIPO'
                    ? 'Arquetipo'
                    : 'Ensayo Hemeroteca';
      cardTag.style.background = 'rgba(168, 199, 250, 0.16)';
      cardTag.style.color = '#a8c7fa';
      if (cardUrl) {
        if (node.url) {
          cardUrl.href = node.url;
          cardUrl.style.display = 'inline-flex';
        } else {
          cardUrl.style.display = 'none';
        }
      }
    }

    if (statusText) statusText.textContent = `Auditando: ${node.name}`;
  }

  // Cableado de las 4 Acciones del Ecosistema TGP
  // 1. Subir a D1 Global
  btnActionD1?.addEventListener('click', async () => {
    if (!currentNode) return;
    const originalLabel = btnActionD1.innerHTML;
    btnActionD1.innerHTML = '<span class="eco-icon">⏳</span><span class="eco-label">Subiendo...</span>';
    (btnActionD1 as HTMLButtonElement).disabled = true;

    try {
      const res = await fetch('/api/bento-graph/nodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'upsert-node',
          id: currentNode.id,
          label: currentNode.name,
          summary: currentNode.dek || 'Entidad registrada desde TGP Grapher',
          type: currentNode.type || currentNode.group || 'concepto',
          era: 'Ontología Viva',
          topics: [currentNode.group || 'Ontología']
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        showActionFeedback(`✓ ¡"${currentNode.name}" sincronizado con D1 Global (bento_nodes)!`);
      } else {
        const pendingD1 = JSON.parse(localStorage.getItem('tgp_pending_d1_nodes') || '[]');
        if (!pendingD1.find((p: any) => p.id === currentNode.id)) {
          pendingD1.push(currentNode);
          localStorage.setItem('tgp_pending_d1_nodes', JSON.stringify(pendingD1));
        }
        showActionFeedback(`✓ "${currentNode.name}" registrado en cola D1 de borde.`);
      }
    } catch {
      const pendingD1 = JSON.parse(localStorage.getItem('tgp_pending_d1_nodes') || '[]');
      pendingD1.push(currentNode);
      localStorage.setItem('tgp_pending_d1_nodes', JSON.stringify(pendingD1));
      showActionFeedback(`✓ Guardado localmente en cola de sincronización D1.`);
    } finally {
      btnActionD1.innerHTML = '<span class="eco-icon">✓</span><span class="eco-label">Sincronizado</span>';
      setTimeout(() => {
        btnActionD1.innerHTML = originalLabel;
        (btnActionD1 as HTMLButtonElement).disabled = false;
      }, 2500);
    }
  });

  // 2. Enviar a Tesinas
  btnActionTesinas?.addEventListener('click', () => {
    if (!currentNode) return;
    const groundingNodes = JSON.parse(localStorage.getItem('tgp_tesinas_grounding_nodes') || '[]');
    if (!groundingNodes.find((n: any) => n.id === currentNode.id)) {
      groundingNodes.push({
        id: currentNode.id,
        label: currentNode.name,
        summary: currentNode.dek,
        type: currentNode.type || currentNode.group,
        addedAt: new Date().toISOString()
      });
      localStorage.setItem('tgp_tesinas_grounding_nodes', JSON.stringify(groundingNodes));
    }
    showActionFeedback(`✓ ¡"${currentNode.name}" inyectado en grounding activo de Tesinas (#ING)!`);
  });

  // 3. Georreferenciar 3D
  btnActionGeo?.addEventListener('click', () => {
    if (!currentNode) return;
    currentNode.type = 'GEORREFERENCIA';
    if (Graph) Graph.graphData(graphData);
    localStorage.setItem(STORAGE_KEY_GRAPH, JSON.stringify(graphData));
    showActionFeedback(`✓ ¡"${currentNode.name}" georreferenciado en topología espacial!`);
  });

  // 4. Crear Borrador Hemeroteca
  btnActionDraft?.addEventListener('click', () => {
    if (!currentNode) return;
    const dateStr = new Date().toISOString().split('T')[0];
    const draftTemplate = `---
title: "${currentNode.name}"
dek: "${currentNode.dek || 'Investigación ontológica e historiográfica de ' + currentNode.name}"
category: "${currentNode.group || 'Historia'}"
type: "${currentNode.type || 'ENSAYO_HEMEROTECA'}"
date: "${dateStr}"
author: "The Great Puzzle Project"
tags:
  - "${currentNode.group || 'Ontología'}"
  - "${currentNode.id}"
grounding:
  - id: "${currentNode.id}"
    corpus: "D1/R2"
    source: "TGP Grapher"
---

# ${currentNode.name}

> *${currentNode.dek || 'Sinopsis historiográfica preliminar.'}*

## 1. Planteamiento Ontológico
El registro canónico de **${currentNode.name}** constituye un nodo articulador en el corpus de TGP.

## 2. Nexos Sistémicos y Grounding
- **Eje Conceptual**: ${currentNode.group || 'Ontología'}
- **Identificador Canónico**: \`${currentNode.id}\`
- **Fuente Primaria**: Grounding Corpus D1/R2

## 3. Conclusiones y Rutas de Investigación
*Desarrollo del ensayo en el Scriptorium de The Great Puzzle Project.*
`;

    navigator.clipboard.writeText(draftTemplate).then(() => {
      showActionFeedback(`✓ ¡Plantilla Markdown de "${currentNode.name}" copiada al portapapeles!`);
    }).catch(() => {
      showActionFeedback(`Error al copiar al portapapeles.`, true);
    });
  });

  function updateUI() {
    if (nodeCountEl) nodeCountEl.textContent = String(graphData.nodes.length);
    if (linkCountEl) linkCountEl.textContent = String(graphData.links.length);
    if (cypherOutput) {
      cypherOutput.value = cypherHistory.join('\n\n');
    }
  }

  function startForceGraph() {
    if (typeof ForceGraph === 'undefined') {
      setTimeout(startForceGraph, 100);
      return;
    }
    if (!container) return;

    Graph = ForceGraph()(container)
      .graphData(graphData)
      .nodeId('id')
      .nodeVal((node: any) => node.val || (node.isCategory ? 16 : 8))
      .linkDirectionalParticles(2)
      .linkDirectionalParticleSpeed(0.004)
      .linkColor(() => '#232932')
      .backgroundColor('#0e1012')
      .onNodeHover((node: any) => {
        hoverNode = node;
        container.style.cursor = node ? 'pointer' : 'default';
      })
      .nodeCanvasObject((node: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
        const isCat = node.isCategory;
        const isHovered = hoverNode === node;
        const r = isCat ? 7 : isHovered ? 6 : 4;
        const color = getColorForGroup(node.group, node.type);

        // Aura exterior
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + (isCat ? 3 : isHovered ? 4 : 1.5), 0, 2 * Math.PI, false);
        ctx.fillStyle = isHovered
          ? 'rgba(168, 199, 250, 0.45)'
          : isCat
            ? 'rgba(223, 190, 130, 0.25)'
            : 'rgba(168, 199, 250, 0.12)';
        ctx.fill();

        // Círculo central
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, 2 * Math.PI, false);
        ctx.fillStyle = isHovered ? '#ffffff' : color;
        ctx.fill();

        // Borde
        ctx.lineWidth = isHovered ? 2 : 1;
        ctx.strokeStyle = isHovered ? '#a8c7fa' : isCat ? '#dfbe82' : '#ffffff26';
        ctx.stroke();

        const showLabel = isCat || isHovered || globalScale > 2.2;
        if (showLabel) {
          const label = node.name || '';
          const fontSize = isHovered ? 12 : isCat ? 11 : 9;
          ctx.font = `${isHovered || isCat ? '600' : '400'} ${fontSize}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';

          const textWidth = ctx.measureText(label).width;
          ctx.fillStyle = isHovered ? 'rgba(17, 19, 21, 0.95)' : 'rgba(17, 19, 21, 0.85)';
          ctx.fillRect(node.x - textWidth / 2 - 3, node.y + r + 2, textWidth + 6, fontSize + 4);

          ctx.fillStyle = isHovered ? '#a8c7fa' : isCat ? '#dfbe82' : '#cbd5e1';
          ctx.fillText(label, node.x, node.y + r + 3);
        }
      })
      .onNodeClick((node: any) => {
        showNodeDetails(node);
      });

    Graph.d3Force('charge').strength(-180);
    Graph.d3Force('link').distance((link: any) => (link.source.isCategory ? 60 : 40));

    resize = () => {
      if (Graph && container) {
        Graph.width(container.clientWidth || 800);
        Graph.height(container.clientHeight || 600);
      }
    };
    window.addEventListener('resize', resize);

    Graph.onEngineStop(() => {
      Graph.zoomToFit(400, 30);
    });

    document.getElementById('btn-recenter')?.addEventListener('click', () => {
      if (Graph) Graph.zoomToFit(400, 30);
    });

    setTimeout(() => {
      if (resize) resize();
      if (Graph) Graph.zoomToFit(500, 30);
    }, 300);
  }

  // Desplegable Ecosistema
  const btnEcosystem = document.getElementById('btn-ecosystem-toggle');
  const menuEcosystem = document.getElementById('ecosystem-dropdown-menu');

  btnEcosystem?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isExpanded = menuEcosystem?.classList.toggle('show');
    btnEcosystem.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');
  });

  document.addEventListener('click', (e) => {
    if (!menuEcosystem?.contains(e.target as Node) && e.target !== btnEcosystem) {
      menuEcosystem?.classList.remove('show');
      btnEcosystem?.setAttribute('aria-expanded', 'false');
    }
  });

  startForceGraph();
  updateUI();

  // Inyección Google Knowledge Graph
  async function handleExtract() {
    if (!inputQuery || !btnExtract || !statusText) return;
    const q = inputQuery.value.trim();
    if (!q) return;

    statusText.textContent = `Consultando Google Knowledge Graph para "${q}"...`;
    btnExtract.disabled = true;

    try {
      const res = await fetch('/api/cypher-extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);

      const newId = `kg_${data.name.toLowerCase().replace(/\\s+/g, '_')}`;
      if (!graphData.nodes.find((n: any) => n.id === newId)) {
        const newNode = {
          id: newId,
          name: `${data.name} (${data.labelTGP})`,
          group: data.labelTGP || 'KG',
          dek: data.description || 'Entidad extraída de Google Knowledge Graph',
          val: 12
        };
        graphData.nodes.push(newNode);

        const targetHub = graphData.nodes.find((n: any) => n.id === 'cat_Historia') || graphData.nodes[0];
        if (targetHub) {
          graphData.links.push({ source: newId, target: targetHub.id });
        }

        if (Graph) Graph.graphData(graphData);
        localStorage.setItem(STORAGE_KEY_GRAPH, JSON.stringify(graphData));

        cypherHistory.push(data.cypher);
        localStorage.setItem(STORAGE_KEY_CYPHER, JSON.stringify(cypherHistory));

        updateUI();
        showNodeDetails(newNode);
        inputQuery.value = '';
        statusText.textContent = `Entidad '${data.name}' integrada al grafo.`;
      } else {
        statusText.textContent = `La entidad '${data.name}' ya existe en el grafo.`;
      }
    } catch (err: any) {
      statusText.textContent = `Error: ${err.message}`;
    } finally {
      btnExtract.disabled = false;
    }
  }

  btnExtract?.addEventListener('click', handleExtract);
  inputQuery?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleExtract();
  });

  // Botón Sincronizar
  document.getElementById('btn-sync-hemeroteca')?.addEventListener('click', () => {
    if (confirm('¿Sincronizar y recargar la Ontología Completa (+200 Nodos) en el grafo?')) {
      graphData = JSON.parse(JSON.stringify(defaultGraph));
      cypherHistory = defaultGraph.cypherStatements || [];
      localStorage.setItem(STORAGE_KEY_GRAPH, JSON.stringify(graphData));
      localStorage.setItem(STORAGE_KEY_CYPHER, JSON.stringify(cypherHistory));
      if (Graph) Graph.graphData(graphData);
      updateUI();
      if (statusText) statusText.textContent = '¡Grafo sincronizado con los +200 nodos de la Ontología Global!';
    }
  });

  // Botón Limpiar
  document.getElementById('btn-clear')?.addEventListener('click', () => {
    if (confirm('¿Vaciar los nodos del canvas? (Podrás restaurarlos con el botón de Sincronizar)')) {
      graphData = { nodes: [], links: [] };
      cypherHistory = [];
      localStorage.setItem(STORAGE_KEY_GRAPH, JSON.stringify(graphData));
      localStorage.setItem(STORAGE_KEY_CYPHER, JSON.stringify(cypherHistory));
      if (Graph) Graph.graphData(graphData);
      updateUI();
      detailCard?.classList.remove('active');
      if (statusText) statusText.textContent = 'Canvas limpiado.';
    }
  });

  // Botón Copiar Cypher
  document.getElementById('btn-copy')?.addEventListener('click', () => {
    if (!cypherOutput) return;
    navigator.clipboard.writeText(cypherOutput.value);
    alert('¡Sentencias Cypher de los posteos copiadas al portapapeles!');
  });
}
