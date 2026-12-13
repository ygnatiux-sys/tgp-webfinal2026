# 🌍 ATLAS TGP — Plan de Ingesta del Gazetteer + Glosario de Dockers

> **Uso de este archivo**: consulta para IA y AgentIDE. Ejecutar las fases **en orden** (F0 → F5). El "contexto" está separado de los **prompts ejecutables** (sección 4).
> Auditado el 2026-10-31 contra la infraestructura real (gcloud, URLs probadas con HEAD, QIDs resueltos en la API de Wikidata).

---

## 1. Agente dedicado de ingesta: `tgp-datalake-ingest-worker`

| Campo | Valor (verificado) |
|---|---|
| Servicio Cloud Run | `tgp-datalake-ingest-worker` |
| Proyecto / región | `tgp-paralelo-alternativo` · `us-central1` (cuenta `thegreatpuzzleproject@gmail.com`) |
| Recursos | 2 vCPU · 2 GiB · timeout 3600 s |
| Stack | Python 3.12 · FastAPI · httpx · lxml · ijson · boto3 |
| Código local | `WEB FINAL 2026\cloudrun-ingest-worker\` (`ingest_worker.py`, `Dockerfile`, `requirements.txt`) |
| Endpoints | `GET /health` · `POST /ingest` (`dataset_url`, `source_dataset`, `format_hint`, `start_offset`, `max_records≤200000`, `d1_batch_size 10–100`) |
| Ya sabe parsear | KML/KMZ, CSV, GeoJSON, SPARQL-JSON (streaming); payloads >2 KB → R2 `entities/<fuente>/<id>.json`; maestro `.jsonl` → R2 `datasets/clean/` |
| Destino | D1 `tgp-bento-graph` tabla `historical_entities` (+ `entities_fts` FTS5) y R2 `tgp-storage` |
| Ya ingerido | ToposText 257 · MayaGIS 139 · Pleiades (muestra) 1.128 = 1.544 entidades |

**Decisión de arquitectura: se EXTIENDE este worker. No se crea un servicio Node nuevo ni una tabla `tgp_world_gazetteer` paralela** (ver crítica C1).

---

## 2. Glosario de Dockers / servicios TGP y sus especialidades

| Servicio | Dónde corre | Stack | Especialidad (úsalo para…) | Estado |
|---|---|---|---|---|
| **`tgp-datalake-ingest-worker`** | Cloud Run · `tgp-paralelo-alternativo` · 2 vCPU/2 GiB/3600 s | Python FastAPI | **ETL masivo de repositorios geohistóricos** → D1 + R2. Gazetteer, Pleiades, Wikidata, Glottolog. | ✅ Desplegado |
| **`tgp-vault-run`** | Cloud Run · proyecto nº `713934653057` (no visible con la cuenta activa) | Node/Express + sharp | **Imágenes**: URL Wikimedia → `.webp` → R2 (`/image-ingest`); persistencia en D1 vía REST. Lo usa `mediaDelegator.js`. | ✅ Responde (fuente: `TGP-Vault-Run\README.md`) |
| **`tgp-mind-alternative`** | Cloud Run (512 MiB) | Node ESM | **Orquestador editorial**: `POST /inbox` → router Gemini → texto/audio/slides → `.mdx` → commit GitHub. ⚠ NUNCA desplegar como `tgp-mind` (es el motor de Hemeroteca). | ✅ según `DEPLOY.md` |
| **`remotion-engine`** | Cloud Run (`remotion-engine-713934653057`) | Node + Remotion + S3 | **Render de video** y subida a R2. | ✅ según `DEPLOY.md` |
| `tgp-mind-backend` | sin verificar | FastAPI + OpenCV | Procesado de imágenes para Keystatic. | ❓ despliegue no verificado |
| `tgp-veo` | sin verificar (puerto local 4322) | Express + Gemini | Generación de video (Veo). | ❓ despliegue no verificado |
| `tgp-alt-chat` | Cloud Run · `tgp-paralelo-alternativo` · 512 MiB | s/d | Chat de TGP Alternative. | ✅ listado (código no localizado) |
| `tgp-alt-telegram` | Cloud Run · `tgp-paralelo-alternativo` · 512 MiB | s/d | Bot Telegram de TGP Alternative. | ✅ listado (código no localizado) |

**Edge (no son Docker)** — Cloudflare Pages Functions en `functions/api/bento-graph/`: `[[route]].js` (nodes/edges/inbox-ingest/run-soma) y *rooms* aisladas: `bodegaRoom`, `fileDistillerRoom`, `repoHunterRoom`, `datalakeRoom` (búsqueda FTS5), `tesinasRoom` (Atelier #ING), `mediaDelegator` (imágenes en paralelo).

**Regla de reparto**: cómputo pesado/streaming/largo → Cloud Run. Consulta en vivo <50 ms y D1 binding → Pages Functions. Imágenes → `tgp-vault-run`. Editorial/MDX → `tgp-mind-alternative`.

> Proyectos GCP vistos: `tgp-paralelo-alternativo` (activo), `gen-lang-client-0424300999` y `project-76a13f12-…` (Cloud Run API **deshabilitada**).

---

## 3. Fuentes y fases (corregidas tras la auditoría)

| Fase | Contenido | Fuente verificada | Formato / tamaño | Licencia |
|---|---|---|---|---|
| **F0** | Cimientos (sin datos): migración aditiva, hardening, tabla de checkpoints, API por bbox | — | — | — |
| **F1** | Mundo clásico y Medio Oriente | Pleiades `https://atlantides.org/downloads/pleiades/dumps/pleiades-places-latest.csv.gz` ✅ 200 (6,8 MB gz) · ToposText (ya) · *opc.* Trismegistos Geo (URL del prompt dio 404: requiere registro) | CSV.gz | CC-BY |
| **F2** | Arqueología global y megalitismo | Wikidata **Q839954** *archaeological site* (+subclases) y **Q1081138** *historic site* · GeoNames (feature codes ruinas/sitios antiguos/templos, por país) | SPARQL-JSON paginado / TSV | CC0 / CC-BY |
| **F3** | Lenguas y pueblos | Glottolog-CLDF `https://raw.githubusercontent.com/glottolog/glottolog-cldf/master/cldf/languages.csv` ✅ (728 KB) · WALS `…/cldf-datasets/wals/master/cldf/languages.csv` ✅ (153 KB) · D-PLACE `…/D-PLACE/dplace-data/master/datasets/EA/societies.csv` ✅ (60 KB; hay más datasets en el repo) | CSV | CC-BY |
| **F4** | Templos, monasterios, bibliotecas | Wikidata **Q44539** templo ✅ · **Q44613** monasterio ✅ · **Q7075** biblioteca ✅ · **Q160742** abadía ✅ (filtrados, ver C6) | SPARQL-JSON paginado | CC0 |
| **F5** *(opcional)* | Complementos | Seshat (polities) · OSM `historic=archaeological_site` · World Historical Gazetteer (LPF) · Native Land (⚠ API da 500 sin clave y licencia NC) | varios | verificar |

