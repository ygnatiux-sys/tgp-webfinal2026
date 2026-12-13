/**
 * src/lib/trivia/osireionAssetLoader.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Sistema de Carga Asíncrona y Recorte Inteligente de Fondo (Smart Chroma Key)
 * para "El Corredor del Osireion".
 *
 * 1. Busca los 4 archivos canónicos en `/assets/*.png` (`runner.png`,
 *    `granite_wall.png`, `colossus.png`, `scarab_life.png`) y soporta fallback
 *    automático a `/trivia/osireion-fx/*.webp` o `.jpg` si se cambia la extensión.
 * 2. Recorte Automático de Fondo (Chroma Key Inteligente en Canvas Auxiliar):
 *    - Muestrea los píxeles de las 4 esquinas de cada sprite (`runner`, `colossus`, `scarab_life`).
 *    - Detecta si el fondo es negro puro (#000000) o magenta (#FF00FF).
 *    - Aplica una curva de transparencia suave (`alpha = 0` en el fondo, rampa de
 *      feathering entre distancia cromática 18..64) para que el cuerpo interior
 *      del corredor (sombras dorsales, tocado negro/oro y taparrabos blanco)
 *      quede 100% OPACO y sólido, evitando la fantasmagoría del modo `screen`,
 *      mientras conserva intacto el halo exterior "Borde Violeta / Oro Neón".
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface OsireionVisualAssets {
  runnerCanvas: HTMLCanvasElement | null;
  colossusCanvas: HTMLCanvasElement | null;
  scarabLifeDataUrl: string;
  graniteWallImg: HTMLImageElement | null;
  loaded: boolean;
}

const ASSET_CANDIDATES = {
  runner: ['/assets/runner.png', 'https://storage.thegreatpuzzleproject.com/vault-media/1795304809127-2bde8cac.webp', '/assets/runner.webp', '/assets/runner.jpg'],
  graniteWall: [
    'https://storage.thegreatpuzzleproject.com/vault-media/1795304733374-718d581c.webp',
    'https://storage.thegreatpuzzleproject.com/vault-media/1795304809968-62dea716.webp',
    '/assets/granite_wall.webp',
    '/assets/granite_wall.jpg'
  ],
  colossus: [
    '/assets/colossus.png',
    'https://storage.thegreatpuzzleproject.com/vault-media/1795304810710-88e8fba4.webp',
    '/assets/colossus.webp',
    '/assets/colossus.jpg'
  ],
  scarabLife: [
    '/assets/scarab_life.png',
    'https://storage.thegreatpuzzleproject.com/vault-media/1795304811448-27d97364.webp',
    '/assets/scarab_life.webp',
    '/trivia/svg/scarab-life.svg'
  ]
};

/**
 * Intenta cargar una imagen probando una lista de rutas candidatas (.png -> .webp -> .jpg).
 */
function loadFirstAvailableImage(urls: string[]): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= urls.length) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (img.naturalWidth > 0) resolve(img);
        else {
          idx += 1;
          tryNext();
        }
      };
      img.onerror = () => {
        idx += 1;
        tryNext();
      };
      img.src = urls[idx];
    };
    tryNext();
  });
}

/**
 * Recorta automáticamente el fondo (negro #000000 o magenta) de un sprite de 1 frame
 * en un `<canvas>` auxiliar en memoria usando Flood-Fill + tolerancia suave desde el borde
 * exterior, de modo que:
 * - El fondo exterior desaparece con `alpha = 0` y feathering anti-serrucho.
 * - Las zonas oscuras INTERNAS del personaje (las franjas negras del tocado Nemes
 *   o sombras de los músculos) NO se agujerean porque sólo se recorta el fondo
 *   conectado con el exterior.
 */
