import { execSync } from 'node:child_process';

// Configuración del subdominio o proyecto
const BRANCH = 'main';
const SUBDOMINIO = 'thegreatpuzzleproject.com';
const CF_PAGES_PROJECT = 'tgp-webfinal2026';
const COMMIT_MSG = process.argv[2] || `Sync (${SUBDOMINIO}): ${new Date().toISOString().slice(0, 10)}`;

function run(cmd) {
  console.log(`\x1b[36m> ${cmd}\x1b[0m`);
  execSync(cmd, { stdio: 'inherit' });
}

try {
  console.log(`\n🚀 Iniciando pipeline completo para [${SUBDOMINIO}]...\n`);

  // 1. Transmutar fotos externas (Wikimedia) y locales -> TGP Vault App (Cloud Run) -> WebP -> Cloudflare R2
  console.log('⚡ Paso 1/5: Transmutando imágenes a WebP y subiendo a R2 via TGP Vault (Cloud Run)...');
  run('node scripts/auto-r2-vault.mjs');

  // 2. Guardián de Seguridad: Verificar integridad del repositorio con Doctor
  console.log('🩺 Paso 2/5: Verificando integridad del repositorio con Doctor...');
  run('node scripts/doctor.mjs');

  // 3. Compilación de producción Astro
  console.log('🏗️ Paso 3/5: Compilando sitio estático (npm run build)...');
  run('npm run build');

  // 4. Sincronización con GitHub (pull + add + commit + push)
  console.log('📦 Paso 4/5: Sincronizando con GitHub...');
  run(`git pull origin ${BRANCH}`);
  run('git add .');

  const status = execSync('git status --porcelain').toString().trim();
  if (status) {
    run(`git commit -m "${COMMIT_MSG}"`);
    run(`git push origin ${BRANCH}`);
    console.log('\n✅ Cambios subidos a GitHub.\n');
  } else {
    console.log('\nℹ️ No hay cambios nuevos en Git.\n');
  }

  // 5. Despliegue directo a Cloudflare Pages
  console.log('☁️ Paso 5/5: Desplegando a Cloudflare Pages...');
  run(`npx wrangler pages deploy dist --project-name ${CF_PAGES_PROJECT} --branch ${BRANCH} --commit-dirty=false`);

  console.log('\n🎉 Pipeline completo (Vault Cloud Run -> WebP -> R2 -> GitHub -> Cloudflare Pages) finalizado con éxito.\n');
} catch (error) {
  console.error('\n❌ Error durante la sincronización:', error.message);
  process.exit(1);
}
