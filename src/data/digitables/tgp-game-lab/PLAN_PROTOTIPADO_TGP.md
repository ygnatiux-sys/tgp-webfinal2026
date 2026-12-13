# Plan Maestro de Migración, Stack y Prototipado de Juegos (Edutainment 2D)

## 1. Contexto y Objetivo del Proyecto
- **Temática:** Historia y Geografía (formato visual, cero dependencia de lectura fluida en el gameplay).
- **Público Objetivo Dual:** Niños (4–8 años, modo exploración sin reloj) y Adultos (modo desafío diario con límite de movimientos y racha).
- **Meta Comercial:** Empaquetar juegos existentes y nuevos prototipos para publicación y monetización (Freemium / Pase de Expedición) en **Google Play Store**.

## 2. Stack Tecnológico Definido (Liviano y Optimizado para Agentes IA)
- **Motor 2D Principal:** Phaser 3 (`phaser`) sobre Vite + TypeScript/JavaScript.
- **Animaciones de Interfaz / Transiciones:** GSAP (`gsap`) para menús, fichas desbloqueables y efectos cinemáticos.
- **Empaquetado Nativo para Google Play:** Capacitor (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`) para exportar archivos `.aab` sin reescribir código.
- **Alternativa Nativa (Solo Fase 2 opcional):** Flutter + Flame (`flame`) únicamente si se requiere arquitectura nativa pura más adelante.

## 3. Estructura de Carpetas del Laboratorio de Pruebas
El agente debe organizar la carpeta raíz bajo la siguiente arquitectura modular para probar mecánicas y migrar juegos existentes sin mezclar código:

```text
/tgp-game-lab
├── PLAN_PROTOTIPADO_TGP.md       # Este documento rector (ADN #1)
├── /legacy-games                 # Carpeta donde se depositan los juegos ya creados para auditar y migrar
├── /core-engine                  # Código compartido (sistema de audio, guardado local, selector Modo Niño/Adulto, skins)
├── /prototypes                   # Escenas jugables independientes de las 4 mecánicas modernas
│   ├── 01-sort-unblock/          # Mecánica 1: Ordenamiento y despeje de reliquias/bloques
│   ├── 02-geo-reveal/            # Mecánica 2: Deducción espacial y revelado progresivo de mapas/obras
│   ├── 03-conveyor-flow/         # Mecánica 3: Cinta transportadora de clasificación rápida
│   └── 04-history-merge/         # Mecánica 4: Fusión evolutiva (Merge-2) de civilizaciones
└── /mobile-build                 # Configuración de Capacitor para compilación Android (.aab)
```

---

## 6. Catálogo de Referencia Rápida: Top 5 Mecánicas de Juego (Histo-Geo)

Regla mnemotécnica para diseñar nuevos niveles sobre **Phaser 3**: todas comparten el mismo motor base, cambiando únicamente la dinámica de movimiento en pantalla:
**1) Ordenar, 2) Cinta que corre, 3) Destapar foto, 4) Juntar de a dos, 5) Correr y saltar.**

| # | Mecánica (Engine Concept) | Dinámica Central | Ejemplo Aplicado a Historia y Geografía (Latam / Mundo) |
| :--- | :--- | :--- | :--- |
| **1** | **Despeje y Ordenamiento** (*Sort & Unblock*) | Mover bloques que estorban o agrupar piezas mezcladas en contenedores por categoría antes de que se llene el tablero. | Clasificar reliquias mezcladas (cerámica inca, códices mayas, mates guaraníes) arrastrándolas rápido hacia su pirámide o región correspondiente. |
| **2** | **Cinta Transportadora** (*Conveyor / Flow*) | Las piezas avanzan sin parar por una cinta o río y deben desviarse o encastrarse en su destino antes de salir de pantalla. | Por un río bajan comidas típicas (ceviche, locro, arepa, feijoada) o fauna (llama, carpincho, tapir) y hay que soltarlos dentro de la silueta de su país o bioma antes de que caigan por la cascada. |
| **3** | **Revelación por Pistas** (*Geo-Reveal / Zoom Out*) | Una imagen o mapa comienza cubierto por baldosas o muy ampliado; cada acierto destapa una sección hasta identificar el objetivo. | Se muestra un fragmento mínimo de Machu Picchu o de un mapa de la Patagonia; al encastrar siluetas de provincias o pistas climáticas/fauna, se descubre la escena completa. |
| **4** | **Fusión Evolutiva** (*Merge-2*) | Arrastrar y combinar dos elementos iguales o básicos en una grilla para fabricar un objeto o concepto más avanzado. | Combinar *Maíz + Piedra → Harina*; luego *Harina + Harina → Arepa o Tamal*, desbloqueando en el mapa la cultura originaria que lo creó. |
| **5** | **Carrera de Obstáculos** (*Endless Runner / Reflejos*) | El personaje avanza solo hacia adelante y el jugador toca la pantalla para saltar obstáculos y recolectar ítems. | Un chasqui inca o un escarabajo egipcio corre por un sendero de montaña saltando grietas mientras recolecta quipus, llamas doradas o monedas antiguas para sumar puntos. |

### Guía de Referencia Detallada (Plantilla Base para Nuevos Prototipos)
1. **Despeje y Ordenamiento (*Sort & Unblock*):** Mover bloques que estorban o agrupar cosas mezcladas en contenedores por categoría (ej.: reliquias incas, códices mayas y mates guaraníes arrastrados a su pirámide/región antes de que se llene la pantalla).
2. **Cinta Transportadora (*Conveyor / Flow*):** Las piezas avanzan sin parar por una cinta o río y hay que desviarlas o atraparlas a tiempo (ej.: comidas típicas o fauna nativa bajando por un río hacia la silueta de su país antes de caer por la cascada).
3. **Revelación por Pistas (*Geo-Reveal / Zoom Out*):** Una foto o mapa empieza tapado o muy ampliado, y cada acierto destapa un pedazo hasta adivinar qué es (ej.: un ladrillo de Machu Picchu o fragmento de la Patagonia que se abre al encastrar provincias o pistas de clima/fauna).
4. **Fusión Evolutiva (*Merge-2*):** Juntar dos elementos iguales o básicos para fabricar uno más avanzado (ej.: `Maíz + Piedra → Harina`, `Harina + Harina → Arepa/Tamal`, desbloqueando la cultura en el mapa).
5. **Carrera de Obstáculos (*Endless Runner / Reflejos*):** Un personaje avanza solo y el jugador toca para saltar obstáculos y juntar premios (ej.: escarabajo egipcio o chasqui inca saltando grietas mientras junta quipus, llamas doradas o monedas antiguas).

> **Protocolo de diseño:** Cada vez que iniciemos un nuevo juego edutainment, usar esta Sección 6 como plantilla base para recomendar primero cuál de estas 5 mecánicas conviene más según el tema, el público objetivo (Niños 4–8 vs. Adultos +25) y el material visual disponible.
