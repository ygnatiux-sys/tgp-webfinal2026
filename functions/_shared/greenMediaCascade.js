/**
 * functions/_shared/greenMediaCascade.js
 * Módulo de cascada multi-repo para The Green Puzzle Project (aislado de Historia).
 * Descarga y guarda en R2_GREEN_ASSETS (tgreenp-assets):
 *  1) 1 foto `hero` fija 16:9 / apaisada para la web (parks|regions/<country>/<slug>/hero.<ext>)
 *  2) 1 lote de hasta 5 fotos de alta resolución para maquetación de revista (magazine-pool/<country>/<slug>/01..05 + manifest.json)
 *
 * CERO dependencias externas, CERO llamadas a DB_BENTO_GRAPH / R2_PRIVATE_VAULT / VECTORIZE_GRAFO.
 */

export const MEDIA_USER_AGENT =
  'TheGreenPuzzleProject/1.0 (https://thegreenpuzzleproject.com; contacto@thegreatpuzzleproject.com)';

const CONNECTOR_TIMEOUT_MS = 4500;
const DOWNLOAD_TIMEOUT_MS = 6000;

const REJECTED_EXT_RE = /\.(svg|gif|tif|tiff)(?:$|\?|#)/i;
const REJECTED_MIME_RE = /^image\/(svg\+xml|gif|tiff)/i;
const REJECTED_TERM_RE =
  /(?:^|[^a-z0-9])(map|mapa|locator|coat[_\s-]?of[_\s-]?arms|escudo|flag|bandera|logo|icon|diagram|sign|cartel|placa|route[_\s-]?map)(?:$|[^a-z0-9])/i;

const NEGATIVE_FAUNA_RE =
  /(?:^|[^a-z0-9])(spider|arana|arachnid|insect|insecto|beetle|larva|moth|fly|ant|specimen|herbarium)(?:$|[^a-z0-9])/i;

const NEGATIVE_URBAN_RUIN_RE =
  /(?:^|[^a-z0-9])(museum|ruin|ruinas|jesuit|jesuitica|church|iglesia|building|edificio|hotel|plaque|street|road|ruta|bridge|puente|train|tren|airport|ticket|entrance|entrada|parking)(?:$|[^a-z0-9])/i;

const POSITIVE_LANDSCAPE_RE =
  /(?:^|[^a-z0-9])(falls|cataratas|landscape|paisaje|panorama|vista|glacier|glaciar|mountain|valley|valle|river|rio|forest|selva|bosque|lagoon|laguna|sunset|aerial)(?:$|[^a-z0-9])/i;

const TITLE_STOPWORDS = new Set([
  'parque', 'nacional', 'reserva', 'natural', 'area', 'protegida', 'provincial', 'monumento',
  'national', 'park', 'reserve', 'nature', 'region', 'ecoregion', 'biome', 'bioma',
  'del', 'las', 'los', 'una', 'uno', 'con', 'por', 'para', 'the', 'and', 'of', 'in', 'de', 'la', 'el', 'y', 'en'
]);

function normalizeSearchText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractDistinctiveTitleKeywords(title) {
  const norm = normalizeSearchText(title);
  if (!norm) return [];
  return norm
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !TITLE_STOPWORDS.has(w));
}

const RECOGNIZED_LICENSE_RE =
  /(cc0|cc[\s_-]?by[\s_-]?sa|cc[\s_-]?by|public[\s_-]?domain|pdm|nasa|unsplash|pexels|by-sa|by\s+\d|gfdl)/i;

const HERO_SOURCE_PRIORITY = {
  wikimedia: 100,
  nasa: 85,
  inaturalist: 75,
  openverse: 65,
  unsplash: 50,
  pexels: 45
};

function slugifyPathPart(str, fallback = 'item') {
  const clean = String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);
  return clean || fallback;
}

