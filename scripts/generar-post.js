/**
 * scripts/generar-post.js
 *
 * TGP Hemeroteca — Taller Cognitivo Unificado & Seguro (Desk Local)
 * Motores de Texto: Gemini 2.5 Flash (Rápido) / Gemini 3.1 Pro (Erudito)
 * Curaduría Visual Blindada:
 *   - Golden Wiki (CirrusSearch) con transmutación WebP + R2
 *   - Fallback activo a Google Imagen 3 (Sintética) con transmutación WebP + R2
 *   - Cero URLs estáticas ciegas de fallback: si no hay imagen, draft: true y coverImage: ""
 *
 * Uso: node scripts/generar-post.js
 */

import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import { transmuteRemoteToR2, uploadBufferToR2Webp } from '../src/lib/vault-r2.mjs';
import { searchWikimediaImages } from '../src/lib/wikimediaSearch.mjs';
import { orquestarTaxonomiaFlash, imprimirFichaUbicacionExacta } from '../src/lib/tgp-router-oracle.mjs';

// Cargar .env de forma nativa
function loadEnv() {
  if (process.env.GEMINI_API_KEY) return;
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
        if (m && !process.env[m[1]]) {
          process.env[m[1]] = (m[2] || '').trim().replace(/^['"]|['"]$/g, '');
        }
      }
    }
  } catch {}
}
loadEnv();

// ─── SLUGIFY UNICODE ──────────────────────────────────────────────────────────
const slugify = (text) =>
  text
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

// ─── GENERADOR DE IMAGEN SINTÉTICA (GEMINI FLASH IMAGE) ─────────────────────
async function generarImagenBanana(apiKey, prompt, slug) {
  console.log('  🍌 Conectando con Google Image Engine (Gemini Flash Image)...');
  try {
    const modelsToTry = ['gemini-2.5-flash-image', 'gemini-3.1-flash-image-preview', 'gemini-3.1-flash-image'];
    let b64 = null;

    for (const model of modelsToTry) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [{ text: `${prompt}. Aspect ratio 16:9, ultra-detailed architectural photography, dark academia.` }]
            }]
          })
        });

        if (res.ok) {
          const data = await res.json();
          const parts = data.candidates?.[0]?.content?.parts || [];
          for (const p of parts) {
            if (p.inlineData?.data) {
              b64 = p.inlineData.data;
              console.log(`  ✓ Fotografía sintética forjada con éxito con ${model} (${b64.length} bytes base64).`);
              break;
            }
          }
          if (b64) break;
        }
      } catch {}
    }

    if (!b64) {
      console.warn('  ⚠️ No fue posible obtener datos binarios de la imagen sintética.');
      return null;
    }

    const buffer = Buffer.from(b64, 'base64');
    console.log('  ⚡ Transmutando imagen sintética a WebP y subiendo a R2...');
    const uploaded = await uploadBufferToR2Webp(buffer, 'vault-media', `${slug}-banana`);
    console.log(`  ✅ Guardada en Cloudflare R2: ${uploaded.url}`);
    return uploaded.url;
  } catch (err) {
    console.warn('  ⚠️ Error al generar imagen sintética:', err.message);
    return null;
  }
}

