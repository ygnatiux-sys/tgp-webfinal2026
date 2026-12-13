import { z } from 'zod';

/**
 * src/lib/trivia/schema.ts
 * Esquema estricto Zod para TGP Culture & Heritage Trivia (Piloto Pirámides de Guiza).
 * Garantiza que ninguna carta compilada desde Excel/CSV salga sin atribución Wikimedia,
 * coordenadas de foco o pasos de zoom progresivo válidos.
 */

export const TriviaModeSchema = z.enum(['identify', 'reveal_detail']);
export type TriviaMode = z.infer<typeof TriviaModeSchema>;

export const TriviaDifficultySchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type TriviaDifficulty = z.infer<typeof TriviaDifficultySchema>;

export const FocalPointSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100)
});
export type FocalPoint = z.infer<typeof FocalPointSchema>;

export const TriviaCardSchema = z
  .object({
    id: z.string().min(3),
    deckId: z.string().min(2),
    mode: TriviaModeSchema,
    title: z.string().min(3),
    question: z.string().min(10),
    imageUrl: z.string().regex(/^https?:\/\/.+/i, 'Debe ser una URL HTTP/HTTPS válida'),
    wikiCredit: z.string().min(3),
    license: z.string().min(2),
    focalPoint: FocalPointSchema,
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
    difficulty: TriviaDifficultySchema
  })
  .refine((card) => card.correctIndex < card.options.length, {
    message: 'correctIndex debe apuntar a un índice válido dentro de options',
    path: ['correctIndex']
  });

export type TriviaCard = z.infer<typeof TriviaCardSchema>;

export const TriviaDeckSchema = z.object({
  deckId: z.string().min(2),
  title: z.string().min(3),
  subtitle: z.string().min(3),
  version: z.string().default('1.0.0'),
  updatedAt: z.string(),
  cards: z.array(TriviaCardSchema).min(1)
});

export type TriviaDeck = z.infer<typeof TriviaDeckSchema>;
