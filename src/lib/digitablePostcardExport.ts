import type { FaunaSpecies } from '../data/digitables/faunaArgentina';

/**
 * Renderiza el SVG pintado por el usuario sobre papel algodón cálido (#FFFDF8)
 * y devuelve un Data URL ligero para guardar en álbum / modal de revelación.
 */
export async function renderPaintedArtworkDataUrl(
  svgEl: SVGSVGElement,
  size = 720
): Promise<string> {
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(size));
  clone.setAttribute('height', String(size));
  clone.querySelectorAll<SVGElement>('[style]').forEach((el) => {
    el.style.transform = '';
  });

  const svgStr = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = blobUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);

    const webp = canvas.toDataURL('image/webp', 0.88);
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

/**
 * Serializa el SVG pintado por el usuario a una postal cuadrada coleccionable (1080x1080 PNG)
 * con marco de papel algodón, tipografía editorial y sello Ex-Libris.
 */
export async function downloadDigitablePostcard(
  svgEl: SVGSVGElement,
  species: FaunaSpecies,
  lang: 'es' | 'en' = 'es'
): Promise<void> {
  const size = 1080;
  const pad = 74;
  const artSize = size - pad * 2;
  const artY = 58;

  // Clonar el SVG limpio sin transformaciones en curso de GSAP
  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(artSize));
  clone.setAttribute('height', String(artSize));
  clone.querySelectorAll<SVGElement>('[style]').forEach((el) => {
    el.style.transform = '';
  });

  const svgStr = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = blobUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size + 130;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Fondo papel algodón cálido
    ctx.fillStyle = '#FFFDF8';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Marco interior fino
    ctx.strokeStyle = 'rgba(45, 36, 30, 0.18)';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

    // Dibujo SVG pintado dentro de marco redondeado
    ctx.save();
    const r = 28;
    ctx.beginPath();
    ctx.moveTo(pad + r, artY);
    ctx.lineTo(pad + artSize - r, artY);
    ctx.quadraticCurveTo(pad + artSize, artY, pad + artSize, artY + r);
    ctx.lineTo(pad + artSize, artY + artSize - r);
    ctx.quadraticCurveTo(pad + artSize, artY + artSize, pad + artSize - r, artY + artSize);
    ctx.lineTo(pad + r, artY + artSize);
    ctx.quadraticCurveTo(pad, artY + artSize, pad, artY + artSize - r);
    ctx.lineTo(pad, artY + r);
    ctx.quadraticCurveTo(pad, artY, pad + r, artY);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(img, pad, artY, artSize, artSize);
    ctx.restore();

    // Borde oscuro del lienzo
    ctx.strokeStyle = '#2D241E';
    ctx.lineWidth = 6;
    ctx.strokeRect(pad, artY, artSize, artSize);

    // Pie editorial de la postal
    const footerY = artY + artSize + 52;
    ctx.fillStyle = '#2D241E';
    ctx.font = 'bold 42px Georgia, serif';
    ctx.fillText(species.name, pad, footerY);

    ctx.fillStyle = '#6E5644';
    ctx.font = 'italic 24px Georgia, serif';
    const subline =
      lang === 'en' && species.subtitle
        ? `${species.subtitle} · ${species.biome}`
        : `${species.scientificName} · ${species.biome}`;
    ctx.fillText(subline, pad, footerY + 38);

    // Sello Ex-Libris dibujado en esquina inferior derecha
    ctx.save();
    ctx.translate(size - pad - 62, footerY + 12);
    ctx.rotate((-10 * Math.PI) / 180);
    ctx.strokeStyle = '#9E2A2B';
    ctx.lineWidth = 4;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#9E2A2B';
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('EX-LIBRIS', 0, -14);
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(lang === 'en' ? 'UNLOCKED' : 'REVELADO', 0, 8);
    ctx.font = '13px monospace';
    ctx.fillText(`ARG #${species.numberLabel}`, 0, 28);
    ctx.restore();

    const pngUrl = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download =
      lang === 'en'
        ? `argentina-explorer-${species.numberLabel}-${species.id}.png`
        : `digitable-${species.numberLabel}-${species.id}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}
