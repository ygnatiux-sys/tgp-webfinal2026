/**
 * ConveyorScene.ts
 * ----------------
 * Escena principal del Vertical Slice "Ruta Gastronómica en Cinta (Conveyor Latam)".
 *
 * Características:
 * - Diorama isométrico 2.5D vertical 720×1280 estilo Toy-Box Nintendo.
 * - Cinta transportadora animada con rotación continua de alimentos autóctonos.
 * - Drag & drop dinámico con elevación 3D, sombras proyectadas y rebotes.
 * - Sonidos Howler (pop, boing, risa, enojo, gritito de alegría, fanfarria).
 * - Disparo de canvas-confetti en aciertos.
 * - Guion de diálogos etnobotánicos vivos con personalidad diferenciada.
 */

import { Scene, GameObjects } from 'phaser';
import { BICHONAUTAS, type Bichonauta } from '../../../../data/digitables/tgp-game-lab/bichonautas';
import { ALIMENTOS_LATAM, type AlimentoLatam } from '../../../../data/digitables/tgp-game-lab/alimentos-latam';
import { eventBus } from '../EventBus';
import { gameAudio } from '../BichonautasAudio';
import {
  getHintAleatorio,
  getAlegriaAleatoria,
  getEnojoAleatorio,
  getInactividadAleatoria,
} from '../../../../data/digitables/tgp-game-lab/guion-bichonautas';

interface FoodItem {
  container: GameObjects.Container;
  sprite: GameObjects.Sprite;
  shadow: GameObjects.Sprite;
  data: AlimentoLatam;
  isDragging: boolean;
  baseY: number;
}

export class ConveyorScene extends Scene {
  private currentBichonautaIndex: number = 0;
  private currentBichonauta!: Bichonauta;

  // GameObjects principales
  private bichonautaBody!: GameObjects.Image;
  private expressionPortrait!: GameObjects.Image;
  private dropZone!: GameObjects.Zone;
  private dropTargetVisual!: GameObjects.Graphics;
  private speechBubble!: GameObjects.Container;
  private speechText!: GameObjects.Text;
  private conveyorSprite!: GameObjects.TileSprite;

  // Estado del juego
  private score: number = 0;
  private streak: number = 1;
  private scoreText!: GameObjects.Text;
  private streakText!: GameObjects.Text;
  private muteBtnText!: GameObjects.Text;

  // Alimentos en la cinta
  private foodItems: FoodItem[] = [];
  private spawnTimer: number = 0;
  private readonly BELT_SPEED: number = 1.4; // píxeles por frame
  private readonly BELT_Y: number = 1040;

  // Temporizador de inactividad
  private idleTime: number = 0;
  private isIdleScared: boolean = false;

  constructor() {
    super({ key: 'ConveyorScene' });
  }

  create() {
    const { width: W, height: H } = this.scale;
    this.currentBichonauta = BICHONAUTAS[this.currentBichonautaIndex];

    // ── 1. Fondo Diorama ───────────────────────────────────────────────────
    this.createDioramaBackground(W, H);

    // ── 2. HUD Superior ────────────────────────────────────────────────────
    this.createHUD(W);

    // ── 3. Bichonauta y Zona de Drop ───────────────────────────────────────
    this.createBichonautaHabitat(W);

    // ── 4. Cinta Transportadora ────────────────────────────────────────────
    this.createConveyorBelt(W);

    // ── 5. Escuchar eventos externos (Svelte → Phaser) ──────────────────────
    this.setupExternalListeners();

    // ── 6. Spawn inicial de alimentos ──────────────────────────────────────
    this.spawnInitialFoods(W);

    // Notificar a Svelte el personaje inicial
    this.emitReaction('alegria');
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Creación Visual
  // ──────────────────────────────────────────────────────────────────────────

  private createDioramaBackground(W: number, H: number) {
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x0a0a16, 0x0a0a16, 0x16162a, 0x1a1a36, 1);
    bg.fillRect(0, 0, W, H);

    // Patrón sutil de cuadrícula isométrica en el suelo
    const grid = this.add.graphics();
    grid.lineStyle(1, 0x252545, 0.4);
    for (let x = -200; x < W + 200; x += 80) {
      grid.moveTo(x, 400);
      grid.lineTo(x + 400, 950);
      grid.moveTo(x + 400, 400);
      grid.lineTo(x, 950);
    }
    grid.strokePath();

    // Pedestal del Bichonauta
    const pedestal = this.add.graphics();
    pedestal.fillStyle(0x000000, 0.35);
    pedestal.fillEllipse(W / 2, 690, 460, 140);
    pedestal.fillStyle(0x202038, 1);
    pedestal.fillEllipse(W / 2, 670, 440, 130);

    const accentColor = parseInt(this.currentBichonauta.palette.accent.replace('#', '0x')) || 0x1abc9c;
    pedestal.lineStyle(4, accentColor, 0.8);
    pedestal.strokeEllipse(W / 2, 670, 440, 130);
  }

