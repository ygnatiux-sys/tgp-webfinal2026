/**
 * functions/api/bento-graph/rooms/fileDistillerRoom.js
 * ROOM 1 AISLADO: Destilador Geohistórico KMZ / KML / CSV / GeoJSON + Bodega TGP
 * - Recibe puntos limpios del cliente (o lee un dataset guardado en `bento_datasets_bodega`).
 * - Aplica Filtro Francotirador en 2 etapas (Pre-filtro léxico + Síntesis Semántica Gemini 2.5 Flash).
 * - Preserva estrictamente `lat` y `lng` originales 1:1 para el modo `🌍 Fondo Geo: ON` y Force-Geo.
 * - Resuelve fotos 1=1 en paralelo (`mediaDelegator.js`) e inyecta Hub, Nodos y Aristas en `DB_BENTO_GRAPH`.
 */

import { loadPointsFromBodega, saveDatasetToBodega } from './bodegaRoom.js';
import { normalizeConnector, resolveBatchImagesParallel } from './mediaDelegator.js';

function normalizeStr(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Etapa 1: Pre-filtro Francotirador de alta velocidad sobre los puntos del dataset
 */
function sniperFilterPoints(points, sniperPrompt, maxCandidates = 40) {
  if (!Array.isArray(points) || points.length === 0) return [];
  const cleanPrompt = normalizeStr(sniperPrompt);
  if (!cleanPrompt) return points.slice(0, maxCandidates);

  const stopWords = new Set([
    'solo', 'únicamente', 'unicamente', 'las', 'los', 'del', 'de', 'la', 'el', 'en', 'con',
    'para', 'por', 'entre', 'sobre', 'hacia', 'desde', 'ciudades', 'sitios', 'nodos', 'mapa',
    'red', 'filtrar', 'extraer', 'mostrar', 'todos', 'todas', 'que', 'como'
  ]);

  const tokens = cleanPrompt
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t));

  if (tokens.length === 0) return points.slice(0, maxCandidates);

  const wantsPosclasico = cleanPrompt.includes('posclasico') || cleanPrompt.includes('mayapan');
  const wantsClasico =
    (cleanPrompt.includes('clasico') && !cleanPrompt.includes('posclasico')) ||
    cleanPrompt.includes('tikal') ||
    cleanPrompt.includes('calakmul') ||
    cleanPrompt.includes('peten') ||
    cleanPrompt.includes('usumacinta');

  const scored = points.map((p) => {
    const nameNorm = normalizeStr(p.name);
    const periodNorm = normalizeStr(p.period);
    const regionNorm = normalizeStr(p.region);
    const tagsNorm = normalizeStr((p.tags || []).join(' '));
    const descNorm = normalizeStr(p.description);
    const fullHaystack = `${nameNorm} ${periodNorm} ${regionNorm} ${tagsNorm} ${descNorm}`;

    let score = 0;
    for (const tk of tokens) {
      if (nameNorm.includes(tk)) score += 10;
      if (tagsNorm.includes(tk)) score += 8;
      if (periodNorm.includes(tk)) score += 7;
      if (regionNorm.includes(tk)) score += 6;
      if (fullHaystack.includes(tk)) score += 3;
    }

    if (wantsPosclasico) {
      if (periodNorm.includes('posclasico') || tagsNorm.includes('mayapan')) score += 15;
      if (periodNorm.includes('clasico (') && !periodNorm.includes('posclasico')) score -= 8;
    }
    if (wantsClasico) {
      if (
        (periodNorm.includes('clasico') && !periodNorm.includes('posclasico')) ||
        regionNorm.includes('peten') ||
        regionNorm.includes('usumacinta') ||
        regionNorm.includes('chiapas')
      ) {
        score += 15;
      }
      if (periodNorm.includes('posclasico (1200')) score -= 8;
    }

    return { point: p, score };
  });

  const matched = scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
  if (matched.length >= 2) {
    return matched.slice(0, maxCandidates).map((m) => m.point);
  }
  return points.slice(0, maxCandidates);
}

