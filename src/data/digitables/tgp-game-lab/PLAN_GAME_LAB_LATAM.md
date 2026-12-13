# 🎮 TGP GAME LAB — LATAM EDUTAINMENT
## Plan Maestro · Bichonautas Gastronómicos

> **Status:** Plan listo — esperando aprobación para ejecutar  
> **Stack:** Astro 7 + Phaser 3 + GSAP (ya instalado) + Rive  
> **Estética:** Diorama isométrico 2.5D · Toy-Box Nintendo · Clay & Vinyl

---

## 1. CONCEPTO — "BICHONAUTAS GASTRONÓMICOS"

Seis personajes-bicho con carácter propio recorren los biomas de Latinoamérica. Cada bichonauta es nativo de un bioma y tiene hambre de un plato típico. El jugador ayuda a cada uno a **encontrar su comida eligiendo el bioma correcto**.

### Los 6 Bichonautas (assets ya generados ✅)

| Personaje | Bioma | Comida Típica | Personalidad |
|---|---|---|---|
| 🦙 **Llama Andina** | Andes / Cordillera | Papa a la Huancaína, Locro | Alegre, coqueta, expresiva |
| 🦫 **Carpincho Viajero** | Humedales / Pantanal | Asado, Feijoada | Relajado, aventurero |
| 🦔 **Quirquincho Serrano** | Monte Árido / Quebrada | Humita, Tamales | Intelectual, sabio, con gafas |
| 🐋 **Ballena Franca Austral** | Mar Patagónico | Centolla, Mariscos | Exuberante, saltarina, festiva |
| 🐧 **Pingüino Patagónico** | Estepa / Antártida | Cordero Patagónico | Nervioso, ansioso, tierno |
| 🦜 **Tucán Misionero** | Selva Misionera | Chipá, Mbejú, Açaí | Maniaco, histriónico, impulsivo |

Cada bichonauta tiene **6 expresiones** renderizadas: Alegría · Sorpresa · Duda · Risa · Susto · Enojo

---

## 2. MECÁNICAS (3 fases)

### FASE 1 · Conveyor — Cinta Latam (Vertical Slice)
```
[CINTA DE COMIDAS] ──drag & drop──▶ [DIORAMA BIOMA CORRECTO]
arepa ─────▶ 🏔️ Andes (Llama espera → expresión ALEGRÍA)
ceviche ───▶ 🌊 Pacífico 
asado ─────▶ 🌿 Pampa (Carpincho espera → expresión ALEGRÍA)
chipa ─────▶ 🌴 Selva (Tucán espera)
```
- Si es incorrecto → bichonauta hace ENOJO o DUDA
- Si tarda +6 segundos → SUSTO + pista visual progresiva

### FASE 2 · Merge — Fusión Precolombina
```
Maíz + Piedra → Masa → Tamal → 🗺️ Desbloquea región Mesoamérica
Cacao + Agua → Bebida sagrada → 🏛️ Desbloquea Chichén Itzá
Papa + Fuego → Papa seca → ⛰️ Desbloquea cultura Andina
```

### FASE 3 · Unblock — Excavación por Biomas
Bloques de tierra/selva cubren un monumento. Se despejan en orden lógico:
Agua → río; Piedra → base; Sol → revela templo completo.

---

## 3. ARQUITECTURA DE CARPETAS (a crear)

```
WEB FINAL 2026/
├── src/
│   ├── data/digitables/tgp-game-lab/
│   │   ├── PLAN_PROTOTIPADO_TGP.md         ← ya existe
│   │   ├── bichonautas.ts                  ← NUEVO: datos personajes/biomas
│   │   └── alimentos-latam.ts              ← NUEVO: catálogo de comidas
│   │
│   ├── components/game/                    ← NUEVO módulo
│   │   ├── phaser/
│   │   │   ├── PhaserCanvas.astro          ← wrapper con dynamic import
│   │   │   └── scenes/
│   │   │       ├── PreloaderScene.ts       ← carga asíncrona lazy
│   │   │       ├── MenuScene.ts            ← selección bichonauta
│   │   │       └── ConveyorScene.ts        ← mecánica Fase 1
│   │   ├── ui/
│   │   │   ├── BichonautaPanel.svelte      ← panel expresión con GSAP
│   │   │   └── FichaDesbloqueada.svelte    ← tarjeta al acertar
│   │   └── rive/
│   │       └── BichonautaRive.svelte       ← placeholder Fase 2
│   │
│   └── pages/digitables/
│       └── bichonautas-latam.astro         ← página del juego
│
├── public/game/                            ← NUEVO assets estáticos
│   ├── characters/
│   │   ├── llama/        (llama-full.png + llama-expressions.png)
│   │   ├── carpincho/
│   │   ├── quirquincho/
│   │   ├── ballena/
│   │   ├── pinguino/
│   │   └── tucan/
│   ├── foods/            (arepa, ceviche, locro, feijoada, chipa…)
│   ├── biomes/           (dioramas isométricos webp por bioma)
│   └── ui/               (botones, marcos, HUD)
│
└── scripts/assets/                         ← NUEVO pipeline Python
    ├── README.md
    ├── requirements.txt
    └── process_sprites.py                  ← listo, sin ejecutar aún
```