function stripHtmlTags(str) {
  return String(str || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeUrlKey(url) {
  try {
    const u = new URL(String(url || '').trim());
    return `${u.origin}${u.pathname}`.toLowerCase();
  } catch {
    return String(url || '').trim().toLowerCase();
  }
}

function inferExtFromMimeOrUrl(contentType, url) {
  const ct = String(contentType || '').toLowerCase();
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('png')) return 'png';
  if (ct.includes('avif')) return 'avif';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
  const m = String(url || '').match(/\.([a-z0-9]{3,4})(?:$|\?|#)/i);
  if (m) {
    const ext = m[1].toLowerCase();
    if (ext === 'jpeg') return 'jpg';
    if (ext === 'jpg' || ext === 'png' || ext === 'webp' || ext === 'avif') return ext;
  }
  return 'jpg';
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = CONNECTOR_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = {
      'User-Agent': MEDIA_USER_AGENT,
      Accept: 'application/json',
      ...(options.headers || {})
    };
    const res = await fetch(url, {
      method: options.method || 'GET',
      body: options.body,
      redirect: 'follow',
      signal: controller.signal,
      headers
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ============================================================================
// 1. CONECTOR WIKIMEDIA COMMONS / WIKIVIAJES / WIKIDATA
// ============================================================================

function mapCommonsImagePages(pagesObj, { requireKeywordMatch = false, keywords = [] } = {}) {
  const out = [];
  for (const p of Object.values(pagesObj || {})) {
    const info = Array.isArray(p?.imageinfo) ? p.imageinfo[0] : null;
    if (!info?.url) continue;
    const ext = info.extmetadata || {};
    const titleClean = String(p.title || '').replace(/^File:/i, '').trim();
    const description = stripHtmlTags(ext.ImageDescription?.value || ext.ObjectName?.value || '').slice(0, 300);

    if (requireKeywordMatch && keywords.length > 0) {
      const hay = normalizeSearchText(`${titleClean} ${description}`);
      const matchesAny = keywords.some((kw) => hay.includes(kw));
      if (!matchesAny) continue;
    }

    const license = stripHtmlTags(ext.LicenseShortName?.value || ext.License?.value || '');
    const author = stripHtmlTags(ext.Artist?.value || ext.Credit?.value || 'Wikimedia Commons');
    out.push({
      source_repo: 'wikimedia',
      title: titleClean,
      description,
      url: String(info.url).trim(),
      source_url: String(info.descriptionurl || info.url).trim(),
      width: Number(info.width || 0),
      height: Number(info.height || 0),
      mime: String(info.mime || '').trim(),
      author: author.slice(0, 140),
      license: license.slice(0, 80)
    });
  }
  return out;
}

export async function fetchWikimediaCandidates({ title = '', query = '', wikidataId = null } = {}) {
  const candidates = [];
  const searchTerm = String(query || title || '').trim();
  const titleKeywords = extractDistinctiveTitleKeywords(title || searchTerm);
  let commonsCategory = null;
  let mainFileP18 = null;

  // 1A. Si hay wikidata_id (Q...), obtener P373 (categoría Commons) y P18 (imagen principal)
  if (wikidataId && /^Q[0-9]+$/i.test(String(wikidataId).trim())) {
    const qid = String(wikidataId).trim().toUpperCase();
    const wdUrl =
      `https://www.wikidata.org/w/api.php?action=wbgetentities` +
      `&ids=${encodeURIComponent(qid)}&props=claims&format=json`;
    const wdData = await fetchJsonWithTimeout(wdUrl);
    const entity = wdData?.entities?.[qid];
    if (entity?.claims) {
      commonsCategory = entity.claims.P373?.[0]?.mainsnak?.datavalue?.value || null;
      mainFileP18 = entity.claims.P18?.[0]?.mainsnak?.datavalue?.value || null;
    }
  }

  const tasks = [];

  if (mainFileP18) {
    const fileTitle = mainFileP18.startsWith('File:') ? mainFileP18 : `File:${mainFileP18}`;
    const u =
      `https://commons.wikimedia.org/w/api.php?action=query` +
      `&titles=${encodeURIComponent(fileTitle)}` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&format=json`;
    tasks.push({ isSearch: false, promise: fetchJsonWithTimeout(u) });
  }

  if (commonsCategory) {
    const catTitle = commonsCategory.startsWith('Category:') ? commonsCategory : `Category:${commonsCategory}`;
    const u =
      `https://commons.wikimedia.org/w/api.php?action=query` +
      `&generator=categorymembers&gcmtitle=${encodeURIComponent(catTitle)}&gcmtype=file&gcmlimit=16` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&format=json`;
    tasks.push({ isSearch: false, promise: fetchJsonWithTimeout(u) });
  }

  if (searchTerm) {
    const u =
      `https://commons.wikimedia.org/w/api.php?action=query` +
      `&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(searchTerm)}&gsrlimit=14` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&format=json`;
    tasks.push({ isSearch: true, promise: fetchJsonWithTimeout(u) });
  }

  const results = await Promise.allSettled(tasks.map((t) => t.promise));
  results.forEach((r, idx) => {
    if (r.status === 'fulfilled' && r.value?.query?.pages) {
      const isSearch = tasks[idx]?.isSearch === true;
      candidates.push(
        ...mapCommonsImagePages(r.value.query.pages, {
          requireKeywordMatch: isSearch,
          keywords: titleKeywords
        })
      );
    }
  });

  return candidates;
}

// ============================================================================
// 2. CONECTOR iNATURALIST
// ============================================================================

export async function fetchINaturalistCandidates({ query = '', lat = null, lng = null } = {}) {
  const params = new URLSearchParams({
    quality_grade: 'research',
    photos: 'true',
    photo_license: 'cc0,cc-by,cc-by-sa',
    per_page: '16',
    order_by: 'votes'
  });

  const hasCoords =
    lat !== null &&
    lng !== null &&
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lng)) &&
    !(Number(lat) === 0 && Number(lng) === 0);

  if (hasCoords) {
    params.set('lat', String(lat));
    params.set('lng', String(lng));
    params.set('radius', '35');
  } else if (String(query || '').trim()) {
    params.set('q', String(query).trim());
  } else {
    return [];
  }

  const url = `https://api.inaturalist.org/v1/observations?${params.toString()}`;
  const data = await fetchJsonWithTimeout(url);
  if (!Array.isArray(data?.results)) return [];

  const out = [];
  for (const obs of data.results) {
    const photos = Array.isArray(obs?.photos) ? obs.photos : [];
    const taxonName = obs?.taxon?.preferred_common_name || obs?.taxon?.name || obs?.species_guess || 'Observación naturalista';
    for (const ph of photos.slice(0, 2)) {
      const rawUrl = String(ph?.url || '').trim();
      if (!rawUrl) continue;
      const hiResUrl = rawUrl.replace(/\/(square|small|medium)\./i, '/original.');
      const dims = ph?.original_dimensions || {};
      const licenseCode = String(ph?.license_code || '').trim().toUpperCase();
      if (!licenseCode) continue;
      out.push({
        source_repo: 'inaturalist',
        title: String(taxonName).trim(),
        url: hiResUrl,
        source_url: obs?.uri || `https://www.inaturalist.org/observations/${obs?.id || ''}`,
        width: Number(dims.width || 0),
        height: Number(dims.height || 0),
        mime: 'image/jpeg',
        author: String(ph?.attribution || obs?.user?.name || obs?.user?.login || 'iNaturalist').slice(0, 140),
        license: licenseCode
      });
    }
  }
  return out;
}

// ============================================================================
// 3. CONECTOR NASA IMAGE LIBRARY
// ============================================================================

export async function fetchNasaCandidates({ query = '' } = {}) {
  const q = String(query || '').trim();
  if (!q) return [];
  const url = `https://images-api.nasa.gov/search?media_type=image&q=${encodeURIComponent(q)}&page_size=10`;
  const data = await fetchJsonWithTimeout(url);
  const items = Array.isArray(data?.collection?.items) ? data.collection.items : [];
  if (!items.length) return [];

  const topItems = items.slice(0, 6);
  const resolved = await Promise.allSettled(
    topItems.map(async (item) => {
      const meta = Array.isArray(item?.data) ? item.data[0] : {};
      const previewLink = Array.isArray(item?.links) ? item.links.find((l) => l?.render === 'image')?.href : null;
      let chosenUrl = previewLink || '';
      if (item?.href && /^https?:\/\//i.test(item.href)) {
        const assetList = await fetchJsonWithTimeout(item.href, {}, 3000);
        if (Array.isArray(assetList)) {
          const preferred =
            assetList.find((u) => /~large\.(jpe?g|png|webp)$/i.test(String(u))) ||
            assetList.find((u) => /~orig\.(jpe?g|png|webp)$/i.test(String(u))) ||
            assetList.find((u) => /~medium\.(jpe?g|png|webp)$/i.test(String(u)));
          if (preferred) chosenUrl = String(preferred);
        }
      }
      if (!chosenUrl) return null;
      return {
        source_repo: 'nasa',
        title: String(meta?.title || q).trim(),
        url: chosenUrl.replace(/^http:\/\//i, 'https://'),
        source_url: meta?.nasa_id ? `https://images.nasa.gov/details/${encodeURIComponent(meta.nasa_id)}` : chosenUrl,
        // NASA Image API no expone width/height en search JSON; asumimos 1600x1066 estándar en ~large/~orig si falta
        width: 1600,
        height: 1066,
        mime: 'image/jpeg',
        author: String(meta?.photographer || meta?.secondary_creator || meta?.center || 'NASA').slice(0, 140),
        license: 'Public Domain / NASA'
      };
    })
  );

  return resolved
    .filter((r) => r.status === 'fulfilled' && r.value)
    .map((r) => r.value);
}

// ============================================================================
// 4. CONECTOR GBIF
// ============================================================================

export async function fetchGbifCandidates({ query = '', lat = null, lng = null } = {}) {
  const params = new URLSearchParams({
    mediaType: 'StillImage',
    hasCoordinate: 'true',
    limit: '18'
  });

  const hasCoords =
    lat !== null &&
    lng !== null &&
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lng)) &&
    !(Number(lat) === 0 && Number(lng) === 0);

  if (hasCoords) {
    const la = Number(lat);
    const lo = Number(lng);
    params.set('decimalLatitude', `${(la - 0.35).toFixed(4)},${(la + 0.35).toFixed(4)}`);
    params.set('decimalLongitude', `${(lo - 0.35).toFixed(4)},${(lo + 0.35).toFixed(4)}`);
  } else if (String(query || '').trim()) {
    params.set('q', String(query).trim());
  } else {
    return [];
  }

  const url = `https://api.gbif.org/v1/occurrence/search?${params.toString()}`;
  const data = await fetchJsonWithTimeout(url);
  if (!Array.isArray(data?.results)) return [];

  const out = [];
  for (const occ of data.results) {
    const occLicense = String(occ?.license || '').trim();
    const mediaList = Array.isArray(occ?.media) ? occ.media : [];
    for (const m of mediaList) {
      if (String(m?.type || '').toLowerCase() !== 'stillimage') continue;
      const imgUrl = String(m?.identifier || '').trim();
      if (!imgUrl || !/^https?:\/\//i.test(imgUrl)) continue;
      const lic = String(m?.license || occLicense || '').trim();
      if (!/(cc0|cc[\s_-]?by|publicdomain)/i.test(lic)) continue;
      out.push({
        source_repo: 'gbif',
        title: String(occ?.vernacularName || occ?.species || occ?.scientificName || 'GBIF Specimen').trim(),
        url: imgUrl,
        source_url: String(m?.references || `https://www.gbif.org/occurrence/${occ?.key || ''}`).trim(),
        // GBIF rara vez entrega dimensiones; se conservan si existen o fallback moderado
        width: Number(m?.width || 1600),
        height: Number(m?.height || 1067),
        mime: String(m?.format || 'image/jpeg').trim(),
        author: String(m?.creator || m?.rightsHolder || occ?.recordedBy || 'GBIF').slice(0, 140),
        license: lic.slice(0, 80)
      });
    }
  }
  return out;
}

// ============================================================================
// 5. CONECTOR OPENVERSE (OAuth opcional o anónimo)
// ============================================================================

async function getOpenverseAccessToken(env) {
  const clientId = String(env?.OPENVERSE_CLIENT_ID || '').trim();
  const clientSecret = String(env?.OPENVERSE_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) return null;

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret
  });

  const data = await fetchJsonWithTimeout(
    'https://api.openverse.org/v1/auth_tokens/token/',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString()
    },
    3500
  );
  return data?.access_token ? String(data.access_token) : null;
}

export async function fetchOpenverseCandidates({ query = '', env = {} } = {}) {
  const q = String(query || '').trim();
  if (!q) return [];

  const token = await getOpenverseAccessToken(env);
  const url =
    `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}` +
    `&license_type=commercial,modification&aspect_ratio=wide,tall&page_size=15`;

  const data = await fetchJsonWithTimeout(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });
  if (!Array.isArray(data?.results)) return [];

  return data.results
    .filter((r) => r?.url && /^https?:\/\//i.test(r.url))
    .map((r) => {
      const lic = [String(r.license || '').toUpperCase(), r.license_version].filter(Boolean).join(' ');
      return {
        source_repo: 'openverse',
        title: String(r.title || q).trim(),
        url: String(r.url).trim(),
        source_url: String(r.foreign_landing_url || r.url).trim(),
        width: Number(r.width || 0),
        height: Number(r.height || 0),
        mime: String(r.filetype ? `image/${r.filetype}` : 'image/jpeg').trim(),
        author: String(r.creator || 'Openverse').slice(0, 140),
        license: lic || 'CC-BY'
      };
    });
}

// ============================================================================
// 6. FALLBACK EDITORIAL OPCIONAL: UNSPLASH Y PEXELS (solo si hay keys en env)
// ============================================================================

export async function fetchUnsplashCandidates({ query = '', env = {} } = {}) {
  const key = String(env?.UNSPLASH_ACCESS_KEY || '').trim();
  const q = String(query || '').trim();
  if (!key || !q) return [];

  const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&per_page=10&orientation=landscape`;
  const data = await fetchJsonWithTimeout(url, {
    headers: { Authorization: `Client-ID ${key}` }
  });
  if (!Array.isArray(data?.results)) return [];

  return data.results
    .filter((r) => r?.urls?.full || r?.urls?.regular)
    .map((r) => ({
      source_repo: 'unsplash',
      title: String(r.alt_description || r.description || q).trim(),
      url: String(r.urls.full || r.urls.regular).trim(),
      source_url: String(r.links?.html || r.urls.regular).trim(),
      width: Number(r.width || 0),
      height: Number(r.height || 0),
      mime: 'image/jpeg',
      author: String(r.user?.name || 'Unsplash').slice(0, 140),
      license: 'Unsplash License'
    }));
}

export async function fetchPexelsCandidates({ query = '', env = {} } = {}) {
  const key = String(env?.PEXELS_API_KEY || '').trim();
  const q = String(query || '').trim();
  if (!key || !q) return [];

  const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&per_page=10`;
  const data = await fetchJsonWithTimeout(url, {
    headers: { Authorization: key }
  });
  if (!Array.isArray(data?.photos)) return [];

  return data.photos
    .filter((p) => p?.src?.original || p?.src?.large2x)
    .map((p) => ({
      source_repo: 'pexels',
      title: String(p.alt || q).trim(),
      url: String(p.src.original || p.src.large2x).trim(),
      source_url: String(p.url || p.src.original).trim(),
      width: Number(p.width || 0),
      height: Number(p.height || 0),
      mime: 'image/jpeg',
      author: String(p.photographer || 'Pexels').slice(0, 140),
      license: 'Pexels License'
    }));
}

// ============================================================================
// FILTROS ESTRICTOS DE CALIDAD REVISTA (scoreAndFilterCandidates)
// ============================================================================

function classifyLayoutFit(ratio) {
  if (ratio >= 1.60 && ratio <= 2.05) return 'spread_16_9';
  if (ratio >= 1.35 && ratio <= 1.59) return 'editorial_3_2';
  if (ratio >= 0.65 && ratio <= 0.82) return 'cover_vertical';
  return null;
}

function isHardRejected(c, entityKind = 'protected_area') {
  if (!c || !c.url || !/^https?:\/\//i.test(c.url)) return true;
  if (REJECTED_EXT_RE.test(c.url) || REJECTED_MIME_RE.test(String(c.mime || ''))) return true;
  if (REJECTED_TERM_RE.test(String(c.url)) || REJECTED_TERM_RE.test(String(c.title || ''))) return true;

  const normalizedMeta = normalizeSearchText(`${c.url || ''} ${c.title || ''} ${c.description || ''}`);
  if (entityKind !== 'taxon' && NEGATIVE_FAUNA_RE.test(normalizedMeta)) return true;
  if (entityKind !== 'cultural_landscape' && NEGATIVE_URBAN_RUIN_RE.test(normalizedMeta)) return true;

  if (!c.license || !RECOGNIZED_LICENSE_RE.test(String(c.license))) return true;
  if (!Number.isFinite(Number(c.width)) || !Number.isFinite(Number(c.height))) return true;
  if (Number(c.width) <= 0 || Number(c.height) <= 0) return true;
  return false;
}

export function scoreAndFilterCandidates(rawCandidates = [], options = {}) {
  const { entityKind = 'protected_area' } = options || {};
  const seenUrls = new Set();
  const seenAuthorTitles = new Set();
  const clean = [];

  for (const raw of rawCandidates) {
    if (isHardRejected(raw, entityKind)) continue;
    const key = normalizeUrlKey(raw.url);
    if (seenUrls.has(key)) continue;

    const authorNorm = normalizeSearchText(raw.author || '');
    const titleNorm = normalizeSearchText(raw.title || '');
    const authorTitleKey = `${authorNorm}::${titleNorm}`;
    if (authorNorm && titleNorm && seenAuthorTitles.has(authorTitleKey)) continue;

    seenUrls.add(key);
    if (authorNorm && titleNorm) seenAuthorTitles.add(authorTitleKey);

    const width = Math.round(Number(raw.width));
    const height = Math.round(Number(raw.height));
    const ratio = Number((width / height).toFixed(3));
    const longSide = Math.max(width, height);
    const layout_fit = classifyLayoutFit(ratio);
    const normalizedMeta = normalizeSearchText(`${raw.title || ''} ${raw.description || ''}`);
    const landscapeBonus = POSITIVE_LANDSCAPE_RE.test(normalizedMeta) ? 22 : 0;

    clean.push({
      ...raw,
      width,
      height,
      aspect_ratio: ratio,
      longSide,
      layout_fit,
      landscapeBonus
    });
  }

  // 1. Selección de HERO fijo para web: estrictamente horizontal widescreen (width >= 1200, ratio 1.45..2.10)
  const heroCandidates = clean
    .filter((c) => c.width >= 1200 && c.aspect_ratio >= 1.45 && c.aspect_ratio <= 2.10)
    .map((c) => {
      const sourceBonus = HERO_SOURCE_PRIORITY[c.source_repo] || 40;
      const dist169 = Math.abs(c.aspect_ratio - 1.778);
      const dist32 = Math.abs(c.aspect_ratio - 1.5);
      const ratioScore = dist169 <= 0.14 ? 35 : dist32 <= 0.08 ? 28 : 15;
      const resScore = Math.min(25, Math.round(c.width / 120));
      return { ...c, heroScore: sourceBonus + ratioScore + resScore + (c.landscapeBonus || 0) };
    })
    .sort((a, b) => b.heroScore - a.heroScore);

  const hero = heroCandidates[0] || null;

  // 2. Selección de MAGAZINE POOL (lote de hasta 5 fotos "wow" para revista)
  const buildPool = (minLongSide) => {
    const eligible = clean
      .filter((c) => c.longSide >= minLongSide && c.layout_fit !== null)
      .map((c) => {
        const fitBonus =
          c.layout_fit === 'spread_16_9' ? 40 : c.layout_fit === 'editorial_3_2' ? 28 : 18;
        const sourceBonus = Math.round((HERO_SOURCE_PRIORITY[c.source_repo] || 40) * 0.45);
        const resBonus = Math.min(35, Math.round(c.longSide / 100));
        return { ...c, magScore: fitBonus + sourceBonus + resBonus + (c.landscapeBonus || 0) };
      })
      .sort((a, b) => b.magScore - a.magScore);

    const selected = [];
    const repoCount = new Map();
    const authorCount = new Map();
    const pickedKeys = new Set();
    let verticalCount = 0;

    const addCandidate = (c) => {
      selected.push(c);
      pickedKeys.add(normalizeUrlKey(c.url));
      repoCount.set(c.source_repo, (repoCount.get(c.source_repo) || 0) + 1);
      const aKey = normalizeSearchText(c.author || '');
      if (aKey) authorCount.set(aKey, (authorCount.get(aKey) || 0) + 1);
      if (c.layout_fit === 'cover_vertical') verticalCount++;
    };

    // Pasada 1: diversidad estricta (máx 2 del mismo repo, máx 1 por autor, máx 2 verticales)
    for (const c of eligible) {
      if (selected.length >= 5) break;
      if (c.layout_fit === 'cover_vertical' && verticalCount >= 2) continue;
      if ((repoCount.get(c.source_repo) || 0) >= 2) continue;
      const aKey = normalizeSearchText(c.author || '');
      if (aKey && (authorCount.get(aKey) || 0) >= 1) continue;
      addCandidate(c);
    }

    // Pasada 2: si faltan para llegar a 5, relajar tope por repo manteniendo máx 1 por autor
    if (selected.length < 5) {
      for (const c of eligible) {
        if (selected.length >= 5) break;
        if (pickedKeys.has(normalizeUrlKey(c.url))) continue;
        if (c.layout_fit === 'cover_vertical' && verticalCount >= 2) continue;
        const aKey = normalizeSearchText(c.author || '');
        if (aKey && (authorCount.get(aKey) || 0) >= 1) continue;
        addCandidate(c);
      }
    }

    // Pasada 3: solo si quedaron menos de 3 candidatos, relajar tope de autor
    if (selected.length < 3) {
      for (const c of eligible) {
        if (selected.length >= 3) break;
        if (pickedKeys.has(normalizeUrlKey(c.url))) continue;
        if (c.layout_fit === 'cover_vertical' && verticalCount >= 2) continue;
        addCandidate(c);
      }
    }

    return selected;
  };

  let magazinePool = buildPool(1600);
  if (magazinePool.length < 5) {
    magazinePool = buildPool(1280);
  }

  return {
    hero,
    magazinePool,
    totalEvaluated: rawCandidates.length,
    totalAccepted: clean.length
  };
}

// ============================================================================
// GUARDADO DETERMINISTA EN R2 (tgreenp-assets)
// ============================================================================

async function downloadRawImage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': MEDIA_USER_AGENT,
        Accept: 'image/webp,image/jpeg,image/png,image/*;q=0.8'
      }
    });
    if (!res.ok) return null;
    const contentType = String(res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    if (!contentType.startsWith('image/') || REJECTED_MIME_RE.test(contentType)) return null;
    const buffer = await res.arrayBuffer();
    if (!buffer || buffer.byteLength < 8192) return null;
    return { buffer, contentType, bytes: buffer.byteLength };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function saveHeroToR2(bucket, candidate, { country = 'global', slug = 'item', kind = 'protected_area' } = {}) {
  if (!bucket || !candidate?.url) return null;
  const downloaded = await downloadRawImage(candidate.url);
  if (!downloaded) return null;

  const countryPart = slugifyPathPart(country, 'global');
  const slugPart = slugifyPathPart(slug, 'item');
  const prefix = kind === 'protected_area' || kind === 'parque' ? 'parks' : 'regions';
  const ext = inferExtFromMimeOrUrl(downloaded.contentType, candidate.url);
  const key = `${prefix}/${countryPart}/${slugPart}/hero.${ext}`;

  const customMetadata = {
    source_repo: String(candidate.source_repo || ''),
    author: String(candidate.author || ''),
    license: String(candidate.license || ''),
    source_url: String(candidate.source_url || candidate.url || ''),
    width: String(candidate.width || ''),
    height: String(candidate.height || ''),
    aspect_ratio: String(candidate.aspect_ratio || '')
  };

  await bucket.put(key, downloaded.buffer, {
    httpMetadata: {
      contentType: downloaded.contentType,
      cacheControl: 'public, max-age=31536000, immutable'
    },
    customMetadata
  });

  return {
    r2_key: key,
    content_type: downloaded.contentType,
    bytes: downloaded.bytes,
    ...customMetadata
  };
}

export async function saveMagazinePoolToR2(bucket, candidatesTop5 = [], { country = 'global', slug = 'item' } = {}) {
  if (!bucket || !Array.isArray(candidatesTop5) || candidatesTop5.length === 0) {
    return { saved: [], manifest_key: null };
  }

  const countryPart = slugifyPathPart(country, 'global');
  const slugPart = slugifyPathPart(slug, 'item');
  const baseDir = `magazine-pool/${countryPart}/${slugPart}`;
  const batch = candidatesTop5.slice(0, 5);

  const downloadedSettled = await Promise.allSettled(
    batch.map(async (candidate) => {
      const downloaded = await downloadRawImage(candidate.url);
      if (!downloaded) return null;
      return { candidate, downloaded };
    })
  );

  const seenByteSizes = new Set();
  const uniqueDownloads = [];
  for (const r of downloadedSettled) {
    if (r.status !== 'fulfilled' || !r.value) continue;
    const { bytes } = r.value.downloaded;
    if (seenByteSizes.has(bytes)) continue;
    seenByteSizes.add(bytes);
    uniqueDownloads.push(r.value);
  }

  const settled = await Promise.allSettled(
    uniqueDownloads.map(async ({ candidate, downloaded }, idx) => {
      const ext = inferExtFromMimeOrUrl(downloaded.contentType, candidate.url);
      const num = String(idx + 1).padStart(2, '0');
      const r2Key = `${baseDir}/${num}.${ext}`;

      const customMetadata = {
        source_repo: String(candidate.source_repo || ''),
        author: String(candidate.author || ''),
        license: String(candidate.license || ''),
        source_url: String(candidate.source_url || candidate.url || ''),
        width: String(candidate.width || ''),
        height: String(candidate.height || ''),
        aspect_ratio: String(candidate.aspect_ratio || ''),
        layout_fit: String(candidate.layout_fit || '')
      };

      await bucket.put(r2Key, downloaded.buffer, {
        httpMetadata: {
          contentType: downloaded.contentType,
          cacheControl: 'public, max-age=31536000, immutable'
        },
        customMetadata
      });

      return {
        r2_key: r2Key,
        source_repo: candidate.source_repo,
        author: candidate.author,
        license: candidate.license,
        source_url: candidate.source_url || candidate.url,
        width: candidate.width,
        height: candidate.height,
        aspect_ratio: candidate.aspect_ratio,
        layout_fit: candidate.layout_fit,
        content_type: downloaded.contentType,
        bytes: downloaded.bytes
      };
    })
  );

  const saved = settled
    .filter((r) => r.status === 'fulfilled' && r.value)
    .map((r) => r.value);

  const manifestKey = `${baseDir}/manifest.json`;
  const manifestBody = JSON.stringify(
    {
      country: countryPart,
      slug: slugPart,
      generated_at: new Date().toISOString(),
      count: saved.length,
      items: saved
    },
    null,
    2
  );

  await bucket.put(manifestKey, manifestBody, {
    httpMetadata: {
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'public, max-age=3600'
    }
  });

  return { saved, manifest_key: manifestKey };
}

// ============================================================================
// ORQUESTADOR COMPLETO DE CASCADA MULTI-REPO
// ============================================================================

export async function collectGreenMediaCandidates({
  env = {},
  query = '',
  title = '',
  entityKind = 'protected_area',
  wikidataId = null,
  lat = null,
  lng = null,
  includeEditorialPool = false
} = {}) {
  const searchQuery = String(query || title || '').trim();
  const isTaxon = entityKind === 'taxon';

  // Separación estricta por entity_kind: iNaturalist/GBIF solo para taxones/especies
  const primaryTasks = isTaxon
    ? [
        fetchWikimediaCandidates({ title, query: searchQuery, wikidataId }),
        fetchINaturalistCandidates({ query: searchQuery, lat, lng }),
        fetchGbifCandidates({ query: searchQuery, lat, lng }),
        fetchOpenverseCandidates({ query: searchQuery, env })
      ]
    : [
        fetchWikimediaCandidates({ title, query: searchQuery, wikidataId }),
        fetchNasaCandidates({ query: searchQuery }),
        fetchOpenverseCandidates({ query: searchQuery, env })
      ];

  // Si includeEditorialPool está activo y existe PEXELS_API_KEY, sumarlo en paralelo al pool primario
  if (includeEditorialPool && env?.PEXELS_API_KEY) {
    primaryTasks.push(fetchPexelsCandidates({ query: searchQuery, env }));
  }

  const primarySettled = await Promise.allSettled(primaryTasks);

  const allCandidates = [];
  for (const r of primarySettled) {
    if (r.status === 'fulfilled' && Array.isArray(r.value)) {
      allCandidates.push(...r.value);
    }
  }

  let scored = scoreAndFilterCandidates(allCandidates, { entityKind, title: title || searchQuery });

  // Fallback editorial opcional (Unsplash / Pexels) SOLO si hay keys y faltan fotos
  if ((!scored.hero || scored.magazinePool.length < 5) && (env?.UNSPLASH_ACCESS_KEY || env?.PEXELS_API_KEY)) {
    const fallbackSettled = await Promise.allSettled([
      fetchUnsplashCandidates({ query: searchQuery, env }),
      fetchPexelsCandidates({ query: searchQuery, env })
    ]);
    for (const r of fallbackSettled) {
      if (r.status === 'fulfilled' && Array.isArray(r.value)) {
        allCandidates.push(...r.value);
      }
    }
    scored = scoreAndFilterCandidates(allCandidates, { entityKind, title: title || searchQuery });
  }

  return { allCandidates, scored };
}

export async function runGreenMediaCascade({
  env = {},
  query = '',
  title = '',
  country = 'global',
  slug = 'item',
  kind = 'protected_area',
  wikidataId = null,
  lat = null,
  lng = null
} = {}) {
  const { scored } = await collectGreenMediaCandidates({
    env,
    query,
    title,
    entityKind: kind,
    wikidataId,
    lat,
    lng
  });

  const bucket = env?.R2_GREEN_ASSETS || null;
  let heroSaved = null;
  let poolSaved = { saved: [], manifest_key: null };

  if (bucket) {
    const [hRes, pRes] = await Promise.all([
      scored.hero ? saveHeroToR2(bucket, scored.hero, { country, slug, kind }) : Promise.resolve(null),
      scored.magazinePool.length > 0
        ? saveMagazinePoolToR2(bucket, scored.magazinePool, { country, slug })
        : Promise.resolve({ saved: [], manifest_key: null })
    ]);
    heroSaved = hRes;
    poolSaved = pRes;
  }

  return {
    hero: heroSaved,
    magazine_pool: poolSaved.saved,
    manifest_key: poolSaved.manifest_key,
    stats: {
      total_evaluated: scored.totalEvaluated,
      total_accepted: scored.totalAccepted,
      hero_found: Boolean(scored.hero),
      pool_selected: scored.magazinePool.length,
      pool_saved: poolSaved.saved.length
    }
  };
}
