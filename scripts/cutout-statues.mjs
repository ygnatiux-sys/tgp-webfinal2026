import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve('public/images/museum');
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

async function cutoutImage(inputPath, outputName) {
  console.log(`Processing ${inputPath}...`);
  const image = sharp(inputPath);
  const metadata = await image.metadata();
  const { width, height } = metadata;

  // Get raw RGBA buffer
  const { data: rawBuffer } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  const visited = new Uint8Array(width * height);
  const queue = [];

  // Helper function to check if a pixel is background-like (near white)
  function isBgPixel(idx) {
    const r = rawBuffer[idx * 4];
    const g = rawBuffer[idx * 4 + 1];
    const b = rawBuffer[idx * 4 + 2];
    // Distance from white (255, 255, 255)
    // or high brightness with low saturation
    const brightness = (r + g + b) / 3;
    const maxVal = Math.max(r, g, b);
    const minVal = Math.min(r, g, b);
    const diff = maxVal - minVal;
    
    // Background is high luminance and low saturation (pure studio white/light gray)
    return brightness >= 238 && diff <= 22;
  }

  // Seed outer edges into BFS queue
  for (let x = 0; x < width; x++) {
    // top row
    queue.push(0 * width + x);
    visited[0 * width + x] = 1;
    // bottom row
    queue.push((height - 1) * width + x);
    visited[(height - 1) * width + x] = 1;
  }
  for (let y = 0; y < height; y++) {
    // left column
    const idxL = y * width + 0;
    if (!visited[idxL]) {
      queue.push(idxL);
      visited[idxL] = 1;
    }
    // right column
    const idxR = y * width + (width - 1);
    if (!visited[idxR]) {
      queue.push(idxR);
      visited[idxR] = 1;
    }
  }

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const cx = curr % width;
    const cy = Math.floor(curr / width);

    if (isBgPixel(curr)) {
      rawBuffer[curr * 4 + 3] = 0; // Transparent!

      // Check 4 neighbors
      const neighbors = [
        [cx + 1, cy],
        [cx - 1, cy],
        [cx, cy + 1],
        [cx, cy - 1]
      ];

      for (const [nx, ny] of neighbors) {
        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          const nIdx = ny * width + nx;
          if (!visited[nIdx]) {
            visited[nIdx] = 1;
            if (isBgPixel(nIdx)) {
              queue.push(nIdx);
            } else {
              // Edge feathering: if very close to bg, soften alpha
              const r = rawBuffer[nIdx * 4];
              const g = rawBuffer[nIdx * 4 + 1];
              const b = rawBuffer[nIdx * 4 + 2];
              const br = (r + g + b) / 3;
              if (br > 230) {
                // Soft edge transition
                rawBuffer[nIdx * 4 + 3] = Math.round(((255 - br) / 25) * 255);
              }
            }
          }
        }
      }
    }
  }

  // Save as WebP with alpha channel and PNG
  const webpPath = path.join(outDir, `${outputName}.webp`);
  const pngPath = path.join(outDir, `${outputName}.png`);

  await sharp(rawBuffer, {
    raw: {
      width,
      height,
      channels: 4
    }
  })
    .trim({ threshold: 5 }) // trim transparent pixels
    .webp({ quality: 92, alphaQuality: 100, lossless: false })
    .toFile(webpPath);

  await sharp(rawBuffer, {
    raw: {
      width,
      height,
      channels: 4
    }
  })
    .trim({ threshold: 5 })
    .png({ quality: 90 })
    .toFile(pngPath);

  console.log(`Saved ${webpPath} and ${pngPath}`);
}

async function main() {
  const images = [
    {
      src: 'C:/Users/ygnat/.gemini/antigravity-ide/brain/829056c8-dd3a-4707-97d0-47bfb243c9ae/statue_hermes_1792967460310.jpg',
      name: 'statue-hermes'
    },
    {
      src: 'C:/Users/ygnat/.gemini/antigravity-ide/brain/829056c8-dd3a-4707-97d0-47bfb243c9ae/statue_jupiter_1792967478623.jpg',
      name: 'statue-jupiter'
    },
    {
      src: 'C:/Users/ygnat/.gemini/antigravity-ide/brain/829056c8-dd3a-4707-97d0-47bfb243c9ae/statue_athena_1792967497209.jpg',
      name: 'statue-athena'
    },
    {
      src: 'C:/Users/ygnat/.gemini/antigravity-ide/brain/829056c8-dd3a-4707-97d0-47bfb243c9ae/statue_nike_1792967519645.jpg',
      name: 'statue-nike'
    }
  ];

  for (const item of images) {
    await cutoutImage(item.src, item.name);
  }
  console.log('All statues successfully processed!');
}

main().catch(console.error);
