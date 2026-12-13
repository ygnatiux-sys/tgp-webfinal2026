<script>
  /**
   * src/components/trivia/WonderBoyKeopsChroniclesV2.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * VERSIÓN 2.0 (Bug-Fixed + Inmersión Full Bleed) · Sin tocar el original.
   * Correcciones internas respecto a WonderBoyKeopsChronicles:
   * 1. Limpieza de `keys.left` / `keys.right` en `pointerleave`, `window.blur`,
   *    cambio de vista y Game Over para evitar que el personaje quede caminando solo.
   * 2. `!e.repeat` en teclas de ataque (`J`/`Z`/`F`/`Enter`) y guardado seguro de `lives`
   *    al entrar a un monumento (`if (lives <= 0) lives = MAX_LIVES`).
   * 3. Solo empujar `floatingTexts` al equipar botas/tools cuando `viewMode === 'stage'`.
   * 4. Gadget de Inmersión Profunda: Botón `⛶ Pantalla Completa (Full Bleed)` +
   *    botón flotante `✕ Salir de Pantalla Completa [ESC]`.
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import { onMount, onDestroy } from 'svelte';
  import confetti from 'canvas-confetti';
  import {
    hydrateTriviaSoundMute,
    playTriviaSound,
    toggleTriviaMuted
  } from '../../lib/trivia/SoundManager';

  const HISCORE_KEY = 'tgp_wonderboy_keops_hiscore_v2';
  const W = 760;
  const H = 430;
  const GROUND_Y = 362;
  const STAGE_LENGTH = 1580;
  const MAX_LIVES = 3;

  let canvasEl;
  let stageContainerEl;
  let ctx = null;
  let rafId = null;
  let isFullBleed = false;

  /** @type {'overworld' | 'stage'} */
  let viewMode = 'overworld';
  /** @type {'playing' | 'stageclear' | 'gameover'} */
  let stageStatus = 'playing';

  let score = 0;
  let hiScore = 0;
  let lives = MAX_LIVES;
  let isMuted = false;
  let tick = 0;

  /** @type {'sandals' | 'bronze_boots'} */
  let equippedBoots = 'sandals';
  /** @type {'khopesh' | 'torch' | 'mirror'} */
  let equippedTool = 'khopesh';

  const BOOTS_CATALOG = [
    {
      id: 'sandals',
      keyHint: '1',
      name: 'Sandalias de Papiro',
      icon: '🩴',
      stat: '+35% Velocidad y Salto Alto'
    },
    {
      id: 'bronze_boots',
      keyHint: '2',
      name: 'Botas de Bronce',
      icon: '🥾',
      stat: 'Inmune a Onda Sísmica'
    }
  ];

  const TOOLS_CATALOG = [
    {
      id: 'khopesh',
      keyHint: '3',
      name: 'Khopesh de Bronce',
      icon: '⚔️',
      stat: 'Corte Curvo Rápido'
    },
    {
      id: 'torch',
      keyHint: '4',
      name: 'Antorcha Sagrada',
      icon: '🔥',
      stat: 'Daño ×2 a Momias + Luz'
    },
    {
      id: 'mirror',
      keyHint: '5',
      name: 'Espejo Solar de Ra',
      icon: '☀️',
      stat: 'Rayo Solar a Distancia'
    }
  ];

  const MAP_NODES = [
    {
      id: 0,
      name: 'Pirámide Escalonada de Zoser',
      region: 'Saqqara · III Dinastía (~2650 a. C.)',
      coords: '29°52′17″N 31°12′59″E',
      mapX: 210,
      mapY: 325,
      pyramidKind: 'step',
      scenicBg: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304739072-c69ff376.webp',
      bossName: 'Guardián Sacerdotal del Serdab & Coloso de Caliza',
      historicalFact:
        'Diseñada por el sabio Imhotep con 6 mastabas superpuestas. Sus galerías subterráneas estaban revestidas con miles de azulejos de fayenza azul turquesa.',
      recommendedTip: 'Recomendado: Antorcha Sagrada [4] contra las Momias Sacerdotales.',
      skyTop: '#162035',
      skyBot: '#291E17',
      darkChamber: false
    },
    {
      id: 1,
      name: 'Pirámide Acodada de Seneferu',
      region: 'Dahshur · IV Dinastía (~2600 a. C.)',
      coords: '29°47′25″N 31°12′33″E',
      mapX: 355,
      mapY: 220,
      pyramidKind: 'bent',
      scenicBg: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304740446-4ec3c691.webp',
      bossName: 'Estatua Viviente de Sekhmet en Basalto Negro',
      historicalFact:
        'Famosa por cambiar su ángulo de inclinación de 54° a 43° a mitad de obra para evitar el colapso de sus bóvedas internas y por conservar su revestimiento calizo.',
      recommendedTip: 'Recomendado: Antorcha [4] para iluminar la penumbra y Botas de Bronce [2].',
      skyTop: '#111522',
      skyBot: '#1E1612',
      darkChamber: true
    },
    {
      id: 2,
      name: 'Gran Pirámide de Keops (Khufu)',
      region: 'Meseta de Guiza · IV Dinastía (~2560 a. C.)',
      coords: '29°58′45″N 31°08′03″E',
      mapX: 525,
      mapY: 112,
      pyramidKind: 'great',
      scenicBg: 'https://storage.thegreatpuzzleproject.com/vault-media/1795304734756-d2f41da6.webp',
      bossName: 'Coloso Monolítico de Granito Rojo (Estilo Memnón)',
      historicalFact:
        'Con 146,6 metros de altura original y 2,3 millones de bloques, su Cámara del Rey fue erigida íntegramente en granito rojo traído desde las canteras de Asuán.',
      recommendedTip:
        'Recomendado: Botas de Bronce [2] contra el pisotón sísmico y Espejo Solar [5] al Cartucho del pecho.',
      skyTop: '#1A243B',
      skyBot: '#2E2216',
      darkChamber: false
    }
  ];

  /** @type {Record<string, HTMLImageElement>} */
  let scenicBgImgs = {};
  /** @type {HTMLImageElement | null} */
  let graniteTexImg = null;

  // Polvo arqueológico dorado 2.5D flotando en los haces volumétricos
  const dustMotes = Array.from({ length: 34 }, (_, i) => ({
    x: (i * 59) % W,
    y: (i * 37) % (GROUND_Y - 12),
    r: 1 + (i % 3) * 0.8,
    vx: 0.12 + (i % 4) * 0.08,
    vy: -0.18 - (i % 3) * 0.1,
    phase: i * 0.7
  }));

  let selectedNodeIdx = 0;
  /** @type {number[]} */
  let conqueredNodes = [];

  const mapWalker = {
    x: MAP_NODES[0].mapX,
    y: MAP_NODES[0].mapY,
    targetX: MAP_NODES[0].mapX,
    targetY: MAP_NODES[0].mapY,
    stepPhase: 0
  };

  const mapClouds = [
    { x: 110, y: 78, w: 74, speed: 0.22 },
    { x: 430, y: 155, w: 92, speed: 0.16 },
    { x: 610, y: 270, w: 68, speed: 0.26 }
  ];

  let cameraX = 0;

  const hero = {
    x: 90,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: true,
    walkCycle: 0,
    attackTimer: 0,
    invulnerableUntil: 0,
    scaleX: 1,
    scaleY: 1
  };

  const keys = { left: false, right: false };

  /** @type {Array<{ x: number; y: number; w: number }>} */
  let platforms = [];
  /** @type {Array<{ x: number; y: number; taken: boolean; bob: number }>} */
  let coins = [];
  /** @type {Array<{ id: number; x: number; y: number; minX: number; maxX: number; vx: number; hp: number; maxHp: number; hurtTimer: number; stepPhase: number; dead: boolean }>} */
  let mummies = [];
  /** @type {Array<{ x: number; y: number; vx: number; kind: 'flame' | 'beam'; life: number }>} */
  let projectiles = [];
  /** @type {Array<{ x: number; y: number; vx: number; radius: number; alpha: number }>} */
  let shockwaves = [];
  /** @type {Array<{ x: number; y: number; vy: number; text: string; color: string; alpha: number }>} */
  let floatingTexts = [];

  const boss = {
    x: 1390,
    y: GROUND_Y,
    w: 84,
    h: 138,
    hp: 12,
    maxHp: 12,
    awake: false,
    slamTimer: 110,
    armRaiseFrames: 0,
    hurtTimer: 0,
    defeated: false
  };

  $: activeNode = MAP_NODES[selectedNodeIdx] || MAP_NODES[0];
  $: formattedScore = String(Math.floor(score)).padStart(5, '0');
  $: formattedHiScore = String(Math.floor(hiScore)).padStart(5, '0');

  function resetMovementKeys() {
    keys.left = false;
    keys.right = false;
  }

  function loadStorage() {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(HISCORE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.hiScore === 'number') hiScore = parsed.hiScore;
      if (Array.isArray(parsed.conqueredNodes)) conqueredNodes = parsed.conqueredNodes;
    } catch {
      // Ignorar
    }
  }

  function saveStorage() {
    if (score > hiScore) hiScore = Math.floor(score);
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(
        HISCORE_KEY,
        JSON.stringify({
          hiScore,
          conqueredNodes
        })
      );
    } catch {
      // Ignorar
    }
  }

  function selectMapNode(idx) {
    const clamped = Math.max(0, Math.min(MAP_NODES.length - 1, idx));
    selectedNodeIdx = clamped;
    mapWalker.targetX = MAP_NODES[clamped].mapX;
    mapWalker.targetY = MAP_NODES[clamped].mapY;
    playTriviaSound('click');
  }

  function equipBoots(bootId) {
    equippedBoots = bootId;
    playTriviaSound('click');
    if (viewMode === 'stage') {
      floatingTexts.push({
        x: hero.x,
        y: hero.y - 58,
        vy: -1,
        text: bootId === 'sandals' ? '🩴 SANDALIAS ÁGILES' : '🥾 BOTAS DE BRONCE',
        color: '#E5C158',
        alpha: 1
      });
    }
  }

  function equipTool(toolId) {
    equippedTool = toolId;
    playTriviaSound('click');
    if (viewMode === 'stage') {
      const labelMap = {
        khopesh: '⚔️ KHOPESH DE BRONCE',
        torch: '🔥 ANTORCHA SAGRADA',
        mirror: '☀️ ESPEJO SOLAR'
      };
      floatingTexts.push({
        x: hero.x,
        y: hero.y - 58,
        vy: -1,
        text: labelMap[toolId] || '',
        color: '#F4E4C1',
        alpha: 1
      });
    }
  }

  function enterSelectedMonument() {
    resetMovementKeys();
    playTriviaSound('flip');
    if (lives <= 0) lives = MAX_LIVES;
    stageStatus = 'playing';
    cameraX = 0;

    hero.x = 85;
    hero.y = GROUND_Y;
    hero.vx = 0;
    hero.vy = 0;
    hero.facing = 1;
    hero.onGround = true;
    hero.attackTimer = 0;
    hero.invulnerableUntil = 0;

    platforms = [
      { x: 240, y: 278, w: 120 },
      { x: 470, y: 245, w: 130 },
      { x: 730, y: 275, w: 125 },
      { x: 990, y: 245, w: 135 },
      { x: 1185, y: 268, w: 110 }
    ];

    coins = [
      { x: 280, y: 242, taken: false, bob: 0 },
      { x: 320, y: 242, taken: false, bob: 1 },
      { x: 515, y: 210, taken: false, bob: 2 },
      { x: 555, y: 210, taken: false, bob: 3 },
      { x: 775, y: 240, taken: false, bob: 4 },
      { x: 1035, y: 210, taken: false, bob: 5 },
      { x: 1225, y: 232, taken: false, bob: 6 }
    ];

    const baseHp = 3 + selectedNodeIdx;
    mummies = [
      {
        id: 1,
        x: 370,
        y: GROUND_Y,
        minX: 250,
        maxX: 520,
        vx: 1.15,
        hp: baseHp,
        maxHp: baseHp,
        hurtTimer: 0,
        stepPhase: 0,
        dead: false
      },
      {
        id: 2,
        x: 710,
        y: GROUND_Y,
        minX: 580,
        maxX: 860,
        vx: -1.25,
        hp: baseHp,
        maxHp: baseHp,
        hurtTimer: 0,
        stepPhase: 1.4,
        dead: false
      },
      {
        id: 3,
        x: 1040,
        y: GROUND_Y,
        minX: 910,
        maxX: 1160,
        vx: 1.3,
        hp: baseHp + 1,
        maxHp: baseHp + 1,
        hurtTimer: 0,
        stepPhase: 2.8,
        dead: false
      }
    ];

    boss.x = 1390;
    boss.y = GROUND_Y;
    boss.maxHp = 10 + selectedNodeIdx * 4;
    boss.hp = boss.maxHp;
    boss.awake = false;
    boss.slamTimer = 95;
    boss.armRaiseFrames = 0;
    boss.hurtTimer = 0;
    boss.defeated = false;

    projectiles = [];
    shockwaves = [];
    floatingTexts = [];
    viewMode = 'stage';
  }

  function returnToOverworld() {
    resetMovementKeys();
    playTriviaSound('flip');
    viewMode = 'overworld';
  }

  function triggerJump() {
    if (viewMode === 'overworld') {
      enterSelectedMonument();
      return;
    }
    if (stageStatus !== 'playing') return;

    if (hero.onGround) {
      hero.vy = equippedBoots === 'sandals' ? -10.4 : -8.5;
      hero.onGround = false;
      hero.scaleX = 0.84;
      hero.scaleY = 1.2;
      playTriviaSound('click');
    }
  }

  function triggerAttack() {
    if (viewMode !== 'stage' || stageStatus !== 'playing') return;
    if (hero.attackTimer > 0) return;

    hero.attackTimer = 18;
    playTriviaSound('click');

    if (equippedTool === 'torch') {
      projectiles.push({
        x: hero.x + hero.facing * 24,
        y: hero.y - 30,
        vx: hero.facing * 5.8,
        kind: 'flame',
        life: 24
      });
    } else if (equippedTool === 'mirror') {
      projectiles.push({
        x: hero.x + hero.facing * 24,
        y: hero.y - 34,
        vx: hero.facing * 9.2,
        kind: 'beam',
        life: 44
      });
    } else {
      const reachX = hero.x + hero.facing * 38;
      const reachY = hero.y - 28;

      mummies.forEach((mm) => {
        if (!mm.dead && Math.abs(reachX - mm.x) < 38 && Math.abs(reachY - (mm.y - 28)) < 36) {
          damageMummy(mm, 2, '⚔️ -2');
        }
      });

      const cartoucheX = boss.x - 18;
      const cartoucheY = boss.y - 78;
      if (!boss.defeated && Math.abs(reachX - cartoucheX) < 46 && Math.abs(reachY - cartoucheY) < 46) {
        damageBoss(2, '⚔️ CARTUCHO -2');
      }
    }
  }

  function damageMummy(mm, dmg, label) {
    mm.hp -= dmg;
    mm.hurtTimer = 10;
    playTriviaSound('hint');
    floatingTexts.push({
      x: mm.x,
      y: mm.y - 58,
      vy: -1.1,
      text: label,
      color: dmg >= 3 ? '#E5C158' : '#F5F0E6',
      alpha: 1
    });

    if (mm.hp <= 0) {
      mm.dead = true;
      score += 200;
      saveStorage();
      playTriviaSound('correct');
      floatingTexts.push({
        x: mm.x,
        y: mm.y - 72,
        vy: -1.3,
        text: '+200 PTS · MOMIA PURIFICADA',
        color: '#A3D9A5',
        alpha: 1
      });
    }
  }

  function damageBoss(dmg, label) {
    boss.awake = true;
    boss.hp = Math.max(0, boss.hp - dmg);
    boss.hurtTimer = 12;
    score += 50;
    playTriviaSound('hint');
    floatingTexts.push({
      x: boss.x - 10,
      y: boss.y - 115,
      vy: -1.2,
      text: label,
      color: '#E5C158',
      alpha: 1
    });

    if (boss.hp <= 0 && !boss.defeated) {
      boss.defeated = true;
      resetMovementKeys();
      score += 800;
      if (!conqueredNodes.includes(selectedNodeIdx)) {
        conqueredNodes = [...conqueredNodes, selectedNodeIdx];
      }
      saveStorage();
      playTriviaSound('fanfare');
      stageStatus = 'stageclear';

      if (
        typeof window !== 'undefined' &&
        !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        confetti({
          particleCount: 70,
          spread: 70,
          origin: { y: 0.55 },
          colors: ['#E5C158', '#F4E4C1', '#A3D9A5']
        });
      }
    }
  }

  function hurtHero(now, knockbackX, reason) {
    if (now < hero.invulnerableUntil || stageStatus !== 'playing') return;
    lives = Math.max(0, lives - 1);
    hero.invulnerableUntil = now + 1500;
    hero.vy = -5.4;
    hero.vx = knockbackX;
    hero.onGround = false;
    playTriviaSound('wrong');

    floatingTexts.push({
      x: hero.x,
      y: hero.y - 54,
      vy: -1.1,
      text: `✕ ${reason}`,
      color: '#F2B8B5',
      alpha: 1
    });

    if (lives <= 0) {
      resetMovementKeys();
      saveStorage();
      stageStatus = 'gameover';
    }
  }

  function updateOverworld() {
    mapClouds.forEach((cl) => {
      cl.x = (cl.x + cl.speed) % (W + 100);
    });

    const dx = mapWalker.targetX - mapWalker.x;
    const dy = mapWalker.targetY - mapWalker.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 2.5) {
      mapWalker.x += dx * 0.085;
      mapWalker.y += dy * 0.085;
      mapWalker.stepPhase += 0.25;
    } else {
      mapWalker.x = mapWalker.targetX;
      mapWalker.y = mapWalker.targetY;
    }
  }

  function updateStage(now) {
    if (stageStatus !== 'playing') return;

    hero.scaleX += (1 - hero.scaleX) * 0.22;
    hero.scaleY += (1 - hero.scaleY) * 0.22;
    if (hero.attackTimer > 0) hero.attackTimer -= 1;

    const moveSpeed = equippedBoots === 'sandals' ? 3.9 : 2.65;
    if (keys.left) {
      hero.vx = -moveSpeed;
      hero.facing = -1;
      hero.walkCycle += 0.26;
    } else if (keys.right) {
      hero.vx = moveSpeed;
      hero.facing = 1;
      hero.walkCycle += 0.26;
    } else {
      hero.vx *= 0.72;
      if (Math.abs(hero.vx) < 0.15) hero.vx = 0;
    }

    hero.x = Math.max(36, Math.min(STAGE_LENGTH - 60, hero.x + hero.vx));

    const prevY = hero.y;
    hero.vy += 0.48;
    hero.y += hero.vy;
    hero.onGround = false;

    if (hero.vy >= 0) {
      for (const plat of platforms) {
        if (
          hero.x >= plat.x - 10 &&
          hero.x <= plat.x + plat.w + 10 &&
          prevY <= plat.y + 6 &&
          hero.y >= plat.y
        ) {
          hero.y = plat.y;
          hero.vy = 0;
          hero.onGround = true;
          break;
        }
      }
    }

    if (hero.y >= GROUND_Y) {
      hero.y = GROUND_Y;
      hero.vy = 0;
      hero.onGround = true;
    }

    const targetCam = Math.max(0, Math.min(STAGE_LENGTH - W, hero.x - W * 0.36));
    cameraX += (targetCam - cameraX) * 0.14;

    coins.forEach((cn) => {
      cn.bob += 0.08;
      if (!cn.taken && Math.hypot(hero.x - cn.x, (hero.y - 24) - cn.y) < 26) {
        cn.taken = true;
        score += 50;
        saveStorage();
        playTriviaSound('hint');
        floatingTexts.push({
          x: cn.x,
          y: cn.y - 10,
          vy: -1.1,
          text: '☥ +50 PTS',
          color: '#E5C158',
          alpha: 1
        });
      }
    });

    projectiles.forEach((pr) => {
      pr.x += pr.vx;
      pr.life -= 1;

      mummies.forEach((mm) => {
        if (!mm.dead && pr.life > 0 && Math.abs(pr.x - mm.x) < 24 && Math.abs(pr.y - (mm.y - 28)) < 32) {
          pr.life = 0;
          const dmg = pr.kind === 'flame' ? 3 : 1;
          damageMummy(mm, dmg, pr.kind === 'flame' ? '🔥 FUEGO SAGRADO -3' : '☀️ -1');
        }
      });

      const cartoucheX = boss.x - 18;
      const cartoucheY = boss.y - 78;
      if (
        !boss.defeated &&
        pr.life > 0 &&
        Math.abs(pr.x - cartoucheX) < 36 &&
        Math.abs(pr.y - cartoucheY) < 42
      ) {
        pr.life = 0;
        const dmg = pr.kind === 'beam' ? 3 : 1;
        damageBoss(dmg, pr.kind === 'beam' ? '☀️ RAYO AL CARTUCHO -3' : '🔥 -1');
      }
    });
    projectiles = projectiles.filter((pr) => pr.life > 0);

    mummies.forEach((mm) => {
      if (mm.dead) return;
      if (mm.hurtTimer > 0) mm.hurtTimer -= 1;
      mm.x += mm.vx;
      mm.stepPhase += 0.14;
      if (mm.x <= mm.minX || mm.x >= mm.maxX) mm.vx *= -1;

      if (Math.abs(hero.x - mm.x) < 22 && Math.abs((hero.y - 24) - (mm.y - 24)) < 26) {
        hurtHero(now, hero.x < mm.x ? -4 : 4, 'MOMIA SACERDOTAL');
      }
    });

    if (!boss.defeated) {
      if (boss.hurtTimer > 0) boss.hurtTimer -= 1;
      if (Math.abs(hero.x - boss.x) < 340) {
        boss.awake = true;
      }

      if (boss.awake) {
        boss.slamTimer -= 1;
        if (boss.slamTimer === 30) {
          boss.armRaiseFrames = 30;
        }
        if (boss.armRaiseFrames > 0) boss.armRaiseFrames -= 1;

        if (boss.slamTimer <= 0) {
          boss.slamTimer = Math.max(85, 130 - selectedNodeIdx * 15);
          playTriviaSound('wrong');
          shockwaves.push({
            x: boss.x - 36,
            y: GROUND_Y,
            vx: -4.6,
            radius: 18,
            alpha: 1
          });
          floatingTexts.push({
            x: boss.x - 20,
            y: boss.y - 142,
            vy: -0.9,
            text: '💥 ¡ONDA SÍSMICA DEL COLOSO!',
            color: '#F2B8B5',
            alpha: 1
          });
        }

        if (Math.abs(hero.x - boss.x) < 36 && hero.y > boss.y - 115) {
          hurtHero(now, -5.5, 'COLOSO DE GRANITO');
        }
      }
    }

    shockwaves.forEach((sw) => {
      sw.x += sw.vx;
      sw.radius += 0.25;
      sw.alpha -= 0.012;

      if (Math.abs(hero.x - sw.x) < 22 && hero.y >= GROUND_Y - 16) {
        if (equippedBoots === 'bronze_boots') {
          sw.alpha = 0;
          playTriviaSound('click');
          floatingTexts.push({
            x: hero.x,
            y: hero.y - 52,
            vy: -1.1,
            text: '🥾 ¡ONDA RESISTIDA CON BOTAS DE BRONCE!',
            color: '#A3D9A5',
            alpha: 1
          });
        } else {
          sw.alpha = 0;
          hurtHero(now, -7.2, 'ONDA SÍSMICA (Equipa Botas de Bronce [2])');
        }
      }
    });
    shockwaves = shockwaves.filter((sw) => sw.alpha > 0 && sw.x > cameraX - 50);

    floatingTexts.forEach((ft) => {
      ft.y += ft.vy;
      ft.alpha -= 0.022;
    });
    floatingTexts = floatingTexts.filter((ft) => ft.alpha > 0);
  }

  function drawOverworldMap() {
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#161410');
    bgGrad.addColorStop(0.55, '#211B13');
    bgGrad.addColorStop(1, '#12100D');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(229, 193, 88, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 60; x < W; x += 65) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 55; y < H; y += 65) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(640, H);
    ctx.bezierCurveTo(590, 290, 690, 170, 635, 0);
    ctx.strokeStyle = 'rgba(104, 163, 87, 0.22)';
    ctx.lineWidth = 54;
    ctx.stroke();

    ctx.strokeStyle = '#183C52';
    ctx.lineWidth = 30;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(130, 205, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = '#E5C158';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(MAP_NODES[0].mapX, MAP_NODES[0].mapY);
    ctx.quadraticCurveTo(260, 250, MAP_NODES[1].mapX, MAP_NODES[1].mapY);
    ctx.quadraticCurveTo(435, 155, MAP_NODES[2].mapX, MAP_NODES[2].mapY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    MAP_NODES.forEach((nd, idx) => {
      const isSelected = idx === selectedNodeIdx;
      const isDone = conqueredNodes.includes(idx);
      const nx = nd.mapX;
      const ny = nd.mapY;

      ctx.save();

      if (isSelected) {
        const pulse = 36 + Math.sin(tick * 2.5) * 4;
        ctx.beginPath();
        ctx.arc(nx, ny - 10, pulse, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(229, 193, 88, 0.16)';
        ctx.fill();
        ctx.strokeStyle = '#E5C158';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.ellipse(nx + 6, ny + 8, 34, 11, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fill();

      ctx.strokeStyle = '#1A140E';
      ctx.lineWidth = 2;
      if (nd.pyramidKind === 'step') {
        for (let s = 0; s < 4; s++) {
          const w = 52 - s * 11;
          const h = 9;
          ctx.fillStyle = s % 2 === 0 ? '#D9B166' : '#B88D42';
          ctx.fillRect(nx - w * 0.5, ny - s * 8 - h, w, h);
          ctx.strokeRect(nx - w * 0.5, ny - s * 8 - h, w, h);
        }
      } else if (nd.pyramidKind === 'bent') {
        ctx.fillStyle = '#E0B86E';
        ctx.beginPath();
        ctx.moveTo(nx - 30, ny);
        ctx.lineTo(nx - 18, ny - 20);
        ctx.lineTo(nx, ny - 36);
        ctx.lineTo(nx + 18, ny - 20);
        ctx.lineTo(nx + 30, ny);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = '#E5C158';
        ctx.beginPath();
        ctx.moveTo(nx - 36, ny);
        ctx.lineTo(nx, ny - 46);
        ctx.lineTo(nx + 36, ny);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = isSelected ? '#E5C158' : '#181A20';
      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(nx - 66, ny + 14, 132, 22, 11);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = isSelected ? '#121212' : '#F5F0E6';
      ctx.fillText(
        `${isDone ? '✓ ' : ''}0${idx + 1} · ${nd.name.split(' ').slice(-1)[0].toUpperCase()}`,
        nx,
        ny + 28
      );

      ctx.restore();
    });

    draw90sHeroSprite(mapWalker.x - 28, mapWalker.y - 4, 0.72, 1, mapWalker.stepPhase, false);

    mapClouds.forEach((cl) => {
      ctx.save();
      ctx.fillStyle = 'rgba(245, 240, 230, 0.12)';
      ctx.beginPath();
      ctx.ellipse(cl.x, cl.y, cl.w * 0.5, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(cl.x - 18, cl.y + 4, cl.w * 0.32, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
  }

  function draw90sHeroSprite(x, y, scale, facing, cycle, isAttacking) {
    const walk = Math.sin(cycle) * 5;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * facing * hero.scaleX, scale * hero.scaleY);

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const outline = '#18120B';

    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const isBronze = equippedBoots === 'bronze_boots';
    for (const side of [-1, 1]) {
      const bx = side * 6 + (side === 1 ? walk : -walk);
      const by = -4 + (side === 1 ? -Math.abs(walk) * 0.3 : 0);
      ctx.fillStyle = isBronze ? '#CD7F32' : '#E5C158';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(bx - 5, by - 8, 12, 10, 4);
      ctx.fill();
      ctx.stroke();

      if (isBronze) {
        ctx.fillStyle = '#FFF3C4';
        ctx.fillRect(bx - 2, by - 6, 4, 3);
      } else {
        ctx.fillStyle = '#FFFDF8';
        ctx.beginPath();
        ctx.moveTo(bx - 5, by - 6);
        ctx.lineTo(bx - 10, by - 11);
        ctx.lineTo(bx - 3, by - 8);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.fillStyle = '#F5F0E6';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-10, -28);
    ctx.lineTo(10, -28);
    ctx.lineTo(12, -11);
    ctx.lineTo(-12, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#E5C158';
    ctx.fillRect(-10, -19, 20, 4.5);
    ctx.fillStyle = '#2C9C91';
    ctx.fillRect(-9, -27, 18, 4);

    ctx.fillStyle = '#B8862D';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(-9, -20, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF3C4';
    ctx.beginPath();
    ctx.arc(-9, -20, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1E1A24';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(-2, -41, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F6BC92';
    ctx.beginPath();
    ctx.arc(2, -39, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(6.5, -39.5, 3.2, 4.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#18141E';
    ctx.beginPath();
    ctx.ellipse(7.3, -39.5, 2, 3.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(6.6, -41, 1.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(3.5, -44.5);
    ctx.lineTo(10.5, -43);
    ctx.stroke();

    ctx.fillStyle = '#E5C158';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.fillRect(-13, -49, 27, 5);
    ctx.strokeRect(-13, -49, 27, 5);

    const ribbonWave = Math.sin(tick * 4) * 3;
    ctx.fillStyle = '#D9483B';
    ctx.beginPath();
    ctx.moveTo(-13, -48);
    ctx.lineTo(-24, -45 + ribbonWave);
    ctx.lineTo(-22, -40 + ribbonWave);
    ctx.lineTo(-13, -44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const armAngle = isAttacking ? 0.55 : -0.15;
    ctx.save();
    ctx.translate(6, -24);
    ctx.rotate(armAngle);

    ctx.fillStyle = '#F6BC92';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(8, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (equippedTool === 'khopesh') {
      ctx.strokeStyle = '#FFF3C4';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(18, -6);
      ctx.arc(24, -12, 9, Math.PI * 0.75, -Math.PI * 0.25, true);
      ctx.stroke();

      if (isAttacking) {
        ctx.strokeStyle = 'rgba(229, 193, 88, 0.75)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(16, -6, 26, -0.9, 0.9);
        ctx.stroke();
      }
    } else if (equippedTool === 'torch') {
      ctx.fillStyle = '#8C5828';
      ctx.fillRect(8, -16, 4, 18);
      const flameR = 8 + Math.sin(tick * 6) * 2;
      const fGrad = ctx.createRadialGradient(10, -20, 2, 10, -20, flameR);
      fGrad.addColorStop(0, '#FFF8CC');
      fGrad.addColorStop(0.5, '#FF9933');
      fGrad.addColorStop(1, 'rgba(224, 58, 28, 0)');
      ctx.fillStyle = fGrad;
      ctx.beginPath();
      ctx.arc(10, -20, flameR, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#FFF3C4';
      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(13, -4, 5, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();
  }

  function drawStageView(now) {
    // CAPA PARALLAX 1 (0.18x): Fotografía Real Panorámica de Saqqara / Dahshur / Guiza
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, activeNode.skyTop);
    skyGrad.addColorStop(1, activeNode.skyBot);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    const activeBgImg = scenicBgImgs[activeNode.id];
    if (activeBgImg && activeBgImg.complete && activeBgImg.naturalWidth > 0) {
      ctx.save();
      const parallaxX = -(cameraX * 0.18);
      const imgW = W * 1.35;
      const imgH = GROUND_Y + 24;
      ctx.globalAlpha = activeNode.darkChamber ? 0.34 : 0.56;
      ctx.drawImage(activeBgImg, parallaxX, 0, imgW, imgH);

      const hazeGrad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      hazeGrad.addColorStop(0, 'rgba(16, 14, 16, 0.35)');
      hazeGrad.addColorStop(0.6, 'rgba(38, 28, 22, 0.25)');
      hazeGrad.addColorStop(1, 'rgba(22, 16, 12, 0.85)');
      ctx.fillStyle = hazeGrad;
      ctx.fillRect(0, 0, W, GROUND_Y);
      ctx.restore();
    }

    // CAPA PARALLAX 2 (0.45x): Columnata Hipóstila con Textura Real `granite_wall.png` + Sombra 2.5D
    const hasGranite = graniteTexImg && graniteTexImg.complete && graniteTexImg.naturalWidth > 0;
    ctx.save();
    for (let i = 0; i < 12; i++) {
      const colX = i * 195 - ((cameraX * 0.45) % 195);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.fillRect(colX + 36, 36, 10, GROUND_Y - 36);

      if (hasGranite) {
        ctx.save();
        ctx.globalAlpha = activeNode.darkChamber ? 0.45 : 0.62;
        const gw = graniteTexImg.naturalWidth;
        const gh = graniteTexImg.naturalHeight;
        ctx.drawImage(graniteTexImg, (i * 83) % (gw * 0.4), 0, 96, gh, colX, 36, 38, GROUND_Y - 36);
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(229, 193, 88, 0.08)';
        ctx.fillRect(colX, 36, 38, GROUND_Y - 36);
      }
      ctx.fillStyle = 'rgba(229, 193, 88, 0.28)';
      ctx.strokeStyle = 'rgba(24, 18, 11, 0.6)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(colX - 8, 34, 54, 14);
      ctx.strokeRect(colX - 8, 34, 54, 14);
    }
    ctx.restore();

    // MEJORA 4: Haces de Luz Volumétricos ("God Rays" 2D en `screen`) + Polvo Dorado
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const rayDrift = Math.sin(tick * 0.45) * 18;
    for (let r = 0; r < 4; r++) {
      const rxTop = 90 + r * 190 - ((cameraX * 0.3) % 190) + rayDrift;
      const rxBot = rxTop + 145;
      const rayGrad = ctx.createLinearGradient(rxTop, 0, rxBot, GROUND_Y);
      rayGrad.addColorStop(0, activeNode.darkChamber ? 'rgba(255, 195, 95, 0.14)' : 'rgba(255, 226, 145, 0.24)');
      rayGrad.addColorStop(0.65, 'rgba(229, 193, 88, 0.08)');
      rayGrad.addColorStop(1, 'rgba(229, 193, 88, 0)');
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(rxTop, 0);
      ctx.lineTo(rxTop + 62, 0);
      ctx.lineTo(rxBot + 95, GROUND_Y);
      ctx.lineTo(rxBot - 15, GROUND_Y);
      ctx.closePath();
      ctx.fill();
    }

    for (const m of dustMotes) {
      m.x = (m.x + m.vx + W) % W;
      m.y += m.vy;
      if (m.y < 12) m.y = GROUND_Y - 14;
      const alpha = 0.25 + Math.abs(Math.sin(tick * 1.4 + m.phase)) * 0.45;
      ctx.fillStyle = `rgba(255, 230, 145, ${alpha})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.translate(-cameraX, 0);

    const floorGrad = ctx.createLinearGradient(0, GROUND_Y, 0, H);
    floorGrad.addColorStop(0, '#D4B06A');
    floorGrad.addColorStop(0.25, '#8F6D36');
    floorGrad.addColorStop(1, '#261C0D');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, GROUND_Y, STAGE_LENGTH + 200, H - GROUND_Y);

    ctx.strokeStyle = '#18120B';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.lineTo(STAGE_LENGTH + 200, GROUND_Y);
    ctx.stroke();

    for (let bx = 0; bx < STAGE_LENGTH + 150; bx += 56) {
      ctx.strokeStyle = 'rgba(24, 18, 11, 0.45)';
      ctx.strokeRect(bx, GROUND_Y, 56, 32);
    }

    platforms.forEach((pl) => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(pl.x + 5, pl.y + 6, pl.w, 18);

      ctx.fillStyle = '#C8A25A';
      ctx.strokeStyle = '#18120B';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(pl.x, pl.y, pl.w, 18, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFF3C4';
      ctx.fillRect(pl.x + 4, pl.y + 2, pl.w - 8, 3);
    });

    coins.forEach((cn) => {
      if (cn.taken) return;
      const cy = cn.y + Math.sin(cn.bob) * 4;
      ctx.fillStyle = '#E5C158';
      ctx.strokeStyle = '#18120B';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cn.x, cy, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#18120B';
      ctx.font = 'bold 12px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('☥', cn.x, cy + 1);
    });

    mummies.forEach((mm) => {
      if (mm.dead) return;
      const mx = mm.x;
      const my = mm.y;
      const dir = mm.vx >= 0 ? 1 : -1;
      const step = Math.sin(mm.stepPhase) * 4;

      ctx.save();
      ctx.translate(mx, my);
      if (mm.hurtTimer > 0 && mm.hurtTimer % 2 === 0) {
        ctx.filter = 'brightness(2.2)';
      }

      ctx.fillStyle = '#121212';
      ctx.fillRect(-16, -64, 32, 5);
      ctx.fillStyle = '#A3D9A5';
      ctx.fillRect(-15, -63, Math.max(0, (30 * mm.hp) / mm.maxHp), 3);

      ctx.fillStyle = '#DFD5C0';
      ctx.strokeStyle = '#18120B';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-11, -34, 22, 26, 6);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, -43, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#18120B';
      ctx.fillRect(dir * 2 - 6, -46, 12, 5);
      ctx.fillStyle = '#FFE066';
      ctx.beginPath();
      ctx.arc(dir * 4 - 2, -43.5, 2, 0, Math.PI * 2);
      ctx.arc(dir * 4 + 3, -43.5, 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#CFC3AA';
      ctx.beginPath();
      ctx.roundRect(dir === 1 ? 4 : -22, -31 + step * 0.3, 18, 6, 3);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    });

    if (!boss.defeated) {
      const bx = boss.x;
      const by = boss.y;
      const raising = boss.armRaiseFrames > 0;

      ctx.save();
      ctx.translate(bx, by);
      if (boss.hurtTimer > 0 && boss.hurtTimer % 2 === 0) {
        ctx.filter = 'brightness(2)';
      }

      ctx.fillStyle = '#121212';
      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-46, -156, 92, 10);
      ctx.strokeRect(-46, -156, 92, 10);
      ctx.fillStyle = '#E5C158';
      ctx.fillRect(-44, -154, Math.max(0, (88 * boss.hp) / boss.maxHp), 6);

      ctx.fillStyle = '#594D46';
      ctx.strokeStyle = '#18120B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-34, -45, 68, 45, 6);
      ctx.fill();
      ctx.stroke();

      const granGrad = ctx.createLinearGradient(-38, -110, 38, -45);
      granGrad.addColorStop(0, '#8C7365');
      granGrad.addColorStop(0.5, '#6B574C');
      granGrad.addColorStop(1, '#3D312A');
      ctx.fillStyle = granGrad;
      ctx.beginPath();
      ctx.roundRect(-38, -108, 76, 66, 10);
      ctx.fill();
      ctx.stroke();

      const pulse = 0.65 + Math.sin(tick * 4) * 0.35;
      ctx.fillStyle = `rgba(229, 193, 88, ${pulse})`;
      ctx.strokeStyle = '#FFF3C4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-26, -92, 20, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#121212';
      ctx.font = 'bold 12px serif';
      ctx.textAlign = 'center';
      ctx.fillText('☥', -16, -74);

      ctx.fillStyle = '#7A6356';
      ctx.beginPath();
      ctx.moveTo(-30, -108);
      ctx.lineTo(-22, -138);
      ctx.lineTo(22, -138);
      ctx.lineTo(30, -108);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = boss.awake ? '#FF5E4D' : '#332B26';
      ctx.beginPath();
      ctx.arc(-11, -123, 3.5, 0, Math.PI * 2);
      ctx.arc(5, -123, 3.5, 0, Math.PI * 2);
      ctx.fill();

      const fistY = raising ? -128 : -54;
      ctx.fillStyle = '#8C7365';
      ctx.beginPath();
      ctx.roundRect(-52, fistY, 24, 24, 6);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    shockwaves.forEach((sw) => {
      ctx.save();
      ctx.strokeStyle = `rgba(242, 184, 181, ${sw.alpha})`;
      ctx.fillStyle = `rgba(229, 193, 88, ${sw.alpha * 0.35})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y - 4, sw.radius, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    projectiles.forEach((pr) => {
      ctx.save();
      if (pr.kind === 'flame') {
        const g = ctx.createRadialGradient(pr.x, pr.y, 2, pr.x, pr.y, 14);
        g.addColorStop(0, '#FFF5CC');
        g.addColorStop(0.5, '#FF7722');
        g.addColorStop(1, 'rgba(220, 40, 10, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, 14, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = '#FFF6D6';
        ctx.shadowColor = '#E5C158';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(pr.x - 16, pr.y);
        ctx.lineTo(pr.x + 16, pr.y);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      ctx.restore();
    });

    const isInv = now < hero.invulnerableUntil;
    if (!isInv || Math.floor(now / 80) % 2 !== 0) {
      draw90sHeroSprite(
        hero.x,
        hero.y,
        1,
        hero.facing,
        hero.walkCycle,
        hero.attackTimer > 0
      );
    }

    floatingTexts.forEach((ft) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.alpha);
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    });

    ctx.restore();

    if (activeNode.darkChamber) {
      const screenHeroX = hero.x - cameraX;
      const screenHeroY = hero.y - 28;
      const lightRadius = equippedTool === 'torch' ? 260 : 115;
      const darkGrad = ctx.createRadialGradient(
        screenHeroX,
        screenHeroY,
        35,
        screenHeroX,
        screenHeroY,
        lightRadius
      );
      darkGrad.addColorStop(0, 'rgba(18, 18, 18, 0)');
      darkGrad.addColorStop(0.7, 'rgba(14, 14, 18, 0.65)');
      darkGrad.addColorStop(1, 'rgba(10, 10, 14, 0.92)');
      ctx.fillStyle = darkGrad;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function loop(now) {
    tick += 0.04;
    if (viewMode === 'overworld') {
      updateOverworld();
      if (ctx) drawOverworldMap();
    } else {
      updateStage(now);
      if (ctx) drawStageView(now);
    }
    rafId = requestAnimationFrame(loop);
  }

  function enterFullBleed() {
    isFullBleed = true;
    if (stageContainerEl && typeof stageContainerEl.requestFullscreen === 'function') {
      stageContainerEl.requestFullscreen().catch(() => {});
    }
  }

  function exitFullBleed() {
    isFullBleed = false;
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }

  function handleFullscreenChange() {
    if (typeof document !== 'undefined' && !document.fullscreenElement) {
      isFullBleed = false;
    }
  }

  function handleCanvasClick(e) {
    if (viewMode !== 'overworld' || !canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * W;
    const clickY = ((e.clientY - rect.top) / rect.height) * H;

    MAP_NODES.forEach((nd, idx) => {
      if (Math.hypot(clickX - nd.mapX, clickY - nd.mapY) < 48) {
        selectMapNode(idx);
      }
    });
  }

  function handleKeyDown(e) {
    if (e.code === 'Escape' && isFullBleed) {
      e.preventDefault();
      exitFullBleed();
      return;
    }

    if (e.code === 'Digit1') equipBoots('sandals');
    else if (e.code === 'Digit2') equipBoots('bronze_boots');
    else if (e.code === 'Digit3') equipTool('khopesh');
    else if (e.code === 'Digit4') equipTool('torch');
    else if (e.code === 'Digit5') equipTool('mirror');

    if (viewMode === 'overworld') {
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        selectMapNode(selectedNodeIdx + 1);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        selectMapNode(selectedNodeIdx - 1);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) enterSelectedMonument();
      }
      return;
    }

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true;
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true;
    else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (!e.repeat) triggerJump();
    } else if (e.code === 'KeyJ' || e.code === 'KeyZ' || e.code === 'KeyF' || e.code === 'Enter') {
      e.preventDefault();
      if (!e.repeat) triggerAttack();
    }
  }

  function handleKeyUp(e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  }

  function preloadScenicParallaxAssets() {
    if (typeof window === 'undefined') return;
    MAP_NODES.forEach((nd) => {
      const img = new Image();
      img.src = nd.scenicBg;
      scenicBgImgs[nd.id] = img;
    });
    graniteTexImg = new Image();
    graniteTexImg.src = 'https://storage.thegreatpuzzleproject.com/vault-media/1795304733374-718d581c.webp';
  }

  onMount(() => {
    isMuted = hydrateTriviaSoundMute();
    loadStorage();
    preloadScenicParallaxAssets();
    if (canvasEl) {
      ctx = canvasEl.getContext('2d');
      rafId = requestAnimationFrame(loop);
    }
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', resetMovementKeys);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
  });

  onDestroy(() => {
    if (rafId) cancelAnimationFrame(rafId);
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', resetMovementKeys);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }
  });
</script>

<div
  bind:this={stageContainerEl}
  class={isFullBleed
    ? 'fixed inset-0 z-50 w-screen h-screen bg-[#0D0E12] overflow-y-auto p-4 sm:p-5 flex flex-col items-center justify-center'
    : 'w-full'}
>
  {#if isFullBleed}
    <button
      type="button"
      on:click={exitFullBleed}
      class="fixed top-4 right-4 z-50 px-4 py-2 rounded-full bg-[#121212]/90 hover:bg-[#E5C158] border border-[#E5C158]/60 text-xs font-mono font-bold text-[#E5C158] hover:text-[#121212] backdrop-blur-md cursor-pointer transition shadow-2xl"
    >
      ✕ Salir de Pantalla Completa [ESC]
    </button>
  {/if}

  <section class="w-full {isFullBleed ? 'max-w-4xl' : 'max-w-190'} mx-auto flex flex-col items-center gap-3.5 select-none">
    <!-- HUD SUPERIOR + GADGET FULL BLEED -->
    <div
      class="w-full rounded-[22px] bg-[#181A20] border border-[#E5C158]/25 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg"
    >
      <div class="flex items-center gap-2.5">
        <span class="text-2xl">🗡️</span>
        <div>
          <div class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#E5C158]">
            Wonder Boy V2.0 · {viewMode === 'overworld' ? 'Mapa Aéreo del Nilo' : activeNode.name}
          </div>
          <h1 class="text-lg sm:text-xl font-serif font-bold text-[#F5F0E6] leading-none">
            Las Crónicas de Keops <span class="text-xs font-mono text-[#A3D9A5]">v2.0</span>
          </h1>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 ml-auto">
        {#if viewMode === 'stage'}
          <button
            type="button"
            on:click={returnToOverworld}
            class="px-3.5 py-1.5 rounded-full bg-[#22252E] hover:bg-[#E5C158] text-[#E5C158] hover:text-[#121212] border border-[#E5C158]/40 text-xs font-mono font-bold cursor-pointer transition"
          >
            🗺️ Volver al Mapa Aéreo
          </button>
        {/if}

        <div class="text-right px-1">
          <div class="text-[10px] font-mono uppercase tracking-widest text-[#C9C5B8]/70">
            HI {formattedHiScore}
          </div>
          <div class="text-2xl font-mono font-extrabold tabular-nums text-[#E5C158]">
            {formattedScore}
          </div>
        </div>

        <button
          type="button"
          on:click={() => (isMuted = toggleTriviaMuted())}
          class="px-2.5 py-1.5 rounded-full bg-[#121212] border border-white/10 text-xs font-mono text-[#F5F0E6] cursor-pointer"
        >
          {isMuted ? '🔇' : '🔊'}
        </button>

        <button
          type="button"
          on:click={() => (isFullBleed ? exitFullBleed() : enterFullBleed())}
          class="px-3 py-1.5 rounded-full bg-[#E5C158]/15 hover:bg-[#E5C158] border border-[#E5C158]/45 text-xs font-mono font-bold text-[#E5C158] hover:text-[#121212] cursor-pointer transition"
        >
          {isFullBleed ? '✕ Salir' : '⛶ Pantalla Completa'}
        </button>
      </div>
    </div>

    <!-- LIENZO HTML5 CANVAS (760×430px) + PREVIEW -->
    <div
      class="relative w-full rounded-[26px] overflow-hidden bg-[#121212] border-2 border-[#E5C158]/35 shadow-[0_22px_60px_rgba(0,0,0,0.75)]"
    >
      <canvas
        bind:this={canvasEl}
        width={W}
        height={H}
        on:click={handleCanvasClick}
        class="w-full h-auto block {viewMode === 'overworld' ? 'cursor-pointer' : ''}"
      ></canvas>

      {#if viewMode === 'overworld'}
        <div
          class="w-full sm:w-84 sm:absolute sm:top-4 sm:left-4 bg-[#181A20]/94 backdrop-blur-md border border-[#E5C158]/40 rounded-2xl p-4 flex flex-col gap-2.5 shadow-2xl"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="px-2.5 py-0.5 rounded-full bg-[#E5C158]/20 text-[#E5C158] text-[10px] font-mono font-bold">
              NODO 0{selectedNodeIdx + 1} / 03 · {activeNode.coords.split(' ')[0]}
            </span>
            {#if conqueredNodes.includes(selectedNodeIdx)}
              <span class="text-[11px] font-mono font-bold text-[#A3D9A5]">✓ Conquistado</span>
            {/if}
          </div>

          <div>
            <h2 class="text-lg font-serif font-bold text-[#F5F0E6] leading-snug">
              {activeNode.name}
            </h2>
            <div class="text-[11px] font-mono text-[#E5C158]">{activeNode.region}</div>
          </div>

          <p class="text-xs text-[#E5E2DC]/90 leading-relaxed">
            {activeNode.historicalFact}
          </p>

          <div class="rounded-xl bg-[#121212] border border-white/8 p-2.5 text-[11px] font-mono space-y-1">
            <div class="text-[#F2B8B5]">👹 <strong>Jefe:</strong> {activeNode.bossName}</div>
            <div class="text-[#A3D9A5]">💡 {activeNode.recommendedTip}</div>
          </div>

          <div class="flex items-center justify-between gap-2 pt-1">
            <div class="flex items-center gap-1">
              {#each MAP_NODES as nd, idx}
                <button
                  type="button"
                  on:click={() => selectMapNode(idx)}
                  class="px-2.5 py-1 rounded-full text-xs font-mono cursor-pointer transition {selectedNodeIdx ===
                  idx
                    ? 'bg-[#E5C158] text-[#121212] font-bold'
                    : 'bg-[#22252E] text-[#C9C5B8] hover:text-white'}"
                >
                  0{idx + 1}
                </button>
              {/each}
            </div>

            <button
              type="button"
              on:click={enterSelectedMonument}
              class="px-4 py-2 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-xs font-mono font-extrabold cursor-pointer transition shadow-md"
            >
              ⚔️ Explorar Monumento →
            </button>
          </div>
        </div>
      {/if}

      {#if viewMode === 'stage' && stageStatus === 'stageclear'}
        <div
          class="absolute inset-0 bg-[#121212]/88 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3.5"
        >
          <span
            class="px-3.5 py-1 rounded-full bg-[#A3D9A5]/20 border border-[#A3D9A5] text-[#A3D9A5] text-xs font-mono font-bold uppercase tracking-widest"
          >
            🏆 ¡COLOSO DERROTADO! · {activeNode.name.toUpperCase()}
          </span>
          <h2 class="text-2xl sm:text-3xl font-serif font-bold text-[#F5F0E6]">
            SCORE: <span class="text-[#E5C158] font-mono">{formattedScore}</span>
          </h2>
          <div class="flex flex-wrap items-center justify-center gap-3 mt-1">
            {#if selectedNodeIdx < MAP_NODES.length - 1}
              <button
                type="button"
                on:click={() => {
                  selectMapNode(selectedNodeIdx + 1);
                  returnToOverworld();
                }}
                class="px-6 py-2.5 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-xs sm:text-sm font-mono font-extrabold cursor-pointer shadow-lg"
              >
                🗺️ Viajar a la Siguiente Pirámide →
              </button>
            {:else}
              <button
                type="button"
                on:click={returnToOverworld}
                class="px-6 py-2.5 rounded-full bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] text-xs sm:text-sm font-mono font-extrabold cursor-pointer shadow-lg"
              >
                🗺️ Volver al Mapa Aéreo (¡3/3 Pirámides!)
              </button>
            {/if}
          </div>
        </div>
      {/if}

      {#if viewMode === 'stage' && stageStatus === 'gameover'}
        <div
          class="absolute inset-0 bg-[#121212]/90 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3.5"
        >
          <span
            class="px-3.5 py-1 rounded-full bg-[#F2B8B5]/15 border border-[#F2B8B5]/45 text-[#F2B8B5] text-xs font-mono font-bold uppercase tracking-widest"
          >
            CAÍDO EN EL TEMPLO · 0 ESCARABAJOS
          </span>
          <h2 class="text-2xl font-serif font-bold text-[#F5F0E6]">
            SCORE: <span class="text-[#E5C158] font-mono">{formattedScore}</span>
          </h2>
          <div class="flex items-center gap-3">
            <button
              type="button"
              on:click={() => {
                lives = MAX_LIVES;
                enterSelectedMonument();
              }}
              class="px-6 py-2.5 rounded-full bg-[#E5C158] text-[#121212] text-xs font-mono font-extrabold cursor-pointer"
            >
              ↻ Reintentar Recinto
            </button>
            <button
              type="button"
              on:click={() => {
                lives = MAX_LIVES;
                returnToOverworld();
              }}
              class="px-5 py-2.5 rounded-full bg-[#22252E] text-[#F5F0E6] border border-[#E5C158]/35 text-xs font-mono font-semibold cursor-pointer"
            >
              🗺️ Mapa Aéreo
            </button>
          </div>
        </div>
      {/if}
    </div>

    <!-- CONTROLES TÁCTILES BLINDADOS CON pointerleave -->
    {#if viewMode === 'stage'}
      <div class="w-full flex items-center justify-between gap-2 px-1">
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            on:pointerdown|preventDefault={() => (keys.left = true)}
            on:pointerup|preventDefault={() => (keys.left = false)}
            on:pointerleave={() => (keys.left = false)}
            on:pointercancel|preventDefault={() => (keys.left = false)}
            class="px-4 py-2.5 rounded-2xl bg-[#181A20] active:bg-[#E5C158] text-[#F5F0E6] active:text-[#121212] border border-[#E5C158]/30 font-mono font-bold text-sm cursor-pointer"
          >
            ← Izq
          </button>
          <button
            type="button"
            on:pointerdown|preventDefault={() => (keys.right = true)}
            on:pointerup|preventDefault={() => (keys.right = false)}
            on:pointerleave={() => (keys.right = false)}
            on:pointercancel|preventDefault={() => (keys.right = false)}
            class="px-4 py-2.5 rounded-2xl bg-[#181A20] active:bg-[#E5C158] text-[#F5F0E6] active:text-[#121212] border border-[#E5C158]/30 font-mono font-bold text-sm cursor-pointer"
          >
            Der →
          </button>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            on:pointerdown|preventDefault={triggerJump}
            class="px-5 py-2.5 rounded-2xl bg-[#22252E] hover:bg-[#2E323E] text-[#E5C158] border border-[#E5C158]/40 font-mono font-bold text-xs cursor-pointer"
          >
            🦘 SALTAR [Espacio]
          </button>
          <button
            type="button"
            on:pointerdown|preventDefault={triggerAttack}
            class="px-5 py-2.5 rounded-2xl bg-[#E5C158] hover:bg-[#F5F0E6] text-[#121212] font-mono font-extrabold text-xs cursor-pointer shadow-md"
          >
            ⚔️ USAR TOOL [J / Enter]
          </button>
        </div>
      </div>
    {/if}

    <!-- BOX INFERIOR DE BOTITAS Y TOOLS + VIDAS -->
    <div
      class="w-full rounded-[24px] bg-[#181A20] border-2 border-[#E5C158]/35 p-4 shadow-xl flex flex-col gap-3"
    >
      <div class="grid grid-cols-1 md:grid-cols-12 gap-3.5">
        <div class="md:col-span-5 flex flex-col gap-2">
          <div class="text-[11px] font-mono uppercase tracking-widest text-[#E5C158] font-bold">
            👢 Box de Botitas (Calzado Activo · Teclas 1–2)
          </div>
          <div class="grid grid-cols-2 gap-2">
            {#each BOOTS_CATALOG as b}
              {@const active = equippedBoots === b.id}
              <button
                type="button"
                on:click={() => equipBoots(b.id)}
                class="p-2.5 rounded-2xl border text-left transition cursor-pointer flex flex-col gap-1 {active
                  ? 'bg-[#282214] border-[#E5C158] shadow-[0_0_16px_rgba(229,193,88,0.22)]'
                  : 'bg-[#121212] border-white/10 hover:border-[#E5C158]/40 opacity-75'}"
              >
                <div class="flex items-center justify-between">
                  <span class="text-xl">{b.icon}</span>
                  <span class="px-1.5 py-0.5 rounded bg-[#181A20] text-[10px] font-mono text-[#E5C158]">
                    [{b.keyHint}]
                  </span>
                </div>
                <div class="text-xs font-sans font-bold text-[#F5F0E6]">{b.name}</div>
                <div class="text-[10px] font-mono text-[#A3D9A5]">{b.stat}</div>
              </button>
            {/each}
          </div>
        </div>

        <div class="md:col-span-7 flex flex-col gap-2">
          <div class="text-[11px] font-mono uppercase tracking-widest text-[#E5C158] font-bold">
            ⚒️ Box de Tools (Herramientas · Teclas 3–5)
          </div>
          <div class="grid grid-cols-3 gap-2">
            {#each TOOLS_CATALOG as t}
              {@const active = equippedTool === t.id}
              <button
                type="button"
                on:click={() => equipTool(t.id)}
                class="p-2.5 rounded-2xl border text-left transition cursor-pointer flex flex-col gap-1 {active
                  ? 'bg-[#282214] border-[#E5C158] shadow-[0_0_16px_rgba(229,193,88,0.22)]'
                  : 'bg-[#121212] border-white/10 hover:border-[#E5C158]/40 opacity-75'}"
              >
                <div class="flex items-center justify-between">
                  <span class="text-xl">{t.icon}</span>
                  <span class="px-1.5 py-0.5 rounded bg-[#181A20] text-[10px] font-mono text-[#E5C158]">
                    [{t.keyHint}]
                  </span>
                </div>
                <div class="text-xs font-sans font-bold text-[#F5F0E6]">{t.name}</div>
                <div class="text-[10px] font-mono text-[#E5C158]">{t.stat}</div>
              </button>
            {/each}
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/10">
        <span class="text-xs font-mono text-[#C9C5B8]">
          Vidas de Fichín · Escarabajos Sagrados:
        </span>

        <div class="flex items-center gap-2.5">
          {#each Array(MAX_LIVES) as _, idx}
            {@const isAlive = idx < lives}
            <div
              class="flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all {isAlive
                ? 'bg-[#222018] border-[#E5C158]/70 shadow-[0_0_12px_rgba(229,193,88,0.25)]'
                : 'bg-[#141519] border-white/8 opacity-30 grayscale'}"
            >
              <img src="/assets/scarab_life.png" alt="Escarabajo" class="w-5 h-5 rounded-full object-contain" />
              <span class="text-[11px] font-mono font-bold text-[#E5C158]">0{idx + 1}</span>
            </div>
          {/each}
        </div>
      </div>
    </div>
  </section>
</div>
