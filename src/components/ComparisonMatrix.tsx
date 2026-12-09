"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Award, ExternalLink, Search, X } from "lucide-react";
import type { ComparisonEntity, MatrixCell, MatrixRow } from "@/lib/types";
import { cn, getSlotTheme, toBaseMeasure } from "@/lib/utils";
import { EntityImage } from "./EntityImage";

type FilterMode = "all" | "diff" | "numeric" | "shared";

interface ComparisonMatrixProps {
  entities: ComparisonEntity[];
  rows: MatrixRow[];
  liveScores: Record<string, number>;
}

const FILTERS: Array<{ id: FilterMode; label: string }> = [
  { id: "all", label: "Tutti" },
  { id: "diff", label: "Solo differenze" },
  { id: "numeric", label: "Numerici" },
  { id: "shared", label: "Completi" },
];

/** Scostamento percentuale dal miglior valore della riga, solo tra misure omogenee. */
function formatDeltaFromBest(
  current: MatrixCell | undefined,
  best: MatrixCell | undefined
): string | null {
  if (!current?.value || !best?.value) return null;
  const cur = toBaseMeasure(current.numericValue ?? null, current.unit ?? null);
  const bestMeasure = toBaseMeasure(best.numericValue ?? null, best.unit ?? null);
  if (!cur || !bestMeasure || cur.dimension !== bestMeasure.dimension) return null;
  if (bestMeasure.value === 0) return null;
  const pct = ((cur.value - bestMeasure.value) / Math.abs(bestMeasure.value)) * 100;
  if (!Number.isFinite(pct) || Math.abs(pct) < 0.5) return null;
  const abs = Math.abs(pct);
  const digits = abs < 10 ? 1 : 0;
  return `${pct > 0 ? "+" : "−"}${abs.toFixed(digits)}%`;
}

