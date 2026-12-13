/**
 * scripts/build-trivia-deck.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * Lee `data/trivia/giza-trivia-master.xlsx` con ExcelJS, valida cada fila contra
 * el esquema estricto de Zod (sincronizado con `src/lib/trivia/schema.ts`) y
 * compila `src/data/trivia/giza-deck.json`.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Esquema Zod idéntico a src/lib/trivia/schema.ts para ejecución directa en Node ESM
const TriviaCardSchema = z
  .object({
    id: z.string().min(3),
    deckId: z.string().min(2),
    mode: z.enum(['identify', 'reveal_detail']),
    title: z.string().min(3),
    question: z.string().min(10),
    imageUrl: z.string().url(),
    wikiCredit: z.string().min(3),
    license: z.string().min(2),
    focalPoint: z.object({
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100)
    }),
    zoomSteps: z.tuple([
      z.number().min(1).max(5),
      z.number().min(1).max(4),
      z.number().min(1).max(3)
    ]),
    options: z.array(z.string().min(1)).min(3).max(4),
    correctIndex: z.number().int().min(0).max(3),
    hints: z.tuple([z.string().min(5), z.string().min(5)]),
    maxAttempts: z.number().int().min(1).max(3).default(2),
    editorialBack: z.string().min(20),
    difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)])
  })
  .refine((card) => card.correctIndex < card.options.length, {
    message: 'correctIndex fuera de rango respecto de options',
    path: ['correctIndex']
  });

const TriviaDeckSchema = z.object({
  deckId: z.string().min(2),
  title: z.string().min(3),
  subtitle: z.string().min(3),
  version: z.string(),
  updatedAt: z.string(),
  cards: z.array(TriviaCardSchema).min(1)
});

function cellToString(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'object' && 'text' in val) return String(val.text).trim();
  if (typeof val === 'object' && 'hyperlink' in val) return String(val.text || val.hyperlink).trim();
  return String(val).trim();
}

async function main() {
  const xlsxPath = path.join(ROOT_DIR, 'data', 'trivia', 'giza-trivia-master.xlsx');
  if (!fs.existsSync(xlsxPath)) {
    throw new Error(
      `No se encontró ${xlsxPath}. Ejecutá primero: node scripts/generate-giza-assets.mjs`
    );
  }

  console.log('📖 Leyendo planilla maestra:', path.relative(ROOT_DIR, xlsxPath));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(xlsxPath);

  const sheet = workbook.getWorksheet('Giza_Trivia_Master') || workbook.worksheets[0];
  if (!sheet) {
    throw new Error('El archivo Excel no contiene hojas de cálculo.');
  }

  const headerMap = {};
  sheet.getRow(1).eachCell((cell, colNumber) => {
    headerMap[cellToString(cell.value)] = colNumber;
  });

  const getVal = (row, key) => {
    const col = headerMap[key];
    return col ? cellToString(row.getCell(col).value) : '';
  };

  const rawCards = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const id = getVal(row, 'id');
    if (!id) return;

    const difficultyNum = Number(getVal(row, 'difficulty') || '1');
    const optionsArr = getVal(row, 'options')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);

    rawCards.push({
      id,
      deckId: getVal(row, 'deck_id') || 'giza-plateau-pilot',
      mode: getVal(row, 'mode'),
      title: getVal(row, 'title'),
      question: getVal(row, 'question'),
      imageUrl: getVal(row, 'image_url'),
      wikiCredit: getVal(row, 'wiki_credit'),
      license: getVal(row, 'license'),
      focalPoint: {
        x: Number(getVal(row, 'focal_x')),
        y: Number(getVal(row, 'focal_y'))
      },
      zoomSteps: [
        Number(getVal(row, 'initial_zoom') || '1'),
        Number(getVal(row, 'zoom_step_2') || '1'),
        Number(getVal(row, 'zoom_step_3') || '1')
      ],
      options: optionsArr,
      correctIndex: Number(getVal(row, 'correct_index')),
      hints: [getVal(row, 'hint_1'), getVal(row, 'hint_2')],
      maxAttempts: Number(getVal(row, 'max_attempts') || '2'),
      editorialBack: getVal(row, 'editorial_back'),
      difficulty: difficultyNum === 3 ? 3 : difficultyNum === 2 ? 2 : 1
    });
  });

  const deckPayload = {
    deckId: rawCards[0]?.deckId || 'giza-plateau-pilot',
    title: 'TGP Culture & Heritage Trivia · Meseta de Guiza',
    subtitle: 'Identificación monumental y revelación progresiva de cúspides y aparejos megalíticos',
    version: '1.0.0',
    updatedAt: new Date().toISOString(),
    cards: rawCards
  };

  // Validación estricta con Zod
  const parsedDeck = TriviaDeckSchema.parse(deckPayload);

  const outDir = path.join(ROOT_DIR, 'src', 'data', 'trivia');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'giza-deck.json');
  fs.writeFileSync(outPath, JSON.stringify(parsedDeck, null, 2) + '\n', 'utf8');

  console.log(`\n✅ Validación Zod exitosa (${parsedDeck.cards.length} cartas compiladas):`);
  console.table(
    parsedDeck.cards.map((c) => ({
      id: c.id,
      mode: c.mode,
      diff: c.difficulty,
      focal: `${c.focalPoint.x}%,${c.focalPoint.y}%`,
      zoom: c.zoomSteps.join(' -> '),
      license: c.license
    }))
  );
  console.log(`📦 JSON compilado en: ${path.relative(ROOT_DIR, outPath)}\n`);
}

main().catch((err) => {
  console.error('❌ Error de validación/compilación en build-trivia-deck.mjs:');
  if (err?.issues) {
    console.error(JSON.stringify(err.issues, null, 2));
  } else {
    console.error(err);
  }
  process.exit(1);
});
