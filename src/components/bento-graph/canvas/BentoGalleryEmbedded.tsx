// src/components/bento-graph/canvas/BentoGalleryEmbedded.tsx
// Vista Galería Epocal Bento 4:3 integrada como 7.º modo del protagonista (cero solapas)

import React from 'react';
import type { BentoHub, BentoNode, BentoEdge } from '../../../lib/bentoGraphDb';

interface Props {
  hubs: BentoHub[];
  nodes: BentoNode[];
  edges: BentoEdge[];
  onSelectNode: (node: BentoNode) => void;
}

export const BentoGalleryEmbedded: React.FC<Props> = ({ hubs, nodes, edges, onSelectNode }) => {
  return (
    <div className="w-full h-full overflow-y-auto px-6 py-6 bg-[#131314] text-[#E3E3E3] select-text">
      <div className="max-w-7xl mx-auto space-y-10 pb-16">
        {hubs.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
              <h2 className="text-sm font-medium text-[#E3E3E3] tracking-wide">
                Constelaciones Epocales
              </h2>
              <span className="text-xs text-[#9AA0A6]">{hubs.length} universos</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {hubs.map((h) => (
                <div
                  key={h.id}
                  className="p-4 rounded-2xl bg-[#1E1F20] border border-white/[0.07] hover:border-[#8AB4F8]/35 transition space-y-2"
                >
                  <div className="text-[10px] uppercase tracking-wider text-[#A8C7FA]">
                    {h.era || 'Era Histórica'}
                  </div>
                  <h3 className="text-sm font-medium text-white">{h.title}</h3>
                  {h.description && (
                    <p className="text-xs text-[#9AA0A6] leading-relaxed line-clamp-3">{h.description}</p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
            <h2 className="text-sm font-medium text-[#E3E3E3] tracking-wide">
              Entidades y Pensadores
            </h2>
            <span className="text-xs text-[#9AA0A6]">{nodes.length} fichas</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {nodes.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onSelectNode(n)}
                className="text-left rounded-2xl bg-[#1E1F20] border border-white/[0.07] hover:border-[#8AB4F8]/45 overflow-hidden flex flex-col transition cursor-pointer group"
              >
                {n.primary_image_url && (
                  <div className="aspect-[4/3] w-full bg-[#0E0F10] overflow-hidden">
                    <img
                      src={n.primary_image_url}
                      alt={n.label}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  </div>
                )}
                <div className="p-4 space-y-1.5 flex-1">
                  <div className="text-[10px] uppercase tracking-wider text-[#A8C7FA]">
                    {n.epoch || n.type}
                  </div>
                  <h4 className="text-sm font-medium text-white">{n.label}</h4>
                  {n.summary && (
                    <p className="text-xs text-[#9AA0A6] leading-relaxed line-clamp-3">{n.summary}</p>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>

        {edges.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between border-b border-white/[0.07] pb-2.5">
              <h2 className="text-sm font-medium text-[#E3E3E3] tracking-wide">
                Puentes Documentados
              </h2>
              <span className="text-xs text-[#9AA0A6]">{edges.length} conexiones</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {edges.slice(0, 40).map((e) => (
                <div
                  key={e.id}
                  className="p-3.5 rounded-2xl bg-[#1E1F20] border border-white/[0.07] space-y-1"
                >
                  <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider">
                    <span className={e.layer === 'analogica' ? 'text-[#F2C97D]' : 'text-[#A8C7FA]'}>
                      {e.relation_type}
                    </span>
                    <span className="text-[#9AA0A6]">· {e.layer || 'analitica'}</span>
                  </div>
                  <div className="text-xs text-[#E3E3E3]">{e.relation_label}</div>
                  {e.evidence_note && (
                    <div className="text-[11px] text-[#9AA0A6] line-clamp-2">{e.evidence_note}</div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
