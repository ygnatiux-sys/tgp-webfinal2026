/**
 * functions/tgp-app/informes/[slug].js
 * Vista privada (protegida por Zero Trust bajo /tgp-app/*) del Informe de Triaje completo:
 * muestra semáforo, conteo D1 real, alertas/warnings internos, entidades 1º/2º grado,
 * toggle es_compartible + copiar link público y accesos directos a Grafo y Rasero.
 */
import { isAuthorizedGrafoRequest } from '../../api/v1/_utils.js';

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

export async function onRequestGet({ params, env, request }) {
  if (!isAuthorizedGrafoRequest(request, env)) {
    return new Response('Unauthorized: requiere sesión Cloudflare Zero Trust.', { status: 401 });
  }

  const slug = String(params?.slug || '').trim();
  const db = env.DB_BENTO_GRAPH;
  if (!slug || !db) {
    return new Response('Informe no encontrado.', { status: 404 });
  }

  const row = await db
    .prepare(`SELECT * FROM ingesta_informes WHERE slug = ?1 OR id = ?1 LIMIT 1`)
    .bind(slug)
    .first();

  if (!row) {
    return new Response('Informe no encontrado.', { status: 404 });
  }

  const entidades = safeParse(row.entidades_json, { primer_grado: [], segundo_grado: [] });
  const primerGrado = Array.isArray(entidades?.primer_grado) ? entidades.primer_grado : [];
  const segundoGrado = Array.isArray(entidades?.segundo_grado) ? entidades.segundo_grado : [];
  const warnings = safeParse(row.warnings_json, []);
  const mediosLicencia = safeParse(row.medios_licencia_json, []);
  const hasRestrictedPhoto = Array.isArray(mediosLicencia)
    && mediosLicencia.some((m) => m && (m.visibilidad_maxima !== 'publica' || m.estado_licencia === 'prensa_restringida'));
  const firstNodeId = primerGrado[0]?.id || segundoGrado[0]?.id || '';
  const esCompartible = Number(row.es_compartible) === 1;

  const publicUrl = `https://atlas.thegreatpuzzleproject.com/informes/${encodeURIComponent(row.slug)}`;
  const grafoUrl = `https://grafo.thegreatpuzzleproject.com/?sala=${encodeURIComponent(row.sala_slug)}${firstNodeId ? `&node=${encodeURIComponent(firstNodeId)}` : ''}&estatuto=todos`;
  const raseroUrl = `/tgp-app/rasero/?sala=${encodeURIComponent(row.sala_slug)}&estatuto=todos`;

  const badgeStyle =
    row.semaforo === 'verde'
      ? 'background:#163327;border-color:#2D6A4F;color:#74C69D'
      : row.semaforo === 'rojo'
        ? 'background:#3B191E;border-color:#7F2933;color:#F5A3AC'
        : 'background:#3A2E14;border-color:#7A5E21;color:#F2C96B';

  const renderNodes = (list) =>
    list
      .map(
        (n) =>
          `<li><a href="https://grafo.thegreatpuzzleproject.com/?sala=${encodeURIComponent(row.sala_slug)}&node=${encodeURIComponent(n.id || '')}&estatuto=todos">${esc(n.label || n.slug || n.id)}</a><span class="chip">${esc(n.type || 'nodo')}</span><span class="mono">${esc(n.slug || n.id)}</span></li>`
      )
      .join('');

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(row.titulo)} · Triaje TGP</title>
  <style>
    :root{color-scheme:dark}
    *{box-sizing:border-box}
    body{margin:0;background:#131518;color:#E5E7EB;font-family:'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.55}
    .nav{position:sticky;top:0;z-index:20;background:#17191C;border-bottom:1px solid #2A2D34;padding:12px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
    .nav a{color:#A8C7FA;text-decoration:none;font-size:13px;font-weight:600}
    .nav a:hover{text-decoration:underline}
    .wrap{max-width:920px;margin:28px auto 72px;padding:0 20px}
    .card{background:#1B1E23;border:1px solid #2D323B;border-radius:14px;padding:26px}
    .top{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-bottom:12px}
    .pill{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.1em;padding:4px 10px;border-radius:999px;border:1px solid}
    h1{margin:0 0 10px;font-size:24px;color:#F8FAFC}
    .meta{font-size:12px;color:#9CA3AF;margin-bottom:18px}
    .summary{font-size:14.5px;color:#D1D5DB;white-space:pre-line;margin:0 0 20px}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:20px}
    .stat{background:#14171B;border:1px solid #292E36;border-radius:10px;padding:12px}
    .stat small{display:block;font-size:11px;color:#94A3B8;text-transform:uppercase}
    .stat strong{font-size:18px;color:#F1F5F9}
    .links{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0 24px}
    .btn{display:inline-flex;align-items:center;gap:6px;padding:8px 13px;border-radius:8px;font-size:13px;font-weight:600;text-decoration:none;border:1px solid #3B5374;background:#1E2E44;color:#A8C7FA;cursor:pointer}
    .btn:hover{background:#273B57}
    .btn-ghost{background:#171A20;border-color:#333944;color:#D1D5DB}
    .warn{background:#2D2310;border:1px solid #6B501B;color:#F7D78B;border-radius:10px;padding:14px;margin:18px 0;font-size:13px}
    .warn ul{margin:8px 0 0;padding-left:18px}
    h2{font-size:12px;text-transform:uppercase;letter-spacing:.12em;color:#94A3B8;margin:22px 0 10px}
    ul.elist{list-style:none;padding:0;margin:0;display:grid;gap:8px}
    ul.elist li{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:9px 12px;background:#14171B;border:1px solid #282D36;border-radius:9px;font-size:13.5px}
    ul.elist a{color:#A8C7FA;text-decoration:none;font-weight:600}
    ul.elist a:hover{text-decoration:underline}
    .chip{font-size:11px;padding:2px 7px;border-radius:6px;background:#252A33;color:#B9C2CF}
    .mono{font-family:ui-monospace,monospace;font-size:11.5px;color:#8E98A8;margin-left:auto}
    #shareMsg{font-size:12px;color:#8FD3BE;margin-top:6px}
  </style>
</head>
<body>
  <nav class="nav">
    <a href="/tgp-app/informes/">← Volver a Informes</a>
    <div style="display:flex;gap:14px">
      <a href="/tgp-app/buzon-ingesta/">Buzón</a>
      <a href="${grafoUrl}">Grafo</a>
      <a href="${raseroUrl}">Rasero</a>
    </div>
  </nav>
  <main class="wrap">
    <article class="card">
      <div class="top">
        <span class="pill" style="${badgeStyle}">${esc(row.semaforo)}</span>
        <span class="pill" style="background:#20242C;border-color:#343A46;color:#C7D2E0">Sala: ${esc(row.sala_slug)}</span>
        <span id="shareBadge" class="pill" style="background:#1A2433;border-color:#334B6E;color:#A8C7FA">${esCompartible ? 'Público' : 'Privado'}</span>
        ${hasRestrictedPhoto ? `<span class="pill" style="background:#3A2E14;border-color:#7A5E21;color:#F2C96B">Foto con derechos (solo uso privado)</span>` : ''}
        ${row.tema_sugerido ? `<span class="pill" style="background:#242033;border-color:#4B3E70;color:#C8B6FF">Tema sugerido: ${esc(row.tema_sugerido)}</span>` : ''}
      </div>
      <h1>${esc(row.titulo)}</h1>
      <div class="meta">${esc(String(row.created_at || '').slice(0, 16))}</div>
      <p class="summary">${esc(row.resumen_editorial || 'Sin resumen editorial.')}</p>
      <div class="grid">
        <div class="stat"><small>Entidades</small><strong>${Number(row.nodos_guardados)} / ${Number(row.nodos_esperados)}</strong></div>
        <div class="stat"><small>Vínculos</small><strong>${Number(row.aristas_guardadas)} / ${Number(row.aristas_esperadas)}</strong></div>
      </div>
      <div class="links">
        <a class="btn" href="${grafoUrl}">Ver en Grafo</a>
        <a class="btn" href="${raseroUrl}">Ver en Rasero</a>
        <button id="btnToggleShare" class="btn btn-ghost" type="button">${esCompartible ? 'Hacer privado' : 'Hacer público'}</button>
        <button id="btnCopyPublic" class="btn btn-ghost" type="button">Copiar link público</button>
        ${esCompartible ? `<a class="btn btn-ghost" href="${publicUrl}" target="_blank" rel="noopener">Abrir público ↗</a>` : ''}
      </div>
      <div id="shareMsg"></div>
      ${
        warnings.length > 0
          ? `<div class="warn"><strong>Notas (${warnings.length}):</strong><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>`
          : ''
      }
      <h2>Entidades de 1.º grado (${primerGrado.length})</h2>
      <ul class="elist">${renderNodes(primerGrado) || '<li>Sin entidades registradas.</li>'}</ul>
      ${segundoGrado.length > 0 ? `<h2>Entidades de 2.º grado (${segundoGrado.length})</h2><ul class="elist">${renderNodes(segundoGrado)}</ul>` : ''}
    </article>
  </main>
  <script>
    (function(){
      var slug = ${JSON.stringify(row.slug)};
      var publicUrl = ${JSON.stringify(publicUrl)};
      var isShared = ${esCompartible ? 'true' : 'false'};
      var btnToggle = document.getElementById('btnToggleShare');
      var btnCopy = document.getElementById('btnCopyPublic');
      var badge = document.getElementById('shareBadge');
      var msg = document.getElementById('shareMsg');

      async function setShare(nextVal) {
        var r = await fetch('/api/v1/informes', {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug: slug, es_compartible: nextVal })
        });
        var d = await r.json().catch(function(){ return {}; });
        if (!r.ok || !d.ok) { msg.textContent = d.error || 'Error actualizando estado.'; return false; }
        isShared = !!d.informe.es_compartible;
        badge.textContent = isShared ? 'Público compartible' : 'Solo privado';
        btnToggle.textContent = isShared ? 'Desactivar link público' : 'Hacer compartible';
        return true;
      }

      btnToggle.addEventListener('click', async function(){
        if (await setShare(!isShared)) {
          msg.textContent = isShared ? 'Informe habilitado en ' + publicUrl : 'Informe vuelto a solo privado.';
        }
      });

      btnCopy.addEventListener('click', async function(){
        if (!isShared) { await setShare(true); }
        try {
          await navigator.clipboard.writeText(publicUrl);
          msg.textContent = 'Link público copiado: ' + publicUrl;
        } catch(e) {
          msg.textContent = 'Link público: ' + publicUrl;
        }
      });
    })();
  </script>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }
  });
}