export function smartChromaKeySprite(
  img: HTMLImageElement,
  featherInner = 18,
  featherOuter = 68
): HTMLCanvasElement {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const offCanvas = document.createElement('canvas');
  offCanvas.width = w;
  offCanvas.height = h;
  const octx = offCanvas.getContext('2d', { willReadFrequently: true });
  if (!octx) return offCanvas;

  octx.drawImage(img, 0, 0, w, h);
  const imgData = octx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // 1. Detectar color promedio del fondo muestreando las 4 esquinas (5x5 px)
  const cornerCoords = [
    [2, 2],
    [w - 3, 2],
    [2, h - 3],
    [w - 3, h - 3]
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [cx, cy] of cornerCoords) {
    const p = (cy * w + cx) * 4;
    bgR += data[p];
    bgG += data[p + 1];
    bgB += data[p + 2];
  }
  bgR = Math.round(bgR / cornerCoords.length);
  bgG = Math.round(bgG / cornerCoords.length);
  bgB = Math.round(bgB / cornerCoords.length);

  // Función auxiliar de distancia cromática al color de fondo detectado
  const colorDist = (r: number, g: number, b: number) => {
    const dr = r - bgR;
    const dg = g - bgG;
    const db = b - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  // 2. Flood-fill BFS desde los 4 bordes exteriores para marcar únicamente el fondo externo
  // y proteger los tonos oscuros interiores del personaje (tocado Nemes negro/oro, pupilas, etc.)
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const enqueueIfBg = (x: number, y: number) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    const p = idx * 4;
    const dist = colorDist(data[p], data[p + 1], data[p + 2]);
    if (dist <= featherOuter) {
      visited[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueueIfBg(x, 0);
    enqueueIfBg(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    enqueueIfBg(0, y);
    enqueueIfBg(w - 1, y);
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % w;
    const cy = (curr - cx) / w;

    if (cx > 0) enqueueIfBg(cx - 1, cy);
    if (cx < w - 1) enqueueIfBg(cx + 1, cy);
    if (cy > 0) enqueueIfBg(cx, cy - 1);
    if (cy < h - 1) enqueueIfBg(cx, cy + 1);
  }

  // 3. Aplicar transparencia con rampa suave (feathering) en los píxeles del fondo exterior
  // conservando el halo dorado/violeta neón con alpha proporcional a su luminosidad
  const span = Math.max(1, featherOuter - featherInner);
  for (let i = 0; i < w * h; i++) {
    if (!visited[i]) continue;
    const p = i * 4;
    const dist = colorDist(data[p], data[p + 1], data[p + 2]);
    if (dist <= featherInner) {
      data[p + 3] = 0;
    } else {
      const ratio = (dist - featherInner) / span;
      data[p + 3] = Math.round(255 * Math.min(1, Math.max(0, ratio)));
    }
  }

  octx.putImageData(imgData, 0, 0);
  return offCanvas;
}

/**
 * Carga en paralelo los 4 assets de `/assets/` y devuelve los sprites recortados listos para Canvas.
 */
export async function loadOsireionVisualAssets(): Promise<OsireionVisualAssets> {
  if (typeof window === 'undefined') {
    return {
      runnerCanvas: null,
      colossusCanvas: null,
      scarabLifeDataUrl: '/assets/scarab_life.png',
      graniteWallImg: null,
      loaded: false
    };
  }

  const [runnerImg, graniteWallImg, colossusImg, scarabImg] = await Promise.all([
    loadFirstAvailableImage(ASSET_CANDIDATES.runner),
    loadFirstAvailableImage(ASSET_CANDIDATES.graniteWall),
    loadFirstAvailableImage(ASSET_CANDIDATES.colossus),
    loadFirstAvailableImage(ASSET_CANDIDATES.scarabLife)
  ]);

  const runnerCanvas = runnerImg ? smartChromaKeySprite(runnerImg, 16, 72) : null;
  const colossusCanvas = colossusImg ? smartChromaKeySprite(colossusImg, 16, 68) : null;

  let scarabLifeDataUrl = '/assets/scarab_life.png';
  if (scarabImg) {
    try {
      const scarabCanvas = smartChromaKeySprite(scarabImg, 18, 70);
      scarabLifeDataUrl = scarabCanvas.toDataURL('image/png');
    } catch {
      scarabLifeDataUrl = scarabImg.src;
    }
  }

  return {
    runnerCanvas,
    colossusCanvas,
    scarabLifeDataUrl,
    graniteWallImg,
    loaded: Boolean(runnerCanvas || graniteWallImg || colossusCanvas)
  };
}
