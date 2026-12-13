<script>
  /**
   * src/components/trivia/ScarabRunArcade.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * Minijuego Arcade "Scarab Run · El Escarabajo de Khepri" (Estilo Chrome Dino Runner)
   * - Lienzo HTML5 Canvas nativo (800×320px, 60 FPS con requestAnimationFrame)
   * - Estética oscura y dorada TGP (#121212, #E5C158, #F5F0E6)
   * - Parallax minimalista: estrellas, pirámides de Guiza geométricas y suelo de arena dorada
   * - Protagonista: escarabajo pelotero estilizado que empuja y hace rodar una esfera solar
   * - Controles: Espacio / Flecha Arriba / Tap o Clic (salto variable según duración) y Flecha Abajo (caída rápida)
   * - Obstáculos: Bloques megalíticos de caliza, tambores de columna rota y escorpiones del desierto
   * - Reliquias Egipcias: Ankh (+50 PTS), Ojo de Horus (+100 PTS) y Rollo de Papiro (+150 PTS)
   * - HUD Inferior de Fichines: Fila con 3 Escarabajos Dorados (vidas) + 1.5s de invulnerabilidad al chocar
   * - HUD Superior: SCORE: 00000 + HI-SCORE persistente en localStorage + velocidad progresiva cada 500 PTS
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import { onMount, onDestroy } from 'svelte';
  import {
    hydrateTriviaSoundMute,
    playTriviaSound,
    toggleTriviaMuted
  } from '../../lib/trivia/SoundManager';

  const HISCORE_KEY = 'tgp_scarab_run_hiscore_v1';
  const CANVAS_W = 800;
  const CANVAS_H = 320;
  const GROUND_Y = 264;
  const MAX_LIVES = 3;

  let canvasEl;
  let ctx = null;
  let rafId = null;

  /** @type {'ready' | 'playing' | 'gameover'} */
  let gameState = 'ready';
  let score = 0;
  let hiScore = 0;
  let lives = MAX_LIVES;
  let relicsCollected = 0;
  let speedMultiplier = 1.0;
  let isMuted = false;
  let hasGizaBonus = false;
  let lastHitIndex = -1;

  // Física del escarabajo pelotero
  const player = {
    x: 92,
    y: GROUND_Y,
    vy: 0,
    w: 44,
    h: 30,
    onGround: true,
    jumpHoldFrames: 0,
    isHoldingJump: false,
    wheelAngle: 0,
    legPhase: 0,
    invulnerableUntil: 0
  };

  // Capas de parallax y entidades
  let parallaxOffset = 0;
  let groundTickOffset = 0;
  let distanceCounter = 0;
  let nextObstacleDist = 280;
  let nextRelicDist = 190;

  /** @type {Array<{ x: number; y: number; w: number; h: number; kind: 'block' | 'column' | 'scorpion'; hit: boolean }>} */
  let obstacles = [];
  /** @type {Array<{ x: number; y: number; r: number; kind: 'ankh' | 'horus' | 'papyrus'; pts: number; label: string; bobPhase: number; taken: boolean }>} */
  let relics = [];
  /** @type {Array<{ x: number; y: number; vy: number; text: string; color: string; alpha: number }>} */
  let floatingTexts = [];
  /** @type {Array<{ x: number; y: number; r: number; speed: number }>} */
  const stars = Array.from({ length: 28 }, (_, i) => ({
    x: (i * 97) % CANVAS_W,
    y: 22 + ((i * 53) % 145),
    r: i % 3 === 0 ? 1.7 : 1.1,
    speed: 0.15 + (i % 4) * 0.06
  }));

  $: formattedScore = String(Math.floor(score)).padStart(5, '0');
  $: formattedHiScore = String(Math.floor(hiScore)).padStart(5, '0');

  function loadHiScore() {
    if (typeof window === 'undefined') return;
    try {
      const saved = Number(localStorage.getItem(HISCORE_KEY) || '0');
      if (Number.isFinite(saved) && saved > 0) hiScore = saved;
    } catch {
      // Ignorar
    }
  }

  function saveHiScore() {
    if (score > hiScore) {
      hiScore = Math.floor(score);
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(HISCORE_KEY, String(hiScore));
        } catch {
          // Ignorar
        }
      }
    }
  }

  function startGame() {
    playTriviaSound('click');
    score = hasGizaBonus ? 200 : 0;
    lives = MAX_LIVES;
    relicsCollected = 0;
    speedMultiplier = 1.0;
    lastHitIndex = -1;
    obstacles = [];
    relics = [];
    floatingTexts = hasGizaBonus
      ? [{ x: 160, y: 180, vy: -0.9, text: '⚡ BONUS TRIVIA +200 PTS', color: '#E5C158', alpha: 1 }]
      : [];
    distanceCounter = 0;
    nextObstacleDist = 320;
    nextRelicDist = 200;

    player.y = GROUND_Y;
    player.vy = 0;
    player.onGround = true;
    player.jumpHoldFrames = 0;
    player.invulnerableUntil = 0;

    gameState = 'playing';
  }

  function triggerJumpStart() {
    if (gameState === 'ready' || gameState === 'gameover') {
      startGame();
      return;
    }
    if (gameState !== 'playing') return;

    if (player.onGround) {
      player.vy = -10.4;
      player.onGround = false;
      player.isHoldingJump = true;
      player.jumpHoldFrames = 0;
      playTriviaSound('click');
    }
  }

  function triggerJumpEnd() {
    player.isHoldingJump = false;
  }

  function triggerFastDrop() {
    if (gameState === 'playing' && !player.onGround) {
      player.vy = Math.max(player.vy, 9.5);
      player.isHoldingJump = false;
    }
  }

  function spawnObstacle() {
    const roll = Math.random();
    /** @type {'block' | 'column' | 'scorpion'} */
    let kind = 'block';
    let w = 32;
    let h = 36;

    if (roll < 0.38) {
      kind = 'block';
      w = 34;
      h = 34;
    } else if (roll < 0.72) {
      kind = 'column';
      w = 28;
      h = 52;
    } else {
      kind = 'scorpion';
      w = 40;
      h = 24;
    }

    obstacles.push({
      x: CANVAS_W + 40,
      y: GROUND_Y - h,
      w,
      h,
      kind,
      hit: false
    });
  }

  function spawnRelic() {
    const roll = Math.random();
    /** @type {'ankh' | 'horus' | 'papyrus'} */
    let kind = 'ankh';
    let pts = 50;
    let label = '☥ ANKH +50';
    // Alturas variadas: ras del suelo o salto medio/alto
    const heights = [GROUND_Y - 26, GROUND_Y - 82, GROUND_Y - 122];
    const y = heights[Math.floor(Math.random() * heights.length)];

    if (roll < 0.45) {
      kind = 'ankh';
      pts = 50;
      label = '☥ +50 PTS';
    } else if (roll < 0.8) {
      kind = 'horus';
      pts = 100;
      label = '𓂀 +100 PTS';
    } else {
      kind = 'papyrus';
      pts = 150;
      label = '📜 +150 PTS';
    }

    relics.push({
      x: CANVAS_W + 40,
      y,
      r: 15,
      kind,
      pts,
      label,
      bobPhase: Math.random() * Math.PI * 2,
      taken: false
    });
  }

  function updatePhysics(now) {
    if (gameState !== 'playing') return;

    // Dificultad progresiva: sube sutilmente cada 500 puntos
    speedMultiplier = Math.min(2.35, 1 + Math.floor(score / 500) * 0.16);
    const baseSpeed = 5.4 * speedMultiplier;

    // Score continuo por distancia recorrida
    score += 0.14 * speedMultiplier;
    saveHiScore();

    parallaxOffset = (parallaxOffset + baseSpeed * 0.22) % CANVAS_W;
    groundTickOffset = (groundTickOffset + baseSpeed) % 40;
    distanceCounter += baseSpeed;

    // Animación de giro de la esfera solar y patas
    player.wheelAngle += 0.13 * speedMultiplier;
    player.legPhase += 0.28 * speedMultiplier;

    // Salto corto/largo según cuánto se mantenga presionado
    if (player.isHoldingJump && !player.onGround && player.jumpHoldFrames < 14) {
      player.vy -= 0.36;
      player.jumpHoldFrames += 1;
    }

    // Gravedad suave
    player.vy += 0.58;
    player.y += player.vy;

    if (player.y >= GROUND_Y) {
      player.y = GROUND_Y;
      player.vy = 0;
      player.onGround = true;
      player.isHoldingJump = false;
    }

    // Spawners de obstáculos y reliquias egipcias
    if (distanceCounter >= nextObstacleDist) {
      spawnObstacle();
      const gap = Math.max(210, 360 - speedMultiplier * 45) + Math.random() * 170;
      nextObstacleDist = distanceCounter + gap;
    }

    if (distanceCounter >= nextRelicDist) {
      spawnRelic();
      nextRelicDist = distanceCounter + 190 + Math.random() * 160;
    }

    // Actualizar obstáculos y colisiones
    const pLeft = player.x + 6;
    const pRight = player.x + player.w - 4;
    const pTop = player.y - player.h + 4;
    const pBottom = player.y - 2;
    const isInvulnerable = now < player.invulnerableUntil;

    obstacles.forEach((ob) => {
      ob.x -= baseSpeed;
      if (!ob.hit && !isInvulnerable) {
        const overlapX = pRight > ob.x + 4 && pLeft < ob.x + ob.w - 4;
        const overlapY = pBottom > ob.y + 4 && pTop < ob.y + ob.h;
        if (overlapX && overlapY) {
          ob.hit = true;
          lives = Math.max(0, lives - 1);
          lastHitIndex = lives;
          player.invulnerableUntil = now + 1500; // 1.5s de invulnerabilidad y parpadeo
          playTriviaSound('wrong');
          floatingTexts.push({
            x: player.x + 20,
            y: player.y - 44,
            vy: -1.1,
            text: '✕ -1 ESCARABAJO',
            color: '#F2B8B5',
            alpha: 1
          });

          if (lives <= 0) {
            saveHiScore();
            gameState = 'gameover';
          }
        }
      }
    });
    obstacles = obstacles.filter((ob) => ob.x + ob.w > -40);

    // Actualizar reliquias coleccionables
    relics.forEach((rel) => {
      rel.x -= baseSpeed;
      rel.bobPhase += 0.08;
      const ry = rel.y + Math.sin(rel.bobPhase) * 5;

      if (!rel.taken) {
        const cx = Math.max(pLeft, Math.min(rel.x, pRight));
        const cy = Math.max(pTop, Math.min(ry, pBottom));
        const distSq = (rel.x - cx) ** 2 + (ry - cy) ** 2;
        if (distSq <= (rel.r + 6) ** 2) {
          rel.taken = true;
          score += rel.pts;
          relicsCollected += 1;
          saveHiScore();
          playTriviaSound(rel.pts >= 100 ? 'correct' : 'hint');
          floatingTexts.push({
            x: rel.x,
            y: ry - 10,
            vy: -1.2,
            text: rel.label,
            color: rel.pts >= 150 ? '#A3D9A5' : '#E5C158',
            alpha: 1
          });
        }
      }
    });
    relics = relics.filter((rel) => !rel.taken && rel.x > -40);

    // Actualizar textos flotantes
    floatingTexts.forEach((ft) => {
      ft.y += ft.vy;
      ft.alpha -= 0.022;
    });
    floatingTexts = floatingTexts.filter((ft) => ft.alpha > 0);
  }

  function drawPyramidSilhouette(baseX, baseW, peakH) {
    ctx.beginPath();
    ctx.moveTo(baseX, GROUND_Y);
    ctx.lineTo(baseX + baseW * 0.5, GROUND_Y - peakH);
    ctx.lineTo(baseX + baseW, GROUND_Y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(229, 193, 88, 0.045)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 193, 88, 0.22)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Arista interna sutil
    ctx.beginPath();
    ctx.moveTo(baseX + baseW * 0.5, GROUND_Y - peakH);
    ctx.lineTo(baseX + baseW * 0.42, GROUND_Y);
    ctx.strokeStyle = 'rgba(229, 193, 88, 0.12)';
    ctx.stroke();
  }

  function drawScarabPlayer(now) {
    const isInvulnerable = now < player.invulnerableUntil;
    if (isInvulnerable && Math.floor(now / 90) % 2 === 0) {
      return; // Parpadeo de invulnerabilidad de 1.5s
    }

    const px = player.x;
    const py = player.y;

    ctx.save();

    // 1. Esfera Solar Dorada que el escarabajo rueda delante suyo
    const ballR = 11;
    const ballX = px + 36;
    const ballY = py - ballR - 1;

    ctx.save();
    ctx.translate(ballX, ballY);
    ctx.rotate(player.wheelAngle);
    ctx.beginPath();
    ctx.arc(0, 0, ballR, 0, Math.PI * 2);
    ctx.fillStyle = '#E5C158';
    ctx.shadowColor = '#E5C158';
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#121212';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Rayos internos del disco solar para percibir el giro
    ctx.beginPath();
    ctx.moveTo(-ballR + 3, 0);
    ctx.lineTo(ballR - 3, 0);
    ctx.moveTo(0, -ballR + 3);
    ctx.lineTo(0, ballR - 3);
    ctx.strokeStyle = '#121212';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // 2. Cuerpo del Escarabajo Pelotero (Khepri) en dorado y negro
    const bodyX = px + 13;
    const bodyY = py - 14;
    const swing = player.onGround ? Math.sin(player.legPhase) * 3.5 : 2;

    // Patas articuladas animadas
    ctx.strokeStyle = '#E5C158';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    // Patas traseras y medias
    ctx.beginPath();
    ctx.moveTo(bodyX - 8, bodyY + 4);
    ctx.lineTo(bodyX - 13 + swing, py);
    ctx.moveTo(bodyX, bodyY + 5);
    ctx.lineTo(bodyX - 2 - swing, py);
    // Patas delanteras empujando la esfera solar
    ctx.moveTo(bodyX + 10, bodyY - 2);
    ctx.lineTo(ballX - 9, ballY - 2 + swing * 0.3);
    ctx.stroke();

    // Caparazón / Élitros abovedados
    ctx.beginPath();
    ctx.ellipse(bodyX, bodyY, 13, 9.5, -0.15, 0, Math.PI * 2);
    ctx.fillStyle = '#1A1814';
    ctx.fill();
    ctx.strokeStyle = '#E5C158';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Franja dorsal dorada del élitro
    ctx.beginPath();
    ctx.arc(bodyX - 1, bodyY - 1, 9, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.strokeStyle = '#F5F0E6';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Cabeza / Clípeo con antenas cortas
    ctx.beginPath();
    ctx.arc(bodyX + 12, bodyY - 2, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = '#E5C158';
    ctx.fill();

    ctx.restore();
  }

  function drawObstacle(ob) {
    ctx.save();
    if (ob.kind === 'block') {
      // Bloque megalítico bajo con bisel y glifo
      ctx.fillStyle = '#1E2028';
      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 2;
      ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
      ctx.strokeRect(ob.x, ob.y, ob.w, ob.h);

      ctx.strokeStyle = 'rgba(229, 193, 88, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(ob.x + 5, ob.y + 5, ob.w - 10, ob.h - 10);
    } else if (ob.kind === 'column') {
      // Columna rota estriada
      ctx.fillStyle = '#22242C';
      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ob.x, GROUND_Y);
      ctx.lineTo(ob.x, ob.y + 8);
      ctx.lineTo(ob.x + ob.w * 0.35, ob.y);
      ctx.lineTo(ob.x + ob.w * 0.7, ob.y + 10);
      ctx.lineTo(ob.x + ob.w, ob.y + 4);
      ctx.lineTo(ob.x + ob.w, GROUND_Y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Estrías verticales
      ctx.strokeStyle = 'rgba(229, 193, 88, 0.3)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ob.x + 9, ob.y + 12);
      ctx.lineTo(ob.x + 9, GROUND_Y - 3);
      ctx.moveTo(ob.x + 19, ob.y + 12);
      ctx.lineTo(ob.x + 19, GROUND_Y - 3);
      ctx.stroke();
    } else {
      // Escorpión estilizado del desierto
      const sx = ob.x;
      const sy = ob.y + ob.h;
      ctx.strokeStyle = '#F2B8B5';
      ctx.fillStyle = '#2A181A';
      ctx.lineWidth = 2;

      // Cuerpo
      ctx.beginPath();
      ctx.ellipse(sx + 18, sy - 8, 11, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cola curva con aguijón
      ctx.beginPath();
      ctx.moveTo(sx + 28, sy - 9);
      ctx.quadraticCurveTo(sx + 38, sy - 24, sx + 22, sy - 23);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx + 21, sy - 23, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = '#F2B8B5';
      ctx.fill();

      // Pinzas delanteras
      ctx.beginPath();
      ctx.moveTo(sx + 8, sy - 9);
      ctx.lineTo(sx + 1, sy - 14);
      ctx.moveTo(sx + 8, sy - 6);
      ctx.lineTo(sx + 1, sy - 3);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawRelic(rel) {
    const ry = rel.y + Math.sin(rel.bobPhase) * 5;
    ctx.save();
    ctx.translate(rel.x, ry);

    // Halo circular sutil
    ctx.beginPath();
    ctx.arc(0, 0, rel.r, 0, Math.PI * 2);
    ctx.fillStyle =
      rel.kind === 'papyrus'
        ? 'rgba(163, 217, 165, 0.14)'
        : 'rgba(229, 193, 88, 0.15)';
    ctx.fill();
    ctx.strokeStyle = rel.kind === 'papyrus' ? '#A3D9A5' : '#E5C158';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.strokeStyle = rel.kind === 'papyrus' ? '#A3D9A5' : '#F5F0E6';
    ctx.fillStyle = rel.kind === 'papyrus' ? '#A3D9A5' : '#E5C158';
    ctx.lineWidth = 2;

    if (rel.kind === 'ankh') {
      // Ankh (Llave de la vida)
      ctx.beginPath();
      ctx.ellipse(0, -4.5, 3.5, 4.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5.5, 1);
      ctx.lineTo(5.5, 1);
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 9);
      ctx.stroke();
    } else if (rel.kind === 'horus') {
      // Ojo de Horus estilizado
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.quadraticCurveTo(0, -6, 8, 0);
      ctx.quadraticCurveTo(0, 5, -8, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(2, 3);
      ctx.quadraticCurveTo(4, 9, 0, 9);
      ctx.stroke();
    } else {
      // Rollo de Papiro Real (+150 PTS)
      ctx.fillRect(-6, -5, 12, 10);
      ctx.strokeStyle = '#121212';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-3, -2);
      ctx.lineTo(3, -2);
      ctx.moveTo(-3, 2);
      ctx.lineTo(3, 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function renderFrame(now) {
    if (!ctx) return;

    // 1. Fondo nocturno minimalista #121212
    ctx.fillStyle = '#121212';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // 2. Estrellas / Polvo dorado en parallax suave
    ctx.fillStyle = 'rgba(245, 240, 230, 0.35)';
    stars.forEach((st) => {
      const sx = (st.x - parallaxOffset * st.speed * 2 + CANVAS_W) % CANVAS_W;
      ctx.beginPath();
      ctx.arc(sx, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    });

    // 3. Siluetas geométricas de las 3 Pirámides de Guiza en parallax
    const pShift = parallaxOffset;
    for (let rep = 0; rep < 2; rep++) {
      const offset = rep * CANVAS_W - pShift;
      drawPyramidSilhouette(offset + 90, 120, 68);   // Micerinos
      drawPyramidSilhouette(offset + 250, 210, 128); // Kefrén
      drawPyramidSilhouette(offset + 490, 225, 122); // Keops
    }

    // 4. Línea de suelo de arena dorada (#E5C158) y marcas de rodaje
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(CANVAS_W, GROUND_Y);
    ctx.strokeStyle = '#E5C158';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = 'rgba(229, 193, 88, 0.28)';
    for (let gx = -groundTickOffset; gx < CANVAS_W; gx += 40) {
      ctx.fillRect(gx, GROUND_Y + 8, 12, 1.5);
      ctx.fillRect(gx + 22, GROUND_Y + 18, 6, 1.5);
    }

    // 5. Reliquias, Obstáculos y Escarabajo Protagonista
    relics.forEach(drawRelic);
    obstacles.forEach(drawObstacle);
    drawScarabPlayer(now);

    // 6. Partículas de texto flotante (+50, +100, +150, -1 Vida)
    floatingTexts.forEach((ft) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.alpha);
      ctx.font = 'bold 12px monospace';
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x - 24, ft.y);
      ctx.restore();
    });
  }

  function loop(now) {
    updatePhysics(now);
    renderFrame(now);
    rafId = requestAnimationFrame(loop);
  }

  function handleKeyDown(e) {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (!e.repeat) triggerJumpStart();
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      triggerFastDrop();
    }
  }

  function handleKeyUp(e) {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      triggerJumpEnd();
    }
  }

  onMount(() => {
    isMuted = hydrateTriviaSoundMute();
    loadHiScore();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      hasGizaBonus = params.get('bonus') === 'giza';
    }
    if (canvasEl) {
      ctx = canvasEl.getContext('2d');
      rafId = requestAnimationFrame(loop);
    }
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    }
  });
</script>

<section class="w-full max-w-200 mx-auto flex flex-col items-center gap-4 select-none">
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- HUD SUPERIOR: TÍTULO, SCORE 00000, HI-SCORE Y SONIDO                   -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="w-full rounded-[22px] bg-[#181A20] border border-[#E5C158]/25 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
  >
    <div class="flex items-center gap-2.5">
      <img src="/trivia/svg/scarab-life.svg" alt="Scarab" class="w-7 h-7" />
      <div>
        <div class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#E5C158]">
          Arcade Fichín · 60 FPS
        </div>
        <h1 class="text-lg sm:text-xl font-serif font-bold text-[#F5F0E6] leading-none">
          Scarab Run · El Giro de Khepri
        </h1>
      </div>
    </div>

    <!-- Marcadores Estilo Arcade (HI-SCORE + SCORE Grande) -->
    <div class="flex items-center gap-4 sm:gap-6 ml-auto">
      <div class="text-right">
        <div class="text-[10px] font-mono uppercase tracking-widest text-[#C9C5B8]/70">
          HI-SCORE
        </div>
        <div class="text-lg sm:text-xl font-mono font-bold tabular-nums text-[#C9C5B8]">
          {formattedHiScore}
        </div>
      </div>

      <div class="text-right">
        <div class="text-[10px] font-mono uppercase tracking-widest text-[#E5C158]">
          SCORE · {speedMultiplier.toFixed(1)}x
        </div>
        <div class="text-2xl sm:text-3xl font-mono font-extrabold tabular-nums text-[#E5C158]">
          {formattedScore}
        </div>
      </div>

      <button
        type="button"
        on:click={() => (isMuted = toggleTriviaMuted())}
        class="px-3 py-1.5 rounded-full bg-[#121212] hover:bg-[#22252E] border border-white/10 text-xs font-mono text-[#F5F0E6] cursor-pointer transition"
        title={isMuted ? 'Activar sonido' : 'Silenciar'}
      >
        {isMuted ? '🔇' : '🔊'}
      </button>
    </div>
  </div>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- LIENZO HTML5 CANVAS (800×320px) + OVERLAYS DE INICIO Y GAME OVER       -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="relative w-full rounded-[24px] overflow-hidden bg-[#121212] border-2 border-[#E5C158]/35 shadow-[0_20px_55px_rgba(0,0,0,0.7)]"
  >
    <canvas
      bind:this={canvasEl}
      width={CANVAS_W}
      height={CANVAS_H}
      on:pointerdown|preventDefault={triggerJumpStart}
      on:pointerup|preventDefault={triggerJumpEnd}
      on:pointercancel|preventDefault={triggerJumpEnd}
      class="w-full h-auto block cursor-pointer touch-manipulation"
    ></canvas>

    <!-- Leyenda de Reliquias Flotante Superior Izquierda -->
    <div
      class="pointer-events-none absolute top-3 left-3.5 flex flex-wrap items-center gap-2 text-[11px] font-mono"
    >
      <span class="px-2.5 py-0.5 rounded-full bg-[#181A20]/85 border border-[#E5C158]/25 text-[#F5F0E6]">
        ☥ Ankh <strong class="text-[#E5C158]">+50</strong>
      </span>
      <span class="px-2.5 py-0.5 rounded-full bg-[#181A20]/85 border border-[#E5C158]/25 text-[#F5F0E6]">
        𓂀 Horus <strong class="text-[#E5C158]">+100</strong>
      </span>
      <span class="px-2.5 py-0.5 rounded-full bg-[#181A20]/85 border border-[#A3D9A5]/35 text-[#A3D9A5]">
        📜 Papiro <strong>+150</strong>
      </span>
    </div>

    <!-- OVERLAY INICIAL: LISTO PARA RODAR -->
    {#if gameState === 'ready'}
      <div
        class="absolute inset-0 bg-[#121212]/78 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center gap-3"
      >
        {#if hasGizaBonus}
          <span
            class="px-3 py-1 rounded-full bg-[#E5C158]/20 border border-[#E5C158] text-[#E5C158] text-xs font-mono font-bold"
          >
            ⚡ RONDA BONUS DESBLOQUEADA · ARRANCÁS CON +200 PTS
          </span>
        {/if}
        <h2 class="text-2xl sm:text-3xl font-serif font-bold text-[#F5F0E6]">
          Hacé rodar la esfera solar por la meseta de Guiza
        </h2>
        <p class="text-xs sm:text-sm font-mono text-[#C9C5B8] max-w-md">
          Presioná <kbd class="px-2 py-0.5 rounded bg-[#22252E] text-[#E5C158] border border-[#E5C158]/30">ESPACIO</kbd>,
          <kbd class="px-2 py-0.5 rounded bg-[#22252E] text-[#E5C158] border border-[#E5C158]/30">↑</kbd> o
          <strong>TOCÁ LA PANTALLA</strong> para saltar bloques y escorpiones.
        </p>
        <button
          type="button"
          on:click={startGame}
          class="mt-1 px-6 py-2.5 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-sm font-mono font-extrabold tracking-wider cursor-pointer transition shadow-[0_0_25px_rgba(229,193,88,0.45)]"
        >
          🪲 INICIAR CORRIDA
        </button>
      </div>
    {/if}

    <!-- OVERLAY DE GAME OVER -->
    {#if gameState === 'gameover'}
      <div
        class="absolute inset-0 bg-[#121212]/88 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3.5"
      >
        <span class="px-3 py-1 rounded-full bg-[#F2B8B5]/15 border border-[#F2B8B5]/40 text-[#F2B8B5] text-xs font-mono font-bold uppercase tracking-widest">
          FIN DE LA EXPEDICIÓN · 0 ESCARABAJOS
        </span>

        <h2 class="text-2xl sm:text-3xl font-serif font-bold text-[#F5F0E6]">
          SCORE FINAL: <span class="text-[#E5C158] font-mono">{formattedScore}</span>
        </h2>

        <div class="flex items-center gap-4 text-xs font-mono text-[#C9C5B8]">
          <span>🏆 HI-SCORE: <strong class="text-[#E5C158]">{formattedHiScore}</strong></span>
          <span>•</span>
          <span>☥ Reliquias: <strong class="text-[#A3D9A5]">{relicsCollected}</strong></span>
        </div>

        <div class="flex flex-wrap items-center justify-center gap-3 mt-1">
          <button
            type="button"
            on:click={startGame}
            class="px-6 py-2.5 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-xs sm:text-sm font-mono font-extrabold cursor-pointer transition shadow-lg"
          >
            ↻ Volver a Rodar
          </button>

          <a
            href="/digitables/giza-trivia-v2/"
            class="px-5 py-2.5 rounded-full bg-[#22252E] hover:bg-[#2C303C] text-[#F5F0E6] border border-[#E5C158]/35 text-xs sm:text-sm font-mono font-semibold transition"
          >
            ← Volver a Trivia de Guiza
          </a>
        </div>
      </div>
    {/if}
  </div>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- HUD INFERIOR ESTILO FICHINES: FILA CENTRADA CON 3 ESCARABAJOS DORADOS  -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="w-full rounded-[22px] bg-[#181A20] border border-[#E5C158]/20 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
  >
    <div class="text-xs font-mono uppercase tracking-wider text-[#C9C5B8]">
      Vidas de Fichín · Escarabajos Sagrados:
    </div>

    <!-- Fila Central de 3 Escarabajos Dorados -->
    <div class="flex items-center gap-3 mx-auto sm:mx-0">
      {#each Array(MAX_LIVES) as _, idx}
        {@const isAlive = idx < lives}
        {@const justLost = idx === lastHitIndex && !isAlive}
        <div
          class="flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-all duration-300 {isAlive
            ? 'bg-[#222018] border-[#E5C158]/60 shadow-[0_0_14px_rgba(229,193,88,0.25)] scale-100'
            : 'bg-[#141519] border-white/8 opacity-30 grayscale scale-90'} {justLost
            ? 'animate-ping'
            : ''}"
          title={isAlive ? `Escarabajo #${idx + 1} activo` : `Escarabajo #${idx + 1} perdido`}
        >
          <img src="/trivia/svg/scarab-life.svg" alt="Escarabajo" class="w-6 h-6" />
          <span class="text-[11px] font-mono font-bold {isAlive ? 'text-[#E5C158]' : 'text-white/40'}">
            0{idx + 1}
          </span>
        </div>
      {/each}
    </div>

    <div class="hidden md:flex items-center gap-2 text-[11px] font-mono text-[#C9C5B8]/70">
      <span>Salto: Espacio / ↑ / Tap</span>
      <span>•</span>
      <span>Caída rápida: ↓</span>
    </div>
  </div>
</section>
