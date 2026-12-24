# BLUEPRINT_ATLAS_LENTES.md — TGP Atlas Causal (Arquitectura por Lentes)

## 0. Regla obligatoria antes de escribir código (Auditoría de contexto)
Antes de crear o modificar archivos, el agente debe auditar el repositorio actual y entregar un resumen breve con:
1. Mapa de rutas actuales (`/`, `/sala/[slug]`, `/puzzles/[tema]`, `/entidad/[slug]` o equivalentes).
2. Qué componentes de React Flow, filtros, mapas y paneles laterales ya existen y pueden reutilizarse.
3. Qué estructura de datos (columnas de D1 / JSON / campos de Wikidata, imágenes y aristas) alimenta actualmente a las salas.

**Regla de ejecución por fases:** Implementar **UNA SOLA FASE por vez**. Al terminar cada fase, detenerse, indicar cómo probarla y esperar confirmación del autor antes de pasar a la siguiente. Nunca romper fases ya aprobadas.

---

## Principios transversales del sistema
- **Identidad visual única:** fondo negro carbón (`#0D0E10`), tarjetas gris Material oscuro (`#16171A` / `#1E2024`), bordes finos (`1px solid rgba(255,255,255,0.08)`), acento ámbar sobrio (`#D4A359`), títulos en `Gloock` y lectura/interfaz en `Plus Jakarta Sans`.
- **Ruteo lógico centralizado:** la raíz `/` es SIEMPRE la portada curatorial de salas del Atlas. Cualquier vista interna (sala, puzzle, mapa causal, mesa de disección o ficha) debe incluir un acceso persistente para volver a `/` ("← Todas las salas" + marca `ATLAS TGP` cliqueable).
- **Lentes aislados sobre un mismo grafo:** cada estilo visual de este plan se implementa como un **filtro/lente intercambiable** (`lensId`) que cambia el tipo de nodo, el estilo de las aristas y el acomodado espacial sin duplicar datos ni romper el motor base de React Flow.
- **Tope de legibilidad:** diseñar los lentes pensando en salas curatoriales de **10 a 50 entidades**.
- **Lenguaje editorial:** jamás mostrar nombres de librerías técnicas en la interfaz del lector (reemplazar etiquetas como "Flujos D3" o "Radiografía Sigma" por "Flujos", "Red de vínculos" o nombres editoriales claros).

---

## FASE 0: Cimientos, Portada a Color, Ruteo Maestro y Riel Lateral
**Objetivo:** dejar impecable la entrada del sitio, asegurar que todas las vistas vuelvan a Home y preparar la cabina limpia donde vivirán los 6 lentes.

### Tareas concretas
1. **Ruteo lógico infalible:**
   - Garantizar que `/` muestre siempre la portada Bento del Atlas (sin inicializar React Flow en `/`).
   - En todas las vistas internas (`/sala/[slug]`, vistas de Puzzle, Mapas Causales y fichas de entidad), agregar un encabezado compacto o botón superior izquierdo fijo `← Volver al Atlas` que regrese siempre a `/`.
   - Verificar que el botón de retroceso del navegador (`history.back`) funcione sin ciclos rotos entre `/`, sala y ficha.

2. **Mejora de tarjetas en la portada (`/`):**
   - Mostrar las fotografías/grabados de las salas **a color por defecto** (eliminando el filtro gris permanente), con un degradado inferior muy sutil para mantener legibles los créditos de Wikimedia.
   - **Interacción al pasar el cursor (hover):**
     - Transición suave (`duration-500 ease-out`) con leve acercamiento de imagen (`scale-[1.03]`), iluminación sutil del borde en tono ámbar y aparición/activación de un **botón de acción claro y visible** (`Explorar sala →` en píldora ámbar o contorno de alto contraste) en la esquina inferior de la ficha.
     - *(Opcional configurable en una sola clase CSS)*: dejar preparada una variante `hover:grayscale` por si el autor quiere probar el viraje de color a blanco y negro, pero dejar **color vivo con foco luminoso** como comportamiento inicial.