Sobre tu pedido: **templos orientales y occidentales** → F4 (+GeoNames); **yacimientos mundiales** → F2; **tribus pasadas y actuales** → D-PLACE (sociedades etnográficas con coordenadas) + Native Land si aceptás licencia NC; **pueblos con clics (khoisan, hadza, sandawe)** → F3 filtrando familias en Glottolog; **mapa de lenguas / glosolalia** → Glottolog + WALS (rasgos tipológicos; "glosolalia" en sentido religioso no tiene repositorio: es un tag a curar en tesinas).

**Esquema (aditivo sobre `historical_entities`, migración `0009`)**: `category` (CITY/SITE/TEMPLE/MONASTERY/LIBRARY/MEGALITH/LANGUAGE/SOCIETY), `geohash` (prec. 5), `wikidata_qid`, `pleiades_id`, `glottocode`, `language_family`, `country_code`, `license`, `source_url` + índices `(category)`, `(geohash)`, `(wikidata_qid)`; tabla `ingest_runs(run_id, phase, source, offset, status, rows, started_at, finished_at, error)`.

---

## 4. Prompts ejecutables para AgentIDE (en orden)

### P0 — Cimientos
> "Extiende `cloudrun-ingest-worker/ingest_worker.py` (NO crear servicio nuevo). 1) Migración `migrations/0009_gazetteer_atlas.sql` aditiva sobre `historical_entities` (columnas y tabla `ingest_runs` de la sección 3; no tocar triggers FTS5 existentes). 2) Quitar el PIN por defecto hardcodeado del fallback a Pages: si falta `VAULT_PIN`, abortar. Secretos vía Secret Manager. 3) Soporte `.gz` (hoy sólo zip). 4) Endpoint `POST /ingest-gazetteer {phase, resume?}` que registre progreso en `ingest_runs` y sea reanudable. 5) En Pages: `GET /api/bento-graph/rooms/atlas?bbox=&category=&period=&limit=` con filtro por geohash y clustering simple. Verificá el plan D1 y avisame los límites de escritura antes de ingerir."

