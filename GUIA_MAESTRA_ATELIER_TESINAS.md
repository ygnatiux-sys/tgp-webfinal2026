# 🏛️ GUÍA MAESTRA DE INGENIERÍA: Sistema "Atelier de Tesinas + GraphRAG Privado (D1/R2)"

> **REGLA DE EJECUCIÓN DE ESTA GUÍA**: Los esquemas SQL y los Prompts de Fase 1 (Gemini Flash), Fase 2 (Gemini Pro Compilador Grounded) y Orden de Arquitectura se conservan **íntegros y en el orden exacto de ejecución**. Las secciones de contexto orientan la orquestación sin alterar los prompts canónicos.

---

## 🧭 CONTEXTO ARQUITECTÓNICO: "Grafo Único + Múltiples Cuadernos de Tesina (`#ID`)"

El sistema separa el **conocimiento verificado (Grafo Global + Corpus D1/R2)** de las **narrativas dinámicas de investigación (Cuadernos de Tesina)** en **3 Capas Independientes pero Conectadas**:

1. **Capa A — El Suelo Firme (Grounding Privado en D1 + R2)**:
   - El Grafo Global (`bento_nodes`, `bento_edges`, `historical_entities`) y los buckets de Cloudflare R2 (`tgp-storage`: descargas de Wikipedia, JSONL de repositorios y PDFs/libros) constituyen la **Biblioteca de Alejandría privada**.
   - Cada vez que se inyecta un hilo nuevo, el backend cruza automáticamente cada `node_id` contra `node_grounding_corpus` / `historical_entities` / `bento_nodes` para contrastar datos dichos "de memoria" en el chat con extractos verificados propios.
2. **Capa B — El Motor de Ingesta Numerada (`#ING-0001`, `#ING-0002`...)**:
   - Cada conversación larga de Claude, ChatGPT o Gemini recibe un ID consecutivo inmutable (`#ING-0001`, `#ING-0002`...) y ejecuta 3 acciones simultáneas:
     1. Guarda el crudo intacto en R2 (`r2://tgp-storage/tgp-ingestions/ING-0042.json`).
     2. Alimenta el Grafo Global en D1 (creando nodos y aristas ponderadas, y enlazándolos automáticamente con nodos preexistentes como *Ignatius Donnelly*, *Helena Blavatsky* o *Jean-Sylvain Bailly*).
     3. Deposita la **"Pulpa + Quotes"** como una ficha numerada (`#ING-0042`) dentro del Cuaderno de Tesina elegido (`thesis_id`).
3. **Capa C — Vista Dedicada de Gran Amplitud (`/tgp-app/tesinas/` · "Atelier de Tesinas")**:
   - Interfaz a pantalla completa dividida en **3 columnas amplias (20% / 50% / 30%)**, conectada directamente al botón `📚 Dossiers` de `BentoTopBar.astro` y a la barra `SuiteNavHeader.astro`.

---

## 🔢 SECUENCIA ESTRICTA DE PROMPTS Y ESQUEMAS (EN ORDEN DE EJECUCIÓN)

### ORDEN 1: Esquema Exacto en Cloudflare D1 (`migrations/0008_atelier_tesinas_graphrag.sql`)

