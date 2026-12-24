#!/usr/bin/env node
/**
 * scripts/sync-eros-regimen-d1.mjs
 * Fusiona (sin borrar ningún campo existente) los atributos filtrables:
 *   regimen_circulacion, soporte, repositorio_libre
 * en enriched_data de los 67 nodos de `erotica-oriente-occidente`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT_DIR = process.cwd();
const WRANGLER_BIN = path.join(ROOT_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

const ATTRS = [
  ['safo-de-lesbos', 'Ritual/Mítico', 'Papiro / transmisión fragmentaria', 'Project Gutenberg / Wikisource'],
  ['aristofanes', 'Cortesano/Satírico', 'Teatro cívico / manuscrito', 'Project Gutenberg / Wikisource'],
  ['catulo', 'Cortesano/Satírico', 'Manuscrito latino', 'Project Gutenberg / Wikisource'],
  ['ovidio', 'Cortesano/Satírico', 'Rollo / códice latino', 'Project Gutenberg / Wikisource'],
  ['petronio', 'Cortesano/Satírico', 'Manuscrito fragmentario', 'Project Gutenberg / Wikisource'],
  ['marcial', 'Cortesano/Satírico', 'Códice epigramático', 'Project Gutenberg / Wikisource'],
  ['luciano-de-samosata', 'Cortesano/Satírico', 'Manuscrito griego', 'Project Gutenberg / Wikisource'],
  ['apuleyo', 'Cortesano/Satírico', 'Manuscrito latino', 'Project Gutenberg / Wikisource'],
  ['longo-de-lesbos', 'Cortesano/Satírico', 'Manuscrito griego', 'Project Gutenberg / Wikisource'],
  ['vatsyayana', 'Médico-filosófico', 'Manuscrito sánscrito / impreso clandestino en 1883', 'Project Gutenberg / Internet Archive'],
  ['andres-el-capellan', 'Cortesano/Satírico', 'Códice latino', 'Internet Archive / Gallica'],
  ['fabliaux-medievales', 'Cortesano/Satírico', 'Oralidad juglaresca / manuscrito / edición Gallica', 'Gallica (6 tomos)'],
  ['giovanni-boccaccio', 'Cortesano/Satírico', 'Manuscrito / impreso', 'Project Gutenberg / Wikisource'],
  ['geoffrey-chaucer', 'Cortesano/Satírico', 'Manuscrito medieval', 'Project Gutenberg'],
  ['muhammad-al-nafzawi', 'Médico-filosófico', 'Manuscrito árabe / ediciones europeas de 1886–1907', 'Gallica / Internet Archive'],
  ['pietro-aretino', 'Clandestino/Censurado', 'Impreso veneciano', 'Internet Archive / Gallica'],
  ['margarita-de-navarra', 'Cortesano/Satírico', 'Impreso renacentista', 'Gallica / Internet Archive'],
  ['denis-diderot', 'Clandestino/Censurado', 'Impreso clandestino', 'Project Gutenberg (n.º 37491) / Gallica'],
  ['john-cleland', 'Clandestino/Censurado', 'Impreso comercial urbano / clandestino', 'Project Gutenberg (n.º 25305) / Internet Archive'],
  ['dominique-vivant-denon', 'Cortesano/Satírico', 'Impreso literario', 'Project Gutenberg / Wikisource / Gallica'],
  ['pierre-choderlos-de-laclos', 'Cortesano/Satírico', 'Impreso', 'Project Gutenberg / Gallica'],
  ['giacomo-casanova', 'Cortesano/Satírico', 'Manuscrito / ediciones póstumas expurgadas y completas', 'Project Gutenberg / Gallica'],
  ['marques-de-sade', 'Clandestino/Censurado', 'Manuscrito confiscado / impreso prohibido', 'Gallica / Internet Archive'],
  ['theophile-gautier', 'Comercial urbano', 'Prensa literaria / libro impreso', 'Gallica / Project Gutenberg'],
  ['charles-baudelaire', 'Clandestino/Censurado', 'Impreso clandestino belga', 'Gallica / Wikisource / Internet Archive'],
  ['leopold-von-sacher-masoch', 'Comercial urbano', 'Libro impreso / traducciones históricas', 'Project Gutenberg'],
  ['joseph-sheridan-le-fanu', 'Comercial urbano', 'Revista literaria / libro impreso', 'Project Gutenberg (n.º 10007)'],
  ['guy-de-maupassant', 'Comercial urbano', 'Prensa y volumen de cuentos', 'Gallica / Project Gutenberg'],
  ['rachilde', 'Clandestino/Censurado', 'Impreso belga / edición francesa posterior', 'Gallica (bpt6k768393) / Internet Archive'],
  ['oscar-wilde', 'Clandestino/Censurado', 'Impreso ilustrado / teatro prohibido', 'Project Gutenberg / Wikisource'],
  ['pierre-louys', 'Comercial urbano', 'Impreso de bibliófilo y comercial', 'Project Gutenberg (n.º 4708 y 26685) / Gallica'],
  ['aubrey-beardsley', 'Comercial urbano', 'Revista ilustrada / edición póstuma clandestina', 'Project Gutenberg (n.º 50060)'],
  ['kate-chopin', 'Clandestino/Censurado', 'Manuscrito guardado en cajón / libro repudiado', 'Wikisource / Project Gutenberg'],
  ['memorias-de-una-princesa-rusa', 'Clandestino/Censurado', 'Impreso subterráneo de tirada limitada', 'Solo metadatos / repositorios bibliográficos (no apto para voz en la nube)'],
  ['the-romance-of-lust', 'Clandestino/Censurado', 'Impreso clandestino', 'Solo análisis bibliográfico (no apto para voz en la nube)'],
  ['the-pearl', 'Clandestino/Censurado', 'Revista mensual ilegal', 'Internet Archive (solo análisis historiográfico)'],
  ['my-secret-life', 'Clandestino/Censurado', 'Edición privada de escasos ejemplares', 'Solo análisis historiográfico (no apto para voz en la nube)'],
  ['teleny', 'Clandestino/Censurado', 'Impreso clandestino (200 ejemplares)', 'Internet Archive (solo análisis historiográfico)'],
  ['erotika-biblion-society', 'Clandestino/Censurado', 'Imprenta clandestina y suscripción privada', 'Repertorios de Alfred Rose (1936) y Peter Mendes (1993)'],
  ['enfer-bnf', 'Clandestino/Censurado', 'Estantería reservada estatal / hoy parcialmente en Gallica', 'Gallica (BnF)'],
  ['private-case-british-museum', 'Clandestino/Censurado', 'Fondo bibliográfico restringido', 'Catálogo de la British Library'],
  ['grove-press', 'Comercial urbano', 'Libro de bolsillo comercial', 'Solo referencia histórica (protegido según ediciones)'],
  ['la-sonrisa-vertical', 'Comercial urbano', 'Colección editorial en papel (marca vigente bajo Grupo Planeta)', 'Derechos reservados (no libre)'],
  ['ekaterina-dashkova', 'Cortesano/Satírico', 'Manuscrito memorístico / impreso', 'Internet Archive'],
  ['maria-pavlovna-romanova', 'Comercial urbano', 'Libro impreso', 'Internet Archive (verificar derechos según país)'],
  ['elizaveta-landa', 'Comercial urbano', 'Libro impreso', 'Derechos reservados'],
  ['antoine-galland', 'Cortesano/Satírico', 'Impreso parisino', 'Gallica / Project Gutenberg'],
  ['richard-francis-burton', 'Clandestino/Censurado', 'Ediciones privadas por suscripción (falsa pie de imprenta en Benarés)', 'Project Gutenberg / Internet Archive'],
  ['joseph-charles-mardrus', 'Comercial urbano', 'Edición impresa en 16 volúmenes', 'Gallica / Wikisource'],
  ['las-mil-y-una-noches', 'Cortesano/Satírico', 'Oralidad / manuscrito árabe', 'Project Gutenberg / Gallica / Wikisource'],
  ['ahmad-al-tifashi', 'Médico-filosófico', 'Manuscrito árabe', 'Manuscritos digitalizados en Gallica / Internet Archive'],
  ['papiros-amorosos-reino-nuevo', 'Cortesano/Satírico', 'Papiro hierático', 'Traducciones académicas en Internet Archive'],
  ['papiro-satirico-erotico-turin', 'Cortesano/Satírico', 'Papiro pintado', 'Museo Egipcio de Turín / Wikimedia Commons'],
  ['tradicion-oral-erotica-subsahariana', 'Ritual/Mítico', 'Oralidad / textil / canto iniciático', 'Archivos etnográficos abiertos'],
  ['manuscritos-mawangdui-fangzhongshu', 'Médico-filosófico', 'Seda y tablillas de bambú', 'Ediciones críticas sinológicas'],
  ['jin-ping-mei', 'Clandestino/Censurado', 'Impreso xilográfico', 'Wikisource (chino) / Internet Archive (traducciones históricas)'],
  ['li-yu', 'Clandestino/Censurado', 'Impreso xilográfico', 'Wikisource (chino) / Internet Archive'],
  ['ihara-saikaku', 'Comercial urbano', 'Libro xilográfico ilustrado', 'Wikisource / Internet Archive'],
  ['shunga-enpon-moronobu', 'Comercial urbano', 'Xilografía / libro ilustrado', 'Wikimedia Commons / British Museum Open Data'],
  ['jayadeva', 'Ritual/Mítico', 'Manuscrito sánscrito / canto ritual', 'Project Gutenberg / Internet Archive'],
  ['kalyanamalla', 'Médico-filosófico', 'Manuscrito sánscrito / edición privada inglesa de 1885', 'Project Gutenberg / Internet Archive'],
  ['cantares-mexicanos-cuecuechcuicatl', 'Ritual/Mítico', 'Oralidad transcrita al alfabeto latino', 'Biblioteca Digital Mundial / UNAM (ediciones críticas)'],
  ['historia-del-tohuenyo', 'Ritual/Mítico', 'Códice bilingüe náhuatl-español', 'Biblioteca Digital Mundial / UNAM'],
  ['cantares-de-dzitbalche', 'Ritual/Mítico', 'Manuscrito en caracteres latinos', 'Edición crítica de Alfredo Barrera Vásquez (1965)'],
  ['manuscrito-de-huarochiri', 'Ritual/Mítico', 'Manuscrito quechua', 'Biblioteca Digital Hispánica (BNE)'],
  ['francisco-de-avila', 'Clandestino/Censurado', 'Expediente eclesiástico colonial', 'Biblioteca Digital Hispánica (BNE)'],
  ['ceramica-erotica-moche', 'Ritual/Mítico', 'Cerámica funeraria', 'Catálogo abierto del Museo Larco / Wikimedia Commons'],
];

const sqlVal = (v) => `'${String(v).replace(/'/g, "''")}'`;
const slugsSql = ATTRS.map((a) => sqlVal(a[0])).join(',');

const outRaw = execFileSync(
  process.execPath,
  [WRANGLER_BIN, 'd1', 'execute', 'tgp-bento-graph', '--remote', '--json', '--command', `SELECT slug, enriched_data FROM bento_nodes WHERE slug IN (${slugsSql});`],
  { cwd: ROOT_DIR, encoding: 'utf8' }
);
const rows = JSON.parse(outRaw)?.[0]?.results || [];
const bySlug = new Map(rows.map((r) => [r.slug, r.enriched_data]));

const sqlLines = [];
for (const [slug, regimen, soporte, repo] of ATTRS) {
  if (!bySlug.has(slug)) continue;
  let cur = {};
  try { cur = bySlug.get(slug) ? JSON.parse(bySlug.get(slug)) : {}; } catch {}
  const merged = { ...cur, regimen_circulacion: regimen, soporte, repositorio_libre: repo };
  sqlLines.push(
    `UPDATE bento_nodes SET enriched_data = ${sqlVal(JSON.stringify(merged))}, enriched_at = datetime('now'), actualizado_en = datetime('now') WHERE slug = ${sqlVal(slug)};`
  );
}

const sqlFile = path.join(ROOT_DIR, 'scratch', 'sync-eros-regimen.sql');
fs.mkdirSync(path.dirname(sqlFile), { recursive: true });
fs.writeFileSync(sqlFile, sqlLines.join('\n') + '\n', 'utf8');
console.log(`📝 Sincronizando regimen_circulacion/soporte/repositorio_libre en ${sqlLines.length} nodos...`);
execFileSync(
  process.execPath,
  [WRANGLER_BIN, 'd1', 'execute', 'tgp-bento-graph', '--remote', `--file=${sqlFile}`],
  { cwd: ROOT_DIR, stdio: 'inherit' }
);
console.log('✅ Sincronización completada sin pérdida de datos.');
