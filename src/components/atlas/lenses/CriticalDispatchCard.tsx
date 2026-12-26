import React from 'react';
import type { FeedDespachoNodeMeta } from '../../../lib/atlasGraphAdapter';

interface CriticalDispatchCardProps {
  dispatch: FeedDespachoNodeMeta;
}

const ESCALON_BADGE_MAP: Record<
  string,
  { label: string; badgeClass: string; dotClass: string }
> = {
  primaria_academica: {
    label: 'Primaria académica',
    badgeClass: 'bg-[#2C3321] text-[#D2DFB8] border-[#6F8451]/55',
    dotClass: 'bg-[#A6C478]'
  },
  divulgacion_secundaria: {
    label: 'Divulgación 2ª mano',
    badgeClass: 'bg-[#332F1E] text-[#E6D7A8] border-[#A89355]/55',
    dotClass: 'bg-[#D6BE72]'
  },
  alternativo_o_refrito: {
    label: 'Alternativo / Opinión pública',
    badgeClass: 'bg-[#382722] text-[#E8BFB3] border-[#B4705C]/55',
    dotClass: 'bg-[#D98A73]'
  }
};

export function normalizeFeedEscalon(raw?: string | null): string {
  const s = String(raw || '')
    .trim()
    .toLowerCase();
  if (s === 'primaria_academica' || s === 'primaria') return 'primaria_academica';
  if (s === 'divulgacion_secundaria' || s === 'divulgacion' || s === 'secundaria') {
    return 'divulgacion_secundaria';
  }
  if (s === 'alternativo_o_refrito' || s === 'alternativo' || s === 'refrito') {
    return 'alternativo_o_refrito';
  }
  return s;
}

export const CriticalDispatchCard: React.FC<CriticalDispatchCardProps> = ({ dispatch }) => {
  const escalonKey = normalizeFeedEscalon(dispatch.nivel_fuente || dispatch.escalon);
  const badge = ESCALON_BADGE_MAP[escalonKey] || {
    label: dispatch.nivel_fuente || dispatch.escalon || 'Fuente en circulación',
    badgeClass: 'bg-[#2A2D20] text-[#D7D4C5] border-[#8E8B70]/45',
    dotClass: 'bg-[#C4BE95]'
  };

  const medio = dispatch.medio || dispatch.fuente_principal || null;
  const fechaReal = dispatch.fecha_publicacion || dispatch.fecha_real || null;
  const estadoTemporal = dispatch.estado_temporal || null;
  const loQueSeDice = dispatch.lo_que_se_dice || dispatch.titular || null;
  const nucleoVerificable = dispatch.nucleo_verificable || dispatch.columna_izq_hecho || null;
  const reencuadreTgp = dispatch.reencuadre_tgp || dispatch.columna_der_lectura_tgp || null;
  const lecturaMentalidades = dispatch.lectura_mentalidades || null;

  return (
    <section
      aria-label="Despacho Crítico comparativo"
      className="rounded-2xl bg-[#222413] text-[#ECE9DF] border border-[#8E8B70]/35 overflow-hidden shadow-lg"
    >
      {/* Cabecera sobria del Despacho Crítico */}
      <div className="px-4 py-2.5 bg-[#1B1D0F] border-b border-[#8E8B70]/25 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#C4BE95]" aria-hidden="true" />
          <span className="font-inter text-[10px] uppercase tracking-[0.18em] text-[#C4BE95] font-semibold">
            Despacho Crítico
          </span>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium border ${badge.badgeClass}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} aria-hidden="true" />
          <span>{badge.label}</span>
        </span>
      </div>

      {/* Grilla comparativa de 2 columnas (apilable en móvil) */}
      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#8E8B70]/25">
        {/* COLUMNA 1: LO QUE CIRCULA */}
        <div className="p-4 space-y-3">
          <div className="font-inter text-[10px] uppercase tracking-[0.16em] text-[#B8B49A] font-semibold">
            Columna 1 · Lo que circula
          </div>

          {(medio || fechaReal || estadoTemporal) && (
            <div className="flex flex-wrap items-center gap-1.5 font-inter text-[10.5px]">
              {medio && (
                <span className="px-2 py-0.5 rounded-md bg-[#2B2E1A] border border-[#8E8B70]/30 text-[#E6E2D5]">
                  {medio}
                </span>
              )}
              {fechaReal && (
                <span className="px-2 py-0.5 rounded-md bg-[#2B2E1A] border border-[#8E8B70]/30 text-[#CFCBBE]">
                  {fechaReal}
                </span>
              )}
              {estadoTemporal && (
                <span className="px-2 py-0.5 rounded-md bg-[#2B2E1A] border border-[#C4BE95]/35 text-[#D8D1A8]">
                  {estadoTemporal}
                </span>
              )}
            </div>
          )}

          {loQueSeDice ? (
            <blockquote className="m-0 rounded-xl bg-[#181A0D] border border-[#8E8B70]/25 border-l-2 border-l-[#C4BE95] px-3.5 py-3 text-[12.5px] leading-relaxed text-[#E8E4D8] italic">
              “{loQueSeDice}”
            </blockquote>
          ) : (
            <p className="text-xs text-[#A5A28E] italic">Sin cita literal registrada.</p>
          )}
        </div>

        {/* COLUMNA 2: EVIDENCIA Y REENCUADRE TGP */}
        <div className="p-4 space-y-3.5 bg-[#1F2112]">
          <div className="font-inter text-[10px] uppercase tracking-[0.16em] text-[#8BB4E0] font-semibold">
            Columna 2 · Evidencia y Reencuadre TGP
          </div>

          <div className="space-y-1">
            <div className="font-inter text-[10px] uppercase tracking-[0.14em] text-[#A6C478] font-semibold">
              Núcleo verificable
            </div>
            <p className="text-[12.5px] leading-relaxed text-[#ECE9DF]">
              {nucleoVerificable || 'Sin núcleo verificable detallado.'}
            </p>
          </div>

          <div className="pt-3 border-t border-[#8E8B70]/25 space-y-1">
            <div className="font-inter text-[10px] uppercase tracking-[0.14em] text-[#C4BE95] font-semibold">
              Reencuadre TGP
            </div>
            <p className="text-[12.5px] leading-relaxed text-[#DDD9CC]">
              {reencuadreTgp || 'Sin reencuadre editorial registrado.'}
            </p>
          </div>

          {lecturaMentalidades && (
            <div className="pt-3 border-t border-[#8E8B70]/25 space-y-1">
              <div className="font-inter text-[10px] uppercase tracking-[0.14em] text-[#D5BFF5] font-semibold">
                Lectura de mentalidades
              </div>
              <p className="text-[12.5px] leading-relaxed text-[#E3DFF0]">
                {lecturaMentalidades}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