```sql
-- 1. Tus líneas de inspiración / Libros o Tesinas independientes
CREATE TABLE IF NOT EXISTS thesis_notebooks (
    thesis_id TEXT PRIMARY KEY,          -- ej: 'tesis-01-civilizacion-madre'
    title TEXT NOT NULL,                 -- ej: 'Hacia la Civilización Madre (1462-1882)'
    core_hypothesis TEXT,                -- Premisa central que evoluciona
    status TEXT DEFAULT 'ACTIVE',        -- ACTIVE, STANDBY, COMPILED
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. Cada hilo de Claude/GPT/Gemini con su #ID consecutivo único
CREATE TABLE IF NOT EXISTS ingestion_threads (
    ing_id INTEGER PRIMARY KEY AUTOINCREMENT, -- Genera el #1, #2, #3 consecutivo
    thesis_id TEXT NOT NULL,                  -- A qué Cuaderno de Tesina alimenta (puede moverse a otra tesis)
    source_ai TEXT,                           -- 'CLAUDE', 'GEMINI', 'CHATGPT'
    r2_raw_backup_key TEXT,                   -- Ruta en R2 con el texto crudo intacto
    stage_title TEXT,                         -- Título del tramo ingerido
    pulpa_markdown TEXT,                      -- Desarrollo conceptual limpio con tags [[node_id]]
    extracted_quotes_json TEXT,               -- Citas, obras, ediciones y páginas mencionadas
    verification_alerts_json TEXT,            -- Datos "de memoria" que requieren cruce con D1/R2
    linked_nodes_json TEXT,                   -- Array de IDs de nodos creados/tocados en este hilo
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (thesis_id) REFERENCES thesis_notebooks(thesis_id)
);

-- 3. El Puente de Grounding Privado (Cruza tus nodos con tu descarga de Wiki/Libros en D1/R2)
CREATE TABLE IF NOT EXISTS node_grounding_corpus (
    grounding_id TEXT PRIMARY KEY,
    node_id TEXT NOT NULL,               -- ej: 'immanuel_velikovsky' o 'jean_sylvain_bailly'
    source_type TEXT,                    -- 'WIKI_DUMP_D1', 'R2_BOOK_PDF', 'PRIMARY_SOURCE'
    r2_bucket_path TEXT,                 -- Ruta al archivo en tu R2
    verified_excerpt TEXT,               -- Fragmento real o datos biográficos/bibliográficos duros
    bibliographic_ref TEXT               -- Cita canónica (Autor, Obra, Ciudad, Año)
);

-- 4. Los Capítulos compilados con Gemini Pro (Listos para Scriptorium / Ebook)
CREATE TABLE IF NOT EXISTS thesis_compiled_chapters (
    chapter_id TEXT PRIMARY KEY,
    thesis_id TEXT NOT NULL,
    chapter_number INTEGER,
    title TEXT,
    source_ing_ids_json TEXT,            -- Qué hilos #ID se usaron (ej: [14, 15, 18])
    compiled_prose_markdown TEXT,        -- Texto final redactado por Gemini Pro con aparato crítico
    footnotes_json TEXT,                 -- Notas al pie verificadas contra node_grounding_corpus
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

---

### ORDEN 2: Flujo y Prompt de Fase 1 (`Flash → Grounding D1/R2 → Ficha #ING`)

1. **Paso 1 (Ingesta con Gemini Flash)**:
   - Se pega el hilo de Claude, ChatGPT o Gemini y se elige a qué `thesis_id` pertenece (o se crea una `+ Nueva Tesina` en el acto).
   - El texto crudo íntegro se respalda en R2 (`tgp-ingestions/ING-XXXX.json`).
   - Gemini Flash extrae en una sola pasada estructurada:
     - `graph_data`: `entities` y `relations` (con los 15 conectores canónicos y pesos 1–10) para el Grafo Global.
     - `thread_card`: `stage_title`, `pulpa_markdown` (con anclajes `[[node_id]]`), `extracted_quotes` (citas, obras, años) y `verification_alerts` (afirmaciones hechas "de memoria" o marcadas para verificar en el chat original).
2. **Paso 2 (Hidratación Automática de Grounding en Backend)**:
   - Antes de cerrar la transacción, el Worker busca cada `node_id` extraído dentro de `node_grounding_corpus`, `historical_entities` (FTS5) y `bento_nodes`.
   - Si encuentra extractos verificados en D1/R2, los vincula automáticamente a la ficha `#ING-XXXX`.

---

### ORDEN 3: El Prompt Maestro de Fase 2 (Gemini Pro: Compilador Grounded de Tesinas)

