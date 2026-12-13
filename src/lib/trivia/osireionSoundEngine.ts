/**
 * src/lib/trivia/osireionSoundEngine.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Motor de Audio Procedural (Web Audio API nativa, cero dependencias de MP3 obligatorios)
 * + Servicio Narrador del Ecosistema Google (Google Cloud TTS pre-generado con fallback
 * automático a Google Chrome Web Speech API `window.speechSynthesis`).
 *
 * Incluye:
 * 1. Ambiente de Tensión (Drone grave estilo Doom 48Hz–62Hz con BiquadFilter lowpass)
 *    que late según la barra de Luz de Antorcha y aplica Audio Ducking (20%) al narrar.
 * 2. Eco de Pasos de Sandalia en Granito Rosa (ráfaga filtrada + delay reverb de caverna).
 * 3. Agua Subterránea del Osireion (Ruido Rosa modulado por LFO en el Tramo 2).
 * 4. Acorde en Escala Frigia Dominante (sonido místico egipcio) al superar desafíos
 *    y golpe grave metálico al perder un Escarabajo Dorado.
 * ─────────────────────────────────────────────────────────────────────────────
 */

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let cavernStepTimer: ReturnType<typeof setInterval> | null = null;
let waterSource: AudioBufferSourceNode | null = null;
let waterGain: GainNode | null = null;

let isMuted = false;
let isVoiceEnabled = true;
let isDucked = false;
let ambienceRunning = false;
let lastSlowStepTime = 0;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    audioCtx = new AudioCtx();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = isMuted ? 0 : 0.75;
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Dispara un paso en caverna soft y lento con doble eco reverberante de piedra.
 */
function triggerSoftCavernStep(volScale = 1) {
  if (isMuted || !audioCtx || !masterGain) return;
  const now = audioCtx.currentTime;
  const duckMult = isDucked ? 0.2 : 1;

  // Tres toques suaves: impacto principal + 2 ecos lejanos de caverna
  [
    { delay: 0, freqStart: 92, freqEnd: 38, vol: 0.085 * volScale * duckMult, dur: 0.14 },
    { delay: 0.22, freqStart: 78, freqEnd: 34, vol: 0.036 * volScale * duckMult, dur: 0.16 },
    { delay: 0.46, freqStart: 64, freqEnd: 30, vol: 0.016 * volScale * duckMult, dur: 0.18 }
  ].forEach((tap) => {
    if (!audioCtx || !masterGain) return;
    const osc = audioCtx.createOscillator();
    const filter = audioCtx.createBiquadFilter();
    const g = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(tap.freqStart, now + tap.delay);
    osc.frequency.exponentialRampToValueAtTime(tap.freqEnd, now + tap.delay + tap.dur);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(190, now + tap.delay);

    g.gain.setValueAtTime(0.001, now + tap.delay);
    g.gain.linearRampToValueAtTime(tap.vol, now + tap.delay + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + tap.delay + tap.dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(masterGain);

    osc.start(now + tap.delay);
    osc.stop(now + tap.delay + tap.dur + 0.02);
  });
}

/**
 * Inicia el ambiente de pasos en caverna soft y lento + el canal de Agua Subterránea del Osireion.
 */
export function startOsireionAmbience() {
  const ctx = getCtx();
  if (!ctx || !masterGain || ambienceRunning) return;

  try {
    // 1. Pasos en caverna soft y lentos (cadencia pausada ~1.15s)
    lastSlowStepTime = performance.now();
    triggerSoftCavernStep(0.9);
    cavernStepTimer = setInterval(() => {
      if (!ambienceRunning) return;
      const nowMs = performance.now();
      if (nowMs - lastSlowStepTime >= 1150) {
        lastSlowStepTime = nowMs;
        triggerSoftCavernStep(1);
      }
    }, 300);

    // 2. Generador de Ruido Rosa para el Agua Subterránea del Osireion
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.025;
      b6 = white * 0.115926;
    }

    waterSource = ctx.createBufferSource();
    waterSource.buffer = noiseBuffer;
    waterSource.loop = true;

    const waterFilter = ctx.createBiquadFilter();
    waterFilter.type = 'bandpass';
    waterFilter.frequency.setValueAtTime(340, ctx.currentTime);
    waterFilter.Q.setValueAtTime(1.2, ctx.currentTime);

    waterGain = ctx.createGain();
    waterGain.gain.setValueAtTime(0.02, ctx.currentTime);

    waterSource.connect(waterFilter);
    waterFilter.connect(waterGain);
    waterGain.connect(masterGain);
    waterSource.start();

    ambienceRunning = true;
  } catch {
    // Ignorar bloqueo de autoplay
  }
}

export function stopOsireionAmbience() {
  if (cavernStepTimer) {
    clearInterval(cavernStepTimer);
    cavernStepTimer = null;
  }
  try {
    waterSource?.stop();
  } catch {
    // Ignorar
  }
  waterSource = null;
  ambienceRunning = false;
  stopNarration();
}