  private createHUD(W: number) {
    const hudContainer = this.add.container(0, 0);

    // Barra superior
    const bar = this.add.graphics();
    bar.fillStyle(0x121222, 0.88);
    bar.fillRoundedRect(20, 20, W - 40, 75, 18);
    bar.lineStyle(2, 0x2c2c48, 1);
    bar.strokeRoundedRect(20, 20, W - 40, 75, 18);
    hudContainer.add(bar);

    // Racha
    const levelLabel = this.add.text(40, 34, 'RUTA LATAM', {
      fontSize: '11px',
      fontFamily: 'monospace',
      color: '#1abc9c',
      fontStyle: 'bold',
    });

    this.streakText = this.add.text(40, 52, '🔥 RACHA: x1', {
      fontSize: '18px',
      fontFamily: 'system-ui, sans-serif',
      fontStyle: '900',
      color: '#f39c12',
    });

    // Puntos
    const scoreLabel = this.add.text(W - 40, 34, 'PUNTUACIÓN', {
      fontSize: '11px',
      fontFamily: 'monospace',
      color: '#7f8c8d',
      align: 'right',
    }).setOrigin(1, 0);

    this.scoreText = this.add.text(W - 40, 52, '000 PTS', {
      fontSize: '20px',
      fontFamily: 'monospace',
      fontStyle: 'bold',
      color: '#ffffff',
      align: 'right',
    }).setOrigin(1, 0);

    // Botón Cambiar Personaje
    const switchBtn = this.add.container(W / 2 - 35, 57);
    const btnBg = this.add.graphics();
    btnBg.fillStyle(0x1abc9c, 0.16);
    btnBg.fillRoundedRect(-60, -18, 120, 36, 10);
    btnBg.lineStyle(1, 0x1abc9c, 0.6);
    btnBg.strokeRoundedRect(-60, -18, 120, 36, 10);

    const btnText = this.add.text(0, 0, '🔄 CAMBIAR', {
      fontSize: '12px',
      fontFamily: 'system-ui, sans-serif',
      fontStyle: 'bold',
      color: '#1abc9c',
    }).setOrigin(0.5);

    switchBtn.add([btnBg, btnText]);
    switchBtn.setSize(120, 36);
    switchBtn.setInteractive({ useHandCursor: true });
    switchBtn.on('pointerdown', () => this.switchBichonauta());

    // Botón Mute Audio
    const muteBtn = this.add.container(W / 2 + 55, 57);
    const muteBg = this.add.graphics();
    muteBg.fillStyle(0x282846, 0.7);
    muteBg.fillRoundedRect(-18, -18, 36, 36, 10);
    this.muteBtnText = this.add.text(0, 0, '🔊', { fontSize: '16px' }).setOrigin(0.5);
    muteBtn.add([muteBg, this.muteBtnText]);
    muteBtn.setSize(36, 36);
    muteBtn.setInteractive({ useHandCursor: true });
    muteBtn.on('pointerdown', () => {
      const isMuted = gameAudio.toggleMute();
      this.muteBtnText.setText(isMuted ? '🔇' : '🔊');
    });

    hudContainer.add([levelLabel, this.streakText, scoreLabel, this.scoreText, switchBtn, muteBtn]);
  }

