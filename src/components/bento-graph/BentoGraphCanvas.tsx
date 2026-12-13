/**
 * src/components/bento-graph/BentoGraphCanvas.tsx
 * TGP Graph Engine v3 — Lienzo Infinito Interactivo (Controlador Modular)
 */

import React from 'react';
import type { BentoHub, BentoNode, BentoEdge, BentoReport } from '../../lib/bentoGraphDb';
import { BentoLeafletMap } from './BentoLeafletMap';
import { useBentoGraphData } from './canvas/useBentoGraphData';
import { BentoNodeDetailPanel } from './canvas/BentoNodeDetailPanel';
import { BentoTopDock } from './canvas/BentoTopDock';
import { BentoBottomDock } from './canvas/BentoBottomDock';
import { BentoTimeFilterBar } from './canvas/BentoTimeFilterBar';
import { BentoZoomControls } from './canvas/BentoZoomControls';
import { BentoEdgePopover } from './canvas/BentoEdgePopover';
import { BentoGraphEdgesLayer } from './canvas/BentoGraphEdgesLayer';
import { BentoGraphNodesLayer } from './canvas/BentoGraphNodesLayer';
import { BentoCytoscapeView } from './canvas/BentoCytoscapeView';

export type CanvasViewMode = 'mindmap' | 'orbital' | 'lineage' | 'timeline' | 'map' | 'cytoscape';

interface Props {
  initialHubs?: BentoHub[];
  initialNodes?: BentoNode[];
  initialEdges?: BentoEdge[];
  initialReports?: BentoReport[];
  activeHubId?: string;
  onOpenInjector?: (type: 'node' | 'edge' | 'hub') => void;
  onRunSomaPrompt?: (prompt: string, hubId?: string) => void;
}

