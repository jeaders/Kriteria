"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Database, ExternalLink, ShieldCheck } from "lucide-react";
import type { ComparisonEntity } from "@/lib/types";
import { cn, formatItalianDateTime, getSlotTheme } from "@/lib/utils";

interface RawDataAuditProps {
  entities: ComparisonEntity[];
}

export function RawDataAudit({ entities }: RawDataAuditProps) {
  const [expanded, setExpanded] = useState(false);
  const [activeEntityId, setActiveEntityId] = useState<string>(entities[0]?.id ?? "");

  const currentEntity = entities.find((e) => e.id === activeEntityId) ?? entities[0];

  return (
    <div className="kriteria-surface rounded-[1.5rem] p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E7F7F1] text-[#0D9468]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-[17px] font-bold tracking-tight text-[#0E1116]">
              Fonti Ufficiali &amp; Verifica Dati Grezzi
            </h3>
            <p className="text-[12.5px] text-[#78808E]">
              Tracciabilità completa di tutte le schede pubbliche estratte (zero dati simulati)
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="no-print inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full border border-[#0E1116]/[0.1] bg-[#F8F7F4] px-4 py-2 text-[12.5px] font-semibold text-[#0E1116] hover:bg-[#F0EEE9] transition-colors cursor-pointer"
        >
          <Database className="h-3.5 w-3.5 text-[#4B525E]" />
          {expanded ? "Nascondi dati grezzi" : "Ispeziona tutti i dati grezzi"}
          {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Source cards per entity */}
      <div
        className={cn(
          "mt-5 grid gap-3.5",
          entities.length === 3 ? "grid-cols-1 md:grid-cols-3" : "grid-cols-1 md:grid-cols-2"
        )}
      >
        {entities.map((ent, idx) => {
          const theme = getSlotTheme(idx);
          return (
            <div
              key={ent.id}
              className="rounded-2xl border border-[#0E1116]/[0.07] bg-[#FAF9F6] p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-bold text-white"
                    style={{ backgroundColor: theme.color }}
                  >
                    {theme.letter}
                  </span>
                  <span className="truncate text-[13.5px] font-bold text-[#0E1116]">
                    {ent.name}
                  </span>
                </div>
                <span className="font-mono text-[11px] font-medium text-[#78808E] shrink-0">
                  {ent.rawAttributes.length} campi
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {ent.sources.map((src) => (
                  <a
                    key={src.url}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#0E1116]/[0.09] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#0E1116] hover:border-[#3B49DF]/40 hover:text-[#2A36B8] transition-colors"
                  >
                    <span>{src.name}</span>
                    <ExternalLink className="h-3 w-3 text-[#78808E]" />
                  </a>
                ))}
              </div>

              <p className="text-[11px] text-[#78808E]">
                Aggiornato: {formatItalianDateTime(ent.fetchedAt)}
              </p>
            </div>
          );
        })}
      </div>

      {/* Expandable full raw attributes inspector */}
      {expanded && currentEntity && (
        <div className="mt-5 pt-5 border-t border-[#0E1116]/[0.07] space-y-4">
          <div className="flex flex-wrap gap-2">
            {entities.map((ent, idx) => {
              const theme = getSlotTheme(idx);
              const active = ent.id === currentEntity.id;
              return (
                <button
                  key={ent.id}
                  type="button"
                  onClick={() => setActiveEntityId(ent.id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold border transition-colors cursor-pointer",
                    active
                      ? "bg-[#0E1116] text-white border-[#0E1116]"
                      : "bg-white text-[#4B525E] border-[#0E1116]/[0.1] hover:bg-[#F0EEE9]"
                  )}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: active ? "#FFFFFF" : theme.color }}
                  />
                  {ent.name} ({ent.rawAttributes.length})
                </button>
              );
            })}
          </div>

          <div className="max-h-[360px] overflow-y-auto rounded-2xl border border-[#0E1116]/[0.08] bg-white">
            <table className="w-full text-left border-collapse text-[12.5px]">
              <thead className="sticky top-0 bg-[#F4F2ED] border-b border-[#0E1116]/[0.08]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold text-[#4B525E] w-[28%]">Campo originale</th>
                  <th className="px-4 py-2.5 font-semibold text-[#4B525E]">Valore estratto</th>
                  <th className="px-4 py-2.5 font-semibold text-[#4B525E] w-[20%]">Fonte</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0E1116]/[0.05]">
                {currentEntity.rawAttributes.map((attr) => (
                  <tr key={attr.key} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-2.5 font-medium text-[#0E1116] align-top">
                      {attr.label}
                    </td>
                    <td className="px-4 py-2.5 text-[#4B525E] align-top break-words">
                      {attr.value}
                    </td>
                    <td className="px-4 py-2.5 align-top">
                      <a
                        href={attr.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-[#3B49DF] hover:underline"
                      >
                        {attr.source}
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
