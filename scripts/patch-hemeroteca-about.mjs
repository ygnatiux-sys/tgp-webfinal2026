import fs from 'node:fs';

const targetFile = 'C:/Users/ygnat/tgp-hemeroteca/src/pages/about.astro';
if (!fs.existsSync(targetFile)) {
  console.error('No se encontró about.astro en:', targetFile);
  process.exit(1);
}

let content = fs.readFileSync(targetFile, 'utf8');

// 1. Agregar import
if (!content.includes('AppleDualBentoDark')) {
  const targetImport = "import WikiGsapTimeline, { type WikiImage } from '../components/WikiGsapTimeline.astro';";
  const replacementImport = "import WikiGsapTimeline, { type WikiImage } from '../components/WikiGsapTimeline.astro';\nimport AppleDualBentoDark from '../components/AppleDualBentoDark.astro';";
  content = content.replace(targetImport, replacementImport);
}

// 2. Agregar componente antes de </Layout>
if (!content.includes('<AppleDualBentoDark')) {
  const insertSnippet = `  {/* ═══════════════════════════════════════════════════════
      SHOWCASE DUAL BENTO DARK: FORMATO APPLE TV 4K (MUSEO & ARQUEOLOGÍA)
      ═══════════════════════════════════════════════════════ */}
  <section class="w-full max-w-7xl mx-auto px-4 md:px-8 my-20">
    <AppleDualBentoDark />
  </section>

</Layout>`;

  content = content.replace('</Layout>', insertSnippet);
}

fs.writeFileSync(targetFile, content, 'utf8');
console.log('✅ C:/Users/ygnat/tgp-hemeroteca/src/pages/about.astro actualizado correctamente.');
