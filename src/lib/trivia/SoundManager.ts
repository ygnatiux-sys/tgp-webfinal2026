import { Howl, Howler } from 'howler';

/**
 * src/lib/trivia/SoundManager.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Fase 3 — Motor de Audio Táctil sobre Howler.js para TGP Culture & Heritage Trivia.
 * Genera buffers PCM WAV en memoria (data:audio/wav;base64) cargados en instancias
 * de Howl, garantizando sonido táctil inmediato (piedra caliza, giro 3D, acorde
 * cálido egipcio, pulso grave de error y fanfarria dorada) sin depender de .mp3 externos.
 * Incluye persistencia de mute en localStorage ('tgp_trivia_muted_v1').
 * ─────────────────────────────────────────────────────────────────────────────
 */

export type TriviaSoundType = 'click' | 'hint' | 'flip' | 'correct' | 'wrong' | 'fanfare';

const MUTE_STORAGE_KEY = 'tgp_trivia_muted_v1';
const SAMPLE_RATE = 22050;

interface NoteSegment {
  freq: number;
  endFreq?: number;
  duration: number;
  type?: 'sine' | 'triangle' | 'noise';
  gain?: number;
}

function buildWavDataUri(segments: NoteSegment[]): string {
  const totalSamples = segments.reduce(
    (acc, seg) => acc + Math.max(1, Math.floor(seg.duration * SAMPLE_RATE)),
    0
  );

  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, totalSamples * 2, true);

  let offset = 44;
  let phase = 0;

  for (const seg of segments) {
    const count = Math.max(1, Math.floor(seg.duration * SAMPLE_RATE));
    const startF = seg.freq;
    const endF = seg.endFreq ?? seg.freq;
    const wave = seg.type ?? 'sine';
    const peak = seg.gain ?? 0.35;

    for (let i = 0; i < count; i++) {
      const p = i / count;
      const freq = startF + (endF - startF) * p;
      phase += (2 * Math.PI * freq) / SAMPLE_RATE;

      const attack = Math.min(1, i / (SAMPLE_RATE * 0.008));
      const release = Math.pow(1 - p, 1.45);
      const env = attack * release;

      let raw = 0;
      if (wave === 'sine') {
        raw = Math.sin(phase);
      } else if (wave === 'triangle') {
        raw = (2 / Math.PI) * Math.asin(Math.sin(phase));
      } else {
        raw = (Math.random() * 2 - 1) * 0.55 + Math.sin(phase) * 0.45;
      }

      const sample = Math.max(-1, Math.min(1, raw * peak * env));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

let bank: Record<TriviaSoundType, Howl> | null = null;
let mutedState = false;

function ensureSoundBank(): Record<TriviaSoundType, Howl> | null {
  if (typeof window === 'undefined') return null;
  if (bank) return bank;

  bank = {
    // Clic táctil de piedra caliza
    click: new Howl({
      src: [
        buildWavDataUri([
          { freq: 420, endFreq: 640, duration: 0.045, type: 'triangle', gain: 0.28 }
        ])
      ],
      volume: 0.45
    }),
    // Apertura de pista / zoom óptico
    hint: new Howl({
      src: [
        buildWavDataUri([
          { freq: 528, endFreq: 660, duration: 0.07, type: 'sine', gain: 0.3 },
          { freq: 792, endFreq: 880, duration: 0.11, type: 'sine', gain: 0.28 }
        ])
      ],
      volume: 0.5
    }),
    // Giro 3D de la tarjeta IMAX
    flip: new Howl({
      src: [
        buildWavDataUri([
          { freq: 190, endFreq: 480, duration: 0.14, type: 'noise', gain: 0.24 }
        ])
      ],
      volume: 0.45
    }),
    // Acorde cálido de acierto arqueológico (quinta justa + tercera mayor dorada)
    correct: new Howl({
      src: [
        buildWavDataUri([
          { freq: 440, duration: 0.08, type: 'triangle', gain: 0.32 },
          { freq: 554.37, duration: 0.09, type: 'triangle', gain: 0.34 },
          { freq: 659.25, duration: 0.18, type: 'sine', gain: 0.38 }
        ])
      ],
      volume: 0.55
    }),
    // Pulso seco grave de error
    wrong: new Howl({
      src: [
        buildWavDataUri([
          { freq: 195, endFreq: 138, duration: 0.12, type: 'triangle', gain: 0.34 },
          { freq: 135, endFreq: 104, duration: 0.18, type: 'triangle', gain: 0.3 }
        ])
      ],
      volume: 0.5
    }),
    // Fanfarria de rango final desbloqueado
    fanfare: new Howl({
      src: [
        buildWavDataUri([
          { freq: 440, duration: 0.1, type: 'triangle', gain: 0.34 },
          { freq: 554.37, duration: 0.1, type: 'triangle', gain: 0.35 },
          { freq: 659.25, duration: 0.12, type: 'triangle', gain: 0.38 },
          { freq: 880, duration: 0.32, type: 'sine', gain: 0.42 }
        ])
      ],
      volume: 0.62
    })
  };

  return bank;
}

export function hydrateTriviaSoundMute(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    mutedState = localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    mutedState = false;
  }
  Howler.mute(mutedState);
  return mutedState;
}

export function isTriviaMuted(): boolean {
  return mutedState;
}

export function setTriviaMuted(muted: boolean): boolean {
  mutedState = muted;
  Howler.mute(muted);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, String(muted));
    } catch {
      // Ignorar
    }
  }
  return mutedState;
}

export function toggleTriviaMuted(): boolean {
  const next = !mutedState;
  setTriviaMuted(next);
  if (!next) {
    playTriviaSound('click');
  }
  return next;
}

export function playTriviaSound(type: TriviaSoundType) {
  if (mutedState) return;
  const b = ensureSoundBank();
  if (!b || !b[type]) return;
  b[type].play();
}