### P1 — Pleiades completo
> "Fase 1: `source_dataset=pleiades` con la URL .csv.gz verificada. Mapear nombres, lat/lng, épocas (min_year/max_year), `pleiades_id`, tags. Descartar filas sin coordenadas. Lotes de 50. Reportar registros y descartes."

### P2 — Arqueología global
> "Fase 2: Wikidata WDQS `wdt:P31/wdt:P279* wd:Q839954` con `P625`, paginado **por país (P17)** o por celdas de bbox, `User-Agent` identificado, reintentos con backoff, timeout 60 s por página. Resolver por búsqueda el QID de 'megalith/megalithic monument' (NO usar Q192880: es *pyroxene*). Alternativa si WDQS falla: QLever de Wikidata. Complementar con GeoNames por país. Deduplicar por `wikidata_qid`/`pleiades_id`."

### P3 — Lenguas y pueblos
> "Fase 3: Glottolog-CLDF `languages.csv` (lat/lng, `Family_ID`, `Macroarea`), WALS `languages.csv` y D-PLACE `societies.csv`. category=LANGUAGE/SOCIETY, `glottocode`, `language_family`. Resolver por nombre las familias de lenguas con clics (Khoe-Kwadi, Tuu, Kx'a, Hadza, Sandawe) y taguearlas `click-consonants`. Nota en metadata: coordenada = punto de referencia de la lengua, NO territorio."

### P4 — Templos y sabiduría
> "Fase 4: Wikidata Q44539, Q44613, Q7075, Q160742 (+ resolver por búsqueda: madrasa, ashram, estupa, santuario sintoísta, sinagoga, mezquita). Filtro anti-ruido: con P625 Y (sitelink Wikipedia O P1435 patrimonio O P571 inception < 1900). Excluir iglesias parroquiales genéricas (Q16970)."

### P5 — Verificación
> "Ejecutá conteos por `category` y `source_dataset`, 20 consultas FTS5 de prueba (Delfos, Göbekli Tepe, Angkor Wat, ǃKung, Cluny, Tiwanaku) y el endpoint `atlas` por bbox. Informá latencias."

---

## 5. Auditoría crítica (resumen — detalle en la respuesta del chat)

- **C1** Duplicación: ya existe worker + tabla + FTS5 + parsers + checkpoints. Crear Node + `tgp_world_gazetteer` divide el índice y rompe la búsqueda del Destilador.
- **C2** QIDs del prompt original erróneos: `Q79815` = *Mulhouse*; `Q192880` = *pyroxene*. Correcto: `Q839954` (yacimiento), `Q1081138` (sitio histórico). Q44539/Q44613/Q7075 son correctos.
- **C3** URL Glottolog del prompt → **404**. Glottolog no contiene "tribus", sólo lenguas (≈ miles con coordenadas).
- **C4** WDQS: timeout ~60 s y límites; una query única sobre todos los yacimientos fallará → paginar por país/bbox o usar QLever.
- **C5** D1: cada fila escribe tabla + índices + FTS5 (amplificación); el plan gratuito limita filas escritas por día. Verificar plan antes.
- **C6** "Templos" en Wikidata incluye cientos de miles de ítems (iglesias, templos budistas locales) → ruido; filtrar.
- **C7** Cifras del prompt ("~40k", "~25k") no verificadas; Wikidata arqueología puede superar 10⁵.
- **C8** Dedupe entre fuentes (Pleiades ↔ Wikidata `P1584`, GeoNames `P1566`).
- **C9** 100k puntos no se pintan en D3/Leaflet: necesitan bbox + clustering + geohash.
- **C10** Seguridad: PIN por defecto hardcodeado en el worker, en `DEPLOY.md` y en remotion; servicios `--allow-unauthenticated`; CORS `*`.
- **C11** Licencias: guardar `license`/`source_url` por fila; Native Land es NC.
- **C12** Servicio HTTP síncrono de hasta 1 h es frágil; preferir **Cloud Run Jobs** o `/ingest-gazetteer` reanudable con `ingest_runs`.