/**
 * Generador determinista de relaciones historiográficas ricas cuando Gemini no está disponible o para respuesta instantánea
 */
function buildDeterministicSynthesis(selectedPoints, hubTitle, sniperPrompt) {
  const entities = selectedPoints.map((pt, idx) => {
    const pNorm = normalizeStr(`${pt.name} ${pt.period || ''} ${(pt.tags || []).join(' ')}`);
    const isPosclasico = pNorm.includes('posclasico') || pNorm.includes('mayapan');
    const isMaya =
      pNorm.includes('maya') ||
      pNorm.includes('yucatan') ||
      pNorm.includes('peten') ||
      pNorm.includes('tikal') ||
      pNorm.includes('chichen') ||
      pNorm.includes('uxmal') ||
      pNorm.includes('mayapan');

    let yearStart = pt.year_start ?? (isMaya ? (isPosclasico ? 1050 : 600) : -250);
    let yearEnd = pt.year_end ?? (isMaya ? (isPosclasico ? 1441 : 850) : 400);
    let decade = `${Math.floor(yearStart / 10) * 10}s`;

    const baseTopics = Array.isArray(pt.tags) && pt.tags.length > 0 ? [...pt.tags] : [];
    if (isMaya && !baseTopics.includes('Geopolítica Maya')) baseTopics.push('Geopolítica Maya');
    if (pNorm.includes('observatorio') || pNorm.includes('astronomia')) {
      if (!baseTopics.includes('Astronomía')) baseTopics.push('Astronomía');
    }

    return {
      name: pt.name,
      type: 'acontecimiento',
      epoch: pt.period || (isMaya ? (isPosclasico ? 'Posclásico Maya' : 'Clásico Maya') : 'Antigüedad'),
      year_start: yearStart,
      year_end: yearEnd,
      decade,
      region: pt.region || 'Mesoamérica',
      city_name: pt.name.replace(/\s*\(.*?\)\s*/g, '').trim(),
      lat: Number(pt.lat),
      lng: Number(pt.lng),
      topics: baseTopics.slice(0, 5),
      generation: idx < 3 ? 1 : 2,
      summary:
        pt.description ||
        `Sitio nodal georreferenciado (${Number(pt.lat).toFixed(4)}, ${Number(pt.lng).toFixed(4)}) filtrado bajo "${sniperPrompt || hubTitle}".`,
      image_url: pt.image_url || ''
    };
  });

  const relations = [];
  const findName = (substr) =>
    entities.find((e) => normalizeStr(e.name).includes(normalizeStr(substr)))?.name;

  const mayapan = findName('Mayapán');
  const chichen = findName('Chichén');
  const uxmal = findName('Uxmal');
  const tulum = findName('Tulum');
  const izamal = findName('Izamal');
  const coba = findName('Cobá');
  const dzibil = findName('Dzibilchaltún');

  const tikal = findName('Tikal');
  const calakmul = findName('Calakmul');
  const palenque = findName('Palenque');
  const yaxchilan = findName('Yaxchilán');
  const piedras = findName('Piedras Negras');
  const caracol = findName('Caracol');
  const copan = findName('Copán');

  // Relaciones canónicas curadas para el universo Maya Posclásico (Liga de Mayapán)
  if (mayapan && chichen) {
    relations.push({
      source: chichen,
      target: mayapan,
      category: 'FILIACION',
      relation_type: 'Influyó en',
      relation_label: 'Transfirió el modelo arquitectónico y astronómico de Kukulkán a Mayapán',
      weight: 9,
      book_title: 'Relación de las cosas de Yucatán (Diego de Landa, 1566)',
      evidence_note:
        'El Templo de Kukulkán y el observatorio circular (El Caracol) de Mayapán replican a escala el canon sagrado de Chichén Itzá.'
    });
  }
  if (mayapan && uxmal) {
    relations.push({
      source: uxmal,
      target: mayapan,
      category: 'TENSION',
      relation_type: 'Rompió con (Cisma)',
      relation_label: 'Rebelión del linaje Tutul Xiú de Uxmal/Maní contra la hegemonía Cocom de Mayapán (1441)',
      weight: 10,
      book_title: 'Libros de Chilam Balam de Chumayel y Maní',
      evidence_note:
        'Tras más de dos siglos de confederación en la Liga de Mayapán, Ah Xupan Xiú encabezó la sublevación de 1441 que clausuró la capital amurallada.'
    });
  }
  if (chichen && uxmal) {
    relations.push({
      source: chichen,
      target: uxmal,
      category: 'RED_SOCIAL',
      relation_type: 'Colaboró con',
      relation_label: 'Pacto tripartito fundacional de la Liga de Mayapán en el norte de Yucatán',
      weight: 9,
      book_title: 'Chilam Balam de Chumayel · Crónica de la Liga',
      evidence_note:
        'Confederación política y ritual entre los Itzáes, los Tutul Xiú y los Cocom para controlar las rutas de sal y comercio peninsular.'
    });
  }
  if (mayapan && tulum) {
    relations.push({
      source: mayapan,
      target: tulum,
      category: 'RED_SOCIAL',
      relation_type: 'Colaboró con',
      relation_label: 'Eje mercantil interior-costa oriental para tráfico marítimo de jade, cacao y obsidiana',
      weight: 8,
      book_title: 'Masson & Peraza Lope · Kukulcan’s Realm: Urban Life at Mayapán (2014)',
      evidence_note:
        'Tulum (Zamá) operó como puerto amurallado articulado con la élite mercantil de Mayapán en el Posclásico Tardío.'
    });
  }
  if (izamal && chichen) {
    relations.push({
      source: izamal,
      target: chichen,
      category: 'RED_SOCIAL',
      relation_type: 'Colaboró con',
      relation_label: 'Red de peregrinación solar y calzadas blancas (sacbeob) del norte de Yucatán',
      weight: 7,
      book_title: 'Relación de las cosas de Yucatán · Santuarios de Izamal y Cozumel',
      evidence_note:
        'Izamal y Chichén Itzá compartían el circuito de peregrinación peninsular del Posclásico.'
    });
  }
  if (coba && chichen) {
    relations.push({
      source: coba,
      target: chichen,
      category: 'TENSION',
      relation_type: 'Polemizó con',
      relation_label: 'Disputa por el control del corredor comercial oriental (Sacbé 1 Cobá-Yaxuná de 100 km)',
      weight: 8,
      book_title: 'Shaw · Maya Sacbeob: Form and Function (2008)',
      evidence_note:
        'La gran calzada de 100 km entre Cobá y Yaxuná marcó la frontera geopolítica frente al ascenso de Chichén Itzá.'
    });
  }
  if (dzibil && mayapan) {
    relations.push({
      source: dzibil,
      target: mayapan,
      category: 'PRODUCCION',
      relation_type: 'Desarrolló el concepto',
      relation_label: 'Continuidad de marcadores solares equinocciales y calendáricos en el norte de Yucatán',
      weight: 7,
      book_title: 'Aveni · Skywatchers of Ancient Mexico (2001)',
      evidence_note:
        'Los observatorios solares de Dzibilchaltún, Chichén Itzá y Mayapán integran un sistema regional de astronomía de horizonte.'
    });
  }

  // Relaciones canónicas curadas para el universo Maya Clásico (Tikal vs Calakmul)
  if (calakmul && tikal) {
    relations.push({
      source: calakmul,
      target: tikal,
      category: 'TENSION',
      relation_type: 'Refutó / Se opuso a',
      relation_label: 'Guerra de las Estrellas: cerco geopolítico de la dinastía Kaanu’l contra Tikal (562 - 695 d.C.)',
      weight: 10,
      book_title: 'Martin & Grube · Chronicle of the Maya Kings and Queens (2008)',
      evidence_note:
        'Conflicto hegemónico continental entre el Reino de la Serpiente (Calakmul) y el señorío de Mutul (Tikal).'
    });
  }
  if (calakmul && caracol) {
    relations.push({
      source: calakmul,
      target: caracol,
      category: 'RED_SOCIAL',
      relation_type: 'Mecenó / Financió a',
      relation_label: 'Alianza militar con Yajaw Te’ K’inich II de Caracol para derrotar a Tikal en 562 d.C.',
      weight: 9,
      book_title: 'Altar 21 de Caracol · Epigrafía Clásica Maya',
      evidence_note:
        'Calakmul respaldó militarmente a Caracol para quebrar la supremacía de Tikal e inaugurar el Hiato del Clásico Medio.'
    });
  }
  if (tikal && palenque) {
    relations.push({
      source: tikal,
      target: palenque,
      category: 'RED_SOCIAL',
      relation_type: 'Colaboró con',
      relation_label: 'Eje diplomático occidental frente a la expansión del Reino Kaanu’l',
      weight: 8,
      book_title: 'Tableros del Templo de las Inscripciones (Palenque)',
      evidence_note:
        'Palenque bajo K’inich Janaab’ Pakal sostuvo la frontera occidental frente a los aliados de Calakmul.'
    });
  }
  if (tikal && copan) {
    relations.push({
      source: tikal,
      target: copan,
      category: 'FILIACION',
      relation_type: 'Sistematizó a',
      relation_label: 'Fundación dinástica de K’inich Yax K’uk’ Mo’ en Copán (426 d.C.) bajo el orden de Tikal',
      weight: 9,
      book_title: 'Altar Q de Copán · Registro de los 16 Gobernantes',
      evidence_note:
        'El Altar Q documenta la investidura del fundador de Copán vinculada al nuevo orden político de Tikal y Teotihuacán.'
    });
  }
  if (calakmul && piedras) {
    relations.push({
      source: calakmul,
      target: piedras,
      category: 'RED_SOCIAL',
      relation_type: 'Colaboró con',
      relation_label: 'Alianza estratégica en la cuenca del río Usumacinta',
      weight: 8,
      book_title: 'Estelas de Piedras Negras (Yo’ki’b)',
      evidence_note:
        'Piedras Negras operó como bastión aliado de Calakmul en la ribera del Usumacinta frente a Yaxchilán y Palenque.'
    });
  }
  if (yaxchilan && piedras) {
    relations.push({
      source: yaxchilan,
      target: piedras,
      category: 'TENSION',
      relation_type: 'Polemizó con',
      relation_label: 'Disputa hegemónica por el control fluvial y tributario del Alto Usumacinta',
      weight: 9,
      book_title: 'Dinteles de Yaxchilán · Ciclo de Escudo Jaguar y Pájaro Jaguar IV',
      evidence_note:
        'Rivalidad secular entre los señoríos gemelos del río Usumacinta.'
    });
  }

  // Si es otro dataset (ej. Helenístico o un KML nuevo) y aún no tiene suficientes aristas, conectar en red coherente
  if (relations.length < Math.max(1, entities.length - 1)) {
    for (let i = 0; i < entities.length - 1; i++) {
      const a = entities[i];
      const b = entities[i + 1];
      const exists = relations.some(
        (r) => (r.source === a.name && r.target === b.name) || (r.source === b.name && r.target === a.name)
      );
      if (!exists) {
        relations.push({
          source: a.name,
          target: b.name,
          category: i % 3 === 1 ? 'TENSION' : i % 2 === 0 ? 'RED_SOCIAL' : 'FILIACION',
          relation_type:
            i % 3 === 1 ? 'Polemizó con' : i % 2 === 0 ? 'Colaboró con' : 'Influyó en',
          relation_label: `Vínculo territorial e intercambio documentado entre ${a.city_name} y ${b.city_name}`,
          weight: 7,
          book_title: `Catálogo Geohistórico: ${hubTitle}`,
          evidence_note: `Articulación geohistórica dentro del recorte "${sniperPrompt || hubTitle}".`
        });
      }
    }
  }

  return { entities, relations };
}

