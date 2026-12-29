/**
 * functions/informes/[slug].js
 * Vista pública editorial limpia (/informes/[slug]) para informes compartibles (es_compartible = 1).
 * Sin logs internos, sin warnings crudos, con 404 limpio si es_compartible = 0 o no existe.
 */

function esc(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeParse(raw, fallback) {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function renderNotFound() {
  return new Response(
    `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Informe no disponible · The Great Puzzle Project</title>
  <style>
    body{margin:0;background:#131314;color:#E3E3E3;font-family:'Plus Jakarta Sans',system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:24px}
    .box{max-width:480px;background:#1E1F20;border:1px solid #303236;border-radius:14px;padding:28px;text-align:center}
    h1{font-size:20px;margin:0 0 10px;color:#F2F2F2}
    p{font-size:14px;color:#9CA3AF;margin:0 0 18px;line-height:1.5}
    a{color:#A8C7FA;text-decoration:none;font-size:13px;font-weight:600}
    a:hover{text-decoration:underline}
  </style>
</head>
<body>
  <div class="box">
    <h1>Informe no disponible</h1>
    <p>Este informe no existe o está configurado como privado en el archivo editorial de The Great Puzzle Project.</p>
    <a href="https://atlas.thegreatpuzzleproject.com/">← Explorar el Atlas TGP</a>
  </div>
</body>
</html>`,
    {
      status: 404,
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store'
      }
    }
  );
}

export async function onRequestGet({ params, env, request }) {
  const slug = String(params?.slug || '').trim();
  if (!slug || !env.DB_BENTO_GRAPH) return renderNotFound();

  const db = env.DB_BENTO_GRAPH;
  const row = await db
    .prepare(
      `SELECT slug, titulo, sala_slug, es_compartible, resumen_editorial,
              nodos_guardados, aristas_guardadas, entidades_json, medios_licencia_json, created_at
       FROM ingesta_informes
       WHERE slug = ?1 AND es_compartible = 1
       LIMIT 1`
    )
    .bind(slug)
    .first();

  if (!row) return renderNotFound();

  const room = await db
    .prepare(`SELECT slug, titulo, estado, dominio FROM bento_puzzles_registry WHERE slug = ?1 LIMIT 1`)
    .bind(row.sala_slug)
    .first();

  const entidades = safeParse(row.entidades_json, { primer_grado: [], segundo_grado: [] });
  const rawMedios = safeParse(row.medios_licencia_json, []);
  const publicMedios = (Array.isArray(rawMedios) ? rawMedios : []).filter(
    (m) =>
      m &&
      m.visibilidad_maxima === 'publica' &&
      (m.estado_licencia === 'dominio_publico' || m.estado_licencia === 'libre_cc') &&
      Boolean(m.url)
  );

  let heroImage = publicMedios[0]
    ? { url: publicMedios[0].url, credit: publicMedios[0].fuente_credito || 'Wikimedia Commons' }
    : null;

  // Candado duro de derechos: si solo había fotos de prensa restringida, buscar imagen libre del nodo principal u omitirla
  if (!heroImage && entidades?.primer_grado?.[0]?.id) {
    const nodeImg = await db
      .prepare(`SELECT r2_thumb_key, primary_image_url, img_autor, img_licencia FROM bento_nodes WHERE id = ?1 LIMIT 1`)
      .bind(entidades.primer_grado[0].id)
      .first();
    const lic = String(nodeImg?.img_licencia || '');
    const isRestricted = /restring|copyright|efe|reuters|ap\b|getty/i.test(lic);
    const url = nodeImg?.r2_thumb_key
      ? `https://storage.thegreatpuzzleproject.com/${String(nodeImg.r2_thumb_key).replace(/^\/+/, '')}`
      : nodeImg?.primary_image_url || null;
    if (url && !isRestricted) {
      heroImage = { url, credit: nodeImg?.img_autor || 'Archivo libre / Wikimedia Commons' };
    }
  }
  const primerGrado = Array.isArray(entidades?.primer_grado) ? entidades.primer_grado : [];
  const segundoGrado = Array.isArray(entidades?.segundo_grado) ? entidades.segundo_grado : [];
  const fecha = String(row.created_at || '').slice(0, 10);
  const salaTitulo = room?.titulo || row.sala_slug;
  const salaPublicada = room?.estado === 'publicado';
  const canonicalUrl = `https://atlas.thegreatpuzzleproject.com/informes/${encodeURIComponent(row.slug)}`;
  const nocache = new URL(request.url).searchParams.get('nocache') === '1';

  const renderEntityList = (list) =>
    list
      .map((e) => {
        const label = esc(e.label || e.slug || e.id);
        const epoch = e.epoch ? `<span class="meta">${esc(e.epoch)}</span>` : '';
        const type = e.type ? `<span class="chip">${esc(e.type)}</span>` : '';
        const href = e.slug ? `https://atlas.thegreatpuzzleproject.com/entidad/${encodeURIComponent(e.slug)}` : '';
        return `<li>${href ? `<a href="${href}">${label}</a>` : `<strong>${label}</strong>`}${type}${epoch}</li>`;
      })
      .join('');

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(row.titulo)} · Informe TGP</title>
  <meta name="description" content="${esc((row.resumen_editorial || row.titulo).slice(0, 160))}" />
  <link rel="canonical" href="${canonicalUrl}" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Gloock&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root{color-scheme:dark}
    *{box-sizing:border-box}
    body{margin:0;background:#17191C;color:#E4E6EB;font-family:'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.65}
    .topbar{border-bottom:1px solid #2A2D34;background:#131518;padding:14px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px}
    .brand{color:#A8C7FA;text-decoration:none;font-size:12px;font-weight:700;letter-spacing:.14em;text-transform:uppercase}
    .wrap{max-width:820px;margin:34px auto 72px;padding:0 20px}
    .card{background:#1E2025;border:1px solid #2F333C;border-radius:16px;padding:32px}
    .kicker{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#9AA5B4;margin:0 0 10px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
    .badge{background:#242A33;border:1px solid #354050;color:#B8D6F7;padding:3px 9px;border-radius:999px;font-weight:600}
    h1{font-family:'Gloock',Georgia,serif;font-weight:400;font-size:clamp(26px,4vw,38px);line-height:1.18;margin:0 0 18px;color:#F5F6F8}
    .summary{font-size:15.5px;color:#D4D8E0;margin:0 0 26px;white-space:pre-line}
    .stats{display:flex;flex-wrap:wrap;gap:12px;padding:14px 16px;background:#17191D;border:1px solid #2B2F37;border-radius:12px;font-size:13px;color:#B4BCC8;margin-bottom:26px}
    h2{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#9AA5B4;margin:22px 0 10px}
    ul{list-style:none;padding:0;margin:0;display:grid;gap:8px}
    li{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;background:#181A1F;border:1px solid #2A2E37;border-radius:10px;font-size:14px}
    li a{color:#A8C7FA;text-decoration:none;font-weight:600}
    li a:hover{text-decoration:underline}
    .chip{font-size:11px;padding:2px 7px;border-radius:6px;background:#262A33;color:#B8C1CE;text-transform:lowercase}
    .meta{font-size:12px;color:#8E98A8;margin-left:auto}
    .actions{margin-top:28px;padding-top:20px;border-top:1px solid #2A2E37;display:flex;flex-wrap:wrap;gap:10px}
    .btn{display:inline-flex;align-items:center;gap:6px;padding:9px 15px;border-radius:9px;font-size:13px;font-weight:600;text-decoration:none;border:1px solid #3A4B63;background:#213044;color:#CBE0FF}
    .btn:hover{background:#2A3D57}
    .btn-ghost{background:transparent;border-color:#343842;color:#C8CDD6}
    .btn-ghost:hover{background:#24272F}
    @media (max-width:600px){.card{padding:22px 18px}}
  </style>
</head>
<body>
  <header class="topbar">
    <a class="brand" href="https://thegreatpuzzleproject.com">The Great Puzzle Project · Informe Editorial</a>
    <a class="brand" href="https://atlas.thegreatpuzzleproject.com">Atlas →</a>
  </header>
  <main class="wrap">
    <article class="card">
      <div class="kicker">
        <span class="badge">${esc(salaTitulo)}</span>
        <span>${esc(fecha)}</span>
      </div>
      <h1>${esc(row.titulo)}</h1>
      ${
        heroImage
          ? `<figure style="margin:0 0 22px"><img src="${esc(heroImage.url)}" alt="${esc(row.titulo)}" style="width:100%;max-height:360px;object-fit:cover;border-radius:12px;border:1px solid #2B2F37" /><figcaption style="font-size:11.5px;color:#8E98A8;margin-top:6px">Crédito: ${esc(heroImage.credit)}</figcaption></figure>`
          : ''
      }
      <p class="summary">${esc(row.resumen_editorial || 'Síntesis verificada e incorporada al archivo relacional de The Great Puzzle Project.')}</p>
      <div class="stats">
        <span><strong>${Number(row.nodos_guardados || 0)}</strong> entidades verificadas</span>
        <span>·</span>
        <span><strong>${Number(row.aristas_guardadas || 0)}</strong> vínculos documentados</span>
      </div>
      ${
        primerGrado.length > 0
          ? `<h2>Entidades principales (1.º grado)</h2><ul>${renderEntityList(primerGrado)}</ul>`
          : ''
      }
      ${
        segundoGrado.length > 0
          ? `<h2>Entidades relacionadas (2.º grado)</h2><ul>${renderEntityList(segundoGrado)}</ul>`
          : ''
      }
      <div class="actions">
        ${
          salaPublicada
            ? `<a class="btn" href="https://atlas.thegreatpuzzleproject.com/atlas/sala/${encodeURIComponent(row.sala_slug)}">Explorar sala en el Atlas →</a>`
            : ''
        }
        <a class="btn btn-ghost" href="https://atlas.thegreatpuzzleproject.com/">Ver mapa completo del Atlas</a>
      </div>
    </article>
  </main>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': nocache ? 'no-store' : 'public, max-age=180, s-maxage=900'
    }
  });
}