```markdown
Eres el Redactor Jefe y Compilador Historiográfico de The Great Puzzle Project.
Tu misión es transformar una serie de cuadernos de investigación numerados (#ING_THREADS) en un capítulo de libro/tesis de alto rigor académico, ensayístico y narrativo.

RECIBIRÁS TRES INSUMOS EN EL PAYLOAD:
1. [THESIS_HYPOTHESIS]: La premisa rectora de esta tesina o libro.
2. [INGESTED_THREADS]: Los desarrollos conceptuales, ejes dialécticos y citas preliminares acumulados en los hilos #ID del autor.
3. [PRIVATE_GROUNDING_D1_R2]: Datos duros, artículos de Wikipedia locales, extractos de libros y metadatos verificados extraídos directamente de los repositorios privados D1 y R2 del usuario, asociados a los nodos del grafo.
4. [GRAPH_EDGES]: Las relaciones de FILIACION, TENSION, PRODUCCION y RED_SOCIAL que conectan a los autores en el grafo.

REGLAS DE COMPILACIÓN Y GROUNDING ESTRICTO:
1. PRIORIDAD AL GROUNDING PRIVADO (D1/R2): Si en [INGESTED_THREADS] hay datos marcados como "de memoria", dudosos o incompletos, contrástalos con [PRIVATE_GROUNDING_D1_R2]. Usa siempre las fechas, títulos de obras, ciudades de edición y datos biográficos verificados de [PRIVATE_GROUNDING_D1_R2]. Si un dato sigue sin poder verificarse en el Grounding privado, déjalo indicado con una nota editorial `[Verificar en fuente primaria: ...]`.
2. ARQUITECTURA DIALÉCTICA: No hagas una lista cronológica aburrida de autores ("Primero estuvo X, luego Y"). Escribe prosa ensayística de nivel editorial: estructura el capítulo en torno a las tensiones, trasbordos intelectuales, mecenas, contextos políticos y disputas (usando las aristas de [GRAPH_EDGES]).
3. APARATO CRÍTICO Y CITAS (QUOTES): Incorpora las obras, ediciones y citas textuales dentro del cuerpo del texto y genera al final un bloque formal de Notas al Pie (`[^1]`, `[^2]`) respaldado por el Grounding.
4. TRAZABILIDAD DEL GRAFO E HILO: Mantén los anclajes interactivos `[[node_id]]` en la primera mención relevante de cada autor u obra en cada sección, e indica sutilmente al margen de cada subsección qué hilos la nutrieron (ej. `[Fuente: #ING-0014, #ING-0015]`).

Devuelve el resultado con la siguiente estructura en Markdown:
- Título del Capítulo y Epígrafe sugerido.
- Introducción: Planteamiento del problema historiográfico/filosófico.
- Secciones de Desarrollo (con subtítulos conceptuales potentes, prosa fluida y referencias `[^n]`).
- Síntesis de Cruces y Puentes (cómo este capítulo conecta con otras líneas del Grafo Global).
- Aparato Crítico: Notas al pie detalladas (`[^1]: ...`) y Bibliografía Histórica Primaria citada en el capítulo.
```

---

### ORDEN 4: Orden de Arquitectura para AgentIDE — Sistema "Atelier de Tesinas + GraphRAG Privado (D1/R2)"

1. **Esquema en D1**: Crear las 4 tablas relacionales (`thesis_notebooks`, `ingestion_threads`, `node_grounding_corpus`, `thesis_compiled_chapters`).
2. **Pipeline de Ingesta con Gemini Flash + Cruce D1/R2**:
   - Elegir a qué `thesis_id` pertenece el hilo o crear una nueva Tesis en el acto.
   - Extraer: a) Nodos y aristas para el Grafo Global, b) Ficha `#ING-XXXX` para el Cuaderno de esa Tesis, c) Hidratación automática buscando los `node_id` en el repositorio local D1/R2.
3. **Nuevo HTML / Vista Dedicada de Gran Amplitud (`/tgp-app/tesinas/` conectada al botón `📚 Dossiers` y `← Scriptorium`)**:
   - **Izquierda (20%)**: Lista de Tesinas abiertas y la pila de hilos `#ING` ingeridos en cada una.
   - **Centro (50%)**: El Cuaderno Vivo de la Tesis con lectura amplia de las etapas `#ING`, reordenamiento, editor Markdown y botón **`✨ Compilar Capítulo con Gemini Pro (Grounded)`**.
   - **Derecha (30%)**: Panel de Grounding en vivo que muestra los extractos verificados de D1/R2 para los nodos de esa tesis, las citas/quotes recolectadas y un mini-grafo con los puentes que conectan esta tesis con otros universos del Grafo Global.

