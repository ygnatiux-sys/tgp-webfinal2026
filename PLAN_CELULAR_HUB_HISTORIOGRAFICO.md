# PLAN CELULAR: PROTOCOLO ONTOLÓGICO Y DE INGESTA DE HUBS HISTORIOGRÁFICOS
**The Great Puzzle Project · TGP Graph Engine v2**
*Plataforma de Historia Intelectual, Prosopografía y Cartografía del Zeitgeist*
*Base de Datos Aislada:* `tgp-bento-graph` (Cloudflare D1: `aa01ee43-5c7a-4039-9c44-aa131e240b78`)
*Almacenamiento de Medios:* `tgp-vault-media` (Cloudflare R2 `.webp`)

---

## 1. REGLA DE ORO DE INGENIERÍA Y MODELADO
> **PROHIBICIÓN ESTRICTA:** Ningún agente, script o función tocará las bases `tgp-panlingua` ni `tgp-vault-db`. Toda la suite de Bento Hubs, red conceptual, aristas, fuentes y dossiers opera **exclusivamente** sobre `DB_BENTO_GRAPH` y el bucket `R2_BENTO_MEDIA`.
> Las relaciones en el grafo **NO son texto plano libre**. Deben clasificarse **obligatoriamente** en una de las 5 categorías macro y uno de los 15 conectores canónicos historiográficos.

---

## 2. TAXONOMÍA CANÓNICA EN DOS NIVELES (15 CONECTORES)

Cada arista (`bento_edges`) conecta dos nodos mediante:
- `category` (TEXT): Define la macro-categoría semántica y el colorimetría del trazo.
- `relation_type` (TEXT): Uno de los 15 conectores canónicos.
- `weight` (INTEGER 1–10): Intensidad historiográfica y densidad probatoria.
- `evidence_book` / `book_or_source_title` (TEXT): Tratado, manuscrito o correspondencia que prueba el vínculo.
- `evidence_note` (TEXT): Cita textual o contexto documental.

### 🟡 EJE 1: FILIACIÓN Y TRANSMISIÓN INTELECTUAL (`category: 'FILIACION'`)
*Color en lienzo:* `#E5C158` (Dorado alquímico) | *Arista:* Sólida, resplandor cálido.
- `Fue discípulo de`: Magisterio directo o relación maestro-alumno formal.
- `Influyó en`: Impacto doctrinal, conceptual o filosófico asincrónico.
- `Tradujo / Comentó a`: Glosas, traducciones latinas/vernáculas o comentarios de autoridad.
- `Sistematizó a`: Ordenamiento enciclopédico o teológico del corpus previo.

### 🔴 EJE 2: TENSIÓN, POLÉMICA Y RUPTURA (`category: 'TENSION'`)
*Color en lienzo:* `#F87171` (Rojo carmesí) | *Arista:* Sólida, resplandor carmesí.
- `Polemizó con`: Disputas públicas, panfletos o controversias epistolares contemporáneas.
- `Refutó / Se opuso a`: Ataque experimental o filosófico contra un sistema previo.
- `Fue censurado por`: Condenas de la Inquisición, el Santo Oficio o universidades.
- `Rompió con (Cisma)`: Disidencia y ruptura institucional interna dentro de un mismo círculo.

### 🔵 EJE 3: RED SOCIAL Y REPÚBLICA DE LAS LETRAS (`category: 'RED_SOCIAL'`)
*Color en lienzo:* `#60A5FA` (Azul acero) | *Arista:* Sólida, resplandor cian.
- `Mantuvo correspondencia con`: Red epistolar formal documentada.
- `Colaboró con`: Coautoría de manuscritos, experimentos cruzados o empresas editoriales.
- `Mecenó / Financió a`: Patrocinio aristocrático, cortesano o eclesiástico.
- `Perteneció a`: Adscripción formal a academias (Royal Society, Cesi, Collegio Romano, logias).

### 🟣 EJE 4: PRODUCCIÓN Y AUTORÍA CONCEPTUAL (`category: 'PRODUCCION'`)
*Color en lienzo:* `#C084FC` (Violeta / Ámbar) | *Arista:* Sólida, resplandor púrpura.
- `Escribió / Fue autor de`: Enlace entre sujeto y su nodo de tipo `obra`.
- `Sintetizó / Sincretizó`: Fusión deliberada de dos matrices dispares (ej. cábala + neoplatonismo).
- `Desarrolló el concepto`: Acuñación formal de una idea-fuerza histórica.

### ⚪ EJE 5: CONTENCIÓN ESTRUCTURAL (`category: 'ESTRUCTURAL'`)
*Color en lienzo:* `#8E939B` (Gris neutro) | *Arista:* Punteada (`strokeDasharray: '4 4'`).
- `Contiene`: Pertenencia jerárquica de un autor u obra a un Hipernodo (`bento_hubs`).

---

