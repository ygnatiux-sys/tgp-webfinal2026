/**
 * scripts/exportar-revista-webp.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * PROCESADOR LOCAL DESK: CONVERTIR ARRAY DE IMÁGENES A .WEBP & PACKAGING
 *
 * Utiliza sharp (ya instalado en el proyecto) para procesar un lote de URLs
 * de Wikimedia Commons, convertirlas a WebP optimizado (q82) en disco local,
 * y ensamblar la revista seleccionada en una carpeta lista para distribuir.
 *
 * Uso:
 *   node scripts/exportar-revista-webp.mjs --query "Teotihuacan" --out "./revistas/teotihuacan"
 * ─────────────────────────────────────────────────────────────────────────────
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : fallback;
}

const query = getArg('--query', 'Teotihuacan');
const outDir = path.resolve(process.cwd(), getArg('--out', './dist-revista-desk'));
const limit = parseInt(getArg('--limit', '12'), 10);

console.log(`\n\x1b[36m================================================================`);
console.log(`  TGP SCRIPTORIUM: EXPORTADOR LOCAL WEBP (SHARP DESK-FIRST)`);
console.log(`================================================================\x1b[0m\n`);
console.log(`• Término de búsqueda: \x1b[33m${query}\x1b[0m`);
console.log(`• Carpeta de destino:  \x1b[32m${outDir}\x1b[0m`);
console.log(`• Lote de láminas:     \x1b[35m${limit}\x1b[0m\n`);

async function run() {
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const imgOutDir = path.join(outDir, 'imagenes-webp');
  if (!fs.existsSync(imgOutDir)) {
    fs.mkdirSync(imgOutDir, { recursive: true });
  }

  console.log(`[1/4] Consultando API de Wikimedia Commons directamente...`);
  const apiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=${limit}&gsrnamespace=6&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1280&format=json&origin=*`;
  
  const res = await fetch(apiUrl, {
    headers: { 'User-Agent': 'TGP-Desk-Curator/1.0 (contacto@thegreatpuzzleproject.com)' }
  });

  if (!res.ok) {
    throw new Error(`Fallo en Commons API: ${res.statusText}`);
  }

  const data = await res.json();
  const pages = Object.values(data.query?.pages || {});
  console.log(`✓ Encontradas ${pages.length} láminas para procesar.`);

  const metadataList = [];

  console.log(`\n[2/4] Descargando y convirtiendo array a .WebP (calidad 82)...`);
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const info = p.imageinfo?.[0] || {};
    const meta = info.extmetadata || {};
    const downloadUrl = info.thumburl || info.url;
    const titleClean = (p.title || '').replace(/^File:/i, '').replace(/\.[^/.]+$/, '').replace(/_/g, ' ');
    const filename = `lamina_${String(i + 1).padStart(2, '0')}.webp`;
    const targetFile = path.join(imgOutDir, filename);

    process.stdout.write(`  [${i + 1}/${pages.length}] Descargando "${titleClean.slice(0, 30)}..." `);

    try {
      const imgRes = await fetch(downloadUrl);
      const buffer = Buffer.from(await imgRes.arrayBuffer());
      
      const beforeKB = (buffer.length / 1024).toFixed(1);
      
      // Conversión con sharp a WebP q82
      await sharp(buffer)
        .webp({ quality: 82, effort: 4 })
        .toFile(targetFile);

      const afterStats = fs.statSync(targetFile);
      const afterKB = (afterStats.size / 1024).toFixed(1);
      const savedPct = Math.round((1 - afterStats.size / buffer.length) * 100);

      console.log(`-> \x1b[32m${afterKB} KB\x1b[0m (ahorro \x1b[33m${savedPct}%\x1b[0m)`);

      metadataList.push({
        numero: i + 1,
        archivo: filename,
        titulo: titleClean,
        autor: (meta.Artist?.value || 'Wikimedia Commons').replace(/<[^>]*>?/gm, ''),
        licencia: meta.UsageTerms?.value || meta.LicenseShortName?.value || 'CC-BY-SA',
        urlOrigen: info.url
      });

    } catch (err) {
      console.log(`\x1b[31mError: ${err.message}\x1b[0m`);
    }
  }

  console.log(`\n[3/4] Generando manifiesto editorial de metadatos...`);
  const manifestPath = path.join(outDir, 'manifiesto_editorial.json');
  fs.writeFileSync(manifestPath, JSON.stringify({
    coleccion: query,
    generadoEl: new Date().toISOString(),
    totalLaminas: metadataList.length,
    laminas: metadataList
  }, null, 2), 'utf-8');
  console.log(`✓ Manifiesto guardado en: ${manifestPath}`);

  console.log(`\n[4/4] Copiando visor de revista autónomo...`);
  const templateSource = path.resolve(process.cwd(), 'public/revistero-estilos/apple-dual-bento.html');
  if (fs.existsSync(templateSource)) {
    const destHtml = path.join(outDir, 'index.html');
    fs.copyFileSync(templateSource, destHtml);
    console.log(`✓ Visor de revista embebido en: ${destHtml}`);
  }

  console.log(`\n\x1b[32m>>> ¡PROCESO FINALIZADO CON ÉXITO!\x1b[0m`);
  console.log(`Podés abrir tu revista en local haciendo doble clic en:\n\x1b[36mfile:///${outDir.replace(/\\/g, '/')}/index.html\x1b[0m\n`);
}

run().catch((e) => {
  console.error('\x1b[31mError fatal:\x1b[0m', e);
  process.exit(1);
});
