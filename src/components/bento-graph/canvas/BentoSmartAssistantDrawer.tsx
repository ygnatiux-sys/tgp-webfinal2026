// src/components/bento-graph/canvas/BentoSmartAssistantDrawer.tsx
// Sidebar derecho estilo Gemini App (Dark Material You reposado)
// Absorbe Run Soma, Inbox IA y + Inyectar como tarjetas HITL inline,
// agrega Lentes de Fuente (Biblioteca Turso · Abierto · Híbrido) y
// disparador editorial: "Crear Post desde este racimo".

import React, { useState, useRef, useEffect, useMemo } from 'react';
import type { BentoNode, BentoEdge } from '../../../lib/bentoGraphDb';
import { rankBridgeNodes } from '../../../lib/dissectionMath';
import { CuracionBentoTray } from '../../shared/CuracionBentoTray';

export type AssistantLens = 'turso' | 'open' | 'hybrid';

interface DraftPayload {
  title: string;
  summary: string;
  markdownBody: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  lens?: AssistantLens;
  modelUsed?: string;
  tursoHitsCount?: number;
  draft?: DraftPayload;
  dispatchResult?: {
    ok: boolean;
    message?: string;
    directUrl?: string;
    commitUrl?: string | null;
    filename?: string;
    markdown?: string;
    targetUrl?: string;
  };
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  focusNodes: BentoNode[];
  focusEdges: BentoEdge[];
  hubTitle: string;
  currentHubId?: string;
  isDissectionCrop?: boolean;
  onRunSomaPrompt?: (prompt: string, hubId?: string) => void;
}

const LENS_META: Record<AssistantLens, { label: string; short: string; desc: string }> = {
  hybrid: { label: 'Híbrido', short: 'Híbrido', desc: 'Contrasta Biblioteca Turso vs. contexto abierto' },
  turso: { label: 'Mi Biblioteca', short: 'Turso', desc: 'Solo tus 1.514 libros + Grafo D1' },
  open: { label: 'Abierto', short: 'Abierto', desc: 'Conocimiento general Gemini + Grafo' }
};

