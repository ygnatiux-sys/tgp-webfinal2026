/**
 * src/components/bento-graph/BentoLeafletMap.tsx
 * TGP Graph Engine v3 — Mapa Geográfico Histórico Granular 1:1 + Modo Backdrop Híbrido (Geo-Grafo)
 * - Teselas OpenStreetMap 100% libres de API Key con filtro museográfico nocturno (Dark Academia).
 * - Anclajes de Ciudad 1:1 (📍 Toledo, 📍 Palermo, 📍 Roma, 📍 Cambridge) con pulso dorado.
 * - Anillo Satélite Force-Geo anti-colisión para pensadores que comparten la misma ciudad exacta.
 * - Vuelo automático (flyToBounds) desde escala continental hasta escala urbana/regional al cambiar de Hub o Tema.
 */

import React, { useEffect, useRef, useState } from 'react';
import type { BentoHub, BentoNode, BentoEdge } from '../../lib/bentoGraphDb';
import { parseNodeTopics } from '../../lib/bentoGraphDb';
import type { VisualNode } from './layouts/mindmapLayout';
import {
  computeCitySatelliteLayout,
  generateCurvedPath,
  type LatLngTuple
} from '../../lib/geoCoordinates';
import {
  EDGE_CATEGORY_META,
  normalizeConnectorAndCategory,
  getEdgeStrokeWidth
} from '../../lib/graphOntology';
import type { NodeNetworkMetrics } from '../../lib/graphAnalyzer';
import 'leaflet/dist/leaflet.css';

interface Props {
  hubs: BentoHub[];
  nodes: BentoNode[];
  edges: BentoEdge[];
  currentHubId?: string;
  selectedEntity: VisualNode | null;
  onSelectEntity: (entity: VisualNode) => void;
  nodeMetrics?: Record<string, NodeNetworkMetrics>;
  isBackdrop?: boolean;
}

