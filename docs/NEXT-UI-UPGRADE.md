# NEXT-UI-UPGRADE.md — Hoja de ruta de convergencia `atlas.` ↔ `grafo.`

Este documento indica los archivos exactos de `WEB FINAL 2026` donde se enchufarán los componentes compartidos de **React Flow** (`@xyflow/react` + `@dagrejs/dagre`) y **MapLibre GL JS** (`maplibre-gl` + GeoJSON) una vez validado el piloto de `atlas.thegreatpuzzleproject.com` (Fase 4).

## 1. Carpeta compartida de motores visuales (`src/components/visual-core/`)
Para evitar duplicar código entre `atlas.` y `grafo.`, ambos importarán con carga diferida (*lazy load*) desde una única carpeta:
- `src/components/visual-core/CausalFlowCanvas.tsx` — Motor de esquemas causales en `@xyflow/react` + `@dagrejs/dagre` (zoom semántico en 3 niveles, lentes de perspectiva, sin superposición de etiquetas).
- `src/components/visual-core/CleanGeoMap.tsx` — Mapa físico mudo oscuro en `maplibre-gl` + GeoJSON (sin fronteras ni nombres modernos anacrónicos), sincronizado por evento/estado con el nodo activo.

## 2. Puntos exactos de enchufe en `grafo.` (sin romper las 7 vistas actuales)
- **Reemplazo/mejora del mapa geográfico con fronteras modernas:**
  - Archivo actual: `src/components/bento-graph/BentoLeafletMap.tsx` (montado desde `src/components/bento-graph/BentoGraphCanvas.tsx` cuando `viewMode === 'map'`).
  - Plan: ofrecer `CleanGeoMap` (MapLibre) como motor por defecto en `viewMode === 'map'`, manteniendo `BentoLeafletMap` como respaldo reversible.
- **Lectura diaria de redes cortas (6–40 nodos) y Línea Temporal sin textos pisados:**
  - Archivo actual: `src/components/bento-graph/BentoGraphCanvas.tsx` (`viewMode === 'mindmap'` y `viewMode === 'timeline'`) + `src/components/bento-graph/canvas/BentoViewRail.tsx`.
  - Plan: sumar el modo `causal` (o opción de motor en `mindmap`/`timeline`) alimentado por `CausalFlowCanvas`, manteniendo `D3`, `Cytoscape`, `Sigma` y `Red Orbital 3D` en sus roles de taller.
- **Enrutamiento del subdominio hermano `atlas.thegreatpuzzleproject.com`:**
  - Archivo actual: `functions/_middleware.js`.
  - Plan: agregar una rama `if (url.hostname.startsWith('atlas.'))` que sirva el módulo público `/atlas/index.html` (y `/atlas/*`), completamente independiente de `grafo.` y de `alternative.`.
