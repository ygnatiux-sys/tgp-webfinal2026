# BLUEPRINT-MESA-DISECCION-GRAFO.md
Proyecto: TGP Grafo (`grafo.thegreatpuzzleproject.com`)
Objetivo: Incorporar una nueva vista de trabajo ("Mesa de Disección", inspirada en Six Degrees of Francis Bacon) para análisis histórico, recorte de subgrafos y redacción de libros asistida por IA, de forma 100 % ADITIVA.

---

## 0. REGLAS INVIOLABLES PARA EL AGENTE (LEER ANTES DE ACTUAR)
1. **MODO ESTRICTAMENTE ADITIVO:** Prohibido borrar, renombrar, refactorizar o "limpiar" las vistas existentes (Árbol/Cosmos, Red Orbital 3D, Línea Temporal, Mapa Geográfico, Red Cytoscape con retratos, Métricas Sigma, Bento/Fichas ni el proyecto `atlas`).
2. **NO TOMAR DECISIONES SILENCIOSAS:** Si encontrás nombres de tablas, columnas o endpoints distintos a los esperados, DETENETE, informalo y pedí confirmación antes de escribir código.
3. **CAMBIOS GRANULARES CON CHECKPOINTS:** Ejecutá UNA sola subfase por vez (1A → 1B → 1C → 1D). Al terminar cada subfase, entregá un reporte breve en español claro (sin jerga técnica sin traducir) y ESPERÁ aprobación explícita de Xavier antes de pasar a la siguiente.
4. **ESTÉTICA OBLIGATORIA:** Mantener estrictamente la paleta oscura de TGP (superficies oscuras tipo `#121413` / `#161513`, acentos ámbar/cobre/dorado envejecido, tipografía limpia y legible). Nunca usar fondos claros ni colores estridentes que rompan el modo oscuro.
5. **CERO SERVICIOS NUEVOS DE PAGO:** No sugerir ni instalar Neo4j, BigQuery ni bases de grafos externas. Todo debe operar sobre el stack existente (Astro/Svelte/React según corresponda en el repo, Cytoscape.js en el navegador, Cloudflare D1/R2 y Workers/endpoints actuales).

---

## 1. CONTEXTO DEL PROYECTO Y META
- El sistema actual ya gestiona nodos y aristas con capas `analitica` y `analogica`, y ya calcula puentes de intermediación (`betweenness`) en la vista `Σ`.
- La meta de Xavier no es un grafo decorativo para público general, sino una **centralita privada de investigación y tesinas** para producir libros (historia argentina, tango, esoterismo, historia de las ideas, sitios arqueológicos).
- Esta nueva vista debe funcionar en **dos velocidades**:
  1. Primero: disección limpia y rápida sin imágenes pesadas (recortar 5–15 nodos, filtrar por grados de separación, ver puentes y ausencias).
  2. Después: enviar ese recorte estructurado al `+ Asistente` (Gemini Flash) para generar hipótesis, esquemas de capítulo o crónicas ancladas estrictamente en las aristas seleccionadas.

---

## 2. PLAN GRANULAR POR SUBFASES

### FASE 1A — Auditoría de solo lectura (NO EDITAR ARCHIVOS)
Objetivo: Mapear la realidad exacta del repositorio antes de tocar nada.
Tareas:
1. Identificar el framework frontend, el archivo de la barra lateral izquierda (donde están los 8–9 íconos de vistas) y cómo se registra una vista nueva.
2. Ubicar la fuente real de datos del grafo (esquema de tablas D1, nombres exactos de columnas de nodos y aristas, o endpoints API que alimentan Cytoscape).
3. Ubicar dónde está implementado el cálculo de "Puentes de Intermediación" (vista `Σ`) para reutilizar su lógica sin duplicar ni romper nada.
4. Inspeccionar qué hace actualmente el botón `+ Asistente` (qué modelo llama, qué contexto recibe hoy y dónde vive su endpoint).
5. Verificar si ya existe conexión activa o variable de entorno hacia la base Turso (`tgp-rag-corpus`) desde este worker/proyecto.

**Entregable obligatorio de Fase 1A:**
Un resumen claro en español con 5 bloques cortos (1 por punto anterior) + lista exacta de los archivos nuevos que proponés crear en Fase 1B.
**CHECKPOINT 1A: DETENERSE Y ESPERAR APROBACIÓN DE XAVIER.**

---

### FASE 1B — Nueva vista "Mesa de Disección" (Solo lectura, estilo Six Degrees)
Objetivo: Agregar un nuevo ícono en la barra lateral izquierda que abra una vista limpia en Cytoscape.js usando los mismos datos actuales, sin alterar ninguna otra vista.
Requisitos funcionales:
1. **Nuevo ícono en barra lateral:** Etiqueta `Mesa de Disección` (modo estudio crudo).
2. **Lienzo limpio (sin fotos):** Nodos como círculos simples coloreados por categoría/tipo (tamaño proporcional a conexiones), etiquetas limpias siempre legibles, aristas finas con diferencia visual clara entre capa `analítica` (línea continua) y `analógica` (línea punteada).
3. **Barra superior fija de filtros (estilo Six Degrees):**
   - Buscador/selector de **Nodo Pivote** (centro de análisis).
   - Selector de **Grados de Separación:** `1 grado`, `2 grados`, `3 grados` o `Todos` (calculado en cliente con BFS/Cytoscape desde el nodo pivote).
   - Filtro de **Rango de Años** (desde – hasta).
   - Filtro de **Capa de Aristas:** `Todas`, `Solo Analítica (contacto/transmisión real)`, `Solo Analógica (paralelo estructural)`.
   - Control de **Límite visible** (por defecto tope de 100 nodos para evitar saturación visual cuando crezca la base).