export function ComparisonMatrix({ entities, rows, liveScores }: ComparisonMatrixProps) {
  const [filter, setFilter] = useState<FilterMode>("all");
  const [search, setSearch] = useState("");

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (filter === "diff" && !row.isDifferent) return false;
      if (filter === "numeric" && !row.isNumeric) return false;
      if (filter === "shared") {
        const allPresent = entities.every((e) => Boolean(row.values[e.id]?.value));
        if (!allPresent) return false;
      }
      if (q) {
        const inLabel = row.label.toLowerCase().includes(q) || row.group.toLowerCase().includes(q);
        const inVals = entities.some((e) =>
          (row.values[e.id]?.value ?? "").toLowerCase().includes(q)
        );
        return inLabel || inVals;
      }
      return true;
    });
  }, [rows, filter, search, entities]);

  const rowWins = useMemo(() => {
    const wins: Record<string, number> = {};
    let comparableRows = 0;
    for (const row of rows) {
      if (!row.bestEntityId) continue;
      comparableRows += 1;
      wins[row.bestEntityId] = (wins[row.bestEntityId] ?? 0) + 1;
    }
    return { wins, comparableRows };
  }, [rows]);

  const grouped = useMemo(() => {
    const map = new Map<string, MatrixRow[]>();
    for (const row of filteredRows) {
      const g = row.group || "Specifiche";
      const list = map.get(g) ?? [];
      list.push(row);
      map.set(g, list);
    }
    return [...map.entries()];
  }, [filteredRows]);

  return (
    <div className="kriteria-surface rounded-[1.5rem] overflow-hidden">
      {/* Toolbar */}
      <div className="p-5 sm:p-6 border-b border-[#0E1116]/[0.07] flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#FCFBF9]">
        <div>
          <h3 className="text-[18px] font-bold tracking-tight text-[#0E1116]">
            Matrice Tecnica Verificata
          </h3>
          <p className="text-[12.5px] text-[#78808E] mt-0.5">
            {filteredRows.length} di {rows.length} parametri allineati · Ogni dato rimanda alla
            fonte pubblica originale
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2.5">
          {/* Filter pills */}
          <div className="inline-flex items-center rounded-full bg-[#F0EEE9] p-0.5 border border-[#0E1116]/[0.06]">
            {FILTERS.map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={cn(
                    "relative rounded-full px-3 py-1 text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer",
                    active ? "text-[#0E1116]" : "text-[#4B525E] hover:text-[#0E1116]"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="kriteria-matrix-filter"
                      transition={{ type: "spring", stiffness: 450, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-white shadow-xs"
                    />
                  )}
                  <span className="relative z-10">{f.label}</span>
                </button>
              );
            })}
          </div>

          {/* Inline search */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#78808E]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtra parametro..."
              className="w-44 sm:w-48 rounded-full border border-[#0E1116]/[0.1] bg-white pl-8 pr-7 py-1.5 text-[12.5px] text-[#0E1116] placeholder:text-[#8E95A2] focus:border-[#3B49DF] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#78808E] hover:text-[#0E1116]"
                aria-label="Cancella filtro"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Responsive Scrollable Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#0E1116]/[0.08] bg-white">
              <th className="w-[22%] px-5 py-4 text-[11px] font-bold uppercase tracking-[0.08em] text-[#78808E]">
                Parametro
              </th>
              {entities.map((ent, idx) => {
                const theme = getSlotTheme(idx);
                return (
                  <th
                    key={ent.id}
                    className="px-4 py-3.5 align-middle"
                    style={{ width: `${Math.floor(78 / entities.length)}%` }}
                  >
                    <div className="flex items-center gap-2.5">
                      <EntityImage
                        src={ent.imageUrl}
                        alt={ent.name}
                        slotIndex={idx}
                        className="h-9 w-9 shrink-0 rounded-lg border border-[#0E1116]/[0.08]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded font-mono text-[9.5px] font-bold text-white"
                            style={{ backgroundColor: theme.color }}
                          >
                            {theme.letter}
                          </span>
                          <span className="truncate text-[13.5px] font-bold text-[#0E1116]">
                            {ent.name}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[#78808E] tabular-nums">
                          Score {(liveScores[ent.id] ?? 0).toFixed(1)}/100
                        </span>
                        <span
                          className="text-[10.5px] text-[#78808E]"
                          title="Numero di parametri in cui questo oggetto ha il valore migliore"
                        >
                          {rowWins.wins[ent.id] ?? 0} parametri migliori su {rowWins.comparableRows}
                        </span>
                      </div>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>

          {grouped.length === 0 ? (
            <tbody>
              <tr>
                <td
                  colSpan={entities.length + 1}
                  className="px-6 py-12 text-center text-[13.5px] text-[#78808E]"
                >
                  Nessun parametro corrisponde al filtro selezionato.
                </td>
              </tr>
            </tbody>
          ) : (
            grouped.map(([groupName, groupRows]) => (
              <tbody key={groupName} className="divide-y divide-[#0E1116]/[0.055]">
                <tr className="bg-[#F4F2ED]/80">
                  <td
                    colSpan={entities.length + 1}
                    className="px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#4B525E]"
                  >
                    {groupName}
                  </td>
                </tr>
                {groupRows.map((row) => (
                  <tr
                    key={row.id}
                    className="group/row transition-colors hover:bg-[#FAF9F6]"
                  >
                    <td className="px-5 py-3.5 align-top text-[13px] font-semibold text-[#0E1116]">
                      {row.label}
                    </td>
                    {entities.map((ent, idx) => {
                      const cell = row.values[ent.id];
                      const isBest = row.bestEntityId === ent.id && Boolean(cell?.value);
                      const bestCell = row.bestEntityId ? row.values[row.bestEntityId] : undefined;
                      const delta = isBest ? null : formatDeltaFromBest(cell, bestCell);
                      const theme = getSlotTheme(idx);

                      return (
                        <td
                          key={ent.id}
                          className={cn(
                            "px-4 py-3.5 align-top text-[13px] leading-relaxed transition-colors",
                            isBest && "bg-[#E7F7F1]/45"
                          )}
                        >
                          {cell?.value ? (
                            <div className="space-y-1">
                              <div className="flex items-start gap-1.5">
                                <span
                                  className={cn(
                                    "text-[#0E1116] break-words",
                                    row.isNumeric && "tabular-nums font-medium",
                                    isBest && "font-semibold"
                                  )}
                                >
                                  {cell.value}
                                </span>
                                {isBest && (
                                  <span
                                    className="inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold border mt-0.5"
                                    style={{
                                      backgroundColor: theme.softBg,
                                      color: theme.text,
                                      borderColor: theme.border,
                                    }}
                                    title="Miglior valore in questo parametro"
                                  >
                                    <Award className="h-2.5 w-2.5" />
                                    Top
                                  </span>
                                )}
                                {delta && (
                                  <span
                                    className="shrink-0 rounded-full bg-[#F0EEE9] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#6B7280]"
                                    title="Scostamento dal miglior valore di questo parametro"
                                  >
                                    {delta}
                                  </span>
                                )}
                              </div>
                              {cell.sourceUrl && cell.source && (
                                <a
                                  href={cell.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[10.5px] text-[#78808E] hover:text-[#3B49DF] opacity-70 group-hover/row:opacity-100 transition-opacity"
                                >
                                  <span>{cell.source}</span>
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}
                            </div>
                          ) : (
                            <span className="italic text-[12px] text-[#9AA1AE]">
                              Non disponibile
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            ))
          )}
        </table>
      </div>
    </div>
  );
}
