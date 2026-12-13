/**
 * BichonautasAudio.ts
 * -------------------
 * Sistema de sonido procedural y SFX con Howler para Bichonautas Gastronómicos.
 *
 * Incluye:
 * - Gritito de Alegría (arpegio ascendente brillante)
 * - Risa (pulsos rítmicos risueños con vibrato)
 * - Enojo (deslizamiento descendente y queja cómica)
 * - Pop de Drag & Boing de rebote
 * - Confetti Fanfare + disparo visual de canvas-confetti
 *
 * Cero dependencias de archivos externos (Data URIs generados en memoria).
 */

import { Howl, Howler } from 'howler';
import confetti from 'canvas-confetti';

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
 * Genera un Data URI WAV PCM mono en memoria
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
    const harmonics = step.harmonics ?? 0.18;

    for (let i = 0; i < count; i++) {
      const t = i / count;
      const wobble = step.wobbleHz ? Math.sin(t * Math.PI * 2 * step.wobbleHz) * 16 : 0;
      const freq = Math.max(50, step.freqStart + (step.freqEnd - step.freqStart) * t + wobble);
      phase += (2 * Math.PI * freq) / SAMPLE_RATE;

      const attack = Math.min(1, i / (SAMPLE_RATE * 0.008));
      const decay = Math.pow(1 - t, 1.4);
      const wave =
        Math.sin(phase) * (1 - harmonics) +
        Math.sin(phase * 2) * harmonics +
        Math.sin(phase * 3) * (harmonics * 0.4);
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

class BichonautasAudioManager {
  private alegriaHowl: Howl | null = null;
  private risaHowl: Howl | null = null;
  private enojoHowl: Howl | null = null;
  private dragPopHowl: Howl | null = null;
  private boingHowl: Howl | null = null;
  private fanfareHowl: Howl | null = null;
  private isMuted: boolean = false;

  private ensureSounds() {
    if (typeof window === 'undefined') return;

    // 1. Gritito de Alegría: Arpegio de campanas felices (C5 -> E5 -> G5 -> C6)
    if (!this.alegriaHowl) {
      this.alegriaHowl = new Howl({
        src: [
          buildWavDataUri([
            { freqStart: 523, freqEnd: 560, durationSec: 0.07, gain: 0.28, harmonics: 0.25 },
            { freqStart: 659, freqEnd: 700, durationSec: 0.07, gain: 0.32, harmonics: 0.25 },
            { freqStart: 784, freqEnd: 820, durationSec: 0.08, gain: 0.35, harmonics: 0.25 },
            { freqStart: 1046, freqEnd: 1100, durationSec: 0.22, gain: 0.38, harmonics: 0.3 },
          ]),
        ],
        volume: 0.85,
      });
    }

    // 2. Risa: Tres pulsos risueños modulados con rebote lúdico
    if (!this.risaHowl) {
      this.risaHowl = new Howl({
        src: [
          buildWavDataUri([
            { freqStart: 440, freqEnd: 520, durationSec: 0.09, gain: 0.25, wobbleHz: 12 },
            { freqStart: 490, freqEnd: 580, durationSec: 0.09, gain: 0.28, wobbleHz: 14 },
            { freqStart: 520, freqEnd: 640, durationSec: 0.14, gain: 0.32, wobbleHz: 16 },
          ]),
        ],
        volume: 0.8,
      });
    }

    // 3. Enojo: Rechazo cómico con zumbido bajo y caída de pitch
    if (!this.enojoHowl) {
      this.enojoHowl = new Howl({
        src: [
          buildWavDataUri([
            { freqStart: 280, freqEnd: 160, durationSec: 0.12, gain: 0.32, harmonics: 0.4 },
            { freqStart: 150, freqEnd: 95, durationSec: 0.22, gain: 0.35, harmonics: 0.5, wobbleHz: 8 },
          ]),
        ],
        volume: 0.85,
      });
    }

    // 4. Drag Pop: Toque al agarrar un plato
    if (!this.dragPopHowl) {
      this.dragPopHowl = new Howl({
        src: [
          buildWavDataUri([
            { freqStart: 380, freqEnd: 720, durationSec: 0.045, gain: 0.24, harmonics: 0.15 },
          ]),
        ],
        volume: 0.7,
      });
    }

    // 5. Boing de Rebote: Resorte cuando el plato regresa a la cinta
    if (!this.boingHowl) {
      this.boingHowl = new Howl({
        src: [
          buildWavDataUri([
            { freqStart: 220, freqEnd: 480, durationSec: 0.12, gain: 0.26, wobbleHz: 18 },
            { freqStart: 480, freqEnd: 320, durationSec: 0.14, gain: 0.22, wobbleHz: 12 },
          ]),
        ],
        volume: 0.75,
      });
    }

    // 6. Fanfarria de Acierto / Confetti
    if (!this.fanfareHowl) {
      this.fanfareHowl = new Howl({
        src: [
          buildWavDataUri([
            { freqStart: 587, freqEnd: 587, durationSec: 0.08, gain: 0.3 },
            { freqStart: 587, freqEnd: 587, durationSec: 0.08, gain: 0.3 },
            { freqStart: 587, freqEnd: 587, durationSec: 0.08, gain: 0.3 },
            { freqStart: 880, freqEnd: 920, durationSec: 0.35, gain: 0.4, harmonics: 0.3 },
          ]),
        ],
        volume: 0.9,
      });
    }
  }

  playAlegría() {
    this.ensureSounds();
    if (this.alegriaHowl && !this.isMuted) {
      this.alegriaHowl.play();
    }
  }

  playRisa() {
    this.ensureSounds();
    if (this.risaHowl && !this.isMuted) {
      this.risaHowl.play();
    }
  }

  playEnojo() {
    this.ensureSounds();
    if (this.enojoHowl && !this.isMuted) {
      this.enojoHowl.play();
    }
  }

  playDragPop() {
    this.ensureSounds();
    if (this.dragPopHowl && !this.isMuted) {
      this.dragPopHowl.play();
    }
  }

  playBoing() {
    this.ensureSounds();
    if (this.boingHowl && !this.isMuted) {
      this.boingHowl.play();
    }
  }

  /**
   * Dispara sonido triunfal + lluvia de confeti en el navegador
   */
  playConfetti() {
    this.ensureSounds();
    if (this.fanfareHowl && !this.isMuted) {
      this.fanfareHowl.play();
    }

    if (typeof window !== 'undefined') {
      try {
        confetti({
          particleCount: 55,
          spread: 70,
          origin: { y: 0.65 },
          colors: ['#1abc9c', '#f39c12', '#9b59b6', '#3498db', '#e74c3c'],
          disableForReducedMotion: true,
        });
      } catch (err) {
        // Fallback silencioso si el canvas no está disponible
      }
    }
  }

  toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    Howler.mute(this.isMuted);
    return this.isMuted;
  }
}

export const gameAudio = new BichonautasAudioManager();
