import { Howl, Howler } from 'howler';
import { $isMuted } from '../stores/digitablesStore';

interface ToneStep {
  freqStart: number;
  freqEnd: number;
  durationSec: number;
  gain: number;
  wobbleHz?: number;
  harmonics?: number;
}

const SAMPLE_RATE = 22050;

/**
 * Genera Data URIs WAV PCM mono en memoria para Howler
 * (sonidos expresivos de libro infantil, cero dependencias de red).
 */
function buildWavDataUri(steps: ToneStep[]): string {
  const totalSamples = steps.reduce(
    (acc, step) => acc + Math.floor(step.durationSec * SAMPLE_RATE),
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

  let sampleOffset = 0;
  let phase = 0;

  for (const step of steps) {
    const count = Math.floor(step.durationSec * SAMPLE_RATE);
    const harmonics = step.harmonics ?? 0.16;

    for (let i = 0; i < count; i++) {
      const t = i / count;
      const wobble = step.wobbleHz ? Math.sin(t * Math.PI * 2 * step.wobbleHz) * 14 : 0;
      const freq = Math.max(60, step.freqStart + (step.freqEnd - step.freqStart) * t + wobble);
      phase += (2 * Math.PI * freq) / SAMPLE_RATE;

      const attack = Math.min(1, i / (SAMPLE_RATE * 0.01));
      const decay = Math.pow(1 - t, 1.5);
      const wave =
        Math.sin(phase) * (1 - harmonics) +
        Math.sin(phase * 2) * harmonics +
        Math.sin(phase * 3) * (harmonics * 0.35);
      const value = Math.max(-1, Math.min(1, wave * step.gain * attack * decay));

      view.setInt16(44 + (sampleOffset + i) * 2, Math.round(value * 32767), true);
    }
    sampleOffset += count;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

let paintHowl: Howl | null = null;
let eraseHowl: Howl | null = null;
let errorHowl: Howl | null = null;
let resetHowl: Howl | null = null;
let revealHowl: Howl | null = null;
let whooshHowl: Howl | null = null;
let easterEggHowl: Howl | null = null;
let pageFlipHowl: Howl | null = null;

function ensureSounds() {
  if (typeof window === 'undefined') return;
  Howler.mute($isMuted.get());

  if (!paintHowl) {
    paintHowl = new Howl({
      src: [
        buildWavDataUri([
          { freqStart: 420, freqEnd: 720, durationSec: 0.085, gain: 0.28, harmonics: 0.2 }
        ])
      ],
      format: ['wav'],
      volume: 0.65
    });
  }

  if (!eraseHowl) {
    eraseHowl = new Howl({
      src: [
        buildWavDataUri([
          { freqStart: 390, freqEnd: 210, durationSec: 0.11, gain: 0.22, harmonics: 0.12 }
        ])
      ],
      format: ['wav'],
      volume: 0.55
    });
  }

  if (!errorHowl) {
    // "Boing / womp-womp" cómico cuando intenta pasar sin completar
    errorHowl = new Howl({
      src: [
        buildWavDataUri([
          { freqStart: 310, freqEnd: 235, durationSec: 0.13, gain: 0.28, wobbleHz: 5, harmonics: 0.32 },
          { freqStart: 225, freqEnd: 145, durationSec: 0.2, gain: 0.26, wobbleHz: 6, harmonics: 0.34 }
        ])
      ],
      format: ['wav'],
      volume: 0.65
    });
  }

  if (!resetHowl) {
    resetHowl = new Howl({
      src: [
        buildWavDataUri([
          { freqStart: 460, freqEnd: 380, durationSec: 0.065, gain: 0.18 },
          { freqStart: 350, freqEnd: 260, durationSec: 0.095, gain: 0.16 }
        ])
      ],
      format: ['wav'],
      volume: 0.5
    });
  }

  if (!revealHowl) {
    // Fanfarria juguetona de triunfo
    revealHowl = new Howl({
      src: [
        buildWavDataUri([
          { freqStart: 523.25, freqEnd: 530, durationSec: 0.085, gain: 0.24, harmonics: 0.25 },
          { freqStart: 659.25, freqEnd: 665, durationSec: 0.085, gain: 0.24, harmonics: 0.25 },
          { freqStart: 783.99, freqEnd: 790, durationSec: 0.09, gain: 0.25, harmonics: 0.28 },
          { freqStart: 659.25, freqEnd: 665, durationSec: 0.075, gain: 0.22, harmonics: 0.22 },
          { freqStart: 1046.5, freqEnd: 1065, durationSec: 0.32, gain: 0.28, wobbleHz: 3, harmonics: 0.3 }
        ])
      ],
      format: ['wav'],
      volume: 0.72
    });
  }

  if (!whooshHowl) {
    // Barrido cinemático para transición horizontal
    whooshHowl = new Howl({
      src: [
        buildWavDataUri([
          { freqStart: 240, freqEnd: 620, durationSec: 0.14, gain: 0.18, harmonics: 0.22 },
          { freqStart: 620, freqEnd: 390, durationSec: 0.12, gain: 0.14, harmonics: 0.15 }
        ])
      ],
      format: ['wav'],
      volume: 0.55
    });
  }

  if (!easterEggHowl) {
    // Campanita mágica chispeante para Easter Eggs
    easterEggHowl = new Howl({
      src: [
        buildWavDataUri([
          { freqStart: 880, freqEnd: 880, durationSec: 0.06, gain: 0.2, harmonics: 0.28 },
          { freqStart: 1174.66, freqEnd: 1174.66, durationSec: 0.06, gain: 0.22, harmonics: 0.28 },
          { freqStart: 1318.51, freqEnd: 1340, durationSec: 0.07, gain: 0.22, harmonics: 0.3 },
          { freqStart: 1760, freqEnd: 1780, durationSec: 0.22, gain: 0.22, wobbleHz: 4, harmonics: 0.3 }
        ])
      ],
      format: ['wav'],
      volume: 0.65
    });
  }

  if (!pageFlipHowl) {
    // Susurro breve de hoja de papel al pasar página del álbum
    pageFlipHowl = new Howl({
      src: [
        buildWavDataUri([
          { freqStart: 520, freqEnd: 290, durationSec: 0.09, gain: 0.14, harmonics: 0.1 }
        ])
      ],
      format: ['wav'],
      volume: 0.5
    });
  }
}

export function syncHowlerMute(muted: boolean) {
  if (typeof window === 'undefined') return;
  Howler.mute(muted);
}

export function playPaintSound() {
  if ($isMuted.get()) return;
  ensureSounds();
  if (!paintHowl) return;
  const id = paintHowl.play();
  const pitch = 0.92 + Math.random() * 0.22;
  paintHowl.rate(pitch, id);
}

export function playEraseSound() {
  if ($isMuted.get()) return;
  ensureSounds();
  eraseHowl?.play();
}

export function playErrorSound() {
  if ($isMuted.get()) return;
  ensureSounds();
  errorHowl?.play();
}

export function playResetSound() {
  if ($isMuted.get()) return;
  ensureSounds();
  resetHowl?.play();
}

export function playRevealSound() {
  if ($isMuted.get()) return;
  ensureSounds();
  revealHowl?.play();
}

export function playLevelWhooshSound() {
  if ($isMuted.get()) return;
  ensureSounds();
  whooshHowl?.play();
}

export function playEasterEggSound() {
  if ($isMuted.get()) return;
  ensureSounds();
  easterEggHowl?.play();
}

export function playPageFlipSound() {
  if ($isMuted.get()) return;
  ensureSounds();
  pageFlipHowl?.play();
}

/**
 * Acorde orgánico cálido tipo marimba / arpa de madera (Web Audio API nativa)
 * para la celebración Montessori al guardar una lámina.
 */
export function playMarimbaChord() {
  if (typeof window === 'undefined' || $isMuted.get()) return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 987.77]; // C5 - E5 - G5 - B5 (Maj7 cálido)
    const now = ctx.currentTime;

    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.085);

      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(freq * 2, now + i * 0.085);

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.08, now + i * 0.085);

      const start = now + i * 0.085;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.95);

      osc.connect(gain);
      harmonic.connect(harmGain);
      harmGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      harmonic.start(start);
      osc.stop(start + 1.0);
      harmonic.stop(start + 1.0);
    });
  } catch {
    // Ignorar si el navegador bloquea AudioContext
  }
}