export const BentoGraphCanvas: React.FC<Props> = ({
  initialHubs = [],
  initialNodes = [],
  initialEdges = [],
  initialReports = [],
  activeHubId,
  onRunSomaPrompt
}) => {
  const g = useBentoGraphData({
    initialHubs,
    initialNodes,
    initialEdges,
    initialReports,
    activeHubId
  });

  return (
    <div className="relative w-full h-[calc(100vh-56px)] flex overflow-hidden bg-[#181A1E] select-none">
      {/* PANEL LATERAL IZQUIERDO (SPLIT-VIEW 28%, MIN 360px, MAX 480px) */}
      {g.selectedEntity && (
        <BentoNodeDetailPanel
          selectedEntity={g.selectedEntity}
          nodes={g.nodes}
          edges={g.edges}
          selectedTopics={g.selectedTopics}
          toggleTopicPill={g.toggleTopicPill}
          selectedMetrics={g.selectedMetrics}
          selectedCityInfo={g.selectedCityInfo}
          selectedNodeTopics={g.selectedNodeTopics}
          selectedPhotos={g.selectedPhotos}
          activeCarouselIdx={g.activeCarouselIdx}
          setActiveCarouselIdx={g.setActiveCarouselIdx}
          currentHubId={g.currentHubId}
          onClose={() => g.setSelectedEntity(null)}
          onSelectNodeById={(nodeId) => {
            const found = g.nodes.find((n) => n.id === nodeId);
            if (!found) return;
            g.setSelectedEntity({
              id: found.id,
              label: found.label,
              type: found.type,
              x: 0,
              y: 0,
              width: 240,
              height: 120,
              epoch: found.epoch || '',
              summary: found.summary || '',
              imageUrl: found.primary_image_url || '',
              rawNode: found
            });
            g.setActiveCarouselIdx(0);
          }}
          onRunSomaPrompt={onRunSomaPrompt}
        />
      )}

      {/* ÁREA DE LIENZO INFINITO */}
      <div className="flex-1 relative w-full h-full overflow-hidden">
        {/* BARRA SUPERIOR FLOTANTE */}
        <BentoTopDock
          viewMode={g.viewMode}
          setViewMode={g.setViewMode}
          currentHubId={g.currentHubId}
          onSelectHub={g.handleSelectHub}
          hubs={g.hubs}
          nodesCount={g.nodes.length}
          availableTopics={g.availableTopics}
          selectedTopics={g.selectedTopics}
          toggleTopicPill={g.toggleTopicPill}
          onClearTopics={() => g.setSelectedTopics([])}
          isTopicsMenuOpen={g.isTopicsMenuOpen}
          setIsTopicsMenuOpen={g.setIsTopicsMenuOpen}
          topicsMenuRef={g.topicsMenuRef}
          hubScopedNodesCount={g.hubScopedNodes.length}
          filteredNodesCount={g.filteredNodes.length}
          clustersCount={g.networkAnalysis.clusters.length}
          showGeoBackdrop={g.showGeoBackdrop}
          setShowGeoBackdrop={g.setShowGeoBackdrop}
        />

        {/* LEYENDA Y CONTROLES INFERIORES */}
        {g.viewMode !== 'map' && g.viewMode !== 'cytoscape' && (
          <BentoBottomDock
            clustersCount={g.networkAnalysis.clusters.length}
            showClusterHulls={g.showClusterHulls}
            setShowClusterHulls={g.setShowClusterHulls}
            showAnaliticaLayer={g.showAnaliticaLayer}
            setShowAnaliticaLayer={g.setShowAnaliticaLayer}
            showAnalogicaLayer={g.showAnalogicaLayer}
            setShowAnalogicaLayer={g.setShowAnalogicaLayer}
            categoryFilter={g.categoryFilter}
            setCategoryFilter={g.setCategoryFilter}
            isRelationsMenuOpen={g.isRelationsMenuOpen}
            setIsRelationsMenuOpen={g.setIsRelationsMenuOpen}
            relationsMenuRef={g.relationsMenuRef}
            showTimeFilter={g.showTimeFilter}
            setShowTimeFilter={g.setShowTimeFilter}
            timeMinYear={g.timeMinYear}
            timeMaxYear={g.timeMaxYear}
          />
        )}

        {/* BARRA FLOTANTE DE CONTROL TEMPORAL */}
        {g.viewMode !== 'map' && g.showTimeFilter && (
          <BentoTimeFilterBar
            timeMinYear={g.timeMinYear}
            setTimeMinYear={g.setTimeMinYear}
            timeMaxYear={g.timeMaxYear}
            setTimeMaxYear={g.setTimeMaxYear}
          />
        )}

        {/* MODO MAPA GEOGRÁFICO HISTÓRICO 1:1 o MOTOR CYTOSCAPE.JS */}
        {g.viewMode === 'cytoscape' ? (
          <BentoCytoscapeView
            nodes={g.filteredNodes}
            edges={g.filteredEdges}
            showAnaliticaLayer={g.showAnaliticaLayer}
            setShowAnaliticaLayer={g.setShowAnaliticaLayer}
            showAnalogicaLayer={g.showAnalogicaLayer}
            setShowAnalogicaLayer={g.setShowAnalogicaLayer}
            currentHubId={g.currentHubId}
            onRefreshGraph={g.reloadGraph}
            onSelectNode={(node) => {
              g.setSelectedEntity({
                id: node.id,
                label: node.label,
                type: node.type,
                x: 0,
                y: 0,
                width: 240,
                height: 120,
                epoch: node.epoch || '',
                summary: node.summary || '',
                imageUrl: node.primary_image_url || '',
                rawNode: node
              });
              g.setActiveCarouselIdx(0);
            }}
          />
        ) : g.viewMode === 'map' ? (
          <BentoLeafletMap
            hubs={g.filteredHubs}
            nodes={g.filteredNodes}
            edges={g.filteredEdges}
            currentHubId={g.currentHubId}
            selectedEntity={g.selectedEntity}
            nodeMetrics={g.networkAnalysis.nodeMetrics}
            onSelectEntity={(entity) => {
              g.setSelectedEntity(entity);
              g.setActiveCarouselIdx(0);
            }}
          />
        ) : (
          <>
            {/* CAPA BACKDROP HÍBRIDA (GEO-GRAFO 1:1 DETRÁS DEL LIENZO D3) */}
            {g.showGeoBackdrop && (
              <div className="absolute inset-0 z-0 opacity-42 pointer-events-none transition-opacity duration-500">
                <BentoLeafletMap
                  hubs={g.filteredHubs}
                  nodes={g.backdropMapNodes}
                  edges={g.filteredEdges}
                  currentHubId={g.geoFocusHubId || g.currentHubId}
                  selectedEntity={g.selectedEntity}
                  nodeMetrics={g.networkAnalysis.nodeMetrics}
                  isBackdrop={true}
                  onSelectEntity={() => {}}
                />
              </div>
            )}

            {/* CONTROLES FLOTANTES DE ZOOM */}
            <BentoZoomControls
              onZoomIn={g.handleZoomIn}
              onZoomOut={g.handleZoomOut}
              onCenter={g.handleCenter}
            />

            {/* POPOVER FLOTANTE EN HOVER */}
            <BentoEdgePopover hoveredEdge={g.hoveredEdge} />

            {/* SVG INFINITO CON REJILLA PUNTEADA DARK ACADEMIA */}
            <svg
              ref={g.svgRef}
              className="relative z-10 w-full h-full cursor-grab active:cursor-grabbing transition-colors duration-500"
              style={{
                backgroundColor: g.showGeoBackdrop ? 'rgba(20, 22, 25, 0.35)' : 'transparent',
                backgroundImage: 'radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px)',
                backgroundSize: '24px 24px'
              }}
            >
              <g ref={g.gRef}>
                <BentoGraphEdgesLayer
                  clusterHulls={g.clusterHulls}
                  viewMode={g.viewMode}
                  timelineDecades={g.timelineDecades}
                  visualEdges={g.visualEdges}
                  categoryFilter={g.categoryFilter}
                  edgeWeightScale={g.edgeWeightScale}
                  hoveredEdge={g.hoveredEdge}
                  setHoveredEdge={g.setHoveredEdge}
                  showTimeFilter={g.showTimeFilter}
                  nodeYearMap={g.nodeYearMap}
                  isLODMode={g.isLODMode}
                  svgRef={g.svgRef}
                />

                <BentoGraphNodesLayer
                  visualNodes={g.visualNodes}
                  viewMode={g.viewMode}
                  selectedEntity={g.selectedEntity}
                  networkAnalysis={g.networkAnalysis}
                  nodeYearMap={g.nodeYearMap}
                  isLODMode={g.isLODMode}
                  onSelectNode={(vn) => {
                    g.setSelectedEntity(vn);
                    g.setActiveCarouselIdx(0);
                    if (vn.type === 'hub') g.setGeoFocusHubId(vn.id);
                  }}
                  onToggleCollapse={g.toggleCollapse}
                />
              </g>
            </svg>
          </>
        )}
      </div>
    </div>
  );
};

export default BentoGraphCanvas;
