<script>
  /**
   * src/components/trivia/WonderBoyKeopsChronicles.svelte
   * ─────────────────────────────────────────────────────────────────────────────
   * "Las Crónicas de Keops" · Wonder Boy in Monster Land / Monster World IV Egipcio
   * - Arquitectura en 2 Vistas (HTML5 Canvas 760×430px a 60 FPS):
   *   1. Vista A (Mapa Aéreo Overworld): Mapa cartográfico naif/90s del Valle del Nilo
   *      con nubes sutiles, falúas en el Nilo y ruta punteada entre 3 nodos reales:
   *      Saqqara (Zoser) -> Dahshur (Acodada) -> Guiza (Keops). El muñeco viaja con
   *      animación aérea suave de pirámide en pirámide y despliega la tarjeta Preview.
   *   2. Vista B (Nivel Lateral Acción 2D Wonder Boy): Escenario lateral con cámara
   *      seguimiento suave (1650px de largo), siluetas 90s 16-bits muy reconocibles
   *      (contorno oscuro definido, ojos anime 90s, escudo redondo, botas y arma que
   *      cambian visualmente en la mano del muñeco según lo equipado en el box inferior).
   * - Enemigos con Rigor Histórico:
   *   - Momias Sacerdotales de Saqqara/Dahshur (vulnerables x2 a la Antorcha Sagrada).
   *   - Estatuas Colosales de Granito estilo Memnón / Sekhmet (golpean el suelo creando
   *     onda sísmica que empuja salvo con Botas de Bronce, y tienen su punto débil en
   *     el Cartucho Real del pecho, ideal para el Espejo Solar o salto con Khopesh).
   * - Box Inferior Persistente (Botitas y Tools + 3 Escarabajos Dorados de Vidas).
   * ─────────────────────────────────────────────────────────────────────────────
   */
  import { onMount, onDestroy } from 'svelte';
  import confetti from 'canvas-confetti';
  import {
    hydrateTriviaSoundMute,
    playTriviaSound,
    toggleTriviaMuted
  } from '../../lib/trivia/SoundManager';

  const HISCORE_KEY = 'tgp_wonderboy_keops_hiscore_v1';
  const W = 760;
  const H = 430;
  const GROUND_Y = 362;
  const STAGE_LENGTH = 1580;
  const MAX_LIVES = 3;

  let canvasEl;
  let ctx = null;
  let rafId = null;

  /** @type {'overworld' | 'stage'} */
  let viewMode = 'overworld';
  /** @type {'playing' | 'stageclear' | 'gameover'} */
  let stageStatus = 'playing';

  let score = 0;
  let hiScore = 0;
  let lives = MAX_LIVES;
  let lastHitIndex = -1;
  let isMuted = false;
  let tick = 0;

  // ═══════════════════════════════════════════════════════════════════════════
  // EQUIPAMIENTO EN TIEMPO REAL (EL BOX INFERIOR DE BOTITAS Y TOOLS)
  // ═══════════════════════════════════════════════════════════════════════════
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
      stat: '+35% Velocidad y Salto Alto',
      desc: 'Tejidas con juncos del delta; ideales para saltar sobre momias y plataformas altas.'
    },
    {
      id: 'bronze_boots',
      keyHint: '2',
      name: 'Botas de Bronce',
      icon: '🥾',
      stat: 'Inmune a Onda Sísmica',
      desc: 'Grebas pesadas de fundición real: las ondas de choque de las Estatuas Colosales no te empujan.'
    }
  ];

  const TOOLS_CATALOG = [
    {
      id: 'khopesh',
      keyHint: '3',
      name: 'Khopesh de Bronce',
      icon: '⚔️',
      stat: 'Corte Curvo Rápido',
      desc: 'Espada-hoz del Antiguo e Imperio Nuevo para combate cuerpo a cuerpo ágil.'
    },
    {
      id: 'torch',
      keyHint: '4',
      name: 'Antorcha Sagrada',
      icon: '🔥',
      stat: 'Daño ×2 a Momias + Luz',
      desc: 'Resina de terebinto encendida: ilumina cámaras oscuras y consume vendas momificadas.'
    },
    {
      id: 'mirror',
      keyHint: '5',
      name: 'Espejo Solar de Ra',
      icon: '☀️',
      stat: 'Rayo Solar a Distancia',
      desc: 'Disco de cobre bruñido que proyecta un haz de luz directo al Cartucho Real de las estatuas.'
    }
  ];

  // ═══════════════════════════════════════════════════════════════════════════
  // VISTA A: LOS 3 NODOS HISTÓRICOS DEL MAPA AÉREO (OVERWORLD)
  // ═══════════════════════════════════════════════════════════════════════════
  const MAP_NODES = [
    {
      id: 0,
      name: 'Pirámide Escalonada de Zoser',
      region: 'Saqqara · III Dinastía (~2650 a. C.)',
      coords: '29°52′17″N 31°12′59″E',
      mapX: 210,
      mapY: 325,
      pyramidKind: 'step',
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

  let selectedNodeIdx = 0;
  /** @type {number[]} */
  let conqueredNodes = [];

  // Posición animada del muñequito viajando por el Mapa Aéreo
  const mapWalker = {
    x: MAP_NODES[0].mapX,
    y: MAP_NODES[0].mapY,
    targetX: MAP_NODES[0].mapX,
    targetY: MAP_NODES[0].mapY,
    isWalking: false,
    stepPhase: 0
  };

  // Nubes sutiles del Mapa Aéreo
  const mapClouds = [
    { x: 110, y: 78, w: 74, speed: 0.22 },
    { x: 430, y: 155, w: 92, speed: 0.16 },
    { x: 610, y: 270, w: 68, speed: 0.26 }
  ];

  // ═══════════════════════════════════════════════════════════════════════════
  // VISTA B: ESTADO DEL NIVEL LATERAL ESTILO WONDER BOY (90s 16-BIT)
  // ═══════════════════════════════════════════════════════════════════════════
  let cameraX = 0;

  // Protagonista 90s (Proporciones reconocibles estilo Wonder Boy / Monster World)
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

  const keys = { left: false, right: false, jump: false };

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

  // Jefe al final del nivel: Estatua Colosal de Granito (Estilo Memnón / Sekhmet)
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
    floatingTexts.push({
      x: hero.x,
      y: hero.y - 58,
      vy: -1,
      text: bootId === 'sandals' ? '🩴 SANDALIAS ÁGILES' : '🥾 BOTAS DE BRONCE',
      color: '#E5C158',
      alpha: 1
    });
  }

  function equipTool(toolId) {
    equippedTool = toolId;
    playTriviaSound('click');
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

  function enterSelectedMonument() {
    playTriviaSound('flip');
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

    // Plataformas de piedra caliza a lo largo del recinto lateral
    platforms = [
      { x: 240, y: 278, w: 120 },
      { x: 470, y: 245, w: 130 },
      { x: 730, y: 275, w: 125 },
      { x: 990, y: 245, w: 135 },
      { x: 1185, y: 268, w: 110 }
    ];

    // Monedas / Ankhs Dorados flotantes estilo Wonder Boy
    coins = [
      { x: 280, y: 242, taken: false, bob: 0 },
      { x: 320, y: 242, taken: false, bob: 1 },
      { x: 515, y: 210, taken: false, bob: 2 },
      { x: 555, y: 210, taken: false, bob: 3 },
      { x: 775, y: 240, taken: false, bob: 4 },
      { x: 1035, y: 210, taken: false, bob: 5 },
      { x: 1225, y: 232, taken: false, bob: 6 }
    ];

    // Momias Sacerdotales patrullando el templo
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

    // Configurar Jefe Colosal de Granito al final del recinto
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
      // Las Sandalias de Papiro saltan más alto que las Botas de Bronce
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
      // Antorcha Sagrada lanza una llamarada corta (Daño x2 a momias)
      projectiles.push({
        x: hero.x + hero.facing * 24,
        y: hero.y - 30,
        vx: hero.facing * 5.8,
        kind: 'flame',
        life: 24
      });
    } else if (equippedTool === 'mirror') {
      // Espejo Solar dispara un haz de luz rápido a larga distancia (ideal para el Cartucho del Coloso)
      projectiles.push({
        x: hero.x + hero.facing * 24,
        y: hero.y - 34,
        vx: hero.facing * 9.2,
        kind: 'beam',
        life: 44
      });
    } else {
      // Khopesh de Bronce: corte curvo cuerpo a cuerpo inmediato
      const reachX = hero.x + hero.facing * 38;
      const reachY = hero.y - 28;

      mummies.forEach((mm) => {
        if (!mm.dead && Math.abs(reachX - mm.x) < 38 && Math.abs(reachY - (mm.y - 28)) < 36) {
          damageMummy(mm, 2, '⚔️ -2');
        }
      });

      // Golpear el Cartucho del pecho de la Estatua Colosal (requiere saltar o acercarse)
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
    if (now < hero.invulnerableUntil) return;
    lives = Math.max(0, lives - 1);
    lastHitIndex = lives;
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
      mapWalker.isWalking = true;
      mapWalker.x += dx * 0.085;
      mapWalker.y += dy * 0.085;
      mapWalker.stepPhase += 0.25;
    } else {
      mapWalker.x = mapWalker.targetX;
      mapWalker.y = mapWalker.targetY;
      mapWalker.isWalking = false;
    }
  }

  function updateStage(now) {
    if (stageStatus !== 'playing') return;

    hero.scaleX += (1 - hero.scaleX) * 0.22;
    hero.scaleY += (1 - hero.scaleY) * 0.22;
    if (hero.attackTimer > 0) hero.attackTimer -= 1;

    // Velocidad según Botitas equipadas (Sandalias = rápidas, Botas de Bronce = pesadas)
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

    // Gravedad y colisión con plataformas / suelo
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

    // Cámara suave estilo Wonder Boy
    const targetCam = Math.max(0, Math.min(STAGE_LENGTH - W, hero.x - W * 0.36));
    cameraX += (targetCam - cameraX) * 0.14;

    // Monedas / Ankhs Dorados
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

    // Proyectiles de Herramientas (Llama de Antorcha y Rayo de Espejo Solar)
    projectiles.forEach((pr) => {
      pr.x += pr.vx;
      pr.life -= 1;

      // Impacto contra Momias Sacerdotales
      mummies.forEach((mm) => {
        if (!mm.dead && pr.life > 0 && Math.abs(pr.x - mm.x) < 24 && Math.abs(pr.y - (mm.y - 28)) < 32) {
          pr.life = 0;
          const dmg = pr.kind === 'flame' ? 3 : 1; // Antorcha hace daño x2/x3 a Momias
          damageMummy(mm, dmg, pr.kind === 'flame' ? '🔥 FUEGO SAGRADO -3' : '☀️ -1');
        }
      });

      // Impacto contra el Cartucho Real de la Estatua Colosal
      const cartoucheX = boss.x - 18;
      const cartoucheY = boss.y - 78;
      if (
        !boss.defeated &&
        pr.life > 0 &&
        Math.abs(pr.x - cartoucheX) < 36 &&
        Math.abs(pr.y - cartoucheY) < 42
      ) {
        pr.life = 0;
        const dmg = pr.kind === 'beam' ? 3 : 1; // Espejo Solar es letal contra el Cartucho del Coloso
        damageBoss(dmg, pr.kind === 'beam' ? '☀️ RAYO AL CARTUCHO -3' : '🔥 -1');
      }
    });
    projectiles = projectiles.filter((pr) => pr.life > 0);

    // Actualizar Momias Sacerdotales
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

    // Actualizar Jefe: Estatua Colosal de Granito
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
          // Generar Onda Sísmica por el suelo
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

        // Contacto directo con el cuerpo del Coloso
        if (Math.abs(hero.x - boss.x) < 36 && hero.y > boss.y - 115) {
          hurtHero(now, -5.5, 'COLOSO DE GRANITO');
        }
      }
    }

    // Actualizar Ondas Sísmicas en el suelo
    shockwaves.forEach((sw) => {
      sw.x += sw.vx;
      sw.radius += 0.25;
      sw.alpha -= 0.012;

      if (Math.abs(hero.x - sw.x) < 22 && hero.y >= GROUND_Y - 16) {
        if (equippedBoots === 'bronze_boots') {
          // ¡Las Botas de Bronce anulan la onda sísmica!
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

    // Textos flotantes
    floatingTexts.forEach((ft) => {
      ft.y += ft.vy;
      ft.alpha -= 0.022;
    });
    floatingTexts = floatingTexts.filter((ft) => ft.alpha > 0);
  }

  // ═════════════════════════════════════════════════════════════════════════
  // RENDERIZADO: VISTA A (MAPA AÉREO OVERWORLD) & VISTA B (90s WONDER BOY)
  // ═════════════════════════════════════════════════════════════════════════

  function drawOverworldMap() {
    // 1. Fondo cartográfico del Valle del Nilo
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#161410');
    bgGrad.addColorStop(0.55, '#211B13');
    bgGrad.addColorStop(1, '#12100D');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Cuadrícula de latitud/longitud sutil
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

    // 2. Río Nilo serpenteando por el este con riberas fértiles verdes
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

    // 3. Camino punteado de expedición que une Saqqara -> Dahshur -> Guiza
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

    // 4. Dibujar las 3 Pirámides Reales en el Mapa Aéreo
    MAP_NODES.forEach((nd, idx) => {
      const isSelected = idx === selectedNodeIdx;
      const isDone = conqueredNodes.includes(idx);
      const nx = nd.mapX;
      const ny = nd.mapY;

      ctx.save();

      // Halo de selección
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

      // Sombra proyectada
      ctx.beginPath();
      ctx.ellipse(nx + 6, ny + 8, 34, 11, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fill();

      // Geometría de cada pirámide (Zoser escalonada, Dahshur acodada, Guiza monumental)
      ctx.strokeStyle = '#1A140E';
      ctx.lineWidth = 2;
      if (nd.pyramidKind === 'step') {
        // 4 escalones para Zoser
        for (let s = 0; s < 4; s++) {
          const w = 52 - s * 11;
          const h = 9;
          ctx.fillStyle = s % 2 === 0 ? '#D9B166' : '#B88D42';
          ctx.fillRect(nx - w * 0.5, ny - s * 8 - h, w, h);
          ctx.strokeRect(nx - w * 0.5, ny - s * 8 - h, w, h);
        }
      } else if (nd.pyramidKind === 'bent') {
        // Pirámide Acodada (doble pendiente)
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
        // Gran Pirámide de Keops + Piramidión brillante
        ctx.fillStyle = '#E5C158';
        ctx.beginPath();
        ctx.moveTo(nx - 36, ny);
        ctx.lineTo(nx, ny - 46);
        ctx.lineTo(nx + 36, ny);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Etiqueta del nodo en el mapa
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

    // 5. El Muñequito 90s caminando en versión miniatura por el Mapa Aéreo
    draw90sHeroSprite(mapWalker.x - 28, mapWalker.y - 4, 0.72, 1, mapWalker.stepPhase, false);

    // 6. Nubes sutiles desplazándose por encima del mapa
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

  /**
   * Dibuja al protagonista con silueta 90s 16-bits muy reconocible (estilo Wonder Boy / Monster World):
   * - Contorno oscuro definido (#1A140E)
   * - Cabeza expresiva con banda real egipcia, ojos anime 90s con pupila y brillo
   * - Escudo redondo egipcio en brazo trasero
   * - Botitas que cambian de forma y color (Sandalias de Papiro vs. Botas de Bronce)
   * - Herramienta activa visible en la mano delantera (Khopesh curvo, Antorcha con fuego o Espejo Solar)
   */
  function draw90sHeroSprite(x, y, scale, facing, cycle, isAttacking) {
    const walk = Math.sin(cycle) * 5;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * facing * hero.scaleX, scale * hero.scaleY);

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const outline = '#18120B';

    // Sombra en el suelo
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 1. BOTITAS EQUIPADAS (Cambian claramente de silueta según el Box Inferior)
    const isBronze = equippedBoots === 'bronze_boots';
    for (const side of [-1, 1]) {
      const bx = side * 6 + (side === 1 ? walk : -walk);
      const by = -4 + (side === 1 ? -Math.abs(walk) * 0.3 : 0);
      ctx.fillStyle = isBronze ? '#CD7F32' : '#E5C158';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      // Bota estilo Wonder Boy (punta redondeada hacia adelante y caña marcada)
      ctx.roundRect(bx - 5, by - 8, 12, 10, 4);
      ctx.fill();
      ctx.stroke();

      if (isBronze) {
        // Remache metálico brillante en las Botas de Bronce
        ctx.fillStyle = '#FFF3C4';
        ctx.fillRect(bx - 2, by - 6, 4, 3);
      } else {
        // Alita blanca de papiro en las Sandalias
        ctx.fillStyle = '#FFFDF8';
        ctx.beginPath();
        ctx.moveTo(bx - 5, by - 6);
        ctx.lineTo(bx - 10, by - 11);
        ctx.lineTo(bx - 3, by - 8);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 2. TÚNICA DE COMBATE Y PETO EGIPCIO (Collar Usekh turquesa y oro)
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

    // Faja dorada y collar turquesa 16-bits
    ctx.fillStyle = '#E5C158';
    ctx.fillRect(-10, -19, 20, 4.5);
    ctx.fillStyle = '#2C9C91';
    ctx.fillRect(-9, -27, 18, 4);

    // 3. ESCUDO REDONDO 90s EN EL COSTADO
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

    // 4. CABEZA 90s WONDER BOY / MONSTER WORLD (Silueta icónica con ojos grandes y diadema)
    // Cabello / Nuca oscura que da silueta 16-bits
    ctx.fillStyle = '#1E1A24';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(-2, -41, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rostro perfil 3/4
    ctx.fillStyle = '#F6BC92';
    ctx.beginPath();
    ctx.arc(2, -39, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Ojo grande expresivo estilo 90s japonés (esclerótica blanca + iris + brillo)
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

    // Ceja decidida
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(3.5, -44.5);
    ctx.lineTo(10.5, -43);
    ctx.stroke();

    // Diadema Real Dorada con Uraeus (Cobra frontal) y cinta flotando atrás
    ctx.fillStyle = '#E5C158';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.fillRect(-13, -49, 27, 5);
    ctx.strokeRect(-13, -49, 27, 5);

    // Cinta roja ondeando hacia atrás (clásico de Wonder Boy / Shinobi)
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

    // 5. BRAZO DELANTERO Y HERRAMIENTA EQUIPADA ("TOOLS")
    const armAngle = isAttacking ? 0.55 : -0.15;
    ctx.save();
    ctx.translate(6, -24);
    ctx.rotate(armAngle);

    // Mano
    ctx.fillStyle = '#F6BC92';
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(8, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (equippedTool === 'khopesh') {
      // Espada curva egipcia Khopesh muy reconocible
      ctx.strokeStyle = '#FFF3C4';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(18, -6);
      ctx.arc(24, -12, 9, Math.PI * 0.75, -Math.PI * 0.25, true);
      ctx.stroke();

      if (isAttacking) {
        // Estela de corte en medialuna dorada
        ctx.strokeStyle = 'rgba(229, 193, 88, 0.75)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(16, -6, 26, -0.9, 0.9);
        ctx.stroke();
      }
    } else if (equippedTool === 'torch') {
      // Antorcha Sagrada con llama viva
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
      // Espejo Solar de Ra (disco dorado radiante)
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
    // 1. Cielo e interior del templo según el Monumento actual
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, activeNode.skyTop);
    skyGrad.addColorStop(1, activeNode.skyBot);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // Columnas ptolemaicas/faraónicas en parallax
    ctx.save();
    for (let i = 0; i < 12; i++) {
      const colX = i * 180 - (cameraX * 0.45) % 180;
      ctx.fillStyle = 'rgba(229, 193, 88, 0.07)';
      ctx.fillRect(colX, 42, 34, GROUND_Y - 42);
      ctx.fillStyle = 'rgba(229, 193, 88, 0.13)';
      ctx.fillRect(colX - 8, 42, 50, 14);
    }
    ctx.restore();

    ctx.save();
    ctx.translate(-cameraX, 0);

    // 2. Suelo de bloques megalíticos de piedra caliza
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

    // 3. Plataformas aéreas biseladas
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

    // 4. Monedas / Ankhs Dorados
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

    // 5. Momias Sacerdotales (Silueta 90s reconocible con bastón y vendas sueltas)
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

      // Barra de HP sobre la momia
      ctx.fillStyle = '#121212';
      ctx.fillRect(-16, -64, 32, 5);
      ctx.fillStyle = '#A3D9A5';
      ctx.fillRect(-15, -63, Math.max(0, (30 * mm.hp) / mm.maxHp), 3);

      // Cuerpo 90s con contorno negro fuerte
      ctx.fillStyle = '#DFD5C0';
      ctx.strokeStyle = '#18120B';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-11, -34, 22, 26, 6);
      ctx.fill();
      ctx.stroke();

      // Cabeza vendada + Ojos brillantes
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

      // Brazos extendidos hacia adelante estilo momia clásica
      ctx.fillStyle = '#CFC3AA';
      ctx.beginPath();
      ctx.roundRect(dir === 1 ? 4 : -22, -31 + step * 0.3, 18, 6, 3);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    });

    // 6. JEFE: ESTATUA COLOSAL DE GRANITO (Estilo Memnón / Sekhmet con Cartucho en el Pecho)
    if (!boss.defeated) {
      const bx = boss.x;
      const by = boss.y;
      const raising = boss.armRaiseFrames > 0;

      ctx.save();
      ctx.translate(bx, by);
      if (boss.hurtTimer > 0 && boss.hurtTimer % 2 === 0) {
        ctx.filter = 'brightness(2)';
      }

      // Barra de HP del Coloso
      ctx.fillStyle = '#121212';
      ctx.strokeStyle = '#E5C158';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-46, -156, 92, 10);
      ctx.strokeRect(-46, -156, 92, 10);
      ctx.fillStyle = '#E5C158';
      ctx.fillRect(-44, -154, Math.max(0, (88 * boss.hp) / boss.maxHp), 6);

      // Pedestal y Piernas Monolíticas de Granito
      ctx.fillStyle = '#594D46';
      ctx.strokeStyle = '#18120B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(-34, -45, 68, 45, 6);
      ctx.fill();
      ctx.stroke();

      // Torso Colosal de Granito Rosado/Grisáceo
      const granGrad = ctx.createLinearGradient(-38, -110, 38, -45);
      granGrad.addColorStop(0, '#8C7365');
      granGrad.addColorStop(0.5, '#6B574C');
      granGrad.addColorStop(1, '#3D312A');
      ctx.fillStyle = granGrad;
      ctx.beginPath();
      ctx.roundRect(-38, -108, 76, 66, 10);
      ctx.fill();
      ctx.stroke();

      // PUNTO DÉBIL EN EL PECHO: EL CARTUCHO REAL LUMINOSO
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

      // Cabeza Colosal con Tocado Nemes y Corona Doble
      ctx.fillStyle = '#7A6356';
      ctx.beginPath();
      ctx.moveTo(-30, -108);
      ctx.lineTo(-22, -138);
      ctx.lineTo(22, -138);
      ctx.lineTo(30, -108);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Ojos del Coloso (se encienden en rojo/oro al despertar)
      ctx.fillStyle = boss.awake ? '#FF5E4D' : '#332B26';
      ctx.beginPath();
      ctx.arc(-11, -123, 3.5, 0, Math.PI * 2);
      ctx.arc(5, -123, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Puño Monolítico que golpea el suelo para crear la Onda Sísmica
      const fistY = raising ? -128 : -54;
      ctx.fillStyle = '#8C7365';
      ctx.beginPath();
      ctx.roundRect(-52, fistY, 24, 24, 6);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    // 7. Ondas Sísmicas expandiéndose por el suelo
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

    // 8. Proyectiles (Llamarada de Antorcha y Rayo Solar)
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

    // 9. Protagonista 90s Wonder Boy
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

    // 10. Textos flotantes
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

    // 11. Si el recinto es oscuro (Dahshur), la Antorcha Sagrada abre el radio de luz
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
        enterSelectedMonument();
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
      triggerAttack();
    }
  }

  function handleKeyUp(e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  }

  onMount(() => {
    isMuted = hydrateTriviaSoundMute();
    loadStorage();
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
  <!-- HUD SUPERIOR: TÍTULO, BOTÓN MAPA AÉREO, SCORE Y SONIDO                 -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="w-full rounded-[22px] bg-[#181A20] border border-[#E5C158]/25 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg"
  >
    <div class="flex items-center gap-2.5">
      <span class="text-2xl">🗡️</span>
      <div>
        <div class="text-[10px] font-mono uppercase tracking-[0.22em] text-[#E5C158]">
          Wonder Boy 90s Action-RPG · {viewMode === 'overworld' ? 'Mapa Aéreo del Nilo' : activeNode.name}
        </div>
        <h1 class="text-lg sm:text-xl font-serif font-bold text-[#F5F0E6] leading-none">
          Las Crónicas de Keops
        </h1>
      </div>
    </div>

    <div class="flex items-center gap-3 ml-auto">
      {#if viewMode === 'stage'}
        <button
          type="button"
          on:click={returnToOverworld}
          class="px-3.5 py-1.5 rounded-full bg-[#22252E] hover:bg-[#E5C158] text-[#E5C158] hover:text-[#121212] border border-[#E5C158]/40 text-xs font-mono font-bold cursor-pointer transition"
        >
          🗺️ Volver al Mapa Aéreo
        </button>
      {/if}

      <div class="text-right">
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
    </div>
  </div>

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- LIENZO HTML5 CANVAS (760×430px) + TARJETA PREVIEW EN MAPA AÉREO        -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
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

    <!-- TARJETA PREVIEW FLOTANTE EN VISTA A (MAPA AÉREO) -->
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

    <!-- OVERLAY: MONUMENTO CONQUISTADO EN VISTA B -->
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

    <!-- OVERLAY: GAME OVER EN VISTA B -->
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

  <!-- Controles Táctiles de Combate en Vista B (Móvil / Click rápido) -->
  {#if viewMode === 'stage'}
    <div class="w-full flex items-center justify-between gap-2 px-1">
      <div class="flex items-center gap-1.5">
        <button
          type="button"
          on:pointerdown|preventDefault={() => (keys.left = true)}
          on:pointerup|preventDefault={() => (keys.left = false)}
          on:pointercancel|preventDefault={() => (keys.left = false)}
          class="px-4 py-2.5 rounded-2xl bg-[#181A20] active:bg-[#E5C158] text-[#F5F0E6] active:text-[#121212] border border-[#E5C158]/30 font-mono font-bold text-sm cursor-pointer"
        >
          ← Izq
        </button>
        <button
          type="button"
          on:pointerdown|preventDefault={() => (keys.right = true)}
          on:pointerup|preventDefault={() => (keys.right = false)}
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

  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <!-- EL BOX INFERIOR DE EQUIPAMIENTO (BOTITAS Y TOOLS ESTILO WONDER BOY)    -->
  <!-- ═══════════════════════════════════════════════════════════════════════ -->
  <div
    class="w-full rounded-[24px] bg-[#181A20] border-2 border-[#E5C158]/35 p-4 sm:p-5 shadow-xl flex flex-col gap-4"
  >
    <div class="grid grid-cols-1 md:grid-cols-12 gap-4">
      <!-- Sub-box 1 (5 cols): BOTITAS (CALZADO) -->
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

      <!-- Sub-box 2 (7 cols): TOOLS (HERRAMIENTAS Y ARMAS) -->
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

    <!-- Fila Inferior de Vidas de Fichín (3 Escarabajos Dorados) -->
    <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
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
            <img src="/trivia/svg/scarab-life.svg" alt="Escarabajo" class="w-5 h-5" />
            <span class="text-[11px] font-mono font-bold text-[#E5C158]">0{idx + 1}</span>
          </div>
        {/each}
      </div>
    </div>
  </div>
</section>
