/**
 * PreloaderScene.ts
 * -----------------
 * Escena de precarga de Phaser 3 para "Bichonautas Gastronómicos".
 * Carga sprites de personajes, genera texturas de alimentos Toy-Box
 * y texturas para la cinta transportadora isométrica.
 */

import { Scene } from 'phaser';
import { BICHONAUTAS } from '../../../../data/digitables/tgp-game-lab/bichonautas';
import { ALIMENTOS_LATAM } from '../../../../data/digitables/tgp-game-lab/alimentos-latam';

export class PreloaderScene extends Scene {
  constructor() {
    super({ key: 'PreloaderScene' });
  }

  preload() {
    const { width: W, height: H } = this.scale;

    // ── Fondo de carga ───────────────────────────────────────────────────────
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x0d0d1a, 0x0d0d1a, 0x16162e, 0x1a1a36, 1);
    bg.fillRect(0, 0, W, H);

    // Barra de progreso estilizada
    const barWidth = Math.min(360, W * 0.7);
    const barHeight = 12;
    const barX = (W - barWidth) / 2;
    const barY = H / 2 + 50;

    const progressBox = this.add.graphics();
    progressBox.fillStyle(0x22223a, 0.8);
    progressBox.fillRoundedRect(barX, barY, barWidth, barHeight, 6);

    const progressBar = this.add.graphics();

    const titleText = this.add
      .text(W / 2, H / 2 - 40, '🦙\nBICHONAUTAS', {
        fontSize: '28px',
        fontFamily: 'system-ui, sans-serif',
        fontStyle: '900',
        color: '#ffffff',
        align: 'center',
        lineSpacing: 8,
      })
      .setOrigin(0.5);

    const percentText = this.add
      .text(W / 2, barY + 28, '0%', {
        fontSize: '14px',
        fontFamily: 'monospace',
        color: '#1abc9c',
      })
      .setOrigin(0.5);

    this.load.on('progress', (value: number) => {
      progressBar.clear();
      progressBar.fillStyle(0x1abc9c, 1);
      progressBar.fillRoundedRect(barX, barY, barWidth * value, barHeight, 6);
      percentText.setText(`${Math.round(value * 100)}%`);
    });

    // ── 1. Cargar sprites de personajes ──────────────────────────────────────
    BICHONAUTAS.forEach((char) => {
      // Cuerpo completo
      this.load.image(`${char.id}-full`, `/game/characters/${char.id}/${char.id}-full.png`);

      // Sprite sheet de expresiones (3 cols x 2 rows, celdas de 240x240)
      this.load.spritesheet(`${char.id}-expressions`, `/game/characters/${char.id}/${char.id}-expressions.png`, {
        frameWidth: 240,
        frameHeight: 240,
      });

      // Expresiones individuales por clave
      char.expressionKeys.forEach((exprKey, eIdx) => {
        this.load.image(
          `${char.id}-expr-${exprKey}`,
          `/game/characters/${char.id}/${char.id}-expr-${eIdx}-${exprKey}.png`
        );
      });
    });

    // ── 2. Generar texturas de alimentos Toy-Box en runtime ──────────────────
    // Permite tener items visuales nítidos e interactivos con estética Nintendo
    this.createFoodTextures();

