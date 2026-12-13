/**
 * src/scripts/tesinas/markdownParser.ts
 * Formateador de Markdown para el Atelier de Tesinas con anclas a nodos y tags de fuentes
 */

export function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function formatMarkdownWithNodeAnchors(md: string, nodeMap: Map<string, any>): string {
  let html = escapeHtml(md || '');
  // Headers
  html = html.replace(/^### (.*)$/gm, '<h4 class="text-sm font-semibold text-[#E5C158] mt-3 mb-1">$1</h4>');
  html = html.replace(/^## (.*)$/gm, '<h3 class="text-base font-semibold text-white mt-4 mb-1.5 border-b border-white/10 pb-1">$1</h3>');
  html = html.replace(/^# (.*)$/gm, '<h2 class="text-lg font-bold text-white mt-2 mb-2">$1</h2>');
  // Bold & Italic
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong class="text-white font-semibold">$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em class="text-[#C4C7CE]">$1</em>');
  // Source tags [Fuente: #ING-XXXX]
  html = html.replace(
    /\[Fuente:\s*([^\]]+)\]/g,
    '<span class="px-1.5 py-0.5 rounded bg-[#2DD4BF]/15 border border-[#2DD4BF]/35 text-[#2DD4BF] text-[10px] font-mono ml-1">[Fuente: $1]</span>'
  );
  // Footnotes [^n]
  html = html.replace(
    /\[\^(\d+)\]/g,
    '<sup class="px-1 py-0.2 rounded bg-[#E5C158]/20 text-[#E5C158] font-mono text-[10px] mx-0.5">[$1]</sup>'
  );
  // Interactive [[node-id]] chips
  html = html.replace(/\[\[([a-zA-Z0-9_-]+)\]\]/g, (_, rawId) => {
    const cleanId = rawId.startsWith('node-') ? rawId : `node-${rawId.replace(/_/g, '-')}`;
    const node = nodeMap.get(cleanId);
    const label = node?.label || rawId.replace(/^node[-_]/, '').replace(/[-_]/g, ' ');
    const year = node?.year_start ? ` (${node.year_start})` : '';
    return `<button type="button" data-node-chip="${cleanId}" class="node-anchor-chip inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#2DD4BF]/15 hover:bg-[#2DD4BF]/30 border border-[#2DD4BF]/40 text-[#2DD4BF] text-xs font-medium cursor-pointer transition mx-0.5">📍 ${label}${year}</button>`;
  });
  // Paragraphs & bullets
  html = html
    .split('\n\n')
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return '';
      if (trimmed.startsWith('<h')) return trimmed;
      const lines = trimmed.split('\n').map((l) => {
        if (/^[-•]\s+/.test(l)) {
          return `<li class="ml-4 list-disc text-[#D6D9DF] my-0.5">${l.replace(/^[-•]\s+/, '')}</li>`;
        }
        if (/^\d+\.\s+/.test(l)) {
          return `<li class="ml-4 list-decimal text-[#D6D9DF] my-0.5">${l.replace(/^\d+\.\s+/, '')}</li>`;
        }
        return l;
      });
      return `<div class="leading-relaxed">${lines.join('<br/>')}</div>`;
    })
    .join('');
  return html;
}