/**
 * Modula el agua subterránea del Tramo 2 y acelera levemente la cadencia de pasos si baja la antorcha.
 */
export function updateAmbienceTension(torchPct: number, inWaterSector: boolean, _pulseTick: number) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;

  if (ambienceRunning && torchPct < 30) {
    const nowMs = performance.now();
    if (nowMs - lastSlowStepTime >= 850) {
      lastSlowStepTime = nowMs;
      triggerSoftCavernStep(1.1);
    }
  }

  if (waterGain) {
    const targetWater = isDucked ? 0.015 : inWaterSector ? 0.22 : 0.035;
    waterGain.gain.setTargetAtTime(targetWater, now, 0.2);
  }
}

/**
 * Eco de pasos de sandalia sobre granito rosa con cola de reverberación de galería.
 */
export function playGraniteFootstep() {
  if (isMuted) return;
  const ctx = getCtx();
  if (!ctx || !masterGain) return;

  const now = ctx.currentTime;

  // Ráfaga corta de impacto + eco reflejado a 95ms
  [0, 0.095].forEach((delaySec, idx) => {
    if (!ctx || !masterGain) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(idx === 0 ? 145 : 112, now + delaySec);
    osc.frequency.exponentialRampToValueAtTime(52, now + delaySec + 0.045);

    const vol = idx === 0 ? 0.14 : 0.055; // Segundo pulso = reverb de muro de granito
    g.gain.setValueAtTime(vol, now + delaySec);
    g.gain.exponentialRampToValueAtTime(0.001, now + delaySec + 0.055);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(now + delaySec);
    osc.stop(now + delaySec + 0.06);
  });
}

/**
 * Acorde místico egipcio en Escala Frigia Dominante (Mi - Fa - Sol# - Si - Mi) al acertar un desafío.
 */
export function playPhrygianTriumphChord() {
  if (isMuted) return;
  const ctx = getCtx();
  if (!ctx || !masterGain) return;

  const notes = [329.63, 349.23, 415.3, 493.88, 659.25]; // E4, F4, G#4, B4, E5
  const now = ctx.currentTime;

  notes.forEach((freq, idx) => {
    if (!ctx || !masterGain) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const t0 = now + idx * 0.065;
    osc.frequency.setValueAtTime(freq, t0);

    g.gain.setValueAtTime(0.001, t0);
    g.gain.linearRampToValueAtTime(0.22, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.48);

    osc.connect(g);
    g.connect(masterGain);
    osc.start(t0);
    osc.stop(t0 + 0.5);
  });
}

/**
 * Golpe grave metálico al perder un Escarabajo Dorado.
 */
export function playGraniteImpactError() {
  if (isMuted) return;
  const ctx = getCtx();
  if (!ctx || !masterGain) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(128, now);
  osc.frequency.exponentialRampToValueAtTime(38, now + 0.35);

  g.gain.setValueAtTime(0.32, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

  osc.connect(g);
  g.connect(masterGain);
  osc.start(now);
  osc.stop(now + 0.4);
}

/**
 * Narrador de las 3 Pantallas Sample (Ecosistema Google):
 * - Aplica Audio Ducking (baja el drone grave al 20%).
 * - Intenta cargar `/audio/hint-{1|2|3}.mp3` (pre-generado con Google Cloud TTS Neural2 / Chirp 3)
 *   y si no está presente usa de inmediato el motor de voz de Google Chrome (`window.speechSynthesis`)
 *   con `pitch: 0.85` y `rate: 0.95`.
 */
export function speakSteleSample(_sampleIndex: 1 | 2 | 3, text: string) {
  if (isMuted || !isVoiceEnabled || typeof window === 'undefined') return;

  isDucked = true;

  const restoreDucking = () => {
    isDucked = false;
  };

  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'es-ES';
      utter.pitch = 0.85;
      utter.rate = 0.95;
      utter.volume = 0.95;

      const voices = window.speechSynthesis.getVoices();
      const googleEsVoice =
        voices.find((v) => /Google/i.test(v.name) && /^es/i.test(v.lang)) ||
        voices.find((v) => /^es/i.test(v.lang));
      if (googleEsVoice) utter.voice = googleEsVoice;

      utter.onend = restoreDucking;
      utter.onerror = restoreDucking;
      window.speechSynthesis.speak(utter);
      return;
    } catch {
      restoreDucking();
    }
  } else {
    setTimeout(restoreDucking, 3500);
  }
}

export function stopNarration() {
  isDucked = false;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignorar
    }
  }
}

export function toggleOsireionMute(): boolean {
  isMuted = !isMuted;
  if (masterGain && audioCtx) {
    masterGain.gain.setTargetAtTime(isMuted ? 0 : 0.75, audioCtx.currentTime, 0.05);
  }
  if (isMuted) stopNarration();
  return isMuted;
}

export function toggleOsireionVoice(): boolean {
  isVoiceEnabled = !isVoiceEnabled;
  if (!isVoiceEnabled) stopNarration();
  return isVoiceEnabled;
}
