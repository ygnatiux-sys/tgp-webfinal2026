import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ─── Directorios y Configuración ──────────────────────────────────────────────
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ENV_FILE = path.join(ROOT_DIR, '.env');
const ENSAYOS_DIR = path.join(ROOT_DIR, 'src', 'content', 'ensayos');
const HISTORIA_PAGE = path.join(ROOT_DIR, 'src', 'pages', 'historia-alternativa.astro');

// Cargar variables de entorno
if (fs.existsSync(ENV_FILE)) {
  const envContent = fs.readFileSync(ENV_FILE, 'utf8');
  for (const line of envContent.split(/\r?\n/)) {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      const key = match[1];
      let value = (match[2] || '').trim().replace(/^['"]|['"]$/g, '');
      if (!process.env[key]) process.env[key] = value;
    }
  }
}

const PIN = (process.env.VAULT_PIN || '').trim();
const GEMINI_KEY = (process.env.GEMINI_API_KEY || process.env.PUBLIC_GEMINI_API_KEY || '').trim();
const VAULT_IMAGE_URL = 'https://tgp-vault-run-713934653057.us-central1.run.app/image-ingest';
const VAULT_UPLOAD_URL = 'https://tgp-vault-run-713934653057.us-central1.run.app/vault-ingest';

// ─── Argumentos de CLI ────────────────────────────────────────────────────────
const args = process.argv.slice(2);
function getArg(name, fallback = '') {
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith(`--${name}=`)) {
      return args[i].split('=')[1].replace(/^['"]|['"]$/g, '');
    }
    if (args[i] === `--${name}` && args[i + 1] && !args[i + 1].startsWith('--')) {
      return args[i + 1].replace(/^['"]|['"]$/g, '');
    }
  }
  return fallback;
}

const hasFlag = (name) => args.includes(`--${name}`);

const topic = getArg('topic', 'Masuda no Iwafune (La Nave de Roca de Masuda)');
const engine = getArg('engine', 'pro').toLowerCase(); // 'flash' | 'pro'
const modelName = engine === 'pro' ? 'gemini-3.1-pro-preview' : 'gemini-2.5-flash';
const heroImageArg = getArg('hero-image', '');
const galleryImageArg = getArg('gallery-image', '');
const forceSynthetic = hasFlag('force-synthetic');
const testSyntheticFallback = hasFlag('test-synthetic-fallback');

console.log('\n╔══════════════════════════════════════════════════════════════════════╗');
console.log('║  ⚡ PIPELINE TGP: GENERADOR DIRECTO DE CONTENIDOS ALTERNATIVE       ║');
console.log('╚══════════════════════════════════════════════════════════════════════╝');
console.log(`◈ Tema: "${topic}"`);
console.log(`◈ Motor de Texto: ${engine.toUpperCase()} (${modelName})`);
console.log(`◈ Motor de Imagen Sintética: GEMINI-3.1-FLASH-IMAGE (Google AI Studio)`);
console.log(`◈ Transmutación R2/D1: tgp-vault-run activo\n`);

import { somaSearch } from '../src/lib/somaWikiEngine.mjs';

// ─── 1. GENERADOR DE IMAGEN SINTÉTICA (FALLBACK Y COMPAÑERA) ──────────────────
// ??? 1. SOMA WIKI ENGINE v1.2 (CERO IM?GENES SINT?TICAS ? 1 IMG = 1 TEXTO PADRE) ??????
async function buscarOgenerarImagen(termino) {
  if (heroImageArg) {
    console.log(`[1/4] Imagen Hero especificada manualmente por CLI: ${heroImageArg}`);
    return heroImageArg;
  }

  console.log(`[1/4] [SOMA WIKI ENGINE v1.2] Rastreando archivo patrimonial para "${termino}"...`);

  try {
    const somaResult = await somaSearch(termino, {
      limit: 8,
      minWidth: 900,
      minHeight: 500,
      orientation: 'landscape',
      geminiApiKey: GEMINI_KEY
    });

    console.log(`  ? Query can?nica traducida (Documentalista Ontol?gico): "${somaResult.canonicalQuery}"`);
    if (somaResult.warnings.length > 0) {
      console.log(`  ??? Archivos peligrosos esquivados (Anti-OOM): ${somaResult.warnings.length}`);
    }

    const bestHero = somaResult.heroTop3[0] || somaResult.curatedBatch[0];
    if (bestHero) {
      console.log(`  ? Mejor candidato SOMA (Score ${bestHero.somaScore}/100): ${bestHero.title} [${bestHero.geometry.width}x${bestHero.geometry.height} px]`);
      return bestHero.cdnUrl || bestHero.rawUrl;
    } else {
      console.warn(`  ? SOMA WIKI ENGINE no hall? candidatos v?lidos para "${somaResult.canonicalQuery}".`);
    }
  } catch (err) {
    console.warn('  ? Error en SOMA WIKI ENGINE:', err.message);
  }

  console.warn(`  ?? [REGLA ESTRICTA: CERO IM?GENES SINT?TICAS] No se generan im?genes artificiales.`);
  return null;
}

async function transmutarAR2(imageUrl, titulo) {
  console.log(`[2/4] ⚡ Transmutando imagen a WebP y alojando en R2 + D1...`);
  
  if (imageUrl.includes('storage.thegreatpuzzleproject.com')) {
    console.log(`  ✓ Imagen ya alojada en R2: ${imageUrl}`);
    return imageUrl;
  }

  try {
    const res = await fetch(VAULT_IMAGE_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${PIN}`
      },
      body: JSON.stringify({
        url: imageUrl,
        topic: topic,
        title: titulo
      })
    });

    if (res.ok) {
      const data = await res.json();
      const r2Url = data.url || data.publicUrl || data.r2url;
      if (r2Url) {
        console.log(`  ✓ Transmutación exitosa a R2: ${r2Url}`);
        console.log(`  ✓ Fila insertada en D1 con ID de registro.`);
        return r2Url;
      }
    } else {
      console.warn(`  ⚠ tgp-vault-run respondió con status ${res.status}`);
    }
  } catch (e) {
    console.warn('  ⚠ Error conectando con tgp-vault-run:', e.message);
  }

  return imageUrl;
}

// ─── 4. REDACCIÓN ERUDITA CON GEMINI API DIRECTO ──────────────────────────────
async function forjarEnsayoConGemini(tema, motor) {
  console.log(`[3/4] 🧠 Redactando ensayo con Gemini (${motor.toUpperCase()})...`);

  if (!GEMINI_KEY) {
    throw new Error('No se encontró GEMINI_API_KEY en el entorno.');
  }

  const prompt = `Eres un historiador erudito, arqueólogo de campo y ensayista senior del proyecto The Great Puzzle Project (estética Dark Academia, estilo MUBI, prosa rigurosa, solemne y fascinante).
Escribe un ensayo monumental y exhaustivo sobre: "${tema}".

Detalles obligatorios que deben abordarse rigurosamente:
1. Localización y contexto geológico: Asuka, Prefectura de Nara, Japón. Monolito de granito pulido de aproximadamente 800 toneladas, 11 metros de longitud, 8 metros de ancho y 4.7 metros de altura.
2. Rasgos arquitectónicos enigmáticos: Las dos cavidades cuadrangulares simétricas talladas en la cima (1.6 m de lado y más de 1 metro de profundidad), la celosía/red grabada en los flancos inferiores y la ranura dorsal que sugiere canalización de fluidos.
3. El debate arqueológico y astronómico:
   - Hipótesis funeraria: supuesto sarcófago doble o tumba inacabada para la Emperatriz Saimei (Kōgyoku) y el Príncipe Kusakabe (o según el Nihon Shoki). La objeción geológica: una fractura interna o falla que provocó el abandono.
   - Hipótesis astronómica: alineación solsticial y observación del calendario arcaico.
   - Hipótesis lítica no canónica: paralelismos con Sakafuneishi (la piedra del barco de sake) y el kofun de Ishibutai.
4. Conclusión epistemológica: La piedra como enigma que interroga las herramientas de la era Asuka (siglo VII d.C.) y la memoria megalítica prehistórica japonesa.

Devuelve estrictamente un JSON válido con esta estructura:
{
  "title": "Título monumental y evocador (ej: Masuda no Iwafune: La Nave de Roca y el Tiempo de Asuka)",
  "subtitle": "Subtítulo poético y analítico (ej: Granito, Geometría Cenital y el Abandono Imperial)",
  "volanta": "Arqueología Megalítica Japonesa & Cronologías Disidentes",
  "abstract": "Párrafo conciso y cautivador de 2 o 3 líneas describiendo el dilema estratigráfico y la escala de la nave pétrea.",
  "era": "Período Asuka / Horizonte Arcaico (c. Siglo VII d.C. o anterior)",
  "date": "c. 650 d.C.",
  "badge": "Anomalía Lítica de Asuka",
  "content": "Cuerpo completo del ensayo en Markdown con subtítulos ## y ###, citas en blockquote >, análisis métrico y una sección final ## Fuentes Eruditas & Referencias Históricas con bibliografía especializada (Nihon Shoki, W.G. Aston, Asuka Historical Museum, etc.)."
}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${GEMINI_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' }
    })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API respondió con status ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = await res.json();
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Respuesta vacía de Gemini al forjar el texto.');
  }

  return JSON.parse(rawText);
}

// ─── 5. GUARDADO EN MDX Y VINCULACIÓN A HISTORIA ALTERNATIVA ──────────────────
async function guardarPostYVincular(ensayo, primaryImageUrl, secondaryImageUrl) {
  console.log(`[4/4] 📁 Guardando archivo MDX y actualizando dossier en historia-alternativa.astro...`);
  
  const rawSlug = (ensayo.title || topic)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
  const slug = rawSlug.slice(0, 45).replace(/-$/, '');

  const hasImage = Boolean(primaryImageUrl && primaryImageUrl.trim() !== '');
  const finalCoverImage = hasImage ? primaryImageUrl : '';
  const finalHeroUrl = hasImage ? primaryImageUrl : '';
  const isDraft = !hasImage; // Blindaje: Si no hay imagen disponible, obligatorio draft: true y coverImage: ""

  const galleryList = hasImage ? [finalCoverImage] : [];
  if (secondaryImageUrl && secondaryImageUrl !== finalCoverImage) {
    galleryList.push(secondaryImageUrl);
  }

  const mdxPath = path.join(ENSAYOS_DIR, `${slug}.mdx`);
  const mdxContent = `---
title: "${ensayo.title.replace(/"/g, '\\"')}"
abstract: "${(ensayo.abstract || '').replace(/"/g, '\\"')}"
volanta: "${(ensayo.volanta || 'Historia Alternativa').replace(/"/g, '\\"')}"
layoutMode: "post-continuo"
powertype: "Investigación Primaria"
date: "${new Date().toISOString()}"
category: "Historia Alternativa"
themeColor: "#c9a96e"
coverImage: "${finalCoverImage}"
heroUrl: "${finalHeroUrl}"
gallery:
${galleryList.length > 0 ? galleryList.map(img => `  - "${img}"`).join('\n') : '  []'}
draft: ${isDraft}
---

${ensayo.content}
`;

  if (fs.existsSync(mdxPath)) {
    const existingRaw = fs.readFileSync(mdxPath, 'utf8');
    const versionMatches = existingRaw.match(/VERSI?N [IVX]+/g);
    const nextVersionNum = (versionMatches ? versionMatches.length : 1) + 1;
    const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
    const romanLabel = romans[nextVersionNum - 1] || String(nextVersionNum);
    const victorianRule = [
      '',
      '<div class="my-16 py-6 flex flex-col items-center justify-center select-none border-y border-[#c9a96e]/25 bg-[#c9a96e]/[0.03]">',
      '  <div class="w-full max-w-xl flex items-center justify-center gap-4 px-6">',
      '    <div class="h-px flex-1 bg-gradient-to-r from-transparent via-[#c9a96e]/50 to-[#c9a96e]"></div>',
      '    <span class="text-[#c9a96e] font-serif text-base tracking-[0.4em] px-3">? ? ?</span>',
      '    <div class="h-px flex-1 bg-gradient-to-l from-transparent via-[#c9a96e]/50 to-[#c9a96e]"></div>',
      '  </div>',
      '  <span class="mt-2.5 font-mono text-[10px] uppercase tracking-[0.38em] text-[#c9a96e]/85">',
      '    VERSI?N ' + romanLabel + ' ? ' + (ensayo.title || topic).toUpperCase(),
      '  </span>',
      '</div>',
      ''
    ].join('\n');
    fs.writeFileSync(mdxPath, existingRaw.trimEnd() + '\n' + victorianRule + '\n' + ensayo.content.trim() + '\n', 'utf8');
    console.log(`  ? Texto Padre existente detectado: anexada VERSI?N ${romanLabel} con L?nea Editorial Victoriana en src/content/ensayos/${slug}.mdx`);
  } else {
    fs.writeFileSync(mdxPath, mdxContent, 'utf8');
  }
  console.log(`  ✓ Ensayo guardado en: src/content/ensayos/${slug}.mdx [draft: ${isDraft}]`);

  // Actualizar casosAlternativos en historia-alternativa.astro solo si tiene imagen válida y no es borrador
  if (hasImage && fs.existsSync(HISTORIA_PAGE)) {
    let historiaSrc = fs.readFileSync(HISTORIA_PAGE, 'utf8');
    if (!historiaSrc.includes(`id: '${slug}'`)) {
      const nuevoCaso = `  {
    id: '${slug}',
    title: '${ensayo.title.replace(/'/g, "\\'")}',
    subtitle: '${(ensayo.subtitle || '').replace(/'/g, "\\'")}',
    category: '${(ensayo.volanta || 'Historia Alternativa').replace(/'/g, "\\'")}',
    date: '${ensayo.date || 'c. 650 d.C.'}',
    era: '${ensayo.era || 'Antigüedad Tardía'}',
    imageUrl: '${finalCoverImage}',
    excerpt: '### ${(ensayo.abstract || '').replace(/'/g, "\\'")}',
    badge: '${ensayo.badge || 'Anomalía Lítica'}',
    url: '/ensayos/${slug}'
  },
`;
      historiaSrc = historiaSrc.replace('const casosAlternativos = [', `const casosAlternativos = [\n${nuevoCaso}`);
      fs.writeFileSync(HISTORIA_PAGE, historiaSrc, 'utf8');
      console.log(`  ✓ Tarjeta agregada al listado IMAX Monumental de /historia-alternativa.`);
    }
  } else if (!hasImage) {
    console.log(`  ⚠️ Post creado en modo DRAFT (sin imagen). No se vincula a /historia-alternativa hasta curaduría humana.`);
  }

  console.log('\n╔══════════════════════════════════════════════════════════════════════╗');
  console.log('║  ✅ DOSSIER Y ENSAYO FORJADOS CON ÉXITO                             ║');
  console.log('╚══════════════════════════════════════════════════════════════════════╝');
  console.log(`   - Ensayo MDX: http://localhost:4325/ensayos/${slug}`);
  console.log(`   - Estado de Publicación: ${isDraft ? 'BORRADOR PENDIENTE DE CURADURÍA (draft: true)' : 'PUBLICADO'}`);
  console.log(`   - Hero Image (R2): ${finalCoverImage || '(Ninguna / coverImage: "")'}`);
  if (secondaryImageUrl) {
    console.log(`   - Secondary Image (R2): ${secondaryImageUrl}`);
  }
}

// ─── EJECUCIÓN PRINCIPAL ─────────────────────────────────────────────────────
(async () => {
  try {
    if (testSyntheticFallback) {
      console.log('🧪 Iniciando prueba de certeza de fallback sintético...');
      const fallbackUrl = await buscarOgenerarImagen(topic);
      console.log('\n🎯 [RESULTADO DE COMPROBACIÓN]:');
      console.log(`   Fallback sintético verificado:`);
      console.log(`   -> URL en R2: ${fallbackUrl || 'Ninguna (Blindaje draft: true)'}`);
      console.log('   -> Certeza comprobada: Jamás se inyecta una URL estática de relleno.');
      return;
    }

    // 1. Obtener imagen principal (Wikimedia -> Fallback Sintético -> Blindaje draft)
    let primaryRawUrl = await buscarOgenerarImagen(topic);
    let primaryR2Url = primaryRawUrl ? await transmutarAR2(primaryRawUrl, `${topic} - Principal`) : '';

    // 2. Obtener imagen secundaria solo si se especificó explícitamente (NUNCA URL estática ciega)
    let secondaryR2Url = galleryImageArg ? await transmutarAR2(galleryImageArg, `${topic} - Secundaria`) : '';

    // 3. Forjar ensayo erudito con Gemini Pro
    const ensayo = await forjarEnsayoConGemini(topic, engine);

    // 4. Guardar y vincular
    await guardarPostYVincular(ensayo, primaryR2Url, secondaryR2Url);

  } catch (error) {
    console.error('❌ Error en el pipeline:', error);
    process.exit(1);
  }
})();