3. **Cabina limpia dentro de cada sala (sin tapar el grafo):**
   - El lienzo de React Flow debe ocupar el **100% del área útil** al entrar.
   - **Riel vertical izquierdo fijo (~52px de ancho)** con iconos sobrios y etiquetas emergentes (*tooltips*):
     - `Inicio` (vuelve a `/`).
     - `Lentes` (despliega el selector de los 6 estilos visuales).
     - `Territorio` (abre o cierra el mapa geográfico en un **cajón deslizable derecho** de 35% de ancho, cerrado por defecto para no tapar el grafo; se cierra con `Esc`).
     - `Filtros` (ejes temáticos / épocas).
     - `Expediente` (panel rápido del nodo seleccionado con botón claro `Abrir ficha completa →` hacia su página propia).
     - `Lienzo limpio` (oculta controles flotantes para lectura pura).
   - Quitar la división permanente 50/50 del mapa y reemplazar el minimapa de bloques de colores por un control discreto o plegable.

### Criterio de prueba para aprobar Fase 0
- Entro a `/`, veo las salas a color, paso el mouse y se ve la transición + botón claro `Explorar sala →`.
- Entro a cualquier sala (por ejemplo, Tango o Expansión Ultramarina), el grafo ocupa toda la pantalla sin que el mapa lo tape, puedo abrir y cerrar el mapa desde el icono izquierdo, y desde cualquier rincón vuelvo siempre a `/` en un clic.

---

## FASE 1: Lente "Flowsint" — Mesa de Investigación Forense
**Inspiración verificada:** Flowsint (estación de investigación de entidades con foco de red, expansión progresiva y línea de tiempo vinculada).
**Para qué sirve en TGP:** seguir rastros históricos, descubrir quién conecta mundos distintos y cruzar el grafo con fechas exactas.

### Tareas concretas
1. **Activar filtro:** añadir la opción `Expediente (Flowsint)` en el selector de Lentes del riel izquierdo.
2. **Diseño de nodo `flowsintNode`:**
   - Tarjeta compacta gris Material (`#16171A`) con borde fino, cabecera de color sutil según tipo de entidad (`Persona`, `Lugar`, `Obra`, `Institución`, `Hito`) con icono minimalista y pequeño retrato circular o cuadrado a la izquierda si existe imagen de Wikimedia.
   - Debajo del título: año/rango cronológico, código Wikidata discreto y contador pequeño de conexiones (ej. `4 vínculos`).
3. **Foco de vecindario (reducción instantánea de ruido):**
   - Al hacer clic o pasar el cursor sobre un nodo, ese nodo y sus vecinos directos (1 grado) se iluminan con borde y aristas en ámbar; el resto de la sala baja suavemente a opacidad `0.18`.
   - Clic en el fondo vacío restaura la sala completa.
4. **Expansión controlada ("Seguir el rastro"):**
   - Botón discreto `+` o menú contextual en el nodo seleccionado para aislar solo su red inmediata o desplegar conexiones secundarias sin perder el foco.
5. **Franja de Línea de Tiempo sincronizada:**
   - Barra horizontal delgada y plegable en la base inferior del lienzo que marca los años presentes en la sala (ordenados cronológicamente).
   - Al mover el cursor o seleccionar un tramo temporal en esa franja, se resaltan únicamente los nodos y vínculos de ese periodo.

### Criterio de prueba para aprobar Fase 1
- Selecciono el lente `Expediente (Flowsint)` dentro de una sala.
- Al tocar un personaje (ej. Astor Piazzolla o Colón), el resto se atenúa y veo nítidamente su red directa.
- Puedo desplegar la línea de tiempo inferior y filtrar visualmente un tramo de años sin salir del grafo.

---

## FASE 2: Lente "brober" — Galería y Archivo Visual
**Inspiración verificada:** brober (archivo visual y portafolio basado en nodos fotográficos sobre lienzo libre).
**Para qué sirve en TGP:** lectura contemplativa y museográfica de retratos, arquitectura, sitios arqueológicos y documentos visuales sin recargar la pantalla de texto.

### Tareas concretas
1. **Activar filtro:** añadir la opción `Galería (brober)` en el selector de Lentes del riel izquierdo.
2. **Diseño de nodo `galleryNode`:**
   - Eliminar cajas con exceso de texto: el nodo es una **lámina fotográfica limpia** (proporción vertical 4:5 o cuadrada según la imagen) con marco ultrafino y sombra profunda sobre el fondo carbón.
   - Si la entidad no tiene imagen en Wikimedia/R2, generar una lámina tipográfica elegante en `Gloock` con el año gigante de fondo a muy baja opacidad.
   - Debajo de la imagen, solo dos líneas limpias: título en `Gloock` y año/territorio en `Plus Jakarta Sans`.
   - Al pasar el cursor, aparece una micro-etiqueta flotante con el resumen breve y acceso directo a la ficha.
