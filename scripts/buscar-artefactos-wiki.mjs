import { searchWikimediaImages } from '../src/lib/wikimediaSearch.ts';

async function main() {
  const queries = [
    { key: 'willendorf', q: 'Venus of Willendorf Naturhistorisches Museum' },
    { key: 'gudea', q: 'Statue of Gudea Louvre diorite' },
    { key: 'agamemnon', q: 'Mask of Agamemnon National Archaeological Museum Athens' },
    { key: 'dama_elche', q: 'Dama de Elche Museo Arqueologico Nacional' }
  ];

  const results = {};

  for (const item of queries) {
    console.log(`\n🔍 Buscando: "${item.q}"...`);
    const imgs = await searchWikimediaImages(item.q, {
      limit: 4,
      orientation: 'any',
      minWidth: 800,
      minHeight: 800
    });
    console.log(`Encontradas ${imgs.length} imágenes:`);
    imgs.forEach((img, idx) => {
      console.log(`  [${idx}] ${img.title}`);
      console.log(`      Thumb: ${img.thumbUrl}`);
      console.log(`      Dim: ${img.width}x${img.height} (${img.orientation})`);
    });
    results[item.key] = imgs;
  }
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