function renderMiniMarkdown(md: string): string {
  return md
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/^### (.*$)/gim, '<h4 class="text-xs font-semibold text-[#A8C7FA] mt-3 mb-1">$1</h4>')
    .replace(/^## (.*$)/gim, '<h3 class="text-[13px] font-semibold text-white mt-3.5 mb-1.5">$1</h3>')
    .replace(/\*\*([^*]+)\*\*/gim, '<strong class="text-white font-medium">$1</strong>')
    .replace(/\*([^*]+)\*/gim, '<em class="text-[#C4C7C5]">$1</em>')
    .replace(/`([^`]+)`/gim, '<code class="px-1.5 py-0.5 rounded bg-[#282A2C] text-[#A8C7FA] text-[11px]">$1</code>')
    .replace(/^- (.*$)/gim, '<div class="pl-3 border-l border-white/15 my-1 text-[#D4D6D8]">$1</div>')
    .replace(/\n/g, '<br/>');
}

function triggerDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const BentoSmartAssistantDrawer: React.FC<Props> = ({
  isOpen,
  onClose,
  focusNodes,
  focusEdges,
  hubTitle,
  currentHubId,
  isDissectionCrop = false,
  onRunSomaPrompt
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [lens, setLens] = useState<AssistantLens>('hybrid');
  const [loading, setLoading] = useState(false);
  const [dispatchingId, setDispatchingId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [focusExpanded, setFocusExpanded] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'curacion'>('chat');
  const [wideMode, setWideMode] = useState(false);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const plusRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages, loading]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (plusRef.current && !plusRef.current.contains(e.target as Node)) {
        setPlusMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (!isOpen) return null;

  const nodeLabelMap = new Map(focusNodes.map((n) => [n.id, n.label]));

  const serializedFocusNodes = focusNodes.slice(0, 25).map((n) => ({
    id: n.id,
    label: n.label,
    epoch: n.epoch || (n.year_start != null ? String(n.year_start) : ''),
    summary: n.summary || ''
  }));

  const serializedFocusEdges = focusEdges.slice(0, 35).map((e) => ({
    source_id: e.source_id,
    target_id: e.target_id,
    sourceLabel: nodeLabelMap.get(e.source_id) || e.source_id,
    targetLabel: nodeLabelMap.get(e.target_id) || e.target_id,
    relation_type: e.relation_type,
    layer: e.layer || 'analitica',
    book_or_source_title: e.book_or_source_title || e.evidence_book || '',
    evidence_note: e.evidence_note || e.relation_label || ''
  }));

  const cropBridgeSummary = useMemo(() => {
    if (!focusNodes.length || !focusEdges.length) return '';
    const degMap = new Map<string, number>();
    focusNodes.forEach((n) => degMap.set(n.id, 0));
    focusEdges.forEach((e) => {
      degMap.set(e.source_id, (degMap.get(e.source_id) || 0) + 1);
      degMap.set(e.target_id, (degMap.get(e.target_id) || 0) + 1);
    });
    const { ranking } = rankBridgeNodes(focusNodes, focusEdges, degMap, 5);
    return ranking.map((r) => `- ${r.label} (bisagra ${r.flowPct}% · ${r.degree} vínculos)`).join('\n');
  }, [focusNodes, focusEdges]);

  async function runDissectionMode(
    dissectionMode: 'hypotheses' | 'chapter-outline' | 'microchronicle',
    label: string
  ) {
    if (loading || focusNodes.length === 0) return;
    const userMsg: ChatMessage = {
      id: `u-dis-${Date.now()}`,
      role: 'user',
      text: `[Mesa de Disección · ${label}] (${focusNodes.length} nodos · ${focusEdges.length} aristas)`,
      lens
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    try {
      const res = await fetch('/api/bento-graph/smart-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'dissection-analyze',
          dissectionMode,
          lens,
          prompt: input.trim(),
          hubTitle,
          focusNodes: serializedFocusNodes,
          focusEdges: serializedFocusEdges,
          bridgeSummary: cropBridgeSummary
        })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error analizando el recorte');
      if (input.trim()) setInput('');
      setMessages((prev) => [
        ...prev,
        {
          id: `a-dis-${Date.now()}`,
          role: 'assistant',
          text: data.answer || '',
          lens: data.lens,
          modelUsed: data.modelUsed,
          tursoHitsCount: data.tursoHitsCount
        }
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-dis-${Date.now()}`,
          role: 'assistant',
          text: `⚠️ No pude analizar el recorte: ${err?.message || 'Error de conexión'}`
        }
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function handleCopyMarkdown(msgId: string, markdownText: string) {
    try {
      await navigator.clipboard.writeText(markdownText);
      setCopiedMsgId(msgId);
      window.setTimeout(() => setCopiedMsgId((cur) => (cur === msgId ? null : cur)), 2000);
    } catch {}
  }

  async function sendChat(customPrompt?: string) {
    const q = (customPrompt ?? input).trim();
    if (!q || loading) return;
    if (!customPrompt) setInput('');

    const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', text: q, lens };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await fetch('/api/bento-graph/smart-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'chat',
          lens,
          prompt: q,
          hubTitle,
          focusNodes: serializedFocusNodes,
          focusEdges: serializedFocusEdges
        })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error del asistente');
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer || '',
          lens: data.lens,
          modelUsed: data.modelUsed,
          tursoHitsCount: data.tursoHitsCount
        }
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: `⚠️ No pude completar la consulta: ${err?.message || 'Error de conexión'}`
        }
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function handleDraftPostFromCluster() {
    if (loading) return;
    const focusTitle = focusNodes.length
      ? focusNodes.slice(0, 3).map((n) => n.label).join(', ')
      : hubTitle || 'Red Global TGP';

    setMessages((prev) => [
      ...prev,
      {
        id: `u-draft-${Date.now()}`,
        role: 'user',
        text: `Forjar borrador de post desde este racimo (${focusTitle})`,
        lens
      }
    ]);
    setLoading(true);

    try {
      const res = await fetch('/api/bento-graph/smart-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'draft-post',
          lens,
          prompt: input.trim() || `Articulá un post breve y filoso sobre ${focusTitle}`,
          hubTitle,
          focusNodes: serializedFocusNodes,
          focusEdges: serializedFocusEdges
        })
      });
      const data = await res.json();
      if (!data.ok) throw new Error(data.error || 'Error generando borrador');
      setInput('');
      setMessages((prev) => [
        ...prev,
        {
          id: `a-draft-${Date.now()}`,
          role: 'assistant',
          text: `Borrador listo desde el racimo. Revisalo abajo y elegí destino (nada se publica sin tu clic):`,
          lens: data.lens,
          modelUsed: data.modelUsed,
          tursoHitsCount: data.tursoHitsCount,
          draft: data.draft
        }
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-d-${Date.now()}`,
          role: 'assistant',
          text: `⚠️ No pude armar el borrador: ${err?.message || 'Error de conexión'}`
        }
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function handleDispatchDraft(msgId: string, draft: DraftPayload, destination: 'hemeroteca' | 'alternative' | 'scriptorium') {
    if (dispatchingId) return;
    setDispatchingId(`${msgId}-${destination}`);
    try {
      const res = await fetch('/api/bento-graph/smart-assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'dispatch-post',
          destination,
          draft,
          focusNodes: focusNodes.slice(0, 5).map((n) => ({
            id: n.id,
            label: n.label,
            epoch: n.epoch || '',
            primary_image_url: n.primary_image_url || ''
          })),
          hubTitle
        })
      });
      const data = await res.json();
      if (data.ok && destination === 'scriptorium' && data.markdown) {
        triggerDownload(data.filename || 'borrador-grafo.md', data.markdown);
      } else if (data.ok && data.queuedLocally && data.markdown) {
        triggerDownload(data.filename || 'borrador-grafo.md', data.markdown);
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                dispatchResult: {
                  ok: Boolean(data.ok),
                  message: data.message || data.error || 'Acción ejecutada.',
                  directUrl: data.directUrl,
                  commitUrl: data.commitUrl,
                  filename: data.filename,
                  markdown: data.markdown,
                  targetUrl: data.targetUrl
                }
              }
            : m
        )
      );
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                dispatchResult: { ok: false, message: err?.message || 'Error de despacho' }
              }
            : m
        )
      );
    } finally {
      setDispatchingId(null);
    }
  }

  function openLegacyModal(id: string) {
    setPlusMenuOpen(false);
    (document.getElementById(id) as HTMLDialogElement | null)?.showModal?.();
  }

  function handleRunSomaDossier() {
    setPlusMenuOpen(false);
    const topic = focusNodes.length
      ? `Dossier historiográfico sobre ${focusNodes.slice(0, 4).map((n) => n.label).join(', ')}`
      : `Síntesis historiográfica de ${hubTitle || 'Red Global TGP'}`;
    if (onRunSomaPrompt) {
      onRunSomaPrompt(topic, currentHubId);
    } else {
      openLegacyModal('soma-report-modal');
    }
  }

  return (
    <aside
      aria-label="Asistente Smart TGP"
      className={`${
        wideMode ? 'w-full sm:w-[760px] xl:w-[900px]' : 'w-full sm:w-[390px] xl:w-[410px]'
      } shrink-0 h-full bg-[#131314] border-l border-white/[0.08] flex flex-col z-30 select-text transition-[width] duration-300`}
    >
      {/* CABECERA LIMPIA ESTILO GEMINI APP */}
      <div className="h-12 shrink-0 px-4 flex items-center justify-between border-b border-white/[0.06] gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <svg className="w-4 h-4 text-[#A8C7FA] shrink-0" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2c.4 4.8 3.2 7.6 8 8-4.8.4-7.6 3.2-8 8-.4-4.8-3.2-7.6-8-8 4.8-.4 7.6-3.2 8-8Z" />
          </svg>
          <span className="text-sm font-medium text-[#E3E3E3] truncate">
            Asistente Editorial
          </span>
          <div className="inline-flex rounded-lg bg-[#0D0E10] border border-white/[0.08] p-0.5 text-[10.5px] ml-1">
            <button
              type="button"
              onClick={() => setDrawerTab('chat')}
              className={`px-2 py-0.5 rounded cursor-pointer transition ${
                drawerTab === 'chat' ? 'bg-white/[0.12] text-white font-medium' : 'text-[#9AA0A6] hover:text-white'
              }`}
            >
              Chat
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerTab('curacion');
                setWideMode(true);
              }}
              className={`px-2 py-0.5 rounded cursor-pointer transition ${
                drawerTab === 'curacion' ? 'bg-[#D4A359] text-[#111214] font-semibold' : 'text-[#9AA0A6] hover:text-white'
              }`}
            >
              Curaduría
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setWideMode((v) => !v)}
            title={wideMode ? 'Contraer panel' : 'Ampliar espacio de trabajo'}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#9AA0A6] hover:bg-[#282A2C] hover:text-white transition cursor-pointer text-xs"
          >
            {wideMode ? '⇥' : '⤢'}
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              title="Nueva conversación"
              className="w-8 h-8 rounded-full flex items-center justify-center text-[#9AA0A6] hover:bg-[#282A2C] hover:text-white transition cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M12 5v14M5 12h14" strokeLinecap="round" />
              </svg>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Cerrar panel"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#9AA0A6] hover:bg-[#282A2C] hover:text-white transition cursor-pointer"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>

      {drawerTab === 'curacion' ? (
        <CuracionBentoTray entities={focusNodes as any} />
      ) : (
        <>

      {/* BARRA RÁPIDA PERMANENTE DE 3 MODOS CUANDO HAY RECORTE ACTIVO Y YA HAY MENSAJES */}
      {isDissectionCrop && focusNodes.length > 0 && messages.length > 0 && (
        <div className="shrink-0 px-3 py-2 bg-[#191815] border-b border-[#DFBE82]/25 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-mono uppercase text-[#DFBE82] mr-1">
            Recorte ({focusNodes.length}n):
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={() => runDissectionMode('hypotheses', 'Hipótesis y tensiones')}
            className="px-2 py-0.5 rounded-full bg-[#24211B] hover:bg-[#2F2B22] border border-[#DFBE82]/30 text-[10.5px] text-[#F2EDE4] cursor-pointer transition disabled:opacity-50"
          >
            Hipótesis
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => runDissectionMode('chapter-outline', 'Esquema de capítulo')}
            className="px-2 py-0.5 rounded-full bg-[#24211B] hover:bg-[#2F2B22] border border-[#DFBE82]/30 text-[10.5px] text-[#F2EDE4] cursor-pointer transition disabled:opacity-50"
          >
            Esquema
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => runDissectionMode('microchronicle', 'Microcrónica verificada')}
            className="px-2 py-0.5 rounded-full bg-[#24211B] hover:bg-[#2F2B22] border border-[#DFBE82]/30 text-[10.5px] text-[#F2EDE4] cursor-pointer transition disabled:opacity-50"
          >
            Microcrónica
          </button>
        </div>
      )}

      {/* FEED DE CONVERSACIÓN + TARJETAS HITL ESTILO GEMINI */}
      <div ref={feedRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <p className="text-[13px] text-[#E3E3E3] leading-relaxed">
                Estoy mirando <strong className="text-white font-medium">{hubTitle || 'Red Global TGP'}</strong>
                {focusNodes.length > 0 && (
                  <>
                    {' '}con foco en <strong className="text-[#A8C7FA] font-medium">{focusNodes[0].label}</strong>
                    {focusNodes.length > 1 ? ` y ${focusNodes.length - 1} vecinos` : ''}.
                  </>
                )}
              </p>
              <p className="text-xs text-[#9AA0A6]">
                Elegí una acción directa o preguntame combinando tu Biblioteca Turso y el Grafo.
              </p>
            </div>

            {/* MODOS RÁPIDOS DE MESA DE DISECCIÓN (cuando hay un recorte activo) */}
            {isDissectionCrop && focusNodes.length > 0 && (
              <div className="rounded-2xl bg-[#191815] border border-[#DFBE82]/35 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-mono uppercase tracking-[0.14em] text-[#DFBE82] font-semibold">
                    Recorte de Mesa de Disección
                  </span>
                  <span className="text-[10.5px] font-mono text-[#ABA69B]">
                    {focusNodes.length}n · {focusEdges.length}a
                  </span>
                </div>
                {focusNodes.length > 25 && (
                  <div className="text-[11px] text-[#F0B8A6]">
                    Aviso: el recorte supera 25 nodos. Se recomienda entre 5 y 15 nodos para mayor precisión.
                  </div>
                )}
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => runDissectionMode('hypotheses', 'Hipótesis y tensiones')}
                    className="w-full text-left px-3 py-2 rounded-xl bg-[#22201B] hover:bg-[#2C2922] border border-[#DFBE82]/25 text-xs text-[#F2EDE4] flex items-center justify-between cursor-pointer transition disabled:opacity-50"
                  >
                    <span>1. Hipótesis y tensiones (2–3 ángulos)</span>
                    <span className="text-[#DFBE82]">✦</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => runDissectionMode('chapter-outline', 'Esquema de capítulo')}
                    className="w-full text-left px-3 py-2 rounded-xl bg-[#22201B] hover:bg-[#2C2922] border border-[#DFBE82]/25 text-xs text-[#F2EDE4] flex items-center justify-between cursor-pointer transition disabled:opacity-50"
                  >
                    <span>2. Esquema de capítulo</span>
                    <span className="text-[#DFBE82]">✦</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => runDissectionMode('microchronicle', 'Microcrónica verificada')}
                    className="w-full text-left px-3 py-2 rounded-xl bg-[#22201B] hover:bg-[#2C2922] border border-[#DFBE82]/25 text-xs text-[#F2EDE4] flex items-center justify-between cursor-pointer transition disabled:opacity-50"
                  >
                    <span>3. Microcrónica verificada (300–400 pal.)</span>
                    <span className="text-[#DFBE82]">✦</span>
                  </button>
                </div>
              </div>
            )}

            {/* BLOQUE ESTILO GEMINI: "Para pasar del mapa a la acción:" */}
            <div className="space-y-2.5 pt-1">
              <div className="text-xs font-medium text-[#C4C7C5]">
                Para pasar del mapa a la acción:
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleDraftPostFromCluster}
                  className="text-left p-3.5 rounded-2xl bg-[#1E1F20] hover:bg-[#282A2C] border border-white/[0.06] transition cursor-pointer flex flex-col justify-between min-h-[96px]"
                >
                  <span className="text-xs text-[#E3E3E3] leading-snug">
                    Crear borrador de Post desde este racimo
                  </span>
                  <span className="text-[#A8C7FA] text-sm mt-2">↳</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    sendChat(
                      'Analizá qué puente historiográfico o autor clave falta conectar en este racimo y proponé 2 hipótesis.'
                    )
                  }
                  className="text-left p-3.5 rounded-2xl bg-[#1E1F20] hover:bg-[#282A2C] border border-white/[0.06] transition cursor-pointer flex flex-col justify-between min-h-[96px]"
                >
                  <span className="text-xs text-[#E3E3E3] leading-snug">
                    Detectar puentes faltantes y tensiones del racimo
                  </span>
                  <span className="text-[#A8C7FA] text-sm mt-2">↳</span>
                </button>

                <button
                  type="button"
                  onClick={handleRunSomaDossier}
                  className="text-left p-3.5 rounded-2xl bg-[#1E1F20] hover:bg-[#282A2C] border border-white/[0.06] transition cursor-pointer flex flex-col justify-between min-h-[84px]"
                >
                  <span className="text-xs text-[#E3E3E3] leading-snug">
                    Exportar Dossier (.DOC / .MD) del universo
                  </span>
                  <span className="text-[#9AA0A6] text-sm mt-2">↳</span>
                </button>

                <button
                  type="button"
                  onClick={() => openLegacyModal('bento-injector-modal')}
                  className="text-left p-3.5 rounded-2xl bg-[#1E1F20] hover:bg-[#282A2C] border border-white/[0.06] transition cursor-pointer flex flex-col justify-between min-h-[84px]"
                >
                  <span className="text-xs text-[#E3E3E3] leading-snug">
                    Inyectar nodo, libro o abrir Inbox IA
                  </span>
                  <span className="text-[#9AA0A6] text-sm mt-2">↳</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`space-y-2 ${m.role === 'user' ? 'flex flex-col items-end' : ''}`}>
              {m.role === 'user' ? (
                <div className="max-w-[88%] px-3.5 py-2.5 rounded-2xl rounded-tr-sm bg-[#282A2C] text-[13px] text-[#E3E3E3] leading-relaxed">
                  {m.text}
                </div>
              ) : (
                <div className="space-y-2.5 text-[13px] text-[#E3E3E3] leading-relaxed">
                  {m.lens && (
                    <div className="flex items-center gap-2 text-[10px] text-[#9AA0A6]">
                      <span className="px-2 py-0.5 rounded-full bg-[#1E1F20] border border-white/[0.06] text-[#C4C7C5]">
                        {LENS_META[m.lens].label}
                      </span>
                      {typeof m.tursoHitsCount === 'number' && m.tursoHitsCount > 0 && (
                        <span>· {m.tursoHitsCount} citas Turso</span>
                      )}
                      {m.modelUsed && <span>· {m.modelUsed}</span>}
                    </div>
                  )}

                  <div
                    className="prose-invert text-[13px] leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: renderMiniMarkdown(m.text) }}
                  />

                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => handleCopyMarkdown(m.id, m.draft?.markdownBody || m.text)}
                      className="px-2.5 py-1 rounded-full bg-[#1E1F20] hover:bg-[#282A2C] border border-white/10 text-[10.5px] font-mono text-[#CFC9BD] hover:text-[#DFBE82] cursor-pointer transition"
                    >
                      {copiedMsgId === m.id ? '✓ Copiado en Markdown' : 'Copiar en Markdown'}
                    </button>
                  </div>

                  {/* TARJETA DE BORRADOR HITL PARA PUBLICAR POST */}
                  {m.draft && (
                    <div className="rounded-2xl bg-[#1E1F20] border border-white/10 p-3.5 space-y-3">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[#A8C7FA]">
                          Borrador HITL · Pendiente de tu OK
                        </div>
                        <h4 className="text-sm font-medium text-white mt-1">{m.draft.title}</h4>
                        <p className="text-xs text-[#9AA0A6] mt-1">{m.draft.summary}</p>
                      </div>

                      <div
                        className="max-h-52 overflow-y-auto rounded-xl bg-[#131314] p-3 border border-white/[0.06] text-xs text-[#D4D6D8] leading-relaxed"
                        dangerouslySetInnerHTML={{ __html: renderMiniMarkdown(m.draft.markdownBody || '') }}
                      />

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          disabled={Boolean(dispatchingId)}
                          onClick={() => handleDispatchDraft(m.id, m.draft!, 'hemeroteca')}
                          className="px-3 py-1.5 rounded-full bg-[#004A77] hover:bg-[#005B94] text-[#C2E7FF] text-[11px] font-medium cursor-pointer transition disabled:opacity-50"
                        >
                          {dispatchingId === `${m.id}-hemeroteca` ? 'Publicando...' : 'Publicar en Hemeroteca'}
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(dispatchingId)}
                          onClick={() => handleDispatchDraft(m.id, m.draft!, 'alternative')}
                          className="px-3 py-1.5 rounded-full bg-[#282A2C] hover:bg-[#33363A] text-[#E3E3E3] border border-white/10 text-[11px] font-medium cursor-pointer transition disabled:opacity-50"
                        >
                          {dispatchingId === `${m.id}-alternative` ? 'Publicando...' : 'Enviar a Alternative'}
                        </button>
                        <a
                          href={`https://thegreatpuzzleproject.com/estudio?fromGrafo=1&hub=${encodeURIComponent(currentHubId || '')}&nodes=${encodeURIComponent(focusNodes.map((n) => n.id).join(','))}&title=${encodeURIComponent(m.draft.title || hubTitle)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-full bg-[#E3E3E3] hover:bg-white text-[#0E0F10] text-[11px] font-medium cursor-pointer transition inline-flex items-center gap-1"
                        >
                          Abrir en Estudio TGP →
                        </a>
                        <button
                          type="button"
                          disabled={Boolean(dispatchingId)}
                          onClick={() => handleDispatchDraft(m.id, m.draft!, 'scriptorium')}
                          className="px-3 py-1.5 rounded-full bg-[#282A2C] hover:bg-[#33363A] text-[#A8C7FA] border border-white/10 text-[11px] cursor-pointer transition disabled:opacity-50"
                        >
                          Descargar .MD (#ING)
                        </button>
                      </div>

                      {m.dispatchResult && (
                        <div
                          className={`p-2.5 rounded-xl text-xs border ${
                            m.dispatchResult.ok
                              ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-200'
                              : 'bg-red-950/30 border-red-500/30 text-red-200'
                          }`}
                        >
                          <div>{m.dispatchResult.message}</div>
                          {m.dispatchResult.directUrl && (
                            <a
                              href={m.dispatchResult.directUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-block mt-1.5 text-[#A8C7FA] underline"
                            >
                              Abrir post publicado ↗
                            </a>
                          )}
                          {m.dispatchResult.targetUrl && (
                            <a
                              href={m.dispatchResult.targetUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-block mt-1.5 text-[#A8C7FA] underline"
                            >
                              Abrir Scriptorium ↗
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* SUGERENCIA INLINE PARA PASAR A POST */}
                  {!m.draft && m.role === 'assistant' && !m.text.startsWith('⚠️') && (
                    <div className="pt-1 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={handleDraftPostFromCluster}
                        className="px-3 py-1.5 rounded-full bg-[#1E1F20] hover:bg-[#282A2C] border border-white/[0.08] text-[11px] text-[#A8C7FA] cursor-pointer transition"
                      >
                        ↳ Convertir en borrador de Post
                      </button>
                      <button
                        type="button"
                        onClick={handleRunSomaDossier}
                        className="px-3 py-1.5 rounded-full bg-[#1E1F20] hover:bg-[#282A2C] border border-white/[0.08] text-[11px] text-[#C4C7C5] cursor-pointer transition"
                      >
                        ↳ Exportar Dossier
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-2 text-xs text-[#9AA0A6] py-2">
            <span className="w-2 h-2 rounded-full bg-[#A8C7FA] animate-pulse" />
            <span>Consultando {LENS_META[lens].label}...</span>
          </div>
        )}
      </div>

      {/* COMPOSITOR INFERIOR ESTILO GEMINI APP (PÍLDORA DE FOCO + INPUT REDONDEADO) */}
      <div className="p-3 pt-2 bg-[#131314] border-t border-white/[0.06] space-y-2">
        {/* Píldora de contexto compartido (estilo "Compartiendo X pestañas ^") */}
        <div className="rounded-2xl bg-[#1E1F20] border border-white/[0.06] overflow-hidden">
          <button
            type="button"
            onClick={() => setFocusExpanded((v) => !v)}
            className="w-full px-3 py-2 flex items-center justify-between text-[11px] text-[#C4C7C5] hover:bg-white/[0.03] transition cursor-pointer"
          >
            <span className="flex items-center gap-2 truncate">
              <span className="w-2 h-2 rounded-full bg-[#A8C7FA] shrink-0" />
              <span className="truncate">
                {focusNodes.length > 0
                  ? `En foco: ${focusNodes.length} entidad${focusNodes.length > 1 ? 'es' : ''} · ${focusEdges.length} puentes`
                  : `Universo: ${hubTitle || 'Red Global TGP'}`}
              </span>
            </span>
            <span className="text-[10px] text-[#9AA0A6] ml-2">{focusExpanded ? '▾' : '▴'}</span>
          </button>

          {focusExpanded && focusNodes.length > 0 && (
            <div className="px-3 pb-2.5 flex flex-wrap gap-1 border-t border-white/[0.05] pt-2 max-h-24 overflow-y-auto">
              {focusNodes.slice(0, 10).map((n) => (
                <span
                  key={n.id}
                  className="px-2 py-0.5 rounded-full bg-[#282A2C] text-[10px] text-[#E3E3E3]"
                >
                  {n.label}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Caja de texto + Selector de Lente + Menú + */}
        <div className="rounded-2xl bg-[#1E1F20] border border-white/[0.08] focus-within:border-[#8AB4F8]/50 p-2 transition">
          <textarea
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendChat();
              }
            }}
            placeholder="Preguntá sobre este racimo o pedí un borrador..."
            className="w-full bg-transparent text-xs text-[#E3E3E3] placeholder-[#9AA0A6] outline-none resize-none px-1.5 py-1 leading-relaxed"
          />

          <div className="flex items-center justify-between pt-1.5">
            {/* Botón + (absorbe Inyectar / Inbox IA / Dossiers guardados) */}
            <div ref={plusRef} className="relative">
              <button
                type="button"
                onClick={() => setPlusMenuOpen((v) => !v)}
                title="Herramientas del Grafo (Inyectar · Inbox IA · Dossiers)"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#C4C7C5] hover:bg-[#282A2C] hover:text-white transition cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                </svg>
              </button>

              {plusMenuOpen && (
                <div className="absolute left-0 bottom-9 w-56 rounded-2xl bg-[#282A2C] border border-white/10 p-1.5 shadow-2xl z-50 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => openLegacyModal('bento-injector-modal')}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/[0.07] text-xs text-[#E3E3E3] cursor-pointer"
                  >
                    + Inyectar Nodo o Libro
                  </button>
                  <button
                    type="button"
                    onClick={() => openLegacyModal('bento-inbox-ia-modal')}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/[0.07] text-xs text-[#E3E3E3] cursor-pointer"
                  >
                    Abrir Inbox IA (ingesta)
                  </button>
                  <button
                    type="button"
                    onClick={() => openLegacyModal('soma-report-modal')}
                    className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/[0.07] text-xs text-[#E3E3E3] cursor-pointer"
                  >
                    Ver Dossiers guardados
                  </button>
                </div>
              )}
            </div>

            {/* Selector de Lente estilo "Automático ▾" + Botón Enviar */}
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Lente de conocimiento"
                value={lens}
                onChange={(e) => setLens(e.target.value as AssistantLens)}
                title={LENS_META[lens].desc}
                className="bg-[#282A2C] hover:bg-[#323538] text-[11px] text-[#C4C7C5] rounded-full px-2.5 py-1 outline-none cursor-pointer border border-white/[0.06]"
              >
                <option value="hybrid">Híbrido</option>
                <option value="turso">Mi Biblioteca</option>
                <option value="open">Abierto</option>
              </select>

              <button
                type="button"
                disabled={loading || !input.trim()}
                onClick={() => sendChat()}
                title="Enviar"
                className="w-7 h-7 rounded-full flex items-center justify-center bg-[#A8C7FA] text-[#041E49] hover:bg-[#C2E7FF] disabled:opacity-35 transition cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M5 12h14M13 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
      </>
      )}
    </aside>
  );
};
