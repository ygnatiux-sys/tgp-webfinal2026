#!/usr/bin/env node
/**
 * scripts/merge-escolastica-cara-a-cara-d1.mjs
 * 1) Busca en Wikimedia Commons retratos para los 5 nodos sin P18 (Pedro Damián, Champeaux, Siger, Martín de Dacia, Jan Pinborg) -> WebP -> R2.
 * 2) Fusiona en enriched_data (sin borrar nada existente) las notas exactas de Gemini del mapa Cara a Cara (Tesis vs Fricción) + obras y aristas.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';

const ROOT_DIR = process.cwd();
const WRANGLER_BIN = path.join(ROOT_DIR, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const R2_BUCKET = 'tgp-storage';
const R2_PUBLIC_BASE = 'https://storage.thegreatpuzzleproject.com';
const UA = 'TheGreatPuzzleProjectBot/1.0 (https://thegreatpuzzleproject.com)';
const TMP_DIR = path.join(ROOT_DIR, 'scratch', 'escolastica-cara-a-cara');
fs.mkdirSync(TMP_DIR, { recursive: true });

const MISSING_IMG_SEARCH = [
  { slug: 'pedro-damian', query: 'Peter Damian saint' },
  { slug: 'guillermo-de-champeaux', query: 'William of Champeaux' },
  { slug: 'siger-de-brabante', query: 'Siger of Brabant' },
  { slug: 'martin-de-dacia', query: 'Martin of Dacia' },
  { slug: 'jan-pinborg', query: 'Jan Pinborg' },
];

const GEMINI_NOTES = [
  {
    slug: 'lanfranco-de-bec',
    rol_arena: 'TESIS',
    arena: 'Siglo XI · Lenguaje y Dogma (Francia / Italia)',
    nota_curatorial_gemini: 'Defiende la subordinación estricta de las artes liberales a la revelación; la gramática no puede dictar las leyes de lo sagrado.',
    arista_dirigida_gemini: 'DESMONTA_A (Refuta o corrige a) Berengario de Tours',
    obra_fuente_gemini: 'Lanfranco de Bec, De corpore et sanguine Domini (c. 1063)',
  },
  {
    slug: 'pedro-damian',
    rol_arena: 'TESIS',
    arena: 'Siglo XI · Lenguaje y Dogma (Francia / Italia)',
    nota_curatorial_gemini: 'Acompaña a Lanfranco de Bec defendiendo la subordinación estricta de las artes liberales a la revelación; la gramática no puede dictar las leyes de lo sagrado.',
    arista_dirigida_gemini: 'DESMONTA_A (Refuta o corrige a) Berengario de Tours',
    obra_fuente_gemini: 'Lanfranco de Bec, De corpore et sanguine Domini (c. 1063)',
  },
  {
    slug: 'berengario-de-tours',
    rol_arena: 'FRICCION',
    arena: 'Siglo XI · Lenguaje y Dogma (Francia / Italia)',
    nota_curatorial_gemini: 'Aplica las categorías de la grammatica y la dialéctica aristotélico-boeciana para cuestionar la presencia real en la Eucaristía.',
    arista_dirigida_gemini: 'Refutado por Lanfranco de Bec (DESMONTA_A)',
    obra_fuente_gemini: 'Lanfranco de Bec, De corpore et sanguine Domini (c. 1063)',
  },
  {
    slug: 'pedro-abelardo',
    rol_arena: 'TESIS',
    arena: 'Siglo XII · La Querella de los Universales (París)',
    nota_curatorial_gemini: 'Fundador de la logica modernorum; mediante la erística y el análisis semántico (sermo frente a vox), reduce los universales a predicados del lenguaje y no a cosas reales.',
    arista_dirigida_gemini: 'DESMONTA_A (Refuta o corrige a) Guillermo de Champeaux',
    obra_fuente_gemini: 'Pedro Abelardo, Logica Ingredientibus y Historia calamitatum (c. 1118–1132)',
  },
  {
    slug: 'guillermo-de-champeaux',
    rol_arena: 'FRICCION',
    arena: 'Siglo XII · La Querella de los Universales (París)',
    nota_curatorial_gemini: 'Maestro realista de la escuela catedralicia de París, obligado por las refutaciones públicas de Abelardo a reformular su doctrina.',
    arista_dirigida_gemini: 'Refutado por Pedro Abelardo (DESMONTA_A)',
    obra_fuente_gemini: 'Pedro Abelardo, Logica Ingredientibus y Historia calamitatum (c. 1118–1132)',
  },
  {
    slug: 'tomas-de-aquino',
    rol_arena: 'TESIS',
    arena: 'Siglo XIII · Averroísmo Latino y Gramática Especulativa (París, 1270–1277)',
    nota_curatorial_gemini: 'Articula la síntesis entre fe y razón, combatiendo la autonomía radical de la Facultad de Artes. También blanco del giro nominalista de Ockham en el siglo XIV.',
    arista_dirigida_gemini: 'DESMONTA_A Siger de Brabante · Refutado por Ockham',
    obra_fuente_gemini: 'Tomás de Aquino, De unitate intellectus contra Averroistas (1270)',
  },
  {
    slug: 'etienne-tempier',
    rol_arena: 'TESIS',
    arena: 'Siglo XIII · Averroísmo Latino y Gramática Especulativa (París, 1270–1277)',
    nota_curatorial_gemini: 'Obispo de París; articula el freno institucional contra la autonomía radical de la Facultad de Artes mediante el Syllabus de 1277.',
    arista_dirigida_gemini: 'CONDENA_A (Censura institucionalmente a) Siger de Brabante y Boecio de Dacia',
    obra_fuente_gemini: 'Syllabus de Étienne Tempier (219 tesis condenadas en 1277)',
  },
  {
    slug: 'siger-de-brabante',
    rol_arena: 'FRICCION',
    arena: 'Siglo XIII · Averroísmo Latino y Gramática Especulativa (París, 1270–1277)',
    nota_curatorial_gemini: 'Líder de los artistas parisinos junto a Boecio de Dacia; blanco del tratado de Tomás de Aquino y de las condenas de 1277.',
    arista_dirigida_gemini: 'Refutado por Tomás (DESMONTA_A) · Condenado por Tempier (CONDENA_A)',
    obra_fuente_gemini: 'Tomás de Aquino, De unitate intellectus (1270) · Syllabus 1277',
  },
  {
    slug: 'boecio-de-dacia',
    rol_arena: 'FRICCION',
    arena: 'Siglo XIII · Averroísmo Latino y Gramática Especulativa (París, 1270–1277)',
    nota_curatorial_gemini: 'Líder de los modistae (gramáticos especulativos que estudian los modi significandi, los modos de significar del lenguaje).',
    arista_dirigida_gemini: 'Condenado por Tempier (CONDENA_A) · Reconstruido por Jan Pinborg',
    obra_fuente_gemini: 'Syllabus de Étienne Tempier (219 tesis condenadas en 1277)',
  },
  {
    slug: 'guillermo-de-ockham',
    rol_arena: 'TESIS',
    arena: 'Siglo XIV · El Giro Nominalista (Oxford / Aviñón)',
    nota_curatorial_gemini: 'Desmantela el realismo metafísico mediante la teoría lógica de la suppositio (la función referencial de los términos en la proposición) y el principio de economía explicativa.',
    arista_dirigida_gemini: 'DESMONTA_A (Refuta o corrige a) Tomás de Aquino y Juan Duns Escoto',
    obra_fuente_gemini: 'Guillermo de Ockham, Summa Logicae (c. 1323)',
  },
  {
    slug: 'juan-duns-escoto',
    rol_arena: 'FRICCION',
    arena: 'Siglo XIV · El Giro Nominalista (Oxford / Aviñón)',
    nota_curatorial_gemini: 'Junto a Tomás de Aquino representa el edificio metafísico de las esencias y naturalezas comunes del siglo XIII desmontado por Ockham.',
    arista_dirigida_gemini: 'Refutado por Guillermo de Ockham (DESMONTA_A)',
    obra_fuente_gemini: 'Guillermo de Ockham, Summa Logicae (c. 1323)',
  },
  {
    slug: 'alain-de-libera',
    rol_arena: 'TESIS',
    arena: 'Siglo XX · El Espejo Historiográfico (París / Toronto)',
    nota_curatorial_gemini: 'Reconstruye el Medioevo desde la Facultad de Artes, la lógica y la erística árabe-latina, rompiendo la centralidad exclusiva de la teología.',
    arista_dirigida_gemini: 'REVISA_A (Cuestiona el marco historiográfico de) Étienne Gilson',
    obra_fuente_gemini: 'Alain de Libera, Pensar en la Edad Media (1991)',
  },
  {
    slug: 'etienne-gilson',
    rol_arena: 'FRICCION',
    arena: 'Siglo XX · El Espejo Historiográfico (París / Toronto)',
    nota_curatorial_gemini: 'Arquitecto del neotomismo histórico y de la categoría de «filosofía cristiana», cuya narrativa ordena el Medioevo hacia Tomás de Aquino.',
    arista_dirigida_gemini: 'Revisado por Alain de Libera (REVISA_A)',
    obra_fuente_gemini: 'Étienne Gilson, La filosofía en la Edad Media (1944)',
  },
  {
    slug: 'pedro-hispano',
    rol_arena: 'SISTEMATIZADOR',
    arena: 'Siglo XIII · Lógica de los términos',
    nota_curatorial_gemini: 'Autor de Summulae Logicales; sistematiza y formaliza el método lógico heredado de Pedro Abelardo.',
    arista_dirigida_gemini: 'SISTEMATIZA_A (Toma y formaliza el método de) Pedro Abelardo',
    obra_fuente_gemini: 'Pedro Hispano, Summulae Logicales',
  },
];

function sqlVal(v) {
  if (v === null || v === undefined) return 'NULL';
  return `'${String(v).replace(/'/g, "''")}'`;
}

function stripHtml(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function searchAndUploadCommons(slug, query) {
  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&gsrlimit=5&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=900&format=json`;
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) return null;
    const d = await res.json();
    const hits = Object.values(d?.query?.pages || {})
      .map((p) => ({ title: p.title, info: p.imageinfo?.[0] }))
      .filter((x) => x.info?.thumburl && /\.(jpg|jpeg|png)$/i.test(x.title));
    for (const h of hits) {
      try {
        const imgRes = await fetch(h.info.thumburl, { headers: { 'User-Agent': UA } });
        if (!imgRes.ok) continue;
        const webp = await sharp(Buffer.from(await imgRes.arrayBuffer()))
          .resize({ width: 800, withoutEnlargement: true })
          .webp({ quality: 84 })
          .toBuffer();
        const key = `bento-graph/nodes/${slug}.webp`;
        const tmpFile = path.join(TMP_DIR, `${slug}.webp`);
        fs.writeFileSync(tmpFile, webp);
        execFileSync(
          process.execPath,
          [WRANGLER_BIN, 'r2', 'object', 'put', `${R2_BUCKET}/${key}`, '--file', tmpFile, '--content-type', 'image/webp', '--remote'],
          { cwd: ROOT_DIR, stdio: 'pipe' }
        );
        const meta = h.info.extmetadata || {};
        console.log(`  ✓ [R2 Commons] ${slug} -> ${key} (${h.title})`);
        return {
          key,
          publicUrl: `${R2_PUBLIC_BASE}/${key}`,
          artist: stripHtml(meta.Artist?.value || meta.Credit?.value || '').slice(0, 100) || 'Wikimedia Commons',
          license: stripHtml(meta.LicenseShortName?.value || '').slice(0, 60) || 'Public domain',
        };
      } catch {}
    }
  } catch {}
  console.log(`  · [Sin hit en Commons] ${slug}`);
  return null;
}

async function main() {
  const sqlLines = [];

  console.log('=== 1. Buscando retratos faltantes en Wikimedia Commons -> R2 ===');
  for (const m of MISSING_IMG_SEARCH) {
    const r2 = await searchAndUploadCommons(m.slug, m.query);
    if (r2) {
      sqlLines.push(
        `UPDATE bento_nodes SET r2_thumb_key = ${sqlVal(r2.key)}, primary_image_url = ${sqlVal(r2.publicUrl)}, img_autor = ${sqlVal(r2.artist)}, img_licencia = ${sqlVal(r2.license)}, actualizado_en = datetime('now') WHERE slug = ${sqlVal(m.slug)};`
      );
    }
  }

  console.log('\n=== 2. Fusionando notas Cara a Cara de Gemini en D1 (sin pérdida) ===');
  const slugsSql = GEMINI_NOTES.map((x) => sqlVal(x.slug)).join(',');
  const outRaw = execFileSync(
    process.execPath,
    [
      WRANGLER_BIN, 'd1', 'execute', 'tgp-bento-graph', '--remote', '--json',
      '--command', `SELECT slug, enriched_data FROM bento_nodes WHERE slug IN (${slugsSql});`,
    ],
    { cwd: ROOT_DIR, encoding: 'utf8' }
  );
  const rows = JSON.parse(outRaw)?.[0]?.results || [];
  const bySlug = new Map(rows.map((r) => [r.slug, r.enriched_data]));

  for (const g of GEMINI_NOTES) {
    let current = {};
    try {
      current = bySlug.get(g.slug) ? JSON.parse(bySlug.get(g.slug)) : {};
    } catch {
      current = {};
    }
    const merged = {
      ...current,
      rol_arena: g.rol_arena,
      arena_escolastica: g.arena,
      nota_curatorial_gemini: g.nota_curatorial_gemini,
      arista_dirigida_gemini: g.arista_dirigida_gemini,
      obra_fuente_gemini: g.obra_fuente_gemini,
    };
    sqlLines.push(
      `UPDATE bento_nodes SET enriched_data = ${sqlVal(JSON.stringify(merged))}, enriched_at = datetime('now'), actualizado_en = datetime('now') WHERE slug = ${sqlVal(g.slug)};`
    );
  }

  const sqlFile = path.join(TMP_DIR, 'merge-escolastica-cara-a-cara.sql');
  fs.writeFileSync(sqlFile, sqlLines.join('\n') + '\n', 'utf8');
  console.log(`\n📝 Ejecutando ${sqlLines.length} sentencias en D1...`);
  execFileSync(
    process.execPath,
    [WRANGLER_BIN, 'd1', 'execute', 'tgp-bento-graph', '--remote', `--file=${sqlFile}`],
    { cwd: ROOT_DIR, stdio: 'inherit' }
  );
  console.log('✅ Sala La Arena Escolástica enriquecida en D1 + R2.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
