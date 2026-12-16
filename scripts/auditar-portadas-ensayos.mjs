// scripts/auditar-portadas-ensayos.mjs
// Auditor y reparador por lote de portadas (coverImage / heroUrl) en src/content/ensayos/*.{md,mdx}
// Uso:
//   node scripts/auditar-portadas-ensayos.mjs          -> solo audita (HTTP HEAD real a cada portada)
//   node scripts/auditar-portadas-ensayos.mjs --apply  -> aplica fixes mapeados a R2 verificado

import fs from 'node:fs';
import path from 'node:path';

const ENSAYOS_DIR = path.resolve('src/content/ensayos');
const PLACEHOLDER_MACHU = '1792193779598-ffcdb2f8.webp';

// Mapeo de portadas reales verificadas en R2 para ensayos vacíos o con placeholder
const VERIFIED_COVERS = {
  'immanuel-velikovsky-el-sismografo-del-trauma-celeste.mdx':
    'https://storage.thegreatpuzzleproject.com/bento-graph/nodes/node-immanuel-velikovsky.webp',
  'el-nino-de-taung-la-herejia-que-espero-un-siglo-en-la-roca.mdx':
    'https://storage.thegreatpuzzleproject.com/bento-graph/nodes/node-taung-child.webp'
};

async function headCheck(url) {
  try {
    const res = await fetch(url, { method: 'HEAD', redirect: 'follow' });
    return {
      ok: res.ok,
      status: res.status,
      contentType: res.headers.get('content-type') || ''
    };
  } catch (err) {
    return { ok: false, status: 0, contentType: String(err?.message || err) };
  }
}

function patchFrontmatterCover(raw, coverUrl) {
  const m = raw.match(/^(---\r?\n)([\s\S]*?)(\r?\n---)/);
  if (!m) return raw;
  let fm = m[2];
  if (/^coverImage:/m.test(fm)) {
    fm = fm.replace(/^coverImage:.*$/m, `coverImage: "${coverUrl}"`);
  } else {
    fm += `\ncoverImage: "${coverUrl}"`;
  }
  if (/^heroUrl:/m.test(fm)) {
    fm = fm.replace(/^heroUrl:.*$/m, `heroUrl: "${coverUrl}"`);
  } else {
    fm += `\nheroUrl: "${coverUrl}"`;
  }
  return `${m[1]}${fm}${m[3]}${raw.slice(m[0].length)}`;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const files = fs.readdirSync(ENSAYOS_DIR).filter((f) => /\.(md|mdx)$/.test(f)).sort();

  const report = {
    total: files.length,
    ok200: 0,
    missing: [],
    placeholder: [],
    broken: [],
    fixed: []
  };

  for (const file of files) {
    const fullPath = path.join(ENSAYOS_DIR, file);
    const raw = fs.readFileSync(fullPath, 'utf8');
    const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const fm = fmMatch ? fmMatch[1] : '';
    const cov = (fm.match(/^coverImage:\s*["']?([^"'\r\n]*)["']?/m)?.[1] || '').trim();
    const hero = (fm.match(/^heroUrl:\s*["']?([^"'\r\n]*)["']?/m)?.[1] || '').trim();
    let img = cov || hero;

    if ((!img || img === '""' || img === "''" || img.includes(PLACEHOLDER_MACHU)) && apply && VERIFIED_COVERS[file]) {
      const targetUrl = VERIFIED_COVERS[file];
      const checkNew = await headCheck(targetUrl);
      if (checkNew.ok) {
        const updated = patchFrontmatterCover(raw, targetUrl);
        fs.writeFileSync(fullPath, updated, 'utf8');
        img = targetUrl;
        report.fixed.push({ file, url: targetUrl, status: checkNew.status });
      }
    }

    if (!img || img === '""' || img === "''") {
      report.missing.push(file);
      continue;
    }

    if (img.includes(PLACEHOLDER_MACHU)) {
      report.placeholder.push({ file, img });
      continue;
    }

    const res = await headCheck(img);
    if (res.ok) {
      report.ok200++;
    } else {
      report.broken.push({ file, img, status: res.status });
    }
  }

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
