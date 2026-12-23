// src/components/visual-core/CleanGeoMap.tsx
// Motor compartido de mapa físico mudo oscuro en MapLibre GL JS + GeoJSON
// Cero fronteras modernas ni nombres de países actuales (solo relieve físico + rutas/puertos históricos).

import React, { useEffect, useRef } from 'react';
import { Map as MapLibreMap, NavigationControl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { AtlasPerspective } from './CausalFlowCanvas';

interface CleanGeoMapProps {
  geojson: GeoJSON.FeatureCollection;
  perspective: AtlasPerspective;
  focusCoords?: [number, number] | null;
  focusLabel?: string;
  onSelectNodeId?: (nodeId: string) => void;
}

export const CleanGeoMap: React.FC<CleanGeoMapProps> = ({
  geojson,
  perspective,
  focusCoords,
  focusLabel,
  onSelectNodeId
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          'physical-relief': {
            type: 'raster',
            tiles: [
              'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}'
            ],
            tileSize: 256,
            attribution: 'Relieve físico mudo · Sin fronteras modernas'
          }
        },
        layers: [
          {
            id: 'bg-obsidian',
            type: 'background',
            paint: { 'background-color': '#121317' }
          },
          {
            id: 'relief-dark-layer',
            type: 'raster',
            source: 'physical-relief',
            paint: {
              'raster-saturation': -0.88,
              'raster-brightness-min': 0.04,
              'raster-brightness-max': 0.34,
              'raster-contrast': 0.35,
              'raster-opacity': 0.92
            }
          }
        ]
      },
      center: [-30, 18],
      zoom: 2.1,
      minZoom: 1.4,
      maxZoom: 7,
      attributionControl: false
    });

    map.addControl(new NavigationControl({ showCompass: false }), 'top-right');

    map.on('load', () => {
      map.addSource('atlas-routes', {
        type: 'geojson',
        data: geojson
      });

      map.addLayer({
        id: 'atlas-route-lines',
        type: 'line',
        source: 'atlas-routes',
        filter: ['==', ['geometry-type'], 'LineString'],
        paint: {
          'line-color': ['coalesce', ['get', 'color'], '#DFBE82'],
          'line-width': 2.6,
          'line-opacity': 0.85,
          'line-dasharray': [2, 1.2]
        }
      });

      map.addLayer({
        id: 'atlas-port-halo',
        type: 'circle',
        source: 'atlas-routes',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': 10,
          'circle-color': '#DFBE82',
          'circle-opacity': 0.16
        }
      });

      map.addLayer({
        id: 'atlas-port-dots',
        type: 'circle',
        source: 'atlas-routes',
        filter: ['==', ['geometry-type'], 'Point'],
        paint: {
          'circle-radius': 5,
          'circle-color': '#DFBE82',
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#141518'
        }
      });

      map.on('click', 'atlas-port-dots', (ev) => {
        const nodeId = ev.features?.[0]?.properties?.nodeId;
        if (nodeId && onSelectNodeId) onSelectNodeId(String(nodeId));
      });

      map.on('mouseenter', 'atlas-port-dots', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'atlas-port-dots', () => {
        map.getCanvas().style.cursor = '';
      });
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [geojson]);

  // Sincronizar filtro visual por lente de perspectiva
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded() || !map.getLayer('atlas-route-lines')) return;
    if (perspective === 'todos') {
      map.setPaintProperty('atlas-route-lines', 'line-opacity', 0.82);
      map.setPaintProperty('atlas-route-lines', 'line-width', 2.4);
    } else {
      map.setPaintProperty('atlas-route-lines', 'line-opacity', [
        'case',
        ['==', ['get', 'perspective'], perspective],
        0.95,
        0.14
      ]);
      map.setPaintProperty('atlas-route-lines', 'line-width', [
        'case',
        ['==', ['get', 'perspective'], perspective],
        3.6,
        1.2
      ]);
    }
  }, [perspective]);

  // Vuelo suave sincronizado cuando se selecciona un nodo en React Flow
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusCoords) return;
    map.flyTo({ center: focusCoords, zoom: 3.4, duration: 900, essential: true });
  }, [focusCoords]);

  return (
    <div className="relative w-full h-full bg-[var(--atlas-bg-elevated)]">
      <div ref={containerRef} className="w-full h-full" />
      <div className="absolute top-3 left-3 z-10 pointer-events-none px-3 py-1 rounded-full bg-[var(--atlas-surface-glass)] border border-[var(--atlas-border)] text-[10.5px] font-mono text-[var(--atlas-muted)] backdrop-blur-md">
        <span className="text-[var(--atlas-accent)] font-medium">Territorio mudo ·</span>{' '}
        {focusLabel || 'Sin fronteras ni nombres modernos'}
      </div>
    </div>
  );
};