4. **Selección de recorte (subgrafo):** Permitir seleccionar manualmente un grupo de nodos (clic + Shift o lazo/caja de selección) y mostrar un contador discreto: `Recorte activo: X nodos · Y aristas`.

**Entregable obligatorio de Fase 1B:**
Lista de archivos creados/modificados (debe tocar el mínimo indispensable fuera de los archivos nuevos) + instrucciones breves para probar la vista en local.
**CHECKPOINT 1B: DETENERSE Y ESPERAR APROBACIÓN DE XAVIER.**

---

### FASE 1C — Panel Acordeón Izquierdo + Lentes Matemáticos
Objetivo: Incorporar el panel lateral plegable (inspirado en Six Degrees of Francis Bacon) dentro de la "Mesa de Disección" con herramientas de descubrimiento histórico.
Requisitos funcionales:
1. **Panel lateral izquierdo plegable con 3 secciones en acordeón:**
   - **Sección 1 — Entidad seleccionada:** Nombre, fechas, breve síntesis histórica, enlaces externos disponibles (ej. Wikidata/Wikipedia) y espacio preparado (`slot`) para listar PDFs vinculados de Turso (si la conexión ya existe en Fase 1A, conectarlo en modo solo lectura; si no, dejar marcador limpio para Fase 2).
   - **Sección 2 — Lentes de Análisis (cálculo matemático en Cytoscape, cero gasto de IA):**
     - *Puentes de Intermediación:* resalta y agranda los nodos bisagra del subgrafo visible (reutilizando la lógica verificada en Fase 1A).
     - *Camino más corto (Saltos múltiples):* permitir elegir Nodo A y Nodo B, ejecutar Dijkstra/ruta mínima en Cytoscape (respetando el filtro Analítica/Analógica) e iluminar únicamente la cadena intermedia, atenuando el resto.
     - *Detector de Ausencias:* resaltar con línea punteada de alerta los pares de nodos visibles que comparten al menos 2 vecinos en común y coinciden en una ventana temporal configurable (ej. ±30 años) pero NO tienen arista directa entre sí.
   - **Sección 3 — Preparación de Edición (solo maqueta visual en esta fase, sin escribir aún en D1 hasta Fase 1D).**

**Entregable obligatorio de Fase 1C:**
Confirmación de pruebas sobre el dataset actual (ej. validar que detecta la separación entre las dos islas actuales y calcula el camino más corto entre dos autores de la isla izquierda).
**CHECKPOINT 1C: DETENERSE Y ESPERAR APROBACIÓN DE XAVIER.**

---

### FASE 1D — Edición segura de aristas en D1 + Puente del recorte al `+ Asistente` (Flash)
Objetivo: Volver operativa la mesa como centralita de investigación y escritura.
Requisitos funcionales:
1. **Creación/Edición de aristas desde el panel acordeón:**
   - Formulario simple: Nodo Origen, Nodo Destino, Capa (`analítica` / `analógica`), Tipo de relación (respetando exactamente la taxonomía existente en D1), Año/Período y Nota de fuente.
   - Endpoint seguro protegido (reutilizando la autenticación/Zero Trust actual) que inserte o actualice la fila en D1 sin alterar ni borrar columnas existentes.
   - Refresco inmediato del grafo en pantalla tras guardar.
2. **Puente "Analizar recorte con Flash" (integrado al `+ Asistente`):**
   - Botón activo cuando hay un subgrafo recortado (recomendación visible: óptimo entre 5 y 15 nodos; advertencia suave si supera 30 nodos para evitar respuestas genéricas).
   - Serialización limpia del recorte en JSON/texto estructurado: lista de nodos seleccionados + fechas + lista exacta de aristas con sus notas + métrica calculada (qué nodo actúa como bisagra en el recorte).
   - Selector de **3 modos de salida para Gemini Flash** con regla estricta anti-invención (*"usá exclusivamente estas aristas como columna vertebral; señalá explícitamente si falta un dato en lugar de inventarlo"*):
     1. *Detectar tensiones e hipótesis de tesis (2 a 3 ángulos).*
     2. *Proponer esquema de capítulo/subcapítulo basado en el recorte.*
     3. *Redactar microcrónica verificada del puente (300–400 palabras).*
   - Botón `Copiar en Markdown` para llevar el resultado directo a los borradores de libros.

**Entregable obligatorio de Fase 1D:**
Prueba de extremo a extremo: crear una arista de prueba (o simular en local), seleccionar un recorte de 5 a 8 nodos y verificar la salida estructurada de Flash en Markdown.
**CHECKPOINT 1D: FIN DE FASE 1. ESPERAR INDICACIÓN PARA FASE 2 (Cruce con 1.500 PDFs de Turso + capa narrativa tipo Kindred Britain Stories).**