export const BentoLeafletMap: React.FC<Props> = ({
  hubs,
  nodes,
  edges,
  currentHubId,
  selectedEntity,
  onSelectEntity,
  nodeMetrics = {},
  isBackdrop = false
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersLayerRef = useRef<any>(null);
  const curvesLayerRef = useRef<any>(null);
  const [mapReady, setMapReady] = useState<boolean>(false);
  const [cityCount, setCityCount] = useState<number>(0);
  const [currentZoom, setCurrentZoom] = useState<number>(5);
  const [isClusteredMode, setIsClusteredMode] = useState<boolean>(false);
  const hasFittedKeyRef = useRef<string>('');

  // `nodes` ya viene filtrado por Hub y por Píldoras de Tema desde BentoGraphCanvas
  const activeNodes = nodes;

  // Mapa de coordenadas resueltas por ID de nodo
  const nodeCoordsMapRef = useRef<Map<string, LatLngTuple>>(new Map());

  // 1. Inicialización del Mapa Leaflet
  useEffect(() => {
    if (!mapContainerRef.current) return;

    let isMounted = true;

    import('leaflet').then((L) => {
      if (!isMounted || !mapContainerRef.current) return;

      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }

      const map = L.map(mapContainerRef.current, {
        center: [41.5, 8.5],
        zoom: 5,
        zoomControl: false,
        attributionControl: false,
        zoomSnap: 0.25
      });

      // Teselas OpenStreetMap 100% libres de API Key, estilizadas en modo nocturno Dark Academia
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18
      }).addTo(map);

      const curvesGroup = L.layerGroup().addTo(map);
      const markersGroup = L.layerGroup().addTo(map);

      mapInstanceRef.current = map;
      curvesLayerRef.current = curvesGroup;
      markersLayerRef.current = markersGroup;
      setCurrentZoom(map.getZoom());
      map.on('zoomend', () => {
        setCurrentZoom(map.getZoom());
      });
      setMapReady(true);

      setTimeout(() => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      }, 120);
    });

    return () => {
      isMounted = false;
      setMapReady(false);
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  // 2. Renderizado Granular 1:1 (Pines de Ciudad + Anillo Satélite Force-Geo + Curvas Geodésicas + flyToBounds)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersGroup = markersLayerRef.current;
    const curvesGroup = curvesLayerRef.current;
    if (!mapReady || !map || !markersGroup || !curvesGroup) return;

    import('leaflet').then((L) => {
      markersGroup.clearLayers();
      curvesGroup.clearLayers();

      const coordsMap = new Map<string, LatLngTuple>();
      const latLngBounds: [number, number][] = [];

      // Calcular layout orbital anti-colisión agrupado por Ciudad Histórica 1:1
      const { cityAnchors, nodePositions } = computeCitySatelliteLayout(activeNodes);
      setCityCount(cityAnchors.length);

      const nodeById = new Map<string, BentoNode>(activeNodes.map((n) => [n.id, n]));
      const shouldCluster = currentZoom < 6.2 && cityAnchors.length > 2;
      setIsClusteredMode(shouldCluster);

      if (shouldCluster) {
        // Agrupación geográfica por proximidad (evita amontonamiento de retratos en Europa/ciudades densas)
        const radiusDeg = currentZoom < 4 ? 7.5 : currentZoom < 5.2 ? 4.2 : 2.3;
        type GeoCluster = {
          latSum: number;
          lngSum: number;
          weight: number;
          cities: string[];
          memberIds: string[];
          memberLabels: string[];
          coords: LatLngTuple;
        };

        const clusters: GeoCluster[] = [];
        cityAnchors.forEach((city) => {
          latLngBounds.push(city.coords);
          const count = Math.max(1, city.memberIds.length);
          let targetCluster: GeoCluster | null = null;
          for (const c of clusters) {
            const dLat = c.coords[0] - city.coords[0];
            const dLng = c.coords[1] - city.coords[1];
            if (Math.hypot(dLat, dLng) <= radiusDeg) {
              targetCluster = c;
              break;
            }
          }
          if (targetCluster) {
            targetCluster.latSum += city.coords[0] * count;
            targetCluster.lngSum += city.coords[1] * count;
            targetCluster.weight += count;
            targetCluster.coords = [
              targetCluster.latSum / targetCluster.weight,
              targetCluster.lngSum / targetCluster.weight
            ];
            targetCluster.cities.push(city.cityName);
            targetCluster.memberIds.push(...city.memberIds);
            targetCluster.memberLabels.push(...city.memberLabels);
          } else {
            clusters.push({
              latSum: city.coords[0] * count,
              lngSum: city.coords[1] * count,
              weight: count,
              cities: [city.cityName],
              memberIds: [...city.memberIds],
              memberLabels: [...city.memberLabels],
              coords: [...city.coords] as LatLngTuple
            });
          }
        });

        clusters.forEach((cluster) => {
          cluster.memberIds.forEach((id) => coordsMap.set(id, cluster.coords));

          if (cluster.memberIds.length === 1) {
            const node = nodeById.get(cluster.memberIds[0]);
            if (!node) return;
            const isSelected = selectedEntity?.id === node.id;
            const metrics = nodeMetrics[node.id];
            const commColor = metrics?.communityColor || '#A8C7FA';
            const singleHtml = `
              <div class="leaflet-medallion-container cursor-pointer select-none group" style="transform: translate(-50%, -50%);">
                <div class="relative w-10 h-10 rounded-full overflow-hidden border transition-all duration-200 group-hover:scale-110 shadow-xl bg-[#16181D]"
                     style="border-color: ${isSelected ? '#FFFFFF' : commColor};">
                  ${
                    node.primary_image_url
                      ? `<img src="${node.primary_image_url}" alt="" class="w-full h-full object-cover" loading="lazy" decoding="async"/>`
                      : `<div class="w-full h-full flex items-center justify-center text-[10px] text-[#E3E5E8] font-medium">${node.label.slice(0, 2).toUpperCase()}</div>`
                  }
                </div>
                <div class="absolute left-1/2 -translate-x-1/2 top-11 px-2 py-0.5 rounded-md bg-[#16181D]/92 border border-white/10 text-[10px] font-light text-[#E3E5E8] whitespace-nowrap shadow-lg pointer-events-none">
                  ${node.label.length > 18 ? node.label.slice(0, 16) + '…' : node.label}
                </div>
              </div>
            `;
            const icon = L.divIcon({
              className: 'custom-leaflet-div-icon',
              html: singleHtml,
              iconSize: [40, 40],
              iconAnchor: [20, 20]
            });
            const m = L.marker(cluster.coords, { icon, zIndexOffset: isSelected ? 600 : 350 });
            m.bindTooltip(
              `<div class="text-xs"><strong style="color:#FFFFFF">${node.label}</strong><div style="font-size:10px;color:#9AA0A6;margin-top:1px;">${cluster.cities[0]}</div></div>`,
              { className: 'leaflet-dark-custom-tooltip', direction: 'top', offset: [0, -16] }
            );
            m.on('click', () => {
              onSelectEntity({
                id: node.id,
                label: node.label,
                type: node.type,
                epoch: node.epoch || (node.decade ? `Década ${node.decade}` : ''),
                summary: node.summary,
                imageUrl: node.primary_image_url,
                x: 0,
                y: 0,
                width: 220,
                height: 64,
                hasChildren: false,
                isCollapsed: false,
                hubId: node.hub_ids?.[0],
                rawNode: node
              });
            });
            markersGroup.addLayer(m);
            return;
          }

          // Burbuja monocromática 2027 con contador de pensadores agrupados
          const count = cluster.memberIds.length;
          const size = count >= 12 ? 52 : count >= 6 ? 44 : 38;
          const primaryCity = cluster.cities[0];
          const extraCities = cluster.cities.length > 1 ? ` +${cluster.cities.length - 1}` : '';
          const bubbleHtml = `
            <div class="cursor-pointer select-none group" style="transform: translate(-50%, -50%);">
              <div class="flex items-center justify-center rounded-full bg-[#16181D]/92 backdrop-blur-md border border-white/25 text-white font-medium shadow-2xl transition-all duration-200 group-hover:scale-110 group-hover:border-[#A8C7FA]/70"
                   style="width:${size}px;height:${size}px;font-size:${count >= 10 ? 13 : 12}px;">
                ${count}
              </div>
              <div class="mt-1 px-2 py-0.5 rounded-full bg-[#16181D]/88 border border-white/10 text-[9.5px] font-light text-[#C4C7CE] whitespace-nowrap text-center shadow-lg pointer-events-none">
                ${primaryCity}${extraCities}
              </div>
            </div>
          `;
          const clusterIcon = L.divIcon({
            className: 'custom-leaflet-city-icon',
            html: bubbleHtml,
            iconSize: [size, size],
            iconAnchor: [size / 2, size / 2]
          });
          const clusterMarker = L.marker(cluster.coords, { icon: clusterIcon, zIndexOffset: 500 });
          const previewNames = cluster.memberLabels.slice(0, 6).join(' · ') + (cluster.memberLabels.length > 6 ? ` (+${cluster.memberLabels.length - 6})` : '');
          clusterMarker.bindTooltip(
            `<div class="text-xs">
              <strong style="color:#FFFFFF">${count} pensadores · ${cluster.cities.slice(0, 3).join(', ')}${cluster.cities.length > 3 ? '…' : ''}</strong>
              <div style="font-size:10px;color:#C4C7CE;margin-top:2px;">${previewNames}</div>
              <div style="font-size:9px;color:#A8C7FA;margin-top:3px;">Clic para acercar y desplegar retratos</div>
            </div>`,
            { className: 'leaflet-dark-custom-tooltip', direction: 'top', offset: [0, -14] }
          );
          clusterMarker.on('click', () => {
            const targetZoom = Math.max(6.8, currentZoom + 2.2);
            map.flyTo(cluster.coords, targetZoom, { animate: true, duration: 0.75 });
          });
          markersGroup.addLayer(clusterMarker);
        });
      } else {
        // A. Renderizar Pines de Ciudad 1:1 (📍 Toledo, 📍 Palermo, 📍 Roma, etc.)
        cityAnchors.forEach((city) => {
          latLngBounds.push(city.coords);

          const cityBadgeHtml = `
            <div class="leaflet-city-anchor select-none cursor-pointer group" style="transform: translate(-50%, -50%);">
              <div class="relative flex items-center justify-center">
                <span class="relative w-3 h-3 rounded-full bg-[#E5C158] border-2 border-[#141619] shadow-lg"></span>
              </div>
              <div class="mt-1 px-2 py-0.5 rounded-md bg-[#141619]/92 border border-white/15 text-[10px] font-medium tracking-wide text-[#E3E5E8] whitespace-nowrap shadow-xl flex items-center gap-1">
                <span>${city.cityName}</span>
                ${
                  city.memberIds.length > 1
                    ? `<span class="px-1 rounded bg-white/10 text-[#E5C158] text-[9px]">${city.memberIds.length}</span>`
                    : ''
                }
              </div>
            </div>
          `;

          const cityIcon = L.divIcon({
            className: 'custom-leaflet-city-icon',
            html: cityBadgeHtml,
            iconSize: [28, 28],
            iconAnchor: [14, 14]
          });

          const cityMarker = L.marker(city.coords, { icon: cityIcon, zIndexOffset: 200 });
          cityMarker.bindTooltip(
            `<div class="text-xs"><strong style="color:#E5C158">${city.cityName}</strong><div style="font-size:10px;color:#C4C7CE;margin-top:2px;">${city.memberLabels.join(' · ')}</div></div>`,
            { className: 'leaflet-dark-custom-tooltip', direction: 'top' }
          );
          cityMarker.on('click', () => {
            map.flyTo(city.coords, Math.max(map.getZoom(), 11), {
              animate: true,
              duration: 1.0
            });
          });

          markersGroup.addLayer(cityMarker);
        });

        // B. Renderizar Medallones Satélite de Pensadores (Force-Geo) + Línea Guía a su Ciudad
        activeNodes.forEach((node) => {
          const pos = nodePositions.get(node.id);
          if (!pos) return;

          const satCoords = pos.satelliteCoords;
          coordsMap.set(node.id, satCoords);
          latLngBounds.push(satCoords);

          const isSelected = selectedEntity?.id === node.id;
          const metrics = nodeMetrics[node.id];
          const commColor = metrics?.communityColor || '#A8C7FA';
          const isBridge = metrics?.isBridgeThinker;
          const topics = parseNodeTopics(node);

          const leaderLine = L.polyline([pos.cityAnchorCoords, satCoords], {
            color: isSelected ? '#A8C7FA' : '#E5C158',
            weight: isSelected ? 2 : 1.2,
            opacity: isSelected ? 0.85 : 0.45,
            dashArray: '3, 4'
          });
          curvesGroup.addLayer(leaderLine);

          const markerHtml = `
            <div class="leaflet-medallion-container cursor-pointer select-none group" style="transform: translate(-50%, -50%);">
              <div class="relative w-11 h-11 rounded-full overflow-hidden border-2 transition-all duration-300 group-hover:scale-115 shadow-2xl bg-[#181A1E]"
                   style="border-color: ${isSelected ? '#FFFFFF' : commColor}; box-shadow: 0 0 0 ${isSelected ? '4px rgba(168,199,250,0.45)' : isBridge ? '3px rgba(229,193,88,0.35)' : '2px rgba(0,0,0,0.6)'};">
                ${
                  node.primary_image_url
                    ? `<img src="${node.primary_image_url}" alt="" class="w-full h-full object-cover" loading="lazy" decoding="async"/>`
                    : `<div class="w-full h-full flex items-center justify-center text-[10px] text-[#A8C7FA] font-medium">${node.label.slice(0, 2).toUpperCase()}</div>`
                }
              </div>
              <div class="absolute left-1/2 -translate-x-1/2 top-12 px-2 py-0.5 rounded-md bg-[#1E2024]/95 border border-white/15 text-[10px] font-normal text-white whitespace-nowrap shadow-lg pointer-events-none flex items-center gap-1">
                <span>${node.label.length > 19 ? node.label.slice(0, 17) + '…' : node.label}</span>
                ${isBridge ? `<span style="color:#E5C158;font-size:9px;">•</span>` : ''}
              </div>
            </div>
          `;

          const entityIcon = L.divIcon({
            className: 'custom-leaflet-div-icon',
            html: markerHtml,
            iconSize: [44, 44],
            iconAnchor: [22, 22]
          });

          const marker = L.marker(satCoords, { icon: entityIcon, zIndexOffset: isSelected ? 600 : 400 });
          marker.bindTooltip(
            `<div class="text-xs">
              <strong style="color:#FFFFFF">${node.label}</strong>
              <div style="font-size:10px;color:#E5C158;margin-top:1px;">${pos.cityName} · ${node.epoch || ''}</div>
              ${topics.length ? `<div style="font-size:9px;color:#A8C7FA;margin-top:2px;">${topics.join(' · ')}</div>` : ''}
            </div>`,
            { className: 'leaflet-dark-custom-tooltip', direction: 'top', offset: [0, -18] }
          );

          marker.on('click', () => {
            const vn: VisualNode = {
              id: node.id,
              label: node.label,
              type: node.type,
              epoch: node.epoch || (node.decade ? `Década ${node.decade}` : ''),
              summary: node.summary,
              imageUrl: node.primary_image_url,
              x: 0,
              y: 0,
              width: 220,
              height: 64,
              hasChildren: false,
              isCollapsed: false,
              hubId: node.hub_ids?.[0],
              rawNode: node
            };
            onSelectEntity(vn);
          });

          markersGroup.addLayer(marker);
        });
      }

      nodeCoordsMapRef.current = coordsMap;

      // C. Trazar Curvas de Transmisión Geodésicas (Bézier Arcs) con Colorimetría Semántica v2/v3
      const visibleNodeIds = new Set(activeNodes.map((n) => n.id));
      edges.forEach((edge) => {
        if (!visibleNodeIds.has(edge.source_id) || !visibleNodeIds.has(edge.target_id)) return;
        const sourceCoords = coordsMap.get(edge.source_id);
        const targetCoords = coordsMap.get(edge.target_id);

        if (sourceCoords && targetCoords && (sourceCoords[0] !== targetCoords[0] || sourceCoords[1] !== targetCoords[1])) {
          const curvePath = generateCurvedPath(sourceCoords, targetCoords, 0.2, 28);
          const norm = normalizeConnectorAndCategory(
            edge.relation_type,
            edge.category,
            edge.relation_label
          );
          const catMeta = EDGE_CATEGORY_META[norm.category];
          const weight = Math.max(1, Math.min(10, Number(edge.weight) || 6));
          const strokeWidth = Math.max(1.5, getEdgeStrokeWidth(weight) * (shouldCluster ? 0.45 : 0.65));

          const polyline = L.polyline(curvePath, {
            color: catMeta.color,
            weight: strokeWidth,
            opacity: shouldCluster ? 0.35 : 0.82,
            dashArray: norm.category === 'TENSION' ? '5, 5' : norm.category === 'RED_SOCIAL' ? '6, 4' : undefined,
            lineCap: 'round',
            lineJoin: 'round'
          });

          const bookTitle = edge.book_or_source_title || edge.evidence_book;
          const tooltipContent = `
            <div class="p-1 text-xs">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <strong style="color: ${catMeta.color}; font-weight: 600;">${catMeta.shortLabel} · ${norm.relationType}</strong>
                <span style="color:#E5C158;font-size:10px;font-weight:600;">Peso ${weight}/10</span>
              </div>
              <div style="font-size:10px;color:#E3E5E8;margin-top:2px;">${edge.relation_label || ''}</div>
              ${bookTitle ? `<div style="font-size: 10px; color: #A8C7FA; margin-top: 3px;">📖 ${bookTitle}</div>` : ''}
              ${edge.evidence_note ? `<div style="font-size: 9px; color: #9AA0A6; margin-top: 2px;">${edge.evidence_note}</div>` : ''}
            </div>
          `;

          polyline.bindTooltip(tooltipContent, {
            sticky: true,
            className: 'leaflet-dark-custom-tooltip'
          });

          polyline.on('mouseover', () => {
            polyline.setStyle({
              weight: strokeWidth + 2,
              opacity: 1.0
            });
          });

          polyline.on('mouseout', () => {
            polyline.setStyle({
              weight: strokeWidth,
              opacity: 0.82
            });
          });

          curvesGroup.addLayer(polyline);
        }
      });

      // D. Vuelo Automático (flyToBounds) solo al cambiar de Hub o conjunto de nodos (no al hacer zoom manual)
      const fitKey = `${currentHubId || 'all'}:${activeNodes.length}`;
      if (latLngBounds.length > 0 && hasFittedKeyRef.current !== fitKey) {
        hasFittedKeyRef.current = fitKey;
        try {
          const uniqueCitiesCount = cityAnchors.length;
          // Si todas las entidades están en 1 o 2 ciudades cercanas, permitimos zoom granular urbano (nivel 11)
          const targetMaxZoom = uniqueCitiesCount <= 1 ? 11.5 : uniqueCitiesCount <= 2 ? 7.5 : 5.2;
          map.flyToBounds(L.latLngBounds(latLngBounds), {
            padding: isBackdrop ? [110, 110] : [85, 85],
            maxZoom: targetMaxZoom,
            duration: 1.0
          });
        } catch (e) {
          console.warn('Error al ajustar límites de Leaflet:', e);
        }
      }
    });
  }, [mapReady, hubs, activeNodes, edges, currentHubId, selectedEntity?.id, nodeMetrics, isBackdrop, currentZoom]);

  // 3. Si el usuario selecciona un autor concreto, enfocar suavemente su ciudad
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!mapReady || !map || !selectedEntity) return;
    const coords = nodeCoordsMapRef.current?.get(selectedEntity.id);
    if (coords) {
      try {
        const targetZoom = Math.max(map.getZoom(), 7.5);
        map.flyTo(coords, targetZoom, { animate: true, duration: 0.9 });
      } catch {}
    }
  }, [mapReady, selectedEntity?.id]);

  // Controles de Zoom del Mapa
  const handleZoomIn = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomIn();
    }
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.zoomOut();
    }
  };

  const handleResetBounds = () => {
    const map = mapInstanceRef.current;
    if (!map) return;
    import('leaflet').then((L) => {
      const coords = nodeCoordsMapRef.current ? Array.from(nodeCoordsMapRef.current.values()) : [];
      if (coords.length > 0) {
        map.flyToBounds(L.latLngBounds(coords), {
          padding: [85, 85],
          maxZoom: cityCount <= 1 ? 11.5 : 6.5,
          duration: 1.0
        });
      } else {
        map.setView([41.5, 8.5], 5);
      }
    });
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#141619]">
      {/* Contenedor del Mapa Leaflet */}
      <div ref={mapContainerRef} className="w-full h-full z-10" />

      {/* Controles exclusivos cuando el Mapa es la Vista Principal (no Backdrop) */}
      {!isBackdrop && (
        <>
          <div className="absolute bottom-5 left-5 z-20 flex flex-wrap items-center gap-2.5 px-3.5 py-2 rounded-full bg-[#16181D]/90 backdrop-blur-md border border-white/10 text-[11px] font-light text-[#C4C7CE] shadow-xl pointer-events-none">
            <span className={`w-1.5 h-1.5 rounded-full ${isClusteredMode ? 'bg-[#A8C7FA]' : 'bg-[#E5C158]'}`} />
            <span>
              {isClusteredMode ? 'Agrupado por ciudad · clic en burbuja para expandir' : `Granular 1:1 · ${cityCount} ciudades`}
            </span>
            <span className="text-white/20">·</span>
            <span>
              <strong className="text-white font-medium">{activeNodes.length}</strong> nodos
            </span>
            <span className="text-white/20">·</span>
            <span>
              <strong className="text-[#A8C7FA] font-medium">{edges.length}</strong> rutas
            </span>
          </div>

          <div className="absolute bottom-5 right-5 z-20 flex flex-col items-center gap-1.5 bg-[#1E2024]/90 backdrop-blur-md p-1.5 rounded-lg border border-white/10 shadow-xl">
            <button
              onClick={handleZoomIn}
              className="w-8 h-8 rounded-lg bg-white/6 hover:bg-white/15 text-white flex items-center justify-center text-sm cursor-pointer transition"
              title="Acercar mapa a nivel ciudad (+)"
            >
              +
            </button>
            <button
              onClick={handleZoomOut}
              className="w-8 h-8 rounded-lg bg-white/6 hover:bg-white/15 text-white flex items-center justify-center text-sm cursor-pointer transition"
              title="Alejar mapa (-)"
            >
              −
            </button>
            <button
              onClick={handleResetBounds}
              className="w-8 h-8 rounded-lg bg-white/6 hover:bg-white/15 text-white flex items-center justify-center text-[11px] tracking-wider cursor-pointer transition"
              title="Reencuadrar vuelo (flyToBounds)"
            >
              ⊙
            </button>
          </div>
        </>
      )}

      {/* Estilos CSS Globales Inyectados para Modo Nocturno de Teselas OSM y Tooltips */}
      <style>{`
        .leaflet-tile {
          filter: invert(100%) hue-rotate(180deg) brightness(88%) contrast(92%) saturate(55%) !important;
        }
        .leaflet-dark-custom-tooltip {
          background-color: #1E2024 !important;
          color: #E3E5E8 !important;
          border: 1px solid rgba(255, 255, 255, 0.15) !important;
          border-radius: 8px !important;
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5) !important;
          padding: 6px 10px !important;
        }
        .leaflet-dark-custom-tooltip:before {
          border-top-color: #1E2024 !important;
        }
        .leaflet-container {
          background-color: #141619 !important;
          font-family: inherit !important;
        }
        .custom-leaflet-div-icon, .custom-leaflet-city-icon {
          background: transparent !important;
          border: none !important;
        }
      `}</style>
    </div>
  );
};

export default BentoLeafletMap;
