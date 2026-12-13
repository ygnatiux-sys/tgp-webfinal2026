<script>
  /**
   * src/components/trivia/KeopsScaffoldArcade.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * Minijuego Arcade 2.5D "El Andamio de Keops" (Estilo Donkey Kong '94 / Super Mario Bros 90s)
   * - Lienzo HTML5 Canvas (760×540px, 60 FPS requestAnimationFrame)
   * - Estética 90s Pre-Rendered 2.5D: sombreado volumétrico, gradientes radiales, luces
   *   especulares y sombras proyectadas sin assets pesados externos.
   * - Escenario: 4 niveles de plataformas de piedra caliza biselada con inclinación (rampas),
   *   conectadas por escaleras 3D de madera/cuerda, con la Gran Pirámide en construcción de fondo.
   * - Personajes Chibi 90s:
   *   1. El Arquitecto (Protagonista): tocado nemes blanco/dorado, ojos expresivos, squash & stretch
   *      al saltar, animación de correr y trepar escaleras de espaldas.
   *   2. El Gran Visir / Faraón (Antagonista en la cima): corona doble, levanta los brazos y lanza
   *      esferas/barriles de piedra con brillo 3D que ruedan por las rampas.
   *   3. Mini-Momias Patrulla: momias rechonchas con ojos amarillos brillantes en pisos intermedios.
   * - Objetivos: Recolectar 3 Rollos de Papiro Dorados (📜 0/3) para encender el Piramidión de Oro
   *   en la cima y coronar el nivel con bonus de tiempo y confeti dorado.
   * - HUD Inferior de Fichines: 3 Escarabajos Dorados con relieve 3D.
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import { onMount, onDestroy } from 'svelte';
  import confetti from 'canvas-confetti';
  import {
    hydrateTriviaSoundMute,
    playTriviaSound,
    toggleTriviaMuted
  } from '../../lib/trivia/SoundManager';

  const HISCORE_KEY = 'tgp_keops_scaffold_hiscore_v1';
  const W = 760;
  const H = 540;
  const MAX_LIVES = 3;

  let canvasEl;
  let ctx = null;
  let rafId = null;

  /** @type {'ready' | 'playing' | 'levelclear' | 'gameover'} */
  let gameState = 'ready';
  let score = 0;
  let hiScore = 0;
  let lives = MAX_LIVES;
  let stageNum = 1;
  let papyrusCollected = 0;
  let timeBonus = 1000;
  let isMuted = false;
  let lastHitIndex = -1;

  // Definición de las 4 plataformas inclinadas (rampas estilo Donkey Kong '94)
  // Cada plataforma tiene x1, x2 y su altura superficial y1 (en x1), y2 (en x2), más dirección de rodaje
  const PLATFORMS = [
    // Nivel 0 (Base): baja suavemente de derecha a izquierda
    { id: 0, x1: 36, x2: 724, y1: 496, y2: 482, thickness: 22, rollDir: -1 },
    // Nivel 1 (Piso intermedio bajo): inclinado hacia la derecha
    { id: 1, x1: 48, x2: 688, y1: 372, y2: 394, thickness: 20, rollDir: 1 },
    // Nivel 2 (Piso intermedio alto): inclinado hacia la izquierda
    { id: 2, x1: 72, x2: 712, y1: 282, y2: 258, thickness: 20, rollDir: -1 },
    // Nivel 3 (Cima del Visir y Santuario del Piramidión): inclinado hacia la derecha
    { id: 3, x1: 56, x2: 670, y1: 148, y2: 170, thickness: 20, rollDir: 1 }
  ];

  // Escaleras que conectan los 4 niveles
  const LADDERS = [
    { id: 0, x: 636, fromPlat: 0, toPlat: 1 },
    { id: 1, x: 250, fromPlat: 0, toPlat: 1, broken: false },
    { id: 2, x: 118, fromPlat: 1, toPlat: 2 },
    { id: 3, x: 465, fromPlat: 1, toPlat: 2 },
    { id: 4, x: 615, fromPlat: 2, toPlat: 3 },
    { id: 5, x: 310, fromPlat: 2, toPlat: 3 }
  ];

  // Estrellas del cielo nocturno sobre Guiza
  const STARS = Array.from({ length: 38 }, (_, i) => ({
    x: (i * 73 + 19) % W,
    y: 16 + ((i * 41) % 210),
    r: i % 4 === 0 ? 1.8 : 1.1,
    twinkle: i * 0.7
  }));

  // El Arquitecto (Protagonista Chibi)
  const player = {
    x: 88,
    y: 494,
    vx: 0,
    vy: 0,
    facing: 1, // 1 = derecha, -1 = izquierda
    onGround: true,
    onLadder: false,
    activeLadderId: -1,
    currentPlatId: 0,
    animFrame: 0,
    scaleX: 1,
    scaleY: 1,
    invulnerableUntil: 0
  };

  // El Gran Visir / Faraón en la Cima
  const vizier = {
    x: 118,
    y: 150,
    throwTimer: 90,
    armRaiseFrames: 0
  };

  // Piramidión de Oro en la Cima (Meta del nivel: se enciende al juntar los 3 papiros)
  const pyramidion = {
    x: 215,
    y: 122,
    unlocked: false,
    pulsePhase: 0
  };

  // Controles activos (teclado + botones táctiles)
  const keys = {
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false
  };

  /** @type {Array<{ id: number; x: number; y: number; platId: number; taken: boolean; spin: number }>} */
  let scrolls = [];
  /** @type {Array<{ x: number; y: number; platId: number; minX: number; maxX: number; vx: number; stepPhase: number }>} */
  let mummies = [];
  /** @type {Array<{ x: number; y: number; vx: number; vy: number; r: number; platId: number; angle: number; jumpedOver: boolean; fallingLadder: boolean }>} */
  let spheres = [];
  /** @type {Array<{ x: number; y: number; vy: number; text: string; color: string; alpha: number }>} */
  let floatingTexts = [];

  $: formattedScore = String(Math.floor(score)).padStart(5, '0');
  $: formattedHiScore = String(Math.floor(hiScore)).padStart(5, '0');

  /**
   * Calcula la coordenada Y superficial exacta de una plataforma inclinada en la posición X.
   */
  function getPlatformYAt(plat, x) {
    const t = Math.max(0, Math.min(1, (x - plat.x1) / (plat.x2 - plat.x1)));
    return plat.y1 + t * (plat.y2 - plat.y1);
  }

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

  function setupStage(resetScore = false) {
    if (resetScore) {
      score = 0;
      lives = MAX_LIVES;
      stageNum = 1;
      lastHitIndex = -1;
    }

    papyrusCollected = 0;
    timeBonus = 1000;
    pyramidion.unlocked = false;
    spheres = [];
    floatingTexts = [];

    // Posición inicial del Arquitecto en la base izquierda
    player.x = 86;
    player.y = getPlatformYAt(PLATFORMS[0], 86);
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.onGround = true;
    player.onLadder = false;
    player.activeLadderId = -1;
    player.currentPlatId = 0;
    player.scaleX = 1;
    player.scaleY = 1;

    // 3 Rollos de Papiro Dorados distribuidos en los 3 pisos superiores
    scrolls = [
      { id: 1, x: 375, y: getPlatformYAt(PLATFORMS[1], 375) - 26, platId: 1, taken: false, spin: 0 },
      { id: 2, x: 215, y: getPlatformYAt(PLATFORMS[2], 215) - 26, platId: 2, taken: false, spin: 2.1 },
      { id: 3, x: 525, y: getPlatformYAt(PLATFORMS[3], 525) - 26, platId: 3, taken: false, spin: 4.2 }
    ];

    // Mini-Momias Patrulla en los pisos 1 y 2
    const mummySpeed = 1.15 + (stageNum - 1) * 0.22;
    mummies = [
      {
        x: 340,
        y: getPlatformYAt(PLATFORMS[1], 340),
        platId: 1,
        minX: 165,
        maxX: 560,
        vx: mummySpeed,
        stepPhase: 0
      },
      {
        x: 390,
        y: getPlatformYAt(PLATFORMS[2], 390),
        platId: 2,
        minX: 170,
        maxX: 555,
        vx: -mummySpeed,
        stepPhase: 1.5
      }
    ];

    vizier.y = getPlatformYAt(PLATFORMS[3], vizier.x);
    vizier.throwTimer = 45;
    vizier.armRaiseFrames = 0;
  }

  function startNewGame() {
    playTriviaSound('click');
    setupStage(true);
    gameState = 'playing';
  }

  function nextStage() {
    playTriviaSound('click');
    stageNum += 1;
    setupStage(false);
    gameState = 'playing';
  }

  function spawnStoneSphere() {
    const startX = vizier.x + 28;
    const startY = getPlatformYAt(PLATFORMS[3], startX);
    const speed = 2.45 + (stageNum - 1) * 0.35;
    spheres.push({
      x: startX,
      y: startY,
      vx: speed,
      vy: 0,
      r: 13,
      platId: 3,
      angle: 0,
      jumpedOver: false,
      fallingLadder: false
    });
  }

  function triggerJump() {
    if (gameState === 'ready' || gameState === 'gameover') {
      startNewGame();
      return;
    }
    if (gameState === 'levelclear') {
      nextStage();
      return;
    }
    if (gameState !== 'playing') return;

    if (player.onGround && !player.onLadder) {
      player.vy = -8.6;
      player.onGround = false;
      // Squash & Stretch de impulso estilo 90s
      player.scaleX = 0.82;
      player.scaleY = 1.22;
      playTriviaSound('click');
    }
  }

  function hurtPlayer(now) {
    if (now < player.invulnerableUntil) return;
    lives = Math.max(0, lives - 1);
    lastHitIndex = lives;
    player.invulnerableUntil = now + 1650;
    player.vy = -5.2;
    player.vx = -player.facing * 3.5;
    player.onGround = false;
    player.onLadder = false;
    playTriviaSound('wrong');

    floatingTexts.push({
      x: player.x,
      y: player.y - 42,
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

  function completeStage() {
    gameState = 'levelclear';
    const stageReward = 500 + Math.floor(timeBonus);
    score += stageReward;
    saveHiScore();
    playTriviaSound('fanfare');

    if (typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      confetti({
        particleCount: 70,
        spread: 70,
        origin: { y: 0.55 },
        colors: ['#E5C158', '#F4E4C1', '#A3D9A5']
      });
    }
  }

  function updateGame(now) {
    pyramidion.pulsePhase += 0.08;
    if (gameState !== 'playing') return;

    // Decaimiento suave del Time Bonus
    timeBonus = Math.max(100, timeBonus - 0.18);

    // 1. Recuperación elástica de Squash & Stretch
    player.scaleX += (1 - player.scaleX) * 0.22;
    player.scaleY += (1 - player.scaleY) * 0.22;

    // 2. Detectar escalera cercana para trepar o bajar
    let nearbyLadder = null;
    for (const lad of LADDERS) {
      const botPlat = PLATFORMS[lad.fromPlat];
      const topPlat = PLATFORMS[lad.toPlat];
      const botY = getPlatformYAt(botPlat, lad.x);
      const topY = getPlatformYAt(topPlat, lad.x);
      if (Math.abs(player.x - lad.x) <= 20 && player.y <= botY + 10 && player.y >= topY - 12) {
        nearbyLadder = { ...lad, botY, topY };
        break;
      }
    }

    if (nearbyLadder && (keys.up || keys.down)) {
      // Iniciar o continuar escalada
      if (!player.onLadder) {
        if (keys.up && player.y > nearbyLadder.topY + 4) {
          player.onLadder = true;
          player.x = nearbyLadder.x;
          player.vy = 0;
        } else if (keys.down && player.y < nearbyLadder.botY - 4) {
          player.onLadder = true;
          player.x = nearbyLadder.x;
          player.vy = 0;
        }
      }
    }

    if (player.onLadder && nearbyLadder) {
      player.vx = 0;
      const climbSpeed = 2.75;
      if (keys.up) {
        player.y -= climbSpeed;
        player.animFrame += 0.22;
      } else if (keys.down) {
        player.y += climbSpeed;
        player.animFrame += 0.22;
      }

      // Al llegar al tope o base de la escalera, desembarcar en la plataforma
      if (player.y <= nearbyLadder.topY) {
        player.y = nearbyLadder.topY;
        player.onLadder = false;
        player.onGround = true;
        player.currentPlatId = nearbyLadder.toPlat;
      } else if (player.y >= nearbyLadder.botY) {
        player.y = nearbyLadder.botY;
        player.onLadder = false;
        player.onGround = true;
        player.currentPlatId = nearbyLadder.fromPlat;
      }
    } else {
      player.onLadder = false;

      // Movimiento horizontal del Arquitecto
      const runSpeed = 3.45;
      if (keys.left) {
        player.vx = -runSpeed;
        player.facing = -1;
        player.animFrame += 0.26;
      } else if (keys.right) {
        player.vx = runSpeed;
        player.facing = 1;
        player.animFrame += 0.26;
      } else {
        player.vx *= 0.72;
        if (Math.abs(player.vx) < 0.15) player.vx = 0;
      }

      player.x = Math.max(48, Math.min(W - 48, player.x + player.vx));

      // Si está caminando sobre una plataforma, seguir la pendiente de la rampa
      const activePlat = PLATFORMS[player.currentPlatId];
      if (
        player.onGround &&
        activePlat &&
        player.x >= activePlat.x1 - 6 &&
        player.x <= activePlat.x2 + 6
      ) {
        player.y = getPlatformYAt(activePlat, player.x);
        player.vy = 0;
      } else {
        player.onGround = false;
      }

      // Gravedad y aterrizaje en plataformas
      if (!player.onGround) {
        const prevY = player.y;
        player.vy += 0.44;
        player.y += player.vy;

        if (player.vy >= 0) {
          for (const plat of PLATFORMS) {
            if (player.x >= plat.x1 - 4 && player.x <= plat.x2 + 4) {
              const surfY = getPlatformYAt(plat, player.x);
              if (prevY <= surfY + 8 && player.y >= surfY) {
                player.y = surfY;
                player.vy = 0;
                player.onGround = true;
                player.currentPlatId = plat.id;
                // Squash suave al aterrizar
                player.scaleX = 1.18;
                player.scaleY = 0.84;
                break;
              }
            }
          }
        }
      }
    }

    // 3. Actualizar al Gran Visir y lanzamiento de esferas de piedra 3D
    vizier.throwTimer -= 1;
    if (vizier.throwTimer === 28) {
      vizier.armRaiseFrames = 28;
    }
    if (vizier.armRaiseFrames > 0) {
      vizier.armRaiseFrames -= 1;
    }
    if (vizier.throwTimer <= 0) {
      spawnStoneSphere();
      vizier.throwTimer = Math.max(95, 165 - (stageNum - 1) * 18);
    }

    // 4. Actualizar Esferas de Piedra que ruedan por las rampas
    const baseSpeed = 2.5 + (stageNum - 1) * 0.32;
    spheres.forEach((sp) => {
      sp.angle += sp.vx * 0.08;

      if (sp.fallingLadder) {
        sp.vy += 0.45;
        sp.y += sp.vy;
        const targetPlat = PLATFORMS[sp.platId];
        if (targetPlat) {
          const surfY = getPlatformYAt(targetPlat, sp.x);
          if (sp.y >= surfY) {
            sp.y = surfY;
            sp.vy = 0;
            sp.fallingLadder = false;
            sp.vx = targetPlat.rollDir * baseSpeed;
          }
        }
      } else {
        const plat = PLATFORMS[sp.platId];
        if (plat) {
          sp.vx = plat.rollDir * baseSpeed;
          sp.x += sp.vx;

          // Probabilidad de bajar por una escalera intermedia estilo Donkey Kong
          for (const lad of LADDERS) {
            if (lad.toPlat === sp.platId && Math.abs(sp.x - lad.x) < 3.2 && Math.random() < 0.28) {
              sp.x = lad.x;
              sp.platId = lad.fromPlat;
              sp.fallingLadder = true;
              sp.vx = 0;
              sp.vy = 1.8;
              break;
            }
          }

          if (!sp.fallingLadder) {
            if (sp.x >= plat.x1 && sp.x <= plat.x2) {
              sp.y = getPlatformYAt(plat, sp.x);
            } else if (sp.platId > 0) {
              // Cae al piso inferior al llegar al borde de la rampa
              sp.platId -= 1;
              sp.fallingLadder = true;
              sp.vy = 1.5;
            }
          }
        }
      }

      // Colisión justa con el Arquitecto (hitbox perdonadora)
      const dx = Math.abs(player.x - sp.x);
      const dy = (player.y - 16) - (sp.y - sp.r);
      if (dx < 16 && Math.abs(dy) < 16) {
        hurtPlayer(now);
      } else if (
        !sp.jumpedOver &&
        !player.onGround &&
        !player.onLadder &&
        dx < 22 &&
        sp.y - player.y > 16 &&
        sp.y - player.y < 64
      ) {
        // Bonus +100 PTS por saltar por encima de una esfera de piedra
        sp.jumpedOver = true;
        score += 100;
        saveHiScore();
        playTriviaSound('hint');
        floatingTexts.push({
          x: player.x,
          y: player.y - 38,
          vy: -1.1,
          text: '+100 PTS · ¡SALTO!',
          color: '#E5C158',
          alpha: 1
        });
      }
    });
    spheres = spheres.filter((sp) => !(sp.platId === 0 && sp.x < 30));

    // 5. Actualizar Mini-Momias Patrulla
    mummies.forEach((mm) => {
      mm.x += mm.vx;
      mm.stepPhase += 0.16;
      if (mm.x <= mm.minX || mm.x >= mm.maxX) {
        mm.vx *= -1;
      }
      const plat = PLATFORMS[mm.platId];
      if (plat) {
        mm.y = getPlatformYAt(plat, mm.x);
      }

      // Hitbox justa contra mini-momia
      const dx = Math.abs(player.x - mm.x);
      const dy = Math.abs((player.y - 16) - (mm.y - 16));
      if (dx < 16 && dy < 17) {
        hurtPlayer(now);
      }
    });

    // 6. Recolección de los 3 Rollos de Papiro Dorados
    scrolls.forEach((sc) => {
      sc.spin += 0.08;
      if (!sc.taken) {
        const d = Math.hypot(player.x - sc.x, (player.y - 18) - sc.y);
        if (d < 26) {
          sc.taken = true;
          papyrusCollected += 1;
          score += 250;
          saveHiScore();
          playTriviaSound('correct');
          floatingTexts.push({
            x: sc.x,
            y: sc.y - 12,
            vy: -1.2,
            text: `📜 PAPIRO ${papyrusCollected}/3 (+250)`,
            color: '#A3D9A5',
            alpha: 1
          });

          if (papyrusCollected >= 3) {
            pyramidion.unlocked = true;
            floatingTexts.push({
              x: pyramidion.x,
              y: pyramidion.y - 18,
              vy: -0.8,
              text: '🔺 ¡PIRAMIDIÓN ACTIVADO!',
              color: '#E5C158',
              alpha: 1
            });
          }
        }
      }
    });

    // 7. Victoria al tocar el Piramidión de Oro en la cima
    if (pyramidion.unlocked) {
      const distGoal = Math.hypot(player.x - pyramidion.x, (player.y - 18) - pyramidion.y);
      if (distGoal < 34) {
        completeStage();
      }
    }

    // 8. Textos flotantes
    floatingTexts.forEach((ft) => {
      ft.y += ft.vy;
      ft.alpha -= 0.022;
    });
    floatingTexts = floatingTexts.filter((ft) => ft.alpha > 0);
  }

  // ═════════════════════════════════════════════════════════════════════════
  // RENDERIZADO 2.5D ESTILO PRE-RENDERED 90s (GRADIENTES RADIALES Y VOLUMEN)
  // ═════════════════════════════════════════════════════════════════════════

  function drawBackground25D() {
    // Cielo nocturno azul profundo con gradiente radial volumétrico
    const skyGrad = ctx.createRadialGradient(W * 0.5, 90, 30, W * 0.5, 260, 520);
    skyGrad.addColorStop(0, '#1B253B');
    skyGrad.addColorStop(0.55, '#111624');
    skyGrad.addColorStop(1, '#0B0D13');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // Estrellas titilantes
    STARS.forEach((st) => {
      const alpha = 0.35 + Math.sin(pyramidion.pulsePhase + st.twinkle) * 0.25;
      ctx.fillStyle = `rgba(245, 240, 230, ${alpha})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    });

    // Luna creciente volumétrica arriba a la derecha
    const moonGrad = ctx.createRadialGradient(665, 68, 4, 670, 72, 26);
    moonGrad.addColorStop(0, '#FFF8DC');
    moonGrad.addColorStop(0.7, '#E5C158');
    moonGrad.addColorStop(1, 'rgba(229, 193, 88, 0)');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(670, 72, 26, 0, Math.PI * 2);
    ctx.fill();

    // Silueta monumental de la Gran Pirámide de Keops en construcción en el fondo
    const pyrGrad = ctx.createLinearGradient(W * 0.5, 55, W * 0.5, H);
    pyrGrad.addColorStop(0, 'rgba(229, 193, 88, 0.14)');
    pyrGrad.addColorStop(1, 'rgba(20, 18, 15, 0.65)');
    ctx.fillStyle = pyrGrad;
    ctx.beginPath();
    ctx.moveTo(28, H);
    ctx.lineTo(310, 74);
    ctx.lineTo(450, 74); // Cumbre truncada en obra
    ctx.lineTo(732, H);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(229, 193, 88, 0.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawPlatformsAndLadders25D() {
    // 1. Escaleras 3D de madera y cuerda (detrás de los personajes)
    LADDERS.forEach((lad) => {
      const botY = getPlatformYAt(PLATFORMS[lad.fromPlat], lad.x);
      const topY = getPlatformYAt(PLATFORMS[lad.toPlat], lad.x);
      const lw = 26;
      const lx = lad.x - lw * 0.5;

      ctx.save();
      // Sombra proyectada de la escalera
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(lx + 4, topY + 3);
      ctx.lineTo(lx + 4, botY + 3);
      ctx.moveTo(lx + lw + 4, topY + 3);
      ctx.lineTo(lx + lw + 4, botY + 3);
      ctx.stroke();

      // Parantes verticales de madera cilíndrica
      const railGrad = ctx.createLinearGradient(lx, 0, lx + 6, 0);
      railGrad.addColorStop(0, '#8C6239');
      railGrad.addColorStop(0.5, '#E5C158');
      railGrad.addColorStop(1, '#4A3219');
      ctx.strokeStyle = '#C69C6D';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(lx, topY);
      ctx.lineTo(lx, botY);
      ctx.moveTo(lx + lw, topY);
      ctx.lineTo(lx + lw, botY);
      ctx.stroke();

      // Peldaños con luz especular superior
      for (let ry = topY + 12; ry < botY - 6; ry += 15) {
        ctx.strokeStyle = '#3B2612';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(lx - 1, ry + 2);
        ctx.lineTo(lx + lw + 1, ry + 2);
        ctx.stroke();

        ctx.strokeStyle = '#F4E4C1';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(lx, ry);
        ctx.lineTo(lx + lw, ry);
        ctx.stroke();
      }
      ctx.restore();
    });

    // 2. Los 4 niveles de Plataformas de Piedra Caliza Biselada 2.5D
    PLATFORMS.forEach((plat) => {
      const { x1, x2, y1, y2, thickness } = plat;
      ctx.save();

      // Sombra paralela debajo de la viga de piedra
      ctx.beginPath();
      ctx.moveTo(x1 + 6, y1 + thickness);
      ctx.lineTo(x2 + 6, y2 + thickness);
      ctx.lineTo(x2 + 6, y2 + thickness + 10);
      ctx.lineTo(x1 + 6, y1 + thickness + 10);
      ctx.closePath();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fill();

      // Cuerpo volumétrico de la plataforma de caliza dorada
      const stoneGrad = ctx.createLinearGradient(0, Math.min(y1, y2), 0, Math.max(y1, y2) + thickness);
      stoneGrad.addColorStop(0, '#F5E3B8');
      stoneGrad.addColorStop(0.22, '#D4AF6A');
      stoneGrad.addColorStop(0.78, '#8C6B38');
      stoneGrad.addColorStop(1, '#3D2D16');

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2, y2 + thickness);
      ctx.lineTo(x1, y1 + thickness);
      ctx.closePath();
      ctx.fillStyle = stoneGrad;
      ctx.fill();

      // Bisel superior iluminado
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = '#FFF6DF';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Divisiones de sillares de piedra caliza a lo largo de la rampa
      const blocks = 14;
      ctx.strokeStyle = 'rgba(45, 32, 15, 0.55)';
      ctx.lineWidth = 1.5;
      for (let i = 1; i < blocks; i++) {
        const bx = x1 + ((x2 - x1) * i) / blocks;
        const by = getPlatformYAt(plat, bx);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx, by + thickness);
        ctx.stroke();
      }

      ctx.restore();
    });
  }

  function drawPyramidionGoal() {
    const { x, y, unlocked, pulsePhase } = pyramidion;
    ctx.save();

    // Pedestal escalonado en la cima
    ctx.fillStyle = '#5C4624';
    ctx.strokeStyle = '#E5C158';
    ctx.lineWidth = 1.5;
    ctx.fillRect(x - 24, y + 18, 48, 8);
    ctx.strokeRect(x - 24, y + 18, 48, 8);

    const floatY = unlocked ? y + Math.sin(pulsePhase * 1.5) * 4 : y;

    // Halo radiante cuando se recolectaron los 3 papiros
    if (unlocked) {
      const aura = ctx.createRadialGradient(x, floatY, 4, x, floatY, 42);
      aura.addColorStop(0, 'rgba(255, 243, 196, 0.75)');
      aura.addColorStop(0.5, 'rgba(229, 193, 88, 0.3)');
      aura.addColorStop(1, 'rgba(229, 193, 88, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(x, floatY, 42, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cara izquierda iluminada del Piramidión 2.5D
    ctx.beginPath();
    ctx.moveTo(x, floatY - 18);
    ctx.lineTo(x - 20, floatY + 16);
    ctx.lineTo(x, floatY + 18);
    ctx.closePath();
    ctx.fillStyle = unlocked ? '#FFF3C4' : '#6E6554';
    ctx.fill();

    // Cara derecha sombreada del Piramidión 2.5D
    ctx.beginPath();
    ctx.moveTo(x, floatY - 18);
    ctx.lineTo(x + 20, floatY + 16);
    ctx.lineTo(x, floatY + 18);
    ctx.closePath();
    ctx.fillStyle = unlocked ? '#D4A536' : '#464035';
    ctx.fill();

    ctx.strokeStyle = unlocked ? '#FFFFFF' : '#8C8270';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, floatY - 18);
    ctx.lineTo(x - 20, floatY + 16);
    ctx.lineTo(x, floatY + 18);
    ctx.lineTo(x + 20, floatY + 16);
    ctx.closePath();
    ctx.stroke();

    // Etiqueta de estado sobre el Piramidión
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = unlocked ? '#A3D9A5' : '#C9C5B8';
    ctx.fillText(unlocked ? '★ TOCAR META ★' : `🔒 ${papyrusCollected}/3 PAPIROS`, x, floatY - 24);

    ctx.restore();
  }

  function drawVizierBoss() {
    const vx = vizier.x;
    const vy = vizier.y;
    const raising = vizier.armRaiseFrames > 0;

    ctx.save();
    // Sombra en el suelo
    ctx.beginPath();
    ctx.ellipse(vx, vy, 18, 5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fill();

    // Torso robusto 2.5D con faldellín real y collar Usekh dorado
    const bodyGrad = ctx.createRadialGradient(vx - 4, vy - 24, 3, vx, vy - 20, 18);
    bodyGrad.addColorStop(0, '#D98B5F');
    bodyGrad.addColorStop(1, '#7A4224');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(vx, vy - 22, 14, 15, 0, 0, Math.PI * 2);
    ctx.fill();

    // Faldellín blanco y dorado
    ctx.fillStyle = '#F5F0E6';
    ctx.fillRect(vx - 12, vy - 15, 24, 11);
    ctx.fillStyle = '#E5C158';
    ctx.fillRect(vx - 4, vy - 15, 8, 12);

    // Brazos (levantados al lanzar esfera de piedra)
    ctx.strokeStyle = '#C4774B';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (raising) {
      ctx.moveTo(vx - 12, vy - 26);
      ctx.lineTo(vx - 20, vy - 44);
      ctx.moveTo(vx + 12, vy - 26);
      ctx.lineTo(vx + 20, vy - 44);
    } else {
      ctx.moveTo(vx - 12, vy - 26);
      ctx.lineTo(vx - 18, vy - 14);
      ctx.moveTo(vx + 12, vy - 26);
      ctx.lineTo(vx + 18, vy - 14);
    }
    ctx.stroke();

    // Cabeza Chibi y Corona Doble (Pschent) roja y dorada
    const headGrad = ctx.createRadialGradient(vx - 3, vy - 40, 2, vx, vy - 38, 11);
    headGrad.addColorStop(0, '#E89D72');
    headGrad.addColorStop(1, '#8C4D2B');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(vx, vy - 38, 10, 0, Math.PI * 2);
    ctx.fill();

    // Corona alta
    ctx.fillStyle = '#B8332A';
    ctx.strokeStyle = '#E5C158';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(vx - 9, vy - 45);
    ctx.lineTo(vx - 6, vy - 62);
    ctx.lineTo(vx + 7, vy - 62);
    ctx.lineTo(vx + 9, vy - 45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Si está por lanzar una esfera, dibujarla sobre sus manos
    if (raising) {
      drawSingleSphere({ x: vx, y: vy - 46, r: 12, angle: 0 });
    }

    ctx.restore();
  }

  function drawSingleSphere(sp) {
    ctx.save();
    ctx.translate(sp.x, sp.y - sp.r);

    // Sombra de contacto
    ctx.beginPath();
    ctx.ellipse(2, sp.r + 1, sp.r * 0.85, 3.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fill();

    // Esfera de piedra con iluminación especular 3D (radialGradient desplazado arriba-izquierda)
    const sphereGrad = ctx.createRadialGradient(-sp.r * 0.35, -sp.r * 0.35, 2, 0, 0, sp.r);
    sphereGrad.addColorStop(0, '#FFF6D6');
    sphereGrad.addColorStop(0.35, '#E5C158');
    sphereGrad.addColorStop(0.75, '#8F6B32');
    sphereGrad.addColorStop(1, '#2E200D');

    ctx.beginPath();
    ctx.arc(0, 0, sp.r, 0, Math.PI * 2);
    ctx.fillStyle = sphereGrad;
    ctx.fill();

    // Grabado ecuatorial que rota con la esfera
    ctx.rotate(sp.angle);
    ctx.strokeStyle = 'rgba(30, 20, 10, 0.65)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-sp.r + 2, 0);
    ctx.lineTo(sp.r - 2, 0);
    ctx.moveTo(0, -sp.r + 2);
    ctx.lineTo(0, sp.r - 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawMummies25D() {
    mummies.forEach((mm) => {
      const mx = mm.x;
      const my = mm.y;
      const bob = Math.abs(Math.sin(mm.stepPhase)) * 2.5;
      const dir = mm.vx >= 0 ? 1 : -1;

      ctx.save();
      // Sombra en la rampa
      ctx.beginPath();
      ctx.ellipse(mx, my, 12, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fill();

      // Cuerpo rechoncho envuelto en vendas 2.5D
      const wrapGrad = ctx.createRadialGradient(mx - 3, my - 18 - bob, 2, mx, my - 15 - bob, 14);
      wrapGrad.addColorStop(0, '#F5EFE0');
      wrapGrad.addColorStop(0.65, '#C8BCA2');
      wrapGrad.addColorStop(1, '#6E6450');

      ctx.fillStyle = wrapGrad;
      ctx.beginPath();
      ctx.arc(mx, my - 12 - bob, 9.5, 0, Math.PI * 2);
      ctx.arc(mx, my - 23 - bob, 8.5, 0, Math.PI * 2);
      ctx.fill();

      // Líneas de vendas cruzadas
      ctx.strokeStyle = 'rgba(70, 58, 42, 0.55)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(mx - 8, my - 14 - bob);
      ctx.lineTo(mx + 8, my - 11 - bob);
      ctx.moveTo(mx - 7, my - 22 - bob);
      ctx.lineTo(mx + 7, my - 24 - bob);
      ctx.stroke();

      // Visor oscuro de la cara con Ojos Amarillos Brillantes
      ctx.fillStyle = '#181410';
      ctx.fillRect(mx + dir * 2 - 5, my - 26 - bob, 10, 5);

      ctx.fillStyle = '#FFE066';
      ctx.shadowColor = '#FFE066';
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(mx + dir * 3 - 2, my - 23.5 - bob, 1.8, 0, Math.PI * 2);
      ctx.arc(mx + dir * 3 + 3, my - 23.5 - bob, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      ctx.restore();
    });
  }

  function drawPapyrusScrolls25D() {
    scrolls.forEach((sc) => {
      if (sc.taken) return;
      const floatY = sc.y + Math.sin(sc.spin) * 4;
      const rotWidth = Math.max(5, Math.abs(Math.cos(sc.spin * 0.85)) * 14);

      ctx.save();
      ctx.translate(sc.x, floatY);

      // Halo dorado
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
      glow.addColorStop(0, 'rgba(229, 193, 88, 0.45)');
      glow.addColorStop(1, 'rgba(229, 193, 88, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();

      // Cilindro de papiro con rotación 3D
      const scrollGrad = ctx.createLinearGradient(-rotWidth, 0, rotWidth, 0);
      scrollGrad.addColorStop(0, '#9E7732');
      scrollGrad.addColorStop(0.5, '#FFF5CC');
      scrollGrad.addColorStop(1, '#8C6624');

      ctx.fillStyle = scrollGrad;
      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-rotWidth, -10, rotWidth * 2, 20);
      ctx.strokeRect(-rotWidth, -10, rotWidth * 2, 20);

      // Cinta roja/dorada central
      ctx.fillStyle = '#B8332A';
      ctx.fillRect(-rotWidth, -2.5, rotWidth * 2, 5);

      ctx.restore();
    });
  }

  function drawArchitectChibi(now) {
    const isInvulnerable = now < player.invulnerableUntil;
    if (isInvulnerable && Math.floor(now / 80) % 2 === 0) return;

    const px = player.x;
    const py = player.y;
    const dir = player.facing;
    const walkSwing = player.onGround && Math.abs(player.vx) > 0.2 ? Math.sin(player.animFrame) * 5 : 0;
    const climbSwing = player.onLadder ? Math.sin(player.animFrame) * 4 : 0;

    ctx.save();
    ctx.translate(px, py);
    ctx.scale(player.scaleX, player.scaleY);

    // Sombra proyectada bajo las sandalias
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 3.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fill();

    // 1. Pies con sandalias egipcias
    ctx.fillStyle = '#C47A4A';
    ctx.strokeStyle = '#E5C158';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-4 + walkSwing, -3 + climbSwing, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.ellipse(4 - walkSwing, -3 - climbSwing, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 2. Túnica blanca (Shendyt) con cinturón dorado volumétrico
    const tunicGrad = ctx.createRadialGradient(-2, -14, 2, 0, -14, 12);
    tunicGrad.addColorStop(0, '#FFFFFF');
    tunicGrad.addColorStop(1, '#CFC6B4');
    ctx.fillStyle = tunicGrad;
    ctx.beginPath();
    ctx.moveTo(-8, -19);
    ctx.lineTo(8, -19);
    ctx.lineTo(10, -6);
    ctx.lineTo(-10, -6);
    ctx.closePath();
    ctx.fill();

    // Cinturón dorado
    ctx.fillStyle = '#E5C158';
    ctx.fillRect(-8, -14, 16, 3.5);

    // 3. Brazos animados
    ctx.strokeStyle = '#D98E5F';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (player.onLadder) {
      ctx.moveTo(-7, -18);
      ctx.lineTo(-9, -26 - climbSwing);
      ctx.moveTo(7, -18);
      ctx.lineTo(9, -26 + climbSwing);
    } else {
      ctx.moveTo(-6, -18);
      ctx.lineTo(-10 - walkSwing * 0.5, -11);
      ctx.moveTo(6, -18);
      ctx.lineTo(10 + walkSwing * 0.5, -11);
    }
    ctx.stroke();

    // 4. Cabeza Chibi Cabezona con Tocado Egipcio (Nemes blanco y dorado)
    // Caídas laterales del tocado Nemes
    const nemesGrad = ctx.createLinearGradient(-13, -38, 13, -20);
    nemesGrad.addColorStop(0, '#FFF8E7');
    nemesGrad.addColorStop(0.5, '#E5C158');
    nemesGrad.addColorStop(1, '#9E7732');

    ctx.fillStyle = nemesGrad;
    ctx.strokeStyle = '#3D2B10';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -29, 12.5, Math.PI, 0, false);
    ctx.lineTo(13, -17);
    ctx.lineTo(-13, -17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!player.onLadder) {
      // Rostro Chibi simpático con mejilla iluminada y ojos con brillo especular
      const faceGrad = ctx.createRadialGradient(dir * 2, -28, 1, 0, -27, 10);
      faceGrad.addColorStop(0, '#F4B183');
      faceGrad.addColorStop(1, '#B86B3D');
      ctx.fillStyle = faceGrad;
      ctx.beginPath();
      ctx.arc(dir * 1.5, -27, 8.8, 0, Math.PI * 2);
      ctx.fill();

      // Banda frontal dorada con Uraeus (cobra real)
      ctx.fillStyle = '#E5C158';
      ctx.fillRect(-9, -35, 18, 3.2);
      ctx.beginPath();
      ctx.arc(dir * 3, -35.5, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#FFF3C4';
      ctx.fill();

      // Ojos expresivos estilo 90s con punto de luz blanco
      const eyeX = dir * 3.5;
      ctx.fillStyle = '#18120D';
      ctx.beginPath();
      ctx.ellipse(eyeX - 2.5, -27.5, 1.7, 2.4, 0, 0, Math.PI * 2);
      ctx.ellipse(eyeX + 3, -27.5, 1.7, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(eyeX - 2, -28.3, 0.8, 0, Math.PI * 2);
      ctx.arc(eyeX + 3.5, -28.3, 0.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Vista de espaldas del tocado Nemes rayado al subir la escalera
      ctx.strokeStyle = '#3D2B10';
      ctx.lineWidth = 1.6;
      for (let sy = -36; sy <= -20; sy += 4) {
        ctx.beginPath();
        ctx.moveTo(-10, sy);
        ctx.lineTo(10, sy);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function renderFrame(now) {
    if (!ctx) return;
    drawBackground25D();
    drawPlatformsAndLadders25D();
    drawPyramidionGoal();
    drawPapyrusScrolls25D();
    drawVizierBoss();
    drawMummies25D();
    spheres.forEach(drawSingleSphere);
    drawArchitectChibi(now);

    // Partículas de puntaje flotante
    floatingTexts.forEach((ft) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.alpha);
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    });
  }

  function loop(now) {
    updateGame(now);
    renderFrame(now);
    rafId = requestAnimationFrame(loop);
  }

  function handleKeyDown(e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      keys.up = true;
    } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      keys.down = true;
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) triggerJump();
    }
  }

  function handleKeyUp(e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') keys.up = false;
    else if (e.code === 'ArrowDown' || e.code === 'KeyS') keys.down = false;
  }

  onMount(() => {
    isMuted = hydrateTriviaSoundMute();
    loadHiScore();
    setupStage(true);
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

<section class="w-full max-w-190 mx-auto flex flex-col items-center gap-4 select-none">
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- HUD SUPERIOR: TÍTULO, SCORE 00000, HI-SCORE, PAPIROS (📜 0/3) Y SONIDO -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="w-full rounded-[22px] bg-[#181A20] border border-[#E5C158]/25 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-[0_14px_34px_rgba(0,0,0,0.55)]"
  >
    <div class="flex items-center gap-2.5">
      <span class="text-2xl">🏗️</span>
      <div>
        <div class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#E5C158]">
          Arcade 2.5D · Nivel 0{stageNum}
        </div>
        <h1 class="text-lg sm:text-xl font-serif font-bold text-[#F5F0E6] leading-none">
          El Andamio de Keops
        </h1>
      </div>
    </div>

    <!-- Contador de Papiros + HI-SCORE + SCORE Grande -->
    <div class="flex flex-wrap items-center gap-4 sm:gap-5 ml-auto">
      <div
        class="px-3 py-1 rounded-full border text-xs font-mono font-bold flex items-center gap-1.5 {papyrusCollected >=
        3
          ? 'bg-[#A3D9A5]/20 border-[#A3D9A5] text-[#A3D9A5]'
          : 'bg-[#22252E] border-[#E5C158]/35 text-[#E5C158]'}"
      >
        <span>📜</span>
        <span>{papyrusCollected} / 3</span>
      </div>

      <div class="text-right">
        <div class="text-[10px] font-mono uppercase tracking-widest text-[#C9C5B8]/70">
          HI-SCORE
        </div>
        <div class="text-base sm:text-lg font-mono font-bold tabular-nums text-[#C9C5B8]">
          {formattedHiScore}
        </div>
      </div>

      <div class="text-right">
        <div class="text-[10px] font-mono uppercase tracking-widest text-[#E5C158]">
          SCORE · BONUS {Math.floor(timeBonus)}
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
  <!-- LIENZO HTML5 CANVAS 2.5D (760×540px) + OVERLAYS                        -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="relative w-full rounded-[26px] overflow-hidden bg-[#121212] border-2 border-[#E5C158]/35 shadow-[0_24px_65px_rgba(0,0,0,0.75)]"
  >
    <canvas
      bind:this={canvasEl}
      width={W}
      height={H}
      class="w-full h-auto block"
    ></canvas>

    <!-- OVERLAY DE INICIO -->
    {#if gameState === 'ready'}
      <div
        class="absolute inset-0 bg-[#121212]/82 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center gap-3.5"
      >
        <span
          class="px-3.5 py-1 rounded-full bg-[#E5C158]/20 border border-[#E5C158] text-[#E5C158] text-xs font-mono font-bold uppercase tracking-widest"
        >
          90s Pre-Rendered 2.5D Arcade · 60 FPS
        </span>
        <h2 class="text-2xl sm:text-3xl font-serif font-bold text-[#F5F0E6]">
          Coronar el Piramidión de la Gran Pirámide
        </h2>
        <p class="text-xs sm:text-sm text-[#C9C5B8] max-w-md leading-relaxed">
          Trepá por las escaleras del andamio, esquivá las esferas de piedra del Gran Visir y las mini-momias, recolectá los <strong>3 Rollos de Papiro Dorados (📜)</strong> y tocá el <strong>Piramidión de Oro (🔺)</strong> en la cima.
        </p>
        <div
          class="rounded-2xl bg-[#181A20] border border-[#E5C158]/25 px-4 py-2.5 text-xs font-mono text-[#F5F0E6] flex flex-wrap items-center justify-center gap-3"
        >
          <span>↔️ <strong>Mover:</strong> ← → / A D</span>
          <span>•</span>
          <span>🪜 <strong>Escaleras:</strong> ↑ ↓ / W S</span>
          <span>•</span>
          <span>🦘 <strong>Saltar:</strong> ESPACIO (+100 sobre esferas)</span>
        </div>
        <button
          type="button"
          on:click={startNewGame}
          class="mt-1 px-7 py-3 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-sm font-mono font-extrabold tracking-wider cursor-pointer transition shadow-[0_0_28px_rgba(229,193,88,0.5)]"
        >
          🏗️ SUBIR AL ANDAMIO
        </button>
      </div>
    {/if}

    <!-- OVERLAY DE NIVEL COMPLETADO -->
    {#if gameState === 'levelclear'}
      <div
        class="absolute inset-0 bg-[#121212]/88 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3.5"
      >
        <span
          class="px-3.5 py-1 rounded-full bg-[#A3D9A5]/20 border border-[#A3D9A5] text-[#A3D9A5] text-xs font-mono font-bold uppercase tracking-widest"
        >
          🏆 ¡PIRAMIDIÓN CORONADO! · NIVEL 0{stageNum} SUPERADO
        </span>
        <h2 class="text-2xl sm:text-3xl font-serif font-bold text-[#F5F0E6]">
          SCORE: <span class="text-[#E5C158] font-mono">{formattedScore}</span>
        </h2>
        <p class="text-xs font-mono text-[#C9C5B8]">
          Bonus de Tiempo sumado: <strong class="text-[#A3D9A5]">+{Math.floor(timeBonus)} PTS</strong>
        </p>
        <button
          type="button"
          on:click={nextStage}
          class="mt-1 px-7 py-3 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-sm font-mono font-extrabold cursor-pointer transition shadow-lg"
        >
          Siguiente Andamio (Nivel 0{stageNum + 1}) →
        </button>
      </div>
    {/if}

    <!-- OVERLAY DE GAME OVER -->
    {#if gameState === 'gameover'}
      <div
        class="absolute inset-0 bg-[#121212]/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3.5"
      >
        <span
          class="px-3.5 py-1 rounded-full bg-[#F2B8B5]/15 border border-[#F2B8B5]/45 text-[#F2B8B5] text-xs font-mono font-bold uppercase tracking-widest"
        >
          DERRUMBE EN EL ANDAMIO · 0 ESCARABAJOS
        </span>
        <h2 class="text-2xl sm:text-3xl font-serif font-bold text-[#F5F0E6]">
          SCORE FINAL: <span class="text-[#E5C158] font-mono">{formattedScore}</span>
        </h2>
        <div class="text-xs font-mono text-[#C9C5B8]">
          🏆 HI-SCORE: <strong class="text-[#E5C158]">{formattedHiScore}</strong> · Papiros en este piso: {papyrusCollected}/3
        </div>
        <div class="flex flex-wrap items-center justify-center gap-3 mt-1">
          <button
            type="button"
            on:click={startNewGame}
            class="px-6 py-2.5 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-xs sm:text-sm font-mono font-extrabold cursor-pointer transition shadow-lg"
          >
            ↻ Intentar de Nuevo
          </button>
          <a
            href="/digitables/giza-trivia-v2/"
            class="px-5 py-2.5 rounded-full bg-[#22252E] hover:bg-[#2C303C] text-[#F5F0E6] border border-[#E5C158]/35 text-xs sm:text-sm font-mono font-semibold transition"
          >
            ← Trivia de Guiza
          </a>
        </div>
      </div>
    {/if}
  </div>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- CONTROLES TÁCTILES DISCRETOS PARA MÓVIL / TABLET                       -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div class="w-full flex sm:hidden items-center justify-between gap-2 px-1">
    <div class="flex items-center gap-1.5">
      <button
        type="button"
        on:pointerdown|preventDefault={() => (keys.left = true)}
        on:pointerup|preventDefault={() => (keys.left = false)}
        on:pointercancel|preventDefault={() => (keys.left = false)}
        class="w-12 h-12 rounded-2xl bg-[#181A20] active:bg-[#E5C158] text-[#F5F0E6] active:text-[#121212] border border-[#E5C158]/30 font-mono font-bold text-lg"
      >
        ←
      </button>
      <button
        type="button"
        on:pointerdown|preventDefault={() => (keys.up = true)}
        on:pointerup|preventDefault={() => (keys.up = false)}
        on:pointercancel|preventDefault={() => (keys.up = false)}
        class="w-12 h-12 rounded-2xl bg-[#181A20] active:bg-[#E5C158] text-[#F5F0E6] active:text-[#121212] border border-[#E5C158]/30 font-mono font-bold text-lg"
      >
        ↑
      </button>
      <button
        type="button"
        on:pointerdown|preventDefault={() => (keys.down = true)}
        on:pointerup|preventDefault={() => (keys.down = false)}
        on:pointercancel|preventDefault={() => (keys.down = false)}
        class="w-12 h-12 rounded-2xl bg-[#181A20] active:bg-[#E5C158] text-[#F5F0E6] active:text-[#121212] border border-[#E5C158]/30 font-mono font-bold text-lg"
      >
        ↓
      </button>
      <button
        type="button"
        on:pointerdown|preventDefault={() => (keys.right = true)}
        on:pointerup|preventDefault={() => (keys.right = false)}
        on:pointercancel|preventDefault={() => (keys.right = false)}
        class="w-12 h-12 rounded-2xl bg-[#181A20] active:bg-[#E5C158] text-[#F5F0E6] active:text-[#121212] border border-[#E5C158]/30 font-mono font-bold text-lg"
      >
        →
      </button>
    </div>

    <button
      type="button"
      on:pointerdown|preventDefault={triggerJump}
      class="px-5 h-12 rounded-2xl bg-[#E5C158] active:bg-[#F5F0E6] text-[#121212] font-mono font-extrabold text-xs tracking-wider shadow-md"
    >
      SALTAR
    </button>
  </div>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- HUD INFERIOR (VIDAS DE FICHÍN: 3 ESCARABAJOS DORADOS CON RELIEVE 3D)   -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="w-full rounded-[22px] bg-[#181A20] border border-[#E5C158]/20 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
  >
    <span class="text-xs font-mono uppercase tracking-wider text-[#C9C5B8]">
      Vidas de Fichín · Escarabajos Sagrados 3D:
    </span>

    <div class="flex items-center gap-3 mx-auto sm:mx-0">
      {#each Array(MAX_LIVES) as _, idx}
        {@const isAlive = idx < lives}
        {@const justLost = idx === lastHitIndex && !isAlive}
        <div
          class="flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition-all duration-300 {isAlive
            ? 'bg-linear-to-b from-[#2E2716] to-[#1A160D] border-[#E5C158]/70 shadow-[0_4px_14px_rgba(229,193,88,0.28),inset_0_1px_1px_rgba(255,255,255,0.25)] scale-100'
            : 'bg-[#141519] border-white/8 opacity-30 grayscale scale-90'} {justLost
            ? 'animate-ping'
            : ''}"
        >
          <img src="/trivia/svg/scarab-life.svg" alt="Escarabajo" class="w-6 h-6 drop-shadow" />
          <span class="text-[11px] font-mono font-bold {isAlive ? 'text-[#E5C158]' : 'text-white/40'}">
            0{idx + 1}
          </span>
        </div>
      {/each}
    </div>

    <div class="hidden md:flex items-center gap-2 text-[11px] font-mono text-[#C9C5B8]/70">
      <span>Correr: ← →</span>
      <span>•</span>
      <span>Escaleras: ↑ ↓</span>
      <span>•</span>
      <span>Saltar: Espacio</span>
    </div>
  </div>
</section>
