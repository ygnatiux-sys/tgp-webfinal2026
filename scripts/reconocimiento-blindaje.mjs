#!/usr/bin/env node
/**
 * scripts/reconocimiento-blindaje.mjs
 * 
 * THE GREAT PUZZLE PROJECT — Auditoría y Reconocimiento de Triple Blindaje
 * Dirección & Rigor: Xavier Benítez
 * 
 * Valida de forma exhaustiva las 3 capas de protección:
 *   [Capa 1] Git & Repositorio (.gitignore, no tracking de .env, scratch o scripts locales).
 *   [Capa 2] Cloudflare Pages / Workers (.cfignore, .ignore, aislamiento de dist/ sin scripts).
 *   [Capa 3] Reconocimiento Semántico de Secretos (anti-fugas de API keys, PINs, tokens y directivas @local-only).
 * 
 * Uso:
 *   node scripts/reconocimiento-blindaje.mjs
 *   npm run blindaje
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const C = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  yellow: '\x1b[33m',
  magenta: '\x1b[35m',
  red: '\x1b[31m',
};

console.log(`\n${C.bold}${C.cyan}╔════════════════════════════════════════════════════════════════════════════════╗${C.reset}`);
console.log(`${C.bold}${C.cyan}║   🛡️  THE GREAT PUZZLE PROJECT · PROTOCOLO DE RECONOCIMIENTO TRIPLE BLINDAJE    ║${C.reset}`);
console.log(`${C.bold}${C.cyan}║   Aislamiento Estricto: Git (GitHub) · Cloudflare (Edge) · Anti-Fugas Local   ║${C.reset}`);
console.log(`${C.bold}${C.cyan}╚════════════════════════════════════════════════════════════════════════════════╝${C.reset}\n`);

const breaches = [];
const passes = [];

function check(title, fn) {
  try {
    const result = fn();
    if (result && result.error) {
      breaches.push({ title, detail: result.error, solution: result.solution });
      console.log(` ${C.red}❌ [FALLO]${C.reset} ${title}`);
      console.log(`    ${C.dim}${result.error}${C.reset}`);
      if (result.solution) console.log(`    💡 ${C.yellow}Acción:${C.reset} ${result.solution}`);
    } else {
      passes.push(title);
      console.log(` ${C.green}✅ [SEGURO]${C.reset} ${title}`);
    }
  } catch (err) {
    breaches.push({ title, detail: err.message });
    console.log(` ${C.red}❌ [EXCEPCIÓN]${C.reset} ${title}: ${err.message}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// CAPA 1: BLINDAJE DE GIT & REPOSITORIO PÚBLICO
// ─────────────────────────────────────────────────────────────────────────────
console.log(`${C.bold}${C.yellow}─── CAPA 1: BLINDAJE GIT & GITHUB (.gitignore + Index) ────────────────────────${C.reset}`);

check('Aislamiento de variables de entorno (.env y variantes)', () => {
  const patterns = '.env .env* *.env *.env.* .env.local .env.production .env.staging .env.vault .env.backup';
  const tracked = execSync(`git ls-files ${patterns}`, { cwd: ROOT_DIR, stdio: ['pipe', 'pipe', 'ignore'] })
    .toString()
    .trim()
    .split('\n')
    .map((f) => f.trim())
    .filter((f) => f && f !== '.env.example');

  if (tracked.length > 0) {
    return {
      error: `Archivos de entorno rastreados en Git: ${tracked.join(', ')}`,
      solution: 'Ejecutar `git rm --cached -r <archivo>` y revisar .gitignore.',
    };
  }
  return true;
});

check('Aislamiento de espacios de trabajo local (scratch, extra-kelvin, local)', () => {
  const tracked = execSync('git ls-files scratch/ extra-kelvin/ local/ scripts/local/ scripts/local-*', {
    cwd: ROOT_DIR,
    stdio: ['pipe', 'pipe', 'ignore'],
  })
    .toString()
    .trim()
    .split('\n')
    .map((f) => f.trim())
    .filter(Boolean);

  if (tracked.length > 0) {
    return {
      error: `Carpetas o scripts locales rastreados: ${tracked.join(', ')}`,
      solution: 'Mover a scratch/ o agregar prefijo scripts/local-* e ignorar en Git.',
    };
  }
  return true;
});

check('Aislamiento de scripts de shell y automatización de escritorio (*.ps1, *.bat, *.cmd, *.sh)', () => {
  const tracked = execSync('git ls-files *.ps1 *.bat *.cmd *.sh scripts/*.ps1 scripts/*.bat scripts/*.cmd scripts/*.sh', {
    cwd: ROOT_DIR,
    stdio: ['pipe', 'pipe', 'ignore'],
  })
    .toString()
    .trim()
    .split('\n')
    .map((f) => f.trim())
    .filter(Boolean);

  if (tracked.length > 0) {
    return {
      error: `Scripts de sistema operativo rastreados: ${tracked.join(', ')}`,
      solution: 'Ejecutar `git rm --cached <script>` para mantenerlos solo en local.',
    };
  }
  return true;
});

check('Aislamiento de reportes y auditorías internas (*-report.json)', () => {
  const tracked = execSync('git ls-files *-report.json scripts/*-report.json audit-*.json', {
    cwd: ROOT_DIR,
    stdio: ['pipe', 'pipe', 'ignore'],
  })
    .toString()
    .trim()
    .split('\n')
    .map((f) => f.trim())
    .filter(Boolean);

  if (tracked.length > 0) {
    return {
      error: `Reportes de diagnóstico rastreados: ${tracked.join(', ')}`,
      solution: 'Ejecutar `git rm --cached *-report.json`.',
    };
  }
  return true;
});

check('Aislamiento de certificados, llaves y tokens (*.key, *.pem, *.secret, *.token)', () => {
  const tracked = execSync('git ls-files *.key *.pem *.secret *.token *.credentials credentials.json service-account*.json', {
    cwd: ROOT_DIR,
    stdio: ['pipe', 'pipe', 'ignore'],
  })
    .toString()
    .trim()
    .split('\n')
    .map((f) => f.trim())
    .filter(Boolean);

  if (tracked.length > 0) {
    return {
      error: `Credenciales criptográficas rastreadas: ${tracked.join(', ')}`,
      solution: 'Eliminar inmediatamente del índice de Git.',
    };
  }
  return true;
});

check('Aislamiento de nodos y dependencias (node_modules, .wrangler, .astro, .history, .turbo)', () => {
  const tracked = execSync('git ls-files node_modules/ .wrangler/ .astro/ .history/ .turbo/ .parcel-cache/', {
    cwd: ROOT_DIR,
    stdio: ['pipe', 'pipe', 'ignore'],
  })
    .toString()
    .trim()
    .split('\n')
    .map((f) => f.trim())
    .filter(Boolean);

  if (tracked.length > 0) {
    return {
      error: `Artefactos o dependencias rastreados: ${tracked.slice(0, 5).join(', ')}...`,
      solution: 'Ejecutar `git rm -r --cached node_modules/`.',
    };
  }
  return true;
});

// ─────────────────────────────────────────────────────────────────────────────
// CAPA 2: BLINDAJE DE CLOUDFLARE (.cfignore, .ignore, wrangler.toml)
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${C.bold}${C.yellow}─── CAPA 2: BLINDAJE CLOUDFLARE PAGES / WORKERS (.cfignore & wrangler.toml) ─${C.reset}`);

check('Existencia y consistencia de .cfignore', () => {
  const cfignorePath = path.join(ROOT_DIR, '.cfignore');
  if (!fs.existsSync(cfignorePath)) {
    return {
      error: 'No se encontró el archivo .cfignore en la raíz del proyecto.',
      solution: 'Crear .cfignore con exclusión de scripts/, scratch/ y .env*.',
    };
  }
  const content = fs.readFileSync(cfignorePath, 'utf8');
  const requiredRules = ['scripts/', '.env', 'scratch/'];
  const missing = requiredRules.filter((r) => !content.includes(r));
  if (missing.length > 0) {
    return {
      error: `.cfignore carece de las reglas obligatorias: ${missing.join(', ')}`,
      solution: 'Agregar las reglas en .cfignore para evitar que Cloudflare cargue scripts.',
    };
  }
  return true;
});

check('Existencia y consistencia de .ignore (Wrangler & Bundler Shield)', () => {
  const ignorePath = path.join(ROOT_DIR, '.ignore');
  if (!fs.existsSync(ignorePath)) {
    return {
      error: 'No se encontró el archivo .ignore en la raíz.',
      solution: 'Crear .ignore para empaquetadores Wrangler/Vite.',
    };
  }
  return true;
});

check('Configuración de salida en wrangler.toml (pages_build_output_dir = "dist")', () => {
  const wranglerPath = path.join(ROOT_DIR, 'wrangler.toml');
  if (!fs.existsSync(wranglerPath)) {
    return true; // No wrangler config
  }
  const content = fs.readFileSync(wranglerPath, 'utf8');
  if (!content.includes('pages_build_output_dir = "dist"')) {
    return {
      error: 'wrangler.toml no apunta estrictamente a "dist". Puede exponer archivos fuente en Cloudflare.',
      solution: 'Asegurar `pages_build_output_dir = "dist"` en wrangler.toml.',
    };
  }
  return true;
});

// ─────────────────────────────────────────────────────────────────────────────
// CAPA 3: RECONOCIMIENTO SEMÁNTICO DE SECRETOS Y SCRIPTS LOCALES
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${C.bold}${C.yellow}─── CAPA 3: RECONOCIMIENTO SEMÁNTICO DE SECRETOS & DIRECTIVAS LOCALES ─────────${C.reset}`);

check('Reconocimiento de directivas de scripts locales (@local-only, @local-desk)', () => {
  const trackedFiles = execSync('git ls-files src scripts', { cwd: ROOT_DIR, stdio: ['pipe', 'pipe', 'ignore'] })
    .toString()
    .trim()
    .split('\n')
    .map((f) => f.trim())
    .filter((f) => /\.(js|mjs|cjs|ts|tsx|astro)$/.test(f));

  const localAnnotated = [];
  for (const relPath of trackedFiles) {
    if (relPath.includes('reconocimiento-blindaje.mjs') || relPath.includes('doctor.mjs')) continue;
    const fullPath = path.join(ROOT_DIR, relPath);
    if (!fs.existsSync(fullPath)) continue;
    const code = fs.readFileSync(fullPath, 'utf8');
    if (/@(local-only|local-desk|no-commit|script-privado)/i.test(code)) {
      localAnnotated.push(relPath);
    }
  }

  if (localAnnotated.length > 0) {
    return {
      error: `Scripts con directiva @local-only están rastreados en Git: ${localAnnotated.join(', ')}`,
      solution: 'Quitar del control de versiones o retirar la anotación si es de producción.',
    };
  }
  return true;
});

check('Reconocimiento anti-fugas de secretos hardcodeados (API Keys, Tokens, PINs)', () => {
  const trackedFiles = execSync('git ls-files src scripts', { cwd: ROOT_DIR, stdio: ['pipe', 'pipe', 'ignore'] })
    .toString()
    .trim()
    .split('\n')
    .map((f) => f.trim())
    .filter((f) => /\.(js|mjs|cjs|ts|tsx|astro|json)$/.test(f));

  const secretPatterns = [
    { name: 'Google API Key (AIza...)', regex: /AIza[0-9A-Za-z-_]{35}/ },
    { name: 'Gemini API Key Raw', regex: /AQ\.[a-zA-Z0-9_-]{40,}/ },
    { name: 'Cloudflare API Token', regex: /cfut_[a-zA-Z0-9_-]{30,}/ },
    { name: 'Hardcoded PIN fallback', regex: /(?:VAULT_PIN\s*=\s*['"]\d{4}['"]|VAULT_PIN\s*\|\|\s*['"]\d{4}['"])/ },
    { name: 'Private Key Raw', regex: /-----BEGIN (?:RSA|EC|PRIVATE|OPENSSH) KEY-----/ },
    { name: 'GitHub PAT', regex: /(?:ghp_[a-zA-Z0-9]{36}|github_pat_[a-zA-Z0-9_]{82})/ },
  ];

  const leaks = [];

  for (const relPath of trackedFiles) {
    // Excluir este mismo script de reconocimiento y doctor (que contienen los regexes)
    if (relPath.includes('reconocimiento-blindaje.mjs') || relPath.includes('doctor.mjs')) continue;

    const fullPath = path.join(ROOT_DIR, relPath);
    if (!fs.existsSync(fullPath)) continue;
    const content = fs.readFileSync(fullPath, 'utf8');

    for (const pat of secretPatterns) {
      if (pat.regex.test(content)) {
        leaks.push({ file: relPath, secret: pat.name });
      }
    }
  }

  if (leaks.length > 0) {
    const detail = leaks.map((l) => `${l.file} (${l.secret})`).join(', ');
    return {
      error: `Posible secreto expuesto detectado en código rastreado: ${detail}`,
      solution: 'Mover el valor sensible a .env y accederlo exclusivamente mediante process.env.',
    };
  }
  return true;
});

check('Integridad de .env.example (libre de secretos reales)', () => {
  const examplePath = path.join(ROOT_DIR, '.env.example');
  if (!fs.existsSync(examplePath)) {
    return {
      error: 'No existe .env.example para documentar variables de entorno de forma segura.',
      solution: 'Crear .env.example con valores de ejemplo.',
    };
  }
  const content = fs.readFileSync(examplePath, 'utf8');
  if (/AQ\.[a-zA-Z0-9_-]{40,}/.test(content) || /AIza[0-9A-Za-z-_]{35}/.test(content) || /VAULT_PIN=\d{4}/.test(content)) {
    return {
      error: '.env.example contiene claves o credenciales reales.',
      solution: 'Reemplazar con placeholders genéricos.',
    };
  }
  return true;
});

// ─────────────────────────────────────────────────────────────────────────────
// DICTAMEN FINAL DEL RECONOCIMIENTO
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${C.bold}════════════════════════════════════════════════════════════════════════════════${C.reset}`);
console.log(`${C.bold}📊 BALANCE DEL TRIPLE BLINDAJE:${C.reset}`);
console.log(` • Chequeos Aprobados : ${C.green}${C.bold}${passes.length}${C.reset}`);
console.log(` • Brechas Detectadas : ${breaches.length > 0 ? `${C.red}${C.bold}${breaches.length}` : `${C.green}0`}${C.reset}`);

if (breaches.length > 0) {
  console.log(`\n${C.bold}${C.red}🚨 EL TRIPLE BLINDAJE HA DETECTADO BRECHAS CRÍTICAS.${C.reset}`);
  console.log(`${C.red}Se bloquea cualquier proceso de sincronización o despliegue para proteger la infraestructura.${C.reset}\n`);
  process.exit(1);
} else {
  console.log(`\n${C.bold}${C.green}🛡️  TRIPLE BLINDAJE 100% ACTIVO Y HERMÉTICO.${C.reset}`);
  console.log(`   ├── Capa 1 (Git/GitHub)   : Ningún .env, script local o secreto rastreado.`);
  console.log(`   ├── Capa 2 (Cloudflare)   : .cfignore y .ignore aíslan dist/ de scripts internos.`);
  console.log(`   └── Capa 3 (Semántica)    : Cero claves hardcodeadas ni directivas @local-only.`);
  console.log(`\n${C.cyan}Repositorio apto para sincronización limpia y despliegue seguro.${C.reset}\n`);
  process.exit(0);
}