3. **Aristas mínimas y orgánicas:**
   - Reemplazar etiquetas largas sobre las líneas por curvas *Bézier* muy finas y translúcidas; el texto del vínculo solo aparece al pasar el cursor sobre la línea o al seleccionar uno de sus dos nodos.
4. **Acomodado con aire de sala de exposición:**
   - Mayor separación entre nodos (espaciado generoso para evitar superposiciones de retratos) y zoom semántico suave: al alejar el plano se ve una constelación fotográfica limpia; al acercar se leen los epígrafes.

### Criterio de prueba para aprobar Fase 2
- Cambio al lente `Galería (brober)` en la misma sala (sin recargar la página).
- Las cajas técnicas desaparecen y el grafo se transforma en un muro de museo con retratos/imágenes limpias, líneas sutiles y epígrafes en `Gloock`.
- Hacer clic en cualquier lámina sigue abriendo el panel de expediente y permite ir a la ficha completa o volver a `/`.

---

## Estado de implementación (Fases 1 a 6 completadas)

- **FASE 1 — Lente `Expediente forense (Flowsint)` (Completada):** foco de vecindario (1/2 grados), línea temporal sincronizada y atenuación contextual (`FlowsintNode.tsx`, `FlowsintTimelineBar.tsx`).
- **FASE 2 y 2.5 — Lente `Galería visual (brober)` (Completada):** láminas fotográficas B&W→color, placas tipográficas, Mesa de luz por doble clic, Visita guiada cronológica con pausa inteligente y agrupación por columnas de época (`GalleryNode.tsx`).
- **FASE 3 — Lente `Esquema de atributos (ChartDB)` (Completada):** tarjetas-tabla editoriales (`SchemaTableNode.tsx`, `schemaLayout.ts`) con cabecera tonal por tipo de entidad, título `Gloock`, chip Wikidata, filas en `Inter` plegables en 1 clic sin saltos, aristas ortogonales `smoothstep` y modo compacto automático en salas densas.
- **FASE 4 — Lente `Fuerzas e impacto (DoubleLoop)` (Completada):** árbol causal horizontal (`ImpactNode.tsx`, `impactLayout.ts`) con dirección normalizada izquierda → derecha para conectores retrospectivos (`DERIVA_DE`), tamaño graduado por centralidad real (`← N causas · M efectos →`), cadena causal completa en dos tonos (azul acero / salvia) y filtro `Solo hitos bisagra`.
- **FASE 5 — Lente `Tensiones y tesis (Ameliorate)` (Completada):** clasificación semántica de aristas (`TensionNode.tsx`, `tensionLayout.ts`) en rupturas (terracota punteada), continuidades (azul acero continua) y resonancias (lavanda fina), contador de fuentes verificadas y filtros instantáneos por familia.
- **FASE 6 — Lente `Lecturas y fuentes (Clay Read Bookgram)` (Completada):** fichas verticales estilo catálogo bibliográfico (`BookgramNode.tsx`, `bookgramLayout.ts`), distinción de `OBRA PRIMARIA`, toggle `Solo obras y fuentes` y cajón lateral `Bibliografía de la sala (N)` deduplicado con filtrado interactivo sobre el grafo.
- **FASE 7A — Hacks editoriales de alto valor (Completada):** panel `Contraste de posturas` en `Ameliorate`, pestaña `Ruta de lectura` cronológica en `Bookgram` con centrado suave de cámara y botón `Copiar esquema` (tabla Markdown ordenada) en `ChartDB`.
- **FASE 7B — Cierre definitivo y micro-pulido (Completada · 100 %):** panel `Síntesis del rastro` en `Flowsint` (`flowsintTrace.ts`), botón `Encuadrar cadena` con `maxZoom: 1.12` en `DoubleLoop`, auto-ocultamiento de la píldora `Zoom semántico` y espaciado equilibrado en salas de `≤ 30` nodos.