    // ── 3. Generar textura de cinta y sombra ─────────────────────────────────
    this.createConveyorTextures();
  }

  private createFoodTextures() {
    const FOOD_EMOJIS: Record<string, string> = {
      papa: '🥔',
      quinoa: '🌾',
      chuño: '🍠',
      maiz_morado: '🌽',
      locro: '🍲',
      humita: '🫔',
      empanada_salteña: '🥟',
      maiz: '🌽',
      mate: '🧉',
      asado: '🥩',
      chipa: '🥯',
      dulce_de_leche: '🍯',
      centolla: '🦀',
      merluza: '🐟',
      yerba_mate: '🌿',
      guarana: '🍒',
      acai: '🫐',
      cacao: '🍫',
      aji: '🌶️',
    };

    const FOOD_COLORS: Record<string, number> = {
      papa: 0xd4a853,
      quinoa: 0xe67e22,
      chuño: 0x7f8c8d,
      maiz_morado: 0x8e44ad,
      locro: 0xe67e22,
      humita: 0xf1c40f,
      empanada_salteña: 0xd35400,
      maiz: 0xf1c40f,
      mate: 0x27ae60,
      asado: 0xc0392b,
      chipa: 0xf39c12,
      dulce_de_leche: 0xd35400,
      centolla: 0xe74c3c,
      merluza: 0x3498db,
      yerba_mate: 0x2ecc71,
      guarana: 0xc0392b,
      acai: 0x2c3e50,
      cacao: 0x6e2c00,
      aji: 0xe74c3c,
    };

    const SIZE = 120; // 120x120 plato toy-box

    ALIMENTOS_LATAM.forEach((alimento) => {
      const emoji = FOOD_EMOJIS[alimento.id] || '🍽️';
      const baseColor = FOOD_COLORS[alimento.id] || 0xf39c12;

      // Crear canvas temporal para renderizar el plato toy-box
      const canvas = document.createElement('canvas');
      canvas.width = SIZE;
      canvas.height = SIZE;
      const ctx = canvas.getContext('2d');

      if (ctx) {
        // Plato base (diorama circular con borde grueso clay)
        const centerX = SIZE / 2;
        const centerY = SIZE / 2;
        const radius = 48;

        // Sombra propia del plato
        ctx.beginPath();
        ctx.arc(centerX, centerY + 4, radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.fill();

        // Borde plato (blanco arcilla brillante)
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#e2e2ec';
        ctx.stroke();

        // Fondo interior de color cálido
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius - 8, 0, Math.PI * 2);
        ctx.fillStyle = `#${baseColor.toString(16).padStart(6, '0')}22`;
        ctx.fill();

        // Emoji 3D
        ctx.font = '48px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(emoji, centerX, centerY - 2);

        // Highlight superior izquierdo (estética vinilo/arcilla)
        ctx.beginPath();
        ctx.arc(centerX - 18, centerY - 22, 12, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fill();

        this.textures.addCanvas(`food-${alimento.id}`, canvas);
      }
    });
  }

  private createConveyorTextures() {
    // 1. Textura de rodillo / cinta transportadora
    const beltW = 720;
    const beltH = 160;
    const canvas = document.createElement('canvas');
    canvas.width = beltW;
    canvas.height = beltH;
    const ctx = canvas.getContext('2d');

    if (ctx) {
      // Base de la cinta (metal oscuro estilizado)
      ctx.fillStyle = '#1e1e32';
      ctx.fillRect(0, 0, beltW, beltH);

      // Líneas de rodillos en movimiento
      ctx.strokeStyle = '#2d2d4a';
      ctx.lineWidth = 4;
      for (let x = 0; x < beltW; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, beltH);
        ctx.stroke();
      }

      // Bordes superiores e inferiores con relieve
      ctx.fillStyle = '#3a3a5e';
      ctx.fillRect(0, 0, beltW, 10);
      ctx.fillRect(0, beltH - 10, beltW, 10);

      // Luces indicadoras de dirección
      ctx.fillStyle = '#1abc9c';
      for (let x = 20; x < beltW; x += 120) {
        ctx.beginPath();
        ctx.arc(x, 5, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      this.textures.addCanvas('conveyor-belt', canvas);
    }

    // 2. Textura de sombra proyectada para Drag & Drop (soft clay drop shadow)
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 120;
    shadowCanvas.height = 60;
    const sCtx = shadowCanvas.getContext('2d');
    if (sCtx) {
      const gradient = sCtx.createRadialGradient(60, 30, 5, 60, 30, 55);
      gradient.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
      gradient.addColorStop(0.5, 'rgba(0, 0, 0, 0.25)');
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      sCtx.fillStyle = gradient;
      sCtx.fillRect(0, 0, 120, 60);
      this.textures.addCanvas('drag-shadow', shadowCanvas);
    }
  }

  create() {
    // Transición suave hacia ConveyorScene
    this.scene.start('ConveyorScene');
  }
}