## 3. RÚBRICA HISTORIOGRÁFICA DE PESOS (`weight`: 1 al 10)

El grosor de la línea en D3 se calcula con la escala continua:
$$\text{strokeWidth} = 1.5 + \left(\frac{\text{weight} - 1}{9}\right) \times 7.5\text{ px}$$

| Peso (`weight`) | Denominación | Criterio Historiográfico de Asignación | Grosor en Pantalla |
| :---: | :--- | :--- | :---: |
| **1 – 2** | *Vínculo Tangencial* | Mención aislada en una carta, lectura incidental de biblioteca o coincidencia de época sin prueba de diálogo directo. | $1.5\text{ px} - 2.3\text{ px}$ |
| **3 – 4** | *Intercambio Menor* | Cita bibliográfica esporádica en una nota marginal o intercambio de cortesía. | $3.1\text{ px} - 4.0\text{ px}$ |
| **5 – 6** | *Vínculo Consolidado* | Correspondencia recurrente sobre métodos o pertenencia a un mismo círculo institucional. | $4.8\text{ px} - 5.6\text{ px}$ |
| **7 – 8** | *Filiación Estructural* | Discipulado formal continuado o refutación metódica de un libro entero. | $6.5\text{ px} - 7.3\text{ px}$ |
| **9 – 10** | *Arteria del Zeitgeist* | Polémica fundacional de época (ej. Newton vs. Leibniz por el cálculo) o tratado maestro de linaje formativo ininterrumpido. | $8.1\text{ px} - 9.0\text{ px}$ |

---

## 4. PROTOCOLO DE IMÁGENES Y MULTIMEDIA (1=1 WIKIMEDIA A R2)

1. **User-Agent Obligatorio:** En toda llamada a Wikimedia Commons se debe incluir:
   `User-Agent: TGP-BentoGraph/2.0 (https://thegreatpuzzleproject.com; contact@thegreatpuzzleproject.com)`
2. **Dimensiones:**
   - Miniaturas de retrato de autores/obras: ancho sugerido `600px` o `800px`.
   - Grabados y portadas de libros: ancho `800px`.
   - Prohibido enlazar SVGs crudos o banderas heráldicas (`-intitle:flag -intitle:svg`).
3. **Persistencia R2:** Toda imagen seleccionada se transmutará inmediatamente a `.webp` en Cloudflare R2 vía el servicio `tgp-vault-run` (`image-ingest`) y se guardará como URL permanente en `bento_nodes.primary_image_url` y `bento_edges.edge_image_url`.

---

## 5. PROTOCOLO DE CONTRATO PARA AGENTES (GEMINI FLASH)

Cuando un agente procese texto desde `Inbox IA` o ejecute `Run Soma`, devolverá **estrictamente** el siguiente esquema JSON:

```json
{
  "hub_title": "Nombre de la Escuela o Hipernodo",
  "era": "Siglos o Rango de Años (ej: 1580 - 1690)",
  "description": "Eje conceptual del movimiento",
  "entities": [
    {
      "label": "Nombre Canónico",
      "type": "autor",
      "epoch": "1642 - 1727",
      "year_start": 1642,
      "year_end": 1727,
      "decade": "1640s",
      "region": "Londres / Cambridge",
      "city_name": "Cambridge",
      "lat": 52.2053,
      "lng": 0.1218,
      "topics": ["Alquimia", "Matemática", "Óptica", "Filosofía Natural"],
      "summary": "Síntesis prosopográfica de 2 líneas con énfasis en su disciplina."
    }
  ],
  "relations": [
    {
      "source_label": "Nombre del Emisor",
      "target_label": "Nombre del Receptor",
      "category": "FILIACION",
      "relation_type": "Influyó en",
      "relation_label": "Influyó en sus tratados ópticos mediante",
      "weight": 9,
      "book_title": "Título exacto del manuscrito o tratado probatorio",
      "evidence_note": "Cita o contexto documental que demuestra la conexión histórica."
    }
  ]
}
```

---

## 6. ARQUITECTURA DE ARCHIVOS CLAVE EN EL REPOSITORIO
- `src/lib/graphOntology.ts`: Definición de tipos TypeScript, constantes de color y normalizador heurístico de 15 conectores.
- `src/lib/graphAnalyzer.ts`: Motor `graphology` con algoritmo de Louvain, centralidad de intermediación y envolventes convexas D3.
- `src/lib/bentoGraphDb.ts`: Capa de datos con esquema D1 y métodos tipados `upsertBentoNode`, `upsertBentoEdge`, `insertBentoReport`.
- `src/components/bento-graph/BentoGraphCanvas.tsx`: Lienzo reactivo con 5 modos, Split-View 28%, LOD y Filtro Temporal.
- `functions/api/bento-graph/[[route]].js`: Worker en Cloudflare Pages que sirve `nodes`, `edges`, `search-dual`, `inbox-ingest` y `run-soma` en producción.

