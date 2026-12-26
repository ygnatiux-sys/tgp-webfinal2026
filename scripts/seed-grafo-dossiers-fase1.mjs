/**
 * scripts/seed-grafo-dossiers-fase1.mjs
 * Fase 1:
 *  1) Audita en modo SOLO LECTURA todas las aristas de D1 (bento_edges) buscando:
 *     - año_origen > año_destino incompatible con verbos activos (INFLUYE_EN, etc.)
 *     - año_origen < año_destino incompatible con verbos pasivos (DERIVA_DE)
 *     - contradicción entre código (relation_type) y matiz (relation_label / book_or_source_title)
 *     - posibles anacronismos en DESMONTA_A / REFUTA_A
 *  2) Genera un archivo SQL idempotente (migrations/0011_seed_rudbeck_dossiers_fase1.sql) que:
 *     - Corrige ÚNICAMENTE las 2 aristas confirmadas de Olof Rudbeck
 *     - Carga/actualiza (idempotente) los 2 dossiers eruditos en grafo_relacion_dossiers
 *     - Inserta etiquetas en grafo_tracking_etiquetas
 *     - Registra los 2 hallazgos resueltos + todas las anomalías detectadas en grafo_qa_hallazgos
 *  3) Genera el reporte Markdown en docs/grafo-qa-audit-fase1.md y JSON en scratch/grafo-qa-audit-fase1.json
 *
 * Uso:
 *   node scripts/seed-grafo-dossiers-fase1.mjs <ruta_edges_dump.json>
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const REPO_ROOT = path.resolve(process.cwd());
const DUMP_PATH = process.argv[2];

if (!DUMP_PATH || !fs.existsSync(DUMP_PATH)) {
  console.error('Uso: node scripts/seed-grafo-dossiers-fase1.mjs <ruta_edges_dump.json>');
  process.exit(1);
}

function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function computeHashFuente(obj) {
  const payload = JSON.stringify({
    relacion_id: obj.relacion_id,
    source_id: obj.source_id,
    target_id: obj.target_id,
    source_label: obj.source_label,
    target_label: obj.target_label,
    fecha_origen: obj.fecha_origen,
    fecha_destino: obj.fecha_destino,
    etiqueta_codigo: obj.etiqueta_codigo,
    matiz_editorial: obj.matiz_editorial
  });
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex').slice(0, 24);
}

function extractEdges(filePath) {
  const buf = fs.readFileSync(filePath);
  let raw;
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    raw = buf.toString('utf16le');
  } else {
    raw = buf.toString('utf8');
  }
  raw = raw.replace(/^\uFEFF/, '');
  const idx = raw.indexOf('[');
  if (idx === -1) throw new Error('JSON de dump inválido (no se encontró "[")');
  const parsed = JSON.parse(raw.slice(idx));
  return parsed[0]?.results || [];
}

const edges = extractEdges(DUMP_PATH);
console.log(`[AUDIT] Total aristas leídas de D1: ${edges.length}`);

// Distribución de códigos actuales
const typeCounts = {};
for (const e of edges) {
  const k = e.relation_type || 'NULL';
  typeCounts[k] = (typeCounts[k] || 0) + 1;
}
console.log('[AUDIT] Distribución relation_type:', typeCounts);

// ── 1. DOS DOSSIERS ERUDITOS CONFIRMADOS (OLOF RUDBECK) ──
const KIRCHER_RUDBECK_ID = 'edge-inbox-athanasius-kircher-olof-rudbeck';
const RUDBECK_BAILLY_ID = 'edge-inbox-olof-rudbeck-jean-sylvain-bailly';

const dossiers = [
  {
    id: 'dossier-kircher-rudbeck',
    relacion_id: KIRCHER_RUDBECK_ID,
    slug: 'kircher-rudbeck',
    source_id: 'node-athanasius-kircher',
    target_id: 'node-olof-rudbeck',
    source_label: 'Athanasius Kircher',
    target_label: 'Olof Rudbeck',
    etiqueta_codigo: 'REAPROPIA_E_INVIERTE',
    etiqueta_humana: 'Reapropiación e inversión',
    fecha_origen: 1665,
    fecha_destino: 1679,
    delta_anios: 14,
    etiqueta_temporal: '1665 → 1679 · +14 años',
    matiz_editorial: '«Retoma y desplaza hacia el norte»',
    titulo_cruce: 'Mundus Subterraneus (1665) → Atlantica (1679)',
    resumen_nivel1:
      'Kircher no refutó a Rudbeck: publicó catorce años antes. Rudbeck tomó su erudición y mapa atlántico para trasladar la Atlántida a Suecia.',
    brief_nivel2:
      'En 1665 el polímata jesuita Athanasius Kircher (1602–1680), titular de la cátedra de matemáticas en el Collegio Romano, publicó en Ámsterdam su *Mundus Subterraneus*, una enciclopedia sobre el interior de la Tierra, los mares, los fósiles y el Geocosmos. Allí incluyó el célebre mapa impreso de la isla de la Atlántida situada en medio del océano Atlántico entre el Viejo y el Nuevo Mundo, buscando conciliar los diálogos de Platón (*Timeo* y *Critias*), las tradiciones egipcias y el Diluvio bíblico dentro de un mismo marco difusionista y naturalista. Catorce años después, en 1679, apareció en Upsala el primer volumen de *Atland eller Manheim* (*Atlantica*, completada en cuatro tomos hasta 1702), obra monumental del médico, anatomista y rector Olof Rudbeck (1630–1702). Dado que Kircher falleció en 1680, nunca desmontó ni refutó la hipótesis sueca. La dirección real del vínculo es inversa: Rudbeck aprovechó el aparato erudito barroco, el método comparativo de fuentes antiguas y la ambición totalizadora inaugurada por autores como Kircher, pero invirtió radicalmente su vector geográfico. En lugar de situar la civilización primordial en el eje mediterráneo o en medio del Atlántico, Rudbeck desplazó el centro de origen hacia Escandinavia e identificó a Suecia con la verdadera Atlántida platónica, cuna de la escritura rúnica y de los mitos clásicos, al servicio del goticismo sueco del siglo XVII.',
    tiene_nota_critica: 1,
    titulo_nota_critica: 'Corrección erudita: anacronismo de dirección',
    nota_critica:
      'Es frecuente confundir el contraste entre dos tesis opuestas con una polémica directa o una refutación. Aquí la cronología impide esa lectura: *Mundus Subterraneus* circuló en 1664/1665 (reimpreso en 1678), mientras el primer tomo de *Atlantica* apareció en Upsala en 1679 y Kircher murió en 1680. Nunca debe rotularse este vínculo como “Kircher desmonta a Rudbeck”: se trata de una reapropiación metodológica con inversión del eje geográfico, donde la obra posterior absorbe y tuerce el marco anterior.',
    fuentes_verificadas: [
      {
        autor: 'Athanasius Kircher',
        titulo: 'Mundus subterraneus in XII libros digestus',
        publicacion: 'Ámsterdam: Apud Joannem Janssonium van Waesberghe',
        anio: '1664/1665 (ed. 1678)',
        detalle: 'Fuente primaria.'
      },
      {
        autor: 'Agustín Udías',
        titulo: "Athanasius Kircher's Mundus Subterraneus (The subterranean world)",
        publicacion: 'Estudio sobre el Geocosmos y el programa enciclopédico kircheriano',
        anio: 's/f verificado en copia digital',
        detalle: 'Referencia secundaria (y ver también Athanasius Kircher and Terrestrial Magnetism, Leiden, 2020, DOI 10.1163).'
      },
      {
        autor: 'Ignacio Gómez de Liaño',
        titulo: 'Athanasius Kircher, itinerario del éxtasis o las imágenes de un saber universal',
        publicacion: 'Madrid: Siruela',
        anio: '2001',
        detalle: 'Estudio general.'
      },
      {
        autor: 'Paula Findlen (ed.)',
        titulo: 'Athanasius Kircher: The Last Man Who Knew Everything',
        publicacion: 'Londres: Routledge',
        anio: '2004',
        detalle: 'Volumen colectivo de referencia.'
      }
    ],
    destacado: 1,
    url_articulo: null,
    estado: 'en_revision',
    version_prompt: 'manual_verificado_v1',
    creado_por: 'humano_editorial',
    modelo_ia: null,
    revisado_por: 'pendiente_xavier',
    notas_qa: 'Corregido desde DESMONTA_A -> REAPROPIA_E_INVIERTE (1665 -> 1679).'
  },
  {
    id: 'dossier-rudbeck-bailly',
    relacion_id: RUDBECK_BAILLY_ID,
    slug: 'rudbeck-bailly',
    source_id: 'node-olof-rudbeck',
    target_id: 'node-jean-sylvain-bailly',
    source_label: 'Olof Rudbeck',
    target_label: 'Jean-Sylvain Bailly',
    etiqueta_codigo: 'INFLUYE_EN',
    etiqueta_humana: 'Derivación y desplazamiento',
    fecha_origen: 1679,
    fecha_destino: 1779,
    delta_anios: 100,
    etiqueta_temporal: '1679 → 1779 · +100 años',
    matiz_editorial: '«Influyó en (con giro boreal)»',
    titulo_cruce: "Atlantica (1679) → Lettres sur l'Atlantide de Platon (1779)",
    resumen_nivel1:
      'Un siglo después, el astrónomo Bailly retomó la tesis nórdica de Rudbeck, pero desplazó el foco atlante desde Suecia hacia el norte asiático.',
    brief_nivel2:
      "Exactamente un siglo después del primer tomo de *Atlantica*, el astrónomo francés Jean-Sylvain Bailly (1736–1793) publicó sus *Lettres sur l'Atlantide de Platon et sur l'ancienne histoire de l'Asie* (1779). Lector atento de Olof Rudbeck, Bailly recogió la premisa provocadora del médico sueco: la civilización y los conocimientos antiguos no habrían nacido necesariamente en las riberas cálidas del Mediterráneo o del Nilo, sino que habrían descendido desde el norte hacia el sur. Sin embargo, Bailly secularizó y reubicó la hipótesis de raíz. A diferencia del patriotismo goticista de Rudbeck, no aceptó que Suecia fuese literalmente la isla platónica: apoyado en el determinismo climático ilustrado (en la línea de Montesquieu y Buffon), situó a un pueblo primordial desaparecido en el extremo norte de Eurasia, sepultado bajo el hielo por el enfriamiento terrestre. De ese modo, el vínculo marca una mutación clave: lo que empezó como erudición nacionalista barroca terminó traducido al lenguaje de la astronomía y la historia universal ilustradas.",
    tiene_nota_critica: 1,
    titulo_nota_critica: 'Corrección erudita: dirección temporal y matiz historiográfico',
    nota_critica:
      'Un rótulo pasivo (“deriva de”) acompañado del texto “influyó en” invierte el sentido del siglo que separa ambas obras (1679 → 1779). En cuanto al contenido, conviene evitar dos exageraciones al leer a Bailly: primero, no copió la Suecia mitificada de Rudbeck, sino que desplazó la hipótesis al norte asiático; segundo, como precisa la historiografía moderna, Bailly no racializó a sus atlantes, aunque sus premisas sobre el descenso norte-sur prepararon el terreno conceptual del posterior mito ario del siglo XIX.',
    fuentes_verificadas: [
      {
        autor: 'Olof Rudbeck',
        titulo: 'Atland eller Manheim (Atlantica)',
        publicacion: 'Upsala (4 vols.)',
        anio: '1679–1702',
        detalle: 'Fuente primaria.'
      },
      {
        autor: 'David Allen Harvey',
        titulo: 'The Lost Caucasian Civilization: Jean-Sylvain Bailly and the Roots of the Aryan Myth',
        publicacion: 'Modern Intellectual History, vol. 11, n.º 2 (agosto de 2014), pp. 279–306',
        anio: '2014',
        detalle: 'DOI: 10.1017/S147924431400002X'
      }
    ],
    destacado: 1,
    url_articulo: null,
    estado: 'en_revision',
    version_prompt: 'manual_verificado_v1',
    creado_por: 'humano_editorial',
    modelo_ia: null,
    revisado_por: 'pendiente_xavier',
    notas_qa: 'Normalizado a dirección única origen->destino (Rudbeck 1679 -> Bailly 1779) y código INFLUYE_EN.'
  }
];

// ── 2. AUDITORÍA DIRECCIONAL Y CRONOLÓGICA DEL RESTO DEL GRAFO ──
const ACTIVE_FORWARD_VERBS = new Set([
  'INFLUYE_EN',
  'INSPIRA_A',
  'ORIGINA',
  'PRECEDE_A',
  'ANTICIPA_A',
  'TRANSMITE_A',
  'TRADUCE_A',
  'SISTEMATIZA_A',
  'GENERA',
  'PRODUCE',
  'ESTRUCTURA'
]);

const hallazgos = [
  {
    id: 'qa-rudbeck-kircher-anacronismo',
    tipo_error: 'anacronismo_direccion_refutacion',
    severidad: 'ALTA',
    entidad_o_relacion_id: KIRCHER_RUDBECK_ID,
    detalle_interno:
      'RESUELTO en Fase 1: Kircher (Mundus Subterraneus, 1665; †1680) figuraba con DESMONTA_A hacia Rudbeck (Atlantica, 1679). Corregido a REAPROPIA_E_INVIERTE con dossier erudito.',
    resuelto: 1
  },
  {
    id: 'qa-rudbeck-bailly-direccion-mixta',
    tipo_error: 'verbo_pasivo_y_direccion_invertida',
    severidad: 'ALTA',
    entidad_o_relacion_id: RUDBECK_BAILLY_ID,
    detalle_interno:
      'RESUELTO en Fase 1: figuraba source=Bailly (1779) -[DERIVA_DE]-> target=Rudbeck (1679) con cartel "← Desde" y flecha "1679 -> 1779". Invertido a source=Rudbeck -> target=Bailly con INFLUYE_EN.',
    resuelto: 1
  }
];

function makeFindingId(prefix, edgeId) {
  const h = crypto.createHash('sha1').update(`${prefix}:${edgeId}`).digest('hex').slice(0, 10);
  return `qa-${prefix}-${h}`;
}

function getBestYear(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

for (const e of edges) {
  if (e.id === KIRCHER_RUDBECK_ID || e.id === RUDBECK_BAILLY_ID) continue;

  const sYs = getBestYear(e.s_ys);
  const sYe = getBestYear(e.s_ye);
  const tYs = getBestYear(e.t_ys);
  const rt = String(e.relation_type || '').toUpperCase();
  const rl = String(e.relation_label || '');
  const rlLow = rl.toLowerCase();
  const bt = String(e.book_or_source_title || '');
  const btLow = bt.toLowerCase();

  // Caso A: verbo activo hacia adelante con año_origen > año_destino (+10 años de margen)
  if (ACTIVE_FORWARD_VERBS.has(rt) && sYs !== null && tYs !== null && sYs > tYs + 10) {
    hallazgos.push({
      id: makeFindingId('act-inv', e.id),
      tipo_error: 'anacronismo_direccion_activa',
      severidad: 'ALTA',
      entidad_o_relacion_id: e.id,
      detalle_interno: `${e.source_label || e.source_id} (${sYs}) -[${rt}]-> ${e.target_label || e.target_id} (${tYs}) | "${rl}" | fuente: "${bt}"`,
      resuelto: 0
    });
  }

  // Caso B: verbo pasivo DERIVA_DE donde origen es ANTERIOR al destino (sYs < tYs - 10)
  if (rt === 'DERIVA_DE' && sYs !== null && tYs !== null && sYs < tYs - 10) {
    hallazgos.push({
      id: makeFindingId('der-inv', e.id),
      tipo_error: 'anacronismo_direccion_pasiva',
      severidad: 'ALTA',
      entidad_o_relacion_id: e.id,
      detalle_interno: `${e.source_label || e.source_id} (${sYs}) -[DERIVA_DE]-> ${e.target_label || e.target_id} (${tYs}) | "${rl}" | fuente: "${bt}"`,
      resuelto: 0
    });
  }

  // Caso C: mezcla de verbo pasivo DERIVA_DE (candidato a normalizar a origen->destino con INFLUYE_EN)
  if (rt === 'DERIVA_DE' && sYs !== null && tYs !== null && sYs > tYs) {
    hallazgos.push({
      id: makeFindingId('verbo-pas', e.id),
      tipo_error: 'verbo_pasivo_mezclado_en_grafo',
      severidad: 'MEDIA',
      entidad_o_relacion_id: e.id,
      detalle_interno: `Verbo pasivo DERIVA_DE (conviene normalizar dirección origen→destino): ${e.source_label || e.source_id} (${sYs}) -[DERIVA_DE]-> ${e.target_label || e.target_id} (${tYs}) | "${rl}"`,
      resuelto: 0
    });
  }

  // Caso D: DESMONTA_A / REFUTA_A donde source muere antes de que target empiece
  if ((rt === 'DESMONTA_A' || rt === 'REFUTA_A') && sYs !== null && tYs !== null && sYe !== null && sYe < tYs - 1) {
    hallazgos.push({
      id: makeFindingId('ref-ana', e.id),
      tipo_error: 'anacronismo_refutacion',
      severidad: 'ALTA',
      entidad_o_relacion_id: e.id,
      detalle_interno: `${e.source_label || e.source_id} (${sYs}–${sYe}) -[${rt}]-> ${e.target_label || e.target_id} (${tYs}) | "${rl}" | fuente: "${bt}"`,
      resuelto: 0
    });
  } else if ((rt === 'DESMONTA_A' || rt === 'REFUTA_A') && sYs !== null && tYs !== null && sYs < tYs - 30) {
    hallazgos.push({
      id: makeFindingId('ref-rev', e.id),
      tipo_error: 'posible_anacronismo_refutacion',
      severidad: 'MEDIA',
      entidad_o_relacion_id: e.id,
      detalle_interno: `Revisar cronología de refutación (${tYs - sYs} años): ${e.source_label || e.source_id} (${sYs}) -[${rt}]-> ${e.target_label || e.target_id} (${tYs}) | "${rl}" | fuente: "${bt}"`,
      resuelto: 0
    });
  }

  // Caso E: Contradicción entre código y matiz
  if (rt === 'DERIVA_DE' && (rlLow.includes('influy') || rlLow.includes('influye') || rlLow.includes('inspiró a') || rlLow.includes('antecedente'))) {
    hallazgos.push({
      id: makeFindingId('cod-mat', e.id),
      tipo_error: 'contradiccion_codigo_matiz',
      severidad: 'MEDIA',
      entidad_o_relacion_id: e.id,
      detalle_interno: `DERIVA_DE con matiz activo: ${e.source_label || e.source_id} -> ${e.target_label || e.target_id} | "${rl}"`,
      resuelto: 0
    });
  }

  if (rt === 'DESMONTA_A' && (rlLow.includes('disputa') || btLow.includes(' vs.') || rlLow.includes(' vs.'))) {
    hallazgos.push({
      id: makeFindingId('dis-des', e.id),
      tipo_error: 'matiz_disputa_en_desmonta',
      severidad: 'BAJA',
      entidad_o_relacion_id: e.id,
      detalle_interno: `Código DESMONTA_A rotulado como disputa mutua: ${e.source_label || e.source_id} (${sYs ?? '?'}) -> ${e.target_label || e.target_id} (${tYs ?? '?'}) | "${rl}" | fuente: "${bt}"`,
      resuelto: 0
    });
  }
}

// ── 3. GENERAR SQL IDEMPOTENTE ──
const sqlLines = [
  '-- =============================================================================',
  '-- SEED IDEMPOTENTE: migrations/0011_seed_rudbeck_dossiers_fase1.sql',
  '-- Generado automáticamente por scripts/seed-grafo-dossiers-fase1.mjs',
  '--  - Corrige ÚNICAMENTE las 2 aristas confirmadas de Olof Rudbeck en bento_edges',
  '--  - Carga/actualiza 2 dossiers eruditos en grafo_relacion_dossiers',
  '--  - Registra etiquetas y hallazgos de auditoría QA (idempotente)',
  '-- =============================================================================',
  '',
  '-- 1) Corrección confirmada #1: Athanasius Kircher (1665) -> Olof Rudbeck (1679)',
  '--    Respeta trigger 6x12 de bento_edges: relation_type=MUTA_EN + sub_arista=reemplaza_o_retoma',
  '--    (El código fino REAPROPIA_E_INVIERTE vive en grafo_relacion_dossiers)',
  `UPDATE bento_edges`,
  `SET source_id = 'node-athanasius-kircher',`,
  `    target_id = 'node-olof-rudbeck',`,
  `    relation_type = 'MUTA_EN',`,
  `    sub_arista = 'reemplaza_o_retoma',`,
  `    relation_label = 'Rudbeck retoma el aparato erudito y el mapa atlántico de Kircher y desplaza el eje hacia Suecia',`,
  `    book_or_source_title = 'Mundus Subterraneus (1665) → Atlantica (1679)'`,
  `WHERE id = ${sqlStr(KIRCHER_RUDBECK_ID)};`,
  '',
  '-- 2) Corrección confirmada #2: Olof Rudbeck (1679) -> Jean-Sylvain Bailly (1779)',
  '--    Respeta trigger 6x12 de bento_edges: relation_type=DERIVA_DE + sub_arista=genealogia_o_influencia',
  '--    con dirección única origen->destino (1679 -> 1779); código fino INFLUYE_EN en grafo_relacion_dossiers',
  `UPDATE bento_edges`,
  `SET source_id = 'node-olof-rudbeck',`,
  `    target_id = 'node-jean-sylvain-bailly',`,
  `    relation_type = 'DERIVA_DE',`,
  `    sub_arista = 'genealogia_o_influencia',`,
  `    relation_label = 'Influyó en la premisa septentrional de Bailly (con giro desde Suecia hacia el norte asiático)',`,
  `    book_or_source_title = 'Atlantica (1679) → Lettres sur l''Atlantide de Platon (1779)'`,
  `WHERE id = ${sqlStr(RUDBECK_BAILLY_ID)};`,
  '',
  '-- 3) Carga idempotente en grafo_relacion_dossiers'
];

for (const d of dossiers) {
  const hash = computeHashFuente(d);
  sqlLines.push(
    `INSERT INTO grafo_relacion_dossiers (`,
    `  id, relacion_id, slug, etiqueta_codigo, etiqueta_humana,`,
    `  fecha_origen, fecha_destino, delta_anios, etiqueta_temporal,`,
    `  matiz_editorial, titulo_cruce, resumen_nivel1, brief_nivel2,`,
    `  tiene_nota_critica, titulo_nota_critica, nota_critica, fuentes_verificadas,`,
    `  destacado, url_articulo, estado, version_prompt, hash_fuente,`,
    `  creado_por, modelo_ia, revisado_por, notas_qa`,
    `) VALUES (`,
    `  ${sqlStr(d.id)}, ${sqlStr(d.relacion_id)}, ${sqlStr(d.slug)}, ${sqlStr(d.etiqueta_codigo)}, ${sqlStr(d.etiqueta_humana)},`,
    `  ${d.fecha_origen}, ${d.fecha_destino}, ${d.delta_anios}, ${sqlStr(d.etiqueta_temporal)},`,
    `  ${sqlStr(d.matiz_editorial)}, ${sqlStr(d.titulo_cruce)}, ${sqlStr(d.resumen_nivel1)}, ${sqlStr(d.brief_nivel2)},`,
    `  ${d.tiene_nota_critica}, ${sqlStr(d.titulo_nota_critica)}, ${sqlStr(d.nota_critica)}, ${sqlStr(JSON.stringify(d.fuentes_verificadas))},`,
    `  ${d.destacado}, ${sqlStr(d.url_articulo)}, ${sqlStr(d.estado)}, ${sqlStr(d.version_prompt)}, ${sqlStr(hash)},`,
    `  ${sqlStr(d.creado_por)}, ${sqlStr(d.modelo_ia)}, ${sqlStr(d.revisado_por)}, ${sqlStr(d.notas_qa)}`,
    `)`,
    `ON CONFLICT(slug) DO UPDATE SET`,
    `  relacion_id = excluded.relacion_id,`,
    `  etiqueta_codigo = excluded.etiqueta_codigo,`,
    `  etiqueta_humana = excluded.etiqueta_humana,`,
    `  fecha_origen = excluded.fecha_origen,`,
    `  fecha_destino = excluded.fecha_destino,`,
    `  delta_anios = excluded.delta_anios,`,
    `  etiqueta_temporal = excluded.etiqueta_temporal,`,
    `  matiz_editorial = excluded.matiz_editorial,`,
    `  titulo_cruce = excluded.titulo_cruce,`,
    `  resumen_nivel1 = excluded.resumen_nivel1,`,
    `  brief_nivel2 = excluded.brief_nivel2,`,
    `  tiene_nota_critica = excluded.tiene_nota_critica,`,
    `  titulo_nota_critica = excluded.titulo_nota_critica,`,
    `  nota_critica = excluded.nota_critica,`,
    `  fuentes_verificadas = excluded.fuentes_verificadas,`,
    `  destacado = excluded.destacado,`,
    `  estado = excluded.estado,`,
    `  version_prompt = excluded.version_prompt,`,
    `  hash_fuente = excluded.hash_fuente,`,
    `  creado_por = excluded.creado_por,`,
    `  revisado_por = excluded.revisado_por,`,
    `  notas_qa = excluded.notas_qa,`,
    `  updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now');`,
    ''
  );

  // Etiqueta de seguimiento
  sqlLines.push(
    `INSERT OR IGNORE INTO grafo_tracking_etiquetas (entidad_tipo, entidad_id, etiqueta, nota)`,
    `VALUES ('relacion_dossier', ${sqlStr(d.id)}, 'correccion_academica_2026_12', 'Carga inicial verificada Fase 1');`,
    `INSERT OR IGNORE INTO grafo_tracking_etiquetas (entidad_tipo, entidad_id, etiqueta, nota)`,
    `VALUES ('relacion_dossier', ${sqlStr(d.id)}, 'pendiente_revision_humana', 'revisado_por = pendiente_xavier');`,
    `INSERT OR IGNORE INTO grafo_tracking_etiquetas (entidad_tipo, entidad_id, etiqueta, nota)`,
    `VALUES ('relacion_dossier', ${sqlStr(d.id)}, 'sin_articulo_web', 'url_articulo IS NULL');`,
    ''
  );
}

sqlLines.push('-- 4) Hallazgos de auditoría QA (2 resueltos + anomalías detectadas en solo lectura)');
for (const h of hallazgos) {
  sqlLines.push(
    `INSERT INTO grafo_qa_hallazgos (id, tipo_error, severidad, entidad_o_relacion_id, detalle_interno, resuelto)`,
    `VALUES (${sqlStr(h.id)}, ${sqlStr(h.tipo_error)}, ${sqlStr(h.severidad)}, ${sqlStr(h.entidad_o_relacion_id)}, ${sqlStr(h.detalle_interno)}, ${h.resuelto})`,
    `ON CONFLICT(id) DO UPDATE SET`,
    `  tipo_error = excluded.tipo_error,`,
    `  severidad = excluded.severidad,`,
    `  detalle_interno = excluded.detalle_interno,`,
    `  resuelto = excluded.resuelto;`
  );
}

const outSqlPath = path.join(REPO_ROOT, 'migrations', '0011_seed_rudbeck_dossiers_fase1.sql');
fs.writeFileSync(outSqlPath, sqlLines.join('\n') + '\n', 'utf8');
console.log(`[SQL] Escrito: ${outSqlPath}`);

// ── 4. REPORTE MARKDOWN Y JSON ──
const docsDir = path.join(REPO_ROOT, 'docs');
if (!fs.existsSync(docsDir)) fs.mkdirSync(docsDir, { recursive: true });

const bySeverity = { ALTA: 0, MEDIA: 0, BAJA: 0 };
const byType = {};
for (const h of hallazgos) {
  if (h.resuelto === 0) bySeverity[h.severidad] = (bySeverity[h.severidad] || 0) + 1;
  byType[h.tipo_error] = (byType[h.tipo_error] || 0) + 1;
}

const mdLines = [
  '# Reporte de Auditoría QA Direccional — Fase 1 (`tgp-bento-graph`)',
  '',
  `- **Aristas auditadas:** ${edges.length}`,
  `- **Correcciones confirmadas aplicadas (solo Rudbeck):** 2 (\`kircher-rudbeck\`, \`rudbeck-bailly\`)`,
  `- **Anomalías pendientes registradas en \`grafo_qa_hallazgos\`:** ${hallazgos.filter((h) => h.resuelto === 0).length} (ALTA: ${bySeverity.ALTA} · MEDIA: ${bySeverity.MEDIA} · BAJA: ${bySeverity.BAJA})`,
  '',
  '## Distribución actual de `relation_type`',
  '| Código | Cantidad |',
  '|---|---|',
  ...Object.entries(typeCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `| \`${k}\` | ${v} |`),
  '',
  '## Hallazgos por tipo',
  '| Tipo de error | Cantidad |',
  '|---|---|',
  ...Object.entries(byType)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `| \`${k}\` | ${v} |`),
  '',
  '## Hallazgos detallados',
  '| Estado | Severidad | Tipo | Relación ID | Detalle |',
  '|---|---|---|---|---|',
  ...hallazgos.map(
    (h) =>
      `| ${h.resuelto ? '✅ Resuelto' : '⏳ Pendiente'} | **${h.severidad}** | \`${h.tipo_error}\` | \`${h.entidad_o_relacion_id}\` | ${h.detalle_interno.replace(/\|/g, '\\|')} |`
  ),
  ''
];

const outMdPath = path.join(docsDir, 'grafo-qa-audit-fase1.md');
fs.writeFileSync(outMdPath, mdLines.join('\n'), 'utf8');
console.log(`[MD]  Escrito: ${outMdPath}`);

const outJsonPath = path.join(REPO_ROOT, 'scratch', 'grafo-qa-audit-fase1.json');
fs.mkdirSync(path.dirname(outJsonPath), { recursive: true });
fs.writeFileSync(
  outJsonPath,
  JSON.stringify({ total_edges: edges.length, typeCounts, bySeverity, byType, hallazgos }, null, 2),
  'utf8'
);
console.log(`[JSON] Escrito: ${outJsonPath}`);
console.log(`[RESUMEN] Hallazgos totales: ${hallazgos.length} (resueltos: 2, pendientes: ${hallazgos.length - 2})`);
console.log('[RESUMEN] Severidades pendientes:', bySeverity);
