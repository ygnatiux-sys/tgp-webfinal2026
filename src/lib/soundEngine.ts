import { $isMuted, toggleMuted } from '../stores/digitablesStore';

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

// Estado para el trazo continuo de pincel/crayón
let brushSource: AudioBufferSourceNode | null = null;
let brushGain: GainNode | null = null;
let brushFilter: BiquadFilterNode | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = ctx.sampleRate; // 1 segundo reutilizable
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Ruido rosa suavizado (menos áspero que ruido blanco puro)
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.14;
  }
  noiseBuffer = buffer;
  return buffer;
}

function jitter(value: number, pct = 0.04): number {
  return value * (1 + (Math.random() * 2 - 1) * pct);
}

/** 1. Pasar página / deslizar lámina: roce suave de papel grueso (~180ms) */
export function playPageTurn(): void {
  if ($isMuted.get()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.setValueAtTime(1.1, now);
  filter.frequency.setValueAtTime(jitter(400), now);
  filter.frequency.exponentialRampToValueAtTime(jitter(1100), now + 0.08);
  filter.frequency.exponentialRampToValueAtTime(jitter(350), now + 0.18);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.16, now + 0.045);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  src.onended = () => {
    src.disconnect();
    filter.disconnect();
    gain.disconnect();
  };

  src.start(now);
  src.stop(now + 0.19);
}

/** 2. Seleccionar color o herramienta: toque corto y cálido de madera (~45ms) */
export function playColorPick(): void {
  if ($isMuted.get()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(jitter(220), now);
  osc.frequency.exponentialRampToValueAtTime(jitter(110), now + 0.045);

  gain.gain.setValueAtTime(0.15, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };

  osc.start(now);
  osc.stop(now + 0.05);
}

/** 3. Relleno mágico (Flood Fill): gota / burbuja suave de acuarela (~110ms) */
export function playMagicFill(): void {
  if ($isMuted.get()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(jitter(300), now);
  osc.frequency.exponentialRampToValueAtTime(jitter(620), now + 0.095);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(1100, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.115);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.onended = () => {
    osc.disconnect();
    filter.disconnect();
    gain.disconnect();
  };

  osc.start(now);
  osc.stop(now + 0.12);
}

/** 4a. Iniciar trazo continuo de crayón/pincel sobre papel */
export function startBrushStroke(): void {
  if ($isMuted.get()) return;
  const ctx = getAudioContext();
  if (!ctx || brushSource) return;

  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(950, now);
  filter.Q.setValueAtTime(1.4, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.setTargetAtTime(0.02, now, 0.03);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);

  brushSource = src;
  brushFilter = filter;
  brushGain = gain;
}

/** 4b. Modular volumen del trazo según velocidad del puntero */
export function updateBrushStroke(speed: number): void {
  if (!audioCtx || !brushGain || $isMuted.get()) return;
  const clamped = Math.max(0, Math.min(1, speed / 28));
  const target = 0.008 + clamped * 0.032; // Máximo 0.04
  brushGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.04);
}

/** 4c. Detener y limpiar nodos del trazo */
export function stopBrushStroke(): void {
  if (!brushSource || !brushGain || !brushFilter) return;
  const src = brushSource;
  const gain = brushGain;
  const filter = brushFilter;
  brushSource = null;
  brushGain = null;
  brushFilter = null;

  try {
    const ctx = audioCtx;
    if (ctx) {
      gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.025);
      setTimeout(() => {
        try {
          src.stop();
        } catch {}
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      }, 90);
    } else {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    }
  } catch {
    // Ignorar
  }
}

/** 5. Caída del sello de explorador: impacto grave amortiguado (~90ms) */
export function playStamp(): void {
  if ($isMuted.get()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(jitter(130), now);
  osc.frequency.exponentialRampToValueAtTime(jitter(55), now + 0.085);

  gain.gain.setValueAtTime(0.24, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.onended = () => {
    osc.disconnect();
    gain.disconnect();
  };

  osc.start(now);
  osc.stop(now + 0.1);
}

/** 6. Descubrimiento enciclopédico: arpegio cálido marimba/arpa pentatónica */
export function playDiscoveryChime(): void {
  if ($isMuted.get()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  // C4, E4, G4, B4, D5
  const notes = [261.63, 329.63, 392.0, 493.88, 587.33];
  const now = ctx.currentTime;

  notes.forEach((baseFreq, i) => {
    const start = now + i * 0.075;
    const freq = jitter(baseFreq, 0.012);

    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const harmGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    harm.type = 'triangle';
    harm.frequency.setValueAtTime(freq * 2, start);
    harmGain.gain.setValueAtTime(0.1, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.15, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.61);

    osc.connect(gain);
    harm.connect(harmGain);
    harmGain.connect(gain);
    gain.connect(ctx.destination);

    osc.onended = () => {
      osc.disconnect();
      harm.disconnect();
      harmGain.disconnect();
      gain.disconnect();
    };

    osc.start(start);
    harm.start(start);
    osc.stop(start + 0.62);
    harm.stop(start + 0.62);
  });
}

export function usePlayroomAudio() {
  return {
    get isMuted() {
      return $isMuted.get();
    },
    toggleMute: toggleMuted,
    subscribeMute: (cb: (muted: boolean) => void) => $isMuted.subscribe(cb),
    playPageTurn,
    playColorPick,
    playMagicFill,
    startBrushStroke,
    updateBrushStroke,
    stopBrushStroke,
    playStamp,
    playDiscoveryChime
  };
}