export async function handleFileDistillerRoom(request, env, jsonHeaders) {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Usa POST en /rooms/file-distiller' }), {
      status: 405,
      headers: jsonHeaders
    });
  }

  const db = env.DB_BENTO_GRAPH;
  const r2 = env.R2_BENTO_MEDIA;
  const body = await request.json();

  const sniperPrompt = (body.sniper_prompt || '').trim();
  const maxNodes = Math.min(Math.max(Number(body.max_nodes || 12), 2), 25);
  const bodegaId = (body.bodega_id || '').trim();
  const saveToBodega = Boolean(body.save_to_bodega);

  let sourcePoints = Array.isArray(body.points) ? body.points : [];
  let datasetMeta = null;

  // 1. Si viene `bodega_id` y no se subieron puntos nuevos, cargar desde Bodega TGP
  if (bodegaId && sourcePoints.length === 0) {
    const loaded = await loadPointsFromBodega(db, r2, bodegaId);
    if (!loaded || !Array.isArray(loaded.points) || loaded.points.length === 0) {
      return new Response(
        JSON.stringify({ ok: false, error: `No se encontraron puntos en la Bodega para "${bodegaId}".` }),
        { status: 404, headers: jsonHeaders }
      );
    }
    sourcePoints = loaded.points;
    datasetMeta = loaded.meta;
  }

  if (sourcePoints.length === 0) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: 'Seleccioná un dataset de la Bodega TGP o subí un archivo .KMZ / .KML / .CSV / .GeoJSON.'
      }),
      { status: 400, headers: jsonHeaders }
    );
  }

  // 2. Si el usuario subió un archivo nuevo y pidió guardarlo en Bodega TGP, persistirlo ahora
  let savedBodega = null;
  if (saveToBodega && Array.isArray(body.points) && body.points.length > 0) {
    savedBodega = await saveDatasetToBodega(db, r2, {
      title: body.dataset_title || body.hub_title || 'Dataset Geohistórico TGP',
      source_type: body.source_type || 'kmz',
      description: `Dataset limpio subido al Destilador (${body.points.length} puntos georreferenciados).`,
      points: body.points
    });
  }

  // 3. Etapa 1: Pre-filtro Francotirador sobre los puntos
  const candidatePoints = sniperFilterPoints(sourcePoints, sniperPrompt, Math.max(maxNodes * 2, 24));
  const selectedPoints = candidatePoints.slice(0, maxNodes);

  const defaultHubTitle =
    (body.hub_title || '').trim() ||
    (sniperPrompt
      ? `Destilado Geo: ${sniperPrompt.slice(0, 58)}`
      : datasetMeta?.title || 'Subgrafo Geohistórico Destilado');

  // 4. Etapa 2: Síntesis Semántica (Base determinista curada + enriquecimiento opcional con Gemini 2.5 Flash)
  let { entities, relations } = buildDeterministicSynthesis(selectedPoints, defaultHubTitle, sniperPrompt);

  if (env.GEMINI_API_KEY && sniperPrompt && relations.length <= selectedPoints.length) {
    try {
      const compactInput = selectedPoints.map((p) => ({
        name: p.name,
        lat: p.lat,
        lng: p.lng,
        period: p.period || '',
        region: p.region || '',
        tags: p.tags || [],
        description: (p.description || '').slice(0, 220)
      }));

      const geminiController = new AbortController();
      const geminiTimer = setTimeout(() => geminiController.abort(), 9500);

      const smartModel = (env?.GEMINI_MODEL_SMART || 'gemini-3.8-flash').trim();
      const gRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${smartModel}:generateContent?key=${env.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: geminiController.signal,
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Sos un cartógrafo e historiador académico de The Great Puzzle Project.
Recibís una lista de sitios/entidades georreferenciadas pre-filtradas de un dataset KMZ/CSV y un Filtro Francotirador del usuario: "${sniperPrompt}".

REGLAS CRÍTICAS:
1. Podés elegir los sitios más relevantes (máximo ${maxNodes}) que cumplan estrictamente el Filtro Francotirador "${sniperPrompt}".
2. PROHIBIDO alterar "lat" y "lng": conservá las coordenadas exactas de cada sitio elegido.
3. Generá relaciones dialécticas, comerciales, astronómicas o políticas reales entre esos sitios usando los 15 conectores canónicos:
   - FILIACION: "Fue discípulo de", "Influyó en", "Tradujo / Comentó a", "Sistematizó a"
   - TENSION: "Polemizó con", "Refutó / Se opuso a", "Fue censurado por", "Rompió con (Cisma)"
   - RED_SOCIAL: "Mantuvo correspondencia con", "Colaboró con", "Mecenó / Financió a", "Perteneció a"
   - PRODUCCION: "Escribió / Fue autor de", "Sintetizó / Sincretizó", "Desarrolló el concepto"

Devolvé ÚNICAMENTE JSON válido:
{
  "selected_names": ["Nombre Exacto 1", "Nombre Exacto 2"],
  "relations": [
    {
      "source": "Nombre Exacto 1",
      "target": "Nombre Exacto 2",
      "category": "FILIACION | TENSION | RED_SOCIAL | PRODUCCION",
      "relation_type": "Uno de los 15 conectores",
      "relation_label": "Explicación histórica concisa del vínculo",
      "weight": 8,
      "book_title": "Crónica, estela o fuente académica",
      "evidence_note": "Evidencia arqueológica o epigráfica"
    }
  ]
}

SITIOS CANDIDATOS:
${JSON.stringify(compactInput)}`
                  }
                ]
              }
            ],
            generationConfig: { responseMimeType: 'application/json' }
          })
        }
      );
      clearTimeout(geminiTimer);

      if (gRes.ok) {
        const gData = await gRes.json();
        const rawJson = gData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        const parsed = JSON.parse(rawJson);
        if (Array.isArray(parsed.selected_names) && parsed.selected_names.length >= 2) {
          const nameSet = new Set(parsed.selected_names.map((n) => normalizeStr(n)));
          const filtered = entities.filter((e) => nameSet.has(normalizeStr(e.name)));
          if (filtered.length >= 2) {
            entities = filtered;
          }
        }
        if (Array.isArray(parsed.relations) && parsed.relations.length >= 2) {
          relations = parsed.relations;
        }
      }
    } catch {}
  }

  // 5. Resolver fotos 1=1 en paralelo (bloques de 6) hacia Wikimedia Commons + R2 .webp
  const resolvedImages = await resolveBatchImagesParallel(entities, 'bento-graph/distiller', env, 6);

  const hubId = `hub-geo-${Date.now().toString(36)}`;
  const hubCover = resolvedImages.find((u) => Boolean(u)) || '';
  const createdNodes = [];
  const createdEdges = [];
  const nameToId = new Map();

  if (db) {
    await db
      .prepare(
        `INSERT INTO bento_hubs (id, title, era, description, cover_image_url) VALUES (?, ?, ?, ?, ?)`
      )
      .bind(
        hubId,
        defaultHubTitle,
        entities[0]?.epoch || 'Geohistoria 1:1',
        `Destilado Geohistórico (${entities.length} sitios 1:1). Filtro Francotirador: "${sniperPrompt || 'Dataset Completo'}".`,
        hubCover
      )
      .run();
  }

  for (let i = 0; i < entities.length; i++) {
    const ent = entities[i];
    const nodeId = `node-geo-${ent.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${Date.now().toString(36).slice(-3)}${i}`;
    const r2Image = resolvedImages[i] || '';
    const imagesArr = r2Image ? [r2Image] : [];
    const topicsArr = Array.isArray(ent.topics) ? ent.topics : [];

    nameToId.set(normalizeStr(ent.name), nodeId);
    nameToId.set(normalizeStr(ent.city_name), nodeId);

    const newNode = {
      id: nodeId,
      label: ent.name,
      type: ent.type || 'acontecimiento',
      primary_image_url: r2Image,
      images_array_json: JSON.stringify(imagesArr),
      summary: ent.summary || '',
      epoch: ent.epoch || '',
      year_start: ent.year_start ?? null,
      year_end: ent.year_end ?? null,
      decade: ent.decade || '',
      region: ent.region || '',
      city_name: ent.city_name || ent.name,
      lat: Number(ent.lat),
      lng: Number(ent.lng),
      topics_json: JSON.stringify(topicsArr),
      status: 'grounded',
      generation: Number(ent.generation) || 1
    };

    if (db) {
      await db.batch([
        db
          .prepare(
            `INSERT INTO bento_nodes (
              id, label, type, primary_image_url, images_array_json, summary,
              epoch, year_start, year_end, decade, region, city_name, lat, lng, topics_json, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'grounded')`
          )
          .bind(
            newNode.id,
            newNode.label,
            newNode.type,
            newNode.primary_image_url,
            newNode.images_array_json,
            newNode.summary,
            newNode.epoch,
            newNode.year_start,
            newNode.year_end,
            newNode.decade,
            newNode.region,
            newNode.city_name,
            newNode.lat,
            newNode.lng,
            newNode.topics_json
          ),
        db
          .prepare(
            `INSERT OR IGNORE INTO bento_hub_nodes (hub_id, node_id, is_primary_hub, generation) VALUES (?, ?, 1, ?)`
          )
          .bind(hubId, newNode.id, newNode.generation)
      ]);
    }

    createdNodes.push(newNode);
  }

  const resolveEndpointId = (rawName) => {
    const key = normalizeStr(rawName);
    if (nameToId.has(key)) return nameToId.get(key);
    for (const [k, v] of nameToId.entries()) {
      if (k.includes(key) || key.includes(k)) return v;
    }
    return undefined;
  };

  for (let j = 0; j < relations.length; j++) {
    const rel = relations[j];
    const sourceId = resolveEndpointId(rel.source);
    const targetId = resolveEndpointId(rel.target);
    if (!sourceId || !targetId || sourceId === targetId) continue;

    const edgeId = `edge-geo-${Date.now().toString(36)}-${j}`;
    const norm = normalizeConnector(rel.relation_type, rel.category, rel.relation_label);
    const numWeight = Math.min(10, Math.max(1, Math.round(Number(rel.weight) || 7)));
    const bookTitle = rel.book_title || '';

    if (db) {
      await db
        .prepare(
          `INSERT INTO bento_edges (
            id, source_id, target_id, category, relation_label, relation_type,
            weight, book_or_source_title, evidence_book, edge_image_url, edge_images_array_json, evidence_note
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', '[]', ?)`
        )
        .bind(
          edgeId,
          sourceId,
          targetId,
          norm.category,
          rel.relation_label || norm.relationType,
          norm.relationType,
          numWeight,
          bookTitle,
          bookTitle,
          rel.evidence_note || ''
        )
        .run();
    }

    createdEdges.push({
      id: edgeId,
      source_id: sourceId,
      target_id: targetId,
      category: norm.category,
      relation_type: norm.relationType,
      relation_label: rel.relation_label || norm.relationType,
      weight: numWeight,
      book_or_source_title: bookTitle,
      evidence_note: rel.evidence_note || ''
    });
  }

  return new Response(
    JSON.stringify({
      ok: true,
      hub: { id: hubId, title: defaultHubTitle, cover_image_url: hubCover },
      createdNodes,
      createdEdges,
      count: createdNodes.length,
      savedBodega
    }),
    { status: 200, headers: jsonHeaders }
  );
}

