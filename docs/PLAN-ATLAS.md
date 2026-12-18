# PLAN.md — Arquitectura y Piloto `atlas.thegreatpuzzleproject.com` (y reutilización en `grafo.`)

## 1. Conclusiones cerradas de diseño y producto
- **Subdominio hermano dentro de `WEB FINAL 2026`:** `atlas.thegreatpuzzleproject.com` (enrutado en `functions/_middleware.js` hacia `/atlas/`), compartiendo los componentes visuales base (`src/components/visual-core/`) con `grafo.thegreatpuzzleproject.com` sin duplicar repositorios.
- **Separación estricta entre esquema y territorio:** React Flow (esquema causal) y MapLibre GL JS (territorio físico mudo) funcionan como vistas hermanas sincronizadas.
- **Caché local de Wikipedia:** generado por `scripts/fetch-wiki-cards.mjs` en `src/data/atlas/mapa-08-cards.json` (0 dependencia en vivo).
- **Rigor histórico:** carriles paralelos Europa / América convergiendo en 1492; causas (1453–1492) separadas de consecuencias del siglo XVI (Potosí, Flota de Indias, Corsarios); series D3 exclusivamente con fuentes historiográficas reales (E. J. Hamilton 1934 / M. Morineau 1985).
- **Estética obligatoria:** Dark Academia / Warm Obsidian (`#141518`, `#1B1C20`, `#E6E1D6`, acentos `#DFBE82`).

## 2. Reparto de herramientas (5 vistas sin superposición)
1. **React Flow (`@xyflow/react`) + Dagre (`@dagrejs/dagre`):** Mapa causal interactivo con zoom semántico en 3 niveles, lentes de perspectiva y nodos bisagra.
2. **MapLibre GL JS (`maplibre-gl`) + GeoJSON:** Mapa físico mudo oscuro (sin fronteras ni nombres modernos) sincronizado con las lentes y nodos.
3. **D3.js + `d3-sankey`:** Flujos de remesas de plata/oro hacia Sevilla (Hamilton / Morineau).
4. **Cytoscape.js:** Árbol institucional colonial + ruta causal más corta (Dijkstra).
5. **Sigma.js + Graphology:** Radiografía panorámica multi-mapa (Mapa #8 + Mapa #9 + 3 nodos puente de `grafo.`) escalada por centralidad.