---

## 4. DEPENDENCIAS A INSTALAR

| Librería | Estado | Propósito |
|---|---|---|
| `gsap ^3.15.0` | ✅ Ya instalada | Animaciones UI, rebotes, fichas |
| `phaser ^3.90.0` | ❌ **Falta instalar** | Motor 2D, scenes, drag & drop, physics |
| `@rive-app/canvas ^2.23.0` | ❌ **Falta instalar** | Expresiones animadas stateful (Fase 2) |

**Estrategia:** Phaser se importa **solo en la página del juego** via `import('phaser')` dinámico. El bundle editorial del sitio no crece.

---

## 5. SCRIPT PYTHON — process_sprites.py

**Ubicación:** `scripts/assets/process_sprites.py`  
**Input:** Colocar las 6 láminas de Nano Banana en `scripts/assets/input/`  
**No ejecutar hasta tener las imágenes fuente en la carpeta input.**

**Qué hace:**
1. Detecta cada imagen de personaje por nombre de archivo
2. Recorta el cuerpo completo (lado izq) → `{personaje}-full.png`
3. Detecta cuadrícula 3×2 de expresiones → extrae cada celda
4. Aplica `rembg` para eliminar fondo blanco con bordes suaves
5. Exporta spritesheet ordenado → `public/game/characters/{personaje}/`
6. Genera `manifest.json` con coordenadas de cada expresión

```python
EXPRESSIONS = {
  0: "alegria",  1: "sorpresa",  2: "duda",
  3: "risa",     4: "susto",     5: "enojo"
}
```

**requirements.txt:** `Pillow>=10.0`, `rembg>=2.0.50`, `numpy>=1.24`

---

## 6. PLAN DE 4 SPRINTS

```
SPRINT 0 (Hoy — pendiente aprobación):
  → Instalar phaser y @rive-app/canvas
  → Crear estructura de carpetas (vacías, sin assets)
  → Crear bichonautas.ts y alimentos-latam.ts con datos
  → Crear process_sprites.py (sin ejecutar)
  → Crear PhaserCanvas.astro placeholder
  → Crear bichonautas-latam.astro (página mínima)

SPRINT 1 (Cuando lleguen assets de Nano Banana):
  → Ejecutar process_sprites.py sobre las láminas
  → Cargar sprites en PreloaderScene de Phaser
  → Implementar ConveyorScene con drag & drop real

SPRINT 2:
  → GSAP para FichaDesbloqueada animada
  → Sistema de puntos / racha / modo niño vs adulto
  → Audio con Howler (ya instalado ✅)

SPRINT 3:
  → @rive-app/canvas para expresiones animadas
  → MergeScene como segunda escena de Phaser
  → Capacitor bundle para Google Play
```

---

## 7. PROMPT PARA NANO BANANA — Fórmula Fija

**Para comidas (coleccionables):**
```
[Comida: "A delicious golden arepa cornbread"], stylized 3D 
toy-box aesthetic inspired by Super Mario Wonder, vibrant 
saturated colors, chunky rounded proportions, soft clay and 
vinyl texture, isometric game asset, isolated on a clean solid 
white background, soft studio lighting, 8k resolution, no text.
```

**Para biomas/dioramas:**
```
Isometric 2.5D diorama of [Bioma: "Andean mountain village"], 
toy-box Nintendo aesthetic, vibrant saturated palette, clay 
textures, tiny cute animals visible, warm studio lighting, 
no text, 16:9 horizontal.
```

---

## 8. POV SUPERADOR — Por Qué Este Stack

**Phaser 3 vs Three.js / Unity WebGL:**
El proyecto ya usa Three.js para los grafos de conocimiento. Mezclarlos crearía conflictos de WebGL context. Phaser = ~1MB gzipped, tiene arcade physics + drag & drop + spritesheets nativos, y Capacitor exporta WebView → Google Play directo.

**Rive vs Lottie para expresiones:**
Rive es **interactivo**: cambia de estado (`alegria → susto`) en runtime según eventos del juego. Lottie solo reproduce animaciones lineales. Para bichonautas reactivos, Rive es el estándar de la industria (Duolingo, Headspace).

**Conveyor como Fase 1:**
Valida la hipótesis más importante: ¿el jugador entiende que debe llevar la comida al bichonauta correcto? El Merge requiere más assets intermedios y tarda más en validar el loop.
