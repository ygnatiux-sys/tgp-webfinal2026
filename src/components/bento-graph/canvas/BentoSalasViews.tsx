// src/components/bento-graph/canvas/BentoSalasViews.tsx
// Fase 2: Vestíbulo de Salas (/), Portada de Sala (/sala/:slug) y navegación bidireccional TGP.
// Paleta estricta Dark Academia / Warm Obsidian (#141518, #1B1C20, #E6E1D6, acentos arena/dorado #DFBE82).

import React, { useState } from 'react';
import type { BentoHub, BentoNode, BentoSala, EcosystemLink } from '../../../lib/bentoGraphDb';
import { HubAmbientBackdrop } from '../../puzzles/HubAmbientBackdrop';
import { getHubBackdropSet } from '../../../data/puzzleHubsBackdrops';

const LINK_TIPO_LABEL: Record<string, string> = {
  web: 'TGP Web',
  alternative: 'Historia Alternativa',
  ediciones: 'Ediciones',
  hemeroteca: 'Hemeroteca',
  atlas: 'Atlas Causal'
};

interface LobbyProps {
  salas: BentoSala[];
  hubs: BentoHub[];
  nodes: BentoNode[];
  onOpenSala: (slug: string) => void;
  onOpenGlobal: () => void;
}

export const BentoSalasLobby: React.FC<LobbyProps> = ({
  salas,
  hubs,
  nodes,
  onOpenSala,
  onOpenGlobal
}) => {
  const [hoveredSalaSlug, setHoveredSalaSlug] = useState<string | null>(null);
  const countNodesInHub = (hubId: string) =>
    nodes.filter((n) => (n.hub_ids || []).includes(hubId) || n.hub_id === hubId).length;

  const activeLobbyTema = hoveredSalaSlug || salas[0]?.slug || 'transmision-y-hermetismo';

  return (
    <div className="relative w-full h-screen overflow-y-auto bg-[#0b0c10] text-[#E6E1D6] selection:bg-[#DFBE82]/30">
      <HubAmbientBackdrop tema={activeLobbyTema} />
      <div className="relative z-10 max-w-5xl mx-auto px-6 py-12 md:py-16 space-y-12">
        {/* Cabecera sobria del Vestíbulo */}
        <header className="space-y-4 border-b border-[#E6E1D6]/10 pb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 text-[11px] uppercase tracking-[0.2em] text-[#DFBE82]/90 font-mono">
              <span className="w-2 h-2 rounded-full bg-[#DFBE82]" />
              <span>The Great Puzzle Project · Grafo Editorial</span>
            </div>
            <div className="flex items-center gap-3 text-xs text-[#A39E93]">
              <a
                href="https://thegreatpuzzleproject.com"
                className="hover:text-[#DFBE82] transition"
              >
                ← Portada TGP
              </a>
              <span className="opacity-30">·</span>
              <a
                href="https://alternative.thegreatpuzzleproject.com"
                className="hover:text-[#DFBE82] transition"
              >
                Historia Alternativa
              </a>
              <span className="opacity-30">·</span>
              <a
                href="https://thegreatpuzzleproject.com/hemeroteca"
                className="hover:text-[#DFBE82] transition"
              >
                Hemeroteca
              </a>
            </div>
          </div>

          <h1 className="text-3xl md:text-4xl font-serif tracking-tight text-[#F2EDE4]">
            Salas de Investigación y Genealogías
          </h1>
          <p className="text-sm md:text-base text-[#ABA69B] max-w-2xl leading-relaxed">
            Elegí una Sala temática para explorar sus constelaciones de autores, textos y territorios sin mezclar tradiciones ni épocas.
          </p>
        </header>

        {/* Grilla de 3 Salas */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {salas.map((sala, idx) => {
            const salaHubs = hubs.filter(
              (h) => (h.sala_slug || 'transmision-y-hermetismo') === sala.slug
            );
            const nodeIds = new Set<string>();
            salaHubs.forEach((h) => {
              nodes.forEach((n) => {
                if ((n.hub_ids || []).includes(h.id) || n.hub_id === h.id) {
                  nodeIds.add(n.id);
                }
              });
            });
            const isPublic = sala.acceso !== 'miembros';
            const cardBackdrop = getHubBackdropSet(sala.slug).images[idx % 5] || getHubBackdropSet(sala.slug).images[0];

            return (
              <article
                key={sala.id}
                onMouseEnter={() => setHoveredSalaSlug(sala.slug)}
                onMouseLeave={() => setHoveredSalaSlug(null)}
                onClick={() => onOpenSala(sala.slug)}
                className="group cursor-pointer overflow-hidden rounded-2xl bg-[#1B1C20]/76 backdrop-blur-md hover:bg-[#212328]/86 border border-[#E6E1D6]/12 hover:border-[#DFBE82]/50 flex flex-col justify-between transition duration-300 shadow-xl"
              >
                {cardBackdrop && (
                  <div className="relative h-28 w-full overflow-hidden border-b border-[#E6E1D6]/10 bg-[#101116]">
                    <img
                      src={cardBackdrop.url}
                      alt={sala.titulo}
                      loading="lazy"
                      className="h-full w-full object-cover object-center opacity-60 saturate-[0.75] transition-all duration-700 ease-out group-hover:opacity-95 group-hover:saturate-[1.15] group-hover:scale-[1.04]"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1B1C20] via-[#1B1C20]/30 to-transparent" />
                  </div>
                )}
                <div className="p-6 flex-1 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono uppercase tracking-wider">
                    <span className="text-[#DFBE82]/85">Sala 0{idx + 1}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full border ${
                        isPublic
                          ? 'border-[#DFBE82]/35 text-[#DFBE82] bg-[#DFBE82]/10'
                          : 'border-[#E6E1D6]/15 text-[#ABA69B] bg-[#141518]'
                      }`}
                    >
                      {isPublic ? 'Abierta' : 'Miembros'}
                    </span>
                  </div>

                  <h2 className="text-xl font-serif text-[#F2EDE4] group-hover:text-[#DFBE82] transition leading-snug">
                    {sala.titulo}
                  </h2>

                  {sala.subtitulo && (
                    <p className="text-xs text-[#DFBE82]/75 leading-relaxed">{sala.subtitulo}</p>
                  )}

                  {sala.descripcion_breve && (
                    <p className="text-xs text-[#ABA69B] leading-relaxed">
                      {sala.descripcion_breve}
                    </p>
                  )}
                </div>

                <div className="space-y-4 pt-4 border-t border-[#E6E1D6]/8">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[#ABA69B]">
                    <span>
                      {salaHubs.length} {salaHubs.length === 1 ? 'constelación' : 'constelaciones'}
                    </span>
                    <span>{nodeIds.size} nodos</span>
                  </div>

                  {/* Vista previa de constelaciones contenidas */}
                  {salaHubs.length > 0 && (
                    <ul className="space-y-1">
                      {salaHubs.slice(0, 3).map((h) => (
                        <li
                          key={h.id}
                          className="text-[11.5px] text-[#CFC9BD] truncate flex items-center justify-between gap-2"
                        >
                          <span className="truncate">· {h.title}</span>
                          <span className="text-[10px] font-mono text-[#8A857B] shrink-0">
                            {countNodesInHub(h.id)}
                          </span>
                        </li>
                      ))}
                      {salaHubs.length > 3 && (
                        <li className="text-[10.5px] font-mono text-[#8A857B]">
                          + {salaHubs.length - 3} constelaciones más
                        </li>
                      )}
                    </ul>
                  )}

                  <div className="pt-1 flex items-center justify-between text-xs font-medium text-[#DFBE82]">
                    <span>Entrar a la Sala</span>
                    <span className="group-hover:translate-x-1 transition-transform">→</span>
                  </div>
                </div>
                </div>
              </article>
            );
          })}
        </section>

        {/* Pie discreto con acceso secundario a la Red Global Completa */}
        <footer className="pt-6 border-t border-[#E6E1D6]/10 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-[#8A857B]">
            Archivo vivo en Cloudflare D1 · {salas.length} Salas · {hubs.length} Constelaciones ·{' '}
            {nodes.length} Nodos verificados
          </div>
          <button
            type="button"
            onClick={onOpenGlobal}
            className="px-4 py-2 rounded-full bg-[#1B1C20] hover:bg-[#25272D] border border-[#E6E1D6]/15 hover:border-[#DFBE82]/40 text-xs text-[#CFC9BD] hover:text-[#F2EDE4] cursor-pointer transition"
          >
            Ver Red Global Completa ({nodes.length} nodos) →
          </button>
        </footer>
      </div>
    </div>
  );
};

interface SalaDetailProps {
  sala: BentoSala;
  hubs: BentoHub[];
  nodes: BentoNode[];
  onBackToLobby: () => void;
  onOpenHub: (hubId: string) => void;
  onOpenGlobal: () => void;
}

export const BentoSalaDetailView: React.FC<SalaDetailProps> = ({
  sala,
  hubs,
  nodes,
  onBackToLobby,
  onOpenHub,
  onOpenGlobal
}) => {
  const [hoveredHubHint, setHoveredHubHint] = useState<string | null>(null);
  const salaHubs = hubs.filter(
    (h) => (h.sala_slug || 'transmision-y-hermetismo') === sala.slug
  );
  const ecoLinks: EcosystemLink[] = Array.isArray(sala.ecosystem_links)
    ? sala.ecosystem_links
    : [];

  return (
    <div className="relative w-full h-screen overflow-y-auto bg-[#0b0c10] text-[#E6E1D6] selection:bg-[#DFBE82]/30">
      <HubAmbientBackdrop tema={hoveredHubHint || sala.slug} />
      <div className="relative z-10 max-w-5xl mx-auto px-6 py-10 md:py-14 space-y-10">
        {/* Breadcrumb de navegación */}
        <nav className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-[#ABA69B]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToLobby}
              className="hover:text-[#DFBE82] cursor-pointer transition"
            >
              Salas
            </button>
            <span className="opacity-40">›</span>
            <span className="text-[#F2EDE4]">{sala.titulo}</span>
          </div>
          <button
            type="button"
            onClick={onOpenGlobal}
            className="text-[11px] hover:text-[#DFBE82] cursor-pointer transition"
          >
            Red Global ({nodes.length} nodos)
          </button>
        </nav>

        {/* Cabecera Editorial de la Sala */}
        <header className="rounded-2xl bg-[#1B1C20]/75 backdrop-blur-md border border-[#E6E1D6]/12 p-7 md:p-9 space-y-3 shadow-xl">
          <div className="flex items-center gap-2 text-[10.5px] font-mono uppercase tracking-[0.18em] text-[#DFBE82]">
            <span>Sala Temática</span>
            <span className="opacity-40">·</span>
            <span>
              {salaHubs.length} {salaHubs.length === 1 ? 'Constelación' : 'Constelaciones'}
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-serif text-[#F2EDE4] leading-tight">
            {sala.titulo}
          </h1>
          {sala.subtitulo && (
            <p className="text-sm text-[#DFBE82]/80">{sala.subtitulo}</p>
          )}
          {sala.descripcion_breve && (
            <p className="text-sm text-[#ABA69B] max-w-3xl leading-relaxed pt-1">
              {sala.descripcion_breve}
            </p>
          )}
        </header>

        {/* Constelaciones estrictamente pertenecientes a esta Sala */}
        <section className="space-y-4">
          <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#8A857B]">
            Constelaciones en esta Sala
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {salaHubs.map((hub) => {
              const hubNodes = nodes.filter(
                (n) => (n.hub_ids || []).includes(hub.id) || n.hub_id === hub.id
              );
              const isPublic = hub.acceso === 'publica';
              return (
                <article
                  key={hub.id}
                  onMouseEnter={() => setHoveredHubHint(`${hub.id} ${hub.title}`)}
                  onMouseLeave={() => setHoveredHubHint(null)}
                  onClick={() => onOpenHub(hub.id)}
                  className="group cursor-pointer rounded-xl bg-[#1B1C20]/76 backdrop-blur-md hover:bg-[#22242A]/88 border border-[#E6E1D6]/12 hover:border-[#DFBE82]/50 p-5 flex flex-col justify-between gap-4 transition shadow-lg"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono">
                      <span className="text-[#DFBE82]/85 truncate">
                        {hub.era || 'Constelación histórica'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border shrink-0 ${
                          isPublic
                            ? 'border-[#DFBE82]/35 text-[#DFBE82] bg-[#DFBE82]/10'
                            : 'border-[#E6E1D6]/15 text-[#ABA69B] bg-[#141518]'
                        }`}
                      >
                        {isPublic ? 'Muestra abierta' : 'Miembros'}
                      </span>
                    </div>
                    <h2 className="text-lg font-serif text-[#F2EDE4] group-hover:text-[#DFBE82] transition">
                      {hub.title}
                    </h2>
                    {hub.description && (
                      <p className="text-xs text-[#ABA69B] line-clamp-2 leading-relaxed">
                        {hub.description}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#E6E1D6]/8 text-xs">
                    <span className="font-mono text-[11px] text-[#8A857B]">
                      {hubNodes.length} nodos aislados
                    </span>
                    <span className="text-[#DFBE82] font-medium">
                      Abrir taller →
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Bloque bidireccional: Lecturas relacionadas en TGP */}
        {ecoLinks.length > 0 && (
          <section className="rounded-2xl bg-[#18191D] border border-[#DFBE82]/20 p-6 space-y-3">
            <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#DFBE82]">
              Lecturas relacionadas en TGP
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ecoLinks.map((lnk, idx) => (
                <a
                  key={`${lnk.url}-${idx}`}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#1F2127] hover:bg-[#262931] border border-[#E6E1D6]/10 hover:border-[#DFBE82]/40 transition group"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-[#DFBE82]/80">
                      {LINK_TIPO_LABEL[lnk.tipo] || lnk.tipo}
                    </div>
                    <div className="text-xs text-[#F2EDE4] group-hover:text-[#DFBE82] truncate mt-0.5">
                      {lnk.titulo}
                    </div>
                  </div>
                  <span className="text-[#ABA69B] group-hover:text-[#DFBE82] shrink-0">↗</span>
                </a>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

interface MembersGateProps {
  hub: BentoHub | null;
  sala: BentoSala | null;
  openSampleHub?: BentoHub | null;
  nodeCount: number;
  onBackToLobby: () => void;
  onBackToSala?: (slug: string) => void;
  onOpenSampleHub?: (hubId: string) => void;
}

export const BentoMembersGate: React.FC<MembersGateProps> = ({
  hub,
  sala,
  openSampleHub,
  nodeCount,
  onBackToLobby,
  onBackToSala,
  onOpenSampleHub
}) => {
  const title = hub ? hub.title : 'Red Global Completa TGP';
  const subtitle = hub
    ? hub.era || 'Constelación de investigación profunda'
    : `Cruce transversal de todas las Salas (${nodeCount} nodos verificados)`;
  const ecoLinks: EcosystemLink[] = [
    ...(hub?.ecosystem_links || []),
    ...(sala?.ecosystem_links || [])
  ].filter((l, i, arr) => l?.url && arr.findIndex((x) => x.url === l.url) === i);

  return (
    <div className="relative w-full h-screen overflow-y-auto bg-[#0b0c10] text-[#E6E1D6] flex items-center justify-center p-6">
      <HubAmbientBackdrop tema={hub?.title || sala?.slug || 'gnosticismo'} />
      <div className="relative z-10 max-w-xl w-full rounded-2xl bg-[#1B1C20]/82 backdrop-blur-xl border border-[#DFBE82]/30 p-8 space-y-6 shadow-2xl">
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono uppercase tracking-[0.18em]">
          <span className="text-[#DFBE82]">Acceso para Miembros · TGP Grafo</span>
          <span className="px-2.5 py-0.5 rounded-full bg-[#141518] border border-[#E6E1D6]/15 text-[#ABA69B]">
            Vista previa
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-serif text-[#F2EDE4] leading-snug">{title}</h1>
          <p className="text-xs font-mono text-[#DFBE82]/80">{subtitle}</p>
          <p className="text-sm text-[#ABA69B] leading-relaxed pt-2">
            {hub?.description ||
              'Esta constelación incluye el mapa interactivo completo de fuentes primarias, capa analítica y analógica, líneas temporales y asistente editorial.'}
          </p>
        </div>

        <div className="rounded-xl bg-[#141518] border border-[#E6E1D6]/10 p-4 text-xs text-[#CFC9BD] space-y-1.5">
          <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#DFBE82]">
            Qué incluye la membresía
          </div>
          <p className="text-[#ABA69B] leading-relaxed">
            Acceso íntegro a todas las constelaciones reservadas, la Red Global de {nodeCount} nodos, métricas de centralidad y cruces bibliográficos verificados.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {openSampleHub && onOpenSampleHub && (
            <button
              type="button"
              onClick={() => onOpenSampleHub(openSampleHub.id)}
              className="px-4 py-2 rounded-full bg-[#DFBE82] hover:bg-[#EBD09B] text-[#141518] text-xs font-semibold cursor-pointer transition"
            >
              Probar muestra abierta: {openSampleHub.title.slice(0, 32)} →
            </button>
          )}
          {sala && onBackToSala && (
            <button
              type="button"
              onClick={() => onBackToSala(sala.slug)}
              className="px-4 py-2 rounded-full bg-[#22242A] hover:bg-[#2A2D35] border border-[#E6E1D6]/15 text-xs text-[#E6E1D6] cursor-pointer transition"
            >
              Volver a {sala.titulo}
            </button>
          )}
          <button
            type="button"
            onClick={onBackToLobby}
            className="px-4 py-2 rounded-full bg-transparent hover:bg-white/[0.05] border border-[#E6E1D6]/15 text-xs text-[#ABA69B] hover:text-[#F2EDE4] cursor-pointer transition"
          >
            ← Todas las Salas
          </button>
        </div>

        {ecoLinks.length > 0 && (
          <div className="pt-4 border-t border-[#E6E1D6]/10 space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#8A857B]">
              Lecturas gratuitas relacionadas en TGP
            </div>
            <div className="space-y-1.5">
              {ecoLinks.slice(0, 3).map((lnk, idx) => (
                <a
                  key={`${lnk.url}-${idx}`}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#141518] hover:bg-[#22242A] border border-[#E6E1D6]/10 text-xs text-[#E6E1D6] hover:text-[#DFBE82] transition"
                >
                  <span className="truncate">{lnk.titulo}</span>
                  <span className="opacity-60">↗</span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