// ─── REDACCIÓN COGNITIVA REST (GEMINI 2.5 FLASH / 3.1 PRO) ────────────────────
async function redactarEnsayoConGemini(apiKey, model, titulo, categoria) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const systemInstruction = 
    'Eres el motor cognitivo TGP y socio analítico de Xavier Benítez. ' +
    'Tu función es redactar textos orientados al análisis cultural, histórico y filosófico ' +
    'bajo el formato de ensayo argentino contemporáneo. ' +
    'Tono: Dark Academia accesible — preciso, sobrio, agudo. Sin tono casual. ' +
    'Estructura: 1. Apertura con tensión material, 2. Anclaje histórico riguroso, 3. Tesis de transformación, ' +
    '4. Tensión historiográfica, 5. Cierre en destilación filosófica. ' +
    'Usa Markdown para párrafos y encabezados (##, ###). No uses H1 ni lugares comunes.';

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{
        parts: [{ text: `Redacta un ensayo editorial monumental sobre: "${titulo}". Categoría: "${categoria}".` }]
      }],
      systemInstruction: {
        parts: [{ text: systemInstruction }]
      }
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Error en Gemini API (${res.status}): ${errText.slice(0, 160)}`);
  }

  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text;
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
async function main() {
  const args = process.argv.slice(2);
  const getArg = (name, fallback = '') => {
    for (let i = 0; i < args.length; i++) {
      if (args[i].startsWith(`--${name}=`)) return args[i].split('=')[1].replace(/^['"]|['"]$/g, '');
      if (args[i] === `--${name}` && args[i + 1] && !args[i + 1].startsWith('--')) return args[i + 1].replace(/^['"]|['"]$/g, '');
    }
    return fallback;
  };

  const cliTopic = getArg('topic');
  const cliCategory = getArg('category', 'Ensayo');
  const cliEngine = getArg('engine'); // 'flash' | 'pro'
  const cliVisual = getArg('visual'); // '1' (wiki), '2' (banana), '3' (conjuntiva)
  const cliGalleryCount = getArg('gallery', '3');

  const rl = !cliTopic ? createInterface({ input, output }) : null;
  const ask = async (q) => (rl ? (await rl.question(q)).trim() : '');

  console.log('\n╔═════════════════════════════════════════════════════════════════╗');
  console.log('║   🏛️ TGP COGNITIVE STUDIO — TALLER DE PRODUCCIÓN Y CURADURÍA   ║');
  console.log('╚═════════════════════════════════════════════════════════════════╝\n');

  try {
    const API_KEY = process.env.GEMINI_API_KEY || process.env.PUBLIC_GEMINI_API_KEY;
    if (!API_KEY) throw new Error('GEMINI_API_KEY no encontrada en .env');

    // 1. Título y Categoría
    const titulo = cliTopic || (await ask('  📝 Título o tema del ensayo: '));
    if (!titulo) throw new Error('El título no puede estar vacío.');

    const categoriaInput = cliTopic ? cliCategory : (await ask('  🗂  Categoría [Ensayo]: '));
    const categoria = categoriaInput || 'Ensayo';

    // 2. Selección del Motor Cognitivo
    let textModel = 'gemini-3.1-pro-preview';
    if (cliEngine) {
      textModel = cliEngine.toLowerCase() === 'flash' ? 'gemini-2.5-flash' : 'gemini-3.1-pro-preview';
    } else {
      console.log('\n  🧠 ¿Qué motor de redacción deseas usar?');
      console.log('     [1] Gemini 2.5 Flash (Ultra rápido, ágil y económico)');
      console.log('     [2] Gemini 3.1 Pro (Erudito, monumental y denso)');
      const motorChoice = (await ask('     Selecciona (1/2) [2]: ')) || '2';
      textModel = motorChoice === '1' ? 'gemini-2.5-flash' : 'gemini-3.1-pro-preview';
    }

    // 3. Verificación Previa de Archivo Wikimedia con wikimediaSearch.mjs
    console.log(`\n  🔎 Verificando existencia de fotos históricas en Wikimedia Commons para "${titulo}"...`);
    const wikiCandidates = await searchWikimediaImages(titulo, { limit: 15, orientation: 'landscape' });
    console.log(`     -> Encontradas ${wikiCandidates.length} imágenes válidas en el archivo histórico.`);

    // 4. Árbol de Opciones Visuales
    console.log('\n  🎨 CONFIGURACIÓN VISUAL DEL POST:');
    if (wikiCandidates.length > 0) {
      console.log(`     [1] Solo Fotografía Histórica de Archivo (Golden Wiki -> R2)`);
      console.log(`     [2] Solo Arte Sintético con Imagen 3 (Banana IA -> R2)`);
      console.log(`     [3] CONJUNTIVA: Wiki Hero + Galería de Fotos + Arte Sintético Imagen 3`);
      console.log(`     [4] Sin imagen (Borrador de texto puro)`);
    } else {
      console.log(`     [1] Arte Sintético con Imagen 3 (Banana IA -> R2) [Recomendado: No hay fotos en Wiki]`);
      console.log(`     [2] Sin imagen (Borrador de texto puro)`);
    }

    const visualChoice = cliVisual || (await ask(`     Elige una opción [1]: `)) || '1';

    let coverImage = '';
    let galleryImages = [];
    let imageMetadataLabel = '';
    const slug = slugify(titulo);
    const imagePrompt = `Cinematic, dark academia editorial photography. Concept: ${titulo}. Category: ${categoria}. Moody atmosphere, archival textures, deep shadows, historical symbolism. No text, no fantasy elements. Restrained color palette, fine grain, high detail.`;

    if (wikiCandidates.length > 0 && visualChoice === '1') {
      // Opción 1: Solo Wiki
      console.log(`\n  ⚡ Transmutando mejor Hero de Wikimedia a WebP y alojando en R2...`);
      try {
        coverImage = await transmuteRemoteToR2(wikiCandidates[0].originalUrl || wikiCandidates[0].thumbUrl, 'vault-media', `${slug}-hero`);
        imageMetadataLabel = `wikimedia-commons (Golden Wiki): ${wikiCandidates[0].title}`;
        console.log(`  ✅ Portada R2: ${coverImage}`);
      } catch (err) {
        console.warn(`  ⚠️ Error al transmutar Wiki Hero: ${err.message}. Intentando fallback sintético...`);
        coverImage = await generarImagenBanana(API_KEY, imagePrompt, slug);
        imageMetadataLabel = coverImage ? 'imagen-3.0-generate-002 (Sintética Banana IA Fallback)' : 'Sin imagen (Requiere curaduría humana)';
      }

    } else if ((wikiCandidates.length > 0 && visualChoice === '2') || (wikiCandidates.length === 0 && visualChoice === '1')) {
      // Opción: Solo Sintética (o fallback si Wiki no tenía candidatos)
      coverImage = await generarImagenBanana(API_KEY, imagePrompt, slug);
      imageMetadataLabel = coverImage ? 'imagen-3.0-generate-002 (Sintética Banana IA)' : 'Sin imagen (Requiere curaduría humana)';

    } else if (wikiCandidates.length > 0 && visualChoice === '3') {
      // Opción 3: Conjuntiva (Wiki Hero + Galería + Imagen 3)
      console.log(`\n  🌟 Modo Conjuntivo Activado.`);
      console.log(`  ⚡ Transmutando Hero histórico de Wikimedia a R2...`);
      try {
        coverImage = await transmuteRemoteToR2(wikiCandidates[0].originalUrl || wikiCandidates[0].thumbUrl, 'vault-media', `${slug}-hero`);
        console.log(`  ✅ Portada Hero R2: ${coverImage}`);
      } catch {
        coverImage = await generarImagenBanana(API_KEY, imagePrompt, slug);
      }

      // Preguntar cuántas fotos agregar a la galería
      const maxGallery = Math.min(wikiCandidates.length - 1, 9);
      if (maxGallery > 0) {
        console.log(`\n  📚 Hay ${maxGallery} fotos adicionales disponibles para enriquecer el post.`);
        const numImgsStr = cliVisual ? cliGalleryCount : ((await ask(`     ¿Cuántas imágenes incluir en la galería? (3 / 5 / 9) [3]: `)) || '3');
        const numImgs = Math.min(parseInt(numImgsStr, 10) || 3, maxGallery);

        console.log(`  ⚡ Transmutando ${numImgs} fotos de galería a R2...`);
        for (let i = 1; i <= numImgs; i++) {
          try {
            const galUrl = await transmuteRemoteToR2(wikiCandidates[i].originalUrl || wikiCandidates[i].thumbUrl, 'vault-media', `${slug}-gal-${i}`);
            galleryImages.push(galUrl);
            console.log(`     [${i}/${numImgs}] Galería R2: ${galUrl}`);
          } catch (e) {
            console.warn(`     ⚠️ Error en imagen ${i}: ${e.message}`);
          }
        }
      }

      // Generar también la sintética para la galería
      const syntheticUrl = await generarImagenBanana(API_KEY, imagePrompt, `${slug}-sintetica`);
      if (syntheticUrl) {
        galleryImages.push(syntheticUrl);
      }
      imageMetadataLabel = `Híbrido: Golden Wiki Hero + ${galleryImages.length} en Galería R2`;
    } else {
      console.log(`  ℹ️ Modo sin imagen seleccionado.`);
      coverImage = '';
      imageMetadataLabel = 'Sin imagen (Borrador curatorial)';
    }

    if (rl) rl.close();

    // Blindaje Paso 5: Si no hay coverImage disponible, nunca usar estática ciega
    const hasCover = Boolean(coverImage && coverImage.trim() !== '');
    if (!hasCover) {
      coverImage = '';
      console.log('  🛡️ [BLINDAJE PASO 5] Sin imagen disponible. Post configurado en draft: true y coverImage: ""');
    }

    // 5. Redacción Cognitiva con Gemini
    console.log(`\n  ✍️  Redactando ensayo con ${textModel} (Estilo Xavier Benítez)...`);
    const textoEnsayo = await redactarEnsayoConGemini(API_KEY, textModel, titulo, categoria);

    if (!textoEnsayo || textoEnsayo.length < 100) {
      throw new Error('El texto generado está vacío o es demasiado corto.');
    }

    // 6. Preparar Rutas y Archivos
    const folderPath = path.join(process.cwd(), 'src/content/ensayos', slug);
    if (fs.existsSync(folderPath)) {
      throw new Error(`Ya existe un post con el slug "${slug}". Elige un título diferente.`);
    }

    const firstParagraph = textoEnsayo
      .split('\n')
      .map((p) => p.trim())
      .find((p) => p.length > 50 && !p.startsWith('#') && !p.startsWith('>'));
    const excerpt = firstParagraph ? firstParagraph.substring(0, 200).replace(/\*\*?/g, '') + '...' : '';

    fs.mkdirSync(folderPath, { recursive: true });

    // 7. Orquestador Flash Taxonomist: Enriquecimiento semántico y categorización canónica
    console.log('  🧠 Orquestando taxonomía canónica con Gemini Flash...');
    const flashTaxonomy = await orquestarTaxonomiaFlash(API_KEY, titulo, textoEnsayo);
    const finalCategory = (categoriaInput && categoriaInput !== 'Ensayo') ? categoriaInput : flashTaxonomy.categoria;

    // Escribir index.json con Metadatos Blindados
    const metadata = {
      title: titulo,
      volanta: flashTaxonomy.dossierLevel || '',
      date: new Date().toISOString().split('T')[0],
      category: finalCategory,
      themeColor: 'british-green',
      draft: !hasCover ? true : true, // Blindaje: Si no hay coverImage es obligatoriamente draft: true
      coverImage: coverImage,
      gallery: galleryImages,
      videoBg: null,
      excerpt,
      generador: textModel,
      generadorTexto: textoEnsayo,
      generadorImagen: imageMetadataLabel,
      notasInvestigador: `Taxonomía: ${flashTaxonomy.tags?.join(' · ')}`,
      spotifyLink: null,
      youtubeLink: null,
    };

    fs.writeFileSync(path.join(folderPath, 'index.json'), JSON.stringify(metadata, null, 2), 'utf-8');
    fs.writeFileSync(path.join(folderPath, 'content.mdoc'), textoEnsayo, 'utf-8');

    // 8. Ficha de Ubicación Exacta y Hubs Clickeables (Determinista + Flash)
    imprimirFichaUbicacionExacta({
      titulo,
      slug,
      collection: 'ensayos',
      categoria: finalCategory,
      coverUrl: coverImage,
      galleryCount: galleryImages.length,
      imageTag: imageMetadataLabel || 'Sin imagen',
      engine: textModel,
    });

  } catch (error) {
    console.error('\n  ❌ ERROR:', error.message || error);
    process.exit(1);
  }
}

main();