  private createBichonautaHabitat(W: number) {
    // 1. Cuerpo completo
    this.bichonautaBody = this.add.image(W / 2, 510, `${this.currentBichonauta.id}-full`);
    this.bichonautaBody.setOrigin(0.5, 0.85);
    this.bichonautaBody.setScale(0.85);

    // Animación de respiración
    this.tweens.add({
      targets: this.bichonautaBody,
      scaleY: 0.88,
      duration: 1600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    // 2. Retrato de Expresión Flotante
    const portraitX = W / 2 + 150;
    const portraitY = 320;

    const portraitBg = this.add.graphics();
    portraitBg.fillStyle(0x1a1a2e, 0.9);
    portraitBg.fillCircle(portraitX, portraitY, 44);
    portraitBg.lineStyle(3, 0x1abc9c, 1);
    portraitBg.strokeCircle(portraitX, portraitY, 44);

    this.expressionPortrait = this.add.image(
      portraitX,
      portraitY,
      `${this.currentBichonauta.id}-expr-alegria`
    );
    this.expressionPortrait.setDisplaySize(72, 72);

    // 3. Globo de Diálogo Etnobotánico
    this.createSpeechBubble(W / 2, 210);

    // 4. Zona de Drop
    const dropX = W / 2;
    const dropY = 660;

    this.dropTargetVisual = this.add.graphics();
    this.drawDropTarget(dropX, dropY, false);

    this.dropZone = this.add.zone(dropX, dropY, 220, 140);
    this.dropZone.setRectangleDropZone(220, 140);
  }

  private drawDropTarget(x: number, y: number, isHovered: boolean) {
    this.dropTargetVisual.clear();

    const color = isHovered ? 0x1abc9c : 0xf39c12;
    const alpha = isHovered ? 0.35 : 0.15;

    this.dropTargetVisual.fillStyle(color, alpha);
    this.dropTargetVisual.fillEllipse(x, y, 200, 90);

    this.dropTargetVisual.lineStyle(3, color, isHovered ? 1 : 0.6);
    this.dropTargetVisual.strokeEllipse(x, y, 200, 90);

    this.dropTargetVisual.lineStyle(1, 0xffffff, 0.4);
    this.dropTargetVisual.strokeEllipse(x, y, 170, 70);
  }

  private createSpeechBubble(x: number, y: number) {
    this.speechBubble = this.add.container(x, y);

    const bg = this.add.graphics();
    bg.fillStyle(0xffffff, 0.96);
    bg.fillRoundedRect(-180, -38, 360, 76, 16);
    bg.fillTriangle(-10, 38, 10, 38, 0, 52);

    this.speechText = this.add.text(0, 0, getHintAleatorio(this.currentBichonauta.id), {
      fontSize: '14px',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      color: '#1a1a2e',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: 340 },
    }).setOrigin(0.5);

    this.speechBubble.add([bg, this.speechText]);

    this.tweens.add({
      targets: this.speechBubble,
      y: y - 6,
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private createConveyorBelt(W: number) {
    this.add.text(W / 2, this.BELT_Y - 95, '✦ RUTA GASTRONÓMICA EN CINTA ✦', {
      fontSize: '12px',
      fontFamily: 'monospace',
      fontStyle: 'bold',
      color: '#1abc9c',
      letterSpacing: 2,
    }).setOrigin(0.5);

    this.conveyorSprite = this.add.tileSprite(W / 2, this.BELT_Y, W, 140, 'conveyor-belt');

    const edgeL = this.add.graphics();
    edgeL.fillGradientStyle(0x0a0a16, 0x0a0a16, 0x0a0a16, 0x0a0a16, 1, 0, 1, 0);
    edgeL.fillRect(0, this.BELT_Y - 70, 70, 140);

    const edgeR = this.add.graphics();
    edgeR.fillGradientStyle(0x0a0a16, 0x0a0a16, 0x0a0a16, 0x0a0a16, 0, 1, 0, 1);
    edgeR.fillRect(W - 70, this.BELT_Y - 70, 70, 140);
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Lógica de Alimentos y Drag & Drop con Audio
  // ──────────────────────────────────────────────────────────────────────────

  private spawnInitialFoods(W: number) {
    const initialPositions = [120, 360, 600];
    initialPositions.forEach((x) => {
      this.spawnFood(x);
    });
  }

  private spawnFood(startX: number = -60): FoodItem {
    const randomAlimento = ALIMENTOS_LATAM[Math.floor(Math.random() * ALIMENTOS_LATAM.length)];
    const container = this.add.container(startX, this.BELT_Y);

    const shadow = this.add.sprite(0, 40, 'drag-shadow');
    shadow.setScale(0.85);
    shadow.setAlpha(0);

    const sprite = this.add.sprite(0, -10, `food-${randomAlimento.id}`);
    sprite.setScale(0.85);

    const label = this.add.text(0, 38, randomAlimento.name, {
      fontSize: '12px',
      fontFamily: 'system-ui, sans-serif',
      fontStyle: 'bold',
      color: '#ffffff',
      backgroundColor: '#111122cc',
      padding: { x: 6, y: 2 },
    }).setOrigin(0.5);

    container.add([shadow, sprite, label]);
    container.setSize(90, 90);
    container.setInteractive({ draggable: true, useHandCursor: true });

    const foodItem: FoodItem = {
      container,
      sprite,
      shadow,
      data: randomAlimento,
      isDragging: false,
      baseY: this.BELT_Y,
    };

    this.setupFoodDragEvents(foodItem);
    this.foodItems.push(foodItem);
    return foodItem;
  }

  private setupFoodDragEvents(item: FoodItem) {
    const { container, sprite, shadow, data } = item;
    this.input.setDraggable(container);

    container.on('dragstart', () => {
      item.isDragging = true;
      this.resetIdleTimer();

      // Audio pop de agarre
      gameAudio.playDragPop();

      this.children.bringToTop(container);

      this.tweens.add({
        targets: sprite,
        scale: 1.1,
        y: -30,
        duration: 150,
        ease: 'Back.easeOut',
      });

      shadow.setAlpha(0.65);
      this.tweens.add({
        targets: shadow,
        scale: 1.15,
        alpha: 0.7,
        duration: 150,
      });

      this.setExpression('sorpresa');
    });

    container.on('drag', (pointer: Phaser.Input.Pointer, dragX: number, dragY: number) => {
      container.x = dragX;
      container.y = dragY;

      shadow.x = 0;
      shadow.y = 50 + Math.max(0, (dragY - this.BELT_Y) * -0.15);

      const distToDrop = Phaser.Math.Distance.Between(dragX, dragY, this.dropZone.x, this.dropZone.y);
      const isNear = distToDrop < 130;
      this.drawDropTarget(this.dropZone.x, this.dropZone.y, isNear);
    });

    container.on('dragend', () => {
      item.isDragging = false;
      this.drawDropTarget(this.dropZone.x, this.dropZone.y, false);

      const distToDrop = Phaser.Math.Distance.Between(container.x, container.y, this.dropZone.x, this.dropZone.y);

      if (distToDrop < 140) {
        this.evaluateFoodDrop(item);
      } else {
        // Regresa a la cinta con boing de audio
        gameAudio.playBoing();
        this.returnFoodToBelt(item);
      }
    });
  }

  private evaluateFoodDrop(item: FoodItem) {
    const { container, data } = item;
    const isCorrect =
      data.bichonautaId === this.currentBichonauta.id ||
      data.biome === this.currentBichonauta.biome;

    if (isCorrect) {
      // ── ¡Acierto! ─────────────────────────────────────────────────────────
      this.streak++;
      const earnedPoints = 100 * this.streak;
      this.score += earnedPoints;
      this.updateHUD();

      // Audio: Gritito de alegría + fanfarria + lluvia de confeti
      gameAudio.playAlegría();
      gameAudio.playConfetti();

      // Expresión de alegría
      this.setExpression('alegria');
      this.emitReaction('alegria');

      this.tweens.add({
        targets: container,
        x: this.dropZone.x,
        y: this.dropZone.y - 40,
        scale: 0.1,
        alpha: 0,
        duration: 400,
        ease: 'Back.easeIn',
        onComplete: () => {
          this.removeFoodItem(item);
        },
      });

      this.createCelebrationParticles(this.dropZone.x, this.dropZone.y);

      // Salto del Bichonauta
      this.tweens.add({
        targets: this.bichonautaBody,
        y: 490,
        duration: 150,
        yoyo: true,
        repeat: 1,
        ease: 'Sine.easeOut',
      });

      // Frase triunfal del guion etnobotánico
      this.speechText.setText(getAlegriaAleatoria(this.currentBichonauta.id));

      // Emitir al EventBus para abrir modal en Svelte
      eventBus.emit('food_unlocked', data);

      // Restaurar pista después de 3.5 segundos
      this.time.delayedCall(3500, () => {
        this.speechText.setText(getHintAleatorio(this.currentBichonauta.id));
      });
    } else {
      // ── ¡Error! ───────────────────────────────────────────────────────────
      this.streak = 1;
      this.updateHUD();

      // Audio: Gruñido de enojo + rebote boing
      gameAudio.playEnojo();
      gameAudio.playBoing();

      this.setExpression('enojo');
      this.emitReaction('enojo');

      this.cameras.main.shake(180, 0.006);

      // Queja del guion
      this.speechText.setText(getEnojoAleatorio(this.currentBichonauta.id));

      this.tweens.add({
        targets: container,
        x: container.x + (container.x > this.scale.width / 2 ? 60 : -60),
        y: this.BELT_Y,
        duration: 450,
        ease: 'Bounce.easeOut',
        onComplete: () => {
          this.returnFoodToBelt(item);
        },
      });

      this.time.delayedCall(2500, () => {
        this.setExpression('alegria');
        this.speechText.setText(getHintAleatorio(this.currentBichonauta.id));
      });
    }
  }

  private returnFoodToBelt(item: FoodItem) {
    const { container, sprite, shadow } = item;

    this.tweens.add({
      targets: container,
      y: this.BELT_Y,
      duration: 350,
      ease: 'Back.easeOut',
    });

    this.tweens.add({
      targets: sprite,
      scale: 0.85,
      y: -10,
      duration: 250,
    });

    this.tweens.add({
      targets: shadow,
      alpha: 0,
      scale: 0.85,
      duration: 200,
    });

    this.setExpression('alegria');
  }

  private removeFoodItem(item: FoodItem) {
    item.container.destroy();
    this.foodItems = this.foodItems.filter((f) => f !== item);
  }

  private createCelebrationParticles(x: number, y: number) {
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const speed = Phaser.Math.Between(120, 260);
      const star = this.add.text(x, y, '✦', {
        fontSize: `${Phaser.Math.Between(16, 28)}px`,
        color: ['#1abc9c', '#f39c12', '#9b59b6', '#3498db'][i % 4],
      }).setOrigin(0.5);

      this.tweens.add({
        targets: star,
        x: x + Math.cos(angle) * speed,
        y: y + Math.sin(angle) * speed,
        alpha: 0,
        scale: 0.2,
        duration: Phaser.Math.Between(600, 900),
        ease: 'Cubic.easeOut',
        onComplete: () => star.destroy(),
      });
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Reacciones y Expresiones
  // ──────────────────────────────────────────────────────────────────────────

  private setExpression(key: string) {
    const textureKey = `${this.currentBichonauta.id}-expr-${key}`;
    if (this.textures.exists(textureKey)) {
      this.expressionPortrait.setTexture(textureKey);

      this.tweens.add({
        targets: this.expressionPortrait,
        scale: 1.15,
        duration: 120,
        yoyo: true,
        ease: 'Back.easeOut',
      });
    }
  }

  private emitReaction(expressionKey: string) {
    const label = this.currentBichonauta.expressionLabels[expressionKey] || expressionKey;
    eventBus.emit('bichonauta_reaction', {
      character: this.currentBichonauta.id,
      expression: expressionKey,
      expressionLabel: label,
    });
  }

  private switchBichonauta() {
    this.currentBichonautaIndex = (this.currentBichonautaIndex + 1) % BICHONAUTAS.length;
    this.currentBichonauta = BICHONAUTAS[this.currentBichonautaIndex];

    // Audio risa pícara al cambiar
    gameAudio.playRisa();

    this.bichonautaBody.setTexture(`${this.currentBichonauta.id}-full`);
    this.setExpression('alegria');
    this.speechText.setText(getHintAleatorio(this.currentBichonauta.id));

    this.emitReaction('alegria');

    this.tweens.add({
      targets: this.bichonautaBody,
      scaleX: 0.95,
      scaleY: 0.95,
      duration: 200,
      yoyo: true,
      ease: 'Back.easeOut',
    });
  }

  private updateHUD() {
    this.scoreText.setText(`${this.score.toString().padStart(3, '0')} PTS`);
    this.streakText.setText(`🔥 RACHA: x${this.streak}`);
  }

  private resetIdleTimer() {
    this.idleTime = 0;
    if (this.isIdleScared) {
      this.isIdleScared = false;
      this.setExpression('alegria');
      this.speechText.setText(getHintAleatorio(this.currentBichonauta.id));
    }
  }

  private setupExternalListeners() {
    eventBus.on('select_bichonauta', (charId: string) => {
      const idx = BICHONAUTAS.findIndex((b) => b.id === charId);
      if (idx !== -1) {
        this.currentBichonautaIndex = idx;
        this.currentBichonauta = BICHONAUTAS[idx];
        gameAudio.playRisa();
        this.bichonautaBody.setTexture(`${this.currentBichonauta.id}-full`);
        this.setExpression('alegria');
        this.speechText.setText(getHintAleatorio(this.currentBichonauta.id));
        this.emitReaction('alegria');
      }
    });
  }

  // ──────────────────────────────────────────────────────────────────────────
  // Loop Principal (Update)
  // ──────────────────────────────────────────────────────────────────────────

  update(time: number, delta: number) {
    if (this.conveyorSprite) {
      this.conveyorSprite.tilePositionX -= this.BELT_SPEED;
    }

    for (let i = this.foodItems.length - 1; i >= 0; i--) {
      const item = this.foodItems[i];
      if (!item.isDragging) {
        item.container.x += this.BELT_SPEED;

        if (item.container.x > this.scale.width + 80) {
          this.removeFoodItem(item);
        }
      }
    }

    this.spawnTimer += delta;
    if (this.foodItems.length < 3 && this.spawnTimer > 1800) {
      this.spawnTimer = 0;
      this.spawnFood(-60);
    }

    // Inactividad (> 6s dispara duda/queja)
    this.idleTime += delta;
    if (this.idleTime > 6000 && !this.isIdleScared) {
      this.isIdleScared = true;
      this.setExpression('duda');
      this.speechText.setText(getInactividadAleatoria(this.currentBichonauta.id));
      this.emitReaction('duda');
    }
  }
}
